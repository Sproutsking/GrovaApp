// ============================================================================
// src/components/Home/FullContentView.jsx — FIXED: Share/Comment via portal
// ============================================================================

import React, { useState, useEffect, useRef } from "react";
import ReactDOM from "react-dom";
import {
  ArrowLeft, X, Heart, MessageCircle, Eye, Clock, BookOpen,
} from "lucide-react";
import ProfilePreview from "../Shared/ProfilePreview";
import ReactionPanel from "../Shared/ReactionPanel";
import CommentModal from "../Modals/CommentModal";
import ShareModal from "../Modals/ShareModal";
import ParsedText from "../Shared/ParsedText";
import mediaUrlService from "../../services/shared/mediaUrlService";

const FullContentView = ({
  story,
  onClose,
  currentUser,
  onHashtagClick,
  onMentionClick,
  onAuthorClick,
}) => {
  const [showComments,    setShowComments]    = useState(false);
  const [showShare,       setShowShare]       = useState(false);
  const [scrollProgress,  setScrollProgress]  = useState(0);
  const contentRef = useRef(null);

  const profile = {
    userId:   story.user_id,
    author:   story.profiles?.full_name  || story.author   || "Unknown",
    username: story.profiles?.username   || story.username || "unknown",
    avatar:   story.profiles?.avatar_id
      ? mediaUrlService.getAvatarUrl(story.profiles.avatar_id, 200)
      : null,
    verified: story.profiles?.verified || story.verified || false,
  };

  const coverImageUrl = story.cover_image_id
    ? mediaUrlService.getStoryImageUrl(story.cover_image_id, 1600)
    : null;

  const getReadingTime = () => {
    if (!story.full_content) return "5 min";
    const wordCount = story.full_content.split(/\s+/).length;
    return `${Math.ceil(wordCount / 200)} min read`;
  };

  useEffect(() => {
    const handleScroll = (e) => {
      const el = e.target;
      const scrollHeight = el.scrollHeight - el.clientHeight;
      setScrollProgress(scrollHeight > 0 ? Math.min((el.scrollTop / scrollHeight) * 100, 100) : 0);
    };
    const el = contentRef.current;
    if (el) { el.addEventListener("scroll", handleScroll, { passive: true }); return () => el.removeEventListener("scroll", handleScroll); }
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (showComments) setShowComments(false);
      else if (showShare) setShowShare(false);
      else onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, showComments, showShare]);

  const storyWithType = { ...story, type: "story" };

  const overlayNode = typeof document !== "undefined" ? document.body : null;

  const content = (
    <>
      <div className="fullscreen-overlay" role="dialog" aria-modal="true" aria-label={story.title} onClick={onClose}>
        <div className="fullscreen-container" onClick={(e) => e.stopPropagation()}>

          {/* Scroll Progress Bar */}
          <div className="scroll-progress-bar">
            <div className="scroll-progress-fill" style={{ width: `${scrollProgress}%` }} />
          </div>

          {/* Header */}
          <div className="fullscreen-header">
            <button className="header-btn" onClick={onClose}><ArrowLeft size={24} /></button>
            <div className="header-center">
              <BookOpen size={20} />
              <span className="header-title">Full Story</span>
            </div>
            <button className="header-btn close-btn" onClick={onClose}><X size={24} /></button>
          </div>

          {/* Content */}
          <div className="fullscreen-content" ref={contentRef}>
            <div className={`story-full-hero${coverImageUrl ? "" : " no-cover"}`}>
              {coverImageUrl && <img src={coverImageUrl} alt="" className="story-full-hero-img" />}
              <div className="story-full-hero-gradient" />
              <span className="story-full-hero-label"><BookOpen size={13} /> A XEEVIA STORY</span>
            </div>

            <div className="story-article-container">
              <div className="story-full-category">
                <span className="category-pill">{story.category}</span>
                <span className="reading-time"><Clock size={14} />{getReadingTime()}</span>
              </div>

              <h1 className="story-full-title">{story.title}</h1>
              {story.preview && <p className="story-full-deck">{story.preview}</p>}

              <div className="story-full-author">
                <ProfilePreview profile={profile} onClick={onAuthorClick} size="large" />
                <div className="author-meta">
                  <span className="publish-date">
                    {new Date(story.created_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                  </span>
                </div>
              </div>

              <div className="content-divider" />

              <div className="story-full-body">
                <ParsedText text={story.full_content} onHashtagClick={onHashtagClick} onMentionClick={onMentionClick} />
              </div>

              <div className="content-divider" />

              <div className="story-stats-section">
                <div className="stat-box"><Eye size={20} /><div className="stat-info"><span className="stat-value">{story.views?.toLocaleString() || 0}</span><span className="stat-label">Views</span></div></div>
                <div className="stat-box"><Heart size={20} /><div className="stat-info"><span className="stat-value">{story.likes?.toLocaleString() || 0}</span><span className="stat-label">Likes</span></div></div>
                <div className="stat-box"><MessageCircle size={20} /><div className="stat-info"><span className="stat-value">{story.comments_count?.toLocaleString() || 0}</span><span className="stat-label">Comments</span></div></div>
              </div>

              <div className="story-full-reactions">
                <ReactionPanel
                  content={storyWithType}
                  currentUser={currentUser}
                  onComment={() => setShowComments(true)}
                  onShare={() => setShowShare(true)}
                  layout="horizontal"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* CommentModal — portalled so bottom nav never clips it */}
      {showComments && ReactDOM.createPortal(
        <div style={{ position: "fixed", inset: 0, zIndex: 100002 }}>
          <CommentModal
            content={storyWithType}
            currentUser={currentUser}
            onClose={() => setShowComments(false)}
            isMobile={window.innerWidth <= 768}
          />
        </div>,
        document.body
      )}

      {/* ShareModal — portalled into document.body, never clipped by bottom nav */}
      {showShare && ReactDOM.createPortal(
        <div style={{ position: "fixed", inset: 0, zIndex: 100002 }}>
          <ShareModal
            content={storyWithType}
            currentUser={currentUser}
            onClose={() => setShowShare(false)}
          />
        </div>,
        document.body
      )}

      <style>{`
        .fullscreen-overlay {
          position:fixed; inset:0;
          background:rgba(0,0,0,0.98); z-index:99999;
          display:flex; align-items:center; justify-content:center;
          animation:fadeIn 0.3s ease-out; backdrop-filter:blur(10px);
          isolation:isolate;
        }
        @keyframes fadeIn { from{opacity:0} to{opacity:1} }

        .fullscreen-container {
          width:100%; max-width:900px; height:100vh;
          background:#000; display:flex; flex-direction:column;
          position:relative; box-shadow:0 0 80px rgba(132,204,22,0.1);
        }

        .scroll-progress-bar { position:absolute; top:0; left:0; right:0; height:3px; background:rgba(255,255,255,0.1); z-index:100; }
        .scroll-progress-fill { height:100%; background:linear-gradient(90deg,#84cc16 0%,#a3e635 100%); transition:width 0.1s ease-out; box-shadow:0 0 10px rgba(132,204,22,0.5); }

        .fullscreen-header {
          display:flex; align-items:center; justify-content:space-between;
          padding:16px 20px; background:rgba(0,0,0,0.95);
          border-bottom:1px solid rgba(132,204,22,0.15);
          position:sticky; top:0; z-index:50; backdrop-filter:blur(12px);
        }
        .header-center { display:flex; align-items:center; gap:10px; color:#84cc16; font-weight:600; }
        .header-btn {
          width:48px; height:48px; display:flex; align-items:center; justify-content:center;
          background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1);
          border-radius:50%; color:#fff; cursor:pointer; transition:all 0.3s;
        }
        .header-btn:hover { background:rgba(132,204,22,0.2); border-color:rgba(132,204,22,0.4); color:#84cc16; transform:scale(1.05); }
        .close-btn:hover  { background:rgba(239,68,68,0.2); border-color:rgba(239,68,68,0.4); color:#ef4444; }
        .header-title { font-size:calc((16px) + 1px); font-weight:600; color:#fff; margin:0; }

        .fullscreen-content { flex:1; overflow-y:auto; scrollbar-width:thin; scrollbar-color:#84cc16 rgba(255,255,255,0.05); }
        .fullscreen-content::-webkit-scrollbar { width:10px; }
        .fullscreen-content::-webkit-scrollbar-track { background:rgba(255,255,255,0.03); }
        .fullscreen-content::-webkit-scrollbar-thumb { background:#84cc16; border-radius:5px; }

        .story-full-hero { position:relative; width:100%; height:400px; overflow:hidden; background:#0a0a0a; }
        .story-full-hero-img { width:100%; height:100%; object-fit:cover; }
        .story-full-hero-gradient { position:absolute; bottom:0; left:0; right:0; height:50%; background:linear-gradient(to top,#000 0%,transparent 100%); }

        .story-article-container { max-width:720px; margin:0 auto; padding:40px 24px; }

        .story-full-category { display:flex; align-items:center; justify-content:space-between; margin-bottom:24px; }
        .category-pill { padding:8px 16px; background:rgba(132,204,22,0.15); border:1px solid rgba(132,204,22,0.3); border-radius:24px; font-size:calc((13px) + 1px); font-weight:700; color:#84cc16; text-transform:uppercase; letter-spacing:1px; }
        .reading-time   { display:flex; align-items:center; gap:6px; color:#737373; font-size:calc((14px) + 1px); font-weight:500; }

        .story-full-title { font-size:calc((40px) + 1px); font-weight:900; color:#fff; margin:0 0 32px; line-height:1.2; letter-spacing:-1px; background:linear-gradient(135deg,#fff 0%,#d4d4d4 100%); -webkit-background-clip:text; -webkit-text-fill-color:transparent; background-clip:text; }

        .story-full-author { display:flex; align-items:center; gap:16px; margin-bottom:32px; }
        .author-meta { display:flex; flex-direction:column; gap:4px; }
        .publish-date { color:#737373; font-size:calc((14px) + 1px); }

        .content-divider { height:1px; background:linear-gradient(90deg,transparent 0%,rgba(132,204,22,0.3) 50%,transparent 100%); margin:32px 0; }

        .story-full-body { font-size:calc((18px) + 1px); color:#e5e5e5; line-height:1.8; margin-bottom:48px; white-space:pre-wrap; word-wrap:break-word; }
        .story-full-body p { margin-bottom:24px; }
        .story-full-body a { color:#84cc16; text-decoration:underline; }
        .story-full-body a:hover { color:#a3e635; }

        .story-stats-section { display:grid; grid-template-columns:repeat(3,1fr); gap:16px; margin-bottom:32px; }
        .stat-box { display:flex; align-items:center; gap:12px; padding:20px; background:rgba(132,204,22,0.05); border:1px solid rgba(132,204,22,0.15); border-radius:16px; transition:all 0.3s; }
        .stat-box:hover { background:rgba(132,204,22,0.1); border-color:rgba(132,204,22,0.3); transform:translateY(-2px); }
        .stat-box svg { color:#84cc16; flex-shrink:0; }
        .stat-info { display:flex; flex-direction:column; gap:2px; }
        .stat-value { font-size:calc((20px) + 1px); font-weight:700; color:#fff; }
        .stat-label { font-size:calc((12px) + 1px); color:#737373; text-transform:uppercase; letter-spacing:0.5px; }

        .story-full-reactions { padding:24px 0; border-top:1px solid rgba(132,204,22,0.1); }

        @media (max-width:768px) {
          .fullscreen-container { max-width:100%; }
          .fullscreen-header { padding:12px 16px; }
          .header-btn { width:44px; height:44px; }
          .story-full-hero { height:300px; }
          .story-article-container { padding:32px 16px; }
          .story-full-title { font-size:calc((28px) + 1px); margin-bottom:24px; }
          .story-full-body { font-size:calc((16px) + 1px); line-height:1.7; }
          .story-stats-section { grid-template-columns:1fr; gap:12px; }
          .stat-box { padding:16px; }
          .stat-value { font-size:calc((18px) + 1px); }
        }
        .fullscreen-overlay { background:rgba(0,0,0,.84); padding:24px; }
        .fullscreen-container {
          width:min(1120px,96vw); height:min(920px,94vh); max-width:none;
          border:1px solid #2a3029; border-radius:22px; background:#080a08;
          box-shadow:0 40px 110px rgba(0,0,0,.72),0 0 70px -50px rgba(185,245,79,.45);
        }
        .fullscreen-header { background:rgba(8,10,8,.95); border-bottom-color:#252a24; }
        .header-center { color:#b9f54f; }
        .header-btn { width:38px; height:38px; border-color:#30362e; background:#101310; }
        .header-title { font-family:Georgia,'Times New Roman',serif; font-size:17px; }
        .scroll-progress-bar { height:2px; background:#252a24; }
        .scroll-progress-fill { background:linear-gradient(90deg,#84cc16,#d9f99d); }
        .fullscreen-content { scrollbar-color:#48543e transparent; }
        .fullscreen-content::-webkit-scrollbar { width:5px; }
        .fullscreen-content::-webkit-scrollbar-thumb { background:#48543e; border-radius:8px; }
        .story-full-hero { position:relative; height:clamp(210px,34vh,330px); background:radial-gradient(ellipse at 68% 18%,rgba(185,245,79,.2),transparent 40%),linear-gradient(145deg,#202a1d,#070907 72%); }
        .story-full-hero.no-cover { height:128px; }
        .story-full-hero-img { position:absolute; inset:0; }
        .story-full-hero-gradient { height:78%; background:linear-gradient(180deg,rgba(0,0,0,.02),rgba(0,0,0,.2) 28%,#080a08 100%); }
        .story-full-hero-label { position:absolute; top:18px; left:22px; display:inline-flex; align-items:center; gap:7px; padding:7px 10px; border:1px solid rgba(255,255,255,.2); border-radius:999px; background:rgba(0,0,0,.36); color:#ecf3e7; font-size:9px; font-weight:800; letter-spacing:.12em; backdrop-filter:blur(10px); }
        .story-full-hero-label svg { color:#b9f54f; }
        .story-article-container { max-width:790px; padding:16px 34px 52px; }
        .story-full-category { margin-bottom:13px; }
        .category-pill { padding:6px 10px; border-color:rgba(185,245,79,.32); border-radius:999px; background:rgba(185,245,79,.08); color:#d7f2b4; font-size:10px; letter-spacing:.07em; }
        .reading-time { color:#9aa296; font-size:11px; }
        .story-full-title { margin:0 0 12px; font-family:Georgia,'Times New Roman',serif; font-size:clamp(34px,5vw,54px); line-height:1.04; letter-spacing:-.04em; background:linear-gradient(135deg,#fff,#c9d1c5); -webkit-background-clip:text; }
        .story-full-deck { margin:0 0 19px; color:#b5beb0; font-family:Georgia,'Times New Roman',serif; font-size:19px; line-height:1.55; }
        .story-full-author { gap:12px; margin-bottom:20px; }
        .publish-date { color:#859080; font-size:11px; }
        .content-divider { margin:22px 0; background:linear-gradient(90deg,transparent,#343c31,transparent); }
        .story-full-body { margin-bottom:28px; color:#d7ddd2; font-family:Georgia,'Times New Roman',serif; font-size:18px; line-height:1.9; letter-spacing:.003em; }
        .story-full-body p { margin-bottom:1.45em; }
        .story-stats-section { grid-template-columns:repeat(3,minmax(0,1fr)); gap:9px; margin-bottom:20px; }
        .stat-box { gap:10px; padding:13px; border-color:#293027; border-radius:13px; background:linear-gradient(145deg,#0d100d,#070907); }
        .stat-box:hover { transform:none; border-color:rgba(185,245,79,.3); background:#0e110e; }
        .stat-box svg { width:17px; color:#b9f54f; }
        .stat-value { font-size:16px; }
        .stat-label { font-size:9px; letter-spacing:.08em; }
        .story-full-reactions { padding:13px 0 0; border-top-color:#252a24; }
        @media(max-width:768px) {
          .fullscreen-overlay { padding:0; }
          .fullscreen-container { width:100%; height:100dvh; border:0; border-radius:0; }
          .fullscreen-header { padding:calc(10px + env(safe-area-inset-top)) 14px 10px; }
          .story-full-hero { height:clamp(180px,30vh,270px); }
          .story-full-hero.no-cover { height:92px; }
          .story-full-hero-label { top:13px; left:14px; }
          .story-article-container { padding:14px 18px calc(38px + env(safe-area-inset-bottom)); }
          .story-full-title { font-size:34px; margin-bottom:10px; }
          .story-full-deck { font-size:17px; }
          .story-full-body { font-size:17px; line-height:1.8; }
          .story-stats-section { grid-template-columns:repeat(3,minmax(0,1fr)); gap:6px; }
          .stat-box { flex-direction:column; align-items:flex-start; gap:5px; padding:10px; }
          .stat-value { font-size:14px; }
          .stat-label { font-size:8px; }
        }
      `}</style>
    </>
  );

  if (!overlayNode) return content;
  return ReactDOM.createPortal(content, overlayNode);
};

export default FullContentView;