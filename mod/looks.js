// What the characters wear: their own clothes, or a costume that they have
// sheets for (see COSTUMES in tools/extract-frames.mjs).

import { CHARS } from "./assets/characters/data.js";

/** Is it December where this computer is?
 *  @type {(now: number) => boolean} */
export const isChristmas = (now) => new Date(now).getMonth() === 11;

const TOO_LONG = 20 * 60_000;

/** Has an agent been waiting for you for so long that this is the darkest timeline?
 *  @type {(people: Pick<Person, "status" | "since">[], now: number) => boolean} */
export const isDarkest = (people, now) => people.some((p) => p.status === "blocked" && p.since && now - p.since >= TOO_LONG);

/** The name of the sheet a character is drawn from now. A costume from an act
 *  beats the darkest timeline, which turns only the idle, and that the season.
 *  @type {(c: Pick<Character, "char" | "costume" | "status">, now: number, darkest: boolean) => string} */
export function looks(c, now, darkest) {
  const worn = [c.costume && now < c.costume.until ? c.costume.name : null, darkest && c.status === "idle" ? "evil" : null, isChristmas(now) ? "christmas" : null];
  return worn.map((costume) => `${c.char}-${costume}`).find((sheet) => Object.hasOwn(CHARS, sheet)) ?? c.char;
}
