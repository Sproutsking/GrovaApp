import React, { useState, useEffect, useRef } from "react";
import ReactDOM from "react-dom";
import {
  Save,
  X,
  Lock,
  Globe,
  Eye,
  EyeOff,
  Bell,
  Shield,
  Palette,
  Image,
  Check,
  Upload,
  Wrench,
  Sparkles,
} from "lucide-react";
import { supabase } from "../../../../services/config/supabase";
import { notifySavedSuccessfully } from "../../../../contexts/ToastContext";
import EmojiPanel from "../EmojiPanel";
import ChannelButton, { CHANNEL_BUTTON_STYLES, CHANNEL_DIVIDER_STYLES } from "../../utils/channelStyles";
import CategoryGroup, { CATEGORY_FOLDER_STYLES } from "../../utils/CategoryGroup";
import { CATEGORY_BLURB, CATEGORY_ORDER, getGradientById, PREMIUM_GRADIENTS } from "../../utils/communityVisuals";
import { PLATFORM_MODES } from "../../../../hooks/useTrinitylens";

const isImageReference = (value) => typeof value === "string"
  && /^(https?:\/\/|data:image\/|blob:)/i.test(value.trim());
const isSafeEmojiValue = (value) => typeof value === "string"
  && Array.from(value).length <= 2
  && !/[:/?#\\]/.test(value);

function AppearanceChoiceGroup({ title, hint, options, value, onChange }) {
  return (
    <section className="appearance-choice-group" aria-label={title}>
      <div className="appearance-choice-heading">
        <h3>{title}</h3>
        <p>{hint}</p>
      </div>
      <div className="appearance-choice-grid" role="group" aria-label={title}>
        {options.map((option) => {
          const selected = value === option.id;
          return (
            <button
              type="button"
              key={option.id}
              className={`appearance-choice${selected ? " selected" : ""}`}
              aria-pressed={selected}
              onClick={() => onChange(option.id)}
            >
              <span className="appearance-choice-check" aria-hidden="true">{selected && <Check size={13} />}</span>
              <span className="appearance-choice-copy">
                <strong>{option.label}</strong>
                <small>{option.description}</small>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

const CommunitySettingsSection = ({ community, userId, channels = [], onUpdate, onClose }) => {
  const [settings, setSettings] = useState({
    name: "",
    description: "",
    icon: "",
    platformMode: "everyday",
    isPrivate: false,
    backgroundTheme: "security",
    bannerGradient: "",
    iconBorder: "default",
    channelAppearance: { buttonStyle: "fill-rounded", dividerStyle: "none", folderStyle: "simple" },
  });
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [iconFile, setIconFile] = useState(null);
  const [iconPreview, setIconPreview] = useState(null);
  const [error, setError] = useState("");
  const [tools, setTools] = useState([]);
  const [transferCandidates, setTransferCandidates] = useState([]);
  const [transferTargetId, setTransferTargetId] = useState("");
  const [transferringOwnership, setTransferringOwnership] = useState(false);
  const [selectedToolType, setSelectedToolType] = useState(null);
  const [selectedToolMode, setSelectedToolMode] = useState(null);
  const fileInputRef = useRef(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [bannerCategory, setBannerCategory] = useState(CATEGORY_ORDER[0]);
  const isOwner = community?.owner_id === userId;

  const backgroundThemes = [
    {
      id: "security",
      name: "Security",
      preview: "🔒",
      description: "Tech security icons with subtle glow",
      gradient: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
    },
    {
      id: "space",
      name: "Space",
      preview: "🌍",
      description: "Cosmic planets and stars",
      gradient: "linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)",
    },
    {
      id: "neon",
      name: "Neon Emoji",
      preview: "😊",
      description: "Vibrant neon emoji with glow",
      gradient: "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)",
    },
    {
      id: "tech",
      name: "Tech",
      preview: "⚛️",
      description: "Technology and science symbols",
      gradient: "linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)",
    },
    {
      id: "minimal",
      name: "Minimal",
      preview: "○",
      description: "Clean geometric shapes",
      gradient: "linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)",
    },
    {
      id: "matrix",
      name: "Matrix",
      preview: "λ",
      description: "Digital matrix code style",
      gradient:
        "linear-gradient(135deg, #0f2027 0%, #203a43 50%, #2c5364 100%)",
    },
  ];

  const toolCatalog = {
    verification: {
      label: "Verification",
      modes: [
        { id: "rules_gate", label: "Rules gate", description: "Members must confirm the community rules before access." },
        { id: "custom_message", label: "Custom message", description: "Show a custom verification note to new members." },
      ],
    },
    social_updates: {
      label: "Social updates",
      modes: [
        { id: "news_feed", label: "News feed", description: "Broadcast updates and announcements in one place." },
        { id: "brand_broadcast", label: "Brand broadcast", description: "Push official creator and brand updates through the channel." },
      ],
    },
    tickets: {
      label: "Tickets",
      modes: [
        { id: "support_queue", label: "Support queue", description: "Create a support ticket thread for member requests." },
        { id: "private_inbox", label: "Private inbox", description: "Route member issues into a private support channel." },
      ],
    },
  };

  useEffect(() => {
    if (community) {
      setSettings({
        name: community.name || "",
        description: community.description || "",
        icon: community.icon || "",
        platformMode: community.settings?.platform_mode || "everyday",
        isPrivate: community.is_private || false,
        backgroundTheme: community.background_theme || "security",
        bannerGradient:
          community.banner_gradient ||
          "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
        iconBorder: community.icon_border || "default",
        channelAppearance: {
          buttonStyle: community.settings?.channel_appearance?.buttonStyle || "fill-rounded",
          dividerStyle: community.settings?.channel_appearance?.dividerStyle || "none",
          folderStyle: community.settings?.channel_appearance?.folderStyle || "simple",
        },
      });
      const existingBanner = PREMIUM_GRADIENTS.find((preset) => preset.css === community.banner_gradient);
      setBannerCategory(existingBanner?.category || CATEGORY_ORDER[0]);
      setIconPreview(isImageReference(community.icon) ? community.icon : null);
      setIconFile(null);
    }
  }, [community]);

  useEffect(() => () => {
    if (iconPreview?.startsWith("blob:")) URL.revokeObjectURL(iconPreview);
  }, [iconPreview]);

  useEffect(() => {
    if (!community?.id) return;
    supabase.from("community_tool_settings").select("*").eq("community_id", community.id)
      .then(({ data }) => setTools(data || []));
  }, [community?.id]);

  useEffect(() => {
    if (!community?.id || !isOwner) return undefined;
    let active = true;
    supabase
      .from("community_members")
      .select("user_id,user:profiles!user_id(id,username,full_name)")
      .eq("community_id", community.id)
      .then(({ data, error: membersError }) => {
        if (!active) return;
        if (membersError) {
          setError(membersError.message);
          return;
        }
        setTransferCandidates((data || []).filter((member) => member.user_id !== userId && member.user));
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || "Could not load community members.");
      });
    return () => { active = false; };
  }, [community?.id, isOwner, userId]);

  const handleIconChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be under 5 MB");
      return;
    }
    setError("");
    setIconFile(file);
    setIconPreview(URL.createObjectURL(file));
  };

  const handleSave = async () => {
    try {
      setLoading(true);
      setError("");
      const payload = { ...settings, iconFile };
      payload.settings = {
        ...(community.settings || {}),
        channel_appearance: settings.channelAppearance,
        platform_mode: settings.platformMode,
      };
      await onUpdate(payload);
      setSaved(true);
      notifySavedSuccessfully("Community settings have been saved.");
      setTimeout(() => setSaved(false), 2000);
    } catch (error) {
      console.error("Error saving settings:", error);
      setError(error.message || "Failed to save settings");
    } finally {
      setLoading(false);
    }
  };

  const transferOwnership = async () => {
    const target = transferCandidates.find((member) => member.user_id === transferTargetId);
    if (!target) {
      setError("Choose a community member to become the new owner.");
      return;
    }
    const targetName = target.user.full_name || target.user.username || "this member";
    if (!window.confirm(`Transfer ownership of ${community.name} to ${targetName}? You will remain a member but will no longer be the owner.`)) return;
    setTransferringOwnership(true);
    setError("");
    try {
      await onUpdate({ type: "ownership_transfer", ownerId: target.user_id });
      onClose?.();
    } catch (transferError) {
      setError(transferError.message || "Could not transfer community ownership.");
    } finally {
      setTransferringOwnership(false);
    }
  };

  const updateTool = async (tool, patch) => {
    const next = { ...tool, ...patch };
    setTools((current) => current.some((item) => item.tool_type === tool.tool_type)
      ? current.map((item) => item.tool_type === tool.tool_type ? next : item)
      : [...current, next]);
    const { error: toolError } = await supabase.from("community_tool_settings").upsert({
      community_id: community.id,
      tool_type: tool.tool_type,
      enabled: next.enabled,
      channel_id: next.channel_id || null,
      config: next.config || {},
      updated_by: userId,
      updated_at: new Date().toISOString(),
    }, { onConflict: "community_id,tool_type" });
    if (toolError) {
      setError(toolError.message);
      setTools((current) => current.map((item) => item.tool_type === tool.tool_type ? tool : item));
    }
    if (next.channel_id) {
      await supabase.from("community_channels")
        .update({ tool_type: next.enabled ? tool.tool_type : null, updated_at: new Date().toISOString() })
        .eq("id", next.channel_id);
    }
    onUpdate?.({ type: "tool", tool: next });
  };

  if (!isOwner) {
    return (
      <div className="settings-unauthorized">
        <Shield size={48} color="#666" />
        <h3>Access Denied</h3>
        <p>Only the community owner can modify settings</p>
      </div>
    );
  }

  return (
    <>
      <div className="settings-section">
        <div className="settings-header">
          <span className="settings-eyebrow">COMMUNITY CONTROL ROOM</span>
          <h2>Community Settings</h2>
          <p>Shape the look, access, and day-to-day experience of your community.</p>
        </div>

        <div className="setting-group ownership-transfer">
          <label className="setting-label"><Shield size={16} /> Transfer ownership</label>
          <p className="setting-hint">The new owner receives full owner access. You remain a member and keep any roles other than Owner.</p>
          <div className="ownership-transfer-row">
            <select value={transferTargetId} onChange={(event) => setTransferTargetId(event.target.value)} disabled={transferringOwnership}>
              <option value="">Choose a community member</option>
              {transferCandidates.map((member) => <option key={member.user_id} value={member.user_id}>{member.user.full_name || member.user.username || member.user_id}</option>)}
            </select>
            <button type="button" onClick={transferOwnership} disabled={transferringOwnership || !transferTargetId}>{transferringOwnership ? "Transferring..." : "Transfer"}</button>
          </div>
          {!transferCandidates.length && <p className="setting-hint">There are no other eligible community members yet.</p>}
        </div>

        <div className="settings-form">
              <section className="setting-group appearance-setting-group" aria-labelledby="channel-appearance-title">
                <div className="appearance-heading">
                  <div>
                    <label className="setting-label" id="channel-appearance-title"><Palette size={16} /> Channel appearance</label>
                    <p className="setting-hint">Make channel navigation feel like your community. Preview changes before saving.</p>
                  </div>
                  <span className="appearance-edited">SAVED WITH SETTINGS</span>
                </div>
                <div className="appearance-preview">
                  <div className="appearance-preview-copy">
                    <span className="appearance-preview-eyebrow">LIVE PREVIEW</span>
                    <strong>Channel navigation</strong>
                    <span>How members will see a channel and category.</span>
                  </div>
                  <div className="appearance-preview-folder">
                    <CategoryGroup name="WELCOME" folderStyle={settings.channelAppearance.folderStyle} collapsible={false}>
                      <ChannelButton
                        channel={{ id: "appearance-preview", name: "general", type: "text" }}
                        active
                        buttonStyle={settings.channelAppearance.buttonStyle}
                        dividerStyle={settings.channelAppearance.dividerStyle}
                      />
                    </CategoryGroup>
                  </div>
                </div>
                <div className="appearance-controls">
                  <AppearanceChoiceGroup
                    title="Channel button"
                    hint="Choose the shape and active-channel treatment."
                    options={CHANNEL_BUTTON_STYLES}
                    value={settings.channelAppearance.buttonStyle}
                    onChange={(value) => setSettings((current) => ({ ...current, channelAppearance: { ...current.channelAppearance, buttonStyle: value } }))}
                  />
                  <AppearanceChoiceGroup
                    title="Icon divider"
                    hint="Set how the channel icon and name are separated."
                    options={CHANNEL_DIVIDER_STYLES}
                    value={settings.channelAppearance.dividerStyle}
                    onChange={(value) => setSettings((current) => ({ ...current, channelAppearance: { ...current.channelAppearance, dividerStyle: value } }))}
                  />
                  <AppearanceChoiceGroup
                    title="Category folder"
                    hint="Choose how channel groups are framed."
                    options={CATEGORY_FOLDER_STYLES}
                    value={settings.channelAppearance.folderStyle}
                    onChange={(value) => setSettings((current) => ({ ...current, channelAppearance: { ...current.channelAppearance, folderStyle: value } }))}
                  />
                </div>
              </section>

          {/* Basic Info */}
          <div className="setting-group">
            <label className="setting-label">
              <Image size={16} />
              Community Name
            </label>
            <input
              type="text"
              className="setting-input"
              value={settings.name}
              onChange={(e) =>
                setSettings({ ...settings, name: e.target.value })
              }
              placeholder="Enter community name"
              maxLength={100}
            />
            <span className="setting-hint">
              {settings.name.length}/100 characters
            </span>
          </div>

          <div className="setting-group">
            <label className="setting-label">
              <Image size={16} />
              Description
            </label>
            <textarea
              className="setting-textarea"
              value={settings.description}
              onChange={(e) =>
                setSettings({ ...settings, description: e.target.value })
              }
              placeholder="Describe your community..."
              rows={4}
              maxLength={500}
            />
            <span className="setting-hint">
              {settings.description.length}/500 characters
            </span>
          </div>

          <div className="setting-group">
            <label className="setting-label">
              <Palette size={16} />
              Community Image
            </label>
            <div className="icon-editor">
              <div className="icon-preview" style={{ background: settings.bannerGradient }}>
                {iconPreview ? <img src={iconPreview} alt="Community preview" /> : <span>{settings.icon || settings.name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("") || "C"}</span>}
              </div>
              <div className="icon-editor-actions">
                <button type="button" className="upload-image-btn" onClick={() => fileInputRef.current?.click()}>
                  <Upload size={15} /> Choose image
                </button>
                <input ref={fileInputRef} type="file" accept="image/*" onChange={handleIconChange} hidden />
                <input
                  type="text"
                  className="setting-input icon-input"
                  value={isSafeEmojiValue(settings.icon) ? settings.icon : ""}
                  onChange={(e) => {
                    setSettings((current) => ({ ...current, icon: e.target.value }));
                    setIconPreview(null);
                    setIconFile(null);
                  }}
                  placeholder="Or use an emoji"
                  maxLength={2}
                  aria-label="Community emoji"
                />
                {iconPreview && <span className="icon-image-status">Community image set</span>}
                <button type="button" className="pick-emoji-btn" onClick={() => setShowEmojiPicker((open) => !open)}>
                  <Sparkles size={14} /> Pick emoji
                </button>
                {showEmojiPicker && ReactDOM.createPortal(
                  <div className="community-emoji-picker">
                    <EmojiPanel onSelect={(emoji) => { setSettings((current) => ({ ...current, icon: emoji })); setIconPreview(null); setIconFile(null); setShowEmojiPicker(false); }} onClose={() => setShowEmojiPicker(false)} />
                  </div>, document.body
                )}
              </div>
            </div>
            <span className="setting-hint">PNG, JPG, GIF up to 5 MB</span>
          </div>

          <div className="setting-group">
            <label className="setting-label">
              <Palette size={16} />
              Image Border
            </label>
            <div className="border-options">
              {["default", "lime", "glass", "dashed", "none"].map((border) => (
                <button
                  type="button"
                  key={border}
                  className={`border-option ${settings.iconBorder === border ? "selected" : ""} border-${border}`}
                  onClick={() => setSettings({ ...settings, iconBorder: border })}
                >
                  {border}
                </button>
              ))}
            </div>
          </div>

          {/* Privacy */}
          <div className="setting-group">
            <label className="setting-label">
              {settings.isPrivate ? <Lock size={16} /> : <Globe size={16} />}
              Privacy
            </label>
            <div className="privacy-toggle">
              <button
                className={`privacy-btn ${!settings.isPrivate ? "active" : ""}`}
                onClick={() => setSettings({ ...settings, isPrivate: false })}
              >
                <Globe size={18} />
                <div>
                  <div className="privacy-title">Public</div>
                  <div className="privacy-desc">Anyone can join</div>
                </div>
              </button>
              <button
                className={`privacy-btn ${settings.isPrivate ? "active" : ""}`}
                onClick={() => setSettings({ ...settings, isPrivate: true })}
              >
                <Lock size={18} />
                <div>
                  <div className="privacy-title">Private</div>
                  <div className="privacy-desc">Invite only</div>
                </div>
              </button>
            </div>
          </div>

          <div className="setting-group">
            <label className="setting-label">Platform mode</label>
            <select
              className="setting-input mode-select"
              value={settings.platformMode}
              onChange={(event) => setSettings((current) => ({ ...current, platformMode: event.target.value }))}
            >
              {PLATFORM_MODES.map((mode) => <option key={mode.id} value={mode.id}>{mode.label}{mode.enabled ? "" : " (preview)"}</option>)}
            </select>
          </div>

          {/* Background Theme */}
          <div className="setting-group">
            <label className="setting-label">
              <Palette size={16} />
              Chat Background Theme
            </label>
            <div className="theme-grid">
              {backgroundThemes.map((theme) => (
                <button
                  key={theme.id}
                  className={`theme-card ${settings.backgroundTheme === theme.id ? "selected" : ""}`}
                  onClick={() =>
                    setSettings({ ...settings, backgroundTheme: theme.id })
                  }
                >
                  <div
                    className="theme-preview"
                    style={{ background: theme.gradient }}
                  >
                    <span className="theme-icon">{theme.preview}</span>
                    {settings.backgroundTheme === theme.id && (
                      <div className="theme-check">
                        <Check size={16} />
                      </div>
                    )}
                  </div>
                  <div className="theme-info">
                    <div className="theme-name">{theme.name}</div>
                    <div className="theme-desc">{theme.description}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Banner Gradient */}
          <div className="setting-group">
            <label className="setting-label">
              <Palette size={16} />
              Banner Gradient
            </label>
            <div className="banner-category-row">
              {CATEGORY_ORDER.map((category) => (
                <button
                  type="button"
                  key={category}
                  className={`banner-category${bannerCategory === category ? " selected" : ""}`}
                  onClick={() => setBannerCategory(category)}
                >
                  {category}
                </button>
              ))}
            </div>
            <div className="banner-category-hint">{CATEGORY_BLURB[bannerCategory]}</div>
            <div className="gradient-grid">
              {PREMIUM_GRADIENTS.filter((gradient) => gradient.category === bannerCategory).map((gradient) => (
                <button
                  type="button"
                  key={gradient.id}
                  aria-label={`${gradient.category} ${gradient.label}`}
                  className={`gradient-option ${settings.bannerGradient === gradient.css ? "selected" : ""}`}
                  style={{ backgroundImage: gradient.css, backgroundSize: gradient.backgroundSize || "cover" }}
                  onClick={() => {
                    setSettings((current) => ({ ...current, bannerGradient: gradient.css }));
                    setBannerCategory(gradient.category);
                  }}
                >
                  {settings.bannerGradient === gradient.css && <Check size={18} color="#fff" />}
                </button>
              ))}
            </div>
          </div>

          {error && <div className="settings-error">{error}</div>}

          {/* Save Button */}
          <div className="settings-actions">
            <button
              className="save-btn"
              onClick={handleSave}
              disabled={loading || saved}
            >
              {saved ? (
                <>
                  <Check size={18} />
                  Saved!
                </>
              ) : loading ? (
                "Saving..."
              ) : (
                <>
                  <Save size={18} />
                  Save Changes
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <style>{`
        .settings-section {
          max-width: 1120px;
          margin: 0 auto;
          padding: 8px;
          animation: fadeIn 0.3s ease;
        }
        .ownership-transfer{padding:12px;border:1px solid rgba(255,190,80,.25);border-radius:10px;background:rgba(255,190,80,.04)}
        .ownership-transfer-row{display:flex;gap:8px}
        .ownership-transfer-row select{flex:1;min-width:0;padding:9px;border:1px solid var(--surface-border);border-radius:8px;background:var(--surface);color:var(--text)}
        .ownership-transfer-row button{padding:0 14px;border:1px solid rgba(255,110,110,.4);border-radius:8px;background:rgba(255,90,90,.12);color:#ff8b8b;font-weight:800;cursor:pointer}
        .ownership-transfer-row button:disabled{opacity:.45;cursor:not-allowed}

        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .settings-unauthorized {
          padding: 60px 20px;
          text-align: center;
        }

        .settings-unauthorized h3 {
          font-size: calc((20px) + 1px);
          font-weight: 800;
          color: #fff;
          margin: 16px 0 8px 0;
        }

        .settings-unauthorized p {
          color: #999;
          font-size: calc((14px) + 1px);
        }

        .settings-header {
          position: relative;
          overflow: hidden;
          margin-bottom: 14px;
          padding: 18px 20px;
          border: 1px solid rgba(156, 255, 0, 0.16);
          border-radius: 16px;
          background: radial-gradient(ellipse at 92% 0%, rgba(156, 255, 0, 0.1), transparent 38%), linear-gradient(145deg, rgba(20, 25, 20, 0.94), rgba(11, 14, 12, 0.94));
          box-shadow: inset 0 1px 0 rgba(255,255,255,.035), 0 14px 34px rgba(0,0,0,.14);
        }

        .settings-eyebrow {
          display: block;
          margin-bottom: 6px;
          color: #a7d783;
          font-size: 10px;
          font-weight: 850;
          letter-spacing: .16em;
        }

        .settings-header h2 {
          font-size: 22px;
          font-weight: 800;
          color: #fff;
          margin: 0 0 5px;
        }

        .settings-header p {
          margin: 0;
          font-size: 13px;
          color: #a4aaa2;
        }

        .settings-form {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding: 0 4px 18px;
        }

        .setting-group {
          margin-bottom: 0;
        }

        .settings-form > .setting-group {
          padding: 15px 16px;
          border: 1px solid rgba(255, 255, 255, .075);
          border-radius: 14px;
          background: linear-gradient(145deg, rgba(20, 23, 21, .76), rgba(12, 14, 13, .78));
          box-shadow: inset 0 1px 0 rgba(255,255,255,.025);
          transition: border-color .18s ease, background .18s ease, box-shadow .18s ease;
        }

        .settings-form > .setting-group:hover {
          border-color: rgba(156,255,0,.16);
          box-shadow: inset 0 1px 0 rgba(255,255,255,.035), 0 8px 24px rgba(0,0,0,.12);
        }

        .settings-form > .appearance-setting-group {
          margin-top: 10px;
          padding: 18px !important;
          border-color: rgba(156,255,0,.2);
          background: radial-gradient(ellipse at 92% 0%, rgba(156,255,0,.065), transparent 42%), linear-gradient(145deg, rgba(17,22,18,.96), rgba(10,13,11,.96));
        }

        .appearance-heading {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
        }

        .appearance-heading .setting-label { margin-bottom: 5px; }
        .appearance-heading .setting-hint { margin: 0; max-width: 580px; }

        .appearance-edited {
          flex: 0 0 auto;
          padding: 5px 8px;
          border: 1px solid rgba(156,255,0,.15);
          border-radius: 999px;
          background: rgba(156,255,0,.055);
          color: #a7d783;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: .08em;
        }

        .appearance-preview {
          display: grid;
          grid-template-columns: minmax(150px, .75fr) minmax(220px, 1fr);
          align-items: center;
          gap: 18px;
          margin-top: 16px;
          padding: 15px;
          border: 1px solid rgba(255,255,255,.07);
          border-radius: 13px;
          background: linear-gradient(135deg, rgba(255,255,255,.035), rgba(255,255,255,.012));
        }

        .appearance-preview-copy { display: grid; gap: 5px; }
        .appearance-preview-eyebrow { color: #a7d783; font-size: 9px; font-weight: 850; letter-spacing: .14em; }
        .appearance-preview-copy strong { color: #eff5ed; font-size: 14px; }
        .appearance-preview-copy > span:last-child { color: #929b93; font-size: 11px; line-height: 1.45; }
        .appearance-preview-folder { min-width: 0; max-width: 310px; width: 100%; justify-self: end; }
        .appearance-preview-folder .cfg { margin: 0; }
        .appearance-preview-folder .cfg-body { padding: 5px 6px 7px; }
        .appearance-preview-folder .chb { cursor: default; }

        .appearance-controls { display: grid; gap: 15px; margin-top: 17px; }
        .appearance-choice-group { padding-top: 14px; border-top: 1px solid rgba(255,255,255,.065); }
        .appearance-choice-heading { display: flex; align-items: baseline; flex-wrap: wrap; gap: 5px 10px; margin-bottom: 9px; }
        .appearance-choice-heading h3 { margin: 0; color: #e8eee7; font-size: 12px; font-weight: 800; }
        .appearance-choice-heading p { margin: 0; color: #89938b; font-size: 10px; }
        .appearance-choice-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 7px; }
        .appearance-choice {
          display: flex;
          align-items: flex-start;
          gap: 9px;
          min-width: 0;
          padding: 9px 10px;
          border: 1px solid rgba(255,255,255,.075);
          border-radius: 10px;
          background: rgba(255,255,255,.018);
          color: inherit;
          text-align: left;
          cursor: pointer;
          transition: border-color .16s ease, background .16s ease, transform .16s ease;
        }
        .appearance-choice:hover { transform: translateY(-1px); border-color: rgba(156,255,0,.22); background: rgba(255,255,255,.035); }
        .appearance-choice:focus-visible { outline: 2px solid rgba(156,255,0,.7); outline-offset: 2px; }
        .appearance-choice.selected { border-color: rgba(156,255,0,.5); background: linear-gradient(135deg, rgba(156,255,0,.09), rgba(156,255,0,.025)); }
        .appearance-choice-check { display: grid; place-items: center; flex: 0 0 17px; width: 17px; height: 17px; margin-top: 1px; border: 1px solid rgba(255,255,255,.18); border-radius: 50%; color: #081000; }
        .appearance-choice.selected .appearance-choice-check { border-color: #9cff00; background: #9cff00; }
        .appearance-choice-copy { display: grid; gap: 3px; min-width: 0; }
        .appearance-choice-copy strong { color: #dce5dc; font-size: 11px; font-weight: 750; line-height: 1.3; }
        .appearance-choice.selected .appearance-choice-copy strong { color: #caff9a; }
        .appearance-choice-copy small { color: #89938b; font-size: 9px; line-height: 1.35; }

        .icon-image-status { display: block; margin: 0 0 8px; color: #a7d783; font-size: 11px; }

        .setting-input, .setting-textarea { border-color: rgba(255,255,255,.1); }
        .setting-hint { color: #89938b; }
        }

        .tools-group {
          margin: -20px -20px 28px;
          padding: 20px;
          border-bottom: 1px solid rgba(156, 255, 0, 0.2);
        }

        .tool-row {
          display: flex;
          flex-direction: column;
          align-items: stretch;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 0;
          border-top: 1px solid rgba(255, 255, 255, 0.07);
        }

        .tool-main-button {
          width: 100%;
          border: 1px solid rgba(156, 255, 0, 0.18);
          background: rgba(13, 17, 12, 0.75);
          border-radius: 10px;
          color: #f3f5f0;
          padding: 12px 14px;
          font: inherit;
          text-align: left;
          cursor: pointer;
        }

        .tool-title-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          font-size: calc((13px) + 1px);
          font-weight: 700;
        }

        .tool-badge {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 58px;
          padding: 4px 8px;
          border-radius: 999px;
          font-size: calc((10px) + 1px);
          font-weight: 800;
          letter-spacing: 0.08em;
          text-transform: uppercase;
        }

        .tool-badge.active { background: rgba(156,255,0,0.14); color: #9cff00; }
        .tool-badge.idle { background: rgba(255,255,255,0.05); color: #8b8b8b; }

        .tool-layer-panel {
          display: flex;
          flex-direction: column;
          gap: 12px;
          margin-top: 4px;
        }

        .tool-layer-box {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding: 12px;
          border-radius: 10px;
          border: 1px solid rgba(156,255,0,.18);
          background: rgba(17, 21, 17, 0.8);
        }

        .tool-layer-label {
          font-size: calc((10px) + 1px);
          font-weight: 800;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          color: #9cff00;
        }

        .tool-option-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 8px;
        }

        .tool-option {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 4px;
          border-radius: 8px;
          border: 1px solid rgba(255,255,255,0.08);
          background: rgba(24, 28, 24, 0.8);
          color: #e8efe7;
          padding: 10px 12px;
          text-align: left;
          cursor: pointer;
        }

        .tool-option strong {
          font-size: calc((12px) + 1px);
          font-weight: 700;
        }

        .tool-option span {
          font-size: calc((11px) + 1px);
          color: #9ca89d;
          line-height: 1.4;
        }

        .tool-option.selected {
          border-color: rgba(156,255,0,.45);
          background: rgba(156,255,0,.08);
        }

        .tool-channel-row {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .tool-channel-label {
          font-size: calc((10px) + 1px);
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #aaa;
        }

        .tool-finish-btn {
          border: none;
          border-radius: 8px;
          background: linear-gradient(135deg, #9cff00, #75ec8d);
          color: #0c130d;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          padding: 10px 12px;
          cursor: pointer;
        }

        .tool-config-input { width: 100%; box-sizing: border-box; padding: 10px 12px; resize: vertical; border-radius: 8px; border: 1px solid rgba(156,255,0,.25); background: #161a17; color: #eee; font: inherit; font-size: calc((12px) + 1px); }

        .tool-toggle { display: flex; align-items: center; gap: 9px; min-width: 0; color: #eee; font-size: calc((13px) + 1px); font-weight: 700; }
        .tool-toggle input { accent-color: #9cff00; }
        .tool-row select { min-width: 150px; max-width: 55%; padding: 8px 10px; border-radius: 8px; border: 1px solid rgba(156,255,0,.25); background: #161a17; color: #eee; }

        .setting-label {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: calc((13px) + 1px);
          font-weight: 700;
          color: #9cff00;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          margin-bottom: 10px;
        }

        .setting-input,
        .setting-textarea {
          width: 100%;
          padding: 14px 16px;
          background: rgba(26, 26, 26, 0.6);
          border: 2px solid rgba(42, 42, 42, 0.8);
          border-radius: 12px;
          color: #fff;
          font-size: calc((14px) + 1px);
          font-family: inherit;
          transition: all 0.3s;
          resize: none;
        }

        .setting-input:focus,
        .setting-textarea:focus {
          outline: none;
          border-color: rgba(156, 255, 0, 0.6);
          background: rgba(26, 26, 26, 0.9);
          box-shadow: 0 0 0 3px rgba(156, 255, 0, 0.1);
        }

        .setting-input.icon-input {
          font-size: calc((32px) + 1px);
          text-align: center;
          padding: 20px;
        }

        .icon-editor {
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 12px;
          background: rgba(26, 26, 26, 0.5);
          border: 1px solid rgba(42, 42, 42, 0.8);
          border-radius: 12px;
        }

        .icon-preview {
          width: 72px;
          height: 72px;
          flex-shrink: 0;
          border-radius: 16px;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          font-size: calc((34px) + 1px);
        }

        .icon-preview img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .icon-editor-actions { flex: 1; min-width: 0; }

        .upload-image-btn {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 9px 12px;
          margin-bottom: 8px;
          border-radius: 8px;
          background: rgba(156, 255, 0, 0.1);
          border: 1px solid rgba(156, 255, 0, 0.3);
          color: #9cff00;
          font-size: calc((12px) + 1px);
          font-weight: 700;
          cursor: pointer;
        }

        .icon-editor .icon-input {
          width: 100%;
          box-sizing: border-box;
          font-size: calc((14px) + 1px);
          padding: 10px 12px;
        }

        .pick-emoji-btn { display:inline-flex; align-items:center; gap:6px; padding:9px 12px; margin:0 0 8px; border-radius:8px; border:1px solid rgba(156,255,0,.3); background:rgba(156,255,0,.08); color:#caff9a; font-size:calc((12px) + 1px); font-weight:700; cursor:pointer; }
        .community-emoji-picker { position:fixed; z-index:100001; top:50%; left:50%; transform:translate(-50%,-50%); max-width:calc(100vw - 20px); max-height:calc(100vh - 20px); }

        .border-options { display: flex; flex-wrap: wrap; gap: 8px; }

        .border-option {
          padding: 9px 12px;
          border-radius: 9px;
          background: rgba(26, 26, 26, 0.7);
          border: 1px solid rgba(42, 42, 42, 0.9);
          color: #999;
          font-size: calc((12px) + 1px);
          font-weight: 700;
          text-transform: capitalize;
          cursor: pointer;
        }

        .border-option.selected {
          border-color: #9cff00;
          color: #9cff00;
          background: rgba(156, 255, 0, 0.1);
        }

        .border-lime { border-color: rgba(156, 255, 0, 0.5); }
        .border-glass { border-color: rgba(255, 255, 255, 0.35); }
        .border-dashed { border-style: dashed; border-color: rgba(156, 255, 0, 0.5); }
        .border-none { border-color: transparent; }

        .settings-error {
          padding: 10px 12px;
          margin-bottom: 14px;
          border-radius: 9px;
          background: rgba(255, 107, 107, 0.1);
          border: 1px solid rgba(255, 107, 107, 0.35);
          color: #ff8b8b;
          font-size: calc((12px) + 1px);
          font-weight: 600;
        }

        .setting-hint {
          display: block;
          margin-top: 6px;
          font-size: calc((11px) + 1px);
          color: #666;
        }

        .privacy-toggle {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
        }

        .privacy-btn {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 16px;
          background: rgba(26, 26, 26, 0.6);
          border: 2px solid rgba(42, 42, 42, 0.8);
          border-radius: 12px;
          color: #999;
          cursor: pointer;
          transition: all 0.3s;
        }

        .privacy-btn:hover {
          border-color: rgba(156, 255, 0, 0.3);
          background: rgba(26, 26, 26, 0.9);
        }

        .privacy-btn.active {
          border-color: rgba(156, 255, 0, 0.6);
          background: rgba(156, 255, 0, 0.1);
          color: #9cff00;
        }

        .privacy-title {
          font-size: calc((14px) + 1px);
          font-weight: 700;
          margin-bottom: 2px;
        }

        .privacy-desc {
          font-size: calc((11px) + 1px);
          opacity: 0.7;
        }

        .theme-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 12px;
        }

        .theme-card {
          background: rgba(26, 26, 26, 0.6);
          border: 2px solid rgba(42, 42, 42, 0.8);
          border-radius: 12px;
          padding: 12px;
          cursor: pointer;
          transition: all 0.3s;
          text-align: left;
        }

        .theme-card:hover {
          border-color: rgba(156, 255, 0, 0.3);
          transform: translateY(-2px);
        }

        .theme-card.selected {
          border-color: rgba(156, 255, 0, 0.6);
          background: rgba(156, 255, 0, 0.05);
        }

        .theme-preview {
          width: 100%;
          height: 80px;
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 10px;
          position: relative;
          overflow: hidden;
        }

        .theme-icon {
          font-size: calc((32px) + 1px);
          filter: drop-shadow(0 0 10px rgba(255, 255, 255, 0.5));
        }

        .theme-check {
          position: absolute;
          top: 8px;
          right: 8px;
          width: 28px;
          height: 28px;
          background: #9cff00;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #000;
        }

        .theme-info {
          text-align: center;
        }

        .theme-name {
          font-size: calc((13px) + 1px);
          font-weight: 700;
          color: #fff;
          margin-bottom: 4px;
        }

        .theme-desc {
          font-size: calc((11px) + 1px);
          color: #999;
        }

        .gradient-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 10px;
        }

        .banner-category-row { display:flex;gap:6px;overflow-x:auto;padding-bottom:8px;scrollbar-width:thin; }
        .banner-category { flex:0 0 auto;padding:7px 10px;border:1px solid rgba(255,255,255,.1);border-radius:8px;background:rgba(255,255,255,.04);color:#a6ada7;font-size:calc((11px) + 1px);font-weight:700;cursor:pointer; }
        .banner-category.selected { border-color:rgba(156,255,0,.48);background:rgba(156,255,0,.09);color:#b6ff65; }
        .banner-category-hint { margin:-2px 0 9px;color:#7f8980;font-size:calc((11px) + 1px); }
        .mode-select { appearance:auto; }

        .gradient-option {
          height: 60px;
          border-radius: 10px;
          border: 3px solid transparent;
          cursor: pointer;
          transition: all 0.3s;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          overflow: hidden;
        }

        .gradient-option:hover {
          transform: scale(1.05);
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
        }

        .gradient-option.selected {
          border-color: #9cff00;
          box-shadow: 0 0 0 3px rgba(156, 255, 0, 0.2);
        }

        .settings-actions {
          margin-top: 32px;
          padding-top: 20px;
          border-top: 2px solid rgba(156, 255, 0, 0.1);
        }

        .save-btn {
          width: 100%;
          padding: 16px;
          background: linear-gradient(135deg, #9cff00 0%, #667eea 100%);
          border: none;
          border-radius: 12px;
          color: #000;
          font-size: calc((16px) + 1px);
          font-weight: 700;
          cursor: pointer;
          transition: all 0.3s;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          box-shadow: 0 4px 16px rgba(156, 255, 0, 0.3);
        }

        .save-btn:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 8px 24px rgba(156, 255, 0, 0.5);
        }

        .save-btn:disabled {
          opacity: 0.7;
          cursor: not-allowed;
        }

        @media (max-width: 768px) {
          .settings-section { padding: 4px; }
          .settings-header { margin-bottom: 9px; padding: 13px 14px; border-radius: 12px; }
          .settings-header h2 { font-size: 19px; }
          .settings-header p { font-size: 12px; line-height: 1.4; }
          .settings-form { gap: 8px; padding: 0 2px 12px; }
          .settings-form > .setting-group { padding: 11px 12px; border-radius: 11px; }
          .setting-group { margin-bottom: 0; }
          .ownership-transfer { padding: 10px; }
          .ownership-transfer-row { gap: 6px; }
          .settings-form > .appearance-setting-group { padding: 13px !important; }
          .appearance-heading { gap: 8px; }
          .appearance-edited { font-size: 8px; }
          .appearance-preview { grid-template-columns: 1fr; gap: 12px; padding: 12px; }
          .appearance-preview-folder { max-width: none; justify-self: stretch; }
          .appearance-choice-grid { grid-template-columns: repeat(auto-fill, minmax(145px, 1fr)); }
          .appearance-choice { padding: 8px; }
          .icon-editor { align-items: flex-start; }
          .theme-grid {
            grid-template-columns: 1fr;
          }

          .gradient-grid {
            grid-template-columns: repeat(3, 1fr);
          }
        }
      `}</style>
    </>
  );
};

export default CommunitySettingsSection;
