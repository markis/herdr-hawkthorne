// Where the close-up in the sidebar looks: at whoever matters most right now.

import { ROOM } from "./room.js";

const EDGE = 24; // half a character, so nobody in view is cut in two
const DWELL = 5000; // how long it looks before something no more urgent can draw it away
export const SLIDE = 900;

/** Where a character is, or will be when its walk is over.
 *  @type {(c: Character) => number} */
const headed = (c) => (c.path?.at(-1) ?? c.leg?.to ?? c.at)[0];

/** What draws the camera, the most urgent first.
 *  @type {((c: Character) => boolean)[]} */
const DRAWS = [
  (c) => c.status === "blocked",
  (c) => c.status === "done" && (c.phase === "dance" || (c.phase === "to" && c.after === "dance")),
  (c) => c.status === "working",
  (c) => c.act !== null,
  () => true,
];

/** The camera's next state, for a view `wide` design px across. It moves only when
 *  that shows more of the most urgent characters, and then as little as possible.
 *  @type {(camera: Camera | null, chars: Character[], wide: number, now: number) => Camera} */
export function aim(camera, chars, wide, now) {
  const half = Math.min(wide, ROOM.w) / 2, reach = half - EDGE;
  /** @type {(x: number) => number} */
  const within = (x) => Math.max(half, Math.min(ROOM.w - half, x));
  const present = chars.filter((c) => !c.hidden);
  const draw = DRAWS.findIndex((draws) => present.some(draws));
  const from = within(camera?.x ?? 0);
  const still = { x: from, draw: camera?.draw ?? DRAWS.length, since: camera?.since ?? -Infinity };
  if (draw < 0) return still;

  const spots = present.filter(DRAWS[draw]).map(headed);
  /** @type {(x: number) => number} */
  const seen = (x) => spots.filter((spot) => Math.abs(spot - x) <= reach + 0.5).length;
  let x = from;
  for (const first of spots) {
    const last = Math.max(...spots.filter((spot) => spot >= first && spot <= first + 2 * reach));
    const middle = within((first + last) / 2);
    const gain = seen(middle) - seen(x);
    if (gain > 0 || (gain === 0 && Math.abs(middle - from) < Math.abs(x - from))) x = middle;
  }
  if (x === from) return { ...still, draw };
  if (camera && draw >= camera.draw && now - camera.since < DWELL) return still;
  return { x, draw, since: camera ? now : -Infinity };
}
