import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOM, fitScale } from "../mod/room.js";

const layout = JSON.parse(readFileSync(join(import.meta.dirname, "../layout/hawkthorne-study-room.json"), "utf8"));
const parentOf = (id, node = layout) => node.children?.some((c) => c.id === id) ? node : node.children?.map((c) => parentOf(id, c)).find(Boolean);

test("only the edge between the terminals and the Study Room can be dragged", () => {
  const split = parentOf("study-row");
  assert.notEqual(split.resizable, false);
  assert.deepEqual(split.children.map((c) => c.id), ["work-body", "study-row"]);
  assert.equal(parentOf("tabs").resizable, false);
});

test("the tallest strip is no taller than the room at a typical width", () => {
  const { min, max, size } = parentOf("study-row").children[1];
  assert.ok(min < size.px && size.px < max);
  assert.ok(max <= ROOM.h * fitScale(1325, max));
});
