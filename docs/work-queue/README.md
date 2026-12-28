# Work queue

Everything needed to take the game from today's repo (7 Dec 2026 review) to a finished, released game: 1870 rows.

| File | What it is |
|---|---|
| `queue_data.py` | Source of truth. Every row: questions, jobs, design system, per-unit graphics and stats rows. Edit rows here. |
| `queue_tool.py` | Finds, claims and measures work: `next`, `claim`, `show`, `release`, `status`, `stats`. Works out each row's state from GitHub. |
| `test_queue_tool.py` | Tests for the queue tools: `python3 -m unittest discover -s docs/work-queue`. CI runs them. |
| `seed.py` | Checks ids and dependencies, orders rows by dependency, writes `jobs.md` and `tasks.json`. Run `python3 seed.py`. |
| `house-rules.md` | Rules block pasted above every job prompt. |
| [certification.md](certification.md) | Release evidence for campaign continuity, player ownership and paired balance tests (QA03, QA11, QA14, QA17, QA18). |
| `review-rules.md` | How PRs are reviewed: conflict fixing, tests, and the check against [`docs/VISION.md`](../VISION.md). |
| `jobs.md` | Generated: every row as readable markdown, grouped. |
| `tasks.json` | Generated: data the tracker reads. |
| `decisions.md` | Generated: Markus's answers to the questions, and the jobs they rule out. |
| `tracker.html` | Tracker: answer question rows, copy prompts (house rules + your answers + job), set status. Serve this folder and open it; answers only persist in the hosted copy. |

## How a row moves

| State | Meaning |
|---|---|
| Waiting | A row it depends on is not done |
| Ready | `next` offers it, unless a live claim is changing the same single file |
| In progress | A `job/<ID>-...` branch exists and was pushed in the last 6 hours |
| PR open | Its job PR is not merged yet |
| Approval | A design system PR that waits for Markus to merge it |
| Held | Listed in `HOLDS` until its reason is gone |
| Done | A merged `job/` PR names it in the title, or it is listed in `CLOSED` |

`next` offers the rows in `FIRST` before all others, each with what it waits for, then the groups in `PRIORITY`, then the rows that free the most others. Merged `job/` branches stay on GitHub and don't block anything.

When Markus signs off the design system (`DS-OK`), add it to `CLOSED`, or every graphics and interface row keeps waiting.

## Row types

- **Player unit art review (UR01–UR104)** covers five reference units, 42 other 1950s designs, 48 original 2050 designs and their active successors, four shared visual passes, four logistics roles and a final comparison. Search by reviewed sprite ID. Existing drawing jobs own first renders.

