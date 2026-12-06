import assert from "node:assert/strict";
import { test } from "node:test";
import { getAllowedPaymentCallbackUrl } from "./paymentCallback.ts";

test("accepts the canonical app callback and strips caller-supplied query data", () => {
  assert.equal(
    getAllowedPaymentCallbackUrl("https://app.xeevia.com/wallet?next=https://evil.example#fragment"),
    "https://app.xeevia.com/wallet",
  );
});

test("accepts explicitly configured HTTPS callback origins", () => {
  assert.equal(
    getAllowedPaymentCallbackUrl(
      "https://staging.xeevia.com/payment",
      "https://staging.xeevia.com,https://preview.xeevia.com",
    ),
    "https://staging.xeevia.com/payment",
  );
});

test("rejects untrusted, deceptive, credentialed, and non-HTTPS callbacks", () => {
  for (const callback of [
    "https://app.xeevia.com.evil.example/",
    "https://evil.example/?next=https://app.xeevia.com",
    "https://app.xeevia.com@evil.example/",
    "http://app.xeevia.com/",
    "not a URL",
  ]) {
    assert.equal(getAllowedPaymentCallbackUrl(callback), null, callback);
  }
});

test("does not allow configured callback origins to include paths or wildcard hosts", () => {
  assert.equal(
    getAllowedPaymentCallbackUrl("https://staging.xeevia.com/", "https://staging.xeevia.com/path"),
    null,
  );
});
