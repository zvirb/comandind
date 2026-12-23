# Instructions for coding agents

This applies to every agent working in this repo, including Claude Code and Antigravity.

1. Read [`docs/work-queue/house-rules.md`](docs/work-queue/house-rules.md) and follow it exactly.
2. Get work from `python3 docs/work-queue/queue_tool.py next`, and read the job with `queue_tool.py show <ID>`. Markus's answers are in [`docs/work-queue/decisions.md`](docs/work-queue/decisions.md).
3. Claim the job with `queue_tool.py claim <ID>` before starting. Other agents are working at the same time.
4. Never end a run with a question. A decision Markus owes becomes a question row in the queue (see "Questions for Markus go in the queue" in the house rules); name only its row id.
