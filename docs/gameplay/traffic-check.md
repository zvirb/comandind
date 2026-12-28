# Real-match traffic check (`QA27`)

Unit pathfinding tests can pass while tanks and trucks jam in live skirmish matches. This check runs real matches without drawing (the full `GameScene` ECS system stack at `15 Hz`, sampled every `1.0 s`) and measures where mobile ground units stall, spawn inside buildings, or claim to be moving with no way onward.

## What is counted

Only living, active, mobile ground units are observed (aircraft, trains, deployed units, `!canMove`, and unpacked mines/rigs are excluded).

| Metric | Rule | Exclusions |
| --- | --- | --- |
| **Stuck** | Wants to move (`hasPower`, `isMoving`, finite target) and spans `< 0.5` tile across a rolling `10 s` window. Records who, tile `(tx, ty)`, start/end time, duration, and what it stood against. | Firing recently (`max(2.5 s, 1.5 / attackSpeed)`), harvesting/reaping/collecting/loading/unloading, unpacking (`deploy`), out of fuel, or waiting in line within `8` tiles of a dock that was active within the last `10 s`. |
| **Inside building (`B34`)** | Stands on a tile occupied by a blocking building (`blocksGround !== false`) for `>= 2` consecutive `1 s` samples. | Unloading or queued haulers at their own `homeRefineryId`, and vehicles actively lifted by a repair bay. |
| **Moving, no way** | Eligible moving unit with an empty/exhausted path, no local `NavLayer` fit within `2` tiles, a goal in a disconnected nav component, or a blocked next step while off-nav, for `>= 2` consecutive `1 s` samples. | Harvesting/loading/unloading/waiting at a working dock, unpacking, or out of fuel. |

## How to run it

Run all five canonical matches (parallel native Node workers) and print the table, hotspots, and ASCII maps:

```bash
npm run traffic:check
```

To also save the `1500x980` contact-sheet PNG (`traffic-maps.png`) and raw JSON (`traffic-report.json`):

```bash
node scripts/ai/check-traffic.mjs --out /tmp/traffic-qa27
```

Custom slices are supported for diagnosis: `--seeds 4,11 --players 4 --minutes 10 --biome temperate --difficulty normal --concurrency 4`.

## Baseline (28 Dec 2026)

Measured on commit `2037eea0` (branched from `master` `5c9397e4`; simulation logic identical to `a1ebbc54`). Wall time for all five matches in parallel: `88.5 s`.

> Note: Prior to `PR #617` (`stuckHaulers.js`), `4p seed 4, 10 m` lost `2,660` unit-seconds across `23` stuck events (`12` `>= 30 s`). The figures below include `PR #617`'s `30 s` stuck-hauler escape and `EC59` balance pacing.

| Seed | Players | Min | Map | Living | Stuck | >=30s | Lost unit-s | Inside bldg | Moving no way |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 4 | 4 | 10 | 384x384 | 99 | 5 | 0 | 106 | 0 | 0 |
| 11 | 4 | 10 | 384x384 | 95 | 14 | 6 | 408 | 3 | 0 |
| 12 | 4 | 10 | 384x384 | 85 | 12 | 9 | 354 | 1 | 0 |
| 3 | 2 | 15 | 256x256 | 41 | 1 | 0 | 22 | 1 | 0 |
| 9 | 2 | 15 | 256x256 | 47 | 0 | 0 | 0 | 1 | 0 |

**Totals across 5 matches:** `32` stuck events (`15` `>= 30 s`, `890` unit-seconds lost), `6` inside-building events (`B34`), `0` moving-no-way events.

### Hotspots for `U64` and `B34`

