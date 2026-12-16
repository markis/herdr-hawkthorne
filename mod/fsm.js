// Character choreography: slot claims, walking
// legs and idle decisions. All state lives in the chars Map the View owns; a
// leg is { from, to, t0, t1, hop } and the feet point transitions natively to
// leg.to over the remaining time (the pattern world-of-codecraft ships).

import { SEATS, WANDER, DOOR, TRASHCAN, BALL_SPOT, BOARD_SPOTS, CUSHIONS } from "./room.js";

const SPEED = 62; // px per second
const DANCE = 4600; // ms of celebration once a finished character is in place

// The couches' footprint on the floor: no walking straight across it. Going
// behind the couch means going around its left end (the right side is wall).
const COUCH_BOX = { x1: 494, y1: 262, x2: 646, y2: 306 };
const inBox = (p) => p[0] > COUCH_BOX.x1 && p[0] < COUCH_BOX.x2 && p[1] > COUCH_BOX.y1 && p[1] < COUCH_BOX.y2;

/** Does a straight walk cross the couch footprint? */
function crossesCouch(a, b) {
  if (inBox(a) || inBox(b)) return false; // starting on the couch (or hopping onto it) is fine
  for (let k = 1; k <= 16; k++) {
    const t = k / 16;
    if (inBox([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])) return true;
  }
  return false;
}

/** Waypoints from a to b, routing around the couches' left end when the
 *  straight line would walk over them. */
function waypoints(a, b) {
  if (!crossesCouch(a, b)) return [b];
  // an end level with the couch is already left of it and needs no corner
  const corners = [a, b].filter(([, y]) => y <= 262 || y >= 306).map(([, y]) => [476, y <= 262 ? 262 : 306]);
  return [...corners, b];
}

export function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function newChar(addr, now) {
  return {
    addr, at: [DOOR.x, DOOR.y], dir: "left", leg: null, slot: null,
    after: "stand", phase: "stand", status: null, mood: 0,
    next: now + 600 + (hash(addr) % 2400), doneAt: 0,
  };
}

const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Stop a walk in progress where the character is on screen at `now`. */
function halt(c, now) {
  if (!c.leg) return;
  const { from, to, t0, t1 } = c.leg;
  const p = Math.min(1, (now - t0) / (t1 - t0));
  c.at = [from[0] + (to[0] - from[0]) * p, from[1] + (to[1] - from[1]) * p];
  c.leg = null;
}

export function startLeg(c, to, after, now, hop = false) {
  halt(c, now);
  // keep every walk inside the padded floor, and route around the couches
  const target = [Math.max(70, Math.min(615, to[0])), to[1]];
  const stops = hop ? [target] : waypoints(c.at, target);
  c.path = stops.slice(1);
  const first = stops[0];
  c.leg = { from: [...c.at], to: [...first], t0: now, t1: now + Math.max(280, (dist(c.at, first) / SPEED) * 1000), hop };
  c.dir = first[0] >= c.at[0] ? "right" : "left";
  c.phase = "to";
  c.after = after;
}

const taken = (chars, c, type) => new Set(
  [...chars.values()].filter((o) => o !== c && o.slot?.type === type).map((o) => o.slot.i));

export function claimSeat(chars, c) {
  if (c.slot?.type === "seat") return SEATS[c.slot.i]; // keep the spot through a blocked spell
  const used = taken(chars, c, "seat");
  for (let i = 0; i < SEATS.length; i++) {
    if (used.has(i)) continue;
    c.slot = { type: "seat", i };
    return SEATS[i];
  }
  c.slot = null; // overflow: stand at a clear spot on the floor, away from everyone
  const spots = [[70, 306], [440, 306], [545, 320], [615, 320]];
  const start = hash(c.addr) % spots.length;
  for (let k = 0; k < spots.length; k++) {
    const [x, y] = spots[(start + k) % spots.length];
    if (!crowded(chars, c, x, y)) return { x, y, stand: true };
  }
  return { x: 655, y: 306, stand: true };
}

/** Status transition for one character. */
export function transition(chars, c, status, now) {
  if (c.partner) endDuet(chars, c, now);
  if (c.slot?.type === "couch") c.slot = null; // a status change means getting up off the couch
  c.stage = 0;
  c.ball = null;
  c.path = null; // a status change cancels any routed walk in progress
  halt(c, now);
  if (status === "working") {
    const s = claimSeat(chars, c);
    startLeg(c, [s.x, s.y], "stand", now); // no furniture yet: working characters stand at their spots
  } else if (status === "blocked") {
    c.phase = "blocked"; // stand up where they are; a study-zone spot stays claimed
  } else if (status === "done") {
    c.slot = null;
    // step away to a clear spot first, then celebrate — the freed spot can be
    // re-claimed at once, and nobody should dance on top of its new owner
    for (let k = 0; k < 6; k++) {
      const wp = WANDER[hash(c.addr + "#d" + k) % WANDER.length];
      const x = wp[0] + (hash(c.addr + "d" + k) % 21) - 10;
      if (!crowded(chars, c, x, wp[1])) {
        startLeg(c, [x, wp[1]], "dance", now);
        return;
      }
    }
    c.phase = "dance";
    c.doneAt = now + DANCE;
  } else { // idle: leave the study zone, decide soon
    c.slot = c.slot?.type === "seat" ? null : c.slot;
    c.phase = "stand";
    c.next = now + 900;
  }
}

