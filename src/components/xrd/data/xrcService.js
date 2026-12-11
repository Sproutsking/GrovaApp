import { ST } from "./xrdData.js";

export const CHK = ["Stored source-check result"];
export const DISC = {};

const checkSummary = (check) => {
  if (!check) return "No source check has been saved for this record.";
  if (check.summary) return check.summary;
  const result = String(check.result_status || "unknown").replaceAll("_", " ");
  return `Stored source-check result: ${result}. This compares saved evidence snapshots; it does not independently verify the claim.`;
};

export function runOf(record) {
  const check = record.latestSourceCheck;
  return {
    id: check?.id || null,
    method: check?.method || "No source check recorded",
    ts: check?.completed_at || check?.started_at || "Not run",
    result: check?.result_status || null,
    checks: check ? [[
      "Stored evidence snapshot comparison",
      check.result_status === "matched" ? "ok" : check.result_status === "unavailable" ? "skip" : "warn",
      checkSummary(check),
    ]] : [],
    disc: null,
    resp: checkSummary(check),
    hist: check
      ? [[check.completed_at || check.started_at || "Date unavailable", `Source check: ${check.result_status || "result unavailable"}`]]
      : [],
  };
}

export function oracle(question, records, identities = [], engagement = [], { isOwner = true } = {}) {
  const query = question.toLowerCase();
  const selectRecords = (predicate) => records.filter(predicate);
  const isEngagementQuestion = /engagement|interaction|comments?|likes?|shares?|follows?/.test(query);
  let matches = [];
  let identityMatches = [];
  let engagementMatches = [];
  let answer;

  if (isEngagementQuestion) {
    engagementMatches = isOwner ? engagement : [];
    answer = !isOwner
      ? "Internal engagement history is private and is not available in the public Oracle."
      : engagementMatches.length
        ? `${engagementMatches.length} internal XRC engagement event${engagementMatches.length === 1 ? "" : "s"} appear in the recent records loaded for this view. These are captured platform events, not imported external comments or proof of the truth of an interaction.`
        : "No internal XRC engagement events are available in this view. External social comments are not inferred from a connected account.";
  } else if (/\bself\b|human|personhood/.test(query)) {
    identityMatches = identities.filter((identity) => identity.n.toLowerCase() === "self");
    answer = identityMatches.length
      ? `A saved Self identity binding is ${identityMatches[0].s.toLowerCase()}. This does not verify other profile claims.`
      : "No Self identity binding is available in the records I can access.";
  } else if (/identity|connected|account|wallet|domain/.test(query)) {
    identityMatches = identities;
    answer = identityMatches.length
      ? `${identityMatches.length} saved external identity binding${identityMatches.length === 1 ? "" : "s"} are available: ${identityMatches.map((identity) => `${identity.n} (${identity.s.toLowerCase()})`).join(", ")}. Account connection alone does not verify profile claims.`
      : "No saved external identity bindings are available to answer this.";
  } else if (/project|xeevia|founder/.test(query)) {
    matches = selectRecords((record) => record.k === "Projects");
    answer = matches.length
      ? `${matches.length} project record${matches.length === 1 ? "" : "s"} are accessible: ${matches.map((record) => `${record.t} (${ST[record.st]?.l.toLowerCase() || record.st})`).join("; ")}. A linked source is not independent verification unless the record status says so.`
      : "No accessible project records are available to answer this. I will not infer project history that is not in the record graph.";
  } else if (/academ|educat|universit|institution|degree/.test(query)) {
    matches = selectRecords((record) => record.k === "Academia");
    answer = matches.length
      ? `${matches.length} education record${matches.length === 1 ? "" : "s"} are accessible. ${matches.filter((record) => record.st === "VERIFIED").length} are independently verified.`
      : "No accessible education records are available to answer this.";
  } else if (/employ|work|job|career/.test(query)) {
    matches = selectRecords((record) => record.k === "Employment");
    answer = matches.length
      ? `${matches.length} employment record${matches.length === 1 ? "" : "s"} are accessible. ${matches.filter((record) => record.st === "VERIFIED").length} are independently verified.`
      : "No accessible employment records are available to answer this.";
  } else if (/evidence|support/.test(query)) {
    matches = selectRecords((record) => record.evidence_links?.length > 0);
    answer = matches.length
      ? `${matches.length} accessible record${matches.length === 1 ? " has" : "s have"} linked evidence. Open a record to inspect the available evidence and its source.`
      : "No accessible records have linked evidence available to answer this.";
  } else if (/verif|confirmed|asserted|disput/.test(query)) {
    matches = selectRecords((record) => record.st !== "VERIFIED" || /disput|mismatch/.test(query));
    answer = records.length
      ? `${records.filter((record) => record.st === "VERIFIED").length} of ${records.length} accessible records are marked independently verified. Record statuses are shown with their supporting source information.`
      : "No accessible records are available to assess verification status.";
  } else {
    matches = records;
    answer = records.length
      ? `${records.length} records are accessible. Ask about education, projects, evidence, identities, or verification to narrow the results.`
      : "No accessible records are available to answer this. I will not infer evidence that is not in the record graph.";
  }

  const sources = [...new Set(matches.map((record) => record.src).filter(Boolean))];
  if (!matches.length && !identityMatches.length && !engagementMatches.length) {
    return { a: answer, rs: [], idn: [], engagement: [], srcs: isEngagementQuestion && isOwner ? ["XERC"] : [] };
  }
  return {
    a: answer,
    rs: matches,
    idn: identityMatches,
    engagement: engagementMatches,
    srcs: engagementMatches.length ? [...new Set([...sources, "XERC"])] : sources,
  };
}
