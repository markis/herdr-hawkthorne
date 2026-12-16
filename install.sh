#!/bin/sh
# Installs the Study Room F mod into herdr-app: copies the mod code and the
# layout, then regenerates the mod's assets (character cells, data.js, the
# baked room and props) from the sources in assets-src/.
set -e
cd "$(dirname "$0")"

MOD="$HOME/.config/herdr-app/mods/hawkthorne-study-room"
LAYOUTS="$HOME/.config/herdr-app/layouts"

mkdir -p "$MOD/assets"
rsync -a mod/ "$MOD/"
cp layout/hawkthorne-study-room.json "$LAYOUTS/"

node tools/extract-frames.mjs
node tools/bake-room.mjs

herdr-app check "$MOD"
echo "installed: $MOD"
