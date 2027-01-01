import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BANG_TOP, DECOR, HUNG, ROOM, SEATS, fitScale, wholeScale } from "../mods/hawkthorne/room.js";

const layout = JSON.parse(readFileSync(join(import.meta.dirname, "../layouts/hawkthorne.json"), "utf8"));
const parentOf = (id, node = layout) => node.children?.some((c) => c.id === id) ? node : node.children?.map((c) => parentOf(id, c)).find(Boolean);
const node = (id) => parentOf(id).children.find((c) => c.id === id);

test("the entire sidebar uses the Greendale mod", () => {
  for (const id of ["sidebar-top", "spaces", "agents", "sidebar-footer"]) {
    assert.equal(node(id).content.mod, "hawkthorne-agents");
  }
});

test("only the edge between the terminals and the Study Room can be dragged", () => {
  const split = parentOf("study-row");
  assert.notEqual(split.resizable, false);
  assert.deepEqual(split.children.map((c) => c.id), ["study-top", "work-body", "study-row"]);
  assert.equal(parentOf("tabs").resizable, false);
});

test("the tallest strip is no taller than the room at a typical width", () => {
  for (const id of ["study-top", "study-row"]) {
    const { min, max, size } = node(id);
    assert.ok(min < size.px && size.px < max);
    assert.ok(max <= ROOM.h * fitScale(1325, max));
  }
});

test("each choice shows one Study Room, which knows where it is", () => {
  const { room } = layout.options;
  const rows = { top: "study-top", bottom: "study-row", sidebar: "study-side" };
  const placeIn = (n) => n.content?.props.place ?? n.children.map((c) => c.content || c.children?.length ? placeIn(c) : null).find(Boolean);
  assert.deepEqual(room.choices.map((c) => c.value), Object.keys(rows));
  for (const { value } of room.choices) {
    const shown = Object.values(rows).filter((id) => !(room.set[value]?.[id]?.hidden ?? node(id).hidden ?? false));
    assert.deepEqual(shown, [rows[value]]);
    assert.equal(placeIn(node(rows[value])), value);
  }
});

test("every theme the layout offers is one the room dresses, and none is chosen by default", () => {
  const { theme } = layout.options;
  assert.equal(theme.default, "none");
  assert.deepEqual(theme.choices.map((c) => c.value), ["none", ...Object.keys(HUNG)]);
  assert.ok(theme.choices.length <= 6, "Herdr allows a choice two to six values");
});

test("each theme's decorations hang whole inside the room", () => {
  for (const [theme, pieces] of Object.entries(HUNG)) {
    for (const [name, x, y] of pieces) {
      const [w, h, less] = DECOR[name];
      const [right, bottom] = [x + w / less, y + h / less];
      assert.ok(x >= 0 && y >= 0 && right <= ROOM.w && bottom <= ROOM.h, `${theme}: ${name} reaches ${right}, ${bottom}`);
    }
  }
});

test("the sidebar's panel starts out just tall enough for the whole room", () => {
  const { size, max } = node("study-side"), tall = ROOM.h * wholeScale(node("sidebar").size.px);
  assert.ok(size.px >= tall && size.px - tall < 2);
  assert.ok(size.px < max && max <= ROOM.h);
});

test("the sidebar's panel can't get so short that it cuts off a worker's !", () => {
  const { min, size } = node("study-side"), s = wholeScale(node("sidebar").max);
  const back = Math.min(...SEATS.map((seat) => seat.y));
  assert.ok(min >= (ROOM.h - back + BANG_TOP) * s && min < size.px, `${(ROOM.h - back + BANG_TOP) * s}px needed`);
});

test("Herdr doesn't dock the room into whichever layout is open when it is installed", () => {
  const mod = JSON.parse(readFileSync(join(import.meta.dirname, "../mods/hawkthorne/mod.json"), "utf8"));
  assert.equal(mod.place, "none");
});
