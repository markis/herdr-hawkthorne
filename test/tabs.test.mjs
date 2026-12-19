import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Tabs from "../mods/hawkthorne-tabs/main.js";
import { THEME, makeCx, resetHerdr, byId, elements, hasText, prop, calls, mouseHandler, mouseUpHandler } from "./helpers.mjs";

const tab = (id, more = {}) => ({ id, name: id, named: true, active: false, status: null, zoomed: false, ...more });
const space = (id, tabs, more = {}) => ({ id, active: true, tabs, ...more });
const node = (id, more = {}) => ({ id, ...more });
const rootLayout = (...children) => ({ id: "root", children: children.flat() });

let painted;
beforeEach(() => {
  resetHerdr();
  painted = [];
  globalThis.window = {
    paint_path(rect, background) {
      painted.push({ rect, background });
      const el = { calls: [["paint_path", rect, background]] };
      el.absolute = () => el;
      el.top = () => el;
      el.left = () => el;
      el.size_full = () => el;
      return el;
    },
  };
});

function init(props = null) {
  globalThis.herdr.props = props;
  const cx = makeCx();
  const view = new Tabs();
  view.init(undefined, cx);
  return { view, cx };
}

function render(view, cx) {
  return view.render(cx);
}

function defaultRoom(overrides = {}) {
  return resetHerdr({
    spaces: [space("s1", [
      tab("a", { name: "Terminal", named: false, active: true }),
      tab("b", { name: "Named" }),
    ])],
    panes: [
      { tab: "a", terminal: "ta", title: "Live title", program: { name: "Claude", key: "claude", agent: true, icon: "icons/claude.svg", tint: true } },
      { tab: "b", terminal: "tb", title: "other", program: { name: "Shell", key: "shell", agent: false, icon: "icons/shell.png", tint: false } },
    ],
    ...overrides,
  });
}

const svgSources = (el) => [...elements(el)].filter((e) => prop(e, "src")).map((e) => prop(e, "src"));

test("init starts with empty scroll, widths and swipe state", () => {
  const { view, cx } = init();
  assert.equal(view.pressed, null);
  assert.ok(view.scroll);
  assert.deepEqual(view.swipe, { acc: 0, steps: 0, at: 0, last: 0 });
  assert.deepEqual(view.shown, []);
  assert.ok(view.widths instanceof Map);
  assert.deepEqual(view.edges, { left: [], right: [] });
  assert.equal(view.menu, undefined);
  assert.equal(cx.timers.length, 0);
});

test("the hidden-tabs popup initialises its menu and focuses it", () => {
  const { view, cx } = init({ hidden: ["a", "b"] });
  assert.deepEqual(view.menu.ids, ["a", "b"]);
  assert.equal(view.menu.at, 0);
  assert.equal(cx.focus.count, 1);
  assert.ok(view.menu.scroll);
  assert.equal(view.pressed, undefined);
});

test("line scrolling steps one tab per wheel notch and ignores zero deltas", () => {
  const { view } = init();
  view.wheel({ delta_lines: { y: 1 } });
  view.wheel({ delta_lines: { y: -3 } });
  view.wheel({ delta_lines: { y: 0 } });
  assert.deepEqual(globalThis.herdr.ran, [["tab.prev"], ["tab.next"]]);
});

test("smooth wheel swipes switch one tab per notch and grow into a longer swipe", () => {
  const realNow = Date.now;
  let now = 1000;
  Date.now = () => now;
  try {
    const { view } = init();
    view.wheel({ delta: { y: 10 } });
    assert.deepEqual(globalThis.herdr.ran, []);
    view.wheel({ delta: { y: 10 } });
    assert.deepEqual(globalThis.herdr.ran, [["tab.prev"]]);
    assert.deepEqual(view.swipe, { acc: 0, steps: 1, at: 1000, last: 1000 });

    now = 1050;
    view.wheel({ delta: { y: 60 } });
    assert.deepEqual(globalThis.herdr.ran, [["tab.prev"]], "the 100ms rate limit holds");
    assert.equal(view.swipe.acc, 60);
    now = 1100;
    view.wheel({ delta: { y: 1 } });
    assert.deepEqual(globalThis.herdr.ran, [["tab.prev"], ["tab.prev"]]);
    assert.equal(view.swipe.acc, 1);
    assert.equal(view.swipe.steps, 2);

    now = 1200;
    view.wheel({ delta: { y: 59 } });
    assert.deepEqual(globalThis.herdr.ran, [["tab.prev"], ["tab.prev"], ["tab.prev"]]);
    assert.equal(view.swipe.acc, 0);
    assert.equal(view.swipe.steps, 3);
  } finally {
    Date.now = realNow;
  }
});

