import { test } from "node:test";
import assert from "node:assert/strict";
import { newChar, plan, poseFor, startLeg } from "../mods/hawkthorne/fsm.js";
import { COUCH, FURNITURE, SEATS, WANDER } from "../mods/hawkthorne/room.js";

const TICK = 50;
const MAX_STEP = (62 * TICK) / 1000 + 0.01; // walking speed × tick

const agents = (statuses) => Object.entries(statuses).map(([address, status]) => ({ address, status }));

/** Where a character is on screen at `now`. */
function posAt(c, now) {
  if (!c.leg) return [...c.at];
  const { from, to, t0, t1 } = c.leg;
  const p = Math.min(1, (now - t0) / (t1 - t0));
  return [from[0] + (to[0] - from[0]) * p, from[1] + (to[1] - from[1]) * p];
}

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const near = (a, b, msg) => assert.ok(gap(a, b) < 0.01, `${msg}: ${a} vs ${b}`);
const onCouch = ([x, y]) => x > COUCH.x && x < COUCH.x + 2 * COUCH.w && y > COUCH.y && y < COUCH.y + COUCH.h;
const seatOf = (c) => SEATS.findIndex((s) => gap(c.at, [s.x, s.y]) < 0.01);

/** Ticks plan() from `now` until `done()` holds; returns the time it did. */
function runUntil(chars, statuses, now, done, limit = 60_000) {
  for (let t = now; t <= now + limit; t += TICK) {
    plan(chars, agents(statuses), t);
    if (done(t)) return t;
  }
  assert.fail(`condition not reached within ${limit} ms`);
}

for (const [first, second] of [
  ["working", "blocked"], ["working", "idle"], ["working", "done"], ["done", "working"], ["done", "blocked"], ["done", "idle"],
]) {
  test(`${first} → ${second} mid-walk continues from where the character is`, () => {
    const chars = new Map();
    plan(chars, agents({ a: first }), 0);
    const c = chars.get("a");
    const mid = c.leg.t1 / 2;
    const before = posAt(c, mid);
    assert.ok(gap(before, c.at) > 10, "the character is visibly under way");
    plan(chars, agents({ a: second }), mid);
    near(posAt(c, mid), before, "position at the change");
  });
}

test("a status change after a leg's end, before the next plan, starts from the leg's end", () => {
  const chars = new Map();
  plan(chars, agents({ a: "working" }), 0);
  const c = chars.get("a");
  const { to, t1 } = c.leg;
  plan(chars, agents({ a: "blocked" }), t1 + 500);
  near(posAt(c, t1 + 500), to, "position");
});

test("a hop interrupted over the couch continues from there and reaches a table", () => {
  for (let n = 0; n < 200; n++) {
    const chars = new Map();
    const id = `h${n}`;
    let t = 0;
    for (; t < 60_000 && !chars.get(id)?.leg?.hop; t += TICK) plan(chars, agents({ [id]: "idle" }), t);
    const c = chars.get(id);
    if (!c.leg?.hop) continue;
    while (t < c.leg.t1 && !onCouch(posAt(c, t))) t += TICK;
    if (t >= c.leg.t1) continue;
    const before = posAt(c, t);
    plan(chars, agents({ [id]: "working" }), t);
    near(posAt(c, t), before, "position at the change");
    assert.equal(c.leg.hop, false);
    runUntil(chars, { [id]: "working" }, t, () => !c.leg);
    assert.notEqual(seatOf(c), -1);
    return;
  }
  assert.fail("no character hopped onto the couch");
});

for (const [name, from, to] of [
  ["from beside the couch to its front", [476, 284], [535, 320]],
  ["from beside the couch to behind it", [476, 284], [605, 262]],
  ["from in front of the couch to a table", [615, 320], [SEATS[3].x, SEATS[3].y]],
]) {
  test(`a walk ${name} goes around it`, () => {
    const chars = new Map();
    const c = { ...newChar("a", 0), at: from, status: "working", slot: { type: "seat", i: 3 } };
    chars.set("a", c);
    startLeg(c, to, "stand", 0);
    runUntil(chars, { a: "working" }, 0, (t) => {
      assert.ok(!onCouch(posAt(c, t)), `on the couch at ${posAt(c, t)}`);
      return !c.leg;
    });
    near(c.at, to, "destination");
  });
}

const crew = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`w${i}`, "working"]));

