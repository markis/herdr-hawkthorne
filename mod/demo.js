// Demo agents for when no live agents exist (or demo mode is toggled on):
// the study group as seven agents cycling through working/blocked/done/idle with
// drifting periods, so the room is never empty. Generic names: a preview never
// shows anyone's real projects.

const PROGRAMS = ["Claude Code", "Codex", "Gemini CLI", "OpenCode", "Pi", "Aider", "Amp"];
const TITLES = ["Spanish 101", "Anthropology paper", "Debate prep", "History notes", "Group project", "Biology lab", "Film studies"];
const STUDY_GROUP = ["jeff", "britta", "annie", "troy", "abed", "shirley", "pierce"];
/** @type {Status[]} */
const STATUS = ["working", "blocked", "done", "idle", "idle", "idle"];

/** @type {(now: number) => Person[]} */
export function demoAgents(now) {
  // now and then whoever is blocked has been so for too long, to show the darkest timeline
  const since = Math.floor(now / 13000) % 12 ? now : now - 30 * 60_000;
  return TITLES.map((title, i) => ({
    address: `demo-a${i + 1}`,
    status: STATUS[Math.floor(now / 13000 + i * 1.37) % STATUS.length],
    since,
    title,
    program: { name: PROGRAMS[i] },
    plays: STUDY_GROUP[i],
    demo: true,
  }));
}
