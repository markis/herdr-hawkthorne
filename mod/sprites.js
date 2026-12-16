// Character sprites: every frame of a pose is stacked absolutely and only the
// current one has opacity 1. Each frame change is a redraw of the whole window,
// asked for by the view's shared timer. Feet anchor at (24, 48) of the 48×48
// frame — Hawkthorne's bbox has the feet on the frame's bottom edge.

import { div } from "gpui-kit";
import { bordered } from "./picture.js";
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

// Agents work for hours, so their loop runs slower than the game's 6.25 fps.
const FPS = { climb: 2 };

/** The frame a looping pose shows at `now`; 0 for static poses. */
export function frameAt(charName, pose, dir, now) {
  const t = frames(charName, pose);
  const fps = FPS[pose] ?? ((t.both ?? t.left ?? t.right).fps || 0);
  const n = sides(t)[dir === "left" ? "left" : "right"].length;
  return fps > 0 ? Math.floor((now / 1000) * fps) % Math.max(1, n) : 0;
}

/** The sprite body, anchored so its feet are at the parent's (0, 0), scaled by s. */
export function body(charName, pose, dir, k, s) {
  const s2 = sides(frames(charName, pose));
  const f = dir === "left" ? s2.left : s2.right;
  const w = Math.round(FRAME * s);
  return div().absolute().left(-Math.round(24 * s)).top(-Math.round(48 * s)).w(w).h(w).overflow_hidden()
    .children(f.map((c, i) =>
      bordered(cell(charName, c), FRAME, FRAME, s).opacity(i === k ? 1 : 0)));
}
