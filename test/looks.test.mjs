import { test } from "node:test";
import assert from "node:assert/strict";
import { isChristmas, looks } from "../mod/looks.js";

const on = (month, day, hour = 12) => new Date(2026, month - 1, day, hour).getTime();
const wears = (char, now, costume = null) => looks({ char, costume }, now);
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
