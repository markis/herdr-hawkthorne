import { test } from "node:test";
import assert from "node:assert/strict";
import { plan, poseFor } from "../mod/fsm.js";
import { CHASE_SPOT, PAINTING_SPOT, PASSAGE_SPOT } from "../mod/room.js";
import { advance, monkeyAt, newScene } from "../mod/scene.js";

const TICK = 100, MINUTE = 60_000;

/** A room with a scene; runs the clock and calls each() after every tick. */
function room(n, status, demo = false) {
  const chars = new Map(), scene = newScene(0), list = Array.from({ length: n }, (_, i) => ({ address: `m${i * 3}`, status }));
  let now = 0;
  const run = (ms, each) => {
    for (const end = now + ms; now < end;) {
      now += TICK;
      advance(scene, now, demo);
      plan(chars, list, now, scene);
      if (each?.(now) === "stop") return true;
    }
    return false;
  };
  return { chars, scene, list, run };
}

/** What the one using the passage is up to. */
const steps = ["open", "enter", "away", "close"];
const stepOf = (c) => steps.find((step) => step === (c.leg ? c.after : c.phase));
const explorer = (r) => [...r.chars.values()].find(stepOf);

test("somebody idle straightens the painting, goes through the passage and tilts it again", () => {
  const r = room(4, "idle"), seen = [];
  let opened = 0, closed = 0, wentIn = 0;
  r.run(40 * MINUTE, (now) => {
    const c = explorer(r);
    if (!c) return seen.length && "stop";
    assert.equal([...r.chars.values()].filter(stepOf).length, 1, "one at a time");
    const step = stepOf(c);
    if (seen.at(-1) !== step) seen.push(step);
    if (r.scene.open && !opened) { opened = now; assert.equal(step, "enter", "opens once it is straight"); }
    if (step === "away" && !wentIn) { wentIn = now; assert.deepEqual(c.at, PASSAGE_SPOT); }
    if (step === "close" && !closed) { closed = now; assert.equal(r.scene.puffAt, now, "comes out in a puff of smoke"); }
    if (!c.leg && (step === "open" || step === "close")) { assert.deepEqual(c.at, PAINTING_SPOT); assert.equal(poseFor(c, now), "climb"); }
  });
  assert.deepEqual(seen, steps);
  assert.ok(closed - wentIn >= 10_000 && closed - wentIn <= 20_000 + TICK, `${closed - wentIn} ms inside`);
  assert.equal(r.scene.open, false, "shut behind them");
});

test("nobody leaves their work for the painting", () => {
  const r = room(4, "working");
  r.run(60 * MINUTE, () => { assert.ok(!explorer(r)); assert.equal(r.scene.open, false); });
});

for (const status of ["blocked", "working", "done"]) {
  test(`an agent that is ${status} comes straight out of the passage, and it shuts`, () => {
    const r = room(3, "idle");
    assert.ok(r.run(60 * MINUTE, () => explorer(r)?.phase === "away" && "stop"));
    const c = explorer(r);
    r.list.find((a) => a.address === c.addr).status = status;
    r.run(TICK);
    assert.notEqual(c.phase, "away");
    assert.equal(r.scene.open, false);
    r.run(20_000);
    assert.ok(c.at[1] > 256, `out on the floor, at ${c.at}`);
  });
}

test("the passage shuts when whoever is inside is gone", () => {
  const r = room(3, "idle");
  assert.ok(r.run(60 * MINUTE, () => explorer(r)?.phase === "away" && "stop"));
  r.list.splice(r.list.findIndex((a) => a.address === explorer(r).addr), 1);
  r.run(TICK);
  assert.equal(r.scene.open, false);
});

test("nobody stands in front of the open passage", () => {
  const r = room(10, "idle", true);
  let open = 0;
  r.run(30 * MINUTE, () => {
    if (!r.scene.open) return;
    open++;
    for (const c of r.chars.values()) if (!c.leg && !stepOf(c)) assert.ok(Math.abs(c.at[0] - PASSAGE_SPOT[0]) >= 22 || c.at[1] > 290, `${c.addr} at ${c.at}`);
  });
  assert.ok(open > 100);
});

test("the monkey comes empty-handed and leaves with the spoon, the way it came", () => {
  const r = room(2, "idle"), seen = [];
  assert.ok(r.run(31 * MINUTE, () => r.scene.visit && "stop"), "visits within half an hour");
  r.run(MINUTE, (now) => {
    const m = monkeyAt(r.scene, now);
    if (m && seen.at(-1)?.step !== m.step) seen.push(m);
    return !r.scene.visit && "stop";
  });
  const looks = seen.map((m) => m.look);
  assert.deepEqual([...new Set(looks)], ["empty", "gloat", "spoon"]);
  assert.equal(looks.lastIndexOf("empty") < looks.indexOf("gloat") && looks.lastIndexOf("gloat") < looks.indexOf("spoon"), true);
  assert.deepEqual(seen[0].to, seen.at(-1).to);
});

test("one idle character gives chase as far as the vent", () => {
  const r = room(5, "idle");
  let chasers = new Set();
  for (let visits = 0; visits < 4; visits++) {
    r.run(31 * MINUTE, () => r.scene.visit && "stop");
    const now = new Set();
    r.run(30_000, () => { for (const c of r.chars.values()) if (c.after === "mope" && (c.path?.at(-1) ?? c.leg?.to ?? c.at).join() === CHASE_SPOT.join()) now.add(c.addr); });
    assert.ok(now.size <= 1);
    chasers = chasers.union(now);
  }
  assert.ok(chasers.size >= 1);
});

test("visits are rare: a few an hour at most, more often in demo mode", () => {
  const count = (demo) => {
    const r = room(2, "idle", demo);
    let visits = 0, on = false;
    r.run(60 * MINUTE, () => { if (r.scene.visit && !on) visits++; on = Boolean(r.scene.visit); });
    return visits;
  };
  const usual = count(false);
  assert.ok(usual >= 1 && usual <= 5, `${usual} an hour`);
  assert.ok(count(true) > 40);
});
