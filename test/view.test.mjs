import { test, mock } from "node:test";
import assert from "node:assert/strict";
import Hawkthorne from "../mods/hawkthorne/main.js";
import { HEIGHTS } from "../mods/hawkthorne/assets/characters/data.js";
import { PLATE } from "../mods/hawkthorne/plates.js";
import { BALL_SPOT, BANG_TOP, DECOR, DOOR, HUNG, PAINTING_SPOT, PASSAGE_SPOT, SEATS, TABLE_DEPTH, TRASHCAN, WANDER } from "../mods/hawkthorne/room.js";

const TICK = 100;
mock.timers.enable({ apis: ["Date"], now: 0 });
const DECOR_SRC = new RegExp(`room/(${Object.keys(DECOR).join("|")})\\.png`); // every decoration the room can hang

/** Every element in a rendered tree. */
function* elements(el) {
  if (!el?.calls) return;
  yield el;
  for (const [name, ...args] of el.calls) {
    if (name === "child") yield* elements(args[0]);
    if (name === "children") for (const kid of args[0]) yield* elements(kid);
  }
}
const prop = (el, name) => el.calls.findLast(([n]) => n === name)?.[1];
const byId = (tree, id) => [...elements(tree)].find((el) => prop(el, "id") === id);
const lit = (tree) => [...elements(tree)].some((el) => prop(el, "src")?.endsWith("rave-lights.png"));
const labels = (tree) => [...elements(tree)].map((el) => prop(el, "child")).filter((c) => typeof c === "string");

/** The view in a 1392×300 pane (2×), redrawn only when its own timer asks for it. */
function room(statuses, { props = {}, size = [1392, 300], herdr = {} } = {}) {
  const view = new Hawkthorne();
  let tickFn = null, dirty = true, now = Date.now();
  const cx = {
    focus_handle: () => ({ focus() {} }), spawn: (fn) => { fn(cx); }, notify: () => { dirty = true; },
    timer: { every: (_ms, fn) => { tickFn = fn; return { cancel: () => { tickFn = null; } }; } },
  };
  const show = (next) => {
    globalThis.herdr = { ...herdr, props, agents: Object.entries(next).map(([address, status]) => ({ address, status, title: address })) };
    dirty = true;
  };
  const r = { view, tree: null, redraws: 0, show, char: (a) => view.chars.get(a) };
  const draw = () => { if (dirty) { dirty = false; r.redraws++; r.tree = view.render(cx); } };
  /** Runs the clock; calls each() after every tick. */
  r.run = (ms, each) => {
    for (const end = now + ms; now < end;) {
      now += TICK;
      mock.timers.setTime(now);
      tickFn?.(cx);
      draw();
      each?.(now);
    }
  };
  r.redraw = () => { dirty = true; draw(); };
  globalThis.herdr = { ...herdr, props };
  view.init(undefined, cx); // Herdr gives a layout's props through props() only
  [view.pw, view.ph] = size;
  r.ticking = () => tickFn !== null;
  show(statuses);
  draw();
  return r;
}

test("a settled worker costs about two redraws a second", () => {
  const r = room({ a: "working" });
  r.run(15_000);
  r.redraws = 0;
  r.run(60_000);
  assert.ok(r.redraws > 60 && r.redraws <= 125, `${r.redraws} redraws a minute`);
});

test("a room where nobody is free stays still while an act is due", () => {
  const r = room({ a: "done" });
  r.run(20_000);
  r.view.scene.actAt = Date.now();
  let still = 0, before = r.redraws;
  r.run(20 * 60_000, () => { if (!r.view.scene.visit) still += r.redraws - before; before = r.redraws; }); // the monkey needs nobody
  assert.ok(still <= 30, `${still} redraws in 20 minutes`);
});

test("a change is drawn once", () => {
  const r = room({ a: "idle" });
  r.run(15_000);
  r.view.scene.actAt = Infinity;
  Object.assign(r.char("a"), { at: [380, 320], leg: null, path: null, phase: "mope", next: Date.now() + 500 });
  r.redraw();
  r.run(TICK);
  r.redraws = 0;
  r.run(1000);
  assert.equal(r.char("a").phase, "stand");
  assert.equal(r.redraws, 1);
});

