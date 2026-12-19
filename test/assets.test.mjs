import { before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { crop, flipH, readPng } from "../tools/png.mjs";
import { TILESET } from "../tools/source.mjs";
import { DECOR, HUNG, PROPS, SEATS, couches, propAt, roomBack, smoke, studyTable, trashcan } from "../mods/hawkthorne/room.js";
import { body } from "../mods/hawkthorne/sprites.js";
import { poseFor } from "../mods/hawkthorne/fsm.js";

const ROOT = join(import.meta.dirname, "..");
let assets;

before(() => {
  const HOME = mkdtempSync(join(tmpdir(), "hawkthorne-"));
  for (const tool of ["extract-frames", "bake-room"]) execFileSync(process.execPath, [join(ROOT, `tools/${tool}.mjs`)], { env: { ...process.env, HOME } });
  assets = join(HOME, ".config/herdr-app/mods/hawkthorne/assets");
});

const px = (img, x, y) => [...img.rgba.subarray((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)];
const pngs = () => readdirSync(assets, { recursive: true }).filter((f) => f.endsWith(".png")).map((f) => [f, readPng(join(assets, f))]);
const THEMES = Object.keys(HUNG);
const everyBack = (s) => THEMES.flatMap((theme) => [...roomBack(s, false, theme), ...roomBack(s, true, theme)]);

test("every baked image has a transparent border", () => {
  for (const [name, img] of pngs()) {
    const { width: w, height: h } = img;
    for (let x = 0; x < w; x++) assert.ok(!px(img, x, 0)[3] && !px(img, x, h - 1)[3], name);
    for (let y = 0; y < h; y++) assert.ok(!px(img, 0, y)[3] && !px(img, w - 1, y)[3], name);
  }
});

test("transparent pixels beside the art carry its colour, not white or black", () => {
  for (const [name, img] of pngs()) {
    const { width: w, height: h } = img;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (px(img, x, y)[3]) continue;
      const near = [];
      for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) if (px(img, nx, ny)[3]) near.push(px(img, nx, ny));
      }
      if (!near.length) continue;
      px(img, x, y).slice(0, 3).forEach((v, k) => {
        const c = near.map((n) => n[k]);
        assert.ok(v >= Math.min(...c) && v <= Math.max(...c), `${name} at ${x},${y}`);
      });
    }
  }
});

test("every room image the mod draws is baked from the repo", () => {
  const drawn = [...everyBack(1), ...studyTable(1), ...trashcan(1), ...couches(1), ...Object.keys(PROPS).map((name) => propAt(name, [0, 0], 1))].flatMap(sources);
  assert.ok(drawn.length > 5);
  for (const src of [...drawn, "room/rave-lights.png", ...[0, 1, 2, 3, 4, 5].flatMap((i) => sources(smoke(i, 1))), ...["empty", "gloat", "spoon"].flatMap((look) => [0, 1, 2].map((i) => `room/monkey-${look}-${i}.png`))]) readPng(join(assets, src.split("/assets/").at(-1)));
});

test("a prop is baked at the size it is drawn, from packed palettes too", () => {
  for (const [name, [w, h]] of Object.entries(PROPS)) {
    const img = readPng(join(assets, `room/${name}.png`));
    assert.deepEqual([img.width, img.height], [w + 2, h + 2], name);
  }
  const [r, g, b, a] = px(readPng(join(assets, "room/chicken.png")), 13, 13);
  assert.ok(a === 255 && r > g && g > b, `chicken is golden brown, not ${[r, g, b, a]}`);
});

test("a decoration is baked at the size the room draws it, or a whole multiple of it", () => {
  const names = Object.keys(DECOR);
  const drawn = THEMES.flatMap((theme) => roomBack(1, false, theme)).flatMap(images).filter((i) => names.some((name) => i.src.endsWith(`/${name}.png`)));
  assert.equal(drawn.length, Object.values(HUNG).flat().length);
  for (const { src, clip } of drawn) {
    const img = readPng(join(assets, src.split("/assets/").at(-1)));
    const times = [1, 2, 3].find((k) => Math.round((img.width - 2) / k) === clip.w && Math.round((img.height - 2) / k) === clip.h);
    assert.ok(times, `${src} is ${img.width - 2}×${img.height - 2}, drawn ${clip.w}×${clip.h}`);
  }
});

test("the right wall's baseboard mirrors the left one", () => {
  const room = crop(readPng(join(assets, "room/room.png")), 1, 1, 696, 336);
  const tiles = readPng(TILESET);
  const tile = flipH(crop(tiles, (26 % 11) * 24, Math.floor(26 / 11) * 24, 24, 24)); // gid 27, mirrored in the map
  const at = crop(room, 27 * 24, 10 * 24, 24, 24);
  for (let i = 0; i < 24 * 24; i++) if (tile.rgba[i * 4 + 3] === 255) assert.deepEqual([...at.rgba.subarray(i * 4, i * 4 + 4)], [...tile.rgba.subarray(i * 4, i * 4 + 4)]);
});

