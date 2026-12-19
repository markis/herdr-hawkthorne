// GPUI drawing for the Study Room: characters, furniture, bubbles, effects,
// props and thrown things, in depth order. Simulation state stays in the View.

import { div } from "gpui-kit";
import { run } from "herdr";
import { ROOM, TABLE_DEPTH, BANG_TOP, CAN_DEPTH, COUCH, COUCH_DEPTH, couches, propAt, roomBack, smoke, studyTable, trashcan } from "./room.js";
import { picture } from "./picture.js";
import { body, frameAt } from "./sprites.js";
import { CAST, HEIGHTS } from "./assets/characters/data.js";
import { PLATE } from "./plates.js";
import { onFurniture, placeOf, speech, ballState } from "./fsm.js";
import { looks } from "./looks.js";
import { monkeyAt, puffFrame } from "./scene.js";
/** @import { Color, Context, NativeElement } from "gpui-kit" */
/** @import { TransitionPolicy } from "gpui-shell" */

const ART = "mods/hawkthorne/assets";
const DISPLAY = Object.fromEntries(CAST);
/** @type {(event: unknown, cx: Context) => void} */
const stop = (_e, cx) => cx.stop_propagation();
/** @type {(v: number, s: number) => number} */
const px = (v, s) => Math.round(v * s);

/** The parts of the View that drawing reads. */
/**
 * @typedef {object} StageView
 * @property {Characters} chars
 * @property {Set<string>} drawn
 * @property {boolean} live
 * @property {boolean} whole
 * @property {boolean} darkest
 * @property {string} theme
 * @property {(a: Person, c: Character, now: number) => Pose} pose
 */

/** @typedef {StageView & { scene: Scene }} RoomView */

/** @type {(view: StageView, a: Person, c: Character, now: number, look: string) => Point} */
function characterPosition(view, a, c, now, look) {
  if (c.peek) return [c.at[0], COUCH.y - c.peek + HEIGHTS[look]];
  if (!c.leg) return c.at;
  return view.drawn.has(a.address) ? c.leg.to : c.leg.from;
}

/** @type {(view: StageView, c: Character, pose: Pose, look: string, k: number, s: number, P: (v: number) => number) => NativeElement} */
function spriteBody(view, c, pose, look, k, s, P) {
  let b = body(look, pose, c.dir, k, s);
  if (view.live && c.leg?.hop) b = b.loop("top", { from: P(-48), to: P(-60), period: 320 });
  if (view.live && c.phase === "blocked") b = b.loop("top", { from: P(-48), to: P(-53), period: 420 });
  return b;
}

/** @type {(view: StageView, a: Person, c: Character, now: number, t: Record<string, Color>, s: number, P: (v: number) => number) => NativeElement | null} */
function chatBubble(view, a, c, now, t, s, P) {
  const line = speech(c, now);
  if (!line) return null;
  const said = view.whole ? "dots" : line; // a line would cover the others in a small room
  const rows = said === "dots" ? [] : said.split("\n");
  const h = rows.length > 1 ? Math.max(26, P(24)) : Math.max(14, P(16));
  // a line is wide enough to reach over the partner, so it clears both heads
  const partner = view.chars.get(c.partner ?? "");
  const look = looks(c, now, view.darkest, view.theme);
  const head = Math.max(HEIGHTS[look], rows.length && partner ? HEIGHTS[looks(partner, now, view.darkest, view.theme)] : 0);
  const bubble = div().px(5).h(h).rounded(6)
    .bg(t.popover).border_1().border_color(t.border).flex().flex_col().items_center().justify_center().whitespace_nowrap()
    .text_size(Math.max(9, P(rows.length ? 9 : 10))).line_height(`${Math.max(11, P(10))}px`).text_color(rows.length ? t.foreground : t.muted);
  const content = rows.length ? bubble.children(rows.map((row) => div().child(row)))
    : view.live ? bubble.frames(["·", "· ·", "· · ·"], 600) : bubble.child("·");
  return div().id(`chat-${a.address}`).absolute().left(P(-60)).top(P(-head - 3) - h).w(2 * P(60)).h(h)
    .flex().justify_center().child(content);
}

