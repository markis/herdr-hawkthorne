#!/bin/sh
# Installs the Hawkthorne layout into herdr-app: copies the mod and the theme,
# builds the mod's images from the game's own files, patches the sidebar and tab
# bar of the installed Herdr, and then copies the layout that uses them.
set -e
cd "$(dirname "$0")"

MODS="$HOME/.config/herdr-app/mods"
MOD="$MODS/hawkthorne"
LAYOUTS="$HOME/.config/herdr-app/layouts"
THEMES="$HOME/.config/herdr-app/themes"

fail() {
  echo "install.sh: $1" >&2
  exit 1
}

for program in git node rsync; do
  command -v "$program" >/dev/null || fail "$program is missing"
done
command -v herdr-app >/dev/null || fail "herdr-app is missing: install Herdr first, from https://herdr.dev"
for mod in sheet-side sheet-tabs; do
  [ -d "$MODS/$mod" ] || fail "Herdr's own mod $mod is not in $MODS: open Herdr once, then run this again"
done

mkdir -p "$MOD/assets" "$LAYOUTS" "$THEMES"
# the excluded files are built below, or written by Herdr
rsync -a --delete --exclude /assets/ --exclude '*.d.ts' --exclude jsconfig.json mods/hawkthorne/ "$MOD/"
cp themes/hawkthorne.json "$THEMES/"

sh tools/build-art.sh
node tools/patch-herdr.mjs
cp layouts/hawkthorne.json "$LAYOUTS/"

for mod in "$MOD" "$MOD-agents" "$MOD-tabs"; do herdr-app check "$mod"; done
echo "installed: $MOD"
echo "open it with: herdr-app do layout.switch '{\"name\":\"hawkthorne\"}'"
