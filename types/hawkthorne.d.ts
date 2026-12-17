// The shapes the mod passes around, for the types in its comments.

/** In design px: [x, y]. */
type Point = [number, number];
type Dir = "left" | "right";
type Status = "working" | "blocked" | "done" | "idle";

/** The poses baked by tools/extract-frames.mjs. */
type Pose =
  | "idle" | "walk" | "depressed" | "dance" | "dead" | "gazeidle" | "punch" | "kick" | "acquire" | "throw"
  | "climb" | "interact" | "crawl" | "crouch" | "jump" | "hold" | "holdwalk";

/** What a character is up to; `to` is on the way to it. */
type Phase = "stand" | "to" | "blocked" | "dance" | "chat" | "spar" | "nap" | "board" | "mope" | "ball" | "act";

/** An agent in the room, live or from the demo. */
interface Person {
  address: string;
  status: Status;
  /** When its status last changed, if Herdr knows. */
  since?: number | null;
  title?: string;
  program?: { name: string };
  /** It has no pane. */
  helper?: boolean;
  demo?: boolean;
  /** The character a demo agent gets. */
  plays?: string;
}

/** What the mod reads of a terminal, as `hc ls --json` describes it. A helper can also end in an error. */
interface Terminal {
  address: string;
  state?: string;
  status?: Status | "error";
  program?: { name: string };
  name?: string;
  template?: string;
  title?: string;
}

interface Seat { x: number; y: number; dir: Dir; pose: Pose; plate: Point }
interface Box { x1: number; y1: number; x2: number; y2: number }

/** A straight walk, from t0 to t1. */
interface Leg { from: Point; to: Point; t0: number; t1: number; hop: boolean }

type PropName = "potterywheel" | "potterywheelfail" | "basketball" | "chicken" | "chicken-bite";
/** `held` is from the feet of its holder, `at` is on the floor. */
interface Prop { name: PropName; held?: Point; at?: Point }

/** Something thrown, from (x0, y0) at t0 to (x1, y1) at t1; a paper ball without a `prop`. */
interface Ball { prop: PropName | null; x0: number; y0: number; x1: number; y1: number; t0: number; t1: number }

/** One agent's character. */
interface Character {
  addr: string;
  /** Who plays it; the cast is assigned after the first plan. */
  char: string;
  at: Point;
  dir: Dir;
  leg: Leg | null;
  /** The stops after this leg. */
  path: Point[] | null;
  /** Its place at the table, or its cushion. */
  slot: { type: "seat" | "couch"; i: number } | null;
  phase: Phase;
  /** The phase that starts when its walk is over. */
  after: Phase;
  status: Status | null;
  /** Its agent is closed, and it is on its way out of the door. */
  leaving: boolean;
  /** Counts its decisions, so that they differ. */
  mood: number;
  /** When the phase is over. */
  next: number;
  /** When its celebration is over. */
  doneAt: number;
  /** The address of whom it is with, or heading for. */
  partner: string | null;
  say: { text: string | null; t0: number; t1: number } | null;
  /** How far it is with throwing a paper ball, and since when. */
  stage: number;
  stageAt: number;
  ball: Ball | null;
  made: boolean;
  /** The costume an act put it in, and when it is back in its own clothes. */
  costume: { name: string; until: number } | null;

  // While it is in an act (see perform in fsm.js):
  act: string | null;
  script: Step[] | null;
  spots: Point[] | null;
  pose: Pose;
  gait: Pose | null;
  hurry: boolean;
  hidden: boolean;
  peek: number;
  prop: Prop | null;
  end: ((now: number) => void) | null;
}

type Characters = Map<string, Character>;

/** A step of an act that goes somewhere. */
interface Walk { to: Point; at?: Point; hop?: boolean; hurry?: boolean; gait?: Pose; prop?: Prop }
/** A step of an act that stays put, for `ms` and at least `until` then. */
interface Pause {
  to?: undefined;
  at?: undefined;
  ms: number;
  until?: number;
  pose?: Pose;
  dir?: Dir;
  say?: string;
  hidden?: boolean;
  /** How much of it shows over the couch. */
  peek?: number;
  prop?: Prop;
  /** Throws a basketball at the trash can. */
  toss?: { made: boolean };
  /** Called when the pause is over. */
  end?: (now: number) => void;
}
type Step = Walk | Pause;

/** What an act has to work with. */
interface Stage { chars: Characters; scene: Scene; now: number; demo: boolean }
/** Who does what, or nothing if the act can't go on now. */
type Parts = [Character, Step[]][] | null | undefined;

/** The state of the show. */
interface Scene {
  seed: number;
  n: number;
  demo: boolean | null;
  /** The act that is on, the one before it, and the one waiting for its players. */
  act: string | null;
  last: string | null;
  next: { name: string; until: number } | null;
  /** When the next act is due. */
  actAt: number | null;
  /** Is the secret passage open? */
  open: boolean;
  puffAt: number;
  /** Counts the Dean's outfits. */
  outfit: number;
  /** The monkey's. */
  visit: { t0: number; chased: boolean } | null;
  chase: boolean;
}

/** Where the close-up looks: the middle of its view in design px, what drew it there, and since when. */
interface Camera { x: number; draw: number; since: number }

type MonkeyMove = "look" | "leap" | "run" | "gloat";
interface Monkey {
  step: number;
  does: MonkeyMove;
  to: Point;
  takes: number;
  left: number;
  onTable: boolean;
  look: "empty" | "gloat" | "spoon";
  frame: number;
}

/** Generated by tools/extract-frames.mjs when the mod is installed. */
declare module "*/assets/characters/data.js" {
  export const FRAME: number;
  export const CAST: [string, string][];
  export const HEIGHTS: Record<string, number>;
  export const CHARS: Record<string, Record<Pose, Record<Dir, { frames: Point[]; fps: number }>>>;
}
