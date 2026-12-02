import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  MAX_TOKEN_LENGTH,
  RequestError,
  compareClaimFields,
  decodeUntrustedPayload,
  validateRequestedFieldValues,
  validateSignedResponse,
} from "./protocol.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getAdminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceRoleKey) throw new Error("Institution response service is not configured.");
  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return jsonResponse({ error: "Use POST to submit an institution response." }, 405);

  try {
    const bodyText = await request.text();
    if (bodyText.length > MAX_TOKEN_LENGTH + 100) {
      throw new RequestError("The request body is too large.", 413);
    }
    let body: { signed_response?: unknown };
    try {
      body = JSON.parse(bodyText);
    } catch {
      throw new RequestError("The request body must be valid JSON.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new RequestError("The request body must be a JSON object.");
    }
    if (typeof body.signed_response !== "string" || body.signed_response.length > MAX_TOKEN_LENGTH) {
      throw new RequestError("A compact signed institution response is required.");
    }

    const untrustedPayload = decodeUntrustedPayload(body.signed_response);
    if (typeof untrustedPayload.iss !== "string"
      || typeof untrustedPayload.request_id !== "string"
      || !UUID_PATTERN.test(untrustedPayload.request_id)) {
      throw new RequestError("The signed response is missing its institution or request identifier.");
    }

    const admin = getAdminClient();
    const { data: institution, error: institutionError } = await admin.from("xrd_institutions")
      .select("id,public_key_jwk")
      .eq("id", untrustedPayload.iss)
      .eq("status", "active")
      .maybeSingle();
    if (institutionError) throw new Error("The institution signing key could not be loaded.");
    if (!institution) throw new RequestError("The signing institution is not connected.", 401);

    const payload = await validateSignedResponse(body.signed_response, institution.public_key_jwk);
    if (payload.iss !== institution.id || payload.aud !== "xeevia-xrd") {
      throw new RequestError("The signed response issuer or audience is invalid.", 401);
    }
    if (typeof payload.record_id !== "string" || !UUID_PATTERN.test(payload.record_id)) {
      throw new RequestError("The signed response does not contain a valid Education record identifier.");
    }

    const { data: verificationRequest, error: requestError } = await admin
      .from("xrd_institution_verification_requests")
      .select("id,profile_id,record_id,institution_id,requested_fields,status,created_at,expires_at")
      .eq("id", payload.request_id)
      .maybeSingle();
    if (requestError) throw new Error("The institution request could not be loaded.");
    if (!verificationRequest
      || verificationRequest.institution_id !== institution.id
      || !["prepared", "awaiting_institution"].includes(verificationRequest.status)
      || Number(payload.iat) * 1000 < new Date(verificationRequest.created_at).getTime()
      || new Date(verificationRequest.expires_at).getTime() <= Date.now()) {
      throw new RequestError("The institution request is unavailable, expired, or already completed.", 409);
    }
    if (payload.record_id !== verificationRequest.record_id) {
      throw new RequestError("The signed response does not match the requested Education record.");
    }

    const requestedFields = verificationRequest.requested_fields as string[];
    const fieldValues = validateRequestedFieldValues(requestedFields, payload.fields);

    const { data: record, error: recordError } = await admin.from("xrd_records")
      .select("id,profile_id,record_type,title,structured_claim")
      .eq("id", verificationRequest.record_id)
      .eq("profile_id", verificationRequest.profile_id)
      .maybeSingle();
    if (recordError) throw new Error("The Education claim could not be loaded for comparison.");
    if (!record || record.record_type !== "education") {
      throw new RequestError("The institution request is not linked to an Education claim.", 409);
    }

    const comparisonStatus = compareClaimFields(requestedFields, fieldValues as Record<string, string>, record);
    const { data: completion, error: completionError } = await admin.rpc(
      "complete_xrd_institution_verification_request",
      {
        p_request_id: verificationRequest.id,
        p_verified_fields: fieldValues,
        p_comparison_status: comparisonStatus,
        p_signed_response: body.signed_response,
        p_issuer_issued_at: new Date(Number(payload.iat) * 1000).toISOString(),
      },
    );
    if (completionError) throw new Error("The validated response could not be saved to the XRC record.");
    if (!completion || completion.request_id !== verificationRequest.id
      || !["verified", "discrepancy", "indeterminate"].includes(completion.status)) {
      throw new Error("The validated response could not be confirmed as saved.");
    }
    return jsonResponse({ accepted: true, ...completion });
  } catch (error) {
    const status = error instanceof RequestError ? error.status : 500;
    if (status >= 500) console.error("[XRC institution response] Request failed:", error instanceof Error ? error.message : "unknown error");
    return jsonResponse({
      error: error instanceof Error ? error.message : "The institution response could not be processed.",
    }, status);
  }
});
