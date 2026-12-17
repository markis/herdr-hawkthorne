import { test } from "node:test";
import assert from "node:assert/strict";
import { ACTS, direct, start } from "../mods/hawkthorne/acts.js";
import { onFurniture, plan, poseFor, speech } from "../mods/hawkthorne/fsm.js";
import { looks } from "../mods/hawkthorne/looks.js";
import { CHASE_SPOT, COUCH_SPOTS, PAINTING_SPOT, PASSAGE_SPOT } from "../mods/hawkthorne/room.js";
import { advance, monkeyAt, newScene } from "../mods/hawkthorne/scene.js";

const TICK = 100, MINUTE = 60_000;
const CAST = ["troy", "abed", "dean", "leonard", "chang", "jeff"];

/** A room with a show on; runs the clock and calls each() after every tick. */
function room(n = CAST.length, status = "idle", demo = false) {
  const chars = new Map(), scene = newScene(0), list = Array.from({ length: n }, (_, i) => ({ address: `m${i * 3}`, status }));
  const r = { chars, scene, list, now: 0, char: (who) => [...chars.values()].find((c) => c.char === who) };
  r.tick = () => {
    r.now += TICK;
    advance(scene, r.now, demo);
    plan(chars, list, r.now);
    [...chars.values()].forEach((c) => { c.char ??= CAST[Number(c.addr.slice(1)) / 3 % CAST.length]; });
    direct(chars, scene, r.now);
  };
  r.run = (ms, each) => {
    for (const end = r.now + ms; r.now < end;) { r.tick(); if (each?.(r.now) === "stop") return true; }
    return false;
  };
  return r;
}

/** A room where `name` has just begun, everyone having come to rest first. */
function playing(name) {
  const r = room();
  r.scene.actAt = Infinity;
  r.run(20_000);
  for (let tries = 0; tries < 3000; tries++) {
    r.tick();
    if (start(name, { chars: r.chars, scene: r.scene, now: r.now, demo: false })) { r.scene.act = name; return r; }
  }
  return assert.fail(`${name} never found its players`);
}
const players = (r) => [...r.chars.values()].filter((c) => c.act);

for (const name of Object.keys(ACTS)) {
  test(`${name}: plays to its end and leaves everyone on the floor`, () => {
    const r = playing(name), began = r.now;
    assert.ok(r.run(90_000, () => r.scene.act === null && "stop"), "is over within a minute and a half");
    assert.ok(r.now - began > 2000);
    for (const c of r.chars.values()) {
      assert.deepEqual([c.act, c.script, c.hidden, c.peek].map(Boolean), [false, false, false, false], c.char);
      assert.ok(c.leg || c.phase !== "stand" || (!onFurniture(c.at) && c.at[1] >= 256 && c.at[0] >= 60), `${c.char} at ${c.at}`);
    }
    assert.equal(r.scene.open, false);
  });

  test(`${name}: whoever is called away is in plain sight at once, whenever that is`, () => {
    for (const status of ["blocked", "working", "done"]) {
      for (let after = 0; after < 30_000; after += 1300) {
        const r = playing(name);
        r.run(after);
        for (const { addr } of players(r).slice(0, 2)) {
          r.list.find((a) => a.address === addr).status = status;
          r.tick();
          const c = r.chars.get(addr);
          assert.deepEqual([c.act, c.hidden, c.peek, c.say].map(Boolean), [false, false, false, false], `${c.char} ${status} after ${after} ms`);
          r.run(15_000);
          assert.ok(c.at[1] >= 256 && !onFurniture(c.at), `${c.char} ${status} after ${after} ms ends up at ${c.at}`);
        }
      }
    }
  });
}

test("an act ends even if the window is hidden in the middle of it, when nothing ticks", () => {
  for (const name of Object.keys(ACTS)) {
    for (let after = 200; after < 24_000; after += 1400) {
      const r = playing(name);
      r.run(after);
      r.now += 10 * MINUTE;
      assert.ok(r.run(90_000, () => r.scene.act === null && "stop"), `${name} is stuck, hidden after ${after} ms`);
    }
  }
});

test("only the idle play, and an act needs enough of them", () => {
  const r = room(6, "working");
  r.run(90 * MINUTE, () => assert.equal(players(r).length, 0));
  const two = room(2);
  two.scene.actAt = Infinity;
  two.run(20_000);
  for (const name of ["lava", "seek"]) assert.equal(start(name, { chars: two.chars, scene: two.scene, now: two.now, demo: false }), false);
});

test("one act at a time, a few minutes apart, and never the same twice running", () => {
  const r = room(), seen = [];
  let ended = 0;
  r.run(4 * 60 * MINUTE, (now) => {
    const acts = new Set(players(r).map((c) => c.act));
    assert.ok(acts.size <= 1, [...acts].join());
    if (r.scene.act && seen.at(-1)?.act !== r.scene.act) {
      assert.ok(now - ended >= 4 * MINUTE, `${r.scene.act} ${now - ended} ms after the last`);
      seen.push({ act: r.scene.act });
    }
    if (r.scene.act) ended = now;
  });
  assert.ok(seen.length >= 20 && seen.length <= 60, `${seen.length} in four hours`);
  assert.equal(new Set(seen.map((s) => s.act)).size, Object.keys(ACTS).length, "all of them come round");
});

