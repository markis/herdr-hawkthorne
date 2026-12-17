import { test } from "node:test";
import assert from "node:assert/strict";
import { ROOM, SEATS, fitScale, wholeScale } from "../mods/hawkthorne/room.js";

const BANG = 78; // design px from the feet to the top of the "!" bob

/** Pane y of the "!" top over a table worker, rounded the way render() places it. */
function bangTop(w, h) {
  const s = fitScale(w, h);
  return Math.round(h - ROOM.h * s) + Math.round(SEATS[0].y * s) + Math.round(-BANG * s);
}

test("a blocked worker's ! stays inside the 300px strip at any width", () => {
  for (let w = 300; w <= 4000; w++) assert.ok(bangTop(w, 300) >= 0, `cropped at ${w}px wide`);
});

test("the ! stays visible at every height that fits it at 1x", () => {
  for (let h = 148; h <= 900; h++) {
    for (const w of [700, 1400, 1740, 2088, 4000]) assert.ok(bangTop(w, h) >= 0, `cropped at ${w}x${h}`);
  }
});

test("snapping up to a whole multiple never crops the !", () => {
  const h = 290; // fits just under 2x
  const s = fitScale(4000, h);
  assert.ok(s > 1.9 && s < 2, `scale ${s}`);
  assert.ok(bangTop(4000, h) >= 0);
});

test("a tall pane still fills its width, snapped when close to a whole multiple", () => {
  assert.equal(fitScale(ROOM.w * 1.5, 900), 1.5);
  assert.equal(fitScale(ROOM.w * 1.9, 900), 2);
  assert.equal(fitScale(ROOM.w * 2.1, 900), 2);
});

test("scale stays between 1x and 3x", () => {
  assert.equal(fitScale(4000, 60), 1);
  assert.equal(fitScale(200, 900), 1);
  assert.equal(fitScale(9000, 5000), 3);
});

test("the whole room fits in the sidebar at every size", () => {
  for (let w = 160; w <= 480; w++) for (let h = 110; h <= 336; h++) {
    const s = wholeScale(w, h);
    assert.ok(ROOM.w * s <= w + 1e-9 && ROOM.h * s <= h + 1e-9, `cropped at ${w}x${h}`);
    assert.ok(Math.abs(ROOM.w * s - w) < 1e-9 || Math.abs(ROOM.h * s - h) < 1e-9, `too small at ${w}x${h}`);
  }
});
