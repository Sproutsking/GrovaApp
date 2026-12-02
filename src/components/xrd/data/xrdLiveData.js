import { Briefcase, FolderGit2, GitBranch, GraduationCap, Link2, Users } from "lucide-react";
import xrdRecordService from "../../../services/evidence/xrdRecordService";
import evidenceService from "../../../services/evidence/evidenceService";
import connectionsService from "../../../services/identity/connectionsService";
import { listOwnerXrdLinks } from "../../../services/evidence/xrdPublicLinksService";
import { educationLevelLabel } from "../../../services/evidence/xrdEducationLevels";
import { projectPublicXrdLink } from "../../../services/evidence/xrdPublicLinkModel";
import xrcService from "../../../services/xrc";

const LIVE_RECORD_TYPES = new Set(["education", "project"]);
const INTERNAL_ENGAGEMENT_LABELS = {
  post_liked: "A post was liked",
  post_unliked: "A post like was removed",
  reel_liked: "A reel was liked",
  reel_unliked: "A reel like was removed",
  story_liked: "A story was liked",
  story_unliked: "A story like was removed",
  comment_liked: "A comment was liked",
  comment_unliked: "A comment like was removed",
  comment_added: "A comment was added",
  comment_edited: "A comment was edited",
  comment_deleted: "A comment was deleted",
  comment_restored: "A comment was restored",
  reply_added: "A reply was added",
  reply_deleted: "A reply was deleted",
  content_shared: "Content was shared",
  content_unshared: "A content share was removed",
  follow_added: "A follow was added",
  follow_removed: "A follow was removed",
  story_unlocked: "A story was unlocked",
  post_view_count_changed: "Post view activity was recorded",
  reel_view_count_changed: "Reel view activity was recorded",
  story_view_count_changed: "Story view activity was recorded",
};
const EXTERNAL_ENGAGEMENT_TYPES = new Set([
  "comment", "reply", "like", "reaction", "share", "repost", "mention",
]);
const ALLOWED_VISIBILITY = new Set(["PUBLIC", "CONNECTIONS ONLY", "VERIFIERS ONLY", "PRIVATE", "CUSTOM"]);
const PUBLIC_IDENTITY_FIELDS = new Set(["headline", "bio", "location", "pronouns", "website", "note", "availability"]);

