// The little scenes idle characters play, one at a time: a few scripts, and the
// director who picks the next one. A script is a list of steps (see perform).

import { clear, hash, perform, spotsOf, walkTime } from "./fsm.js";
import { BALL_SPOT, CHASE_SPOT, COUCH_SPOTS, DOOR, PAINTING_SPOT, PASSAGE_SPOT, TRASHCAN } from "./room.js";

const SECOND = 1000, MINUTE = 60 * SECOND;
// How long between two scenes, at least and at most. Demo mode shows them off.
const EVERY = [4 * MINUTE, 9 * MINUTE], DEMO = [4 * SECOND, 8 * SECOND];

const ENTRANCE = [428, 300]; // in from the door, clear of the trash can

const isFree = (c) => c.status === "idle" && c.phase === "stand" && !c.leg;
const pause = (ms, more) => ({ pose: "idle", ms, ...more });
const line = (say, ms = 2200, more = {}) => ({ pose: "idle", ms, say, ...more });

/** The idle who are free, nearest to `spot` first. */
const free = (stage, [x, y] = [0, 0]) => [...stage.chars.values()].filter(isFree)
  .sort((a, b) => Math.hypot(a.at[0] - x, a.at[1] - y) - Math.hypot(b.at[0] - x, b.at[1] - y));
const freeAs = (stage, char) => free(stage).find((c) => c.char === char);

/** In the game, straightening this painting opens the way to the potion lab.
 *  Not everyone comes back the way they went in. */
function passage({ scene, chars, now, demo }) {
  const [c] = free({ chars }, PAINTING_SPOT);
  const inside = demo ? 2500 : 10 * SECOND + (hash(`inside${now}`) % (10 * SECOND));
  const drinks = hash(`potion${now}`) % 2 === 0, lasts = demo ? 25 * SECOND : 3 * MINUTE;
  return c && [[c, [
    { to: PAINTING_SPOT }, { pose: "climb", ms: 1800, end: () => { scene.open = true; } },
    { to: PASSAGE_SPOT }, { hidden: true, ms: inside, end: (t) => { scene.puffAt = t; if (drinks) c.changed = t + lasts; } },
    { to: PAINTING_SPOT }, { pose: "climb", ms: 1800, end: () => { scene.open = false; } },
    ...(drinks ? [line("Uh oh.", 1800)] : []),
  ]]];
}

/** The monkey's visit runs by itself; whoever is free gives chase (see direct). */
function monkey({ scene, now }) {
  scene.visit = { t0: now, chased: false };
  return [];
}

/** The floor is lava: onto the couches, and the last one loses. */
function lava({ chars, now }) {
  const all = free({ chars }, COUCH_SPOTS[1]).slice(0, COUCH_SPOTS.length + 1);
  if (all.length < 3) return null;
  const loser = all.length > 3 ? all.pop() : null, caller = all[0], over = now + 13 * SECOND;
  return [
    ...all.map((c, i) => {
      const [x, y] = COUCH_SPOTS[i], front = [x, 314];
      return [c, [
        c === caller ? line("The floor\nis lava!", 1600) : pause(1000 + 150 * i),
        { to: front, hurry: true }, { to: [x, y], hop: true, hurry: true },
        { pose: "jump", ms: 700 }, pause(0, { until: over }), { to: front, hop: true },
      ]];
    }),
    ...(loser ? [[loser, [pause(6 * SECOND), { pose: "depressed", ms: 0, until: over }]]] : []),
  ];
}

/** Into the vent on the left, out of the door on the right. */
function vent({ chars, demo }) {
  const [c] = free({ chars }, CHASE_SPOT);
  return c && [[c, [
    { to: [60, 304] }, { pose: "crawl", dir: "left", ms: 700 }, { to: [42, 284], gait: "crawl" },
    { hidden: true, ms: demo ? 2500 : 7 * SECOND }, { at: [DOOR.x, 250], to: ENTRANCE }, { pose: "jump", ms: 600 },
  ]]];
}

