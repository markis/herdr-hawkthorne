import { test } from "node:test";
import assert from "node:assert/strict";
import { portrait } from "../sidebar/faces.js";
import { patch } from "../tools/make-sidebar.mjs";

const SOURCE = `import { h_flex } from "gpui-base";
    const pic = appIcon(a.program, 15, t);
    const pic = appIcon(k.program, 14, t);
`;

test("the patch puts faces on agents and helpers", () => {
  const out = patch(SOURCE);
  assert.match(out, /import \{ portrait \} from "\.\/faces\.js";/);
  assert.match(out, /portrait\(a\.address, /);
  assert.match(out, /portrait\(k\.address, /);
});

test("the patch refuses a sidebar it doesn't recognise", () => {
  assert.throws(() => patch(SOURCE.replace("k.program, 14", "k.program, 16")), /Herdr's sidebar has changed/);
  assert.throws(() => patch(SOURCE + SOURCE), /found 2/);
});

test("an agent nobody plays keeps its program icon", () => {
  globalThis.herdr = { shared: { "hawkthorne.cast": { t1: "shirley" } } };
  const icon = { calls: [] };
  assert.equal(portrait("t2", icon), icon);
  assert.match(JSON.stringify(portrait("t1", icon).calls.map(([n, a]) => [n, a?.calls])), /size/);
  globalThis.herdr = {};
  assert.equal(portrait("t1", icon), icon);
});
