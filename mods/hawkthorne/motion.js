// Room geometry, obstacle routing and walking legs. This is the movement layer
// of the character state machine: it knows where furniture and doors are, not
// who is working or talking.

import { SEATS, DOOR, FURNITURE, CORNERS } from "./room.js";

const SPEED = 62; // px per second

/** @type {(p: Point, f: Box) => boolean} */
const inside = (p, f) => p[0] > f.x1 && p[0] < f.x2 && p[1] > f.y1 && p[1] < f.y2;
/** @type {(p: Point) => boolean} */
export const onFurniture = (p) => FURNITURE.some((f) => inside(p, f));

/** Does a straight walk go through a piece of furniture? Getting on or off it doesn't count.
 *  @type {(a: Point, b: Point, f: Box) => boolean} */
function crosses(a, b, f) {
  if (inside(a, f) || inside(b, f)) return false;
  let t0 = 0, t1 = 1;
  for (const [from, to, min, max] of [[a[0], b[0], f.x1, f.x2], [a[1], b[1], f.y1, f.y2]]) {
    if (from === to) { if (from <= min || from >= max) return false; continue; }
    const [near, far] = [(min - from) / (to - from), (max - from) / (to - from)].sort((x, y) => x - y);
    t0 = Math.max(t0, near);
    t1 = Math.min(t1, far);
  }
  return t0 < t1;
}

/** The stops of the shortest walk from a to b around the furniture.
 *  @type {(a: Point, b: Point) => Point[]} */
function route(a, b) {
  /** @type {(p: Point, q: Point) => boolean} */
  const open = (p, q) => !FURNITURE.some((f) => crosses(p, q, f));
  /** @type {{ at: Point, length: number, stops: Point[] }[]} */
  const best = [{ at: a, length: 0, stops: [] }];
  /** @type {Set<Point>} */
  const done = new Set();
  /** @type {typeof best[number] | undefined} */
  let first;
  while ((first = best.sort((p, q) => p.length - q.length).shift())) {
    const { at, length, stops } = first;
    if (at === b) return stops;
    if (done.has(at)) continue;
    done.add(at);
    for (const next of [b, ...CORNERS]) {
      if (!done.has(next) && open(at, next)) best.push({ at: next, length: length + dist(at, next), stops: [...stops, next] });
    }
  }
  return [b];
}

/** @type {(a: Point, b: Point) => number} */
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Where a character is on screen at `now`.
 *  @type {(c: Character, now: number) => Point} */
function onScreen(c, now) {
  if (!c.leg) return c.at;
  const { from, to, t0, t1 } = c.leg;
  const p = Math.min(1, (now - t0) / (t1 - t0));
  return [from[0] + (to[0] - from[0]) * p, from[1] + (to[1] - from[1]) * p];
}

/** @type {(p: Point, within?: number) => boolean} */
const inDoorway = (p, within = 15) => dist(p, [DOOR.x, DOOR.y]) <= within;

/** @type {(p: Point) => boolean} */
const inWall = (p) => p[1] < 256; // on the way in or out of a door

/** @type {Point} */
const EXIT = [DOOR.x, 250]; // through the door

/** Stop a walk in progress where the character is.
 *  @type {(c: Character, now: number) => void} */
function halt(c, now) {
  c.at = [...onScreen(c, now)];
  c.leg = null;
}

/** @type {(a: Point, b: Point, hurry: boolean) => number} */
export const legTime = (a, b, hurry) => Math.max(280, (dist(a, b) / (hurry ? 2 * SPEED : SPEED)) * 1000);

/** How long a character takes to walk to a spot.
 *  @type {(c: Pick<Character, "at">, to: Point) => number} */
export function walkTime(c, to) {
  const stops = [c.at, ...route(c.at, to)];
  return stops.slice(1).reduce((sum, stop, i) => sum + legTime(stops[i], stop, false), 0);
}

/** @type {(c: Character, to: Point, after: Phase, now: number, hop?: boolean) => Leg} */
export function startLeg(c, to, after, now, hop = false) {
  halt(c, now);
  // keep every walk inside the padded floor, and route around the furniture
  /** @type {Point} */
  const target = c.script ? to : [Math.max(70, Math.min(615, to[0])), to[1]];
  const stops = hop ? [target] : route(c.at, target);
  c.path = stops.slice(1);
  const first = stops[0];
  c.leg = { from: [...c.at], to: [...first], t0: now, t1: now + legTime(c.at, first, c.hurry), hop };
  c.dir = first[0] >= c.at[0] ? "right" : "left";
  c.phase = "to";
  c.after = after;
  return c.leg;
}

/** The place at the table a character stands at, or null if it has none or isn't there.
 *  @type {(c: Character) => Seat | null} */
export function placeOf(c) {
  const seat = c.slot?.type === "seat" && !c.leg ? SEATS[c.slot.i] : null;
  return seat && dist(c.at, [seat.x, seat.y]) < 1 ? seat : null;
}

/** Where a character is, or will be once its walk is over.
 *  @type {(c: Character) => Point} */
const goal = (c) => c.path?.at(-1) ?? c.leg?.to ?? c.at;

export { onScreen, inDoorway, inWall, EXIT, halt, goal };