test("a rave lasts 9 s, then stays over while the same agents are done", () => {
  const r = room({ a: "done", b: "done", c: "done" });
  let ms = 0;
  r.run(60_000, () => { if (lit(r.tree)) ms += TICK; });
  assert.ok(Math.abs(ms - 9000) <= 2 * TICK, `lights on for ${ms} ms`);
});

test("a new trio of finished agents starts another rave", () => {
  const r = room({ a: "done", b: "done", c: "done" });
  r.run(20_000);
  r.show({ a: "done", b: "done", c: "working" });
  r.run(1000);
  assert.equal(lit(r.tree), false);
  r.show({ a: "done", b: "done", c: "done" });
  r.run(1000);
  assert.equal(lit(r.tree), true);
});

test("everyone in a rave keeps dancing frame by frame", () => {
  const r = room({ a: "done", b: "done", c: "done", d: "idle" });
  r.run(700);
  const c = r.char("d");
  Object.assign(c, { leg: null, phase: "stand", next: Date.now() + 60_000 });
  // the others stand still, so only the idle dancer can ask for frames
  for (const id of ["a", "b", "c"]) Object.assign(r.char(id), { leg: null, path: null, phase: "stand" });
  r.redraws = 0;
  r.run(4000);
  assert.ok(r.redraws >= 18, `${r.redraws} redraws in 4 s of dancing`);
});

test("the paper ball is drawn at the hand, then flies to the can on the timer alone", () => {
  const r = room({ a: "idle" });
  const c = r.char("a");
  Object.assign(c, { at: [BALL_SPOT.x, BALL_SPOT.y], leg: null, phase: "ball", stage: 0, stageAt: Date.now() });
  const seen = [];
  r.run(4000, (now) => {
    const ball = byId(r.tree, "ball-a");
    if (ball) seen.push({ now, left: prop(ball, "left"), moves: ball.calls.filter(([n]) => n === "transition").map(([, p]) => p) });
  });
  assert.equal(seen[0].left, BALL_SPOT.x * 2);
  assert.ok(seen.every((b) => b.moves.includes("left") && b.moves.includes("top")), "transition declared from the first draw");
  const flight = seen.find((b) => b.left !== seen[0].left);
  assert.ok(flight && flight.now - seen[0].now <= 2 * TICK, "in flight within two ticks");
  assert.ok(Math.abs(flight.left - (TRASHCAN.x + 6) * 2) <= 30);
  assert.equal(byId(r.tree, "ball-a"), undefined);
});

test("working, blocked and done agents are named; idle ones are not", () => {
  const r = room({ w: "working", b: "blocked", d: "done", i: "idle" });
  r.run(15_000);
  // well apart, so no plate has to give way
  [["w", 300], ["b", 400], ["d", 500], ["i", 600]].forEach(([id, x]) => { Object.assign(r.char(id), { at: [x, 300], leg: null, slot: null }); });
  r.show({ w: "working", b: "blocked", d: "done", i: "idle" });
  r.run(TICK);
  const shown = labels(r.tree);
  assert.deepEqual(["w", "b", "d", "i"].map((id) => shown.includes(id)), [true, true, true, false]);
  assert.ok(!byId(r.tree, "done-d"), "its name says enough");
});

test("a blocked agent is drawn over the people in front of it", () => {
  const r = room({ b: "blocked", i: "idle" });
  r.run(15_000);
  Object.assign(r.char("b"), { at: [380, 268], leg: null });
  Object.assign(r.char("i"), { at: [383, 320], leg: null });
  r.show({ b: "blocked", i: "idle" });
  r.run(TICK);
  const order = [...elements(r.tree)].map((el) => prop(el, "id")).filter((id) => id?.startsWith("u-"));
  assert.deepEqual(order, ["u-i", "u-b"]);
});

test("a chat bubble sits centred just above the character's own head", () => {
  const r = room({ a: "idle", b: "idle" });
  r.run(500);
  const next = Date.now() + 60_000;
  Object.assign(r.char("a"), { at: [200, 320], leg: null, phase: "chat", partner: "b", next });
  Object.assign(r.char("b"), { at: [230, 320], leg: null, phase: "chat", partner: "a", next });
  r.show({ a: "idle", b: "idle" });
  r.run(TICK);
  for (const id of ["a", "b"]) {
    const row = byId(r.tree, `chat-${id}`);
    const gap = -(prop(row, "top") + prop(row, "h")) / 2 - HEIGHTS[r.char(id).char];
    assert.ok(gap >= 1 && gap <= 5, `${gap} design px above the head`);
    assert.equal(prop(row, "left") + prop(row, "w") / 2, 0);
  }
});

