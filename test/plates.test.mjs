import { test } from "node:test";
import assert from "node:assert/strict";
import { PLATE, named, plateTop } from "../mod/plates.js";
import { BANG_TOP, ROOM, SEATS, WANDER } from "../mod/room.js";

const at = (id, status, x, y) => ({ id, status, x, y });

test("all four table workers are named", () => {
  const list = SEATS.map((s, i) => at(`w${i}`, "working", s.x, s.y));
  assert.equal(named(list).size, SEATS.length);
});

test("idle agents are never named", () => {
  assert.deepEqual([...named([at("a", "idle", 100, 300), at("b", "idle", 500, 300)])], []);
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
  for (const p of shown) for (const q of shown) {
    if (p === q) continue;
    assert.ok(Math.abs(p.x - q.x) >= PLATE.w || Math.abs(p.y + plateTop(p.status, p.y) - q.y - plateTop(q.status, q.y)) >= PLATE.h);
  }
});

test("a blocked agent's plate is clear of its ! and inside the room", () => {
  for (const [, y] of WANDER) {
    const top = plateTop("blocked", y);
    assert.ok(top >= -52 || top + PLATE.h <= -BANG_TOP);
    assert.ok(y + top + PLATE.h <= ROOM.h);
  }
});

test("no plate in the front row covers someone at a table", () => {
  for (const status of ["working", "done", "blocked"]) for (const [, y] of WANDER.filter((spot) => spot[1] > 300)) {
    assert.ok(y + plateTop(status, y) >= SEATS[0].y, `${status} at ${y}`);
  }
});
