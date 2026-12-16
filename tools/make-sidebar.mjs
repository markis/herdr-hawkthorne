// Builds the mod hawkthorne-agents: the installed Herdr's own sidebar with the
// Study Room's faces in its Agents list. Run it again after a Herdr update.

import { cpSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const GENERATED = /(\.d\.ts|jsconfig\.json)$/;

// [what to find, how often, what to put there]
const PATCHES = [
  ['import { h_flex } from "gpui-base";\n', 1, 'import { h_flex } from "gpui-base";\nimport { portrait } from "./faces.js";\n'],
  ["const pic = appIcon(a.program, 15, t);", 1, "const pic = portrait(a.address, appIcon(a.program, 10, t)) ?? appIcon(a.program, 15, t);"],
  ["const pic = appIcon(k.program, 14, t);", 1, "const pic = portrait(k.address, appIcon(k.program, 10, t)) ?? appIcon(k.program, 14, t);"],
];

/** Herdr's agents.js with faces; throws if it no longer has the lines this replaces. */
export function patch(source) {
  return PATCHES.reduce((text, [find, times, put]) => {
    const found = text.split(find).length - 1;
    if (found !== times) throw new Error(`Herdr's sidebar has changed: expected ${times} of, found ${found}:\n  ${find.trim()}\nUpdate PATCHES in tools/make-sidebar.mjs.`);
    return text.replaceAll(find, () => put);
  }, source);
}

function build(mods) {
  const from = join(mods, "sheet-side"), to = join(mods, "hawkthorne-agents"), tmp = join(mods, ".hawkthorne-agents");
  const agents = patch(readFileSync(join(from, "agents.js"), "utf8"));
  rmSync(tmp, { recursive: true, force: true });
  cpSync(from, tmp, { recursive: true, filter: (path) => !GENERATED.test(path) });
  cpSync(join(ROOT, "sidebar/faces.js"), join(tmp, "faces.js"));
  writeFileSync(join(tmp, "agents.js"), agents);
  if (existsSync(to)) rmSync(to, { recursive: true });
  renameSync(tmp, to);
  return to;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log(`built ${build(join(process.env.HOME, ".config/herdr-app/mods"))}`);
