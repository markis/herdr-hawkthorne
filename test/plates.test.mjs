import { test } from "node:test";
import assert from "node:assert/strict";
import { PLATE, named, plateAt } from "../mods/hawkthorne/plates.js";
import { BANG_TOP, ROOM, SEATS, WANDER } from "../mods/hawkthorne/room.js";

const at = (id, status, x, y, seat) => ({ id, status, plate: plateAt(status, x, y, seat) });
const seated = (status) => SEATS.map((s, i) => at(`w${i}`, status, s.x, s.y, s));
const apart = (p, q) => Math.abs(p[0] - q[0]) >= PLATE.w || Math.abs(p[1] - q[1]) >= PLATE.h;

test("everyone around the table is named, working or blocked", () => {
  for (const status of ["working", "blocked"]) assert.equal(named(seated(status)).size, SEATS.length);
});

test("plates around the table stay in the room, off the heads and off every !", () => {
  for (const { plate: [x, top] } of SEATS) {
    assert.ok(x - PLATE.w / 2 >= 24 && top + PLATE.h <= ROOM.h, `plate at ${x},${top}`);
    for (const s of SEATS) {
      const over = (half, y0, y1) => Math.abs(x - s.x) < PLATE.w / 2 + half && top < s.y + y1 && top + PLATE.h > s.y + y0;
      assert.ok(!over(8, -BANG_TOP, -52), `plate at ${x},${top} over the ! at ${s.x},${s.y}`);
      assert.ok(!over(8, -44, -20), `plate at ${x},${top} over the head at ${s.x},${s.y}`);
    }
  }
});

test("idle agents are never named", () => {
  assert.deepEqual([...named([at("a", "idle", 300, 300), at("b", "idle", 500, 300)])], []);
});

test("when plates would overlap, the more urgent agent keeps its name", () => {
  const pair = [at("d", "done", 535, 320), at("w", "working", 545, 320)];
  assert.deepEqual([...named(pair)], ["w"]);
  assert.deepEqual([...named([...pair, at("b", "blocked", 540, 318)])], ["b"]);
});

test("no two shown plates overlap in a crowd", () => {
  const list = Array.from({ length: 40 }, (_, i) => at(`a${i}`, ["done", "working", "blocked"][i % 3], ...WANDER[i % WANDER.length]));
  const shown = list.filter((p) => named(list).has(p.id));
  assert.ok(shown.length > 1);
  for (const p of shown) for (const q of shown) assert.ok(p === q || apart(p.plate, q.plate));
});

test("a blocked agent's plate is clear of its ! and inside the room", () => {
  for (const [x, y] of WANDER) {
    const [, top] = plateAt("blocked", x, y);
    assert.ok(top >= y - 52 || top + PLATE.h <= y - BANG_TOP);
    assert.ok(top + PLATE.h <= ROOM.h);
  }
});
