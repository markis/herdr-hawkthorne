// What the characters wear: their own clothes, or a costume that they have
// sheets for (see COSTUMES in tools/extract-frames.mjs).

import { CHARS } from "./assets/characters/data.js";

const TOO_LONG = 20 * 60_000;

/** Has an agent been waiting for you for so long that this is the darkest timeline?
 *  @type {(people: Pick<Person, "status" | "since">[], now: number) => boolean} */
export const isDarkest = (people, now) => people.some((p) => p.status === "blocked" && p.since && now - p.since >= TOO_LONG);

/** The room's theme, as the layout's `theme` option chooses it: what the study group
 *  wear (see looks) and what decorates the room (see roomBack in room.js). It is
 *  `none` where the layout has no such option.
 *  @type {(options: Record<string, boolean | string>) => string} */
export const themeOf = (options) => (typeof options.theme === "string" ? options.theme : "none");

/** The name of the sheet a character is drawn from now. A costume from an act
 *  beats the darkest timeline, which turns only the idle, and that the theme, which
 *  dresses only those the game has an outfit for.
 *  @type {(c: Pick<Character, "char" | "costume" | "status">, now: number, darkest: boolean, theme?: string) => string} */
export function looks(c, now, darkest, theme = "none") {
  const worn = [c.costume && now < c.costume.until ? c.costume.name : null, darkest && c.status === "idle" ? "evil" : null, theme];
  return worn.map((costume) => `${c.char}-${costume}`).find((sheet) => Object.hasOwn(CHARS, sheet)) ?? c.char;
}
