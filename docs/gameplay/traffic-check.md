# Real-match traffic check (`QA27`)

Unit pathfinding tests can pass while tanks and trucks jam in live skirmish matches. This check runs real matches without drawing (the full `GameScene` ECS system stack at `15 Hz`, sampled every `1.0 s`) and measures where mobile ground units stall, spawn inside buildings, or claim to be moving with no way onward.

## What is counted

Only living, active, mobile ground units are observed (aircraft, trains, deployed units, `!canMove`, and unpacked mines/rigs are excluded).

| Metric | Rule | Exclusions |
| --- | --- | --- |
| **Stuck** | Wants to move (`hasPower`, finite target via `isMoving` or a cut-off `"move"` order into a disconnected `NavLayer` component) and spans `< 0.5` tile across a rolling `10 s` window. Records who, tile `(tx, ty)`, start/end time, duration, and what it stood against. | Firing recently (`max(2.5 s, 1.5 / attackSpeed)`), harvesting/reaping/collecting/loading/unloading, unpacking (`deploy`), out of fuel, or waiting in line within `8` tiles of a dock that was active within the last `10 s`. |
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

Measured with `U64` (`Knots.js`) on `master` `cf97fb8c`. Wall time for all five matches in parallel: about `80 s` on 4 cores.

> **History:**
> - Early 28 Dec 2026 (prior to `PR #617`): `4p seed 4, 10 m` lost `2,660` unit-seconds across `23` stuck events (`12` `>= 30 s`).
> - Commit `2037eea0` (after `PR #617` + `EC59`, before `B34`/`U07`): `32` stuck (`15` `>= 30 s`, `890` unit-s lost), `6` inside-building events (`B34`), `0` moving-no-way.
> - Commit `aa20e162` (after `B34` + `U07`): **`0` inside-building events** across all five matches; `43` stuck (`31` `>= 30 s`, `1,587` unit-s lost), `0` moving-no-way.
> - Commit `3b2ba2ed` (before `U64`): `26` stuck (`18` `>= 30 s`, `800` unit-s lost).
> - Commit `3bb10b81` (before `U64`; computer players now field about 40% more units): `28` stuck (`2` `>= 30 s`, `871` unit-s lost, `415` of them by one scout beside a parked mine).
> - Commit `cf97fb8c` (first version of `U64`, `KnotResolver.js`; computer players grow further with `AI42`): `17` stuck (`0` `>= 30 s`, `291` unit-s lost).

| Seed | Players | Min | Map | Living | Stuck | >=30s | Lost unit-s | Inside bldg | Moving no way |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 4 | 4 | 10 | 384x384 | 150 | 1 | 0 | 22 | 0 | 0 |
| 11 | 4 | 10 | 384x384 | 130 | 2 | 0 | 34 | 0 | 0 |
| 12 | 4 | 10 | 384x384 | 129 | 5 | 0 | 73 | 0 | 0 |
| 3 | 2 | 15 | 256x256 | 52 | 1 | 0 | 14 | 0 | 0 |
| 9 | 2 | 15 | 256x256 | 77 | 6 | 1 | 123 | 0 | 0 |

**Totals across 5 matches:** `15` stuck events (`1` `>= 30 s`, `266` unit-s lost), `0` inside-building events, `0` moving-no-way events. The long one is a rocket soldier in a small jam at the edge of a base on seed 9. It took 32 seconds and came loose by itself.

### What `U64` mended

- **Vehicles held beside a parked rig or mine for 30 to 60 seconds**, the biggest group in the history above. The way round began at a tile that the parked vehicle covered, or was not looked for at all when the vehicle had been pushed onto ground too narrow for it (`src/pathfinding/Detour.js`).
- **Marching groups that got split up and then stood still**, each vehicle waiting for another. The one with the longest way to go now never waits (`src/pathfinding/MarchOrder.js`).
- **Oil rigs that could never reach their seep**, because the computer player had put a factory right beside it. It now leaves three tiles free around a seep (`src/ai/logistics/LineNetworkController.js`).
- **Groups of one side, or of allies, that block each other** (`src/pathfinding/Knots.js`). Computer players seldom send two groups through one pass, so these five matches hardly show that. `src/pathfinding/__tests__/Knots.test.js` does.

```mermaid
flowchart TD
  A[Units touch, want to go on,<br>and got nowhere for 3 seconds] --> B{Do they pull<br>different ways?}
  B -->|yes| C[The ones with the shortest way out<br>drive to a place beside the route]
  B -->|no, but wedged for 8 seconds| D[The front one goes,<br>those in its way step aside]
  C --> E[The others pass]
  D --> E
  E --> F[Those who waited go on<br>with their own order]
```

A new order from the player is followed at once. Units on hold go back to their post afterwards, and factories send nobody into a knot. Units that arrive meanwhile join the ones that pass, or wait outside. Enemies don't make way for each other.

### What `U66` added: sorting it out before they jam