/** @type {(view: StageView, t: Record<string, Color>, s: number, P: (v: number) => number, i: number) => NativeElement} */
function napMark(view, t, s, P, i) {
  const per = 2600 + i * 700;
  return div().absolute().left(P(6 + i * 10)).top(P(-20)).text_size(Math.max(10, P(12))).text_color(t.muted).child("z")
    .when(view.live, (e) => e.loop("top", { from: P(-16 - i * 4), to: P(-46), period: per, easing: "linear" }))
    .when(view.live, (e) => e.loop("opacity", { from: 1, to: 0, period: per, easing: "linear" }));
}

/** @type {(a: Person, t: Record<string, Color>, plate: Point, pos: Point, s: number, P: (v: number) => number) => NativeElement} */
function plateNode(a, t, plate, pos, s, P) {
  const label = (a.title || a.program?.name || a.address).slice(0, 14);
  return div().absolute().left(P(plate[0] - PLATE.w / 2 - pos[0])).top(P(plate[1] - pos[1])).w(P(PLATE.w)).flex().justify_center()
    .child(div().h(Math.max(14, P(PLATE.h))).px(Math.max(3, P(4))).flex().items_center().gap(3).rounded(2).bg(t.popover).border_1().border_color(t.border)
      .child(div().size(Math.max(4, P(5))).rounded_full().bg(t[a.status] ?? t.idle))
      .child(div().text_size(Math.max(9, P(9))).text_color(t.muted).whitespace_nowrap().child(label)));
}

/** @type {(a: Person, c: Character, P: (v: number) => number) => NativeElement} */
function hitBox(a, c, P) {
  const who = DISPLAY[c.char], reach = P(48); // no larger: neighbours at the table are close
  return div().id(`hit-${a.address}`).absolute().left(-reach / 2).top(-reach).w(reach).h(reach).cursor_pointer()
    .on_mouse_down("left", stop)
    .tooltip(`${a.title ?? a.address} · ${who} · ${a.status}${a.program?.name ? ` · ${a.program.name}` : ""}`)
    .on_click(() => { if (!a.demo) run(a.helper ? "terminal.peek" : "agent.focus", { terminal: a.address }); });
}

/** One character: feet anchor, sprite body, status effects, nameplate, hit box.
 *  @type {(view: StageView, a: Person, c: Character, now: number, t: Record<string, Color>, plate: Point | undefined, s: number) => NativeElement} */
export function character(view, a, c, now, t, plate, s) {
  const pose = view.pose(a, c, now), look = looks(c, now, view.darkest, view.theme);
  const k = frameAt(look, pose, c.dir, now);
  // a walk is animated from where they were last drawn, so a newcomer is first drawn at its start
  const pos = characterPosition(view, a, c, now, look);
  const dur = c.leg ? Math.max(16, c.leg.t1 - now) : 16;
  /** @type {(v: number) => number} */
  const P = (v) => Math.round(v * s);

  let el = div().id(`u-${a.address}`).absolute().left(P(pos[0])).top(P(pos[1])).w(0).h(0)
    // always declared: GPUI animates only changes made after the transition exists
    .transition("left", { duration: dur, easing: "linear" })
    .transition("top", { duration: dur, easing: "linear" });
  el = el.child(spriteBody(view, c, pose, look, k, s, P));
  if (c.prop?.held) el = el.child(propAt(c.prop.name, c.prop.held, s));

  if (a.status === "blocked" && !behind(view, c)) el = el.child(bang(view, t, s));
  if (view.whole && a.status === "done") {
    const dot = Math.max(6, P(5));
    el = el.child(div().id(`done-${a.address}`).absolute().left(-dot / 2).top(P(-HEIGHTS[look]) - 2 - dot).size(dot).rounded_full().bg(t.done));
  }
  const chat = chatBubble(view, a, c, now, t, s, P);
  if (chat) el = el.child(chat);
  if (c.phase === "nap") el = el.child(napMark(view, t, s, P, 0)).child(napMark(view, t, s, P, 1));
  if (plate) el = el.child(plateNode(a, t, plate, pos, s, P));
  if (c.leaving) return el; // no pane left to focus
  return el.child(hitBox(a, c, P));
}

