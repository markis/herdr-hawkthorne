// The state of the show: which act is on (see acts.js), whether the secret
// passage is open, its smoke, and the monkey that steals a spoon off the table.

// On the table it is clear of every "!" around it, so it can be drawn on top.
/** @type {Point[]} */
const [VENT, FLOOR, RUN_UP, TABLE] = [[38, 270], [54, 302], [84, 312], [170, 259]];
// The monkey's visit, as [what it does, where it ends up, for how long].
/** @type {[MonkeyMove, Point, number][]} */
const VISIT = [
  ["look", VENT, 1500], ["leap", FLOOR, 450], ["run", RUN_UP, 450], ["leap", TABLE, 650], ["look", TABLE, 900],
  ["gloat", TABLE, 2400],
  ["leap", RUN_UP, 650], ["run", FLOOR, 450], ["leap", VENT, 450], ["look", VENT, 700],
];
const THEFT = VISIT.findIndex(([does]) => does === "gloat"), LENGTH = VISIT.reduce((sum, [, , ms]) => sum + ms, 0);

/** @type {(now: number) => Scene} */
export const newScene = (now) => ({
  seed: now, n: 0, demo: null,
  act: null, last: null, next: null, actAt: null,
  open: false, puffAt: -Infinity, outfit: now,
  visit: null, chase: false,
});

/** Moves the scene on to `now`. `chase` asks the director for someone to go after the monkey.
 *  @type {(scene: Scene, now: number, demo: boolean) => void} */
export function advance(scene, now, demo) {
  if (scene.demo !== demo) Object.assign(scene, { demo, actAt: null });
  if (scene.visit && now >= scene.visit.t0 + LENGTH) scene.visit = null;
  const monkey = monkeyAt(scene, now);
  if (scene.visit && monkey && monkey.step > THEFT && !scene.visit.chased) { scene.visit.chased = true; scene.chase = true; }
}

/** The monkey at `now`, or null: what it does, where it is headed, how long that takes and how much is left.
 *  @type {(scene: Scene, now: number) => Monkey | null} */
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

/** The frame of the smoke in the passage at `now`, or null when it has cleared.
 *  @type {(scene: Scene, now: number) => number | null} */
export function puffFrame(scene, now) {
  const i = Math.floor((now - scene.puffAt) / PUFF);
  return i < 6 ? i : null;
}

/** Everything about the scene that shows or is due, for the tick's signature.
 *  @type {(scene: Scene, now: number) => string} */
export function sceneKey(scene, now) {
  const monkey = monkeyAt(scene, now);
  // an act that waits for its players needs no redraw of its own: whoever becomes free causes one
  const due = !scene.act && now >= Math.max(scene.actAt ?? 0, scene.next?.until ?? 0);
  return `${scene.open}${puffFrame(scene, now)}${due}${Boolean(scene.visit)}${monkey ? `${monkey.step}.${monkey.frame}` : ""}`;
}
