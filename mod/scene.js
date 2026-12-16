// What happens in the room now and then: somebody idle straightens the crooked
// painting, which opens a secret passage, and the monkey comes out of the vent
// to steal a spoon off the study table.

import { hash } from "./fsm.js";

const SECOND = 1000, MINUTE = 60 * SECOND;
// How long until the next one, at least and at most. Demo mode shows them off.
const EVERY = { passage: [10 * MINUTE, 25 * MINUTE], visit: [12 * MINUTE, 30 * MINUTE] };
const DEMO = { passage: [15 * SECOND, 30 * SECOND], visit: [20 * SECOND, 45 * SECOND] };

// On the table it is clear of every "!" around it, so it can be drawn on top.
const VENT = [38, 270], FLOOR = [54, 302], RUN_UP = [84, 312], TABLE = [170, 259];
// The monkey's visit, as [what it does, where it ends up, for how long].
const VISIT = [
  ["look", VENT, 1500], ["leap", FLOOR, 450], ["run", RUN_UP, 450], ["leap", TABLE, 650], ["look", TABLE, 900],
  ["gloat", TABLE, 2400],
  ["leap", RUN_UP, 650], ["run", FLOOR, 450], ["leap", VENT, 450], ["look", VENT, 700],
];
const THEFT = VISIT.findIndex(([does]) => does === "gloat"), LENGTH = VISIT.reduce((sum, [, , ms]) => sum + ms, 0);

export const newScene = (now) => ({
  seed: now, n: 0, demo: null,
  tempting: false, temptAt: null, open: false, puffAt: -Infinity,
  visit: null, visitAt: null, chase: false,
});

/** Moves the scene on to `now`. The characters act on `tempting`, the painting
 *  wanting to be straightened, and `chase`, and set `open` and `puffAt`. */
export function advance(scene, now, demo) {
  const after = (what) => {
    const [least, most] = (demo ? DEMO : EVERY)[what];
    return now + least + (hash(`${what}${scene.seed}${scene.n++}`) % (most - least));
  };
  if (scene.demo !== demo) Object.assign(scene, { demo, tempting: false, temptAt: null, visitAt: null });
  if (!scene.tempting && !scene.open) {
    scene.temptAt ??= after("passage");
    if (now >= scene.temptAt) Object.assign(scene, { tempting: true, temptAt: null });
  }
  scene.visitAt ??= after("visit");
  if (!scene.visit && now >= scene.visitAt) scene.visit = { t0: now, chased: false };
  if (scene.visit && now >= scene.visit.t0 + LENGTH) Object.assign(scene, { visit: null, visitAt: after("visit") });
  const monkey = monkeyAt(scene, now);
  if (monkey?.step > THEFT && !scene.visit.chased) { scene.visit.chased = true; scene.chase = true; }
}

/** The monkey at `now`, or null: what it does, where it is headed, how long that takes and how much is left. */
export function monkeyAt(scene, now) {
  if (!scene.visit) return null;
  let t = now - scene.visit.t0;
  for (const [i, [does, to, ms]] of VISIT.entries()) {
    if (t < ms) return { step: i, does, to, takes: ms, left: ms - t, onTable: to === TABLE, look: i < THEFT ? "empty" : i === THEFT ? "gloat" : "spoon", frame: Math.floor(now / 220) };
    t -= ms;
  }
  return null;
}

const PUFF = 150; // ms a frame of the smoke lasts

/** The frame of the smoke in the passage at `now`, or null when it has cleared. */
export function puffFrame(scene, now) {
  const i = Math.floor((now - scene.puffAt) / PUFF);
  return i < 6 ? i : null;
}

/** Everything about the scene that shows or is due, for the tick's signature. */
export function sceneKey(scene, now) {
  const monkey = monkeyAt(scene, now);
  return `${scene.open}${puffFrame(scene, now)}${scene.temptAt !== null && now >= scene.temptAt}${!scene.visit && now >= scene.visitAt}${Boolean(scene.visit)}${monkey ? `${monkey.step}.${monkey.frame}` : ""}`;
}
