// Study Room F geometry, slot inventory, and the layered room render.
// The base room is the game's own 29×14-tile map (696×336 at 24px tiles);
// props sit at the coordinates its studyroom.tmx gives, tuned for the show's
// central-table arrangement. Z-order: background, back chairs/couches,
// back-row characters, table, front-row characters, per-character UI.

import { picture } from "./picture.js";

const ART = "mods/hawkthorne-study-room/assets/room";

export const ROOM = { w: 696, h: 336, floor: 306 };
// New agents appear at the room's door (drawn at x 456-480 in the map art).
export const DOOR = { x: 468, y: 306 };

// The study zone: gazette tables along the back wall. Five tables, slightly
// overlapping so their surfaces read as one continuous counter (the art has a
// few transparent edge pixels). TABLE_TOP 221 keeps their back edge just above
// the wall-floor line (y 240). Working characters claim a table, stand
// centered in front of it, and play the climb pose — facing the wall, arms
// over the surface.
export const TABLES = [{ x: 64 }, { x: 152 }, { x: 240 }, { x: 328 }];
export const TABLE_W = 96, TABLE_H = 48, TABLE_TOP = 221;

// Where the workers stand (feet anchor): centered on each table, on the floor
// in front of it, between the viewer and the table, facing the wall.
export const SEATS = TABLES.map((tb) => ({ x: tb.x + TABLE_W / 2, y: TABLE_TOP + 47 }));

// How far the blocked "!" reaches above the feet at the top of its bob.
export const BANG_TOP = 78;
// Design height from the floor edge up to a table worker's "!", plus 2px for rounding.
const BANG_CLEARANCE = ROOM.h - SEATS[0].y + BANG_TOP + 2;

// Wanderer activity spots. Idlers stay clear of the side walls (x padding) and
// never stand ON the couch: they can stand behind it (y 262, between the wall
// line and the couch back), in front of it (y 320, on the deeper carpet), or
// nap on it (claimed cushions).
export const TRASHCAN = { x: 455, y: 289 };            // 13×17, by the door
export const BALL_SPOT = { x: 565, y: 320 };
export const BOARD_SPOTS = [[70, 302], [160, 320], [295, 320], [485, 258]];
export const COUCH = { x: 500, y: 271, w: 70, h: 35 }; // two couch2s side by side
export const CUSHIONS = [{ x: 535, y: 290 }, { x: 605, y: 290 }];

// Where characters stand: [x, y], a dancer's width apart. The front row runs the
// length of the room below the tables, with a gap that keeps the door clear.
export const WANDER = [
  ...[70, 115, 160, 205, 250, 295, 340, 385, 430, 520, 565, 610].map((x) => [x, 320]),
  [440, 258], [485, 258], // beside the last table, behind anyone at the door
  [535, 262], [605, 262], // behind the couch
];

/** Background props: the tile room, the trash can, and the couches. */
export function roomBack(s) {
  return [
    picture(`${ART}/room.png`, 0, 0, ROOM.w, ROOM.h, s),
    picture(`${ART}/trashcan.png`, TRASHCAN.x, TRASHCAN.y, 13, 17, s),
    picture(`${ART}/couch2.png`, COUCH.x, COUCH.y, COUCH.w, COUCH.h, s),
    picture(`${ART}/couch2.png`, COUCH.x + COUCH.w, COUCH.y, COUCH.w, COUCH.h, s),
  ];
}

/** The table layer: drawn after the table workers so they work at its edge. */
export function roomTables(s) {
  return TABLES.map((tb) => picture(`${ART}/gazettetable.png`, tb.x, TABLE_TOP, TABLE_W, TABLE_H, s));
}

/** The scale that fills the pane's width with the room, capped so a table
 *  worker's "!" fits the height (snapped to a whole multiple when close and
 *  within the cap, so pixels stay square; never below 1× or above 3×). */
export function fitScale(w, h = Infinity) {
  const cap = Math.min(3, Math.max(1, h / BANG_CLEARANCE));
  const s = Math.min(cap, Math.max(1, w / ROOM.w));
  const r = Math.round(s);
  return r <= cap && Math.abs(s - r) <= 0.12 ? r : s;
}
