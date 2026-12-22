import React, { useEffect, useState } from "react";
import { Activity, Check, Clock3, Layers3, LoaderCircle, Sparkles } from "lucide-react";
import { C } from "../AdminUI.jsx";
import { notifyAdminActionFailed, notifySavedSuccessfully } from "../../../contexts/ToastContext";
import {
  HOME_FEED_MODELS,
  getActiveHomeFeedModel,
  setActiveHomeFeedModel,
} from "../../../services/home/homeFeedModel";

const MODEL_ICONS = {
  latest: Clock3,
  fresh_mix: Layers3,
  interest: Sparkles,
};

function HomeFeedModelsPanel() {
  const [activeModel, setActiveModel] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingModel, setSavingModel] = useState(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    getActiveHomeFeedModel({ force: true })
      .then((model) => {
        if (active) setActiveModel(model);
      })
      .catch((loadError) => {
        console.error("[AdminFeedModels] Could not load active model:", loadError);
        if (active) setError(loadError.message || "Could not load the active feed model.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const activateModel = async (model) => {
    setSavingModel(model);
    setError("");
    setSaved(false);
    try {
      const selectedModel = await setActiveHomeFeedModel(model);
      setActiveModel(selectedModel);
      setSaved(true);
      notifySavedSuccessfully("The home feed model was updated.");
    } catch (saveError) {
      console.error("[AdminFeedModels] Could not save feed model:", saveError);
      notifyAdminActionFailed(saveError, "Could not save the home feed model");
      setError(saveError.message || "Could not save the selected feed model.");
    } finally {
      setSavingModel(null);
    }
  };

  return (
    <div style={{ maxWidth: 1120, margin: "0 auto", color: C.text }}>
      <section style={{
        padding: 24,
        border: `1px solid ${C.accent}40`,
        borderRadius: 18,
        background: "linear-gradient(135deg, #111a12, #111820)",
      }}>
        <div style={{
          display: "flex", alignItems: "center", gap: 8, color: C.accent,
          fontSize: 11, fontWeight: 900, letterSpacing: 1.4, textTransform: "uppercase",
        }}>
          <Activity size={14} /> CEO only / home feed controls
        </div>
        <h1 style={{ margin: "12px 0 8px", fontSize: 28, letterSpacing: -0.7 }}>
          Choose how the feed remembers
        </h1>
        <p style={{ maxWidth: 760, margin: 0, color: C.muted, fontSize: 13, lineHeight: 1.6 }}>
          Select one ordering model for the unified posts-and-reels feed. Each model keeps
          every fetched item; these controls change order, not eligibility. Newer content
          remains the priority, and likes or view counts are not used to rank the feed.
        </p>
      </section>

      {error && (
        <div role="alert" style={{
          marginTop: 14, padding: 12, border: `1px solid ${C.danger}66`,
          borderRadius: 10, background: `${C.danger}12`, color: C.text,
        }}>
          {error}
          {activeModel === null && (
            <span style={{ display: "block", marginTop: 6, color: C.muted }}>
              The feed uses its safe default until this setting is available.
            </span>
          )}
        </div>
      )}

      {saved && (
        <div role="status" style={{ marginTop: 14, color: C.accent, fontSize: 13 }}>
          Feed model saved. Open feeds will refresh the selection within one minute.
        </div>
      )}

      <div style={{
        display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
        gap: 14, marginTop: 16,
      }}>
        {HOME_FEED_MODELS.map((model) => {
          const Icon = MODEL_ICONS[model.id];
          const selected = activeModel === model.id;
          const saving = savingModel === model.id;
          return (
            <article key={model.id} style={{
              display: "flex", flexDirection: "column", padding: 18,
              border: `1px solid ${selected ? `${C.accent}88` : C.border2}`,
              borderRadius: 15, background: selected ? `${C.accent}0c` : C.bg1,
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Icon size={18} color={selected ? C.accent : C.muted} />
                <h2 style={{ margin: 0, flex: 1, fontSize: 16 }}>{model.name}</h2>
                {selected && <Check size={17} color={C.accent} aria-label="Active model" />}
              </div>
              <p style={{ minHeight: 54, margin: "12px 0", color: C.muted, fontSize: 12, lineHeight: 1.5 }}>
                {model.description}
              </p>
              <div style={{
                flex: 1, padding: 11, borderRadius: 9, background: C.bg2,
                color: C.text2, fontSize: 11, lineHeight: 1.5,
              }}>
                <strong style={{ display: "block", marginBottom: 4, color: C.muted2 }}>FORMULA</strong>
                {model.formula}
              </div>
              <button
                type="button"
                disabled={loading || Boolean(savingModel) || selected}
                onClick={() => activateModel(model.id)}
                style={{
                  display: "inline-flex", justifyContent: "center", alignItems: "center",
                  gap: 7, marginTop: 14, padding: "10px 12px",
                  border: `1px solid ${selected ? C.border2 : C.accent}`,
                  borderRadius: 9, background: selected ? C.bg3 : C.accent,
                  color: selected ? C.muted : "#111", fontWeight: 800, cursor: "pointer",
                  opacity: loading || savingModel ? 0.65 : 1,
                }}
              >
                {saving ? <LoaderCircle size={15} className="home-feed-model-spinner" /> : null}
                {loading ? "Loading…" : saving ? "Saving…" : selected ? "Active model" : `Activate ${model.name}`}
              </button>
            </article>
          );
        })}
      </div>

      <p style={{ marginTop: 15, color: C.muted2, fontSize: 11, lineHeight: 1.5 }}>
        Fresh Mix is the default when no server preference is set. Older items can only be
        resurfaced after pagination has fetched them; the feed continues loading posts and reels
        independently until both sources are exhausted.
      </p>
      <style>{`@keyframes homeFeedModelSpin{to{transform:rotate(360deg)}}.home-feed-model-spinner{animation:homeFeedModelSpin .8s linear infinite}`}</style>
    </div>
  );
}

export default function HomeFeedModelsSection({ adminData }) {
  if (adminData?.role !== "ceo_owner") return null;
  return <HomeFeedModelsPanel />;
}
