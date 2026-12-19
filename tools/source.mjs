// Where the game's art and data live: vendor/hawkthorne-journey (see build-art.sh).

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const GAME = join(dirname(dirname(fileURLToPath(import.meta.url))), "vendor/hawkthorne-journey/src");
if (!existsSync(GAME)) {
  console.error("The game's art is missing. Fetch it and build the images with:\n  sh tools/build-art.sh");
  process.exit(1);
}

export const STUDY_ROOM = join(GAME, "maps/studyroom.tmx");
export const TILESET = join(GAME, "images/tilesets/greendale-interior.png");
export const ANIMATIONS = join(GAME, "character_map.json");
/** @type {(name: string, costume?: string) => string} */
export const sheet = (name, costume = "base") => join(GAME, `images/characters/${name}/${costume}.png`);
/** @type {(name: string) => string} */
export const character = (name) => join(GAME, `characters/${name}.json`);
export const COMPUTER = join(GAME, "images/scanning/computer.png");
export const PAINTING = join(GAME, "images/hiddendoor/painting.png");
export const WINTER = join(GAME, "images/tilesets/winter-wonderland.png");
export const SPLATTERS = join(GAME, "images/splatters.png");
export const SPIDERWEB = join(GAME, "images/spiderweb.png");
export const BAT = join(GAME, "images/enemies/bat.png");
export const STAR = join(GAME, "images/materials/star.png");
export const LAB = join(GAME, "images/tilesets/lab.png");
export const SMOKE = join(GAME, "images/potion_cloud.png");
export const BASKETBALL = join(GAME, "images/weapons/basketball.png");
export const CHICKEN = join(GAME, "images/consumables/chickenfinger.png");
/** @type {(name: string) => string} */
export const prop = (name) => join(GAME, `images/sprites/greendale/${name}.png`);