/** Is a spot too close to where any other character stands or is walking to?
 *  Working agents at their tables and nappers (wide, lying bodies) get a wide
 *  berth; everyone else stands at least `minDist` away. */
export function crowded(chars, c, x, y, minDist = 60) {
  for (const o of chars.values()) {
    if (o === c) continue;
    const ox = o.leg ? o.leg.to[0] : o.at[0];
    const oy = o.leg ? o.leg.to[1] : o.at[1];
    const need = (o.status === "working" && o.slot) || o.phase === "nap" ? 70 : minDist;
    if (Math.hypot(ox - x, oy - y) < need) return true;
  }
  return false;
}

// --- interactions -----------------------------------------------------------

/** Face two characters toward each other and start a chat or a sparring match. */
function beginDuet(chars, c, now, phase) {
  const p = chars.get(c.partner);
  if (!p || p === c || p.status !== "idle" || p.partner || p.leg) { // partner walked off or got busy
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
}

/** End a chat or spar on both sides. */
export function endDuet(chars, c, now) {
  const p = c.partner && chars.get(c.partner);
  c.partner = null;
  if (c.phase === "chat" || c.phase === "spar") { c.phase = "stand"; c.next = now + 1200 + (hash(c.addr + "e") % 2500); }
  if (p && p.partner === c.addr) {
    p.partner = null;
    if (p.phase === "chat" || p.phase === "spar") { p.phase = "stand"; p.next = now + 1200 + (hash(p.addr + "e") % 2500); }
  }
}

/** Find a nearby idle partner to walk to (for chats and sparring). */
function findPartner(chars, c) {
  const partners = [...chars.values()].filter((o) =>
    o !== c && o.status === "idle" && !o.leg && !o.partner && o.phase === "stand" &&
    Math.hypot(o.at[0] - c.at[0], o.at[1] - c.at[1]) < 260);
  return partners.length > 0 ? partners[hash(c.addr + "#" + c.mood) % partners.length] : null;
}

/** How long each trashketball stage runs. */
function stageDur(c) {
  return c.stage === 0 ? 700 : c.stage === 1 ? 550 : 1900;
}

/** An idle character picks something to do. Weighted by the CHOICES table. */
const CHOICES = [
  ["chat", 25], ["spar", 10], ["nap", 9], ["board", 10], ["ball", 9],
  ["mope", 6], ["wander", 19], ["stay", 12],
];

export function idleDecision(chars, c, now) {
  // someone parked too close since the last decision? find a roomier spot first
  if (crowded(chars, c, c.at[0], c.at[1])) {
    for (let k = 0; k < 6; k++) {
      const wp = WANDER[hash(c.addr + "#g" + c.mood + k) % WANDER.length];
      const x = wp[0] + (hash(c.addr + "g" + k) % 21) - 10;
      if (!crowded(chars, c, x, wp[1])) {
        c.mood++;
        startLeg(c, [x, wp[1]], "stand", now);
        c.next = c.leg.t1 + 4500 + (hash(c.addr + "w") % 6000);
        return;
      }
    }
  }
  let roll = (hash(`${c.addr}#${c.mood++}`) % 1000) / 10;
  for (const [what, weight] of CHOICES) {
    if (roll >= weight) { roll -= weight; continue; }
    switch (what) {
      case "chat": {
        const p = findPartner(chars, c);
        if (p) {
          const side = c.at[0] <= p.at[0] ? -30 : 30;
          if (!inBox([p.at[0] + side, p.at[1]])) { // don't chat from on top of the couch
            c.partner = p.addr;
            startLeg(c, [p.at[0] + side, p.at[1]], "chat", now);
            return;
          }
        }
        break;
      }
      case "spar": {
        const p = findPartner(chars, c);
        if (p) {
          const side = c.at[0] <= p.at[0] ? -34 : 34;
          if (!inBox([p.at[0] + side, p.at[1]])) {
            c.partner = p.addr;
            startLeg(c, [p.at[0] + side, p.at[1]], "spar", now);
            return;
          }
        }
        break;
      }
      case "nap": {
        // a couch cushion first (claimed so nobody piles on), the floor otherwise
        const used = taken(chars, c, "couch");
        for (let i = 0; i < CUSHIONS.length; i++) {
          if (used.has(i)) continue;
          c.slot = { type: "couch", i };
          startLeg(c, [CUSHIONS[i].x, CUSHIONS[i].y], "nap", now, true); // hop up onto it
          return;
        }
        const wp = WANDER[hash(c.addr + "#" + c.mood) % WANDER.length];
        const x = wp[0] + (hash(c.addr + "j") % 21) - 10;
        if (!crowded(chars, c, x, wp[1])) { startLeg(c, [x, wp[1]], "nap", now); return; }
        break;
      }
      case "board": {
        const spot = BOARD_SPOTS[hash(c.addr + "#" + c.mood) % BOARD_SPOTS.length];
        if (!crowded(chars, c, spot[0], spot[1], 34)) { startLeg(c, spot, "board", now); return; }
        break;
      }
      case "ball": {
        if (!crowded(chars, c, BALL_SPOT.x, BALL_SPOT.y, 34)) { startLeg(c, [BALL_SPOT.x, BALL_SPOT.y], "ball", now); return; }
        break;
      }
      case "mope": {
        c.phase = "mope";
        c.next = now + 4000 + (hash(c.addr + "m") % 4000);
        return;
      }
      case "wander": {
        for (let k = 0; k < 5; k++) {
          const wp = WANDER[hash(c.addr + "#" + c.mood + k) % WANDER.length];
          const x = wp[0] + (hash(c.addr + "j" + k) % 21) - 10;
          if (!crowded(chars, c, x, wp[1])) {
            startLeg(c, [x, wp[1]], "stand", now);
            c.next = c.leg.t1 + 3500 + (hash(c.addr + "w") % 6000);
            return;
          }
        }
        break;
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

/** Advance every character's plan against the live agent list. */
export function plan(chars, list, now) {
  const alive = new Set(list.map((a) => a.address));
  for (const addr of [...chars.keys()]) if (!alive.has(addr)) chars.delete(addr);
  for (const a of list) {
    let c = chars.get(a.address);
    if (!c) { c = newChar(a.address, now); chars.set(a.address, c); }
    if (c.status !== a.status) { transition(chars, c, a.status, now); c.status = a.status; }
    if (c.leg && now >= c.leg.t1) {
      c.at = [...c.leg.to];
      c.leg = null;
      if (c.path?.length) { // continuing a routed walk (around the couches)
        const next = c.path.shift();
        c.leg = { from: [...c.at], to: [...next], t0: now, t1: now + Math.max(280, (dist(c.at, next) / SPEED) * 1000), hop: false };
        c.dir = next[0] >= c.at[0] ? "right" : "left";
      } else {
      c.phase = c.after;
      // table workers alternate their facing along the tables, for a busy look
      if (c.slot?.type === "seat") c.dir = c.slot.i % 2 === 0 ? "left" : "right";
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
        case "ball":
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
    }
    // trashketball staging
    if (c.phase === "ball") {
      if (c.stage === 0 && now >= c.stageAt + stageDur(c)) {
        c.stage = 1;
        c.stageAt = now;
        const made = hash(`${c.addr}t${c.mood}`) % 5 < 3; // launch the paper ball at (or near) the can
        c.made = made;
        c.ball = {
          x0: c.at[0], y0: c.at[1] - 34,
          x1: TRASHCAN.x + 6 + (made ? 0 : (hash(c.addr + "m") % 30) - 15),
          y1: TRASHCAN.y + (made ? 2 : 8),
          t0: now, t1: now + 620,
        };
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
    if (["nap", "board", "mope"].includes(c.phase) && now >= c.next) {
      if (c.phase === "nap" && c.slot?.type === "couch") c.slot = null; // wake up: free the cushion
      c.phase = "stand";
      // a woken napper decides again quickly, so a cushion's new claimant
      // doesn't lie down on someone still lingering there
      c.next = c.phase === "stand" && c.slot === null && c.at[1] < 300
        ? now + 700 + (hash(c.addr + "w") % 1200)
        : now + 1500 + (hash(c.addr + "x") % 2500);
    }
    if (a.status === "idle" && !c.leg && c.phase !== "chat" && c.phase !== "spar" &&
        c.phase !== "ball" && now >= c.next) idleDecision(chars, c, now);
    if (a.status === "done" && c.phase === "dance" && now >= c.doneAt) c.phase = "stand";
  }
  // after every status change is in, so a table freed this round is seen whatever the list order
  for (const c of chars.values()) {
    if (c.status !== "working" || c.slot?.type === "seat" || taken(chars, c, "seat").size >= SEATS.length) continue;
    const s = claimSeat(chars, c);
    startLeg(c, [s.x, s.y], "stand", now);
  }
}

/** The pose a character shows now. */
export function poseFor(c, now) {
  if (c.leg) return "walk";
  if (c.phase === "dance") return "dance";
  if (c.status === "working" && c.phase === "stand" && c.slot) return "climb";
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

/** Where a thrown ball is: "hand" (just drawn there), "air" (flying to its end) or "down". */
export function ballState(b, now) {
  return now - b.t0 < 90 ? "hand" : now < b.t1 ? "air" : "down";
}

/** Runs the rave in `r` ({ count, until }): the third finished agent sets off 9 s of it. */
export function raving(r, doneCount, now) {
  if (doneCount >= 3 && r.count < 3) r.until = now + 9000;
  r.count = doneCount;
  return now < r.until;
}

/** The next staged moment of a staged activity, for the tick's signature. */
export function stageDue(c, now) {
  if (c.phase === "ball" && now >= c.stageAt + stageDur(c)) return true;
  return false;
}