test("a waiting worker takes a freed table, and nobody seated moves", () => {
  for (const waiting of ["first", "last"]) {
    const chars = new Map();
    const all = crew(SEATS.length + 1);
    let t = runUntil(chars, all, 0, () => [...chars.values()].every((c) => !c.leg));
    const spare = [...chars.values()].find((c) => seatOf(c) === -1);
    const seated = [...chars.values()].filter((c) => c !== spare);
    assert.equal(new Set(seated.map(seatOf)).size, SEATS.length);
    const leaver = seated[1];
    const freed = seatOf(leaver);
    const statuses = { ...all, [leaver.addr]: "idle" };
    delete statuses[spare.addr];
    const list = waiting === "first" ? { [spare.addr]: "working", ...statuses } : { ...statuses, [spare.addr]: "working" };
    t += TICK;
    plan(chars, agents(list), t);
    assert.ok(spare.leg, "sets off as soon as the table is free");
    const { t0, t1 } = spare.leg;
    plan(chars, agents(list), t + TICK);
    assert.deepEqual([spare.leg.t0, spare.leg.t1], [t0, t1], "the walk is not restarted");
    const still = seated.filter((c) => c !== leaver);
    const spots = still.map((c) => [...c.at]);
    runUntil(chars, list, t + 2 * TICK, () => {
      still.forEach((c, i) => assert.ok(!c.leg && gap(c.at, spots[i]) === 0, "a seated worker moved"));
      return !spare.leg;
    });
    assert.equal(seatOf(spare), freed);
    assert.equal(poseFor(spare, t), SEATS[freed].pose);
  }
});

test("a table freed by a closed agent goes to one waiting worker, even mid-walk", () => {
  const chars = new Map();
  const all = crew(SEATS.length + 2);
  plan(chars, agents(all), 0);
  const waiting = [...chars.values()].filter((c) => !c.slot);
  assert.equal(waiting.length, 2);
  const before = waiting.map((c) => posAt(c, 400));
  delete all.w0;
  plan(chars, agents(all), 400);
  waiting.forEach((c, i) => near(posAt(c, 400), before[i], "position at the claim"));
  runUntil(chars, all, 450, () => [...chars.values()].every((c) => !c.leg));
  const seats = [...chars.values()].map(seatOf).filter((i) => i !== -1);
  assert.equal(seats.length, SEATS.length);
  assert.equal(new Set(seats).size, SEATS.length);
});

test("waiting workers stand still while every table is taken", () => {
  const chars = new Map();
  const all = crew(SEATS.length + 2);
  const t = runUntil(chars, all, 0, () => [...chars.values()].every((c) => !c.leg));
  for (let k = 1; k < 200; k++) {
    plan(chars, agents(all), t + k * TICK);
    assert.ok([...chars.values()].every((c) => !c.leg));
  }
});

test("a blocked worker without a table does not claim one", () => {
  const chars = new Map();
  const all = crew(SEATS.length + 1);
  plan(chars, agents(all), 0);
  const spare = [...chars.values()].find((c) => !c.slot);
  all[spare.addr] = "blocked";
  plan(chars, agents(all), 100);
  for (const k of Object.keys(all)) if (k !== spare.addr) all[k] = "idle";
  plan(chars, agents(all), 200);
  assert.equal(spare.leg, null);
  assert.equal(poseFor(spare, 200), "idle");
});

/** Runs until the character dances; returns [start, end] of the dance. */
function dance(chars, statuses, c, now) {
  const start = runUntil(chars, statuses, now, (t) => poseFor(c, t) === "dance", 20_000);
  const end = runUntil(chars, statuses, start, (t) => poseFor(c, t) !== "dance", 20_000);
  return [start, end];
}

test("the done dance runs about 4.6 s from arrival, then the character stands", () => {
  // every address picks its own spot, so cover near and far ones
  for (let n = 0; n < 12; n++) {
    const chars = new Map();
    const id = `d${n}`;
    const t = runUntil(chars, { [id]: "working" }, 0, () => chars.get(id).leg === null);
    const c = chars.get(id);
    plan(chars, agents({ [id]: "done" }), t + TICK);
    assert.ok(c.leg);
    const [start, end] = dance(chars, { [id]: "done" }, c, t + TICK);
    assert.ok(Math.abs(end - start - 4600) <= TICK, `danced ${end - start} ms`);
    assert.equal(poseFor(c, end), "idle");
  }
});

test("with no clear spot to walk to, the dance starts at once", () => {
  const chars = new Map();
  // bystanders shoulder to shoulder along both rows leave no room
  const statuses = { d: "done" };
  const row = (y) => Array.from({ length: 60 }, (_, i) => [60 + i * 10, y]);
  [...row(WANDER[0][1]), ...row(WANDER.at(-1)[1])].forEach((at, i) => {
    statuses[`b${i}`] = "blocked";
    chars.set(`b${i}`, { ...newChar(`b${i}`, 0), at, status: "blocked", phase: "blocked" });
  });
  plan(chars, agents(statuses), 1000);
  const c = chars.get("d");
  assert.equal(poseFor(c, 1000), "dance");
  const [start, end] = dance(chars, statuses, c, 1000);
  assert.equal(start, 1000);
  assert.ok(Math.abs(end - start - 4600) <= TICK);
});

