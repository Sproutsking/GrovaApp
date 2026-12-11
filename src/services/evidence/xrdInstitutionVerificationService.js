import { supabase } from "../config/supabase";
import { XRD_EDUCATION_LEVEL_IDS, educationVerificationFields } from "./xrdEducationLevels";

export const INSTITUTION_CONSENT_VERSION = "education-institution-consent-v1";
const VALID_FIELD_IDS = new Set([
  "credential_title",
  "institution",
  "start_date",
  "completion_date",
  "exam_board",
  "exam_year",
  "result_status",
]);

export function createXrdInstitutionVerificationService(client = supabase) {
  const listActiveInstitutions = async (educationLevel) => {
    if (!XRD_EDUCATION_LEVEL_IDS.has(educationLevel)) {
      throw new Error("Categorize this Education record before finding connected sources.");
    }
    const { data, error } = await client.from("xrd_institutions")
      .select("id,display_name,country_code,source_type,supported_education_levels")
      .eq("status", "active")
      .contains("supported_education_levels", [educationLevel])
      .order("display_name", { ascending: true });
    if (error) throw error;
    return data || [];
  };

  const listRequests = async (profileId, recordId) => {
    if (!profileId || !recordId) throw new Error("A profile and Education record are required to load institution history.");
    const { error: expiryError } = await client.rpc("expire_xrd_institution_verification_requests", {
      p_record_id: recordId,
    });
    if (expiryError) throw expiryError;
    const { data: requests, error: requestsError } = await client.from("xrd_institution_verification_requests")
      .select("id,institution_id,institution_name,requested_fields,consent_version,consented_at,status,created_at,resolved_at,expires_at")
      .eq("profile_id", profileId)
      .eq("record_id", recordId)
      .order("created_at", { ascending: false });
    if (requestsError) throw requestsError;
    if (!requests?.length) return [];

    const requestIds = requests.map(({ id }) => id);
    const [responsesResult, eventsResult] = await Promise.all([
      client.from("xrd_institution_verification_responses")
        .select("request_id,verified_fields,comparison_status,issuer_issued_at,validated_at")
        .in("request_id", requestIds),
      client.from("xrd_institution_verification_events")
        .select("id,request_id,event_type,summary,details,created_at")
        .in("request_id", requestIds)
        .order("created_at", { ascending: true }),
    ]);
    if (responsesResult.error) throw responsesResult.error;
    if (eventsResult.error) throw eventsResult.error;

    const responses = new Map((responsesResult.data || []).map((response) => [response.request_id, response]));
    const events = new Map();
    (eventsResult.data || []).forEach((event) => {
      const requestEvents = events.get(event.request_id) || [];
      requestEvents.push(event);
      events.set(event.request_id, requestEvents);
    });

    return requests.map((request) => ({
      ...request,
      response: responses.get(request.id) || null,
      events: events.get(request.id) || [],
    }));
  };

  const createRequest = async ({ profileId, recordId, educationLevel, institutionId, requestedFields, consentConfirmed }) => {
    if (!profileId || !recordId || !institutionId) throw new Error("Choose an Education record and a connected source.");
    if (!XRD_EDUCATION_LEVEL_IDS.has(educationLevel)) throw new Error("Categorize this Education record before requesting source verification.");
    if (consentConfirmed !== true) throw new Error("Confirm consent before preparing an institution request.");
    const fieldsForLevel = new Set(educationVerificationFields(educationLevel).map(({ id }) => id));
    if (!Array.isArray(requestedFields) || requestedFields.length < 1
      || requestedFields.some((field) => !VALID_FIELD_IDS.has(field) || !fieldsForLevel.has(field))
      || new Set(requestedFields).size !== requestedFields.length) {
      throw new Error("Choose at least one valid Education field to share.");
    }

    const { data, error } = await client.rpc("create_xrd_institution_verification_request", {
      p_record_id: recordId,
      p_institution_id: institutionId,
      p_requested_fields: requestedFields,
      p_consent_version: INSTITUTION_CONSENT_VERSION,
      p_consent_confirmed: true,
    });
    if (error) throw error;
    if (!data) throw new Error("The consented institution request was not saved.");
    return data;
  };

  const cancelPreparedRequest = async (profileId, requestId) => {
    if (!profileId || !requestId) throw new Error("A profile and institution request are required to cancel consent.");
    const { data, error } = await client.rpc("cancel_xrd_institution_verification_request", {
      p_request_id: requestId,
    });
    if (error) throw error;
    if (data !== true) throw new Error("The prepared institution request was not cancelled.");
    return true;
  };

  return { listActiveInstitutions, listRequests, createRequest, cancelPreparedRequest };
}

const xrdInstitutionVerificationService = createXrdInstitutionVerificationService();

export default xrdInstitutionVerificationService;
