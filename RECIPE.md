# Hawkthorne

Watch your AI agents work, or descend into the darkest timeline, in Greendale's
Study Room F. Along the bottom of your Herdr window, every live agent is a
*Community* character in the pixel art of the fan game *Journey to the Center of
Hawkthorne*: at the study table while it works, under a pulsing red **!** when it
needs you, dancing when it is done, and otherwise up to no good. Three that
finish together start a rave, and one left blocked for twenty minutes turns the
room evil. The same faces sit beside the agents in the sidebar, and the whole
window takes its slate blue and couch orange from the room.

![Hawkthorne](preview.png)

## What you see

Left to right: a sidebar, 268px wide, and the work area. All text is JetBrains
Mono. The desk behind everything is `#2c3842`, terminals are `#262528` with
`#d4d4d4` text, lines are `#52575f`, and the one accent is couch orange,
`#d9734a`. The terminals, the active tab and the room have square corners. There
is no system title bar.

**Sidebar**, top to bottom:

- **Top bar**, 46px: room for the macOS window buttons, and the button that
  folds the sidebar.
- **Spaces**, half of what is left: a *Search or run* field, then each space
  with its colour mark. The selected one has a `#455665` background.
- **Agents**, the other half: a heading with the number of agents, then groups
  *Needs you* (`#f98a7c`), *Done* (`#5fd08c`), *Working* (`#fae95f`) and *Idle*
  (`#909da9`, folded at first). A row has a 22px pixel face with the program's
  icon, 10px, in its lower right corner; the space and the task; how long it has
  been in that state; and a mark for the state.
- **Footer**, 32px: the machine, and the gear for Settings.

**Work area**, top to bottom:

- **Tab bar**, 46px. The active tab is 35px tall, has the terminal's background
  so that it joins it, and a 2px orange line along its top.
- **Terminals**, with a 32px header per pane: program, folder, state. The Files
  and Changes panel, 368px, opens on their right.
- An 8px gap, whose line turns orange when you point at it: drag it to resize.
- **The Study Room**, 300px: blue patterned walls, a purple carpet, a vent on
  the left wall, window blinds, a crooked landscape painting, a door under a
  green arrow, a bookcase, a study table with an old computer at the left, and a
  trash can and two orange couches at the right. At this height you see the
  lower half of the wall; a taller strip shows more of it.

Nameplates in the room are `#2c3842` with a `#52575f` border, a dot in the
colour of the state, and the first 14 characters of the agent's title. Blocked,
working and done agents have one; idle ones don't.

## How it behaves

### What each state looks like in the room

- **Working:** walks to one of the six places around the table and works there,
  reaching over it from behind and the sides, or with its back to you in front.
  It moves at two frames a second. With more than six, the others wait on the
  floor and take the next place that frees up.
- **Blocked:** stops where it is and hops under a red `!` that bobs and pulses.
  It steps aside first if it would stand on somebody. It is drawn over the
  others, unless it stands behind the table.
- **Done:** steps away from the table and dances for 4.6 seconds, then stands.
  When three or more are done, coloured lights come on and all the done and idle
  ones dance for 9 seconds.
- **Idle:** wanders, chats, spars, looks at the wall, mopes, throws paper at the
  trash can, or naps on a couch, one to a cushion. One chat in three has a line
  from the show in its bubble, at most two rows of 16 characters; the others
  show moving dots.
- A new agent comes in through the door. One that ends disappears and frees its
  place.

In the sidebar, working has a spinner, blocked a red **!** badge, done a green
dot and idle a hollow one.

### The acts

Every four to nine minutes the idle characters put on one of twelve acts, one
at a time. Whoever stops being idle drops out at once and is never left hidden.

- Somebody straightens the crooked painting, which opens a stone passage in the
  wall, goes in, and comes back in a puff of smoke. About half of them come back
  in a costume that wears off after three minutes.
