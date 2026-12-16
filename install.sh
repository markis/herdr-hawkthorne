#!/bin/sh
# Installs the Study Room F mod into herdr-app: copies the mod code and theme,
# regenerates the mod's assets (character cells, data.js, the baked room and
# props) from the game's own files (a submodule, fetched if missing), builds the Agents list from Herdr's own sidebar, and
# then copies the layout that uses them.
set -e
cd "$(dirname "$0")"

[ -d vendor/hawkthorne-journey/src ] || git submodule update --init vendor/hawkthorne-journey

MOD="$HOME/.config/herdr-app/mods/hawkthorne-study-room"
LAYOUTS="$HOME/.config/herdr-app/layouts"
THEMES="$HOME/.config/herdr-app/themes"

mkdir -p "$MOD/assets" "$LAYOUTS" "$THEMES"
rsync -a mod/ "$MOD/"
cp theme/hawkthorne-study-room.json "$THEMES/"

node tools/extract-frames.mjs
node tools/bake-room.mjs
node tools/make-sidebar.mjs
cp layout/hawkthorne-study-room.json "$LAYOUTS/"

herdr-app check "$MOD"
echo "installed: $MOD"
