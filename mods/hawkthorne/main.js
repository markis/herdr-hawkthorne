// hawkthorne — Greendale's Study Room F as a live view of your Herdr
// agents. Each agent becomes a Community character in the pixel-art style of
// Journey to the Center of Hawkthorne: working = busy around the study
// table, blocked = standing hop with a pulsing "!", done = a brief celebratory
// dance, idle = couches, wandering and hanging out. Click a
// character to focus their agent's pane; hover for details. With no live
// agents (or demo mode on), the study group keeps the room alive.
//
// Movement is the pattern world-of-codecraft ships: a zero-size feet point with
// an always-declared native transition, frames stacked and toggled by opacity,
// advanced by one shared 100 ms timer that redraws only when something changes.

import { View, div } from "gpui-kit";
import { agents, terminals, run, shared, setShared, nextCommand, checking, window, theme, layoutOptions, props } from "herdr";
import { ROOM, TABLE_DEPTH, BANG_TOP, CAN_DEPTH, COUCH, COUCH_DEPTH, RAIL, couches, propAt, roomBack, smoke, studyTable, trashcan, fitScale, wholeScale } from "./room.js";
import { picture } from "./picture.js";
import { body, frameAt } from "./sprites.js";
import { CAST, HEIGHTS } from "./assets/characters/data.js";
import { assignCast } from "./cast.js";
import { everyone } from "./people.js";
import { PLATE, named, plateAt } from "./plates.js";
import { direct } from "./acts.js";
import { advance, monkeyAt, newScene, puffFrame, sceneKey } from "./scene.js";
import { onFurniture, plan, placeOf, poseFor, speech, stageDue, ballState, raving } from "./fsm.js";
import { isChristmas, isDarkest, looks } from "./looks.js";
import { demoAgents } from "./demo.js";
/** @import { AsyncContext, Color, Context, FocusHandle, NativeElement, Task } from "gpui-kit" */
/** @import { TransitionPolicy } from "gpui-shell" */

const ART = "mods/hawkthorne/assets";
const TICK = 100;
const DISPLAY = Object.fromEntries(CAST);
/** @type {(event: unknown, cx: Context) => void} */
const stop = (_e, cx) => cx.stop_propagation();
/** @type {(v: number, s: number) => number} */
const px = (v, s) => Math.round(v * s);

export default class Hawkthorne extends View {
  /** @type {(props: unknown, cx: AsyncContext) => void} */
  init(_props, cx) {
    /** @type {string | undefined} */
    this.place = props()?.place; // where the layout puts this copy; unset in other layouts
    this.whole = this.place === "sidebar"; // from wall to wall, however small
    /** @type {Characters} */
    this.chars = new Map();
    /** @type {Person[]} */
    this.people = [];
    /** @type {Task | null} */
    this.timer = null;
    /** @type {string} */
    this.sig = "";
    /** @type {string} */
    this.cast = "";
    /** @type {{ count: number, until: number }} */
    this.rave = { count: 0, until: 0 };
    /** @type {Scene} */
    this.scene = newScene(Date.now());
    /** @type {Set<string>} */
    this.drawn = new Set(); // who was on show in the last render
    this.waiting = false; // someone has yet to set off
    /** @type {boolean} */
    this.darkest = false; // see isDarkest
    this.live = false; // is the window on show?
    /** @type {number | undefined} */
    this.pw = undefined; // the pane's size, once known
    /** @type {number | undefined} */
    this.ph = undefined;
    /** @type {FocusHandle} */
    this.handle = cx.focus_handle();
    if (checking()) return;
    cx.spawn(async (cx2) => {
      for (;;) {
        const cmd = await nextCommand();
        if (cmd === "demo") {
          setShared("hawkthorne.demo", shared("hawkthorne.demo") !== true);
          cx2.notify();
        } else if (cmd === "focus") {
          this.handle.focus();
        }
      }
    });
  }

  async close() {
    if (this.timer) { this.timer.cancel(); this.timer = null; }
  }

  /** Is this copy the one that the layout's "room" option puts on show? */
  chosen() {
    const { room } = layoutOptions();
    return !this.place || !room || room === this.place;
  }

  /** Herdr keeps a copy alive while it is hidden: empty it, so that it starts afresh. */
  rest() {
    if (this.timer) { this.timer.cancel(); this.timer = null; }
    this.chars.clear();
    this.drawn.clear();
    this.people = [];
    this.rave = { count: 0, until: 0 };
    this.scene = newScene(Date.now());
    this.cast = "";
  }

