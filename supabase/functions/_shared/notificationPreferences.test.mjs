import assert from "node:assert/strict";
import { test } from "node:test";
import { isNotificationPreferenceEnabled } from "./notificationPreferences.ts";

test("missing notification preferences use the enabled default", () => {
  assert.equal(isNotificationPreferenceEnabled(undefined), true);
  assert.equal(isNotificationPreferenceEnabled(null), true);
  assert.equal(isNotificationPreferenceEnabled(true), true);
});

test("an explicit opt-out remains disabled", () => {
  assert.equal(isNotificationPreferenceEnabled(false), false);
  assert.equal(isNotificationPreferenceEnabled("true"), false);
});
