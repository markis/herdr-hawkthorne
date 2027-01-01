import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { AgentList, groupedBySpace } from "../mods/hawkthorne-agents/agents.js";
import SheetSide from "../mods/hawkthorne-agents/main.js";
import { party } from "../mods/hawkthorne-agents/faces.js";
import { makeCx, settle, resetHerdr, THEME, byId, elements, hasText, prop, texts } from "./helpers.mjs";

const tick = () => new Promise((resolve) => setImmediate(resolve));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};
const agent = (address, status, more = {}) => ({
  address, status, title: address, program: { name: "Program", key: "program" },
  pane: `pane-${address}`, tab: "t1", space: "s1", space_name: "Space 1", tab_name: "Tab 1",
  pinned: false, focused: false, seq: 0, ...more,
});

const makeList = (cx, persist = false) => new AgentList(cx, persist);
const rowOf = (rows, address) => byId(rows, `agent-${address}`);
const rowsOf = (list, rail = false) => list.rows(THEME, rail);

function svgSources(el) {
  return [...elements(el)].filter((node) => prop(node, "src")).map((node) => prop(node, "src"));
}

beforeEach(() => resetHerdr());

test("Greendale panels share a palette and follow the live cast, focus and sidebar width", () => {
  const host = resetHerdr({
    layout: { id: "sidebar", size: { px: 268 } },
    shared: { "hawkthorne.cast": { a: "abed" } },
    agents: [agent("a", "blocked", { focused: true, title: "Fix sprites" })],
  });
  const cx = makeCx();
  const panel = part => {
    host.props = { part };
    const view = new SheetSide();
    view.init({}, cx);
    assert.equal(prop(view.render(), "bg"), party.chrome);
    return view;
  };
  panel("top");
  panel("foot");
  assert.ok(hasText(panel("spaces").render(), "GREENDALE"));
  const view = panel("agents");
  const root = view.render();
  assert.ok(hasText(root, "STUDY GROUP"));
  assert.ok(hasText(root, "! 1"));
  const card = rowOf(root, "a");
  for (const text of ["Abed", "Fix sprites", "Needs you", "▶"]) assert.ok(hasText(card, text), text);
  assert.equal(prop(card, "border_color"), party.accent);
  assert.ok(svgSources(card).includes("mods/hawkthorne/assets/characters/abed/face.png"));
  host.agents[0].focused = false;
  host.agents[0].status = "working";
  host.shared["hawkthorne.cast"] = {};
  const fallback = rowOf(view.render(), "a");
  assert.ok(hasText(fallback, "Program"));
  assert.ok(hasText(fallback, "Working"));
  assert.equal(prop(fallback, "border_color"), party.border);
  host.layout.size.px = 44;
  host.shared["hawkthorne.cast"] = { a: "troy" };
  const rail = view.render();
  assert.ok(!hasText(rail, "STUDY GROUP"));
  assert.ok(svgSources(rail).includes("mods/hawkthorne/assets/characters/troy/face.png"));
  prop(rowOf(rail, "a"), "on_click")();
  assert.deepEqual(host.ran, [["pane.focus", { pane: "pane-a" }]]);
});

test("groupedBySpace follows the shared agents.sort choice", () => {
  resetHerdr({ shared: { "agents.sort": "grouped" } });
  assert.equal(groupedBySpace(), true);
  resetHerdr({ shared: { "agents.sort": "priority" } });
  assert.equal(groupedBySpace(), false);
  resetHerdr();
  assert.equal(groupedBySpace(), false);
});

