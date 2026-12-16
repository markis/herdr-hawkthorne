// Compose a side-view "sit" pose for every character from their standing idle
// frame: the torso drops onto the seat, the leg block rotates 90° into a lap
// pointing forward, and the lower shins dangle below the knee. No such pose
// exists in the game (the player never sits), so this is pixel surgery.
//
// Usage: node tools/sit-poses.mjs [--preview]   (writes assets-src/sit-preview.png)

import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { readPng, writePng, crop, blank, composite } from "./png.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SRC = join(ROOT, "assets-src");
const FRAME = 48;

const CAST = [
  "jeff", "britta", "abed", "troy", "annie", "shirley", "pierce",
  "dean", "chang", "leonard", "garrett", "fatneil", "vicki",
];

// --- analysis helpers ------------------------------------------------------

const alphaAt = (img, x, y) => img.rgba[(y * img.width + x) * 4 + 3] > 100;

/** Row-wise opaque-width profile of a cell. */
function rowProfile(cell) {
  const rows = [];
  for (let y = 0; y < FRAME; y++) {
    let minX = FRAME, maxX = -1;
    for (let x = 0; x < FRAME; x++) if (alphaAt(cell, x, y)) { if (x < minX) minX = x; if (x > maxX) maxX = x; }
    rows.push({ minX, maxX, w: maxX - minX + 1 });
  }
  return rows;
}

/** Find head top, hip, knee and feet rows of a standing cell by proportion
 *  (the idle frames are one solid mass — no gap to detect). */
function anatomy(cell) {
  const prof = rowProfile(cell);
  const headTop = prof.findIndex((r) => r.w > 0);
  let feetBottom = headTop;
  for (let y = FRAME - 1; y >= headTop; y--) if (prof[y].w > 0) { feetBottom = y; break; }
  const H = feetBottom - headTop + 1;
  return {
    headTop, feetBottom,
    hipRow: Math.round(headTop + H * 0.55),
    kneeRow: Math.round(headTop + H * 0.72),
  };
}

/** The tight horizontal bbox of a row range. */
function xRange(cell, y0, y1) {
  let minX = FRAME, maxX = -1;
  for (let y = y0; y <= y1; y++) for (let x = 0; x < FRAME; x++)
    if (alphaAt(cell, x, y)) { if (x < minX) minX = x; if (x > maxX) maxX = x; }
  return { minX, maxX };
}

const rotCW = (img) => {
  const out = blank(img.height, img.width);
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const [nx, ny] = [img.height - 1 - y, x];
    out.rgba.set(img.rgba.subarray((y * img.width + x) * 4, (y * img.width + x) * 4 + 4), (ny * out.width + nx) * 4);
  }
  return out;
};
const rotCCW = (img) => {
  const out = blank(img.height, img.width);
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const [nx, ny] = [y, img.width - 1 - x];
    out.rgba.set(img.rgba.subarray((y * img.width + x) * 4, (y * img.width + x) * 4 + 4), (ny * out.width + nx) * 4);
  }
  return out;
};

/** Build a seated cell from a standing cell. facing: "left" | "right" | "front".
 *  The idle frames face the camera, so "front" centers the lap under the torso
 *  (knees toward the viewer) — the classic at-the-table look; the side variants
 *  swing the lap left or right for couches and head-of-table seats. */
export function sitPose(standing, facing) {
  const a = anatomy(standing);
  const SEAT = a.feetBottom - 7;            // where the butt lands
  const out = blank(FRAME, FRAME);

  // 1. torso: rows headTop..hipRow-1, dropped so the hip line sits on the seat
  const torsoH = a.hipRow - a.headTop;
  composite(out, crop(standing, 0, a.headTop, FRAME, torsoH), 0, SEAT - a.hipRow + 1);

  // 2. the legs' x range below the hip
  const legs = xRange(standing, a.hipRow, a.feetBottom);
  const front = 10; // columns of the front leg only (keeps the lap slim)
  const legX0 = facing === "left" ? legs.minX
    : facing === "right" ? legs.maxX - front + 1
    : Math.round((legs.minX + legs.maxX) / 2) - front / 2; // centered

  // 3. lap: the thigh block rotated forward
  const thighH = a.kneeRow - a.hipRow;
  const thigh = crop(standing, legX0, a.hipRow, front, thighH);
  const lap = facing === "right" ? rotCCW(thigh) : rotCW(thigh);
  const torsoMid = Math.round((legs.minX + legs.maxX) / 2);
  const lapX = facing === "front" ? torsoMid - Math.round(lap.width / 2)
    : facing === "left" ? legX0 - lap.width + 3 : legX0 + front - 3;
  const lapY = SEAT - lap.height + 2;
  composite(out, lap, Math.max(0, Math.min(FRAME - lap.width, lapX)), lapY);

  // 4. shin: the lower leg dangles below the knee
  const shinH = a.feetBottom - a.kneeRow + 1;
  const shin = crop(standing, legX0, a.kneeRow, front, shinH);
  const kneeX = facing === "front" ? torsoMid - Math.round(front / 2)
    : facing === "left" ? lapX : lapX + lap.width - front;
  composite(out, shin, Math.max(0, Math.min(FRAME - front, kneeX)), lapY + lap.height - 3);

  return out;
}

// --- preview / extraction ---------------------------------------------------

const cellOf = (sheet, c, r) => crop(sheet, (c - 1) * FRAME, (r - 1) * FRAME, FRAME, FRAME);

function build(name) {
  const sheet = readPng(join(SRC, "characters", name, "base.png"));
  const leftCell = cellOf(sheet, 1, 1);  // character_map: idle left = (1,1)
  const rightCell = cellOf(sheet, 1, 2); // idle right = (1,2)
  return {
    front: sitPose(leftCell, "front"),
    left: sitPose(leftCell, "left"),
    right: sitPose(rightCell, "right"),
  };
}

if (process.argv[1].endsWith("sit-poses.mjs")) {
  const names = process.argv.includes("--all") ? CAST : ["jeff"];
  const strip = blank(FRAME * 5 + 16, (FRAME + 4) * names.length);
  let y = 0;
  for (const name of names) {
    const sheet = readPng(join(SRC, "characters", name, "base.png"));
    const variants = build(name);
    const row = [cellOf(sheet, 1, 1), variants.front, variants.left, variants.right, cellOf(sheet, 1, 2)];
    row.forEach((img, i) => composite(strip, img, i * (FRAME + 3), y));
    y += FRAME + 4;
  }
  writePng(join(SRC, "sit-preview.png"), strip);
  console.log(`wrote assets-src/sit-preview.png (${strip.width}x${strip.height}) for: ${names.join(", ")}`);
  console.log("columns: stand | sit-front | sit-left | sit-right | stand");
}
