# AGENTS.md - Developer Guide for AI Coding Assistants

This guide is for AI coding assistants working on Hawkthorne.

## Project Overview

A Herdr layout that turns live coding agents into pixel-art Community characters
in Greendale's Study Room F.

## Layout

- `mods/hawkthorne/` - the layout's own code.
- `mods/hawkthorne-agents/`, `mods/hawkthorne-tabs/` - lightly patched Herdr
  mods; only `faces.js` is ours.
- `layouts/`, `themes/`, `vendor/` (game-art submodule), `tools/`, `test/`.

## Build, Test, and Lint Commands

```bash
mise install          # tools pinned in .config/mise.toml
hk check --all        # every check CI runs
hk fix --all          # apply automatic fixes where a step supports them
```

The checks in `.config/hk.pkl` are: `oxlint`, `shellcheck`, `shfmt`,
`markdownlint`, `typos`, `editorconfig-checker`, `actionlint`, `tsc`,
`type-coverage`, `types-tools`. The pre-commit hook runs the linters without
changing files.

## Notes

Types live in JSDoc comments and `types/`; `type-coverage` requires 100%. Tests
run separately in `test.yml` (`node --import ./test/setup.mjs --test
test/*.test.mjs`) because they need the submodule.

## Git Workflow

- Main branch: `main`, protected by a ruleset; changes land through
  squash-merged pull requests.
- Commit messages and pull request titles follow Conventional Commits (`feat:`,
  `fix:`, `chore:`, `ci:`, `docs:`).
- CI (`.github/workflows/check.yml`) runs the same hk steps through the shared
  markis/.github hk-check workflow; the status check is `check / hk`.
- Renovate (`.github/renovate.json5`, shared presets from
  markis/renovate-config) opens dependency and tool-version updates.
