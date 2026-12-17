import { test } from "node:test";
import assert from "node:assert/strict";
import { assignCast } from "../mods/hawkthorne/cast.js";
import { demoAgents } from "../mods/hawkthorne/demo.js";
import { newChar } from "../mods/hawkthorne/fsm.js";

const STUDY_GROUP = ["abed", "annie", "britta", "jeff", "pierce", "shirley", "troy"];

test("the demo agents are the study group", () => {
  const people = demoAgents(0), chars = new Map(people.map((a) => [a.address, newChar(a.address, 0)]));
  assignCast(chars, people);
  assert.deepEqual([...chars.values()].map((c) => c.char).sort(), STUDY_GROUP);
  assert.ok(people.every((a) => a.title && a.program.name));
});

test("Troy and Abed are idle together now and then, and so are four at once", () => {
  let pair = 0, four = 0;
  for (let t = 0; t < 10 * 60_000; t += 1000) {
    const idle = demoAgents(t).filter((a) => a.status === "idle").map((a) => a.plays);
    if (idle.includes("troy") && idle.includes("abed")) pair++;
    if (idle.length >= 4) four++;
  }
  assert.ok(pair > 60 && four > 60, `${pair} s and ${four} s in ten minutes`);
});
