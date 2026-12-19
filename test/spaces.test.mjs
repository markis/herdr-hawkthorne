import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { SpaceList, PALETTE, DEFAULT_COLOR, coreMachines, markFill, place } from "../mods/hawkthorne-agents/spaces.js";
import { makeCx, settle, resetHerdr, THEME } from "./helpers.mjs";

const space = (id, more = {}) => ({ id, name: id, machine: null, folder: `/${id}`, tabs: [{ id: `${id}-tab` }], active: false, status: "idle", ...more });
const keyOf = (machine, folder) => JSON.stringify([machine, folder]);
const gitInfo = (name, repo, more = {}) => ({ name, branch: "main", ahead: 0, behind: 0, repo, linked: false, ...more });

function listWith(cx, persist = false) {
  globalThis.herdr.checking = true;
  return new SpaceList(cx, persist);
}

beforeEach(() => resetHerdr());

test("place follows the first live folder among a space's panes, then its creation folder", () => {
  const s = { tabs: [{ id: "a" }, { id: "b" }], folder: "/made" };
  assert.equal(place(s, [
    { tab: "other", cwd: "/elsewhere" },
    { tab: "x", cwd: "/ignored" },
    { tab: "b", cwd: "/first" },
    { tab: "a", cwd: "/second" },
  ]), "/first");
  assert.equal(place(s, [{ tab: "a", cwd: null }, { tab: "other", cwd: "/elsewhere" }]), "/made");
  assert.equal(place({ folder: "/only" }, []), "/only");
});

test("coreMachines lists permanent machines and treats a failed call as unknown", async () => {
  const calls = [];
  globalThis.herdr.hc = async (args) => {
    calls.push(args);
    return { code: 0, stdout: JSON.stringify({ machines: [
      { name: "a", temporary: false }, { name: "t", temporary: true }, { name: "b" },
    ] }) };
  };
  assert.deepEqual(await coreMachines(), [{ name: "a", temporary: false }, { name: "b" }]);
  assert.deepEqual(calls, [["machine", "ls", "--json"]]);

  globalThis.herdr.hc = async () => ({ code: 1, stdout: "{}" });
  assert.equal(await coreMachines(), null);
});

test("space marks use strong colors for letters and theme or custom colors for dots", () => {
  assert.equal(markFill(THEME, "ansi3"), THEME.ansi3);
  assert.equal(markFill(THEME, "#abc123"), "#abc123");
  assert.equal(markFill(THEME, "not-a-color"), THEME[DEFAULT_COLOR]);
  globalThis.herdr.options = { space_marks: "letter" };
  assert.equal(markFill(THEME, "ansi3"), "#c8653a");
  assert.equal(markFill(THEME, undefined), "#1b8a7e");
  assert.equal(markFill(THEME, "#abcdef"), "#abcdef");
  assert.equal(markFill(THEME), "#1b8a7e");
});

test("worktrees are listed under their main checkout and moved into place once", () => {
  const cx = makeCx();
  const repo = JSON.stringify([null, "/repo"]);
  const otherRepo = JSON.stringify([null, "/other"]);
  const main = space("main", { folder: "/repo" });
  const other = space("other", { folder: "/other" });
  const wt = space("wt", { folder: "/repo-wt" });
  const wt2 = space("wt2", { folder: "/repo-wt2" });
  const sp = [main, other, wt, wt2];
  const list = listWith(cx);
  list.shown = new Set(sp.map((s) => s.id));
  list.git = {
    [keyOf(null, "/repo")]: gitInfo("repo", repo),
    [keyOf(null, "/other")]: gitInfo("other", otherRepo),
    [keyOf(null, "/repo-wt")]: gitInfo("repo", repo, { linked: true, branch: "work" }),
    [keyOf(null, "/repo-wt2")]: gitInfo("repo", repo, { linked: true, branch: "work2" }),
  };
  const out = list.ordered(sp, []);
  assert.deepEqual(out.map((r) => r.w.id), ["main", "wt", "wt2", "other"]);
  assert.deepEqual(out.map((r) => r.tree), [false, true, true, false]);
  assert.deepEqual(globalThis.herdr.ran, [
    ["space.move", { id: "wt", index: 2 }],
    ["space.move", { id: "wt2", index: 3 }],
  ]);

  globalThis.herdr.ran = [];
  const ordered = listWith(cx);
  ordered.shown = new Set(sp.map((s) => s.id));
  ordered.git = list.git;
  const already = [main, wt, wt2, other];
  assert.deepEqual(ordered.ordered(already, []).map((r) => r.w.id), ["main", "wt", "wt2", "other"]);
  assert.deepEqual(globalThis.herdr.ran, []);
  assert.equal(ordered.ordering, null);
});

