// Character sprites: every frame of a pose is stacked absolutely and only the
// current one has opacity 1. Each frame change is a redraw of the whole window,
// asked for by the view's shared timer. Feet anchor at (24, 48) of the 48×48
// frame — Hawkthorne's bbox has the feet on the frame's bottom edge.

import { div } from "gpui-kit";
import { bordered } from "./picture.js";
import { CHARS, FRAME } from "./assets/characters/data.js";

const ART = "mods/hawkthorne/assets/characters";
const cell = (name, [c, r]) => `${ART}/${name}/${c}_${r}.png`;

// Agents work for hours, so their loops run slower than the game's 6.25 fps.
const FPS = { climb: 2, interact: 2 };

/** The frame a looping pose shows at `now`; 0 for static poses. */
export function frameAt(charName, pose, dir, now) {
  const { frames, fps } = CHARS[charName][pose][dir];
  return Math.floor((now / 1000) * (FPS[pose] ?? fps)) % frames.length;
}

/** The sprite body, anchored so its feet are at the parent's (0, 0), scaled by s. */
export function body(charName, pose, dir, k, s) {
  const w = Math.round(FRAME * s);
  return div().absolute().left(-Math.round(24 * s)).top(-Math.round(48 * s)).w(w).h(w).overflow_hidden()
    .children(CHARS[charName][pose][dir].frames.map((c, i) =>
      bordered(cell(charName, c), FRAME, FRAME, s).opacity(i === k ? 1 : 0)));
}
