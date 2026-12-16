// Bake Study Room F's static background from the game's own map.
// Reads: assets-src/studyroom.tmx (Tiled XML, zlib+base64 layers) and assets-src/room/*.
// Writes into <mod>/assets/room/: room.png (696×336), couch-r.png (flipped), and the props.
// Node built-ins only.

import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readPng, writePng, crop, flipH, composite, blank } from "./png.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SRC = join(ROOT, "assets-src");
const MOD = join(process.env.HOME, ".config/herdr-app/mods/hawkthorne-study-room");
const OUT = join(MOD, "assets/room");

const tmx = readFileSync(join(SRC, "studyroom.tmx"), "utf8");
const W = 29, H = 14, T = 24; // map dims (from the <map> tag)

// tileset: greendale-interior.png, 264×144 = 11 cols of 24px tiles
const tileset = readPng(join(SRC, "room/greendale-interior.png"));
const TCOLS = Math.floor(tileset.width / T);

const layerRe = /<layer[^>]*name="([^"]*)"[^>]*>[\s\S]*?<data[^>]*>([^<]*)<\/data>[\s\S]*?<\/layer>/g;
let m;
const layers = [];
while ((m = layerRe.exec(tmx))) {
  const data = inflateSync(Buffer.from(m[2].trim(), "base64"));
  const gids = new Uint32Array(data.buffer, data.byteOffset, Math.floor(data.length / 4));
  layers.push({ name: m[1], gids });
}

// The back wall one tile row further back, seamless, with the carpet repeated
// along the bottom. Rows 0-11 are the map's own rows shifted up one (dropping
// the plain striped top of the wall); rows 12-13 are pure carpet — only the
// background layer's floor tiles, so no wall fixture or side-wall trim repeats
// down the deeper floor, and no gray border band cuts it short.
const ROWS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, { src: 12, clean: true }, { src: 12, clean: true }];

const room = blank(W * T, H * T);
for (const { name, gids } of layers) {
  for (let y = 0; y < H; y++) {
    const spec = ROWS[y];
    const src = typeof spec === "number" ? spec : spec.src;
    if (spec.clean && name !== "background") continue; // pure carpet: background floor tiles only
    for (let x = 0; x < W; x++) {
      const gid = gids[src * W + x] & 0x1fffffff; // strip flip flags
      if (!gid) continue;
      const idx = gid - 1;
      const tile = crop(tileset, (idx % TCOLS) * T, Math.floor(idx / TCOLS) * T, T, T);
      composite(room, tile, x * T, y * T);
    }
  }
}

mkdirSync(OUT, { recursive: true });
writePng(join(OUT, "room.png"), room);

// props: copy as-is; couch gets a horizontally flipped twin for the right side
copyFileSync(join(SRC, "room/table.png"), join(OUT, "table.png"));
copyFileSync(join(SRC, "room/chairs.png"), join(OUT, "chairs.png"));
copyFileSync(join(SRC, "room/plant.png"), join(OUT, "plant.png"));
copyFileSync(join(SRC, "room/tallplant.png"), join(OUT, "tallplant.png"));
copyFileSync(join(SRC, "room/couch2.png"), join(OUT, "couch2.png"));

// a tiny laptop prop for working characters' seats (drawn at runtime, 12×8 px)
const laptop = blank(12, 8);
for (let x = 1; x < 11; x++) { laptop.rgba.set([40, 42, 50, 255], (5 * 12 + x) * 4); laptop.rgba.set([120, 128, 145, 255], (4 * 12 + x) * 4); }
for (let y = 6; y < 8; y++) for (let x = 2; x < 10; x++) laptop.rgba.set([70, 74, 86, 255], (y * 12 + x) * 4);
laptop.rgba.set([160, 200, 255, 255], (1 * 12 + 3) * 4);
writePng(join(OUT, "laptop.png"), laptop);

// one chair, per-seat (the game's chairs.png is a strip of five 24px cells; cell 0 alone,
// drawn facing left — toward the study table)
writePng(join(OUT, "chair.png"), crop(readPng(join(SRC, "room/chairs.png")), 0, 0, 24, 24));

console.log(`baked room.png ${room.width}×${room.height} (${layers.length} layers: ${layers.map((l) => l.name).join(", ")})`);
