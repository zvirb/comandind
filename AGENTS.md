# Instructions for coding agents

This applies to every agent working in this repo, including Claude Code and Antigravity.

1. Read [`docs/work-queue/house-rules.md`](docs/work-queue/house-rules.md) and follow it exactly.
2. Get work from `python3 docs/work-queue/queue_tool.py next` (Claude sessions: `next --mechanics`, engine and gameplay mechanics rows only), and read the job with `queue_tool.py show <ID>`. Markus's answers are in [`docs/work-queue/decisions.md`](docs/work-queue/decisions.md).
3. Claim the job with `queue_tool.py claim <ID>` before starting. Other agents are working at the same time.
4. Never end a run with a question. Take the option you would recommend and record it, except for the few kinds of decision that stay with Markus (see "When a job needs a decision" in the house rules).
5. To open the game in a browser, check it for errors or take a screenshot, use [`.agents/skills/game-check/SKILL.md`](.agents/skills/game-check/SKILL.md).
6. When you write a script or step sequence that you or another agent will plausibly need again, keep it as a small CLI inside the relevant skill in `.agents/skills` and update its `SKILL.md` to call it, instead of leaving it in the session. This does not override any security or approval rule.
7. When drawing or changing terrain tiles, cliffs, shores, roads, craters, excavations or ground overlays, follow [`.agents/skills/terrain-tile-fitting/SKILL.md`](.agents/skills/terrain-tile-fitting/SKILL.md).
8. Default to small headless tests (`runHeadlessMatch` in `src/ai/headless/HeadlessMatchRunner.js` under `@jest-environment node` on `48`–`72` tile maps, and compact `64x64` generator maps) plus targeted `npx jest --runInBand <path>` runs; reserve `256x256+` maps and `GameScene` for rendering, HUD, input or large-map gates.
9. This repo is indexed with SpannerCG (`spannercg.json`). Prefer `spannercg_explore` before grep or reading source files; see [`.agents/plugins/spannercg/skills/spannercg/SKILL.md`](.agents/plugins/spannercg/skills/spannercg/SKILL.md) and [`docs/spannercg.md`](docs/spannercg.md).