- **`mine-truck` jammed against `oil-rig` / `mobile-mine` (`U64`):** Almost every `>= 30 s` jam on seeds `11` and `12` (`29.1 s` to `42.2 s`) is a `mine-truck` stuck against an unpacked `oil-rig` (`#841`, `#842`, `#846`, `#848`) or `mobile-mine` (`#917`) until `stuckHaulers.js` hits its `30 s` escape timer.
  - Seed 11: `mine-truck#661 (player4)` at `(201,71)` `31.2s`, `mine-truck#828 (player4)` at `(200,71)` `31.2s`, `mine-truck#652 (player1)` at `(312,201)` `30.2s`, `mine-truck#829 (player2)` at `(183,313)` `30.1s`, `mine-truck#835 (player4)` at `(201,71)` `30.1s`, `mine-truck#828 (player4)` at `(201,71)` `30.1s`.
  - Seed 12: `mine-truck#658 (player3)` at `(55,202)` `42.2s`, `mine-truck#832 (player1)` at `(313,200)` `31.2s`, `mine-truck#840 (player4)` at `(201,71)` `31.2s`, `mine-truck#652 (player1)` at `(312,201)` `30.2s`.
- **Infantry inside newly built buildings (`B34`):** Across seeds `11`, `12`, `3`, and `9`, `player2` gets a `rifle` trapped inside its `refinery` at `t=37 s` (staying stuck for `204 s` on seed `11`, `110.5 s` on seed `12`, and `1 s` on seeds `3` and `9`). Seed `11` also briefly placed `rocket#900` inside `hq#664` and `rocket#910` inside `barracks#771` (`1 s` each).
- **Brief combat/scout jams:** On seed `4`, three `scout` vehicles bunched near `(186,290–292)` for `20.1–22.1 s`, and two `mine-truck` vehicles paused against `rifle` infantry for `20.1–22.1 s`.

## ASCII traffic maps

Legend: `B` starting base, `M` strip mine, `s` stuck `< 30 s`, `X` stuck `>= 30 s`, `!` inside blocking building, `?` moving with no way.

### Seed 4 (`4p`, `10m`, `384x384`)

```text
..::.:..,,.....~~.::T..=.:..T::.~~^..:.,,..:.::^
::.::::.,:::::^.~~..:::.=.:::..,~..:::::,^::::.:
..:...T::::.TTT..:...TT:=::T...::.TTT..:::TT..:.
.::.TT....:.,~~..:T^.:M:B:M:..T:..~~,.:....TT..:
,.,,::.,.::....:.::T~::...s:MT:::::....:.,.:^,~^
.::~:::::::M.:::..:TT.,~=~~.:::..::TM*:::::::~,:
.::TT:,....:::.......,~:=.~,........::....,:.TT:
..^.TT~~.T::.:M:.....=======...T.M:T.:TT:,~.T...
~~~..T...:.......:.....~=~.....:.......::.....,~
::....T::M:....=..:.:~~:=::~:::.:=....::^:T.....
T.:.....~.::.....T:T.,,:=:T,,T:T^....:.T,,.....^
.^::T~:Ms,,~~:=..~~~,...::..T~~~,..:~~~,M::~.:::
..===~=B.*===========::=*=::===========*B.==~==.
..:::.:M:~~~~:=..~::T...::..T~:~,..:~~~~M::~.:::
T.:....,~TT:.....T:T,,T.=.T,~T:T^....^MT~~....:^
::....T::::....=..:.:~~:=::~:::.:=....::^:T.....
~~~::T..:.....M:.::^^.,~=~,.^^:=.M:.....:..T.:~~
^^..TT~~:::T..::.:......=......T:::...T::,~TT.T^
.::TT:,....M::.......,~:=.~,........M:....,:.TT:
.::,.:::.::..:T:..:M:.~~=~~..T:..:T:...::::::,::
,^,~::...::...:T::^T,:M:B.M:~T^::T:T..::...:^~~.
.::.TT....:.,~~..:T^.:::=:::..T:..~~,.:....TT..:
..:...T.^^:...T..:...,.*~:.,...:..T...:^^.TT..:T
::..::..~~,.TT..,,...::.=.:::...~.T^T.:~~..::.^:
```

### Seed 11 (`4p`, `10m`, `384x384`)