test("a new status interrupts the dance", () => {
  for (const [status, pose] of [["working", "walk"], ["blocked", "idle"], ["idle", "idle"]]) {
    const chars = new Map();
    const t = runUntil(chars, { a: "done" }, 0, (now) => chars.get("a") && poseFor(chars.get("a"), now) === "dance");
    plan(chars, agents({ a: status }), t + 1000);
    assert.equal(poseFor(chars.get("a"), t + 1000), pose);
  }
});

test("through random status churn nobody jumps and no table is shared", () => {
  let seed = 7;
  const rnd = (n) => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0, (seed >>> 8) % n);
  const chars = new Map();
  const statuses = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`r${i}`, "idle"]));
  const last = new Map();
  for (let t = 0; t < 600_000; t += TICK) {
    if (rnd(12) === 0) statuses[`r${rnd(8)}`] = ["working", "working", "idle", "blocked", "done"][rnd(5)];
    plan(chars, agents(statuses), t);
    const seats = [];
    for (const [id, c] of chars) {
      const p = posAt(c, t);
      if (last.has(id)) assert.ok(gap(p, last.get(id)) <= MAX_STEP, `${id} jumped ${last.get(id)} → ${p} at ${t}`);
      last.set(id, p);
      if (c.slot?.type === "seat") seats.push(c.slot.i);
    }
    assert.equal(new Set(seats).size, seats.length, "two characters share a table");
    const waiting = [...chars.values()].some((c) => c.status === "working" && c.slot?.type !== "seat");
    assert.ok(!waiting || seats.length === SEATS.length, "a worker waits beside a free table");
  }
});

test("nobody walks through the table or the couches", () => {
  let seed = 3;
  const rnd = (n) => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0, (seed >>> 8) % n);
  const inside = ([x, y], f) => x > f.x1 + 1 && x < f.x2 - 1 && y > f.y1 + 1 && y < f.y2 - 1;
  const chars = new Map();
  const statuses = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`f${i}`, "idle"]));
  for (let t = 0; t < 900_000; t += TICK) {
    if (rnd(25) === 0) statuses[`f${rnd(10)}`] = ["working", "working", "idle", "blocked", "done"][rnd(5)];
    plan(chars, agents(statuses), t);
    for (const c of chars.values()) {
      // getting on or off a couch is the one way through
      if (!c.leg || FURNITURE.some((f) => inside(c.leg.from, f) || inside(c.leg.to, f))) continue;
      for (const f of FURNITURE) assert.ok(!inside(posAt(c, t), f), `${c.addr} at ${posAt(c, t)}, from ${c.leg.from} to ${c.leg.to}`);
    }
  }
});

test("every place at the table can be reached from anywhere", () => {
  for (const at of [...WANDER, [468, 306]]) for (const [i, seat] of SEATS.entries()) {
    const c = { ...newChar("a", 0), at: [...at], status: "working", slot: { type: "seat", i } };
    const chars = new Map([["a", c]]);
    startLeg(c, [seat.x, seat.y], "stand", 0);
    runUntil(chars, { a: "working" }, 0, () => !c.leg);
    assert.equal(seatOf(c), i);
    assert.equal(c.dir, seat.dir);
  }
});

test("a full table of workers stays put when some are blocked", () => {
  const chars = new Map(), all = crew(SEATS.length);
  const t = runUntil(chars, all, 0, () => [...chars.values()].every((c) => !c.leg));
  for (const [i, id] of Object.keys(all).entries()) if (i % 2) all[id] = "blocked";
  plan(chars, agents(all), t + TICK);
  for (const c of chars.values()) { assert.equal(c.leg, null); assert.notEqual(seatOf(c), -1); }
});

test("those who reach over the table stand within reach of it", () => {
  // the table top's sides at hand height, from its drawing: [left, right] by y
  const edges = (y) => { const k = (y - 248) / 33; return [141 - 28 * k, 185 - 30 * k]; };
  for (const { x, y, dir, pose } of SEATS) {
    if (pose === "climb") { assert.ok(x - 12 >= 113 && x <= 155, `front at ${x}`); continue; }
    const hand = x + (dir === "right" ? 20 : -20), [left, right] = edges(Math.min(281, Math.max(248, y - 18)));
    assert.ok(hand >= left - 1 && hand <= right - 2, `hand at ${hand}, table from ${left} to ${right}`);
  }
});