/** The pulsing "!" over somebody's head.
 *  @type {(view: StageView, t: Record<string, Color>, s: number) => NativeElement} */
export function bang(view, t, s) {
  const w = Math.max(12, px(16, s)), h = Math.max(14, px(20, s)); // readable in a small room
  const left = px(-8, s) - (w - px(16, s)) / 2, lift = h - px(20, s);
  return div().absolute().left(left).top(px(-72, s) - lift).w(w).h(h).rounded(Math.max(3, px(4, s))).bg(t.blocked)
    .flex().items_center().justify_center().text_size(Math.max(11, px(13, s))).text_color(t.background).child("!")
    .when(view.live, (e) => e.loop("top", { from: px(-72, s) - lift, to: px(-BANG_TOP, s) - lift, period: 480 }))
    .when(view.live, (e) => e.loop("opacity", { from: 0.55, to: 1, period: 520 }));
}

/** Does the table hide part of this character? In the dark its "!" is drawn by itself then, to stay lit.
 *  @type {(view: StageView, c: Character) => boolean} */
export function behind(view, c) {
  return view.darkest && c.at[1] < TABLE_DEPTH && placeOf(c) !== null;
}

/** The monkey, its feet at its place; it gets about in hops.
 *  @type {(view: StageView, move: Monkey, s: number) => NativeElement} */
export function monkey(view, { does, to, takes, left, look, frame }, s) {
  /** @type {(v: number) => number} */
  const P = (v) => Math.round(v * s);
  /** @type {TransitionPolicy} */
  const flight = { duration: Math.max(16, left), easing: "linear" };
  const hop = does === "run" ? 5 : does === "leap" ? 14 : 0;
  return div().id("monkey").absolute().left(P(to[0] - 12)).top(P(to[1] - 24)).w(P(24)).h(P(24))
    .transition("left", flight).transition("top", flight)
    .child(div().relative().size_full().child(picture(`${ART}/room/monkey-${look}-${[0, 1, 2, 1][frame % 4]}.png`, 0, 0, 24, 24, s))
      .when(view.live && hop > 0, (e) => e.loop("top", { from: 0, to: P(-hop), period: does === "run" ? 240 : takes })));
}

/**
 * @typedef {object} RoomScene
 * @property {number} now
 * @property {Record<string, Color>} t
 * @property {Person[]} people
 * @property {Person[]} everybody
 * @property {boolean} partying
 * @property {boolean} open
 * @property {number} s
 * @property {number} offX
 * @property {number} offY
 * @property {Map<string, Point>} plates
 */

/** @typedef {{ el: NativeElement, rank: number, yy: number }} Layer */

/** @type {(pictures: NativeElement[], yy: number) => Layer} */
const propLayer = (pictures, yy) => ({ el: div().absolute().left(0).top(0).children(pictures), rank: 0, yy });

/** @type {(view: StageView, a: Person, c: Character, now: number, t: Record<string, Color>, plate: Point | undefined, s: number) => Layer} */
function characterLayer(view, a, c, now, t, plate, s) {
  // depth: where they are on screen right now (mid-leg interpolates)
  let yy = c.at[1];
  if (c.leg) {
    const p = Math.min(1, (now - c.leg.t0) / Math.max(1, c.leg.t1 - c.leg.t0));
    yy = c.leg.from[1] + (c.leg.to[1] - c.leg.from[1]) * p;
  }
  // up on a couch, or jumping onto it: in front of it
  if (!c.peek && (c.leg?.hop || onFurniture(c.at))) yy = Math.max(yy, COUCH_DEPTH + 1);
  const rank = yy < TABLE_DEPTH && placeOf(c) ? 0 : a.status === "blocked" ? 2 : c.say || (view.whole && a.status === "done") ? 1 : 0;
  return { el: character(view, a, c, now, t, plate, s), rank, yy };
}

/** @type {(view: StageView, people: Person[], t: Record<string, Color>, s: number) => Layer[]} */
function hiddenBangs(view, people, t, s) {
  /** @type {Layer[]} */
  const layers = [];
  for (const a of people) {
    const c = /** @type {Character} */ (view.chars.get(a.address));
    if (a.status === "blocked" && behind(view, c)) {
      layers.push({ el: div().id(`bang-${a.address}`).absolute().left(px(c.at[0], s)).top(px(c.at[1], s)).w(0).h(0).child(bang(view, t, s)), rank: 2, yy: c.at[1] });
    }
  }
  return layers;
}