test("a grandchild without a pane gets a character, and clicking it peeks", () => {
  const r = room({ a: "working" });
  globalThis.herdr.terminals = [
    { address: "a", state: "live", status: "working", parent: null },
    { address: "b", state: "live", status: "working", parent: "a", name: "child" },
    { address: "c", state: "live", status: "working", parent: "b", name: "grandchild" },
  ];
  r.redraw();
  assert.ok(r.char("c"));
  prop(byId(r.tree, "hit-c"), "on_click")();
  prop(byId(r.tree, "hit-a"), "on_click")();
  assert.deepEqual(globalThis.herdr.ran, [["terminal.peek", { terminal: "c" }], ["agent.focus", { terminal: "a" }]]);
});

test("the room publishes who plays whom, only when that changes", () => {
  const r = room({ a: "working", b: "idle" });
  r.run(3000);
  const { shared, sets } = globalThis.herdr;
  assert.deepEqual(shared["hawkthorne.cast"], { a: r.char("a").char, b: r.char("b").char });
  assert.equal(sets.filter((key) => key === "hawkthorne.cast").length, 1);
});

test("demo agents are not published", () => {
  const r = room({});
  r.run(1000);
  assert.equal(globalThis.herdr.shared?.["hawkthorne.cast"], undefined);
});

test("a spoken line appears on the timer alone, clear of both heads", () => {
  const r = room({ a: "idle", b: "idle" });
  r.run(500);
  const now = Date.now();
  Object.assign(r.char("a"), { at: [200, 320], leg: null, phase: "chat", partner: "b", next: now + 60_000, char: "jeff", say: { text: "Six seasons\nand a movie!", t0: now + 1000, t1: now + 3500 } });
  Object.assign(r.char("b"), { at: [230, 320], leg: null, phase: "chat", partner: "a", next: now + 60_000, char: "vicki", say: { text: null, t0: 0, t1: 0 } });
  r.show({ a: "idle", b: "idle" });
  r.run(500);
  assert.equal(byId(r.tree, "chat-a"), undefined);
  r.run(1000);
  assert.ok(labels(r.tree).includes("Six seasons") && labels(r.tree).includes("and a movie!"));
  const bubble = byId(r.tree, "chat-a");
  assert.ok(-(prop(bubble, "top") + prop(bubble, "h")) / 2 > Math.max(HEIGHTS.jeff, HEIGHTS.vicki));
  assert.equal(byId(r.tree, "chat-b"), undefined);
  r.run(3000);
  assert.equal(byId(r.tree, "chat-a"), undefined);
});

test("the table is drawn over those behind it and under those in front", () => {
  const all = (status) => Object.fromEntries(SEATS.map((_, i) => [`s${i}`, status(i)]));
  const r = room(all(() => "working"));
  r.run(30_000);
  const statuses = all((i) => (i % 2 ? "working" : "blocked"));
  r.show(statuses);
  r.run(1000);
  const order = [...elements(r.tree)].map((el) => prop(el, "src")?.endsWith("/table.png") ? "table" : prop(el, "id")).filter((id) => id === "table" || id?.startsWith("u-"));
  const table = order.indexOf("table");
  assert.ok(table > 0);
  for (const id of Object.keys(statuses)) {
    const c = r.char(id);
    assert.equal(c.leg, null);
    assert.equal(order.indexOf(`u-${id}`) < table, SEATS[c.slot.i].y < TABLE_DEPTH, `${id} at ${c.at}`);
  }
});

test("the passage, its smoke and the monkey show up on the timer alone", () => {
  const r = room({ a: "idle" });
  const steps = new Set(), seen = new Set();
  r.run(3 * 60 * 60_000, () => {
    const monkey = byId(r.tree, "monkey");
    if (monkey) steps.add(`${prop(monkey, "left")},${prop(monkey, "top")}`);
    const away = r.char("a").hidden;
    assert.equal(Boolean(byId(r.tree, "u-a")), !away, "out of sight only while inside");
    if (away) seen.add("away");
    for (const el of elements(r.tree)) seen.add(prop(el, "src")?.split("/").at(-1));
  });
  for (const what of ["painting-crooked.png", "painting-straight.png", "passage.png", "away", ...[0, 1, 2, 3, 4, 5].map((i) => `smoke-${i}.png`)]) assert.ok(seen.has(what), what);
  assert.ok(steps.size >= 4, "seen at the vent, on the floor, before the table and on it");
  assert.equal(byId(r.tree, "monkey"), undefined);
});

