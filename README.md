# Hawkthorne

Your live Herdr agents as *Community* characters in the pixel-art style of
*Journey to the Center of Hawkthorne*, hanging out in Greendale's Study Room F.
A [herdr-app](https://herdr.dev) mod, named after the game but not the game itself.

![Study Room F: agents working at the tables, one blocked under a red exclamation mark, others walking and standing around](docs/screenshot.png)

*Demo mode. Artwork © [Project Hawkthorne](https://github.com/hawkthorne/hawkthorne-journey)
contributors, CC BY-NC.*

## What it is

- **working** — the agent claims a gazette table along the back wall, stands
  facing it, and plays the game's climbing animation (arms over the surface,
  back to you) with a laptop in front of them
- **blocked** — stands up and hops with a pulsing red `!`
- **done** — walks to a clear spot and celebrates with a dance; three or more
  done at once triggers a rave
- **idle** — wanders the floor, chats with other idle agents, spars, gazes at
  the wall fixtures, mopes, plays trashketball at the trash can, or naps on
  the couch (walking around it, never over it)

Click a character to focus that agent's pane; hover for details. `D` (with
the pane focused), the command palette, or `herdr-app do
hawkthorne.demo` toggles demo mode, which also runs on its own
whenever no live agents exist.

## Repo layout

- `mod/` — the mod's source (JS, mod.json, RECIPE.md, ATTRIBUTION.md);
  `install.sh` syncs it into `~/.config/herdr-app/mods/hawkthorne/`
- `layout/hawkthorne.json` — the optional layout: the default
  Herdr window (sidebar + tab bar) with the Study Room as a bottom strip
- `theme/hawkthorne.json` — the layout's colours, taken from the room art
- `sidebar/faces.js` — puts each agent's character in the Agents list
- `vendor/hawkthorne-journey` — the game itself, as a git submodule pinned to one
  commit: the sprite sheets, animations, props and `studyroom.tmx` the tools read
- `tools/` — Node (built-ins only, no npm):
  - `extract-frames.mjs` — crops 48×48 character cells per pose and writes
    `data.js` + `manifest.json` into the mod
  - `bake-room.mjs` — composes the room background from the tmx tile layers
    (with the back wall pushed one tile row further back) and prepares props.
    Every baked image gets a 1px transparent border that `mod/picture.js` clips
    off, so Herdr's smoothing has no neighbouring image to pick up
  - `sit-poses.mjs`, `png.mjs` — the composed-sit experiment and the
    dependency-free PNG codec
  - `make-sidebar.mjs` — builds the mod `hawkthorne-agents` by patching the
    installed Herdr's own `sheet-side`; run it again after a Herdr update. It
    stops with an error if Herdr's code no longer matches
- `PROMPT.md` — the original build brief
- `verify.html` — sprite-sheet verifier (open in a browser)

## Install / iterate

Clone with `--recurse-submodules --shallow-submodules`, or let `install.sh`
fetch the game (about 180 MB on disk).

```sh
./install.sh          # code + layout + regenerate assets + herdr-app check
```

herdr-app hot-reloads the mod on every file save, so editing files directly
in `~/.config/herdr-app/mods/hawkthorne/` gives instant feedback;
copy changes back into `mod/` to commit them.

## Test

```sh
node --import ./test/setup.mjs --test test/*.test.mjs
```

Runs the mod's logic under plain Node with the host modules stubbed.

## Licensing

The code in this repo is under the [MIT License](LICENSE). That does not cover
the game's art.

Apart from the screenshot above, none of that art is in this repo. It comes from
the submodule, and the tools bake it on your machine. It is © Project Hawkthorne
contributors and **CC BY-NC**: non-commercial use only, with credit. That also
covers the baked files in your mods folder and any screenshots, including the one
here. See `mod/ATTRIBUTION.md`. The game's code is MIT; none of it is copied here.
