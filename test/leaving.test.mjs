import { test } from "node:test";
import assert from "node:assert/strict";
import { perform, plan } from "../mods/hawkthorne/fsm.js";
import { DOOR } from "../mods/hawkthorne/room.js";

const TICK = 100;
const agents = (statuses) => Object.entries(statuses).map(([address, status]) => ({ address, status }));

/** A room that has been going for a while. */
function room(statuses, ms = 20_000) {
  const r = { chars: new Map(), now: 0 };
  r.run = (next, time, each) => {
    for (const end = r.now + time; r.now < end;) { plan(r.chars, agents(next), r.now += TICK); each?.(); }
  };
  r.run(statuses, ms);
  return r;
}

for (const status of ["idle", "working", "blocked", "done"]) {
  test(`a ${status} agent that is closed walks out of the door`, () => {
    const r = room({ a: status, b: "idle" });
    const from = [...r.chars.get("a").at];
    let last = null;
    plan(r.chars, agents({ b: "idle" }), r.now += TICK);
    assert.deepEqual(r.chars.get("a").leg.from, from, "sets off from where it was");
    r.run({ b: "idle" }, 30_000, () => { const c = r.chars.get("a"); if (c) last = c.path?.at(-1) ?? c.leg.to; });
    assert.ok(!r.chars.has("a"), "gone in the end");
    assert.deepEqual(last, [DOOR.x, 250]);
  });
}

test("a closed agent's seat is free at once", () => {
  const all = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`t${i}`, "working"]));
  const r = room(all);
  const waiting = [...r.chars.values()].find((c) => !c.slot);
  const leaver = [...r.chars.values()].find((c) => c.slot), { i } = leaver.slot;
  const { [leaver.addr]: _, ...rest } = all;
  plan(r.chars, agents(rest), r.now += TICK);
  assert.equal(waiting.slot?.i, i);
});

test("an agent that comes back on its way out stays", () => {
  const r = room({ a: "working", b: "idle" });
  const c = r.chars.get("a");
  r.run({ b: "idle" }, 1000);
  r.run({ a: "working", b: "idle" }, 20_000);
  assert.equal(r.chars.get("a"), c);
  assert.ok(!c.leaving && !c.leg && c.slot?.type === "seat");
});

test("closing one of a pair frees the other", () => {
  const r = room({ a: "idle", b: "idle" });
  const [a, b] = [r.chars.get("a"), r.chars.get("b")];
  Object.assign(a, { leg: null, path: null, phase: "chat", partner: "b", next: r.now + 60_000 });
  Object.assign(b, { leg: null, path: null, phase: "chat", partner: "a", next: r.now + 60_000 });
  plan(r.chars, agents({ b: "idle" }), r.now += TICK);
  assert.equal(b.partner, null);
  assert.equal(b.phase, "stand");
});

test("an agent closed while out of sight does not come back to leave", () => {
  const r = room({ a: "idle", b: "idle" });
  const a = r.chars.get("a");
  Object.assign(a, { leg: null, path: null });
  perform(a, "vent", [{ hidden: true, ms: 5000 }], r.now);
  plan(r.chars, agents({ b: "idle" }), r.now += TICK);
  assert.ok(!r.chars.has("a"));
});