test("a worktree without its main checkout in the list stays an ordinary space", () => {
  const cx = makeCx();
  const repo = JSON.stringify([null, "/repo"]);
  const wt = space("wt", { folder: "/repo-wt" });
  const other = space("other", { folder: "/other" });
  const sp = [wt, other];
  const list = listWith(cx);
  list.shown = new Set(sp.map((s) => s.id));
  list.git = {
    [keyOf(null, "/repo-wt")]: gitInfo("repo", repo, { linked: true }),
    [keyOf(null, "/other")]: gitInfo("other", JSON.stringify([null, "/other"])),
  };
  const out = list.ordered(sp, []);
  assert.deepEqual(out.map((r) => r.w.id), ["wt", "other"]);
  assert.deepEqual(out.map((r) => r.tree), [false, false]);
  assert.deepEqual(globalThis.herdr.ran, []);
});

test("a newly born space waits briefly for git before it appears", () => {
  const cx = makeCx();
  const young = space("young", { folder: "/young" });
  const list = listWith(cx);
  list.shown = new Set();
  list.born = { young: Date.now() };
  assert.deepEqual(list.ordered([young], []), []);
  list.born.young = Date.now() - 1600;
  assert.deepEqual(list.ordered([young], []).map((r) => r.w.id), ["young"]);
});

test("sameRepo finds the other places sharing a checkout", () => {
  const list = listWith(makeCx());
  list.git = {
    a: { repo: "R" }, b: { repo: "R" }, c: { repo: "X" }, d: null,
  };
  assert.deepEqual(list.sameRepo("a", new Set(["a", "b", "c", "d"])), ["a", "b"]);
  assert.deepEqual(list.sameRepo("d", new Set(["a", "d"])), ["d"]);
  assert.deepEqual(list.sameRepo("missing", new Set(["a"])), ["missing"]);
});

test("due drops places that disappeared and cancels their folder watches", () => {
  const cx = makeCx();
  const list = listWith(cx);
  const sp = [space("s1", { folder: "/repo" })];
  const key = keyOf(null, "/repo");
  const activeRepo = JSON.stringify([null, "/repo/.git"]);
  list.git = {
    [key]: gitInfo("repo", activeRepo),
    [keyOf(null, "/gone")]: gitInfo("gone", JSON.stringify([null, "/gone/.git"])),
  };
  const cancelled = [];
  list.watching.set("/repo/.git", { cancel() {} });
  list.watching.set("/gone/.git", { cancel() { cancelled.push("gone"); } });
  list.at = { s1: key };
  const due = list.due(1000, sp, [{ tab: "s1-tab", cwd: "/repo" }], []);
  assert.deepEqual(due, new Set());
  assert.equal(list.git[keyOf(null, "/gone")], undefined);
  assert.deepEqual(cancelled, ["gone"]);
  assert.equal(list.watching.has("/gone/.git"), false);
  assert.equal(list.watching.has("/repo/.git"), true);
});

