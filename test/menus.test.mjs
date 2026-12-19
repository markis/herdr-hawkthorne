import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { SidebarMenu, formatShortcut, icon } from "../mods/hawkthorne-agents/menus.js";
import { PALETTE } from "../mods/hawkthorne-agents/spaces.js";
import { makeCx, settle, resetHerdr, THEME, byId, elements, hasText, prop, calls } from "./helpers.mjs";

const svgSources = (el) => [...elements(el)].filter((node) => prop(node, "src")).map((node) => prop(node, "src"));

beforeEach(() => resetHerdr());

test("formatShortcut renders modifiers, special keys and multiple strokes for mac and PC", () => {
  assert.equal(formatShortcut(undefined, false), "");
  assert.equal(formatShortcut("   ", true), "");
  assert.equal(formatShortcut("ctrl-shift-a", false), "Ctrl ⇧ A");
  assert.equal(formatShortcut("ctrl-shift-A", true), "⌃⇧A");
  assert.equal(formatShortcut("cmd-alt-x", true), "⌥⌘X");
  assert.equal(formatShortcut("cmd-alt-x", false), "Alt Super X");
  assert.equal(formatShortcut("secondary-x", true), "⌘X");
  assert.equal(formatShortcut("secondary-x", false), "Ctrl X");
  assert.equal(formatShortcut("win-f2 super-f3 fn-escape", false), "Super F2, Super F3, Fn Esc");
  assert.equal(formatShortcut("ctrl-pageup alt-pagedown PageUp", true), "⌃Page Up, ⌥Page Down, Page Up");
  assert.equal(formatShortcut("ctrl-escape", false), "Ctrl Esc");
  assert.equal(formatShortcut("ctrl-/", false), "Ctrl /");
  assert.equal(formatShortcut("ctrl--", false), "Ctrl -");
  assert.equal(formatShortcut("A", false), "⇧ A");
  assert.equal(formatShortcut("shift-ctrl", false), "Ctrl ⇧");
  assert.equal(formatShortcut("shift-ctrl", true), "⌃⇧");
  assert.equal(formatShortcut("ctrl-bogus-x", false), "ctrl-bogus-x");
  assert.equal(formatShortcut("cmd-ctrl-A", true), "⌃⇧⌘A");
  assert.equal(formatShortcut("cmd-ctrl-A", false), "Ctrl ⇧ Super A");
  assert.equal(formatShortcut("ctrl-alt-shift-enter", false), "Ctrl Alt ⇧ Enter");
});

test("icon builds a chrome svg at the requested size", () => {
  const el = icon("sidebar", 14);
  assert.equal(prop(el, "src"), "mods/workspace-chrome/sidebar.svg");
  assert.ok(calls(el, "flex_none").length === 1);
  assert.equal(prop(el, "size"), 14);
});

test("a machine menu loads core machines in the background", async () => {
  resetHerdr({
    hc: async (args) => {
      assert.deepEqual(args, ["machine", "ls", "--json"]);
      return { code: 0, stdout: JSON.stringify({ machines: [{ name: "core", state: "connected" }] }) };
    },
  });
  const cx = makeCx();
  const menu = new SidebarMenu({ menu: "machines" }, cx);
  assert.equal(cx.focus.count, 1);
  assert.equal(menu.at, 0);
  assert.equal(menu.colors, false);
  assert.ok(menu.scroll);
  assert.equal(cx.tasks.length, 1);
  await settle(cx);
  assert.deepEqual(menu.coreMachines, [{ name: "core", state: "connected" }]);
  assert.ok(cx.notified > 0);

  resetHerdr({ hc: async () => { throw new Error("offline"); } });
  const failing = makeCx();
  const failed = new SidebarMenu({ menu: "machines" }, failing);
  await settle(failing);
  assert.equal(failed.coreMachines, undefined);
});

