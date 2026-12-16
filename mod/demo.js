// Demo agents for when no live agents exist (or demo mode is toggled on):
// six Greendale-flavored agents cycling through working/blocked/done/idle with
// drifting periods, so the room is never empty. Generic names: a preview never
// shows anyone's real projects.

const PROGRAMS = ["Claude Code", "Codex", "Gemini CLI", "OpenCode", "Pi", "Aider"];
const TITLES = ["Spanish 101", "Anthropology paper", "Debate prep", "History notes", "Group project", "Biology lab"];
const STATUS = ["working", "blocked", "done", "idle", "idle", "idle"];

export function demoAgents(now) {
  return TITLES.map((title, i) => ({
    address: `demo-a${i + 1}`,
    status: STATUS[Math.floor(now / 13000 + i * 1.37) % STATUS.length],
    title,
    program: { name: PROGRAMS[i] },
    demo: true,
  }));
}
