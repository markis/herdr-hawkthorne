import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { portrait } from "../mods/hawkthorne-agents/faces.js";
import { MODS, patch } from "../tools/patch-herdr.mjs";

/** A file with every line a mod's patches look for. */
const sourceOf = (mod) => mod.patches.map(([find]) => find).join("\n");

const ROOT = join(import.meta.dirname, "..");

for (const mod of MODS) {
  test(`${mod.name}: the copy in this repo has every patch, and our files`, () => {
    const text = readFileSync(join(ROOT, "mods", mod.name, mod.file), "utf8");
    for (const [find, put] of mod.patches) {
      assert.ok(text.includes(put), put);
      if (!put.includes(find)) assert.ok(!text.includes(find), find);
    }
    for (const file of mod.add) assert.ok(existsSync(join(ROOT, "mods", mod.name, file)), file);
  });

  test(`${mod.name}: every patch lands, and only once`, () => {
    const out = patch(sourceOf(mod), mod);
    for (const [find, put] of mod.patches) {
      if (put) assert.ok(out.includes(put));
      if (!put.includes(find)) assert.ok(!out.includes(find), find);
    }
  });

  test(`${mod.name}: a Herdr that has changed is refused`, () => {
    const [first] = mod.patches[0];
    assert.throws(() => patch(sourceOf(mod).replace(first, ""), mod), /has changed.*found 0/s);
    assert.throws(() => patch(sourceOf(mod) + first, mod), /has changed.*found 2/s);
  });
}

test("an agent nobody plays keeps its program icon", () => {
  globalThis.herdr = { shared: { "hawkthorne.cast": { t1: "shirley" } } };
  const icon = { calls: [] };
  assert.equal(portrait("t2", icon), icon);
  assert.notEqual(portrait("t1", icon), icon);
  globalThis.herdr = {};
  assert.equal(portrait("t1", icon), icon);
});

test("the art is built from the commit that the submodule is pinned to", () => {
  const pinned = execFileSync("git", ["rev-parse", ":vendor/hawkthorne-journey"], { cwd: ROOT, encoding: "utf8" }).trim();
  for (const file of ["tools/build-art.sh", "RECIPE.md"]) assert.ok(readFileSync(join(ROOT, file), "utf8").includes(pinned), file);
});

test("every mod the layout uses is in this repo or is Herdr's own", () => {
  const used = new Set(readFileSync(join(ROOT, "layouts/hawkthorne.json"), "utf8").matchAll(/"mod": "([^"]+)"/g).map((m) => m[1]));
  for (const name of ["hawkthorne-agents", "sheet-pane", "files", "changes"]) assert.ok(used.delete(name), name);
  for (const name of used) assert.ok(existsSync(join(ROOT, "mods", name, "main.js")), name);
});

// Each copied mod folder is installed on its own, so both carry Herdr's sidebar.js.
// They are expected to be byte-identical; a difference needs an explicit explanation here.
test("the two copied sidebar.js files stay in sync", () => {
  const read = (mod) => readFileSync(join(ROOT, "mods", mod, "sidebar.js"), "utf8");
  assert.equal(read("hawkthorne-agents"), read("hawkthorne-tabs"));
});
