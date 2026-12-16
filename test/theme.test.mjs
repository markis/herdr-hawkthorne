import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (f) => JSON.parse(readFileSync(join(import.meta.dirname, "..", f), "utf8"));
const theme = read("theme/hawkthorne-study-room.json");
const c = theme.colors;

const luminance = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

test("panel text is readable on every panel colour", () => {
  for (const back of ["chrome", "canvas", "surface", "popover"]) {
    for (const ink of [theme.foreground, c.muted, c.working, c.blocked, c.done]) assert.ok(contrast(ink, c[back]) >= 4.4, `${ink} on ${back}: ${contrast(ink, c[back]).toFixed(1)}`);
    assert.ok(contrast(c.dim, c[back]) >= 3.5, `dim on ${back}`);
  }
  assert.ok(contrast(c.accent_foreground, c.accent) >= 4.5);
});

test("terminal colours are readable, apart from black", () => {
  for (const ink of [theme.foreground, ...theme.ansi.slice(1)]) assert.ok(contrast(ink, theme.background) >= 4.4, `${ink}: ${contrast(ink, theme.background).toFixed(1)}`);
});

test("the layout uses this theme and a font that ships with Herdr", () => {
  const layout = read("layout/hawkthorne-study-room.json");
  assert.equal(layout.theme, "hawkthorne-study-room");
  assert.equal(layout.ui_font, "JetBrains Mono");
});
