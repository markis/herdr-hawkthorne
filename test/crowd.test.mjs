import { test } from "node:test";
import assert from "node:assert/strict";
import { newChar, plan } from "../mods/hawkthorne/fsm.js";
import { CUSHIONS, DOOR, ROOM, SEATS } from "../mods/hawkthorne/room.js";

const TICK = 100;
const agents = (n, status, seed = 0) => Array.from({ length: n }, (_, i) => ({ address: `s${seed}t${i * 3}`, status }));

/** Two characters, about 30 wide, closer than the 22 a full room squeezes them to. */
const piled = (a, b) => Math.abs(a.at[0] - b.at[0]) < 22 && Math.abs(a.at[1] - b.at[1]) < 24;

const atTable = (c) => SEATS.some((s) => s.x === c.at[0] && s.y === c.at[1]);

/** Pairs of standing characters that are piled up. Places at the table are close on purpose. */
function piles(chars) {
  const still = [...chars.values()].filter((c) => !c.leg);
  return still.flatMap((a, i) => still.slice(0, i).filter((b) => piled(a, b) && !(atTable(a) && atTable(b))).map((b) => `${a.addr}/${b.addr} at ${a.at} and ${b.at}`));
}

for (const status of ["idle", "working", "blocked", "done"]) {
  test(`thirteen ${status} agents showing up at once never start in a pile`, () => {
    const chars = new Map(), list = agents(13, status);
    plan(chars, list, 0);
    const starts = [...chars.values()].map((c) => ({ addr: c.addr, at: c.leg ? c.leg.from : c.at, leg: null }));
    assert.deepEqual(piles(new Map(starts.map((c) => [c.addr, c]))), []);
    for (let t = TICK; t < 30_000; t += TICK) { plan(chars, list, t); assert.deepEqual(piles(chars), []); }
  });
}

test("an agent arriving in a calm room comes through the door and moves off it", () => {
  const chars = new Map(), list = agents(5, "idle");
  for (let t = 0; t < 20_000; t += TICK) plan(chars, list, t);
  plan(chars, [...list, { address: "new", status: "idle" }], 20_000);
  const c = chars.get("new");
  assert.deepEqual(c.leg?.from, [DOOR.x, DOOR.y]);
});

test("idle agents never stand piled up, and use the whole floor right of the table", () => {
  for (const n of [4, 8, 13]) {
    let left = 0, all = 0;
    for (let seed = 0; seed < 8; seed++) {
      const chars = new Map(), list = agents(n, "idle", seed);
      for (let t = 0; t < 180_000; t += TICK) {
        plan(chars, list, t);
        assert.deepEqual(piles(chars), [], `${n} agents at ${t}`);
        for (const c of chars.values()) { all++; if (c.at[0] < (200 + ROOM.w) / 2) left++; }
      }
    }
    assert.ok(left / all > 0.3 && left / all < 0.75, `${n} agents spend ${(100 * left / all).toFixed(0)}% of their time on the left`);
  }
});

test("through random status changes nobody comes to rest in a pile", () => {
  let seed = 11;
  const rnd = (n) => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0, (seed >>> 8) % n);
  const chars = new Map(), list = agents(10, "idle");
  for (let t = 0; t < 600_000; t += TICK) {
    if (rnd(15) === 0) list[rnd(10)].status = ["working", "working", "idle", "blocked", "done"][rnd(5)];
    plan(chars, list, t);
    assert.deepEqual(piles(chars), [], `at ${t}`);
  }
});

test("an agent blocked on top of someone steps aside before it stops", () => {
  const chars = new Map();
  chars.set("a", { ...newChar("a", 0), at: [250, 320], status: "blocked", phase: "blocked" });
  chars.set("b", { ...newChar("b", 0), at: [254, 320], status: "idle" });
  const list = [{ address: "a", status: "blocked" }, { address: "b", status: "blocked" }];
  let t = 0;
  do plan(chars, list, t += TICK); while (chars.get("b").leg);
  assert.equal(chars.get("b").phase, "blocked");
  assert.deepEqual(chars.get("a").at, [250, 320]);
  assert.deepEqual(piles(chars), []);
  assert.ok(Math.abs(chars.get("b").at[0] - 254) < 100, "a short step, not a trek");
});

test("sparring and chatting partners stand face to face, clear of the doorway", () => {
  let duets = 0;
  for (let seed = 0; seed < 10; seed++) {
    const chars = new Map(), list = agents(8, "idle", seed);
    for (let t = 0; t < 180_000; t += TICK) {
      plan(chars, list, t);
      for (const c of chars.values()) {
        const p = chars.get(c.partner);
        if (c.leg || !p || p.partner !== c.addr) continue;
        duets++;
        assert.ok(Math.hypot(p.at[0] - c.at[0], p.at[1] - c.at[1]) < 50, `${c.phase} from ${c.at} to ${p.at}`);
        assert.ok(Math.hypot(c.at[0] - DOOR.x, c.at[1] - DOOR.y) > 30, `${c.phase} in the doorway at ${c.at}`);
      }
    }
  }
  assert.ok(duets > 100);
});

test("nobody sleeps on the floor: naps are on the couches, one to a cushion", () => {
  let naps = 0;
  for (const n of [4, 13]) {
    const chars = new Map(), list = agents(n, "idle");
    for (let t = 0; t < 60 * 60_000; t += TICK) {
      plan(chars, list, t);
      const asleep = [...chars.values()].filter((c) => c.phase === "nap");
      naps += asleep.length;
      for (const c of asleep) assert.ok(CUSHIONS.some((s) => s.x === c.at[0] && s.y === c.at[1]), `${c.addr} sleeps at ${c.at}`);
      assert.equal(new Set(asleep.map((c) => c.at[0])).size, asleep.length, "a cushion each");
    }
  }
  assert.ok(naps > 1000);
});

test("a napper gets off the couch on waking", () => {
  const chars = new Map(), list = agents(8, "idle");
  let naps = 0;
  for (let t = 0, was = new Map(); t < 600_000; t += TICK) {
    plan(chars, list, t);
    for (const c of chars.values()) {
      if (was.get(c.addr) === "couch nap" && c.phase !== "nap") { naps++; assert.ok(c.leg, `${c.addr} stands on the couch at ${t}`); }
      was.set(c.addr, c.phase === "nap" && c.at[1] === 290 ? "couch nap" : c.phase);
    }
  }
  assert.ok(naps > 3);
});
