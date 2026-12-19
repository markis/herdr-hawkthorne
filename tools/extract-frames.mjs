// Extract 48×48 character frames from the Hawkthorne base sheets.
// Reads: each character's sheet and animations, and the shared ones (see source.mjs).
// Writes: <mod>/assets/characters/<name>/<col>_<row>.png and face.png, plus data.js (the pose
// tables). Node built-ins only.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { readPng, writePng, crop, bordered } from "./png.mjs";
import { ANIMATIONS, character, sheet as sheetOf } from "./source.mjs";
/** @import { Image } from "./png.mjs" */
/** @typedef {keyof typeof NAMES} Name */
/** @typedef {{ frames: Point[], fps: number }} Frames */
/** @typedef {[mode: string, cells: string[], seconds: number]} Side how the game loops, its cells, and how long each shows */
/** @typedef {Record<Dir, Side>} Animation */

const MOD = join(homedir(), ".config/herdr-app/mods/hawkthorne");
const OUT = join(MOD, "assets/characters");

const FRAME = 48;
const NAMES = {
  jeff: "Jeff Winger", britta: "Britta Perry", abed: "Abed Nadir", troy: "Troy Barnes",
  annie: "Annie Edison", shirley: "Shirley Bennett", pierce: "Pierce Hawthorne",
  dean: "Dean Pelton", chang: "Ben Chang", leonard: "Leonard", garrett: "Garrett",
  fatneil: "Fat Neil", vicki: "Vicki",
};
/** @type {Name[]} */
const CAST = /** @type {Name[]} */ (Object.keys(NAMES));
// What they can wear (see mods/hawkthorne/looks.js), by the game's name for it. A potion
// turns everyone into something; the rest is only for those the game dressed up.
/** @type {{ potion: Record<Name, string> } & Record<string, Partial<Record<Name, string>>>} */
const COSTUMES = {
  potion: {
    jeff: "cowboy", britta: "dino", abed: "batman", troy: "bumblebee", annie: "princess", shirley: "glinda", pierce: "wizard",
    dean: "unclesam", chang: "snowman", leonard: "paintball", garrett: "alien", fatneil: "coach", vicki: "knight",
  },
  christmas: {
    jeff: "planet", britta: "brittabot", abed: "elf", troy: "christmas_tree", annie: "santa", shirley: "planetchristmas",
    pierce: "planet_christmas",
  },
  // the themes the layout offers (see the layout's "theme" option)
  paintball: {
    jeff: "spades", britta: "spades", abed: "clubs", troy: "clubs", annie: "hearts", shirley: "clubs", pierce: "paintball",
    leonard: "paintball",
  },
  halloween: {
    jeff: "cowboy", britta: "squirrel", abed: "batman", troy: "werewolf", annie: "skeleton", shirley: "potter", pierce: "beastmaster",
    dean: "devil",
  },
  space: {
    jeff: "astronaut", britta: "astronaut", annie: "astronaut", pierce: "astronaut", shirley: "space",
  },
  zombie: {
    jeff: "zombie", britta: "zombie", abed: "zombie", troy: "zombie", annie: "zombie", shirley: "zombie", pierce: "zombie",
    chang: "zombie",
  },
  // for the darkest timeline
  evil: { jeff: "darkest", britta: "dark", abed: "evil", troy: "evil", shirley: "dark", chang: "evil" },
  // the rest of the Dean's wardrobe (see OUTFITS in mods/hawkthorne/acts.js)
  bee: { dean: "bee" }, conductor: { dean: "conductor" }, devil: { dean: "devil" }, construction: { dean: "construction" },
  mardigras: { dean: "mardigras" }, cowboy: { dean: "cowboy" },
};
// The poses the mod draws, by the game's name for them.
/** @type {Record<Pose, string>} */
const POSES = {
  idle: "idle", walk: "walk", depressed: "depressed", dance: "dance", dead: "dead", gazeidle: "gazeidle",
  punch: "punch", kick: "kick", acquire: "acquire", throw: "throw",
  // climbing a ladder, seen from behind: at a table it reads as busily working
  climb: "gazeholdwalk",
  // reaching out to something in front of them, for those who face us
  interact: "interact",
  crawl: "crawlwalk", crouch: "crouch", jump: "jump", hold: "hold", holdwalk: "holdwalk",
};

/** Expand an anim8 quad string ("2-4,1" or "3,1") into [col,row] pairs.
 *  @type {(str: string) => Point[]} */
function quads(str) {
  const [cols, row] = str.split(",");
  const r = parseInt(row, 10);
  const [a, b] = cols.split("-").map((n) => parseInt(n, 10));
  /** @type {Point[]} */
  const out = [];
  for (let c = a; c <= (b ?? a); c++) out.push([c, r]);
  return out;
}

