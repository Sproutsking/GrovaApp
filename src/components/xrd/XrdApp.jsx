import React from "react";
import { useEffect, useState } from "react";
import { NAV, OWNER_ONLY, NAVG } from "./data/xrdData.js";
import xrdLiveDataService from "./data/xrdLiveData.js";
import { Overview } from "./sections/Overview.jsx";
import { Identity } from "./sections/Identity.jsx";
import { Records, Kind, ShareSheet } from "./sections/Records.jsx";
import { Evidence } from "./sections/Evidence.jsx";
import { Graph } from "./sections/Graph.jsx";
import { Chains } from "./sections/Chains.jsx";
import { Remarks } from "./sections/Remarks.jsx";
import { Verification } from "./sections/Verification.jsx";
import { Sources } from "./sections/Sources.jsx";
import { GraduationCap, Award, ArrowLeft, Layers, ScrollText, Network, Sparkles, MoreHorizontal, X } from "lucide-react";
import { Activity } from "./sections/Activity.jsx";
import { Permissions } from "./sections/Permissions.jsx";
import { Audit } from "./sections/Audit.jsx";
import { Oracle } from "./sections/Oracle.jsx";
import { Settings } from "./sections/Settings.jsx";
import { Portfolio } from "./sections/Portfolio.jsx";
import { Engagement } from "./sections/Engagement.jsx";
import xrdRecordService from "../../services/evidence/xrdRecordService";
import { deleteOwnerXrdLink, saveOwnerXrdLink } from "../../services/evidence/xrdPublicLinksService";

