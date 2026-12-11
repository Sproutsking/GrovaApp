import React, { useEffect, useState } from "react";
import { Check, ShieldCheck, UserPlus } from "lucide-react";
import { supabase } from "../../../services/config/supabase";
import mediaUrlService from "../../../services/shared/mediaUrlService";
import BoostAvatarRing from "../../Shared/BoostAvatarRing";
import { getBoostNameDesign } from "../../../services/boost/boostThemes";
import { getWelcomeDesign, getWelcomeTheme, WelcomeCardFrame } from "./WelcomeChannelCard";

const DEFAULTS = {
  eyebrow: "You found your people",
  title: "Find your people. Make something memorable.",
  description: "Introduce yourself, explore the channels, and join the conversation.",
  features: ["Introduce yourself", "Explore channels", "Meet the community"],
  primaryLabel: "Introduce yourself",
  secondaryLabel: "Browse channels",
  layout: "hero",
  themeId: "lime-classic",
  showFeatures: true,
  showMemberCount: true,
  showPrimaryAction: true,
  showSecondaryAction: true,
};

const AVATAR_SIZE_BY_CRAFT = {
  "banner-hero": 76,
  "side-rail": 68,
  spotlight: 60,
  "minimal-row": 44,
  poster: 84,
  "ticket-stub": 58,
};

const getBrowseDismissalKey = (communityId, memberId, viewerId) => (
  communityId && memberId && viewerId
    ? `community-welcome-browse:${communityId}:${memberId}:${viewerId}`
    : null
);

export function getWelcomeMemberId(content) {
  return String(content || "").match(/^\[\[welcome-member:([^\]]+)\]/)?.[1] || null;
}

