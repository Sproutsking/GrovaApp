import React, { useCallback, useEffect, useMemo, useState } from "react";
import VerificationDashboardPage from "./VerificationDashboardPage";
import { buildPublicProfileDashboard } from "../../services/evidence/publicProfileDashboardModel";
import xrdLiveDataService from "../xrd/data/xrdLiveData";
import xrdRecordService from "../../services/evidence/xrdRecordService";
import evidenceService from "../../services/evidence/evidenceService";
import { saveOwnerXrdLink } from "../../services/evidence/xrdPublicLinksService";

const XRDProfileDashboard = ({
  profile,
  targetId,
  dashboard: providedDashboard,
  verificationItems = [],
  publicSnapshot,
  publicLinks = [],
  isOwner = false,
  forcePublicView = false,
  ...pageProps
}) => {
  const profileId = targetId || profile?.id;
  const [liveData, setLiveData] = useState(null);
  const [liveLoading, setLiveLoading] = useState(isOwner && !forcePublicView);
  const [liveError, setLiveError] = useState("");
  const [liveRevision, setLiveRevision] = useState(0);

  useEffect(() => {
    if (!isOwner || forcePublicView || !profileId) return undefined;
    let active = true;
    setLiveData(null);
    setLiveLoading(true);
    setLiveError("");
    xrdLiveDataService.load(profileId, { isOwner: true })
      .then((result) => {
        if (!active) return;
        setLiveData(result);
        setLiveError(result.errors?.join("; ") || "");
      })
      .catch((error) => {
        if (!active) return;
        setLiveError(error?.message || "XRD records could not be loaded.");
      })
      .finally(() => {
        if (active) setLiveLoading(false);
      });
    return () => { active = false; };
  }, [isOwner, forcePublicView, profileId, liveRevision]);

  const dashboard = useMemo(() => {
    const generated = providedDashboard || buildPublicProfileDashboard(profile, verificationItems, {
      isOwner: isOwner && !forcePublicView,
    });
    const links = publicLinks.length ? publicLinks : Array.isArray(publicSnapshot?.links) ? publicSnapshot.links : [];
    if (!links.length) return generated;

    const sectionIds = { social: "socials", portfolio: "portfolio", report: "reports" };
    return {
      ...generated,
      sections: generated.sections.map((section) => ({
        ...section,
        items: [
          ...section.items,
          ...links
            .filter((link) => sectionIds[link.category] === section.id && link.visibility === "public")
            .map((link) => ({
              id: link.id,
              title: link.label,
              provider: link.category,
              evidence_type: link.category,
              summary: link.url,
              url: link.url,
              verified: false,
              proofLabel: "Public link",
            })),
        ],
      })),
    };
  }, [providedDashboard, profile, verificationItems, isOwner, forcePublicView, publicLinks, publicSnapshot?.links]);

  const visibilityItems = useMemo(() => {
    if (!liveData) return [];
    return [
      ...(liveData.ownerClaims || []).filter((claim) => claim.lifecycle_status === "published").map((claim) => ({
        key: `record:${claim.id}`,
        kind: "record",
        id: claim.id,
        title: claim.title,
        category: claim.record_type,
        isPublic: String(claim.visibility || "private").toLowerCase() === "public",
      })),
      ...(liveData.evidenceChoices || []).map((item) => ({
        key: `evidence:${item.id}`,
        kind: "evidence",
        id: item.id,
        item,
        title: item.title || item.evidence_type || "Evidence",
        category: `${item.provider || "Evidence"}${item.verified ? "" : " · unverified"}`,
        disabled: item.verified !== true,
        isPublic: String(item.metadata?.visibility || (item.verified ? "PUBLIC" : "PRIVATE")).toUpperCase() === "PUBLIC",
      })),
      ...(liveData.identityBindings || [])
        .filter((binding) => binding.status !== "revoked" && !binding.revoked_at)
        .map((binding) => ({
          key: `identity:${binding.id}`,
          kind: "identity",
          id: binding.id,
          title: binding.display_name || binding.external_subject_id || binding.provider || "Connected identity",
          category: "Identity",
          isPublic: String(binding.visibility || "private").toLowerCase() === "public",
        })),
      ...(liveData.ownerLinks || []).map((link) => ({
        key: `link:${link.id}`,
        kind: "link",
        id: link.id,
        link,
        title: link.label,
        category: link.category,
        isPublic: String(link.visibility || "private").toLowerCase() === "public",
      })),
    ];
  }, [liveData]);

  const updateVisibility = useCallback(async (item, isPublic) => {
    if (!isOwner || !profileId) throw new Error("Only the profile owner can manage public XRD content.");
    const visibility = isPublic ? "public" : "private";
    if (item.kind === "record") {
      await xrdRecordService.updateClaimVisibility({
        profileId,
        actorId: profileId,
        recordId: item.id,
        visibility,
      });
    } else if (item.kind === "evidence") {
      await evidenceService.updateEvidenceVisibility(item.item, isPublic ? "PUBLIC" : "PRIVATE");
    } else if (item.kind === "identity") {
      await xrdRecordService.updateIdentityBindingVisibility({
        profileId,
        actorId: profileId,
        bindingId: item.id,
        visibility,
      });
    } else if (item.kind === "link") {
      await saveOwnerXrdLink(profileId, { ...item.link, visibility }, item.id);
    }
    setLiveRevision((revision) => revision + 1);
  }, [isOwner, profileId]);

  const engagement = liveData ? {
    internal: liveData.internalEngagement || [],
    external: liveData.externalEngagement || [],
    error: liveError,
    sources: liveData.sources || [],
  } : null;

  return (
    <VerificationDashboardPage
      profile={profile}
      dashboard={dashboard}
      verificationItems={verificationItems}
      isOwner={isOwner && !forcePublicView}
      engagement={engagement}
      visibilityItems={visibilityItems}
      visibilityLoading={liveLoading}
      visibilityError={liveError}
      onVisibilityChange={updateVisibility}
      {...pageProps}
    />
  );
};

export default XRDProfileDashboard;
