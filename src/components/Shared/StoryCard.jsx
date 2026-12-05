import React, { useState } from "react";
import { BookOpen, Clock, Eye, Lock, MoreVertical, Sparkles } from "lucide-react";
import ProfilePreview from "../Shared/ProfilePreview";
import ReactionPanel from "../Shared/ReactionPanel";
import CommentModal from "../Modals/CommentModal";
import ShareModal from "../Modals/ShareModal";
import ParsedText from "../Shared/ParsedText";
import mediaUrlService from "../../services/shared/mediaUrlService";
import JourneyStoryCard from "./JourneyStoryCard";

const ArticleStoryCard = ({
  story,
  currentUser,
  onAuthorClick,
  onUnlock,
  onActionMenu,
  onOpenFull,
  onHashtagClick,
  onMentionClick,
  featured = false,
}) => {
  const [showComments, setShowComments] = useState(false);
  const [showShare, setShowShare] = useState(false);

  const isOwnStory = story.user_id === currentUser?.id;
  const isLocked = story.unlock_cost > 0 && !story.unlocked && !isOwnStory;
  const readingMinutes = Math.max(1, Math.ceil((story.full_content || story.preview || "").split(/\s+/).length / 200));

  const profile = {
    userId: story.user_id,
    author: story.profiles?.full_name || story.author || "Unknown",
    username: story.profiles?.username || story.username || "unknown",
    avatar: story.profiles?.avatar_id
      ? mediaUrlService.getAvatarUrl(story.profiles.avatar_id, 200)
      : null,
    verified: story.profiles?.verified || story.verified || false,
  };

  const coverImageUrl = story.cover_image_id
    ? mediaUrlService.getStoryImageUrl(story.cover_image_id, 800)
    : null;

  const handleMenu = (e) => {
    e.stopPropagation();
    if (onActionMenu) {
      onActionMenu(e, { ...story, type: "story" }, isOwnStory);
    }
  };

  const handleUnlockOrRead = () => {
    if (isLocked) {
      if (onUnlock) onUnlock(story);
    } else {
      if (onOpenFull) onOpenFull(story);
    }
  };

  return (
    <>
      <article className={`story-card${featured ? " featured" : ""}`}>
        <div className="story-header">
          <ProfilePreview
            profile={profile}
            onClick={onAuthorClick}
            size="medium"
          />

          <div className="header-actions">
            <button className="menu-btn" onClick={handleMenu}>
              <MoreVertical size={17} />
            </button>
          </div>
        </div>

        <div className="story-cover" onClick={handleUnlockOrRead} role="button" tabIndex={0} onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") { event.preventDefault(); handleUnlockOrRead(); }
        }}>
            {coverImageUrl ? <img src={coverImageUrl} alt="" className="cover-img" /> : <div className="story-cover-art"><BookOpen size={34} /></div>}
            <div className="cover-gradient" />
            {featured && <strong className="story-cover-title">{story.title}</strong>}
            {isLocked && <div className="lock-badge"><Lock size={14} /><span>Premium</span></div>}
        </div>

        <div className="story-body">
          <h2 className="story-title" onClick={handleUnlockOrRead}>
            {story.title}
          </h2>

          <div className="story-preview-wrapper">
            <p className="story-preview">
              <ParsedText
                text={story.preview}
                onHashtagClick={onHashtagClick}
                onMentionClick={onMentionClick}
              />
              <span className="preview-fade" />
            </p>
          </div>
          <div className="story-card-actions">
            <span className="category-tag">
              <Sparkles size={11} />
              {story.category}
            </span>
            <button
              className={`inline-action-btn ${isLocked ? "locked" : "unlocked"}`}
              onClick={handleUnlockOrRead}
            >
              {isLocked ? (
                <>
                  <Lock size={13} />
                  <span>Unlock for {story.unlock_cost} XEV</span>
                </>
              ) : (
                <>
                  <BookOpen size={14} />
                  <span>Read story</span>
                </>
              )}
            </button>
          </div>
          <div className="story-card-meta">
            <span><Eye size={13} />{(story.views || 0).toLocaleString()} reads</span>
            <span><Clock size={13} />{readingMinutes} min read</span>
            {story.created_at && <time dateTime={story.created_at}>{new Date(story.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</time>}
          </div>
        </div>

        <div className="story-footer">
          <ReactionPanel
            content={{ ...story, type: "story" }}
            currentUser={currentUser}
            onComment={() => setShowComments(true)}
            onShare={() => setShowShare(true)}
            layout="horizontal"
          />
        </div>
      </article>

      {showComments && (
        <CommentModal
          content={{ ...story, type: "story" }}
          currentUser={currentUser}
          onClose={() => setShowComments(false)}
          isMobile={window.innerWidth <= 768}
        />
      )}

      {showShare && (
        <ShareModal
          content={{ ...story, type: "story" }}
          currentUser={currentUser}
          onClose={() => setShowShare(false)}
        />
      )}

      <style>{`
        .story-card {
          padding: 0;
          position: relative;
          border-radius: 16px;
          overflow: hidden;
          background: linear-gradient(145deg, rgba(25,31,21,0.98), rgba(14,18,14,0.98));
          border: 1px solid rgba(132,204,22,0.16);
          box-shadow: 0 8px 26px rgba(0,0,0,0.2);
          margin-bottom: 14px;
          transition: none;
        }
        .story-card:hover {
          border-color: rgba(132,204,22,0.16);
          box-shadow: 0 8px 26px rgba(0,0,0,0.2);
        }
        .story-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 18px 22px 12px;
          gap: 12px;
        }
        .story-cover {
          position: relative;
          cursor: pointer;
          height: 272px;
          overflow: hidden;
          display: grid;
          place-items: center;
          background: linear-gradient(135deg, rgba(79,174,124,0.12), rgba(8,12,8,0.96));
        }
        .story-cover:hover .cover-img {
          transform: scale(1.04);
        }
        .cover-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 0.6s ease;
        }
        .cover-gradient {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(5,8,5,0.08), rgba(5,8,5,0.18) 42%, rgba(5,8,5,0.92));
        }
        .lock-badge {
          position: absolute;
          left: 20px;
          top: 20px;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 8px 13px;
          border-radius: 999px;
          background: rgba(201,162,39,0.16);
          border: 1px solid rgba(201,162,39,0.42);
          color: #e9c95c;
          font-size: calc((12px) + 1px);
          font-weight: 700;
          backdrop-filter: blur(12px);
        }
        .story-body {
          padding: 20px 22px 16px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .story-title {
          font-family: Georgia, "Times New Roman", serif;
          font-size: calc((1.55rem) + 1px);
          line-height: 1.18;
          margin: 0;
          color: #f8fafc;
          letter-spacing: 0;
          cursor: pointer;
          max-width: 100%;
        }
        .story-preview-wrapper {
          position: relative;
          min-height: 0;
        }
        .story-preview {
          margin: 0;
          color: rgba(226,232,220,0.72);
          font-size: calc((0.93rem) + 1px);
          line-height: 1.65;
          max-height: 3.1rem;
          overflow: hidden;
          position: relative;
          z-index: 1;
        }
        .preview-fade {
          content: "";
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          height: 34px;
          background: linear-gradient(180deg, rgba(14,18,14,0), rgba(14,18,14,0.98));
          pointer-events: none;
        }
        .inline-action-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          border: none;
          border-radius: 8px;
          padding: 9px 13px;
          font-size: calc((0.86rem) + 1px);
          font-weight: 700;
          cursor: pointer;
          transition: transform 0.2s ease, box-shadow 0.2s ease, opacity 0.2s ease;
          white-space: nowrap;
        }
        .inline-action-btn:hover {
          transform: translateY(-1px);
        }
        .inline-action-btn.locked {
          color: #e9c95c;
          background: rgba(201,162,39,0.12);
          border: 1px solid rgba(201,162,39,0.3);
          box-shadow: none;
        }
        .inline-action-btn.unlocked {
          color: #d4d4d8;
          background: rgba(255,255,255,0.06);
          border: 1px solid rgba(255,255,255,0.08);
        }
        .story-card-actions {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        .story-card-actions .category-tag {
          min-width: 0;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 9px;
          border: 1px solid rgba(185,245,79,.24);
          border-radius: 999px;
          background: rgba(185,245,79,.07);
          color: #d7f2b4;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: .04em;
          text-transform: uppercase;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .story-card-actions .category-tag svg { flex: none; }
        .story-card-actions .inline-action-btn {
          flex: none;
          min-height: 36px;
          padding: 7px 12px;
          border: 1px solid rgba(185,245,79,.28);
          border-radius: 999px;
          background: rgba(185,245,79,.1);
          color: #d7f2b4;
          font-size: 12px;
          box-shadow: 0 4px 16px rgba(0,0,0,.14);
        }
        .story-card-actions .inline-action-btn:hover {
          background: rgba(185,245,79,.17);
          border-color: rgba(185,245,79,.48);
        }
        .story-card-actions .inline-action-btn.locked {
          color: #e9c95c;
          background: rgba(201,162,39,.12);
          border-color: rgba(201,162,39,.3);
        }
        .story-footer {
          padding: 0 22px 14px;
          border-top: 1px solid rgba(132,204,22,0.1);
        }
        .story-footer .rp-panel {
          margin-top: 0;
          padding: 0;
          gap: 4px;
          min-height: 34px;
        }
        .story-footer .rp-btn,
        .story-footer .rp-stat {
          min-height: 32px;
          padding: 5px 8px;
          border-radius: 7px;
          font-size: calc((12px) + 1px);
        }
        .menu-btn {
          width: 38px;
          height: 38px;
          border: none;
          border-radius: 50%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: rgba(255,255,255,0.06);
          color: #e5e7eb;
          cursor: pointer;
          transition: background 0.2s ease;
        }
        .menu-btn:hover {
          background: rgba(255,255,255,0.12);
        }
        .story-card {
          display: block;
          border: 1px solid #292e28;
          border-radius: 20px;
          background: linear-gradient(180deg,#0b0e0b,#050605);
          box-shadow: 0 16px 42px rgba(0,0,0,.2);
          margin-bottom: 14px;
        }
        .story-card:hover { border-color: rgba(185,245,79,.36); }
        .story-card .story-header { padding: 12px 16px; }
        .story-card .category-tag { padding: 6px 9px; border: 1px solid rgba(185,245,79,.24); background: rgba(185,245,79,.07); color: #d7f2b4; font-size: 10px; }
        .story-card .story-cover { width: 100%; height: auto; min-height: 0; aspect-ratio: 16 / 9; }
        .story-card .story-body { justify-content: center; padding: 16px 18px 12px; }
        .story-card .story-title { font-family: Georgia,'Times New Roman',serif; color: #f0f3ed; font-size: 23px; line-height: 1.18; letter-spacing: -.025em; }
        .story-card .story-title:hover { color: #d7f2b4; }
        .story-card .story-preview { color: #aab1a7; font-size: 13px; line-height: 1.6; max-height: 4.8em; }
        .story-card .preview-fade { display: none; }
        .story-card-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 12px; color: #8d958a; font-size: 10px; }
        .story-card-meta span { display: inline-flex; align-items: center; gap: 5px; }
        .story-card-meta svg { color: #b9f54f; }
        .story-card-meta time { margin-left: auto; }
        .story-cover-art { position: absolute; inset: 0; display: grid; place-items: center; color: rgba(185,245,79,.68); background: radial-gradient(ellipse at 70% 20%,rgba(185,245,79,.26),transparent 40%),linear-gradient(145deg,#283322,#080a08 72%); }
        .story-cover-title { position: absolute; left: 18px; right: 18px; bottom: 17px; z-index: 1; color: #fff; font-family: Georgia,'Times New Roman',serif; font-size: clamp(24px,3vw,34px); line-height: 1.1; text-shadow: 0 2px 18px #000; }
        .story-card.featured { display: block; }
        .story-card.featured .story-header { position: absolute; z-index: 2; top: 0; left: 0; right: 0; background: linear-gradient(180deg,rgba(0,0,0,.55),transparent); }
        .story-card.featured .story-cover { height: auto; min-height: 0; aspect-ratio: 16 / 8; }
        .story-card.featured .story-cover-title { bottom: 20px; left: 24px; right: 24px; }
        .story-card.featured .story-body { padding: 16px 22px 14px; }
        .story-card.featured .story-title { display: none; }
        .story-card .story-footer { padding: 8px 16px; border-top: 1px solid #232821; }
        .story-card .story-footer .rp-panel { gap: 2px; }
        .story-card .story-footer .rp-btn,.story-card .story-footer .rp-stat { padding: 6px 9px; border-radius: 10px; }
        @media (max-width: 640px) {
          .story-card {
            display: block;
            border-radius: 0;
            margin-bottom: 1px;
            border-left: none;
            border-right: none;
          }
          .story-card .story-header { padding: 10px 6px 8px; }
          .story-card .story-cover { height: auto; min-height: 0; aspect-ratio: 16 / 9; }
          .story-card.featured .story-cover { aspect-ratio: 4 / 3; }
          .story-card .story-body,.story-card.featured .story-body { padding: 8px 6px 6px; }
          .story-card .story-body { gap: 4px; }
          .story-card .story-card-actions { margin-top: 0; }
          .story-card .story-card-actions .category-tag {
            height: 26px;
            padding: 0 8px;
            line-height: 1;
            box-sizing: border-box;
          }
          .story-card .story-card-actions .inline-action-btn {
            height: 28px;
            min-height: 28px;
            padding: 0 9px;
            line-height: 1;
          }
          .story-card .story-title { font-size: 21px; }
          .story-card .story-card-meta { gap: 8px; margin-top: 2px; }
          .story-cover-title { left: 14px; right: 14px; bottom: 14px; font-size: 26px; }
          .story-card.featured .story-cover-title { left: 15px; right: 15px; bottom: 15px; }
          .story-card .story-footer { padding: 2px 6px 4px; }
          .story-card .story-footer .rp-panel { min-height: 28px; }
          .story-card .story-footer .rp-btn,
          .story-card .story-footer .rp-stat { min-height: 26px; padding: 3px 6px; }
          .story-header {
            padding: 16px 16px 10px;
          }
          .story-cover {
            height: 228px;
          }
          .story-body {
            padding: 18px 16px 18px;
          }
          .story-title {
            font-size: calc((1.3rem) + 1px);
          }
          .story-preview-wrapper {
            min-height: 0;
          }
          .story-footer {
            padding: 10px 14px 8px;
          }
          .story-footer .rp-btn,
          .story-footer .rp-stat {
            padding-left: 5px;
            padding-right: 5px;
            font-size: calc((11px) + 1px);
          }
        }
      `}</style>
    </>
  );
};

const StoryCard = (props) => props.story?.story_format === "journey"
  ? <JourneyStoryCard {...props} />
  : <ArticleStoryCard {...props} />;

export default StoryCard;