test("titles follow tab names, live agent titles and fall back safely", () => {
  resetHerdr({
    shared: { "agents.sort": "grouped" },
    spaces: [{
      id: "s1", name: "Space 1", tabs: [
        { id: "t1", name: "Terminal", named: false },
        { id: "t2", name: "My app", named: true },
        { id: "t3", name: "Claude", named: true },
        { id: "t4", name: "Terminal", named: false },
        { id: "t5", name: "Terminal", named: false },
        { id: "t6", name: "Terminal", named: false },
        { id: "t7", name: "Terminal", named: false },
        { id: "t8", name: "Terminal", named: false },
      ],
    }],
    panes: [
      { tab: "t1", terminal: "a1", title: "✳ Fix auth bug", program: { name: "Claude", key: "claude", agent: true }, focused: true },
      { tab: "t2", terminal: "a2", title: "Live work", program: { name: "Claude", key: "claude", agent: true } },
      { tab: "t3", terminal: "a3", title: "Live work", program: { name: "Claude", key: "claude", agent: true } },
      { tab: "t4", terminal: "a4", title: "/home/user/project", program: { name: "Claude", key: "claude", agent: true } },
      { tab: "t5", terminal: "a5", title: "dev@example.com", program: { name: "Claude", key: "claude", agent: true } },
      { tab: "t6", terminal: "a6", title: "claude", program: { name: "Claude", key: "claude", agent: true } },
      { tab: "t7", terminal: "a7", title: "Something else", program: { name: "Shell", key: "shell", agent: false } },
      { tab: "t8", terminal: "a8", title: "1", program: { name: "One", key: "one", agent: true } },
    ],
    agents: ["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8"].map((address, i) =>
      agent(address, "working", { tab: `t${i + 1}`, space_name: "Space 1", pinned: address === "a2" })),
  });
  const cx = makeCx();
  const rows = rowsOf(makeList(cx));

  const title = (address) => {
    const row = rowOf(rows, address);
    assert.ok(row, address);
    return texts(row);
  };
  assert.ok(title("a1").includes("Fix auth bug"));
  assert.equal(prop(rowOf(rows, "a1"), "tooltip"), "Space 1 · Fix auth bug");
  assert.ok(title("a2").includes("Space 1"), "pinned rows lead with their space");
  assert.ok(title("a2").includes("My app"));
  assert.ok(title("a3").includes("Live work"));
  assert.ok(title("a4").includes("Terminal"));
  assert.ok(title("a5").includes("Terminal"));
  assert.ok(title("a6").includes("Terminal"));
  assert.ok(title("a7").includes("Something else"));
  assert.ok(title("a8").includes("Program"), "a numeric live title falls back to the agent's program name");
  assert.equal(prop(rowOf(rows, "a8"), "tooltip"), "Space 1");
  assert.deepEqual(globalThis.herdr.agentOrders.at(-1), [["a2", "a1", "a3", "a4", "a5", "a6", "a7", "a8"]]);
});

test("duplicate numeric labels disambiguate with their own text", () => {
  resetHerdr({
    shared: { "agents.sort": "grouped" },
    spaces: [{ id: "s1", name: "Space 1", tabs: [
      { id: "t1", name: "1", named: true }, { id: "t2", name: "1", named: true },
    ] }],
    panes: [
      { tab: "t1", terminal: "a", title: "x", program: { name: "One", key: "one", agent: false } },
      { tab: "t2", terminal: "b", title: "y", program: { name: "Two", key: "two", agent: false } },
    ],
    agents: [
      agent("a", "working", { tab: "t1", space_name: "Space 1" }),
      agent("b", "working", { tab: "t2", space_name: "Space 1" }),
    ],
  });
  const rows = rowsOf(makeList(makeCx()));
  assert.ok(texts(rowOf(rows, "a")).includes("1"));
  assert.ok(texts(rowOf(rows, "b")).includes("1"));
  assert.equal(prop(rowOf(rows, "a"), "tooltip"), "Space 1 · 1");
});