- A monkey comes out of the vent, steals a spoon off the table and runs, with
  somebody after it.
- The floor is lava, and the last one to a couch loses.
- A crawl into the vent on the left and back through the door on the right.
- Hide and seek behind the couches and the trash can.
- The pottery wheel, where the first pot always collapses.
- Basketball at the trash can, three shots each.
- Chicken fingers, carried in through the door and mobbed.
- Troy and Abed's handshake; the Dean's entrance in the next of seven outfits;
  "Shut up, Leonard!"; Chang lurking behind the couch. These need the right
  characters to be there and idle.

### The darkest timeline, and the room's theme

- Once an agent has been blocked for 20 minutes, the room dims to about half
  over 2.5 seconds. The `!` of every blocked agent stays lit, and idle
  characters turn into their evil versions. It lifts when nobody has waited that
  long.
- The layout's `theme` option, *Room theme* under Settings > Look, is `none`
  (the default), `christmas`, `halloween`, `paintball`, `space` or `zombie`. A
  theme dresses the seven of the study group in outfits from the game, and
  anyone else with one: Leonard for Paintball, the Dean for Halloween, Chang
  for Zombie. Christmas also has a snowy tree between the door and the bookcase,
  a poinsettia on the door, a snowman by the study table, and a nutcracker
  either side of the door; Halloween a web along the ceiling in each corner and
  three bats on the wing; Paintball purple paint on the walls, the blinds and
  the carpet; Space a star here and there on the wall; Zombie nothing, the game
  having no dead décor. Nothing depends on the date.

### Clicks, keys and hovers

- **Click a character** to go to its agent. For a helper without a pane, it
  opens a peek.
- **Hover over one** for its title, character, state and program.
- **Drag the edge** of the room to resize it, from 160 to 640px.
- **Settings > Look > Study Room** moves the room: *Bottom*, *Top*, or
  *Sidebar*. In the sidebar you see the room from wall to wall, in a panel 130px
  tall (120 to 336). Drag the sidebar's edge to scale it; a shorter panel only
  cuts off the top. There are no nameplates or
  spoken lines there: blocked agents have the `!`, at least 12×14px, and done
  ones a green dot, at least 6px.
- **Settings > Look > Room theme** picks *None*, *Christmas*, *Halloween* or
  *Paintball*. The outfits and the decorations change at once.
- **D**, with the room focused, or *Hawkthorne: toggle demo mode* in the command
  palette, shows seven made-up agents going through every state. Acts then come
  every few seconds. The demo also runs whenever there are no live agents.
- Spaces, tabs, pane headers, Files and Changes work as in Herdr's own layout.

## Built from

### The layout

`layouts/hawkthorne.json`, with the theme `themes/hawkthorne.json`. It started
as Herdr's `main`.

```text
root            row     theme hawkthorne, ui_font JetBrains Mono, titlebar none,
                        traffic_lights [12, 16], background chrome,
                        terminal_padding [6, 18]
  sidebar       column  268px, 44 to 480, resizable false
    sidebar-top       46px, window_drag   hawkthorne-agents {part: "top"}
    sidebar-lists     column, 1px divider, accent on hover
      spaces          weight 1, min 90    hawkthorne-agents {part: "spaces"}
      agents          weight 1, min 90    hawkthorne-agents {part: "agents"}
      study-side      150px, 110 to 336, hidden   hawkthorne {place: "sidebar"}
    sidebar-footer    32px                hawkthorne-agents {part: "foot"}
  work          column  resizable false
    tabs              46px, window_drag   hawkthorne-tabs
    work-split        column, gap 8, 2px clear divider, accent on hover
      study-top       300px, 160 to 640, hidden   hawkthorne {place: "top"}
      work-body       row: the active tab, the hidden 368px Files/Changes panel,
                      and an 8px margin on the right
      study-row       300px, 160 to 640   hawkthorne {place: "bottom"}
    work-bottom       8px
```

