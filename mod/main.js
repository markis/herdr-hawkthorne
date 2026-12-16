// hawkthorne-study-room — Greendale's Study Room F as a live view of your Herdr
// agents. Each agent becomes a Community character in the pixel-art style of
// Journey to the Center of Hawkthorne: working = seated at the study table
// with a laptop, blocked = standing hop with a pulsing "!", done = a brief
// celebratory dance, idle = couches, wandering and hanging out. Click a
// character to focus their agent's pane; hover for details. With no live
// agents (or demo mode on), six demo agents keep the room alive.
//
// Movement is the pattern world-of-codecraft ships: a zero-size feet point with
// an always-declared native transition, frames stacked and toggled by opacity,
// advanced by one shared 100 ms timer that runs only while something moves.

import { View, div, image } from "gpui-kit";
import { agents, run, shared, setShared, nextCommand, checking, window, theme } from "herdr";
import { ROOM, TABLE_TOP, SEATS, roomBack, roomTables, fitScale } from "./room.js";
import { body, frames, sides, fpsOf } from "./sprites.js";
import { CAST } from "./assets/characters/data.js";
import { assignCast, plan, poseFor, stageDue } from "./fsm.js";
import { demoAgents } from "./demo.js";

const ART = "mods/hawkthorne-study-room/assets";
const TICK = 100;
const DISPLAY = Object.fromEntries(CAST);
const stop = (_e, cx) => cx.stop_propagation();
const px = (v, s) => Math.round(v * s);

