# Instructions for coding agents

This applies to every agent working in this repo, including Claude Code and Antigravity.

1. Read [`docs/work-queue/house-rules.md`](docs/work-queue/house-rules.md) and follow it exactly.
2. Get work from `python3 docs/work-queue/queue_tool.py next` (Claude sessions: `next --mechanics`, engine and gameplay mechanics rows only), and read the job with `queue_tool.py show <ID>`. Markus's answers are in [`docs/work-queue/decisions.md`](docs/work-queue/decisions.md).
3. Claim the job with `queue_tool.py claim <ID>` before starting. Other agents are working at the same time.
4. Never end a run with a question. Take the option you would recommend and record it, except for the few kinds of decision that stay with Markus (see "When a job needs a decision" in the house rules).