The tab block's panes have a 1px gap, a 1px `accent` line on the focused one
unless it is alone, a veil of 0.15 on the others, and a 32px `sheet-pane`
header.

The root's `options.room` is a choice of `top`, `bottom` (the default) and
`sidebar`. Its `set` hides `study-row` and shows `study-top` or `study-side`.
Its `options.theme` is a choice of `none` (the default), `christmas`,
`halloween`, `paintball`, `space` and `zombie`. It sets nothing in the layout:
the mod reads it with `layoutOptions()`.

### The mods

- **`hawkthorne`**: the Study Room. Its prop `place` is `top`, `bottom` or
  `sidebar`; `sidebar` fits its width in. Without `place` it always shows.
  - `main.js` draws the room and the characters, back to front.
  - `fsm.js` decides what each character does: places, walks around the
    furniture, chats, and the steps of an act.
  - `room.js` has every position in the room, `acts.js` the acts, `scene.js` the
    monkey and the state of the show, `looks.js` the costumes and the theme,
    `cast.js` who plays whom, `phrases.js` the lines, `people.js` the list of
    agents, `plates.js` the nameplates, `sprites.js` and `picture.js` the
    drawing, and `demo.js` the demo.
- **`hawkthorne-agents`**: the Greendale sidebar based on Herdr's `sheet-side`.
  `main.js` applies the palette to all four panels. `agents.js` uses the
  cast from `faces.js` for party cards, helper portraits and the folded rail.
  Keep both files in sync with the patches in `tools/patch-herdr.mjs`.
- **`hawkthorne-tabs`**: a copy of `sheet-tabs`. In `main.js` the active tab
  loses `.rounded_t(9)` and its two curved feet, and gets
  `.border_t(2).border_color(t.accent)`.

From Herdr itself: `sheet-side`, `sheet-pane`, `files` and `changes`, and the
menus and popups that the two copies open, such as `sheet-tabs`.

### Herdr functions and commands

The Study Room uses `agents`, `terminals`, `theme`, `window`, `checking`,
`props`, `layoutOptions`, `shared`, `setShared`, `nextCommand` and `run`, and
runs `agent.focus {terminal}` and `terminal.peek {terminal}`. It keeps
`shared("hawkthorne.cast")`, `{address: character}`, for the faces in the
sidebar, and `shared("hawkthorne.demo")`. It runs no programs, and reads no
files or network.

The two copies do what Herdr's originals do. `hawkthorne-agents` runs `hc` to
label terminals and list machines, and `git` to read branches and worktrees.

### The room, for a fresh build

Everything is in the game's pixels, in a 696×336 room. The strip scales it to
its width, between 1× and 3×, and keeps the floor at the bottom, so a short
strip cuts off wall. In the sidebar the room is as wide as the panel.

- **Floor and furniture:** table at (112, 248), 74×54; computer at (140, 246);
  door at (468, 306); trash can at (455, 289); two 70×35 couches from (500,
  271); painting at (316, 190), drawn at half size; passage at (368, 192).
- **Places at the table**, where the feet go: (130, 266), (174, 285), (126,
  316), (100, 290), (166, 266), (152, 316).
- **Standing spots:** y 320 at x 290, 335, 380, 425, 520, 565 and 610; y 262 at
  x 290, 335, 380, 425, 535 and 605; and (485, 258). Naps are at (535, 290) and
  (605, 290).
- **Characters** are 48×48 frames with the feet at (24, 48). They walk at 62px a
  second, by a native `transition` on `left` and `top`.
- **Cast:** Jeff, Britta, Abed, Troy, Annie, Shirley, Pierce, the Dean, Chang,
  Leonard, Garrett, Fat Neil and Vicki, picked by a hash of the agent's address.
  An agent keeps its character, and nobody appears twice until there are more
  than 13.

### The art

