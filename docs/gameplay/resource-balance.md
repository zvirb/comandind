# Resource Balance (EC59)

This document records the sources, sinks, steady-state tier throughput, Cherenkovite crystal audit, anti-exploit rules, and Before vs After verification for the 10-resource economy and power grid.

> **Forward check for future economy jobs (`B10`, `EC17`, `EC40`, `EC57`):**
> Whenever you add a resource source (such as `EC17` Petrochemical Plant plastics / helium separator), change a trade ratio (`B10` trade depot), or adjust mining, pipeline, farm, unit, or building costs, re-run:
> ```bash
> npx jest --runInBand tests/balance/resourceBalance.test.js
> ```

---

## 1. Sources & Sinks Across All 10 Resources + Power Grid

| Resource | Tier | Primary Source(s) | Primary Sink(s) | Current Status |
| --- | :---: | --- | --- | --- |
| `food` | 1 | `farm` wheat (`14 / 20 / 28` per cycle at T1–T3) + livestock + wild herds via `food-harvester` (`capacity: 32`) | Infantry, vehicles, buildings (except `farm` and `food-harvester` to prevent deadlock), farm upgrades (`10` / `16`) | Active |
| `concrete` | 1 | `mobile-mine` on concrete strip-mine seams via `mine-truck` | All buildings, walls, turrets, vehicles, farm upgrades (`8` / `12`), `buried-lines` (`32`), building repairs (`0.5×`) | Active |
| `steel` | 1 | `mobile-mine` on steel strip-mine seams via `mine-truck` | All buildings, units, network lines (`1–3`/post), supply `airDrop` (`14`), tech upgrades (`16–38`), repairs (`0.5×`) | Active |
| `diesel` | 2 | `oil-rig` on land oil seeps via `EC67` pipeline (`0.45/s` base, `0.675/s` upgraded) or `oil-tanker` | Vehicles (`12–36`), `repair` (`14`), `airfield` (`14`), `superweapon` (`24`), `SupplySystem` fuel, `burnDieselForDirtyEnergy` (`2 -> 3` dirty-energy), tech upgrades | Active |
| `copper` | 2 | `mobile-mine` on copper strip-mine seams via `mine-truck` | T2–T4 vehicles (`6–24`), `power-adv`/`radar`/`repair`/`tech`/`airfield`/`superweapon`, `power-line`/`sea-cable` (`1`/post), farm T3 (`4`), tech upgrades, repairs (`0.5×`) | Active |
| `crystal` | 2 | `harvester` on Cherenkovite crystal fields (`crystalFieldUnits: 50` → `14`/full load) | `power-adv`/`radar`/`tech`/`airfield`/`superweapon`, `main-tank`/`aa`/`special-1`/`special-2`/`air`/`heavy-tank`/`bomber`, `power-through-air` (`12`), `synthetic-catalytic-fuel` (`8`) | Active |
| `dirty-energy` | 1 | Dirty `power` plants (`1` per `75s`, `5×` burning dirty coal) + `burnDieselForDirtyEnergy` (`2 diesel -> 3 dirty-energy` + smog) | T1–T2 buildings (excluding `barracks`/`farm`/`power` so rail outposts never deadlock), T1–T2 vehicles, `heavy-tank` (`2`), `bomber` (`1`) | Active |
| `clean-energy` | 2 | `power-adv` (`1` per `45s`, throttled by `clean / (clean + dirty)`, floor `0.25`) | `radar` (`1`), `tech` (`2`), `airfield` (`1`), `superweapon` (`4`), farm upgrades (`1` / `2`), `synthetic-catalytic-fuel` (`2`), `apc` (`1`), `artillery` (`2`), `special-1`/`special-2`/`air` (`2`), `heavy-tank` (`2`), `bomber` (`3`), clean-for-dirty substitution | Active |
| `plastics` | 3 | Reserved for `EC17` (Petrochemical Plant) | `0` in all shipped recipes until `EC17` lands (checked by `obtainableCosts.test.js`) | Deferred (`EC17`) |
| `helium` | 3 | Reserved for `EC17` (helium separator co-extracted on onshore oil rigs) | `0` in all shipped recipes until `EC17` lands (checked by `obtainableCosts.test.js`) | Deferred (`EC17`) |
| Power grid (MW) | 1–4 | `power` (`+100` dirty), `power-adv` (`+200` clean) | `refinery` (`40`), `barracks` (`20`), `factory` (`30`), `radar` (`40`, clean), `repair` (`30`), `tech` (`100`, clean), `turret`/`aa-site` (`20`), `airfield` (`30`, clean), `superweapon` (`150`, clean) | Active |

### Exchange, Refund & Salvage Shares (No Profitable Circles)

- **Bank trade (`tradeResources`):** `4:1` default, `3:1` with refinery, `2:1` with trade depot (`B10`). Energy types cannot be profitably cycled back into commodities.
- **Diesel burn (`burnDieselForDirtyEnergy`):** strictly one-way (`2 diesel -> 3 dirty-energy` + smog).
- **Building refund (`REFUND_SHARE`):** `0.5` floored per resource; `repair (0.5) + sell (0.5)` is always lossy (`<= 0` net).
- **Vehicle/aircraft wreck salvage (`UnitDeathSystem`):** `Math.max(1, Math.floor((steel + copper) * 0.25))` — always strictly below build cost.
- **Starting resources (`rules.json` / `skirmishSetupModel.js`):** `{ food: 35, concrete: 65, steel: 75, "dirty-energy": 16 }` (all T2–T4 start at `0`).

