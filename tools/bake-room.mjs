// Bake Study Room F's static background from the game's own map.
// Reads: the map (Tiled XML, zlib+base64 layers), its tileset and the props (see source.mjs).
// Writes into <mod>/assets/room/: room.png (696×336) and the props, each with a 1px transparent border.
// Node built-ins only.

import { mkdirSync, readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { homedir } from "node:os";
import { join } from "node:path";
import { readPng, writePng, crop, flipH, composite, blank, bordered } from "./png.mjs";
import { BASKETBALL, BAT, CHICKEN, COMPUTER, LAB, PAINTING, SMOKE, SPIDERWEB, SPLATTERS, STAR, STUDY_ROOM, TILESET, WINTER, prop } from "./source.mjs";
/** @import { Image } from "./png.mjs" */

const MOD = join(homedir(), ".config/herdr-app/mods/hawkthorne");
const OUT = join(MOD, "assets/room");

const tmx = readFileSync(STUDY_ROOM, "utf8");
const W = 29, H = 14, T = 24; // map dims (from the <map> tag)

// tileset: greendale-interior.png, 264×144 = 11 cols of 24px tiles
const tileset = readPng(TILESET);
const TCOLS = Math.floor(tileset.width / T);

const layerRe = /<layer[^>]*name="([^"]*)"[^>]*>[\s\S]*?<data[^>]*>([^<]*)<\/data>[\s\S]*?<\/layer>/g;
/** @type {{ name: string, gids: Uint32Array }[]} */
const layers = [];
for (const [, name, packed] of tmx.matchAll(layerRe)) {
  const data = inflateSync(Buffer.from(packed.trim(), "base64"));
  const gids = new Uint32Array(data.buffer, data.byteOffset, Math.floor(data.length / 4));
  layers.push({ name, gids });
}

// The back wall one tile row further back, seamless, with the carpet repeated
// along the bottom. Rows 0-11 are the map's own rows shifted up one (dropping
// the plain striped top of the wall); rows 12-13 are pure carpet — only the
// background layer's floor tiles, so no wall fixture or side-wall trim repeats
// down the deeper floor, and no gray border band cuts it short.
const ROWS = [...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((src) => ({ src, clean: false })), { src: 12, clean: true }, { src: 12, clean: true }];

const room = blank(W * T, H * T);
for (const { name, gids } of layers) {
  for (let y = 0; y < H; y++) {
    const { src, clean } = ROWS[y];
    if (clean && name !== "background") continue; // pure carpet: background floor tiles only
    for (let x = 0; x < W; x++) {
      const raw = gids[src * W + x], gid = raw & 0x1fffffff; // the top three bits are flip flags
      if (raw & 0x60000000) throw new Error(`${name}: tile ${x},${src} has an unsupported flip`);
      if (!gid) continue;
      const idx = gid - 1;
      const tile = crop(tileset, (idx % TCOLS) * T, Math.floor(idx / TCOLS) * T, T, T);
      composite(room, raw & 0x80000000 ? flipH(tile) : tile, x * T, y * T);
    }
  }
}

mkdirSync(OUT, { recursive: true });
writePng(join(OUT, "room.png"), bordered(room));

for (const name of ["table", "trashcan", "couch2", "rave-lights", "potterywheel", "potterywheelfail"]) {
  writePng(join(OUT, `${name}.png`), bordered(readPng(prop(name))));
}

writePng(join(OUT, "basketball.png"), bordered(readPng(BASKETBALL)));
const chicken = readPng(CHICKEN); // a big one, and a small one below it
writePng(join(OUT, "chicken.png"), bordered(crop(chicken, 0, 0, 24, 24)));
writePng(join(OUT, "chicken-bite.png"), bordered(crop(chicken, 2, 25, 11, 12)));

// the terminal in the middle of the first frame of the game's scanning animation
writePng(join(OUT, "computer.png"), bordered(crop(readPng(COMPUTER), 26, 1, 19, 18)));

const painting = readPng(PAINTING);
writePng(join(OUT, "painting-straight.png"), bordered(crop(painting, 0, 0, 78, 66)));
writePng(join(OUT, "painting-crooked.png"), bordered(crop(painting, 78, 0, 78, 66)));

// the secret passage: the lab's doorway, and the smoke of its potions
writePng(join(OUT, "passage.png"), bordered(crop(readPng(LAB), 48, 48, 24, 48)));
const cloud = readPng(SMOKE);
for (let i = 0; i < 6; i++) writePng(join(OUT, `smoke-${i}.png`), bordered(crop(cloud, i * 150, 0, 150, 150)));

// the themes' decorations (the mod's room.js says where each piece goes)
/** @type {(name: string, img: Image) => void} */
const baked = (name, img) => writePng(join(OUT, `${name}.png`), bordered(img));

// for Christmas: from the winter level's tileset
const winter = readPng(WINTER);
baked("tree", crop(winter, 0, 106, 92, 134));
baked("poinsettia", crop(winter, 120, 240, 24, 24));
baked("snowman", crop(winter, 240, 305, 36, 55));
const nutcracker = crop(winter, 171, 170, 22, 71);
baked("nutcracker", nutcracker);
baked("nutcracker-flipped", flipH(nutcracker));

// for Paintball: the paint, off the game's sheet of it, leaving out its largest splash,
// which is too big for the room even at half size. The last column says whether the room
// also needs the splat the other way round. The tall one takes a clear column and row
// more, so that it is an even size and halves exactly
/** @type {[string, number, number, number, number, boolean][]} */
const SPLATS = [
  ["mid", 390, 66, 114, 106, true], ["tall", 100, 45, 98, 124, false],
  ["spray", 1081, 12, 43, 51, false], ["drip", 954, 16, 30, 33, false],
];
const splats = readPng(SPLATTERS);
for (const [name, x, y, w, h, flipped] of SPLATS) {
  const splat = crop(splats, x, y, w, h);
  baked(`splat-${name}`, splat);
  if (flipped) baked(`splat-${name}-flipped`, flipH(splat));
}

// for Space: the star the game scatters
baked("star", readPng(STAR));

// for Halloween: the web the game strings along a ceiling, and a bat on the wing
// (the third of the sheet's five frames)
const web = readPng(SPIDERWEB);
baked("cobweb", web);
baked("cobweb-flipped", flipH(web));
const bat = crop(readPng(BAT), 60, 0, 30, 22);
baked("bat", bat);
baked("bat-flipped", flipH(bat));

// the monkey, 24px square: without its spoon for the way in, waving it about,
// and carrying it home
const monkeys = readPng(prop("anniesboobs"));
for (let i = 0; i < 3; i++) {
  /** @type {(row: number) => Image} */
  const cell = (row) => crop(monkeys, i * 24, row * 24, 24, 24);
  const empty = cell(0);
  for (let y = 14; y < 20; y++) empty.rgba.fill(0, (y * 24 + 15) * 4, (y + 1) * 24 * 4);
  writePng(join(OUT, `monkey-empty-${i}.png`), bordered(empty));
  writePng(join(OUT, `monkey-gloat-${i}.png`), bordered(cell(1)));
  writePng(join(OUT, `monkey-spoon-${i}.png`), bordered(flipH(cell(0))));
}

console.log(`baked room.png ${room.width}×${room.height} (${layers.length} layers: ${layers.map((l) => l.name).join(", ")})`);
