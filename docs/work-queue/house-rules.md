# House rules (paste above every job prompt)

You are working on **Command & Independent Thought**, an original browser RTS (HTML5, JavaScript, PixiJS 7, Vite, ECS in `src/ecs`). Repo: `zvirb/comandind` (public). Skirmish and multiplayer only, no campaign.

**Where work lands**
- Branch from latest `master` as `job/<JOB-ID>-<short-name>`, one job per branch, one PR per job into `master`.
- PR title starts with the job ID, e.g. `J05: Render a generated map`. PR body: what changed, how you checked it, a screenshot or GIF for anything visible, and anything you left undone.

**Originality (hard rule)**
- The game is an original take on classic base-building RTS play. Never add, restore or reference EA / Westwood / Command & Conquer assets, file formats (MIX, SHP, PAL, AUD), names, factions, units, music or text.
- Use the project's own faction, resource and unit names from the faction identity sheets (`docs/design-system`, row DS02). Until those exist, use the placeholder ids (`factionA`, `factionB`, `resource`, role ids such as `main-tank`).
- Art is original: procedural or vector sprites made in code, or files you created. No sprites ripped from other games or sites.
- No final graphics before the design system sign-off (row DS-OK). Every graphic follows `docs/design-system` (art specs DS13-DS16, colours DS03).

**Decisions**
- Prompts copied from the tracker start with a 'Decisions made' list: Markus's answers to the question rows. Follow them. If a decision the job lists is unanswered, stop and ask instead of guessing.

**Build and checks (every PR)**
- `npm ci`, then `npm run build` must pass.
- `npx jest` must not get worse than on `master`. Add or update tests for the logic you touch (pure logic in plain functions so it can be unit tested without WebGL).
- Run the game (`npm run dev`) and check the change in a browser. For visible changes attach a screenshot. Headless Chromium with `--use-gl=swiftshader` works for this.
- No new console errors on boot or during the feature.

**Keep the repo lean**
- Don't commit generated reports, evidence logs, `*_SUCCESS.md` style summaries, screenshots, or scratch files. Screenshots go in the PR, not the repo.
- Don't add new dependencies without saying why in the PR. Prefer code that already exists in `src/` over rewriting it, but delete dead code you replace.
- Wire features into the real game entry (`src/index.js` / the game scene), not into standalone demo or test HTML pages.

**When to stop and ask**
- Any unanswered decision the job lists, any force-push or history rewrite, deleting more than the job names, or a design choice the job doesn't settle: stop, write the options with evidence in the PR description or a comment, and ask Markus.
- If the job's gate can't be met, open the PR as a draft and say exactly what fails.
