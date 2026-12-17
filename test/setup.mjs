// Preload for `node --test`: stubs the host modules and generated assets the mod imports.
import { registerHooks } from "node:module";

// the tests' clocks start at 0, which is in December west of Greenwich
process.env.TZ = "UTC";

const CAST = ["jeff", "britta", "abed", "troy", "annie", "shirley", "pierce",
  "dean", "chang", "leonard", "garrett", "fatneil", "vicki"].map((k) => [k, k]);

const SHEETS = [...CAST.flatMap(([k]) => [k, `${k}-potion`]), ...CAST.slice(0, 7).map(([k]) => `${k}-christmas`),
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
  export class View {}`;

// The live data comes from globalThis.herdr, which a test sets.
const HERDR = `
  export const agents = () => globalThis.herdr.agents;
  export const terminals = () => globalThis.herdr.terminals ?? [];
  export const theme = () => globalThis.herdr.theme ?? {};
  export const props = () => globalThis.herdr.props ?? null;
  export const layoutOptions = () => globalThis.herdr.options ?? {};
  export const window = () => ({ visible: true });
  export const checking = () => false;
  export const shared = (key) => globalThis.herdr.shared?.[key] ?? null;
  export const setShared = (key, value) => { (globalThis.herdr.shared ??= {})[key] = value; (globalThis.herdr.sets ??= []).push(key); };
  export const run = (...args) => { (globalThis.herdr.ran ??= []).push(args); };
  export const nextCommand = () => new Promise(() => {});`;

const STUBS = {
  "gpui-kit": GPUI,
  "herdr": HERDR,
  "data.js": `export const FRAME = 48; export const CAST = ${JSON.stringify(CAST)}; export const HEIGHTS = ${JSON.stringify(Object.fromEntries(SHEETS.map((k, i) => [k, 33 + i])))}; export const CHARS = ${JSON.stringify(Object.fromEntries(SHEETS.map((k) => [k, POSES])))};`,
};

registerHooks({
  resolve(specifier, context, next) {
    const key = specifier.endsWith("/assets/characters/data.js") ? "data.js" : specifier;
    if (!Object.hasOwn(STUBS, key)) return next(specifier, context);
    return { url: `data:text/javascript,${encodeURIComponent(STUBS[key])}`, format: "module", shortCircuit: true };
  },
});
