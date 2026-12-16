# Build `hawkthorne-study-room` — a Herdr mod + optional layout

Build a custom mod and optional layout for herdr-app, installed under `~/.config/herdr-app`:

- `mods/hawkthorne-study-room/` — the mod
- `layouts/hawkthorne-study-room.json` — an optional layout pairing it with terminal/agent panes

The mod turns my live Herdr agents into characters from *Community*, rendered in the pixel-art style of *Journey to the Center of Hawkthorne* (https://projecthawkthorne.com/), hanging out and working inside Greendale's Study Room F.

---

### Phase 0: Platform rules — read before writing anything

herdr-app mods are **not web pages**. There is no HTML, CSS, DOM, or `<canvas>`, and no `requestAnimationFrame`, `setTimeout`, or `setInterval`. Mods are GPUI views built from chained builders (`div()`, `h_flex()`, `v_flex()`, `image()`, `svg()`) imported from `gpui-kit`, plus live data and commands from `herdr`. Every part of this brief assumes that model — if you catch yourself reaching for canvas or CSS concepts, stop and re-read AGENTS.md. Non-negotiable rules from AGENTS.md:

- `main.js` default-exports a `class extends View`. `init(props, cx)` runs once; `render(cx)` describes the UI and re-runs automatically whenever Herdr's live data changes (spaces, agents, terminals, focus, theme). Don't poll or subscribe — just read the live data in `render`.
- Never keep a `cx` for later — every callback gets its own. Slow work goes through `cx.spawn(async (cx) => …)`; no top-level `await`.
- **Animate natively, never with a timer.** `.transition(...)` for changes, `.loop(...)` (opacity, width, height, left, top), `.frames(...)`, `.spin(...)`. Timers (`cx.timer.every`) are for data, as rarely as what's shown changes.
- Instance state lives in `init`, never at module top level (module code runs once per source version, shared by all copies).
- Guard first-run work with `if (checking()) return;` (`checking` from `herdr`) — `init()` also runs during `herdr-app check`, which warns on `exec`/writes there.
- Size the view with `.id("root").on_size_change((size, cx) => …)`; pause anything periodic when `window()?.visible` is false; use `theme()` colors (including the built-in `working`, `blocked`, `done`, `idle` status colors).
- Cleanup goes in an optional `async close(cx)`.
- Verify with `herdr-app check ~/.config/herdr-app/mods/hawkthorne-study-room` after every change (nonzero exit gives the exact error). Saving any file hot-reloads every copy of the mod in place.

---

### Phase 1: Discovery (do this before writing app code)

1. Read `~/.config/herdr-app/AGENTS.md` end to end — the mod lifecycle, `mod.json` fields (`place`, `size`, `focusable`, `palette`), layout JSON schema, and the `herdr` module API. Then read `~/.config/herdr-app/herdr.d.ts` fully and the relevant parts of `~/.config/herdr-app/gpui-kit.d.ts`.
2. Study the newly installed mods for conventions — these are the primary references, ahead of anything on GitHub:
   - **`mods/world-of-codecraft`** — the closest existing precedent: a pixel-art fantasy village where each live agent is a hero (working = at its class building, blocked = flashing `!` + red ring, done = halo, idle = campfire). Read `place.js` (the scene), `demo.js`, `kit.js`, `lieux.js` (spots/roads), and its `main.js` role pattern before designing anything. It also settles several platform questions with working code — treat these as established:
     - Absolute positioning: `div().absolute().left(x).top(y)`; Z-order via render order plus baked "front cut-outs" (its `FRONTS`) so units can pass behind props.
     - Movement: native `left`/`top` transitions between spots; walking follows a route polyline, and the walk animation direction is picked per-step.
     - Frame-by-frame character animation: **one shared `cx.timer.every` at ~10 fps that runs only while a visible unit is moving** (with an "only the selected unit" CPU fallback flag). `.frames()` is text-only; images animate either by swapping sources on that shared timer or by crossfading two frames with `.loop("opacity")` (see its ravens).
     - Static scenery is **baked offline** (`tools/bake_world.py`) into a few large day/night images; only units, markers and effects are live elements. Mirror this: bake Study Room F's walls/table/couches, keep only characters and props live.
     - Walk frames are extracted per direction (`walk_dl`, `walk_ur` + mirrors) rather than flipped at runtime.
     - Demo mode via `props.demo` on a layout block (`demo.js`): demo spaces/agents with generic names, safe for screenshots.
     - One mod, several roles via `props.role` (and during `herdr-app check`, with no role, it renders every role at once so the check covers them all).
     - A `KEYS.json` snippet for keybindings (`layout.toggle` on named layout blocks, plus its own `world-of-codecraft.mode` command).
   - **`mods/company-*`** — a full themed suite: note `"overlay": { "kind": "dialog", "frame": "none", "width", "height" }` in `mod.json` for frameless dialogs (see `company-music`, "Pixel MusicBox") and `cx.bind_keys` for hotkeys.
   - **`mods/win98`** — art generated by code (`art/generate.ts`, `art/sheet.ts`) plus PNGs/SVGs in `img/`; another precedent for pixel-styled UI.
3. Platform answers already confirmed from `world-of-codecraft`'s working code (no need to rediscover — but record them in RECIPE.md):
   - **Click-to-focus:** `run("agent.focus", { terminal: a.address })` for an agent (its `place.js` line ~250), or `run("pane.focus", { pane })` when you have a pane. AGENTS.md's `run("pane.focus", {terminal: …})` also exists; prefer what `place.js` actually uses.
   - **Scaling:** avoid fractional scaling entirely — bake at the pixel size you render (world-of-codecraft bakes day/night worlds at one fixed size and sizes images with exact `.w(n).h(n)` px). If the mod wants multiple scales, pre-bake per integer scale like its per-direction frames.
   - **Frame swapping without re-rendering:** its technique of stacking all frames absolutely and toggling `.opacity(i === k ? 1 : 0)` per frame (driven by the shared timer) is worth copying for character walk cycles.
   - Remaining empirical check: confirm `image()` behavior at the pane sizes you actually ship, and visually sanity-check a few sprite coordinates against a sheet (open one in an image viewer).

---

### Phase 2: Assets & licensing (pre-extracted offline)

1. The Hawkthorne repo layout — **verified, and the needed source assets are already pulled into `assets-src/` in this project** (no re-downloading needed; re-fetch only if you need extra costumes):
   - Sheets: `assets-src/characters/<name>/base.png` — all exactly **576×768 px, a 12×16 grid of 48×48 frames** (confirmed in `character.lua`: `anim8.newGrid(48, 48, …)`). The game renders them nearest-neighbor (`setFilter('nearest','nearest')`).
   - Shared default animations: `assets-src/character_map.json` (from `src/character_map.json`). Quad syntax is anim8's: `"2-4,1"` = columns 2–4 of row 1, rows are 1-based, most states have `left`/`right` variants, `[mode, quads, frameDuration]` with mode `"once"` or `"loop"`.
   - Per-character data: `assets-src/characters/<name>/character.json` — a `costumes` list (each names a sheet; `base` is canonical), a `bbox` (Jeff: `width: 14, height: 41, x: 17, y: 7` — the collision box inside the 48×48 frame; useful for seat alignment), and animation *overrides* that win over `character_map.json` (see the merge in `character.lua`).
   - Each character also has `overworld.png` in `assets-src/` (the chibi 4-directional walking style; all 108 px tall). Side-view base sheets remain the default choice, but look at one before committing.
   - The default animation inventory (from `character_map.json`) that matters for this mod: `idle` (1,1/2), `walk` (2‑4,1/2 @ 0.16s), `jump` (1,3/4), `interact` (11‑12,3/4), `gazeidle`/`gazewalk` (8,2 / 9‑10,2), `kneel` (11,5/6), `rest` (4,13/14 — a seated pose), `dance` (5-frame loop), `depressed` (7,1/2), `hurt` (4,3/4), `towards` (8,1 — walking toward the camera), plus a `warp` spawn animation using the separate `beam.png` per character. Verify a handful of these against a sheet before baking them into the manifest — **do not guess past what the map and PNG headers prove**.
2. Because GPUI `image()` loads whole files and cannot crop at runtime, write `tools/extract-frames.mjs` — a one-time extraction script (plain Node, no npm dependencies, or documented ImageMagick/sips commands) that crops every needed frame from the sheets into individual PNGs:
   `assets/characters/<name>/<pose>-<direction>/<frame>.png` at their exact pixel size (optionally pre-scaled per integer scale factor, per your Phase 1 scaling findings). Extract each facing direction the scene needs (GPUI can't mirror at runtime; `world-of-codecraft` does the same with its `walk_dl`/`walk_ur` + mirror frames).
   Also write `tools/bake-room.mjs` — but don't draw a room from scratch: **the game already ships Study Room F**, and it's pulled into this project:
   - `assets-src/studyroom.tmx` — the canonical map (Tiled XML): a 29×14-tile room of 24×24 tiles (696×336 px base size), layers `background`, `side walls`, `accents bg` (zlib+base64 tile data — decode with Node's built-in `zlib`), prop sprites with placement coordinates and `depth` values, a `studyroomMainDoor` to the hallway, a vent, and `floorspace` polygons defining the walkable area and standing depths.
   - `assets-src/room/` — the room art the map references: `greendale-interior.png` (the 264×144 tileset), plus `table.png` (74×54), `couch.png`, `chairs.png`, `plant.png`, `tallplant.png`.
   `tools/bake-room.mjs` should decode the tmx layers, stamp the tileset, place the props at the map's coordinates, and emit the baked room + front cut-outs — the same bake-the-static-world approach as `world-of-codecraft`'s `tools/bake_world.py`, but with authentic art. The tmx's `depth` properties on props (table 28, plant 17, couch 3) and floorspace heights are the game's own Z-order spec — port them directly.
   (Optional flourish, very on-theme: characters have dozens of canonical costumes — e.g. Jeff's `darkest` or `zombie` — usable as visual status variants, like a "Darkest Timeline" costume for blocked agents.)
3. Cast, in priority order: Jeff, Britta, Abed, Troy, Annie, Shirley, Pierce; overflow: Dean Pelton, Chang, then Leonard, Garrett, Fat Neil, Vicki (the repo defines 20+ characters).
4. Poses needed per character: `idle`, `walk`, `jump`, `rest` (seated), `interact`, `dance`, `depressed` — cross-checked against `character_map.json` (plus any per-character overrides in each `character.json`). Record in `assets/characters/manifest.json`: source sheet path, frame dimensions (48×48), and exact frame indices per pose per character.
5. `ATTRIBUTION.md`: credit Project Hawkthorne contributors, link https://github.com/hawkthorne/hawkthorne-journey, and state that artwork/audio are **CC BY-NC 3.0** (non-commercial) while the game code is MIT.
6. All assets must live under `mods/hawkthorne-study-room/assets/` to be referenceable as `image("mods/hawkthorne-study-room/assets/…")`. Commit the extracted frames; the mod must not download anything at runtime.

---

### Phase 3: Visual design & platformer feel (slot choreography, not physics)

Render Study Room F **from the game's own canonical map** (`assets-src/studyroom.tmx`: 29×14 tiles of 24 px, door to the hallway, table + chairs + couch + plants) rather than inventing a floor plan — creative liberties are welcome where the map is sparse (window, whiteboard, clock, extra couch on the opposite side by flipping `couch.png` at bake time), but the table/couch/chair placement and walkable floorspace should stay recognizable. Compose it as layered elements in strict render order:

1. Background: the tmx `background`/`side walls`/`accents bg` tile layers (Greendale walls, window, whiteboard — use whatever the tileset offers)
2. Back chairs, couch and plants (prop sprites at their tmx coordinates)
3. Characters behind the table / on couches
4. Study table surface, with pixel-art laptops/books/papers at working characters' seats
5. Characters in front of the table and wandering the foreground
6. Overhead UI: nameplates, status indicators, tooltips

**Scaling:** the base room is 696×336; derive an integer scale factor from the `on_size_change` size and lay out all slots/geometry from it, so the scene stays crisp and reflows when the pane resizes.

**Movement model — choreographed slots, platformer cosmetics** (this is the pattern `mods/world-of-codecraft/place.js` already ships; follow its implementation):
- The room is a graph of named slots: the door (the tmx's `studyroomMainDoor`), floor waypoints (inside the `floorspace` polygons), table seats (back and front rows), couch cushions, standing spots. Derive the walkable area from the floorspace polygons rather than inventing one.
- Characters move between slots with native `.transition()` on `left`/`top`; a "hop" (jumping onto a couch cushion, celebrating) is a two-phase transition or `.loop()` on `top` — cosmetic, gravity-flavored timing rather than simulated physics.
- Walk-cycle frames advance on **one shared data timer at ~10 fps that exists only while at least one character is visibly moving and `window()?.visible`** — the exact shape `world-of-codecraft` uses (see its `TICK`). Pick the walk animation per step from the movement direction. No continuous render loop exists or is wanted.
- Z-order: render order for characters, plus baked room "front cut-outs" (like its `FRONTS`) so a character can genuinely pass behind the table or a couch.
- Personality: per-character speed multipliers, occasional idle blink/turn frames, small per-slot jitter so no two characters land on the same pixels.

---

### Phase 4: Herdr agent integration & behavior

Map each live agent deterministically (stable hash of its terminal/agent ID) to a character, so an agent keeps its character across renders and sessions; persist the mapping in `localStorage` if it helps stability. `agents()` entries carry `status: "working" | "blocked" | "done" | "idle"`, plus space, tab, pane, app, and `since`.

FSM driven by that status (pose suggestions from the verified `character_map.json` inventory — confirm visually before finalizing):

- **working:** claim a free seat around the central table, travel there (`walk`), sit at the table in an `interact`/`gazeidle` pose with a laptop/book prop at the seat.
- **blocked:** stand up at their spot, perform an attention hop (native loop), and show a pulsing pixel `!`/speech bubble in `theme().blocked` above them; the character's `depressed` (or `hurt`) pose sells the mood.
- **done:** a brief celebratory jump, then relaxed idle behavior; the 5-frame `dance` loop is the natural celebration. (Note: "done" becomes "idle" once the agent is looked at on any Herdr client — handle that transition gracefully.)
- **idle:** leave the table and cycle on randomized timers between (1) wandering floor waypoints with pauses, (2) walking to a side couch, hopping onto an open cushion and using the `rest` pose (seated), (3) standing or remaining seated doing nothing.
- **spawning/exiting:** a new agent can enter with the `warp` treatment (the per-character `beam.png` exists for exactly this) or walk in through the door; an exited agent walks out (or plays `dead`) and frees its seat/couch slot.
- With more active agents than characters, wrap to the overflow cast (Leonard, Garrett, Fat Neil, Vicki — sheets already in `assets-src/`), then cap and list the rest in a compact roster line.

**Interactivity:**
- `.on_click` a character's bounds → focus that agent's pane (the Phase 1 command).
- `.on_hover` → subtle highlight plus a tooltip div: agent name, assigned character, status, app.
- Nameplates near each character, auto-hidden below a minimum pane size.

---

### Phase 5: Code structure & deliverables

```
mods/hawkthorne-study-room/
  mod.json              { "place": "bottom", "size": 240,
                          "focusable": true, "title": "Study Room F",
                          "palette": [ entry toggling demo mode ] }
  main.js               the View: live agent wiring (read agents() in render),
                        character assignment, click/hover handling, resize
  room.js               room geometry, slot graph & claim management, scale
                        factor, layered scene composition
  sprites.js            manifest lookup, frame stepper, walk-direction picker
  fsm.js                character state machine + choreography/idle timers
  assets/characters/…   extracted PNG frames (per facing direction) + manifest.json
  assets/room/          the baked static room (walls, window, whiteboard,
                        bookshelves, table, couches, front cut-outs), like
                        world-of-codecraft's baked world
  tools/extract-frames.mjs   crops character frames from the Hawkthorne sheets,
                        per pose and per facing direction
  tools/bake-room.mjs        composes the static Study Room F layers into
                        baked images (+ front cut-outs) from the same art
  ATTRIBUTION.md
  RECIPE.md             what it is, how to activate, controls, Phase 1 answers
layouts/hawkthorne-study-room.json   optional layout, strictly per AGENTS.md's
                                     schema, pairing the mod with terminal panes
```

Facing is handled at extraction time, exactly like `world-of-codecraft`'s `walk_dl`/`walk_ur` + mirrors: **no runtime mirroring exists in GPUI**, so `tools/extract-frames.mjs` emits each frame per facing direction. Consider a `props.role` pattern (like `world-of-codecraft`'s `fronton`/`tableau`/`place`/`pane`) if the mod later wants a matching pane-header or sidebar variant — and render every role at once when `props()` is empty so `herdr-app check` covers them all.

---

### Phase 6: Verification

1. `herdr-app check ~/.config/herdr-app/mods/hawkthorne-study-room` exits clean; no console errors; every asset path loads (no missing or misaligned frames).
2. Demo mode: active automatically when `agents()` is empty, toggleable via the `mod.json` palette entry (and `D` when the mod has keyboard focus via `focusable`/`on_key_down`), and supported as a layout block with `props.demo` — the three-way pattern `world-of-codecraft` uses (its `demo.js` supplies generic demo spaces/agents so previews never show real project names). It spawns 4–6 mock agents cycling through working/blocked/done/idle to exercise table gathering, couch hops, wandering, Z-ordering, and click handling immediately.
3. Confirm timers pause when the pane/window is hidden (`window()?.visible`), and `close(cx)` cleans up cleanly across layout switches.
4. Finish with a short RECIPE.md summary: how to activate the layout/mod in herdr-app, the controls (demo mode, nameplate hiding), and the recorded Phase 1 findings.
