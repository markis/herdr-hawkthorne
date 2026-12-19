// Spots on the floor and at the table: clearance checks, seat claims, entrances
// and the search for a free place to stand, sit or celebrate.

import { SEATS, WANDER, DOOR } from "./room.js";
import { hash } from "./random.js";
import { onFurniture, onScreen, inDoorway, inWall, goal } from "./motion.js";

/** How far a character reaches from its feet: to each side, and up.
 *  @type {(doing: Phase) => [number, number]} */
const reach = (doing) => (doing === "nap" ? [24, 26] : doing === "dance" ? [22, 46] : [15, 46]);

/** Is there room at a spot, given where everyone else is or is heading?
 *  `slack` scales the room asked for; `where` says which place of theirs counts.
 *  @type {(chars: Characters, c: Character, spot: Point, doing?: Phase, slack?: number, where?: (o: Character) => Point) => boolean} */
export function clear(chars, c, [x, y], doing = "stand", slack = 1, where = goal) {
  const [w, h] = reach(doing);
  for (const o of chars.values()) {
    if (o === c) continue;
    const [ow, oh] = reach(o.leg ? o.after : o.phase);
    // whoever is in an act keeps all its spots until it is over
    for (const [ox, oy] of [where(o), ...(o.spots ?? [])]) {
      if (Math.abs(ox - x) < (w + ow) * slack && y - h * slack < oy && oy - oh * slack < y) return false;
    }
  }
  return true;
}

/** Can a character stay where it is: room around it, and not in a doorway or on the furniture?
 *  @type {(chars: Characters, c: Character, doing?: Phase) => boolean} */
const settled = (chars, c, doing) =>
  clear(chars, c, c.at, doing) && !onFurniture(c.at) && !inDoorway(c.at) && !inWall(c.at);

/** @type {(chars: Characters, c: Character, type: "seat" | "couch") => Set<number>} */
const taken = (chars, c, type) => new Set(
  [...chars.values()].flatMap((o) => (o !== c && o.slot?.type === type ? [o.slot.i] : [])));

/** @type {(chars: Characters, c: Character) => { x: number, y: number }} */
function claimSeat(chars, c) {
  if (c.slot?.type === "seat") return SEATS[c.slot.i]; // keep the spot through a blocked spell
  const used = taken(chars, c, "seat");
  for (let i = 0; i < SEATS.length; i++) {
    if (used.has(i)) continue;
    c.slot = { type: "seat", i };
    return SEATS[i];
  }
  c.slot = null; // overflow: wait on the floor, away from everyone
  const [x, y] = settled(chars, c) ? c.at : freeSpot(chars, c) ?? c.at;
  return { x, y };
}

/** Where a new character appears: the door, or if someone is in it, a spot of their own.
 *  @type {(chars: Characters, c: Character, now: number) => Point} */
function entrance(chars, c, now) {
  const start = hash(c.addr) % WANDER.length;
  /** @type {Point[]} */
  const spots = [[DOOR.x, DOOR.y], ...WANDER.slice(start), ...WANDER.slice(0, start)];
  return spots.find((spot) => clear(chars, c, spot) && clear(chars, c, spot, "stand", 1, (o) => onScreen(o, now)))
    ?? freeSpot(chars, c) ?? c.at;
}

// The gaps between neighbours in a row, for when every spot is taken.
/** @type {Point[]} */
const GAPS = WANDER.slice(1).flatMap(([x, y], i) => {
  const [before, row] = WANDER[i], middle = (x + before) / 2;
  return y === row && Math.abs(middle - DOOR.x) > 30 ? [/** @type {Point} */ ([middle, y])] : [];
});

/** A spot with room for `doing`, different each time they choose; null in a full
 *  room. One who has to move can also squeeze in between two others.
 *  @type {(chars: Characters, c: Character, doing?: Phase, squeeze?: boolean) => Point | null} */
function freeSpot(chars, c, doing = "stand", squeeze = true) {
  for (const [spots, slack] of /** @type {[Point[], number][]} */ (squeeze ? [[WANDER, 1], [GAPS, 0.5]] : [[WANDER, 1]])) {
    const start = hash(`${c.addr}#${c.mood++}`) % spots.length;
    for (let k = 0; k < spots.length; k++) {
      const spot = spots[(start + k) % spots.length];
      if (clear(chars, c, spot, doing, slack)) return spot;
    }
  }
  return null;
}

/** The closest spot with room, or null.
 *  @type {(chars: Characters, c: Character) => Point | null} */
const nearestSpot = (chars, c) => WANDER.filter((spot) => clear(chars, c, spot))
  .sort((a, b) => Math.hypot(c.at[0] - a[0], c.at[1] - a[1]) - Math.hypot(c.at[0] - b[0], c.at[1] - b[1]))[0] ?? null;

export { settled, taken, claimSeat, entrance, freeSpot, nearestSpot };
