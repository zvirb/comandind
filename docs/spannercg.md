# SpannerCG Code Graph

This repository is onboarded to **SpannerCG** (`@google-cloud/spannercg@0.1.19`), a code knowledge graph that gives coding agents and developers verbatim line-numbered source, call paths, and blast-radius summaries in a single query.

## Repository files

| Path | Committed? | Purpose |
| --- | --- | --- |
| `spannercg.json` | Yes | Declares `repoId: "zvirb/comandind"` and excludes `**/__mocks__/` |
| `.mcp.json` | Yes | Project-scoped stdio MCP server config for Claude Code and standard MCP clients |
| `.agents/plugins.json` | Yes | Registers `.agents/plugins/` for Google Antigravity |
| `.agents/plugins/spannercg/` | Yes | Vendored SpannerCG plugin, rules, skills, and local Omni setup scripts |
| `.spannercg/` | No (`.gitignore`) | Local incremental sync state and index metadata |
| `*.scip` | No (`.gitignore`) | Temporary compiler-data overlay files (cleaned up automatically by the setup scripts) |

## Prerequisites

- **Node.js `>= 22.16.0`** (or `>= 24.0.0`).
- **Local Spanner Omni backend** (default for this repo): Docker Desktop (Windows/macOS) or Docker Engine (Linux).
- **Optional shared Cloud Spanner backend**: `gcloud` CLI with Application Default Credentials (`gcloud auth application-default login`).

## One-time setup

### Windows (Docker Desktop + PowerShell)

Run the bundled PowerShell bootstrap script:

```powershell
.\.agents\plugins\spannercg\skills\spannercg-setup\scripts\setup-omni.ps1
```

This creates/starts the persistent `spannercg-omni` container, writes `%APPDATA%\spannercg\config.json`, builds a temporary `scip-typescript` overlay in `%TEMP%`, and indexes `zvirb/comandind` (keeping `.spannercg/` locally).

> **Why Windows differs from Linux:** Docker Desktop on Windows does not expose `--network host` to loopback by default, and `start-single-server` defaults to `--listen-addresses localhost` inside the container. The PowerShell script therefore passes `-p 127.0.0.1:15000:15000` and `start-single-server --listen-addresses 0.0.0.0` so only host loopback `127.0.0.1:15000` is exposed.

If you prefer to run the Windows steps manually:

```powershell
docker run -d --name spannercg-omni --restart unless-stopped `
  -p 127.0.0.1:15000:15000 --cpus=2 -v spannercg-omni:/spanner `
  us-docker.pkg.dev/spanner-omni/images/spanner-omni:2026.r4-lts.1 `
  start-single-server --listen-addresses 0.0.0.0

# Wait until logs contain "Spanner is ready"
docker logs --tail 20 spannercg-omni

# Write %APPDATA%\spannercg\config.json and bootstrap codegraph-registry
"n" | npx -y @google-cloud/spannercg@0.1.19 setup --backend omni --endpoint 127.0.0.1:15000
```

### Linux / macOS (Bash)

Run the bundled shell script:

```bash
bash .agents/plugins/spannercg/skills/spannercg-setup/scripts/setup-omni.sh
```

This uses `~/.config/spannercg/config.json`, starts `spannercg-omni` with `--network host`, builds a temporary `scip-typescript` overlay, and indexes or syncs `zvirb/comandind`.

### Shared Google Cloud Spanner (optional)

If your team hosts a shared Cloud Spanner instance instead of local Omni:

```bash
npx -y @google-cloud/spannercg@0.1.19 connect \
  --project "<PROJECT_ID>" \
  --instance "<INSTANCE_ID>"
