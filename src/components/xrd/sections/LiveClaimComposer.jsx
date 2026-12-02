import React, { useState } from "react";
import { XRD_EDUCATION_LEVELS } from "../../../services/evidence/xrdEducationLevels";

const initialDetails = {
  role: "",
  organization: "",
  schoolsAttended: "",
  examBoard: "",
  examYear: "",
  resultStatus: "",
  startDate: "",
  endDate: "",
  projectUrl: "",
};

export function LiveClaimComposer({
  recordType,
  evidenceChoices = [],
  existingEducationLevels = [],
  hasUncategorizedEducation = false,
  onSave,
  onCancel,
}) {
  const [title, setTitle] = useState("");
  const [claimText, setClaimText] = useState("");
  const [details, setDetails] = useState(initialDetails);
  const [educationLevel, setEducationLevel] = useState("");
  const [visibility, setVisibility] = useState("private");
  const [evidenceId, setEvidenceId] = useState("");
  const [relation, setRelation] = useState("supports");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isEducation = recordType === "education";
  const isPrimary = educationLevel === "primary";
  const isSecondary = educationLevel === "secondary";
  const isTertiary = educationLevel === "tertiary";
  const usedEducationLevels = new Set(existingEducationLevels);
  const roleLabel = isPrimary ? "Completion or stage"
    : isSecondary ? "Qualification or examination"
      : isTertiary ? "Degree or program" : "Role";
  const titlePlaceholder = isPrimary ? "Primary education"
    : isSecondary ? "WAEC Senior School Certificate"
      : isTertiary ? "BSc Computer Science" : "";

  const structuredClaim = Object.fromEntries(
    Object.entries(details).filter(([, value]) => typeof value === "string" && value.trim()),
  );
  if (isEducation) {
    structuredClaim.educationLevel = educationLevel;
    if (isPrimary || isSecondary) {
      const schoolsAttended = details.schoolsAttended.split("\n").map((school) => school.trim()).filter(Boolean);
      delete structuredClaim.schoolsAttended;
      if (schoolsAttended.length) {
        structuredClaim.schoolsAttended = schoolsAttended;
        structuredClaim.institution = schoolsAttended[0];
      }
      delete structuredClaim.organization;
    }
  }

  const submit = async (event) => {
    event.preventDefault();
    if (isEducation && !educationLevel) {
      setError("Choose whether this record is Primary, Secondary, or Tertiary education.");
      return;
    }
    if (isEducation && (isPrimary || isSecondary) && usedEducationLevels.has(educationLevel)) {
      setError(`You already have a ${educationLevel} education entry. Update that entry instead of creating another.`);
      return;
    }
    if (isEducation && (isPrimary || isSecondary) && hasUncategorizedEducation) {
      setError("Categorize your existing Education record before adding a Primary or Secondary stage entry.");
      return;
    }
    if (details.startDate && details.endDate && details.endDate < details.startDate) {
      setError("The end date must be on or after the start date.");
      return;
    }
    if (details.projectUrl) {
      try {
        const url = new URL(details.projectUrl);
        if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error();
      } catch {
        setError("Project links must be valid HTTP or HTTPS URLs.");
        return;
      }
    }

    setSaving(true);
    setError("");
    try {
      await onSave({
        recordType,
        ...(isEducation ? { educationLevel } : {}),
        title: title.trim(),
        claimText: claimText.trim(),
        structuredClaim,
        visibility,
        evidenceId: evidenceId || null,
        relation,
      });
      onCancel();
    } catch (saveError) {
      setError(saveError?.message || "The record could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="pn col" onSubmit={submit} aria-label={`Add ${isEducation ? "education" : "project"} record`}>
      <h3 style={{ margin: 0 }}>{isEducation ? "New education record" : "New project record"}</h3>
      {isEducation && <>
        <label className="col xs mu">Education category
          <select className="in" required value={educationLevel} onChange={(event) => {
            setEducationLevel(event.target.value);
            setTitle("");
            setError("");
          }}>
            <option value="">Choose an education category</option>
            {XRD_EDUCATION_LEVELS.map(({ id, label, description }) => {
              const unavailable = usedEducationLevels.has(id)
                || (hasUncategorizedEducation && (id === "primary" || id === "secondary"));
              return <option key={id} value={id} disabled={unavailable}>
                {label} · {description}{usedEducationLevels.has(id) ? " · entry already exists" : ""}
              </option>;
            })}
          </select>
        </label>
        {hasUncategorizedEducation && <div className="sys sm" role="note">
          An older Education record has no category yet. Categorize it before adding a Primary or Secondary entry so each stage stays unique.
        </div>}
      </>}
      {(!isEducation || educationLevel) && <>
        <label className="col xs mu">{isPrimary ? "Stage title" : isSecondary ? "Qualification title" : "Title"}
          <input
            className="in"
            required
            minLength={2}
            maxLength={180}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={titlePlaceholder}
          />
        </label>
        <label className="col xs mu">{isEducation ? roleLabel : "Role"}
          <input
            className="in"
            maxLength={200}
            value={details.role}
            onChange={(event) => setDetails((current) => ({ ...current, role: event.target.value }))}
          />
        </label>
        {(isPrimary || isSecondary) ? <label className="col xs mu">Schools attended (one per line)
          <textarea
            className="in"
            maxLength={2000}
            value={details.schoolsAttended}
            onChange={(event) => setDetails((current) => ({ ...current, schoolsAttended: event.target.value }))}
            rows={3}
          />
        </label> : <label className="col xs mu">{isTertiary ? "College, university, or polytechnic" : "Organization"}
          <input
            className="in"
            maxLength={200}
            value={details.organization}
            onChange={(event) => setDetails((current) => ({ ...current, organization: event.target.value }))}
          />
        </label>}
        {isSecondary && <>
          <label className="col xs mu">Examination board (if applicable)
            <input className="in" maxLength={120} value={details.examBoard} onChange={(event) => setDetails((current) => ({ ...current, examBoard: event.target.value }))} placeholder="Enter the board shown on your result" />
          </label>
          <label className="col xs mu">Examination year
            <input className="in" type="number" min="1900" max={new Date().getFullYear() + 1} value={details.examYear} onChange={(event) => setDetails((current) => ({ ...current, examYear: event.target.value }))} />
          </label>
          <label className="col xs mu">Result status as shown (optional)
            <input className="in" maxLength={120} value={details.resultStatus} onChange={(event) => setDetails((current) => ({ ...current, resultStatus: event.target.value }))} />
          </label>
        </>}
        <div className="row" style={{ flexWrap: "wrap" }}>
          <label className="col xs mu fl">Start date
            <input className="in" type="date" value={details.startDate} onChange={(event) => setDetails((current) => ({ ...current, startDate: event.target.value }))} />
          </label>
          <label className="col xs mu fl">End or completion date
            <input className="in" type="date" value={details.endDate} onChange={(event) => setDetails((current) => ({ ...current, endDate: event.target.value }))} />
          </label>
        </div>
        {!isEducation && <label className="col xs mu">Project URL
          <input className="in" type="url" maxLength={2048} value={details.projectUrl} onChange={(event) => setDetails((current) => ({ ...current, projectUrl: event.target.value }))} />
        </label>}
        <label className="col xs mu">Claim
          <textarea className="in" required minLength={5} maxLength={4000} value={claimText} onChange={(event) => setClaimText(event.target.value)} rows={4} />
        </label>
      </>}
      {(!isEducation || educationLevel) && <>
        <label className="col xs mu">Visibility
          <select className="in" value={visibility} onChange={(event) => setVisibility(event.target.value)}>
            <option value="private">Private</option>
            <option value="public">Public</option>
          </select>
        </label>
      </>}
      {(!isEducation || educationLevel) && evidenceChoices.length > 0 && <>
        <label className="col xs mu">Link evidence (optional)
          <select className="in" value={evidenceId} onChange={(event) => setEvidenceId(event.target.value)}>
            <option value="">No evidence selected</option>
            {evidenceChoices.map((item) => <option key={item.id} value={item.id}>{item.title || item.evidence_type || item.id}</option>)}
          </select>
        </label>
        {evidenceId && <label className="col xs mu">Evidence relationship
          <select className="in" value={relation} onChange={(event) => setRelation(event.target.value)}>
            <option value="supports">Supports</option>
            <option value="contradicts">Contradicts</option>
          </select>
        </label>}
      </>}
      {error && <div className="sys sm" role="alert">{error}</div>}
      <div className="row" style={{ justifyContent: "flex-end", flexWrap: "wrap" }}>
        <button type="button" className="btn s" onClick={onCancel} disabled={saving}>Cancel</button>
        <button type="submit" className="btn p s" disabled={saving || (isEducation && !educationLevel)}>{saving ? "Saving…" : "Save record"}</button>
      </div>
    </form>
  );
}