export default function WelcomeMemberCard({ communityId, memberId, initialMember, viewerId, community, createdAt, onProfileClick, onIntroduce, onBrowse }) {
  const cachedMember = initialMember && String(initialMember.id || initialMember.user_id) === String(memberId)
    ? initialMember
    : null;
  const cachedMemberDisplayName = cachedMember?.full_name && cachedMember.full_name !== "Unknown User"
    ? cachedMember.full_name
    : cachedMember?.username && cachedMember.username !== "Unknown"
      ? cachedMember.username
      : null;
  const cachedMemberName = cachedMemberDisplayName ? cachedMember : null;
  const [member, setMember] = useState(() => ({
    ...cachedMemberName,
    full_name: cachedMemberDisplayName || "new member",
    username: cachedMemberName?.username && cachedMemberName.username !== "Unknown"
      ? cachedMemberName.username
      : cachedMemberDisplayName || "new member",
    role: null,
    verified: cachedMemberName?.verified || false,
    subscription_tier: cachedMemberName?.subscription_tier || null,
    boost_selections: cachedMemberName?.boost_selections || null,
  }));
  const [welcomeConfig, setWelcomeConfig] = useState({});
  const [browseDismissal, setBrowseDismissal] = useState({ key: null, dismissed: false });
  const browseDismissalKey = getBrowseDismissalKey(communityId, memberId, viewerId);

  useEffect(() => {
    if (!browseDismissalKey) {
      setBrowseDismissal({ key: null, dismissed: false });
      return;
    }

    try {
      setBrowseDismissal({
        key: browseDismissalKey,
        dismissed: window.localStorage.getItem(browseDismissalKey) === "1",
      });
    } catch (error) {
      console.error("[WelcomeMemberCard] Failed to read browse-action state:", error);
      setBrowseDismissal({ key: browseDismissalKey, dismissed: false });
    }
  }, [browseDismissalKey]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const [{ data: membership }, { data: setting }, { data: profile }] = await Promise.all([
        supabase.from("community_members").select("role_id, role:community_roles(id,name,color,icon)").eq("community_id", communityId).eq("user_id", memberId).maybeSingle(),
        supabase.from("community_tool_settings").select("config").eq("community_id", communityId).eq("tool_type", "welcome").maybeSingle(),
        supabase.from("profiles").select("id,username,full_name,avatar_id,avatar_metadata,verified,subscription_tier,boost_selections").eq("id", memberId).maybeSingle(),
      ]);
      if (active) {
        setMember({
          ...(profile || cachedMemberName || {}),
          full_name: (profile?.full_name !== "Unknown User" && profile?.full_name)
            || (profile?.username !== "Unknown" && profile?.username)
            || cachedMemberDisplayName
            || "new member",
          username: (profile?.username !== "Unknown" && profile?.username)
            || (profile?.full_name !== "Unknown User" && profile?.full_name)
            || cachedMemberDisplayName
            || "new member",
          role: membership?.role || null,
        });
        setWelcomeConfig(setting?.config || {});
      }
    };
    load();
    const channel = supabase.channel(`welcome-member:${communityId}:${memberId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "community_members", filter: `community_id=eq.${communityId}` }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles", filter: `id=eq.${memberId}` }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "community_tool_settings", filter: `community_id=eq.${communityId}` }, load)
      .subscribe();
    const handleWelcomeUpdate = (event) => {
      if (event.detail?.communityId === communityId) setWelcomeConfig((current) => ({ ...current, ...event.detail.config }));
    };
    window.addEventListener("community:welcome-settings-updated", handleWelcomeUpdate);
    return () => {
      active = false;
      window.removeEventListener("community:welcome-settings-updated", handleWelcomeUpdate);
      supabase.removeChannel(channel).catch(() => {});
    };
  }, [communityId, memberId]);

  const config = { ...DEFAULTS, ...welcomeConfig };
  const theme = getWelcomeTheme(config.themeId);
  const cardDesign = getWelcomeDesign(config.designId || config.craft);
  const name = member?.full_name || member?.username || "new member";
  const role = member?.role;
  const roleColor = role?.color || theme.accent;
  const nameDesign = getBoostNameDesign(member?.subscription_tier, member?.boost_selections?.fontId, member?.boost_selections?.colorId);
  const avatar = mediaUrlService.resolveAvatarUrl(member?.avatar_id || member?.avatar_metadata?.url || member?.avatar_metadata?.publicUrl, 240);
  const avatarSize = AVATAR_SIZE_BY_CRAFT[cardDesign.craft] || 74;
  const isOwnWelcomeCard = viewerId && String(viewerId) === String(memberId);
  const showBrowseAction = isOwnWelcomeCard
    && config.showSecondaryAction
    && browseDismissal.key === browseDismissalKey
    && !browseDismissal.dismissed;

  const browseChannels = () => {
    try {
      window.localStorage.setItem(browseDismissalKey, "1");
    } catch (error) {
      console.error("[WelcomeMemberCard] Failed to save browse-action state:", error);
    }
    setBrowseDismissal({ key: browseDismissalKey, dismissed: true });
    onBrowse?.();
  };

  return <WelcomeCardFrame
    theme={theme}
    design={cardDesign}
    density={config.layout === "compact" ? "compact" : "regular"}
    layout={config.layout}
    eyebrow={config.eyebrow}
    kicker={`Welcome to ${community?.name || "the community"}`}
    topRight={config.showMemberCount ? <small><UserPlus size={12} /> New member</small> : null}
    heading={<button type="button" className="wc-heading-btn" onClick={() => onProfileClick?.(member)} style={{ color: roleColor, fontFamily: nameDesign.font?.family, fontWeight: nameDesign.font?.weight }}>{name}</button>}
    description={config.description}
    avatarTier={member?.subscription_tier}
    avatar={<button type="button" onClick={() => onProfileClick?.(member)} aria-label={`Open ${name}'s profile`} style={{ border: 0, background: "transparent", padding: 0, cursor: "pointer", display: "inline-flex" }}><BoostAvatarRing tier={member?.subscription_tier} themeId={member?.boost_selections?.themeId} accentColor={nameDesign.color?.color || roleColor} size={avatarSize} src={avatar} letter={name.charAt(0).toUpperCase()} showBadge /></button>}
    meta={<>{role && <span style={{ color: roleColor, borderColor: `${roleColor}66` }}><ShieldCheck size={12} /> {role.name}</span>}{member?.verified && <span><Check size={12} /> Verified</span>}{member?.subscription_tier && <span>{member.subscription_tier} boost</span>}{config.showFeatures && config.features?.map((feature, index) => feature?.trim() && <span key={`${feature}-${index}`}><ShieldCheck size={11} /> {feature}</span>)}</>}
    actions={(config.showPrimaryAction || showBrowseAction) && <>{config.showPrimaryAction && <button type="button" onClick={() => onIntroduce?.(config.introChannelId)} disabled={!config.introChannelId}><UserPlus size={14} />{config.primaryLabel}</button>}{showBrowseAction && <button type="button" onClick={browseChannels}>{config.secondaryLabel}</button>}</>}
    footer={<time dateTime={createdAt}>{createdAt ? new Date(createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Just now"}</time>}
  />;
}