test("smooth wheel resets after a pause, a direction turn, or a touch start", () => {
  const realNow = Date.now;
  let now = 1000;
  Date.now = () => now;
  try {
    const { view } = init();
    view.wheel({ delta: { y: -20 } });
    assert.deepEqual(globalThis.herdr.ran, [["tab.next"]]);
    now = 1200;
    view.wheel({ delta: { y: 5 } });
    assert.equal(view.swipe.steps, 1);
    assert.equal(view.swipe.acc, 5);
    now = 1300;
    view.wheel({ delta: { y: -30 } });
    assert.deepEqual(globalThis.herdr.ran, [["tab.next"], ["tab.next"]], "a reversal starts a new gesture");
    assert.equal(view.swipe.steps, 1);
    assert.equal(view.swipe.acc, -10);
    now = 1600;
    view.wheel({ delta: { y: -1 } });
    assert.equal(view.swipe.acc, -1, "a pause drops the old accumulation but keeps this event");
    assert.equal(view.swipe.steps, 0);
    view.wheel({ delta: { y: -60 }, touch_phase: "started" });
    assert.deepEqual(globalThis.herdr.ran.at(-1), ["tab.next"]);
    assert.equal(view.swipe.steps, 1);
    assert.equal(view.swipe.acc, -40);
  } finally {
    Date.now = realNow;
  }
});

test("syncSidebar follows hide/rail switches and remembers expanded widths", () => {
  const key = JSON.stringify(["sidebar.width", "L"]);
  resetHerdr({ options: { sidebar_button: "hide" }, shared: { layout: "L", [key]: 320 } });
  let { view } = init();
  view.sidebarMode = "rail";
  view.syncSidebar({ hidden: false, size: { px: 100 } });
  assert.equal(view.sidebarMode, "hide");
  assert.deepEqual(globalThis.herdr.ran, [
    ["layout.hide", { id: "sidebar" }],
    ["layout.show", { id: "sheet-left-margin" }],
    ["layout.resize", { id: "sidebar", px: 320 }],
  ]);

  resetHerdr({ options: { sidebar_button: "hide" }, shared: { layout: "L" } });
  ({ view } = init());
  view.sidebarMode = "rail";
  view.syncSidebar({ hidden: true, size: { px: 100 } });
  assert.deepEqual(globalThis.herdr.ran, [["layout.resize", { id: "sidebar", px: 268 }]]);

  resetHerdr({ options: { sidebar_button: "hide" }, shared: { layout: "L", [key]: 320 } });
  ({ view } = init());
  view.sidebarMode = "rail";
  view.syncSidebar({ hidden: false, size: { px: 200 } });
  assert.deepEqual(globalThis.herdr.ran, [], "a wide visible sidebar is left alone");

  resetHerdr({ options: { sidebar_button: "rail" }, shared: { layout: "L" }, window: { platform: "linux" } });
  ({ view } = init());
  view.sidebarMode = "hide";
  view.syncSidebar({ hidden: true, size: { px: 300 } });
  assert.deepEqual(globalThis.herdr.ran, [
    ["layout.resize", { id: "sidebar", px: 44 }],
    ["layout.show", { id: "sidebar" }],
    ["layout.hide", { id: "sheet-left-margin" }],
  ]);
  assert.equal(globalThis.herdr.shared[JSON.stringify(["sidebar.width", "L"])], 300);

  resetHerdr({ options: { sidebar_button: "rail" }, shared: { layout: "L" }, window: { platform: "macos" } });
  ({ view } = init());
  view.sidebarMode = "hide";
  view.syncSidebar({ hidden: true, size: { px: 50 } });
  assert.deepEqual(globalThis.herdr.ran[0], ["layout.resize", { id: "sidebar", px: 76 }]);
  assert.equal(globalThis.herdr.shared[JSON.stringify(["sidebar.width", "L"])], undefined);

  resetHerdr({ options: { sidebar_button: "rail" } });
  ({ view } = init());
  view.sidebarMode = "hide";
  view.syncSidebar({ hidden: false, size: { px: 50 } });
  assert.deepEqual(globalThis.herdr.ran, []);
});

