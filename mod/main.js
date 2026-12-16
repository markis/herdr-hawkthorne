// hawkthorne — Greendale's Study Room F as a live view of your Herdr
// agents. Each agent becomes a Community character in the pixel-art style of
// Journey to the Center of Hawkthorne: working = busy at a table along the
// wall, blocked = standing hop with a pulsing "!", done = a brief celebratory
// dance, idle = couches, wandering and hanging out. Click a
// character to focus their agent's pane; hover for details. With no live
// agents (or demo mode on), six demo agents keep the room alive.
//
// Movement is the pattern world-of-codecraft ships: a zero-size feet point with
// an always-declared native transition, frames stacked and toggled by opacity,
// advanced by one shared 100 ms timer that redraws only when something changes.

import { View, div } from "gpui-kit";
import { agents, terminals, run, shared, setShared, nextCommand, checking, window, theme } from "herdr";
import { ROOM, TABLE_TOP, SEATS, BANG_TOP, roomBack, roomTables, fitScale } from "./room.js";
import { picture } from "./picture.js";
import { body, frameAt } from "./sprites.js";
import { CAST, HEIGHTS } from "./assets/characters/data.js";
import { assignCast } from "./cast.js";
import { everyone } from "./people.js";
import { PLATE, named, plateTop } from "./plates.js";
import { plan, poseFor, speech, stageDue, ballState, raving } from "./fsm.js";
import { demoAgents } from "./demo.js";

const ART = "mods/hawkthorne/assets";
const TICK = 100;
const DISPLAY = Object.fromEntries(CAST);
const stop = (_e, cx) => cx.stop_propagation();
const px = (v, s) => Math.round(v * s);

