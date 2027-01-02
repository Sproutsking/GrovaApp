// Account creator dashboard: profile summary, balances, engagement, and progress.

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Zap, Crown, Sparkles, Eye, Heart, MessageSquare,
  Users, ChevronRight, Radio,
  Bell, Shield, Wallet, Award, BarChart3, Flame, Share2,
  RefreshCw,
} from "lucide-react";
import { supabase } from "../../services/config/supabase";
import ComingSoonModal from "../Shared/ComingSoonModal";

// ─── Formatters ───────────────────────────────────────────────────────────────
const fmt = (n) => {
  const v = Number(n) || 0;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000)     return `${(v / 1_000).toFixed(1)}K`;
  return String(Math.floor(v));
};
const fmtCurrency = (n) => {
  const v = Number(n) || 0;
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000)     return `$${(v / 1_000).toFixed(1)}K`;
  return `$${v.toFixed(2)}`;
};
const fmtEP = (n) => {
  const v = Number(n) || 0;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000)     return `${(v / 1_000).toFixed(1)}K`;
  return String(Math.floor(v));
};

// ─── Animated counter ─────────────────────────────────────────────────────────
const useAnimCount = (target, ms = 600) => {
  const [val, setVal] = useState(Number(target) || 0);
  const fromRef       = useRef(Number(target) || 0);
  const rafRef        = useRef(null);
  useEffect(() => {
    const to = Number(target) || 0;
    if (fromRef.current === to) return;
    cancelAnimationFrame(rafRef.current);
    const start = fromRef.current;
    const t0    = performance.now();
    const tick  = (now) => {
      const p = Math.min((now - t0) / ms, 1);
      const e = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(start + (to - start) * e));
      if (p < 1) rafRef.current = requestAnimationFrame(tick);
      else { fromRef.current = to; setVal(to); }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, ms]);
  return val;
};

// ─── Sub-components ───────────────────────────────────────────────────────────
const LiveDot = ({ color = "#84cc16", size = 5 }) => (
  <span style={{
    display:"inline-block", width:size, height:size, borderRadius:"50%",
    background:color, flexShrink:0, animation:"dsPulse 1.8s ease-out infinite"
  }} />
);

const AnimVal = ({ raw, format = "count" }) => {
  const v = useAnimCount(raw);
  return <>{format === "currency" ? fmtCurrency(v) : fmt(v)}</>;
};

const SocialPill = ({ label, raw }) => {
  const v = useAnimCount(raw);
  return (
    <div className="ds-social-item">
      <span className="ds-social-val">{fmt(v)}</span>
      <span className="ds-social-lbl">{label}</span>
    </div>
  );
};

