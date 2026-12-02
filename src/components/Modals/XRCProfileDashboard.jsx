import React from "react";
import ReactDOM from "react-dom";
import { useEffect, useState } from "react";
import XrdPrototypeApp from "../xrd/App";
import { NAVG } from "../xrd/data/xrdData";
import { getPublicXrdShare } from "../../services/evidence/xrdPublicShareService";

export const XRC_NAV_GROUPS = NAVG;
const XRC_SECTIONS = new Set(NAVG.flatMap(([, sections]) => sections));
export const resolveXrcInitialSection = (section = "Overview") => (
  XRC_SECTIONS.has(section) ? section : "Overview"
);

export const XRCProfileDashboard = ({
  profile,
  currentUser,
  targetId,
  publicSnapshot,
  initialSection = "Overview",
  xrdRecordId = null,
  presentation = "modal",
  onClose,
  ...props
}) => {
  const viewerId = currentUser?.id || currentUser?.uid || currentUser?.userId;
  const isOwner = Boolean(viewerId && targetId && String(viewerId) === String(targetId));
  const resolvedSection = resolveXrcInitialSection(initialSection);
  const section = xrdRecordId && resolvedSection === "Overview" ? "Records" : resolvedSection;
  const [loadedShare, setLoadedShare] = useState(null);
  const [shareError, setShareError] = useState("");
  const [shareLoading, setShareLoading] = useState(false);

  useEffect(() => {
    if (isOwner || publicSnapshot) {
      setLoadedShare(null);
      setShareError("");
      setShareLoading(false);
      return undefined;
    }

    let active = true;
    if (!profile?.username) {
      setShareError("A public XRC profile is not available for this account.");
      setShareLoading(false);
      return undefined;
    }

    setLoadedShare(null);
    setShareError("");
    setShareLoading(true);
    getPublicXrdShare(profile.username)
      .then((share) => {
        if (!share) throw new Error("This profile does not have a public XRC view available.");
        if (String(share.profile.id) !== String(targetId)) {
          throw new Error("The public XRC data does not match this profile.");
        }
        if (active) setLoadedShare(share);
      })
      .catch((error) => {
        if (active) setShareError(error?.message || "The public XRC profile could not be loaded.");
      })
      .finally(() => {
        if (active) setShareLoading(false);
      });

    return () => { active = false; };
  }, [isOwner, profile?.username, publicSnapshot, targetId]);

  useEffect(() => {
    if (presentation === "page") return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [presentation]);

  const effectivePublicSnapshot = publicSnapshot || loadedShare;
  if (!isOwner && !effectivePublicSnapshot) {
    return (
      <div
        role={shareError ? "alert" : "status"}
        aria-live="polite"
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 100050,
          display: "grid",
          placeContent: "center",
          justifyItems: "center",
          gap: 12,
          padding: 24,
          background: "#000",
          color: "#e8eee4",
          textAlign: "center",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
        }}
      >
        <strong>{shareError ? "Public XRC unavailable" : "Loading public XRC…"}</strong>
        {shareError && <span style={{ maxWidth: 420, color: "#a6aea1" }}>{shareError}</span>}
        {!shareLoading && shareError && <button type="button" onClick={onClose}>Back to profile</button>}
      </div>
    );
  }

  const workspace = (
    <XrdPrototypeApp
      {...props}
      profile={profile}
      publicSnapshot={effectivePublicSnapshot}
      xrdRecordId={xrdRecordId}
      isOwner={isOwner}
      initialSection={section}
      initialView="xrd"
      onClose={onClose}
    />
  );

  if (presentation === "page") return workspace;

  return ReactDOM.createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="XRC workspace"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100050,
        overflow: "auto",
        background: "#000",
        isolation: "isolate",
      }}
    >
      {workspace}
    </div>,
    document.body,
  );
};

export default XRCProfileDashboard;