export default class Hawkthorne extends View {
  init(_props, cx) {
    this.chars = new Map();
    this.timer = null;
    this.sig = "";
    this.cast = "";
    this.rave = { count: 0, until: 0 };
    this.pw = undefined;
    this.ph = undefined;
    this.handle = cx.focus_handle();
    if (checking()) return;
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        const cmd = typeof c === "string" ? c : c?.command ?? c?.name;
        if (cmd === "demo" || cmd === "hawkthorne.demo") {
          setShared("hawkthorne.demo", shared("hawkthorne.demo") !== true);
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

  /** The pose on show: a rave pulls every idle and done character into the dance. */
  pose(a, c, now) {
    const joins = now < this.rave.until && !c.leg && (a.status === "idle" || a.status === "done") && c.phase !== "ball";
    return joins ? "dance" : poseFor(c, now);
  }

  /** What would change on the next tick: the rave, frames, legs, due decisions,
   *  thrown balls and staged-activity steps. Unchanged = no redraw. */
  signature(now) {
    let s = now < this.rave.until ? "rave;" : "";
    for (const a of this.people ?? []) {
      const c = this.chars.get(a.address);
      if (!c?.char) continue;
      const pose = this.pose(a, c, now);
      const k = frameAt(c.char, pose, c.dir, now);
      const due = !c.leg && now >= c.next && (a.status === "idle" || c.phase === "chat" || c.phase === "spar");
      const staged = stageDue(c, now);
      s += `${a.address}:${pose}:${c.phase}:${c.leg ? Math.round(c.leg.t1) : 0}:${k}${due ? ":due" : ""}${staged ? ":!" : ""}${c.ball ? `:${ballState(c.ball, now)}` : ""}:${speech(c, now) ?? ""};`;
    }
    return s;
  }

  /** Tells the sidebar who plays whom. After the render, since it redraws every mod. */
  publish(cx) {
    const cast = Object.fromEntries([...this.chars].map(([addr, c]) => [addr, c.char]));
    const key = JSON.stringify(cast);
    if (key === this.cast || checking()) return;
    this.cast = key;
    cx.spawn(async () => setShared("hawkthorne.cast", cast));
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
  character(a, c, now, t, plate, s) {
    const pose = this.pose(a, c, now);
    const k = frameAt(c.char, pose, c.dir, now);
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

    if (a.status === "blocked") {
      el = el.child(div().absolute().left(P(-8)).top(P(-72)).w(P(16)).h(P(20)).rounded(Math.max(3, P(4))).bg(t.blocked)
        .flex().items_center().justify_center().text_size(Math.max(11, P(13))).text_color(t.background).child("!")
        .when(this.live, (e) => e.loop("top", { from: P(-72), to: P(-BANG_TOP), period: 480 }))
        .when(this.live, (e) => e.loop("opacity", { from: 0.55, to: 1, period: 520 })));
    }
    const said = speech(c, now);
    if (said) {
      const rows = said === "dots" ? [] : said.split("\n");
      const h = rows.length > 1 ? Math.max(26, P(24)) : Math.max(14, P(16));
      // a line is wide enough to reach over the partner, so it clears both heads
      const head = Math.max(HEIGHTS[c.char], rows.length ? HEIGHTS[this.chars.get(c.partner)?.char] ?? 0 : 0);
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
      el = el.child(div().absolute().left(P(-PLATE.w / 2)).top(P(plateTop(a.status, pos[1]))).w(P(PLATE.w)).flex().justify_center()
        .child(div().h(Math.max(14, P(PLATE.h))).px(Math.max(3, P(4))).flex().items_center().gap(3).rounded(2).bg(t.popover).border_1().border_color(t.border)
          .child(div().size(Math.max(4, P(5))).rounded_full().bg(t[a.status] ?? t.idle))
          .child(div().text_size(Math.max(9, P(9))).text_color(t.muted).whitespace_nowrap().child(label))));
    }
    const who = DISPLAY[c.char] ?? c.char;
    el = el.child(div().id(`hit-${a.address}`).absolute().left(P(-24)).top(P(-48)).w(Math.max(24, P(48))).h(Math.max(24, P(48))).cursor_pointer()
      .on_mouse_down("left", stop)
      .tooltip(`${a.title ?? a.address} · ${who} · ${a.status}${a.program?.name ? ` · ${a.program.name}` : ""}`)
      .on_click(() => { if (!a.demo) run(a.helper ? "terminal.peek" : "agent.focus", { terminal: a.address }); }));
    return el;
  }

  render(cx) {
    const now = Date.now();
    const t = theme();
    this.live = Boolean(window()?.visible);

    const live = everyone(agents(), terminals());
    const demo = live.length === 0 || shared("hawkthorne.demo") === true;
    const people = demo ? demoAgents(now) : live;

    plan(this.chars, people, now);
    assignCast(this.chars);
    if (!demo) this.publish(cx);

    const partying = raving(this.rave, people.filter((p) => p.status === "done").length, now);

    const w = this.pw ?? 900, h = this.ph ?? 280;
    const s = fitScale(w, h); // fills the pane's width unless that would crop a blocked "!"
    const offX = Math.round((w - ROOM.w * s) / 2);
    const offY = Math.round(h - ROOM.h * s); // bottom-anchored: a short pane crops the wall, never the floor
    const plates = h < 200 ? new Set() : named(people.map((a) => {
      const c = this.chars.get(a.address);
      const [x, y] = c.leg ? c.leg.to : c.at;
      return { id: a.address, status: a.status, x, y };
    }));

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
      front.push({ el: this.character(a, c, now, t, plates.has(a.address), s), worker, rank: a.status === "blocked" ? 2 : c.say ? 1 : 0, yy });
      // a laptop on the table surface for each claimed spot
      if (c.slot?.type === "seat" && (a.status === "working" || a.status === "blocked")) {
        const seat = SEATS[c.slot.i];
        laptops.push(picture(`${ART}/room/laptop.png`, seat.x - 6, TABLE_TOP + 16, 12, 8, s));
      }
    }
    // depth sort: characters further up the room draw first, so anyone closer
    // to the viewer (lower on screen) passes in front; workers win ties, and
    // speakers, then blocked agents, go on top so nothing hides what they show
    front.sort((x, y) => (x.rank - y.rank) || (x.yy - y.yy) || ((x.worker ? 0 : 1) - (y.worker ? 0 : 1)));

    // thrown things: paper balls at the trash can
    const thrown = [];
    for (const c of this.chars.values()) {
      if (c.ball && (now < c.ball.t1 || !c.made)) {
        const b = c.ball;
        const starting = ballState(b, now) === "hand";
        const flight = { duration: Math.max(16, b.t1 - now), easing: "linear" };
        // the transition has to exist before the move it animates
        thrown.push(div().id(`ball-${c.addr}`).absolute().left(px(starting ? b.x0 : b.x1, s)).top(px(starting ? b.y0 : b.y1, s))
          .size(Math.max(3, px(4, s))).rounded(Math.max(1, px(2, s))).bg("#f4f2e8")
          .transition("left", flight).transition("top", flight));
      }
    }

    // rave lights over the ceiling while a rave runs
    const rave = partying
      ? [picture(`${ART}/room/rave-lights.png`, 168, 6, 360, 120, s)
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
        if (e.key === "d") { setShared("hawkthorne.demo", shared("hawkthorne.demo") !== true); cx2.notify(); }
      })
      .child(room);
  }
}
