# House rules (paste above every job prompt)

You are working on **Command & Independent Thought**, a classic base-building browser RTS modelled on the original Command & Conquer (HTML5, JavaScript, PixiJS 8, Vite, ECS in `src/ecs`), featuring three factions of its own: the **UN Containment Command**, UNCC (`factionA`), the **Non-Aligned Liberation Front**, NALF (`factionB`), and the **Geneva Energetics Commission**, GEC (`factionC`, precision science: exact guns, chemistry, the first computers and clean crystal power; no coils or lightning). Repo: `zvirb/comandind` (public). Skirmish, multiplayer, and a campaign on one growing map (Markus, 26 Dec 2026; rows CM01-CM10).

**Where work lands**
- Work on the `job/...` branch that `queue_tool.py claim` made from latest `master`. One PR per claim into `master`.
- PR title starts with the job ID, e.g. `J05: Render a generated map`. When `next` offered several rows together, name them all: `SA-U03, SA-U04: Stats for rocket infantry and engineer`. A merged PR marks exactly the rows in its title as done, so never name a row that is not finished.
- PR body: what changed, the exact commands that check it and their results, a **Screenshot** section (see below), how to undo it, and anything you left undone.
- Merge your own PR once it passes: when CI is green on the PR's head commit and it merges cleanly, squash-merge it, pinned to that commit (Markus, 19 Dec 2026). If `master` moved, merge it into your branch and let CI pass again first. Never merge a draft, a design system row (DS01-DS26, DS-OK), or a PR whose CI failed or has not finished: leave it open and say why.
- A gate that fails only because of failures `master` already has, identically, does not hold a job back: run the same check on `master`, list both results in the PR and open it ready (Markus, 22 Dec 2026).

**Art and Design System**
- Classic Command & Conquer (Tiberian Dawn) units, buildings, mechanics, silhouettes, palettes, and C&C unit and building names (Mammoth Tank, Obelisk of Light, Orca, etc.) are welcomed and used directly in the 2050 roster — Markus removed the originality restrictions on 26 Dec 2026 and asked for the units and buildings to follow the original C&C across 3 factions. Keep internal faction slot ids (`factionA`, `factionB`, `factionC`) and sprite prefix conventions (`a-`, `b-`, `c-`, `n-`) compatible with existing code and HD PBR atlases.
- Two eras (Markus, 27 Dec 2026): the 1950s base game and part two in 2050. The 48 units and 60 buildings drawn first (`a-scout`, `b-hq` and so on) are the **2050** set: never change them into 1950s ones, replace or delete them. What each side has in the base game is in [`units-1950.md`](../gameplay/units-1950.md) and [`buildings-1950.md`](../gameplay/buildings-1950.md), with their own sprites (`a-1950-line-tank`). These lists follow the time, each faction's philosophy and real equipment, and must not be made to match the 2050 ones: the sides lack things on purpose. Until a 1950s drawing exists, a match shows the 2050 one.
- **The story is the source of truth** (Markus, 27 Dec 2026: "use the story as the source of truth"): the [1950s](../expansion-2050/storyboard-1950-first-war.md) and the [2050](../expansion-2050/storyboard-2050-reclamation-war.md) storyboard. Where a list, a design page, a row, a drawing or the code says something else about the world, its people or its machines, follow the story and correct the other. Two exceptions: never remove drawings that exist, and where the story goes against one of Markus's own answers, ask him.
- The crystal is **Cherenkovite**, it glows **blue**, in everyday speech Blueglass, as in the [story](../expansion-2050/storyboard-1950-first-war.md). Don't use the name Tiberium. Its data id stays `crystal`.
- Unit and building sprites use the Three.js WebGL HD PBR pipeline (`scripts/art/hd/`), pre-rendered into compact PNG sprite sheets and packed by `npm run atlas`. Never commit EA's original binary files (`.mix`, `.shp`, `.pal`, `.aud`) or assets ripped from other games' installations.
- No GDI, Nod or The Forgotten, and no mutants (Markus, 26 Dec 2026: "No mutants", "No gdi nod and forgotten"). Never use those faction names, or names built on them such as Hand of Nod or Temple of Nod, in rows, data, art, text or code comments. In 2050 the factions are NCZM, ERF and GOS. Faction C's people are scientists, engineers and soldiers in plain 1950s alpine and laboratory clothing, not mutants or scavengers.
- No walking machines (Markus, 26 Dec 2026): "I don't want any walking units", "Unless they are people". Infantry and creatures walk; vehicles never have legs. Where a design page still says walker, follow this rule. Rows NW01-NW14 replace the ones already built.
- Design system rows (DS01-DS27) need Markus's approval: leave the PR open for him. His merge is the approval.
- Every graphic follows `docs/design-system` (art specs DS13-DS16, colours DS03).

