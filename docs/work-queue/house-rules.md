# House rules (paste above every job prompt)

You are working on **Command & Independent Thought**, an original browser RTS (HTML5, JavaScript, PixiJS 7, Vite, ECS in `src/ecs`). Repo: `zvirb/comandind` (public). Skirmish and multiplayer only, no campaign.

**Where work lands**
- Work on the `job/...` branch that `queue_tool.py claim` made from latest `master`. One PR per claim into `master`.
- PR title starts with the job ID, e.g. `J05: Render a generated map`. When `next` offered several rows together, name them all: `SA-U03, SA-U04: Stats for rocket infantry and engineer`. A merged PR marks exactly the rows in its title as done, so never name a row that is not finished.
- PR body: what changed, the exact commands that check it and their results, a **Screenshot** section (see below), how to undo it, and anything you left undone.
- Merge your own PR once it passes: when CI is green on the PR's head commit and it merges cleanly, squash-merge it, pinned to that commit (Markus, 19 Dec 2026). If `master` moved, merge it into your branch and let CI pass again first. Never merge a draft, a design system row (DS01-DS26, DS-OK), or a PR whose CI failed or has not finished: leave it open and say why.
- A gate that fails only because of failures `master` already has, identically, does not hold a job back: run the same check on `master`, list both results in the PR and open it ready (Markus, 22 Dec 2026).

**Originality (hard rule)**
- The game is an original take on classic base-building RTS play. Never add, restore or reference EA / Westwood / Command & Conquer assets, file formats (MIX, SHP, PAL, AUD), names, factions, units, music or text.
- Use the project's own faction, resource and unit names from the faction identity sheets (`docs/design-system`, row DS02). Until those exist, use the placeholder ids (`factionA`, `factionB`, `resource`, role ids such as `main-tank`).
- Art is original: procedural or vector sprites made in code, or files you created. No sprites ripped from other games or sites.
- Design system rows (DS01-DS26) need Markus's approval: leave the PR open for him. His merge is the approval.
- No final graphics before the design system sign-off (row DS-OK). Every graphic follows `docs/design-system` (art specs DS13-DS16, colours DS03).

**More than one agent works here (Claude Code and Antigravity)**
- `python3 docs/work-queue/queue_tool.py next` names the row to take, or several small rows that change the same file: do those in one PR. It reads merged PRs, open PRs and claim branches from GitHub. Don't work out what is free from `jobs.md`, `tasks.json`, the tracker or a `qdb` copy: none of them know what has been merged.
- Claim with `queue_tool.py claim <ids> --run "<run name>"` before doing any work. `REFUSED` means someone else has it: run `next` again. Never make a claim branch by hand.
- Read the job with `queue_tool.py show <id>`, not by opening `jobs.md`.
- Any agent and any model may take any row that `next` offers.
- Push your work at least once an hour. A claim with no PR and no push for 6 hours counts as dead, and the row is offered again.
- Can't go on, and nothing is on the branch yet: `queue_tool.py release <id>`. Otherwise open a draft PR that says what is left.
- Never commit to `master`, and never push to another agent's branch. If `master` moves, merge it into your branch; never rebase or force-push.
- Work in your own clone or git worktree. Leave uncommitted changes you did not make alone.

**Decisions**
- Markus's answers are in `decisions.md`. If it disagrees with the tracker, treat it as a decision Markus owes (see "Questions for Markus" below). Skip jobs it lists as ruled out.
- Prompts copied from the tracker start with a 'Decisions made' list: Markus's answers to the question rows. Follow them. A job that lists an unanswered decision is not free: pick another job, never guess.

**Build and checks (every PR)**
- `npm ci`, then `npm run build` must pass.
- `npx jest` must not get worse than on `master`. Add or update tests for the logic you touch (pure logic in plain functions so it can be unit tested without WebGL).
- Run the game (`npm run dev`) and check the change in a browser. Headless Chromium with `--use-gl=swiftshader` works for this.
- Screenshot gate: see the next section. It is part of every PR.
- No new console errors on boot or during the feature.