test("showPanel issues the layout commands and clears its pending marker after a second", () => {
  const { view, cx } = init();
  view.showPanel("changes", cx);
  assert.deepEqual(view.pending, { want: "changes" });
  assert.deepEqual(globalThis.herdr.ran, [
    ["layout.select", { stack: "panel-body", child: "changes" }],
    ["layout.show", { id: "panel" }],
  ]);
  view.showPanel(null, cx);
  assert.deepEqual(globalThis.herdr.ran.slice(2), [["layout.hide", { id: "panel" }]]);
  const timers = cx.timers.filter((timer) => timer.kind === "after" && timer.ms === 1000);
  assert.equal(timers.length, 2);
  const notified = cx.notified;
  timers[0].fn(cx);
  assert.deepEqual(view.pending, { want: null });
  assert.equal(cx.notified, notified);
  timers[1].fn(cx);
  assert.equal(view.pending, null);
  assert.equal(cx.notified, notified + 1);
});

test("savePanel merges values, skips checking mode and unchanged values", () => {
  resetHerdr({ checking: true });
  let { view } = init();
  view.savePanel("s1", "files");
  assert.equal(localStorage.getItem("panels"), null);

  resetHerdr({ checking: false });
  ({ view } = init());
  localStorage.setItem("panels", JSON.stringify({ s2: "changes" }));
  view.savePanel("s1", "files");
  assert.deepEqual(JSON.parse(localStorage.getItem("panels")), { s2: "changes", s1: "files" });
  localStorage.setItem("panels", "sentinel");
  view.savePanel("s1", "files");
  assert.deepEqual(JSON.parse(localStorage.getItem("panels")), { s1: "files" });
  view.savePanel("s1", null);
  assert.deepEqual(JSON.parse(localStorage.getItem("panels")), { s1: null });

  localStorage.setItem("panels", "not json");
  view.savePanel("s3", "files");
  assert.deepEqual(JSON.parse(localStorage.getItem("panels")), { s3: "files" });
});

test("syncPanel follows the space's saved panel and remembers what is shown", () => {
  resetHerdr({ checking: false });
  const { view, cx } = init();
  const panelVisible = () => ({ id: "panel", hidden: false });
  const body = (active) => ({ id: "panel-body", active });
  const enabled = ["files", "changes"];
  const s1 = { id: "s1" }, s2 = { id: "s2" }, s3 = { id: "s3" };

  view.syncPanel(s1, panelVisible(), body("files"), enabled, cx);
  assert.equal(view.space, "s1");
  assert.deepEqual(JSON.parse(localStorage.getItem("panels")), { s1: "files" });
  assert.deepEqual(globalThis.herdr.ran, []);

  localStorage.setItem("panels", JSON.stringify({ s1: "files", s2: "changes" }));
  view.syncPanel(s2, panelVisible(), body("files"), enabled, cx);
  assert.deepEqual(view.pending, { want: "changes" });
  assert.deepEqual(globalThis.herdr.ran, [
    ["layout.select", { stack: "panel-body", child: "changes" }],
    ["layout.show", { id: "panel" }],
  ]);
  globalThis.herdr.ran = [];
  view.syncPanel(s2, panelVisible(), body("files"), enabled, cx);
  assert.deepEqual(view.pending, { want: "changes" });
  assert.deepEqual(globalThis.herdr.ran, []);
  view.syncPanel(s2, panelVisible(), body("changes"), enabled, cx);
  assert.equal(view.pending, null);

  localStorage.setItem("panels", JSON.stringify({ s1: "files", s2: "changes", s3: "files" }));
  const before3 = localStorage.getItem("panels");
  view.syncPanel(s3, { id: "panel", hidden: true }, body(null), ["changes"], cx);
  assert.deepEqual(globalThis.herdr.ran, []);
  assert.equal(localStorage.getItem("panels"), before3, "a disabled saved choice is kept for a different composition");

  const s4 = { id: "s4" };
  view.syncPanel(s4, panelVisible(), body("files"), enabled, cx);
  assert.deepEqual(globalThis.herdr.ran, [["layout.hide", { id: "panel" }]]);
  assert.deepEqual(view.pending, { want: null });
});

