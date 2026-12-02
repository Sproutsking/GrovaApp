import React, { useEffect, useState } from "react";
import { Head } from "../shared/PrototypeShared.jsx";
import { SETS } from "../data/xrdData.js";
import { supabase } from "../../../services/config/supabase";

const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);

export function Settings({ own, profileId }) {
  const [tab, setTab] = useState("Visibility");
  const [preferences, setPreferences] = useState({});
  const [loading, setLoading] = useState(true);
  const [preferencesReady, setPreferencesReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    setPreferencesReady(false);
    setPreferences({});
    if (!own || !profileId) {
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    setError("");
    supabase.from("profiles").select("preferences").eq("id", profileId).maybeSingle()
      .then(({ data, error: loadError }) => {
        if (loadError) throw loadError;
        if (!active) return;
        const saved = isObject(data?.preferences) ? data.preferences : {};
        setPreferences({
          ...saved,
          xrd_settings: isObject(saved.xrd_settings) ? saved.xrd_settings : {},
        });
        setPreferencesReady(true);
      })
      .catch((loadError) => {
        if (active) setError(loadError?.message || "XRC settings could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [own, profileId]);

  const toggleSetting = async (label) => {
    if (!own || !profileId || saving) return;
    const key = `${tab}:${label}`;
    const currentSettings = isObject(preferences.xrd_settings) ? preferences.xrd_settings : {};
    const nextPreferences = {
      ...preferences,
      xrd_settings: { ...currentSettings, [key]: currentSettings[key] === false },
    };

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { data, error: saveError } = await supabase.from("profiles")
        .update({ preferences: nextPreferences, updated_at: new Date().toISOString() })
        .eq("id", profileId)
        .select("id")
        .maybeSingle();
      if (saveError) throw saveError;
      if (!data) throw new Error("The preference update could not be confirmed.");
      setPreferences(nextPreferences);
      setNotice(`${label} preference saved.`);
    } catch (saveError) {
      setError(saveError?.message || "The preference could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Head t="XRD settings" s="Manage your saved XRD preferences." />
      <div className="settings-tabs" role="tablist" aria-label="XRD setting groups">
        {Object.keys(SETS).map((group) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab === group}
            className={tab === group ? "active" : ""}
            key={group}
            onClick={() => setTab(group)}
          >
            {group}
          </button>
        ))}
      </div>
      <div className="pn xrd-settings-card">
        {loading && <div className="sys sm" role="status">Loading saved preferences…</div>}
        {error && <div className="sys sm" role="alert">{error}</div>}
        {notice && <div className="settings-saved sm" role="status">{notice}</div>}
        {!own && <div className="sys sm" role="alert">Only the profile owner can change XRD preferences.</div>}
        {SETS[tab].map((label) => {
          const key = `${tab}:${label}`;
          const enabled = preferences.xrd_settings?.[key] !== false;
          return (
            <div className="setr" key={label}>
              <span className="fl">{label}</span>
              <span className="settings-state">{saving ? "Saving…" : enabled ? "On" : "Off"}</span>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                aria-label={label}
                className={`settings-toggle ${enabled ? "on" : ""}`}
                disabled={!own || loading || !preferencesReady || saving}
                onClick={() => toggleSetting(label)}
              >
                <span />
              </button>
            </div>
          );
        })}
        <div className="sys sm" style={{ marginTop: 14 }}>
          These preferences are saved to your profile. Only settings connected to an active XRC feature affect its behavior; record visibility remains the access control, and no preference can expose a private record.
        </div>
      </div>
      <style>{`
        .settings-tabs{display:flex;gap:6px;overflow-x:auto;margin:0 0 12px;padding:2px 0 7px;scrollbar-width:thin}
        .settings-tabs button{flex:none;padding:7px 12px;border:1px solid #2a2d2a;border-radius:999px;background:#050505;color:#9ba394;font-family:inherit;font-size:12px;font-weight:600;cursor:pointer}
        .settings-tabs button.active{border-color:rgba(163,230,53,.42);background:rgba(163,230,53,.09);color:var(--ac)}
        .xrd-settings-card{background:#050605}
        .settings-state{min-width:42px;color:var(--mu);font-size:11px;text-align:right}
        .settings-toggle{position:relative;flex:none;width:52px;height:28px;padding:0;border:1px solid #3a3e3a;border-radius:999px;background:#171917;transition:background .2s,border-color .2s}
        .settings-toggle>span{position:absolute;top:2px;left:2px;width:22px;height:22px;border-radius:50%;background:#c9cec5;transition:transform .2s,background .2s}
        .settings-toggle.on{border-color:#84cc16;background:linear-gradient(135deg,#84cc16,#65a30d)}
        .settings-toggle.on>span{transform:translateX(24px);background:#fff}
        .settings-toggle:focus-visible{outline:2px solid #c8f564;outline-offset:3px}
        .settings-toggle:disabled{cursor:wait;opacity:.65}
        .settings-saved{margin:8px 0;color:#a3e635}
        @media(max-width:600px){.setr{gap:8px;padding:12px 4px}.settings-state{min-width:32px}}
      `}</style>
    </>
  );
}
