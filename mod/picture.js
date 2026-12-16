// Draws the mod's images. Herdr blends each image's edge with whatever sits
// beside it in its texture atlas, so every asset has a 1px transparent border
// that is clipped off here.

import { div, image } from "gpui-kit";
/** @import { NativeElement } from "gpui-kit" */

const PAD = 1;

/** A w×h picture in design px at scale s, inside a parent that is its size and clips.
 *  @type {(src: string, w: number, h: number, s: number) => NativeElement} */
export const bordered = (src, w, h, s) =>
  image(src).absolute().left(-PAD * s).top(-PAD * s).w((w + 2 * PAD) * s).h((h + 2 * PAD) * s);

/** A picture placed at design coordinates, scaled by s.
 *  @type {(src: string, x: number, y: number, w: number, h: number, s: number) => NativeElement} */
export const picture = (src, x, y, w, h, s) =>
  div().absolute().left(Math.round(x * s)).top(Math.round(y * s)).w(Math.round(w * s)).h(Math.round(h * s))
    .overflow_hidden().child(bordered(src, w, h, s));
