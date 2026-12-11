export const ALLOWED_FIELDS = new Set([
  "credential_title",
  "institution",
  "start_date",
  "completion_date",
  "exam_board",
  "exam_year",
  "result_status",
]);
export const MAX_TOKEN_LENGTH = 16_000;

const MAX_TOKEN_LIFETIME_SECONDS = 10 * 60;
const encoder = new TextEncoder();

export class RequestError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function decodeBase64Url(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new RequestError("The signed response is malformed.");
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function decodeJsonPart(value) {
  try {
    const parsed = JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Expected an object.");
    }
    return parsed;
  } catch {
    throw new RequestError("The signed response is malformed.");
  }
}

export function decodeUntrustedPayload(token) {
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => !part)) {
    throw new RequestError("The signed response is malformed.");
  }
  return decodeJsonPart(parts[1]);
}

export async function validateSignedResponse(
  token,
  publicKeyJwk,
  nowSeconds = Math.floor(Date.now() / 1000),
) {
  if (!token || token.length > MAX_TOKEN_LENGTH) {
    throw new RequestError("The signed response is missing or too large.");
  }
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => !part)) {
    throw new RequestError("The signed response is malformed.");
  }

  const header = decodeJsonPart(parts[0]);
  const payload = decodeJsonPart(parts[1]);
  if (header.alg !== "EdDSA"
    || (header.typ !== undefined && header.typ !== "JWT")
    || Object.keys(header).some((key) => !["alg", "typ"].includes(key))) {
    throw new RequestError("Only Ed25519-signed institution responses are accepted.");
  }

  const signature = decodeBase64Url(parts[2]);
  let key;
  try {
    key = await crypto.subtle.importKey(
      "jwk",
      publicKeyJwk,
      { name: "Ed25519" },
      false,
      ["verify"],
    );
  } catch {
    throw new RequestError("The registered institution signing key is not configured correctly.", 503);
  }
  let validSignature = false;
  try {
    validSignature = await crypto.subtle.verify(
      { name: "Ed25519" },
      key,
      signature,
      encoder.encode(`${parts[0]}.${parts[1]}`),
    );
  } catch {
    throw new RequestError("The institution response signature is invalid.");
  }
  if (!validSignature) throw new RequestError("The institution response signature is invalid.");

  const issuedAt = payload.iat;
  const expiresAt = payload.exp;
  if (!Number.isInteger(issuedAt) || !Number.isInteger(expiresAt)
    || issuedAt > nowSeconds + 60
    || expiresAt <= nowSeconds
    || expiresAt <= issuedAt
    || expiresAt - issuedAt > MAX_TOKEN_LIFETIME_SECONDS) {
    throw new RequestError("The signed institution response is expired or has an invalid time window.");
  }
  if (payload.aud !== "xeevia-xrd") {
    throw new RequestError("The signed response was not issued for XRC.");
  }
  const allowedPayloadClaims = new Set(["iss", "aud", "request_id", "record_id", "iat", "exp", "fields"]);
  if (Object.keys(payload).some((claim) => !allowedPayloadClaims.has(claim))) {
    throw new RequestError("The signed response contains fields outside the institution response protocol.");
  }
  if (typeof payload.iss !== "string" || !payload.iss
    || typeof payload.request_id !== "string" || !payload.request_id
    || typeof payload.record_id !== "string" || !payload.record_id) {
    throw new RequestError("The signed institution response is missing its issuer or record identifiers.");
  }
  return payload;
}

export function validateRequestedFieldValues(requestedFields, responseFields) {
  if (!Array.isArray(requestedFields)
    || requestedFields.length < 1
    || requestedFields.some((field) => !ALLOWED_FIELDS.has(field))
    || new Set(requestedFields).size !== requestedFields.length
    || !responseFields
    || typeof responseFields !== "object"
    || Array.isArray(responseFields)) {
    throw new RequestError("The signed response must include valid consented fields.");
  }

  const responseFieldIds = Object.keys(responseFields).sort();
  if (JSON.stringify(responseFieldIds) !== JSON.stringify([...requestedFields].sort())) {
    throw new RequestError("The signed response fields do not exactly match the consented scope.");
  }
  for (const [field, value] of Object.entries(responseFields)) {
    const maxLength = field === "institution" ? 180 : 500;
    if (typeof value !== "string" || !value.trim() || value.length > maxLength) {
      throw new RequestError("A requested institution field is empty or invalid.");
    }
  }
  return responseFields;
}

function normalizeValue(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
}

export function compareClaimFields(requestedFields, responseFields, record) {
  const details = record.structured_claim || {};
  const currentValues = {
    credential_title: details.role || record.title,
    institution: details.organization || details.institution,
    start_date: details.startDate,
    completion_date: details.endDate,
    exam_board: details.examBoard,
    exam_year: details.examYear ? String(details.examYear) : undefined,
    result_status: details.resultStatus,
  };
  let hasUncomparableField = false;

  for (const field of requestedFields) {
    const expected = normalizeValue(currentValues[field]);
    const actual = normalizeValue(responseFields[field]);
    if (!actual) throw new RequestError("The institution response contains an empty requested field.");
    if (!expected) {
      hasUncomparableField = true;
    } else if (expected !== actual) {
      return "discrepancy";
    }
  }
  return hasUncomparableField ? "indeterminate" : "matched";
}