Once a second `src/pathfinding/Narrows.js` looks 45 tiles along the routes of all marching groups. Where two friendly groups would meet head-on between walls at most 4 tiles apart:

1. **Room for two lanes** (twice as wide as the widest unit): each group keeps to its right, and doesn't overtake on the other side.
2. **Room for one:** the group that gets there later takes another way, if that is quicker than waiting.
3. **No other way:** it waits beside the way out until the first is through.

`Knots.js` still unties whatever jams in spite of this. Two groups that swap sides, six starting places each, seconds until all are through, average and longest:

| Place | Tanks a side | Before | With `U66` |
| --- | ---: | ---: | ---: |
| Lane 2 tiles wide | 8 | 71, 83 | 42, 56 |
| Lane 3 tiles wide | 8 | 69, 89 | 30, 34 |
| Lane 4 tiles wide | 8 | 53, 59 | 27, 30 |
| Between the buildings of a base | 8 | 101, 121 | 57, 68 |
| Lane 1 tile wide, no way round | 8 | 111, 165 | 87, 108 |
| Lane 2 tiles wide | 12 | 79, 85 | 67, 90 |

The five matches above, run on 2 January 2027: `28` stuck events (`2` `>= 30 s`, `439` unit-s lost) before, `15` (`0` `>= 30 s`, `219` unit-s lost) with it.

## ASCII traffic maps

These show commit `aa20e162`, before `U64`. Run the check for current ones.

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
..:::.:M:~~~~:=..~::T...::..T~:~,..:~X~~M::~.:::
T.:....,~TT:.....T:T,,T.=.T,~T:T^....^MT~~....:^
::....T::::....=..:.:~~:=::~:::.:=....::^:T.....
~~~::T..:.....M:.::^^.,~=~,.^^:=.M:.....:..T.:~~
^^..TT~~:::T..::.:......=......T:::...T::,~TT.T^
.::TT:,....M::.......,~:=.~,........M:....,:.TT:
.::,.:::.::..:T:..:M:.XX=~~..T:..:T:...::::::,::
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
:::::..M:...:T=::,~~~..,=~..~~~,:::T:...M:.T.:::
..===~=B.*======.=======*=======.======XB.==~==.
::T::..M:...TT=:..::,...=~..,~:..::TT...M:.T.:T:
::.:::^.::...,=.:T.:~~~.=.,~~:.::..,..M::.^:::.:
T:...~:.....,~.......~~:=::~...^...~,T....:~,...
....TT,...:::.M.....:::....::..=.M.::::...,,T...
^^.T.:~::::::.::......::=::......::.::::::~..T.^
...T..,.,::M::.::T,,.:::=:T:.,,T:::.M:::~.,,.TT.
...~~~...~:.:.:T::.M:.X.=......::T:.:.:~T..~~~~.
.,~~~.T:..T~~:::.T..::M.BsM::....::^~~T..:T.~~~~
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
....:..M:.::.:::..::...~=~,...::T::=.^:.MX..:...
=====~=B.*==============*==============XXX==~===
,~.::..M:.::.,::..:::.,~=~~..::T.::=.::.M:.T::.,
.T:....:..::...~~^......=......:~~,..TM.......:T
T.::.,.T:..:.T:=.....:::=:::.....=,T.::.::.~T:::
..:..,:::..:,:M.....~,T.=..,~,...M..,...:::~^.:.
.::,~~..TT::~.::.:,..:::=:::,=,,.::.~T:TTT.~~,::
..~~,,..^..M::~~~:......=......:,~~.M:.....,,~~.
TT:...::^::..::::.:M:::.=.:T:.::.:::..:::::...:T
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
,.:...TM.^^^^.:^................X^:.^^^^M.T:...:
~~.*..:::.....=...:::.TT::T.::::...^.....::..*.~
===~~=.B.=*=============*=============*=B..=,~,=
~~.*..:M......=s..*::^^T::^^^:*:...^....M::..**~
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
:::*:..::::::.....::.TTT^:TT,s::..=.::::::..:*::
===~~=.B.=*==========.==*==.==========*=B..=,~,=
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

`tests/trafficCheck.test.js` runs `TRAFFIC_SHORT_MATCH_SPEC` (`2` players, seed `3`, `6` minutes, `256x256`, `~13 s` locally) in a native Node worker and enforces `TRAFFIC_SHORT_MATCH_LIMITS` from `src/ai/headless/trafficCheck.js`:

| Stuck | >=30s | Lost unit-s | Inside bldg | Moving no way |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | 20 | 0 | 0 |

- **Ratchet rule:** Whoever improves traffic lowers `TRAFFIC_SHORT_MATCH_LIMITS` in the same pull request. Nobody raises a limit without explaining why in the PR description.
- **Close with `U64`:** `1` unit stuck for `30 s` or more in all five matches, for `32 s`. The short match has none at all; one short wait is allowed, because any change to the game plays another match.