const displayDate = (value) => {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

const safeHttpsUrl = (value) => {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
};

export const mapXrcEngagementRecord = (record, profileId) => {
  const payload = record?.payload && typeof record.payload === "object" ? record.payload : {};
  const event = String(record?.event || payload.event || "").toLowerCase();
  if (record?.stream_type !== "XERC" || !INTERNAL_ENGAGEMENT_LABELS[event]) return null;

  const isActor = record.actor_id === profileId;
  const subjectIds = Array.isArray(record.subject_ids)
    ? record.subject_ids
    : Array.isArray(payload.subject_ids) ? payload.subject_ids : [];
  const subjectId = record.subject_id || payload.subject_id;
  const isSubject = subjectId === profileId || subjectIds.includes(profileId);
  if (!isActor && !isSubject) return null;

  const timestamp = record.timestamp || record.created_at || null;
  const isFollowEvent = event === "follow_added" || event === "follow_removed";
  return {
    id: record.record_id,
    event,
    label: INTERNAL_ENGAGEMENT_LABELS[event],
    direction: isActor ? "By you" : isFollowEvent ? "On your account" : "On your content",
    date: displayDate(timestamp),
    timestamp: timestamp ? new Date(timestamp).getTime() : 0,
  };
};

export const mapExternalEngagementEvidence = (item) => {
  if (!item?.id) return null;
  const metadata = item.metadata && typeof item.metadata === "object" ? item.metadata : {};
  const kind = [item.evidence_type, item.type, metadata.kind].filter(Boolean).join(" ").toLowerCase();
  const interaction = [...EXTERNAL_ENGAGEMENT_TYPES].find((type) => kind.includes(type));
  if (!interaction) return null;

  const date = item.created_at || item.createdAt || null;
  return {
    id: item.id,
    provider: providerName(item.provider || item.source),
    interaction,
    title: item.title || `${interaction[0].toUpperCase()}${interaction.slice(1)}`,
    text: item.summary || item.description || "",
    date: displayDate(date),
    timestamp: date ? new Date(date).getTime() : 0,
    postUrl: safeHttpsUrl(item.url || metadata.post_url || metadata.postUrl),
  };
};

const visibilityLabel = (value) => {
  const normalized = String(value || "").trim().toUpperCase();
  return ALLOWED_VISIBILITY.has(normalized) ? normalized : "PRIVATE";
};

const publicEvidence = (item) => item?.verified === true
  && visibilityLabel(item.metadata?.visibility || "PUBLIC") === "PUBLIC";

const providerName = (provider) => ({
  github: "GitHub",
  linkedin: "LinkedIn",
  linkedin_oidc: "LinkedIn",
  x: "X",
  twitter: "X",
  facebook: "Facebook",
  instagram: "Instagram",
  youtube: "YouTube",
  google: "Google",
  apple: "Apple",
  discord: "Discord",
  twitch: "Twitch",
  spotify: "Spotify",
  gitlab: "GitLab",
  bitbucket: "Bitbucket",
  notion: "Notion",
  figma: "Figma",
}[String(provider || "").toLowerCase()] || String(provider || "External account"));

const providerGroup = (provider) => {
  const key = String(provider || "").toLowerCase();
  if (["github", "gitlab", "bitbucket"].includes(key)) return "Developer Identities";
  if (["linkedin", "linkedin_oidc"].includes(key)) return "Professional Identities";
  if (["x", "twitter", "facebook", "instagram", "youtube", "twitch", "tiktok"].includes(key)) return "Social Identities";
  return "Connected Accounts";
};

const providerIcon = (provider) => ({
  github: GitBranch,
  gitlab: GitBranch,
  bitbucket: GitBranch,
  linkedin: Briefcase,
  linkedin_oidc: Briefcase,
  x: Users,
  twitter: Users,
  facebook: Users,
  instagram: Users,
  youtube: Users,
}[String(provider || "").toLowerCase()] || Link2);

const connectionMethod = (method) => ({
  oauth_popup: "OAuth connection",
  profile_link: "Profile link supplied by owner",
  supabase_identity: "Sign-in provider identity",
}[String(method || "").toLowerCase()] || method || "Connection method unavailable");

const connectionState = (connection, binding) => {
  if (connection?.auth_status === "revoked") return "Authorization revoked";
  if (connection?.auth_status === "expired") return "Expired";
  if (connection?.auth_status === "active") return "Connected";
  if (binding?.status === "revoked") return "Binding revoked";
  if (connection?.connected_via === "profile_link" || binding?.binding_method === "profile_link" || binding?.status === "claimed") return "Claimed";
  if (binding?.status === "pending") return "Pending";
  if (binding?.status === "verified") return "Verified";
  if (binding?.status === "bound") return "Bound";
  return "Status unavailable";
};

export const mapXrdConnectionToIdentity = (connection, binding = null) => {
  const provider = connection?.provider || binding?.provider;
  if (!provider) return null;
  const account = connection?.platform_user_id || binding?.external_subject_id || "";
  const state = connectionState(connection, binding);
  return {
    id: binding?.id || connection?.id || `${provider}-binding`,
    connectionId: connection?.id || binding?.connection_id || null,
    g: providerGroup(provider),
    n: providerName(provider),
    ic: providerIcon(provider),
    a: account || "Account identifier unavailable",
    s: state,
    bindingStatus: binding?.status || "Not recorded",
    lv: binding?.assurance_scope === "institutional_attestation"
      ? "Institutionally attested"
      : binding?.assurance_scope === "account_control"
        ? "Account-control binding"
        : state === "Connected" ? "Active account authorization" : "Assurance scope unavailable",
    how: connectionMethod(binding?.binding_method || connection?.connected_via),
    sync: "Not available",
    h: connection?.created_at
      ? [[displayDate(connection.created_at), "Connection record created"]]
      : [],
  };
};

export const mapXrdConnectionToSource = (connection, evidenceItems = []) => {
  if (!connection?.id || !connection.provider) return null;
  const provider = providerName(connection.provider);
  const evidenceCount = evidenceItems.filter((item) => (
    String(item.provider || "").toLowerCase() === String(connection.provider).toLowerCase()
      || String(item.source || "").toLowerCase() === provider.toLowerCase()
  )).length;
  const identity = mapXrdConnectionToIdentity(connection);
  return {
    id: connection.id,
    n: provider,
    type: "External account",
    state: identity?.s || "Not connected",
    acct: identity?.a || "Account identifier unavailable",
    auth: connectionMethod(connection.connected_via),
    scopes: [],
    caps: [],
    ic: identity?.ic,
    disc: evidenceCount,
    gen: null,
    sync: "Not available",
    lv: "Not available",
    hist: identity?.h || [],
  };
};

export const mapXrdClaimToPrototypeRecord = (claim, evidenceItems = []) => {
  if (!claim?.id || !LIVE_RECORD_TYPES.has(String(claim.record_type || "").toLowerCase())) return null;

  const recordType = String(claim.record_type).toLowerCase();
  const details = claim.structured_claim && typeof claim.structured_claim === "object"
    ? claim.structured_claim
    : {};
  const linkedItems = (claim.evidence_links || [])
    .map((link) => evidenceItems.find((item) => item?.id === link?.evidence_item_id))
    .filter(Boolean);
  const schoolsAttended = Array.isArray(details.schoolsAttended)
    ? details.schoolsAttended.filter((school) => typeof school === "string" && school.trim())
    : [];
  const institutionNames = Array.isArray(details.institutions)
    ? details.institutions.filter((institution) => typeof institution === "string" && institution.trim())
    : [];
  const issuer = details.institution || details.issuer || details.organization
    || schoolsAttended.join(", ") || institutionNames.join(", ")
    || linkedItems[0]?.metadata?.institution
    || "Not provided";
  const educationLevel = recordType === "education"
    ? claim.education_level || details.educationLevel || null
    : null;
  const dateRange = [details.startDate, details.endDate].filter(Boolean).join(" – ");
  const createdAt = claim.created_at || null;

  return {
    id: claim.id,
    k: recordType === "education" ? "Academia" : "Projects",
    ic: recordType === "education" ? GraduationCap : FolderGit2,
    t: claim.title,
    s: [
      educationLevelLabel(educationLevel) || null,
      issuer !== "Not provided" ? issuer : null,
      details.role,
      details.examBoard,
      details.examYear ? `Exam ${details.examYear}` : null,
      dateRange,
    ].filter(Boolean).join(" · ") || "No additional details provided",
    v: visibilityLabel(claim.visibility),
    st: "SELF-ASSERTED",
    ok: false,
    src: linkedItems[0]
      ? `Linked evidence from ${linkedItems[0].provider || linkedItems[0].source || "an external source"}`
      : "Owner-authored claim",
    d: createdAt ? displayDate(createdAt) : "Date unavailable",
    iss: issuer,
    claim: claim.claim_text,
    sub: claim.claim_text,
    ver: null,
    hist: createdAt ? [[displayDate(createdAt), "Record created"]] : [],
    structured_claim: details,
    educationLevel,
    educationLevelLabel: educationLevelLabel(educationLevel),
    evidence_links: claim.evidence_links || [],
    live: true,
    createdAt: claim.created_at || null,
    latestAuditEvent: claim.latest_audit_event || null,
    latestSourceCheck: claim.latest_source_check || null,
  };
};

export const mapXrdEvidenceToPrototypeEvidence = (item, claim) => {
  if (!item?.id || !claim?.id) return null;
  const title = item.title || item.evidence_type || "Evidence record";
  const details = [item.summary, item.description].filter(Boolean);
  const visibility = visibilityLabel(item.metadata?.visibility || (item.verified ? "PUBLIC" : "PRIVATE"));
  const isInstitutionResponse = item.evidence_type === "institutional_verification";

  return {
    id: `e-live-${item.id}`,
    evidenceId: item.id,
    t: title,
    type: item.evidence_type || "Evidence record",
    f: item.url || item.external_id || item.evidence_type || "Evidence record",
    url: item.url || null,
    src: (isInstitutionResponse && item.metadata?.institution) || item.provider || item.source || "Source unavailable",
    rec: claim.id,
    acc: visibility,
    d: displayDate(item.created_at),
    by: item.source || item.provider || "Source unavailable",
    verified: item.verified === true,
    verificationLabel: isInstitutionResponse ? "Institution signature validated" : "Provider-marked verified",
    b: [{
      k: "doc",
      t: title,
      p: details.length ? details : ["No description is available for this evidence item."],
    }],
  };
};

export const createXrdLiveDataService = ({
  records = xrdRecordService,
  evidence = evidenceService,
  connections = connectionsService,
  links = { listOwnerXrdLinks },
  xrc = xrcService,
} = {}) => ({
  async load(profileId, { isOwner, publicSnapshot } = {}) {
    if (!profileId) throw new Error("A profile is required to load Education and Portfolio records.");
    if (!isOwner && !publicSnapshot) throw new Error("The public Education and Portfolio snapshot is unavailable.");

    let claims = publicSnapshot?.claims || [];
    let evidenceItems = publicSnapshot?.evidenceItems || [];
    let xrdLinks = publicSnapshot?.links || [];
    let portfolioLinks = xrdLinks.filter((link) => link?.category === "portfolio");
    let identities = (publicSnapshot?.bindings || [])
      .filter((binding) => String(binding?.visibility || "").toLowerCase() === "public")
      .map((binding) => mapXrdConnectionToIdentity(null, binding))
      .filter(Boolean);
    let identityBindings = [];
    let sources = [];
    let internalEngagement = [];
    let externalEngagement = [];
    const errors = [];

    if (isOwner) {
      const results = await Promise.allSettled([
        records.listClaims(profileId, { includePrivateChecks: true }),
        evidence.getEvidenceForProfile(profileId, { limit: 500 }),
        links.listOwnerXrdLinks(profileId),
        records.listIdentityBindings(profileId, { includePrivateDetails: true }),
        connections.listConnections(profileId),
        xrc.listAuthorizedEngagementRecords(profileId, 500),
      ]);
      const [claimsResult, evidenceResult, linksResult, bindingsResult, connectionsResult, engagementResult] = results;
      if (claimsResult.status === "fulfilled") claims = claimsResult.value;
      else errors.push(`Records: ${claimsResult.reason?.message || "Could not load XRD claims."}`);
      if (evidenceResult.status === "fulfilled") evidenceItems = evidenceResult.value;
      else errors.push(`Evidence: ${evidenceResult.reason?.message || "Could not load evidence."}`);
      if (linksResult.status === "fulfilled") {
        xrdLinks = linksResult.value;
        portfolioLinks = linksResult.value;
      }
      else errors.push(`Portfolio links: ${linksResult.reason?.message || "Could not load portfolio links."}`);
      const bindings = bindingsResult.status === "fulfilled" && Array.isArray(bindingsResult.value)
        ? bindingsResult.value
        : [];
      identityBindings = bindings;
      if (bindingsResult.status === "rejected") errors.push(`Identity bindings: ${bindingsResult.reason?.message || "Could not load identity bindings."}`);
      else if (!Array.isArray(bindingsResult.value)) errors.push("Identity bindings: the service returned an invalid response.");
      const connectedAccounts = connectionsResult.status === "fulfilled" && Array.isArray(connectionsResult.value)
        ? connectionsResult.value
        : [];
      if (connectionsResult.status === "rejected") errors.push(`Connections: ${connectionsResult.reason?.message || "Could not load connected accounts."}`);
      else if (!Array.isArray(connectionsResult.value)) errors.push("Connections: the service returned an invalid response.");
      if (engagementResult.status === "fulfilled" && Array.isArray(engagementResult.value)) {
        internalEngagement = engagementResult.value
          .map((record) => mapXrcEngagementRecord(record, profileId))
          .filter(Boolean)
          .sort((a, b) => b.timestamp - a.timestamp);
      } else {
        errors.push(`Internal engagement: ${engagementResult.reason?.message || "Could not load XRC engagement records."}`);
      }
      externalEngagement = (Array.isArray(evidenceItems) ? evidenceItems : [])
        .map(mapExternalEngagementEvidence)
        .filter(Boolean)
        .sort((a, b) => b.timestamp - a.timestamp);
      const bindingsByConnection = new Map();
      bindings.forEach((binding) => {
        if (binding.connection_id && !bindingsByConnection.has(binding.connection_id)) {
          bindingsByConnection.set(binding.connection_id, binding);
        }
      });
      identities = connectedAccounts
        .map((connection) => mapXrdConnectionToIdentity(connection, bindingsByConnection.get(connection.id)))
        .filter(Boolean);
      sources = connectedAccounts.map((connection) => mapXrdConnectionToSource(connection, evidenceItems)).filter(Boolean);
    }

    const scopedClaims = (Array.isArray(claims) ? claims : []).filter((claim) => (
      LIVE_RECORD_TYPES.has(String(claim?.record_type || "").toLowerCase())
      && claim?.lifecycle_status === "published"
      && (isOwner || String(claim?.visibility || "").toLowerCase() === "public")
    ));
    const scopedEvidence = isOwner
      ? (Array.isArray(evidenceItems) ? evidenceItems : [])
      : (Array.isArray(evidenceItems) ? evidenceItems.filter(publicEvidence) : []);
    const identityDetails = !isOwner && publicSnapshot?.identityDetails && typeof publicSnapshot.identityDetails === "object"
      ? Object.fromEntries(Object.entries(publicSnapshot.identityDetails)
        .filter(([key, value]) => PUBLIC_IDENTITY_FIELDS.has(key) && typeof value === "string" && value.trim()))
      : {};
    const publicLinks = (Array.isArray(xrdLinks) ? xrdLinks : [])
      .map(projectPublicXrdLink)
      .filter((link) => link && link.category !== "portfolio");
    const recordsById = new Map(scopedClaims.map((claim) => [
      claim.id,
      mapXrdClaimToPrototypeRecord(claim, scopedEvidence),
    ]));
    const evidenceRows = scopedClaims.flatMap((claim) => (
      (claim.evidence_links || [])
        .map((link) => scopedEvidence.find((item) => item?.id === link?.evidence_item_id))
        .filter(Boolean)
        .map((item) => mapXrdEvidenceToPrototypeEvidence(item, claim))
        .filter(Boolean)
    ));

    return {
      records: [...recordsById.values()].filter(Boolean),
      ownerClaims: isOwner ? (Array.isArray(claims) ? claims : []) : [],
      evidence: evidenceRows,
      evidenceChoices: isOwner && Array.isArray(evidenceItems) ? evidenceItems : [],
      portfolioLinks: (Array.isArray(portfolioLinks) ? portfolioLinks : []).filter((link) => (
        link?.category === "portfolio"
        && (isOwner || String(link.visibility || "").toLowerCase() === "public")
      )),
      ownerLinks: isOwner ? (Array.isArray(xrdLinks) ? xrdLinks : []) : [],
      identityDetails,
      publicLinks,
      identities,
      identityBindings,
      sources,
      internalEngagement,
      externalEngagement,
      auditEvents: isOwner
        ? [...recordsById.values()].filter((record) => record.latestAuditEvent).map((record) => ({
          id: record.latestAuditEvent.id,
          t: displayDate(record.latestAuditEvent.created_at),
          e: `${record.latestAuditEvent.event_type || "Record updated"} · ${record.t}`,
          tag: "AUDIT RECORD",
          actor: record.latestAuditEvent.actor_id || "Not recorded",
          aid: record.latestAuditEvent.actor_id || "Not recorded",
          auth: "Not recorded",
          rec: record.id,
          prev: record.latestAuditEvent.details?.previous_visibility || "Not recorded",
          next: record.latestAuditEvent.details?.visibility || record.latestAuditEvent.details?.status || "Not recorded",
          src: "XRD audit log",
          ev: null,
        }))
        : [],
      errors,
    };
  },
});

const xrdLiveDataService = createXrdLiveDataService();

export default xrdLiveDataService;
