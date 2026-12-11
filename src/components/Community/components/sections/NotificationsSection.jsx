import React, { useEffect, useMemo, useState } from "react";
import { Bell, BellOff, Check, Hash, Loader2, MessageSquare, Zap } from "lucide-react";
import communityNotificationService, {
  resolveCommunityChannelMode,
} from "../../../../services/community/communityNotificationService";

const MESSAGE_MODES = [
  {
    value: "all",
    label: "All messages",
    description: "Notify me for every message unless a channel has its own override.",
    icon: MessageSquare,
  },
  {
    value: "mentions",
    label: "Mentions only",
    description: "Notify me for messages that mention me, my role, or everyone.",
    icon: Zap,
  },
  {
    value: "none",
    label: "Off",
    description: "Mute the community, then set any channels you want to keep active to All messages.",
    icon: BellOff,
  },
];

const CHANNEL_MODE_LABELS = {
  inherit: "Use community default",
  all: "All messages",
  mentions: "Mentions only",
  none: "Muted",
};

const normalizePreferences = (preferences) => ({
  messageMode: preferences?.messageMode || "all",
  channelModes: Object.fromEntries(
    Object.entries(preferences?.channelModes || {}).sort(([first], [second]) => first.localeCompare(second)),
  ),
});

const NotificationsSection = ({ community, userId, channels = [] }) => {
  const [preferences, setPreferences] = useState({ messageMode: "all", channelModes: {} });
  const [savedPreferences, setSavedPreferences] = useState({ messageMode: "all", channelModes: {} });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    communityNotificationService.getPreferences(community?.id, userId)
      .then((loadedPreferences) => {
        if (!active) return;
        const normalized = normalizePreferences(loadedPreferences);
        setPreferences(normalized);
        setSavedPreferences(normalized);
      })
      .catch((loadError) => {
        if (!active) return;
        console.error("[CommunityNotifications] Could not load preferences:", loadError);
        setError("Your notification preferences could not be loaded. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [community?.id, userId]);

  const hasChanges = useMemo(
    () => JSON.stringify(normalizePreferences(preferences)) !== JSON.stringify(savedPreferences),
    [preferences, savedPreferences],
  );

  const channelCount = channels.filter((channel) => channel?.id).length;
  const activeExceptions = channels.filter((channel) =>
    resolveCommunityChannelMode(preferences.messageMode, preferences.channelModes[channel.id] || "inherit") === "all"
    && preferences.channelModes[channel.id] === "all"
  );

  const savePreference = async () => {
    setSaving(true);
    setError("");
    const channelModesToSave = { ...preferences.channelModes };
    Object.keys(savedPreferences.channelModes).forEach((channelId) => {
      if (!(channelId in channelModesToSave)) channelModesToSave[channelId] = "inherit";
    });
    try {
      await communityNotificationService.setPreferences(community.id, {
        messageMode: preferences.messageMode,
        channelModes: channelModesToSave,
      });
      const saved = normalizePreferences(preferences);
      setPreferences(saved);
      setSavedPreferences(saved);
    } catch (saveError) {
      console.error("[CommunityNotifications] Could not save preferences:", saveError);
      setError("Your notification preferences could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const setChannelMode = (channelId, mode) => {
    setPreferences((current) => {
      const channelModes = { ...current.channelModes };
      if (mode === "inherit") delete channelModes[channelId];
      else channelModes[channelId] = mode;
      return { ...current, channelModes };
    });
  };

  return (
    <section className="community-notification-settings" aria-labelledby="community-notification-title">
      <header className="community-notification-header">
        <span className="community-notification-icon"><Bell size={19} /></span>
        <div>
          <h2 id="community-notification-title">Message notifications</h2>
          <p>{community?.name || "This community"}</p>
        </div>
      </header>

      <p className="community-notification-intro">
        Set a community default, then override individual channels. Your channel choices only affect your account.
      </p>

      {loading ? (
        <div className="community-notification-status" role="status">
          <Loader2 size={17} className="community-notification-spinner" />
          Loading your preferences…
        </div>
      ) : (
        <>
          <div className="community-notification-options" role="radiogroup" aria-label="Community message notification default">
            {MESSAGE_MODES.map(({ value, label, description, icon: Icon }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={preferences.messageMode === value}
                className={`community-notification-option${preferences.messageMode === value ? " selected" : ""}`}
                disabled={saving}
                onClick={() => setPreferences((current) => ({ ...current, messageMode: value }))}
              >
                <span className="community-notification-option-icon"><Icon size={17} /></span>
                <span className="community-notification-option-copy">
                  <strong>{label}</strong>
                  <small>{description}</small>
                </span>
                <span className="community-notification-radio" aria-hidden="true">
                  {preferences.messageMode === value && <span />}
                </span>
              </button>
            ))}
          </div>

          <div className="community-notification-channels">
            <div className="community-notification-channels-heading">
              <div>
                <h3><Hash size={15} /> Channel overrides</h3>
                <p>Pick channels to mute, limit to mentions, or keep active when the community is muted.</p>
              </div>
              <button
                type="button"
                disabled={saving || !channelCount}
                onClick={() => setPreferences((current) => ({
                  ...current,
                  messageMode: "none",
                }))}
                title="Channels explicitly set to All messages will remain active"
              >
                Mute all except active
              </button>
            </div>

            {preferences.messageMode === "none" && activeExceptions.length > 0 && (
              <p className="community-notification-exception-note">
                {activeExceptions.length} selected channel{activeExceptions.length === 1 ? "" : "s"} will still send all messages.
              </p>
            )}

            {channelCount === 0 ? (
              <p className="community-notification-empty">No channels are available for this community.</p>
            ) : (
              <div className="community-notification-channel-list">
                {channels.filter((channel) => channel?.id).map((channel) => {
                  const channelMode = preferences.channelModes[channel.id] || "inherit";
                  const effectiveMode = resolveCommunityChannelMode(preferences.messageMode, channelMode);
                  return (
                    <label className="community-notification-channel" key={channel.id}>
                      <span className="community-notification-channel-copy">
                        <strong><Hash size={13} />{channel.name}</strong>
                        <small>
                          {channel.notifications_muted
                            ? "Community managers have muted this channel for everyone."
                            : channelMode === "inherit"
                              ? `Following community default: ${CHANNEL_MODE_LABELS[effectiveMode]}.`
                              : `Personal override: ${CHANNEL_MODE_LABELS[channelMode]}.`}
                        </small>
                      </span>
                      <select
                        aria-label={`Notifications for ${channel.name}`}
                        value={channelMode}
                        disabled={saving || channel.notifications_muted}
                        onChange={(event) => setChannelMode(channel.id, event.target.value)}
                      >
                        {Object.entries(CHANNEL_MODE_LABELS).map(([mode, label]) => (
                          <option key={mode} value={mode}>{label}</option>
                        ))}
                      </select>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {error && <p className="community-notification-error" role="alert">{error}</p>}

          <button
            type="button"
            className="community-notification-save"
            disabled={saving || !hasChanges}
            onClick={savePreference}
          >
            {saving ? <Loader2 size={16} className="community-notification-spinner" /> : <Check size={16} />}
            {saving ? "Saving…" : hasChanges ? "Save preferences" : "Preferences saved"}
          </button>
        </>
      )}

      <style>{`
        .community-notification-settings{padding:18px 16px 24px;color:#f4f7f4}
        .community-notification-header{display:flex;align-items:center;gap:12px}
        .community-notification-icon{width:42px;height:42px;display:grid;place-items:center;border:1px solid rgba(156,255,0,.22);border-radius:13px;background:rgba(156,255,0,.08);color:#b4ff55}
        .community-notification-header h2{margin:0;color:#f5fff5;font-size:16px;font-weight:800}
        .community-notification-header p{margin:4px 0 0;color:#8fa393;font-size:12px}
        .community-notification-intro{margin:18px 0;color:#a8b7aa;font-size:13px;line-height:1.55}
        .community-notification-options{display:grid;gap:9px}
        .community-notification-option{width:100%;display:flex;align-items:center;gap:11px;padding:13px;border:1px solid rgba(255,255,255,.09);border-radius:13px;background:rgba(255,255,255,.025);color:inherit;text-align:left;cursor:pointer;transition:border-color .15s,background .15s}
        .community-notification-option:hover,.community-notification-option.selected{border-color:rgba(156,255,0,.42);background:rgba(156,255,0,.065)}
        .community-notification-option:disabled{opacity:.65;cursor:wait}
        .community-notification-option-icon{width:34px;height:34px;flex:0 0 34px;display:grid;place-items:center;border-radius:10px;background:rgba(156,255,0,.09);color:#b4ff55}
        .community-notification-option-copy{display:grid;gap:4px;flex:1}
        .community-notification-option-copy strong{font-size:13px;color:#f3f8f3}
        .community-notification-option-copy small{color:#92a194;font-size:11px;line-height:1.4}
        .community-notification-radio{width:17px;height:17px;display:grid;place-items:center;flex:0 0 17px;border:1px solid #536257;border-radius:50%}
        .community-notification-option.selected .community-notification-radio{border-color:#9cff00}
        .community-notification-radio span{width:9px;height:9px;border-radius:50%;background:#9cff00}
        .community-notification-channels{margin-top:22px}
        .community-notification-channels-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:10px}
        .community-notification-channels-heading h3{display:flex;align-items:center;gap:5px;margin:0;color:#e8f4e9;font-size:13px;font-weight:800}
        .community-notification-channels-heading p{margin:5px 0 0;color:#8fa393;font-size:11px;line-height:1.45}
        .community-notification-channels-heading>button{flex:0 0 auto;padding:7px 9px;border:1px solid rgba(156,255,0,.22);border-radius:9px;background:rgba(156,255,0,.06);color:#caff96;font-size:10px;font-weight:750;cursor:pointer}
        .community-notification-channels-heading>button:disabled{opacity:.5;cursor:default}
        .community-notification-exception-note{margin:8px 0;padding:8px 10px;border:1px solid rgba(156,255,0,.16);border-radius:9px;background:rgba(156,255,0,.04);color:#c5f5a2;font-size:11px}
        .community-notification-channel-list{display:grid;gap:7px;max-height:300px;overflow:auto}
        .community-notification-channel{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px;border:1px solid rgba(255,255,255,.075);border-radius:11px;background:rgba(255,255,255,.02)}
        .community-notification-channel-copy{display:grid;gap:4px;min-width:0}
        .community-notification-channel-copy strong{display:flex;align-items:center;gap:2px;color:#edf5ee;font-size:12px}
        .community-notification-channel-copy small{color:#8fa393;font-size:10px;line-height:1.4}
        .community-notification-channel select{max-width:145px;padding:7px 8px;border:1px solid rgba(255,255,255,.12);border-radius:8px;background:#111713;color:#dce8dd;font-size:10px}
        .community-notification-channel select:disabled{opacity:.55}
        .community-notification-empty{color:#91a094;font-size:12px}
        .community-notification-save{width:100%;display:flex;align-items:center;justify-content:center;gap:8px;margin-top:16px;padding:11px 14px;border:1px solid rgba(156,255,0,.3);border-radius:11px;background:linear-gradient(120deg,rgba(156,255,0,.16),rgba(102,126,234,.13));color:#d8ffb0;font-size:13px;font-weight:750;cursor:pointer}
        .community-notification-save:disabled{opacity:.6;cursor:default}
        .community-notification-error{margin:12px 0 0;color:#ff9b9b;font-size:12px}
        .community-notification-status{display:flex;align-items:center;justify-content:center;gap:8px;padding:28px 8px;color:#aab8ad;font-size:13px}
        .community-notification-spinner{animation:communityNotificationSpin .8s linear infinite}
        @keyframes communityNotificationSpin{to{transform:rotate(360deg)}}
        @media(max-width:420px){.community-notification-channels-heading{display:grid}.community-notification-channels-heading>button{justify-self:start}.community-notification-channel{align-items:flex-start;flex-direction:column}.community-notification-channel select{max-width:none;width:100%}}
      `}</style>
    </section>
  );
};

export default NotificationsSection;
