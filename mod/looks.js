// What the characters wear: their own clothes, or a costume that they have
// sheets for (see COSTUMES in tools/extract-frames.mjs).

import { CHARS } from "./assets/characters/data.js";

/** Is it December where this computer is?
 *  @type {(now: number) => boolean} */
export const isChristmas = (now) => new Date(now).getMonth() === 11;

/** The name of the sheet a character is drawn from now. A potion beats the season.
 *  @type {(c: Pick<Character, "char" | "changed">, now: number) => string} */
export function looks(c, now) {
  const costumes = [c.changed && now < c.changed ? "potion" : null, isChristmas(now) ? "christmas" : null];
  return costumes.map((costume) => `${c.char}-${costume}`).find((sheet) => Object.hasOwn(CHARS, sheet)) ?? c.char;
}