**More than one agent works here (Claude Code and Antigravity)**
- `python3 docs/work-queue/queue_tool.py next` names the row to take, or several small rows that change the same file: do those in one PR. It reads merged PRs, open PRs and claim branches from GitHub. Don't work out what is free from `jobs.md`, `tasks.json`, the tracker or a `qdb` copy: none of them know what has been merged.
- Claim with `queue_tool.py claim <ids> --run "<run name>"` before doing any work. `REFUSED` means someone else has it: run `next` again. The 1950s drawings (`GA/GB/GC-V*`, `-W*`) go tier by tier for all three sides (Markus, 27 Dec 2026): a later tier is refused while an earlier one is free, and the refusal names the rows to take. Never make a claim branch by hand.
- Read the job with `queue_tool.py show <id>`, not by opening `jobs.md`.
- Claude sessions take only game engine and gameplay mechanics rows: use `queue_tool.py next --mechanics`. Unit, building, stats and other art rows are for the other agents (Markus, 26 Dec 2026: "Please limit Claude sessions to gameplay mechanics and game engine and away from units, buildings and that sort of thing"). Other agents may take any row that `next` offers.
- Push your work at least once an hour. A claim with no PR and no push for 6 hours counts as dead, and the row is offered again.
- Can't go on, and nothing is on the branch yet: `queue_tool.py release <id>`. Otherwise open a draft PR that says what is left.
- Never commit to `master`, and never push to another agent's branch. If `master` moves, merge it into your branch; never rebase or force-push.
- Work in your own clone or git worktree. Leave uncommitted changes you did not make alone.

**Decisions**
- Markus's answers are in `decisions.md`. If it disagrees with the tracker, follow `decisions.md`. Skip jobs it lists as ruled out.
- Prompts copied from the tracker start with a 'Decisions made' list: Markus's answers to the question rows. Follow them. A job that waits on an open question row is not free: pick another. For any other undecided point, follow "When a job needs a decision" below.

**Build and checks (Markus, 26 Dec 2026)**
- When a pull request changes code, assets, dependencies or build settings, run every check below, including playing the game in a browser. When it changes only docs or queue data, run `python3 docs/work-queue/seed.py` and the queue tool's test, and list the others as "not run: no game code changed". CI must pass before any merge.
- `npm ci`, then `npm run build` must pass.
- `npx jest` must not get worse than on `master`. Add or update tests for the logic you touch (pure logic in plain functions so it can be unit tested without WebGL).
- Default to small headless tests to save time (Markus, 28 Dec 2026): run match, economy, combat and AI tests under `@jest-environment node` on `48`–`72` tile maps via `runHeadlessMatch` (`src/ai/headless/HeadlessMatchRunner.js`) or compact `createCompetitiveGenerator(n, { width: 64, height: 64 })` maps, and run only the targeted `npx jest --runInBand <path>` files you touched locally (CI runs the full sharded suite). Reserve `256x256+` maps and JSDOM/Pixi `GameScene` tests for rendering, HUD, input or large-map gates that specifically require them.
- Check the change in the running game with the `game-check` command: read [`.agents/skills/game-check/SKILL.md`](../../.agents/skills/game-check/SKILL.md). Don't write your own browser script for what it covers.
- Screenshot gate: see the next section. It is part of every PR, whatever changed.
- No new console errors on boot or during the feature.

