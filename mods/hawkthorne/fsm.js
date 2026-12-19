// Character choreography: status transitions, seat claims, interactions, idle
// decisions and the tick that advances every character. Movement lives in
// motion.js, spot/seat searches in occupancy.js, and act playback in
// performance.js. All state lives in the chars Map the View owns; a
// leg is { from, to, t0, t1, hop } and the feet point transitions natively to
// leg.to over the remaining time (the pattern world-of-codecraft ships).

import { SEATS, WANDER, DOOR, TRASHCAN, BALL_SPOT, BOARD_SPOTS, CUSHIONS } from "./room.js";
import { script } from "./phrases.js";
import { hash } from "./random.js";
import { onFurniture, placeOf, halt, inDoorway, inWall, EXIT, startLeg, legTime, walkTime } from "./motion.js";
import { clear, taken, claimSeat, settled, entrance, freeSpot, nearestSpot } from "./occupancy.js";
import { toss, offStage, nextStep, perform, spotsOf } from "./performance.js";

const DANCE = 4600; // ms of celebration once a finished character is in place
const TURN = 2600; // ms a spoken line stays up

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

/** @type {(chars: Characters, c: Character, now: number) => void} */
function startWorking(chars, c, now) {
  const s = claimSeat(chars, c);
  startLeg(c, [s.x, s.y], "stand", now);
}

/** @type {(chars: Characters, c: Character, now: number) => void} */
function startBlocked(chars, c, now) {
  c.phase = "blocked"; // stand up where they are; a study-zone spot stays claimed
  // places at the table are closer together than elsewhere
  const canStay = placeOf(c) || (clear(chars, c, c.at) && !onFurniture(c.at) && !inWall(c.at));
  const spot = canStay ? null : nearestSpot(chars, c);
  if (spot) startLeg(c, spot, "blocked", now);
}

/** @type {(chars: Characters, c: Character, now: number) => void} */
function startDone(chars, c, now) {
  // step away from a table first, then celebrate — the freed spot can be
  // re-claimed at once, and nobody should dance on top of its new owner
  const spot = c.slot?.type !== "seat" && settled(chars, c, "dance") ? null : freeSpot(chars, c, "dance");
  c.slot = null;
  if (spot) { startLeg(c, spot, "dance", now); return; }
  c.phase = "dance";
  c.doneAt = now + DANCE;
}

/** @type {(chars: Characters, c: Character, now: number) => void} */
function startIdle(chars, c, now) {
  // leave the table, the doorway or a pile for a spot of their own
  const leaving = c.slot?.type === "seat" || !settled(chars, c);
  c.slot = null;
  c.phase = "stand";
  c.next = now + 900;
  const spot = leaving ? freeSpot(chars, c) : null;
  if (spot) c.next = startLeg(c, spot, "stand", now).t1 + 900;
}

/** @type {Record<Status, (chars: Characters, c: Character, now: number) => void>} */
const TRANSITIONS = { working: startWorking, blocked: startBlocked, done: startDone, idle: startIdle };

/** Status transition for one character.
 *  @type {(chars: Characters, c: Character, status: Status, now: number) => void} */
function transition(chars, c, status, now) {
  interrupt(chars, c, now);
  TRANSITIONS[status](chars, c, now);
}

// --- interactions -----------------------------------------------------------

/** Face two characters toward each other and start a chat or a sparring match.
 *  @type {(chars: Characters, c: Character, now: number, phase: "chat" | "spar") => void} */