**Screenshot of the work (every PR; Markus, 19 Dec 2026)**
- Every PR shows a screenshot of the finished work, unless the job changed nothing a person can see.
- Visual work means anything visible changed: game scene, map, units, sprites, effects, UI, HUD, menus, pages, styling or design-system previews.
- Take at least one PNG of the finished change in headless Chromium (Playwright, `--use-gl=swiftshader`, 1280x720, device scale factor 2), framed so the changed part is clearly on screen. When the job changes something that already existed, add a before shot from `master`. Look at every PNG before using it: a blank, black or loading screen is not a screenshot.
- Push the PNGs to the `pr-screenshots` branch as `<JOB-ID>/<name>.png` (create it as an orphan branch holding only those folders if it does not exist). Only add files there; never force-push. If your push is refused, fetch, rebase your one commit onto `origin/pr-screenshots` and push again.
- In the PR body, under a **Screenshot** heading, embed each one as `![what it shows](https://github.com/zvirb/comandind/blob/pr-screenshots/<JOB-ID>/<name>.png?raw=true)` with one line on what to look at.
- No visual change (logic, data, tests, tooling or docs only): the Screenshot section says `None: no visual change (<one-line reason>)`.
- Visual work where the screenshot could not be taken: say why in the Screenshot section and in the run's notification. This never blocks the merge: passing PRs always auto-merge (Markus, 19 Dec 2026).

**Finish, then take the next one**
- Once the PR is open with auto-merge on, don't wait for CI. Run `next` again and start the next job. Go back to every PR you opened before the run ends: merge what passed, fix what failed.
- Stop only at a real usage limit, when `next` says `NOTHING`, or when the computer is too busy. Never park, split or hand back a row to save time or tokens.
- After a failure, re-run only what failed until it passes. Don't re-run a check when none of the files it covers changed. CI runs the full set on every PR.
- Every bug you fix gets a test that would have caught it. Never weaken, skip or delete a test to get a pass.
- Don't add rows for parts of your own job or for small findings: fix them in the PR you have open, or list them under what is left undone. A real fault that affects players gets a row. So does anything Markus asks for.
- Handed back twice for the same reason: add the row to `HOLDS` in `queue_data.py` with that reason and the row it waits on, so nobody takes it again too early.

**Keep the repo lean**
- Don't commit generated reports, evidence logs, `*_SUCCESS.md` style summaries, screenshots, or scratch files to your job branch or `master`. Screenshots go on the `pr-screenshots` branch and are shown in the PR.
- Don't add new dependencies without saying why in the PR. Prefer code that already exists in `src/` over rewriting it, but delete dead code you replace.
- Wire features into the real game entry (`src/index.js` / the game scene), not into standalone demo or test HTML pages.

**When to stop and ask**
- Any unanswered decision the job lists, any force-push or history rewrite, deleting more than the job names, or a design choice the job doesn't settle: stop and turn it into a question row (next section). Leave the job's PR as a draft that names the question row id.
- If the job's gate can't be met, open the PR as a draft and say exactly what fails.

**Questions for Markus go in the queue (Markus, 19 Dec 2026)**
- An unattended run never ends with a question in its final message, PR text or notification. Questions asked there get lost.
- First look for an open question row (a `Q` row with no entry in `ANSWERS`) that asks the same thing. If one exists, add your waiting row ids to its `blocks` list and link to it. Never ask twice.
- Otherwise add one question row to `docs/work-queue/queue_data.py` with the next free `Q` id: `Q("Q54", "<question, verb first>", ["<option>", "<option>"], rec=<index>, why="<why you recommend it, with evidence>", blocks=["<row ids that wait on the answer>"], asked_by="<PR link or job id>")`. Give 2 to 4 options. Question rows are Markus's lane (agent `markus`): agents never answer, take or guess them.
- `blocks` marks those rows blocked: `seed.py` adds the question to each one's dependencies and decisions, so no agent picks them up until Markus answers. Run `python3 docs/work-queue/seed.py`.
- Ship it on its own branch `queue/<Q-id>-<short-name>` as a PR titled `<Q-id>: question for Markus`. It is a queue-only change, so it auto-merges when CI passes.
- The run's final message and notification name the question row id only (e.g. "Waiting on Markus: Q54"). They don't repeat the question.