test("a space menu finds whether its repo is the main checkout or a linked worktree", async () => {
  const setup = async (top, common) => {
    resetHerdr({
      spaces: [{ id: "s1", machine: null, folder: "/repo", tabs: [{ id: "t" }] }],
      panes: [{ tab: "t", cwd: "/repo/wt" }],
      exec: async (_cmd, _args, options) => {
        assert.equal(options.cwd, "/repo/wt");
        if (_args.includes("--show-toplevel")) return { code: 0, stdout: `${top}\n` };
        if (_args.includes("--git-common-dir")) return { code: 0, stdout: `${common}\n` };
        throw new Error("unexpected git command");
      },
    });
    const cx = makeCx();
    const menu = new SidebarMenu({ menu: "space", space: "s1" }, cx);
    await settle(cx);
    return { menu, cx };
  };
  const main = await setup("/repo", "/repo/.git");
  assert.equal(main.menu.git, "main");
  assert.equal(main.menu.scroll, undefined);
  assert.ok(main.cx.notified > 0);

  resetHerdr({
    spaces: [{ id: "s1", machine: null, folder: "/repo", tabs: [{ id: "t" }] }],
    panes: [{ tab: "t", cwd: "/repo/wt" }],
    exec: async (_cmd, args) => {
      if (args.includes("--show-toplevel")) return { code: 0, stdout: "/repo/wt\n" };
      return { code: 0, stdout: "/repo/.git\n" };
    },
  });
  const linkedCx = makeCx();
  const linked = new SidebarMenu({ menu: "space", space: "s1" }, linkedCx);
  await settle(linkedCx);
  assert.equal(linked.git, "linked");

  resetHerdr({
    spaces: [{ id: "s1", machine: null, folder: "/repo", tabs: [{ id: "t" }] }],
    panes: [{ tab: "t", cwd: "/repo/wt" }],
    exec: async () => ({ code: 1, stdout: "", stderr: "not a repo" }),
  });
  const failedCx = makeCx();
  const failed = new SidebarMenu({ menu: "space", space: "s1" }, failedCx);
  await settle(failedCx);
  assert.equal(failed.git, undefined);

  resetHerdr({ spaces: [{ id: "s1", folder: null, tabs: [] }] });
  const emptyCx = makeCx();
  const empty = new SidebarMenu({ menu: "space", space: "s1" }, emptyCx);
  assert.equal(empty.git, undefined);
  assert.equal(emptyCx.tasks.length, 0);
});

test("the machines menu lists local, space, core and unknown machines", async () => {
  resetHerdr({
    props: { overlay: "ovl" },
    spaces: [
      { id: "local", machine: null, active: true },
      { id: "r1", machine: "m1", active: false },
      { id: "r1b", machine: "m1", active: false },
      { id: "r2", machine: "m2", active: false },
    ],
    machines: [{ name: "m4" }, { name: "" }, { name: "m1" }],
    hc: async () => ({ code: 0, stdout: JSON.stringify({ machines: [{ name: "m3" }] }) }),
  });
  const cx = makeCx();
  const menu = new SidebarMenu({ menu: "machines" }, cx);
  await settle(cx);
  const items = menu.machines();
  assert.deepEqual(items.map((item) => item.label), ["This computer", "m1", "m2", "m3", "m4", "Add machine", "Manage machines"]);
  assert.deepEqual(items.map((item) => item.icon), ["monitor", "server", "server", "server", "server", "plus", "settings"]);
  assert.deepEqual(items.map((item) => item.checked), [true, false, false, false, false, undefined, undefined]);

  items[0].action();
  assert.deepEqual(globalThis.herdr.closed, ["ovl"]);
  assert.deepEqual(globalThis.herdr.ran, [["space.select", { id: "local" }]]);

  globalThis.herdr.closed = [];
  globalThis.herdr.ran = [];
  items[4].action();
  assert.deepEqual(globalThis.herdr.closed, ["ovl"]);
  assert.deepEqual(globalThis.herdr.ran, [["space.new", { machine: "m4" }]]);

  globalThis.herdr.closed = [];
  globalThis.herdr.ran = [];
  items[5].action();
  assert.deepEqual(globalThis.herdr.closed, ["ovl"]);
  assert.deepEqual(globalThis.herdr.ran, [["mod.open", { name: "machine-add" }]]);

  globalThis.herdr.closed = [];
  globalThis.herdr.ran = [];
  items[6].action();
  assert.deepEqual(globalThis.herdr.closed, ["ovl"]);
  assert.deepEqual(globalThis.herdr.ran, [["app.settings", { section: "machines" }]]);
});