  /** The size of the pane, or a guess until it is known.
   *  @type {() => [number, number]} */
  size() {
    return [this.pw ?? (this.whole ? 268 : 900), this.ph ?? (this.whole ? 130 : 280)];
  }

  /** The pose on show: a rave pulls every idle and done character into the dance.
   *  @type {(a: Person, c: Character, now: number) => Pose} */
  pose(a, c, now) {
    const joins = now < this.rave.until && !c.leg && (a.status === "idle" || a.status === "done") && c.phase !== "ball" && c.phase !== "act";
    return joins ? "dance" : poseFor(c, now);
  }

  /** What would change on the next tick: the scene, the rave, frames, legs, due decisions,
   *  thrown balls and staged-activity steps. Unchanged = no redraw.
   *  @type {(now: number) => string} */
  signature(now) {
    let s = `${this.waiting ? now : ""}${sceneKey(this.scene, now)};${now < this.rave.until ? "rave;" : ""}`;
    if (isChristmas(now)) s += "christmas;";
    if (isDarkest(this.people, now) !== this.darkest) s += "timeline;";
    for (const a of this.people) {
      const c = /** @type {Character} */ (this.chars.get(a.address));
      const pose = this.pose(a, c, now);
      const k = frameAt(looks(c, now, this.darkest), pose, c.dir, now);
      const due = !c.leg && now >= c.next && (a.status === "idle" || c.phase === "chat" || c.phase === "spar" || c.phase === "act");
      const staged = stageDue(c, now);
      s += `${a.address}:${pose}:${c.phase}:${c.leg ? Math.round(c.leg.t1) : 0}:${k}${due ? ":due" : ""}${staged ? ":!" : ""}${c.ball ? `:${ballState(c.ball, now)}` : ""}:${c.prop?.name ?? ""}:${looks(c, now, this.darkest)}:${speech(c, now) ?? ""};`;
    }
    return s;
  }

  /** Tells the sidebar who plays whom. After the render, since it redraws every mod.
   *  @type {(cx: Context) => void} */
  publish(cx) {
    /** @type {Record<string, string>} */
    const cast = {};
    for (const [addr, c] of this.chars) if (!c.leaving) cast[addr] = c.char;
    const key = JSON.stringify(cast);
    if (key === this.cast || checking()) return;
    this.cast = key;
    cx.spawn(async () => setShared("hawkthorne.cast", cast));
  }

  /** One shared data timer while something needs frames; nothing ticks when the room is still.
   *  @type {(cx: Context, need: boolean) => void} */
  tick(cx, need) {
    if (need && !this.timer) {
      this.timer = cx.timer.every(TICK, (cx2) => {
        if (!this.chosen()) { this.rest(); return; }
        const s = this.signature(Date.now());
        if (s !== this.sig) { this.sig = s; cx2.notify(); }
      });
    } else if (!need && this.timer) {
      this.timer.cancel();
      this.timer = null;
    }
  }