- **Questions (Q01-Q85):** one decision each, multiple choice with a recommendation. Jobs list the questions they follow; copied prompts include your answers.
- **Design system (DS01-DS27, DS-OK):** small steps covering look, UI/UX, gameplay feel, unit and building art specs, effects, audio language and balance framework. `DS-OK` is the sign-off: every graphics row and interface row waits on it.
- **Graphics rows (GA-*, GB-*, GC-*, GN-*, GT*, GV*, GU-*):** art only, one row per unit and per building per faction (`GA-*` UN Containment Command, `GB-*` Non-Aligned Liberation Front, `GC-*` Geneva Energetics Commission, `GN-*` Neutral), plus terrain, effects and UI art.
- **No walking machines (NW01-NW14):** rebuild Faction C's 11 legged vehicles on tracks (Q54), one row per unit.
- **Vehicle sizes (SZ01-SZ05):** builders at 3x, crystal harvester 1.5x, metal truck 2x, and every unit re-rendered sharper.
- **Harvesting, mining, oil rigs and petrochemicals (DS27, EC11-EC20, HM01-HM08, GT08):** ten resources (incl. `plastics` & `helium`), organic variable-shape strip mines (`>= 12x12`), mobile mines that stay where they unpack, onshore & offshore oil rigs, amphibious hover-tanker barges, Petrochemical Plant (6 oil rig techs), metal truck, food harvester, Farms, trading, smog, and Tier 1 bootstrap.
- **Very large maps and campaign (LM01-LM03, CM01-CM12):** each mission doubles the map's width and height and keeps the base; `CM08-CM09` add the War Chronicle briefing player/Codex and three-faction Act IV set-pieces; `CM11` adds C&C-style channel-surfing briefings, three-channel live radio broadcasts and rival post-mission newspaper front pages; `CM12` adds the 34-character First War cast catalog and portrait/callsign slots (`GV31`).
- **2050 expansion (EX01-EX21, SY01-SY18, CU01-CU05, GA/B/C/N-X*, GA/B/C/N-Y*, SA/B/C/N-X*, SA/B/C/N-Y*):** selectable 2050 Reclamation War ruleset carrying forward every original C&C Tiberian Dawn unit — headlined by the **Orca 2050 Air Wing** (`EX05`: Orca Mk.IV Assault VTOL, Orca Strike Bomber, Orca Carryall & VTOL Pad) and **Missile Gunboat Mk.III** (`EX03`) — plus the `<prefix>-2050-<id>` art/catalog pipeline (`EX19`), standalone `units-2050.json`/`buildings-2050.json` & 8×13 damage matrix (`EX20`), per-unit and per-building 2050 graphics (`GA/B/C/N-X*`, `GA/B/C/N-Y*`, `SY01-SY18`, `CU02-CU04`) and stats (`SA/B/C/N-X*`, `SA/B/C/N-Y*`) with `EX05-EX08` as faction sign-offs, unmanned autonomy (`EX09`), modern combat systems (`EX10`), 2050 superweapons (incl. GOS asteroid-drop mine creator) & cargo-jet parachute drops (`EX11`), vitrified fauna & sea-platforms (`EX12`), Storyboard II Chronicle presets (`EX13`), campaign map units/pieces (`CU01-CU05`), the three 4-mission 2050 campaigns (`EX14-EX17`, tested by `QA14`), crystal-dependent towns & selective maritime strait blockades (`EX18`), and the 23-character 2050 campaign cast catalog (`EX21`, gated after `QA11`).
- **Story deep dive & passing engine mechanics (M17, EC28-EC29, GV10, AU09, C13-C16, U22-U23, U25, B13):** bolide crater anomalies, convoy haulage crates, crystal encroachment & wall cracking, War Chronicle art/audio, directional cover, suppression/prone, garrisoning & firing slits, turret traverse/casemates/flank armour, elevation/ballistic sight occlusion, wired 1950s aircraft flight modes & interception, air transport/carryall, and per-building power toggle & traits.
- **Core RTS features & AAA SDLC (U24, B14, M18, UI21-UI22, GM16-GM17, AI13, GV11, AU10, E09-E10, F20, P05, QA07-QA12, QA15-QA16, MP12, R06-R11):** Scatter/Patrol/Escort/Hold Fire & hotkey conflict fix, primary factory/hold/repeat queue, destructible road bridges & clearable props, camera bookmarks/idle cycling/Tab subgroups, diplomacy/tribute, Regicide/Annihilation/Sudden Death win modes, Replay Theatre, tactical AI, persistence decals & ambience, WebGL context recovery, and automated SDLC gates (typecheck/determinism lint, versioned migrations, strict bundle/VRAM budgets, 50k command fuzzing, 4-hour soak, viewport/a11y/campaign/security/netcode-load certification, single-source-of-truth/duplicate-concept SARIF ratchets & metamorphic propagation, staging/offline/ops/docs, Gold Master `release:verify`, and LiveOps).
- **Graphics levels (P04, P06, P07):** five levels from Very low to Ultra, each with its own size of every picture (downscaled copies), and an automatic choice from the computer's specs and a short drawing test (Markus, 27 Dec 2026).
- **Built the wrong way round (M28-M30, U27, P08, P09, E11; also C15, RA03, RA10, CM02):** units that go behind buildings and trees, moving water, roads that read as roads, vehicles that turn and brake, no stutter when scrolling, smaller pictures and saves (Markus, 27 Dec 2026).
- **Second review (AI18, C22, M40; also C06, U07, EC23):** a computer player that trains and attacks, shots that can miss or hit a house in the way, sun shadows that fade at night (Markus, 27 Dec 2026).
- **Building units and cancelling (B15, B16, UI02, EC31):** a cancel button on every order, soldiers from the barracks and vehicles from the factory in a match, and separate tabs for them. A refinery brings its harvester, a new mine brings no truck (EC31; Markus, 27 and 28 Dec 2026).
- **Menus during a match (UI01, UI10, UI12, UI23-UI27, GU-RES):** a small top bar with resource icons and both power bars, a menu to save and exit, one key map, thumbnails for everything you can build, panels that close, move, resize, snap and hide, a radar that opens into a big map, and more browser windows on one match (Markus, 27 Dec 2026). Keys: [`keyboard-shortcuts.md`](../gameplay/keyboard-shortcuts.md). See [`in-play-menus.md`](../design-system/in-play-menus.md).
- **Menus: faults and gaps (UI28-UI37, M27, F21):** a map that runs away while the pointer is on a menu, settings that do nothing, an overview of all bases, a guide to each side, a setup screen that matches the game, one look from the first second, a map editor that keeps your work, unused files gone, shared kit control fixes (hoverable disabled reasons, scrollbar-safe upward dropdowns, multi-resource cameos), starting tech tier & setup memory, DS21 failure recovery & load-race protection, and `?debug=ui` gallery sync. From a review that Markus passed on, 27 Dec 2026.
- **Flares, gas, smog and fires (M31-M33, U28, C18-C21, EC32, AI16, AU13, GV15-GV20):** guards and units in trouble fire flares, gas and smog drift with the wind, grass and woods burn on by themselves, each with full animations and a reason to use it (docs/gameplay/flares-gas-smog-and-fire.md). Asked for by Markus, 27 Dec 2026.
- **Planes at civilian airports (U29):** military planes refuel and are repaired at the airports of towns and cities. Asked for by Markus, 27 Dec 2026.
- **Life in towns (TW01-TW13, AI17, AU14, AU15, GV21-GV23, GV30, GV31):** rules and ratios for how towns are laid out, people with a day of their own, hiding and cheering, a fire brigade, traffic with accidents, weddings, drunks and about 70 more events, pets, a building and a soldier per side for liaison, propaganda or advertising (docs/gameplay/life-in-towns.md), plus 24 standard civilian archetypes with deterministic per-resident visual variations, tint masks, and campaign portrait/callsign slots (`TW13`, `GV30`, `GV31`; docs/gameplay/characters-and-civilians.md). Asked for by Markus, 27 Dec 2026.
- **Dangerous animals (M35-M37, GV25, GV26, AU16):** wolves, bears, crocodiles, panthers and more, fitting each region, and a new wetland and jungle region (docs/gameplay/dangerous-animals.md). Birds that fly out of trees are M34. Asked for by Markus, 27 Dec 2026.
- **War and life (WL01-WL20, C23, AI19, GV27):** pipelines that burn, war dogs, stampedes, radio broadcasts in towns, surrender, soldiers with names, radio silence, a dam that breaks, tides, two people leading one army and more (docs/gameplay/war-and-life.md). Asked for by Markus, 27 Dec 2026.
- **What people say (VO01-VO07, WL10):** opinions on the radio, on the street and from idle soldiers, with voices made with Gemini by Antigravity (docs/gameplay/what-people-say.md), plus per-resident vocal micro-variations across 6 regional accent families × 3 adult age timbres × 5 temperaments and named campaign voiceprints (`VO07`; docs/gameplay/characters-and-civilians.md). Asked for by Markus, 27 Dec 2026.
- **After the battle (EC33, C24, WL06, GV29):** a reclamation vehicle for each side, soldiers who clear rubble and fight fires with hoses (docs/gameplay/war-and-life.md). Asked for by Markus, 27 Dec 2026.
- **Pollution (PL01-PL12, AI20, AU17, GV28):** dirty air, water and ground, sick towns, soldiers and staff, protest, a council with rules and inspectors, acid rain, oil spills, the great smog, a warming world and cleaning up (docs/gameplay/pollution.md). Asked for by Markus, 27 Dec 2026.
- **Work vehicles (U30-U33, EC34, EC35, UI38):** what harvesters, trucks, supply, repair and reclamation units do by themselves, one set of rules for all: fleeing and coming back, further fields, fair share of mines, going to repairs, and saying why they wait (docs/gameplay/work-vehicles.md). Asked for by Markus, 27 Dec 2026.
- **Work you can see and hear (U34, U35, EC36, EC37, GV32-GV41, AU18, AU19):** animations and sounds of harvesting, mining, filling and emptying, of every other kind of unit, and resources that behave like themselves; first of all, showing the animations that are drawn already (docs/gameplay/working-animations.md). Asked for by Markus, 27 Dec 2026.
- **Civil services, flights and people at work (TW14-TW17, GV42-GV46, AU20, VO08, EX22):** ambulances and hospitals, police, passenger jets and other civil aircraft, town works and some 60 further trades (docs/gameplay/civil-services-and-flights.md). Asked for by Markus, 27 Dec 2026.
- **The civilian side (TW18-TW22, AI32, GM18, UI39, GV47):** a side run by the computer that builds and rebuilds towns, leads their people, trades and bargains with the players; later a person can take the seat (docs/gameplay/civilian-side.md). Asked for by Markus, 28 Dec 2026.
- **Difficulty in every mode (GM19, M42, CM13, MP13):** two players with one faction, an opponent in matches from the map editor, and levels for campaigns and for computer players online. Offered after Markus asked about it, 28 Dec 2026.
- **Middle Eastern buildings, rooftops and cursors (CV29, CV30, U39, GV51, UI13, UI40):** the desert countryside and old towns, soldiers on flat roofs, and order cursors in the match. Asked for by Markus, 28 December 2026.
- **Bazaar streets (CV31, TW23, U40):** old quarters where houses share walls, stack up and climb over narrow lanes, and how to move, see and fight in them. Asked for by Markus, 28 December 2026.
- **Terrace houses from recipes (CV32, CV33, M43):** one house model gives many houses with other roofs, fronts and colours. Asked for by Markus, 28 December 2026.
- **People at work in every building (B26-B28, TW24, GV53-GV55, VO09):** mechanics, generals, guards, dock hands and shopkeepers who come with their building and show what it is doing (docs/gameplay/building-staff.md). Asked for by Markus, 28 December 2026.
- **Small things that give way (M44, M45, GV56, GV57, AU21):** fences, lamp posts, stalls, shrubs, flowers and crops that bend, break and come back (docs/gameplay/small-things.md). Asked for by Markus, 28 December 2026.
- **Street lights (TW25, EC45, GV58):** lamps that light up and go dark with a town's power, and Geneva's offer to put up its own. Asked for by Markus, 28 December 2026.
- **Aircraft crashes (C27, C28, U41, GV59, GV60, AU22):** aircraft that fall, hurt what they land on and never come down twice the same way, and crews who get out (docs/gameplay/aircraft-crashes.md). Asked for by Markus, 28 December 2026.
- **Sinking ships and sailors (M46, NV13-NV15, U42, U43, M47, M48, GV61-GV64, AU23):** wrecks that block shallow water, ships that run into them at night, salvage ships, sailors who swim ashore, sharks, and very rarely orcas and dolphins (docs/gameplay/sinking-ships.md). Asked for by Markus, 28 December 2026.
- **Australian surprises and animal noises (M49, GV65, AU24):** drop bears, boxing kangaroos and kookaburras, and a voice for every bird and animal. Asked for by Markus, 28 December 2026.
- **Mines that grow and resources that last (EC23, EC46-EC51, M50, GV66, GV67, AU25):** no seam or oil seep runs out; an oil rig on land pumps diesel; mines and oil fields go deeper by upgrades; fields rest, crystal keeps its root, and a new pair of animals comes out of the forest when a herd is gone (docs/gameplay/where-resources-come-from.md). Asked for by Markus, 28 December 2026.
- **Warnings when something runs low (EC52, AU27):** one line, one tone and one voice for each shortage, naming what is short and who stopped. Asked for by Markus, 28 December 2026.
- **Slopes, cliffs and deep ore (M51-M54, U44, GV68, GV69):** pit walls stop vehicles, vehicles tilt on ramps, cliffs are built from large pieces as in the original games (docs/gameplay/cliffs-and-slopes.md), ores lie together as in real mining areas and deep under signs on the ground (docs/gameplay/where-ore-lies.md). Asked for by Markus, 28 December 2026.
- **Room for the base and fields further out (M55, M56):** the first crystal field moves away from the headquarters, and every start gets second and third fields. Asked for by Markus, 28 December 2026.
- **Traffic in the base (U45, U46, AU28):** trucks clear the dock, idle vehicles make room, and waiting ones honk. Asked for by Markus, 28 December 2026.
- **Light poles (B29, GV70):** cheap light for bases of all sides, with the lamps of TW25 and the switch of B12. Asked for by Markus, 28 December 2026.
- **Loads, heaps and food (EC36, EC53, EC54, GV71, GV72):** trucks show how full they are and tip, the refinery has a place and a heap for each material, and food goes to a food depot. Page `docs/gameplay/refinery-and-food.md`. Asked for by Markus, 28 December 2026.
- **Warming and disasters (PL08, PL13-PL31, UI43, AI35, AU29, GV73-GV83):** what all sides burn warms the world in four steps within one long skirmish: ice, rivers, grass, woods, farms and coast change slowly, and floods, cyclones, drought, dry thunderstorms with fires, dust and slides get more likely; forecast, protection, rescue, and cooling the world again (docs/gameplay/warming-and-disasters.md). Asked for by Markus, 28 December 2026.
- **Climate talks (GM20-GM26, UI44, UI45, AI36, AI37, TW26, MP14, VO10, GV84):** offers with conditions, kept and broken promises, ultimatums, wars with an aim and peace over the warming, in skirmishes with 2 to 8 sides (docs/gameplay/climate-talks.md, with a mock-up). Asked for by Markus, 28 December 2026.
- **Ways to win for 2 to 8 sides (GM27-GM37, UI46-UI48, AI38, AI39, MP15, QA19, VO11, GV85, GV86):** the wins of GM04 to GM10 with numbers for many sides, wins by council, peace, protection, trade, a cure, a set end, secret aims and holding out together, who shares a win, and what a beaten player does (docs/gameplay/ways-to-win.md). Asked for by Markus, 28 December 2026.
- **Trade for a stopped build (EC55, UI49, UI50):** a button on a build that waits for a material opens a trade menu that is already filled in, with the exchange or with another side (section 7 of docs/design-system/click-for-options.md, with a mock-up). Asked for by Markus, 28 December 2026.
- **Long matches (B10, B11, EC23, QA06, UI20, MP11):** matches of two hours or more (Q72-Q78): researched tiers, standing orders for bases, lasting seams, and saving on and offline.
- **Ways to win and a more realistic war (AI10-AI12, GM04-GM15, AB15, AB16, EC24-EC27, M15, U19):** five new wins (Q79), towns, junctions, fuel depots, soldiers and other help from friendly towns, weather, rail bridges, and computer players that lay lines first.
- **Ground that changes (M19-M25, U26, GT13, GV11, B17, GV14):** tiles get wet, muddy, cracked, burnt, shelled and touched by crystal; vehicles leave tracks, many soldiers leave footprints, busy ways become trails, and soldiers who spot strange tracks are more vigilant, gunfire tears up trees that slowly grow back, trucks crush flowers, and neglected buildings get moss (Markus, 27 Dec 2026).
- **Night and day (M16, B12, C12, U20, U21, AB17, AB18, FW05, AI12, GV09):** lights on or off per base, bombs that miss a dark one, and guards that get tired, engines heard in the dark, trip flares, star shells and night drops.
- **Stats rows (SA-*, SB-*, SC-*, SN-*):** data only, one row per unit and per building per faction.
- **System jobs:** Foundation, Engine, Map, Unit behaviour, Combat, Economy, Base building, Game modes, Campaign, Interface, Fog of war, AI opponent, Audio, Performance, Quality, Ollama advisor, Unit learning (ML), Multiplayer, 2050 expansion, Release.

