import { test } from "node:test";
import assert from "node:assert/strict";
import { portrait } from "../window/faces.js";
import { MODS, patch } from "../tools/patch-herdr.mjs";

/** A file with every line a mod's patches look for. */
const sourceOf = (mod) => mod.patches.map(([find]) => find).join("\n");

for (const mod of MODS) {
  test(`${mod.name}: every patch lands, and only once`, () => {
    const out = patch(sourceOf(mod), mod);
    for (const [find, put] of mod.patches) {
      if (put) assert.ok(out.includes(put));
      if (!put.includes(find)) assert.ok(!out.includes(find), find);
    }
  });

  test(`${mod.name}: a Herdr that has changed is refused`, () => {
    const [first] = mod.patches[0];
    assert.throws(() => patch(sourceOf(mod).replace(first, ""), mod), /has changed.*found 0/s);
    assert.throws(() => patch(sourceOf(mod) + first, mod), /has changed.*found 2/s);
  });
}

test("an agent nobody plays keeps its program icon", () => {
  globalThis.herdr = { shared: { "hawkthorne.cast": { t1: "shirley" } } };
  const icon = { calls: [] };
  assert.equal(portrait("t2", icon), icon);
  assert.notEqual(portrait("t1", icon), icon);
  globalThis.herdr = {};
  assert.equal(portrait("t1", icon), icon);
});