export default class StudyRoom extends View {
  init(_props, cx) {
    this.chars = new Map();
    this.timer = null;
    this.sig = "";
    this.pw = undefined;
    this.ph = undefined;
    this.handle = cx.focus_handle();
    if (checking()) return;
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        const cmd = typeof c === "string" ? c : c?.command ?? c?.name;
        if (cmd === "demo" || cmd === "hawkthorne-study-room.demo") {
          setShared("hsr.demo", shared("hsr.demo") !== true);
          cx.notify();
        } else if (cmd === "focus") {
          this.handle.focus();
        }
      }
    });
  }

  async close() {
    if (this.timer) { this.timer.cancel(); this.timer = null; }
  }

  /** What would change on the next tick: frames, legs, due decisions and
 *  staged-activity steps. Unchanged = no redraw. */
  signature(now) {
    let s = "";
    for (const a of this.people ?? []) {
      const c = this.chars.get(a.address);
      if (!c?.char) continue;
      const tbl = frames(c.char, poseFor(c, now));
      const f = fpsOf(tbl);
      const side = sides(tbl)[c.dir === "left" ? "left" : "right"];
      const k = f > 0 ? Math.floor((now / 1000) * f) % Math.max(1, side.length) : 0;
      const due = !c.leg && now >= c.next && (a.status === "idle" || c.phase === "chat" || c.phase === "spar");
      const staged = stageDue(c, now);
      s += `${a.address}:${poseFor(c, now)}:${c.phase}:${c.leg ? Math.round(c.leg.t1) : 0}:${k}${due ? ":due" : ""}${staged ? ":!" : ""};`;
    }
    return s;
  }

  /** One shared data timer while something needs frames; nothing ticks when the room is still. */
  tick(cx, need) {
    if (need && !this.timer) {
      this.timer = cx.timer.every(TICK, (cx2) => {
        const s = this.signature(Date.now());
        if (s !== this.sig) { this.sig = s; cx2.notify(); }
      });
    } else if (!need && this.timer) {
      this.timer.cancel();
      this.timer = null;
    }
  }

  /** One character: feet anchor, sprite body, status effects, nameplate, hit box. */
  character(a, c, now, t, plates, s) {
    let pose = poseFor(c, now);
    // a rave pulls every idle and done character into the dance
    if (this.raving && !c.leg && (a.status === "idle" || a.status === "done") && c.phase !== "ball") pose = "dance";
    const tbl = frames(c.char, pose);
    const f = fpsOf(tbl);
    const side = sides(tbl)[c.dir === "left" ? "left" : "right"];
    const k = f > 0 ? Math.floor((now / 1000) * f) % Math.max(1, side.length) : 0;
    const pos = c.leg ? c.leg.to : c.at;
    const dur = c.leg ? Math.max(16, c.leg.t1 - now) : 16;
    const P = (v) => Math.round(v * s);

    let el = div().id(`u-${a.address}`).absolute().left(P(pos[0])).top(P(pos[1])).w(0).h(0)
      // always declared: GPUI animates only changes made after the transition exists
      .transition("left", { duration: dur, easing: "linear" })
      .transition("top", { duration: dur, easing: "linear" });

    let b = body(c.char, pose, c.dir, k, s);
    if (this.live && c.leg?.hop) b = b.loop("top", { from: P(-48), to: P(-60), period: 320 });
    if (this.live && c.phase === "blocked") b = b.loop("top", { from: P(-48), to: P(-53), period: 420 });
    el = el.child(b);

    if (c.phase === "blocked") {
      el = el.child(div().absolute().left(P(-8)).top(P(-72)).w(P(16)).h(P(20)).rounded(Math.max(3, P(4))).bg(t.blocked)
        .flex().items_center().justify_center().text_size(Math.max(11, P(13))).text_color(t.background).child("!")
        .when(this.live, (e) => e.loop("top", { from: P(-72), to: P(-78), period: 480 }))
        .when(this.live, (e) => e.loop("opacity", { from: 0.55, to: 1, period: 520 })));
    }
    if (c.phase === "chat") {
      const bubble = div().absolute().left(P(-16)).top(P(-84)).px(5).h(Math.max(14, P(16))).rounded(6)
        .bg(t.popover).border_1().border_color(t.border).flex().items_center().whitespace_nowrap()
        .text_size(Math.max(9, P(10))).text_color(t.muted);
      el = el.child(this.live
        ? bubble.frames(["·", "· ·", "· · ·"], 600)
        : bubble.child("·"));
    }
    if (c.phase === "nap") { // floating z's
      for (let i = 0; i < 2; i++) {
        const per = 2600 + i * 700;
        el = el.child(div().absolute().left(P(6 + i * 10)).top(P(-20)).text_size(Math.max(10, P(12))).text_color(t.muted).child("z")
          .when(this.live, (e) => e.loop("top", { from: P(-16 - i * 4), to: P(-46), period: per, easing: "linear" }))
          .when(this.live, (e) => e.loop("opacity", { from: 1, to: 0, period: per, easing: "linear" })));
      }
    }
    if (plates) {
      const label = (a.title || a.program?.name || a.address).slice(0, 16);
      const plateY = P(-64);
      el = el.child(div().absolute().left(P(-34)).top(plateY).w(P(68)).flex().justify_center()
        .child(div().h(Math.max(14, P(15))).px(Math.max(3, P(4))).flex().items_center().gap(3).rounded(2).bg(t.popover).border_1().border_color(t.border)
          .child(div().size(Math.max(4, P(5))).rounded_full().bg(t[a.status] ?? t.idle))
          .child(div().text_size(Math.max(9, P(9))).text_color(t.muted).whitespace_nowrap().child(label))));
    }
    const who = DISPLAY[c.char] ?? c.char;
    el = el.child(div().id(`hit-${a.address}`).absolute().left(P(-24)).top(P(-48)).w(Math.max(24, P(48))).h(Math.max(24, P(48))).cursor_pointer()
      .on_mouse_down("left", stop)
      .tooltip(`${a.title ?? a.address} · ${who} · ${a.status}${a.program?.name ? ` · ${a.program.name}` : ""}`)
      .on_click(() => { if (!a.demo) run("agent.focus", { terminal: a.address }); }));
    return el;
  }

  render(cx) {
    const now = Date.now();
    const t = theme();
    this.live = Boolean(window()?.visible);

    const live = agents();
    const demo = live.length === 0 || shared("hsr.demo") === true;
    const people = demo ? demoAgents(now) : live;

    plan(this.chars, people, now);
    const cast = assignCast(people.map((a) => a.address));
    for (const a of people) {
      const c = this.chars.get(a.address);
      if (c) c.char = cast[a.address];
    }

    // three or more finished agents at once: spontaneous rave
    const doneCount = people.filter((p) => p.status === "done").length;
    if (doneCount >= 3 && now >= (this.raveUntil ?? 0)) this.raveUntil = now + 9000;
    this.raving = now < (this.raveUntil ?? 0);

    const w = this.pw ?? 900, h = this.ph ?? 280;
    const s = fitScale(w); // fills the pane's width with the room
    const offX = Math.round((w - ROOM.w * s) / 2);
    const offY = Math.round(h - ROOM.h * s); // bottom-anchored: a short pane crops the wall, never the floor
    const plates = h >= 200;

    const front = [], laptops = [];
    for (const a of people) {
      const c = this.chars.get(a.address);
      if (!c) continue;
      const worker = c.slot?.type === "seat" && a.status === "working";
      // depth: where they are on screen right now (mid-leg interpolates)
      let yy = c.at[1];
      if (c.leg) {
        const p = Math.min(1, (now - c.leg.t0) / Math.max(1, c.leg.t1 - c.leg.t0));
        yy = c.leg.from[1] + (c.leg.to[1] - c.leg.from[1]) * p;
      }
      front.push({ el: this.character(a, c, now, t, plates, s), worker, yy });
      // a laptop on the table surface for each claimed spot
      if (c.slot?.type === "seat" && (a.status === "working" || a.status === "blocked")) {
        const seat = SEATS[c.slot.i];
        laptops.push(image(`${ART}/room/laptop.png`).absolute()
          .left(Math.round((seat.x - 6) * s)).top(Math.round((TABLE_TOP + 16) * s))
          .w(Math.round(12 * s)).h(Math.round(8 * s)));
      }
    }
    // depth sort: characters further up the room draw first, so anyone closer
    // to the viewer (lower on screen) passes in front; workers win ties
    front.sort((x, y) => (x.yy - y.yy) || ((x.worker ? 0 : 1) - (y.worker ? 0 : 1)));

    // thrown things: paper balls at the trash can
    const thrown = [];
    for (const c of this.chars.values()) {
      if (c.ball && (now < c.ball.t1 || !c.made)) {
        const b = c.ball;
        const starting = now - b.t0 < 90;
        let el = div().id(`ball-${c.addr}`).absolute().left(px(starting ? b.x0 : b.x1, s)).top(px(starting ? b.y0 : b.y1, s))
          .size(Math.max(3, px(4, s))).rounded(Math.max(1, px(2, s))).bg("#f4f2e8");
        if (!starting) el = el.transition("left", { duration: Math.max(16, b.t1 - now), easing: "linear" })
          .transition("top", { duration: Math.max(16, b.t1 - now), easing: "linear" });
        thrown.push(el);
      }
    }

    // rave lights over the ceiling while a rave runs
    const rave = this.raving
      ? [image(`${ART}/room/rave-lights.png`).absolute().left(Math.round(168 * s)).top(Math.round(6 * s))
          .w(Math.round(360 * s)).h(Math.round(120 * s))
          .when(this.live, (e) => e.loop("opacity", { from: 0.45, to: 0.95, period: 700 }))]
      : [];

    const room = div().id("room").absolute().left(offX).top(offY).w(Math.round(ROOM.w * s)).h(Math.round(ROOM.h * s))
      .children(roomBack(s))
      .children(roomTables(s))
      .children(laptops)
      .children(front.map((f) => f.el))
      .children(thrown)
      .children(rave);

    this.people = people;
    // the timer runs while anyone is in the room: it only redraws on a signature
    // change, and it is what makes idle decisions and chats fire on time
    this.tick(cx, this.live && !checking() && people.length > 0);

    return div().id("root").size_full().relative().overflow_hidden().bg(t.canvas)
      .on_size_change((s, cx2) => {
        if (s.width !== this.pw || s.height !== this.ph) { this.pw = s.width; this.ph = s.height; cx2.notify(); }
      })
      .track_focus(this.handle)
      .on_key_down((e, cx2) => {
        if (e.key === "d") { setShared("hsr.demo", shared("hsr.demo") !== true); cx2.notify(); }
      })
      .child(room);
  }
}
