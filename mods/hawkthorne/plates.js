// Nameplates: whose name shows, and where. Idle agents go unnamed (their
// tooltip has it), and plates never overlap: the more urgent agent keeps its.

export const PLATE = { w: 86, h: 15 };
/** @type {Status[]} */
const URGENCY = ["blocked", "working", "done"];

/** Where a plate goes: its middle and its top. Workers at the table have a place
 *  for theirs (`seat`). Others wear it over the head, or below the feet when the
 *  "!" is up there or, in the front row, the people behind are.
 *  @type {(status: Status, x: number, y: number, seat: Seat | null) => Point} */
export const plateAt = (status, x, y, seat) => seat?.plate ?? [x, y + (status === "blocked" || y > 300 ? 1 : -64)];

/** The ids that get a plate, from [{ id, status, plate: [middle, top] }] in design px.
 *  @type {(list: { id: string, status: Status, plate: Point }[]) => Set<string>} */
export function named(list) {
  /** @type {Point[]} */
  const placed = [];
  /** @type {Set<string>} */
  const ids = new Set();
  for (const status of URGENCY) {
    for (const p of list) {
      if (p.status !== status) continue;
      const [x, y] = p.plate;
      if (placed.some((q) => Math.abs(q[0] - x) < PLATE.w && Math.abs(q[1] - y) < PLATE.h)) continue;
      placed.push(p.plate);
      ids.add(p.id);
    }
  }
  return ids;
}
