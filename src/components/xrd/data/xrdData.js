import React from "react";
import {
  Users, UserPlus, ShieldCheck, User, Clock, WifiOff, AlertTriangle, Ban, Hourglass,
  MessageSquareQuote, Layers, FolderGit2, GraduationCap, ScrollText, Award,
  FileText, Fingerprint, GitBranch, Network,
  Link2, Activity as ActivityIcon, Shield, Sparkles, Settings as SettingsIcon, MessagesSquare,
} from "lucide-react";

export const PEOPLE = {
  following: { label: "Following", icon: Users, total: 0, list: [] },
  followers: { label: "Followers", icon: UserPlus, total: 0, list: [] },
};

export const VIS = ["PUBLIC", "CONNECTIONS ONLY", "VERIFIERS ONLY", "PRIVATE", "CUSTOM"];

export const ST = {
  VERIFIED: { c: "g", I: ShieldCheck, l: "Verified against registered source", m: "The record currently matches the recognised source." },
  "SELF-ASSERTED": { c: "", I: User, l: "Self-asserted · not independently verified", m: "This record comes from the owner and no independent source has confirmed it." },
  PENDING: { c: "bl", I: Clock, l: "Verification pending", m: "Verification has been requested or has not finished." },
  "SOURCE UNAVAILABLE": { c: "o", I: WifiOff, l: "Source could not be reached", m: "The source did not respond. The last known result is kept until it can be checked again." },
  MISMATCH: { c: "r", I: AlertTriangle, l: "Does not match the registered source", m: "The source returned information that differs from this record." },
  REVOKED: { c: "r", I: Ban, l: "Revoked by the issuer", m: "The issuer has withdrawn this record. History is preserved." },
  EXPIRED: { c: "o", I: Hourglass, l: "Validity period has ended", m: "The record was valid but has passed its validity period." },
  DISPUTED: { c: "o", I: MessageSquareQuote, l: "Challenged by a relevant party", m: "An authorised party has challenged the claim. Both sides and the evidence are shown." },
  SUPERSEDED: { c: "", I: Layers, l: "Replaced by a newer record", m: "A newer record has replaced this one. It stays visible for history." },
};

export const HEX = { g: "#a3e635", o: "#fbbf24", r: "#f87171", bl: "#60a5fa", pu: "#c4b5fd", pk: "#f0abfc", "": "#8a918a" };

export const St = ({ s, full }) => {
  const x = ST[s] || ST["SELF-ASSERTED"];
  return <span className={`chip ${x.c}`}><x.I size={11} />{full ? x.l : s}</span>;
};

export const AUTHR = {};
export const ATT = {};
export const RAW = [];
export const VDATE = {};
export const R0 = [];
export const EV = [];
export const M0 = [];
export const TYPES = {
  CONFIRM: ["g", "I confirm this record."],
  CORRECTION: ["o", "This record contains inaccurate information."],
  CONTEXT: ["bl", "Additional context about this record."],
  DISPUTE: ["r", "I dispute this claim."],
  ASSESSMENT: ["pu", "Professional assessment of the contribution."],
  RECOGNITION: ["pk", "Recognition of contribution or achievement."],
};
export const STAT = { Published: "g", "Under Review": "bl", Contested: "o", Withdrawn: "", Superseded: "", Resolved: "g", Disputed: "r" };
export const AUD = [];
export const SRCS = [];
export const IDN = [];
export const SELF_ID = null;
export const SELF_COPY = {};
export const SELF_EDGE = {};

export const NAV = [
  ["Overview", Layers], ["Identity", Fingerprint], ["Records", ScrollText], ["Evidence", FileText],
  ["Graph", Network], ["Chains", GitBranch], ["Remarks", MessageSquareQuote], ["Verification", ShieldCheck],
  ["Sources", Link2], ["Projects", FolderGit2], ["Credentials", GraduationCap], ["Achievements", Award],
  ["Activity", ActivityIcon], ["Permissions", Users], ["Audit", Shield], ["XRC Oracle", Sparkles],
  ["Engagement", MessagesSquare], ["Settings", SettingsIcon],
];

export const OWNER_ONLY = ["Sources", "Permissions", "Engagement", "Settings"];

export const NAVG = [
  ["CORE", ["Overview", "Identity"]],
  ["GRAPH", ["Records", "Evidence", "Graph", "Chains", "Remarks", "Verification", "Sources"]],
  ["COLLECTIONS", ["Projects", "Credentials", "Achievements"]],
  ["CONTROL", ["Activity", "Engagement", "Permissions", "Audit", "XRC Oracle", "Settings"]],
];

export const SETS = {
  Visibility: ["Default visibility for new records", "Show record counts to visitors", "Hide restricted records from search"],
  "Record Display": ["Pin selected records first", "Show evidence counts publicly", "Show provenance where permitted"],
  Remarks: ["Allow people to request remark access", "Show remarks publicly", "Enable owner responses", "Require evidence for remarks", "Show contested remarks publicly"],
  Verification: ["Allow public verification checks", "Show verification history", "Notify me when a record is verified"],
  Connections: ["Show connection-only records to followers", "Allow connections to request evidence"],
  Permissions: ["Require approval for evidence access", "Allow verifiers to view restricted records"],
  Sharing: ["Allow share links to XRD", "Share links expire after 30 days"],
  Notifications: ["New remark on my records", "Remark access requests", "Evidence access requests"],
  Privacy: ["Hide XRD from search engines", "Show XRD stats on profile"],
  Security: ["Require re-authentication for visibility changes", "Alert on new sign-ins"],
  Sources: ["Require approval before a source syncs new records", "Notify me when a source fails to sync"],
  Account: ["Show my XRD link on my profile", "Allow XRC Oracle to cite public records"],
  Audit: ["Keep my own audit view enabled (system log is always kept)"],
  Oracle: ["Let Oracle answer public questions", "Include restricted records in my private Oracle"],
};

export const ASK = [
  "What education records are available?",
  "What project records are available?",
  "Which records have independent verification?",
  "What evidence is linked to my records?",
  "Which external accounts are connected?",
  "What internal engagement activity is available?",
];

export const ASK_PUB = [
  "What public education records are available?",
  "What public project records are available?",
  "Which public records have independent verification?",
  "What public evidence is linked to these records?",
];

export const ASKS = [
  [0, GraduationCap, "Education"], [1, FolderGit2, "Projects"], [2, ShieldCheck, "Verification"],
  [3, FileText, "Evidence"], [4, Fingerprint, "Identities"],
  [5, MessagesSquare, "Engagement"],
].map(([i, I, l]) => ({ q: ASK[i], I, l }));

export const ASKS_PUB = [
  [0, GraduationCap, "Education"], [1, FolderGit2, "Projects"],
  [2, ShieldCheck, "Verification"], [3, FileText, "Evidence"],
].map(([i, I, l]) => ({ q: ASK_PUB[i], I, l }));

export const IC = {
  Verified: "g", Connected: "bl", Pending: "o", Unverified: "", Disconnected: "r",
  Bound: "bl", "Binding revoked": "r", "Status unavailable": "", "Not connected": "", Claimed: "o", Expired: "o", "Authorization revoked": "r",
};
