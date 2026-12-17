#!/bin/sh
# Installs the Hawkthorne mod into herdr-app: copies the mod code and theme,
# regenerates the mod's assets (character cells, data.js, the baked room and
# props) from the game's own files (a submodule, fetched if missing), patches
# Herdr's own sidebar and tab bar, and then copies the layout that uses them.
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
node tools/patch-herdr.mjs
cp layout/hawkthorne.json "$LAYOUTS/"

for mod in "$MOD" "$MOD-agents" "$MOD-tabs"; do herdr-app check "$mod"; done
echo "installed: $MOD"
echo "open it with: herdr-app do layout.switch '{\"name\":\"hawkthorne\"}'"
