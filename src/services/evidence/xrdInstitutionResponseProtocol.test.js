/** @jest-environment node */

import {
  compareClaimFields,
  validateRequestedFieldValues,
  validateSignedResponse,
} from "../../../supabase/functions/xrd-institution-response/protocol.js";

const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

async function signResponse(privateKey, payload, header = { alg: "EdDSA", typ: "JWT" }) {
  const encodedHeader = encode(header);
  const encodedPayload = encode(payload);
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = await crypto.subtle.sign(
    { name: "Ed25519" },
    privateKey,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${Buffer.from(signature).toString("base64url")}`;
}

describe("XRC institution response protocol", () => {
  let privateKey;
  let publicKeyJwk;

  beforeAll(async () => {
    global.crypto = require("crypto").webcrypto;
    const keyPair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
    privateKey = keyPair.privateKey;
    publicKeyJwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
  });

  it("accepts a correctly signed, audience-bound response within its validity window", async () => {
    const now = 1_700_000_000;
    const payload = {
      iss: "sample-institution",
      aud: "xeevia-xrd",
      request_id: "request-1",
      record_id: "record-1",
      iat: now,
      exp: now + 300,
      fields: { credential_title: "Bachelor of Science" },
    };
    const token = await signResponse(privateKey, payload);

    await expect(validateSignedResponse(token, publicKeyJwk, now)).resolves.toMatchObject(payload);
  });

  it("rejects tampered, expired, or wrongly-audienced signatures", async () => {
    const now = 1_700_000_000;
    const basePayload = {
      iss: "sample-institution",
      aud: "xeevia-xrd",
      request_id: "request-1",
      record_id: "record-1",
      iat: now,
      exp: now + 300,
      fields: { credential_title: "Bachelor of Science" },
    };
    const goodToken = await signResponse(privateKey, basePayload);
    const wrongAudience = await signResponse(privateKey, { ...basePayload, aud: "another-service" });
    const expired = await signResponse(privateKey, { ...basePayload, exp: now });
    const otherKeyPair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
    const otherPublicKeyJwk = await crypto.subtle.exportKey("jwk", otherKeyPair.publicKey);

    await expect(validateSignedResponse(goodToken, otherPublicKeyJwk, now))
      .rejects.toThrow("signature is invalid");
    await expect(validateSignedResponse(expired, publicKeyJwk, now))
      .rejects.toThrow("expired or has an invalid time window");
    await expect(validateSignedResponse(wrongAudience, publicKeyJwk, now))
      .rejects.toThrow("not issued for XRC");
  });

  it("rejects extra signed claims rather than accepting unrequested student data", async () => {
    const now = 1_700_000_000;
    const token = await signResponse(privateKey, {
      iss: "sample-institution",
      aud: "xeevia-xrd",
      request_id: "request-1",
      record_id: "record-1",
      iat: now,
      exp: now + 300,
      fields: { credential_title: "Bachelor of Science" },
      student_number: "should-not-be-collected",
    });

    await expect(validateSignedResponse(token, publicKeyJwk, now))
      .rejects.toThrow("outside the institution response protocol");
  });

  it("accepts only the exact consented fields and bounded non-empty values", () => {
    expect(validateRequestedFieldValues(["institution"], { institution: "North Valley University" }))
      .toEqual({ institution: "North Valley University" });
    expect(() => validateRequestedFieldValues(["institution"], {
      institution: "North Valley University",
      completion_date: "2024-06-01",
    })).toThrow("do not exactly match the consented scope");
    expect(() => validateRequestedFieldValues(["institution"], { institution: "" }))
      .toThrow("empty or invalid");
  });

  it("keeps matched, discrepant, and uncomparable claims distinct", () => {
    const record = {
      title: "Bachelor of Science",
      structured_claim: { organization: "North Valley University", endDate: "2024-06-01" },
    };
    expect(compareClaimFields(
      ["credential_title", "institution", "completion_date"],
      {
        credential_title: "Bachelor of Science",
        institution: "North Valley University",
        completion_date: "2024-06-01",
      },
      record,
    )).toBe("matched");
    expect(compareClaimFields(
      ["institution"],
      { institution: "Another University" },
      record,
    )).toBe("discrepancy");
    expect(compareClaimFields(
      ["start_date"],
      { start_date: "2020-09-01" },
      record,
    )).toBe("indeterminate");
  });
});