/** Hide and seek: one counts at the wall, up to three hide, not all of them well. */
function seek({ chars, now }) {
  const wall = [425, 262], [seeker, ...others] = free({ chars }, wall);
  if (others.length < 2) return null;
  const count = now + walkTime(seeker, wall), ready = count + 5000, can = [TRASHCAN.x + 7, 303];
  const caught = ready + 2600, over = caught + 3600;
  const places = [
    [{ to: can, hurry: true }, { pose: "crouch", ms: 0, until: caught }, { pose: "depressed", ms: 0, until: over }],
    [{ to: [520, 262], hurry: true }, { peek: 9, ms: 0, until: over - 900 }, { pose: "jump", ms: 900 }],
    [{ to: [600, 262], hurry: true }, { peek: 9, ms: 0, until: over - 900 }, { pose: "jump", ms: 900 }],
  ];
  return [
    [seeker, [
      { to: wall }, ...["1...", "2...", "3...", "4...", "5..."].map((say) => ({ pose: "gazeidle", ms: 1000, say })),
      { to: [430, 312] }, { pose: "interact", dir: "right", ms: 0, until: caught + 1200, say: "Found you!" }, pause(0, { until: over }),
    ]],
    ...others.slice(0, 3).map((c, i) => [c, places[i]]),
  ];
}

/** Troy and Abed's handshake. */
function handshake({ chars, now }) {
  const troy = freeAs({ chars }, "troy"), abed = freeAs({ chars }, "abed");
  if (!troy || !abed) return null;
  const side = troy.at[0] < abed.at[0] ? -32 : 32, spot = [abed.at[0] + side, abed.at[1]];
  if (spot[0] < 70 || spot[0] > 615) return null;
  const met = now + walkTime(troy, spot);
  const moves = ["interact", "punch", "interact", "punch"].map((pose) => ({ pose, ms: 450 }));
  const facing = (dir) => [...moves.map((m) => ({ ...m, dir })), { pose: "jump", ms: 700, dir }];
  return [
    [troy, [{ to: spot }, pause(0, { until: met + 300 }), ...facing(side < 0 ? "right" : "left")]],
    [abed, [pause(0, { until: met + 300, dir: side < 0 ? "left" : "right" }), ...facing(side < 0 ? "left" : "right")]],
  ];
}

/** The Dean slips out of the door, only to make an entrance. */
function dean({ chars, demo }) {
  const c = freeAs({ chars }, "dean");
  return c && [[c, [
    { to: [DOOR.x, 250] }, { hidden: true, ms: demo ? 1500 : 3 * SECOND },
    { at: [DOOR.x, 250], to: ENTRANCE, hurry: true }, { pose: "dance", ms: 2400, say: "Deanie,\nvidi, vici!" },
  ]]];
}

/** Somebody goes out of their way to tell Leonard to shut up. */
function leonard({ chars, now }) {
  const c = freeAs({ chars }, "leonard"), other = c && free({ chars }, c.at).find((o) => o !== c);
  if (!other) return null;
  const side = other.at[0] < c.at[0] ? -32 : 32, spot = [c.at[0] + side, c.at[1]];
  if (spot[0] < 70 || spot[0] > 615) return null;
  const met = now + walkTime(other, spot) + 300, [to, from] = side < 0 ? ["right", "left"] : ["left", "right"];
  return [
    [other, [{ to: spot }, pause(0, { until: met + 2200, dir: to }), line("Shut up,\nLeonard!", 2200, { dir: to })]],
    [c, [pause(0, { until: met, dir: from }), line("Leonard likes\nthis post!", 2200, { dir: from }), { pose: "depressed", ms: 2200, dir: from }]],
  ];
}

/** Chang lurks behind the couch. */
function chang({ chars, demo }) {
  const c = freeAs({ chars }, "chang");
  return c && [[c, [{ to: [570, 262] }, { peek: 17, ms: demo ? 5 * SECOND : 14 * SECOND }, { pose: "jump", ms: 500 }]]];
}

/** The pottery wheel. Not every pot survives it. */
function pottery({ chars, now }) {
  const at = [335, 312], c = freeAs({ chars }, "jeff") ?? free({ chars }, at)[0];
  const wheel = (name) => ({ name, at: [at[0] + 12, 324] });
  const fine = { prop: wheel("potterywheel") }, fail = { prop: wheel("potterywheelfail") };
  const attempt = { pose: "interact", dir: "right", ms: 4500, ...fine };
  const collapse = [{ pose: "jump", ms: 500, ...fail }, { pose: "depressed", ms: 2200, ...fail }];
  return c && [[c, [
    { to: at }, attempt, ...collapse, attempt,
    ...(hash(`pot${now}`) % 2 ? [{ pose: "dance", ms: 2400, ...fine }] : collapse),
  ]]];
}

