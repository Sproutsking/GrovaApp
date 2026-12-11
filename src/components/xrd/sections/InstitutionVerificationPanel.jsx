import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import xrdInstitutionVerificationService from "../../../services/evidence/xrdInstitutionVerificationService";
import { educationLevelLabel, educationVerificationFields } from "../../../services/evidence/xrdEducationLevels";

const statusLabel = (status) => ({
  prepared: "Prepared · not sent",
  awaiting_institution: "Awaiting institution",
  verified: "Source fields matched",
  discrepancy: "Source response differs",
  indeterminate: "Not enough claim details to compare",
  rejected: "Response rejected",
  expired: "Expired",
  cancelled: "Cancelled",
}[status] || "Status unavailable");

const statusTone = (status) => status === "verified" ? "g"
  : status === "discrepancy" || status === "indeterminate" || status === "rejected" ? "o"
    : status === "expired" || status === "cancelled" ? "r" : "";

export function InstitutionVerificationPanel({
  profileId,
  record,
  onRequestCreated,
  service = xrdInstitutionVerificationService,
}) {
  const [institutions, setInstitutions] = useState([]);
  const [requests, setRequests] = useState([]);
  const [institutionSearch, setInstitutionSearch] = useState("");
  const [institutionId, setInstitutionId] = useState("");
  const [requestedFields, setRequestedFields] = useState([]);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [activeInstitutions, history] = await Promise.all([
        record.educationLevel
          ? service.listActiveInstitutions(record.educationLevel)
          : Promise.resolve([]),
        service.listRequests(profileId, record.id),
      ]);
      setInstitutions(activeInstitutions);
      setRequests(history);
    } catch (loadError) {
      setError(loadError?.message || "Institution connections and request history could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [profileId, record.educationLevel, record.id, service]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const toggleField = (field) => {
    setRequestedFields((current) => current.includes(field)
      ? current.filter((value) => value !== field)
      : [...current, field]);
  };
  const visibleInstitutions = institutions.filter((institution) => (
    institution.display_name.toLocaleLowerCase().includes(institutionSearch.trim().toLocaleLowerCase())
  ));
  const selectedInstitutionVisible = visibleInstitutions.some(({ id }) => id === institutionId);
  const verificationFields = educationVerificationFields(record.educationLevel);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setSubmitting(true);
    try {
      await service.createRequest({
        profileId,
        recordId: record.id,
        educationLevel: record.educationLevel,
        institutionId,
        requestedFields,
        consentConfirmed,
      });
      setNotice("Consent saved. This request is prepared but has not been sent to the institution.");
      setConsentConfirmed(false);
      setRequestedFields([]);
      setInstitutionId("");
      await refresh();
      onRequestCreated?.();
    } catch (saveError) {
      setError(saveError?.message || "The institution request could not be prepared.");
    } finally {
      setSubmitting(false);
    }
  };

  const cancelPreparedRequest = async (requestId) => {
    setError("");
    setNotice("");
    setCancellingId(requestId);
    try {
      await service.cancelPreparedRequest(profileId, requestId);
      setNotice("Prepared request cancelled. It was not sent to the institution.");
      await refresh();
      onRequestCreated?.();
    } catch (cancelError) {
      setError(cancelError?.message || "The prepared institution request could not be cancelled.");
    } finally {
      setCancellingId("");
    }
  };

  return (
    <div className="pn col" role="region" aria-label="Connect institution">
      <div className="row">
        <div className="fl">
          <h3 style={{ margin: 0 }}>Connect education source</h3>
          <div className="sm mu" style={{ marginTop: 6 }}>
            {educationLevelLabel(record.educationLevel) || "Education"} · request only selected fields from a participating school, examination authority, or institution.
          </div>
        </div>
        <button className="btn s" type="button" onClick={refresh} disabled={loading} aria-label="Refresh institution status">
          <RefreshCw size={13} />Refresh
        </button>
      </div>

      <div className="sys sm" role="note">
        XRC never asks for your school password. Preparing a request records consent only; it does not open a source login or transmit data until an authorized connection is configured.
      </div>
      {record.educationLevel === "secondary" && <div className="sm mu">
        An exam board such as WAEC will appear only after an authorized verification route is configured. XRC does not bypass board checks or assume verification is free.
      </div>}
      {!record.educationLevel && <div className="sm mu">Categorize this Education record before connecting an education source.</div>}

      {loading && <div className="sm mu" role="status">Loading connected institutions and request history…</div>}
      {error && <div className="sys sm" role="alert">{error}</div>}
      {notice && <div className="sys sm" role="status">{notice}</div>}

      {!loading && !error && institutions.length === 0 && (
        <div className="sm mu">
          No participating source is configured for this education level yet. The directory shows only real sources that have been approved and configured.
        </div>
      )}

      {!loading && record.educationLevel && institutions.length > 0 && (
        <form className="col" onSubmit={submit}>
          <label className="col xs mu">Find institution
            <input
              className="in"
              type="search"
              maxLength={100}
              value={institutionSearch}
              onChange={(event) => setInstitutionSearch(event.target.value)}
              placeholder="Search connected institutions"
            />
          </label>
          <label className="col xs mu">Institution
            <select className="in" required value={institutionId} onChange={(event) => setInstitutionId(event.target.value)}>
              <option value="">Choose a connected institution</option>
              {visibleInstitutions.map((institution) => (
                <option key={institution.id} value={institution.id}>
                  {institution.display_name}{institution.country_code ? ` · ${institution.country_code}` : ""}
                  {institution.source_type && institution.source_type !== "institution"
                    ? ` · ${institution.source_type.replaceAll("_", " ")}`
                    : ""}
                </option>
              ))}
            </select>
          </label>
          {visibleInstitutions.length === 0 && <div className="sm mu">No connected institution matches this search.</div>}

          <fieldset className="col" style={{ border: "1px solid var(--bd)", borderRadius: 12, padding: 12 }}>
            <legend className="xs mu">Information to request</legend>
            {verificationFields.map(({ id, label }) => (
              <label key={id} className="row sm">
                <input
                  type="checkbox"
                  checked={requestedFields.includes(id)}
                  onChange={() => toggleField(id)}
                />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>

          <label className="row sm" style={{ alignItems: "flex-start" }}>
            <input
              type="checkbox"
              checked={consentConfirmed}
              onChange={(event) => setConsentConfirmed(event.target.checked)}
            />
            <span>
              I consent to XRC recording this request, the selected fields, institution, and consent time. I understand this request is not transmitted to the institution.
            </span>
          </label>

          <button className="btn p s" type="submit" disabled={
            submitting || loading || !selectedInstitutionVisible || requestedFields.length === 0 || !consentConfirmed
          }>
            <ShieldCheck size={13} />{submitting ? "Preparing…" : "Prepare request"}
          </button>
        </form>
      )}

      {requests.length > 0 && (
        <div className="col" aria-label="Institution request history">
          <h4 style={{ margin: "4px 0 0", fontSize: 13 }}>Request history</h4>
          {requests.map((request) => (
            <div className="pn col" key={request.id}>
              <div className="row" style={{ flexWrap: "wrap" }}>
                <span className="b fl">{request.institution_name}</span>
                <span className={`chip ${statusTone(request.status)}`}>{statusLabel(request.status)}</span>
              </div>
              <div className="xs mu">
                Requested: {(request.requested_fields || []).map((field) => (
                  verificationFields.find((entry) => entry.id === field)?.label || field.replaceAll("_", " ")
                )).join(", ")}
                {" · "}Consent recorded {new Date(request.consented_at).toLocaleDateString()}
              </div>
              {request.response?.verified_fields && (
                <div className="col xs">
                  <div className="mu">
                    Signed response validated {new Date(request.response.validated_at).toLocaleDateString()}.
                    {" "}This result applies only to the selected fields, not the entire record.
                  </div>
                  {Object.entries(request.response.verified_fields).map(([field, value]) => (
                    <div className="row" key={field}>
                      <span className="mu">{verificationFields.find((entry) => entry.id === field)?.label || field.replaceAll("_", " ")}</span>
                      <span className="fl" />
                      <span>{String(value)}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="col xs mu">
                {(request.events || []).map((historyEvent) => (
                  <div key={historyEvent.id}>
                    {new Date(historyEvent.created_at).toLocaleDateString()} · {historyEvent.summary}
                  </div>
                ))}
              </div>
              {request.status === "prepared" && (
                <button
                  className="btn s"
                  type="button"
                  disabled={Boolean(cancellingId)}
                  onClick={() => cancelPreparedRequest(request.id)}
                >
                  {cancellingId === request.id ? "Cancelling…" : "Cancel prepared request"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
