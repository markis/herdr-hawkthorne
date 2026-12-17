import { test } from "node:test";
import assert from "node:assert/strict";
import { CAST } from "../mods/hawkthorne/assets/characters/data.js";
import { assignCast } from "../mods/hawkthorne/cast.js";
import { hash, plan } from "../mods/hawkthorne/fsm.js";

const N = CAST.length;

/** The nth address whose hashed character is CAST[i]. */
function addr(i, nth = 0) {
  for (let k = 0; ; k++) if (hash(`t${k}`) % N === i && nth-- === 0) return `t${k}`;
}

/** A room that shows each successive agent list one second after the last. */
function room() {
  const chars = new Map();
  let now = 0;
  return (...addrs) => {
    plan(chars, addrs.map((address) => ({ address, status: "working" })), now += 1000);
    assignCast(chars);
    return Object.fromEntries([...chars].map(([a, c]) => [a, c.char]));
  };
}

const everyone = Array.from({ length: N }, (_, i) => addr(i));

test("an agent keeps its character when the one it collided with exits", () => {
  const show = room(), a = addr(3), b = addr(3, 1);
  const before = show(a, b);
  assert.notEqual(before[a], before[b]);
  assert.equal(show(b)[b], before[b]);
});

test("an agent keeps its character when a colliding agent arrives ahead of it in the list", () => {
  const show = room(), a = addr(3), b = addr(3, 1);
  const before = show(b);
  const after = show(a, b);
  assert.equal(after[b], before[b]);
  assert.equal(after[a], CAST[4][0]);
});

test("the next unused character wraps around the end of the cast", () => {
  const a = addr(N - 1), b = addr(N - 1, 1);
  assert.deepEqual(room()(a, b), { [a]: CAST[N - 1][0], [b]: CAST[0][0] });
});

test("an exited agent's character becomes available again", () => {
  const show = room(), a = addr(3), b = addr(3, 1), c = addr(3, 2);
  show(a, b);
  show(b);
  assert.equal(show(b, c)[c], CAST[3][0]);
});

test("a collision never displaces another newcomer from its hashed character", () => {
  const a = addr(3), b = addr(3, 1), c = addr(4);
  for (const list of [[a, b, c], [a, c, b], [c, a, b]]) {
    assert.deepEqual(room()(...list), { [a]: CAST[3][0], [b]: CAST[5][0], [c]: CAST[4][0] });
  }
});

test("a full cast has no repeats", () => {
  const crowd = Array.from({ length: N }, (_, k) => addr(3, k));
  assert.equal(new Set(Object.values(room()(...crowd))).size, N);
});

test("agents beyond the cast size repeat characters without reassigning anyone", () => {
  const show = room(), extra = [addr(3, 1), addr(7, 1)];
  const before = show(...everyone);
  const full = show(...extra, ...everyone);
  for (const a of everyone) assert.equal(full[a], before[a]);
  for (const a of extra) assert.ok(CAST.some(([key]) => key === full[a]));
  const rest = everyone.slice(5);
  const after = show(...rest, ...extra);
  for (const a of [...rest, ...extra]) assert.equal(after[a], full[a]);
});
