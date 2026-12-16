// Extract 48×48 character frames from the Hawkthorne base sheets.
// Reads: each character's sheet and animations, and the shared ones (see source.mjs).
// Writes: <mod>/assets/characters/<name>/<col>_<row>.png and face.png, plus data.js (the pose
// tables). Node built-ins only.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readPng, writePng, crop, bordered } from "./png.mjs";
import { ANIMATIONS, character, sheet as sheetOf } from "./source.mjs";

const MOD = join(process.env.HOME, ".config/herdr-app/mods/hawkthorne");
const OUT = join(MOD, "assets/characters");

const FRAME = 48;
const NAMES = {
  jeff: "Jeff Winger", britta: "Britta Perry", abed: "Abed Nadir", troy: "Troy Barnes",
  annie: "Annie Edison", shirley: "Shirley Bennett", pierce: "Pierce Hawthorne",
  dean: "Dean Pelton", chang: "Ben Chang", leonard: "Leonard", garrett: "Garrett",
  fatneil: "Fat Neil", vicki: "Vicki",
};
const CAST = Object.keys(NAMES);
// What a potion turns each of them into, by the game's name for the costume.
const POTION = {
  jeff: "cowboy", britta: "dino", abed: "batman", troy: "bumblebee", annie: "princess", shirley: "glinda", pierce: "wizard",
  dean: "unclesam", chang: "snowman", leonard: "paintball", garrett: "alien", fatneil: "coach", vicki: "knight",
};
// The poses the mod draws, by the game's name for them.
const POSES = {
  idle: "idle", walk: "walk", depressed: "depressed", dance: "dance", dead: "dead", gazeidle: "gazeidle",
  punch: "punch", kick: "kick", acquire: "acquire", throw: "throw",
  // climbing a ladder, seen from behind: at a table it reads as busily working
  climb: "gazeholdwalk",
  // reaching out to something in front of them, for those who face us
  interact: "interact",
  crawl: "crawlwalk", crouch: "crouch", jump: "jump", hold: "hold", holdwalk: "holdwalk",
};

/** Expand an anim8 quad string ("2-4,1" or "3,1") into [col,row] pairs. */
function quads(str) {
  const [cols, row] = str.split(",");
  const r = parseInt(row, 10);
  const [a, b] = cols.split("-").map((n) => parseInt(n, 10));
  const out = [];
  for (let c = a; c <= (b ?? a); c++) out.push([c, r]);
  return out;
}

/** One animation entry as { left, right }, each with its frames and speed (0 when it doesn't loop). */
function anim(entry) {
  const side = ([mode, list, dur]) => ({ frames: list.flatMap(quads), fps: mode === "loop" && dur > 0 ? Math.round((1 / dur) * 100) / 100 : 0 });
  return { left: side(entry.left), right: side(entry.right) };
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
let total = 0;

for (const [name, costume] of CAST.flatMap((k) => [[k], [k, POTION[k]]])) {
  const sheet = readPng(sheetOf(name, costume)), key = costume ? `${name}-potion` : name;
  const overrides = JSON.parse(readFileSync(character(name), "utf8")).animations ?? {};
  const poses = {};
  for (const [pose, theirs] of Object.entries(POSES)) poses[pose] = anim(overrides[theirs] ?? map[theirs]);
  // crop every unique cell
  mkdirSync(join(OUT, key), { recursive: true });
  const seen = new Set();
  for (const [pose, table] of Object.entries(poses)) {
    for (const side of ["left", "right"]) {
      for (const [c, r] of table[side].frames) {
        const at = `${c}_${r}`;
        if (seen.has(at)) continue;
        seen.add(at);
        if (c < 1 || c > 12 || r < 1 || r > 16) throw new Error(`${name}: cell ${c},${r} out of bounds`);
        const cell = crop(sheet, (c - 1) * FRAME, (r - 1) * FRAME, FRAME, FRAME);
        cell.rgba.fill(0, 0, (CLEAR_ROWS[name]?.[pose] ?? 0) * FRAME * 4);
        writePng(join(OUT, key, `${at}.png`), bordered(cell));
      }
    }
  }
  const [[fc, fr]] = poses.idle.left.frames;
  if (!costume) writePng(join(OUT, name, "face.png"), bordered(face(crop(sheet, (fc - 1) * FRAME, (fr - 1) * FRAME, FRAME, FRAME), name)));
  chars[key] = poses;
  const idle = Object.values(poses.idle).flatMap((t) => t.frames);
  heights[key] = Math.max(...idle.map(([c, r]) => height(crop(sheet, (c - 1) * FRAME, (r - 1) * FRAME, FRAME, FRAME))));
  total += seen.size;
}

// data.js — importable merged pose tables for the mod
writeFileSync(
  join(OUT, "data.js"),
  `// Generated by tools/extract-frames.mjs — do not edit by hand.\n` +
  `// Cell files live next to this module: <name>/<col>_<row>.png, <name>-potion/ once changed\n` +
  `export const FRAME = ${FRAME};\n` +
  `export const CAST = ${JSON.stringify(CAST.map((k) => [k, NAMES[k]]))};\n` +
  `// How tall each character stands, in design px.\n` +
  `export const HEIGHTS = ${JSON.stringify(heights)};\n` +
  `export const CHARS = ${JSON.stringify(chars)};\n`
);

console.log(`extracted ${total} cells for ${CAST.length} characters -> ${OUT}`);
