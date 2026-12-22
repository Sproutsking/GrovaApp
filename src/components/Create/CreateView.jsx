// src/components/Create/CreateView.jsx — v2 DISTRIBUTION FIXED
// ============================================================================
// Fixes vs original:
//  [D1] Debug "Publish blocked" red div REMOVED — it was showing as an error
//       to users whenever inputs were empty, making the app look broken.
//  [D2] PlatformSelector + distribution block added to REEL tab.
//  [D3] PlatformSelector + distribution block added to STORY tab.
//  [D4] useDistribution import path corrected to ../../hooks/useDistribution
//  [D5] distribution.reset() called in clearForm() so state doesn't bleed
//       between tabs after publishing.
//  All business logic, state, handlers, and publish flows UNCHANGED.
// ============================================================================

import React, { useState, useEffect, useRef } from "react";
import {
  Image, Film, BookOpen, Sparkles, DollarSign, Users, Plus, Minus, Loader,
  Infinity, Palette, Save, FileText, CheckCircle, Eye, Lock, Wand2, Type, Music,
  Send, Compass, Upload, ChevronDown,
} from "lucide-react";
import { supabase }       from "../../services/config/supabase";
import createService      from "../../services/create/createService";
import cultureService     from "../../services/explore/cultureService";
import postService        from "../../services/home/postService";
import securityService    from "../../services/security/SecurityService";
import draftsService      from "../../services/drafts/draftsService";
import MediaUploader      from "../MediaUploader/MediaUploader";
import Drafts             from "../Drafts/Drafts";
import CustomCardMaker    from "../MediaUploader/CustomCardMaker";
import { getAutoFontSize, getAutoPadding, getAutoTypo, getLockedTypo } from "../MediaUploader/textCardLayout";
import TemplateLibrary    from "../MediaUploader/TemplateLibrary";
import SmartTextarea      from "../SmartTextarea/SmartTextarea";
import PostPollComposer   from "./PostPollComposer";
import { createPostPollData, validatePostPollDraft } from "../../services/home/postPoll";
import { SoundGalleryProvider, AddSoundButton } from "../Shared/SoundGallery";
import LinkifiedText, { getExternalUrls } from "../Shared/LinkifiedText";
import PostAudiencePicker from "../Shared/PostAudiencePicker";
import useDistribution    from "../../hooks/useDistribution";          // [D4]
import PlatformSelector   from "../Distribution/PlatformSelector";
import DistributionStatus from "../Distribution/DistributionStatus";
import useTrinitylens from "../../hooks/useTrinitylens";
import { useToast } from "../../contexts/ToastContext";
import { consumeIncomingShare } from "../../services/pwa/shareTarget";
import {
  AGRICULTURE_CATEGORIES,
  CULTURE_AGRICULTURE_CATEGORIES,
} from "../../constants/agricultureCategories";

// ── Helper: fire the optimistic publish event ─────────────────────────────────
const dispatchPublish = (item, type, metadata = {}) => {
  window.dispatchEvent(
    new CustomEvent("grova:publish", { detail: { item: { ...item, type }, type, metadata } })
  );
};

const DistributionBlock = ({ label, userId, distribution }) => {
  if (!userId) return null;
  return (
    <div className="form-group">
      <PlatformSelector
        userId={userId}
        onSelection={distribution.setPlatforms}
        selectedPlatforms={distribution.selectedPlatforms}
      />
      {distribution.distributionError && (
        <div style={{ marginTop: 8, padding: "10px 12px", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: 8, fontSize: 13, color: "#f87171" }}>
          {distribution.distributionError}
        </div>
      )}
    </div>
  );
};

const MediaPickerPanel = ({ open, onToggle, children, title = "Add media from your device" }) => (
  <section className="create-media-picker">
    <button
      type="button"
      className="create-media-picker-toggle"
      aria-expanded={open}
      onClick={onToggle}
    >
      <span className="create-media-picker-icon"><Upload size={16} /></span>
      <span className="create-media-picker-copy">
        <strong>{title}</strong>
        <small>{open ? "Choose files or review selected media" : "Open your device media picker"}</small>
      </span>
      <ChevronDown size={16} className={open ? "create-media-picker-chevron open" : "create-media-picker-chevron"} />
    </button>
    {open && (
      <div className="create-media-picker-content">
        <p className="create-media-hint">Choose files from your device; selected images and videos appear below as previews.</p>
        {children}
      </div>
    )}
  </section>
);

