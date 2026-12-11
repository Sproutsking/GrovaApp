# XRC institution response protocol

This endpoint accepts an institution response only after the institution has been configured in `xrd_institutions` with its Ed25519 public JWK and activated by a trusted operator. The registry starts empty. No school login, institution API, or request dispatch is configured by this foundation.

## Submission

Send `POST /functions/v1/xrd-institution-response` with a JSON body containing one `signed_response` compact JWS. The JWS must use `alg: "EdDSA"` and may use `typ: "JWT"`. It must be signed by the active institution's registered private key.

The decoded payload must contain exactly these claims:

```json
{
  "iss": "configured-institution-id",
  "aud": "xeevia-xrd",
  "request_id": "consented-request-uuid",
  "record_id": "education-record-uuid",
  "iat": 1700000000,
  "exp": 1700000300,
  "fields": {
    "credential_title": "Value returned by the institution"
  }
}
```

`fields` must contain every field in the request's consented scope and no others. Supported field IDs are `credential_title`, `institution`, `start_date`, `completion_date`, `exam_board`, `exam_year`, and `result_status`; the database limits which fields may be requested for each education level. Values must be non-empty strings. The response is accepted only for an unexpired, incomplete request belonging to the signing institution. JWS lifetime is limited to ten minutes, with a small clock-skew allowance.

The endpoint validates the signature and scope, compares the returned values with the corresponding Education claim fields, saves the private response and event history, and attaches private institutional evidence to that claim. A mismatch or insufficient claim detail is recorded distinctly; neither changes the claim into a whole-record verified state.

## Education categories

Each Education record is categorized as Primary, Secondary, or Tertiary. A profile can have one published Primary record and one published Secondary record; Tertiary records can be repeated. Legacy records remain uncategorized until their owner assigns a category. Requestable fields are limited by category, and the owner must consent to the exact fields for each request.

Uploading a document or writing a claim does not verify it. Until an authorized source integration is configured, the source directory remains empty and no request is transmitted.

Institution records must list the education levels they actually support and a source type (`institution`, `exam_board`, or `school_registry`). The registry has no seeded partners. A source must have a documented, authorized connection before it is activated; listing a board such as WAEC does not imply a partnership, free access, or a request dispatch path.