export function XrdApp({ profile, publicSnapshot, notice = "", xrdRecordId, isOwner, mode, setMode, init, close }) {
  const [cur, setCur] = useState({ s: init, i: xrdRecordId || null });
  const [hist, setHist] = useState([]);
  const [recs, setRecs] = useState([]);
  const [identities, setIdentities] = useState([]);
  const [sources, setSources] = useState([]);
  const [liveEvidence, setLiveEvidence] = useState([]);
  const [evidenceChoices, setEvidenceChoices] = useState([]);
  const [portfolioLinks, setPortfolioLinks] = useState([]);
  const [identityDetails, setIdentityDetails] = useState({});
  const [publicLinks, setPublicLinks] = useState([]);
  const [liveAuditEvents, setLiveAuditEvents] = useState([]);
  const [internalEngagement, setInternalEngagement] = useState([]);
  const [externalEngagement, setExternalEngagement] = useState([]);
  const [liveLoading, setLiveLoading] = useState(true);
  const [liveError, setLiveError] = useState("");
  const [liveNotice, setLiveNotice] = useState("");
  const [liveRevision, setLiveRevision] = useState(0);
  const rms = [];
  const [orLog, setOrLog] = useState([]);
  const [more, setMore] = useState(false);
  const [share, setShare] = useState(null);
  useEffect(() => {
    let active = true;
    setRecs([]);
    setIdentities([]);
    setSources([]);
    setLiveEvidence([]);
    setEvidenceChoices([]);
    setPortfolioLinks([]);
    setIdentityDetails({});
    setPublicLinks([]);
    setLiveAuditEvents([]);
    setInternalEngagement([]);
    setExternalEngagement([]);
    setLiveLoading(true);
    setLiveError("");
    xrdLiveDataService.load(profile?.id, { isOwner, publicSnapshot })
      .then(({ records: liveRecords, evidence, evidenceChoices: choices, portfolioLinks: links, identityDetails: details, publicLinks: sharedLinks, auditEvents, identities: liveIdentities, sources: liveSources, internalEngagement: internalEvents, externalEngagement: externalEvents, errors }) => {
        if (!active) return;
        setRecs(liveRecords);
        setIdentities(liveIdentities);
        setSources(liveSources);
        setLiveEvidence(evidence);
        setEvidenceChoices(choices);
        setPortfolioLinks(links);
        setIdentityDetails(details);
        setPublicLinks(sharedLinks);
        setLiveAuditEvents(auditEvents);
        setInternalEngagement(internalEvents);
        setExternalEngagement(externalEvents);
        setLiveError(errors.join("; "));
      })
      .catch((error) => {
        if (!active) return;
        console.error("[XRC] Could not load live Education and Portfolio records:", error);
        setLiveError(error?.message || "Education and Portfolio records could not be loaded.");
      })
      .finally(() => {
        if (active) setLiveLoading(false);
      });
    return () => { active = false; };
  }, [isOwner, profile?.id, publicSnapshot, liveRevision]);
  const sec = cur.s, sel = cur.i, own = mode === "owner";
  const vis = own ? recs : recs.filter((r) => r.v === "PUBLIC");
  const hid = recs.length - vis.length;
  const vr = rms.filter((m) => vis.some((r) => r.id === m.rec));
  const ev = liveEvidence.filter((e) => (
      vis.some((r) => r.id === e.rec)
      && (own || (e.acc === "PUBLIC" && e.verified))
    ));
  const createLiveClaim = async ({ recordType, educationLevel, title, claimText, structuredClaim, visibility, evidenceId, relation }) => {
    if (!isOwner || !profile?.id) throw new Error("Only the profile owner can create a record.");
    if (!["education", "project"].includes(recordType)) throw new Error("Only Education and Project records can be created here.");
    setLiveNotice("");
    try {
      const saved = await xrdRecordService.createClaim({
        profileId: profile.id,
        actorId: profile.id,
        recordType,
        educationLevel,
        title,
        claimText,
        structuredClaim,
        visibility,
      });
      if (evidenceId) {
        try {
          await xrdRecordService.linkEvidence({
            profileId: profile.id,
            actorId: profile.id,
            recordId: saved.id,
            evidenceId,
            relation,
          });
        } catch (error) {
          setLiveNotice(`Record saved, but its evidence could not be linked: ${error.message}`);
          return;
        }
      }
      setLiveNotice("Record saved as self-authored. Linked evidence does not independently verify the claim.");
    } finally {
      setLiveRevision((revision) => revision + 1);
    }
  };
  const changeLiveVisibility = async (record, visibility) => {
    if (!isOwner || !record?.live) throw new Error("Only the profile owner can change a live record's visibility.");
    setLiveNotice("");
    try {
      await xrdRecordService.updateClaimVisibility({
        profileId: profile.id,
        actorId: profile.id,
        recordId: record.id,
        visibility,
      });
      setLiveNotice("Record visibility updated.");
    } finally {
      setLiveRevision((revision) => revision + 1);
    }
  };
  const changeLiveEducationLevel = async (record, educationLevel) => {
    if (!isOwner || !record?.live || !profile?.id) throw new Error("Only the profile owner can categorize a live Education record.");
    setLiveNotice("");
    try {
      await xrdRecordService.setClaimEducationLevel({
        profileId: profile.id,
        actorId: profile.id,
        recordId: record.id,
        educationLevel,
      });
      setLiveNotice("Education category saved.");
    } finally {
      setLiveRevision((revision) => revision + 1);
    }
  };
  const savePortfolioLink = async (input, linkId) => {
    if (!isOwner || !profile?.id) throw new Error("Only the profile owner can manage portfolio links.");
    setLiveNotice("");
    try {
      await saveOwnerXrdLink(profile.id, input, linkId);
      setLiveNotice("Portfolio link saved.");
    } finally {
      setLiveRevision((revision) => revision + 1);
    }
  };
  const removePortfolioLink = async (linkId) => {
    if (!isOwner || !profile?.id) throw new Error("Only the profile owner can manage portfolio links.");
    setLiveNotice("");
    try {
      await deleteOwnerXrdLink(profile.id, linkId);
      setLiveNotice("Portfolio link removed.");
    } finally {
      setLiveRevision((revision) => revision + 1);
    }
  };
  const refreshAfterInstitutionRequest = () => setLiveRevision((revision) => revision + 1);
  const go = (s, id = null) => { if (s === sec && id === sel) return; setHist((h) => [...h, cur]); setCur({ s, i: id }); setMore(false); window.scrollTo(0, 0); };
  const back = () => { if (!hist.length) return close(); setCur(hist[hist.length - 1]); setHist(hist.slice(0, -1)); window.scrollTo(0, 0); };
  const subjectName = profile?.fullName || profile?.full_name || profile?.name || "Profile owner";
  const profileHandle = profile?.username || profile?.handle || null;
  const c = { own, vis, hid, vr, ev, recs, rms, ids: identities, sources, identityDetails, publicLinks, subjectName, profileHandle, profileId: profile?.id || null, orLog, setOrLog, mode, setMode: isOwner ? setMode : undefined, sel, go, back, setShare, liveLoading, liveError, identityError: liveError, liveNotice, evidenceChoices, portfolioLinks, liveAuditEvents, internalEngagement, externalEngagement, onCreateClaim: createLiveClaim, onVisibilityChange: changeLiveVisibility, onEducationLevelChange: changeLiveEducationLevel, onInstitutionRequestCreated: refreshAfterInstitutionRequest, onSavePortfolioLink: savePortfolioLink, onDeletePortfolioLink: removePortfolioLink };
  const items = NAV.filter(([n]) => own || !OWNER_ONLY.includes(n));
  const S = { Overview, Identity, Records, Evidence, Graph, Chains, Remarks, Verification, Sources, Projects: Portfolio, Credentials: Kind("Credentials", "Credentials", GraduationCap), Achievements: Kind("Achievements", "Achievements", Award), Activity, Engagement, Permissions, Audit, "XRC Oracle": Oracle, Settings }[sec] || Overview;
  const MAIN = ["Overview", "Records", "Graph", "XRC Oracle"];
  return (
    <div className="xs-shell">
      <aside className="nav">
        <button onClick={close} style={{ marginBottom: 14 }}><ArrowLeft size={15} />Back to profile</button>
        <div className="row" style={{ padding: "0 8px 16px" }}><div className="av" style={{ width: 38, height: 38, borderRadius: 11, background: "var(--ac)", fontSize: 12 }}>XRD</div><div><div className="b">Xeevia Record</div><div className="xs mu">{subjectName}</div></div></div>
        <nav aria-label="XRD sections">{NAVG.map(([g, ns]) => { const row = items.filter(([n]) => ns.includes(n)); return row.length ? <div key={g}><div className="nav-g mono">{g}</div>{row.map(([n, I]) => <button key={n} className={sec === n ? "on" : ""} onClick={() => go(n)}><I size={16} />{n}</button>)}</div> : null; })}</nav>
      </aside>
      <div>
        <header className="top">
          <button className="ib" onClick={back} aria-label="Back"><ArrowLeft size={16} /></button>
          <div className="fl tr mu sm">{profileHandle ? <>xeevia.app/{profileHandle}/</> : null}<b style={{ color: "var(--tx)" }}>xrd</b>{sec !== "Overview" && <span> / {sec.toLowerCase()}</span>}</div>
          {isOwner && <div className="seg">{[["owner", "Owner"], ["public", "Public view"]].map(([m, l]) => <button key={m} className={mode === m ? "on" : ""} onClick={() => { setMode(m); if (m === "public" && OWNER_ONLY.includes(sec)) go("Overview"); }}>{l}</button>)}</div>}
        </header>
        <div className="main">
          {notice && <div className="sys sm" role="alert">{notice}</div>}
          {liveLoading && <div className="sys sm" role="status">Loading live XRD data…</div>}
          {liveError && <div className="sys sm" role="alert">Some live XRD data could not be loaded: {liveError}</div>}
          <S {...c} />
        </div>
      </div>
      <nav className="mnav" aria-label="XRD mobile sections">{[["Overview", Layers], ["Records", ScrollText], ["Graph", Network], ["XRC Oracle", Sparkles]].map(([n, I]) => <button key={n} className={sec === n ? "on" : ""} onClick={() => go(n)}><I size={19} />{n === "XRC Oracle" ? "Oracle" : n}</button>)}
        <button className={more || !MAIN.includes(sec) ? "on" : ""} onClick={() => setMore(true)}><MoreHorizontal size={19} />More</button></nav>
      {more && <><div className="sh-bd" onClick={() => setMore(false)} /><div className="sheet" role="dialog" aria-label="More sections"><div className="grab" /><div className="hrow"><h3 className="fl" style={{ fontSize: 17 }}>More</h3><button className="ib" onClick={() => setMore(false)}><X size={16} /></button></div>
        <div className="sg">{items.filter(([n]) => !MAIN.includes(n)).map(([n, I]) => <button key={n} className={`si ${sec === n ? "on" : ""}`} onClick={() => go(n)}><I size={22} />{n === "XRC Oracle" ? "Oracle" : n}</button>)}<button className="si" onClick={close}><ArrowLeft size={22} />Profile</button></div></div></>}
      {share && <ShareSheet r={share} profileHandle={profileHandle} profileId={profile?.id} onClose={() => setShare(null)} />}
    </div>
  );
}
