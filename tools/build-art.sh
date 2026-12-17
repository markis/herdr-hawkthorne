#!/bin/sh
# Builds the Study Room's images into ~/.config/herdr-app/mods/hawkthorne/assets
# from the game's own files, fetching the game (about 180 MB) the first time.
# Needs git and Node; nothing is installed from npm. Also works in a copy of the
# files without the repository's .git.
set -e
cd "$(dirname "$0")/.."

for program in git node; do
  command -v "$program" >/dev/null || {
    echo "build-art.sh needs $program" >&2; exit 1
  }
done

GAME=vendor/hawkthorne-journey
COMMIT=158021f53198dbbb0b7363970ab198057a982229

if [ ! -d "$GAME/src" ] && [ -e .git ]; then
  git submodule update --init --depth 1 "$GAME"
elif [ ! -d "$GAME/src" ]; then
  git init -q "$GAME"
  git -C "$GAME" fetch -q --depth 1 https://github.com/hawkthorne/hawkthorne-journey.git "$COMMIT"
  git -C "$GAME" checkout -q FETCH_HEAD
fi

node tools/extract-frames.mjs
node tools/bake-room.mjs
