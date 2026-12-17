import { test } from "node:test";
import assert from "node:assert/strict";
import { isChristmas, isDarkest, looks } from "../mods/hawkthorne/looks.js";

const on = (month, day, hour = 12) => new Date(2026, month - 1, day, hour).getTime();
const wears = (char, now, costume = null, status = "idle", darkest = false) => looks({ char, costume, status }, now, darkest);
const potion = (until) => ({ name: "potion", until });

test("Christmas is all of December, by the clock on the wall", () => {
  assert.deepEqual([on(11, 30, 23), on(12, 1, 0), on(12, 25), on(12, 31, 23), on(1, 1, 0)].map(isChristmas), [false, true, true, true, false]);
});

test("the study group dresses up for Christmas; those without an outfit don't", () => {
  for (const char of ["jeff", "britta", "annie", "troy", "abed", "shirley", "pierce"]) {
    assert.equal(wears(char, on(12, 16)), `${char}-christmas`);
    assert.equal(wears(char, on(6, 16)), char);
  }
  assert.equal(wears("chang", on(12, 16)), "chang");
});

test("a potion beats the season, until it wears off", () => {
  const now = on(12, 16);
  assert.equal(wears("troy", now, potion(now + 1000)), "troy-potion");
  assert.equal(wears("troy", now, potion(now)), "troy-christmas");
  assert.equal(wears("chang", now, potion(now + 1000)), "chang-potion");
});

test("it is the darkest timeline once an agent has been blocked for twenty minutes", () => {
  const now = on(6, 16), ago = (minutes) => now - minutes * 60_000;
  const blocked = (minutes) => ({ status: "blocked", since: ago(minutes) });
  assert.equal(isDarkest([blocked(19.9)], now), false);
  assert.equal(isDarkest([{ status: "idle", since: ago(600) }, blocked(20)], now), true);
  assert.equal(isDarkest([{ status: "working", since: ago(600) }, { status: "done", since: ago(600) }], now), false);
  assert.equal(isDarkest([{ status: "blocked", since: null }, { status: "blocked" }], now), false, "nobody knows since when");
});

test("the darkest timeline turns the idle evil, even at Christmas, unless an act dressed them", () => {
  const now = on(12, 16);
  assert.equal(wears("abed", now, null, "idle", true), "abed-evil");
  assert.equal(wears("abed", now, null, "working", true), "abed-christmas");
  assert.equal(wears("abed", now, potion(now + 1000), "idle", true), "abed-potion");
  assert.equal(wears("annie", now, null, "idle", true), "annie-christmas", "she has no evil version");
});
