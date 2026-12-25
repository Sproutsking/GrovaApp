import React, { useCallback, useEffect, useState } from "react";
import { Flag, RefreshCw } from "lucide-react";
import { supabase } from "../../../services/config/supabase";
import { C } from "../AdminUI.jsx";

export default function AdCampaignReportsSection({ adminData }) {
  const [reports, setReports] = useState([]);
  const [notes, setNotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canReview = ["ceo_owner", "super_admin"].includes(adminData?.role);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data, error: loadError } = await supabase.rpc("list_open_ad_campaign_reports");
      if (loadError) throw loadError;
      setReports(data || []);
    } catch (loadError) {
      setError(loadError?.message || "Ad reports could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (canReview) load(); }, [canReview, load]);

  const resolve = async (report, status) => {
    setBusyId(report.report_id);
    setError("");
    setNotice("");
    try {
      const { error: resolveError } = await supabase.rpc("resolve_ad_campaign_report", {
        p_report_id: report.report_id,
        p_status: status,
        p_review_note: notes[report.report_id] || null,
      });
      if (resolveError) throw resolveError;
      setNotice(`Report ${status}.`);
      await load();
    } catch (resolveError) {
      setError(resolveError?.message || "The report could not be updated.");
    } finally {
      setBusyId(null);
    }
  };

  if (!canReview) return null;

  return <div>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 22 }}>
      <div>
        <h1 style={{ fontSize: 27, fontWeight: 800, color: C.text, margin: 0 }}>Ad campaign reports</h1>
        <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.6 }}>Review viewer reports. Resolving a report records the reviewer, time, and decision note.</p>
      </div>
      <button type="button" onClick={load} disabled={loading} aria-label="Refresh ad reports" style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "9px 12px", border: `1px solid ${C.border2}`, borderRadius: 8, background: C.bg3, color: C.text, cursor: "pointer" }}>
        <RefreshCw size={14} /> Refresh
      </button>
    </div>
    {error && <div role="alert" style={{ marginBottom: 12, color: C.danger }}>{error}</div>}
    {notice && <div role="status" style={{ marginBottom: 12, color: C.success }}>{notice}</div>}
    {loading ? <p style={{ color: C.muted }}>Loading reports…</p>
      : reports.length === 0 ? <div style={{ padding: 22, border: `1px dashed ${C.border2}`, borderRadius: 10, color: C.muted }}>No pending ad reports.</div>
        : <div style={{ display: "grid", gap: 12 }}>{reports.map((report) => (
          <article key={report.report_id} style={{ padding: 16, border: `1px solid ${C.border2}`, borderRadius: 12, background: C.bg2 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, color: C.text, fontWeight: 800 }}><Flag size={15} color={C.warn} />{report.campaign_name}</div>
            <p style={{ color: C.muted, fontSize: 12 }}>Advertiser: {report.advertiser_name} · Reported {new Date(report.created_at).toLocaleString()}</p>
            <p style={{ padding: 12, borderRadius: 8, background: C.bg3, color: C.text2, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{report.reason}</p>
            <label style={{ display: "grid", gap: 6, color: C.muted, fontSize: 12 }}>Internal review note
              <textarea value={notes[report.report_id] || ""} maxLength={500} onChange={(event) => setNotes((current) => ({ ...current, [report.report_id]: event.target.value }))} style={{ minHeight: 60, resize: "vertical", padding: 9, border: `1px solid ${C.border2}`, borderRadius: 8, background: C.bg, color: C.text }} />
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 10 }}>
              <button type="button" disabled={busyId === report.report_id} onClick={() => resolve(report, "dismissed")} style={{ padding: "8px 12px", border: `1px solid ${C.border2}`, borderRadius: 8, background: C.bg3, color: C.text, cursor: "pointer" }}>Dismiss</button>
              <button type="button" disabled={busyId === report.report_id} onClick={() => resolve(report, "resolved")} style={{ padding: "8px 12px", border: 0, borderRadius: 8, background: C.accent, color: C.bg, fontWeight: 800, cursor: "pointer" }}>{busyId === report.report_id ? "Saving…" : "Resolve"}</button>
            </div>
          </article>
        ))}</div>}
  </div>;
}
