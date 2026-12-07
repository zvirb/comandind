# Work queue: jobs

Each job below is a standalone prompt. Paste `house-rules.md` first, then the job. Metadata lines (group, area, size, depends, question) are read by `seed.py`.

## J01 | Fix the build and boot to an empty game scene
- group: Foundation
- area: index.html, src/index.js, src/rendering/TestSprites.js
- size: S
- depends: none
- question: none

**Goal:** `npm run build` passes and New Game opens a clean, empty game scene instead of the rotating test squares.

**Read first:** `index.html` (the inline module script around line 200), `src/index.js`, `src/rendering/TestSprites.js`, `vite.config.js`.

**Do:**
1. Remove the dynamic import of `/manual-texture-test.js` from `index.html` (the file lives in `tests/validation/` and is not part of the game).
2. Remove the test-sprite scene from `src/index.js`: the 100 rotating squares, the 1/2/0 stress-test keys and `createCnCTestUnits()`. Keep the ECS world, systems, camera, input and main menu.
3. Remove the "Navigation Settings" debug panel and the "Secure Error Handling Active" badge from the default view (keep them behind a `?debug=1` query flag if they are useful).
4. New Game should show an empty dark map area with the camera working (pan with WASD/edges, wheel zoom clamped so the view can't zoom to nothing).
5. Make `npm run build` and `npm run preview` work.

**Gate:** `npm run build` passes; New Game shows an empty scene with no console errors; zoom stays within sensible min/max; screenshot in the PR.

## J02 | Rename factions, resource and units to original names; remove EA files from the tree
- group: Foundation
- area: public/assets, src/ecs, src/rendering/CnCAssetLoader.js, public/assets/cnc-data
- size: M
- depends: J01
- question: Faction, resource and unit names need Markus's pick (Step 0).

**Goal:** Nothing in the current tree is EA / C&C material. The game has two original factions, its own resource and its own unit roster.

**Step 0 (blocking):** Propose names in `docs/work-queue/names.md`: two factions (each with a one-line identity and a colour), the harvestable resource, and a roster of about 6 units and 6 buildings per faction mapped to roles (builder vehicle, harvester, light infantry, anti-armour infantry, light vehicle, main tank, artillery, base defence, power, refinery, barracks, factory). Give two or three options for faction and resource names. Open the PR as a draft and stop for Markus to choose. Check each name with a web search so it isn't another game's trademark.

**Do (after names are chosen):**
1. Delete `public/assets/cnc-extracted/`, `public/assets/sprites/cnc-shp-files/`, `public/assets/sprites/cnc-png/`, `public/assets/sprites/cnc-converted/`, `public/assets/extracted/` and `src/utils/MixFileExtractor.js`, plus `EXTRACTION_SUCCESS.md`, `SPRITES_CONVERTED_SUCCESS.md`, `SPRITE_EXTRACTION_GUIDE.md`.
2. Replace `public/assets/cnc-data/*.json` with `public/assets/data/units.json`, `buildings.json`, `rules.json` using the new roster. Rebalance stats as first-pass numbers of your own (don't copy the originals).
3. Rename `CnCAssetLoader` to `GameDataLoader` and update imports. Replace `gdi`/`nod`/`tiberium` keys and strings everywhere in `src/` (`grep -riE "gdi|\bnod\b|tiberi|mammoth|obelisk|orca|mcv|westwood"` must return nothing outside git history).
4. Units and buildings render as simple coloured placeholder shapes until J04 lands; don't leave broken texture lookups.
5. Also check `src/mapgen/OpenRAMapExtractor.js` and `openra-integration-example.js`: remove anything that reads original game maps.

**Gate:** the grep above returns nothing; `npm run build` passes; game boots; PR lists every deleted path. Do not rewrite git history in this job (that is J03).

## J03 | Purge EA files from git history
- group: Foundation
- area: git history
- size: S
- depends: J02
- question: Needs Markus's go-ahead: this force-pushes the public repo and rewrites every commit hash.

**Goal:** The EA files deleted in J02 are gone from every commit, so the public repo no longer distributes them.

**Step 0 (blocking):** Post the exact list of paths to purge, the repo size before, and what a force-push changes (all commit hashes, open branches and PRs need rebasing, forks keep old copies). Stop until Markus approves in writing.

**Do (after approval):**
1. Use `git filter-repo --invert-paths` with the path list from J02 on a fresh mirror clone.
2. Check `git log --all -- <paths>` returns nothing; record the new repo size.
3. Force-push all branches and tags; tell Markus which open branches must be rebased.
4. Suggest he asks GitHub Support to clear cached views if needed.

**Gate:** no purged path in any commit; build still passes on `master`; before/after size in the PR or handover note.

## J04 | Original placeholder art for both factions
- group: Slice
- area: src/rendering, public/assets/sprites
- size: M
- depends: J02
- question: Art style: Markus may want to pick between a few looks (Step 0).

**Goal:** Every unit, building and terrain type in the roster is visible, readable at a glance, faction-coloured and clearly original.

**Step 0:** Render a single comparison image of one tank, one infantry and one building in three styles (flat vector top-down, chunky pixel-art 3/4 view, clean low-poly-style shading) and stop for Markus to pick. Keep the files in the PR only.

**Do:**
1. Generate sprites in code (PixiJS Graphics rendered to textures at load, or a Node script that writes PNGs into `public/assets/sprites/<faction>/`). Units need 8 or 16 facing directions (rotation of a top-down sprite is fine), buildings need a built state and a damaged tint.
2. Terrain: grass/dirt/rock/water/cliff tiles and a resource-field tile, tileable.
3. Hook `TextureAtlasManager` to the new sprites so `EntityFactory.createUnit/createBuilding` work with the J02 keys. Delete the old atlas config files.
4. Team colour comes from the faction colour in `names.md`.

**Gate:** a debug scene (`?debug=roster`) shows every unit and building for both factions with no missing textures; screenshot in PR.

## J05 | Render a generated map
- group: Slice
- area: src/mapgen, src/index.js, src/rendering
- size: M
- depends: J01, J04
- question: none

**Goal:** New Game generates a 2-player skirmish map and renders it as terrain, with resource fields and two start positions.

**Read first:** `src/mapgen/README.md`, `src/mapgen/index.js` (`createCompetitiveGenerator`), `AdvancedMapGenerator.js`, `AutoTiler.js`, `ResourcePlacer.js`, `MapValidator.js`.

**Do:**
1. Call `createCompetitiveGenerator(2)` with a seed (shown in the UI so a map can be replayed).
2. Render the tile grid in a terrain layer under units, batched (one container or a render texture, not one sprite per tile per frame).
3. Expose a shared grid (`world.map`) with passability per tile for pathfinding (J06) and fog (J11).
4. Clamp the camera to map bounds. Add a minimap in a corner showing terrain and the camera rectangle.
5. Remove ML/OpenRA-only code paths from the default generator path if they slow startup; keep them optional.

**Gate:** 10 different seeds all produce valid, symmetric maps (unit test using `MapValidator`); render stays at 60 FPS on a 128x128 map in Chromium; screenshot.

## J06 | Select and move units end to end
- group: Slice
- area: src/ecs/SelectionSystem.js, src/ecs/PathfindingSystem.js, src/ui/SelectionRenderer.js
- size: M
- depends: J05
- question: none

**Goal:** You can click or box-select your own units, see them selected, right-click a spot and watch them path around obstacles to it.

**Read first:** `src/ecs/SelectionSystem.js`, `OptimizedSelectionSystem.js` (pick one and delete the other), `PathfindingSystem.js`, `PathfindingSystemExtensions.js`, `src/pathfinding/`, `src/ui/SelectionRenderer.js`.

**Do:**
1. Spawn a starting force for the local player at their start position (builder vehicle + 3 units).
2. Click select, shift-add, box select, double-click selects all of type on screen, control groups 1–9.
3. Selection ring and health bar on selected units.
4. Right-click ground: path with A* on `world.map` passability; groups move in a formation spread, not all onto one tile. Move marker on the ground.
5. Units avoid overlapping (simple separation steering).

**Gate:** unit tests for box-select hit testing and pathing around a wall; manual check recorded as a short GIF in the PR.

## J07 | Economy: harvesting, refinery, credits and power
- group: Slice
- area: src/ecs/HarvesterAISystem.js, src/ecs/ResourceComponents.js, src/ui/ResourceEconomyUI.js
- size: L
- depends: J06
- question: none

**Goal:** Harvesters gather the resource from fields, unload at a refinery and credits go up; power plants supply power and low power slows production.

**Read first:** `HarvesterAISystem.js`, `ResourceComponents.js`, `BackendSystemIntegrator.js`, `ResourceEconomyUI.js`, `src/test/ResourceEconomyTester.js`.

**Do:**
1. Add `HarvesterAISystem` to the world. Harvester cycle: find nearest field, gather, return to nearest refinery, unload, repeat; handle depleted fields and a destroyed refinery.
2. Fields deplete and slowly regrow.
3. Credits and power shown in a slim top bar (trim `ResourceEconomyUI` to what is needed).
4. Pure functions for income rate and power balance with unit tests.

**Gate:** in a 3-minute headless sim with 2 harvesters and 1 refinery, credits rise at the expected rate (test asserts a range); screenshot of the bar.

## J08 | Base building and production
- group: Slice
- area: src/ui/BuildingPlacementUI.js, src/ui/UIManager.js, src/ecs
- size: L
- depends: J07
- question: none

**Goal:** From the builder vehicle you deploy a base, build structures from a sidebar, place them on valid ground, and produce units from barracks and factory.

**Read first:** `BuildingPlacementUI.js`, `UIManager.js`, `VisualFeedbackSystem.js`, buildings data from J02.

**Do:**
1. Builder vehicle deploys into the main base building.
2. Sidebar with build and unit tabs, costs, build progress, prerequisites (tech tree from `buildings.json`), queueing up to 5.
3. Placement ghost: green/red footprint, must be near existing buildings and on passable non-resource tiles.
4. Produced units exit the production building and move to a rally point (right-click with building selected sets it).
5. Selling a building refunds half.

**Gate:** tests for placement validity and prerequisite checks; GIF of deploy, build power + refinery + barracks, train an infantry.

## J09 | Combat and destruction
- group: Slice
- area: src/ecs/System.js (CombatSystem), src/ecs/Component.js
- size: M
- depends: J06
- question: none

**Goal:** Units and defences attack enemies in range, projectiles and hits are visible, damage depends on weapon vs armour, and things die and leave wreckage.

**Do:**
1. Attack-move (A + click), attack a target (right-click enemy), stop (S), guard on idle (auto-acquire in range).
2. Weapon vs armour damage table in `rules.json`, as a pure function with tests.
3. Simple procedural effects: muzzle flash, projectile, explosion, smoke on damaged buildings. Original, made in code.
4. Death removes the entity; buildings leave rubble; infantry can be crushed by tanks.
5. Move `CombatSystem` out of the catch-all `System.js` into its own file.

**Gate:** damage table tests; headless test where 3 tanks beat 1 tank; GIF of a fight.

## J10 | Scripted skirmish opponent and win/lose
- group: Slice
- area: src/ai/systems/AISystem.js, src/ai/behaviorTree
- size: L
- depends: J08, J09
- question: none

**Goal:** A playable skirmish against a computer opponent that builds a base, harvests, trains an army and attacks; destroying all enemy buildings wins.

**Read first:** `src/ai/behaviorTree/`, `src/ai/systems/AISystem.js`. Use behaviour trees or a simple build-order script, no ML in this job.

**Do:**
1. Opponent build order from data (easy / normal difficulty).
2. Harvests with the same rules as the player (no cheating on normal).
3. Gathers an attack group and attacks the player's base in waves; defends its base when attacked.
4. Victory / defeat screen with match time and units built/lost; back to menu.
5. Skirmish setup screen: pick faction, opponent difficulty, map seed.

**Gate:** headless AI vs AI match finishes with a winner within 20 minutes of game time on 3 seeds; Markus can play a full match (GIF of first minutes + victory screen). **This completes the vertical slice.**

## J11 | Fog of war
- group: After slice
- area: src/rendering, src/ecs
- size: M
- depends: J06
- question: none

**Goal:** Each player only sees what their units and buildings can see; explored areas stay dimmed, unexplored are black.

**Do:**
1. Grid visibility with reference counting per player (increment on enter, decrement on leave), updated only when a unit crosses a tile.
2. Render as a low-res texture over the terrain, smoothed, plus the minimap.
3. Enemy units hidden outside vision; enemy buildings remembered as last seen.
4. AI opponent uses the same visibility (no map hack on normal).

**Gate:** unit tests for the reference counting; 200 moving units keep 60 FPS; screenshot.

## J12 | Ollama base-building advisor panel
- group: After slice
- area: src/ai/OllamaStrategicAdvisor.js, src/ai/OllamaClient.js, src/ui
- size: M
- depends: J08
- question: Which Ollama model and where it runs (local machine vs server) – default to localhost and a small model, and make it configurable.

**Goal:** An optional side panel that gives short base-building advice from a local Ollama model, based on the live game state.

**Do:**
1. Summarise game state into a compact prompt (credits, power, buildings, army, known enemy).
2. Ask every 30 seconds or on button press; show 1–3 short suggestions; never blocks the game loop.
3. Works without Ollama: the panel shows "advisor offline" and the game runs normally.
4. Settings: Ollama URL and model name, saved in localStorage.

**Gate:** tests with a mocked Ollama client; game runs with Ollama off; screenshot with real or mocked advice.

## J13 | Veterancy ranks
- group: After slice
- area: src/ecs
- size: S
- depends: J09
- question: none

**Goal:** Units gain experience from kills and damage dealt, rank up three times, and show a rank badge; ranks boost damage, armour and heal rate a little.

**Gate:** tests for XP thresholds; badge visible in a screenshot.

## J14 | Learning unit behaviour (TensorFlow.js)
- group: After slice
- area: src/ai (TensorFlowManager, networks, rewards, training)
- size: L
- depends: J10, J13
- question: Scope: decide first whether learning happens offline (pre-trained models shipped with the game) or live during a match. Step 0.

**Goal:** Units make smarter micro decisions (target choice, retreat when hurt, kiting) driven by a small model, with visible improvement during or across matches.

**Step 0 (blocking):** Write a one-page decision doc comparing offline-trained vs live learning (CPU cost per frame, determinism impact on multiplayer, what the player sees). Stop for Markus to choose.

**Do (after choice):** connect `TensorFlowManager` to real unit state via an observation vector and action set; run inference off the main frame budget (worker or batched every N ticks); fall back to the scripted behaviour if the model is missing. Fix or delete the failing AI test suites.

**Gate:** with learning on, the ML side wins more often than scripted against the same opponent over 20 headless matches; frame time cost under 2 ms.

## J15 | Deterministic simulation
- group: Multiplayer
- area: src/core/GameLoop.js, src/ecs
- size: L
- depends: J10
- question: none

**Goal:** The game simulation runs on fixed ticks with seeded randomness and integer or fixed-point maths, so the same inputs always give the same result – the base for multiplayer and replays.

**Do:**
1. Separate simulation tick (e.g. 15 Hz) from rendering (interpolated at 60 FPS).
2. All randomness from one seeded RNG; no `Math.random`, no `Date.now` in the sim.
3. Player actions become command objects queued for a future tick.
4. State hash every N ticks; record/replay a match from its command log.

**Gate:** a recorded AI vs AI match replays to the same state hash on 3 runs.

## J16 | Multiplayer over Colyseus
- group: Multiplayer
- area: game-server, src (new src/net)
- size: L
- depends: J15
- question: Lockstep (send commands) vs server-authoritative state. Default to lockstep, since J15 makes the sim deterministic; confirm with Markus.

**Goal:** Two players can create and join a skirmish lobby in the browser and play a full match.

**Read first:** `game-server/index.js`, `game-server/rooms/GameRoom.js` (a starter stub), `docs/webstrike-multiplayer-architecture.md`.

**Do:**
1. Lobby room: create/join by code, pick faction, ready up, host starts with a seed.
2. Match room relays command batches per tick; clients advance only with all inputs (lockstep) and compare state hashes to detect desync.
3. Handle disconnect (pause, then forfeit after 60 s).
4. WebRTC is out of scope here; note it as a later option.

**Gate:** two headless browsers finish a match with no desync; latency under 150 ms feels playable in a manual test.

## J17 | Fix or delete failing tests and add CI
- group: Housekeeping
- area: jest.config.json, tests, src/**/__tests__, .github/workflows
- size: S
- depends: J01
- question: none

**Goal:** `npx jest` passes on `master`, and a GitHub Action runs build and tests on every PR.

**Do:**
1. For each of the 9 failing suites: fix if it tests code the game uses; delete if it tests dead code. List each decision in the PR.
2. Cut the GameLoop test's 60-second runtime (use fake timers).
3. Add `.github/workflows/ci.yml`: Node 20, `npm ci`, `npm run build`, `npx jest`. Skip Puppeteer/Playwright browser downloads in CI.

**Gate:** CI green on the PR.

## J18 | Prune repo clutter
- group: Housekeeping
- area: repo root, docs, evidence-collection, tests, src/test, src/examples
- size: S
- depends: J02
- question: none

**Goal:** The repo holds the game, its tests and its docs, not generated reports and one-off test pages.

**Do:**
1. Delete `evidence-collection/` (21 MB), `quick-evidence/`, `jules-scratch/`, `UnifiedWorkflow/`, generated `docs/evidence`, `docs/validation`, `docs/reports` summaries, `demo-map-generation.html`, the standalone HTML test pages in `tests/integration`, `tests/diagnostics`, `tests/validation`, and unused `src/test/*` frameworks and `src/examples/`.
2. Keep `docs/webstrike-*.md` design docs and this work queue. Move anything worth keeping into `docs/`.
3. Remove unused dependencies (`matter-js`, `puppeteer`, `adm-zip`, `node-fetch` if unused) from `package.json`.
4. Update `README.md`: what the game is, how to run it, controls, current status, link to this queue.

**Gate:** build and tests still pass; PR lists deleted paths and tracked file count before/after.
