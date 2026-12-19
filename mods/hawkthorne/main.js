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
import { agents, terminals, shared, setShared, nextCommand, checking, window, theme, layoutOptions, props } from "herdr";
import { ROOM, RAIL, fitScale, wholeScale } from "./room.js";
import { frameAt } from "./sprites.js";
import { assignCast } from "./cast.js";
import { everyone } from "./people.js";
import { named, plateAt } from "./plates.js";
import { direct } from "./acts.js";
import { advance, newScene, sceneKey } from "./scene.js";
import { plan, placeOf, poseFor, speech, stageDue, ballState, raving } from "./fsm.js";
import { isDarkest, looks, themeOf } from "./looks.js";
import { demoAgents } from "./demo.js";
import { roomScene } from "./stage.js";
/** @import { AsyncContext, Color, Context, FocusHandle, NativeElement, Task } from "gpui-kit" */

const TICK = 100;
/** @type {() => Record<string, string>} */
const rememberedCast = () => /** @type {Record<string, string> | null} */ (shared("hawkthorne.cast")) ?? {};

/** @type {(a: Person, c: Character, pose: Pose, look: string, k: number, now: number) => string} */
function personSignature(a, c, pose, look, k, now) {
  const due = !c.leg && now >= c.next && (a.status === "idle" || ["chat", "spar", "act"].includes(c.phase));
  const staged = stageDue(c, now);
  const ball = c.ball ? `:${ballState(c.ball, now)}` : "";
  return `${a.address}:${pose}:${c.phase}:${c.leg ? Math.round(c.leg.t1) : 0}:${k}${due ? ":due" : ""}${staged ? ":!" : ""}${ball}:${c.prop?.name ?? ""}:${look}:${speech(c, now) ?? ""};`;
}

export default class Hawkthorne extends View {
  /** @type {(props: unknown, cx: AsyncContext) => void} */
  init(_props, cx) {
    /** @type {string | undefined} */
    this.place = props()?.place; // where the layout puts this copy; unset in other layouts
    /** @type {boolean} */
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
    /** @type {string} */
    this.theme = "none"; // the layout's "theme" option; see themeOf
    /** @type {boolean} */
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
    if (isDarkest(this.people, now) !== this.darkest) s += "timeline;";
    for (const a of this.people) {
      const c = /** @type {Character} */ (this.chars.get(a.address));
      const pose = this.pose(a, c, now), look = looks(c, now, this.darkest, this.theme);
      s += personSignature(a, c, pose, look, frameAt(look, pose, c.dir, now), now);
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

  /** The live or demo cast for this frame.
   *  @type {(now: number) => { live: Person[], demo: boolean, people: Person[] }} */
  liveRoom(now) {
    const live = everyone(agents(), /** @type {Terminal[]} */ (/** @type {unknown} */ (terminals())));
    const demo = live.length === 0 || shared("hawkthorne.demo") === true;
    return { live, demo, people: demo ? demoAgents(now) : live };
  }

  /** Remove characters whose agent closed, or whose demo cast changed.
   *  @type {(people: Person[], live: Person[]) => void} */
  dropDeparted(people, live) {
    const here = new Set(people.map((a) => a.address)), open = new Set(live.map((a) => a.address));
    for (const a of this.people) if (!here.has(a.address) && (a.demo || open.has(a.address))) this.chars.delete(a.address);
  }

  /** The room's scale and offset within the pane.
   *  @type {(w: number, h: number) => { s: number, offX: number, offY: number }} */
  roomLayout(w, h) {
    const s = this.whole ? wholeScale(w) : fitScale(w, h); // a strip fills the pane's width unless that would crop a blocked "!"
    return { s, offX: Math.round((w - ROOM.w * s) / 2), offY: Math.round(h - ROOM.h * s) };
  }

  /** The nameplates to draw over the characters.
   *  @type {(people: Person[], h: number) => Map<string, Point>} */
  roomPlates(people, h) {
    const wanted = people.map((a) => {
      const c = /** @type {Character} */ (this.chars.get(a.address));
      const [x, y] = c.leg ? c.leg.to : c.at;
      return { id: a.address, status: a.status, plate: plateAt(a.status, x, y, placeOf(c)) };
    });
    /** @type {Set<string>} */
    const shown = this.whole || h < 200 ? new Set() : named(wanted);
    return new Map(wanted.filter((p) => shown.has(p.id)).map((p) => [p.id, p.plate]));
  }

  /** @type {(cx: Context) => NativeElement} */
  render(cx) {
    const now = Date.now();
    const t = /** @type {Record<string, Color>} */ (theme());
    this.live = Boolean(window()?.visible);
    this.theme = themeOf(layoutOptions()); // Herdr draws a mod again when an option it reads changes

    if (!this.chosen()) { this.rest(); return this.root(t.canvas); }

    const { live, demo, people } = this.liveRoom(now);
    this.darkest = isDarkest(people, now);
    advance(this.scene, now, demo);
    // only a closed agent walks out; switching the demo changes the whole cast at once
    this.dropDeparted(people, live);
    plan(this.chars, people, now);
    assignCast(this.chars, people, demo ? {} : rememberedCast());
    direct(this.chars, this.scene, now);
    if (!demo) this.publish(cx);

    const [w, h] = this.size();
    // no room for a picture in a folded sidebar, but its faces still need the cast
    if (this.whole && w < RAIL) { this.tick(cx, false); return this.root(t.chrome); }

    const partying = raving(this.rave, people.filter((p) => p.status === "done").length, now);
    const { s, offX, offY } = this.roomLayout(w, h);
    const plates = this.roomPlates(people, h);
    /** @type {Person[]} */
    const leavers = [...this.chars.values()].filter((c) => c.leaving).map((c) => ({ address: c.addr, status: "idle" }));
    const everybody = [...people, ...leavers];
    const { room, drawn, waiting } = roomScene(this, {
      now, t, people, everybody, partying, open: this.scene.open, s, offX, offY, plates,
    });
    this.drawn = drawn;
    this.waiting = waiting;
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