test("the hidden-tabs menu labels tabs, shows icons and status, and selects or closes", () => {
  defaultRoom({
    props: { hidden: ["b", "c"], overlay: "ovl" },
    spaces: [space("s1", [
      tab("a", { name: "A" }),
      tab("b", { name: "Terminal", named: false, status: "working" }),
      tab("c", { name: "Named", status: "blocked" }),
      tab("d", { name: "Done", status: "done" }),
    ])],
    panes: [
      { tab: "b", terminal: "tb", title: "Live title", program: { name: "Claude", key: "claude", agent: true, icon: "icons/claude.svg", tint: true } },
      { tab: "c", terminal: "tc", title: "ignored", program: { name: "Shell", key: "shell", agent: false, icon: "icons/shell.png", tint: false } },
    ],
  });
  const { view, cx } = init(globalThis.herdr.props);
  const root = render(view, cx);
  assert.equal(prop(root, "id"), "hidden-tabs");
  const b = byId(root, "hidden-tab-b"), c = byId(root, "hidden-tab-c");
  assert.ok(b && c);
  assert.equal(byId(root, "hidden-tab-a"), undefined);
  assert.ok(hasText(b, "Live title"));
  assert.ok(svgSources(b).includes("icons/claude.svg"));
  const spinner = [...elements(b)].find((el) => prop(el, "src") === "mods/workspace-chrome/spinner.svg");
  assert.equal(prop(spinner, "spin"), 900);
  assert.ok(hasText(c, "Named"));
  const cIcon = [...elements(c)].find((el) => prop(el, "src") === "icons/shell.png");
  assert.ok(cIcon);
  const cDot = [...elements(c)].find((el) => prop(el, "bg") === THEME.blocked);
  assert.ok(cDot);

  const key = prop(root, "on_key_down");
  key({ key: "down" }, cx);
  assert.equal(view.menu.at, 1);
  key({ key: "up" }, cx);
  assert.equal(view.menu.at, 0);
  key({ key: "up" }, cx);
  assert.equal(view.menu.at, 1);
  assert.equal(cx.stopped, 3);
  key({ key: "enter" }, cx);
  assert.deepEqual(globalThis.herdr.closed, ["ovl"]);
  assert.deepEqual(globalThis.herdr.ran, [["tab.select", { id: "c" }]]);

  globalThis.herdr.closed = [];
  globalThis.herdr.ran = [];
  prop(b, "on_click")();
  assert.deepEqual(globalThis.herdr.closed, ["ovl"]);
  assert.deepEqual(globalThis.herdr.ran, [["tab.select", { id: "b" }]]);

  key({ key: "escape" }, cx);
  assert.deepEqual(globalThis.herdr.closed, ["ovl", "ovl"]);
  key({ key: "x" }, cx);
  assert.equal(globalThis.herdr.closed.length, 2);
});

