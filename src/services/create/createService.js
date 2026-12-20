// ============================================================================
// src/services/create/createService.js
// FIX 1 (Reel): MediaUploader already uploads to Cloudinary and fires
//   onMediaReady with the final URL. createReel() was calling
//   uploadService.uploadVideo() again on that URL string — which fails
//   because uploadService expects a File/Blob, not a string.
//   Now: if `video` is a string (URL), skip re-upload and use it directly.
//
// FIX 2 (Story): titleColor / textColor are UI-only fields not in the
//   `stories` schema. They are now stored inside cover_image_metadata as
//   { ...imageData, titleColor, textColor } so they round-trip safely.
//   The DB insert no longer tries to write unknown columns.
// ============================================================================

import { supabase } from "../config/supabase";
import uploadService from "../upload/uploadService";
import { handleError } from "../shared/errorHandler";
import cacheService from "../shared/cacheService";
import xrcService, { XRC_EVENTS, STREAM_TYPES } from "../xrc";

class CreateService {
  // ── Helper: fetch created row with profile ────────────────────────────────
  async _withProfile(table, id) {
    const profileRelation = table === "posts" ? "profiles!posts_user_id_fkey" : "profiles!inner";
    const { data, error } = await supabase
      .from(table)
      .select(`*, ${profileRelation}(id, full_name, username, avatar_id, verified)`)
      .eq("id", id)
      .single();
    if (error) throw error;
    return data;
  }

  // ==================== POST CREATION ====================
  async createPost(postData, userId) {
    try {
      console.log("📝 Creating post...", { userId, isTextCard: postData.isTextCard });

      const {
        content, images, videos, category, isTextCard, textCardMetadata,
        cardCaption, linkDisplayMode, audience = "public", pollData,
      } = postData;
      if (!["public", "followers", "verified", "private"].includes(audience)) {
        throw new Error("Choose a valid post audience.");
      }

      // ── TEXT CARD ────────────────────────────────────────────────────────
      if (isTextCard) {
        if (!content?.trim()) throw new Error("Text card requires content");

        const textCardInsert = {
          user_id: userId,
          content: content.trim(),
          image_ids: [],
          image_metadata: [],
          video_ids: [],
          video_metadata: [],
          category: category || "General",
          audience,
          is_text_card: true,
          text_card_metadata: {
            gradient:  textCardMetadata?.gradient  || "linear-gradient(135deg, #84cc16 0%, #65a30d 100%)",
            textColor: textCardMetadata?.textColor || "#ffffff",
            edgeStyle: textCardMetadata?.edgeStyle || "medium",
            align:     textCardMetadata?.align     || "center",
            fontSize:  textCardMetadata?.fontSize  ?? null,
            cardHeight:textCardMetadata?.cardHeight || null,
            link_display_mode: linkDisplayMode === "embed" ? "embed" : "string",
          },
          card_caption: cardCaption?.trim() || null,
          likes: 0, comments_count: 0, shares: 0, views: 0,
        };
        if (pollData) textCardInsert.poll_data = pollData;

        const { data, error } = await supabase
          .from("posts")
          .insert(textCardInsert)
          .select("id")
          .single();

        if (error) { console.error("❌ Text card insert error:", error); throw error; }

        const full = await this._withProfile("posts", data.id);
        cacheService.invalidate("posts");
        console.log("✅ Text card created:", full.id);
        return full;
      }

      // ── REGULAR POST ─────────────────────────────────────────────────────
      if (!content && (!images?.length) && (!videos?.length) && !pollData) {
        throw new Error("Post must have content, media, or a poll");
      }

      let imageIds = [], imageMetadata = [], videoIds = [], videoMetadata = [];

      if (images?.length) {
        console.log(`⬆️ Uploading ${images.length} images...`);
        const results = await Promise.all(images.map((image) => (
          typeof image === "string"
            ? Promise.resolve({ public_id: image, id: image, url: image })
            : uploadService.uploadImage(image, "grova/posts")
        )));
        imageIds    = results.map(r => r.public_id || r.id);
        imageMetadata = results.map(r => ({
          id:     r.public_id || r.id,
          width:  r.width,
          height: r.height,
          format: r.format,
          bytes:  r.bytes,
          url:    r.url || r.secure_url,
        }));
      }

      if (videos?.length) {
        console.log(`⬆️ Uploading ${videos.length} videos...`);
        const results = await Promise.all(
          videos.map((video) => (
            typeof video === "string"
              ? Promise.resolve({ public_id: video, id: video, url: video })
              : uploadService.uploadVideo(video, "grova/posts")
          ))
        );
        videoIds    = results.map(r => r.public_id || r.id);
        videoMetadata = results.map(r => ({
          id:            r.public_id || r.id,
          width:         r.width,
          height:        r.height,
          duration:      r.duration,
          format:        r.format,
          bytes:         r.bytes,
          url:           r.url || r.secure_url,
          thumbnail_url: r.thumbnail_url || null,
        }));
      }

      const regularPostInsert = {
        user_id:        userId,
        content:        content || null,
        image_ids:      imageIds,
        image_metadata: imageMetadata,
        video_ids:      videoIds,
        video_metadata: videoMetadata,
        category:       category || "General",
        audience,
        is_text_card:   false,
        text_card_metadata: { link_display_mode: linkDisplayMode === "embed" ? "embed" : "string" },
        card_caption:   null,
        likes: 0, comments_count: 0, shares: 0, views: 0,
      };
      if (pollData) regularPostInsert.poll_data = pollData;

      const { data, error } = await supabase
        .from("posts")
        .insert(regularPostInsert)
        .select("id")
        .single();

      if (error) { console.error("❌ Post insert error:", error); throw error; }

      const full = await this._withProfile("posts", data.id);
      xrcService.writeRecord(
        STREAM_TYPES.XCRC,
        XRC_EVENTS.postCreated(full.id, userId, full.content || full.card_caption || full.poll_data?.question || ""),
        userId,
      ).catch((err) => console.error("[XRC] postCreated record failed:", err));
      cacheService.invalidate("posts");
      console.log("✅ Post created:", full.id);
      return full;
    } catch (error) {
      console.error("❌ Create post error:", error);
      throw handleError(error, error.message || "Failed to create post");
    }
  }

