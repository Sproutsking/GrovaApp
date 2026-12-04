import React from "react";
import { BadgeCheck, BookOpen, Clock, Radio, Sparkles } from "lucide-react";
import ProfilePreview from "./ProfilePreview";
import ReactionPanel from "./ReactionPanel";
import mediaUrlService from "../../services/shared/mediaUrlService";

const JOURNEY_TYPES = {
  journey: "Journey",
  how: "How I did it",
  notes: "Notes",
  phase: "Life phase",
};

const JourneyStoryCard = ({ story, currentUser, onAuthorClick, onOpenFull, featured = false }) => {
  const author = story.profiles?.full_name || story.author || "Creator";
  const moments = [...(story.story_moments || [])].sort(
    (a, b) => new Date(a.created_at) - new Date(b.created_at),
  );
  const latest = moments[moments.length - 1];
  const coverUrl = story.cover_image_metadata?.url || (
    story.cover_image_id ? mediaUrlService.getStoryImageUrl(story.cover_image_id, 800) : null
  );
  const readingMinutes = Math.max(1, Math.ceil((story.preview || "").split(/\s+/).length / 200));

  return (
    <article className={`journey-card${featured ? " is-featured" : ""}`}>
      <button className="journey-card-cover" onClick={() => onOpenFull?.(story)} aria-label={`Read ${story.title}`}>
        {coverUrl ? <img src={coverUrl} alt="" loading="lazy" /> : <span className="journey-cover-art"><Sparkles size={32} /></span>}
        <span className="journey-cover-shade" />
        <span className="journey-type-chip"><BookOpen size={12} />{JOURNEY_TYPES[story.journey_type] || "Journey"}</span>
        {story.is_journey_live && <span className="journey-live-chip"><i />LIVE</span>}
        {featured && <strong className="journey-cover-title">{story.title}</strong>}
      </button>
      <div className="journey-card-copy">
        {!featured && <button className="journey-card-title" onClick={() => onOpenFull?.(story)}>{story.title}</button>}
        <p className="journey-card-excerpt">{story.preview}</p>
        {latest && (
          <div className="journey-latest">
            <span className="journey-latest-mark"><Radio size={14} /></span>
            <span><small>Latest moment · {latest.happened_at || "Recently"}</small><strong>{latest.title || latest.body}</strong></span>
          </div>
        )}
        <div className="journey-card-meta">
          <ProfilePreview
            profile={{
              userId: story.user_id,
              author,
              username: story.profiles?.username || story.username,
              avatar: story.profiles?.avatar_id ? mediaUrlService.getAvatarUrl(story.profiles.avatar_id, 128) : null,
              verified: story.profiles?.verified,
              createdAt: story.created_at,
            }}
            onClick={onAuthorClick}
            size="small"
          />
          {story.profiles?.verified && <BadgeCheck size={14} className="journey-verified" />}
          <span>{moments.length + 1} moments</span>
          <span><Clock size={12} /> {readingMinutes} min intro</span>
        </div>
        <div className="journey-progress" aria-label={`${moments.length + 1} moments`}>
          {Array.from({ length: Math.max(1, Math.min(moments.length + 1, 12)) }, (_, index) => (
            <i key={index} className={index === moments.length ? "latest" : ""} />
          ))}
        </div>
        <div className="journey-card-actions">
          <ReactionPanel
            content={{ ...story, type: "story" }}
            currentUser={currentUser}
            onComment={() => onOpenFull?.(story)}
            layout="horizontal"
            compact
          />
          <button className="journey-read-button" onClick={() => onOpenFull?.(story)}>Read journey <span>→</span></button>
        </div>
      </div>
      <style>{`
        .journey-card{display:flex;align-items:stretch;overflow:hidden;border:1px solid #292e28;border-radius:20px;background:linear-gradient(180deg,#0b0e0b,#050605);box-shadow:0 12px 35px rgba(0,0,0,.2);margin-bottom:14px}
        .journey-card-cover{position:relative;display:block;width:190px;min-height:250px;flex:none;overflow:hidden;background:radial-gradient(ellipse at 70% 20%,rgba(185,245,79,.32),transparent 40%),linear-gradient(145deg,#283322,#080a08 72%);text-align:left}
        .journey-card-cover img,.journey-cover-art,.journey-cover-shade{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
        .journey-cover-art{display:grid;place-items:center;color:rgba(185,245,79,.65)}
        .journey-cover-shade{background:linear-gradient(180deg,rgba(0,0,0,.25),transparent 32%,rgba(0,0,0,.78))}
        .journey-type-chip,.journey-live-chip{position:absolute;top:12px;left:12px;display:inline-flex;align-items:center;gap:6px;padding:6px 9px;border:1px solid rgba(255,255,255,.2);border-radius:999px;background:rgba(0,0,0,.38);backdrop-filter:blur(10px);color:#eaf1e4;font-size:10px;font-weight:800}
        .journey-type-chip svg{color:#c1f17c}.journey-live-chip{left:auto;right:12px;color:#fff}.journey-live-chip i{width:6px;height:6px;border-radius:50%;background:#fb7185;box-shadow:0 0 8px #fb7185}
        .journey-cover-title{position:absolute;left:16px;right:16px;bottom:16px;color:#fff;font-family:Georgia,serif;font-size:23px;line-height:1.12;text-shadow:0 2px 18px #000}
        .journey-card-copy{display:flex;flex:1;min-width:0;flex-direction:column;padding:17px 18px 12px}
        .journey-card-title{color:#f0f3ed;text-align:left;font-family:Georgia,serif;font-size:21px;font-weight:700;line-height:1.18}
        .journey-card-excerpt{display:-webkit-box;overflow:hidden;-webkit-line-clamp:3;-webkit-box-orient:vertical;margin:8px 0 12px;color:#aab1a7;font-size:13px;line-height:1.55}
        .journey-latest{display:flex;align-items:center;gap:9px;padding:8px 10px;border:1px solid #262c25;border-left:2px solid #b9f54f;border-radius:11px;background:rgba(255,255,255,.02)}
        .journey-latest-mark{width:27px;height:27px;display:grid;place-items:center;border:1px solid rgba(185,245,79,.5);border-radius:8px;color:#b9f54f;flex:none}
        .journey-latest>span:last-child{min-width:0;display:grid;gap:3px}.journey-latest small{color:#b9f54f;font-size:9px;font-weight:800;letter-spacing:.07em;text-transform:uppercase}
        .journey-latest strong{overflow:hidden;color:#e3e8df;font-size:11px;font-weight:600;text-overflow:ellipsis;white-space:nowrap}
        .journey-card-meta{display:flex;align-items:center;gap:8px;margin-top:auto;padding-top:12px;color:#8f988c;font-size:10px}.journey-card-meta>span{display:inline-flex;align-items:center;gap:4px}.journey-verified{margin-left:-5px;color:#b9f54f}
        .journey-progress{display:flex;gap:4px;margin:9px 0 6px}.journey-progress i{height:3px;flex:1;border-radius:3px;background:#30362e}.journey-progress i.latest{background:#b9f54f;box-shadow:0 0 9px rgba(185,245,79,.4)}
        .journey-card-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;border-top:1px solid #222720;padding-top:7px}
        .journey-card-actions .rp-panel{padding:0;border:0;background:none;gap:0}.journey-card-actions .rp-btn,.journey-card-actions .rp-stat{padding:5px 7px;font-size:11px}
        .journey-read-button{flex:none;padding:7px 10px;border:1px solid rgba(185,245,79,.34);border-radius:999px;background:rgba(185,245,79,.08);color:#d8f6af;font-size:11px;font-weight:800;white-space:nowrap}.journey-read-button span{margin-left:4px}
        .journey-card.is-featured{display:block}.journey-card.is-featured .journey-card-cover{width:100%;height:auto;min-height:0;aspect-ratio:16/7}
        .journey-card.is-featured .journey-cover-title{left:24px;right:24px;bottom:20px;font-size:clamp(25px,3vw,36px)}
        .journey-card.is-featured .journey-card-copy{padding:14px 22px 14px}
        @media(max-width:699px){.journey-card{display:block;border-radius:0;border-left:0;border-right:0;margin-bottom:3px}.journey-card-cover{width:100%;height:auto;min-height:0;aspect-ratio:16/8}.journey-card-copy{padding:12px 14px}.journey-card-title{font-size:20px}.journey-card-excerpt{margin:6px 0 10px}.journey-card.is-featured .journey-card-cover{aspect-ratio:4/3}.journey-card.is-featured .journey-cover-title{left:15px;right:15px;bottom:15px;font-size:28px}.journey-card.is-featured .journey-card-copy{padding:12px 14px}.journey-card-actions .rp-btn,.journey-card-actions .rp-stat{padding:5px 4px;font-size:10px}.journey-read-button{padding:7px 8px;font-size:10px}}
      `}</style>
    </article>
  );
};

export default JourneyStoryCard;
