// The face of whoever plays an agent in the Study Room, for the Agents list.
// The room publishes its cast as shared("hawkthorne.cast"): { address: character }.

import { div, image } from "gpui-kit";
import { shared } from "herdr";

const SIZE = 22;

/** An agent's face with its program's icon in the corner; just the icon if nobody plays it. */
export function portrait(address, icon) {
  const who = shared("hawkthorne.cast")?.[address];
  if (!who) return icon;
  return div().relative().size(SIZE).flex_none()
    .child(div().size(SIZE).overflow_hidden()
      .child(image(`mods/hawkthorne/assets/characters/${who}/face.png`).absolute().left(-1).top(-1).size(SIZE + 2)))
    .when(Boolean(icon), (el) => el.child(div().absolute().left(SIZE - 8).top(SIZE - 8).child(icon)));
}
