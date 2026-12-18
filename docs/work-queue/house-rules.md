# House rules (paste above every job prompt)

You are working on **Command & Independent Thought**, an original browser RTS (HTML5, JavaScript, PixiJS 7, Vite, ECS in `src/ecs`). Repo: `zvirb/comandind` (public). Skirmish and multiplayer only, no campaign.

**Where work lands**
- Branch from latest `master` as `job/<JOB-ID>-<short-name>`, one job per branch, one PR per job into `master`.
- PR title starts with the job ID, e.g. `J05: Render a generated map`. PR body: what changed, how you checked it, a screenshot or GIF for anything visible, and anything you left undone.
- Merge your own PR once it passes: when CI is green on the PR's head commit and it merges cleanly, squash-merge it, pinned to that commit (Markus, 19 Dec 2026). If `master` moved, merge it into your branch and let CI pass again first. Never merge a draft, a design system row (DS01-DS26, DS-OK), or a PR whose CI failed or has not finished: leave it open and say why.

**Originality (hard rule)**
- The game is an original take on classic base-building RTS play. Never add, restore or reference EA / Westwood / Command & Conquer assets, file formats (MIX, SHP, PAL, AUD), names, factions, units, music or text.
- Use the project's own faction, resource and unit names from the faction identity sheets (`docs/design-system`, row DS02). Until those exist, use the placeholder ids (`factionA`, `factionB`, `resource`, role ids such as `main-tank`).
- Art is original: procedural or vector sprites made in code, or files you created. No sprites ripped from other games or sites.
- Design system rows (DS01-DS26) need Markus's approval: leave the PR open for him. His merge is the approval.
- No final graphics before the design system sign-off (row DS-OK). Every graphic follows `docs/design-system` (art specs DS13-DS16, colours DS03).

**More than one agent works here (Claude Code and Antigravity)**
- Before starting, run `git fetch --prune`, then check remote branches and open PRs. A job whose id is in either is taken: pick another.
- Claim a job by pushing its empty `job/<JOB-ID>-<short-name>` branch before doing any work. If that push is refused, the job is taken.
- Never commit to `master`, and never push to another agent's branch. If `master` moves, merge it into your branch; never rebase or force-push.
- Work in your own clone or git worktree. Leave uncommitted changes you did not make alone.

**Decisions**
- Markus's answers are in `decisions.md`. If it disagrees with the tracker, stop and ask. Skip jobs it lists as ruled out.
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
