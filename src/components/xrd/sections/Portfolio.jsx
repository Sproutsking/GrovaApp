import React, { useState } from "react";
import { FolderGit2, Link2, Plus, X } from "lucide-react";
import { Head, VC } from "../shared/PrototypeShared.jsx";
import { RecRow } from "./Overview.jsx";

const safePortfolioUrl = (value) => {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
};

export function Portfolio({ own, vis, portfolioLinks = [], go, liveLoading = false, liveError = "", liveNotice = "", onSavePortfolioLink, onDeletePortfolioLink }) {
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState({ label: "", url: "", visibility: "private" });
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const records = vis.filter((record) => record.k === "Projects");
  const links = portfolioLinks
    .map((link) => ({ ...link, safeUrl: safePortfolioUrl(link.url) }))
    .filter((link) => link.safeUrl && (own || String(link.visibility).toLowerCase() === "public"));

  const openNew = () => {
    setEditingId(null);
    setDraft({ label: "", url: "", visibility: "private" });
    setError("");
    setFormOpen(true);
  };
  const edit = (link) => {
    setEditingId(link.id);
    setDraft({ label: link.label, url: link.url, visibility: String(link.visibility).toLowerCase() });
    setError("");
    setFormOpen(true);
  };
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSavePortfolioLink({ category: "portfolio", ...draft }, editingId);
      setFormOpen(false);
      setEditingId(null);
      setDraft({ label: "", url: "", visibility: "private" });
    } catch (saveError) {
      setError(saveError?.message || "The portfolio link could not be saved.");
    } finally {
      setBusy(false);
    }
  };
  const remove = async (link) => {
    if (!window.confirm(`Remove "${link.label}" from your portfolio?`)) return;
    setBusy(true);
    setError("");
    try {
      await onDeletePortfolioLink(link.id);
    } catch (deleteError) {
      setError(deleteError?.message || "The portfolio link could not be removed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Head t="Projects" s="Project records, linked evidence, and portfolio links."
        right={own && onSavePortfolioLink && <button className="btn p s" onClick={openNew}><Plus size={12} />Add link</button>} />
      {liveNotice && <div className="sys sm" role="status">{liveNotice}</div>}
      {error && <div className="sys sm" role="alert">{error}</div>}
      {formOpen && <form className="pn col" onSubmit={save} aria-label="Portfolio link form">
        <h3 style={{ margin: 0 }}>{editingId ? "Edit portfolio link" : "Add portfolio link"}</h3>
        <label className="col xs mu">Label<input className="in" required maxLength={80} value={draft.label} onChange={(event) => setDraft((current) => ({ ...current, label: event.target.value }))} /></label>
        <label className="col xs mu">URL<input className="in" type="url" required maxLength={2048} value={draft.url} onChange={(event) => setDraft((current) => ({ ...current, url: event.target.value }))} /></label>
        <label className="col xs mu">Visibility<select className="in" value={draft.visibility} onChange={(event) => setDraft((current) => ({ ...current, visibility: event.target.value }))}><option value="private">Private</option><option value="public">Public</option></select></label>
        <div className="row" style={{ justifyContent: "flex-end" }}><button type="button" className="btn s" disabled={busy} onClick={() => setFormOpen(false)}><X size={12} />Cancel</button><button type="submit" className="btn p s" disabled={busy}>{busy ? "Saving…" : editingId ? "Save link" : "Add link"}</button></div>
      </form>}
      <div className="col">
        {records.map((record) => (
          <RecRow key={record.id} r={record} own={own} onClick={() => go("Records", record.id)} />
        ))}
        {links.map((link) => (
          <div className="row" key={link.id}>
            <a className="rec rr fl" style={{ width: "auto" }} href={link.safeUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open portfolio link: ${link.label}`}>
              <div className="ico"><FolderGit2 size={18} /></div>
              <div className="fl">
                <div className="b tr">{link.label}</div>
                <div className="xs mu tr"><Link2 size={11} /> {link.safeUrl}</div>
              </div>
              <span className="rr-c"><span className={`chip ${VC(String(link.visibility).toUpperCase())}`}>{String(link.visibility).toUpperCase()}</span></span>
            </a>
            {own && <span className="row"><button className="btn s" type="button" disabled={busy} onClick={() => edit(link)}>Edit</button><button className="btn s" type="button" disabled={busy} onClick={() => remove(link)}>Remove</button></span>}
          </div>
        ))}
        {!liveLoading && !liveError && !records.length && !links.length && <div className="pn mu">Nothing to show here yet.</div>}
      </div>
    </>
  );
}
