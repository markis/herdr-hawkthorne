// Character sprites: every frame of a pose is stacked absolutely and only the
// current one has opacity 1 (the frame index advances on the shared timer, so
// walking costs no re-render of its own). Feet anchor at (24, 48) of the 48×48
// frame — Hawkthorne's bbox has the feet on the frame's bottom edge.

import { div, image } from "gpui-kit";
import { CHARS, FRAME } from "./assets/characters/data.js";

const ART = "mods/hawkthorne-study-room/assets/characters";
const cell = (name, [c, r]) => `${ART}/${name}/${c}_${r}.png`;

/** The frame table for a pose, falling back to idle. */
export function frames(charName, pose) {
  const t = CHARS[charName];
  return (pose && t?.[pose]) || t.idle;
}

/** Normalize a pose table to { left, right } frame lists ("both" fills both sides). */
export function sides(t) {
  if (t.both) return { left: t.both.frames, right: t.both.frames };
  return { left: (t.left ?? t.right).frames, right: (t.right ?? t.left).frames };
}

/** Frames per second of the pose's (looping) animation; 0 for static poses. */
export const fpsOf = (t) => (t.both ?? t.left ?? t.right).fps || 0;

/** The sprite body, anchored so its feet are at the parent's (0, 0), scaled by s. */
export function body(charName, pose, dir, k, s) {
  const s2 = sides(frames(charName, pose));
  const f = dir === "left" ? s2.left : s2.right;
  const w = Math.round(FRAME * s);
  return div().absolute().left(-Math.round(24 * s)).top(-Math.round(48 * s)).w(w).h(w)
    .children(f.map((c, i) =>
      image(cell(charName, c)).absolute().left(0).top(0).w(w).h(w).opacity(i === k ? 1 : 0)));
}