test("an agent blocked on the way to the table is named where it stands", () => {
  const r = room({ a: "idle" });
  r.run(20_000);
  Object.assign(r.char("a"), { at: [560, 320], leg: null, phase: "stand", next: Date.now() + 60_000 });
  r.show({ a: "working" });
  r.run(1000);
  r.show({ a: "blocked" });
  r.run(500);
  const c = r.char("a"), me = byId(r.tree, "u-a");
  assert.ok(c.slot && !c.leg && c.at[0] > 300, "stopped on the way, its place kept");
  const plate = [...elements(me)].find((el) => prop(el, "w") === PLATE.w * 2);
  assert.ok(Math.abs(prop(plate, "left") / 2 + PLATE.w / 2) <= 1 && Math.abs(prop(plate, "top")) < 80, "right by its character");
});

test("the monkey on the table is drawn over everyone, yet covers no ! and no nameplate", () => {
  const r = room(Object.fromEntries(SEATS.map((_, i) => [`s${i}`, "working"])));
  r.run(30_000);
  r.show(Object.fromEntries(SEATS.map((_, i) => [`s${i}`, "blocked"])));
  const spots = new Set();
  r.run(31 * 60_000, () => {
    const monkey = byId(r.tree, "monkey");
    if (!monkey || prop(monkey, "left") / 2 < 110) return;
    spots.add(`${prop(monkey, "left") / 2},${prop(monkey, "top") / 2}`);
    assert.equal([...elements(r.tree)].map((el) => prop(el, "id")).filter((id) => id === "monkey" || id?.startsWith("u-")).at(-1), "monkey");
  });
  assert.equal(spots.size, 1);
  const [left, top] = [...spots][0].split(",").map(Number);
  // its tail and spoon reach the edges of the sprite; the rest is 4 in
  const covers = (x0, x1, y0, y1) => left + 4 < x1 && left + 20 > x0 && top < y1 && top + 24 > y0;
  for (const { x, y, plate } of SEATS) {
    assert.ok(!covers(x - 8, x + 8, y - BANG_TOP, y - 52), `covers the ! at ${x},${y}`);
    assert.ok(!covers(plate[0] - PLATE.w / 2, plate[0] + PLATE.w / 2, plate[1], plate[1] + PLATE.h), `covers the plate at ${plate}`);
  }
});

test("whoever appears while walking is drawn where they start, and sets off a tick later", () => {
  const place = (r, id) => { const el = byId(r.tree, `u-${id}`); return el && [prop(el, "left") / 2, prop(el, "top") / 2].map(Math.round); };
  const r = room({ a: "idle" });
  r.run(20_000);
  r.show({ a: "idle", b: "idle" });
  r.redraw();
  assert.deepEqual(place(r, "b"), [DOOR.x, DOOR.y], "comes in at the door");
  r.run(TICK);
  assert.deepEqual(place(r, "b"), r.char("b").leg.to.map(Math.round));
  // and the same coming out of the secret passage
  const c = r.char("b");
  Object.assign(c, { at: [...PASSAGE_SPOT], leg: null, path: null, slot: null, phase: "act", act: "passage", pose: "idle", hidden: true, script: [{ to: [...PAINTING_SPOT] }], next: Date.now() + 1000 });
  r.redraw();
  assert.equal(place(r, "b"), undefined);
  const seen = [];
  r.run(1500, () => { const p = place(r, "b"); if (p) seen.push(p.join()); });
  assert.deepEqual([...new Set(seen)], [PASSAGE_SPOT.join(), PAINTING_SPOT.join()]);
});

test("the monkey's visit can be redrawn at any moment", () => {
  const r = room({ a: "working" });
  while (!r.view.scene.visit) r.run(1000);
  const { t0 } = r.view.scene.visit;
  for (let now = t0; r.view.scene.visit; now += 7) { mock.timers.setTime(now); r.redraw(); }
  mock.timers.setTime(t0 + 60_000);
});

