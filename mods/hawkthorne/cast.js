// Who plays whom: each agent's character, kept on its record as c.char for as
// long as the agent is present. On its way out, its character is free again.

import { CAST } from "./assets/characters/data.js";
import { hash } from "./fsm.js";

/** Cast the characters that have no part yet; nobody already cast changes.
 *  A demo agent says whom it `plays`; `before` is the cast of the room's last copy.
 *  @type {(chars: Characters, people?: Person[], before?: Record<string, string>) => void} */
export function assignCast(chars, people = [], before = {}) {
  for (const { address, plays } of people) if (plays) /** @type {Character} */ (chars.get(address)).char ??= plays;
  const all = [...chars.values()];
  const used = new Set(all.filter((c) => !c.leaving).map((c) => c.char));
  for (const c of all) {
    const part = before[c.addr];
    if (c.char || used.has(part) || !CAST.some(([name]) => name === part)) continue;
    c.char = part;
    used.add(part);
  }
  /** @type {(c: Character, i: number) => void} */
  const cast = (c, i) => { c.char = CAST[i][0]; used.add(c.char); };
  /** @type {(c: Character) => number} */
  const home = (c) => hash(c.addr) % CAST.length;
  // hashed characters first, so a collision never takes another newcomer's
  for (const c of all) if (!c.char && !used.has(CAST[home(c)][0])) cast(c, home(c));
  for (const c of all) {
    if (c.char) continue;
    let i = home(c), tries = 0;
    while (used.has(CAST[i][0]) && tries < CAST.length) { i = (i + 1) % CAST.length; tries++; }
    cast(c, i);
  }
}