test("track normalizes done to idle, prunes old records and stale helper folds", () => {
  const cx = makeCx();
  resetHerdr();
  const now = 10_000_000_000;
  localStorage.setItem("helpers.folded", JSON.stringify({ a: true, old: true, ghost: true }));
  localStorage.setItem("agents.changed", JSON.stringify({
    old: { s: "working", at: 0 },
    gone: { s: "idle", at: now - 31 * 86400000 },
    fresh: { status: "idle", at: now - 100 },
  }));
  const list = makeList(cx, true);
  list.track([{ address: "a", status: "working" }, { address: "fresh", status: "idle" }], now);
  assert.deepEqual(list.changed, {
    fresh: { status: "idle", at: now - 100 },
    a: { s: "working", at: now },
  });
  assert.deepEqual(JSON.parse(localStorage.getItem("agents.changed")), list.changed);
  assert.deepEqual(JSON.parse(localStorage.getItem("helpers.folded")), { a: true });

  list.track([{ address: "a", status: "done" }], now + 10);
  assert.equal(list.changed.a.s, "idle");
  assert.equal(list.changed.a.at, now + 10);
  assert.ok(list.changed.fresh, "a recently seen exited agent is remembered for 30 days");

  const before = localStorage.getItem("agents.changed");
  list.track([{ address: "a", status: "done" }], now + 20);
  assert.equal(list.changed.a.at, now + 10, "unchanged statuses keep their time");
  assert.equal(localStorage.getItem("agents.changed"), before);

  localStorage.setItem("helpers.folded", JSON.stringify({ ghost: true }));
  list.track([{ address: "a", status: "done" }], now + 30);
  assert.deepEqual(JSON.parse(localStorage.getItem("helpers.folded")), { ghost: true }, "no dirty change means no cleanup");

  list.track([{ address: "a", status: "working" }], now + 31 * 86400000);
  assert.equal(list.changed.fresh, undefined, "an exited agent's old record is pruned once it is old enough");
  assert.deepEqual(JSON.parse(localStorage.getItem("helpers.folded")), {}, "a dirty pass also forgets folds for vanished agents");
});

test("rows expose nested helpers, their status and their peek/focus click", () => {
  resetHerdr({
    spaces: [{ id: "s1", name: "Space 1", tabs: [{ id: "t1", name: "Tab", named: true }] }],
    terminals: [
      { address: "h1", parent: "t1", state: "live", status: "working", name: "helper one", program: { name: "bash" } },
      { address: "h2", parent: "h1", state: "live", status: "working", template: "reviewer", program: { name: "bash" } },
      { address: "h3", parent: "t1", state: "live", status: "done" },
      { address: "h4", parent: "t1", state: "finished", status: "blocked" },
      { address: "orphan", state: "live", status: "blocked" },
    ],
    agents: [
      agent("t1", "working", { tab: "t1", tab_name: "Tab" }),
      agent("h2", "idle", { tab: "t1", tab_name: "Tab", pane: "pane-h2", title: "helper agent" }),
    ],
  });
  const cx = makeCx();
  const list = makeList(cx);
  const rows = rowsOf(list);
  assert.ok(byId(rows, "helper-t1-h1"));
  assert.ok(byId(rows, "helper-t1-h2"));
  assert.ok(byId(rows, "helper-t1-h3"));
  assert.equal(byId(rows, "helper-t1-h4"), undefined);
  assert.equal(byId(rows, "helper-orphan"), undefined);
  assert.ok(hasText(byId(rows, "helper-t1-h1"), "helper one"));
  assert.ok(hasText(byId(rows, "helper-t1-h2"), "reviewer"));
  assert.ok(hasText(byId(rows, "helper-t1-h3"), "h3"));
  assert.ok(byId(rows, "agent-h2") === undefined, "a nested helper is not also a top-level row");

  prop(byId(rows, "helper-t1-h1"), "on_click")();
  prop(byId(rows, "helper-t1-h2"), "on_click")();
  assert.deepEqual(globalThis.herdr.ran, [
    ["terminal.peek", { terminal: "h1" }],
    ["pane.focus", { terminal: "h2" }],
  ]);
});

