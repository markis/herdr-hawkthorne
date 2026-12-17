import { test } from "node:test";
import assert from "node:assert/strict";
import { everyone } from "../mods/hawkthorne/people.js";

const term = (address, more) => ({ address, state: "live", status: "working", parent: null, name: null, title: "", ...more });
const family = [
  term("t1", { title: "lead" }),
  term("t2", { parent: "t1", name: "child" }),
  term("t3", { parent: "t2", name: "grandchild" }),
  term("t4", { parent: "t3", name: "great-grandchild" }),
];
const lead = { address: "t1", status: "working", title: "lead" };

test("helpers without a pane are included at any depth", () => {
  assert.deepEqual(everyone([lead], family).map((a) => a.address), ["t1", "t2", "t3", "t4"]);
});

test("an agent with a pane appears once, exactly as Herdr lists it", () => {
  const child = { address: "t2", status: "done", title: "kept" };
  const list = everyone([lead, child], family);
  assert.equal(list.length, 4);
  assert.equal(list[0], lead);
  assert.equal(list[1], child);
});

test("plain programs and finished terminals are left out", () => {
  const extra = [term("t5", { parent: "t1", status: null }), term("t6", { parent: "t1", state: "finished" })];
  assert.deepEqual(everyone([lead], [...family.slice(0, 1), ...extra]), [lead]);
});

test("a helper's error needs you; its done is news for its parent only", () => {
  const status = (s) => everyone([], [term("t2", { parent: "t1", status: s })])[0].status;
  assert.deepEqual(["working", "blocked", "idle", "error", "done"].map(status), ["working", "blocked", "idle", "blocked", "idle"]);
});

test("a helper goes by its name, then its template, then its title", () => {
  const title = (more) => everyone([], [term("t2", { title: "Some task", ...more })])[0].title;
  assert.equal(title({ name: "fix-api", template: "reviewer" }), "fix-api");
  assert.equal(title({ template: "reviewer" }), "reviewer");
  assert.equal(title({}), "Some task");
});
