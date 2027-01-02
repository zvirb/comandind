---
name: game-check
description: Open the built game in a headless browser, check for errors, take screenshots and publish them for a pull request, with one command each. Use for the browser check and the Screenshot section of every pull request that changes something visible, and whenever you need to see a menu, a match, the unit roster or the design gallery.
---

# Game check

Run this command. Don't write your own Playwright or Puppeteer script for these steps.

```
node .agents/skills/game-check/scripts/game-check.mjs --build --out <folder outside the repo> menu game
```

It needs `npm ci` first. It finds a browser, serves `dist/`, clicks through the real menus, waits until the sprites have loaded, saves the pictures and prints JSON. `--help` lists every page and option. That is all you need: read the script only to change it.

| To show | Page |
|---|---|
| Menus | `boot` (holds data loading), `menu`, `credits`, `settings`, `setup`, `campaign` (`?tab=front\|geneva&demo=progress\|unlocked&mission=1..4`). Use e.g. `"menu?skin=factionB"` to set the last side played. |
| Training | `tutorial` starts the tutorial from Main Menu |
| A match | `game` (the same map every time; `--town 2` frames neutral town 2 and prints where every town stands, `--map four-corners` picks a pre-generated pool map, `--water coast` picks a coast map or `--water two-shores` an across-the-water sea map, `--town-minutes 90` grows towns and frames the one closest to the sea, `--seed` picks a random seed, `--climate desert` or `winter` another climate, `--players 3` picks 3 to 8 FFA sides) |
| Battlefield windows | `game --check-views --out <folder>` checks shared orders, pause and window lifecycle and samples FPS and heap with 500 units. Add `--native-gl` for the default browser GPU backend. |
| Battlefield window sync | Run `game --check-view-sync` separately to compare two online-mode clients using the lockstep client and server MatchState over a loopback WebSocket, including host reload and reopening. |
| Edge scroll | `game --check-scroll` enters the building icons and resource bar from four sides and checks all four window edges. |
| Unfinished ground | `game --check-ground` prints how long ground on the screen stays plain or without roads and edges after a jump, when zooming out and while scrolling, at full speed and with the CPU 4 times slower (M109). Nothing is drawn, so its picture is empty. |
| Phone touch | `game --size 863x360 --touch --check-phone-still` uses real touch events and asserts the camera stands still on the base for 10 seconds after `Start match`. |
| Phone HUD layout | `node .agents/skills/game-check/scripts/check-phone-hud.mjs --out <folder>` checks `863x360`, `740x360`, `412x839`, `360x640`, tablet `1024x768`, and desktop `1280x720` for overlap, off-screen elements, `>= 48 px` (`44 px` tablet) buttons, `>= 13 px` text, `<= 20%` idle / `<= 45%` open coverage, drawer, actions popover, and 500 ms touch-hold hints. |
| Phone touch orders | `node .agents/skills/game-check/scripts/check-phone-orders.mjs --out <folder>` runs real CDP touch events at `863x360` across drag/flick, 2-finger smooth pinch, off-center pick 1, move, attack, harvest, attack-move via the task bar, stop, hold-333ms pick 10, and minimap drag. |
| Phone menus | `node .agents/skills/game-check/scripts/check-phone-menus.mjs --out <folder>` checks `863x360` and `412x839` with real touch through Main Menu, Map Editor notice, Settings (bottom sheet & slider drag without scrolling), Campaign, 3-page Skirmish Setup (Preset + changing side/AI/map), Loading, Trade, Talks, In-game menu, Saves, confirm dialog, and Results (`>= 48 px` targets, `>= 16 px` inputs, nothing cut off). |
| Wild animals | `game --climate wetland --wildlife n-jungle-parrot --zoom 3` reveals and centres a naturally spawned sprite. Kinds `bird`, `hunter`, `shy` and `swimmer` also work. |
| A part of the map | `game` with `--look 128,90` (a tile) and optional `--zoom 0.5` (`0.25` to `4`) |
| Articulated trains | `game --train a --climate temperate --clean-hud --out <folder> --name a-rail`. Repeat for `b` and `c`, desert and winter. Four pictures show the bend and a staged load at the selected station at 1× and 4×. Only this check raises the camera limit. Use `"roster?faction=factionA&role=train&view=facings&anim=loaded"` to inspect all directions and clipping. |
| Chosen units or buildings in a match | `game` with `--cheat "spawn main-tank 3 a -3,0"`, `--select mobile-mine` (or `--select airfield` / `--select rail-station` / `--select naval-yard` for buildings), `--cheat "stance hold a"` or `--cheat "herd cow 3"` (optional `--advance <seconds>` to fast-forward, `--setup <file.js>` to run a script of your own on `scene`, `--follow` to centre the picture on the selected unit afterwards, `--click "<selector>"` to click a HUD button, `--clean-hud` to hide `?debug=1` corner overlays) |
| Sample units and a building | `"game?debug=sprites"` |
| Unit art | `"roster?faction=factionC&view=facings&team=2"` |
| Animal art | `"roster?view=animals&anim=walk"` |
| Design system parts | `"ui?section=hud"` |

For a full training play-through, use `node .agents/skills/game-check/scripts/record-gif.mjs --tutorial --duration-ms 1600 --out <new-folder>/training.gif`. This runs the same orders as the tutorial regression.

