import React, { useEffect, useState } from "react";
import { Bell, BellOff, Check, Loader2, MessageSquare, Zap } from "lucide-react";
import communityNotificationService from "../../../../services/community/communityNotificationService";

const MESSAGE_MODES = [
  {
    value: "all",
    label: "All messages",
    description: "Send me a push notification for each new message.",
    icon: MessageSquare,
  },
  {
    value: "mentions",
    label: "Mentions only",
    description: "Notify me when someone mentions me, my role, or everyone.",
    icon: Zap,
  },
  {
    value: "none",
    label: "Off",
    description: "Mute message notifications for this community.",
    icon: BellOff,
  },
];

const NotificationsSection = ({ community, userId }) => {
  const [messageMode, setMessageMode] = useState("all");
  const [savedMode, setSavedMode] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    communityNotificationService.getMessageMode(community?.id, userId)
      .then((mode) => {
        if (!active) return;
        setMessageMode(mode);
        setSavedMode(mode);
      })
      .catch((loadError) => {
        if (!active) return;
        console.error("[CommunityNotifications] Could not load preferences:", loadError);
        setError("Your notification preference could not be loaded. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [community?.id, userId]);

  const savePreference = async () => {
    setSaving(true);
    setError("");
    try {
      const saved = await communityNotificationService.setMessageMode(
        community.id,
        userId,
        messageMode,
      );
      setMessageMode(saved);
      setSavedMode(saved);
    } catch (saveError) {
      console.error("[CommunityNotifications] Could not save preferences:", saveError);
      setMessageMode(savedMode);
      setError("Your notification preference could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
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
        Choose which community messages can send push notifications to your devices.
        This only changes your settings for this community.
      </p>

      {loading ? (
        <div className="community-notification-status" role="status">
          <Loader2 size={17} className="community-notification-spinner" />
          Loading your preference…
        </div>
      ) : (
        <>
          <div className="community-notification-options" role="radiogroup" aria-label="Community message notifications">
            {MESSAGE_MODES.map(({ value, label, description, icon: Icon }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={messageMode === value}
                className={`community-notification-option${messageMode === value ? " selected" : ""}`}
                disabled={saving}
                onClick={() => setMessageMode(value)}
              >
                <span className="community-notification-option-icon"><Icon size={17} /></span>
                <span className="community-notification-option-copy">
                  <strong>{label}</strong>
                  <small>{description}</small>
                </span>
                <span className="community-notification-radio" aria-hidden="true">
                  {messageMode === value && <span />}
                </span>
              </button>
            ))}
          </div>

          {error && <p className="community-notification-error" role="alert">{error}</p>}

          <button
            type="button"
            className="community-notification-save"
            disabled={saving || messageMode === savedMode}
            onClick={savePreference}
          >
            {saving ? <Loader2 size={16} className="community-notification-spinner" /> : <Check size={16} />}
            {saving ? "Saving…" : messageMode === savedMode ? "Preference saved" : "Save preference"}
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
        .community-notification-save{width:100%;display:flex;align-items:center;justify-content:center;gap:8px;margin-top:16px;padding:11px 14px;border:1px solid rgba(156,255,0,.3);border-radius:11px;background:linear-gradient(120deg,rgba(156,255,0,.16),rgba(102,126,234,.13));color:#d8ffb0;font-size:13px;font-weight:750;cursor:pointer}
        .community-notification-save:disabled{opacity:.6;cursor:default}
        .community-notification-error{margin:12px 0 0;color:#ff9b9b;font-size:12px}
        .community-notification-status{display:flex;align-items:center;justify-content:center;gap:8px;padding:28px 8px;color:#aab8ad;font-size:13px}
        .community-notification-spinner{animation:communityNotificationSpin .8s linear infinite}
        @keyframes communityNotificationSpin{to{transform:rotate(360deg)}}
      `}</style>
    </section>
  );
};

export default NotificationsSection;
