// Study Room F geometry, slot inventory, and the layered room render.
// The base room is the game's own 29×14-tile map (696×336 at 24px tiles);
// the props are placed by hand. Everything here is drawn behind the characters.

import { picture } from "./picture.js";
/** @import { NativeElement } from "gpui-kit" */

const ART = "mods/hawkthorne/assets/room";

export const ROOM = { w: 696, h: 336 };
// New agents appear at the room's door (drawn at x 456-480 in the map art).
export const DOOR = { x: 468, y: 306 };

// The study table, at the far left, and the computer on it.
const TABLE = { x: 112, y: 248, w: 74, h: 54 };
const COMPUTER = { x: 140, y: 246, w: 19, h: 18 };
/** The depth of the table: people behind it have their feet above this line. */
export const TABLE_DEPTH = 280;

// Where the workers stand around the table, in the order the places fill up:
// feet, the way they face, how they work, and where their nameplate goes (its
// middle and top), so that six plates fit without covering anybody. The table's
// sides slant, so those at the front and the right stand closer in.
/** @type {Seat[]} */
export const SEATS = [
  { x: 130, y: 266, dir: "right", pose: "interact", plate: [78, 194] },
  { x: 174, y: 285, dir: "left", pose: "interact", plate: [212, 291] },
  { x: 126, y: 316, dir: "right", pose: "climb", plate: [110, 317] },
  { x: 100, y: 290, dir: "right", pose: "interact", plate: [71, 291] },
  { x: 166, y: 266, dir: "left", pose: "interact", plate: [226, 194] },
  { x: 152, y: 316, dir: "left", pose: "climb", plate: [198, 317] },
];

// What nobody walks through, and the corners to walk around it by. The couches
// stand against the wall on their right.
/** @type {Box[]} */
export const FURNITURE = [
  { x1: 114, y1: 268, x2: 164, y2: 302 },
  { x1: 494, y1: 262, x2: 646, y2: 306 },
];
/** @type {Point[]} */
export const CORNERS = [[108, 264], [192, 264], [108, 304], [172, 304], [476, 262], [476, 306]];

// How far the blocked "!" reaches above the feet at the top of its bob.
export const BANG_TOP = 78;
// Design height from the floor edge up to the highest table worker's "!", plus 2px for rounding.
const BANG_CLEARANCE = ROOM.h - Math.min(...SEATS.map((s) => s.y)) + BANG_TOP + 2;

// Wanderer activity spots. Idlers stay clear of the side walls (x padding) and
// never stand ON the couch: they can stand behind it (y 262, between the wall
// line and the couch back), in front of it (y 320, on the deeper carpet), or
// nap on it (claimed cushions).
export const TRASHCAN = { x: 455, y: 289 };            // 13×17, by the door
export const BALL_SPOT = { x: 565, y: 320 };
/** @type {Point[]} */
export const BOARD_SPOTS = [[290, 262], [380, 262], [485, 258], [335, 320]];
export const COUCH = { x: 500, y: 271, w: 70, h: 35 }; // two couch2s side by side
export const CUSHIONS = [{ x: 535, y: 290 }, { x: 605, y: 290 }];
/** @type {Point[]} */
export const COUCH_SPOTS = [[552, 288], [516, 288], [588, 288], [624, 288]]; // standing on them

// Where characters stand: [x, y], a dancer's width apart, to the right of the
// study table and with a gap that keeps the door clear.
/** @type {Point[]} */
export const WANDER = [
  ...[290, 335, 380, 425, 520, 565, 610].map((x) => /** @type {Point} */ ([x, 320])),
  ...[290, 335, 380, 425].map((x) => /** @type {Point} */ ([x, 262])),
  [485, 258], // behind anyone at the door
  [535, 262], [605, 262], // behind the couch
];

// The painting on the back wall, drawn at half its size, and where to stand to
// straighten it. That opens the secret passage, in the wall beside it.
const PAINTING = { x: 316, y: 190, w: 78, h: 66 };
/** @type {Point} */
export const PAINTING_SPOT = [335, 262];
const PASSAGE = { x: 368, y: 192, w: 24, h: 48 };
/** @type {Point} */
export const PASSAGE_SPOT = [380, 246];
// Where the monkey's pursuer gives up, by the vent.
/** @type {Point} */
export const CHASE_SPOT = [70, 312];