test("nobody in an act is drawn into a chat, so every act comes to an end", () => {
  for (const seed of [0, 977, 5001, 31]) {
    const r = room(6, "idle", true);
    r.scene.seed = seed;
    let began = 0, act = null;
    r.run(60 * MINUTE, (now) => {
      if (r.scene.act !== act) { act = r.scene.act; began = now; }
      assert.ok(!act || now - began < 90_000, `${act} is stuck, seed ${seed}`);
      for (const c of players(r)) assert.equal(c.leg ? c.after : c.phase, "act", `${c.char} in ${c.act}`);
    });
  }
});

test("demo mode keeps them coming", () => {
  const r = room(6, "idle", true), seen = new Set();
  r.run(30 * MINUTE, () => { if (r.scene.act) seen.add(r.scene.act); });
  assert.equal(seen.size, Object.keys(ACTS).length);
});

test("every line in an act fits a bubble", () => {
  const said = new Set();
  for (const name of Object.keys(ACTS)) {
    const r = playing(name);
    r.run(60_000, () => { for (const c of players(r)) { const line = speech(c, r.now); if (line) said.add(line); } return r.scene.act === null && "stop"; });
  }
  assert.ok(said.size >= 8);
  for (const line of said) assert.ok(line.split("\n").length <= 2 && line.split("\n").every((row) => row.length <= 16), JSON.stringify(line));
});

test("passage: straighten the painting, go in, come out in smoke and tilt it again", () => {
  const r = playing("passage"), [c] = players(r), seen = [];
  const note = (what) => { if (seen.at(-1) !== what) seen.push(what); };
  r.run(60_000, (now) => {
    if (c.act !== "passage") return "stop";
    if (!c.leg && poseFor(c, now) === "climb") { assert.deepEqual(c.at, PAINTING_SPOT); note(r.scene.open ? "tilting" : "straightening"); }
    if (c.hidden) { assert.deepEqual(c.at, PASSAGE_SPOT); assert.ok(r.scene.open); note("inside"); }
  });
  assert.deepEqual(seen, ["straightening", "inside", "tilting"]);
  assert.ok(r.scene.puffAt > 0);
  r.tick();
  assert.equal(r.scene.open, false);
});

test("nobody stands in front of the open passage", () => {
  const r = room(13, "idle", true);
  let open = 0;
  r.run(60 * MINUTE, () => {
    if (!r.scene.open) return;
    open++;
    for (const c of r.chars.values()) if (!c.leg && !c.act) assert.ok(Math.abs(c.at[0] - PASSAGE_SPOT[0]) >= 22 || c.at[1] > 290, `${c.addr} at ${c.at}`);
  });
  assert.ok(open > 100);
});

test("monkey: comes empty-handed, leaves with the spoon the way it came, and one gives chase", () => {
  const r = playing("monkey"), seen = [], chasers = new Set();
  r.run(60_000, (now) => {
    const m = monkeyAt(r.scene, now);
    if (m && seen.at(-1)?.step !== m.step) seen.push(m);
    for (const c of players(r)) { chasers.add(c.addr); assert.ok(m?.look !== "empty"); if (!c.leg) assert.deepEqual(c.at, CHASE_SPOT); }
    return r.scene.act === null && "stop";
  });
  assert.deepEqual([...new Set(seen.map((m) => m.look))], ["empty", "gloat", "spoon"]);
  assert.deepEqual(seen[0].to, seen.at(-1).to);
  assert.equal(chasers.size, 1);
});

test("lava: all but one end up on the couches together", () => {
  const r = playing("lava"), all = players(r);
  let most = 0;
  r.run(13_000, () => { most = Math.max(most, all.filter((c) => !c.leg && COUCH_SPOTS.some((s) => s.join() === c.at.join())).length); });
  assert.ok(all.length >= 4);
  assert.equal(most, Math.min(all.length - 1, COUCH_SPOTS.length));
});

test("vent: in on the left, out on the right", () => {
  const r = playing("vent"), [c] = players(r), xs = [];
  r.run(60_000, () => { if (c.hidden) xs.push(c.at[0]); if (c.act && !c.hidden && xs.length) xs.push(c.leg?.from[0] ?? c.at[0]); return !c.act && "stop"; });
  assert.ok(xs[0] < 60 && xs.at(-1) > 400);
});

test("seek: the count is heard out before anyone is found", () => {
  const r = playing("seek"), heard = [];
  r.run(60_000, (now) => {
    for (const c of players(r)) { const line = speech(c, now); if (line && heard.at(-1) !== line) heard.push(line); }
    if (heard.at(-1) === "5...") assert.ok(players(r).filter((c) => c.peek).length >= 1, "somebody is behind the couch");
    return r.scene.act === null && "stop";
  });
  assert.deepEqual(heard, ["1...", "2...", "3...", "4...", "5...", "Found you!"]);
});