const CreateViewContent = ({
  currentUser: initialCurrentUser,
  userId: initialUserId,
  onPublishSuccess,
  onClose,
  activeCreateTab,
  onActiveCreateTabChange,
  registerCreateTabChangeHandler,
}) => {
  const { showToast } = useToast();
  const { activeTrinityLens } = useTrinitylens();
  const [localActiveTab, setLocalActiveTab] = useState("post");
  const activeTab = activeCreateTab || localActiveTab;
  const setActiveTab = (tab) => {
    setLocalActiveTab(tab);
    onActiveCreateTabChange?.(tab);
  };
  const [loading,         setLoading]         = useState(false);
  const [uploadProgress,  setUploadProgress]  = useState(0);
  const [currentUser,     setCurrentUser]     = useState(initialCurrentUser || null);
  const [userProfile,     setUserProfile]     = useState(initialCurrentUser || null);

  const [showDrafts,          setShowDrafts]         = useState(false);
  const [showTemplates,       setShowTemplates]       = useState(false);
  const [currentDraftId,      setCurrentDraftId]      = useState(null);
  const [autoSaving,          setAutoSaving]          = useState(false);
  const [lastSaved,           setLastSaved]           = useState(null);
  const [hasUnsavedChanges,   setHasUnsavedChanges]   = useState(false);
  const [showExitDialog,      setShowExitDialog]      = useState(false);
  const [pendingNavigation,   setPendingNavigation]   = useState(null);
  const [distributedPostId,   setDistributedPostId]   = useState(null);
  const [publishNotice,       setPublishNotice]       = useState("");

  const autoSaveTimer = useRef(null);
  const incomingShareRef = useRef(null);
  const processedShareRef = useRef(null);
  const handleTabChangeRef = useRef(null);

  const [showCustomColorPicker, setShowCustomColorPicker] = useState(false);
  const [customCardColor1,      setCustomCardColor1]      = useState("#07110d");
  const [customCardColor2,      setCustomCardColor2]      = useState("#10251d");
  const [customTextColor,       setCustomTextColor]       = useState("#ffffff");
  const [gradientAngle,         setGradientAngle]         = useState(135);
  const [textAlign,             setTextAlign]             = useState("center");
  const [cardFontSize,          setCardFontSize]          = useState(null);
  const [cardVisualStyle,       setCardVisualStyle]       = useState("signal");

  const postCaptionRef  = useRef(null);
  const postContentRef  = useRef(null);
  const reelCaptionRef  = useRef(null);
  const storyPreviewRef = useRef(null);
  const storyContentRef = useRef(null);

  const [postContent,  setPostContent]  = useState("");
  const [postCaption,  setPostCaption]  = useState("");
  const [postMedia,    setPostMedia]    = useState([]);
  const [postPollDraft, setPostPollDraft] = useState(null);
  const [sharedFiles,  setSharedFiles]  = useState(null);
  const [postCategory, setPostCategory] = useState("General");
  const [postAudience, setPostAudience] = useState("public");
  const [mediaPickerOpen, setMediaPickerOpen] = useState({
    post: false, reel: false, culture: false, story: false,
  });
  const [useTextCard,  setUseTextCard]  = useState(false);
  const [linkDisplayMode, setLinkDisplayMode] = useState("embed");

  const [reelCaption,  setReelCaption]  = useState("");
  const [reelMedia,    setReelMedia]    = useState(null);
  const [reelCategory, setReelCategory] = useState("Entertainment");
  const [reelSound,    setReelSound]    = useState(null);

  const [storyTitle,        setStoryTitle]        = useState("");
  const [storyCategory,     setStoryCategory]     = useState("Folklore");
  const [storyContent,      setStoryContent]      = useState("");
  const [storyPreview,      setStoryPreview]      = useState("");
  const [storyFormat,       setStoryFormat]       = useState("article");
  const [journeyType,       setJourneyType]       = useState("journey");
  const [journeyMomentType, setJourneyMomentType] = useState("happened");
  const [journeyIsLive,     setJourneyIsLive]     = useState(true);
  const [unlockPrice,       setUnlockPrice]       = useState(10);
  const [maxAccesses,       setMaxAccesses]       = useState(1000);
  const [isUnlimitedAccess, setIsUnlimitedAccess] = useState(false);
  const [storyCover,        setStoryCover]        = useState(null);
  const [storyCoverPreview, setStoryCoverPreview] = useState(null);
  const [titleColor,        setTitleColor]        = useState("#ffffff");
  const [textColor,         setTextColor]         = useState("#d4d4d4");

  const [cultureCaption,  setCultureCaption]  = useState("");
  const [cultureMedia,    setCultureMedia]    = useState(null);
  const [cultureCategory, setCultureCategory] = useState("afro-music");

  const effectiveUserId = initialUserId || currentUser?.id || initialCurrentUser?.id;
  const distribution = useDistribution(effectiveUserId);          // [D4]
  const isPublishing = loading || distribution.isDistributing;

  useEffect(() => {
    if (!storyCover) {
      setStoryCoverPreview(null);
      return undefined;
    }
    if (typeof storyCover === "string") {
      setStoryCoverPreview(storyCover);
      return undefined;
    }
    const previewUrl = URL.createObjectURL(storyCover);
    setStoryCoverPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [storyCover]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shareId = params.get("share_target");
    if (!shareId || processedShareRef.current === shareId) return undefined;

    let cancelled = false;
    if (incomingShareRef.current?.id !== shareId) {
      incomingShareRef.current = {
        id: shareId,
        promise: consumeIncomingShare(shareId),
      };
    }

    incomingShareRef.current.promise
      .then((share) => {
        if (cancelled || processedShareRef.current === shareId) return;
        if (!share) {
          throw new Error("The shared content is no longer available.");
        }

        processedShareRef.current = shareId;
        const sharedText = [share.title, share.text, share.url]
          .filter(Boolean)
          .filter((value, index, values) => values.indexOf(value) === index)
          .join("\n\n");
        setPostCaption(sharedText);
        setSharedFiles(share.files || []);
        setMediaPickerOpen((state) => ({ ...state, post: (share.files || []).length > 0 }));
        setHasUnsavedChanges(Boolean(sharedText || share.files?.length));

        params.delete("share_target");
        const query = params.toString();
        window.history.replaceState(
          window.history.state,
          "",
          `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
        );
      })
      .catch((error) => {
        if (!cancelled && processedShareRef.current !== shareId) {
          processedShareRef.current = shareId;
          console.error("[CreateView] Could not load shared content:", error);
          showToast("error", "Could not open shared content", error.message);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [showToast]);

  const cultureCategories = [
    { id: "afro-music", name: "Afro Music" },
    { id: "african-art", name: "African Art" },
    { id: "west-africa", name: "West Africa" },
    { id: "east-africa", name: "East Africa" },
    { id: "south-africa", name: "South Africa" },
    { id: "north-africa", name: "North Africa" },
    { id: "african-food", name: "African Cuisine" },
    { id: "african-fashion", name: "African Fashion" },
    { id: "african-festivals", name: "Festivals" },
    { id: "african-history", name: "History & Heritage" },
    { id: "african-languages", name: "Languages" },
    { id: "african-spirituality", name: "Spirituality" },
    { id: "asian-culture", name: "Asian Culture" },
    { id: "european-culture", name: "European Culture" },
    { id: "americas-culture", name: "Americas Culture" },
    { id: "middle-east", name: "Middle East" },
    { id: "indigenous", name: "Indigenous" },
    { id: "world-music", name: "World Music" },
    { id: "global-food", name: "Global Food" },
    ...CULTURE_AGRICULTURE_CATEGORIES,
  ];

  const postCategories = [
    "General","Technology","Art","Music","Photography","Lifestyle","Food","Travel",
    "Blockchain","Crypto","NFTs","Web3","DeFi","Business","Finance","Health","Fitness",
    "Fashion","Gaming","Sports","Education","Science","Nature","Entertainment","News",
    "Comedy","Beauty","DIY","Parenting","Pets","Politics","Real Estate","Sustainability",
    "Spirituality","Automotive","Books","Movies", ...AGRICULTURE_CATEGORIES,
  ];
  const reelCategories = [
    "Entertainment","Comedy","Education","Music","Dance","Fashion","Fitness","Gaming",
    "Crypto News","Tech Reviews","Tutorials","Vlogs","Travel","Food","Sports",
    "Art & Design","Blockchain","NFT Showcase","Web3","Lifestyle","Beauty","DIY",
    "Challenges","Pranks","Animals","Nature","Science","ASMR","Magic","Dance Covers",
    ...AGRICULTURE_CATEGORIES,
  ];
  const modePostCategoryBase = activeTrinityLens === "gaming"
    ? ["Gaming", "Esports", "Game Guides", "Game Reviews", "Gaming News"]
    : activeTrinityLens === "web3"
      ? ["Web3", "Blockchain", "DeFi", "DAOs", "Crypto News"]
      : activeTrinityLens === "streaming"
        ? ["Stream Events", "Creator Updates", "Community Moments", "Clips", "Collaboration"]
      : postCategories;
  const modeReelCategoryBase = activeTrinityLens === "gaming"
    ? ["Gaming", "Esports", "Game Clips", "Game Guides", "Live Highlights"]
    : activeTrinityLens === "web3"
      ? ["Web3", "Crypto News", "Token Analysis", "NFT Showcase", "Protocol Updates"]
      : activeTrinityLens === "streaming"
        ? ["Live Highlights", "Stream Clips", "Event Recaps", "Creator Tips", "Community Moments"]
      : reelCategories;
  const modePostCategories = [...new Set([...modePostCategoryBase, ...AGRICULTURE_CATEGORIES])];
  const modeReelCategories = [...new Set([...modeReelCategoryBase, ...AGRICULTURE_CATEGORIES])];
  useEffect(() => {
    setPostCategory(modePostCategories[0]);
    setReelCategory(modeReelCategories[0]);
  }, [activeTrinityLens]);
  const storyCategories = [
    "Folklore","Life Journey","Philosophy","Innovation","Romance","Adventure","Mystery",
    "Wisdom","Crypto Stories","Blockchain Tales","Tech Fiction","Entrepreneurship",
    "Success Stories","Historical","Fantasy","Thriller","Horror","Biography","Memoir",
    "Self-Help","Poetry","Drama","Comedy","Satire","Dystopian","Utopian",
    ...AGRICULTURE_CATEGORIES,
  ];
  const titleColors = [
    { name: "White",  value: "#ffffff" }, { name: "Green",  value: "#84cc16" },
    { name: "Lime",   value: "#bef264" }, { name: "Gold",   value: "#fbbf24" },
    { name: "Amber",  value: "#f59e0b" }, { name: "Orange", value: "#f97316" },
    { name: "Red",    value: "#ef4444" }, { name: "Rose",   value: "#f43f5e" },
    { name: "Pink",   value: "#ec4899" },
  ];
  const textColors = [
    { name: "Light Gray",   value: "#d4d4d4" }, { name: "White",        value: "#ffffff" },
    { name: "Gray",         value: "#a3a3a3" }, { name: "Slate",        value: "#94a3b8" },
    { name: "Light Green",  value: "#bef264" }, { name: "Light Lime",   value: "#d9f99d" },
    { name: "Light Yellow", value: "#fde047" }, { name: "Light Amber",  value: "#fcd34d" },
    { name: "Light Orange", value: "#fdba74" },
  ];

  useEffect(() => {
    if (initialCurrentUser) {
      setCurrentUser(initialCurrentUser);
      setUserProfile(initialCurrentUser);
    } else if (initialUserId) {
      loadUser();
    } else {
      loadUser();
    }

    return () => { if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current); };
  }, [initialCurrentUser, initialUserId]);

  useEffect(() => {
    const hasContent =
      (activeTab === "post" && (postContent.trim() || postCaption.trim() || postMedia.length > 0 || postPollDraft)) ||
      (activeTab === "reel" && (reelCaption.trim() || reelMedia)) ||
      (activeTab === "story" && (storyTitle.trim() || storyPreview.trim() || storyContent.trim())) ||
      (activeTab === "culture" && (cultureCaption.trim() || cultureMedia));
    setHasUnsavedChanges(hasContent);
    if (hasContent && currentUser) {
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = setTimeout(() => handleAutoSave(), 5000);
    }
  }, [ // eslint-disable-line
    activeTab, postContent, postCaption, postMedia, postPollDraft,
    reelCaption, reelMedia, storyTitle, storyPreview, storyContent,
    cultureCaption, cultureMedia,
    postCategory, reelCategory, storyCategory, cultureCategory,
    postAudience, unlockPrice, maxAccesses, isUnlimitedAccess, titleColor, textColor, currentUser,
  ]);

  const loadUser = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setCurrentUser(user);
        const { data: profile } = await supabase
          .from("profiles")
          .select("id, full_name, username, avatar_id, verified")
          .eq("id", user.id)
          .maybeSingle();
        setUserProfile(profile || { id: user.id });
      }
    } catch (err) { console.error("CreateView: failed to load user:", err); }
  };

  const handleAutoSave = async () => {
    if (!hasUnsavedChanges || !currentUser) return;
    try {
      setAutoSaving(true);
      const draftData = { contentType: activeTab, title: getDraftTitle() };
      if (currentDraftId) draftData.draftId = currentDraftId;
      if (activeTab === "post") {
        draftData.content  = useTextCard ? postContent : postCaption;
        draftData.category = postCategory;
        draftData.postAudience = postAudience;
        draftData.isTextCard = useTextCard;
        draftData.caption = postCaption;
        draftData.postPollData = postPollDraft;
      } else if (activeTab === "reel") {
        draftData.caption  = reelCaption;
        draftData.category = reelCategory;
      } else if (activeTab === "story") {
        draftData.storyTitle  = storyTitle;
        draftData.preview     = storyPreview;
        draftData.content     = storyContent;
        draftData.category    = storyCategory;
        draftData.unlockCost  = unlockPrice;
        draftData.maxAccesses = isUnlimitedAccess ? 999999 : maxAccesses;
        draftData.titleColor  = titleColor;
        draftData.textColor   = textColor;
      } else if (activeTab === "culture") {
        draftData.caption  = cultureCaption;
        draftData.category = cultureCategory;
      }
      const savedDraft = await draftsService.saveDraft(draftData, currentUser.id);
      setCurrentDraftId(savedDraft.id);
      setLastSaved(new Date());
    } catch (err) { console.error("Auto-save failed:", err); }
    finally { setAutoSaving(false); }
  };

  const handleManualSave = async () => {
    if (!hasUnsavedChanges || !currentUser) return;
    try { setAutoSaving(true); await handleAutoSave(); }
    finally { setAutoSaving(false); }
  };

  const getDraftTitle = () => {
    if (activeTab === "story" && storyTitle) return storyTitle;
    if (activeTab === "reel"  && reelCaption) return reelCaption.substring(0, 50) || "Untitled Reel";
    if (activeTab === "culture" && cultureCaption) return cultureCaption.substring(0, 50) || "Untitled Culture";
    if (activeTab === "post"  && (postContent || postCaption))
      return (useTextCard ? postContent : postCaption).substring(0, 50) || "Untitled Post";
    if (activeTab === "post" && postPollDraft?.question?.trim())
      return postPollDraft.question.trim().substring(0, 50);
    return `Untitled ${activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}`;
  };

  const handlePostMediaReady = (mediaData) => setPostMedia(mediaData.items);

  const handleReelMediaReady = (mediaData) => {
    if (!mediaData) return;
    if ((mediaData.type === "video" || mediaData.type === "created") && mediaData.url) {
      setReelMedia({ type: "created", url: mediaData.url, duration: mediaData.duration || null });
      return;
    }
    if (mediaData.items?.length === 1) {
      const item = mediaData.items[0];
      if (item.url && typeof item.url === "string" && item.url.startsWith("http")) {
        setReelMedia({ type: "created", url: item.url, duration: item.duration || null });
      } else if (item.file) {
        setReelMedia({ type: "items", items: mediaData.items });
      }
      return;
    }
    if (mediaData.url && typeof mediaData.url === "string" && mediaData.url.startsWith("http")) {
      setReelMedia({ type: "created", url: mediaData.url, duration: mediaData.duration || null });
      return;
    }
    if (mediaData.items?.length > 1) {
      setReelMedia({ type: "items", items: mediaData.items });
    }
  };

  const handleCultureMediaReady = (mediaData) => {
    if (!mediaData) return;
    if (mediaData.items?.length === 0) {
      setCultureMedia(null);
      return;
    }
    if ((mediaData.type === "video" || mediaData.type === "created") && mediaData.url) {
      setCultureMedia({
        type: "created",
        url: mediaData.url,
        mediaType: mediaData.type === "video" || mediaData.type === "created" ? "video" : mediaData.type,
        duration: mediaData.duration || null,
      });
      return;
    }
    if (mediaData.items?.length === 1) {
      const item = mediaData.items[0];
      if (item.url && typeof item.url === "string" && item.url.startsWith("http")) {
        setCultureMedia({ type: "created", url: item.url, mediaType: item.type, duration: item.duration || null });
      } else if (item.file) {
        setCultureMedia({ type: "items", items: mediaData.items });
      }
      return;
    }
    if (mediaData.url && typeof mediaData.url === "string" && mediaData.url.startsWith("http")) {
      setCultureMedia({ type: "created", url: mediaData.url, mediaType: mediaData.type, duration: mediaData.duration || null });
      return;
    }
    if (mediaData.items?.length > 0) {
      setCultureMedia({ type: "items", items: mediaData.items });
    }
  };

  // [D5] Added distribution.reset() so selected platforms don't bleed between publishes
  const clearForm = () => {
    if (activeTab === "post") {
      setPostContent(""); setPostCaption(""); setPostMedia([]);
      setPostPollDraft(null);
      setPostCategory("General"); setPostAudience("public"); setUseTextCard(false);
      setLinkDisplayMode("embed");
      setTextAlign("center"); setCardFontSize(null);
      setCustomCardColor1("#07110d"); setCustomCardColor2("#10251d");
      setCustomTextColor("#ffffff"); setGradientAngle(135);
      setCardVisualStyle("signal");
    } else if (activeTab === "reel") {
      setReelCaption(""); setReelMedia(null); setReelCategory("Entertainment"); setReelSound(null);
    } else if (activeTab === "story") {
      setStoryTitle(""); setStoryCategory("Folklore");
      setStoryContent(""); setStoryPreview("");
      setStoryFormat("article"); setJourneyType("journey");
      setJourneyMomentType("happened"); setJourneyIsLive(true);
      setUnlockPrice(10); setMaxAccesses(1000);
      setIsUnlimitedAccess(false); setStoryCover(null);
      setTitleColor("#ffffff"); setTextColor("#d4d4d4");
    } else if (activeTab === "culture") {
      setCultureCaption(""); setCultureMedia(null); setCultureCategory("afro-music");
    }
    setHasUnsavedChanges(false);
    setCurrentDraftId(null);
    setLastSaved(null);
    if (distribution?.clearState) {
      distribution.clearState();
    } else if (distribution?.reset) {
      distribution.reset();
    }
    window.dispatchEvent(new CustomEvent("clearMediaUploader"));
  };

  const handleTabChange = (newTab) => {
    if (newTab === activeTab) return;
    if (hasUnsavedChanges) {
      setPendingNavigation(() => () => { clearForm(); setActiveTab(newTab); });
      setShowExitDialog(true);
    } else {
      clearForm(); setActiveTab(newTab);
    }
  };
  handleTabChangeRef.current = handleTabChange;

  useEffect(() => {
    if (!registerCreateTabChangeHandler) return undefined;
    const requestTabChange = (tab) => handleTabChangeRef.current?.(tab);
    registerCreateTabChangeHandler(requestTabChange);
    return () => registerCreateTabChangeHandler(null);
  }, [registerCreateTabChangeHandler]);

  const handlePostContentChange = (e) => {
    const val = e.target.value;
    if (useTextCard) {
      const wc = val.trim().split(/\s+/).filter((w) => w.length > 0).length;
      if (wc > 40) return;
    }
    setPostContent(val);
  };

  const postLinkSource = useTextCard ? postContent : postCaption;
  const hasPostLink = /https?:\/\/[^\s]+/i.test(postLinkSource);
  const cardPreviewUrl = useTextCard ? getExternalUrls(postContent)[0] || "" : "";

  const previewTypo = cardFontSize !== null
    ? { fontSize: cardFontSize, ...getLockedTypo(cardFontSize) }
    : getAutoTypo(postContent);

  // ── PUBLISH: POST ─────────────────────────────────────────────────────────
  const handlePublishPost = async () => {
    try {
      setLoading(true);
      setDistributedPostId(null);
      if (securityService?.updateActivity) securityService.updateActivity();
      if (!currentUser || !userProfile) throw new Error("Please complete your profile setup");

      let postData;
      if (useTextCard) {
        if (!postContent.trim()) throw new Error("Text card requires content");
        postData = {
          content: postContent.trim(), images: [], videos: [],
          category: postCategory, isTextCard: true,
          textCardMetadata: {
            gradient:  `linear-gradient(${gradientAngle}deg, ${customCardColor1} 0%, ${customCardColor2} 100%)`,
            textColor: customTextColor, edgeStyle: "none", align: textAlign, fontSize: cardFontSize,
            visualStyle: cardVisualStyle,
          },
          cardCaption: postCaption.trim() || null,
          linkDisplayMode,
        };
      } else {
        const validPoll = validatePostPollDraft(postPollDraft).valid && Boolean(postPollDraft);
        if (!postCaption.trim() && postMedia.length === 0 && !validPoll)
          throw new Error("Add a caption, media, or a complete poll to publish.");
        const imagesToUpload = postMedia.filter((m) => m.type === "image").map((m) => m.file);
        const videosToUpload = postMedia.filter((m) => m.type === "video").map((m) => m.file);
        postData = {
          content: postCaption.trim() || null, images: imagesToUpload,
            videos: videosToUpload, category: postCategory, isTextCard: false,
            linkDisplayMode,
        };
      }

      if (postPollDraft) postData.pollData = createPostPollData(postPollDraft);
      const newPost = await createService.createPost({ ...postData, audience: postAudience }, currentUser.id);
      dispatchPublish(newPost, "post");
      if (onPublishSuccess) onPublishSuccess(newPost, "post");
      setDistributedPostId(newPost.id);
      setPublishNotice("Post published successfully");
      window.setTimeout(() => setPublishNotice(""), 3500);

      await distributeCreatedContent("post", newPost);

      if (currentDraftId) await draftsService.deleteDraft(currentDraftId, currentUser.id).catch(() => {});
      clearForm();
    } catch (err) {
      console.error("Failed to publish post:", err);
      showToast({ type: "error", message: "Failed to publish post", description: err.message || "Please try again." });
    } finally { setLoading(false); }
  };

  // ── PUBLISH: REEL ─────────────────────────────────────────────────────────
  const handlePublishReel = async () => {
    try {
      setLoading(true); setUploadProgress(0);
      if (securityService?.updateActivity) securityService.updateActivity();
      if (!currentUser || !userProfile) throw new Error("Please complete your profile setup");
      if (!reelMedia) throw new Error("Video is required");

      let videoToUpload;
      if (reelMedia.type === "created" && reelMedia.url) {
        videoToUpload = reelMedia.url;
      } else if (reelMedia.type === "items" && reelMedia.items?.length === 1) {
        const item = reelMedia.items[0];
        videoToUpload = (item.url && item.url.startsWith("http")) ? item.url : item.file;
      } else if (reelMedia.type === "items" && reelMedia.items?.length > 1) {
        throw new Error("Please use the reel creator to combine your clips into one video first");
      }
      if (!videoToUpload) throw new Error("Could not resolve video. Please re-attach your video and try again.");

      const newReel = await createService.createReel(
        {
          video: videoToUpload,
          caption: reelCaption.trim(),
          music: reelSound?.name || "Original Audio",
          soundtrack: reelSound ? {
            url: reelSound.url,
            startSec: reelSound.startSec,
            songVol: reelSound.songVol,
            videoVol: reelSound.videoVol,
          } : null,
          category: reelCategory,
        },
        currentUser.id,
        (progress) => setUploadProgress(progress)
      );
      dispatchPublish(newReel, "reel");
      if (onPublishSuccess) onPublishSuccess(newReel, "reel");

      await distributeCreatedContent("reel", newReel);

      if (currentDraftId) await draftsService.deleteDraft(currentDraftId, currentUser.id).catch(() => {});
      clearForm(); setUploadProgress(0);
    } catch (err) {
      console.error("Failed to publish reel:", err);
      showToast({ type: "error", message: "Failed to publish reel", description: err.message || "Please try again." });
    } finally { setLoading(false); }
  };

  // ── PUBLISH: STORY ────────────────────────────────────────────────────────
  const handlePublishStory = async () => {
    try {
      setLoading(true);
      if (securityService?.updateActivity) securityService.updateActivity();
      if (!currentUser || !userProfile) throw new Error("Please complete your profile setup");
      if (!storyTitle.trim()) throw new Error("Story title is required");
      if (storyTitle.trim().length < 3 || storyTitle.trim().length > 200)
        throw new Error("Story title must be between 3 and 200 characters");
      if (!storyPreview.trim()) throw new Error("Story preview is required");
      if (storyPreview.trim().length < 10 || storyPreview.trim().length > 500)
        throw new Error("Story preview must be between 10 and 500 characters");
      if (!storyContent.trim()) throw new Error("Story content is required");

      const newStory = await createService.createStory(
        {
          title:       storyTitle.trim(),
          preview:     storyPreview.trim(),
          fullContent: storyContent.trim(),
          coverImage:  storyCover,
          category:    storyCategory,
          storyFormat,
          journeyType,
          journeyFirstMomentType: journeyMomentType,
          isJourneyLive: journeyIsLive,
          unlockCost:  storyFormat === "journey" ? 0 : unlockPrice,
          maxAccesses: isUnlimitedAccess ? 999999 : maxAccesses,
          titleColor,
          textColor,
        },
        currentUser.id
      );
      dispatchPublish(newStory, "story");
      if (onPublishSuccess) onPublishSuccess(newStory, "story");

      await distributeCreatedContent("story", newStory);

      if (currentDraftId) await draftsService.deleteDraft(currentDraftId, currentUser.id).catch(() => {});
      clearForm();
    } catch (err) {
      console.error("Failed to publish story:", err);
      showToast({ type: "error", message: "Failed to publish story", description: err.message || "Please try again." });
    } finally { setLoading(false); }
  };

  const handlePublishCulture = async () => {
    try {
      setLoading(true); setUploadProgress(0);
      if (securityService?.updateActivity) securityService.updateActivity();
      if (!currentUser || !userProfile) throw new Error("Please complete your profile setup");
      if (!cultureCaption.trim()) throw new Error("Caption is required");
      if (!cultureMedia) throw new Error("Image or video is required");

      let mediaToUpload;
      let mediaType;
      if (cultureMedia.type === "created" && cultureMedia.url) {
        mediaToUpload = cultureMedia.url;
        mediaType = cultureMedia.mediaType || "video";
      } else if (cultureMedia.type === "items" && cultureMedia.items?.length > 0) {
        const item = cultureMedia.items[0];
        mediaToUpload = (item.url && item.url.startsWith("http")) ? item.url : item.file;
        mediaType = item.type;
      }
      if (!mediaToUpload) throw new Error("Could not resolve media. Please re-attach and try again.");

      const category = (await cultureService.getCategories()).find((item) => item.slug === cultureCategory);
      if (!category) {
        throw new Error("The selected Culture category is unavailable. Choose an active category and try again.");
      }

      const newPost = await createService.createPost({
        content: cultureCaption.trim(),
        images: mediaType === "image" ? [mediaToUpload] : [],
        videos: mediaType === "video" ? [mediaToUpload] : [],
        category: "Culture",
        isTextCard: false,
        audience: "public",
      }, currentUser.id);
      try {
        await cultureService.tagContentToCulture("post", newPost.id, category.id, currentUser.id);
      } catch (tagError) {
        try {
          await postService.deletePost(newPost.id);
        } catch (cleanupError) {
          throw new Error(
            `Culture category tagging failed (${tagError.message || "unknown error"}), and the post could not be removed (${cleanupError.message || "unknown error"}).`
          );
        }
        throw new Error(`Could not add the post to its Culture category: ${tagError.message || "unknown error"}`);
      }
      dispatchPublish(newPost, "culture", { categorySlug: cultureCategory });
      if (onPublishSuccess) onPublishSuccess(newPost, "culture", { categorySlug: cultureCategory });

      await distributeCreatedContent("post", newPost);

      if (currentDraftId) await draftsService.deleteDraft(currentDraftId, currentUser.id).catch(() => {});
      clearForm(); setUploadProgress(0);
    } catch (err) {
      console.error("Failed to publish culture post:", err);
      showToast({ type: "error", message: "Failed to publish culture post", description: err.message || "Please try again." });
    } finally { setLoading(false); }
  };

  const handleCoverUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast({ type: "error", message: "Cover image is too large", description: "Choose an image under 5 MB." });
      e.target.value = "";
      return;
    }
    setStoryCover(file);
  };

  const distributeCreatedContent = async (contentType, item) => {
    if (!distribution.selectedPlatforms.length) return;
    try {
      const result = contentType === "post"
        ? await distribution.distributePost(item.id)
        : await distribution.distributeContent(contentType, item.id);
      const billingWarnings = (result?.results || []).filter((entry) => entry.billingWarning);
      if (billingWarnings.length) {
        showToast({
          type: "warning",
          message: "X post published; EP settlement is pending",
          description: billingWarnings.map((entry) => entry.billingWarning).join("\n"),
        });
      }
      if (result && !result.success) {
        const failed = (result.results || []).filter((entry) => !entry.ok);
        const failedPlatforms = failed.map((entry) => entry.platform);
        const manualShareLinks = failed
          .filter((entry) => entry.deepLink?.url)
          .map((entry) => `${entry.platform}: ${entry.deepLink.url}`);
        showToast({
          type: "error",
          message: `${contentType[0].toUpperCase()}${contentType.slice(1)} published, but some destinations failed`,
          description: [
            failedPlatforms.length ? `Could not publish to: ${failedPlatforms.join(", ")}` : "Check the destination connection and try again.",
            ...manualShareLinks,
          ].join("\n"),
        });
      }
    } catch (error) {
      showToast({
        type: "error",
        message: `${contentType[0].toUpperCase()}${contentType.slice(1)} published, but distribution failed`,
        description: error.message || "Check your linked platforms and try again.",
      });
    }
  };

  const handleSaveDraft = async () => {
    try {
      setAutoSaving(true); await handleAutoSave();
      setShowExitDialog(false);
      if (pendingNavigation) { pendingNavigation(); setPendingNavigation(null); }
    } catch (err) { console.error("Failed to save draft:", err); }
    finally { setAutoSaving(false); }
  };

  const handleDiscardDraft = async () => {
    if (currentDraftId) {
      try { await draftsService.deleteDraft(currentDraftId, currentUser.id); } catch {}
    }
    clearForm(); setShowExitDialog(false);
    if (pendingNavigation) { pendingNavigation(); setPendingNavigation(null); }
  };

  const handleLoadDraft = (draft) => {
    setActiveTab(draft.content_type);
    setCurrentDraftId(draft.id);
    if (draft.content_type === "post") {
      setPostContent(draft.post_content   || "");
      setPostCaption(draft.post_caption || (!draft.post_is_text_card ? draft.post_content || "" : ""));
      setUseTextCard(Boolean(draft.post_is_text_card));
      setPostCategory(draft.post_category || "General");
      setPostAudience(draft.post_audience || "public");
      setPostPollDraft(draft.post_poll_data || null);
    } else if (draft.content_type === "reel") {
      setReelCaption(draft.reel_caption   || "");
      setReelCategory(draft.reel_category || "Entertainment");
    } else if (draft.content_type === "story") {
      setStoryTitle(draft.story_title         || "");
      setStoryPreview(draft.story_preview     || "");
      setStoryContent(draft.story_content     || "");
      setStoryCategory(draft.story_category   || "Folklore");
      setUnlockPrice(draft.story_unlock_cost  || 10);
      setMaxAccesses(draft.story_max_accesses || 1000);
      setIsUnlimitedAccess(draft.story_max_accesses >= 999999);
      setTitleColor(draft.story_title_color   || "#ffffff");
      setTextColor(draft.story_text_color     || "#d4d4d4");
    } else if (draft.content_type === "culture") {
      setCultureCaption(draft.culture_caption || "");
      setCultureCategory(draft.culture_category || "trending");
    }
    setShowDrafts(false);
    setHasUnsavedChanges(true);
    setLastSaved(new Date(draft.updated_at));
  };

  const formatLastSaved = () => {
    if (!lastSaved) return null;
    const diffMins = Math.floor((new Date() - lastSaved) / 60000);
    if (diffMins < 1)   return "Saved just now";
    if (diffMins === 1) return "Saved 1 minute ago";
    if (diffMins < 60)  return `Saved ${diffMins} minutes ago`;
    return `Saved at ${lastSaved.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  };

  const handleSelectTemplate = (template) => {
    const config = template?.config || {};
    if (template?.type === "post") {
      setActiveTab("post");
      if (config.textCard) {
        setUseTextCard(true);
        setPostContent("");
      }
      if (modePostCategories.includes(template.category)) setPostCategory(template.category);
    } else if (template?.type === "reel") {
      setActiveTab("reel");
      if (modeReelCategories.includes(template.category)) setReelCategory(template.category);
      setMediaPickerOpen((state) => ({ ...state, reel: true }));
    } else if (template?.type === "story") {
      setActiveTab("story");
      if (storyCategories.includes(template.category)) setStoryCategory(template.category);
      if (!storyTitle.trim()) setStoryTitle(template.name || "");
      if (config.structure === "three-act" && !storyContent.trim()) {
        setStoryContent("Beginning\n\nTurning point\n\nResolution");
      }
      if (!storyPreview.trim() && template.description) setStoryPreview(template.description);
    }
    setHasUnsavedChanges(true);
    setShowTemplates(false);
  };

  const cardGradient  = `linear-gradient(${gradientAngle}deg, ${customCardColor1} 0%, ${customCardColor2} 100%)`;
  return (
    <>
      <div className="create-studio-wrapper">

        {/* ── HEADER ── */}
        <div className="studio-header">
          <div className="studio-heading">
            <div className="studio-kicker"><span className="studio-live-dot" /> XEEVIA / CREATOR STUDIO</div>
            <h1 className="studio-title">Create something worth sharing</h1>
          </div>
          <div className="studio-header-actions">
            <button className="drafts-btn" onClick={() => setShowDrafts(true)}>
              <FileText size={14} /><span>My Drafts</span>
            </button>
            <button className="drafts-btn" onClick={() => setShowTemplates(true)}>
              <Sparkles size={14} /><span>Templates</span>
            </button>
            <button className="save-draft-btn studio-save-btn" onClick={handleManualSave} disabled={!hasUnsavedChanges || autoSaving}>
              {autoSaving
                ? <><Loader size={14} className="spinner" /><span>Saving…</span></>
                : <><Save size={14} /><span>Save Draft</span></>}
            </button>
          </div>

          {lastSaved && !autoSaving && (
            <div className="auto-save-status">
              <CheckCircle size={12} /><span>{formatLastSaved()}</span>
            </div>
          )}
        </div>

        {/* ── UPLOAD PROGRESS ── */}
        {uploadProgress > 0 && uploadProgress < 100 && (
          <div className="upload-progress-bar">
            <div className="upload-progress-fill" style={{ width: `${uploadProgress}%` }} />
          </div>
        )}

        {/* ── TABS ── */}
        <div className="content-tabs" role="tablist" aria-label="Choose content type">
          <button role="tab" aria-selected={activeTab === "post"} className={`content-tab${activeTab === "post"  ? " active" : ""}`} onClick={() => handleTabChange("post")}>
            <Image size={16} /><span><strong>Post</strong></span>
          </button>
          <button role="tab" aria-selected={activeTab === "reel"} className={`content-tab${activeTab === "reel"  ? " active" : ""}`} onClick={() => handleTabChange("reel")}>
            <Film size={16} /><span><strong>Reel</strong></span>
          </button>
          <button role="tab" aria-selected={activeTab === "culture"} className={`content-tab${activeTab === "culture" ? " active" : ""}`} onClick={() => handleTabChange("culture")}>
            <Compass size={16} /><span><strong>{activeTrinityLens === "streaming" ? "Events" : "Culture"}</strong></span>
          </button>
          <button role="tab" aria-selected={activeTab === "story"} className={`content-tab${activeTab === "story" ? " active" : ""}`} onClick={() => handleTabChange("story")}>
            <BookOpen size={16} /><span><strong>Story</strong></span>
          </button>
        </div>

        {/* ════ POST TAB ════ */}
        {activeTab === "post" && (
          <div className="create-form">

            <div className="form-group create-post-type-group">
              <label className="form-label"><Wand2 size={12} /> Post Type</label>
              <div className="post-type-toggle">
                <button className={`toggle-btn${!useTextCard ? " active" : ""}`}
                  onClick={() => { setUseTextCard(false); setPostContent(""); }} disabled={loading}>
                  Regular Post
                </button>
                <button className={`toggle-btn${useTextCard ? " active" : ""}`}
                  onClick={() => { setUseTextCard(true); setPostContent(""); }} disabled={loading}>
                  Text Card
                </button>
              </div>
            </div>

            {useTextCard && (
              <>
                <div className="form-group">
                  <label className="form-label"><Palette size={12} /> Card Designer</label>
                  <button className="custom-card-trigger" onClick={() => setShowCustomColorPicker(true)} disabled={loading}>
                    <Wand2 size={16} /><span>Open Card Designer</span>
                  </button>
                </div>

                <div className="form-group">
                  <div
                    className={`text-card-preview-studio${cardVisualStyle === "signal" ? " text-card-preview-studio--signal" : ""}`}
                    style={{ background: cardGradient, "--cp-auto-padding": getAutoPadding(postContent) }}
                  >
                    {cardVisualStyle === "signal" && <div className="text-card-preview-atmosphere" aria-hidden="true" />}
                    {cardVisualStyle === "signal" && <div className="text-card-preview-frame" aria-hidden="true" />}
                    <p style={{
                      fontSize:    cardFontSize === null ? undefined : `calc(${previewTypo.fontSize}px + 1px)`,
                      "--cp-auto-font-size": getAutoFontSize(postContent),
                      "--cp-auto-font-fallback": `${previewTypo.fontSize + 1}px`,
                      textAlign,
                      color:       customTextColor,
                      fontWeight:  previewTypo.fontWeight,
                      lineHeight:  previewTypo.lineHeight,
                      letterSpacing: previewTypo.letterSpacing,
                      margin:      0,
                      wordBreak:   "break-word",
                      textShadow:  "0 2px 10px rgba(0,0,0,0.3)",
                      transition:  "font-size 0.2s ease",
                    }}>
                      {postContent || "Your text here…"}
                    </p>
                  </div>
                  {cardFontSize !== null && (
                    <div style={{ textAlign: "right", fontSize: "calc((10px) + 1px)", color: "#444", marginTop: "3px" }}>
                      Font locked at {cardFontSize}px ·{" "}
                      <button onClick={() => setCardFontSize(null)} style={{ background: "none", border: "none", color: "#84cc16", fontSize: "calc((10px) + 1px)", cursor: "pointer", padding: 0, fontFamily: "inherit" }}>
                        Reset to Auto
                      </button>
                    </div>
                  )}
                </div>

                {cardPreviewUrl && (
                  <div className="card-post-link-preview" aria-label="Card post link preview">
                    <LinkifiedText previewOnly>{cardPreviewUrl}</LinkifiedText>
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label"><Type size={12} /> Card Text (max 40 words)</label>
                  <SmartTextarea
                    value={postContent}
                    onChange={handlePostContentChange}
                    onInsert={(val) => {
                      const wc = val.trim().split(/\s+/).filter((w) => w.length > 0).length;
                      if (wc <= 40) setPostContent(val);
                    }}
                    placeholder="Enter text for your card…"
                    rows={3}
                    disabled={loading}
                    maxWords={40}
                    textareaRef={postContentRef}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label"><Sparkles size={12} /> Caption (Optional)</label>
                  <SmartTextarea
                    value={postCaption}
                    onChange={(e) => setPostCaption(e.target.value)}
                    onInsert={setPostCaption}
                    placeholder="Add an optional caption…"
                    rows={3}
                    disabled={loading}
                    textareaRef={postCaptionRef}
                  />
                </div>
              </>
            )}

            {!useTextCard && (
              <>
                <div className="form-group">
                  <label className="form-label"><Sparkles size={12} /> Caption</label>
                  <SmartTextarea
                    value={postCaption}
                    onChange={(e) => setPostCaption(e.target.value)}
                    onInsert={setPostCaption}
                    placeholder="Share your thoughts, ideas, or moments…"
                    rows={5}
                    disabled={loading}
                    textareaRef={postCaptionRef}
                  />
                </div>
                <div className="form-group create-reel-sound-group">
                  <label className="form-label"><Music size={12} /> Sound</label>
                  <AddSoundButton
                    context="reel"
                    onSoundSelected={setReelSound}
                    hasSound={Boolean(reelSound)}
                    soundName={reelSound?.name}
                  />
                  {reelSound?.url && (
                    <audio className="create-reel-sound-preview" controls preload="none" src={reelSound.url}>
                      Your browser does not support audio playback.
                    </audio>
                  )}
                </div>
                <div className="form-group">
                  <MediaPickerPanel
                    open={mediaPickerOpen.post}
                    onToggle={() => setMediaPickerOpen((state) => ({ ...state, post: !state.post }))}
                    title="Recent media & uploads"
                  >
                    <MediaUploader
                      onMediaReady={handlePostMediaReady}
                      maxItems={10}
                      allowMixed={true}
                      defaultType="mixed"
                      incomingFiles={sharedFiles}
                    />
                  </MediaPickerPanel>
                </div>
              </>
            )}

            <div className="form-group">
              <PostPollComposer value={postPollDraft} onChange={setPostPollDraft} disabled={loading} />
            </div>

            {hasPostLink && (
              <div className="form-group">
                <label className="form-label"><Sparkles size={12} /> Link presentation</label>
                <div className="post-type-toggle" role="group" aria-label="Link presentation">
                  <button
                    type="button"
                    className={`toggle-btn${linkDisplayMode === "string" ? " active" : ""}`}
                    onClick={() => setLinkDisplayMode("string")}
                    disabled={loading}
                  >
                    Show as link
                  </button>
                  <button
                    type="button"
                    className={`toggle-btn${linkDisplayMode === "embed" ? " active" : ""}`}
                    onClick={() => setLinkDisplayMode("embed")}
                    disabled={loading}
                  >
                    Link + preview
                  </button>
                </div>
                <small style={{ display: "block", marginTop: 7, color: "rgba(255,255,255,.52)", fontSize: 12 }}>
                  Viewers will see the presentation you choose.
                </small>
              </div>
            )}

            <div className="form-group">
              <label className="form-label"><Sparkles size={12} /> Category</label>
              <select className="category-select" value={postCategory}
                onChange={(e) => setPostCategory(e.target.value)} disabled={loading}>
                {modePostCategories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label"><Users size={12} /> Audience</label>
              <PostAudiencePicker value={postAudience} onChange={setPostAudience} disabled={loading} />
              <small className="create-audience-note">
                {postAudience === "private"
                  ? "Only you can view this post on Grova. External platforms use their own privacy settings."
                  : "This controls who can view the post in Grova. Linked platforms use their own account defaults."}
              </small>
            </div>

            {/* [D2] Distribution — post tab */}
            <DistributionBlock label="post" userId={currentUser?.id} distribution={distribution} />

            <div className="publish-btn-wrapper">
              <button className="publish-btn" onClick={handlePublishPost}
                disabled={isPublishing
                  || (!useTextCard && !postCaption.trim() && postMedia.length === 0
                    && !(postPollDraft && validatePostPollDraft(postPollDraft).valid))
                  || (useTextCard && !postContent.trim())
                  || (postPollDraft && !validatePostPollDraft(postPollDraft).valid)
                  || !currentUser}>
                {loading
                  ? <><Loader size={15} className="spinner" /> Publishing…</>
                  : <><Send size={15} /> Publish Post</>}
              </button>
              {publishNotice && <div role="status" className="publish-success-notice"><CheckCircle size={15} /> {publishNotice}</div>}
              {/* [D1] Debug block REMOVED — was making app look broken */}
            </div>

            {(distributedPostId || distribution.distributionStatus) && (
              <div className="distribution-status-section">
                <DistributionStatus postId={distributedPostId} isVisible={!!distributedPostId} />
              </div>
            )}
          </div>
        )}

        {/* ════ REEL TAB ════ */}
        {activeTab === "reel" && (
          <div className="create-form">
            <div className="form-group">
              <MediaPickerPanel
                open={mediaPickerOpen.reel}
                onToggle={() => setMediaPickerOpen((state) => ({ ...state, reel: !state.reel }))}
                title="Choose recent video"
              >
                <MediaUploader
                  onMediaReady={handleReelMediaReady}
                  maxItems={1}
                  allowMixed={false}
                  defaultType="video"
                  acceptedTypes={["video"]}
                />
              </MediaPickerPanel>
            </div>
            <div className="form-group">
              <label className="form-label"><Sparkles size={12} /> Caption</label>
              <SmartTextarea
                value={reelCaption}
                onChange={(e) => setReelCaption(e.target.value)}
                onInsert={setReelCaption}
                placeholder="Write a catchy caption for your reel…"
                rows={3}
                disabled={loading}
                textareaRef={reelCaptionRef}
              />
            </div>
            <div className="form-group">
              <label className="form-label"><Sparkles size={12} /> Category</label>
              <select className="category-select" value={reelCategory}
                onChange={(e) => setReelCategory(e.target.value)} disabled={loading}>
                {modeReelCategories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
              </select>
            </div>

            {/* [D2] Distribution — reel tab */}
            <DistributionBlock label="reel" userId={currentUser?.id} distribution={distribution} />

            <div className="publish-btn-wrapper">
              <button className="publish-btn" onClick={handlePublishReel}
                disabled={loading || !reelMedia || !currentUser}>
                {loading
                  ? <><Loader size={15} className="spinner" /> Publishing…</>
                  : <><Send size={15} /> Publish Reel</>}
              </button>
            </div>
          </div>
        )}

        {/* ════ STORY TAB ════ */}
        {activeTab === "story" && (
          <div className="create-form">
            <div className="create-story-intro">
              <BookOpen size={18} />
              <div><strong>{storyFormat === "journey" ? "Start a story people can follow" : "Give your story room to breathe"}</strong><span>{storyFormat === "journey" ? "Share the first moment now and add updates as the journey unfolds." : "Create a standalone article with a strong opening, a considered reading experience and optional paid access."}</span></div>
            </div>
            <div className="create-story-layout">
              <div className="create-story-fields">

            <div className="form-group">
              <label className="form-label"><BookOpen size={12} /> Story Format</label>
              <div className="story-format-options" role="group" aria-label="Story format">
                <button type="button" className={storyFormat === "article" ? "active" : ""} onClick={() => setStoryFormat("article")} disabled={loading}>
                  <BookOpen size={15} /><span><strong>Standalone</strong><small>One complete article</small></span>
                </button>
                <button type="button" className={storyFormat === "journey" ? "active" : ""} onClick={() => setStoryFormat("journey")} disabled={loading}>
                  <Sparkles size={15} /><span><strong>Journey</strong><small>Build it moment by moment</small></span>
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label"><BookOpen size={12} /> {storyFormat === "journey" ? "Journey Title" : "Story Title"}</label>
              <input type="text" className="form-input"
                placeholder="Enter your story title (3–200 characters)…"
                value={storyTitle}
                onChange={(e) => setStoryTitle(e.target.value)}
                disabled={loading}
                maxLength={200}
              />
              <div className="char-count">{storyTitle.length}/200</div>
            </div>

            <div className="form-group">
              <label className="form-label"><Sparkles size={12} /> Category</label>
              <select className="category-select" value={storyCategory}
                onChange={(e) => setStoryCategory(e.target.value)} disabled={loading}>
                {storyCategories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
              </select>
            </div>

            {storyFormat === "journey" && (
              <>
                <div className="form-group">
                  <label className="form-label"><Compass size={12} /> Journey Style</label>
                  <select className="category-select" value={journeyType} onChange={(e) => setJourneyType(e.target.value)} disabled={loading}>
                    <option value="journey">Journey — follow as it happens</option>
                    <option value="how">How I did it — steps others can repeat</option>
                    <option value="notes">Notes — short, honest lessons</option>
                    <option value="phase">Life phase — chapters of a life</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label"><Sparkles size={12} /> First Moment Type</label>
                  <select className="category-select" value={journeyMomentType} onChange={(e) => setJourneyMomentType(e.target.value)} disabled={loading}>
                    <option value="happened">Happened</option><option value="did">I did</option>
                    <option value="won">Win</option><option value="lesson">Lesson</option>
                    <option value="setback">Setback</option><option value="note">Note</option>
                  </select>
                </div>
                <label className="journey-live-setting">
                  <input type="checkbox" checked={journeyIsLive} onChange={(e) => setJourneyIsLive(e.target.checked)} disabled={loading} />
                  <span><strong>Keep this journey live</strong><small>Leave it open for new moments as the journey unfolds.</small></span>
                </label>
              </>
            )}

            <div className="form-group">
              <label className="form-label"><Image size={12} /> Cover Image (Optional)</label>
              <MediaPickerPanel
                open={mediaPickerOpen.story}
                onToggle={() => setMediaPickerOpen((state) => ({ ...state, story: !state.story }))}
                title="Choose story cover from device"
              >
                <input type="file" accept="image/*" onChange={handleCoverUpload}
                  className="create-device-file-input" id="story-cover-upload" disabled={loading} />
                <label htmlFor="story-cover-upload" className="create-cover-file-button"><Image size={15} />Browse images</label>
                {storyCoverPreview && (
                  <div className="create-story-cover-preview">
                    <img src={storyCoverPreview} alt="Selected story cover preview" />
                    <span>{storyCover?.name || "Current cover image"}</span>
                  </div>
                )}
                <small className="create-media-hint">Select an image to see its thumbnail preview. JPG or PNG, up to 5 MB.</small>
              </MediaPickerPanel>
            </div>

            <div className="customization-section">
              <div className="customization-header"><Palette size={13} /><span>Customisation</span></div>
              <div className="color-picker-row">
                <div className="color-picker-group">
                  <label className="color-label">Title Color</label>
                  <div className="color-options">
                    {titleColors.map((c) => (
                      <button key={c.value}
                        className={`color-btn${titleColor === c.value ? " active" : ""}`}
                        style={{ background: c.value }}
                        onClick={() => setTitleColor(c.value)}
                        title={c.name}
                        disabled={loading}
                      />
                    ))}
                  </div>
                </div>
                <div className="color-picker-group">
                  <label className="color-label">Text Color</label>
                  <div className="color-options">
                    {textColors.map((c) => (
                      <button key={c.value}
                        className={`color-btn${textColor === c.value ? " active" : ""}`}
                        style={{ background: c.value }}
                        onClick={() => setTextColor(c.value)}
                        title={c.name}
                        disabled={loading}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label"><Eye size={12} /> {storyFormat === "journey" ? "Journey Introduction" : "Story Preview (Free)"}</label>
              <SmartTextarea
                value={storyPreview}
                onChange={(e) => setStoryPreview(e.target.value)}
                onInsert={setStoryPreview}
                placeholder={storyFormat === "journey" ? "What is this journey about? (10–500 characters)…" : "Write a preview to hook readers (10–500 characters)…"}
                rows={3}
                disabled={loading}
                textareaRef={storyPreviewRef}
              />
              <div className="char-count">{storyPreview.length}/500</div>
            </div>

            <div className="form-group">
              <label className="form-label">{storyFormat === "journey" ? <Sparkles size={12} /> : <Lock size={12} />} {storyFormat === "journey" ? "First Moment" : "Full Story Content"}</label>
              <SmartTextarea
                value={storyContent}
                onChange={(e) => setStoryContent(e.target.value)}
                onInsert={setStoryContent}
                placeholder={storyFormat === "journey" ? "What happened first? Write the opening moment of this journey…" : "Write your full story here…"}
                rows={storyFormat === "journey" ? 5 : 10}
                disabled={loading}
                textareaRef={storyContentRef}
              />
            </div>

            {storyFormat === "article" && <div className="monetization-section">
              <div className="monetization-header"><DollarSign size={14} /><span>Monetisation</span></div>

              <div className="form-group">
                <label className="form-label"><Lock size={12} /> Unlock Price (XEV)</label>
                <div className="price-grid">
                  <button className={`price-btn${unlockPrice === 0 ? " active" : ""}`}
                    onClick={() => setUnlockPrice(0)} disabled={loading}>Free</button>
                  {[10, 20, 50, 100].map((price) => (
                    <button key={price}
                      className={`price-btn${unlockPrice === price ? " active" : ""}`}
                      onClick={() => setUnlockPrice(price)} disabled={loading}>
                      {price} XEV
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label className="form-label"><Users size={12} /> Maximum Accesses</label>
                <div className="access-control-row">
                  <div className="number-input-group">
                    <button className="number-btn"
                      onClick={() => setMaxAccesses(Math.max(100, maxAccesses - 100))}
                      disabled={loading || isUnlimitedAccess}>
                      <Minus size={13} />
                    </button>
                    <div className="number-display">{isUnlimitedAccess ? "∞" : maxAccesses}</div>
                    <button className="number-btn"
                      onClick={() => setMaxAccesses(Math.min(10000, maxAccesses + 100))}
                      disabled={loading || isUnlimitedAccess}>
                      <Plus size={13} />
                    </button>
                  </div>
                  <button
                    className={`unlimited-btn${isUnlimitedAccess ? " active" : ""}`}
                    onClick={() => setIsUnlimitedAccess(!isUnlimitedAccess)}
                    disabled={loading}>
                    <Infinity size={14} /> Unlimited
                  </button>
                </div>
              </div>

              <div className="stats-grid">
                <div className="stat-card">
                  <div className="stat-label">Potential Earnings</div>
                  <div className="stat-value">
                    {unlockPrice === 0 ? "Free" : isUnlimitedAccess ? "∞ XEV" : `${(unlockPrice * maxAccesses).toLocaleString()} XEV`}
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Per Access</div>
                  <div className="stat-value">{unlockPrice === 0 ? "Free" : `${unlockPrice} XEV`}</div>
                </div>
              </div>
            </div>}

            {/* [D3] Distribution — story tab */}
            <DistributionBlock label="story" userId={currentUser?.id} distribution={distribution} />

            <div className="publish-btn-wrapper">
              <button className="publish-btn" onClick={handlePublishStory}
                disabled={loading || !storyTitle.trim() || !storyPreview.trim() || !storyContent.trim() || !currentUser}>
                {loading
                  ? <><Loader size={15} className="spinner" /> Publishing…</>
                  : <><Send size={15} /> Publish {storyFormat === "journey" ? "Journey" : "Story"}</>}
              </button>
            </div>
              </div>

              <aside className="creator-live-preview story-live-preview" aria-label="Story preview">
                <div className="creator-live-preview-heading">
                  <span>LIVE PREVIEW</span>
                  <span className="creator-preview-type"><BookOpen size={12} /> {storyFormat === "journey" ? "JOURNEY" : "STORY"}</span>
                </div>
                <article className="story-preview-card">
                  <div className="story-preview-art" style={storyCoverPreview ? { backgroundImage: `linear-gradient(155deg, rgba(10,14,7,.18), rgba(10,14,7,.86)), url("${storyCoverPreview}")` } : undefined}>
                    {!storyCoverPreview && <BookOpen size={30} />}
                    <span className="story-preview-category">{storyCategory}</span>
                  </div>
                  <div className="story-preview-copy">
                    <strong style={{ color: titleColor }}>{storyTitle.trim() || "Your story title"}</strong>
                    <p style={{ color: textColor }}>{storyPreview.trim() || "Your free preview will appear here as readers discover your story."}</p>
                    <div className="story-preview-footer">
                      <span>{storyFormat === "journey" ? (journeyIsLive ? "LIVE JOURNEY" : "JOURNEY") : unlockPrice > 0 ? `${unlockPrice} XEV to unlock` : "Free to read"}</span>
                      <span>{storyContent.trim() ? `${Math.max(1, Math.ceil(storyContent.trim().split(/\s+/).length / 200))} min read` : "A new story"}</span>
                    </div>
                  </div>
                </article>
                <p className="creator-preview-note">Readers see the title, cover and preview before opening the full story.</p>
              </aside>
            </div>
          </div>
        )}

        {/* ════ CULTURE TAB ════ */}
        {activeTab === "culture" && (
          <div className="create-form">
            <div className="create-culture-layout">
              <div className="create-culture-fields">

            <div className="form-group">
              <label className="form-label"><Compass size={12} /> Culture Category</label>
              <select className="category-select" value={cultureCategory}
                onChange={(e) => setCultureCategory(e.target.value)} disabled={loading}>
                {cultureCategories.map(cat => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <MediaPickerPanel
                open={mediaPickerOpen.culture}
                onToggle={() => setMediaPickerOpen((state) => ({ ...state, culture: !state.culture }))}
                title="Choose recent culture media"
              >
                <MediaUploader
                  onMediaReady={handleCultureMediaReady}
                  acceptedTypes={["image", "video"]}
                  maxFiles={1}
                  maxDuration={300}
                />
              </MediaPickerPanel>
            </div>

            <div className="form-group">
              <label className="form-label"><Type size={12} /> Caption</label>
              <SmartTextarea
                ref={reelCaptionRef}
                value={cultureCaption}
                onChange={(e) => setCultureCaption(e.target.value)}
                placeholder="Describe this culture content… (share the story, context, or significance)"
                maxLength={500}
                disabled={loading}
              />
              <div className="char-count">{cultureCaption.length} / 500</div>
            </div>

            {/* Distribution — culture tab */}
            <DistributionBlock label="culture" userId={currentUser?.id} distribution={distribution} />

            <div className="publish-btn-wrapper">
              <button className="publish-btn" onClick={handlePublishCulture}
                disabled={loading || !cultureCaption.trim() || !cultureMedia || !currentUser}>
                {loading
                  ? <><Loader size={15} className="spinner" /> Publishing…</>
                  : <><Send size={15} /> Publish Culture Post</>}
              </button>
            </div>
              </div>

              <aside className="creator-live-preview culture-live-preview" aria-label="Culture post preview">
                <div className="creator-live-preview-heading">
                  <span>LIVE PREVIEW</span>
                  <span className="creator-preview-type"><Compass size={12} /> CULTURE</span>
                </div>
                <article className="culture-preview-card">
                  {(() => {
                    const previewItem = cultureMedia?.items?.[0];
                    const previewUrl = cultureMedia?.url || previewItem?.preview || previewItem?.thumbnail || previewItem?.url;
                    const isVideo = cultureMedia?.type === "created"
                      ? cultureMedia.mediaType === "video"
                      : previewItem?.type === "video";
                    if (!previewUrl) {
                      return <div className="culture-preview-media culture-preview-placeholder"><Compass size={28} /><span>Your chosen media will appear here</span></div>;
                    }
                    return isVideo
                      ? <video className="culture-preview-media" src={previewUrl} poster={previewItem?.thumbnail} muted playsInline preload="metadata" />
                      : <img className="culture-preview-media" src={previewUrl} alt="Culture post media preview" />;
                  })()}
                  <div className="culture-preview-copy">
                    <span className="culture-preview-category">{cultureCategories.find((category) => category.id === cultureCategory)?.name || "Culture"}</span>
                    <p>{cultureCaption.trim() || "Your caption will appear here alongside the selected culture media."}</p>
                    <small>Shared with the Grova community</small>
                  </div>
                </article>
                <p className="creator-preview-note">A clear caption and category help people discover the culture behind your post.</p>
              </aside>
            </div>
          </div>
        )}
      </div>

      {/* ── MODALS ── */}
      {showDrafts && (
        <Drafts onLoadDraft={handleLoadDraft} onClose={() => setShowDrafts(false)} />
      )}
      {showTemplates && (
        <TemplateLibrary
          onClose={() => setShowTemplates(false)}
          onSelectTemplate={handleSelectTemplate}
          currentUser={currentUser}
          initialType={activeTab}
        />
      )}
      {showCustomColorPicker && (
        <CustomCardMaker
          onApply={(config) => {
            setCustomCardColor1(config.color1); setCustomCardColor2(config.color2);
            setCustomTextColor(config.textColor); setGradientAngle(config.angle);
            setTextAlign(config.align); setCardFontSize(config.fontSize);
            setCardVisualStyle("custom");
            if (config.cardText) setPostContent(config.cardText);
            setShowCustomColorPicker(false);
          }}
          onClose={() => setShowCustomColorPicker(false)}
          initialValues={{
            angle: gradientAngle, color1: customCardColor1,
            color2: customCardColor2, textColor: customTextColor,
            cardText: postContent, align: textAlign, fontSize: cardFontSize,
          }}
          onTextChange={setPostContent}
        />
      )}
      {showExitDialog && (
        <div className="exit-dialog-overlay">
          <div className="exit-dialog">
            <h3>Save your work?</h3>
            <p>You have unsaved changes. Would you like to save them as a draft?</p>
            <div className="exit-dialog-actions">
              <button className="dialog-btn save-btn" onClick={handleSaveDraft} disabled={autoSaving}>
                {autoSaving ? <><Loader size={15} className="spinner" /> Saving…</> : <><Save size={15} /> Save Draft</>}
              </button>
              <button className="dialog-btn discard-btn" onClick={handleDiscardDraft} disabled={autoSaving}>Discard</button>
              <button className="dialog-btn cancel-btn" onClick={() => setShowExitDialog(false)} disabled={autoSaving}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

const CreateView = (props) => (
  <SoundGalleryProvider>
    <CreateViewContent {...props} />
  </SoundGalleryProvider>
);

export default CreateView;