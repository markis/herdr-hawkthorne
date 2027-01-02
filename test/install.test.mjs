import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { MODS } from "../tools/patch-herdr.mjs";

const ROOT = join(import.meta.dirname, "..");

/** A home folder of its own, where install.sh finds only the programs it is given. */
function home(t, { program = true, mods = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "hawkthorne-home-")), bin = join(dir, "bin"), herdr = join(dir, ".config/herdr-app");
  const write = (path, text, mode) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text, { mode }); };
  t.after(() => rmSync(dir, { recursive: true }));
  mkdirSync(bin);
  symlinkSync(process.execPath, join(bin, "node"));
  if (program) write(join(bin, "herdr-app"), "#!/bin/sh\n", 0o755);
  if (mods) for (const { from, file, patches } of MODS) write(join(herdr, "mods", from, file), patches.map(([find]) => find).join("\n"));
  return {
    herdr,
    put: (path) => write(join(herdr, path), ""),
    has: (path) => existsSync(join(herdr, path)),
    install: () => spawnSync("sh", [join(ROOT, "install.sh")], { encoding: "utf8", env: { HOME: dir, PATH: `${bin}:/usr/bin:/bin` } }),
  };
}

for (const [missing, has] of [["the herdr-app program", { program: false }], ["Herdr's own mods", { mods: false }]]) {
  test(`without ${missing}, install.sh says so and writes nothing`, (t) => {
    const h = home(t, has), before = existsSync(h.herdr) ? readdirSync(h.herdr, { recursive: true }) : null;
    const { status, stderr } = h.install();
    assert.notEqual(status, 0);
    assert.match(stderr, /^install\.sh: .*Herdr/);
    assert.equal(stderr.trim().split("\n").length, 1, stderr);
    assert.deepEqual(existsSync(h.herdr) ? readdirSync(h.herdr, { recursive: true }) : null, before);
  });
}

test("install.sh removes what the mod no longer has, and keeps what Herdr and the tools put there", (t) => {
  const h = home(t), mod = "mods/hawkthorne";
  for (const file of ["camera.js", "gpui-kit.d.ts", "jsconfig.json", "assets/kept.png"]) h.put(`${mod}/${file}`);
  const { status, stderr } = h.install();
  assert.equal(status, 0, stderr);
  const sidebar = join(h.herdr, "mods/hawkthorne-agents");
  assert.match(readFileSync(join(sidebar, "main.js"), "utf8"), /STUDY GROUP/);
  assert.match(readFileSync(join(sidebar, "agents.js"), "utf8"), /memberName\(a.address/);
  assert.deepEqual(["camera.js", "gpui-kit.d.ts", "jsconfig.json", "assets/kept.png"].map((file) => h.has(`${mod}/${file}`)), [false, true, true, true]);
  for (const path of [`${mod}/main.js`, `${mod}/assets/room/room.png`, "mods/hawkthorne-agents/faces.js", "mods/hawkthorne-tabs/main.js", "layouts/hawkthorne.json", "themes/hawkthorne.json"]) assert.ok(h.has(path), path);
});