test("due notices a space moving, a turn ending, a machine returning, and the fallback clock", () => {
  const cx = makeCx();
  const list = listWith(cx);
  const sp = [space("s1", { folder: "/repo" }), space("s2", { folder: "/repo2" })];
  const repo = JSON.stringify([null, "/common/.git"]);
  const k1 = keyOf(null, "/repo"), k2 = keyOf(null, "/repo2");
  list.git = { [k1]: gitInfo("common", repo), [k2]: gitInfo("common", repo) };
  list.at = { s1: keyOf(null, "/old"), s2: k2 };
  list.busy = { p1: true };
  list.watching.set("/common/.git", { cancel() {} });
  const ps = [
    { tab: "s1-tab", cwd: "/repo", terminal: "t1", pane: "p1", status: "idle", program: { shell: true } },
  ];
  globalThis.herdr.window = { visible: true, active: false };
  const due = list.due(1000, sp, ps, []);
  assert.deepEqual(due, new Set([k1, k2]));
  assert.deepEqual(list.busy, { p1: false });

  const movedOnly = listWith(cx);
  movedOnly.git = { [k1]: gitInfo("common", repo) };
  movedOnly.at = { s1: "old" };
  assert.deepEqual(movedOnly.due(1000, [sp[0]], [], []), new Set([k1]));

  const returned = listWith(cx);
  returned.git = { [k1]: gitInfo("common", repo) };
  returned.ready = { m1: false };
  returned.at = { s1: k1 };
  const remoteSpace = space("s1", { folder: "/repo", machine: "m1" });
  const remoteKey = keyOf("m1", "/repo");
  returned.git = { [remoteKey]: gitInfo("common", repo) };
  returned.at = { s1: remoteKey };
  assert.deepEqual(returned.due(1000, [remoteSpace], [], [{ name: "m1", layout: "ready" }]), new Set([remoteKey]));

  const fallback = listWith(cx);
  fallback.git = { [remoteKey]: gitInfo("common", repo) };
  fallback.checked = { [remoteKey]: 0 };
  fallback.ready = { m1: true };
  fallback.folded = new Set();
  globalThis.herdr.window = { visible: true, active: true };
  const ms = [{ name: "m1", layout: "ready" }];
  assert.equal(fallback.due(60000, [remoteSpace], [], ms).has(remoteKey), false);
  assert.equal(fallback.due(60001, [remoteSpace], [], ms).has(remoteKey), true);
  fallback.folded.add("m1");
  assert.equal(fallback.due(120000, [remoteSpace], [], ms).has(remoteKey), false);
  globalThis.herdr.window.active = false;
  assert.equal(fallback.due(120000, [remoteSpace], [], ms).has(remoteKey), false);
});

test("check records branch, ahead/behind, linked worktrees and watches local repos", async () => {
  const cx = makeCx();
  const list = listWith(cx);
  let answer = (args) => {
    if (args.includes("--show-toplevel")) return { code: 0, stdout: "/repo/wt\n" };
    if (args.includes("--git-common-dir")) return { code: 0, stdout: "/repo/.git\n" };
    if (args.includes("symbolic-ref")) return { code: 0, stdout: "refs/heads/feature\n" };
    if (args.includes("rev-list")) return { code: 0, stdout: "2\t1\n" };
  };
  globalThis.herdr.exec = async (_cmd, args) => answer(args);
  const localKey = keyOf(null, "/repo/wt");
  await list.check(localKey, cx);
  assert.deepEqual(list.git[localKey], {
    name: "repo", branch: "feature", ahead: 2, behind: 1,
    repo: JSON.stringify([null, "/repo/.git"]), linked: true,
  });
  assert.equal(list.unsure.has(localKey), false);
  assert.deepEqual(globalThis.herdr.watched, [["/repo/.git"]]);
  assert.equal(list.watching.has("/repo/.git"), true);

  answer = (args) => {
    if (args.includes("--show-toplevel")) return { code: 0, stdout: "/src/proj\n" };
    if (args.includes("--git-common-dir")) return { code: 0, stdout: "/src/proj/.git\n" };
    if (args.includes("symbolic-ref")) return { code: 1, stdout: "" };
    if (args.includes("rev-list")) return { code: 1, stdout: "" };
  };
  const remoteKey = keyOf("m1", "/src/proj");
  await list.check(remoteKey, cx);
  assert.equal(list.git[remoteKey].name, "proj");
  assert.equal(list.git[remoteKey].branch, "(detached)");
  assert.equal(list.git[remoteKey].ahead, 0);
  assert.equal(list.git[remoteKey].behind, 0);
  assert.equal(list.git[remoteKey].linked, false);

  answer = (args) => {
    if (args.includes("--show-toplevel")) return { code: 0, stdout: "/bare\n" };
    if (args.includes("--git-common-dir")) return { code: 0, stdout: "/bare/.bare\n" };
    if (args.includes("symbolic-ref")) return { code: 0, stdout: "refs/heads/main\n" };
    if (args.includes("rev-list")) return { code: 0, stdout: "0\t0\n" };
  };
  const bareKey = keyOf("m1", "/bare");
  await list.check(bareKey, cx);
  assert.equal(list.git[bareKey].name, "bare");
});