test("helpers fold by option or choice, show a count, and never hide one that needs you", () => {
  const terminals = (blocked) => [
    { address: "h1", parent: "t1", state: "live", status: "working", name: "one" },
    { address: "h2", parent: "h1", state: "live", status: blocked ? "blocked" : "working", name: "two" },
  ];
  resetHerdr({
    options: { helpers: "folded" },
    spaces: [{ id: "s1", name: "Space 1", tabs: [{ id: "t1", name: "Tab", named: true }] }],
    terminals: terminals(true),
    agents: [agent("t1", "working", { tab: "t1", tab_name: "Tab" })],
  });
  const cx = makeCx();
  const list = makeList(cx);
  let rows = rowsOf(list);
  assert.ok(byId(rows, "helper-t1-h1"), "a blocked helper forces the group open");
  assert.ok(byId(rows, "helper-t1-h2"));

  globalThis.herdr.terminals = terminals(false);
  rows = rowsOf(list);
  assert.equal(byId(rows, "helper-t1-h1"), undefined);
  const fold = byId(rows, "helper-fold-t1");
  assert.equal(prop(fold, "tooltip"), "Show helpers");
  assert.ok(hasText(fold, "2"));

  prop(fold, "on_click")({}, cx);
  assert.equal(cx.stopped, 1);
  assert.deepEqual(JSON.parse(localStorage.getItem("helpers.folded")), { t1: false });
  rows = rowsOf(list);
  assert.ok(byId(rows, "helper-t1-h1"), "the choice now shows them");
  assert.equal(prop(byId(rows, "helper-fold-t1"), "tooltip"), "Hide helpers");

  prop(byId(rows, "helper-fold-t1"), "on_click")({}, cx);
  assert.deepEqual(JSON.parse(localStorage.getItem("helpers.folded")), { t1: true });
});

test("pinning sends the label command with optimistic state and a 4s expiry", async () => {
  const requests = [];
  resetHerdr({
    agents: [agent("t1", "working", { pinned: false })],
    hc: async (args) => {
      const req = deferred();
      requests.push({ args, ...req });
      return req.promise;
    },
  });
  const cx = makeCx();
  const list = makeList(cx);
  const row = rowOf(rowsOf(list), "t1");
  prop(row, "on_hover")(true, cx);
  prop(byId(rowsOf(list), "pin-t1"), "on_click")({}, cx);
  await tick();
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].args, ["label", "t1", "herdr.pinned=1"]);
  const rows = rowsOf(list);
  assert.ok(texts(rowOf(rows, "t1")).includes("Space 1"), "the pending pin shows as pinned");
  requests[0].resolve({ code: 0 });
  await settle(cx);
  assert.equal(list.pendingPins.get("t1").accepted, true);
  assert.ok(list.pendingPins.has("t1"), "still pending while the core has not echoed the pin");
  globalThis.herdr.agents[0].pinned = true;
  rowsOf(list);
  assert.equal(list.pendingPins.has("t1"), false);

  const expiryRequests = [];
  globalThis.herdr.hc = async (args) => {
    const req = deferred();
    expiryRequests.push({ args, ...req });
    return req.promise;
  };
  const second = makeList(makeCx());
  const secondCx = makeCx();
  second.writePin("t2", true, secondCx);
  await tick();
  expiryRequests[0].resolve({ code: 0 });
  await settle(secondCx);
  const expiry = secondCx.timers.find((t) => t.kind === "after" && t.ms === 4000);
  assert.ok(expiry);
  assert.ok(second.pendingPins.has("t2"));
  expiry.fn(secondCx);
  assert.equal(second.pendingPins.has("t2"), false);
  assert.equal(second.pendingPins.get("t2"), undefined);
});

