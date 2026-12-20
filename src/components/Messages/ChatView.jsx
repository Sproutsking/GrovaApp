// components/Messages/ChatView.jsx — NOVA CHAT v7 EMOJI+GIF
// ============================================================================
// v7 ADDS:
//  [EMOJI]  Full emoji picker button in the input bar (left of textarea)
//  [GIF]    Full GIF picker button (Tenor + Giphy fallback) in the input bar
//  [LAYOUT] Input bar now: [😊] [GIF] [textarea] [send] — matches GroupChatView
//  All v6 features preserved: null-guard outer wrapper, backgrounds, reply,
//  swipe-to-reply, context menu, tick status, online/offline, typing indicator.
// ============================================================================

import React, { useState, useEffect, useRef, useCallback, memo } from "react";
import { ChevronDown } from "lucide-react";
import { supabase } from "../../services/config/supabase";
import dmMessageService from "../../services/messages/dmMessageService";
import messageNotificationService from "../../services/messages/MessageNotificationService";
import onlineStatusService from "../../services/messages/onlineStatusService";
import conversationState from "../../services/messages/ConversationStateManager";
import backgroundService from "../../services/messages/BackgroundService";
import mediaUrlService from "../../services/shared/mediaUrlService";
import MessageStatusIcon from "./MessageStatusIcon";
import { getBoostNameColor } from "../Shared/profileVisuals";
import { getBoostNameDesign } from "../../services/boost/boostThemes";
import { useUserBoostTier } from "../../hooks/useUserBoostTier";
import LinkifiedText, { SharedContentMessage, parseSharedContent } from "../Shared/LinkifiedText";
import MessageContextMenu from "../Shared/MessageContextMenu";
import OptimizedImage from "../Shared/OptimizedImage";
import UserProfileModal from "../Modals/UserProfileModal";
import MessageList from "../Community/components/MessageList";
import CommunityMessageInput from "../Community/components/CommunityMessageInput";
import MessageDeletionControls from "./MessageDeletionControls";
import DirectMessagePoll, { DirectMessagePollModal } from "./DirectMessagePoll";
import { VerifiedBadgeCircle } from "../Shared/VerifiedBadges";
import { parseCommunityInviteMessage } from "../../utils/communityInviteMessage";
import { DIRECT_MESSAGE_POLL_PREFIX, parseDirectMessagePoll } from "../../services/messages/directMessagePoll";

// ─── GIF helpers ──────────────────────────────────────────────────────────────
const FALLBACK_GIFS = [
  { id:"f1",  url:"https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif",  preview:"https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/200.gif",  tags:["hi","hello","hey","wave"] },
  { id:"f2",  url:"https://media.giphy.com/media/3oEjI6SIIHBdRxXI40/giphy.gif", preview:"https://media.giphy.com/media/3oEjI6SIIHBdRxXI40/200.gif", tags:["lol","laugh","funny","haha"] },
  { id:"f3",  url:"https://media.giphy.com/media/d2Z9QYzA2aidiWn6/giphy.gif",   preview:"https://media.giphy.com/media/d2Z9QYzA2aidiWn6/200.gif",   tags:["fire","hot","amazing","wow"] },
  { id:"f4",  url:"https://media.giphy.com/media/xT9IgG50Lg7russbD6/giphy.gif", preview:"https://media.giphy.com/media/xT9IgG50Lg7russbD6/200.gif", tags:["clap","great","nice","good"] },
  { id:"f5",  url:"https://media.giphy.com/media/l3q2K5jinAlChoCLS/giphy.gif",  preview:"https://media.giphy.com/media/l3q2K5jinAlChoCLS/200.gif",  tags:["ok","fine","sure","alright"] },
  { id:"f6",  url:"https://media.giphy.com/media/fUSp9NJCKqHpBfxKvN/giphy.gif", preview:"https://media.giphy.com/media/fUSp9NJCKqHpBfxKvN/200.gif", tags:["sad","cry","no","miss"] },
  { id:"f7",  url:"https://media.giphy.com/media/l46CsHbZDSZKjsGNO/giphy.gif",  preview:"https://media.giphy.com/media/l46CsHbZDSZKjsGNO/200.gif",  tags:["yes","win","celebrate","yeah"] },
  { id:"f8",  url:"https://media.giphy.com/media/ZqlvCTNHpqrio/giphy.gif",      preview:"https://media.giphy.com/media/ZqlvCTNHpqrio/200.gif",      tags:["love","heart","cute","sweet"] },
  { id:"f9",  url:"https://media.giphy.com/media/oGO1MPNUVbbk4/giphy.gif",      preview:"https://media.giphy.com/media/oGO1MPNUVbbk4/200.gif",      tags:["think","hmm","idk","wait"] },
  { id:"f10", url:"https://media.giphy.com/media/11sBLVxNs7v6WA/giphy.gif",     preview:"https://media.giphy.com/media/11sBLVxNs7v6WA/200.gif",     tags:["deal","ok","agree","yes"] },
  { id:"f11", url:"https://media.giphy.com/media/ukMiDpZpm6B8/giphy.gif",       preview:"https://media.giphy.com/media/ukMiDpZpm6B8/200.gif",       tags:["party","celebrate","fun","woo"] },
  { id:"f12", url:"https://media.giphy.com/media/3ohzdIuqJoo8QdKlnW/giphy.gif", preview:"https://media.giphy.com/media/3ohzdIuqJoo8QdKlnW/200.gif", tags:["no","stop","nope","bad"] },
];

const searchGifs = async (query, limit = 12) => {
  try {
    const res = await fetch(`https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(query)}&key=AIzaSyC6bfxFR63-j8KFoiVHF4K5GKPZ5QLRHQE&limit=${limit}&media_filter=gif`);
    if (!res.ok) throw new Error("tenor");
    const d = await res.json();
    return (d.results||[]).map(r=>({
      id:r.id,
      url:r.media_formats?.gif?.url||r.media_formats?.tinygif?.url||"",
      preview:r.media_formats?.tinygif?.url||r.media_formats?.nanogif?.url||"",
    })).filter(g=>g.url);
  } catch {
    const q=query.toLowerCase();
    const f=FALLBACK_GIFS.filter(g=>g.tags.some(t=>q.includes(t)||t.includes(q)));
    return (f.length?f:FALLBACK_GIFS).slice(0,limit);
  }
};

// ─── Emoji data ───────────────────────────────────────────────────────────────
const EMOJI_CATS = {
  "⭐":["😂","🔥","❤️","👍","💀","🎉","😭","🤣","✨","💯","🫡","🙏","💪","🥹","😤","🫠","🤡","😎","🤯","🫶"],
  "😀":["😀","😃","😄","😁","😆","😅","🤣","😂","🙂","🙃","😉","😊","😇","🥰","😍","🤩","😘","😋","😛","😜","🤪","😝","🤑","🤗","🤔","😐","😑","😶","😏","😒","🙄","😬","🤥","😌","😔","😴","😷","🤒","🤕","🤧","🥵","🥶","😵","🤯","🥳","😎","😕","😮","😲","😳","🥺","😦","😧","😢","😭","😱","😞","😩","😫","😤","😡","💀","💩","🤡","👻","👽","🤖"],
  "👋":["👋","🤚","🖐","✋","🖖","👌","🤌","🤏","✌","🤞","🤟","🤘","🤙","👈","👉","👆","👇","☝","👍","👎","✊","👊","🤛","🤜","👏","🙌","👐","🤲","🤝","🙏","💪","🦾"],
  "❤️":["❤️","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","❤️‍🔥","💕","💞","💓","💗","💖","💘","💝","💟","♥️","❣️"],
  "🔥":["🔥","💫","⭐","🌟","✨","💥","❄️","🌈","☀️","🌊","🌙","⚡","💧","🌸","🌺","🍀","🎉","🎊","🎈","🎁","🏆","🥇","💎","🚀","🛸","🌍","🎯","💯","🔮","🌀"],
  "🍕":["🍕","🍔","🌮","🌯","🍜","🍣","🍰","🎂","🧁","🍩","🍦","☕","🧋","🍺","🥂","🍷","🥃","🍸","🍹","🧉","🍾","🥤","🧃","🫖","🍫","🍬","🍭","🍿","🥜","🫘"],
  "✈️":["✈️","🚀","🛸","🚗","🚕","🏎","🏍","🛵","🚲","🛴","🚁","⛵","🚢","🏖","🏝","🏔","🗺","🌋","🏕","🏠","🏯","🗼","🎡","🎢"],
  "📱":["📱","💻","⌨️","🖥","🖨","🖱","📷","📸","🎥","📺","📻","🎙","⌚","🔋","🔌","💡","🔦","🕯","💸","💳","💰","💎","⚖️","🔧","🔨","⚙️","🔑","🗝","🔐","🔒","🚪"],
};

// ─── Icons ────────────────────────────────────────────────────────────────────
const Ic = {
  Back:    ()=><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>,
  More:    ()=><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="19" r="1.2"/></svg>,
  Phone:   ()=><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z"/></svg>,
  Video:   ()=><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>,
  Reply:   ()=><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 00-4-4H4"/></svg>,
  Copy:    ()=><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>,
  Delete:  ()=><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M9 6V4h6v2"/></svg>,
  Palette: ()=><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 011.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>,
  Down:    ()=><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>,
  Close:   ()=><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>,
  Info:    ()=><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>,
  Send:    ()=><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>,
  Smile:   ()=><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>,
  Gif:     ()=><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M8 12h4M10 10v4"/><path d="M14 10h2a2 2 0 010 4h-2"/></svg>,
  Search:  ()=><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>,
};

const RANK = { sent:0, delivered:1, read:2 };

