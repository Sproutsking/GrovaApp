import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom";
import { Globe, X } from "lucide-react";
import PostAudiencePicker, { getPostAudienceOption } from "./PostAudiencePicker";

const PostAudienceDialog = ({ audience, onSave, onClose }) => {
  const currentAudience = getPostAudienceOption(audience).value;
  const [selectedAudience, setSelectedAudience] = useState(currentAudience);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, saving]);

  const handleSave = async () => {
    setSaving(true);
    setError("");
    try {
      await onSave(selectedAudience);
    } catch (saveError) {
      setError(saveError?.message || "Unable to update the post audience.");
      setSaving(false);
    }
  };

  if (typeof document === "undefined") return null;

  return ReactDOM.createPortal(
    <>
      <div
        onClick={saving ? undefined : onClose}
        style={{
          position: "fixed", inset: 0, zIndex: 100000,
          background: "rgba(0,0,0,0.64)", backdropFilter: "blur(5px)",
        }}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="post-audience-title"
        onClick={(event) => event.stopPropagation()}
        style={{
          position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)",
          width: "min(560px, calc(100vw - 32px))", boxSizing: "border-box", zIndex: 100001,
          padding: 20, color: "var(--text)", background: "var(--panel)",
          border: "1px solid rgba(132,204,22,0.28)", borderRadius: 18,
          boxShadow: "0 24px 80px rgba(0,0,0,0.8)",
        }}
      >
        <header style={{
          display: "flex", alignItems: "center", gap: 12, marginBottom: 16,
        }}>
          <span style={{
            width: 38, height: 38, display: "grid", placeItems: "center",
            color: "#a3e635", background: "rgba(132,204,22,0.12)",
            border: "1px solid rgba(132,204,22,0.25)", borderRadius: 11,
          }}>
            <Globe size={18} />
          </span>
          <span style={{ flex: 1 }}>
            <strong id="post-audience-title" style={{ display: "block", fontSize: 16 }}>
              Change post audience
            </strong>
            <small style={{ color: "var(--text-secondary)" }}>Choose who can see this post in Grova.</small>
          </span>
          <button
            type="button"
            aria-label="Close audience settings"
            onClick={onClose}
            disabled={saving}
            style={{
              width: 30, height: 30, display: "grid", placeItems: "center",
              color: "var(--text-secondary)", background: "var(--surface)",
              border: "1px solid var(--surface-border)", borderRadius: "50%",
              cursor: saving ? "not-allowed" : "pointer",
            }}
          >
            <X size={15} />
          </button>
        </header>

        <PostAudiencePicker
          value={selectedAudience}
          onChange={setSelectedAudience}
          disabled={saving}
        />
        <p style={{
          margin: "10px 0 0", color: "var(--text-muted)",
          fontSize: 11, lineHeight: 1.5,
        }}>
          Audience changes are recorded in XRC. External shares keep their own audience settings.
        </p>

        {error && (
          <p role="alert" style={{
            margin: "12px 0 0", color: "#f87171", fontSize: 12,
          }}>
            {error}
          </p>
        )}

        <footer style={{
          display: "flex", justifyContent: "flex-end", gap: 9,
          marginTop: 18, paddingTop: 14, borderTop: "1px solid var(--surface-border)",
        }}>
          <button type="button" onClick={onClose} disabled={saving} style={{
            padding: "9px 14px", color: "var(--text-secondary)",
            background: "var(--surface)", border: "1px solid var(--surface-border)",
            borderRadius: 9, cursor: saving ? "not-allowed" : "pointer",
          }}>
            Cancel
          </button>
          <button type="button" onClick={handleSave} disabled={saving || selectedAudience === currentAudience} style={{
            minWidth: 130, padding: "9px 14px", color: "#111",
            background: saving || selectedAudience === currentAudience ? "rgba(132,204,22,0.45)" : "#a3e635",
            border: "1px solid rgba(163,230,53,0.7)", borderRadius: 9,
            fontWeight: 700, cursor: saving || selectedAudience === currentAudience ? "not-allowed" : "pointer",
          }}>
            {saving ? "Saving…" : "Save audience"}
          </button>
        </footer>
      </section>
    </>,
    document.body,
  );
};

export default PostAudienceDialog;
