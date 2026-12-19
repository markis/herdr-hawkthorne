// Scripted act playback: one step walks or pauses, a pause may hold a prop or
// throw a basketball at the trash can. Acts own the script; the character only
// carries the current step.

import { TRASHCAN } from "./room.js";
import { hash } from "./random.js";
import { startLeg } from "./motion.js";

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

export { toss, offStage, nextStep };
