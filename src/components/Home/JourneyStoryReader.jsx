import React, { useEffect, useMemo, useState } from "react";
import ReactDOM from "react-dom";
import { AlertTriangle, ArrowLeft, BadgeCheck, BookOpen, Check, ChevronLeft, ChevronRight, Clock, Eye, Lightbulb, Quote, Radio, Rocket, Send, Sparkles, Trophy, X, Zap } from "lucide-react";
import ProfilePreview from "../Shared/ProfilePreview";
import ReactionPanel from "../Shared/ReactionPanel";
import storyService from "../../services/home/storyService";
import mediaUrlService from "../../services/shared/mediaUrlService";
import ParsedText from "../Shared/ParsedText";

const MOMENT_TYPES = {
  happened: { label: "Happened", icon: Zap, color: "#60a5fa" },
  did: { label: "I did", icon: Rocket, color: "#a3e635" },
  won: { label: "Win", icon: Trophy, color: "#fbbf24" },
  lesson: { label: "Lesson", icon: Lightbulb, color: "#c4b5fd" },
  setback: { label: "Setback", icon: AlertTriangle, color: "#f87171" },
  note: { label: "Note", icon: Quote, color: "#9aa39a" },
};

const JOURNEY_TYPES = { journey: "Journey", how: "How I did it", notes: "Notes", phase: "Life phase" };

