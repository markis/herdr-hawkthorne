// Preload for `node --test`: stubs the host modules and generated assets the mod imports.
import { registerHooks } from "node:module";

const CAST = ["jeff", "britta", "abed", "troy", "annie", "shirley", "pierce",
  "dean", "chang", "leonard", "garrett", "fatneil", "vicki"].map((k) => [k, k]);

const GROUP = ["jeff", "britta", "abed", "troy", "annie", "shirley", "pierce"]; // the study group, whom every theme dresses
const SHEETS = [...CAST.flatMap(([k]) => [k, `${k}-potion`]), ...GROUP.flatMap((k) => [`${k}-christmas`, `${k}-paintball`, `${k}-halloween`, `${k}-zombie`]),
  "leonard-paintball", "dean-halloween", // they suit up for a theme too
  ...["jeff", "britta", "annie", "pierce", "shirley"].map((k) => `${k}-space`), // the Space theme, which the game only dressed so
  "chang-zombie", // and the Chang too
  ...["bee", "conductor", "devil", "construction", "mardigras", "cowboy"].map((k) => `dean-${k}`),
  ...["jeff", "britta", "abed", "troy", "shirley", "chang"].map((k) => `${k}-evil`)];

const side = (n, fps) => ({ frames: Array.from({ length: n }, (_, i) => [i + 1, 1]), fps });
const pose = (n, fps) => ({ left: side(n, fps), right: side(n, fps) });
const POSES = { idle: pose(1, 0), walk: pose(4, 6.25), climb: pose(2, 6.25), dance: pose(5, 5), acquire: pose(1, 0), throw: pose(1, 0), depressed: pose(1, 0),
  dead: pose(1, 0), gazeidle: pose(1, 0), punch: pose(1, 0), kick: pose(1, 0), interact: pose(2, 0),
  crawl: pose(4, 6.25), crouch: pose(1, 0), jump: pose(1, 0), hold: pose(1, 0), holdwalk: pose(3, 5) };

// Elements record their builder calls as [name, ...args] in `.calls`, and refuse
// the animation timings that Herdr refuses.
const GPUI = `
  const timing = { loop: ["period", 100], transition: ["duration", 0] };
  const check = (name, policy) => {
    const [key, least] = timing[name], ms = policy[key];
    if (!Number.isFinite(ms) || ms < least) throw new RangeError(name + " " + key + " must be at least " + least + " milliseconds, not " + ms);
  };
  const node = (calls = []) => {
    const el = new Proxy({}, { get: (_, name) => name === "calls" ? calls
      : name === "when" ? (on, fn) => (on ? fn(el) : el)
      : (...args) => { if (name in timing) check(name, args[1]); calls.push([name, ...args]); return el; } });
    return el;
  };
  export const div = () => node();
  export const image = (src) => node([["src", src]]);
  export const svg = (src) => node([["src", src], ["svg"]]);
  export const PathBuilder = {
    fill() {
      const path = { ops: [] };
      path.move_to = (...args) => { path.ops.push(["move_to", ...args]); return path; };
      path.line_to = (...args) => { path.ops.push(["line_to", ...args]); return path; };
      path.close = () => { path.ops.push(["close"]); return path; };
      path.build = () => path;
      return path;
    },
  };
  export const Background = {
    linear_gradient(...args) { return { gradient: args }; },
  };
  export class View {}`;

// gpui-base's layout and control helpers are elements too.
const BASE = `
  const node = (calls = []) => {
    const el = new Proxy({}, { get: (_, name) => name === "calls" ? calls
      : name === "when" ? (on, fn) => (on ? fn(el) : el)
      : (...args) => { calls.push([name, ...args]); return el; } });
    return el;
  };
  export const h_flex = () => node();
  export const v_flex = () => node();
  export const Button = { new: (id) => node([["id", id], ["button"]]) };
  export const ScrollHandle = {
    new() {
      const scroll = { moved: [], x: 0, width: 0 };
      scroll.offset = () => ({ x: scroll.x, width: scroll.width });
      scroll.viewport_size = () => ({ width: scroll.width });
      scroll.scroll_to_item = (index) => { scroll.moved.push(index); };
      return scroll;
    },
  };`;