test("pin clicks serialise and the latest state wins; failures clear the feedback", async () => {
  const requests = [];
  resetHerdr({ agents: [agent("t1", "working", { pinned: false })] });
  globalThis.herdr.hc = async (args) => {
    const req = deferred();
    requests.push({ args, ...req });
    return req.promise;
  };
  const cx = makeCx();
  const list = makeList(cx);
  list.writePin("t1", true, cx);
  await tick();
  assert.equal(requests.length, 1);
  list.writePin("t1", false, cx);
  assert.equal(requests.length, 1, "no second write while the first is in flight");
  assert.equal(list.pendingPins.get("t1").pinned, false);
  requests[0].resolve({ code: 0 });
  await tick();
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[1].args, ["label", "t1", "herdr.pinned="]);
  requests[1].resolve({ code: 0 });
  await settle(cx);
  assert.equal(list.pendingPins.get("t1").accepted, true);

  const failureRequests = [];
  globalThis.herdr.hc = async (args) => {
    failureRequests.push(args);
    throw new Error("offline");
  };
  const failing = makeList(makeCx(), false);
  const failureCx = makeCx();
  failing.writePin("t3", true, failureCx);
  await settle(failureCx);
  assert.equal(failing.pendingPins.has("t3"), false);
  assert.ok(failureCx.timers.find((timer) => timer.ms === 4000));
});

test("restorePins confirms labels, retries live unconfirmed pins once, and keeps missing ones", () => {
  resetHerdr();
  const cx = makeCx();
  const list = makeList(cx);
  const all = [
    { address: "pinned", state: "live", labels: { "herdr.pinned": "1" } },
    { address: "live", state: "live", labels: {} },
    { address: "gone", state: "finished" },
  ];
  localStorage.setItem("agents.pendingPins", JSON.stringify(["pinned", "live", "gone", "", 7]));
  list.restorePins(all);
  assert.deepEqual(globalThis.herdr.ran, [["terminal.pin", { terminal: "live", pinned: true }]]);
  assert.deepEqual([...list.restoringPins], ["live"]);
  assert.deepEqual(JSON.parse(localStorage.getItem("agents.pendingPins")), ["live", "gone"]);

  globalThis.herdr.ran = [];
  list.restorePins(all);
  assert.deepEqual(globalThis.herdr.ran, [], "one pin request per address");

  all[1].labels["herdr.pinned"] = "1";
  list.restorePins(all);
  assert.deepEqual(JSON.parse(localStorage.getItem("agents.pendingPins")), ["gone"]);

  localStorage.setItem("agents.pendingPins", "not json");
  list.restorePins(all);
  assert.equal(localStorage.getItem("agents.pendingPins"), "not json");
});

test("priority rows sort pinned first then by urgency, time and sequence", () => {
  resetHerdr({
    agents: [
      agent("p", "working", { pinned: true, seq: 0 }),
      agent("b", "working", { seq: 1 }),
      agent("a", "blocked", { seq: 2 }),
      agent("c", "idle", { seq: 3 }),
      agent("d", "done", { seq: 4 }),
    ],
  });
  const cx = makeCx();
  const list = makeList(cx);
  let rows = rowsOf(list);
  assert.deepEqual(globalThis.herdr.agentOrders.at(-1), [["p", "a", "d", "b", "c"]]);
  assert.deepEqual(
    rows.map((el) => prop(el, "id")).filter((id) => id?.startsWith("agent-section-")),
    ["agent-section-pinned", "agent-section-status-blocked", "agent-section-status-done", "agent-section-status-working", "agent-section-status-idle"],
  );
  assert.ok(rowOf(rows, "c") === undefined, "idle is closed by default");
  assert.ok(hasText(byId(rows, "agent-section-pinned"), "Pinned"));
  assert.ok(hasText(byId(rows, "agent-section-status-blocked"), "Needs you"));
  assert.ok(hasText(byId(rows, "agent-section-status-idle"), "Idle"));
  assert.ok(hasText(byId(rows, "agent-section-status-blocked"), "1"));

  prop(byId(rows, "agent-section-status-idle"), "on_click")({}, cx);
  assert.equal(list.idleOpen, true);
  rows = rowsOf(list);
  assert.ok(rowOf(rows, "c"));
  prop(byId(rows, "agent-section-status-idle"), "on_click")({}, cx);
  assert.equal(list.idleOpen, false);

  prop(byId(rows, "agent-section-status-working"), "on_click")({}, cx);
  assert.ok(list.folded.has("status-working"));
  rows = rowsOf(list);
  assert.equal(rowOf(rows, "b"), undefined);
});

