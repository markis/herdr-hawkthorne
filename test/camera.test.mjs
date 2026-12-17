import { test } from "node:test";
import assert from "node:assert/strict";
import { aim } from "../mods/hawkthorne/camera.js";
import { ROOM, SEATS } from "../mods/hawkthorne/room.js";

const WIDE = 295;
const char = (status, x, more = {}) => ({ status, at: [x, 320], leg: null, path: null, phase: "stand", after: "stand", act: null, hidden: false, ...more });
const sees = (camera, x) => Math.abs(camera.x - x) <= WIDE / 2 - 24;
const at = (x, draw = 2, since = 0) => ({ x, draw, since });

test("the whole table fits in view", () => {
  const camera = aim(null, SEATS.map(({ x }) => char("working", x)), WIDE, 0);
  for (const { x, plate } of SEATS) assert.ok(sees(camera, x) && plate[0] + 39 <= camera.x + WIDE / 2);
});

test("blocked comes before celebrating, then working, then an act, then idling", () => {
  const all = [char("blocked", 600), char("done", 110, { phase: "dance" }), char("working", 600), char("idle", 110, { act: "pottery" }), char("idle", 600)];
  for (let i = 0; i < all.length; i++) assert.ok(sees(aim(null, all.slice(i), WIDE, 0), all[i].at[0]), `draw ${i}`);
});

test("someone done who no longer dances doesn't draw the camera from the workers", () => {
  assert.ok(sees(aim(null, [char("done", 600), char("working", 130)], WIDE, 0), 130));
});

test("it goes where most of them are", () => {
  const camera = aim(null, [120, 560, 600].map((x) => char("blocked", x)), WIDE, 0);
  assert.ok(sees(camera, 560) && sees(camera, 600));
});

test("it stays put while it sees as many as it could", () => {
  const camera = at(400, 4);
  assert.equal(aim(camera, [char("idle", 350), char("idle", 480)], WIDE, 60_000).x, 400);
});

test("only something more urgent moves it at once", () => {
  const camera = at(148);
  const idle = [char("idle", 600)], blocked = [char("blocked", 600)];
  assert.equal(aim(camera, idle, WIDE, 1000).x, 148);
  assert.ok(sees(aim(camera, idle, WIDE, 6000), 600));
  const moved = aim(camera, blocked, WIDE, 1000);
  assert.ok(sees(moved, 600));
  assert.equal(moved.since, 1000);
});

test("it heads for where a walk ends, and looks past those out of sight", () => {
  const walker = char("working", 468, { phase: "to", leg: { to: [300, 320] }, path: [[130, 266]] });
  assert.ok(sees(aim(null, [walker, char("blocked", 600, { hidden: true })], WIDE, 0), 130));
});

test("it never looks past the walls, and stays in the middle of a view wider than the room", () => {
  for (const x of [70, 615]) {
    const camera = aim(null, [char("idle", x)], WIDE, 0);
    assert.ok(camera.x >= WIDE / 2 && camera.x <= ROOM.w - WIDE / 2);
    assert.equal(aim(null, [char("idle", x)], 900, 0).x, ROOM.w / 2);
  }
  assert.ok(Number.isFinite(aim(null, [], WIDE, 0).x));
});