  /** One character: feet anchor, sprite body, status effects, nameplate, hit box.
   *  @type {(a: Person, c: Character, now: number, t: Record<string, Color>, plate: Point | undefined, s: number) => NativeElement} */
  character(a, c, now, t, plate, s) {
    const pose = this.pose(a, c, now);
    const k = frameAt(looks(c, now, this.darkest), pose, c.dir, now);
    // a walk is animated from where they were last drawn, so a newcomer is first drawn at its start
    const pos = c.peek ? [c.at[0], COUCH.y - c.peek + HEIGHTS[looks(c, now, this.darkest)]] : !c.leg ? c.at : this.drawn.has(a.address) ? c.leg.to : c.leg.from;
    const dur = c.leg ? Math.max(16, c.leg.t1 - now) : 16;
    /** @type {(v: number) => number} */
    const P = (v) => Math.round(v * s);

    let el = div().id(`u-${a.address}`).absolute().left(P(pos[0])).top(P(pos[1])).w(0).h(0)
      // always declared: GPUI animates only changes made after the transition exists
      .transition("left", { duration: dur, easing: "linear" })
      .transition("top", { duration: dur, easing: "linear" });

    let b = body(looks(c, now, this.darkest), pose, c.dir, k, s);
    if (this.live && c.leg?.hop) b = b.loop("top", { from: P(-48), to: P(-60), period: 320 });
    if (this.live && c.phase === "blocked") b = b.loop("top", { from: P(-48), to: P(-53), period: 420 });
    el = el.child(b);
    if (c.prop?.held) el = el.child(propAt(c.prop.name, c.prop.held, s));

    if (a.status === "blocked" && !this.behind(c)) el = el.child(this.bang(t, s));
    if (this.whole && a.status === "done") {
      const dot = Math.max(6, P(5));
      el = el.child(div().id(`done-${a.address}`).absolute().left(-dot / 2).top(P(-HEIGHTS[looks(c, now, this.darkest)]) - 2 - dot).size(dot).rounded_full().bg(t.done));
    }
    const line = speech(c, now);
    const said = line && this.whole ? "dots" : line; // a line would cover the others in a small room
    if (said) {
      const rows = said === "dots" ? [] : said.split("\n");
      const h = rows.length > 1 ? Math.max(26, P(24)) : Math.max(14, P(16));
      // a line is wide enough to reach over the partner, so it clears both heads
      const partner = this.chars.get(c.partner ?? "");
      const head = Math.max(HEIGHTS[looks(c, now, this.darkest)], rows.length && partner ? HEIGHTS[looks(partner, now, this.darkest)] : 0);
      const bubble = div().px(5).h(h).rounded(6)
        .bg(t.popover).border_1().border_color(t.border).flex().flex_col().items_center().justify_center().whitespace_nowrap()
        .text_size(Math.max(9, P(rows.length ? 9 : 10))).line_height(`${Math.max(11, P(10))}px`).text_color(rows.length ? t.foreground : t.muted);
      el = el.child(div().id(`chat-${a.address}`).absolute().left(P(-60)).top(P(-head - 3) - h).w(2 * P(60)).h(h)
        .flex().justify_center().child(rows.length ? bubble.children(rows.map((row) => div().child(row)))
          : this.live ? bubble.frames(["·", "· ·", "· · ·"], 600) : bubble.child("·")));
    }
    if (c.phase === "nap") { // floating z's
      for (let i = 0; i < 2; i++) {
        const per = 2600 + i * 700;
        el = el.child(div().absolute().left(P(6 + i * 10)).top(P(-20)).text_size(Math.max(10, P(12))).text_color(t.muted).child("z")
          .when(this.live, (e) => e.loop("top", { from: P(-16 - i * 4), to: P(-46), period: per, easing: "linear" }))
          .when(this.live, (e) => e.loop("opacity", { from: 1, to: 0, period: per, easing: "linear" })));
      }
    }
    if (plate) {
      const label = (a.title || a.program?.name || a.address).slice(0, 14);
      el = el.child(div().absolute().left(P(plate[0] - PLATE.w / 2 - pos[0])).top(P(plate[1] - pos[1])).w(P(PLATE.w)).flex().justify_center()
        .child(div().h(Math.max(14, P(PLATE.h))).px(Math.max(3, P(4))).flex().items_center().gap(3).rounded(2).bg(t.popover).border_1().border_color(t.border)
          .child(div().size(Math.max(4, P(5))).rounded_full().bg(t[a.status] ?? t.idle))
          .child(div().text_size(Math.max(9, P(9))).text_color(t.muted).whitespace_nowrap().child(label))));
    }
    if (c.leaving) return el; // no pane left to focus
    const who = DISPLAY[c.char], reach = P(48); // no larger: neighbours at the table are close
    el = el.child(div().id(`hit-${a.address}`).absolute().left(-reach / 2).top(-reach).w(reach).h(reach).cursor_pointer()
      .on_mouse_down("left", stop)
      .tooltip(`${a.title ?? a.address} · ${who} · ${a.status}${a.program?.name ? ` · ${a.program.name}` : ""}`)
      .on_click(() => { if (!a.demo) run(a.helper ? "terminal.peek" : "agent.focus", { terminal: a.address }); }));
    return el;
  }

  /** The pulsing "!" over somebody's head.
   *  @type {(t: Record<string, Color>, s: number) => NativeElement} */
  bang(t, s) {
    const w = Math.max(12, px(16, s)), h = Math.max(14, px(20, s)); // readable in a small room
    const left = px(-8, s) - (w - px(16, s)) / 2, lift = h - px(20, s);
    return div().absolute().left(left).top(px(-72, s) - lift).w(w).h(h).rounded(Math.max(3, px(4, s))).bg(t.blocked)
      .flex().items_center().justify_center().text_size(Math.max(11, px(13, s))).text_color(t.background).child("!")
      .when(this.live, (e) => e.loop("top", { from: px(-72, s) - lift, to: px(-BANG_TOP, s) - lift, period: 480 }))
      .when(this.live, (e) => e.loop("opacity", { from: 0.55, to: 1, period: 520 }));
  }