All of it is from [Journey to the Center of
Hawkthorne](https://github.com/hawkthorne/hawkthorne-journey), at commit
`158021f53198dbbb0b7363970ab198057a982229`. It is licensed CC BY-NC and **isn't
in this repository**. `sh tools/build-art.sh` fetches the game, about 180 MB,
and builds some 3,100 small PNG files into the installed mod. It needs git and
Node (built with Node 26) and nothing from npm.

- The room is `src/maps/studyroom.tmx`, 29×14 tiles of 24px, with the tileset
  `greendale-interior.png`. Rows 1 to 12 move up by one, and two rows of plain
  carpet go below them.
- Characters are `src/images/characters/<name>/<costume>.png`, a grid of 12×16
  frames; `src/character_map.json` says which frames make up each animation.
- The decorations are cut from `src/images/tilesets/winter-wonderland.png` (the
  tree, poinsettia, snowman and nutcrackers), `src/images/splatters.png`,
  `src/images/spiderweb.png`, and the third of the five frames in
  `src/images/enemies/bat.png`.

## Watch out

- **Build the art before anything else.** Without it, `hawkthorne` fails its
  check, as `assets/characters/data.js` is missing, and the sidebar has no
  faces.
- **Copy the theme as well.** The layout names `themes/hawkthorne.json`, which
  is easy to miss next to `layouts/` and `mods/`.
- **Renaming a mod breaks paths.** `tools/` builds into
  `~/.config/herdr-app/mods/hawkthorne`, and image paths in `hawkthorne` and
  `faces.js` start with `mods/hawkthorne/`.
- **The two copies age.** They are Herdr 0.1.21's code. If one fails its check
  after an update, copy `sheet-side` or `sheet-tabs` again and redo the changes
  above.
- **`shared()` gives `null`, not `undefined`,** for a value nobody has set. A
  default parameter doesn't catch that, and it breaks the room on a fresh
  machine, at the first live agent.
- **Every redraw of a mod redraws the whole window.** One 100ms timer runs while
  the window shows, and it asks for a redraw only when something visible
  changes. A settled worker costs about two a second.
- **Animation limits:** a `loop` shorter than 100ms is an error, and a
  `transition` animates only what changes after the element exists, so a
  character who appears mid-walk is first drawn where the walk starts.
- **Image edges:** Herdr smooths images into their neighbours. Every image has a
  1px transparent border, which the mod clips off.
- **Three copies of the room exist**, one per position, and Herdr keeps hidden
  ones alive. Each compares its `place` with `layoutOptions().room`, and stops
  when it isn't the chosen one.
- Where the room goes, and its theme, are the layout's only options. Pane gaps,
  Space marks, Helpers and the Sidebar button, which Herdr's own layout offers
  under Look, are not there.
- **A choice has two to six values.** Herdr's limit: the theme has four, so two
  more fit, and then it needs a second option.
- Helpers without a pane never bring on the darkest timeline, since Herdr
  doesn't say how long those have been blocked.
- It was built and used on macOS only.

## Done when

- `herdr-app check` passes for `mods/hawkthorne`, `mods/hawkthorne-agents` and
  `mods/hawkthorne-tabs`.
- `herdr-app do layout.switch '{"name":"hawkthorne"}'` shows the window above,
  and `herdr-app status` has an empty `errors` list.
- With no agents, seven demo characters move about and change state.
- A live agent gets one character in the room and the same face in the sidebar,
  also on a machine where the layout has never run.
- When that agent works, its character goes to the table. When it is blocked, a
  red `!` pulses over it. When it finishes, it dances.
- Clicking the character goes to the agent's pane.
- Settings > Look > Study Room moves the room to the top and into the sidebar,
  and only one is ever on show.
- Settings > Look > Room theme dresses the study group and the room: each of
  *Christmas*, *Halloween* and *Paintball* changes both at once, and *None*
  leaves them as they are, in any month.
- The room can be dragged between 160 and 640px, and its floor stays in view.
- Nobody sleeps on the floor.