// ─── Context Menu ─────────────────────────────────────────────────────────────
const ContextMenu = memo(({ msg, pos, isMe, onReply, onCopy, onDelete, onClose }) => {
  const menuRef = useRef(null);
  const [style, setStyle] = useState({ opacity:0, left:pos.x, top:pos.y });
  useEffect(()=>{
    const el=menuRef.current; if(!el) return;
    const rect=el.getBoundingClientRect();
    let{x,y}=pos;
    if(x+rect.width>window.innerWidth-16)x=window.innerWidth-rect.width-16;
    if(x<16)x=16;
    if(y+rect.height>window.innerHeight-16)y=y-rect.height-8;
    if(y<16)y=16;
    setStyle({left:x,top:y,opacity:1});
  },[pos]);
  useEffect(()=>{
    const h=e=>{if(!menuRef.current?.contains(e.target))onClose();};
    const t=setTimeout(()=>document.addEventListener("pointerdown",h),50);
    return()=>{clearTimeout(t);document.removeEventListener("pointerdown",h);};
  },[onClose]);
  const items=[
    {label:"Reply",icon:<Ic.Reply/>,action:onReply,color:"#84cc16"},
    {label:"Copy",icon:<Ic.Copy/>,action:onCopy,color:"#ccc"},
    isMe&&{label:"Info",icon:<Ic.Info/>,action:()=>{},color:"#60a5fa"},
    isMe&&{label:"Delete",icon:<Ic.Delete/>,action:onDelete,color:"#ef4444"},
  ].filter(Boolean);
  return (
    <div className="cv-ctx-overlay" onPointerDown={e=>{e.stopPropagation();onClose();}}>
      <div ref={menuRef} className="cv-ctx-menu" style={style} onPointerDown={e=>e.stopPropagation()}>
        {items.map(({label,icon,action,color})=>(
          <button key={label} className="cv-ctx-item" style={{color}}
            onClick={e=>{e.stopPropagation();action?.();onClose();}}>
            <span className="cv-ctx-icon">{icon}</span><span>{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
});
ContextMenu.displayName="ContextMenu";

// ─── Reply Quote ──────────────────────────────────────────────────────────────
const ReplyQuote = memo(({ replyToId, messages, onScrollTo, replyTier = "normal", replyColor = "#9cff00" }) => {
  const original = messages.find(m=>m.id===replyToId);
  if (!original) return null;
  return (
    <div className={`cv-rq reply-tier-${replyTier}`} style={{ "--reply-color": replyColor }} onClick={()=>onScrollTo?.(replyToId)}>
      <div className="cv-rq-bar"/>
      <div className="cv-rq-text">{original.content?.slice(0,80)||"Message"}</div>
    </div>
  );
});
ReplyQuote.displayName="ReplyQuote";

// ─── Emoji Picker (for ChatView) ──────────────────────────────────────────────
const EmojiPicker = memo(({ onSelect, onClose }) => {
  const [cat,setCat]=useState("⭐"); const [srch,setSrch]=useState("");
  const ref=useRef(null); const iRef=useRef(null);
  useEffect(()=>{iRef.current?.focus();},[]);
  useEffect(()=>{
    const h=e=>{if(!ref.current?.contains(e.target))onClose();};
    const t=setTimeout(()=>document.addEventListener("pointerdown",h),100);
    return()=>{clearTimeout(t);document.removeEventListener("pointerdown",h);};
  },[onClose]);
  const emojis=srch?Object.values(EMOJI_CATS).flat().filter((e,i,a)=>a.indexOf(e)===i):(EMOJI_CATS[cat]||[]);
  return (
    <div ref={ref} className="cv-ep" onPointerDown={e=>e.stopPropagation()}>
      <div className="cv-ep-sr"><Ic.Search/><input ref={iRef} value={srch} onChange={e=>setSrch(e.target.value)} placeholder="Search emoji…" className="cv-ep-inp"/></div>
      {!srch&&<div className="cv-ep-cats">{Object.keys(EMOJI_CATS).map(k=><button key={k} onClick={()=>setCat(k)} className={`cv-ep-cb${cat===k?" cv-ep-cb-on":""}`}>{k}</button>)}</div>}
      <div className="cv-ep-grid">{emojis.map((e,i)=><button key={i} onClick={()=>onSelect(e)} className="cv-ep-em" onMouseEnter={ev=>{ev.currentTarget.style.background="rgba(132,204,22,.15)";ev.currentTarget.style.transform="scale(1.2)";}} onMouseLeave={ev=>{ev.currentTarget.style.background="transparent";ev.currentTarget.style.transform="scale(1)";}}>{e}</button>)}</div>
    </div>
  );
});
EmojiPicker.displayName="EmojiPicker";

// ─── GIF Picker (for ChatView) ────────────────────────────────────────────────
const GifPicker = memo(({ onSelect, onClose }) => {
  const [q,setQ]=useState(""); const [gifs,setGifs]=useState(FALLBACK_GIFS.slice(0,8)); const [ld,setLd]=useState(false);
  const ref=useRef(null); const iRef=useRef(null); const tmr=useRef(null);
  const QUICK=["hi","lol","fire","love","yes","no","wow","party","thanks","ok","cool","sad"];
  useEffect(()=>{iRef.current?.focus();},[]);
  useEffect(()=>{
    const h=e=>{if(!ref.current?.contains(e.target))onClose();};
    const t=setTimeout(()=>document.addEventListener("pointerdown",h),100);
    return()=>{clearTimeout(t);document.removeEventListener("pointerdown",h);};
  },[onClose]);
  useEffect(()=>{
    if(q.length<2){setGifs(FALLBACK_GIFS.slice(0,12));return;}
    clearTimeout(tmr.current);
    tmr.current=setTimeout(async()=>{setLd(true);setGifs(await searchGifs(q));setLd(false);},400);
    return()=>clearTimeout(tmr.current);
  },[q]);
  return (
    <div ref={ref} className="cv-gp" onPointerDown={e=>e.stopPropagation()}>
      <div className="cv-gp-top">
        <div className="cv-ep-sr"><Ic.Search/><input ref={iRef} value={q} onChange={e=>setQ(e.target.value)} placeholder="Search GIFs…" className="cv-ep-inp"/></div>
        <div className="cv-gp-quick">{QUICK.map(k=><button key={k} onClick={()=>setQ(k)} className={`cv-gp-chip${q===k?" cv-gp-chip-on":""}`}>{k}</button>)}</div>
      </div>
      <div className="cv-gp-grid">
        {ld && (
          <div style={{gridColumn:"1/-1",display:"flex",justifyContent:"center",padding:20}}>
            <div className="cv-spinner"/>
          </div>
        )}
        {!ld && gifs.map(g => (
          <button key={g.id} onClick={()=>onSelect(g.url)} className="cv-gp-item">
            <img
              src={g.preview||g.url}
              alt=""
              loading="lazy"
              className="cv-gp-img"
              onMouseEnter={e=>{ e.currentTarget.style.transform="scale(1.04)"; }}
              onMouseLeave={e=>{ e.currentTarget.style.transform="scale(1)"; }}
            />
          </button>
        ))}
      </div>
      <div style={{padding:"3px 10px 6px",fontSize:10,color:"#333",textAlign:"right"}}>Tenor · Giphy fallback</div>
    </div>
  );
});
GifPicker.displayName="GifPicker";

// ─── Message Row ──────────────────────────────────────────────────────────────
const MessageRow = memo(({ msg, isMe, showAv, showTail, avatarUrl, otherName, otherVerified, boostTier, boostThemeId, boostFontId, boostColorId, messages, onReply, onScrollTo, getTickStatus, fmtTime, currentUserId, currentUserName, currentUserVerified, currentUser, otherUser, onNavigate, onReaction, onDeleted, onOpenMenu, onProfileClick }) => {
  const [swipeX,setSX]=useState(0); const [swiping,setSw]=useState(false);
  const [rAnim,setRAnim]=useState(false);
  const touchX=useRef(null); const touchY=useRef(null); const suppressPointerMenu=useRef(false); const rowRef=useRef(null);
  const TH=60;
  const onTouchStart=e=>{touchX.current=e.touches[0].clientX;touchY.current=e.touches[0].clientY;};
  const onTouchMove=e=>{const dx=e.touches[0].clientX-(touchX.current||0);const dy=Math.abs(e.touches[0].clientY-(touchY.current||0));if(dy>12)return;if(Math.abs(dx)>8){setSw(true);setSX(Math.max(-90,Math.min(90,dx)));}};
  const onTouchEnd=()=>{if(swiping){if(Math.abs(swipeX)>=TH){suppressPointerMenu.current=true;setRAnim(true);setTimeout(()=>setRAnim(false),400);onReply?.(msg);}setSw(false);setSX(0);}};
  const onMessageClick=e=>{
    if (suppressPointerMenu.current) {
      suppressPointerMenu.current = false;
      return;
    }
    touchX.current = null;
    if (e.target.closest("button, a, input, textarea")) return;
    const r=e.currentTarget.getBoundingClientRect();
    onOpenMenu?.(msg,{x:isMe?r.left+8:r.right-8,y:r.top+r.height/2});
  };
  const handleMenuButtonClick=(event)=>{
    event.preventDefault();
    event.stopPropagation();
    const r = event.currentTarget.closest(".cv-bubble")?.getBoundingClientRect();
    if (!r) return;
    const x = isMe ? r.left + 12 : r.right - 12;
    const y = r.top + 12;
    onOpenMenu?.(msg,{ x, y });
  };
  useEffect(()=>{
    if(avatarUrl) mediaUrlService.preloadMediaUrl(avatarUrl, { type: "image", priority: "high" });
  },[avatarUrl]);
  const replyTarget = msg.reply_to_id ? messages.find((m) => m.id === msg.reply_to_id) : null;
  const replyTier = ["silver", "gold", "diamond"].includes(replyTarget?.user?.subscription_tier) ? replyTarget.user.subscription_tier : "normal";
  const replyColor = replyTier === "normal" ? "#9cff00" : getBoostNameDesign(replyTier, replyTarget?.user?.boost_selections?.fontId, replyTarget?.user?.boost_selections?.colorId).color?.color || "#9cff00";
  const renderContent=(c, opts={})=>{
    if(!c||typeof c!=="string"||/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c.trim()))
      return <span className="cv-bad">[message unavailable]</span>;
    if(c.startsWith("↩ Replying to status:")){const m=c.match(/↩ Replying to status: "(.+)"/);return(<span><span style={{color:"#84cc16",fontSize:12,display:"block",marginBottom:3}}>↩ Status reply</span>{m?<em style={{opacity:.7}}>{`"${m[1]}"`}</em>:c}</span>);}
    if(c.startsWith("↗ Forwarded message")){const lines=c.split("\n");return(<span className="cv-forwarded"><span className="cv-forwarded-label">↗ Forwarded message</span><span className="cv-forwarded-body">{lines.slice(1).join("\n")}</span></span>);}
    if(c.startsWith(DIRECT_MESSAGE_POLL_PREFIX)){
      const poll = parseDirectMessagePoll(c);
      return poll
        ? <DirectMessagePoll messageId={opts.messageId} poll={poll} isPending={opts.pending}/>
        : <span className="cv-bad">[poll unavailable]</span>;
    }
    const communityInvite = parseCommunityInviteMessage(c);
    if (communityInvite) {
      const bannerUrl = communityInvite.bannerId
        ? mediaUrlService.getImageUrl(communityInvite.bannerId, {
            width: 900,
            height: 320,
            quality: "auto",
            format: "auto",
          })
        : null;
      const iconBorder = communityInvite.iconBorder === "none"
        ? "none"
        : communityInvite.iconBorder === "lime"
          ? "2px solid rgba(156,255,0,.7)"
          : communityInvite.iconBorder === "dashed"
            ? "2px dashed rgba(156,255,0,.65)"
            : "1px solid rgba(255,255,255,.25)";
      return (
        <div className="cv-community-invite">
          <div
            className="cv-community-invite-preview"
            style={{
              background: bannerUrl
                ? `linear-gradient(135deg,rgba(0,0,0,.52),rgba(0,0,0,.72)),url("${bannerUrl}") center/cover`
                : communityInvite.bannerGradient || "linear-gradient(135deg,#203b28,#101a13)",
            }}
          >
            <div className="cv-community-invite-icon" style={{ border: iconBorder }}>
              {communityInvite.icon.startsWith("http")
                ? <img src={communityInvite.icon} alt="" />
                : communityInvite.icon || "🌟"}
            </div>
            <div className="cv-community-invite-copy">
              <span>COMMUNITY INVITE</span>
              <strong>{communityInvite.name}</strong>
              {communityInvite.description && <small>{communityInvite.description}</small>}
            </div>
          </div>
          <a className="cv-community-invite-join" href={communityInvite.inviteLink}>Join community</a>
        </div>
      );
    }
    if(c.startsWith("__GIF__:")){
      const gifUrl = c.replace("__GIF__:","").trim();
      if(!gifUrl) return null;
      // Validate URL before rendering
      if(!/^https?:\/\//.test(gifUrl)) return <span className="cv-bad">[invalid GIF]</span>;
      return (
        <div style={{width:220, height:170, borderRadius:10, overflow:"hidden"}}>
          <OptimizedImage 
            src={gifUrl} 
            alt="GIF" 
            width={220}
            height={170}
            maxWidth={220}
            objectFit="cover"
            loading="lazy"
            fetchPriority="high"
            enableOptimization={true}
            quality="auto:best"
          />
        </div>
      );
    }
    return parseSharedContent(c)
      ? <SharedContentMessage onNavigate={onNavigate} isMine={isMe} showSender={opts.showSender ?? true} senderDisplayName={opts.senderDisplayName || (isMe ? "You" : otherName || "Someone")}>{c}</SharedContentMessage>
      : <LinkifiedText onNavigate={onNavigate}>{c}</LinkifiedText>;
  };
  return (
    <div ref={rowRef} className={["cv-msg",isMe?"cv-me":"cv-them",msg._optimistic?"cv-opt":"",msg._failed?"cv-fail":"",rAnim?"cv-rpulse":""].filter(Boolean).join(" ")}
      onClick={onMessageClick} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}
      data-msg-id={msg.id}>
      {swiping&&<div className="cv-swipe-ind" style={{opacity:Math.min(1,Math.abs(swipeX)/TH),transform:`scale(${.6+.4*Math.min(1,Math.abs(swipeX)/TH)})`,[isMe?"right":"left"]:"calc(100% + 10px)"}}><Ic.Reply/></div>}
      {showAv ? (
        <button
          type="button"
          className="cv-avatar"
          onClick={() => onProfileClick?.(isMe ? currentUser : (msg.user || otherUser || null))}
          aria-label={isMe ? `View ${currentUserName || "your"} profile` : `View ${otherName || "user"}'s profile`}
          style={{ cursor: "pointer" }}
        >
          {avatarUrl ? <img src={avatarUrl} alt={isMe ? (currentUserName || "You") : (otherName || "User")} loading="eager" fetchPriority="high" /> : ((isMe ? (currentUserName || "You") : (otherName || "U")).charAt(0).toUpperCase())}
        </button>
      ) : <div className="cv-avatar-sp" />}
      <div className={["cv-bubble",isMe?"cv-bme":"cv-bthem",showTail&&!isMe?"cv-tail-l":"",showTail&&isMe?"cv-tail-r":""].filter(Boolean).join(" ")} style={{transform:swiping?`translateX(calc(4px + ${swipeX*.5}px))`:"translateX(4px)",transition:swiping?"none":"transform 0.25s cubic-bezier(.34,1.56,.64,1)", paddingLeft: 2, paddingRight: 2}}>
        <button className={`cv-message-menu-btn ${isMe ? "cv-message-menu-btn-me" : "cv-message-menu-btn-them"}`} type="button" onClick={handleMenuButtonClick} aria-label="Message options">
          <Ic.More/>
        </button>
        {showAv&&<button type="button" className="cv-msg-author" onClick={() => onProfileClick?.(isMe ? currentUser : (msg.user || otherUser || null))} style={{ color: getBoostNameDesign(boostTier, boostFontId, boostColorId).color?.color || getBoostNameColor(boostTier, boostThemeId) || "#9cff00", fontFamily: getBoostNameDesign(boostTier, boostFontId, boostColorId).font?.family, fontWeight: getBoostNameDesign(boostTier, boostFontId, boostColorId).font?.weight }}>{(isMe ? (currentUserName || "You") : (otherName||"Unknown"))}{(isMe ? currentUserVerified : otherVerified)&&<VerifiedBadgeCircle tier="silver" size={16} />}</button>}
        {msg.reply_to_id&&<ReplyQuote
          replyToId={msg.reply_to_id}
          messages={messages}
          onScrollTo={onScrollTo}
          replyTier={replyTier}
          replyColor={replyColor}
        />}
        <div className="cv-content">{renderContent(msg.content, { showSender: !!showAv || isMe, messageId: msg.id, pending: msg._optimistic })}</div>
        {msg.reactions && Object.keys(msg.reactions).length > 0 && <div className="cv-reactions">{Object.entries(msg.reactions).map(([emoji, data]) => <button key={emoji} className={`cv-reaction-pill${data.users?.includes(currentUserId) ? " cv-reaction-pill-on" : ""}`} onClick={() => onReaction?.(emoji)}>{emoji} {data.count}</button>)}</div>}
        <div className={`cv-meta${isMe?" cv-meta-me":""}`}>
          <span className="cv-time">{fmtTime(msg.created_at)}</span>
          {isMe&&<span className="cv-st">{getTickStatus(msg)}</span>}
        </div>
      </div>
    </div>
  );
});
MessageRow.displayName="MessageRow";

// ─── Reply Bar ────────────────────────────────────────────────────────────────
const ReplyBar = memo(({ replyTo, onCancel }) => {
  if (!replyTo) return null;
  return (
    <div className="cv-reply-bar">
      <div className="cv-rb-line"/>
      <div className="cv-rb-content">
        <div className="cv-rb-label">Replying to</div>
        <div className="cv-rb-text">{replyTo.content?.slice(0,80)||"..."}</div>
      </div>
      <button className="cv-rb-x" onClick={onCancel}><Ic.Close/></button>
    </div>
  );
});
ReplyBar.displayName="ReplyBar";

// ─── Message Input — NOW WITH EMOJI + GIF ─────────────────────────────────────
const MessageInput = memo(({ onSend, onTyping, replyTo, onCancelReply }) => {
  const [val,setVal]       = useState("");
  const [showEmoji,setEmo] = useState(false);
  const [showGif,setGif]   = useState(false);
  const taRef  = useRef(null);
  const tyTO   = useRef(null);

  useEffect(()=>{ if(replyTo) taRef.current?.focus(); },[replyTo]);

  const onChange=e=>{
    setVal(e.target.value);
    clearTimeout(tyTO.current); onTyping?.();
    tyTO.current=setTimeout(()=>{},2500);
    const ta=taRef.current;
    if(ta){ta.style.height="auto";ta.style.height=Math.min(ta.scrollHeight,120)+"px";}
  };

  const submit=()=>{
    const t=val.trim(); if(!t) return;
    onSend(t,replyTo?.id||null);
    setVal(""); if(taRef.current)taRef.current.style.height="auto";
    onCancelReply?.(); setEmo(false); setGif(false);
  };

  const sendGif=(url)=>{
    onSend(`__GIF__:${url}`,replyTo?.id||null);
    onCancelReply?.(); setGif(false);
  };

  return (
    <div className="cv-input-root">
      {showGif&&(
        <div className="cv-gp-wrap">
          <GifPicker onSelect={sendGif} onClose={()=>setGif(false)}/>
        </div>
      )}
      <ReplyBar replyTo={replyTo} onCancel={onCancelReply}/>
      <div className="cv-input-bar">
        {/* [GIF] button */}
        <button className={`cv-input-icon-btn cv-iib-gif${showGif?" cv-iib-gif-on":""}`}
          onClick={()=>{setGif(s=>!s);setEmo(false);}} title="GIF">
          <Ic.Gif/>
        </button>
        <textarea ref={taRef} className="cv-input-ta" value={val} onChange={onChange}
          onKeyDown={e=>e.key==="Enter"&&!e.shiftKey&&(e.preventDefault(),submit())}
          placeholder="Message…" rows={1} maxLength={4000}/>
        <button className="cv-send-btn" onClick={submit} disabled={!val.trim()} aria-label="Send"><Ic.Send/></button>
      </div>
    </div>
  );
});
MessageInput.displayName="MessageInput";

// ════════════════════════════════════════════════════════════════════════════
// ChatView outer wrapper — null guard, no hooks
// ════════════════════════════════════════════════════════════════════════════
const ChatView = ({ conversation, currentUser, focusComposer = false, onBack, onStartCall, onNavigate }) => {
  if (!conversation) return null;
  if (typeof conversation!=="object") return null;
  if (typeof conversation.id!=="string"||conversation.id.length===0) return null;
  if (!conversation.otherUser) return null;
  if (typeof conversation.otherUser!=="object") return null;
  if (typeof conversation.otherUser.id!=="string"||conversation.otherUser.id.length===0) return null;
  if (!currentUser?.id) return null;
  return <ChatViewInner conversation={conversation} currentUser={currentUser} focusComposer={focusComposer} onBack={onBack} onStartCall={onStartCall} onNavigate={onNavigate}/>;
};

// ─── ChatViewInner ────────────────────────────────────────────────────────────
const ChatViewInner = ({ conversation, currentUser, focusComposer = false, onBack, onStartCall, onNavigate }) => {
  const [messages,setMessages]         = useState([]);
  const [loading,setLoading]           = useState(true);
  const [messageLoadError,setMessageLoadError] = useState(false);
  const [status,setStatus]             = useState({online:false,lastSeenText:"Offline"});
  const [typing,setTyping]             = useState({isTyping:false,userName:""});
  const [showMenu,setShowMenu]         = useState(false);
  const [showSettings,setShowSettings] = useState(false);
  const [blocked,setBlocked]           = useState(false);
  const [messagePreferences,setMessagePreferences] = useState(null);
  const [showBgPicker,setShowBgPicker] = useState(false);
  const [showJump,setShowJump]         = useState(false);
  const [newMessageId,setNewMessageId] = useState(null);
  const [selectedBg,setSelectedBg]     = useState(()=>backgroundService.getConversationBackground(conversation.id));
  const [readStatus,setReadStatus]     = useState({});
  const [replyTo,setReplyTo]           = useState(null);
  const [messageMenu, setMessageMenu] = useState(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState([]);
  const [profileTarget, setProfileTarget] = useState(null);
  const [messageInput, setMessageInput] = useState("");
  const [showPollComposer, setShowPollComposer] = useState(false);

  const endRef=useRef(null); const containerRef=useRef(null);
  const tyTO=useRef(null); const isAtBottom=useRef(true);
  const unsubCh=useRef(null); const unsubDB=useRef(null);
  const messagesRequestRef=useRef(0);
  const msgsRef=useRef([]); useEffect(()=>{msgsRef.current=messages;},[messages]);

  const convId=conversation.id; const otherUser=conversation.otherUser;
  const currentUserBoost = useUserBoostTier(currentUser?.id);
  const otherBoost = useUserBoostTier(otherUser?.id);
  const bgs=backgroundService.getBackgrounds();
  const activeBg = bgs.find((bg) => bg.id === selectedBg) || bgs[0];
  const bgStyle=backgroundService.getBgStyle(selectedBg);
  const isDefault=activeBg?.isDefault===true;

  const scrollToBottom=(b="smooth")=>{endRef.current?.scrollIntoView({behavior:b});setShowJump(false);};
  const handleScroll=()=>{
    if(!containerRef.current)return;
    const{scrollTop,scrollHeight,clientHeight}=containerRef.current;
    const wasAtBottom=isAtBottom.current;
    isAtBottom.current=scrollHeight-scrollTop-clientHeight<80;
    setShowJump(!isAtBottom.current&&msgsRef.current.length>=2);
    const divider=containerRef.current.querySelector("[data-new-message-divider]");
    if(divider&&divider.getBoundingClientRect().top<containerRef.current.getBoundingClientRect().top-4)setNewMessageId(null);
    if(isAtBottom.current&&!wasAtBottom)dmMessageService.markRead(convId,currentUser.id);
  };

  const patchStatus=useCallback((ids,ns)=>{
    if(!ids?.length)return;
    setReadStatus(prev=>{const next={...prev};ids.forEach(id=>{if(!id)return;if((RANK[ns]??-1)>(RANK[prev[id]]??-1))next[id]=ns;});return next;});
  },[]);

  const seedFromMessages=useCallback(msgs=>{
    setReadStatus(prev=>{
      const next={...prev};
      msgs.forEach(m=>{
        if(!m.id)return;
        const db=m.read?"read":m.delivered?"delivered":"sent";
        if(m.sender_id!==currentUser.id){if(RANK["read"]>(RANK[prev[m.id]]??-1))next[m.id]="read";}
        else{if((RANK[db]??0)>(RANK[prev[m.id]]??-1))next[m.id]=db;}
      });
      return next;
    });
  },[currentUser.id]);

  const markOurRead=useCallback(()=>{
    const ids=msgsRef.current.filter(m=>m.sender_id===currentUser.id&&m.id).map(m=>m.id);
    patchStatus(ids,"read");
  },[currentUser.id,patchStatus]);

  useEffect(()=>{
    conversationState.setActive(convId);
    messageNotificationService.setActiveConversation(convId);
    return()=>{
      conversationState.clearActive();
      messageNotificationService.clearActiveConversation();
    };
  },[convId]);
  const loadConversationMessages=useCallback(async()=>{
    const requestId = ++messagesRequestRef.current;
    const cached=conversationState.getMessages?.(convId)||[];
    setMessages(cached);
    setLoading(cached.length===0);
    setMessageLoadError(false);
    setReadStatus({});
    setNewMessageId(null);
    try {
      const msgs=await dmMessageService.loadMessages(convId);
      if (requestId !== messagesRequestRef.current) return;
      setMessages(msgs); setLoading(false); seedFromMessages(msgs);
      const firstUnread = msgs.find((message) => String(message.sender_id) !== String(currentUser.id) && !message.read);
      setNewMessageId(firstUnread?.id || null);
      if (firstUnread) dmMessageService.markRead(convId,currentUser.id);
      setTimeout(()=>{
        const divider=containerRef.current?.querySelector("[data-new-message-divider]");
        if(firstUnread&&divider)divider.scrollIntoView({behavior:"instant",block:"start"});
        else endRef.current?.scrollIntoView({behavior:"instant"});
      },50);
    } catch (error) {
      console.error("[DM] Could not load conversation messages:", error);
      if (requestId !== messagesRequestRef.current) return;
      setMessageLoadError(true);
      setLoading(false);
    }
  },[convId,currentUser.id,seedFromMessages]);
  useEffect(()=>{ loadConversationMessages(); },[loadConversationMessages]);

  useEffect(()=>{
    const unsub=dmMessageService.subscribeToConversation(convId,{
      onMessage:msg=>{
        const incoming=String(msg.sender_id)!==String(currentUser.id)&&msg.id;
        if(isAtBottom.current){
          setTimeout(scrollToBottom,10);
          if(incoming){patchStatus([msg.id],"read");dmMessageService.markRead(convId,currentUser.id);}
        }else{
          setShowJump(true);
          if(incoming)setNewMessageId((current)=>current||msg.id);
        }
      },
      onDelivered:tempId=>{const m=msgsRef.current.find(x=>x.id===tempId||x._tempId===tempId);if(m?.id&&!m.id.startsWith("temp_"))patchStatus([m.id],"delivered");patchStatus([tempId],"delivered");},
      onRead:uid=>{if(uid!==currentUser.id)markOurRead();},
      onTyping:(uid,isTy,uname)=>{if(uid===otherUser?.id){setTyping({isTyping:isTy,userName:uname||otherUser?.full_name||"User"});if(isTy&&isAtBottom.current)setTimeout(scrollToBottom,100);}},
    });
    unsubCh.current=unsub; return()=>{if(unsubCh.current)unsubCh.current();};
  },[convId,otherUser?.id,otherUser?.full_name,currentUser.id,patchStatus,markOurRead]);

  useEffect(()=>{
    const ch=supabase.channel(`msg-watch:${convId}:${currentUser.id}`)
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"messages",filter:`conversation_id=eq.${convId}`},({new:u})=>{
        if(!u?.id||u.sender_id!==currentUser.id)return;
        if(u.read)patchStatus([u.id],"read");else if(u.delivered)patchStatus([u.id],"delivered");
      }).subscribe();
    unsubDB.current=ch; return()=>{if(unsubDB.current){supabase.removeChannel(unsubDB.current);unsubDB.current=null;}};
  },[convId,currentUser.id,patchStatus]);

  useEffect(()=>{
    const update=()=>{const msgs=[...conversationState.getMessages(convId)];setMessages(msgs);seedFromMessages(msgs);};
    const unsub=conversationState.subscribe(update); update(); return unsub;
  },[convId,seedFromMessages]);

  useEffect(()=>{
    onlineStatusService.fetchStatus(otherUser?.id).then(setStatus);
    const unsub=onlineStatusService.subscribe((uid,st)=>{if(uid===otherUser?.id)setStatus(st);}); return unsub;
  },[otherUser?.id]);

  useEffect(()=>{
    let active=true;
    Promise.all([
      dmMessageService.isUserBlocked(currentUser.id,otherUser.id),
      dmMessageService.getMessagingPreferences(currentUser.id),
    ]).then(([isBlocked,preferences])=>{if(active){setBlocked(isBlocked);setMessagePreferences(preferences);}})
      .catch(error=>console.warn("[DM] settings load:",error));
    return()=>{active=false;};
  },[currentUser.id,otherUser.id]);

  const handleTypingLocal=()=>{
    dmMessageService.sendTyping(convId,true,currentUser.fullName||currentUser.full_name||currentUser.name);
    clearTimeout(tyTO.current); tyTO.current=setTimeout(()=>dmMessageService.sendTyping(convId,false),2500);
  };

  const handleSend=async(text,replyToId=null,files=[],sendOptions={})=>{
    if((!text?.trim() && !files.length) || blocked)return false;
    clearTimeout(tyTO.current); dmMessageService.sendTyping(convId,false); setReplyTo(null);
    try {
      const sending = dmMessageService.sendMessage(convId,text,currentUser.id,replyToId,files);
      setTimeout(scrollToBottom,10);
      const sent = await sending;
      if(sent?.id)patchStatus([sent.id],"sent");
      setTimeout(scrollToBottom,10);
      return true;
    }
    catch(e){console.error("send:",e);if(!sendOptions.voiceOnly)alert(e.message||"Message could not be sent.");return e.messageSent === true;}
  };

  const handleBlock=async()=>{
    try{if(blocked)await dmMessageService.unblockUser(currentUser.id,otherUser.id);else await dmMessageService.blockUser(currentUser.id,otherUser.id);setBlocked(!blocked);setShowMenu(false);setShowSettings(false);}
    catch(error){alert(error.message||"Could not update block settings.");}
  };
  const handleReport=async()=>{
    try{await dmMessageService.reportUser({reporterId:currentUser.id,reportedUserId:otherUser.id,conversationId:convId,reason:"user"});setShowMenu(false);setShowSettings(false);alert("Report submitted. Thank you for helping keep messaging safe.");}
    catch(error){alert(error.message||"Could not submit report.");}
  };
  const updatePreference=async(key,value)=>{
    const previous=messagePreferences; const next={...previous,[key]:value}; setMessagePreferences(next);
    try{await dmMessageService.updateMessagingPreferences(currentUser.id,next);}
    catch(error){setMessagePreferences(previous);alert(error.message||"Could not save messaging settings.");}
  };

  const toggleReaction = useCallback(async (messageId, emoji) => {
    const current = msgsRef.current.find((message) => message.id === messageId);
    const previous = current?.reactions || {};
    const hasReacted = previous[emoji]?.users?.includes(currentUser.id);
    const next = JSON.parse(JSON.stringify(previous));
    const entry = next[emoji] || { count: 0, users: [] };
    entry.users = hasReacted ? entry.users.filter((id) => id !== currentUser.id) : [...entry.users, currentUser.id];
    entry.count = hasReacted ? Math.max(0, entry.count - 1) : entry.count + 1;
    if (!entry.count) delete next[emoji]; else next[emoji] = entry;
    setMessages((items) => items.map((item) => item.id === messageId ? { ...item, reactions: next } : item));
    try {
      if (hasReacted) await dmMessageService.removeReaction(messageId, currentUser.id, emoji);
      else await dmMessageService.addReaction(messageId, currentUser.id, emoji);
    } catch {
      setMessages((items) => items.map((item) => item.id === messageId ? { ...item, reactions: previous } : item));
    }
  }, [currentUser.id]);

  const communityMessages = messages.map((message) => ({
    ...message,
    user_id: message.sender_id || message.user_id,
    user: message.user || (String(message.sender_id || message.user_id) === String(currentUser.id) ? currentUser : otherUser),
  }));
  const selectedMessages = communityMessages.filter((message) => selectedMessageIds.includes(String(message.id)));
  const toggleMessageSelection = useCallback((message) => {
    const messageId = String(message.id);
    setSelectedMessageIds((current) => current.includes(messageId)
      ? current.filter((id) => id !== messageId)
      : [...current, messageId]);
  }, []);

  const scrollToMessage=useCallback(msgId=>{
    const el=containerRef.current?.querySelector(`[data-message-id="${msgId}"], [data-msg-id="${msgId}"]`);
    if(el){el.scrollIntoView({behavior:"smooth",block:"center"});el.classList.add("cv-highlight");setTimeout(()=>el.classList.remove("cv-highlight"),1500);}
  },[]);

  const getMessageState = (msg) => {
    if (msg._failed) return "failed";
    if (msg._optimistic) return "sending";
    const local=readStatus[msg.id];const db=msg.read?"read":msg.delivered?"delivered":"sent";
    const res=(RANK[local]??-1)>=(RANK[db]??-1)?(local||db):db;
    return res;
  };
  const getTickStatus=msg=>{
    const state = getMessageState(msg);
    return <span className={`cv-tk cv-tk-${state === "failed" ? "red" : state === "read" ? "read" : state === "delivered" ? "dlvr" : state === "sending" ? "sending" : "sent"}`}>
      <MessageStatusIcon status={state} />
    </span>;
  };

  const fmtTime=d=>{if(!d)return"";const dt=new Date(d);const h=dt.getHours()%12||12;const m=dt.getMinutes().toString().padStart(2,"0");return`${h}:${m} ${dt.getHours()>=12?"PM":"AM"}`;};
  const avatarMetadata = otherUser?.avatar_metadata || otherUser?.avatarMetadata || {};
  const avatarSource = otherUser?.avatar_url || otherUser?.avatarUrl || otherUser?.avatar || otherUser?.avatar_id || avatarMetadata.url || avatarMetadata.publicUrl || avatarMetadata.avatar_url;
  const avatarUrl = avatarSource ? mediaUrlService.resolveAvatarUrl(avatarSource, 200) : null;
  const currentUserAvatarMetadata = currentUser?.avatar_metadata || currentUser?.avatarMetadata || {};
  const currentUserAvatarSource = currentUser?.avatar_url || currentUser?.avatarUrl || currentUser?.avatar || currentUser?.avatar_id || currentUser?.avatarId || currentUserAvatarMetadata.url || currentUserAvatarMetadata.publicUrl || currentUserAvatarMetadata.avatar_url;
  const currentUserAvatarUrl = currentUserAvatarSource ? mediaUrlService.resolveAvatarUrl(currentUserAvatarSource, 200) : null;
  useEffect(()=>{
    if(avatarUrl) mediaUrlService.preloadMediaUrl(avatarUrl, { type: "image", priority: "high" });
    if(currentUserAvatarUrl) mediaUrlService.preloadMediaUrl(currentUserAvatarUrl, { type: "image", priority: "high" });
  },[avatarUrl,currentUserAvatarUrl]);

  return (
    <div className="cv-root">
      {/* Header */}
      <div className="cv-head">
        <button className="cv-back-btn" onClick={onBack}><Ic.Back/></button>
        <div className="cv-head-info">
          <div className="cv-head-av-wrap">
            <div className="cv-head-av-frame"><div className="cv-head-av">{avatarUrl?<img src={avatarUrl} alt={otherUser?.full_name} loading="eager" fetchPriority="high"/>:(otherUser?.full_name||"U").charAt(0).toUpperCase()}</div></div>
            <div className={`cv-head-dot${status.online?" cv-dot-on":""}`}/>
          </div>
          <div className="cv-head-text">
            <div className="cv-head-name">{otherUser?.full_name||"Unknown"}</div>
            <div className={`cv-head-status${status.online?" cv-st-on":""}`}>
              {typing.isTyping?<span className="cv-typing-lbl">typing…</span>:status.lastSeenText}
            </div>
          </div>
        </div>
        <div className="cv-head-right">
          {onStartCall&&<>
            <button className="cv-call-btn cv-call-audio" onClick={()=>onStartCall("audio")} title="Voice call"><Ic.Phone/></button>
            <button className="cv-call-btn cv-call-video" onClick={()=>onStartCall("video")} title="Video call"><Ic.Video/></button>
          </>}
          <button className="cv-more-btn" onClick={()=>setShowMenu(m=>!m)}><Ic.More/></button>
        </div>
        {showMenu&&<>
          <div className="cv-overlay" onClick={()=>setShowMenu(false)}/>
          <div className="cv-menu">
            <button onClick={()=>{setShowBgPicker(true);setShowMenu(false);}}><Ic.Palette/><span>Change Background</span></button>
            <button onClick={()=>{setShowSettings(true);setShowMenu(false);}}><Ic.Info/><span>Messaging Settings</span></button>
            <button className="cv-menu-danger" onClick={handleBlock}><span>{blocked ? "🔓" : "🚫"}</span><span>{blocked ? "Unblock User" : "Block User"}</span></button>
            <button className="cv-menu-danger" onClick={handleReport}><span>⚑</span><span>Report User</span></button>
          </div>
        </>}
        {showBgPicker&&<>
          <div className="cv-overlay" onClick={()=>setShowBgPicker(false)}/>
          <div className="cv-bgpicker">
            {bgs.map((b,i)=>(
              <button key={b.id || i} className={`cv-bgopt${selectedBg===b.id?" cv-bgopt-on":""}`}
                onClick={()=>{backgroundService.setConversationBackground(convId,b.id);setSelectedBg(b.id);setShowBgPicker(false);}}>
                {b.isDefault?<div className="cv-bgprev cv-bgprev-grid"/>:b.image?<img src={b.image} alt={b.name}/>:<div className="cv-bgprev" style={{background:b.value}}/>}
                <span>{b.name}</span>
              </button>
            ))}
          </div>
        </>}
        {showSettings&&messagePreferences&&<>
          <div className="cv-overlay" onClick={()=>setShowSettings(false)}/>
          <div className="cv-settings-panel">
            <div className="cv-settings-head"><strong>Messaging Settings</strong><button onClick={()=>setShowSettings(false)}><Ic.Close/></button></div>
            <p>Control how this conversation behaves on your account.</p>
            {[['read_receipts','Read receipts'],['typing_indicators','Typing indicators'],['message_notifications','Message notifications'],['media_auto_download','Auto-download media']].map(([key,label])=><label className="cv-setting-row" key={key}><span>{label}</span><input type="checkbox" checked={Boolean(messagePreferences[key])} onChange={e=>updatePreference(key,e.target.checked)}/></label>)}
            <button className="cv-settings-report" onClick={handleReport}>Report {otherUser?.full_name||"user"}</button>
          </div>
        </>}
      </div>

      {/* Messages */}
      <div className={`cv-msgs${isDefault?" cv-msgs-default":""}`} style={bgStyle} ref={containerRef} onScroll={handleScroll}>
        <div className="cv-msgs-overlay"/>
        <div className="cv-msgs-content">
          {loading&&<div className="cv-loading"><div className="cv-spinner"/></div>}
          {!loading&&communityMessages.length===0&&(
            <div className={`cv-chat-empty${messageLoadError?" cv-chat-error":""}`} role={messageLoadError?"alert":"status"}>
              <strong>{messageLoadError?"Could not load messages":"Start the conversation"}</strong>
              <span>{messageLoadError?"Check your connection and try again.":"Send a message to get things going."}</span>
              {messageLoadError&&<button type="button" onClick={loadConversationMessages}>Retry</button>}
            </div>
          )}
          <MessageList
            messages={communityMessages}
            pendingMessages={[]}
            loading={loading}
            userId={currentUser.id}
            currentUser={currentUser}
            messagesEndRef={endRef}
            onContextMenu={(event, message) => {
              event.preventDefault();
              setMessageMenu({ message, position: { x: event.clientX, y: event.clientY } });
            }}
            onMessageLongPress={(event, message) => {
              const touch = event.changedTouches?.[0] || event.touches?.[0];
              setMessageMenu({ message, position: { x: touch?.clientX || 24, y: touch?.clientY || window.innerHeight * 0.5 } });
            }}
            selectionMode={selectionMode}
            selectedMessageIds={selectedMessageIds}
            onToggleMessageSelection={toggleMessageSelection}
            onProfileClick={(user) => user && setProfileTarget(user)}
            onReply={setReplyTo}
            onReplyNavigate={(_, messageId) => scrollToMessage(messageId)}
            onNavigate={onNavigate}
            getMessageStatus={getMessageState}
            newMessageId={newMessageId}
            messageMode="direct"
            onReactionClick={toggleReaction}
          />
          {typing.isTyping && <div className="cv-community-typing">{typing.userName} is typing…</div>}
          <div ref={endRef}/>
        </div>
        {showJump&&<button className="jump-btn" onClick={()=>scrollToBottom()} aria-label="Scroll to latest messages"><ChevronDown size={18}/></button>}
      </div>

      {messageMenu && (
        <MessageContextMenu
          position={messageMenu.position}
          message={messageMenu.message}
          userId={currentUser.id}
          onReply={() => setReplyTo(messageMenu.message)}
          onCopy={() => navigator.clipboard?.writeText(messageMenu.message.content || "")}
          onDelete={async () => {
            try {
              if (String(messageMenu.message.sender_id) !== String(currentUser.id)) return;
              await dmMessageService.deleteMessage(messageMenu.message.id, currentUser.id, convId);
              setMessages((items) => items.filter((item) => String(item.id) !== String(messageMenu.message.id)));
            } catch (error) {
              console.error("Error deleting direct message:", error);
              alert(error.message || "Failed to delete direct message");
            }
          }}
          onBeginDeleteSelection={() => {
            setSelectionMode(true);
            setSelectedMessageIds([String(messageMenu.message.id)]);
          }}
          onReaction={(emoji) => toggleReaction(messageMenu.message.id, emoji)}
          onForward={() => dmMessageService.sendMessage(convId, `↗ Forwarded message\n${messageMenu.message.content}`, currentUser.id)}
          onReport={() => window.alert("Message reported.")}
          onClose={() => setMessageMenu(null)}
        />
      )}

      <MessageDeletionControls
        kind="direct"
        conversationId={convId}
        userId={currentUser.id}
        selectionMode={selectionMode}
        selectedMessages={selectedMessages}
        onCancelSelection={() => { setSelectionMode(false); setSelectedMessageIds([]); }}
        onMessagesRemoved={(removedIds, { deletedIds = [] } = {}) => {
          const removed = new Set(removedIds.map(String));
          removed.forEach((messageId) => conversationState.deleteMessage(messageId));
          if (deletedIds.length) dmMessageService.broadcastMessageDeletion(convId, deletedIds);
          setMessages((items) => items.filter((message) => !removed.has(String(message.id))));
        }}
      />
      {!selectionMode && <CommunityMessageInput
        value={messageInput}
        onChange={(value) => { setMessageInput(value); handleTypingLocal(); }}
        onSend={(_, files, sendOptions = {}) => {
          const draft = sendOptions.voiceOnly ? "" : messageInput;
          if (!sendOptions.voiceOnly) setMessageInput("");
          return handleSend(draft, replyTo?.id || null, files || [], sendOptions).then((sent) => {
            if (sent === false && !sendOptions.voiceOnly) setMessageInput((current) => current || draft);
            return sent;
          });
        }}
        placeholder="Message…"
        focusOnMount={focusComposer}
        typingUsers={typing.isTyping ? [{ userName: typing.userName }] : []}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        members={[currentUser, otherUser]}
        onCreatePoll={() => setShowPollComposer(true)}
      />}
      {showPollComposer && <DirectMessagePollModal
        onClose={() => setShowPollComposer(false)}
        onSubmit={(content) => handleSend(content)}
      />}
      {profileTarget && <UserProfileModal user={profileTarget} currentUser={currentUser} onClose={() => setProfileTarget(null)} />}
      <style>{CV_CSS}</style>
    </div>
  );
};

export const CV_CSS = `
.cv-root{display:flex;flex-direction:column;height:100%;background:#000;overflow:hidden;position:relative;}
.cv-root .msg-bubble.them{--message-tail-fill:#111111;--message-tail-edge:rgba(255,255,255,.14);background:var(--message-tail-fill);border-color:rgba(255,255,255,.12);box-shadow:0 4px 14px rgba(0,0,0,.16);}
.cv-root .msg-bubble.me{--message-tail-fill:#144d37;--message-tail-edge:rgba(20,77,55,.85);background:var(--message-tail-fill);background-image:none;border-color:rgba(20,77,55,.85);box-shadow:0 4px 14px rgba(0,0,0,.2);}
.cv-root .msg-list-wrapper.direct-message-list{padding:10px 10px 12px;}
.cv-root .direct-message-list .msg-item{gap:0;margin-bottom:0;padding:0 2px;}
.cv-root .direct-message-list .msg-item.clustered{margin-bottom:3px;}
.cv-root .direct-message-list .msg-item.same-author-next:not(.clustered){margin-bottom:6px;}
.cv-root .direct-message-list .msg-item.different-author-next{margin-bottom:10px;}
.cv-root .direct-message-list .mra-wrapper{flex:0 1 84%;max-width:84%;}
.cv-root .direct-message-list .msg-item.me .msg-content,
.cv-root .direct-message-list .msg-item.me .msg-reply-quote{text-align:left;}
.cv-root .direct-message-list .msg-reply-quote-preview{align-items:flex-start;}
.cv-root .direct-message-list .msg-time{color:#a1aaa2;}
.cv-root .direct-message-list .msg-bubble{backdrop-filter:none;}
.cv-community-invite{width:min(280px,100%);overflow:hidden;border:1px solid rgba(156,255,0,.22);border-radius:12px;background:#0b100d;}
.cv-community-invite-preview{display:flex;align-items:center;gap:10px;min-height:84px;padding:12px;color:#fff;background-size:cover;background-position:center;}
.cv-community-invite-icon{display:grid;place-items:center;flex:0 0 42px;width:42px;height:42px;overflow:hidden;border-radius:12px;background:rgba(0,0,0,.36);font-size:24px;}
.cv-community-invite-icon img{width:100%;height:100%;object-fit:cover;}
.cv-community-invite-copy{display:flex;flex-direction:column;gap:3px;min-width:0;}
.cv-community-invite-copy span{color:#c3ef9b;font-size:9px;font-weight:900;letter-spacing:.08em;}
.cv-community-invite-copy strong,.cv-community-invite-copy small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.cv-community-invite-copy strong{font-size:13px;}
.cv-community-invite-copy small{max-width:205px;color:rgba(255,255,255,.74);font-size:11px;}
.cv-community-invite-join{display:flex;align-items:center;justify-content:center;min-height:38px;border-top:1px solid rgba(156,255,0,.12);background:rgba(156,255,0,.08);color:#b6ed87;font-size:12px;font-weight:800;text-decoration:none;}
.cv-community-invite-join:hover{background:rgba(156,255,0,.15);color:#d8ffbb;}
.cv-head{display:flex;align-items:center;gap:10px;padding:calc(env(safe-area-inset-top,0px)+10px) 14px 10px;background:rgba(0,0,0,.98);border-bottom:1px solid rgba(132,204,22,.1);position:relative;z-index:10;flex-shrink:0;min-height:56px;padding: 0 10px;}
.cv-back-btn{width:34px;height:34px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);color:#84cc16;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;transition:background .2s;}
.cv-back-btn:hover{background:rgba(132,204,22,.1);}
.cv-head-info{display:flex;align-items:center;gap:10px;flex:1;min-width:0;}
.cv-head-av-wrap{position:relative;flex-shrink:0;width:38px;height:38px;}
.cv-head-av-frame{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;border:1px solid rgba(132,204,22,.28);box-shadow:0 0 0 3px rgba(132,204,22,.06);flex-shrink:0;}
.cv-head-av{width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,#1a1a1a,#222);display:flex;align-items:center;justify-content:center;font-size:calc((15px) + 1px);font-weight:700;color:#84cc16;overflow:hidden;}
.cv-head-av img{width:100%;height:100%;object-fit:cover;}
.cv-head-dot{position:absolute;bottom:-1px;right:-1px;width:11px;height:11px;border-radius:50%;border:2.5px solid #000;background:#333;z-index:2;transition:background .3s;}
.cv-head-dot.cv-dot-on{background:#22c55e;}
.cv-head-text{flex:1;min-width:0;}
.cv-head-name{font-size:calc((14px) + 1px);font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.cv-head-status{font-size:calc((11px) + 1px);color:#87918a;transition:color .3s;}
.cv-head-status.cv-st-on{color:#22c55e;}
.cv-typing-lbl{color:#84cc16;font-style:italic;}
.cv-head-right{display:flex;align-items:center;gap:5px;flex-shrink:0;}
.cv-call-btn{width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:background .15s;}
.cv-call-audio{background:rgba(132,204,22,.08);border:1px solid rgba(132,204,22,.2);color:#84cc16;}
.cv-call-audio:hover{background:rgba(132,204,22,.16);}
.cv-call-video{background:rgba(96,165,250,.08);border:1px solid rgba(96,165,250,.2);color:#60a5fa;}
.cv-call-video:hover{background:rgba(96,165,250,.16);}
.cv-more-btn{width:32px;height:32px;border-radius:9px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);color:#84cc16;display:flex;align-items:center;justify-content:center;cursor:pointer;}
.cv-overlay{position:fixed;inset:0;z-index:20;}
.cv-menu{position:absolute;top:54px;right:12px;background:#111;border:1px solid rgba(132,204,22,.2);border-radius:12px;padding:6px;z-index:30;min-width:180px;}
.cv-menu button{display:flex;align-items:center;gap:8px;width:100%;padding:9px 12px;background:transparent;border:none;border-radius:8px;color:#ccc;font-size:calc((13px) + 1px);cursor:pointer;}
.cv-menu button:hover{background:rgba(255,255,255,.05);}
.cv-menu .cv-menu-danger{color:#fb7185;}
.cv-settings-panel{position:absolute;top:54px;right:12px;background:#111;border:1px solid rgba(132,204,22,.2);border-radius:14px;padding:14px;z-index:30;width:min(290px,calc(100vw - 24px));box-shadow:0 16px 48px rgba(0,0,0,.7);}
.cv-settings-head{display:flex;align-items:center;justify-content:space-between;color:#fff;font-size:calc((14px) + 1px);}
.cv-settings-head button{border:0;background:transparent;color:#888;cursor:pointer;display:flex;}
.cv-settings-panel p{font-size:calc((11px) + 1px);color:#777;line-height:1.5;margin:8px 0 12px;}
.cv-setting-row{display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-top:1px solid rgba(255,255,255,.07);color:#ccc;font-size:calc((12px) + 1px);cursor:pointer;}
.cv-setting-row input{accent-color:#84cc16;width:17px;height:17px;}
.cv-settings-report{width:100%;margin-top:10px;padding:9px;border:1px solid rgba(251,113,133,.3);border-radius:8px;background:rgba(251,113,133,.08);color:#fb7185;cursor:pointer;}
.cv-bgpicker{position:absolute;top:54px;right:12px;background:#111;border:1px solid rgba(132,204,22,.2);border-radius:14px;padding:8px;display:flex;flex-direction:column;gap:4px;z-index:30;max-height:70vh;overflow-y:auto;width:200px;}
.cv-bgopt{display:flex;align-items:center;gap:10px;padding:7px 10px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.06);border-radius:8px;color:#ccc;font-size:calc((13px) + 1px);cursor:pointer;text-align:left;transition:background .15s;}
.cv-bgopt:hover{background:rgba(255,255,255,.06);}
.cv-bgopt.cv-bgopt-on{background:rgba(132,204,22,.12);border-color:rgba(132,204,22,.35);color:#84cc16;}
.cv-bgopt img{width:32px;height:32px;border-radius:6px;object-fit:cover;flex-shrink:0;}
.cv-bgprev{width:32px;height:32px;border-radius:6px;flex-shrink:0;}
.cv-bgprev-grid{background:repeating-linear-gradient(90deg,rgba(132,204,22,.25) 0px,rgba(132,204,22,.25) 1px,transparent 1px,transparent 8px),repeating-linear-gradient(0deg,rgba(132,204,22,.25) 0px,rgba(132,204,22,.25) 1px,transparent 1px,transparent 8px),#000;border:1px solid rgba(132,204,22,.3);}
.cv-msgs{flex:1;overflow-y:auto;position:relative;-webkit-overflow-scrolling:touch;}
.cv-msgs::-webkit-scrollbar{width:3px;}.cv-msgs::-webkit-scrollbar-thumb{background:rgba(255,255,255,.08);border-radius:2px;}
.cv-msgs-overlay{position:absolute;inset:0;background:rgba(0,0,0,.06);pointer-events:none;z-index:0;}
.cv-msgs-default .cv-msgs-overlay{background:rgba(0,0,0,.08);}
.cv-msgs-content{position:relative;z-index:1;padding:0 2px 4px;display:flex;flex-direction:column;gap:0;}
.cv-loading{display:flex;justify-content:center;padding:40px;}
.cv-chat-empty{display:flex;flex-direction:column;align-items:center;gap:7px;padding:48px 20px;text-align:center;color:#a1aaa2;}
.cv-chat-empty strong{color:#e5e7eb;font-size:calc((15px) + 1px);}
.cv-chat-empty span{font-size:calc((13px) + 1px);}
.cv-chat-error strong{color:#fca5a5;}
.cv-chat-empty button{margin-top:5px;padding:7px 14px;border:1px solid rgba(132,204,22,.35);border-radius:10px;background:rgba(132,204,22,.1);color:#baff82;font-weight:700;cursor:pointer;}
.cv-spinner{width:22px;height:22px;border:2px solid rgba(132,204,22,.15);border-top-color:#84cc16;border-radius:50%;animation:cvSpin .7s linear infinite;}
@keyframes cvSpin{to{transform:rotate(360deg)}}
.cv-root .jump-btn{position:fixed;bottom:80px;right:18px;z-index:15;width:38px;height:38px;border-radius:50%;background:rgba(10,12,10,.96);border:1.5px solid rgba(156,255,0,.4);color:#9cff00;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 6px 16px rgba(0,0,0,.4);transition:all .2s cubic-bezier(.34,1.56,.64,1);}
.cv-root .jump-btn:hover{transform:scale(1.1) translateY(-2px);box-shadow:0 8px 24px rgba(156,255,0,.2);}
.cv-msg{display:flex;align-items:flex-start;gap:2px;animation:cvMsgIn .18s ease-out both;position:relative;user-select:none;margin-bottom:0;}
.cv-me{flex-direction:row-reverse;}.cv-opt{opacity:.65;}.cv-fail{opacity:.45;}
@keyframes cvMsgIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
.cv-avatar{width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,#1a1a1a,#222);border:2px solid rgba(132,204,22,.18);display:flex;align-items:center;justify-content:center;font-size:calc((13px) + 1px);font-weight:700;color:#84cc16;overflow:hidden;flex-shrink:0;box-sizing:border-box;}
.cv-avatar img{width:100%;height:100%;object-fit:cover;}
.cv-avatar-sp{width:34px;flex-shrink:0;}
.cv-bubble{max-width:70%;min-width:0;padding:0 2px 4px;border-radius:14px!important;word-break:break-word;overflow-wrap:anywhere;box-sizing:border-box;backdrop-filter:blur(10px);position:relative;will-change:transform;box-shadow:0 4px 16px rgba(0,0,0,.12);overflow:hidden;}
.cv-bthem{background:#111111;border:1px solid rgba(255,255,255,.12);box-shadow:0 5px 18px rgba(0,0,0,.18);}
.cv-bme{background:#144d37;border:1px solid rgba(20,77,55,.85);box-shadow:0 5px 18px rgba(0,0,0,.2),inset 0 1px 0 rgba(255,255,255,.06);}
.cv-message-menu-btn{position:absolute;top:8px;width:24px;height:24px;border-radius:8px;border:1px solid rgba(156,255,0,.22);background:rgba(10,12,10,.72);color:#dfffc8;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;z-index:4;box-shadow:0 8px 18px rgba(0,0,0,.28);transition:transform .15s ease, background .15s ease, border-color .15s ease;}
.cv-message-menu-btn:hover{transform:translateY(-1px);background:rgba(156,255,0,.10);border-color:rgba(156,255,0,.35);}
.cv-message-menu-btn:focus-visible{outline:2px solid rgba(156,255,0,.4);outline-offset:2px;}
.cv-message-menu-btn-me{left:8px;}
.cv-message-menu-btn-them{right:8px;}
.cv-bubble .cv-content{padding-top:2px;}
.cv-tail-l.cv-bthem{border-top-left-radius:0;}
.cv-tail-r.cv-bme{border-top-right-radius:0;}
.cv-tail-l.cv-bthem::before{content:"";position:absolute;top:-1px;left:-6px;width:0;height:0;border-style:solid;border-width:8px 0 0 7px;border-color:#111111 transparent transparent transparent;}
.cv-tail-l.cv-bthem::after{content:"";position:absolute;top:-1px;left:-7px;width:0;height:0;border-style:solid;border-width:9px 0 0 8px;border-color:rgba(255,255,255,.08) transparent transparent transparent;z-index:-1;}
.cv-tail-r.cv-bme::before{content:"";position:absolute;top:0;right:-6px;width:0;height:0;border-style:solid;border-width:8px 7px 0 0;border-color:#144d37 transparent transparent transparent;}
.cv-tail-r.cv-bme::after{content:"";position:absolute;top:0;right:-7px;width:0;height:0;border-style:solid;border-width:9px 8px 0 0;border-color:rgba(156,255,0,.26) transparent transparent transparent;z-index:-1;}
.cv-msg-author{font-size:calc((12px) + 1px);font-weight:800;color:#9cff00;margin:0 0 5px;line-height:1.1;display:flex;align-items:center;justify-content:flex-start;gap:5px;min-width:0;max-width:100%;}
.cv-bme .cv-msg-author{justify-content:flex-end;padding-right:26px;margin-right:12px;}
.cv-bthem .cv-msg-author{justify-content:flex-start;padding-left:8px;margin-left:12px;}
.cv-bme .cv-meta{justify-content:flex-start;width:100%;}.cv-bthem .cv-meta{justify-content:flex-end;}
.cv-content{max-width:100%;min-width:0;font-size:calc((14px) + 1px);color:#f1f5ef;line-height:1.5;word-break:break-word;overflow-wrap:anywhere;white-space:pre-wrap;}
.cv-msg-verified{display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;margin-left:5px;border-radius:50%;background:#84cc16;color:#071007;font-size:calc((10px) + 1px);font-weight:900;line-height:1;vertical-align:middle;}
.cv-bme .cv-content{color:#f1f9e8;text-align:right;}

.cv-reactions{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px;}
.cv-reaction-pill{padding:3px 8px;border-radius:12px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);color:#aeb7aa;cursor:pointer;font-size:calc((11px) + 1px);transition:background .15s,border-color .15s,color .15s,transform .15s;}
.cv-reaction-pill:hover{background:rgba(156,255,0,.1);border-color:rgba(156,255,0,.3);color:#d5f7bd;transform:translateY(-1px);}
.cv-reaction-pill-on{background:rgba(132,204,22,.16);border-color:rgba(132,204,22,.45);color:#baff82;}
.cv-forwarded{display:flex;flex-direction:column;gap:5px;padding:7px 9px;border-left:3px solid #84cc16;background:linear-gradient(135deg,rgba(132,204,22,.14),rgba(132,204,22,.04));border-radius:0 8px 8px 0;white-space:pre-wrap;box-shadow:inset 0 1px rgba(255,255,255,.05);}
.cv-forwarded-label{font-size:calc((10px) + 1px);font-weight:800;color:#9cff00;letter-spacing:.2px;}
.cv-forwarded-body{font-size:calc((13px) + 1px);color:inherit;}
.cv-poll-card{width:min(360px,100%);box-sizing:border-box;padding:12px;border:1px solid rgba(156,255,0,.2);border-radius:12px;background:linear-gradient(145deg,rgba(8,19,10,.88),rgba(7,11,8,.96));text-align:left;box-shadow:inset 0 1px rgba(255,255,255,.04);}
.cv-poll-eyebrow{display:flex;align-items:center;gap:6px;color:#a8e979;font-size:10px;font-weight:900;letter-spacing:.1em;text-transform:uppercase;}
.cv-poll-question{margin:8px 0 11px;color:#f3f8f0;font-size:14px;line-height:1.4;white-space:normal;}
.cv-poll-options{display:flex;flex-direction:column;gap:7px;}
.cv-poll-option{position:relative;display:flex;align-items:center;gap:8px;width:100%;min-height:38px;overflow:hidden;padding:0 10px;border:1px solid rgba(255,255,255,.1);border-radius:8px;background:rgba(255,255,255,.045);color:#e5eee1;text-align:left;cursor:pointer;}
.cv-poll-option:disabled{cursor:wait;}
.cv-poll-option.selected{border-color:rgba(156,255,0,.48);background:rgba(156,255,0,.08);}
.cv-poll-option-fill{position:absolute;inset:0 auto 0 0;background:rgba(156,255,0,.1);pointer-events:none;transition:width .25s ease;}
.cv-poll-option-copy{position:relative;display:flex;flex:1;align-items:center;justify-content:space-between;gap:8px;min-width:0;font-size:12px;}
.cv-poll-option-copy span{overflow-wrap:anywhere;}
.cv-poll-option-copy strong{color:#b9ff76;font-size:11px;}
.cv-poll-option-votes{position:relative;color:#9aa596;font-size:10px;}
.cv-poll-footer{margin-top:9px;color:#859081;font-size:10px;}
.cv-poll-error{margin-top:6px;color:#fb7185;font-size:11px;}
.cv-bad{font-size:calc((12px) + 1px);color:#444;font-style:italic;}
.cv-meta{display:flex;align-items:center;justify-content:flex-end;gap:4px;margin-top:3px;}
.cv-meta-me{justify-content:flex-start;}
.cv-time{font-size:calc((10px) + 1px);color:#a1aaa2;}
.cv-st{line-height:1;}
.cv-tk{display:inline-flex;align-items:center;justify-content:center;min-width:15px;margin-right:2px;transition:color .25s;}
.cv-tk-sent{color:#444;}.cv-tk-sending{color:#777;}.cv-tk-dlvr{color:#888;}.cv-tk-read{color:#22c55e;}.cv-tk-red{color:#ef4444;}
.cv-typing-bubble{padding:10px 14px;}
.cv-dots{display:flex;gap:4px;}
.cv-dots span{width:6px;height:6px;border-radius:50%;background:#555;animation:cvDot 1.2s ease infinite;}
.cv-dots span:nth-child(2){animation-delay:.15s;}.cv-dots span:nth-child(3){animation-delay:.3s;}
@keyframes cvDot{0%,60%,100%{transform:translateY(0);opacity:.4}30%{transform:translateY(-5px);opacity:1}}
.cv-swipe-ind{position:absolute;top:50%;transform:translateY(-50%);width:32px;height:32px;border-radius:50%;background:rgba(132,204,22,.15);border:1.5px solid rgba(132,204,22,.5);display:flex;align-items:center;justify-content:center;color:#84cc16;pointer-events:none;z-index:5;}
.cv-rpulse .cv-bubble{animation:cvRPulse .3s ease-out;}
@keyframes cvRPulse{0%{transform:scale(1)}50%{transform:scale(.97)}100%{transform:scale(1)}}
.cv-desktop-reply{position:absolute;top:50%;transform:translateY(-50%);width:30px;height:30px;border-radius:50%;background:rgba(18,18,18,.95);border:1px solid rgba(132,204,22,.3);display:flex;align-items:center;justify-content:center;color:#84cc16;cursor:pointer;z-index:5;animation:cvDRIn .15s ease-out forwards;box-shadow:0 2px 8px rgba(0,0,0,.4);}
.cv-desktop-reply:hover{background:rgba(132,204,22,.12);}
@keyframes cvDRIn{from{opacity:0;scale:.7}to{opacity:1;scale:1}}
.cv-dr-right{right:-38px;}.cv-dr-left{left:-38px;}
.cv-rq{display:flex;align-items:stretch;gap:6px;width:100%;max-width:100%;min-width:0;box-sizing:border-box;padding:5px 8px;margin-bottom:6px;background:color-mix(in srgb,var(--reply-color,#9cff00) 10%, rgba(0,0,0,.28));border:1px solid color-mix(in srgb,var(--reply-color,#9cff00) 28%, transparent);border-radius:8px;cursor:pointer;transition:background .15s;overflow:hidden;}
.cv-rq.reply-tier-silver{background:linear-gradient(135deg,rgba(148,163,184,.12),rgba(255,255,255,.03));border:1px solid rgba(148,163,184,.22);}
.cv-rq.reply-tier-gold{background:linear-gradient(135deg,rgba(251,191,36,.12),rgba(255,255,255,.03));border:1px solid rgba(251,191,36,.22);}
.cv-rq.reply-tier-diamond{background:linear-gradient(135deg,rgba(125,211,252,.12),rgba(167,139,250,.08));border:1px solid rgba(125,211,252,.2);box-shadow:0 0 12px rgba(125,211,252,.1);}
.cv-rq:hover{background:rgba(132,204,22,.08);}
.cv-rq-bar{width:3px;border-radius:2px;background:var(--reply-color,#9cff00);flex-shrink:0;}
.reply-tier-silver .cv-rq-bar{background:linear-gradient(180deg,#e2e8f0,#94a3b8);}
.reply-tier-gold .cv-rq-bar{background:linear-gradient(180deg,#fef3c7,#fbbf24);}
.reply-tier-diamond .cv-rq-bar{background:linear-gradient(180deg,#e0f2fe,#7dd3fc 42%,#a78bfa);}
.cv-rq-text{display:block;font-size:calc((12px) + 1px);color:rgba(255,255,255,.65);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0;max-width:100%;}
.cv-highlight .cv-bubble{animation:cvHL .8s ease-out;}
@keyframes cvHL{0%,100%{filter:brightness(1)}40%{filter:brightness(1.5)}}
.cv-ctx-overlay{position:fixed;inset:0;z-index:99980;background:transparent;}
.cv-ctx-menu{position:fixed;background:rgba(10,10,10,.97);border:1px solid rgba(132,204,22,.2);border-radius:14px;padding:6px;min-width:165px;box-shadow:0 16px 48px rgba(0,0,0,.8);animation:cvCtxIn .18s cubic-bezier(.34,1.56,.64,1);z-index:99981;backdrop-filter:blur(16px);}
@keyframes cvCtxIn{from{opacity:0;transform:scale(.85)}to{opacity:1;transform:scale(1)}}
.cv-ctx-item{display:flex;align-items:center;gap:10px;width:100%;padding:10px 14px;background:transparent;border:none;border-radius:9px;font-size:calc((13px) + 1px);font-weight:600;cursor:pointer;transition:background .12s;text-align:left;}
.cv-ctx-item:hover{background:rgba(255,255,255,.07);}
.cv-ctx-icon{display:flex;align-items:center;justify-content:center;width:18px;flex-shrink:0;}
.cv-reply-bar{display:flex;align-items:center;gap:8px;padding:8px 14px;background:rgba(8,8,8,.98);border-top:1px solid rgba(132,204,22,.15);animation:cvRBIn .2s ease-out;flex-shrink:0;}
@keyframes cvRBIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
.cv-rb-line{width:3px;height:36px;border-radius:2px;background:#84cc16;flex-shrink:0;}
.cv-rb-content{flex:1;min-width:0;}
.cv-rb-label{font-size:calc((10px) + 1px);font-weight:700;color:#84cc16;margin-bottom:2px;}
.cv-rb-text{font-size:calc((12px) + 1px);color:#666;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.cv-rb-x{width:26px;height:26px;border-radius:50%;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center;cursor:pointer;color:#666;flex-shrink:0;}

/* ── Input area — NOW WITH EMOJI + GIF ── */
.cv-input-root{flex-shrink:0;background:rgba(0,0,0,.98);border-top:1px solid rgba(255,255,255,.06);position:relative;padding:5px 10px;}
.cv-input-bar{display:flex;align-items:flex-end;gap:8px;padding:10px 14px calc(env(safe-area-inset-bottom,0px)+12px);}
/* Emoji + GIF icon buttons */
.cv-input-icon-btn{width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);color:#666;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;transition:all .15s;}
.cv-input-icon-btn:hover{background:rgba(132,204,22,.08);color:#84cc16;}
.cv-iib-on{background:rgba(132,204,22,.12)!important;border-color:rgba(132,204,22,.3)!important;color:#84cc16!important;}
.cv-iib-gif:hover{background:rgba(96,165,250,.08)!important;color:#60a5fa!important;}
.cv-iib-gif-on{background:rgba(96,165,250,.12)!important;border-color:rgba(96,165,250,.3)!important;color:#60a5fa!important;}
.cv-input-ta{flex:1;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:22px;color:#fff;font-size:calc((14px) + 1px);padding:10px 16px;outline:none;caret-color:#84cc16;font-family:inherit;resize:none;overflow:hidden;line-height:1.4;min-height:40px;max-height:120px;transition:border-color .2s;}
.cv-input-ta:focus{border-color:rgba(132,204,22,.35);}
.cv-input-ta::placeholder{color:#333;}
.cv-send-btn{width:42px;height:42px;border-radius:50%;background:linear-gradient(135deg,rgba(132,204,22,.25),rgba(101,163,13,.2));border:1.5px solid rgba(132,204,22,.45);color:#84cc16;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;transition:all .15s;}
.cv-send-btn:disabled{opacity:.3;cursor:not-allowed;}
.cv-send-btn:not(:disabled):hover{background:linear-gradient(135deg,rgba(132,204,22,.35),rgba(101,163,13,.3));}

/* Picker pop-up wrappers for ChatView */
.cv-ep-wrap,.cv-gp-wrap{position:absolute;bottom:calc(100% + 8px);left:14px;z-index:200;}
/* Emoji picker */
.cv-ep{width:320px;background:#111;border:1px solid rgba(132,204,22,.25);border-radius:14px;overflow:hidden;box-shadow:0 16px 48px rgba(0,0,0,.8);}
.cv-ep-sr{display:flex;align-items:center;gap:7px;padding:9px 11px;border-bottom:1px solid rgba(255,255,255,.06);}
.cv-ep-inp{flex:1;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);border-radius:7px;color:#fff;font-size:calc((12px) + 1px);padding:5px 9px;outline:none;}
.cv-ep-cats{display:flex;gap:2px;padding:6px 9px;border-bottom:1px solid rgba(255,255,255,.06);overflow-x:auto;scrollbar-width:none;}
.cv-ep-cb{flex-shrink:0;width:32px;height:30px;border-radius:7px;background:transparent;border:1px solid transparent;font-size:calc((17px) + 1px);cursor:pointer;display:flex;align-items:center;justify-content:center;}
.cv-ep-cb-on{background:rgba(132,204,22,.15)!important;border-color:rgba(132,204,22,.4)!important;}
.cv-ep-grid{display:grid;grid-template-columns:repeat(8,1fr);gap:2px;padding:8px;max-height:240px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:rgba(132,204,22,.3) transparent;}
.cv-ep-em{aspect-ratio:1;background:transparent;border:none;border-radius:6px;font-size:calc((21px) + 1px);cursor:pointer;display:flex;align-items:center;justify-content:center;transition:background .1s,transform .1s;}
/* GIF picker */
.cv-gp{width:340px;background:#111;border:1px solid rgba(132,204,22,.25);border-radius:14px;overflow:hidden;box-shadow:0 16px 48px rgba(0,0,0,.8);}
.cv-gp-top{padding:9px 11px 7px;border-bottom:1px solid rgba(255,255,255,.06);}
.cv-gp-quick{display:flex;gap:5px;overflow-x:auto;scrollbar-width:none;margin-top:7px;}
.cv-gp-chip{flex-shrink:0;padding:3px 9px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);color:#777;font-size:calc((11px) + 1px);font-weight:600;cursor:pointer;}
.cv-gp-chip-on{background:rgba(132,204,22,.15)!important;border-color:rgba(132,204,22,.35)!important;color:#84cc16!important;}
.cv-gp-grid{display:grid;grid-template-columns:1fr 1fr;gap:3px;padding:8px;max-height:240px;overflow-y:auto;scrollbar-width:thin;}
.cv-gp-item{border:none;background:transparent;padding:0;cursor:pointer;border-radius:8px;overflow:hidden;aspect-ratio:4/3;}
.cv-gp-img{width:100%;height:100%;object-fit:cover;border-radius:8px;transition:transform .15s;}

@media(min-width:769px){.cv-root .msg-list-wrapper.direct-message-list{padding:14px clamp(28px,4.5vw,56px) 18px;}.cv-root .direct-message-list .mra-wrapper{flex-basis:78%;max-width:78%;}}
@media(max-width:768px){.cv-dr-right,.cv-dr-left{display:none;}.cv-root .msg-list-wrapper.direct-message-list{padding:8px 8px 12px;}.cv-root .direct-message-list .mra-wrapper{flex-basis:88%;max-width:88%;}.cv-root .jump-btn{bottom:72px;right:12px;width:36px;height:36px;}}
`;

export default ChatView;