test("grouped rows keep space order, show counts, and fold per space", () => {
  resetHerdr({
    shared: { "agents.sort": "grouped" },
    spaces: [{ id: "s1", name: "One", tabs: [{ id: "t1", name: "T", named: true }] }],
    agents: [
      agent("x", "blocked", { space: "s1", space_name: "One", seq: 1 }),
      agent("y", "idle", { space: "s2", space_name: "Two", seq: 2 }),
      agent("z", "working", { space: "s1", space_name: "One", seq: 3 }),
    ],
  });
  const cx = makeCx();
  const list = makeList(cx, true);
  let rows = rowsOf(list);
  assert.deepEqual(globalThis.herdr.agentOrders.at(-1), [["x", "y", "z"]]);
  assert.ok(rowOf(rows, "x") && rowOf(rows, "y") && rowOf(rows, "z"));
  const headers = rows.map((el) => prop(el, "id")).filter((id) => id?.startsWith("agent-section-"));
  assert.deepEqual(headers, ["agent-section-space-s1", "agent-section-space-s2", "agent-section-space-s1"]);
  const second = rows.filter((el) => prop(el, "id") === "agent-section-space-s2")[0];
  assert.ok(hasText(second, "Two"));
  assert.equal(hasText(second, "1"), false, "an open space header hides its count");
  prop(second, "on_click")({}, cx);
  assert.ok(list.folded.has("space-s2"));
  assert.deepEqual(JSON.parse(localStorage.getItem("idle.open") ?? "null"), null);
  rows = rowsOf(list);
  assert.equal(rowOf(rows, "y"), undefined);
  assert.ok(hasText(rows.find((el) => prop(el, "id") === "agent-section-space-s2"), "1"));
});

test("row status marks, hover, duration, machine and click focus", () => {
  resetHerdr({
    shared: { "agents.sort": "grouped" },
    spaces: [{ id: "s1", name: "Space 1", tabs: [{ id: "t1", name: "Tab", named: true }] }],
    agents: [
      agent("blocked", "blocked"),
      agent("working", "working", { address: "m1/working", pane: "pane-m1/working" }),
      agent("idle", "idle"),
      agent("done", "done"),
      agent("odd", "paused"),
    ],
  });
  const cx = makeCx();
  const list = makeList(cx);
  const now = Date.now();
  list.changed = {
    blocked: { s: "blocked", at: now },
    "m1/working": { s: "working", at: now },
    idle: { s: "idle", at: now },
    done: { s: "done", at: now },
    odd: { s: "paused", at: now },
  };
  let rows = rowsOf(list);
  assert.ok(hasText(rowOf(rows, "blocked"), "Needs you"));
  const workingRow = rowOf(rows, "m1/working");
  assert.ok(svgSources(workingRow).includes("mods/workspace-chrome/spinner.svg"));
  assert.equal(prop(workingRow, "tooltip"), "Space 1 · working · m1");
  assert.ok(hasText(workingRow, "m1"));
  const workingSpinner = [...elements(workingRow)].find((el) => prop(el, "src") === "mods/workspace-chrome/spinner.svg");
  assert.equal(prop(workingSpinner, "spin"), 900);
  const idleDot = [...elements(rowOf(rows, "idle"))].find((el) => prop(el, "border") === 1.5);
  assert.equal(prop(idleDot, "border_color"), THEME.idle);
  const doneDot = [...elements(rowOf(rows, "done"))].find((el) => prop(el, "bg") === THEME.done);
  assert.ok(doneDot);
  assert.ok(rowOf(rows, "odd"), "other statuses still render their row");

  assert.ok(hasText(rowOf(rows, "blocked"), "<1m"));
  prop(rowOf(rows, "blocked"), "on_hover")(true, cx);
  assert.equal(list.hovered, "blocked");
  rows = rowsOf(list);
  assert.equal(hasText(rowOf(rows, "blocked"), "<1m"), false);
  assert.ok(byId(rows, "pin-blocked"));
  prop(rowOf(rows, "idle"), "on_hover")(false, cx);
  assert.equal(list.hovered, "blocked", "leaving another row leaves the hovered one alone");
  prop(rowOf(rows, "blocked"), "on_hover")(true, cx);
  assert.equal(list.hovered, "blocked");
  list.hovered = null;

  list.changed.blocked.at = Date.now() - 5 * 60_000 - 100;
  rows = rowsOf(list);
  assert.ok(hasText(rowOf(rows, "blocked"), "5m"));
  list.changed.blocked.at = Date.now() - 3 * 3600000 - 1000;
  rows = rowsOf(list);
  assert.ok(hasText(rowOf(rows, "blocked"), "3h"));
  list.changed.blocked.at = Date.now() - 2 * 86400000 - 1000;
  rows = rowsOf(list);
  assert.ok(hasText(rowOf(rows, "blocked"), "2d"));

  prop(rowOf(rows, "m1/working"), "on_click")();
  assert.deepEqual(globalThis.herdr.ran, [["pane.focus", { pane: "pane-m1/working" }]]);
});

