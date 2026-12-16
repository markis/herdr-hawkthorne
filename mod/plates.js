// Nameplates: whose name shows, and where. Idle agents go unnamed (their
// tooltip has it), and plates never overlap: the more urgent agent keeps its.

export const PLATE = { w: 86, h: 15 };
const URGENCY = ["blocked", "working", "done"];

/** Plate top relative to feet at `y`: over the head, or below the feet when the "!"
 *  is up there or, in the front row, the people at the tables are. */
export const plateTop = (status, y) => (status === "blocked" || y > 300 ? 1 : -64);

/** The ids that get a plate, from [{ id, status, x, y }] in design px (feet point). */
export function named(list) {
  const placed = [], ids = new Set();
  for (const status of URGENCY) {
    for (const p of list) {
      if (p.status !== status) continue;
      const y = p.y + plateTop(status, p.y);
      if (placed.some((q) => Math.abs(q.x - p.x) < PLATE.w && Math.abs(q.y - y) < PLATE.h)) continue;
      placed.push({ x: p.x, y });
      ids.add(p.id);
    }
  }
  return ids;
}
