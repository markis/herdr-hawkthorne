// Nameplates: whose name shows, and where. Idle agents go unnamed (their
// tooltip has it), and plates never overlap: the more urgent agent keeps its.

export const PLATE = { w: 86, h: 15 };
const URGENCY = ["blocked", "working", "done"];

/** Plate top relative to the feet: over the head, or below the feet when the "!" is up there. */
export const plateTop = (status) => (status === "blocked" ? 1 : -64);

/** The ids that get a plate, from [{ id, status, x, y }] in design px (feet point). */
export function named(list) {
  const placed = [], ids = new Set();
  for (const status of URGENCY) {
    for (const p of list) {
      if (p.status !== status) continue;
      const y = p.y + plateTop(status);
      if (placed.some((q) => Math.abs(q.x - p.x) < PLATE.w && Math.abs(q.y - y) < PLATE.h)) continue;
      placed.push({ x: p.x, y });
      ids.add(p.id);
    }
  }
  return ids;
}
