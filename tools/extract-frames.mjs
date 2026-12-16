// Extract 48×48 character frames from the Hawkthorne base sheets.
// Reads: each character's sheet and animations, and the shared ones (see source.mjs).
// Writes: <mod>/assets/characters/<name>/<col>_<row>.png plus data.js (merged pose tables)
// and manifest.json (human-readable provenance). Node built-ins only.

import { mkdirSync, writeFileSync } from "node:fs";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readPng, writePng, crop, bordered } from "./png.mjs";
import { ANIMATIONS, character, sheet as sheetOf } from "./source.mjs";

const MOD = join(process.env.HOME, ".config/herdr-app/mods/hawkthorne");
const OUT = join(MOD, "assets/characters");

const FRAME = 48;
const CAST = [
  "jeff", "britta", "abed", "troy", "annie", "shirley", "pierce",
  "dean", "chang", "leonard", "garrett", "fatneil", "vicki",
];
const NAMES = {
  jeff: "Jeff Winger", britta: "Britta Perry", abed: "Abed Nadir", troy: "Troy Barnes",
  annie: "Annie Edison", shirley: "Shirley Bennett", pierce: "Pierce Hawthorne",
  dean: "Dean Pelton", chang: "Ben Chang", leonard: "Leonard", garrett: "Garrett",
  fatneil: "Fat Neil", vicki: "Vicki",
};
// The poses the mod uses, in priority order.
const POSES = ["idle", "walk", "rest", "interact", "depressed", "dance", "jump", "hurt", "kneel", "towards", "dead",
  "gaze", "gazeidle", "punch", "kick", "acquire", "throw"];

/** Expand an anim8 quad string ("2-4,1" or "3,1") into [col,row] pairs. */
function quads(str) {
  const [cols, row] = str.split(",");
  const r = parseInt(row, 10);
  const [a, b] = cols.split("-").map((n) => parseInt(n, 10));
  const out = [];
  for (let c = a; c <= (b ?? a); c++) out.push([c, r]);
  return out;
}

/** Normalize one animation entry to { left, right, mode, fps } frame lists. */
function anim(entry) {
  const normalize = (mode, list, dur) => {
    const frames = list.flatMap(quads);
    return { frames, mode, fps: mode === "loop" && dur > 0 ? Math.round((1 / dur) * 100) / 100 : 0 };
  };
  if (typeof entry[0] === "string") return { both: normalize(entry[0], entry[1], entry[2]) };
  // positioned: { left: [...], right: [...] }
  const out = {};
  for (const side of ["left", "right"]) if (entry[side]) out[side] = normalize(entry[side][0], entry[side][1], entry[side][2]);
  return out;
}

/** How tall the art in a cell stands above its bottom edge. */
function height(cell) {
  const top = cell.rgba.findIndex((v, i) => i % 4 === 3 && v > 0);
  return FRAME - Math.floor(top / 4 / FRAME);
}

// Rows to clear at the top of a pose: Garrett lies under a "CRISIS ALERT" sign.
const CLEAR_ROWS = { garrett: { dead: 25 } };

const FACE = 22;
const FACE_DROP = { jeff: 4 }; // past tall hair

/** The head of a standing cell, centred. */
function face(cell, name) {
  const on = (x, y) => cell.rgba[(y * FRAME + x) * 4 + 3] > 0;
  const top = FRAME - height(cell), columns = [];
  for (let x = 0; x < FRAME; x++) for (let y = top; y < top + 16; y++) if (on(x, y)) { columns.push(x); break; }
  const left = Math.round((columns[0] + columns.at(-1) + 1) / 2) - FACE / 2;
  return crop(cell, left, top + (FACE_DROP[name] ?? 0), FACE, FACE);
}

const map = JSON.parse(readFileSync(ANIMATIONS, "utf8"));
const chars = {}, heights = {};
const manifest = { frame: FRAME, sheet: "base.png (576×768, 12 cols × 16 rows of 48px)", source: "hawkthorne/hawkthorne-journey src/characters", characters: {} };

for (const name of CAST) {
  const sheet = readPng(sheetOf(name));
  const overrides = JSON.parse(readFileSync(character(name), "utf8")).animations ?? {};
  const poses = {};
  for (const pose of POSES) {
    const entry = overrides[pose] ?? map[pose];
    if (!entry) continue;
    poses[pose] = anim(entry);
  }
  // the "climb" pose: the game's actual climbing animation (gazeholdwalk —
  // the character seen from behind, arms up on the ladder). Looping it at a
  // table's edge reads as an agent busily working at the table, back to us.
  if (map.gazeholdwalk) poses.climb = anim(map.gazeholdwalk);
  // crop every unique cell
  mkdirSync(join(OUT, name), { recursive: true });
  const seen = new Set();
  for (const [pose, table] of Object.entries(poses)) {
    for (const side of ["both", "left", "right"]) {
      for (const [c, r] of table[side]?.frames ?? []) {
        const key = `${c}_${r}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (c < 1 || c > 12 || r < 1 || r > 16) throw new Error(`${name}: cell ${c},${r} out of bounds`);
        const cell = crop(sheet, (c - 1) * FRAME, (r - 1) * FRAME, FRAME, FRAME);
        cell.rgba.fill(0, 0, (CLEAR_ROWS[name]?.[pose] ?? 0) * FRAME * 4);
        writePng(join(OUT, name, `${key}.png`), bordered(cell));
      }
    }
  }
  const [[fc, fr]] = poses.idle.left.frames;
  writePng(join(OUT, name, "face.png"), bordered(face(crop(sheet, (fc - 1) * FRAME, (fr - 1) * FRAME, FRAME, FRAME), name)));
  chars[name] = poses;
  const idle = Object.values(poses.idle).flatMap((t) => t.frames);
  heights[name] = Math.max(...idle.map(([c, r]) => height(crop(sheet, (c - 1) * FRAME, (r - 1) * FRAME, FRAME, FRAME))));
  manifest.characters[name] = { name: NAMES[name], cells: [...seen].sort(), poses };
}

// data.js — importable merged pose tables for the mod
writeFileSync(
  join(OUT, "data.js"),
  `// Generated by tools/extract-frames.mjs — do not edit by hand.\n` +
  `// Cell files live next to this module: <name>/<col>_<row>.png\n` +
  `export const FRAME = ${FRAME};\n` +
  `export const CAST = ${JSON.stringify(CAST.map((k) => [k, NAMES[k]]))};\n` +
  `// How tall each character stands, in design px.\n` +
  `export const HEIGHTS = ${JSON.stringify(heights)};\n` +
  `export const CHARS = ${JSON.stringify(chars)};\n`
);
writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

const total = Object.values(manifest.characters).reduce((n, c) => n + c.cells.length, 0);
console.log(`extracted ${total} cells for ${CAST.length} characters -> ${OUT}`);
