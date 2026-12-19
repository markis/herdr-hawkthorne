// Shared fixtures for the hawkthorne-agents and hawkthorne-tabs unit tests.
import assert from "node:assert/strict";

export const THEME = {
  background: "#262528", foreground: "#d4d4d4",
  chrome: "#2c3842", canvas: "#212a32", surface: "#2e3a45", popover: "#2c3842",
  raised: "#3a4955", hover: "#394854", selected: "#455665", border: "#52575f",
  input: "#5e7189", muted: "#b8c2cb", dim: "#909da9", accent: "#d9734a",
  accent_foreground: "#1c1b1d", working: "#fae95f", blocked: "#f98a7c",
  done: "#5fd08c", idle: "#909da9",
  ansi1: "#e0705a", ansi2: "#5fc489", ansi3: "#e5d35c",
  ansi4: "#82a8cf", ansi5: "#b095cf", ansi6: "#76b8b5",
};

/** Resets the stubbed host between tests. */
export function resetHerdr(overrides = {}) {
  localStorage.clear();
  globalThis.herdr = {
    theme: THEME, agents: [], terminals: [], spaces: [], panes: [], machines: [],
    keys: [], options: {}, shared: {}, settings: { zoom: 1 },
    ran: [], opened: [], closed: [], sets: [], agentOrders: [], watched: [],
    ...overrides,
  };
  return globalThis.herdr;
}

/** A fake GPUI context whose timers and spawned tasks a test can step by hand. */
export function makeCx() {
  const cx = { tasks: [], timers: [], notified: 0, stopped: 0, clipboard: null, focus: null };
  cx.notify = () => { cx.notified++; };
  cx.stop_propagation = () => { cx.stopped++; };
  cx.spawn = (fn) => {
    const task = Promise.resolve().then(() => fn(cx));
    cx.tasks.push(task);
    return task;
  };
  cx.focus_handle = () => {
    const handle = { count: 0 };
    handle.focus = () => { handle.count++; };
    cx.focus = handle;
    return handle;
  };
  cx.timer = {
    every(ms, fn) {
      const timer = { kind: "every", ms, fn, cancelled: false };
      cx.timers.push(timer);
      return { cancel: () => { timer.cancelled = true; } };
    },
    after(ms, fn) {
      const timer = { kind: "after", ms, fn, cancelled: false };
      cx.timers.push(timer);
      return { cancel: () => { timer.cancelled = true; } };
    },
  };
  cx.write_to_clipboard = (text) => { cx.clipboard = text; };
  return cx;
}

/** Waits for any tasks spawned by the fakes, including tasks they spawn in turn. */
export async function settle(cx) {
  for (let round = 0; round < 20; round++) {
    if (!cx.tasks.length) return;
    const tasks = cx.tasks.splice(0);
    await Promise.allSettled(tasks);
  }
}

export function* elements(root) {
  if (Array.isArray(root)) {
    for (const item of root) yield* elements(item);
    return;
  }
  if (!root || typeof root !== "object" || !root.calls) return;
  yield root;
  for (const [name, ...args] of root.calls) {
    if (name === "child") yield* elements(args[0]);
    else if (name === "children") for (const child of args) yield* elements(child);
  }
}

export const prop = (el, name) => el?.calls?.findLast(([key]) => key === name)?.[1];
export const calls = (el, name) => el?.calls?.filter(([key]) => key === name).map(([, value]) => value) ?? [];
export const byId = (root, id) => [...elements(root)].find((el) => prop(el, "id") === id);
export const texts = (root) => [...elements(root)].map((el) => prop(el, "child")).filter((text) => typeof text === "string" || typeof text === "number").map(String);
export const hasText = (root, text) => texts(root).includes(text);
export const handler = (root, name) => {
  const fn = prop(root, name);
  assert.equal(typeof fn, "function", `${name} handler`);
  return fn;
};
/** The handler passed to on_mouse_down(button, handler). */
export const mouseHandler = (el, button = "left") => {
  const call = [...(el?.calls ?? [])].toReversed().find(([name, which]) => name === "on_mouse_down" && which === button);
  assert.ok(call, `on_mouse_down(${button})`);
  return call[2];
};
/** The handler passed to on_mouse_up(button, handler). */
export const mouseUpHandler = (el, button = "left") => {
  const call = [...(el?.calls ?? [])].toReversed().find(([name, which]) => name === "on_mouse_up" && which === button);
  assert.ok(call, `on_mouse_up(${button})`);
  return call[2];
};
