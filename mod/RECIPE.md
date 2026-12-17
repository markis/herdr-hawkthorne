# Hawkthorne

Your live Herdr agents as *Community* characters in the pixel-art style of
*Journey to the Center of Hawkthorne*, hanging out in Greendale's Study Room F
— drawn from the game's own Study Room map, tileset and sprite sheets.

## What you see

- **working** — takes one of the six places around the study table and works at
  it: reaching over it from behind and beside, with its back to you in front
- **blocked** — hops on the spot under a pulsing red `!`, stepping aside first
  if it would be on top of someone
- **done** — dances for a few seconds, after finding room if it was at a table.
  The third agent to finish sets off a nine-second rave
- **idle** — wanders, chats (now and then with a line from the show), spars,
  studies the wall, mopes, throws paper at the trash can, or naps on a couch,
  if one is free
- Every four to nine minutes, the idle put on an act: the secret passage
  behind the crooked painting, the monkey that steals a spoon off the table,
  the floor is lava, a crawl through the vent, hide and seek, Troy and Abed's
  handshake, the Dean's entrance, telling Leonard to shut up, Chang lurking
  behind the couch, the pottery wheel, basketball at the trash can, or chicken
  fingers. Only one is on at a time, and it needs enough idle agents, or the
  right character. In demo mode they come every few seconds
- About half of those who use the passage come back in a costume, which wears off
  after three minutes, or 25 seconds in demo mode
- The Dean comes back from his entrance in another of seven outfits, for as long
  as a potion lasts
- Once an agent has been blocked for twenty minutes it is the darkest timeline:
  the room dims behind the blocked, and idle characters wear their evil
  versions, until none has waited that long. Helpers without a pane don't count
- From December 1 to 31, by the computer's clock, the study group wears Christmas
  outfits, which a potion beats while it lasts. A snowy tree stands on the back
  wall between the door and the bookshelf, and a poinsettia hangs over the door
- Anyone whose agent stops being idle drops out of the act at once, and is never
  left out of sight
- New agents enter through the door one at a time (if someone is in the doorway,
  they start at a free spot); agents that close leave and free their place
- Everyone keeps their own spot: nobody stops where there is no room, though
  they do walk past each other

Each agent keeps one character for as long as it is present, picked from the
13-strong cast by its address (the next unused one if that is taken; repeats
beyond 13). More agents than places? Latecomers wait on the floor and take the
next one that frees up.

## Using it

The room shows only in layouts that have it (`mod.json: place "none"`). To add
it to one of yours, put in a block with `"content": { "mod": "hawkthorne" }`.
The dedicated layout, **Hawkthorne**, is a copy of the default Herdr window with
the room as a strip under the terminals, its own colours, and each agent's
character in the Agents list. Open it via Settings → Layouts → **Hawkthorne**,
or `herdr-app do layout.switch '{"name":"hawkthorne"}'`.

- **Move the room** with Settings → Look → **Study Room**: *Bottom*, *Top*, or
  *Sidebar*, a close-up that follows the action. The room starts afresh in its new
  place, with the same cast
- **Drag the edge** between the strip and the terminals to resize it, from 160 to
  640px; the close-up goes from 110 to 336px
- **Click a character** to focus that agent's pane, or to peek at a helper that
  has none
- **Hover** for the agent's title, character and status
- **D** (with the strip focused) or the command palette's
  *Hawkthorne: toggle demo mode* — the study group, as seven demo agents, cycles
  through all four states; demo also runs automatically whenever no live agents
  exist

## How it was built

- `main.js` — the view: live agent wiring (agents are read in `render`), the
  shared frame timer, character rendering, click/hover, pane resize
- `room.js` — room geometry (from `studyroom.tmx`): the study table and the
  places around it, the couches, the standing spots, the background and props,
  and the scale. Characters are drawn from back to front, with blocked ones on
  top
- `sprites.js` — stacked-frame sprite bodies (only the current frame is
  visible). Every frame change redraws the window, so the working loop runs at
  2 fps; walks and dances keep the game's speed
- `plates.js` — nameplates for blocked, working and done agents (idle ones are
  named in their tooltip); where two would overlap, the more urgent one shows
- `people.js` — who is in the room: every live agent, including helpers of
  helpers that have no pane
- `cast.js` — who plays whom: one character per agent while it is present
- `picture.js` — draws every image, clipping off the 1px border the tools add
- `fsm.js` — what each character does: claiming places and couches, walking
  around the furniture (native left/top transitions, the world-of-codecraft
  pattern), keeping clear of each other, and picking something to do when idle
- `camera.js` — where the close-up looks: at the blocked, else the celebrating,
  the working, an act, or the idle ones; wherever most of them fit in view
- `looks.js` — which costume each character wears now
- `phrases.js` — what they say in chats; add lines here
- `acts.js` — the acts, each a short script per player, and the director who
  puts them on one at a time; add acts here
- `scene.js` — the state of the show, and the monkey's route
- `demo.js` — the demo cast
- `assets/` — character frames and faces, the baked room and props. Built by the
  project's tools from the game's own art, so CC BY-NC: see ATTRIBUTION.md
- `hawkthorne-agents` and `hawkthorne-tabs`, beside this mod — Herdr's own sidebar
  and tab bar, patched by the project's `tools/patch-herdr.mjs`

Movement is slot choreography, not physics: native GPUI transitions carry the
characters between named spots (feet-point anchors, per world-of-codecraft),
one 100 ms timer runs while the window is visible and redraws only when
something on show changes. Worth knowing:

- Click-to-focus: `run("agent.focus", { terminal })` (per world-of-codecraft).
- Scaling: the room scales to fill the pane's width (`fitScale`), capped so a
  blocked worker's `!` fits the height (wide panes get side margins), snapping
  to a whole multiple (1×–3×) when within 12% of one so pixels stay square;
  otherwise it scales fractionally to the exact width. A short pane crops the
  wall, never the floor (bottom-anchored).
- Places: the layout has a copy of the mod for each place, and its `room` option
  hides all but one. Herdr keeps hidden copies alive, so each compares its `place`
  prop with the option and stops when it is not the chosen one.
- Frame swapping: stacked images with `.opacity(i === k ? 1 : 0)`.

To rebuild the assets, run `./install.sh` in the project's repository.
`herdr-app check mods/hawkthorne` validates a change.