test("a long hidden-tabs menu scrolls with keyboard movement", () => {
  const tabs = Array.from({ length: 10 }, (_, i) => tab(`t${i}`, { name: `Tab ${i}` }));
  const props = { hidden: tabs.map((t) => t.id), overlay: "ovl" };
  resetHerdr({ spaces: [space("s1", tabs)], panes: [], props });
  const { view, cx } = init(props);
  const root = render(view, cx);
  assert.equal(prop(root, "h"), 300);
  const key = prop(root, "on_key_down");
  key({ key: "down" }, cx);
  assert.equal(view.menu.at, 1);
  assert.deepEqual(view.menu.scroll.moved, [1]);
  key({ key: "up" }, cx);
  key({ key: "up" }, cx);
  assert.equal(view.menu.at, 9);
  assert.deepEqual(view.menu.scroll.moved, [1, 0, 9]);
});

test("the tab row renders labels, icons, statuses, close and the active tab's sheet colour", () => {
  defaultRoom({
    spaces: [space("s1", [
      tab("a", { name: "Terminal", named: false, active: true, status: "working", zoomed: true }),
      tab("b", { name: "Named", status: "blocked" }),
      tab("c", { name: "Idle", status: "done" }),
    ])],
    panes: [
      { tab: "a", terminal: "ta", title: "Live title", program: { name: "Claude", key: "claude", agent: true, icon: "icons/claude.svg", tint: true }, program_background: "#ffffff", zoomed: true },
      { tab: "b", terminal: "tb", title: "whatever", program: { name: "Shell", key: "shell", agent: false, icon: "icons/shell.png", tint: false } },
      { tab: "c", terminal: "tc", title: "", program: null },
    ],
  });
  const { view, cx } = init();
  const root = render(view, cx);
  assert.equal(prop(root, "id"), "sheet-tab-row");
  const a = byId(root, "tab-a"), b = byId(root, "tab-b"), c = byId(root, "tab-c");
  assert.ok(a && b && c);
  assert.ok(hasText(a, "Live title"));
  assert.ok(hasText(b, "Named"));
  assert.ok(hasText(c, "Idle"));
  assert.equal(prop(a, "bg"), "#ffffff");
  assert.equal(prop(a, "text_color"), "#000000");
  assert.ok(svgSources(a).includes("icons/claude.svg"));
  assert.ok(svgSources(b).includes("icons/shell.png"));
  assert.ok(svgSources(a).includes("mods/pane/unzoom.svg"));
  assert.ok(svgSources(a).includes("mods/workspace-chrome/spinner.svg"));
  assert.ok([...elements(c)].some((el) => prop(el, "bg") === THEME.done));
  assert.ok([...elements(b)].some((el) => prop(el, "bg") === THEME.blocked));
  const close = byId(a, "close-a");
  assert.ok(close);
  assert.equal(prop(close, "text_color"), "#383838");
  assert.equal(byId(b, "close-b"), undefined);
  assert.ok(byId(root, "tab-slot-a"));
  assert.ok(calls(root, "on_size_change").length > 0);

  mouseHandler(a, "left")({ click_count: 1 }, cx);
  assert.equal(cx.stopped, 1);
  assert.equal(view.pressed, "a");
  assert.deepEqual(globalThis.herdr.ran, []);
  mouseHandler(a, "left")({ click_count: 2 }, cx);
  assert.deepEqual(globalThis.herdr.ran, [["tab.rename", { id: "a" }]]);
  globalThis.herdr.ran = [];

  mouseHandler(a, "left")({ click_count: 1 }, cx);
  mouseUpHandler(b)();
  assert.equal(view.pressed, null);
  assert.deepEqual(globalThis.herdr.ran, [["tab.move", { id: "a", index: 2 }]]);
  globalThis.herdr.ran = [];
  mouseUpHandler(b)();
  assert.deepEqual(globalThis.herdr.ran, [["tab.select", { id: "b" }]]);
  globalThis.herdr.ran = [];

  mouseHandler(b, "right")({}, cx);
  assert.deepEqual(globalThis.herdr.opened.at(-1), {
    mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: "b", space: "s1" } },
  });

  mouseHandler(close, "left")({}, cx);
  prop(close, "on_click")({}, cx);
  assert.deepEqual(globalThis.herdr.ran, [["tab.close", { id: "a" }]]);
  globalThis.herdr.ran = [];
  prop(byId(root, "tab-new"), "on_click")({}, cx);
  assert.deepEqual(globalThis.herdr.opened.at(-1), { mod: "new-menu", kind: "popup", width: 250, height: 512 });
});