  /** Does the table hide part of this character? In the dark its "!" is drawn by itself then, to stay lit.
   *  @type {(c: Character) => boolean} */
  behind(c) {
    return this.darkest && c.at[1] < TABLE_DEPTH && placeOf(c) !== null;
  }

  /** The monkey, its feet at its place; it gets about in hops.
   *  @type {(move: Monkey, s: number) => NativeElement} */
  monkey({ does, to, takes, left, look, frame }, s) {
    /** @type {(v: number) => number} */
    const P = (v) => Math.round(v * s);
    /** @type {TransitionPolicy} */
    const flight = { duration: Math.max(16, left), easing: "linear" };
    const hop = does === "run" ? 5 : does === "leap" ? 14 : 0;
    return div().id("monkey").absolute().left(P(to[0] - 12)).top(P(to[1] - 24)).w(P(24)).h(P(24))
      .transition("left", flight).transition("top", flight)
      .child(div().relative().size_full().child(picture(`${ART}/room/monkey-${look}-${[0, 1, 2, 1][frame % 4]}.png`, 0, 0, 24, 24, s))
        .when(this.live && hop > 0, (e) => e.loop("top", { from: 0, to: P(-hop), period: does === "run" ? 240 : takes })));
  }

  /** @type {(cx: Context) => NativeElement} */
  render(cx) {
    const now = Date.now();
    const t = /** @type {Record<string, Color>} */ (theme());
    this.live = Boolean(window()?.visible);

    if (!this.chosen()) { this.rest(); return this.root(t.canvas); }

    const live = everyone(agents(), /** @type {Terminal[]} */ (/** @type {unknown} */ (terminals())));
    const demo = live.length === 0 || shared("hawkthorne.demo") === true;
    const people = demo ? demoAgents(now) : live;

    this.darkest = isDarkest(people, now);
    advance(this.scene, now, demo);
    // only a closed agent walks out; switching the demo changes the whole cast at once
    const here = new Set(people.map((a) => a.address)), open = new Set(live.map((a) => a.address));
    for (const a of this.people) if (!here.has(a.address) && (a.demo || open.has(a.address))) this.chars.delete(a.address);
    plan(this.chars, people, now);
    assignCast(this.chars, people, demo ? {} : /** @type {Record<string, string> | null} */ (shared("hawkthorne.cast")) ?? {});
    direct(this.chars, this.scene, now);
    if (!demo) this.publish(cx);

    const [w, h] = this.size();
    // no room for a picture in a folded sidebar, but its faces still need the cast
    if (this.whole && w < RAIL) { this.tick(cx, false); return this.root(t.chrome); }

    const partying = raving(this.rave, people.filter((p) => p.status === "done").length, now);

    const s = this.whole ? wholeScale(w) : fitScale(w, h); // a strip fills the pane's width unless that would crop a blocked "!"
    const offX = Math.round((w - ROOM.w * s) / 2);
    const offY = Math.round(h - ROOM.h * s); // bottom-anchored: a short pane crops the wall, never the floor
    const wanted = people.map((a) => {
      const c = /** @type {Character} */ (this.chars.get(a.address));
      const [x, y] = c.leg ? c.leg.to : c.at;
      return { id: a.address, status: a.status, plate: plateAt(a.status, x, y, placeOf(c)) };
    });
    /** @type {Set<string>} */
    const shown = this.whole || h < 200 ? new Set() : named(wanted);
    const plates = new Map(wanted.filter((p) => shown.has(p.id)).map((p) => [p.id, p.plate]));

    /** @type {Person[]} */
    const leavers = [...this.chars.values()].filter((c) => c.leaving).map((c) => ({ address: c.addr, status: "idle" }));
    const everybody = [...people, ...leavers];
    /** @type {Set<string>} */
    const drawn = new Set();
    this.waiting = false;
    /** @type {(pictures: NativeElement[], yy: number) => { el: NativeElement, rank: number, yy: number }} */
    const prop = (pictures, yy) => ({ el: div().absolute().left(0).top(0).children(pictures), rank: 0, yy });
    const front = [prop(studyTable(s), TABLE_DEPTH), prop(trashcan(s), CAN_DEPTH), prop(couches(s), COUCH_DEPTH)];
    for (const a of everybody) {
      const c = /** @type {Character} */ (this.chars.get(a.address));
      if (c.hidden) continue;
      drawn.add(a.address);
      if (c.leg && !this.drawn.has(a.address)) this.waiting = true;
      if (c.prop?.at) front.push(prop([propAt(c.prop.name, c.prop.at, s)], c.prop.at[1]));
      // depth: where they are on screen right now (mid-leg interpolates)
      let yy = c.at[1];
      if (c.leg) {
        const p = Math.min(1, (now - c.leg.t0) / Math.max(1, c.leg.t1 - c.leg.t0));
        yy = c.leg.from[1] + (c.leg.to[1] - c.leg.from[1]) * p;
      }
      // up on a couch, or jumping onto it: in front of it
      if (!c.peek && (c.leg?.hop || onFurniture(c.at))) yy = Math.max(yy, COUCH_DEPTH + 1);
      front.push({ el: this.character(a, c, now, t, plates.get(a.address), s), rank: yy < TABLE_DEPTH && placeOf(c) ? 0 : a.status === "blocked" ? 2 : c.say || (this.whole && a.status === "done") ? 1 : 0, yy });
    }
    this.drawn = drawn;
    // over everyone but the blocked, and always there, so that it can fade in and out
    const shade = div().id("shade").absolute().left(0).top(0).w(px(ROOM.w, s)).h(px(ROOM.h, s)).bg("#14060a")
      .opacity(this.darkest ? 0.55 : 0).transition("opacity", { duration: 2500, easing: "linear" });
    front.push({ el: shade, rank: 1.5, yy: 0 });
    for (const a of people) {
      const c = /** @type {Character} */ (this.chars.get(a.address));
      if (a.status === "blocked" && this.behind(c)) front.push({ el: div().id(`bang-${a.address}`).absolute().left(px(c.at[0], s)).top(px(c.at[1], s)).w(0).h(0).child(this.bang(t, s)), rank: 2, yy: c.at[1] });
    }
    const puff = puffFrame(this.scene, now);
    if (puff !== null) front.push({ el: smoke(puff, s), rank: 1, yy: 0 });
    const monkey = monkeyAt(this.scene, now);
    if (monkey) front.push({ el: this.monkey(monkey, s), rank: monkey.onTable ? 3 : 0, yy: monkey.to[1] });
    // depth sort: characters further up the room draw first, so anyone closer
    // to the viewer (lower on screen) passes in front. Speakers, then blocked
    // agents, go on top so nothing hides what they show, unless they are behind
    // the table; the monkey on the table tops them all
    front.sort((x, y) => (x.rank - y.rank) || (x.yy - y.yy));

    // thrown things: paper balls and basketballs at the trash can
    /** @type {NativeElement[]} */
    const thrown = [];
    for (const c of this.chars.values()) {
      if (c.ball && (now < c.ball.t1 || !c.made)) {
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
    }

    // rave lights over the ceiling while a rave runs
    const rave = partying
      ? [picture(`${ART}/room/rave-lights.png`, 168, 6, 360, 120, s)
          .when(this.live, (e) => e.loop("opacity", { from: 0.45, to: 0.95, period: 700 }))]
      : [];

    const room = div().id("room").absolute().left(offX).top(offY).w(Math.round(ROOM.w * s)).h(Math.round(ROOM.h * s))
      .children(roomBack(s, this.scene.open, isChristmas(now)))
      .children(front.map((f) => f.el))
      .children(thrown)
      .children(rave);

    this.people = everybody;
    this.sig = this.signature(now); // this render has drawn it
    // the timer runs while anyone is in the room: it only redraws on a signature
    // change, and it is what makes idle decisions and chats fire on time
    this.tick(cx, this.live && !checking() && people.length > 0);

    return this.root(this.whole ? t.chrome : t.canvas).child(room);
  }

  /** The pane itself, which keeps track of its size and the keyboard.
   *  @type {(back: Color) => NativeElement} */
  root(back) {
    return div().id("root").size_full().relative().overflow_hidden().bg(back)
      .on_size_change(({ width, height }, cx2) => {
        if (width !== this.pw || height !== this.ph) { this.pw = width; this.ph = height; cx2.notify(); }
      })
      .track_focus(this.handle)
      .on_key_down((e, cx2) => {
        if (e.key === "d") { setShared("hawkthorne.demo", shared("hawkthorne.demo") !== true); cx2.notify(); }
      });
  }
}