const JourneyStoryReader = ({ story: initialStory, currentUser, onClose, onAuthorClick, onStoryUpdate }) => {
  const [story, setStory] = useState(initialStory);
  const [activeMoment, setActiveMoment] = useState(null);
  const [momentType, setMomentType] = useState("did");
  const [momentTitle, setMomentTitle] = useState("");
  const [momentBody, setMomentBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isOwner = story.user_id === currentUser?.id;

  const moments = useMemo(() => {
    const savedMoments = [...(story.story_moments || [])].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    const opening = {
      id: `${story.id}-opening`,
      user_id: story.user_id,
      moment_type: story.journey_first_moment_type || "happened",
      happened_at: "The beginning",
      title: "",
      body: story.full_content || story.preview,
      created_at: story.created_at,
      isOpening: true,
    };
    return [opening, ...savedMoments];
  }, [story]);

  const profile = {
    userId: story.user_id,
    author: story.profiles?.full_name || story.author || "Creator",
    username: story.profiles?.username || story.username || "creator",
    avatar: story.profiles?.avatar_id ? mediaUrlService.getAvatarUrl(story.profiles.avatar_id, 160) : null,
    verified: Boolean(story.profiles?.verified),
    createdAt: story.created_at,
  };
  const coverUrl = story.cover_image_id
    ? mediaUrlService.getStoryImageUrl(story.cover_image_id, 1400)
    : null;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.target instanceof HTMLElement && (
        !event.target.closest(".journey-reader") ||
        event.target.closest("input, textarea, select, [contenteditable='true']")
      )) return;
      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        event.preventDefault();
        setActiveMoment((current) => Math.min(moments.length - 1, (current ?? -1) + 1));
      }
      if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        event.preventDefault();
        setActiveMoment((current) => Math.max(0, (current ?? moments.length) - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [moments.length]);

  const publishMoment = async (event) => {
    event.preventDefault();
    if (!momentBody.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const newMoment = await storyService.addJourneyMoment(story.id, {
        momentType,
        title: momentTitle,
        body: momentBody,
      });
      const updated = { ...story, story_moments: [...(story.story_moments || []), newMoment] };
      setStory(updated);
      onStoryUpdate?.(updated);
      setMomentTitle("");
      setMomentBody("");
      setActiveMoment(moments.length);
    } catch (saveError) {
      setError(saveError.message || "Your update could not be published.");
    } finally {
      setSaving(false);
    }
  };

  const finishJourney = async () => {
    try {
      const updatedStatus = await storyService.setJourneyLive(story.id, !story.is_journey_live);
      const updated = { ...story, is_journey_live: updatedStatus.is_journey_live };
      setStory(updated);
      onStoryUpdate?.(updated);
    } catch (statusError) {
      setError(statusError.message || "Journey status could not be updated.");
    }
  };

  const portal = typeof document !== "undefined" ? document.body : null;
  if (!portal) return null;

  return ReactDOM.createPortal(
    <div className="journey-reader-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <button className="journey-reader-close" onClick={onClose} aria-label="Close journey"><X size={20} /></button>
      <button className="journey-reader-arrow previous" onClick={() => setActiveMoment((current) => Math.max(0, (current ?? moments.length) - 1))} aria-label="Previous moment"><ChevronLeft size={20} /></button>
      <button className="journey-reader-arrow next" onClick={() => setActiveMoment((current) => Math.min(moments.length - 1, (current ?? -1) + 1))} aria-label="Next moment"><ChevronRight size={20} /></button>
      <main className="journey-reader" role="dialog" aria-modal="true" aria-label={story.title}>
        <aside className="journey-map">
          <div className="journey-map-heading"><span>JOURNEY MAP</span><strong>{moments.length} moments{story.is_journey_live ? " · live" : ""}</strong></div>
          <nav aria-label="Journey moments">
            {moments.map((moment, index) => {
              const kind = MOMENT_TYPES[moment.moment_type] || MOMENT_TYPES.note;
              const Icon = kind.icon;
              return (
                <button key={moment.id} className={activeMoment === index ? "active" : ""} onClick={() => setActiveMoment(index)} style={{ "--moment-color": kind.color }}>
                  <Icon size={15} /><span><small>{moment.happened_at || new Date(moment.created_at).toLocaleDateString()}</small><strong>{moment.title || moment.body}</strong></span>
                </button>
              );
            })}
          </nav>
          <div className="journey-map-progress"><span style={{ width: `${Math.round(((activeMoment ?? 0) + 1) / moments.length * 100)}%` }} /></div>
        </aside>
        <section className="journey-reading-pane">
          <header className="journey-reader-header">
            <button onClick={onClose} aria-label="Back"><ArrowLeft size={18} /></button>
            <div className="journey-reader-author"><ProfilePreview profile={profile} onClick={onAuthorClick} size="small" />{profile.verified && <BadgeCheck size={14} />}</div>
            <span className="journey-reader-type"><BookOpen size={13} />{JOURNEY_TYPES[story.journey_type] || "Journey"}</span>
            {story.is_journey_live && <span className="journey-reader-live"><i />LIVE</span>}
          </header>
          <div className="journey-reader-scroll">
            <div className="journey-reader-hero" style={coverUrl ? { backgroundImage: `linear-gradient(180deg,rgba(0,0,0,.08),rgba(0,0,0,.88)),url("${coverUrl}")` } : undefined}>
              {!coverUrl && <Sparkles size={34} />}
              <span>{story.category || "STORY"}</span>
            </div>
            <article className="journey-reader-content">
              <div className="journey-intro-meta"><span><Clock size={13} />{moments.length} moments</span><span><Eye size={13} />{(story.views || 0).toLocaleString()} views</span></div>
              <h1>{story.title}</h1>
              <div className="journey-reader-byline"><ProfilePreview profile={profile} onClick={onAuthorClick} size="medium" /><span>Started {new Date(story.created_at).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}</span></div>
              <p className="journey-reader-intro">{story.preview}</p>
              <div className="journey-reader-kinds">
                {Object.entries(MOMENT_TYPES).map(([key, kind]) => {
                  const count = moments.filter((moment) => moment.moment_type === key).length;
                  if (!count) return null;
                  const Icon = kind.icon;
                  return <span key={key} style={{ "--moment-color": kind.color }}><Icon size={12} />{kind.label} · {count}</span>;
                })}
              </div>
              {story.is_journey_live && <div className="journey-live-note"><Radio size={16} /><span><strong>This story is still being written.</strong><small>New moments appear here as they happen.</small></span></div>}
              {isOwner && (
                <form className="journey-add-form" onSubmit={publishMoment}>
                  <div className="journey-form-heading"><span>ADD A MOMENT</span><button type="button" onClick={finishJourney}>{story.is_journey_live ? "Mark complete" : "Continue journey"}</button></div>
                  <div className="journey-moment-kinds">
                    {Object.entries(MOMENT_TYPES).map(([key, kind]) => {
                      const Icon = kind.icon;
                      return <button type="button" key={key} className={momentType === key ? "active" : ""} onClick={() => setMomentType(key)} style={{ "--moment-color": kind.color }}><Icon size={13} />{kind.label}</button>;
                    })}
                  </div>
                  <input value={momentTitle} onChange={(event) => setMomentTitle(event.target.value)} maxLength={140} placeholder="Moment title (optional)" aria-label="Moment title" />
                  <textarea value={momentBody} onChange={(event) => setMomentBody(event.target.value)} rows={4} maxLength={4000} placeholder="What just happened?" aria-label="Moment text" required />
                  {error && <p className="journey-form-error" role="alert">{error}</p>}
                  <button className="journey-publish-moment" type="submit" disabled={!momentBody.trim() || saving}>{saving ? "Publishing…" : <><Send size={14} /> Publish moment</>}</button>
                </form>
              )}
              <div className="journey-timeline">
                {moments.map((moment, index) => {
                  const kind = MOMENT_TYPES[moment.moment_type] || MOMENT_TYPES.note;
                  const Icon = kind.icon;
                  return (
                    <section key={moment.id} className={`journey-moment${activeMoment === index ? " selected" : ""}`} style={{ "--moment-color": kind.color }} onMouseEnter={() => setActiveMoment(index)}>
                      <span className="journey-moment-icon"><Icon size={16} /></span>
                      <div><div className="journey-moment-label">{kind.label}<time>{moment.happened_at || new Date(moment.created_at).toLocaleDateString()}</time></div>{moment.title && <h2>{moment.title}</h2>}<div className="journey-moment-body"><ParsedText text={moment.body} /></div></div>
                    </section>
                  );
                })}
              </div>
              <div className="journey-ending">
                {story.is_journey_live ? <Radio size={22} /> : <Check size={22} />}
                <span><strong>{story.is_journey_live ? "The next chapter is still to come." : "The end, for now."}</strong><small>{moments.length} moments · check back for what happens next.</small></span>
              </div>
              <div className="journey-engagement"><ReactionPanel content={{ ...story, type: "story" }} currentUser={currentUser} layout="horizontal" /></div>
            </article>
          </div>
        </section>
      </main>
      <style>{`
        .journey-reader-overlay{position:fixed;inset:0;z-index:100005;display:flex;align-items:center;justify-content:center;padding:30px;background:rgba(0,0,0,.82);backdrop-filter:blur(12px);animation:journey-reader-in .2s ease}
        .journey-reader{position:relative;display:flex;width:min(1120px,96vw);height:min(900px,92vh);overflow:hidden;border:1px solid #2c322b;border-radius:22px;background:#080a08;box-shadow:0 40px 100px rgba(0,0,0,.75)}
        .journey-map{display:flex;flex-direction:column;width:250px;flex:none;border-right:1px solid #252a24;background:#070907}
        .journey-map-heading{display:grid;gap:6px;padding:19px 18px;border-bottom:1px solid #242923}.journey-map-heading span,.journey-form-heading>span{color:#7d8679;font:700 9px ui-monospace,monospace;letter-spacing:.13em}.journey-map-heading strong{color:#e1e7dc;font-size:13px}
        .journey-map nav{flex:1;overflow:auto;padding:10px}.journey-map nav button{display:flex;align-items:center;gap:10px;width:100%;padding:10px;border-radius:12px;color:#91998e;text-align:left}.journey-map nav button.active{background:rgba(185,245,79,.09);color:var(--moment-color)}.journey-map nav button>span{display:grid;gap:4px;min-width:0}.journey-map nav small{color:#788075;font-size:9px}.journey-map nav strong{display:-webkit-box;overflow:hidden;-webkit-line-clamp:2;-webkit-box-orient:vertical;color:#d1d7cd;font-size:11px;font-weight:600;line-height:1.35}
        .journey-map-progress{height:3px;background:#252a24}.journey-map-progress span{display:block;height:100%;background:#b9f54f;transition:width .25s}
        .journey-reading-pane{display:flex;flex:1;min-width:0;flex-direction:column}
        .journey-reader-header{display:flex;align-items:center;gap:12px;min-height:62px;padding:9px 16px;border-bottom:1px solid #252a24;background:rgba(8,10,8,.95)}
        .journey-reader-header>button{width:34px;height:34px;display:grid;place-items:center;border:1px solid #2c322b;border-radius:50%;color:#e1e7dc}.journey-reader-author{display:flex;align-items:center;gap:4px;min-width:0}.journey-reader-author>svg{color:#b9f54f}.journey-reader-type{display:flex;align-items:center;gap:6px;margin-left:auto;color:#b9f54f;font-size:10px;font-weight:700}.journey-reader-live{display:inline-flex;align-items:center;gap:5px;color:#fda4af;font-size:9px;font-weight:900;letter-spacing:.09em}.journey-reader-live i{width:6px;height:6px;border-radius:50%;background:#fb7185}
        .journey-reader-scroll{flex:1;overflow:auto;overscroll-behavior:contain}.journey-reader-hero{height:190px;display:flex;align-items:center;justify-content:center;position:relative;background:radial-gradient(ellipse at 70% 15%,rgba(185,245,79,.19),transparent 40%),linear-gradient(145deg,#202a1d,#070907 72%);background-size:cover;background-position:center;color:#b9f54f}.journey-reader-hero>span{position:absolute;left:22px;top:18px;padding:6px 10px;border:1px solid rgba(255,255,255,.2);border-radius:999px;background:rgba(0,0,0,.4);color:#fff;font-size:9px;font-weight:800;letter-spacing:.12em}
        .journey-reader-content{max-width:760px;margin:0 auto;padding:24px 28px 48px}.journey-intro-meta{display:flex;gap:14px;color:#8c9588;font-size:10px}.journey-intro-meta span{display:flex;align-items:center;gap:5px}.journey-intro-meta svg{color:#b9f54f}.journey-reader-content>h1{margin:12px 0 15px;color:#f1f3ed;font-family:Georgia,'Times New Roman',serif;font-size:clamp(28px,4vw,40px);line-height:1.08;letter-spacing:-.03em}.journey-reader-byline{display:flex;align-items:center;gap:12px;padding-bottom:15px;border-bottom:1px solid #252a24;color:#838c7f;font-size:10px}.journey-reader-intro{margin:16px 0 14px;color:#b9c0b4;font-family:Georgia,'Times New Roman',serif;font-size:17px;line-height:1.65}
        .journey-reader-kinds{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:19px}.journey-reader-kinds span{display:inline-flex;align-items:center;gap:5px;padding:5px 8px;border:1px solid color-mix(in srgb,var(--moment-color) 45%,transparent);border-radius:999px;color:var(--moment-color);font-size:9px;font-weight:700}
        .journey-live-note{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid rgba(251,113,133,.35);border-radius:13px;background:rgba(25,7,10,.94);backdrop-filter:blur(10px);color:#fb7185}.journey-live-note span{display:grid;gap:3px;flex:1}.journey-live-note strong{color:#f8e9eb;font-size:11px}.journey-live-note small{color:#ad9397;font-size:10px}.journey-live-note i{color:#b69ba0;font-size:9px;font-style:normal}
        .journey-add-form{margin:17px 0 24px;padding:14px;border:1px dashed rgba(185,245,79,.4);border-radius:16px;background:rgba(185,245,79,.035)}
        .journey-form-heading{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.journey-form-heading button{color:#9ba394;font-size:10px}.journey-form-heading button:hover{color:#d8f6af}
        .journey-moment-kinds{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:9px}.journey-moment-kinds button{display:flex;align-items:center;gap:5px;padding:5px 8px;border:1px solid #2b302a;border-radius:999px;color:#8e978b;font-size:9px}.journey-moment-kinds button.active{border-color:var(--moment-color);color:var(--moment-color);background:rgba(255,255,255,.03)}
        .journey-add-form input,.journey-add-form textarea{display:block;width:100%;margin-top:8px;padding:10px 12px;border:1px solid #2b302a;border-radius:10px;outline:none;background:#050605;color:#eef1e9;font:inherit;font-size:12px}.journey-add-form input:focus,.journey-add-form textarea:focus{border-color:#b9f54f}.journey-add-form textarea{resize:vertical;line-height:1.5}
        .journey-form-error{margin:8px 0;color:#fca5a5;font-size:11px}.journey-publish-moment{display:flex;align-items:center;gap:6px;margin:9px 0 0 auto;padding:8px 12px;border-radius:999px;background:linear-gradient(180deg,#b9f54f,#84cc16);color:#0a1400;font-size:11px;font-weight:800}.journey-publish-moment:disabled{opacity:.45}
        .journey-timeline{position:relative;display:grid;gap:17px;margin:25px 0 24px 5px;padding-left:34px}.journey-timeline:before{content:"";position:absolute;left:19px;top:24px;bottom:22px;width:1px;background:linear-gradient(#b9f54f,rgba(185,245,79,.08))}
        .journey-moment{position:relative;scroll-margin-top:30px}.journey-moment-icon{position:absolute;left:-34px;top:0;width:38px;height:38px;display:grid;place-items:center;border:1px solid var(--moment-color);border-radius:12px;background:#080a08;color:var(--moment-color)}
        .journey-moment>div{padding:13px 15px;border:1px solid #252a24;border-radius:15px;background:linear-gradient(180deg,#0b0e0b,#060706)}.journey-moment.selected>div{border-color:color-mix(in srgb,var(--moment-color) 52%,#252a24)}
        .journey-moment-label{display:flex;align-items:center;gap:8px;color:var(--moment-color);font-size:10px;font-weight:800;letter-spacing:.09em;text-transform:uppercase}.journey-moment-label time{margin-left:auto;color:#80897d;font-size:10px;font-weight:500;letter-spacing:0;text-transform:none}.journey-moment h2{margin:8px 0 0;color:#e8ede3;font-size:15px}.journey-moment-body{margin-top:8px;color:#c0c7bc;font-family:Georgia,'Times New Roman',serif;font-size:15px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere}
        .journey-moment[data-kind=lesson]{border:0}
        .journey-ending{display:flex;align-items:center;gap:12px;padding:15px;border:1px solid rgba(185,245,79,.32);border-radius:16px;background:radial-gradient(100% 130% at 100% 0%,rgba(185,245,79,.1),transparent 60%),#070907;color:#b9f54f}.journey-ending span{display:grid;gap:4px}.journey-ending strong{color:#eef2e9;font-size:12px}.journey-ending small{color:#939c90;font-size:10px}
        .journey-engagement{margin-top:15px;padding-top:10px;border-top:1px solid #252a24}.journey-engagement .rp-panel{padding:0;border:0;background:transparent}
        .journey-reader-close,.journey-reader-arrow{position:fixed;z-index:2;width:40px;height:40px;display:grid;place-items:center;border:1px solid rgba(255,255,255,.2);border-radius:50%;background:rgba(5,6,5,.75);color:#e8ede3;backdrop-filter:blur(10px)}.journey-reader-close{top:22px;right:24px}.journey-reader-arrow{top:50%;transform:translateY(-50%)}.journey-reader-arrow.previous{left:calc(50% - min(560px,48vw) - 58px)}.journey-reader-arrow.next{right:calc(50% - min(560px,48vw) - 58px)}
        @keyframes journey-reader-in{from{opacity:0}to{opacity:1}}
        @media(max-width:850px){.journey-reader-overlay{padding:0}.journey-reader{width:100%;height:100dvh;border:0;border-radius:0}.journey-map{display:none}.journey-reader-close,.journey-reader-arrow{display:none}.journey-reader-header{padding-top:calc(9px + env(safe-area-inset-top))}.journey-reader-content{padding:20px 18px calc(40px + env(safe-area-inset-bottom))}.journey-reader-hero{height:150px}.journey-reader-content>h1{font-size:30px}}
      `}</style>
    </div>,
    portal,
  );
};

export default JourneyStoryReader;
