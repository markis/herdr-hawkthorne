# Hawkthorne

![Herdr-Hawkthorne: your AI coding study group. Troy and Abed at a computer, beside a Herdr window with the Study Room in it](preview.png)

**Watch your AI agents work, or descend into the darkest timeline, in
Greendale's Study Room F.**

Hawkthorne is a [Herdr](https://herdr.dev) layout that turns your live agents
into pixel-art *Community* characters. Working agents take a place at the study
table, and one that needs you hops under a red `!`. Three that finish together
start a rave. Idle ones play the floor is lava or chase a monkey that steals
spoons. Leave an agent blocked for twenty minutes and the room turns evil.

![Agents work at the study table while a monkey steals a spoon. A click on Jeff, under a red exclamation mark, opens his terminal. Then everyone dances, and at last the room goes dark and the others turn evil](docs/demo.gif)

*Staged with made-up agents. Artwork © [Project
Hawkthorne](https://github.com/hawkthorne/hawkthorne-journey) contributors, CC
BY-NC. The mod is named after their game, but is not the game itself.*

## Try it

You need Herdr, opened at least once, and Git, Node and rsync. The installer
fetches the game's art, about 180 MB.

```sh
git clone https://github.com/markis/herdr-hawkthorne
cd herdr-hawkthorne
./install.sh
herdr-app do layout.switch '{"name":"hawkthorne"}'
```

No agents running? The study group shows up anyway, as a demo.

## Greendale RPG sidebar

The **Study Group** list shows live agents, not the demo cast. Each card
shows the character from the room, the task, status and time in that state.
Gold marks the focused pane. The red `!` count tells you how many agents
need input. Click a card to focus its pane or hover to pin it.

Use the sort button to group by space or priority. Fold the sidebar for a
portrait rail, or pick **Study Room → Sidebar** in Settings → Look to put
the room under the party. Agents without a character keep their program icon.

## What it is

- **working** — the agent takes one of six places around the study table and
  works at it, reaching over it or with its back to you
- **blocked** — stands up and hops with a pulsing red `!`
- **done** — walks to a clear spot and celebrates with a dance; three or more
  done at once triggers a rave
- **idle** — wanders the floor, chats with other idle agents, spars, gazes at
  the wall fixtures, mopes, plays trashketball at the trash can, or naps on
  the couch

When an agent is closed, its character walks out of the door.

Every few minutes the idle ones put on a little scene, one at a time:

- someone straightens the crooked painting, which opens a secret passage, as in
  the game, and slips away for a while. There are potions in there: some come
  back as something else for a few minutes
- a monkey comes out of the vent, steals a spoon off the table and runs, with
  someone after it
- the floor is lava, and the last one to a couch loses
- someone crawls into the vent and comes back through the door
- hide and seek, behind the couches and the trash can
- a go at the pottery wheel, a round of basketball at the trash can, or chicken
  fingers for everyone
- Troy and Abed do their handshake, the Dean makes an entrance in yet another
  outfit, Leonard is told to shut up, or Chang lurks behind the couch

Settings → Look → **Room theme** dresses the Study Room and the study group. It
is *None* until you choose one:

- **Christmas**: Christmas outfits, a tree by the bookshelf, a poinsettia over
  the door, a snowman by the study table and a nutcracker either side of the
  door
- **Halloween**: Halloween outfits such as a skeleton, Batman and a werewolf,
  cobwebs in the top corners and bats on the wing
- **Paintball**: paint splattered on the walls, the blinds and the carpet, and
  the group in its paintball outfits
- **Space**: astronaut outfits for those the game dressed for it, and stars on
  the wall
- **Zombie**: the group in zombie outfits, Chang included; the game hangs no
  dead décor, so the room stays as it is

An agent that has been blocked for twenty minutes brings on the darkest
timeline: the room goes dark around it and idle characters turn evil, until you
see to it.

Click a character to focus that agent's pane; hover for details. `D` (with
the pane focused), the command palette, or `herdr-app do
hawkthorne.demo` toggles demo mode, which also runs on its own
whenever no live agents exist.

In the Hawkthorne layout, Settings → Look → **Study Room** moves the room: below
the terminals, above them, or into the sidebar. There you see the room from
wall to wall: drag the sidebar's edge to make it larger or smaller. A shorter
panel only cuts off the top. Blocked agents have their `!`, done ones a green
dot, and names show when you hover.

## Repo layout

The folders are laid out like `~/.config/herdr-app`, as Herdr wants for a layout
to share. [RECIPE.md](RECIPE.md) describes the layout so that an agent can build
it from scratch, and `preview.png` shows it.

- `mods/hawkthorne/` — the Study Room: the mod's source, which `install.sh`
  syncs into `~/.config/herdr-app/mods/hawkthorne/`
- `layouts/hawkthorne.json` — the layout: the default Herdr window (sidebar +
  tab bar) with the Study Room as a strip below or above the terminals, or
  whole in the sidebar
- `themes/hawkthorne.json` — the layout's colours, taken from the room art
- `mods/hawkthorne-agents/` and `mods/hawkthorne-tabs/` — lightly patched copies
  of Herdr's own sidebar and tab bar, for those who copy the folders by hand.
  `faces.js` supplies the sidebar palette, character names and portraits.
  Each folder is standalone, so both carry Herdr's identical `sidebar.js`; the
  tests fail if those copies drift
- `vendor/hawkthorne-journey` — the game itself, as a git submodule pinned to
  one commit: the sprite sheets, animations, props and `studyroom.tmx` the tools
  read
- `tools/` — Node (built-ins only, no npm):
  - `build-art.sh` — fetches the game if it is missing, and runs the next two
  - `extract-frames.mjs` — crops 48×48 character cells per pose and writes
    `data.js` into the mod
  - `bake-room.mjs` — composes the room background from the tmx tile layers
    (with the back wall pushed one tile row further back) and prepares props.
    Every baked image gets a 1px transparent border that the mod's `picture.js`
    clips off, so Herdr's smoothing has no neighbouring image to pick up
  - `png.mjs`, `source.mjs` — a dependency-free PNG codec, and where the game's
    files are
  - `patch-herdr.mjs` — builds the mods `hawkthorne-agents` and
    `hawkthorne-tabs` by patching the installed Herdr's own; run it again after
    a Herdr update. It stops with an error, changing nothing, if Herdr's code no
    longer matches. `install.sh` runs it; `mise run copy-herdr-mods` then
    updates the copies in `mods/`

## Install / iterate

Clone with `--recurse-submodules --shallow-submodules`, or let `install.sh`
fetch the game (about 180 MB on disk).

```sh
./install.sh          # code + layout + regenerate assets + herdr-app check
herdr-app do layout.switch '{"name":"hawkthorne"}'  # open the layout
```

The Study Room shows only in the Hawkthorne layout, and in any of your own that
you add it to.

herdr-app hot-reloads the mod on every file save, so editing files directly
in `~/.config/herdr-app/mods/hawkthorne/` gives instant feedback;
copy changes back into `mods/hawkthorne/` to commit them. Do that before you run
`install.sh` again: it overwrites your edits there, and deletes files you added.

## Test

```sh
node --import ./test/setup.mjs --test test/*.test.mjs
```

Runs the mod's logic under plain Node with the host modules stubbed.

## Lint

The linters are pinned in `.config/mise.toml` and run by
[hk](https://hk.jdx.dev) from `.config/hk.pkl`. Oxlint also caps each
function's cyclomatic complexity at 15. Renovate updates the pins and
merges its pull requests once the checks pass (`.github/renovate.json5`).

```sh
mise trust && mise install            # once: get the tools
mise x -- hk install --legacy --mise  # once: lint staged files on every commit
mise x -- hk check --all              # lint everything
mise x -- hk fix --all                # apply the fixes the linters can make
```

`--legacy` installs a hook script, which every Git runs. Git before 2.54, such
as Apple's, silently skips the newer kind.

GitHub Actions runs the same linters, and the tests, on every push and pull
request to `main`.

### Types

The mod and the build tools are plain JavaScript, since Herdr and Node run them
as they are, with their types in comments. `tsc` is one of the linters above: it
checks them and builds nothing. `type-coverage`, another one, allows no `any`,
written or inferred. The shapes are in `types/hawkthorne.d.ts`.
`types/herdr.d.ts` covers the part of Herdr the mod uses. After updating Herdr,
or using more of it, compare that with the real thing:

```sh
mise run typecheck-herdr
```

## Licensing

The code in this repo is under the [MIT License](LICENSE). That does not cover
the game's art, or `mods/hawkthorne-agents` and `mods/hawkthorne-tabs` apart
from `faces.js`: those are copies of Herdr's own mods, and remain Herdr's.

Apart from `docs/demo.gif` and `preview.png`, none of that art is in this
repo. It comes from the submodule, and the tools bake it on your machine. It is
© Project Hawkthorne contributors and **CC BY-NC**: non-commercial use only,
with credit. That also covers the baked files in your mods folder and any
screenshots, including those here. See `mods/hawkthorne/ATTRIBUTION.md`. The
game's code is MIT; none of it is copied here.