### Forward Hooks

- **`B10` (Trade depot):** Confirm `DEPOT_TRADE_RATIO = 2` still loses value on every 2-step, 3-step, and full-ring trade cycle and that pawning crystal at `2:1` remains worse than dedicated mines/rigs/farms.
- **`EC17` (Plastics & helium):** Remove `plastics`/`helium` from `NO_SOURCE_YET` in `obtainableCosts.test.js`, wire real costs, and verify `resourceBalance.test.js` passes for Tier 3–4.
- **`EC40` / `EC57` (Additional economy / late-game sinks):** Re-run `tests/balance/resourceBalance.test.js` so no active tier resource drops below `0` for `> 25%` of a window or sits unused for `> 5` minutes of earned income.

---

## 2. Standard-Base Income vs Spending per Tier (After EC59)

Averages across all 9 real-ECS runs (`seeds [101, 202, 303] × [factionA, factionB, factionC]`, `64×64` skirmish maps, `5 Hz` simulation, `120` game minutes, `30`-minute tier windows, bank trades separated from earned income).

| Tier | Resource | Earned/min | Spent/min | Mean Stock | Unused (min) | Empty (%) |
| :---: | --- | ---: | ---: | ---: | ---: | ---: |
| T1 | `food` | 25.21 | 37.64 | 13.55 | 0.56 | 0.0% |
| T1 | `concrete` | 64.50 | 24.96 | 42.28 | 0.66 | 0.4% |
| T1 | `steel` | 79.11 | 98.31 | 23.09 | 0.30 | 0.3% |
| T1 | `dirty-energy` | 9.53 | 9.76 | 8.68 | 1.05 | 0.0% |
| T2 | `food` | 36.68 | 45.67 | 18.32 | 0.51 | 0.0% |
| T2 | `concrete` | 71.64 | 21.05 | 49.55 | 0.70 | 0.0% |
| T2 | `steel` | 89.81 | 115.83 | 20.83 | 0.24 | 0.0% |
| T2 | `diesel` | 79.78 | 48.66 | 70.34 | 0.88 | 0.0% |
| T2 | `copper` | 59.02 | 32.00 | 27.93 | 0.47 | 0.0% |
| T2 | `crystal` | 11.66 | 6.13 | 15.53 | 1.34 | 0.0% |
| T2 | `dirty-energy` | 10.79 | 10.79 | 8.90 | 1.01 | 0.0% |
| T2 | `clean-energy` | 1.66 | 1.65 | 2.69 | 1.83 | 0.0% |
| T3 | `food` | 38.89 | 46.67 | 18.88 | 0.49 | 0.0% |
| T3 | `concrete` | 71.47 | 20.95 | 49.68 | 0.70 | 0.0% |
| T3 | `steel` | 89.85 | 116.97 | 20.73 | 0.24 | 0.0% |
| T3 | `diesel` | 81.00 | 48.79 | 71.68 | 0.89 | 0.0% |
| T3 | `copper` | 59.02 | 32.36 | 28.13 | 0.48 | 0.1% |
| T3 | `crystal` | 10.63 | 6.28 | 14.41 | 1.35 | 0.2% |
| T3 | `dirty-energy` | 10.76 | 10.75 | 9.09 | 1.05 | 0.0% |
| T3 | `clean-energy` | 1.64 | 1.65 | 2.64 | 1.83 | 0.0% |
| T4 | `food` | 38.21 | 46.92 | 18.82 | 0.50 | 0.0% |
| T4 | `concrete` | 72.18 | 21.17 | 51.57 | 0.72 | 0.0% |
| T4 | `steel` | 90.93 | 117.96 | 20.79 | 0.24 | 0.0% |
| T4 | `diesel` | 81.04 | 48.55 | 73.78 | 0.91 | 0.0% |
| T4 | `copper` | 60.89 | 32.07 | 29.17 | 0.48 | 0.1% |
| T4 | `crystal` | 9.33 | 6.11 | 14.17 | 1.54 | 0.4% |
| T4 | `dirty-energy` | 10.95 | 10.99 | 9.05 | 1.02 | 0.0% |
| T4 | `clean-energy` | 1.65 | 1.64 | 2.67 | 1.84 | 0.0% |

---

## 3. Cherenkovite Crystal Audit (30 min, 1 Refinery, `crystalFieldUnits = 50` → `14`/load)

| Harvesters | Total Crystal (30m) | Crystal/min | Crystal/min/Harvester | Dock Saturation | Trade @ 3:1 (refinery) | Trade @ 2:1 (depot) |
| :---: | ---: | ---: | ---: | --- | ---: | ---: |
| 1 | 210 | 7.00 | 7.00 | Open | 2.33/min | 3.50/min |
| 2 | 378 | 12.60 | 6.30 | Near cap | 4.20/min | 6.30/min |
| 4 | 364 | 12.13 | 3.03 | Saturated | 4.04/min | 6.07/min |