test("the machines menu uses the active space's machine and prefers an active space for its machine", async () => {
  resetHerdr({
    props: { overlay: "ovl" },
    spaces: [
      { id: "l", machine: null, active: false },
      { id: "r1", machine: "m1", active: false },
      { id: "r1b", machine: "m1", active: true },
    ],
    machines: [],
    hc: async () => ({ code: 0, stdout: JSON.stringify({ machines: [] }) }),
  });
  const cx = makeCx();
  const menu = new SidebarMenu({ menu: "machines" }, cx);
  await settle(cx);
  const items = menu.machines();
  assert.deepEqual(items.map((item) => item.label), ["This computer", "m1", "Add machine", "Manage machines"]);
  assert.deepEqual(items.map((item) => item.checked), [false, true, undefined, undefined]);
  items[1].action();
  assert.deepEqual(globalThis.herdr.ran, [["space.select", { id: "r1b" }]]);
  items[0].action();
  assert.deepEqual(globalThis.herdr.ran.at(-1), ["space.select", { id: "l" }]);

  resetHerdr({
    props: { overlay: "ovl" },
    spaces: [{ id: "r1", machine: "m1", active: true }],
    machines: [],
    hc: async () => ({ code: 0, stdout: JSON.stringify({ machines: [] }) }),
  });
  const noLocalCx = makeCx();
  const noLocal = new SidebarMenu({ menu: "machines" }, noLocalCx);
  await settle(noLocalCx);
  const noLocalItems = noLocal.machines();
  assert.deepEqual(noLocalItems.map((item) => item.label), ["This computer", "m1", "Add machine", "Manage machines"]);
  noLocalItems[0].action();
  assert.deepEqual(globalThis.herdr.ran.at(-1), ["space.new", { machine: "" }]);
});

test("space menu items carry shortcut hints, git worktrees and actions", async () => {
  resetHerdr({
    props: { overlay: "ovl" },
    spaces: [{ id: "s1", machine: null, folder: "/repo", tabs: [{ id: "t" }] }],
    panes: [],
    window: { platform: "macos" },
    keys: [
      { section: "global", action: "space.rename", keys: "ctrl-shift-r" },
      { section: "global", action: "space.rename:s1", keys: "F2" },
      { section: "global", action: "space.close:s1", keys: "cmd-w" },
      { section: "editor", action: "space.close", keys: "ctrl-q" },
    ],
    exec: async (_cmd, args) => {
      if (args.includes("--show-toplevel")) return { code: 0, stdout: "/repo\n" };
      return { code: 0, stdout: "/repo/.git\n" };
    },
  });
  const cx = makeCx();
  const menu = new SidebarMenu({ menu: "space", space: "s1" }, cx);
  await settle(cx);
  assert.equal(menu.git, "main");
  let items = menu.spaceItems();
  assert.deepEqual(items.map((item) => item.label), ["Rename", "New worktree", "Open worktree", "Color", "Close"]);
  assert.deepEqual(items.map((item) => item.icon), ["square-pen", "git-branch", "git-branch", "circle-check", "x"]);
  assert.equal(items[0].hint, "⌃⇧R");
  assert.equal(items[4].hint, "⌘W");
  assert.equal(items[4].separated, true);

  items[0].action();
  assert.deepEqual(globalThis.herdr.closed, ["ovl"]);
  assert.deepEqual(globalThis.herdr.ran, [["space.rename", { id: "s1" }]]);

  globalThis.herdr.closed = [];
  items[1].action();
  assert.deepEqual(globalThis.herdr.closed, ["ovl"]);
  assert.deepEqual(globalThis.herdr.opened, [
    { mod: "worktree", kind: "dialog", width: 440, height: 260, props: { space: "s1", action: "new" } },
  ]);

  globalThis.herdr.opened = [];
  items[2].action();
  assert.deepEqual(globalThis.herdr.opened, [
    { mod: "worktree", kind: "dialog", width: 560, height: 480, props: { space: "s1", action: "open" } },
  ]);

  items[3].action();
  assert.equal(menu.colors, true);
  assert.equal(menu.colorAt, -1);
  items[3].action();
  assert.equal(menu.colors, false);

  globalThis.herdr.ran = [];
  items[4].action();
  assert.deepEqual(globalThis.herdr.ran, [["space.close", { id: "s1" }]]);

  menu.git = "linked";
  items = menu.spaceItems();
  assert.deepEqual(items.map((item) => item.label), ["Rename", "New worktree", "Open worktree", "Remove worktree", "Color", "Close"]);
  globalThis.herdr.opened = [];
  items[3].action();
  assert.deepEqual(globalThis.herdr.opened, [
    { mod: "worktree", kind: "dialog", width: 440, height: 260, props: { space: "s1", action: "remove" } },
  ]);

  menu.git = undefined;
  assert.deepEqual(menu.spaceItems().map((item) => item.label), ["Rename", "Color", "Close"]);
});