```

Only pass `--registry-db "<NAME>"` if your instance uses a catalog database name other than `codegraph-registry`.

## Keeping the graph synced

Re-run the setup script after pulling `master` or finishing large refactors. When `HEAD` matches the indexed commit and the working tree is clean, it exits quickly with a status summary.

| Goal | Windows (PowerShell) | Linux / macOS (Bash) |
| --- | --- | --- |
| Incremental sync (with SCIP) | `.\.agents\plugins\spannercg\skills\spannercg-setup\scripts\setup-omni.ps1` | `bash .agents/plugins/spannercg/skills/spannercg-setup/scripts/setup-omni.sh` |
| Full drop & rebuild | `.\...\setup-omni.ps1 -Rebuild` | `bash .../setup-omni.sh --rebuild` |
| Fast tree-sitter-only sync | `.\...\setup-omni.ps1 -NoScip` | `bash .../setup-omni.sh --no-scip` |

Notes:
- **Keep SCIP enabled for normal syncs.** Without the `scip-typescript` overlay (`-NoScip` / `--no-scip`), compiler-verified call/reference edges are downgraded to best-effort tree-sitter matching.
- **Keep `.spannercg/` locally.** Do not pass `--no-local-state` on `0.1.19` — it can overwrite catalog summary counts with only the hydrated subset, and CLI commands such as `query` expect `.spannercg/` to exist.
- **Clean state:** Both `.spannercg/` and `*.scip` are gitignored; temporary SCIP artifacts are stored outside the repo and deleted after indexing.

### Optional environment overrides

Both scripts honor:
- `SPANNERCG_OMNI_CONTAINER` (default `spannercg-omni`)
- `SPANNERCG_OMNI_VOLUME` (default `spannercg-omni`)
- `SPANNERCG_OMNI_ENDPOINT` (default `127.0.0.1:15000` on Windows, `localhost:15000` in Bash)
- `SPANNERCG_OMNI_CPUS` (default `2`)

## Using SpannerCG with AI agents (MCP)

- **Google Antigravity:** Automatically loads `.agents/plugins.json` → `.agents/plugins/spannercg/mcp_config.json`. `spannercg_explore` is enabled eagerly, and `spannercg_list_repos` is available lazily. Config changes reload live on the next tool call without restarting.
- **Claude Code / standard MCP clients:** Loads `.mcp.json` at the repo root (`npx -y @google-cloud/spannercg@0.1.19 serve --mcp`).

Recommended agent usage (also enforced by `.agents/plugins/spannercg/rules/AGENTS.md` and `.agents/plugins/spannercg/skills/spannercg/SKILL.md`):
- **Understand a feature or bug:** call `spannercg_explore` with a natural-language question or symbol names *before* grepping or reading source files.
- **Trace a flow from A to B:** pass both endpoints in one query (for example, `startMatch createCompetitiveGenerator`).
- **Check blast radius:** inspect the dependents list returned by `spannercg_explore` before changing shared modules.
- **Trust returned source:** treat line-numbered source returned by `spannercg_explore` as already read; only re-open files flagged as stale or unindexed (configs, docs).

## Using SpannerCG from the CLI

Prefix commands with `npx -y @google-cloud/spannercg@0.1.19` (or install globally as `spannercg`):

```bash
# Check health, commit SHA, scale, and answer quality
npx -y @google-cloud/spannercg@0.1.19 status --repo zvirb/comandind

# List indexed repositories on the connected backend
npx -y @google-cloud/spannercg@0.1.19 repos --json

# Explore an area (source + call graph + blast radius, same output as MCP)
npx -y @google-cloud/spannercg@0.1.19 explore "GameScene"

# Search symbols (supports --kind, --limit, --json)
npx -y @google-cloud/spannercg@0.1.19 query "GameScene" --limit 10

# Inspect one symbol or file with line numbers and dependents
npx -y @google-cloud/spannercg@0.1.19 node "GameScene"

# Trace direct callers, callees, and inbound impact
npx -y @google-cloud/spannercg@0.1.19 callers "createCompetitiveGenerator"
npx -y @google-cloud/spannercg@0.1.19 callees "startMatch"
npx -y @google-cloud/spannercg@0.1.19 impact "GameScene"

# Find test files affected by changed source files
npx -y @google-cloud/spannercg@0.1.19 affected src/core/Camera.js

# List indexed file structure
npx -y @google-cloud/spannercg@0.1.19 files
```

Add `--repo <other-repo>` to `explore`, `query`, or `node` to inspect another repository served on the same SpannerCG instance without cloning it.

## Container management & troubleshooting

```bash
docker ps --filter name=spannercg-omni   # check container state
docker logs --tail 40 spannercg-omni     # check startup ("Spanner is ready")
docker start spannercg-omni              # start after reboot (auto-restarts unless stopped)
docker stop spannercg-omni               # stop when not needed
```

- **`ECONNREFUSED` on Windows (`127.0.0.1:15000`):** The container was probably started without `--listen-addresses 0.0.0.0` or without `-p 127.0.0.1:15000:15000`. Remove the container (`docker rm -f spannercg-omni`, keeping the `spannercg-omni` volume) and re-run `setup-omni.ps1`.
- **`DEADLINE_EXCEEDED` during setup/bootstrap:** Spanner Omni may still be recovering after a restart. Wait until `docker logs spannercg-omni` prints `Spanner is ready`, then retry the command.
- **Stale lock file blocking `index`/`sync`:** Run `npx -y @google-cloud/spannercg@0.1.19 unlock`.
- **Missing `.spannercg/` or inconsistent counts:** Re-run the setup script with `-Rebuild` (PowerShell) or `--rebuild` (Bash) to drop and rebuild from scratch.
- **Checking where machine config lives:**
  - Windows: `%APPDATA%\spannercg\config.json`
  - Linux / macOS: `~/.config/spannercg/config.json`