```text
.....::......T:...T::::=..::::TT..^:......:.:...
...TT.~~~~~........~.::T=:T:.~.........~~~~,.T..
..T::::.~~~~...:T...::::=::::...T:...^~~~.::::T.
:,~~:~.TTT.~,.,,,~::^:M.B.M:^.:~,,~.,~.TTT.~:~~~
.,~~~.T:...T,.::.T..::...X::M..T.:::,,...:T.~~~~
..~~~~...T:M:.:T::.....^=...::.::T:.M*:TT..,~~~.
...T..,.,:::::.::T,,.:::=:T:.,,T:::.::::~.,,.TT.
::....,::::...M::...=========..:.M:...::::,....:
....TT,...:::.:.....:::..=.::......::::...,,T...
T:...~:..M..,~.......~~:=::~...^...~,T....:~,...
:..T::^.:.:..~=^:T..,~~.=.,~~:.::^.,....:.^::TT^
:::::.!M:...:T=::,~~~..,=~..~~~,:::T:...M:.T.:::
..===~=!.*======.=======*=======.======XB.==~==.
::T::..M:...TT=:..::,...=~..,~:..::TT...M:.T.:T:
::.:::^.::...,=.:T.:~~~.=.,~~:.::..,..M::.^:::.:
T:...~:.....,~.......~~:=::~...^...~,T....:~,...
....TT,...:::.M.....:::....::..=.M.::::...,,T...
^^.T.:~::::::.::......::=::......::.::::::~..T.^
...T..,.,::M::.::T,,.:::=:T:.,,T:::.M:::~.,,.TT.
...~~~...~:.:.:T::.M:...!......::T:.:.:~T..~~~~.
.,~~~.T:..T~~:::.T..::M.B.M::....::^~~T..:T.~~~~
:,~~:~.TTT.~,.,,,~::^:..=..:^.:~,,~.,~.TTT.~:~~~
:..::,:.~~~~...:T.,.::.*~:.::.,.T:...,~~~.::.:..
...TT.~~~~~.TT.T...,T::T=:T:.,...T..T.~~~~~~.T..
```

### Seed 12 (`4p`, `10m`, `384x384`)

```text
.,...T...TT....^..TT...~=~,...T..^....TT...T..^.
....:.....::~~:.:::.:...=,..:.:.:.::~,:.....:...
..:T:^...T..,~~,.:...^::=::^...:.,~~,..TT...:T:.
.T......:::...T~.,....M.B.M....,:~.T..:::......T
......:..::.^.T.:::::.:..X:.M::::.TT^.^:..:.....
T::..::::^:M.::^.....T::=:::::...^::M*:^::::..:T
..~~,,..^..:::~~~:......=......:,~~.::.....,,~~.
.::,~,TTT.:T~.M:.::.=::.=:::..::.M:.~T:.TTT.~,::
..:..~.::..:~,...=.,~~..=..~~~......~.:.::.~..:.
T.::.,.T:M.:.T:=.....:::=:::.....=,T.::.::.~T:::
.T:....::.::..=~~:......=.:....^~~...:..::.....T
....:..M:.::.:::..::...~=~,...::T::=.^:.M:..:...
=====~XB.*==============*==============XB.==~===
,~.::..M:.::.,::..:::.,~=~~..::T.::=.::.M:.T::.,
.T:....:..::...~~^......=......:~~,..TM.......:T
T.::.,.T:..:.T:=.....:::=:::.....=,T.::.::.~T:::
..:..,:::..:,:M.....~,T.=..,~,...M..,...:::~^.:.
.::,~~..TT::~.::.:,..:::=:::,=,,.::.~T:TTT.~~,::
..~~,,..^..M::~~~:......=......:,~~.M:.....,,~~.
TT:...::^::..::::.:M:::.!.:T:.::.:::..:::::...:T
...TT.:T..:...T.:.:.:.M.B.M..T:.:.T...:..T:..T..
.T......:::...T~.,......=......,:~.T..:::......T
..::::......,,~~..T..^:*~::^..T.^~~,,,......:::.
^...:.....::~~:.:::.....=,..:.:::.:,~,:.....:.T.
```

### Seed 3 (`2p`, `15m`, `256x256`)