// The live data comes from globalThis.herdr, which a test sets.
const HERDR = `
  export const agents = () => globalThis.herdr.agents ?? [];
  export const terminals = () => globalThis.herdr.terminals ?? [];
  export const theme = () => globalThis.herdr.theme ?? {};
  export const props = () => globalThis.herdr.props ?? null;
  export const layoutOptions = () => globalThis.herdr.options ?? {};
  export const window = () => globalThis.herdr.window ?? { visible: true };
  export const checking = () => globalThis.herdr.checking ?? false;
  export const shared = (key) => globalThis.herdr.shared?.[key] ?? null;
  export const setShared = (key, value) => { (globalThis.herdr.shared ??= {})[key] = value; (globalThis.herdr.sets ??= []).push(key); };
  export const run = (...args) => { (globalThis.herdr.ran ??= []).push(args); return null; };
  export const nextCommand = () => new Promise(() => {});
  export const panes = () => globalThis.herdr.panes ?? [];
  export const focused = () => globalThis.herdr.focused ?? null;
  export const spaces = () => globalThis.herdr.spaces ?? [];
  export const machines = () => globalThis.herdr.machines ?? [];
  export const layout = () => globalThis.herdr.layout ?? null;
  export const keys = () => globalThis.herdr.keys ?? [];
  export const settings = () => globalThis.herdr.settings ?? { zoom: 1 };
  export const updates = () => globalThis.herdr.updates ?? { app: {}, mode: "auto" };
  export const setAgentOrder = (...args) => { (globalThis.herdr.agentOrders ??= []).push(args); return null; };
  export const openOverlay = (...args) => { (globalThis.herdr.opened ??= []).push(args[0]); return null; };
  export const closeOverlay = (...args) => { (globalThis.herdr.closed ??= []).push(args[0]); return null; };
  export const exec = (...args) => globalThis.herdr.exec?.(...args) ?? Promise.resolve({ code: 1, stdout: "", stderr: "not a git repository" });
  export const hc = (...args) => globalThis.herdr.hc?.(...args) ?? Promise.resolve({ code: 0, stdout: "{}", stderr: "" });
  export const watchFolder = (...args) => {
    (globalThis.herdr.watched ??= []).push(args);
    return globalThis.herdr.onWatch?.(...args) ?? new Promise(() => {});
  };`;

const STUBS = {
  "gpui-kit": GPUI,
  "gpui-base": BASE,
  "herdr": HERDR,
  "data.js": `export const FRAME = 48; export const CAST = ${JSON.stringify(CAST)}; export const HEIGHTS = ${JSON.stringify(Object.fromEntries(SHEETS.map((k, i) => [k, 33 + i])))}; export const CHARS = ${JSON.stringify(Object.fromEntries(SHEETS.map((k) => [k, POSES])))};`,
};

// The mods keep small bits of UI state in localStorage, which Node does not provide by default.
const store = new Map();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key) => store.has(String(key)) ? store.get(String(key)) : null,
    setItem: (key, value) => { store.set(String(key), String(value)); },
    removeItem: (key) => { store.delete(String(key)); },
    clear: () => { store.clear(); },
    key: (index) => [...store.keys()][index] ?? null,
    get length() { return store.size; },
  },
});

registerHooks({
  resolve(specifier, context, next) {
    const key = specifier.endsWith("/assets/characters/data.js") ? "data.js" : specifier;
    if (!Object.hasOwn(STUBS, key)) return next(specifier, context);
    return { url: `data:text/javascript,${encodeURIComponent(STUBS[key])}`, format: "module", shortCircuit: true };
  },
});