test("chooseColor saves a colour for an existing space and closes the overlay", async () => {
  resetHerdr({
    props: { overlay: "ovl" },
    spaces: [{ id: "s1" }, { id: "s2" }],
    shared: { "space.colors": { s2: "ansi1" } },
    hc: async () => ({ code: 0, stdout: "{}" }),
  });
  const cx = makeCx();
  const menu = new SidebarMenu({ menu: "machines" }, cx);
  await settle(cx);
  menu.options = { menu: "space", space: "s1" };
  menu.chooseColor("ansi3");
  assert.deepEqual(globalThis.herdr.shared["space.colors"], { s2: "ansi1", s1: "ansi3" });
  assert.deepEqual(globalThis.herdr.sets, ["space.colors"]);
  assert.deepEqual(globalThis.herdr.closed, ["ovl"]);

  globalThis.herdr.closed = [];
  globalThis.herdr.sets = [];
  menu.options.space = "missing";
  menu.chooseColor("ansi4");
  assert.deepEqual(globalThis.herdr.shared["space.colors"], { s2: "ansi1", s1: "ansi3" });
  assert.deepEqual(globalThis.herdr.sets, []);
  assert.deepEqual(globalThis.herdr.closed, ["ovl"]);
});

test("the rendered space menu shows hints, swatches and handles its keyboard", async () => {
  resetHerdr({
    props: { overlay: "ovl" },
    spaces: [{ id: "s1", machine: null, folder: "/repo", tabs: [{ id: "t" }] }],
    panes: [],
    window: { platform: "linux" },
    keys: [{ section: "global", action: "space.rename", keys: "ctrl-r" }, { section: "global", action: "space.close", keys: "ctrl-q" }],
    shared: {},
    exec: async (_cmd, args) => {
      if (args.includes("--show-toplevel")) return { code: 0, stdout: "/repo\n" };
      return { code: 0, stdout: "/repo/.git\n" };
    },
  });
  const cx = makeCx();
  const menu = new SidebarMenu({ menu: "space", space: "s1" }, cx);
  await settle(cx);
  let root = menu.render(THEME);
  assert.equal(prop(root, "id"), "sheet-side-menu");
  assert.ok(hasText(byId(root, "menu-item-0"), "Rename"));
  assert.ok(hasText(byId(root, "menu-item-0"), "Ctrl R"));
  assert.ok(svgSources(byId(root, "menu-item-3")).includes("mods/workspace-chrome/chevron-right.svg"));
  assert.equal(byId(root, "menu-item-5"), undefined);

  const key = prop(root, "on_key_down");
  const before = { stopped: cx.stopped, notified: cx.notified };
  key({ key: "a" }, cx);
  assert.equal(cx.stopped, before.stopped);
  assert.equal(cx.notified, before.notified);
  key({ key: "down" }, cx);
  assert.equal(menu.at, 1);
  assert.equal(cx.stopped, before.stopped + 1);
  assert.equal(cx.notified, before.notified + 1);
  key({ key: "up" }, cx);
  assert.equal(menu.at, 0);
  key({ key: "up" }, cx);
  assert.equal(menu.at, 4);

  prop(byId(root, "menu-item-3"), "on_click")({}, cx);
  assert.equal(menu.colors, true);
  assert.equal(menu.at, 3);
  root = menu.render(THEME);
  assert.ok(byId(root, "swatch-ansi6"));
  assert.equal(byId(root, "swatch-ansi6").calls.some(([name]) => name === "id"), true);
  assert.ok(svgSources(byId(root, "swatch-ansi6")).includes("mods/workspace-chrome/check.svg"));
  assert.equal(svgSources(byId(root, "swatch-ansi3")).includes("mods/workspace-chrome/check.svg"), false);
  assert.equal(prop(byId(root, "swatch-ansi3"), "tooltip"), "Yellow");
  assert.equal(PALETTE.length, 6);

  const coloredKey = prop(root, "on_key_down");
  coloredKey({ key: "right" }, cx);
  assert.equal(menu.colorAt, 0);
  coloredKey({ key: "right" }, cx);
  assert.equal(menu.colorAt, 1);
  coloredKey({ key: "left" }, cx);
  assert.equal(menu.colorAt, 0);
  coloredKey({ key: "left" }, cx);
  assert.equal(menu.colorAt, 5);
  coloredKey({ key: "down" }, cx);
  assert.equal(menu.colorAt, -1);
  assert.equal(menu.at, 4);

  coloredKey({ key: "escape" }, cx);
  assert.equal(menu.colors, false);
  assert.equal(menu.colorAt, -1);
  assert.deepEqual(globalThis.herdr.closed, []);
  coloredKey({ key: "escape" }, cx);
  assert.deepEqual(globalThis.herdr.closed, ["ovl"]);

  prop(byId(root, "swatch-ansi6"), "on_click")();
  assert.deepEqual(globalThis.herdr.shared["space.colors"], { s1: "ansi6" });
});

