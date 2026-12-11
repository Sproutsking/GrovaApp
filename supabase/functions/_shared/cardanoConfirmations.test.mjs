import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CARDANO_MIN_CONFIRMATIONS,
  getCardanoConfirmations,
} from "./cardanoConfirmations.ts";

test("counts the transaction's inclusion block as its first confirmation", () => {
  assert.equal(getCardanoConfirmations(120, 120), 1);
  assert.equal(getCardanoConfirmations(120, 134), CARDANO_MIN_CONFIRMATIONS);
});

test("clamps a transaction ahead of the observed tip to zero confirmations", () => {
  assert.equal(getCardanoConfirmations(121, 120), 0);
});

test("rejects missing or invalid block heights", () => {
  assert.equal(getCardanoConfirmations(undefined, 120), null);
  assert.equal(getCardanoConfirmations(120, Number.NaN), null);
  assert.equal(getCardanoConfirmations(0, 120), null);
});