test("panel buttons follow the layout, save choices and hide on narrow strips", () => {
  const tabs = [tab("a", { active: true, status: "working" })];
  const panes = [{ tab: "a", terminal: "ta", title: "t", program: { name: "Shell", key: "shell", agent: false } }];
  resetHerdr({
    spaces: [space("s1", tabs)],
    panes,
    shared: {},
    layout: rootLayout(
      node("sidebar", { hidden: false, size: { px: 268 } }),
      node("sheet-left-margin", { hidden: true }),
      node("panel", { hidden: true }),
      node("panel-body", { active: "files" }),
    ),
  });
  const { view, cx } = init();
  let root = render(view, cx);
  let files = byId(root, "panel-files");
  const changes = byId(root, "panel-changes");
  assert.ok(files && changes);
  assert.ok(hasText(files, "Files"));
  assert.ok(svgSources(files).includes("mods/files/file.svg"));
  assert.ok(hasText(changes, "Changes"));
  assert.ok(svgSources(changes).includes("mods/changes/changes.svg"));
  prop(files, "on_click")({}, cx);
  assert.deepEqual(globalThis.herdr.ran, [
    ["layout.select", { stack: "panel-body", child: "files" }],
    ["layout.show", { id: "panel" }],
  ]);
  assert.deepEqual(JSON.parse(localStorage.getItem("panels")), { s1: "files" });
  assert.deepEqual(view.pending, { want: "files" });

  globalThis.herdr.layout = rootLayout(
    node("sidebar", { hidden: false, size: { px: 268 } }),
    node("sheet-left-margin", { hidden: true }),
    node("panel", { hidden: false }),
    node("panel-body", { active: "files" }),
  );
  globalThis.herdr.ran = [];
  view.pending = null;
  root = render(view, cx);
  files = byId(root, "panel-files");
  assert.ok(files);
  prop(files, "on_click")({}, cx);
  assert.deepEqual(globalThis.herdr.ran, [["layout.hide", { id: "panel" }]]);
  assert.deepEqual(JSON.parse(localStorage.getItem("panels")), { s1: null });

  globalThis.herdr.shared["workspace.panels"] = ["files"];
  root = render(view, cx);
  assert.ok(byId(root, "panel-files"));
  assert.equal(byId(root, "panel-changes"), undefined);

  prop(root, "on_size_change")({ width: 250 }, cx);
  assert.equal(view.rowWidth, 250);
  globalThis.herdr.shared["workspace.panels"] = ["files", "changes"];
  root = render(view, cx);
  files = byId(root, "panel-files");
  assert.ok(files);
  assert.equal(hasText(files, "Files"), false, "icon-only panel buttons show a tooltip");
  assert.equal(prop(files, "tooltip"), "Files");
  assert.equal(prop(byId(root, "tab-a"), "px"), 4);
  assert.equal(byId(root, "close-a"), undefined, "the active tab squeezes on a narrow strip");
  assert.ok(svgSources(byId(root, "tab-a")).includes("mods/workspace-chrome/spinner.svg") === false);
  assert.ok(byId(root, "tab-new"));

  prop(root, "on_size_change")({ width: 100 }, cx);
  root = render(view, cx);
  assert.equal(prop(root, "pl"), 4);
  assert.equal(prop(root, "pr"), 4);
  assert.equal(byId(root, "panel-files"), undefined);
  assert.equal(byId(root, "panel-changes"), undefined);
});