/** One animation entry as { left, right }, each with its frames and speed (0 when it doesn't loop).
 *  @type {(entry: Animation) => Record<Dir, Frames>} */
function anim(entry) {
  /** @type {(side: Side) => Frames} */
  const side = ([mode, list, dur]) => ({ frames: list.flatMap(quads), fps: mode === "loop" && dur > 0 ? Math.round((1 / dur) * 100) / 100 : 0 });
  return { left: side(entry.left), right: side(entry.right) };
}

/** How tall the art in a cell stands above its bottom edge.
 *  @type {(cell: Image) => number} */
function height(cell) {
  const top = cell.rgba.findIndex((v, i) => i % 4 === 3 && v > 0);
  return FRAME - Math.floor(top / 4 / FRAME);
}

// Rows to clear at the top of a pose: Garrett lies under a "CRISIS ALERT" sign.
/** @type {Partial<Record<Name, Partial<Record<Pose, number>>>>} */
const CLEAR_ROWS = { garrett: { dead: 25 } };

const FACE = 22;
/** @type {Partial<Record<Name, number>>} */
const FACE_DROP = { jeff: 4 }; // past tall hair

/** The head of a standing cell, centred.
 *  @type {(cell: Image, name: Name) => Image} */
function face(cell, name) {
  /** @type {(x: number, y: number) => boolean} */
  const on = (x, y) => cell.rgba[(y * FRAME + x) * 4 + 3] > 0;
  const top = FRAME - height(cell);
  /** @type {number[]} */
  const columns = [];
  for (let x = 0; x < FRAME; x++) for (let y = top; y < top + 16; y++) if (on(x, y)) { columns.push(x); break; }
  const left = Math.round((columns[0] + columns[columns.length - 1] + 1) / 2) - FACE / 2;
  return crop(cell, left, top + (FACE_DROP[name] ?? 0), FACE, FACE);
}

const map = /** @type {Record<string, Animation>} */ (JSON.parse(readFileSync(ANIMATIONS, "utf8")));
/** @type {Record<string, Record<Pose, Record<Dir, Frames>>>} */
const chars = {};
/** @type {Record<string, number>} */
const heights = {};
/** @type {Dir[]} */
const SIDES = ["left", "right"];
/** @type {{ key: string, name: Name, costume?: string }[]} */
const SHEETS = CAST.flatMap((name) => [{ key: name, name }, ...Object.entries(COSTUMES).flatMap(([worn, by]) => (by[name] ? [{ key: `${name}-${worn}`, name, costume: by[name] }] : []))]);
let total = 0;

for (const { key, name, costume } of SHEETS) {
  const sheet = readPng(sheetOf(name, costume));
  // the evil lie under signs and ghosts, so they nap in their own clothes
  const napping = key.endsWith("-evil") ? readPng(sheetOf(name)) : sheet;
  const { animations = {} } = /** @type {{ animations?: Record<string, Animation> }} */ (JSON.parse(readFileSync(character(name), "utf8")));
  const entries = /** @type {[Pose, string][]} */ (Object.entries(POSES)).map(([pose, theirs]) => /** @type {const} */ ([pose, anim(animations[theirs] ?? map[theirs])]));
  const poses = /** @type {Record<Pose, Record<Dir, Frames>>} */ (Object.fromEntries(entries));
  // crop every unique cell
  mkdirSync(join(OUT, key), { recursive: true });
  /** @type {Set<string>} */
  const seen = new Set();
  for (const [pose, table] of entries) {
    for (const side of SIDES) {
      for (const [c, r] of table[side].frames) {
        const at = `${c}_${r}`;
        if (seen.has(at)) continue;
        seen.add(at);
        if (c < 1 || c > 12 || r < 1 || r > 16) throw new Error(`${name}: cell ${c},${r} out of bounds`);
        const cell = crop(pose === "dead" ? napping : sheet, (c - 1) * FRAME, (r - 1) * FRAME, FRAME, FRAME);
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
  `// Cell files live next to this module: <name>/<col>_<row>.png, <name>-<costume>/ in a costume\n` +
  `export const FRAME = ${FRAME};\n` +
  `export const CAST = ${JSON.stringify(CAST.map((k) => [k, NAMES[k]]))};\n` +
  `// How tall each character stands, in design px.\n` +
  `export const HEIGHTS = ${JSON.stringify(heights)};\n` +
  `export const CHARS = ${JSON.stringify(chars)};\n`
);

console.log(`extracted ${total} cells for ${CAST.length} characters -> ${OUT}`);
