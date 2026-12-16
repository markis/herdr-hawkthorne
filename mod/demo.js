// Demo agents for when no live agents exist (or demo mode is toggled on):
// six Greendale-flavored agents cycling through working/blocked/done/idle with
// drifting periods, so the room is never empty. Generic names: a preview never
// shows anyone's real projects.

const PROGRAMS = [
  ["claude", "Claude Code"],
  ["codex", "Codex"],
  ["gemini", "Gemini CLI"],
  ["opencode", "OpenCode"],
  ["pi", "Pi"],
  ["aider", "Aider"],
];
const TITLES = ["Spanish 101", "Anthropology paper", "Debate prep", "History notes", "Group project", "Biology lab"];
const STATUS = ["working", "blocked", "done", "idle"];

export function demoAgents(now) {
  return [0, 1, 2, 3, 4, 5].map((i) => {
    const phase = Math.floor(now / 13000 + i * 1.37) % 4;
    const [key, name] = PROGRAMS[i];
    return {
      address: `demo-a${i + 1}`,
      pane: null,
      space: "demo",
      space_name: "Greendale",
      tab: `demo-t${i}`,
      tab_name: TITLES[i],
      tab_index: i,
      status: STATUS[phase],
      since: now,
      app: key,
      program: { key, name, shell: false },
      title: TITLES[i],
      pane_name: null,
      seq: 0,
      pinned: false,
      focused: false,
      demo: true,
    };
  });
}
