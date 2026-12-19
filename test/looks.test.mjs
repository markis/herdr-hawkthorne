import { test } from "node:test";
import assert from "node:assert/strict";
import { isDarkest, looks, themeOf } from "../mods/hawkthorne/looks.js";

const on = (month, day, hour = 12) => new Date(2026, month - 1, day, hour).getTime();
const now = on(12, 16); // a date in December, which no longer decides anything
const wears = (char, theme = "none", costume = null, status = "idle", darkest = false) => looks({ char, costume, status }, now, darkest, theme);
const potion = (until) => ({ name: "potion", until });

test("the theme is the one the layout chose, and none where the layout has none", () => {
  assert.equal(themeOf({}), "none");
  assert.equal(themeOf({ room: "sidebar" }), "none");
  assert.equal(themeOf({ theme: "christmas" }), "christmas");
});

test("what they wear follows the theme, not the calendar", () => {
  for (const date of [on(12, 16), on(6, 16)]) {
    assert.equal(looks({ char: "jeff", costume: null, status: "idle" }, date, false), "jeff");
    assert.equal(looks({ char: "jeff", costume: null, status: "idle" }, date, false, "christmas"), "jeff-christmas");
  }
});

test("the Christmas theme dresses the study group; those without an outfit keep their own clothes", () => {
  for (const char of ["jeff", "britta", "annie", "troy", "abed", "shirley", "pierce"]) assert.equal(wears(char, "christmas"), `${char}-christmas`);
  for (const char of ["dean", "chang", "leonard"]) assert.equal(wears(char, "christmas"), char);
  assert.equal(wears("jeff", "pirate"), "jeff", "nobody has an outfit for a theme the game lacks");
});

test("Paintball and Halloween dress the study group, and those with an outfit besides", () => {
  for (const theme of ["paintball", "halloween"]) {
    for (const char of ["jeff", "britta", "abed", "troy", "annie", "shirley", "pierce"]) assert.equal(wears(char, theme), `${char}-${theme}`);
    for (const char of ["chang", "garrett", "fatneil", "vicki"]) assert.equal(wears(char, theme), char);
  }
  assert.equal(wears("leonard", "paintball"), "leonard-paintball");
  assert.equal(wears("dean", "halloween"), "dean-halloween", "the Dean as the devil");
});

test("Zombie dresses the study group, and Chang besides", () => {
  for (const char of ["jeff", "britta", "abed", "troy", "annie", "shirley", "pierce", "chang"]) assert.equal(wears(char, "zombie"), `${char}-zombie`);
  for (const char of ["dean", "leonard", "garrett", "fatneil", "vicki"]) assert.equal(wears(char, "zombie"), char);
});

test("Space dresses only those the game gave an outfit for", () => {
  for (const char of ["jeff", "britta", "annie", "pierce", "shirley"]) assert.equal(wears(char, "space"), `${char}-space`);
  for (const char of ["abed", "troy", "chang", "dean", "leonard"]) assert.equal(wears(char, "space"), char);
});

test("a potion beats the theme, until it wears off", () => {
  assert.equal(wears("troy", "christmas", potion(now + 1000)), "troy-potion");
  assert.equal(wears("troy", "christmas", potion(now)), "troy-christmas");
  assert.equal(wears("chang", "christmas", potion(now + 1000)), "chang-potion");
});

test("it is the darkest timeline once an agent has been blocked for twenty minutes", () => {
  const ago = (minutes) => now - minutes * 60_000;
  const blocked = (minutes) => ({ status: "blocked", since: ago(minutes) });
  assert.equal(isDarkest([blocked(19.9)], now), false);
  assert.equal(isDarkest([{ status: "idle", since: ago(600) }, blocked(20)], now), true);
  assert.equal(isDarkest([{ status: "working", since: ago(600) }, { status: "done", since: ago(600) }], now), false);
  assert.equal(isDarkest([{ status: "blocked", since: null }, { status: "blocked" }], now), false, "nobody knows since when");
});

test("the darkest timeline turns the idle evil, even in a theme, unless an act dressed them", () => {
  assert.equal(wears("abed", "christmas", null, "idle", true), "abed-evil");
  assert.equal(wears("abed", "christmas", null, "working", true), "abed-christmas");
  assert.equal(wears("abed", "christmas", potion(now + 1000), "idle", true), "abed-potion");
  assert.equal(wears("annie", "christmas", null, "idle", true), "annie-christmas", "she has no evil version");
});