test("check distinguishes no repository from a machine it couldn't ask", async () => {
  const cx = makeCx();
  const list = listWith(cx);
  let reply = () => ({ code: 1, stderr: "fatal: not a git repository (or any of the parent directories)", stdout: "" });
  globalThis.herdr.exec = async (_cmd, args) => {
    if (args.includes("--show-toplevel")) return reply();
    return { code: 1, stderr: reply().stderr, stdout: "" };
  };
  const noRepo = keyOf("m1", "/plain");
  await list.check(noRepo, cx);
  assert.equal(list.git[noRepo], null);
  assert.equal(list.unsure.has(noRepo), false);

  reply = () => ({ code: 1, stderr: "permission denied" });
  const odd = keyOf("m1", "/odd");
  await list.check(odd, cx);
  assert.equal(list.git[odd], null);
  assert.equal(list.unsure.has(odd), true);

  globalThis.herdr.exec = async () => { throw new Error("offline"); };
  list.git[odd] = { name: "kept" };
  await list.check(odd, cx);
  assert.deepEqual(list.git[odd], { name: "kept" });
  assert.equal(list.unsure.has(odd), true);
});

test("rebuilt detects only the rebuilt-core reason", () => {
  const list = listWith(makeCx());
  assert.equal(list.rebuilt({ state: "unreachable", why: 'a different core answers there ("abc")' }), true);
  assert.equal(list.rebuilt({ state: "unreachable", why: "timeout" }), false);
  assert.equal(list.rebuilt({ state: "connected", why: 'a different core answers there ("abc")' }), false);
  assert.equal(list.rebuilt(null), false);
});

test("reconnect removes, re-adds, unfolds and refreshes a machine", async () => {
  const cx = makeCx();
  const list = listWith(cx, true);
  list.reconnecting = {};
  list.folded = new Set(["m1"]);
  const calls = [];
  globalThis.herdr.hc = async (args) => {
    calls.push(args);
    if (args[0] === "machine" && args[1] === "ls") {
      return { code: 0, stdout: JSON.stringify({ machines: [{ name: "m2", state: "connected" }] }) };
    }
    return { code: 0, stdout: "{}" };
  };
  list.reconnect({ name: "m1", via: true, target: "host", session: "work", temporary: true }, cx);
  await settle(cx);
  assert.deepEqual(calls, [
    ["machine", "rm", "m1", "--json"],
    ["machine", "add", "--via", "host", "--name", "m1", "--session", "work", "--temp", "--json"],
    ["machine", "ls", "--json"],
  ]);
  assert.equal(list.reconnecting.m1, undefined);
  assert.deepEqual(list.folded, new Set());
  assert.equal(JSON.parse(localStorage.getItem("machines.folded")).includes("m1"), false);
  assert.equal(JSON.parse(localStorage.getItem("machines.reconnecting")).m1, undefined);
  assert.deepEqual(list.machines, [{ name: "m2", state: "connected" }]);
  assert.equal(list.machinesLoaded, true);
  assert.ok(cx.notified > 0);
});

test("reconnect stops while busy and records an error when the core refuses", async () => {
  const cx = makeCx();
  const list = listWith(cx, true);
  list.reconnecting = { m1: { machine: { name: "m1" }, busy: true, removed: false } };
  globalThis.herdr.hc = async () => assert.fail("should not run while busy");
  list.reconnect({ name: "m1", target: "host" }, cx);
  assert.equal(cx.tasks.length, 0);

  const errorCx = makeCx();
  const failing = listWith(errorCx, true);
  failing.reconnecting = {};
  globalThis.herdr.hc = async (args) => {
    if (args[1] === "rm") return { code: 1, stdout: JSON.stringify({ error: { message: "refused" } }) };
    return { code: 0, stdout: "{}" };
  };
  failing.reconnect({ name: "m1", target: "host" }, errorCx);
  await settle(errorCx);
  assert.equal(failing.reconnecting.m1.error, "refused");
  assert.equal(failing.reconnecting.m1.busy, false);
  assert.equal(failing.reconnecting.m1.removed, false);
  assert.equal(JSON.parse(localStorage.getItem("machines.reconnecting")).m1.error, "refused");
});