test("only the copy that the layout's option chooses runs; the others are empty", () => {
  const herdr = { options: { room: "top" } };
  const r = room({ a: "working" }, { props: { place: "top" }, herdr });
  r.run(1000);
  assert.ok(r.ticking() && byId(r.tree, "u-a"));
  herdr.options.room = "bottom";
  r.run(TICK); // Herdr may not redraw a hidden copy, so its own timer has to notice
  assert.ok(!r.ticking() && r.view.chars.size === 0);
  r.redraw();
  assert.equal(byId(r.tree, "room"), undefined);
  assert.equal(r.ticking(), false);
  herdr.options.room = "top";
  r.redraw();
  assert.ok(r.ticking() && byId(r.tree, "u-a"));
});

test("a room without a place runs whatever the layout's options are", () => {
  const r = room({ a: "working" }, { herdr: { options: { room: "top" } } });
  assert.ok(r.ticking() && byId(r.tree, "room"));
});

test("the room moves with its cast", () => {
  const herdr = { options: { room: "sidebar" }, shared: { "hawkthorne.cast": { a: "leonard", b: "nobody" } } };
  const r = room({ a: "working", b: "idle" }, { props: { place: "sidebar" }, size: [268, 150], herdr });
  assert.equal(r.char("a").char, "leonard");
  assert.ok(Object.hasOwn(HEIGHTS, r.char("b").char));
});

test("the sidebar shows the room from wall to wall, which stays put whoever is blocked", () => {
  const r = room({ a: "working", b: "idle" }, { props: { place: "sidebar" }, size: [480, 130] });
  const box = () => ["left", "top", "w", "h"].map((k) => prop(byId(r.tree, "room"), k) + 0); // -0 is 0 too
  r.run(20_000);
  const before = box();
  assert.deepEqual(before, [0, -102, 480, 232], "a short panel cuts off the top");
  r.show({ a: "working", b: "blocked" });
  r.run(10_000, () => assert.deepEqual(box(), before));
  [r.view.pw, r.view.ph] = [268, 150];
  r.redraw();
  assert.deepEqual(box(), [0, 21, 268, 129]);
  assert.ok(!byId(r.tree, "room").calls.some(([name]) => name === "transition"));
  [r.view.pw, r.view.ph] = [undefined, undefined];
  r.redraw();
  assert.deepEqual(box(), [0, 1, 268, 129]);
});

test("a folded sidebar shows no room, but newcomers are still cast", () => {
  const r = room({ a: "working" }, { props: { place: "sidebar" }, size: [76, 150] });
  assert.equal(byId(r.tree, "room"), undefined);
  assert.equal(r.ticking(), false);
  assert.ok(globalThis.herdr.shared["hawkthorne.cast"].a);
});