/** Two shoot hoops at the trash can, turn and turn about, best of three. */
function basketball({ chars, now }) {
  const right = [BALL_SPOT.x, BALL_SPOT.y], left = [380, 320], [a] = free({ chars }, right);
  const b = a && free({ chars }, left).find((o) => o !== a);
  if (!b) return null;
  const tip = now + Math.max(walkTime(a, right), walkTime(b, left)) + 400, TURN = 2200;
  const shots = [a, b].map((c) => [0, 1, 2].map((i) => hash(`${c.addr}hoop${i}${now}`) % 5 < 3));
  const [scoreA, scoreB] = shots.map((s) => s.filter(Boolean).length), over = tip + 6 * TURN;
  return [[a, right, "left", scoreA - scoreB], [b, left, "right", scoreB - scoreA]].map(([c, spot, dir, lead], k) => [c, [
    { to: spot },
    ...shots[k].flatMap((made, i) => {
      const t = tip + (2 * i + k) * TURN;
      return [
        { pose: "idle", dir, ms: 0, until: t },
        { pose: "acquire", dir, ms: 0, until: t + 800, prop: { name: "basketball", held: [0, -36] } },
        { pose: "throw", dir, ms: 0, until: t + 1600, toss: { made } },
      ];
    }),
    { pose: "idle", dir, ms: 0, until: over },
    { pose: lead > 0 ? "dance" : lead < 0 ? "depressed" : "jump", dir, ms: lead ? 2600 : 700 },
  ]]);
}

/** Somebody comes back from the cafeteria with chicken fingers, and is mobbed. */
function chicken({ chars, now, demo }) {
  const middle = [360, 314], [c, ...fans] = free({ chars }, [DOOR.x, 262]);
  if (fans.length < 2) return null;
  const away = demo ? 1500 : 5 * SECOND, big = { prop: { name: "chicken", held: [0, -40] } }, bite = { prop: { name: "chicken-bite", held: [0, -38] } };
  const back = now + walkTime(c, [DOOR.x, 250]) + away, served = back + walkTime({ at: [DOOR.x, 250] }, middle) + 1800;
  return [
    [c, [
      { to: [DOOR.x, 250] }, { hidden: true, ms: away }, { at: [DOOR.x, 250], to: middle, gait: "holdwalk", ...big },
      { pose: "hold", ms: 0, until: served, say: "Chicken\nfingers!", ...big }, { pose: "hold", ms: 3600, ...big }, { pose: "dance", ms: 1500 },
    ]],
    ...fans.slice(0, 4).map((fan, i) => [fan, [
      pause(0, { until: back + 150 * i }), { to: [middle[0] + [-34, 34, -66, 66][i], 314], hurry: true },
      { pose: "jump", ms: 0, until: served + 250 * i }, { pose: "acquire", ms: 2600, ...bite }, { pose: "dance", ms: 1500 },
    ]]),
  ];
}

export const ACTS = { passage, monkey, lava, vent, seek, handshake, dean, leonard, chang, pottery, basketball, chicken };

/** Puts an act on if everyone in it can have the room it needs. */
export function start(name, stage) {
  const parts = ACTS[name](stage);
  if (!parts) return false;
  const others = new Map([...stage.chars].filter(([, c]) => !parts.some(([player]) => player === c)));
  if (!parts.every(([c, steps]) => spotsOf(steps).every((spot) => clear(others, c, spot)))) return false;
  for (const [c, steps] of parts) perform(c, name, steps, stage.now);
  return true;
}

/** Keeps the show going: one act at a time, and then a while without. */
export function direct(chars, scene, now) {
  const { demo } = scene, roll = (what) => hash(`${what}${scene.seed}${scene.n++}`);
  const later = () => { const [least, most] = demo ? DEMO : EVERY; return now + least + (roll("gap") % (most - least)); };
  const playing = () => [...chars.values()].some((c) => c.act === scene.act);
  if (scene.chase) {
    scene.chase = false;
    const c = free({ chars }, CHASE_SPOT).find((o) => clear(chars, o, CHASE_SPOT));
    if (c) perform(c, "monkey", [{ to: CHASE_SPOT, hurry: true }, { pose: "depressed", ms: 3000 }], now);
  }
  if (scene.act && !scene.visit && !playing()) Object.assign(scene, { act: null, open: false, actAt: later() });
  // called away, or gone for good: the passage closes behind them
  if (scene.open && !playing()) scene.open = false;
  scene.actAt ??= later();
  if (scene.act || now < scene.actAt) return;
  // an act may have to wait for enough people to be free; after a while, try another
  if (!scene.next || now >= scene.next.until) {
    const names = Object.keys(ACTS).filter((name) => name !== scene.last && name !== scene.next?.name);
    scene.next = { name: names[roll("act") % names.length], until: now + (demo ? 10 * SECOND : MINUTE) };
  }
  const { name } = scene.next;
  if (start(name, { chars, scene, now, demo })) Object.assign(scene, { act: name, last: name, next: null });
  else scene.actAt = now + SECOND / 2;
}