test("enter activates color swatches or the selected menu item", async () => {
  resetHerdr({
    props: { overlay: "ovl" },
    spaces: [{ id: "s1", machine: null, folder: "/repo", tabs: [] }],
    panes: [],
    keys: [],
    shared: {},
    exec: async (_cmd, args) => {
      if (args.includes("--show-toplevel")) return { code: 0, stdout: "/repo\n" };
      return { code: 0, stdout: "/repo/.git\n" };
    },
  });
  const cx = makeCx();
  const menu = new SidebarMenu({ menu: "space", space: "s1" }, cx);
  await settle(cx);
  menu.colors = true;
  menu.colorAt = 2;
  menu.at = 0;
  const key = prop(menu.render(THEME), "on_key_down");
  key({ key: "enter" }, cx);
  assert.deepEqual(globalThis.herdr.shared["space.colors"], { s1: PALETTE[2][0] });
  assert.deepEqual(globalThis.herdr.closed, ["ovl"]);

  globalThis.herdr.ran = [];
  globalThis.herdr.closed = [];
  menu.colors = true;
  menu.colorAt = -1;
  menu.at = 0;
  const secondKey = prop(menu.render(THEME), "on_key_down");
  secondKey({ key: "enter" }, cx);
  assert.deepEqual(globalThis.herdr.ran, [["space.rename", { id: "s1" }]]);
});

test("a long rendered menu scrolls and keyboard movement scrolls the list", async () => {
  resetHerdr({
    props: { overlay: "ovl" },
    spaces: [],
    machines: Array.from({ length: 10 }, (_, i) => ({ name: `m${i}` })),
    hc: async () => ({ code: 0, stdout: JSON.stringify({ machines: [] }) }),
  });
  const cx = makeCx();
  const menu = new SidebarMenu({ menu: "machines" }, cx);
  await settle(cx);
  const root = menu.render(THEME);
  assert.equal(prop(root, "h"), 300);
  assert.ok(hasText(byId(root, "menu-item-12"), "Manage machines"));
  const key = prop(root, "on_key_down");
  key({ key: "down" }, cx);
  assert.equal(menu.at, 1);
  assert.deepEqual(menu.scroll.moved, [1]);
  key({ key: "up" }, cx);
  assert.equal(menu.at, 0);
  key({ key: "up" }, cx);
  assert.equal(menu.at, 12);
  assert.deepEqual(menu.scroll.moved, [1, 0, 12]);
});