test("the restore button and left margin stay opposite the sidebar", () => {
  const tabs = [tab("a", { active: true })];
  resetHerdr({
    spaces: [space("s1", tabs)],
    panes: [{ tab: "a", terminal: "ta", title: "t", program: null }],
    window: { platform: "linux", buttons: false },
    layout: rootLayout(
      node("sidebar", { hidden: true, size: { px: 44 } }),
      node("sheet-left-margin", { hidden: true }),
      node("panel", { hidden: true }),
      node("panel-body", { active: null }),
    ),
  });
  const { view, cx } = init();
  const root = render(view, cx);
  assert.deepEqual(globalThis.herdr.ran.at(-1), ["layout.show", { id: "sheet-left-margin" }]);
  const restore = byId(root, "restore-sidebar");
  assert.ok(restore);
  assert.ok(svgSources(restore).includes("mods/workspace-chrome/sidebar.svg"));
  globalThis.herdr.ran = [];
  prop(restore, "on_click")();
  assert.deepEqual(globalThis.herdr.ran, [
    ["layout.resize", { id: "sidebar", px: 268 }],
    ["layout.show", { id: "sidebar" }],
    ["layout.hide", { id: "sheet-left-margin" }],
  ]);

  resetHerdr({
    spaces: [space("s1", tabs)],
    panes: [{ tab: "a", terminal: "ta", title: "t", program: null }],
    window: { platform: "linux", buttons: false },
    layout: rootLayout(
      node("sidebar", { hidden: false, size: { px: 268 } }),
      node("sheet-left-margin", { hidden: false }),
      node("panel", { hidden: true }),
      node("panel-body", { active: null }),
    ),
  });
  const second = init();
  const secondRoot = render(second.view, second.cx);
  assert.deepEqual(globalThis.herdr.ran.at(-1), ["layout.hide", { id: "sheet-left-margin" }]);
  assert.equal(byId(secondRoot, "restore-sidebar"), undefined);
});

test("window caption buttons run window actions and adapt to Windows and macOS", () => {
  defaultRoom({
    window: { platform: "windows", buttons: true, maximized: false },
    layout: rootLayout(node("sidebar", { hidden: false, size: { px: 268 } }), node("sheet-left-margin", { hidden: true })),
  });
  const { view, cx } = init();
  let root = render(view, cx);
  const minimize = byId(root, "minimize"), close = byId(root, "close-window");
  let maximize = byId(root, "maximize");
  assert.ok(minimize && maximize && close);
  assert.equal(prop(maximize, "tooltip"), "Maximize");
  assert.ok(svgSources(minimize).includes("mods/tabs/win-min.svg"));
  assert.ok(svgSources(maximize).includes("mods/tabs/win-max.svg"));
  assert.ok(svgSources(close).includes("mods/tabs/win-close.svg"));
  assert.equal(prop(minimize, "rounded"), 6);
  assert.equal(prop(minimize, "size"), 28);
  prop(minimize, "on_click")({}, cx);
  prop(maximize, "on_click")({}, cx);
  prop(close, "on_click")({}, cx);
  assert.deepEqual(globalThis.herdr.ran, [
    ["window.minimize"], ["window.maximize"], ["window.close"],
  ]);

  globalThis.herdr.ran = [];
  globalThis.herdr.window.maximized = true;
  root = render(view, cx);
  maximize = byId(root, "maximize");
  assert.equal(prop(maximize, "tooltip"), "Restore");
  assert.ok(svgSources(maximize).includes("mods/tabs/win-restore.svg"));
  prop(maximize, "on_click")({}, cx);
  assert.deepEqual(globalThis.herdr.ran, [["window.maximize"]]);

  resetHerdr({
    spaces: [space("s1", [tab("a", { active: true })])],
    panes: [{ tab: "a", terminal: "ta", title: "t", program: null }],
    window: { platform: "macos", titlebar: "none", fullscreen: false, buttons: true, maximized: false },
    settings: { zoom: 1 },
    layout: {
      id: "root", traffic_lights: [10], children: [
        node("sidebar", { hidden: true, size: { px: 44 } }),
        node("sheet-left-margin", { hidden: true }),
        node("panel", { hidden: true }),
        node("panel-body", { active: null }),
      ],
    },
  });
  const mac = init();
  const macRoot = render(mac.view, mac.cx);
  assert.equal(prop(macRoot, "pl"), 74, "lights leave room for the window buttons when the sidebar is gone");
  const macMinimize = byId(macRoot, "minimize");
  assert.equal(prop(macMinimize, "rounded"), 11);
  assert.equal(prop(macMinimize, "size"), 22);
  assert.ok(svgSources(macMinimize).includes("mods/tabs/win-min.svg"));
});

