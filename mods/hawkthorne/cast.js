// Who plays whom: each agent's character, kept on its record as c.char for as
// long as the agent is present. On its way out, its character is free again.

import { CAST } from "./assets/characters/data.js";
import { hash } from "./fsm.js";

/** @type {(name: string | undefined) => boolean} */
const isPart = (name) => name !== undefined && CAST.some(([part]) => part === name);

/** Remember parts from the room's last copy when they are still free. */
/** @type {(all: Character[], before: Record<string, string>, used: Set<string>) => void} */
function placeKnown(all, before, used) {
  for (const c of all) {
    const part = before[c.addr];
    if (c.char || used.has(part) || !isPart(part)) continue;
    c.char = part;
    used.add(part);
  }
}

/** @type {(c: Character) => number} */
const home = (c) => hash(c.addr) % CAST.length;

/** Cast the characters that have no part yet; nobody already cast changes.
 *  A demo agent says whom it `plays`; `before` is the cast of the room's last copy.
 *  @type {(chars: Characters, people?: Person[], before?: Record<string, string>) => void} */
export function assignCast(chars, people = [], before = {}) {
  for (const { address, plays } of people) if (plays) /** @type {Character} */ (chars.get(address)).char ??= plays;
  const all = [...chars.values()];
  const used = new Set(all.filter((c) => !c.leaving).map((c) => c.char));
  placeKnown(all, before, used);
  for (const c of all) {
    const part = CAST[home(c)][0];
    if (!c.char && !used.has(part)) { c.char = part; used.add(part); } // hashed first: never take another newcomer's
  }
  for (const c of all) {
    if (c.char) continue;
    let i = home(c);
    for (let tries = 0; used.has(CAST[i][0]) && tries < CAST.length; tries++) i = (i + 1) % CAST.length;
    c.char = CAST[i][0];
    used.add(c.char);
  }
}