test("the calendar dresses nobody: only the layout's theme puts the study group in Christmas outfits", () => {
  mock.timers.setTime(Date.UTC(2026, 11, 25));
  const sheets = (r) => new Set([...elements(r.tree)].map((el) => /characters\/([^/]+)\//.exec(prop(el, "src") ?? "")?.[1]).filter(Boolean));
  for (const [options, worn] of [[{}, "jeff"], [{ theme: "none" }, "jeff"], [{ theme: "christmas" }, "jeff-christmas"]]) {
    const r = room({ a: "working" }, { herdr: { options } });
    r.char("a").char = "jeff";
    r.redraw();
    r.run(50_000);
    assert.deepEqual(sheets(r), new Set([worn]), JSON.stringify(options));
  }
});

test("the darkest timeline falls and lifts on the timer alone, and leaves the blocked lit", () => {
  mock.timers.setTime(Date.UTC(2026, 5, 16));
  const r = room({ a: "blocked", b: "idle" }), since = Date.now();
  const shade = () => prop(byId(r.tree, "shade"), "opacity");
  const agents = (status) => { globalThis.herdr = { agents: [{ address: "a", status, since, title: "a" }, { address: "b", status: "idle", since, title: "b" }] }; };
  agents("blocked");
  r.char("b").char = "abed";
  r.redraw();
  const sheet = () => [...elements(byId(r.tree, "u-b"))].map((el) => prop(el, "src")).find(Boolean);
  r.run(19 * 60_000);
  assert.equal(shade(), 0);
  r.run(2 * 60_000);
  assert.ok(shade() > 0.3);
  if (!r.char("b").hidden) assert.match(sheet(), /abed-(evil|potion)/);
  const order = [...elements(r.tree)].map((el) => prop(el, "id"));
  assert.ok(order.indexOf("u-a") > order.indexOf("shade"), "the blocked one is in front of the dark");
  agents("working");
  r.redraw();
  assert.equal(shade(), 0);
});

test("the darkest timeline leaves every blocked agent one lit \"!\", also behind the table", () => {
  mock.timers.setTime(Date.UTC(2026, 5, 16));
  const names = ["a", "b", "c", "d", "e", "f"], r = room(Object.fromEntries(names.map((n) => [n, "working"])));
  r.run(20_000);
  const since = Date.now();
  globalThis.herdr = { agents: names.map((address) => ({ address, status: "blocked", since, title: address })) };
  r.redraw();
  const bangs = () => [...elements(r.tree)].filter((el) => prop(el, "child") === "!").length;
  r.run(10 * 60_000);
  assert.equal(bangs(), 6);
  r.run(11 * 60_000);
  assert.equal(bangs(), 6);
  const all = [...elements(r.tree)], dark = all.findIndex((el) => prop(el, "id") === "shade");
  assert.equal(all.slice(dark).filter((el) => prop(el, "child") === "!").length, 6, "all in front of the dark");
});

test("the layout's theme dresses the room and whoever has an outfit for it, and undresses them again", () => {
  const herdr = { options: { theme: "none" } };
  const r = room({ a: "working", b: "blocked" }, { herdr });
  r.char("a").char = "jeff";
  r.char("b").char = "leonard";
  const sheets = () => new Set([...elements(r.tree)].map((el) => /characters\/([^/]+)\//.exec(prop(el, "src") ?? "")?.[1]).filter(Boolean));
  const decorations = () => [...elements(r.tree)].map((el) => DECOR_SRC.exec(prop(el, "src") ?? "")?.[1]).filter(Boolean);
  for (const [theme, a, b] of [["christmas", "jeff-christmas", "leonard"], ["paintball", "jeff-paintball", "leonard-paintball"], ["halloween", "jeff-halloween", "leonard"], ["zombie", "jeff-zombie", "leonard"], ["space", "jeff-space", "leonard"], ["none", "jeff", "leonard"]]) {
    herdr.options.theme = theme;
    r.redraw();
    assert.deepEqual(sheets(), new Set([a, b]));
    assert.deepEqual(decorations(), (HUNG[theme] ?? []).map(([name]) => name));
  }
});

test("nobody stands in the way of the tree for good", () => {
  const spots = WANDER.filter(([, y]) => y < 280).map(([x]) => x);
  assert.ok(spots.every((x) => Math.abs(x - 570) >= 30), spots.join());
});

test("a closed agent is drawn all the way to the door on the timer alone, with nothing to click", () => {
  const r = room({ a: "working", b: "working" });
  r.run(15_000);
  r.show({ b: "working" });
  const seen = new Set();
  r.run(30_000, () => {
    const el = byId(r.tree, "u-a");
    if (el) seen.add([prop(el, "left") / 2, prop(el, "top") / 2].map(Math.round).join());
    assert.ok(!byId(r.tree, "hit-a"), "its pane is gone");
  });
  assert.equal([...seen].at(-1), [DOOR.x, 250].join());
  assert.ok(!byId(r.tree, "u-a") && !r.char("a"));
});

test("the last agent to close walks out while the demo takes over", () => {
  const r = room({ a: "idle" });
  r.run(15_000);
  r.show({});
  r.run(TICK);
  assert.ok(r.char("a")?.leaving && byId(r.tree, "u-a"));
  assert.ok(r.char("demo-a1"));
  r.run(30_000);
  assert.ok(!r.char("a"));
});

test("switching the demo on or off changes the whole cast at once", () => {
  const r = room({ a: "idle" });
  r.run(15_000);
  globalThis.herdr.shared = { "hawkthorne.demo": true };
  r.redraw();
  assert.ok(!r.char("a") && r.char("demo-a1"));
  globalThis.herdr.shared = {};
  r.redraw();
  assert.deepEqual([...r.view.chars.keys()], ["a"]);
});

const SIDEBAR = { props: { place: "sidebar" }, size: [268, 130] };
const bangs = (tree) => [...elements(tree)].filter((el) => prop(el, "child") === "!");

test("the sidebar marks the blocked and the done, and names nobody", () => {
  const r = room({ w: "working", b: "blocked", d: "done", i: "idle" }, { ...SIDEBAR, herdr: { theme: { done: "#00ff00" } } });
  r.run(15_000);
  assert.deepEqual(labels(r.tree).filter((label) => "wbdi".includes(label)), []);
  assert.deepEqual(["w", "b", "d", "i"].filter((id) => byId(r.tree, `done-${id}`)), ["d"]);
  const dot = byId(r.tree, "done-d"), [bang, ...more] = bangs(r.tree);
  assert.ok(prop(dot, "size") >= 6);
  assert.equal(prop(dot, "left"), -prop(dot, "size") / 2);
  assert.equal(prop(dot, "bg"), "#00ff00");
  assert.ok(prop(bang, "w") >= 12 && prop(bang, "h") >= 14 && more.length === 0);
});

test("nobody in the sidebar stands in front of a done agent's dot", () => {
  const r = room({ d: "done", i: "idle" }, SIDEBAR);
  r.run(15_000);
  Object.assign(r.char("d"), { at: [380, 300], leg: null });
  Object.assign(r.char("i"), { at: [383, 325], leg: null });
  r.redraw();
  assert.deepEqual([...elements(r.tree)].map((el) => prop(el, "id")).filter((id) => id?.startsWith("u-")), ["u-i", "u-d"]);
});

test("the ! of someone behind the table in the dark keeps its size", () => {
  mock.timers.setTime(Date.UTC(2026, 5, 17));
  const names = ["a", "b", "c", "d", "e", "f"], r = room(Object.fromEntries(names.map((n) => [n, "working"])), SIDEBAR);
  r.run(20_000);
  const since = Date.now();
  globalThis.herdr = { props: SIDEBAR.props, agents: names.map((address) => ({ address, status: "blocked", since, title: address })) };
  r.redraw();
  r.run(21 * 60_000);
  assert.ok(r.view.darkest);
  assert.equal(bangs(r.tree).length, 6);
  for (const bang of bangs(r.tree)) assert.ok(prop(bang, "w") >= 12 && prop(bang, "h") >= 14);
});

test("in the sidebar a spoken line is only dots", () => {
  const r = room({ a: "idle", b: "idle" }, SIDEBAR);
  r.run(500);
  const now = Date.now(), say = { text: "Six seasons", t0: now, t1: now + 60_000 };
  Object.assign(r.char("a"), { at: [200, 320], leg: null, phase: "chat", partner: "b", next: now + 60_000, say });
  Object.assign(r.char("b"), { at: [400, 320], leg: null, phase: "act", act: "dean", script: [], pose: "idle", next: now + 60_000, say });
  r.redraw();
  assert.ok(byId(r.tree, "chat-a") && byId(r.tree, "chat-b"));
  assert.ok(!labels(r.tree).includes("Six seasons"));
});

test("at a full table, pointing at someone picks them as surely as in the strip", () => {
  const mistaken = (options) => {
    const names = ["a", "b", "c", "d", "e", "f"], r = room(Object.fromEntries(names.map((n) => [n, "working"])), options);
    r.run(20_000);
    const boxes = [...elements(r.tree)].filter((el) => prop(el, "id")?.startsWith("u-")).map((el) => {
      const id = prop(el, "id").slice(2), hit = byId(el, `hit-${id}`), [x, y] = [prop(el, "left"), prop(el, "top")];
      return { id, x, y, left: x + prop(hit, "left"), top: y + prop(hit, "top"), w: prop(hit, "w"), h: prop(hit, "h") };
    });
    const picked = (x, y) => boxes.findLast((b) => x >= b.left && x < b.left + b.w && y >= b.top && y < b.top + b.h)?.id;
    return boxes.filter((b) => picked(b.x, b.y - b.h / 2) !== b.id).length;
  };
  assert.ok(mistaken(SIDEBAR) <= mistaken({ size: [696, 336] }), `${mistaken(SIDEBAR)} mistaken`);
});

test("clicking a small character goes to its agent, and hovering names it", () => {
  const r = room({ a: "working" }, SIDEBAR);
  r.run(15_000);
  const hit = byId(r.tree, "hit-a");
  assert.match(prop(hit, "tooltip"), /^a · /);
  prop(hit, "on_click")();
  assert.deepEqual(globalThis.herdr.ran, [["agent.focus", { terminal: "a" }]]);
});
