// The part of Herdr's own modules that this project uses. Herdr generates the
// full declarations next to the installed mods and asks not to commit them;
// `mise run typecheck-herdr` checks the code against those.

declare module "gpui-shell" {
  type Easing = "linear" | "ease-in" | "ease-out" | "ease-in-out";
  export interface TransitionPolicy { duration: number; easing?: Easing }
  export interface LoopPolicy { from: number; to: number; period: number; easing?: Easing }
}

declare module "gpui-kit" {
  type Color = `#${string}`;
  type Motion = "left" | "top" | "opacity";
  import { LoopPolicy, TransitionPolicy } from "gpui-shell";
  type Child = NativeElement | string | number | boolean;

  export interface NativeElement {
    id(name: string): this;
    child(child: Child): this;
    children(children: Child[]): this;
    when(condition: unknown, branch: (el: this) => this): this;
    transition(property: Motion, policy: TransitionPolicy): this;
    loop(property: Motion, policy: LoopPolicy): this;
    frames(list: string[], ms: number): this;

    absolute(): this;
    relative(): this;
    left(value: number): this;
    top(value: number): this;
    w(value: number): this;
    h(value: number): this;
    size(value: number): this;
    size_full(): this;
    px(value: number): this;
    gap(value: number): this;
    flex(): this;
    flex_col(): this;
    flex_none(): this;
    items_center(): this;
    justify_center(): this;
    overflow_hidden(): this;
    bg(value: Color): this;
    opacity(value: number): this;
    rounded(value: number): this;
    rounded_full(): this;
    border_1(): this;
    border_color(value: Color): this;
    text_size(value: number): this;
    text_color(value: Color): this;
    line_height(value: `${number}px`): this;
    whitespace_nowrap(): this;
    cursor_pointer(): this;

    tooltip(text: string): this;
    track_focus(handle: FocusHandle): this;
    on_click(handler: (event: unknown, cx: Context) => void): this;
    on_mouse_down(button: "left", handler: (event: unknown, cx: Context) => void): this;
    on_key_down(handler: (event: { key: string }, cx: Context) => void): this;
    on_size_change(handler: (size: { width: number; height: number }, cx: Context) => void): this;
  }

  export interface FocusHandle { focus(): void }
  export interface Task { cancel(): void }
  export interface Context {
    notify(): void;
    stop_propagation(): void;
    focus_handle(): FocusHandle;
    spawn(body: (cx: AsyncContext) => unknown): unknown;
    timer: { every(ms: number, body: (cx: AsyncContext) => void): Task };
  }
  export type AsyncContext = Omit<Context, "stop_propagation">;

  export abstract class View {
    init?(props: unknown, cx: AsyncContext): void;
    close?(cx: AsyncContext): void | Promise<void>;
    abstract render(cx: Context): NativeElement;
  }
  export function div(): NativeElement;
  export function image(path: string): NativeElement;
}

declare module "herdr" {
  export interface AgentInfo { address: string; status: Status; since: number | null; title: string; program: { name: string } }
  export function agents(): AgentInfo[];
  export function terminals(): Record<string, unknown>[];
  export function theme(): Record<string, string>;
  export function props(): { place?: string } | null;
  export function layoutOptions(): Record<string, boolean | string>;
  export function window(): { visible: boolean } | null;
  export function checking(): boolean;
  export function run(name: string, args?: Record<string, unknown>): null;
  export function shared(key: string): unknown;
  export function setShared(key: string, value: unknown): null;
  export function nextCommand(): Promise<string>;
}