## Review notes behind the queue (7 Dec 2026)

- `npm run build` fails (missing `/manual-texture-test.js`); New Game shows a test scene.
- The map generator runs headless in Node and produces maps, but the game never calls it.
- Economy, building placement, Ollama advisor and TensorFlow code exist but are not wired into the game.
- All 9 jest suites fail (64 of 223 tests), mostly calling methods that no longer exist.
- 166 `Math.random` calls in source: the simulation must move to a seeded RNG before multiplayer.
- The public repo contains EA's original MIX/SHP files and sprites converted from them (F02, F03).
- 26 Dec 2026: roster and mechanics updated to follow the original Command & Conquer (Tiberian Dawn) across three factions plus Neutral units, preserving all 144 already-merged rows and `NW01-NW14`. C&C unit and building names are allowed; EA binary asset files (`.mix`, `.shp`, `.pal`, `.aud`) remain banned.
- 26 Dec 2026: 2050 expansion docs and queue (`EX01-EX08`) updated so all original C&C Tiberian Dawn units — especially the **Orca Air Wing** (`Orca Mk.IV Assault VTOL`, `Orca Strike Bomber`, `Orca Carryall`) and **Missile Gunboat Mk.III** — evolve into the 2050 edition.
- 26 Dec 2026: Markus ruled out GDI, Nod, The Forgotten and mutants. The factions keep their story names: UN Containment Command (UNCC), Non-Aligned Liberation Front (NALF) and Geneva Energetics Commission (GEC). `test_queue_tool.py` fails if an old name comes back.
