// The face of whoever plays an agent in the Study Room, for the Agents list.
// The room publishes its cast as shared("hawkthorne.cast"): { address: character }.

import { div, image } from "gpui-kit";
import { shared } from "herdr";
/** @import { NativeElement } from "gpui-kit" */

export const party = {
  chrome: "#171D2B", surface: "#202C40", selected: "#263B5A", hover: "#304768",
  border: "#405578", foreground: "#F0E5C4", muted: "#C0CCDE", dim: "#A4B2C9",
  accent: "#F2C14E", working: "#66C5E8", blocked: "#FF8585", done: "#92CD73", idle: "#A4B2C9",
};

/** @param {string} address */
function player(address) {
  const cast = /** @type {Record<string, string> | null} */ (shared("hawkthorne.cast"));
  return cast?.[address];
}

/** @param {string} address @param {string} fallback */
export function memberName(address, fallback) {
  const who = player(address);
  return who ? (who === "fatneil" ? "Neil" : who[0].toUpperCase() + who.slice(1)) : fallback;
}

/** An agent's face with its program's icon in the corner; just the icon if nobody plays it.
 *  @type {(address: string, icon: NativeElement | null, size?: number) => NativeElement | null} */
export function portrait(address, icon, size = 22) {
  const who = player(address);
  if (!who) return icon;
  return div().relative().size(size).flex_none()
    .child(div().size(size).overflow_hidden()
      .child(image(`mods/hawkthorne/assets/characters/${who}/face.png`).absolute().left(-1).top(-1).size(size + 2)))
    .when(Boolean(icon), (el) => el.child(div().absolute().left(size - 8).top(size - 8).child(/** @type {NativeElement} */ (icon))));
}
