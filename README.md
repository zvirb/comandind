# Command & Independent Thought

An original browser real-time strategy game: base building, harvesting and skirmish battles, built with HTML5, JavaScript, PixiJS 8 and Vite. Skirmish, multiplayer, and a campaign on one growing map. All art, names and factions are the project's own.

## Run it

Needs Node 18 or newer.

```bash
npm ci            # install dependencies
npm run dev       # dev server (Vite), open the URL it prints
npm run build     # production build into dist/
npm run build:web # the version friends open from a web link, into dist-web/ (docs/playtesting.md)
npm run atlas     # pack art/ into sprite atlases (dev and build do this first)
npm run preview   # serve the production build
npx jest          # unit tests
npm run test:alienware  # all checks on alienware, see scripts/alienware-tests
```

## Controls

| Input | Action |
|---|---|
| W A S D or arrow keys | Move the camera |
| Mouse at the screen edge | Scroll the camera |
| Mouse wheel or pinch | Zoom |
| P | Toggle the pathfinding debug view (`?debug=1` only) |
| Backtick | Open or close the cheat console (`?debug=1` only); type `help` for commands |

More controls arrive as the interface jobs land.

## Debugging

Add `?debug=1` to the URL for the developer tools: performance HUD, cheat console, error monitor, Navigation Settings panel, pathfinding view and full console logging. `?log=error|warn|info|debug` sets only the logging level. In code, log through `log` from `src/utils/logger.js`, not `console.log`.

## Status

Early rebuild. The game builds and boots to an empty game scene. Map generation, economy, base building, the AI opponent, the Ollama advisor and multiplayer exist as code in `src/` but are not wired into the game yet. Several jest suites still fail and are being fixed or removed (queue row F05). The world, its three sides and the crystal come from [the story](docs/expansion-2050/README.md), which is the source of truth for units, buildings, missions and art. `factionA`, `factionB` and `factionC` are only their ids in the code.

## Where the code lives

| Path | What |
|---|---|
| `src/index.js` | Game entry |
| `src/core` | Application, game loop, camera, input |
| `src/ecs` | Entity component system |
| `src/rendering` | Sprites, texture atlases |
| `art` | Source art and its format ([`art/README.md`](art/README.md)) |
| `scripts/atlas` | Packs `art` into atlases |
| `src/mapgen` | Procedural map generator |
| `src/pathfinding` | A* pathfinding and navigation grid |
| `src/ai` | AI opponent and learning code |
| `tests` | Jest tests |

## Code graph (SpannerCG)

This repo is indexed with **SpannerCG** for fast symbol lookup, call-path tracing, and blast-radius queries (see [`docs/spannercg.md`](docs/spannercg.md)):

```powershell
# Windows (Docker Desktop + PowerShell)
.\.agents\plugins\spannercg\skills\spannercg-setup\scripts\setup-omni.ps1
```

```bash
# Linux / macOS (Bash)
bash .agents/plugins/spannercg/skills/spannercg-setup/scripts/setup-omni.sh
```

## Work queue

All planned work, from foundation fixes to release, lives in [`docs/work-queue`](docs/work-queue/README.md): question rows for design decisions, one row per job, and the house rules every change follows.

## License

MIT
