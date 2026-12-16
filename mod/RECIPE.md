# Study Room F

Your live Herdr agents as *Community* characters in the pixel-art style of
*Journey to the Center of Hawkthorne*, hanging out in Greendale's Study Room F
— drawn from the game's own Study Room map, tileset and sprite sheets.

## What you see

- **working** — walks to a free seat at the study table and sits, with a
  pixel laptop at their spot
- **blocked** — stands up and hops in place under a pulsing red `!`
- **done** — a brief celebratory dance, then relaxes
- **idle** — wanders the room, hops up onto a couch cushion to lounge, or
  just hangs out
- New agents enter through the door one at a time (if someone is in the doorway,
  they start at a free spot); agents that close leave and free their place
- Everyone keeps their own spot: nobody stops where there is no room, though
  they do walk past each other

Each agent keeps one character for as long as it is present, picked from the
13-strong cast by its address (the next unused one if that is taken; repeats
beyond 13). More agents than tables? Latecomers wait on the floor and take the
next table that frees up.

## Using it

The mod docks as a bottom strip in any layout (`mod.json: place "bottom"`).
The dedicated layout is a copy of the default Herdr window — sidebar
(`sheet-side`), tab bar (`sheet-tabs`), pane headers, the Files/Changes panel
— with the Study Room added as a resizable strip under the terminal area.
Open it via Settings → Layouts → **Study Room F**, or
`herdr-app do layout.switch '{"name":"hawkthorne-study-room"}'`.

- **Click a character** to focus that agent's pane, or to peek at a helper that
  has none
- **Hover** for the agent's title, character and status
- **D** (with the strip focused) or the command palette's
  *Study Room: toggle demo mode* — six demo agents cycle through all four
  states; demo also runs automatically whenever no live agents exist

## How it was built

- `main.js` — the view: live agent wiring (agents are read in `render`), the
  shared frame timer, character rendering, click/hover, pane resize
- `room.js` — room geometry (from `studyroom.tmx`), seats/cushions/waypoint
  slots, the layered scene (background → back seats → table → front seats)
- `sprites.js` — stacked-frame sprite bodies (only the current frame is
  visible). Every frame change redraws the window, so the working loop runs at
  2 fps; walks and dances keep the game's speed
- `plates.js` — nameplates for blocked, working and done agents (idle ones are
  named in their tooltip); where two would overlap, the more urgent one shows
- `people.js` — who is in the room: every live agent, including helpers of
  helpers that have no pane
- `cast.js` — who plays whom: one character per agent while it is present
- `picture.js` — draws every image, clipping off the 1px border the tools add
- `fsm.js` — slot claims, walking legs
  (native left/top transitions, the world-of-codecraft pattern), idle choices
- `demo.js` — the demo cast
- `assets/` — extracted 48×48 character frames + manifest, the baked room,
  props (the game's own art); see ATTRIBUTION.md for licensing (CC BY-NC 3.0)

Movement is slot choreography, not physics: native GPUI transitions carry the
characters between named spots (feet-point anchors, per world-of-codecraft),
one 100 ms timer runs while the window is visible and redraws only when
something on show changes. Phase 1 findings, as recorded:

- Click-to-focus: `run("agent.focus", { terminal })` (per world-of-codecraft).
- Scaling: the room scales to fill the pane's width (`fitScale`), capped so a
  blocked worker's `!` fits the height (wide panes get side margins), snapping
  to a whole multiple (1×–3×) when within 12% of one so pixels stay square;
  otherwise it scales fractionally to the exact width. A short pane crops the
  wall, never the floor (bottom-anchored).
- Frame swapping: stacked images with `.opacity(i === k ? 1 : 0)`.

Rebuild the assets from upstream with `node tools/extract-frames.mjs` and
`node tools/bake-room.mjs` in the project repo (~/src/herdr-hawkthorne);
`herdr-app check mods/hawkthorne-study-room` validates a change.
