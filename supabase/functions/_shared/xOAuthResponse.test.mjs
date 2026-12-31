import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyRefreshFailure } from "./xOAuthResponse.ts";

test("requires user authorization again only for an invalid refresh grant", () => {
  assert.equal(classifyRefreshFailure(400, { error: "invalid_grant" }).kind, "reauthorization");
  assert.equal(classifyRefreshFailure(401, { error: "invalid_client" }).kind, "provider_error");
  assert.equal(classifyRefreshFailure(429, { error: "rate_limit_exceeded" }).kind, "provider_error");
  assert.equal(classifyRefreshFailure(503, {}).kind, "provider_error");
});

test("rejects successful refresh responses that do not contain an access token", () => {
  assert.equal(classifyRefreshFailure(200, {}).kind, "invalid_response");
  assert.equal(classifyRefreshFailure(200, { access_token: "token" }), null);
});