- **1-refinery dock saturation:** Peak throughput is reached at **2 harvesters (`12.60/min`)**; adding a 3rd and 4th harvester drops per-harvester yield by **52%** (`6.30 -> 3.03/min/harvester`) and slightly reduces total throughput (`12.13/min`).
- **Trade inferiority:** Even at peak crystal output traded through a `2:1` depot (`6.30/min`), pawning crystal yields far less than dedicated farms (`38.2/min`), mines (`60.9–90.9/min`), or piped oil rigs (`81.0/min`).

---

## 4. Before vs After Comparison

| Headline Metric | Before (`origin/master`) | After (`EC59`) |
| --- | ---: | ---: |
| Balance gate failures (261 checks) | **113** | **0** |
| Failure breakdown by tier | T1: 7, T2: 34, T3: 35, T4: 37 | T1: 0, T2: 0, T3: 0, T4: 0 |
| Failure breakdown by resource | diesel: 27, clean-energy: 27, steel: 18, crystal: 15, concrete: 14, copper: 12 | All 0 |
| Worst T4 mean `unusedMinutes` | 109.22 min (`factionB` copper) | 2.62 min (`factionC` clean-energy) |
| Average units built / 2h | A: 2,006, B: 1,643, C: 1,184 | A: 1,241, B: 1,579, C: 1,102 |

### T4 Mean Stock & Idle Minutes (Average of 9 Runs)

| Resource | Before Stock | Before Unused (min) | After Stock | After Unused (min) | After Empty (%) |
| --- | ---: | ---: | ---: | ---: | ---: |
| `food` | 8.8 | 0.84 | 18.8 | 0.50 | 0.0% |
| `concrete` | 8.2 | 4.35 | 51.6 | 0.72 | 0.0% |
| `steel` | 1,838.5 | 53.10 | 20.8 | 0.24 | 0.0% |
| `diesel` | 7,699.6 | 76.45 | 73.8 | 0.91 | 0.0% |
| `copper` | 1,837.2 | 49.40 | 29.2 | 0.48 | 0.1% |
| `crystal` | 360.3 | 59.35 | 14.2 | 1.54 | 0.4% |
| `dirty-energy` | 10.9 | 1.09 | 9.1 | 1.02 | 0.0% |
| `clean-energy` | 29.6 | 44.34 | 2.7 | 1.84 | 0.0% |

### Worst Idle Minutes by Faction & Tier (Before vs After)

```mermaid
xychart-beta
    title "Before EC59: Peak Unused Minutes by Faction and Tier"
    x-axis ["A-T1", "A-T2", "A-T3", "A-T4", "B-T1", "B-T2", "B-T3", "B-T4", "C-T1", "C-T2", "C-T3", "C-T4"]
    y-axis "Unused Minutes (limit 5)" 0 --> 120
    bar [3.04, 33.30, 55.77, 78.47, 28.09, 32.85, 68.78, 109.22, 5.35, 31.33, 56.82, 101.59]
```

```mermaid
xychart-beta
    title "After EC59: Peak Unused Minutes by Faction and Tier (all <= 5 min)"
    x-axis ["A-T1", "A-T2", "A-T3", "A-T4", "B-T1", "B-T2", "B-T3", "B-T4", "C-T1", "C-T2", "C-T3", "C-T4"]
    y-axis "Unused Minutes (limit 5)" 0 --> 5
    bar [1.62, 1.66, 1.76, 1.73, 0.83, 1.57, 1.60, 2.09, 0.74, 2.56, 2.62, 2.62]
```

### Real Gameplay Bugs Found & Fixed Along the Way

1. **`FoodHarvesterSystem.js` capacity & unreachable-animal deadlock:** Raised `DEFAULT_FOOD_HARVESTER_CAPACITY` from `16` to `32` (so T2 `20` and T3 `28` harvests are not clipped), filtered unreachable targets via `canReach()`, and added an `8s` stuck-progress timeout with a `30s` cooldown so harvesters never freeze chasing animals across impassable terrain.
2. **`SupplySystem.js` missing `food-harvester` auto-refuel:** Added `FoodHarvesterComponent` to `works` so food harvesters return to refuel automatically instead of stranding in the field.
3. **`LineNetworkController.js` pinched refinery dock plaza:** Kept a `6`-tile dock apron clear around every friendly refinery during `findBuildingPlacementNearBase` so `5×5` buildings like `repair` do not block the dock queue lane.
4. **`buildings.json` / `units.json` deadlocks:** Removed `food` cost from `farm` and `food-harvester` (preventing zero-food lockout) and removed `dirty-energy` cost from `barracks` (so rail outposts without energy lines can finish barracks).
5. **`rules.json` pipeline pacing:** Tuned `pipeline.rigPerSecond` and `sea-pipe.rigPerSecond` (`1.5 -> 0.45`) so piped oil rigs match base consumption and tanker throughput instead of flooding `180 diesel/min`.
