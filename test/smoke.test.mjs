import { test } from "node:test";
import assert from "node:assert/strict";
import { plan } from "../mod/fsm.js";
import { fitScale } from "../mod/room.js";

test("the mod's logic modules load outside Herdr", () => {
  const chars = new Map();
  plan(chars, [{ address: "t1", status: "working" }], 0);
  assert.equal(chars.size, 1);
  assert.ok(fitScale(900) >= 1);
});