For an animated match GIF (for jobs that ask for a GIF), use `node .agents/skills/game-check/scripts/record-gif.mjs --out <file.gif> --frames 20 --step-ms 250 --climate temperate --zoom 1 --clean-hud --setup <setup.js>`.

For base progression screenshots over match minutes (e.g. 5, 10, 20m), use `node .agents/skills/game-check/scripts/base-shots.mjs --seed 5 --minutes 5,10,20 --out <folder>`.

To look for faults that staged pictures hide, use `node .agents/skills/game-check/scripts/real-match.mjs <folder> '{"seed":51,"climate":"winter","minutes":[5,10]}'` after a build. It starts a match through the menus, lets computer players drive every side and pictures the base, a mine and the fight, without cheats. All options stand at its top.

For the EC59 economy gate, run `node .agents/skills/game-check/scripts/check-balance.mjs` from the repo root. Add `--seed 101 --faction factionA --trace` to inspect truck deliveries, positions, navigation components and buildings at five-minute intervals in one simulation. The script prints all failing metrics. Use `npx jest --runInBand tests/balance/resourceBalance.test.js` for the crystal audit and the other balance tests too.

To locate slow game code in a Jest match, run `node --cpu-prof --cpu-prof-interval=3000 --cpu-prof-dir=<folder-outside-repo> --cpu-prof-name=match.cpuprofile node_modules/jest/bin/jest.js --runInBand src/scenes/__tests__/GameSceneAIMatch.test.js`. Run `node .agents/skills/game-check/scripts/profile-summary.mjs <folder-outside-repo>/match.cpuprofile` for the share of samples in each function and its callees. The optional second argument filters paths and defaults to `/src/`.
For a WebM video with live WebAudio sound (for jobs that ask for video with sound), use `node .agents/skills/game-check/scripts/record-video.mjs --out <file.webm> --seconds 6 --fps 6 --cheat "<cmd>" --mid-cheat "<cmd>" --mid-click "<selector>"`.

For testing named save slots, autosave, page reload, and Main Menu load in a real browser, use `node .agents/skills/game-check/scripts/check-save-load.mjs --out <folder>`.

To check that every menu keeps the player's place (scroll position, tab, selection, focus and view of the map) when it is redrawn, closed and opened again, build first, then run `node .agents/skills/game-check/scripts/check-menu-places.mjs`. `--only menus`, `match` or `load` runs one part, and the three can run side by side.

To play a campaign mission from start to end in a real browser, use `node .agents/skills/game-check/scripts/check-mission.mjs --out <folder> --campaign un --mission 1 --difficulty easy --shots 5,300,600`. `--reload 400` saves there, opens a new page and goes on; `--help` lists the rest. Don't edit files in `src` while it runs.

For testing match error recovery (step fault -> crash box -> Go on from the last save -> play another minute), use `node .agents/skills/game-check/scripts/check-crash-recovery.mjs --out <folder>`.

For a before shot, run it with `--root <a checkout of master>` and a different `--out`. Don't run two checks with `--build` in the same checkout at once: they share `dist/`.

## Reading the result

- **Exit 0, `pass`:** the pages opened with no errors. That says nothing about whether the change looks right, so open every PNG and look. A wrong `section` or `faction` name shows the default page instead of failing.
- **Exit 1, `fail`:** `reasons` and `errors` say what broke. Run the same command on `master`. An error that is there too is not yours: name it in the pull request and pass it to `--allow-error`. Fix any other.
- **Exit 2, `error`:** the check did not run, so it is not a result. `reason` says what to do.
- **`warnings`:** the picture is nearly empty. Decide whether that is expected.

## Your judgement

- Which page and options show the change, and whether the picture is framed well enough for a person to see it.
- Whether an error matters.
- Whether a before shot is needed: the house rules ask for one when the job changes something that already existed.
- If the change needs clicks this command can't do, add an option here when another job will need it too. Otherwise write a one-off.

For a local contact sheet, run `node .agents/skills/game-check/scripts/review-shots.mjs --cols 2 --width 640 <shot.png> ...` and open the temporary PNG it prints. Publish the original shots.

## Publishing the pictures

```
node .agents/skills/game-check/scripts/publish-shots.mjs --job <JOB-ID> --alt "<what it shows>" <picture>
```

This is a dry run. Look at every picture first, because the branch is public: nothing blank, and nothing private. Then run it again with `--push`, and paste the `markdown` it prints into the pull request's Screenshot section. It takes several pictures at once, with one `--alt` each in the same order.

It works in a temporary repository, so your branch and files are untouched, and it tries again when someone else pushes first. It refuses to replace a different picture of the same name: choose another name, or use `--replace` when the old one is yours and out of date.

## What this replaces

`publish-shots` replaces cloning or switching to the `pr-screenshots` branch, committing, and rebasing by hand after a refused push.

Before 26 Dec 2026 each agent wrote its own browser script. These parts failed, so don't bring them back:

- Playwright's default browser path: that version is often not installed.
- `--use-gl=swiftshader` alone: on Windows the game could not draw.
- Fixed sleeps, and opening a match without the loading scene, which is where the sprites load.
