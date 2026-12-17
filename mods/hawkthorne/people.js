// Who is in the room: every live agent, however deeply nested. Herdr's agents()
// covers those with a pane; helpers running without one are only in terminals().

// The sidebar's reading of a helper: an error needs you, and done is news for
// its parent, since nobody looks at a helper to clear it.
/** @type {Partial<Record<Status | "error", Status>>} */
const HELPER_STATUS = { error: "blocked", done: "idle" };

/** agents() plus every agent without a pane, marked `helper`.
 *  @type {(agents: Person[], terminals: Terminal[]) => Person[]} */
export function everyone(agents, terminals) {
  const listed = new Set(agents.map((a) => a.address));
  const helpers = terminals.flatMap((k) => (k.state === "live" && k.status && !listed.has(k.address) ? [{
    address: k.address, status: /** @type {Status} */ (HELPER_STATUS[k.status] ?? k.status), program: k.program,
    title: k.name || k.template || k.title, helper: true,
  }] : []));
  return [...agents, ...helpers];
}