/** Every image under an element, with the box that clips it. */
function images(el, clip = null) {
  const get = (name) => el.calls.findLast(([n]) => n === name)?.[1];
  const box = { src: get("src"), left: get("left"), top: get("top"), w: get("w"), h: get("h") };
  if (box.src) return [{ ...box, clip }];
  const inner = el.calls.some(([n]) => n === "overflow_hidden") ? box : clip;
  return el.calls.flatMap(([n, a]) => (n === "child" ? [a] : n === "children" ? a : [])).filter((k) => k?.calls).flatMap((k) => images(k, inner));
}
const sources = (el) => images(el).map((i) => i.src);

test("the border of every image is clipped off at any scale", () => {
  for (const s of [1, 1.29, 2, 2.03]) {
    const all = [...everyBack(s), ...studyTable(s), ...trashcan(s), ...couches(s), ...Object.keys(PROPS).map((name) => propAt(name, [50, 50], s)), body("jeff", "walk", "left", 0, s)].flatMap((el) => images(el));
    assert.ok(all.length >= 10);
    for (const i of all) {
      assert.ok(i.clip, `${i.src} is clipped`);
      // the art starts where its box does, and reaches its far corner: so the border, one
      // pixel of the image at this scale, is cut off, give or take the box's rounding
      const border = i.w / readPng(join(assets, i.src.split("/assets/").at(-1))).width;
      assert.ok(Math.abs(i.left + border) < 0.01 && Math.abs(i.top + border) < 0.01, `${i.src}: its art starts at ${i.left + border}, ${i.top + border}`);
      assert.ok(i.left + i.w - border >= i.clip.w - 0.5 && i.top + i.h - border >= i.clip.h - 0.5, `${i.src}: its art stops short of its box`);
    }
  }
});

test("each character's recorded height is where their standing sprite tops out", async () => {
  const { CHARS, HEIGHTS } = await import(pathToFileURL(join(assets, "characters/data.js")).href + "?baked");
  for (const name of Object.keys(CHARS)) {
    const [[c, r]] = CHARS[name].idle.left.frames;
    const img = readPng(join(assets, `characters/${name}/${c}_${r}.png`));
    const top = [...Array(img.height).keys()].find((y) => [...Array(img.width).keys()].some((x) => px(img, x, y)[3]));
    assert.ok(Math.abs(HEIGHTS[name] - (49 - top)) <= 1, `${name}: ${HEIGHTS[name]}`);
  }
});

test("every character has a 22px face", () => {
  const faces = pngs().filter(([name]) => name.endsWith("face.png"));
  assert.equal(faces.length, 13);
  for (const [name, img] of faces) assert.deepEqual([img.width, img.height], [24, 24], name);
});

test("a napper is drawn lying down, with nothing above them but a hat", async () => {
  const { CHARS } = await import(pathToFileURL(join(assets, "characters/data.js")).href + "?naps");
  for (const [name, poses] of Object.entries(CHARS)) {
    for (const [c, r] of Object.values(poses.dead).flatMap((t) => t.frames)) {
      const img = readPng(join(assets, `characters/${name}/${c}_${r}.png`));
      const top = [...Array(img.height).keys()].find((y) => [...Array(img.width).keys()].some((x) => px(img, x, y)[3]));
      assert.ok(img.height - 1 - top <= (name.includes("-") ? 34 : 27), `${name} ${c},${r} is ${img.height - 1 - top}px tall`);
    }
  }
});

test("the mod draws every pose that is baked, and bakes every pose it draws", async () => {
  const { CHARS } = await import(pathToFileURL(join(assets, "characters/data.js")).href + "?poses");
  const phases = ["stand", "dance", "chat", "spar", "nap", "board", "mope", "ball", "blocked"];
  // the poses in the acts' scripts
  const drawn = new Set(["walk", ...readFileSync(join(ROOT, "mods/hawkthorne/acts.js"), "utf8").matchAll(/(?:pose|gait): "(\w+)"|(?<=\[)"(interact|punch)"/g).map((m) => m[1] ?? m[2])]);
  for (const phase of phases) for (const stage of [0, 1, 2]) for (const now of [0, 650]) {
    for (const status of ["idle", "working"]) for (const i of SEATS.keys()) drawn.add(poseFor({ addr: "t1", leg: null, slot: { type: "seat", i }, made: false, phase, stage, status }, now));
  }
  for (const poses of Object.values(CHARS)) assert.deepEqual(Object.keys(poses).sort(), [...drawn].sort());
});

test("every outfit of the Dean's is baked", async () => {
  const { CHARS } = await import(pathToFileURL(join(assets, "characters/data.js")).href + "?dean");
  const outfits = /OUTFITS = \[(.*?)\]/.exec(readFileSync(join(ROOT, "mods/hawkthorne/acts.js"), "utf8"))[1].match(/\w+/g);
  assert.equal(outfits.length, 7);
  for (const name of outfits) assert.ok(CHARS[`dean-${name}`], name);
});