**Screenshot of the work (every PR; Markus, 19 Dec 2026)**
- Every PR shows a screenshot of the finished work, unless the job changed nothing a person can see.
- Visual work means anything visible changed: game scene, map, units, sprites, effects, UI, HUD, menus, pages, styling or design-system previews.
- Take at least one PNG of the finished change with `game-check --out` (1280x720, device scale factor 2), framed so the changed part is clearly on screen. When the job changes something that already existed, add a before shot from `master`. Look at every PNG before using it: a blank, black or loading screen is not a screenshot.
- Put the pictures on the `pr-screenshots` branch with the `publish-shots` command in the same skill. Don't clone, commit to or push that branch by hand. Only add files there; never force-push.
- In the PR body, under a **Screenshot** heading, paste the Markdown it prints, with one line per picture on what to look at.
- No visual change (logic, data, tests, tooling or docs only): the Screenshot section says `None: no visual change (<one-line reason>)`.
- Visual work where the screenshot could not be taken: say why in the Screenshot section and in the run's notification. This never blocks the merge: passing PRs always auto-merge (Markus, 19 Dec 2026).

**Finish, then take the next one**
- Once the PR is open with auto-merge on, don't wait for CI. Run `next` again and start the next job. Go back to every PR you opened before the run ends: merge what passed, fix what failed.
- Stop only at a real usage limit, when `next` says `NOTHING`, or when the computer is too busy. Never park, split or hand back a row to save time or tokens.
- After a failure, re-run only what failed until it passes. Don't re-run a check when none of the files it covers changed. CI runs the full set on every PR.
- When a check can reproduce the bug you fix, add a test that fails without the fix. When only a person can see it, show before and after screenshots and say in one line why there is no test. Never weaken, skip or delete a test to get a pass.
- Don't add rows for parts of your own job or for small findings: fix them in the PR you have open, or list them under what is left undone. A real fault that affects players gets a row. So does anything Markus asks for.
- Handed back twice for the same reason: add the row to `HOLDS` in `queue_data.py` with that reason and the row it waits on, so nobody takes it again too early.

**Keep the repo lean**
- Don't commit generated reports, evidence logs, `*_SUCCESS.md` style summaries, screenshots, or scratch files to your job branch or `master`. Screenshots go on the `pr-screenshots` branch and are shown in the PR.
- Don't add new dependencies without saying why in the PR. Prefer code that already exists in `src/` over rewriting it, but delete dead code you replace.
- Wire features into the real game entry (`src/index.js` / the game scene), not into standalone demo or test HTML pages.
- A job that adds something to the game is done only when a real match or menu loads it. Its gate goes through the real scene, and the PR names the place that calls it. A module that only its own tests load is not done (review of 2 Jan 2027: more than 45 such rows). CI checks it: `npm run audit:unreached`. A new file that the game doesn't load goes into `scripts/audit/unreached.json` with `tool` or the row that will connect it; a file that is connected comes out.

**When a job needs a decision (Markus, 24 Dec 2026)**
- Don't add question rows for Markus, and don't end a run, a PR or a notification with a question. Follow his earlier answers in `decisions.md`. If none settles it, take the option you would recommend and carry on.
- Record each choice in `RUN_CHOICES` in `queue_data.py`, in the job's own PR: the date, job id, question, what you chose, the other options and why. Run `seed.py`; it lists them in `decisions.md`, where Markus can overrule them. Read that list first and follow it, so two runs don't choose differently.
- These still go to Markus: money, privacy, security, releases, and anything that can't be undone (a force-push, a history rewrite, deleting more than the job names). Changing one of his answers or approving a design system row is also his.
- For those, add one question row to `queue_data.py` with the next free `Q` id, after checking that no open question row asks the same thing: `Q("Q54", "<question, verb first>", ["<option>", "<option>"], rec=<index>, why="<why, with evidence>", blocks=["<row ids that wait on the answer>"], asked_by="<PR link or job id>")`. Give 2 to 4 options. `blocks` keeps those rows from being offered until he answers. Run `seed.py` and ship it alone on branch `queue/<Q-id>-<short-name>`, titled `<Q-id>: question for Markus`; it auto-merges when CI passes. Leave the job's PR as a draft that names the question row id, and name only that id in the final message.
- If the job's gate can't be met, open the PR as a draft and say exactly what fails.