function beginDuet(chars, c, now, phase) {
  const p = c.partner && chars.get(c.partner);
  if (!p || p === c || p.status !== "idle" || p.partner || p.act || p.leg || Math.hypot(c.at[0] - p.at[0], c.at[1] - p.at[1]) > 50) { // partner walked off or got busy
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

/** @typedef {"chat" | "spar" | "nap" | "board" | "ball" | "mope" | "wander" | "stay"} IdleChoice */

/** @type {(chars: Characters, c: Character, now: number, what: "chat" | "spar") => boolean} */
function trySocial(chars, c, now, what) {
  const p = findPartner(chars, c);
  if (!p) return false;
  const gap = what === "chat" ? 30 : 34;
  const sides = [-gap, gap].sort((a, b) => Math.abs(p.at[0] + a - c.at[0]) - Math.abs(p.at[0] + b - c.at[0]));
  for (const side of sides) {
    /** @type {Point} */
    const spot = [p.at[0] + side, p.at[1]];
    if (spot[0] < 70 || spot[0] > 615 || onFurniture(spot) || inDoorway(spot, 30) || !clear(chars, c, spot)) continue;
    c.partner = p.addr;
    startLeg(c, spot, what, now);
    return true;
  }
  return false;
}

/** @type {(chars: Characters, c: Character, now: number) => boolean} */
function tryNap(chars, c, now) {
  // on a couch cushion, claimed so nobody piles on
  const used = taken(chars, c, "couch");
  for (let i = 0; i < CUSHIONS.length; i++) {
    if (used.has(i) || !clear(chars, c, [CUSHIONS[i].x, CUSHIONS[i].y], "nap")) continue;
    c.slot = { type: "couch", i };
    startLeg(c, [CUSHIONS[i].x, CUSHIONS[i].y], "nap", now, true); // hop up onto it
    return true;
  }
  return false;
}

/** @type {(chars: Characters, c: Character, now: number) => boolean} */
function tryBoard(chars, c, now) {
  const spot = BOARD_SPOTS[hash(c.addr + "#" + c.mood) % BOARD_SPOTS.length];
  if (!clear(chars, c, spot)) return false;
  startLeg(c, spot, "board", now);
  return true;
}

/** @type {(chars: Characters, c: Character, now: number) => boolean} */
function tryBall(chars, c, now) {
  if (!clear(chars, c, [BALL_SPOT.x, BALL_SPOT.y])) return false;
  startLeg(c, [BALL_SPOT.x, BALL_SPOT.y], "ball", now);
  return true;
}

/** @type {(c: Character, now: number) => boolean} */
function tryMope(c, now) {
  c.phase = "mope";
  c.next = now + 4000 + (hash(c.addr + "m") % 4000);
  return true;
}

/** @type {(chars: Characters, c: Character, now: number) => boolean} */
function tryWander(chars, c, now) {
  const spot = freeSpot(chars, c, "stand", false);
  if (!spot) return false;
  c.next = startLeg(c, spot, "stand", now).t1 + 3500 + (hash(c.addr + "w") % 6000);
  return true;
}

/** @type {(c: Character, now: number) => boolean} */
function stayPut(c, now) {
  c.next = now + 4500 + (hash(c.addr + "y") % 5000);
  return true;
}

/** @type {Record<IdleChoice, (chars: Characters, c: Character, now: number) => boolean>} */
const ACTIVITIES = {
  chat: (chars, c, now) => trySocial(chars, c, now, "chat"),
  spar: (chars, c, now) => trySocial(chars, c, now, "spar"),
  nap: tryNap,
  board: tryBoard,
  ball: tryBall,
  mope: (_chars, c, now) => tryMope(c, now),
  wander: tryWander,
  stay: (_chars, c, now) => stayPut(c, now),
};

/** An idle character picks something to do. Weighted by the CHOICES table.
 *  @type {[IdleChoice, number][]} */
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
    if (ACTIVITIES[what](chars, c, now)) return;
    break; // the chosen activity wasn't possible — hang out instead
  }
  c.next = now + 3500 + (hash(c.addr + "s") % 4000);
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

/** @type {(chars: Characters, alive: Set<string>, now: number) => void} */
function retire(chars, alive, now) {
  for (const [addr, c] of chars) {
    if (alive.has(addr)) c.leaving = false;
    else if (c.leaving ? arrived(c, now) : c.hidden) chars.delete(addr);
    else if (!c.leaving) leave(chars, c, now);
  }
}

/** @type {(chars: Characters, a: Person, now: number) => Character} */
function ensurePerson(chars, a, now) {
  let c = chars.get(a.address);
  if (!c) {
    c = newChar(a.address, now);
    c.at = [...entrance(chars, c, now)];
    chars.set(a.address, c);
  }
  return c;
}

/** @type {(chars: Characters, c: Character, a: Person, now: number) => void} */
function updateStatus(chars, c, a, now) {
  if (c.costume && now >= c.costume.until) c.costume = null;
  if (c.status !== a.status) { transition(chars, c, a.status, now); c.status = a.status; }
}

/** @type {(chars: Characters, c: Character, now: number) => void} */
function arriveChat(chars, c, now) { beginDuet(chars, c, now, "chat"); }
/** @type {(chars: Characters, c: Character, now: number) => void} */
function arriveSpar(chars, c, now) { beginDuet(chars, c, now, "spar"); }
/** @type {(c: Character, now: number) => void} */
function arriveNap(c, now) { c.next = now + 9000 + (hash(c.addr + "z") % 8000); } // sleep it off for a good while
/** @type {(c: Character, now: number) => void} */
function arriveBoard(c, now) { c.next = now + 5000 + (hash(c.addr + "b") % 4000); }
/** @type {(c: Character, now: number) => void} */
function arriveAct(c, now) { nextStep(c, now); }
/** @type {(c: Character, now: number) => void} */
function arriveBall(c, now) { c.dir = TRASHCAN.x < c.at[0] ? "left" : "right"; c.stage = 0; c.stageAt = now; }
/** @type {(c: Character, now: number) => void} */
function arriveDance(c, now) { c.doneAt = now + DANCE; }
/** @type {(c: Character, now: number) => void} */
function arriveDefault(c, now) { c.next = now + 4000; }

/** @type {(chars: Characters, c: Character, now: number) => void} */
function onArrived(chars, c, now) {
  if (!arrived(c, now)) return;
  c.phase = c.after;
  if (c.slot?.type === "seat") c.dir = SEATS[c.slot.i].dir;
  switch (c.phase) {
    case "chat": arriveChat(chars, c, now); break;
    case "spar": arriveSpar(chars, c, now); break;
    case "nap": arriveNap(c, now); break;
    case "board": arriveBoard(c, now); break;
    case "act": arriveAct(c, now); break;
    case "ball": arriveBall(c, now); break;
    case "dance": arriveDance(c, now); break;
    default: arriveDefault(c, now);
  }
}

/** @type {(c: Character, now: number) => void} */
function stageBall(c, now) {
  if (c.phase !== "ball" || now < c.stageAt + stageDur(c)) return;
  if (c.stage === 0) {
    c.stage = 1;
    c.stageAt = now;
    const made = hash(`${c.addr}t${c.mood}`) % 5 < 3; // launch the paper ball at (or near) the can
    toss(c, now, made);
  } else if (c.stage === 1) {
    c.stage = 2;
    c.stageAt = now;
  } else if (c.stage === 2) {
    c.phase = "stand";
    c.ball = null;
    c.next = now + 2500 + (hash(c.addr + "d") % 3000);
  }
}

/** @type {(chars: Characters, c: Character, now: number) => void} */
function finishDuet(chars, c, now) {
  if ((c.phase === "chat" || c.phase === "spar") && now >= c.next) endDuet(chars, c, now);
}

/** @type {(c: Character, now: number) => void} */
function advanceAct(c, now) {
  if (c.phase === "act" && now >= c.next) { c.end?.(now); nextStep(c, now); }
}

/** @type {(chars: Characters, c: Character, now: number) => void} */
function wakeUp(chars, c, now) {
  if (!["nap", "board", "mope"].includes(c.phase) || now < c.next) return;
  const up = c.slot?.type === "couch" ? freeSpot(chars, c) : null;
  c.slot = null;
  c.phase = "stand";
  c.next = now + 1500 + (hash(c.addr + "x") % 2500);
  if (up) c.next += startLeg(c, up, "stand", now).t1 - now; // wake up: free the cushion
}

/** @type {(chars: Characters, c: Character, a: Person, now: number) => void} */
function maybeIdle(chars, c, a, now) {
  if (a.status !== "idle" || c.leg || ["chat", "spar", "ball", "act"].includes(c.phase) || now < c.next) return;
  idleDecision(chars, c, now);
}

/** @type {(a: Person, c: Character, now: number) => void} */
function settleDance(a, c, now) {
  if (a.status === "done" && c.phase === "dance" && now >= c.doneAt) c.phase = "stand";
}

/** Advance every character's plan against the live agent list. Whoever is no
 *  longer on it walks out of the door, and is gone once through.
 *  @type {(chars: Characters, list: Person[], now: number) => void} */
export function plan(chars, list, now) {
  retire(chars, new Set(list.map((a) => a.address)), now);
  for (const a of list) {
    const c = ensurePerson(chars, a, now);
    updateStatus(chars, c, a, now);
    onArrived(chars, c, now);
    stageBall(c, now);
    finishDuet(chars, c, now);
    advanceAct(c, now);
    wakeUp(chars, c, now);
    maybeIdle(chars, c, a, now);
    settleDance(a, c, now);
  }
  // after every status change is in, so a table freed this round is seen whatever the list order
  for (const c of chars.values()) {
    if (c.status !== "working" || c.slot?.type === "seat" || taken(chars, c, "seat").size >= SEATS.length) continue;
    const s = claimSeat(chars, c);
    startLeg(c, [s.x, s.y], "stand", now);
  }
}

/** @type {Partial<Record<Phase, Pose>>} */
const STATIC_POSES = { chat: "idle", nap: "dead", board: "gazeidle", mope: "depressed" }; // nap lies flat, with z's above

/** @type {(c: Character) => Pose} */
function ballPose(c) {
  if (c.stage === 0) return "acquire";
  if (c.stage === 1) return "throw";
  return c.made ? "dance" : "depressed";
}

/** The pose a character shows now.
 *  @type {(c: Character, now: number) => Pose} */
export function poseFor(c, now) {
  if (c.leg) return c.gait ?? "walk";
  if (c.phase === "act") return c.pose;
  if (c.phase === "dance") return "dance";
  if (c.status === "working" && c.phase === "stand" && c.slot) return SEATS[c.slot.i].pose;
  if (c.phase === "spar") return (Math.floor(now / 650) + (hash(c.addr) % 2)) % 2 ? "kick" : "punch";
  if (c.phase === "ball") return ballPose(c);
  return STATIC_POSES[c.phase] ?? "idle";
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

export { hash, onFurniture, startLeg, walkTime, placeOf, clear, perform, spotsOf };