// The Christmas tree on the back wall, drawn at half its size in a gap between
// those who stand behind the couch, and the poinsettia over the door.
const TREE = { x: 547, y: 189, w: 92, h: 134 };
const POINSETTIA = { x: 456, y: 186, w: 24, h: 24 };

/** Background props: the tile room, the painting, the passage if it is `open`, and the
 *  decorations at `christmas`.
 *  @type {(s: number, open: boolean, christmas?: boolean) => NativeElement[]} */
export function roomBack(s, open, christmas = false) {
  return [
    picture(`${ART}/room.png`, 0, 0, ROOM.w, ROOM.h, s),
    picture(`${ART}/painting-${open ? "straight" : "crooked"}.png`, PAINTING.x * 2, PAINTING.y * 2, PAINTING.w, PAINTING.h, s / 2),
    ...(open ? [picture(`${ART}/passage.png`, PASSAGE.x, PASSAGE.y, PASSAGE.w, PASSAGE.h, s)] : []),
    ...(christmas ? [
      picture(`${ART}/tree.png`, TREE.x * 2, TREE.y * 2, TREE.w, TREE.h, s / 2),
      picture(`${ART}/poinsettia.png`, POINSETTIA.x, POINSETTIA.y, POINSETTIA.w, POINSETTIA.h, s),
    ] : []),
  ];
}

/** The trash can and the couches, which people can be behind; the line their feet are above then. */
export const CAN_DEPTH = TRASHCAN.y + 17, COUCH_DEPTH = COUCH.y + COUCH.h;
/** @type {(s: number) => NativeElement[]} */
export const trashcan = (s) => [picture(`${ART}/trashcan.png`, TRASHCAN.x, TRASHCAN.y, 13, 17, s)];
/** @type {(s: number) => NativeElement[]} */
export const couches = (s) => [0, COUCH.w].map((dx) => picture(`${ART}/couch2.png`, COUCH.x + dx, COUCH.y, COUCH.w, COUCH.h, s));

// What the acts bring along: [width, height, how many times smaller it is drawn].
/** @type {Record<PropName, [number, number, number]>} */
export const PROPS = {
  potterywheel: [23, 27, 1], potterywheelfail: [23, 27, 1],
  basketball: [18, 16, 2], chicken: [24, 24, 1], "chicken-bite": [11, 12, 1],
};
/** A prop, the middle of its bottom edge at (x, y).
 *  @type {(name: PropName, at: Point, s: number) => NativeElement} */
export function propAt(name, [x, y], s) {
  const [w, h, less] = PROPS[name];
  return picture(`${ART}/${name}.png`, x * less - w / 2, y * less - h, w, h, s / less);
}

/** The study table with its computer.
 *  @type {(s: number) => NativeElement[]} */
export const studyTable = (s) => [
  picture(`${ART}/table.png`, TABLE.x, TABLE.y, TABLE.w, TABLE.h, s),
  picture(`${ART}/computer.png`, COMPUTER.x, COMPUTER.y, COMPUTER.w, COMPUTER.h, s),
];

/** A frame of the smoke that comes out of the passage, drawn at a third of its size.
 *  @type {(i: number, s: number) => NativeElement} */
export const smoke = (i, s) =>
  picture(`${ART}/smoke-${i}.png`, (PASSAGE_SPOT[0] - 25) * 3, (PASSAGE_SPOT[1] - 50) * 3, 150, 150, s / 3);

/** The scale that fills the pane's width with the room, capped so a table
 *  worker's "!" fits the height (snapped to a whole multiple when close and
 *  within the cap, so pixels stay square; never below 1× or above 3×).
 *  @type {(w: number, h: number) => number} */
export function fitScale(w, h) {
  const cap = Math.min(3, Math.max(1, h / BANG_CLEARANCE));
  const s = Math.min(cap, Math.max(1, w / ROOM.w));
  const r = Math.round(s);
  return r <= cap && Math.abs(s - r) <= 0.12 ? r : s;
}

// Herdr's own sidebar folds to a rail below this width.
export const RAIL = 160;

/** The scale of the close-up in the sidebar: the game's own size, under the same cap.
 *  @type {(h: number) => number} */
export const closeScale = (h) => Math.min(1, h / BANG_CLEARANCE);
