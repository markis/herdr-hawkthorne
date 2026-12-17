import { test } from "node:test";
import assert from "node:assert/strict";
import { CAST } from "../mods/hawkthorne/assets/characters/data.js";
import { plan, speech } from "../mods/hawkthorne/fsm.js";
import { EXCHANGES, LINES, script } from "../mods/hawkthorne/phrases.js";

const everyLine = [...Object.values(LINES).flat(), ...EXCHANGES.flatMap((e) => [e.line, e.reply])];

test("every line fits a bubble: at most two rows of sixteen characters", () => {
  for (const text of everyLine) {
    const rows = text.split("\n");
    assert.ok(rows.length <= 2 && rows.every((row) => row.length <= 16), JSON.stringify(text));
  }
});

test("lines belong to characters in the cast", () => {
  const cast = CAST.map(([key]) => key);
  for (const who of [...Object.keys(LINES), ...EXCHANGES.flatMap((e) => [e.from, e.to ?? "jeff"])]) assert.ok(cast.includes(who), who);
});

const all = (a, b) => Array.from({ length: 60 }, (_, seed) => script(a, b, seed));

test("an exchange plays in order, whoever walked up to whom", () => {
  const love = (turns) => turns.some(([, text]) => text === "I love you.");
  assert.deepEqual(all("troy", "abed").find(love), [["troy", "I love you."], ["abed", "I know."]]);
  assert.deepEqual(all("abed", "troy").find(love), [["troy", "I love you."], ["abed", "I know."]]);
});

test("anyone can tell Leonard to shut up, except Leonard", () => {
  for (const [who] of CAST) {
    const told = all(who, "leonard").some((turns) => turns[1]?.[0] === who && turns[1][1] === "Shut up,\nLeonard!");
    assert.equal(told, who !== "leonard", who);
  }
});

test("two characters without lines just chat", () => {
  assert.equal(script("fatneil", "vicki", 1), null);
});

/** Runs a room of idle, cast agents; calls each(chars, t) every tick. */
function idleRoom(ms, each) {
  const chars = new Map(), names = CAST.map(([key]) => key);
  const list = names.slice(0, 8).map((_, i) => ({ address: `p${i}`, status: "idle" }));
  for (let t = 0; t < ms; t += 100) {
    plan(chars, list, t);
    [...chars.values()].forEach((c, i) => { c.char ??= names[i]; });
    each(chars, t);
  }
}

test("partners take turns: never two lines at once", () => {
  let spoken = 0;
  idleRoom(1_800_000, (chars, t) => {
    for (const c of chars.values()) {
      const said = speech(c, t), p = chars.get(c.partner);
      if (!said || said === "dots") continue;
      spoken++;
      assert.equal(c.phase, "chat");
      assert.equal(speech(p, t), null, "the other one listens");
    }
  });
  assert.ok(spoken > 100);
});

test("most chats are just dots, and a line stays up long enough to read", () => {
  let chats = 0, scripted = 0;
  const open = new Map();
  idleRoom(3_600_000, (chars, t) => {
    for (const c of chars.values()) {
      const chatting = c.phase === "chat" && !c.leg;
      if (chatting && !open.has(c.addr)) { open.set(c.addr, t); chats++; if (c.say) scripted++; }
      if (!chatting) open.delete(c.addr);
      if (c.say?.text) assert.ok(c.say.t1 - c.say.t0 >= 2400);
    }
  });
  assert.ok(chats > 50 && scripted / chats > 0.15 && scripted / chats < 0.5, `${scripted} of ${chats}`);
});

test("nobody keeps talking after the chat is over", () => {
  idleRoom(1_800_000, (chars, t) => {
    for (const c of chars.values()) if (c.phase !== "chat") assert.equal(speech(c, t), null);
  });
});