```text
...~~,..^.....~~,:...T..::.T...::~~.....^...~~,.
^T:...T...:::.,~~~........^....,~~~.:::...TT...:
TT:::,~~~TT::::.....::..::.::......:::TT,~~~:::T
T....~....::::::::..^.:::::....:::::::,.*...,...
....^..^....TT...::.^.........:::..^T...........
::.:::T:.........T:::...M:..::::T..T......T:::::
.,............T:::::,:..:..:::::::TT..^.........
.......T^::::....~~.=....T..=.~~,...::::^T......
~,T:::.T...M.....=.~~::,~~::~~.=.........T.::::,
,::::......::::=:::::.......::::.=:T........::::
,.:...TM.^^^^.:^................s^:.^^^^M.T:...:
~~.*..:::.....=...:::.TT::T.::::...^.....::..*.~
===~~=.B!=*=============*=============*=B..=,~,=
~~.*..:M......=...*::^^T::^^^:*:...^....M::..**~
~,...TT::,....:^........:........^.....,.:T:...,
,::::........T:=:::::.......::::.=::M::.....::::
~,T:::...........=.~~::.~,.:,~.=...........::::,
......TT^::::....~.=.~,,.,,~~=.~,...::::^TT.....
.,............T:::::,:..M..:::::::TT..^.........
::.::TT..T..^...T::::..:::..::::T...^..T..TT::::
.^^.........TT...::.^.T...T...::...^T.........^^
T....~....::::::::..^.:::::....:::::::,.*...,...
TT:::.~~~T^::::.....::..::.::......:::^T~~~~:::T
:T:...,,..:::..~~~........^....,~~,.:::...,T..:T
```

### Seed 9 (`2p`, `15m`, `256x256`)

```text
:.....::::TT::.,~~T..TT....T..T,~,..::T::::....,
::....:::::....,~...~,,::::,~,..~,.....::::....:
::T.....:::,...~,...~~...~:~~...,~,..,:::T....::
...........T:TT.^:..^..........::.TT::T.*.......
::T...,,.,,..::T.:::.........:::.T::...,..,...T:
::::::.TT.......:T::T..:M:...::T:.......TT.:::::
.T::::::......,,,~,.^::.:..::.,~~,,.......:::::.
~~~:::^::::.TT.,,,..=..=.==.==.,,,..T..:::^:::~~
~~~.TT..TT:M::...=::...:~,...::=...:::.TT...T.~~
..........:::..=...:::.,,,.:::...=...::.........
...,~~~M.::...=.TT....TT:.T....:T.=...::M.~~~,..
:::*:..::::::.....::.TTT^:TT,:::..=.::::::..:*::
===~~=.B!=*==========.==*==.==========*=B..=,~,=
:^:*:..M.::::.....*:..TTT:T..:*:..=.::::M:..:**,
...~~~~:::::^.=.TT....:::^T....TT.=.^.::.:~~~~,.
..........::...=...:::.,,,.:::...=..M::.........
,,,.T...TTT:::.T.=:::..:~,:..:::=T.:::.TT...T.,,
~~~,::^::::TTT.::..====...====..::.TTT::::^::,~~
.T::::::......,,,~,.^::.M..::.,~~,,.......:::::.
::::::.:T.......:T:T^..:::..:T:T:.......T^.:::::
::T..:........:..:::..........::..::.......:..T:
...........T:TT.^:..^..........::.TT::T.*.......
..T.....:::,.T.,,...,.......~....,...T:::.....T:
:::....::::....~~...~~~,:,,~~,..~~.....:::.....:
```

## Short test gate and ratchet rule

`tests/trafficCheck.test.js` runs `TRAFFIC_SHORT_MATCH_SPEC` (`2` players, seed `3`, `6` minutes, `256x256`, `~10 s` locally) in a native Node worker and enforces `TRAFFIC_SHORT_MATCH_LIMITS` from `src/ai/headless/trafficCheck.js`:

| Stuck | >=30s | Lost unit-s | Inside bldg | Moving no way |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | 22 | 1 | 0 |

- **Ratchet rule:** Whoever improves traffic lowers `TRAFFIC_SHORT_MATCH_LIMITS` in the same pull request. Nobody raises a limit without explaining why in the PR description.
- **Target after `U64` and `B34`:** `0` units stuck for `30 s` or more across all five canonical matches, and `0` inside-building events.