test("the constructor restores folds, repairs a connected machine's stale reconnect and runs its timers", async () => {
  const cx = makeCx();
  resetHerdr({ checking: false, spaces: [space("s1")] });
  localStorage.setItem("machines.folded", JSON.stringify(["m1"]));
  localStorage.setItem("machines.reconnecting", JSON.stringify({
    m1: { machine: { name: "m1" }, busy: false, removed: false },
    m2: { machine: { name: "m2" }, busy: false, removed: false },
  }));
  globalThis.herdr.hc = async (args) => {
    if (args[0] === "machine" && args[1] === "ls") {
      return { code: 0, stdout: JSON.stringify({ machines: [
        { name: "m1", state: "connected" }, { name: "m2", state: "needs_login" }, { name: "t", state: "connected", temporary: true },
      ] }) };
    }
    return { code: 0, stdout: "{}" };
  };
  const list = new SpaceList(cx, true);
  await settle(cx);
  assert.deepEqual([...list.folded], ["m1"]);
  assert.equal(list.reconnecting.m1, undefined);
  assert.ok(list.reconnecting.m2);
  assert.equal(JSON.parse(localStorage.getItem("machines.reconnecting")).m1, undefined);
  assert.deepEqual(list.machines.map((m) => m.name), ["m1", "m2"]);
  assert.equal(list.machinesLoaded, true);
  assert.deepEqual(cx.timers.map((t) => t.ms), [15000, 250]);
  assert.ok(cx.notified > 0);
});

test("rows assign the least used palette colour, colour new spaces, and skip ~", () => {
  const cx = makeCx();
  const sp = [space("s1", { active: true }), space("s2"), space("s3"), space("~")];
  resetHerdr({ checking: true, spaces: sp, shared: { "space.colors": { s1: "ansi2" } } });
  const list = listWith(cx, true);
  list.shown = new Set(sp.map((s) => s.id));
  list.git = Object.fromEntries(sp.map((s) => [keyOf(null, s.folder), null]));
  list.machinesLoaded = true;
  list.machines = [];
  globalThis.herdr.machines = [{ layout: "ready" }];
  list.rows(THEME, false, sp);
  assert.deepEqual(globalThis.herdr.shared["space.colors"], { s1: "ansi2", s2: "ansi6", s3: "ansi3" });
  assert.deepEqual(globalThis.herdr.sets, ["space.colors"]);
  list.rows(THEME, false, sp);
  assert.deepEqual(globalThis.herdr.sets, ["space.colors"]);
  assert.equal(PALETTE.length, 6);
});

test("rows clear colours for vanished spaces once all machines are connected and ready", () => {
  const cx = makeCx();
  const sp = [space("s1", { active: true }), space("s2")];
  resetHerdr({ checking: true, spaces: sp, shared: { "space.colors": { s1: "ansi1", gone: "ansi2" } } });
  const list = listWith(cx, true);
  list.shown = new Set(sp.map((s) => s.id));
  list.git = Object.fromEntries(sp.map((s) => [keyOf(null, s.folder), null]));
  list.machinesLoaded = true;
  list.machines = [{ name: "m1", state: "connected" }];
  globalThis.herdr.machines = [{ name: "m1", layout: "ready" }];
  list.rows(THEME, false, sp);
  assert.equal("gone" in globalThis.herdr.shared["space.colors"], false);
  assert.ok("s2" in globalThis.herdr.shared["space.colors"]);

  const waitingCx = makeCx();
  resetHerdr({ checking: true, spaces: sp, shared: { "space.colors": { s1: "ansi1", gone: "ansi2" } } });
  const waiting = listWith(waitingCx, true);
  waiting.shown = new Set(sp.map((s) => s.id));
  waiting.git = Object.fromEntries(sp.map((s) => [keyOf(null, s.folder), null]));
  waiting.machinesLoaded = true;
  waiting.machines = [{ name: "m1", state: "connected" }];
  globalThis.herdr.machines = [{ name: "m1", layout: "loading" }];
  waiting.rows(THEME, false, [sp[0]]);
  assert.equal(globalThis.herdr.shared["space.colors"].gone, "ansi2");
  assert.deepEqual(globalThis.herdr.sets, []);
});

test("ordering waits for every moved machine to be ready before retrying", () => {
  const list = listWith(makeCx());
  list.ordering = { key: "k", at: 100, machines: ["m1"] };
  assert.equal(list.orderingDue(1099, [{ name: "m1", layout: "ready" }]), false);
  assert.equal(list.orderingDue(1100, [{ name: "m1", layout: "loading" }]), false);
  assert.equal(list.orderingDue(1100, [{ name: "m1", layout: "ready" }]), true);
  list.ordering.machines = [];
  assert.equal(list.orderingDue(1100, []), true);
});
