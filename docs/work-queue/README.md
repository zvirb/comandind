# Work queue

Every outstanding job from the 7 Dec 2026 repo review, as paste-ready agent prompts.

| File | What it is |
|---|---|
| `house-rules.md` | Rules block pasted above every job prompt (branching, originality, checks, when to stop). |
| `jobs.md` | One prompt per job (J01–J18), with group, area, size, dependencies and open questions. Edit jobs here. |
| `seed.py` | Rebuilds `tasks.json` from `house-rules.md` + `jobs.md`, and sets the queue order. Run `python3 seed.py`. |
| `tasks.json` | Generated data the tracker reads. Don't edit by hand. |
| `tracker.html` | Tracker page: status per job and a one-click "Copy prompt" (house rules + job). Serve the folder (e.g. `npx vite docs/work-queue` or `python3 -m http.server`) and open `tracker.html`. Statuses only persist in the hosted copy. |

## Queue order

Foundation: J01 boot fix → J02 original names + remove EA files → J03 purge EA files from git history (needs Markus's go-ahead) → J18 prune clutter → J17 tests + CI.

Vertical slice: J04 placeholder art → J05 generated map → J06 select and move → J09 combat → J07 economy → J08 base building → J10 scripted opponent + win/lose (slice complete).

After the slice: J11 fog of war → J13 veterancy → J12 Ollama advisor → J15 deterministic sim → J16 multiplayer → J14 learning unit AI.

## Open questions (stop points)

- J02: faction, resource and unit names.
- J03: approval to force-push the rewritten history.
- J04: art style.
- J12: Ollama model and host.
- J14: offline-trained vs live learning.
- J16: lockstep vs server-authoritative.