const EPBreakdown = ({ daily, weekly, monthly, totalEarned }) => {
  const dv = useAnimCount(daily);
  const wv = useAnimCount(weekly);
  const mv = useAnimCount(monthly);
  const lifetime = useAnimCount(totalEarned);
  const bars = [
    { label:"Today", val:dv, pace:dv, color:"#84cc16" },
    { label:"7-day total", val:wv, pace:wv/7, color:"#a78bfa" },
    { label:"30-day total", val:mv, pace:mv/30, color:"#60a5fa" },
  ];
  const maxPace = Math.max(...bars.map(({ pace }) => pace), 1);
  return (
    <div className="ds-ep-breakdown">
      <div style={{ display:"flex", alignItems:"center", gap:7, marginBottom:12 }}>
        <Zap size={13} color="#84cc16" />
        <span style={{ fontSize:11, fontWeight:800, color:"#bac6bd", textTransform:"uppercase", letterSpacing:"0.8px" }}>EP earnings</span>
        <LiveDot color="#84cc16" size={4} />
        <div style={{ marginLeft:"auto", textAlign:"right" }}>
          <strong style={{ display:"block", color:"#eaf4e1", fontSize:12, lineHeight:1.1 }}>{fmtEP(lifetime)}</strong>
          <span style={{ color:"#9aa69e", fontSize:8, fontWeight:700, textTransform:"uppercase", letterSpacing:".5px" }}>Lifetime</span>
        </div>
      </div>
      <div style={{ display:"flex", gap:6 }}>
        {bars.map((b, i) => (
          <div key={i} style={{ flex:1 }}>
            <div style={{ fontSize:14, fontWeight:900, color:"#f1f5f9", marginBottom:4 }}>{fmtEP(b.val)}</div>
            <div style={{ height:3, borderRadius:2, background:"rgba(255,255,255,0.05)", marginBottom:4, overflow:"hidden" }}>
              <div style={{
                width:`${Math.min((b.pace / maxPace) * 100, 100)}%`, height:"100%",
                background:b.color, borderRadius:2,
                transition:"width 0.8s cubic-bezier(.34,1.4,.64,1)",
              }} />
            </div>
            <div style={{ fontSize:9, color:"#9aa69e", fontWeight:650 }}>{b.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

const ContentPerformance = ({ views, likes, comments, shares }) => {
  const metrics = [
    { label:"Likes", value:Math.max(0, Number(likes) || 0), icon:Heart, color:"#f472b6" },
    { label:"Comments", value:Math.max(0, Number(comments) || 0), icon:MessageSquare, color:"#60a5fa" },
    { label:"Shares", value:Math.max(0, Number(shares) || 0), icon:Share2, color:"#fb923c" },
  ];
  const totalEngagements = metrics.reduce((total, metric) => total + metric.value, 0);

  return (
    <section className="ds-performance" aria-label="Content performance">
      <div className="ds-performance-heading">
        <div>
          <p className="ds-performance-kicker">Content performance</p>
          <p className="ds-performance-caption">Lifetime activity across your content</p>
        </div>
        <div className="ds-performance-views">
          <Eye size={15} />
          <span>{fmt(views)}</span>
          <small>views</small>
        </div>
      </div>
      <div
        className="ds-engagement-bar"
        role="img"
        aria-label={totalEngagements
          ? `Engagement breakdown: ${metrics.map(({ label, value }) => `${label} ${fmt(value)}`).join(", ")}`
          : "No content engagement yet"}
      >
        {metrics.map((metric) => (
          <span
            key={metric.label}
            style={{
              width: totalEngagements ? `${(metric.value / totalEngagements) * 100}%` : "0%",
              background:metric.color,
            }}
          />
        ))}
      </div>
      <div className="ds-performance-metrics">
        {metrics.map(({ label, value, icon: Icon, color }) => (
          <div className="ds-performance-metric" key={label}>
            <span className="ds-performance-metric-icon" style={{ color, background:`${color}16` }}>
              <Icon size={13} />
            </span>
            <span className="ds-performance-metric-value">{fmt(value)}</span>
            <span className="ds-performance-metric-label">{label}</span>
          </div>
        ))}
        <div className="ds-performance-total">
          <span className="ds-performance-metric-value">{fmt(totalEngagements)}</span>
          <span className="ds-performance-metric-label">Interactions</span>
        </div>
      </div>
    </section>
  );
};

const BOOST_COLORS = {
  silver:  { fg:"#C0C0C0", bg:"rgba(192,192,192,0.1)", border:"rgba(192,192,192,0.25)", label:"Silver" },
  gold:    { fg:"#fbbf24", bg:"rgba(251,191,36,0.1)",  border:"rgba(251,191,36,0.25)",  label:"Gold" },
  diamond: { fg:"#60a5fa", bg:"rgba(96,165,250,0.1)",  border:"rgba(96,165,250,0.25)",  label:"Diamond" },
};
const REWARD_COLORS = {
  silver:  { fg:"#C0C0C0", emoji:"🥈" },
  gold:    { fg:"#fbbf24", emoji:"🥇" },
  diamond: { fg:"#60a5fa", emoji:"💎" },
  none:    { fg:"#a1ada5", emoji:"⭐" },
};

async function fetchLoginStreak(uid) {
  try {
    const { data } = await supabase
      .from("daily_task_completions")
      .select("completed_at")
      .eq("user_id", uid)
      .eq("task_id", "login")
      .order("completed_at", { ascending: false })
      .limit(90);
    if (!data?.length) return 0;
    let streak = 0;
    const today = new Date(); today.setHours(0,0,0,0);
    for (let i = 0; i < data.length; i++) {
      const d        = new Date(data[i].completed_at); d.setHours(0,0,0,0);
      const expected = new Date(today); expected.setDate(today.getDate() - i);
      if (d.getTime() === expected.getTime()) streak++;
      else break;
    }
    return streak;
  } catch { return 0; }
}

// ─── MAIN COMPONENT ───────────────────────────────────────────────────────────
const DashboardSection = ({
  currentUser,
  profile,
  onNavigate,
}) => {
  const uid = currentUser?.id;
  const [comingSoonFeature, setComingSoonFeature] = useState(null);

  const [data, setData] = useState({
    followers:0, following:0, posts:0, reels:0, stories:0,
    totalViews:0, totalLikes:0, totalComments:0, totalShares:0,
    engagementPoints:0, grovaTokens:0, paywaveBalance:0,
    dailyEP:0, weeklyEP:0, monthlyEP:0, totalEPEarned:0,
    isPro:false, verified:false, subscriptionTier:"free", rewardLevel:"none",
    activeboostTier:null, boostEPBonus:0,
    communities:0, totalStreams:0, peakViewers:0,
    activeSavings:0, activeStaking:0,
    unreadNotifs:0, loginStreak:0,
  });
  const [loading,  setLoading]  = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [greeting, setGreeting] = useState("");
  const [imgOk,    setImgOk]    = useState(true);
  const subsRef = useRef([]);

  useEffect(() => {
    const h = new Date().getHours();
    setGreeting(h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening");
  }, []);

  const loadData = useCallback(async () => {
    if (!uid) { setLoading(false); return; }
    setRefreshing(true);
    try {
      const getIds = async (table) => {
        const { data: rows } = await supabase
          .from(table).select("id").eq("user_id", uid).is("deleted_at", null);
        return (rows || []).map(r => r.id);
      };
      const [storyIds, reelIds, postIds] = await Promise.all([
        getIds("stories"), getIds("reels"), getIds("posts"),
      ]);

      const [
        profileRes, walletRes, epDashRes,
        followersRes, followingRes,
        postsCountRes, reelsCountRes, storiesCountRes,
        postsStatsRes, reelsStatsRes, storiesStatsRes,
        storyLikesRes, reelLikesRes, postLikesRes,
        commRes, boostRes, liveRes,
        savingsRes, stakingRes, notifRes, streakRes,
      ] = await Promise.allSettled([
        supabase.from("profiles")
          .select("verified,is_pro,engagement_points,subscription_tier,reward_level")
          .eq("id", uid).maybeSingle(),
        supabase.from("wallets")
          .select("xev_tokens,paywave_balance")
          .eq("user_id", uid).maybeSingle(),
        supabase.from("ep_dashboard")
          .select("daily_ep,weekly_ep,monthly_ep,total_ep_earned")
          .eq("user_id", uid).maybeSingle(),
        supabase.from("follows").select("*",{count:"exact",head:true}).eq("following_id", uid),
        supabase.from("follows").select("*",{count:"exact",head:true}).eq("follower_id",  uid),
        supabase.from("posts").select("*",{count:"exact",head:true}).eq("user_id",uid).is("deleted_at",null),
        supabase.from("reels").select("*",{count:"exact",head:true}).eq("user_id",uid).is("deleted_at",null),
        supabase.from("stories").select("*",{count:"exact",head:true}).eq("user_id",uid).is("deleted_at",null),
        supabase.from("posts").select("views,likes,comments_count,shares").eq("user_id",uid).is("deleted_at",null),
        supabase.from("reels").select("views,likes,comments_count,shares").eq("user_id",uid).is("deleted_at",null),
        supabase.from("stories").select("views,likes,comments_count").eq("user_id",uid).is("deleted_at",null),
        storyIds.length ? supabase.from("story_likes").select("*",{count:"exact",head:true}).in("story_id",storyIds) : Promise.resolve({count:0}),
        reelIds.length  ? supabase.from("reel_likes").select("*",{count:"exact",head:true}).in("reel_id",reelIds)   : Promise.resolve({count:0}),
        postIds.length  ? supabase.from("post_likes").select("*",{count:"exact",head:true}).in("post_id",postIds)   : Promise.resolve({count:0}),
        supabase.from("community_members").select("*",{count:"exact",head:true}).eq("user_id",uid),
        supabase.from("profile_boosts")
          .select("boost_tier,ep_bonus_pct,expires_at")
          .eq("user_id",uid).eq("status","active")
          .order("created_at",{ascending:false}).limit(1).maybeSingle(),
        supabase.from("live_sessions").select("peak_viewers").eq("user_id",uid).eq("status","ended"),
        supabase.from("savings_plans").select("balance").eq("user_id",uid).eq("is_active",true),
        supabase.from("staking_positions").select("amount").eq("user_id",uid).eq("status","active"),
        supabase.from("notifications").select("*",{count:"exact",head:true})
          .eq("recipient_user_id",uid).eq("is_read",false),
        fetchLoginStreak(uid),
      ]);

      const pf = profileRes.status === "fulfilled" ? profileRes.value?.data : null;
      const wt = walletRes.status  === "fulfilled" ? walletRes.value?.data  : null;
      const ep = epDashRes.status  === "fulfilled" ? epDashRes.value?.data  : null;

      const sumRows = (res, fields) => {
        if (res.status !== "fulfilled") return {};
        const out = {};
        fields.forEach(f => out[f] = 0);
        (res.value?.data || []).forEach(row => fields.forEach(f => out[f] += Number(row[f]) || 0));
        return out;
      };
      const postStats  = sumRows(postsStatsRes,   ["views","likes","comments_count","shares"]);
      const reelStats  = sumRows(reelsStatsRes,   ["views","likes","comments_count","shares"]);
      const storyStats = sumRows(storiesStatsRes, ["views","likes","comments_count"]);

      const totalViews    = (postStats.views||0) + (reelStats.views||0) + (storyStats.views||0);
      const totalComments = (postStats.comments_count||0) + (reelStats.comments_count||0) + (storyStats.comments_count||0);
      const totalShares   = (postStats.shares||0) + (reelStats.shares||0);

      const safe = (res, field = "count") => res.status === "fulfilled" ? (res.value?.[field] ?? 0) : 0;
      const totalLikes = safe(storyLikesRes) + safe(reelLikesRes) + safe(postLikesRes);

      const liveRows    = liveRes.status === "fulfilled" ? (liveRes.value?.data || []) : [];
      const peakViewers = liveRows.reduce((m, r) => Math.max(m, Number(r.peak_viewers)||0), 0);
      const savRows     = savingsRes.status === "fulfilled" ? (savingsRes.value?.data || []) : [];
      const stakRows    = stakingRes.status === "fulfilled" ? (stakingRes.value?.data || []) : [];
      const boost       = boostRes.status  === "fulfilled" ? boostRes.value?.data : null;

      setData({
        followers:        safe(followersRes),
        following:        safe(followingRes),
        posts:            safe(postsCountRes),
        reels:            safe(reelsCountRes),
        stories:          safe(storiesCountRes),
        totalViews, totalLikes, totalComments, totalShares,
        engagementPoints: Number(pf?.engagement_points ?? 0),
        grovaTokens:      Number(wt?.xev_tokens     ?? 0),
        paywaveBalance:   Number(wt?.paywave_balance   ?? 0),
        dailyEP:          Number(ep?.daily_ep          ?? 0),
        weeklyEP:         Number(ep?.weekly_ep         ?? 0),
        monthlyEP:        Number(ep?.monthly_ep        ?? 0),
        totalEPEarned:    Number(ep?.total_ep_earned   ?? 0),
        isPro:            pf?.is_pro            ?? false,
        verified:         pf?.verified          ?? false,
        subscriptionTier: pf?.subscription_tier ?? "free",
        rewardLevel:      pf?.reward_level      ?? "none",
        activeboostTier:  boost?.boost_tier     ?? null,
        boostEPBonus:     boost?.ep_bonus_pct   ?? 0,
        communities:      safe(commRes),
        totalStreams:     liveRows.length,
        peakViewers,
        activeSavings:    savRows.reduce((s,r)  => s + (Number(r.balance)||0), 0),
        activeStaking:    stakRows.reduce((s,r) => s + (Number(r.amount) ||0), 0),
        unreadNotifs:     safe(notifRes),
        loginStreak:      streakRes.status === "fulfilled" ? streakRes.value : 0,
      });
    } catch (err) {
      console.error("[DashboardSection v4]", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [uid]);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    if (!uid) return;
    subsRef.current.forEach(s => supabase.removeChannel(s));
    subsRef.current = [];
    const sub = (ch) => subsRef.current.push(ch);

    ["follows","posts","reels","stories","post_likes","reel_likes","story_likes",
     "comments","community_members","savings_plans","staking_positions","notifications"].forEach(t => {
      sub(supabase.channel(`dsv4-${t}-${uid}`)
        .on("postgres_changes",{event:"*",schema:"public",table:t},() => loadData())
        .subscribe());
    });
    sub(supabase.channel(`dsv4-profile-${uid}`)
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"profiles",filter:`id=eq.${uid}`},() => loadData())
      .subscribe());
    sub(supabase.channel(`dsv4-wallet-${uid}`)
      .on("postgres_changes",{event:"*",schema:"public",table:"wallets",filter:`user_id=eq.${uid}`},() => loadData())
      .subscribe());
    sub(supabase.channel(`dsv4-ep-${uid}`)
      .on("postgres_changes",{event:"*",schema:"public",table:"ep_dashboard",filter:`user_id=eq.${uid}`},() => loadData())
      .subscribe());

    return () => subsRef.current.forEach(s => supabase.removeChannel(s));
  }, [uid, loadData]);

  const navigate = useCallback((tab) => {
    if (tab === "rewards") {
      setComingSoonFeature(tab);
      return;
    }
    if (onNavigate) {
      onNavigate(tab);
    } else {
      console.warn("[DashboardSection] onNavigate not provided — cannot open:", tab);
    }
  }, [onNavigate]);

  // ─── Derived display ──────────────────────────────────────────────────────
  const name       = profile?.fullName  || profile?.full_name  || currentUser?.fullName  || currentUser?.name || "Creator";
  const username   = profile?.username  || currentUser?.username || "you";
  const avatarSrc  = profile?.avatar    || currentUser?.avatar;
  const isVerified = data.verified      || profile?.verified   || currentUser?.verified;
  const isPro      = data.isPro         || profile?.isPro      || profile?.is_pro;
  const rlevel     = data.rewardLevel;
  const rcolor     = REWARD_COLORS[rlevel] || REWARD_COLORS.none;
  const bcolor     = BOOST_COLORS[data.activeboostTier] || null;
  const initial    = name.charAt(0).toUpperCase();

  return (
    <div className="ds-root">
      {comingSoonFeature === "rewards" && <ComingSoonModal title="Rewards is being prepared" description="Your activity, consistency, and contribution will soon connect to a richer rewards experience built around meaningful progress, not empty points." feature="Reward levels, daily progress and EP opportunities are coming soon." accent="#84cc16" Icon={Award} onClose={() => setComingSoonFeature(null)} />}
      <style>{`
        @keyframes dsSpin    { to{transform:rotate(360deg)} }
        @keyframes dsPulse   { 0%{opacity:1} 50%{opacity:0.3} 100%{opacity:1} }

        .ds-root {
          padding:18px 0 120px;
          font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif;
          color: #fff;
          -webkit-font-smoothing: antialiased;
        }
        .ds-hero {
          padding: 16px 14px 16px;
          background: linear-gradient(160deg, rgba(132,204,22,0.05) 0%, transparent 52%);
          border-bottom: 1px solid rgba(255,255,255,0.04);
          position: relative; overflow: hidden;
        }
        .ds-hero::after {
          content:''; position:absolute; top:-50px; right:-20px;
          width:130px; height:130px; border-radius:50%;
          background: radial-gradient(circle, rgba(132,204,22,0.06) 0%, transparent 70%);
          pointer-events:none;
        }
        .ds-hero-row { display:flex; align-items:center; gap:11px; margin-bottom:12px; }
        .ds-avatar {
          width:46px; height:46px; border-radius:13px;
          background: linear-gradient(135deg,#84cc16,#4d7c0f);
          display:flex; align-items:center; justify-content:center;
          font-size:calc((19px) + 1px); font-weight:900; color:#000; flex-shrink:0;
          border:1.5px solid rgba(132,204,22,0.3);
          box-shadow:0 4px 14px rgba(132,204,22,0.16);
          position:relative; overflow:hidden;
        }
        .ds-avatar img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; border-radius:11px; }
        .ds-hero-info { flex:1; min-width:0; }
        .ds-greeting  { font-size:calc((10px) + 1px); color:#484848; font-weight:600; margin:0 0 2px; }
        .ds-name-row  { display:flex; align-items:center; gap:5px; flex-wrap:wrap; margin-bottom:1px; }
        .ds-name      { font-size:calc((16px) + 1px); font-weight:900; color:#fff; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:220px; }
        .ds-username  { font-size:calc((10.5px) + 1px); color:#3a3a3a; font-weight:500; }
        .ds-badge {
          display:inline-flex; align-items:center; gap:2px;
          padding:2px 6px; border-radius:5px;
          font-size:calc((8px) + 1px); font-weight:800; letter-spacing:0.2px;
        }
        .ds-vfx { width:14px; height:14px; border-radius:50%; background:linear-gradient(135deg,#84cc16,#4d7c0f); display:flex; align-items:center; justify-content:center; flex-shrink:0; }
        .ds-notif-dot {
          position:relative; display:flex; align-items:center; gap:3px;
          padding:5px 8px; border-radius:8px; background:rgba(255,255,255,0.03);
          border:1px solid rgba(255,255,255,0.09); cursor:pointer; flex-shrink:0;
          color:#dce5de; font:inherit; transition:background .16s ease,border-color .16s ease;
        }
        .ds-notif-dot:hover { background:rgba(255,255,255,0.08); border-color:rgba(255,255,255,0.18); }
        .ds-social-row  { display:flex; gap:0; justify-content:space-between; }
        .ds-social-item { flex:1; text-align:center; }
        .ds-social-val  { display:block; font-size:calc((13px) + 1px); font-weight:900; color:#fff; }
        .ds-social-lbl  { display:block; font-size:calc((8.5px) + 1px); color:#9aa69e; font-weight:700; text-transform:uppercase; letter-spacing:0.3px; }

        .ds-wallet-row { display:grid; grid-template-columns:1fr 1fr 1fr; gap:7px; padding:12px 12px 0; }
        .ds-wallet-card {
          min-width:0; padding:11px 10px; border-radius:13px; display:flex; flex-direction:column; gap:5px;
          border:1px solid;
        }
        .ds-wallet-icon { width:22px; height:22px; border-radius:6px; display:flex; align-items:center; justify-content:center; flex-shrink:0; margin-bottom:2px; }
        .ds-wallet-val  { font-size:calc((14px) + 1px); font-weight:900; line-height:1; }
        .ds-wallet-lbl  { font-size:calc((8px) + 1px); font-weight:700; text-transform:uppercase; letter-spacing:0.4px; }

        .ds-ep-breakdown {
          margin:9px 12px 0; padding:14px; border-radius:15px;
          background:linear-gradient(145deg,rgba(132,204,22,0.055),rgba(19,24,23,0.8));
          border:1px solid rgba(132,204,22,0.14);
        }

        .ds-performance {
          margin:0 12px; padding:15px; border:1px solid rgba(255,255,255,0.09);
          border-radius:16px; background:linear-gradient(145deg,#1c2225,#121617 75%);
          box-shadow:0 12px 26px rgba(0,0,0,0.18);
        }
        .ds-performance-heading { display:flex; align-items:center; justify-content:space-between; gap:12px; }
        .ds-performance-kicker { margin:0; color:#f1f5f9; font-size:13px; font-weight:800; }
        .ds-performance-caption { margin:4px 0 0; color:#9aa69e; font-size:10px; }
        .ds-performance-views { display:flex; align-items:baseline; gap:5px; color:#b7eb67; }
        .ds-performance-views svg { align-self:center; margin-right:2px; }
        .ds-performance-views span { font-size:22px; font-weight:900; letter-spacing:-.6px; }
        .ds-performance-views small { color:#a9b5ad; font-size:9px; font-weight:700; text-transform:uppercase; }
        .ds-engagement-bar { display:flex; height:7px; margin-top:15px; overflow:hidden; border-radius:999px; background:#252c2f; }
        .ds-engagement-bar span { min-width:0; transition:width .35s ease; }
        .ds-performance-metrics { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:8px; margin-top:13px; }
        .ds-performance-metric,.ds-performance-total { min-width:0; display:grid; grid-template-columns:22px minmax(0,1fr); align-items:center; column-gap:6px; }
        .ds-performance-metric-icon { width:22px; height:22px; display:flex; align-items:center; justify-content:center; border-radius:7px; }
        .ds-performance-metric-value { color:#f1f5f9; font-size:12px; font-weight:850; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
        .ds-performance-metric-label { grid-column:2; color:#9aa69e; font-size:9px; font-weight:650; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
        .ds-performance-total { grid-template-columns:minmax(0,1fr); padding-left:9px; border-left:1px solid rgba(255,255,255,0.1); }
        .ds-performance-total .ds-performance-metric-label { grid-column:1; }
        .ds-sec {
          display:flex; align-items:center; gap:9px;
          font-size:10px; font-weight:850; color:#c3cec6;
          text-transform:uppercase; letter-spacing:1.05px;
          padding:16px 14px 8px; margin:0;
        }
        .ds-sec::after { content:""; height:1px; flex:1; background:linear-gradient(90deg,rgba(255,255,255,.12),transparent); }

        .ds-boost-row { display:grid; grid-template-columns:1fr 1fr; gap:8px; padding:0 12px; }
        .ds-boost-card {
          min-width:0; padding:11px; border-radius:13px; display:flex; align-items:center; gap:9px;
          background:linear-gradient(145deg,#1b2124,#141819); border:1px solid rgba(255,255,255,0.09);
          color:inherit; font:inherit; text-align:left; cursor:pointer; transition:background .17s,border-color .17s,transform .17s;
        }
        .ds-boost-card:hover { transform:translateY(-1px); background:#22292c; border-color:rgba(255,255,255,0.17); }
        .ds-boost-card:focus-visible,.ds-creator-card:focus-visible,.ds-upgrade:focus-visible { outline:2px solid #a3e635; outline-offset:2px; }
        .ds-boost-icon { width:28px; height:28px; border-radius:8px; display:flex; align-items:center; justify-content:center; flex-shrink:0; font-size:calc((14px) + 1px); }
        .ds-boost-val  { font-size:13px; font-weight:900; color:#f1f5f9; line-height:1.1; }
        .ds-boost-lbl  { margin-top:3px; font-size:9px; color:#a1ada5; font-weight:600; }

        .ds-finance-row { display:grid; grid-template-columns:1fr 1fr; gap:7px; padding:0 12px; }
        .ds-fin-card {
          min-width:0; padding:11px; border-radius:13px;
          background:#171c1f; border:1px solid rgba(255,255,255,0.085);
          display:flex; align-items:center; gap:8px;
        }
        .ds-fin-icon { width:26px; height:26px; border-radius:7px; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
        .ds-fin-val  { font-size:13px; font-weight:900; line-height:1.1; }
        .ds-fin-lbl  { margin-top:3px; font-size:9px; color:#a1ada5; font-weight:600; }

        .ds-creator-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; padding:0 12px; }
        .ds-creator-card {
          min-width:0; padding:11px; border:1px solid rgba(255,255,255,0.085);
          border-radius:13px; background:#171c1f; color:inherit; font:inherit;
          text-align:left; transition:background .17s,border-color .17s,transform .17s;
        }
        button.ds-creator-card { cursor:pointer; }
        button.ds-creator-card:hover { background:#202629; border-color:rgba(255,255,255,0.17); transform:translateY(-1px); }
        .ds-creator-card-top { display:flex; align-items:center; justify-content:space-between; gap:6px; color:#a3e635; }
        .ds-creator-value { display:block; margin-top:9px; color:#f1f5f9; font-size:18px; font-weight:900; line-height:1; }
        .ds-creator-label { display:block; margin-top:4px; color:#9aa69e; font-size:9px; font-weight:650; }

        .ds-streak-row { display:grid; grid-template-columns:1fr 1fr; gap:8px; padding:10px 12px 0; }
        .ds-streak-card {
          min-width:0; padding:12px; border:1px solid rgba(255,255,255,0.085);
          border-radius:13px; background:#171c1f; display:flex; align-items:center; gap:9px;
        }
        .ds-streak-icon { width:30px; height:30px; display:flex; align-items:center; justify-content:center; flex:none; border-radius:9px; }
        .ds-streak-value { color:#f1f5f9; font-size:15px; font-weight:900; line-height:1.1; }
        .ds-streak-label { margin-top:3px; color:#9aa69e; font-size:9px; font-weight:600; }

        .ds-upgrade {
          width:calc(100% - 24px); box-sizing:border-box; margin:12px 12px 0; padding:14px;
          border-radius:15px; color:inherit; text-align:left; font:inherit;
          background:linear-gradient(135deg,rgba(251,191,36,0.07),rgba(251,191,36,0.025));
          border:1px solid rgba(251,191,36,0.16);
          display:flex; align-items:center; gap:12px;
          cursor:pointer; transition:background .17s,border-color .17s,transform .17s;
        }
        .ds-upgrade:hover { transform:translateY(-1px); border-color:rgba(251,191,36,0.32); background:linear-gradient(135deg,rgba(251,191,36,0.12),rgba(17,17,17,0.88)); }
        .ds-upgrade-icon  { width:36px; height:36px; border-radius:10px; background:rgba(251,191,36,0.1); border:1px solid rgba(251,191,36,0.2); display:flex; align-items:center; justify-content:center; flex-shrink:0; font-size:calc((18px) + 1px); }

        .ds-spinner { width:20px; height:20px; border:2px solid rgba(132,204,22,0.1); border-top-color:#84cc16; border-radius:50%; animation:dsSpin .7s linear infinite; margin:60px auto; }

        .ds-root {
          background:
            radial-gradient(ellipse at 12% 0%, rgba(132,204,22,0.055), transparent 36%),
            linear-gradient(180deg, rgba(13,17,17,0.55), transparent 42%);
        }
        .ds-dashboard-heading {
          display:flex; align-items:center; justify-content:space-between; gap:14px;
          margin:0 12px 14px; padding:17px 18px;
          border:1px solid rgba(255,255,255,0.075); border-radius:16px;
          background:linear-gradient(115deg,rgba(24,32,28,0.9),rgba(17,21,22,0.84));
          box-shadow:0 12px 32px rgba(0,0,0,0.13);
        }
        .ds-dashboard-heading-copy { min-width:0; }
        .ds-dashboard-kicker {
          margin:0 0 5px; color:#a5c886; font-size:9px; font-weight:800;
          letter-spacing:1.25px; text-transform:uppercase;
        }
        .ds-dashboard-title {
          margin:0; color:#f0f5f0; font-size:21px; font-weight:750;
          letter-spacing:-0.6px; line-height:1.2;
        }
        .ds-dashboard-subtitle { margin:4px 0 0; color:#8c9a91; font-size:10px; line-height:1.5; }
        .ds-dashboard-refresh {
          display:flex; align-items:center; justify-content:center; gap:7px;
          min-height:34px; padding:0 11px; flex-shrink:0;
          color:#d7e8c6; border:1px solid rgba(163,230,53,0.19); border-radius:9px;
          background:rgba(163,230,53,0.075); font:inherit; font-size:10px; font-weight:700;
          cursor:pointer; transition:background .16s ease,border-color .16s ease;
        }
        .ds-dashboard-refresh:hover:not(:disabled) {
          border-color:rgba(163,230,53,0.38); background:rgba(163,230,53,0.13);
        }
        .ds-dashboard-refresh:disabled { cursor:wait; opacity:.68; }
        .ds-dashboard-refresh svg { animation:none; }
        .ds-dashboard-refresh:disabled svg { animation:dsSpin .8s linear infinite; }
        .ds-hero {
          margin:0 12px; padding:18px 16px 16px;
          border:1px solid rgba(163,230,53,0.1); border-radius:16px;
          background:linear-gradient(145deg,rgba(35,47,31,0.64),rgba(19,24,23,0.86) 68%);
          box-shadow:0 14px 34px rgba(0,0,0,0.13);
        }
        .ds-greeting { color:#a2b29e!important; }
        .ds-username { color:#87948d!important; }
        .ds-social-row { padding-top:10px; border-top:1px solid rgba(255,255,255,0.055); }
        .ds-social-lbl { color:#aab5ad; }
        .ds-wallet-card,.ds-boost-card,.ds-fin-card,.ds-creator-card,.ds-streak-card {
          box-shadow:0 8px 22px rgba(0,0,0,0.1);
        }
        .ds-ep-breakdown,.ds-performance,.ds-upgrade {
          box-shadow:0 8px 24px rgba(0,0,0,0.12);
        }
        .ds-dashboard-refresh:focus-visible,.ds-notif-dot:focus-visible,.ds-boost-card:focus-visible {
          outline:2px solid #a3e635; outline-offset:2px;
        }
        @media (max-width:479px) {
          .ds-root { padding-top:12px; }
          .ds-dashboard-heading { margin-bottom:10px; padding:14px; }
          .ds-dashboard-title { font-size:19px; }
          .ds-dashboard-subtitle { max-width:205px; }
          .ds-dashboard-refresh { width:35px; min-width:35px; padding:0; font-size:0; }
          .ds-dashboard-refresh svg { width:15px; height:15px; }
          .ds-hero { padding:15px 12px 13px; }
          .ds-performance { padding:13px; }
          .ds-performance-metrics { grid-template-columns:repeat(2,minmax(0,1fr)); row-gap:11px; }
          .ds-performance-total { padding-left:0; border:0; }
          .ds-creator-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
          .ds-creator-card:last-child { grid-column:span 2; }
          .ds-creator-card:last-child .ds-creator-value { margin-top:5px; }
        }
        @media (prefers-reduced-motion:reduce) {
          .ds-root *, .ds-root *::before, .ds-root *::after {
            animation-duration:.01ms!important; animation-iteration-count:1!important;
            scroll-behavior:auto!important; transition-duration:.01ms!important;
          }
        }
      `}</style>

      <div className="ds-dashboard-heading">
        <div className="ds-dashboard-heading-copy">
          <p className="ds-dashboard-kicker">Xeevia creator studio</p>
          <h1 className="ds-dashboard-title">Your dashboard</h1>
          <p className="ds-dashboard-subtitle">Audience, performance, and progress — all in one place.</p>
        </div>
        <button
          className="ds-dashboard-refresh"
          type="button"
          onClick={loadData}
          disabled={refreshing}
          aria-label={refreshing ? "Refreshing your dashboard" : "Refresh your dashboard"}
        >
          <RefreshCw size={13} />
          Refresh
        </button>
      </div>

      {loading ? <div className="ds-spinner" role="status" aria-label="Loading your dashboard" /> : (<>

        {/* ── HERO ── */}
        <div className="ds-hero">
          <div className="ds-hero-row">
            <div className="ds-avatar">
              {initial}
              {avatarSrc && imgOk && (
                <img src={avatarSrc} alt={name} crossOrigin="anonymous" onError={() => setImgOk(false)} />
              )}
            </div>
            <div className="ds-hero-info">
              <p className="ds-greeting">{greeting} 👋</p>
              <div className="ds-name-row">
                <span className="ds-name">{name}</span>
                {isVerified && (
                  <div className="ds-vfx"><Sparkles size={7} color="#000" /></div>
                )}
                {isPro && (
                  <span className="ds-badge" style={{ background:"rgba(251,191,36,0.1)", border:"1px solid rgba(251,191,36,0.25)", color:"#fbbf24" }}>
                    <Crown size={7} /> PRO
                  </span>
                )}
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:5, marginTop:1 }}>
                <span className="ds-username">@{username}</span>
                {rlevel !== "none" && <span style={{ fontSize:11 }}>{rcolor.emoji}</span>}
              </div>
            </div>

            {/* Notifications bell — [FIX-NAV] uses navigate() */}
            <button
              className="ds-notif-dot"
              type="button"
              onClick={() => navigate("notifications")}
              aria-label={data.unreadNotifs > 0
                ? `Open notifications, ${data.unreadNotifs} unread`
                : "Open notifications"}
            >
              <Bell size={13} color="#c4d0c8" />
              {data.unreadNotifs > 0 && (
                <span style={{
                  position:"absolute", top:-4, right:-4,
                  minWidth:14, height:14, borderRadius:7,
                  background:"#f87171", color:"#000",
                  fontSize:8, fontWeight:900,
                  display:"flex", alignItems:"center", justifyContent:"center",
                  padding:"0 2px",
                }}>
                  {data.unreadNotifs > 99 ? "99+" : data.unreadNotifs}
                </span>
              )}
            </button>
          </div>

          <div className="ds-social-row">
            <SocialPill label="Followers" raw={data.followers} />
            <SocialPill label="Following"  raw={data.following} />
            <SocialPill label="Posts"      raw={data.posts} />
            <SocialPill label="Reels"      raw={data.reels} />
            <SocialPill label="Stories"    raw={data.stories} />
          </div>
        </div>

        <p className="ds-sec">Balances</p>
        <div className="ds-wallet-row">
          <div className="ds-wallet-card" style={{ background:"rgba(132,204,22,0.04)", borderColor:"rgba(132,204,22,0.14)" }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
              <div className="ds-wallet-icon" style={{ background:"rgba(132,204,22,0.1)", border:"1px solid rgba(132,204,22,0.2)" }}>
                <Zap size={11} color="#84cc16" />
              </div>
              <LiveDot color="#84cc16" size={4} />
            </div>
            <div className="ds-wallet-val" style={{ color:"#84cc16" }}><AnimVal raw={data.engagementPoints} /></div>
            <div className="ds-wallet-lbl" style={{ color:"#84cc16", opacity:0.6 }}>EP Balance</div>
          </div>
          <div className="ds-wallet-card" style={{ background:"rgba(251,191,36,0.04)", borderColor:"rgba(251,191,36,0.14)" }}>
            <div className="ds-wallet-icon" style={{ background:"rgba(251,191,36,0.1)", border:"1px solid rgba(251,191,36,0.2)", fontSize:12 }}>🪙</div>
            <div className="ds-wallet-val" style={{ color:"#fbbf24" }}><AnimVal raw={data.grovaTokens} /></div>
            <div className="ds-wallet-lbl" style={{ color:"#fbbf24", opacity:0.75 }}>XEV balance</div>
          </div>
          <div className="ds-wallet-card" style={{ background:"rgba(52,211,153,0.04)", borderColor:"rgba(52,211,153,0.14)" }}>
            <div className="ds-wallet-icon" style={{ background:"rgba(52,211,153,0.1)", border:"1px solid rgba(52,211,153,0.2)" }}>
              <Wallet size={11} color="#34d399" />
            </div>
            <div className="ds-wallet-val" style={{ color:"#34d399" }}>{fmtCurrency(data.paywaveBalance)}</div>
            <div className="ds-wallet-lbl" style={{ color:"#34d399", opacity:0.6 }}>PayWave</div>
          </div>
        </div>

        {/* ── EP EARNINGS ── */}
        <EPBreakdown
          daily={data.dailyEP}
          weekly={data.weeklyEP}
          monthly={data.monthlyEP}
          totalEarned={data.totalEPEarned}
        />

        <p className="ds-sec">Performance</p>
        <ContentPerformance
          views={data.totalViews}
          likes={data.totalLikes}
          comments={data.totalComments}
          shares={data.totalShares}
        />

        <p className="ds-sec">Creator activity</p>
        <div className="ds-creator-grid">
          <button className="ds-creator-card" type="button" onClick={() => navigate("community")}>
            <span className="ds-creator-card-top"><Users size={14} /><ChevronRight size={12} /></span>
            <strong className="ds-creator-value"><AnimVal raw={data.communities} /></strong>
            <span className="ds-creator-label">Communities joined</span>
          </button>
          <div className="ds-creator-card">
            <span className="ds-creator-card-top"><Radio size={14} /></span>
            <strong className="ds-creator-value"><AnimVal raw={data.totalStreams} /></strong>
            <span className="ds-creator-label">Streams completed</span>
          </div>
          <div className="ds-creator-card">
            <span className="ds-creator-card-top"><BarChart3 size={14} /></span>
            <strong className="ds-creator-value"><AnimVal raw={data.peakViewers} /></strong>
            <span className="ds-creator-label">Peak live viewers</span>
          </div>
        </div>

        {/* ── BOOST & REWARD ── */}
        <p className="ds-sec">Growth & rewards</p>
        <div className="ds-boost-row">
          <button className="ds-boost-card" type="button" onClick={() => navigate("upgrade")}>
            <div className="ds-boost-icon"
              style={{ background: bcolor ? `${bcolor.fg}14` : "rgba(255,255,255,0.05)", border:`1px solid ${bcolor ? bcolor.border : "rgba(255,255,255,0.07)"}` }}
            >
              {data.activeboostTier ? "⚡" : "🚀"}
            </div>
            <div style={{ flex:1, minWidth:0 }}>
              <div className="ds-boost-val" style={{ color: bcolor?.fg || "#dce5de" }}>
                {data.activeboostTier ? bcolor?.label : "No Boost"}
              </div>
              <div className="ds-boost-lbl">
                {data.activeboostTier ? `+${data.boostEPBonus}% EP bonus` : "Tap to boost"}
              </div>
            </div>
          </button>
          <button className="ds-boost-card" type="button" onClick={() => navigate("rewards")}>
            <div className="ds-boost-icon"
              style={{ background:`${rcolor.fg}14`, border:`1px solid ${rcolor.fg}22`, fontSize:15 }}
            >
              {rcolor.emoji}
            </div>
            <div style={{ flex:1, minWidth:0 }}>
              <div className="ds-boost-val" style={{ color:rcolor.fg, textTransform:"capitalize" }}>
                {rlevel === "none" ? "No Reward" : rlevel}
              </div>
              <div className="ds-boost-lbl">Reward level</div>
            </div>
          </button>
        </div>

        {/* ── STREAK + VERIFICATION ── */}
        <div className="ds-streak-row">
          <div className="ds-streak-card">
            <span className="ds-streak-icon" style={{ color:"#fb923c", background:"rgba(251,146,60,0.1)" }}>
              <Flame size={17} />
            </span>
            <div>
              <div className="ds-streak-value">{data.loginStreak} days</div>
              <div className="ds-streak-label">Login streak</div>
            </div>
          </div>
          <div className="ds-streak-card">
            <span className="ds-streak-icon" style={{
              color:isVerified ? "#a3e635" : "#fbbf24",
              background:isVerified ? "rgba(163,230,53,0.1)" : "rgba(251,191,36,0.1)",
            }}>
              <Shield size={16} />
            </span>
            <div>
              <div className="ds-streak-value" style={{ color:isVerified ? "#c9f58c" : "#fcd879" }}>
                {isVerified ? "Verified" : "Unverified"}
              </div>
              <div className="ds-streak-label">Account status</div>
            </div>
          </div>
        </div>

        {/* ── FINANCIAL (savings/staking) ── */}
        {(data.activeSavings > 0 || data.activeStaking > 0) && (<>
          <p className="ds-sec">Savings & staking</p>
          <div className="ds-finance-row">
            {data.activeSavings > 0 && (
              <div className="ds-fin-card">
                <div className="ds-fin-icon" style={{ background:"rgba(52,211,153,0.1)", border:"1px solid rgba(52,211,153,0.2)" }}>
                  <Wallet size={12} color="#34d399" />
                </div>
                <div>
                  <div className="ds-fin-val" style={{ color:"#34d399" }}>{fmtCurrency(data.activeSavings)}</div>
                  <div className="ds-fin-lbl">Active Savings</div>
                </div>
              </div>
            )}
            {data.activeStaking > 0 && (
              <div className="ds-fin-card">
                <div className="ds-fin-icon" style={{ background:"rgba(167,139,250,0.1)", border:"1px solid rgba(167,139,250,0.2)" }}>
                  <Award size={12} color="#a78bfa" />
                </div>
                <div>
                  <div className="ds-fin-val" style={{ color:"#a78bfa" }}>{fmtCurrency(data.activeStaking)}</div>
                  <div className="ds-fin-lbl">Staking</div>
                </div>
              </div>
            )}
          </div>
        </>)}

        {/* ── MEMBERSHIP UPGRADE ── */}
        {!isPro && (
          <button className="ds-upgrade" type="button" onClick={() => navigate("upgrade")} style={{
            background:"radial-gradient(circle at top left, rgba(251,191,36,0.18), rgba(17,17,17,0.92) 45%), linear-gradient(180deg, rgba(255,255,255,0.03), rgba(12,12,12,0.96))",
            border:"1px solid rgba(251,191,36,0.18)",
            boxShadow:"0 12px 30px rgba(0,0,0,0.2), inset 0 1px 0 rgba(255,255,255,0.05)",
          }}>
            <div className="ds-upgrade-icon" style={{
              background:"linear-gradient(135deg, rgba(251,191,36,0.26), rgba(251,191,36,0.08))",
              border:"1px solid rgba(251,191,36,0.28)",
              boxShadow:"0 0 18px rgba(251,191,36,0.14)",
            }}>👑</div>
            <div style={{ flex:1 }}>
              <p style={{ fontSize:14, fontWeight:900, color:"#fbbf24", margin:"0 0 2px" }}>Premium profile upgrade</p>
              <p style={{ fontSize:11, color:"#d4d4d4", margin:0 }}>Silver · Gold · Diamond styles + vivid boosted identity</p>
            </div>
            <ChevronRight size={12} color="#fbbf24" />
          </button>
        )}

      </>)}
      </div>
  );
};

export default DashboardSection;