test("hidden tabs show more buttons, paint edge fades, and open the hidden-tabs popup", () => {
  defaultRoom({
    spaces: [space("s1", [
      tab("a", { active: true }),
      tab("b"),
      tab("c"),
    ])],
    panes: [],
  });
  const { view, cx } = init();
  view.edges = { left: ["a"], right: ["b", "c"] };
  const root = render(view, cx);
  const moreLeft = byId(root, "more-left"), moreRight = byId(root, "more-right");
  assert.ok(moreLeft && moreRight);
  assert.ok(hasText(moreLeft, "‹ 1"));
  assert.ok(hasText(moreRight, "2 ›"));
  assert.equal(prop(moreRight, "tooltip"), "2 more");
  assert.equal(prop(moreRight, "accessibility_label"), "2 more tabs");
  prop(moreLeft, "on_click")();
  assert.deepEqual(globalThis.herdr.opened.at(-1), {
    mod: "sheet-tabs", kind: "popup", width: 220, height: 41, props: { hidden: ["a"] },
  });
  prop(moreRight, "on_click")();
  assert.deepEqual(globalThis.herdr.opened.at(-1), {
    mod: "sheet-tabs", kind: "popup", width: 220, height: 72, props: { hidden: ["b", "c"] },
  });
  assert.equal(painted.length, 2);
  assert.deepEqual(painted.map((p) => p.background.gradient), [
    [270, "#2c384200", "#2c3842"], [90, "#2c384200", "#2c3842"],
  ]);
  assert.deepEqual(painted[0].rect.ops.map((op) => op[0]), ["move_to", "line_to", "line_to", "line_to", "close"]);
});

test("hidden() reports tabs off each side, and measure only notifies when edges change", () => {
  const { view, cx } = init();
  view.shown = [{ id: "a" }, { id: "b" }, { id: "c" }];
  view.widths = new Map([["a", 50], ["b", 60], ["c", 70]]);
  view.scroll.x = 60;
  view.scroll.width = 80;
  assert.deepEqual(view.hidden(), { left: ["b", "a"], right: ["c"] });
  view.scroll.width = 0;
  assert.deepEqual(view.hidden(), { left: [], right: [] });
  view.scroll.width = 80;
  view.widths.delete("b");
  view.edges = { left: ["x"], right: ["y"] };
  assert.deepEqual(view.hidden(), { left: ["x"], right: ["y"] });

  view.widths.set("b", 60);
  view.scroll.x = 0;
  view.scroll.width = 50;
  view.edges = { left: [], right: ["b", "c"] };
  view.measure(cx);
  const after = cx.timers.filter((timer) => timer.kind === "after" && timer.ms === 30);
  assert.equal(after.length, 1);
  view.measuring = after[0];
  view.measure(cx);
  assert.equal(cx.timers.filter((timer) => timer.kind === "after" && timer.ms === 30).length, 1, "one measurement at a time");
  view.measuring = after[0];
  after[0].fn(cx);
  assert.equal(view.measuring, null);
  assert.equal(cx.notified, 0);
  view.scroll.width = 10;
  view.measure(cx);
  const second = cx.timers.filter((timer) => timer.kind === "after" && timer.ms === 30).at(-1);
  second.fn(cx);
  assert.deepEqual(view.edges, { left: [], right: ["a", "b", "c"] });
  assert.equal(cx.notified, 1);
});
