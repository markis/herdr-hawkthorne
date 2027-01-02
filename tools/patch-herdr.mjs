// Builds the layout's sidebar and tab bar by patching the installed Herdr's
// own mods. Run it again after a Herdr update, and then `mise run copy-herdr-mods`
// to bring the copies in mods/ up to date.

import { cpSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/**
 * @typedef {object} Mod One of Herdr's mods, patched.
 * @property {string} name what it is called then
 * @property {string} from Herdr's own mod
 * @property {string} file the file to patch
 * @property {string[]} add our own files, from mods/<name>/, to put beside it
 * @property {[find: string, put: string][]} patches
 */

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const GENERATED = /(\.d\.ts|jsconfig\.json)$/;

// Each patch is [a piece of Herdr's file that occurs once, what to put there].
/** @type {Mod[]} */
export const MODS = [
  {
    name: "hawkthorne-agents", from: "sheet-side", file: "agents.js", add: ["faces.js"],
    patches: [
      ["import { h_flex } from \"gpui-base\";", "import { h_flex, v_flex } from \"gpui-base\";\nimport { memberName, portrait } from \"./faces.js\";"],
      ["const pic = appIcon(a.program, 15, t);", "const pic = portrait(a.address, appIcon(a.program, 10, t), 32) ?? appIcon(a.program, 18, t);"],
      ["const pic = appIcon(k.program, 14, t);", "const pic = portrait(k.address, appIcon(k.program, 10, t)) ?? appIcon(k.program, 14, t);"],
      [[
        "    return h_flex().id(`agent-${a.address}`).h(30).px(8).gap(7).rounded(7).flex_none().items_center()",
        "      .when(a.focused, el => el.bg(t.selected))",
      ].join("\n"), [
        "    const name = memberName(a.address, a.program?.name || \"Agent\");",
        "    const status = sections[a.status] ?? a.status ?? \"Unknown\";",
        "    return h_flex().id(`agent-${a.address}`).h(62).mt(3).px(6).gap(6).flex_none().items_center()",
        "      .border(1).border_color(a.focused ? t.accent : t.border).bg(a.focused ? t.selected : t.surface)",
      ].join("\n")],
      [[
        "      .when(Boolean(pic), el => el.child(div().id(`agent-icon-${a.address}`).flex_none().child(pic)",
        "        .when(members.length > 0 && !forced, icon => icon.on_click(toggle))))",
        "      .child(h_flex().flex_1().min_w(0).items_center().gap(5)",
        "        .child(div().min_w(0).max_w(full && detail ? 112 : 200).truncate().text_color(a.status === \"idle\" && !a.focused ? t.muted : t.foreground).child(title))",
        "        .when(full && Boolean(detail), el => el.child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(`· ${detail}`))))",
        "      .when(Boolean(machine), el => el.child(div().text_size(10).text_color(t.dim).child(machine)))",
      ].join("\n"), [
        "      .child(h_flex().id(`agent-icon-${a.address}`).size(38).flex_none().items_center().justify_center()",
        "        .bg(t.chrome).border(2).border_color(a.focused ? t.accent : t.border)",
        "        .child(pic ?? div().text_color(t.dim).child(name.slice(0, 1)))",
        "        .when(members.length > 0 && !forced, icon => icon.on_click(toggle)))",
        "      .child(v_flex().flex_1().min_w(0).justify_center()",
        "        .child(h_flex().h(17).items_center().gap(4)",
        "          .when(a.focused, el => el.child(div().text_color(t.accent).child(\"▶\")))",
        "          .child(div().min_w(0).truncate().font_semibold().text_size(12).text_color(a.focused ? t.accent : t.foreground).child(name))",
        "          .when(full && Boolean(detail), el => el.child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(title))))",
        "        .child(div().h(18).truncate().text_color(t.foreground).child(full && detail ? detail : title))",
        "        .child(h_flex().h(17).gap(4).items_center().text_size(11)",
        "          .child(mark(t, a.status, true))",
        "          .child(div().min_w(0).truncate().text_color(t[a.status] ?? t.dim).child(status))",
        "          .when(Boolean(machine), el => el.child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(machine)))))",
      ].join("\n")],
      [[
        "      .when(this.hovered !== a.address, el => el.child(div().flex_none().text_size(11.5).text_color(t.dim).child(duration)))",
        "      .child(mark(t, a.status, byPriority && !a.pinned));",
      ].join("\n"), "      .when(this.hovered !== a.address, el => el.child(div().flex_none().text_size(11).text_color(t.dim).child(duration)));"],
      [[
        "    if (rail) return ordered.map(({ agent: a }, i) => h_flex().flex_none().justify_center().child(h_flex().id(`agent-${a.address}`).w(36).h(26).px(1).gap(3)",
        "      .rounded(6).flex_none().items_center().when(a.focused, el => el.bg(t.selected)).hover(s => s.bg(t.hover))",
      ].join("\n"), [
        "    if (rail) return ordered.map(({ agent: a }, i) => h_flex().flex_none().justify_center().child(h_flex().id(`agent-${a.address}`).w(42).h(32).gap(1)",
        "      .border(1).border_color(a.focused ? t.accent : t.chrome).flex_none().items_center().when(a.focused, el => el.bg(t.selected)).hover(s => s.bg(t.hover))",
      ].join("\n")],
      [".justify_end().child(appIcon(a.program, 15, t) ?? div()", ".justify_end().child(portrait(a.address, appIcon(a.program, 15, t), 20) ?? div()"],
      [".rounded(7).hover(s => s.bg(t.hover)).cursor_pointer()", ".border_b(1).border_color(t.border).hover(s => s.bg(t.hover)).cursor_pointer()"],
    ],
  },
  {
    name: "hawkthorne-agents", from: "sheet-side", file: "main.js", add: [],
    patches: [
      ['import { AgentList, groupedBySpace } from "./agents.js";', 'import { AgentList, groupedBySpace } from "./agents.js";\nimport { party } from "./faces.js";'],
      [".gap(8).rounded(7)", ".gap(8).border(1).border_color(t.border)"],
      [[
        "    const needs = groupedBySpace() ? list.filter(a => a.status === \"blocked\").length : 0;",
        "    return h_flex().gap(6).items_center().child(\"Agents\")",
        "      .when(list.length > 0, el => el.child(div().text_color(t.dim).opacity(0.8).child(String(list.length))))",
        "      .when(needs > 0, el => el.child(div().text_color(t.blocked).child(`${needs} ${needs === 1 ? \"needs\" : \"need\"} you`)));",
      ].join("\n"), [
        "    const needs = list.filter(a => a.status === \"blocked\").length;",
        "    return h_flex().min_w(0).gap(6).items_center().text_color(t.accent).font_semibold()",
        "      .child(div().min_w(0).truncate().child(\"STUDY GROUP\"))",
        "      .child(div().text_color(t.foreground).child(String(list.length)))",
        "      .when(needs > 0, el => el.child(div().text_color(t.blocked).child(`! ${needs}`)));",
      ].join("\n")],
      ["narrow ? \"\" : \"Spaces\"", "narrow ? \"\" : div().text_color(t.accent).font_semibold().child(\"GREENDALE\")"],
      ["Agents show up here once they report their status.", "Your party is empty. Start an agent in a terminal to join the study group."],
      ["    const t = theme();", "    const t = { ...theme(), ...party };"],
      ["    switch (this.part) {", "    return this.panel(t, narrow, width).bg(t.chrome);\n  }\n\n  panel(t, narrow, width) {\n    switch (this.part) {"],
    ],
  },
  {
    name: "hawkthorne-tabs", from: "sheet-tabs", file: "main.js", add: [],
    patches: [
      [".rounded_t(9)", ""],
      [".when(c.active, el => el.bg(sheetColor ?? t.background).font_medium()", ".when(c.active, el => el.bg(sheetColor ?? t.background).border_t(2).border_color(t.accent).font_medium()"],
      ['\n        .when(c.active && !compact, el => el.child(foot("left").left(0)))', ""],
      ['\n        .when(c.active && !compact, el => el.child(foot("right").right(0)))', ""],
    ],
  },
];

/** A mod's file with its patches in; throws if Herdr's no longer has what they replace.
 *  @type {(source: string, mod: Pick<Mod, "from" | "file" | "patches">) => string} */
export function patch(source, { from, file, patches }) {
  return patches.reduce((text, [find, put]) => {
    const found = text.split(find).length - 1;
    if (found !== 1) throw new Error(`Herdr's ${from}/${file} has changed: expected 1 of, found ${found}:\n  ${find.trim()}\nUpdate MODS in tools/patch-herdr.mjs.`);
    return text.replace(find, () => put);
  }, source);
}

/** @type {(mods: string) => void} */
function build(mods) {
  const ready = MODS.map((mod) => ({ ...mod, text: patch(readFileSync(join(mods, mod.from, mod.file), "utf8"), mod) }));
  for (const name of new Set(ready.map(mod => mod.name))) {
    const files = ready.filter(mod => mod.name === name);
    const { from } = files[0];
    const tmp = join(mods, `.${name}`), to = join(mods, name);
    rmSync(tmp, { recursive: true, force: true });
    cpSync(join(mods, from), tmp, { recursive: true, filter: (path) => !GENERATED.test(path) });
    for (const { file, add, text } of files) {
      for (const extra of add) cpSync(join(ROOT, "mods", name, extra), join(tmp, extra));
      writeFileSync(join(tmp, file), text);
    }
    rmSync(to, { recursive: true, force: true });
    renameSync(tmp, to);
    console.log(`built ${to}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) build(join(homedir(), ".config/herdr-app/mods"));