  // ==================== REEL CREATION ====================
  async createReel(reelData, userId, onProgress) {
    try {
      console.log("🎬 Creating reel...");
      const { video, caption, music, soundtrack, category } = reelData;

      if (!video) throw new Error("Video is required");

      let videoResult;

      // ── FIX: MediaUploader already uploaded to Cloudinary and handed us
      //   back a URL string. Re-uploading a URL string through uploadService
      //   fails because it expects a File/Blob. Detect the two cases:
      //   1. string  → already uploaded; build a minimal videoResult from it
      //   2. File/Blob → not yet uploaded; upload normally
      // ─────────────────────────────────────────────────────────────────────
      if (typeof video === "string") {
        // Already a Cloudinary (or other CDN) URL — derive public_id from path
        console.log("🔗 Video is a pre-uploaded URL, skipping re-upload:", video);
        const urlPath   = new URL(video).pathname;            // e.g. /dhzg6khvm/video/upload/…/grova/reels/abc123.mp4
        const withoutExt = urlPath.replace(/\.[^/.]+$/, ""); // strip extension
        // public_id is everything after /upload/[version/]
        const uploadIdx = withoutExt.indexOf("/upload/");
        let publicId    = uploadIdx !== -1
          ? withoutExt.slice(uploadIdx + "/upload/".length).replace(/^v\d+\//, "") // strip version prefix
          : withoutExt.split("/").slice(-2).join("/");

        videoResult = {
          public_id: publicId,
          id:        publicId,
          url:       video,
          secure_url:video,
          width:     null,
          height:    null,
          duration:  null,
          format:    video.split(".").pop().split("?")[0] || "mp4",
          bytes:     null,
        };
      } else {
        // File or Blob — upload normally
        console.log("⬆️ Uploading reel video file...");
        videoResult = await uploadService.uploadVideo(video, "grova/reels", onProgress);
      }

      const { data, error } = await supabase
        .from("reels")
        .insert({
          user_id:  userId,
          video_id: videoResult.public_id || videoResult.id,
          video_metadata: {
            width:    videoResult.width,
            height:   videoResult.height,
            duration: videoResult.duration,
            format:   videoResult.format,
            bytes:    videoResult.bytes,
            url:      videoResult.url || videoResult.secure_url,
            ...(soundtrack?.url ? { soundtrack } : {}),
          },
          caption:  caption || null,
          music:    music   || null,
          category: category || "Entertainment",
          duration: videoResult.duration ? Math.round(videoResult.duration) : null,
          likes: 0, comments_count: 0, shares: 0, views: 0,
        })
        .select("id")
        .single();

      if (error) { console.error("❌ Reel insert error:", error); throw error; }

      const full = await this._withProfile("reels", data.id);
      xrcService.writeRecord(
        STREAM_TYPES.XCRC,
        XRC_EVENTS.reelCreated(full.id, userId),
        userId,
      ).catch((err) => console.error("[XRC] reelCreated record failed:", err));
      cacheService.invalidate("reels");
      console.log("✅ Reel created:", full.id);
      return full;
    } catch (error) {
      console.error("❌ Create reel error:", error);
      throw handleError(error, error.message || "Failed to create reel");
    }
  }

  // ==================== STORY CREATION ====================
  async createStory(storyData, userId) {
    try {
      console.log("📖 Creating story...");
      const {
        title, preview, fullContent, coverImage, category,
        unlockCost, maxAccesses,
        storyFormat = "article", journeyType = "journey",
        journeyFirstMomentType = "happened", isJourneyLive = true,
        titleColor, textColor, // UI-only — stored inside cover_image_metadata
      } = storyData;

      if (!title || title.trim().length < 3)
        throw new Error("Title must be at least 3 characters");
      if (!preview || preview.trim().length < 10)
        throw new Error("Preview must be at least 10 characters");
      if (!fullContent?.trim())
        throw new Error("Story content is required");

      let coverImageId       = null;
      let coverImageMetadata = null;

      if (coverImage) {
        // coverImage may already be a URL string (pre-uploaded) or a File
        if (typeof coverImage === "string") {
          console.log("🔗 Cover image is a pre-uploaded URL:", coverImage);
          coverImageId       = coverImage; // use URL as id fallback
          coverImageMetadata = {
            url:        coverImage,
            titleColor: titleColor || "#ffffff",
            textColor:  textColor  || "#d4d4d4",
          };
        } else {
          const result       = await uploadService.uploadImage(coverImage, "grova/stories");
          coverImageId       = result.public_id || result.id;
          coverImageMetadata = {
            width:      result.width,
            height:     result.height,
            format:     result.format,
            bytes:      result.bytes,
            url:        result.url || result.secure_url,
            // ── FIX: persist UI color choices inside the metadata jsonb
            //   since the stories table has no title_color / text_color columns
            titleColor: titleColor || "#ffffff",
            textColor:  textColor  || "#d4d4d4",
          };
        }
      } else {
        // No cover image — still need to persist colors somewhere.
        // Store them in cover_image_metadata as a colors-only object.
        coverImageMetadata = {
          titleColor: titleColor || "#ffffff",
          textColor:  textColor  || "#d4d4d4",
        };
      }

      const { data, error } = await supabase
        .from("stories")
        .insert({
          user_id:               userId,
          title:                 title.trim(),
          preview:               preview.trim(),
          full_content:          fullContent.trim(),
          cover_image_id:        coverImageId,
          cover_image_metadata:  coverImageMetadata,
          category:              category    || "Folklore",
          story_format:          storyFormat,
          journey_type:          storyFormat === "journey" ? journeyType : null,
          journey_first_moment_type: storyFormat === "journey" ? journeyFirstMomentType : "happened",
          is_journey_live:       storyFormat === "journey" ? isJourneyLive : false,
          unlock_cost:           storyFormat === "journey" ? 0 : unlockCost ?? 0,
          max_accesses:          maxAccesses ?? 1000,
          current_accesses:      0,
          likes: 0, comments_count: 0, views: 0,
        })
        .select("id")
        .single();

      if (error) { console.error("❌ Story insert error:", error); throw error; }

      const full = await this._withProfile("stories", data.id);
      xrcService.writeRecord(
        STREAM_TYPES.XCRC,
        XRC_EVENTS.storyCreated(full.id, userId, title.trim()),
        userId,
      ).catch((err) => console.error("[XRC] storyCreated record failed:", err));
      cacheService.invalidate("stories");
      console.log("✅ Story created:", full.id);
      return full;
    } catch (error) {
      console.error("❌ Create story error:", error);
      throw handleError(error, error.message || "Failed to create story");
    }
  }

  // ==================== DELETE METHODS ====================
  async deletePost(postId, userId) {
    try {
      const { error } = await supabase
        .from("posts")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", postId)
        .eq("user_id", userId);
      if (error) throw error;
      xrcService.writeRecord(
        STREAM_TYPES.XCRC,
        XRC_EVENTS.postDeleted(postId, userId),
        userId,
      ).catch((err) => console.error("[XRC] postDeleted record failed:", err));
      cacheService.invalidate("posts");
      return { success: true };
    } catch (error) {
      throw handleError(error, "Failed to delete post");
    }
  }

  async deleteReel(reelId, userId) {
    try {
      const { error } = await supabase
        .from("reels")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", reelId)
        .eq("user_id", userId);
      if (error) throw error;
      xrcService.writeRecord(
        STREAM_TYPES.XCRC,
        XRC_EVENTS.reelDeleted(reelId, userId),
        userId,
      ).catch((err) => console.error("[XRC] reelDeleted record failed:", err));
      cacheService.invalidate("reels");
      return { success: true };
    } catch (error) {
      throw handleError(error, "Failed to delete reel");
    }
  }

  async deleteStory(storyId) {
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) throw new Error("You must be logged in");
      const { data, error } = await supabase.rpc("delete_own_story", { p_story_id: storyId });
      if (error) throw error;
      if (!data) throw new Error("You do not have permission to delete this story");
      xrcService.writeRecord(
        STREAM_TYPES.XCRC,
        XRC_EVENTS.storyDeleted(storyId, user.id),
        user.id,
      ).catch((err) => console.error("[XRC] storyDeleted record failed:", err));
      cacheService.invalidate("stories");
      return { success: true };
    } catch (error) {
      throw handleError(error, "Failed to delete story");
    }
  }
}

const createService = new CreateService();
export default createService;