// Character choreography: slot claims, walking legs, elbow room and idle
// decisions. All state lives in the chars Map the View owns; a
// leg is { from, to, t0, t1, hop } and the feet point transitions natively to
// leg.to over the remaining time (the pattern world-of-codecraft ships).

import { SEATS, WANDER, DOOR, TRASHCAN, BALL_SPOT, BOARD_SPOTS, CUSHIONS, FURNITURE, CORNERS } from "./room.js";
import { script } from "./phrases.js";

const SPEED = 62; // px per second
const DANCE = 4600; // ms of celebration once a finished character is in place
const TURN = 2600; // ms a spoken line stays up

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

/** @type {(s: string) => number} */
export function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** @type {(addr: string, now: number) => Character} */
export function newChar(addr, now) {
  return {
    addr, char: /** @type {string} */ (/** @type {unknown} */ (null)), // assignCast fills it in
    at: [DOOR.x, DOOR.y], dir: "left", leg: null, path: null, slot: null,
    after: "stand", phase: "stand", status: null, mood: 0,
    next: now + 600 + (hash(addr) % 2400), doneAt: 0,
    leaving: false, partner: null, say: null, stage: 0, stageAt: 0, ball: null, made: false, costume: null,
    act: null, script: null, spots: null, pose: "idle", gait: null, hurry: false, hidden: false, peek: 0, prop: null, end: null,
  };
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
const legTime = (a, b, hurry) => Math.max(280, (dist(a, b) / (hurry ? 2 * SPEED : SPEED)) * 1000);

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

/** Break off whatever a character is doing, where it is.
 *  @type {(chars: Characters, c: Character, now: number) => void} */
function interrupt(chars, c, now) {
  if (c.partner) endDuet(chars, c, now);
  if (c.slot?.type === "couch") c.slot = null; // a status change means getting up off the couch
  c.stage = 0;
  c.ball = null;
  c.path = null; // a status change cancels any routed walk in progress
  c.script = c.act = c.spots = null;
  offStage(c);
  halt(c, now);
}

/** Send a character whose agent is closed out of the door.
 *  @type {(chars: Characters, c: Character, now: number) => void} */
function leave(chars, c, now) {
  interrupt(chars, c, now);
  Object.assign(c, { leaving: true, slot: null, status: null });
  startLeg(c, EXIT, "stand", now);
}

/** Status transition for one character.
 *  @type {(chars: Characters, c: Character, status: Status, now: number) => void} */
function transition(chars, c, status, now) {
  interrupt(chars, c, now);
  if (status === "working") {
    const s = claimSeat(chars, c);
    startLeg(c, [s.x, s.y], "stand", now);
  } else if (status === "blocked") {
    c.phase = "blocked"; // stand up where they are; a study-zone spot stays claimed
    // places at the table are closer together than elsewhere
    const spot = placeOf(c) || (clear(chars, c, c.at) && !onFurniture(c.at) && !inWall(c.at)) ? null : nearestSpot(chars, c);
    if (spot) startLeg(c, spot, "blocked", now);
  } else if (status === "done") {
    // step away from a table first, then celebrate — the freed spot can be
    // re-claimed at once, and nobody should dance on top of its new owner
    const spot = c.slot?.type !== "seat" && settled(chars, c, "dance") ? null : freeSpot(chars, c, "dance");
    c.slot = null;
    if (spot) { startLeg(c, spot, "dance", now); return; }
    c.phase = "dance";
    c.doneAt = now + DANCE;
  } else { // idle: leave the table, the doorway or a pile for a spot of their own
    const leaving = c.slot?.type === "seat" || !settled(chars, c);
    c.slot = null;
    c.phase = "stand";
    c.next = now + 900;
    const spot = leaving ? freeSpot(chars, c) : null;
    if (spot) c.next = startLeg(c, spot, "stand", now).t1 + 900;
  }
}

/** How far a character reaches from its feet: to each side, and up.
 *  @type {(doing: Phase) => [number, number]} */
const reach = (doing) => (doing === "nap" ? [24, 26] : doing === "dance" ? [22, 46] : [15, 46]);

/** The place at the table a character stands at, or null if it has none or isn't there.
 *  @type {(c: Character) => Seat | null} */
export function placeOf(c) {
  const seat = c.slot?.type === "seat" && !c.leg ? SEATS[c.slot.i] : null;
  return seat && dist(c.at, [seat.x, seat.y]) < 1 ? seat : null;
}

/** Where a character is, or will be once its walk is over.
 *  @type {(c: Character) => Point} */
const goal = (c) => c.path?.at(-1) ?? c.leg?.to ?? c.at;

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
  .sort((a, b) => dist(c.at, a) - dist(c.at, b))[0] ?? null;

// --- interactions -----------------------------------------------------------

/** Face two characters toward each other and start a chat or a sparring match.
 *  @type {(chars: Characters, c: Character, now: number, phase: "chat" | "spar") => void} */
function beginDuet(chars, c, now, phase) {
  const p = c.partner && chars.get(c.partner);
  if (!p || p === c || p.status !== "idle" || p.partner || p.act || p.leg || dist(c.at, p.at) > 50) { // partner walked off or got busy
    c.partner = null;
    c.phase = "stand";
    c.next = now + 2000;
    return;
  }
  c.phase = phase;
  c.dir = p.at[0] >= c.at[0] ? "right" : "left";
  c.next = now + 2600 + (hash(c.addr + "c") % (phase === "spar" ? 3500 : 4000));
  p.partner = c.addr;
  p.phase = phase;
  p.dir = c.dir === "right" ? "left" : "right";
  p.next = c.next + 400;
  if (phase === "chat" && hash(`${c.addr}say${c.mood}`) % 3 === 0) converse(c, p, now);
}

/** Gives a chat its lines, one turn after the other, and makes it last as long.
 *  @type {(c: Character, p: Character, now: number) => void} */
function converse(c, p, now) {
  const turns = script(c.char, p.char, hash(`${c.addr}line${c.mood}`));
  if (!turns) return;
  for (const o of [c, p]) {
    const i = turns.findIndex(([who], k) => who === o.char && (c.char !== p.char || (k === 0) === (o === c)));
    o.say = i < 0 ? { text: null, t0: 0, t1: 0 } : { text: turns[i][1], t0: now + i * TURN, t1: now + (i + 1) * TURN };
    o.next = now + turns.length * TURN + (o === c ? 0 : 400);
  }
}

/** What a character's bubble shows: a line, "dots", or null for no bubble.
 *  @type {(c: Character, now: number) => string | null} */
export function speech(c, now) {
  if ((c.phase !== "chat" && c.phase !== "act") || c.leg || (c.phase === "act" && !c.say)) return null;
  if (!c.say) return "dots";
  return now >= c.say.t0 && now < c.say.t1 ? c.say.text : null;
}

/** End a chat or spar on both sides.
 *  @type {(chars: Characters, c: Character, now: number) => void} */
function endDuet(chars, c, now) {
  const p = c.partner && chars.get(c.partner);
  c.partner = c.say = null;
  if (c.phase === "chat" || c.phase === "spar") { c.phase = "stand"; c.next = now + 1200 + (hash(c.addr + "e") % 2500); }
  if (p && p.partner === c.addr) {
    p.partner = p.say = null;
    if (p.phase === "chat" || p.phase === "spar") { p.phase = "stand"; p.next = now + 1200 + (hash(p.addr + "e") % 2500); }
  }
}

/** Find a nearby idle partner to walk to (for chats and sparring).
 *  @type {(chars: Characters, c: Character) => Character | null} */
function findPartner(chars, c) {
  const partners = [...chars.values()].filter((o) =>
    o !== c && o.status === "idle" && !o.leg && !o.partner && o.phase === "stand" &&
    Math.hypot(o.at[0] - c.at[0], o.at[1] - c.at[1]) < 260);
  return partners.length > 0 ? partners[hash(c.addr + "#" + c.mood) % partners.length] : null;
}

/** How long each trashketball stage runs.
 *  @type {(c: Character) => number} */
function stageDur(c) {
  return c.stage === 0 ? 700 : c.stage === 1 ? 550 : 1900;
}

/** An idle character picks something to do. Weighted by the CHOICES table.
 *  @type {["chat" | "spar" | "nap" | "board" | "ball" | "mope" | "wander" | "stay", number][]} */
const CHOICES = [
  ["chat", 25], ["spar", 10], ["nap", 9], ["board", 10], ["ball", 9],
  ["mope", 6], ["wander", 19], ["stay", 12],
];

/** @type {(chars: Characters, c: Character, now: number) => void} */
function idleDecision(chars, c, now) {
  // someone parked too close since the last decision? find a roomier spot first
  if (!clear(chars, c, c.at) && WANDER.some((spot) => clear(chars, c, spot))) {
    const spot = /** @type {Point} */ (freeSpot(chars, c)); // there is one, as just seen
    c.next = startLeg(c, spot, "stand", now).t1 + 4500 + (hash(c.addr + "w") % 6000);
    return;
  }
  let roll = (hash(`${c.addr}#${c.mood++}`) % 1000) / 10;
  for (const [what, weight] of CHOICES) {
    if (roll >= weight) { roll -= weight; continue; }
    switch (what) {
      case "chat":
      case "spar": {
        const p = findPartner(chars, c);
        if (!p) break;
        const gap = what === "chat" ? 30 : 34;
        const sides = [-gap, gap].sort((a, b) => Math.abs(p.at[0] + a - c.at[0]) - Math.abs(p.at[0] + b - c.at[0]));
        for (const side of sides) {
          /** @type {Point} */
          const spot = [p.at[0] + side, p.at[1]];
          if (spot[0] < 70 || spot[0] > 615 || onFurniture(spot) || inDoorway(spot, 30) || !clear(chars, c, spot)) continue;
          c.partner = p.addr;
          startLeg(c, spot, what, now);
          return;
        }
        break;
      }
      case "nap": {
        // on a couch cushion, claimed so nobody piles on
        const used = taken(chars, c, "couch");
        for (let i = 0; i < CUSHIONS.length; i++) {
          if (used.has(i) || !clear(chars, c, [CUSHIONS[i].x, CUSHIONS[i].y], "nap")) continue;
          c.slot = { type: "couch", i };
          startLeg(c, [CUSHIONS[i].x, CUSHIONS[i].y], "nap", now, true); // hop up onto it
          return;
        }
        break;
      }
      case "board": {
        const spot = BOARD_SPOTS[hash(c.addr + "#" + c.mood) % BOARD_SPOTS.length];
        if (clear(chars, c, spot)) { startLeg(c, spot, "board", now); return; }
        break;
      }
      case "ball": {
        if (clear(chars, c, [BALL_SPOT.x, BALL_SPOT.y])) { startLeg(c, [BALL_SPOT.x, BALL_SPOT.y], "ball", now); return; }
        break;
      }
      case "mope": {
        c.phase = "mope";
        c.next = now + 4000 + (hash(c.addr + "m") % 4000);
        return;
      }
      case "wander": {
        const spot = freeSpot(chars, c, "stand", false);
        if (!spot) break;
        c.next = startLeg(c, spot, "stand", now).t1 + 3500 + (hash(c.addr + "w") % 6000);
        return;
      }
      default: { // stay put
        c.next = now + 4500 + (hash(c.addr + "y") % 5000);
        return;
      }
    }
    break; // the chosen activity wasn't possible — hang out instead
  }
  c.next = now + 3500 + (hash(c.addr + "s") % 4000);
}

/** Throws a paper ball, or a prop, at the trash can; a miss lands near it.
 *  @type {(c: Character, now: number, made: boolean, prop?: PropName | null) => void} */
function toss(c, now, made, prop = null) {
  c.made = made;
  c.ball = {
    prop,
    x0: c.at[0], y0: c.at[1] - 34,
    x1: TRASHCAN.x + 6 + (made ? 0 : (hash(c.addr + "m") % 30) - 15),
    y1: TRASHCAN.y + (made ? 2 : 8),
    t0: now, t1: now + 620,
  };
}

/** Drops whatever the last step of an act left on a character.
 *  @type {(c: Character) => void} */
function offStage(c) {
  Object.assign(c, { pose: null, gait: null, hurry: false, hidden: false, peek: 0, say: null, end: null, prop: null, ball: null });
}

/** The spots an act's steps lead to.
 *  @type {(steps: Step[]) => Point[]} */
export const spotsOf = (steps) => steps.flatMap((step) => (step.to ? [step.to] : []));

/** Has a character play its part in an act, step by step. A step is either a walk,
 *  { to, from a spot it turns up `at`, hop, hurry, gait }, or a pause,
 *  { pose, ms or until, dir, say, hidden, peek }: `peek` is how much of it shows
 *  over the couch. `end` is called when the pause is over. Either can have a
 *  `prop`, { name, and where: `held`, from the feet, or `at` on the floor }, and
 *  a pause a `toss`, { made }, of a basketball at the trash can.
 *  @type {(c: Character, act: string, steps: Step[], now: number) => void} */
export function perform(c, act, steps, now) {
  Object.assign(c, { act, script: [...steps], spots: spotsOf(steps) });
  nextStep(c, now);
}

/** @type {(c: Character, now: number) => void} */
function nextStep(c, now) {
  const step = c.script?.shift();
  offStage(c);
  if (!step) {
    Object.assign(c, { act: null, script: null, spots: null, phase: "stand", next: now + 1500 });
    return;
  }
  if (step.at) c.at = [...step.at];
  if (step.prop) c.prop = step.prop;
  if (step.to) {
    Object.assign(c, { gait: step.gait ?? null, hurry: Boolean(step.hurry) });
    startLeg(c, step.to, "act", now, step.hop);
    return;
  }
  const { pose = "idle", ms, until = 0, dir = c.dir, say, hidden = false, peek = 0, end = null } = step;
  Object.assign(c, { phase: "act", pose, dir, hidden, peek, end, next: Math.max(now + ms, until) });
  if (step.toss) toss(c, now, step.toss.made, "basketball");
  if (say) c.say = { text: say, t0: now, t1: c.next };
}

/** Ends a leg that is over and sets off on the next one. Was it the last?
 *  @type {(c: Character, now: number) => boolean} */
function arrived(c, now) {
  if (!c.leg || now < c.leg.t1) return false;
  c.at = [...c.leg.to];
  c.leg = null;
  const next = c.path?.shift();
  if (!next) return true;
  c.leg = { from: [...c.at], to: [...next], t0: now, t1: now + legTime(c.at, next, c.hurry), hop: false };
  c.dir = next[0] >= c.at[0] ? "right" : "left";
  return false;
}

/** Advance every character's plan against the live agent list. Whoever is no
 *  longer on it walks out of the door, and is gone once through.
 *  @type {(chars: Characters, list: Person[], now: number) => void} */
export function plan(chars, list, now) {
  const alive = new Set(list.map((a) => a.address));
  for (const [addr, c] of chars) {
    if (alive.has(addr)) c.leaving = false;
    else if (c.leaving ? arrived(c, now) : c.hidden) chars.delete(addr);
    else if (!c.leaving) leave(chars, c, now);
  }
  for (const a of list) {
    let c = chars.get(a.address);
    if (!c) {
      c = newChar(a.address, now);
      c.at = [...entrance(chars, c, now)];
      chars.set(a.address, c);
    }
    if (c.costume && now >= c.costume.until) c.costume = null;
    if (c.status !== a.status) { transition(chars, c, a.status, now); c.status = a.status; }
    if (arrived(c, now)) {
      c.phase = c.after;
      if (c.slot?.type === "seat") c.dir = SEATS[c.slot.i].dir;
      switch (c.phase) {
        case "chat":
        case "spar":
          beginDuet(chars, c, now, c.phase);
          break;
        case "nap": // sleep it off for a good while
          c.next = now + 9000 + (hash(c.addr + "z") % 8000);
          break;
        case "board":
          c.next = now + 5000 + (hash(c.addr + "b") % 4000);
          break;
        case "act":
          nextStep(c, now);
          break;
        case "ball":
          c.dir = TRASHCAN.x < c.at[0] ? "left" : "right";
          c.stage = 0;
          c.stageAt = now;
          break;
        case "dance":
          c.doneAt = now + DANCE;
          break;
        default:
          c.next = now + 4000;
      }
    }
    // trashketball staging
    if (c.phase === "ball") {
      if (c.stage === 0 && now >= c.stageAt + stageDur(c)) {
        c.stage = 1;
        c.stageAt = now;
        const made = hash(`${c.addr}t${c.mood}`) % 5 < 3; // launch the paper ball at (or near) the can
        toss(c, now, made);
      } else if (c.stage === 1 && now >= c.stageAt + stageDur(c)) {
        c.stage = 2;
        c.stageAt = now;
      } else if (c.stage === 2 && now >= c.stageAt + stageDur(c)) {
        c.phase = "stand";
        c.ball = null;
        c.next = now + 2500 + (hash(c.addr + "d") % 3000);
      }
    }
    if ((c.phase === "chat" || c.phase === "spar") && now >= c.next) endDuet(chars, c, now);
    if (c.phase === "act" && now >= c.next) { c.end?.(now); nextStep(c, now); }
    if (["nap", "board", "mope"].includes(c.phase) && now >= c.next) {
      const up = c.slot?.type === "couch" ? freeSpot(chars, c) : null;
      c.slot = null;
      c.phase = "stand";
      c.next = now + 1500 + (hash(c.addr + "x") % 2500);
      if (up) c.next += startLeg(c, up, "stand", now).t1 - now; // wake up: free the cushion
    }
    if (a.status === "idle" && !c.leg && c.phase !== "chat" && c.phase !== "spar" &&
        c.phase !== "ball" && c.phase !== "act" && now >= c.next) idleDecision(chars, c, now);
    if (a.status === "done" && c.phase === "dance" && now >= c.doneAt) c.phase = "stand";
  }
  // after every status change is in, so a table freed this round is seen whatever the list order
  for (const c of chars.values()) {
    if (c.status !== "working" || c.slot?.type === "seat" || taken(chars, c, "seat").size >= SEATS.length) continue;
    const s = claimSeat(chars, c);
    startLeg(c, [s.x, s.y], "stand", now);
  }
}

/** The pose a character shows now.
 *  @type {(c: Character, now: number) => Pose} */
export function poseFor(c, now) {
  if (c.leg) return c.gait ?? "walk";
  if (c.phase === "act") return c.pose;
  if (c.phase === "dance") return "dance";
  if (c.status === "working" && c.phase === "stand" && c.slot) return SEATS[c.slot.i].pose;
  switch (c.phase) {
    case "chat": return "idle";
    case "spar": return (Math.floor(now / 650) + (hash(c.addr) % 2)) % 2 ? "kick" : "punch";
    case "nap": return "dead"; // lying flat, with z's floating above
    case "board": return "gazeidle";
    case "mope": return "depressed";
    case "ball": return c.stage === 0 ? "acquire" : c.stage === 1 ? "throw" : (c.made ? "dance" : "depressed");
    default: return "idle";
  }
}

/** Where a thrown ball is: "hand" (just drawn there), "air" (flying to its end) or "down".
 *  @type {(b: Ball, now: number) => "hand" | "air" | "down"} */
export function ballState(b, now) {
  return now - b.t0 < 90 ? "hand" : now < b.t1 ? "air" : "down";
}

/** Runs the rave in `r` ({ count, until }): the third finished agent sets off 9 s of it.
 *  @type {(r: { count: number, until: number }, doneCount: number, now: number) => boolean} */
export function raving(r, doneCount, now) {
  if (doneCount >= 3 && r.count < 3) r.until = now + 9000;
  r.count = doneCount;
  return now < r.until;
}

/** Is the next stage of a paper throw due? For the tick's signature.
 *  @type {(c: Character, now: number) => boolean} */
export function stageDue(c, now) {
  return c.phase === "ball" && now >= c.stageAt + stageDur(c);
}