test("handshake: Troy and Abed, face to face and in time", () => {
  const r = playing("handshake"), [troy, abed] = [r.char("troy"), r.char("abed")];
  let shakes = 0;
  r.run(30_000, (now) => {
    if (!troy.act || !abed.act) return "stop";
    if (poseFor(troy, now) !== "punch") return;
    shakes++;
    assert.equal(poseFor(abed, now), "punch");
    assert.notEqual(troy.dir, abed.dir);
    assert.ok(Math.abs(troy.at[0] - abed.at[0]) <= 34);
  });
  assert.ok(shakes > 4);
});

test("pottery: the wheel is there while somebody is at it, and the first pot collapses", () => {
  const r = playing("pottery"), [c] = players(r), seen = [];
  r.run(60_000, () => { if (c.prop && seen.at(-1) !== c.prop.name) seen.push(c.prop.name); return !c.act && "stop"; });
  assert.deepEqual(seen.slice(0, 3), ["potterywheel", "potterywheelfail", "potterywheel"]);
  assert.equal(c.prop, null);
});

test("basketball: one ball, three shots each, and the better shot celebrates", () => {
  const r = playing("basketball"), two = players(r), shots = new Map(two.map((c) => [c, []]));
  const ended = new Map();
  r.run(60_000, (now) => {
    assert.ok(two.filter((c) => c.prop || (c.ball && (now < c.ball.t1 || !c.made))).length <= 1, "one ball at a time");
    for (const c of two) {
      if (c.ball && !shots.get(c).some((b) => b.t0 === c.ball.t0)) shots.get(c).push({ t0: c.ball.t0, made: c.made });
      if (c.act && !c.leg) ended.set(c, poseFor(c, now));
    }
    return r.scene.act === null && "stop";
  });
  const [a, b] = two.map((c) => shots.get(c));
  assert.deepEqual([a.length, b.length], [3, 3]);
  const score = (s) => s.filter((x) => x.made).length, [winner, loser] = score(a) >= score(b) ? two : [two[1], two[0]];
  assert.deepEqual([ended.get(winner), ended.get(loser)], score(a) === score(b) ? ["jump", "jump"] : ["dance", "depressed"]);
  assert.ok(two.every((c) => c.ball === null));
});

test("chicken: brought in through the door, and everyone gets some", () => {
  const r = playing("chicken"), all = players(r), had = new Map();
  r.run(60_000, () => { for (const c of all) if (c.prop) had.set(c.char, c.prop.name); return r.scene.act === null && "stop"; });
  assert.equal(had.size, all.length);
  assert.equal([...had.values()].filter((name) => name === "chicken").length, 1);
});

test("passage: about half come back changed, for a few minutes, through any change of status", () => {
  let changed = 0;
  for (let i = 0; i < 40; i++) {
    const r = room();
    r.scene.actAt = Infinity;
    r.run(20_000 + i * i * 300);
    assert.ok(r.run(60_000, () => start("passage", { chars: r.chars, scene: r.scene, now: r.now, demo: false }) && "stop"));
    const [c] = players(r);
    r.run(60_000, () => { if (c.hidden) assert.equal(looks(c, r.now, false), c.char); return !c.act && "stop"; });
    if (looks(c, r.now, false) === c.char) continue;
    changed++;
    assert.equal(looks(c, r.now, false), `${c.char}-potion`);
    r.list.find((a) => a.address === c.addr).status = "working";
    r.run(2 * MINUTE);
    assert.equal(looks(c, r.now, false), `${c.char}-potion`);
    r.run(2 * MINUTE);
    assert.equal(looks(c, r.now, false), c.char, "it wears off");
  }
  assert.ok(changed >= 10 && changed <= 30, `${changed} of 40`);
});

test("dean: a new outfit for every entrance, put on out of sight, until he has worn them all", () => {
  const r = room(), worn = [];
  r.run(20_000);
  r.scene.actAt = Infinity; // only the entrances started here
  for (let i = 0; i < 8; i++) {
    assert.ok(r.run(10 * MINUTE, () => start("dean", { chars: r.chars, scene: r.scene, now: r.now, demo: false }) && "stop"));
    const [c] = players(r), before = looks(c, r.now, false);
    r.run(60_000, () => { if (c.hidden) assert.equal(looks(c, r.now, false), before); return !c.act && "stop"; });
    worn.push(looks(c, r.now, false));
    r.run(4 * MINUTE);
    assert.equal(looks(c, r.now, false), "dean", "it comes off");
  }
  assert.equal(new Set(worn.slice(0, 7)).size, 7, worn.join());
  assert.ok(!worn.includes("dean"));
  assert.equal(worn[7], worn[0]);
});
