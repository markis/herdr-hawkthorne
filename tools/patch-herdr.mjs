// Builds the layout's sidebar and tab bar by patching the installed Herdr's
// own mods. Run it again after a Herdr update, and then `mise run copy-herdr-mods`
// to bring the copies in mods/ up to date.

import { cpSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/**
 * @typedef {object} Mod One of Herdr's mods, patched.
 * @property {string} name what it is called then
 * @property {string} from Herdr's own mod
 * @property {string} file the file to patch
 * @property {string[]} add our own files, from mods/<name>/, to put beside it
 * @property {[find: string, put: string][]} patches
 */

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const GENERATED = /(\.d\.ts|jsconfig\.json)$/;

// Each patch is [a piece of Herdr's file that occurs once, what to put there].
/** @type {Mod[]} */
export const MODS = [
  {
    name: "hawkthorne-agents", from: "sheet-side", file: "agents.js", add: ["faces.js"],
    patches: [
      ['import { h_flex } from "gpui-base";\n', 'import { h_flex } from "gpui-base";\nimport { portrait } from "./faces.js";\n'],
      ["const pic = appIcon(a.program, 15, t);", "const pic = portrait(a.address, appIcon(a.program, 10, t)) ?? appIcon(a.program, 15, t);"],
      ["const pic = appIcon(k.program, 14, t);", "const pic = portrait(k.address, appIcon(k.program, 10, t)) ?? appIcon(k.program, 14, t);"],
    ],
  },
  {
    name: "hawkthorne-tabs", from: "sheet-tabs", file: "main.js", add: [],
    patches: [
      [".rounded_t(9)", ""],
      [".when(c.active, el => el.bg(sheetColor ?? t.background).font_medium()", ".when(c.active, el => el.bg(sheetColor ?? t.background).border_t(2).border_color(t.accent).font_medium()"],
      ['\n        .when(c.active && !compact, el => el.child(foot("left").left(0)))', ""],
      ['\n        .when(c.active && !compact, el => el.child(foot("right").right(0)))', ""],
    ],
  },
];

/** A mod's file with its patches in; throws if Herdr's no longer has what they replace.
 *  @type {(source: string, mod: Pick<Mod, "from" | "file" | "patches">) => string} */
export function patch(source, { from, file, patches }) {
  return patches.reduce((text, [find, put]) => {
    const found = text.split(find).length - 1;
    if (found !== 1) throw new Error(`Herdr's ${from}/${file} has changed: expected 1 of, found ${found}:\n  ${find.trim()}\nUpdate MODS in tools/patch-herdr.mjs.`);
    return text.replace(find, () => put);
  }, source);
}

/** @type {(mods: string) => void} */
function build(mods) {
  const ready = MODS.map((mod) => ({ ...mod, text: patch(readFileSync(join(mods, mod.from, mod.file), "utf8"), mod) }));
  for (const { name, from, file, add, text } of ready) {
    const tmp = join(mods, `.${name}`), to = join(mods, name);
    rmSync(tmp, { recursive: true, force: true });
    cpSync(join(mods, from), tmp, { recursive: true, filter: (path) => !GENERATED.test(path) });
    for (const extra of add) cpSync(join(ROOT, "mods", name, extra), join(tmp, extra));
    writeFileSync(join(tmp, file), text);
    rmSync(to, { recursive: true, force: true });
    renameSync(tmp, to);
    console.log(`built ${to}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) build(join(homedir(), ".config/herdr-app/mods"));