test("the rail shows numbered fallbacks, program icons and compact marks", () => {
  resetHerdr({
    spaces: [{ id: "s1", name: "Space 1", tabs: [{ id: "t1", name: "Tab", named: true }] }],
    agents: [
      agent("a", "blocked", { program: { name: "A", icon: "icons/a.svg", tint: true }, space_name: "Space 1", tab_name: "Tab" }),
      agent("b", "working", { program: null, space_name: "Space 2", tab_name: "Other" }),
    ],
  });
  const cx = makeCx();
  const list = makeList(cx);
  const rows = rowsOf(list, true);
  assert.equal(rows.length, 2);
  const a = byId(rows, "agent-a"), b = byId(rows, "agent-b");
  assert.ok(a && b);
  assert.equal(prop(a, "tooltip"), "Space 1 · Tab");
  assert.ok(svgSources(a).includes("icons/a.svg"));
  assert.ok(hasText(b, "2"), "without an icon the rail numbers the row");
  assert.ok(hasText(a, "!"), "compact blocked markers say !");
  assert.ok(svgSources(a).includes("mods/workspace-chrome/spinner.svg") === false);
  assert.ok(svgSources(b).includes("mods/workspace-chrome/spinner.svg"));
  prop(a, "on_click")();
  assert.deepEqual(globalThis.herdr.ran, [["pane.focus", { pane: "pane-a" }]]);
  assert.deepEqual(globalThis.herdr.agentOrders.at(-1), [["a", "b"]]);
});

test("persisted agent lists refresh on a timer only while the window is visible and agents exist", () => {
  resetHerdr({ window: { visible: true }, agents: [agent("a", "working")] });
  const cx = makeCx();
  const list = makeList(cx, true);
  const ticker = cx.timers.find((timer) => timer.kind === "every" && timer.ms === 30000);
  assert.ok(ticker);
  const before = cx.notified;
  ticker.fn(cx);
  assert.equal(cx.notified, before + 1);
  globalThis.herdr.window = { visible: false };
  ticker.fn(cx);
  assert.equal(cx.notified, before + 1);
  globalThis.herdr.window = { visible: true };
  globalThis.herdr.agents = [];
  ticker.fn(cx);
  assert.equal(cx.notified, before + 1);
  assert.equal(list.persist, true);

  const unp = makeCx();
  resetHerdr();
  makeList(unp, false);
  assert.equal(unp.timers.length, 0);
});