/** @type {(view: StageView, now: number, s: number) => NativeElement[]} */
function thrownItems(view, now, s) {
  /** @type {NativeElement[]} */
  const thrown = [];
  for (const c of view.chars.values()) {
    if (!c.ball || (now >= c.ball.t1 && c.made)) continue;
    const b = c.ball;
    const starting = ballState(b, now) === "hand";
    /** @type {TransitionPolicy} */
    const flight = { duration: Math.max(16, b.t1 - now), easing: "linear" };
    // the transition has to exist before the move it animates
    const ball = div().id(`ball-${c.addr}`).absolute().left(px(starting ? b.x0 : b.x1, s)).top(px(starting ? b.y0 : b.y1, s))
      .transition("left", flight).transition("top", flight);
    thrown.push(b.prop ? ball.w(0).h(0).child(propAt(b.prop, [0, 4], s))
      : ball.size(Math.max(3, px(4, s))).rounded(Math.max(1, px(2, s))).bg("#f4f2e8"));
  }
  return thrown;
}

/** @type {(view: StageView, partying: boolean, s: number) => NativeElement[]} */
function raveLights(view, partying, s) {
  if (!partying) return [];
  return [picture(`${ART}/room/rave-lights.png`, 168, 6, 360, 120, s)
    .when(view.live, (e) => e.loop("opacity", { from: 0.45, to: 0.95, period: 700 }))];
}

/** Build the room in depth order: furniture, characters, effects, props and thrown things.
 *  @type {(view: RoomView, input: RoomScene) => { room: NativeElement, drawn: Set<string>, waiting: boolean }} */
export function roomScene(view, { now, t, people, everybody, partying, open, s, offX, offY, plates }) {
  /** @type {Set<string>} */
  const drawn = new Set();
  let waiting = false;
  const front = [propLayer(studyTable(s), TABLE_DEPTH), propLayer(trashcan(s), CAN_DEPTH), propLayer(couches(s), COUCH_DEPTH)];
  for (const a of everybody) {
    const c = /** @type {Character} */ (view.chars.get(a.address));
    if (c.hidden) continue;
    drawn.add(a.address);
    if (c.leg && !view.drawn.has(a.address)) waiting = true;
    if (c.prop?.at) front.push(propLayer([propAt(c.prop.name, c.prop.at, s)], c.prop.at[1]));
    front.push(characterLayer(view, a, c, now, t, plates.get(a.address), s));
  }
  // over everyone but the blocked, and always there, so that it can fade in and out
  const shade = div().id("shade").absolute().left(0).top(0).w(px(ROOM.w, s)).h(px(ROOM.h, s)).bg("#14060a")
    .opacity(view.darkest ? 0.55 : 0).transition("opacity", { duration: 2500, easing: "linear" });
  front.push({ el: shade, rank: 1.5, yy: 0 });
  front.push(...hiddenBangs(view, people, t, s));
  const puff = puffFrame(view.scene, now);
  if (puff !== null) front.push({ el: smoke(puff, s), rank: 1, yy: 0 });
  const monkeyAtNow = monkeyAt(view.scene, now);
  if (monkeyAtNow) front.push({ el: monkey(view, monkeyAtNow, s), rank: monkeyAtNow.onTable ? 3 : 0, yy: monkeyAtNow.to[1] });
  // depth sort: characters further up the room draw first, so anyone closer
  // to the viewer (lower on screen) passes in front. Speakers, then blocked
  // agents, go on top so nothing hides what they show, unless they are behind
  // the table; the monkey on the table tops them all
  front.sort((x, y) => (x.rank - y.rank) || (x.yy - y.yy));

  const room = div().id("room").absolute().left(offX).top(offY).w(Math.round(ROOM.w * s)).h(Math.round(ROOM.h * s))
    .children(roomBack(s, open, view.theme))
    .children(front.map((f) => f.el))
    .children(thrownItems(view, now, s))
    .children(raveLights(view, partying, s));
  return { room, drawn, waiting };
}
