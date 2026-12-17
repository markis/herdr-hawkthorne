#!/bin/sh
# Installs the Hawkthorne layout into herdr-app: copies the mod and the theme,
# builds the mod's images from the game's own files, patches the sidebar and tab
# bar of the installed Herdr, and then copies the layout that uses them.
set -e
cd "$(dirname "$0")"

MOD="$HOME/.config/herdr-app/mods/hawkthorne"
LAYOUTS="$HOME/.config/herdr-app/layouts"
THEMES="$HOME/.config/herdr-app/themes"

mkdir -p "$MOD/assets" "$LAYOUTS" "$THEMES"
rsync -a mods/hawkthorne/ "$MOD/"
cp themes/hawkthorne.json "$THEMES/"

sh tools/build-art.sh
node tools/patch-herdr.mjs
cp layouts/hawkthorne.json "$LAYOUTS/"

for mod in "$MOD" "$MOD-agents" "$MOD-tabs"; do herdr-app check "$mod"; done
echo "installed: $MOD"
echo "open it with: herdr-app do layout.switch '{\"name\":\"hawkthorne\"}'"
