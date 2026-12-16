#!/bin/sh
# Installs the Hawkthorne mod into herdr-app: copies the mod code and theme,
# regenerates the mod's assets (character cells, data.js, the baked room and
# props) from the game's own files (a submodule, fetched if missing), builds the
# Agents list from Herdr's own sidebar, and then copies the layout that uses them.
set -e
cd "$(dirname "$0")"

[ -d vendor/hawkthorne-journey/src ] || git submodule update --init vendor/hawkthorne-journey

MOD="$HOME/.config/herdr-app/mods/hawkthorne"
LAYOUTS="$HOME/.config/herdr-app/layouts"
THEMES="$HOME/.config/herdr-app/themes"

mkdir -p "$MOD/assets" "$LAYOUTS" "$THEMES"
rsync -a mod/ "$MOD/"
cp theme/hawkthorne.json "$THEMES/"

node tools/extract-frames.mjs
node tools/bake-room.mjs
node tools/make-sidebar.mjs
cp layout/hawkthorne.json "$LAYOUTS/"

herdr-app check "$MOD"
echo "installed: $MOD"
