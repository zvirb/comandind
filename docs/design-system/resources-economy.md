# DS27 Resources, farms, mines, oil rigs and energy

**Status: approved by Markus on 26 December 2026 (updated with Oil Rigs, Offshore Barges, Plastics, Helium, organic strip-mine terraces, and Tier 1 bootstrap).**

> **The crystal of the story is blue** (panels 1.1 and 1.2). Fields that regrow are light blue `#4CB8FF`, rich ones violet-blue `#7B61FF`, on the map and in the interface. Where this page still says green or emerald, it describes the first field sprites, which row `GT09` redraws.

**Decisions this page follows**

| Question / Choice | Markus's decision | What it means here |
|---|---|---|
| Q01 Setting | Alternate-history dieselpunk (1950s tech gone wild) | Industrial strip mines, riveted steel silos, onshore & offshore oil rigs, polymer crackers, diesel seeps, copper busbars, glowing crystal fields and heavy smokestacks. |
| Q07 Resource | Glowing crystal fields | `crystal` (Cherenkovite, or Blueglass) is one of the ten resources — bright faceted shards with soft halo glow. |
| Q08 Regrowth | Both: some fields regrow, rich ones don't | Common `crystal` fields and `food` regrow; rich `crystal` and mineral/hydrocarbon deposits (`concrete`, `steel`, `diesel`, `copper`, `helium`) do not. |
| Q16 Power system | Low power slows production and disables defences | Live grid status from `calculateGridStatus()`: low power drops production to `50%–100%` and disables defences; `>= 75%` clean share grants a `+10%` clean-grid bonus. |
| Q59 Tech-tier unlock | Unlock resources with the tech tiers | Tier 1: `food`, `concrete`, `steel`, `dirty-energy`. Tier 2: `diesel`, `copper`, `crystal`, `clean-energy`. Tier 3: `plastics`, `helium`. Trading is open earlier (`tradeTier` in `rules.json`): `diesel`, `copper` and `crystal` can be traded for from the start (28 Dec 2026). |
| EC01 (26 Dec 2026) | Cherenkovite is `crystal`; costs are recipes, not credits | Every unit and building has a multi-resource recipe cost; credits remain legacy fallback only. |
| Strip mines (`Q62`, `Q70`, `HM06`–`HM07`) | Solid seams in organic, variable-shape terraced excavations (`>= 12×12`) | `steel`, `copper` and `concrete` lie in seam pockets inside organic, variable-sized terraced terrain excavations (`12×12` minimum up to `~20×28` basins/canyons with 1–3 wide `>= 4`-tile ramps). A **mobile mine** drives in and unpacks on a patch (`EC13`). Ore lies deep: no coloured tiles, only signs on the ground (stains, stakes, core boxes, a drill rig or test shaft); a new mine digs through about 20 seconds of plain rock before ore comes (`M54`, `rules.json` `mining.overburdenMs`). Materials lie together by district (`M53`). |
| Q63 Unpacked mines & rigs | No, they stay once unpacked | Unpacked `mobile-mine` (solid seams only) and `oil-rig` / `offshore-oil-rig` (oil seeps) run **off-grid (`0` base power)** and **stay where they unpack**. Seams and seeps last the whole match (Markus, 28 Dec 2026): mines and rigs grow deeper by upgrades (`EC23`, `EC46`, `EC48`). To work another seam or seep, build another one. |
| Q68 Player-built Oil Rigs | Onshore Mobile Drilling Rig + Offshore Amphibious Hover-Barge Rig | **Mobile Drilling Rig (`oil-rig`, `2×`, T2)** unpacks on land diesel seeps (hauled by `oil-tanker`). **Offshore Hover-Barge Rig (`offshore-oil-rig`, `2×` amphibious, T3)** unpacks on marine oil seeps (hauled by amphibious `tanker-barge`). Destroying an active rig or loaded tanker triggers a temporary **burning oil-slick hazard**, leaving the seep intact. |
| Q69 Plastics, Helium & Oil Tech | Full Tier 3 commodities + Petrochemical Plant | `plastics` (cracked from `diesel`) and `helium` (co-extracted via rig wellhead separators, `2×` yield offshore/deep) are full Tier 3 stockpile commodities. The `3×3` **Petrochemical Plant (`petrochem`)** hosts all 6 Oil Rig technologies. |
| Q71 Tier 1 bootstrap | Start with 1 free Mobile Mine + 1 Metal Truck + `40` concrete / `35` steel | Prevents Tier 1 steel/concrete soft-locks before the first Vehicle Factory is built. |
| HM04 (26 Dec 2026) | Metal truck hauls solid ore | `steel`, `copper`, and `concrete` haul from unpacked `mobile-mine` units to a friendly Refinery in the `mine-truck`. |
| EC51 (28 Dec 2026) | Oil tanker hauls onshore oil/helium | `diesel` (plus co-extracted `helium`) hauls from unpacked `oil-rig` units to a friendly Refinery in the `oil-tanker` (`2×`, T2), never in the metal truck. |
| Markus (26 Dec 2026) | Crystals harvested without a mine; larger footprints | Crystal fields are harvested directly by the crystal harvester. `rules.json` has `crystal.requiresMine: false` since `EC01`. |

All base constants come from `src/game/resources.js` and `public/assets/data/rules.json`. Where Markus overruled or expanded a value on 26 December 2026 (`Q63`, `Q68`–`Q71`), his direction wins and is queued in `EC13`, `EC15`–`EC17`, `HM04`, `HM07`–`HM08`, and `UI01`.

---

## 1. Colour-blind-safe palette, shapes and `24×24` icons (`DS06`, `DS22`)

Every resource, energy kind, and smog readout pairs a distinct **colour** (tested for deuteranopia/protanopia separation against dark HUD surfaces `#151916`–`#1B2229`), a distinct **geometric silhouette**, and a `24×24` monochrome `currentColor` icon following `DS06` (`2px` stroke, square cap, miter join, `2px` safe margin, no embedded gradients or drop shadows).

| ID | Label | Kind | Tech unlock (`Q59`) | Colour | Shape cue (`DS22`) | Regrows? | Collector / Extraction | `load` / `field` (`rules.json`) | Start pool |
|---|---|---|---|---|---|---|---|---|---|
| `food` | Food | Commodity | Tier 1 | `#EAB308` | Wheat sheaf / grain oval | Yes | Farm / herd (`food-harvester`) | `4` / `200` | `25` |
| `concrete` | Concrete | Commodity | Tier 1 | `#94A3B8` | Stacked cinder block | No | `mobile-mine` on strip-mine seam | `5` / `250` | `40` |
| `steel` | Rolled Steel | Commodity | Tier 1 | `#6E9BB8` | I-beam flange | No | `mobile-mine` on strip-mine seam | `5` / `250` | `35` |
| `diesel` | Crude Diesel | Commodity | Tier 2 | `#D97706` | Teardrop / fuel drum | No | `oil-rig` (land seep) / `offshore-oil-rig` (marine seep) | `5` / `220` (`360` marine) | `0` |
| `copper` | Copper & Tubes | Commodity | Tier 2 | `#D97B4F` | Wound coil / ring | No | `mobile-mine` on strip-mine seam | `4` / `180` | `0` |
| `crystal` | Cherenkovite | Commodity | Tier 2 | `#4CB8FF` (rich `#7B61FF`) | Tall faceted crystal shard | Yes (common) / No (rich) | Crystal Harvester directly (**no mine**) | `4` / `200` | `0` |
| `plastics` | Polymer Plastics | Commodity | Tier 3 | `#C084FC` | Hexagonal polymer link / plate | No | Petrochemical Plant (`diesel` cracking) | `4` / `—` (refined) | `0` |
| `helium` | Wellhead Helium | Commodity | Tier 3 | `#67E8F9` | Pressurized twin cylinder / aerostat | No | Oil Rig + Helium Separator (`2×` offshore/deep) | `3` / `160` | `0` |
| `dirty-energy` | Dirty Energy | Energy | Tier 1 | `#E67322` | Smokestack + bolt | Flow | Generator | `4` / `100` (`+2` smog/load) | `12` |
| `clean-energy` | Clean Energy | Energy | Tier 2 | `#22C55E` | Sun/turbine + leaf bolt | Flow | Clean plant | `4` / `100` (`-1` smog/load) | `0` |
| `smog` | Smog / Pollution | Hazard meter | Always shown | Tiered (`#38BDF8` → `#EAB308` → `#EA580C` → `#DC2626`) | Cloud with gauge bars | Global `0–100` | — | — | `0` |

> **Substitution rule (`src/game/resources.js`):** Spare `clean-energy` can pay a `dirty-energy` shortfall, never the reverse.

### `24×24` monochrome SVG icons (`DS06`)

All icons use `viewBox="0 0 24 24"`, `currentColor`, `2px` uniform strokes, and align cleanly at `16px` (top bar), `20px` (sidebar), and `24px` (tooltips):

| Icon ID | Inline SVG (`24×24`, `currentColor`) |
|---|---|
| **`res-food`** | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><path d="M12 21V5"/><path d="M12 10L7 7v4l5 2M12 10l5-3v4l-5 2M12 16l-5-3v4l5 2M12 16l5-3v4l-5 2"/></svg>` |
| **`res-concrete`** | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"><rect x="3" y="13" width="10" height="7"/><rect x="11" y="13" width="10" height="7"/><rect x="7" y="6" width="10" height="7"/></svg>` |
| **`res-steel`** | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><path d="M4 5h16M4 19h16M12 5v14"/><rect x="9" y="5" width="6" height="14" fill="currentColor" opacity="0.2" stroke="none"/></svg>` |
| **`res-diesel`** | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"><path d="M12 3C9 8 6 11.2 6 14.5a6 6 0 0 0 12 0C18 11.2 15 8 12 3z"/><path d="M9.5 15a2.5 2.5 0 0 0 2.5 2.5"/></svg>` |
| **`res-copper`** | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/><path d="M19 12h2M3 12h2"/></svg>` |
| **`res-crystal`** | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"><polygon points="12,2.5 19,8 16.5,21 7.5,21 5,8"/><path d="M5 8h14M12 2.5l-3 5.5 3 13 3-13-3-5.5z"/></svg>` |
| **`res-plastics`** | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"><polygon points="8,4 14,4 17,9 14,14 8,14 5,9"/><path d="M14 14l2.5 4.5M17 9h4M11 14l-1.5 6"/></svg>` |
| **`res-helium`** | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><ellipse cx="12" cy="9" rx="6" ry="6.5"/><path d="M10 15.5h4M12 15.5V21M9 8a3 3 0 0 1 3-3"/></svg>` |
| **`res-dirty-energy`** | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><path d="M5 20V10h5v10M10 14h9v6H5"/><path d="M15 4v5M12.5 6.5L15 4l2.5 2.5"/><path d="M5 7c0-1.5 1.5-2.5 3-2.5"/></svg>` |
| **`res-clean-energy`** | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2.2 2.2M16.8 16.8L19 19M19 5l-2.2 2.2M7.2 16.8L5 19"/></svg>` |
| **`res-smog`** | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><path d="M6 16a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.6-1.4A3.8 3.8 0 0 1 18 16H6z"/><path d="M7 20h10"/></svg>` |

---

## 2. World appearance on the ground and yields

Every ground and marine site reads cleanly at `1×` zoom in all three biomes (`temperate`, `desert`, `winter`) and pairs a clear shape silhouette with distinct surface tinting:

| Site / Resource | Ground silhouette & footprint | Visual details | Hauler / Collector | Yield / cycle or depletion |
|---|---|---|---|---|
| **Strip mine site** (`concrete`, `steel`, `copper`) | Organic, variable-shape terraced terrain excavation, **min `12 × 12` up to `~20 × 28` tiles** (canyons/basins, non-rectangular stepped contours, 1–3 `>= 4`-tile two-lane ramps; `HM07`) | Dark stepped benches over 2–4 buried ore patches: plain rock floor with a weathered stain (dark red over iron, rust over copper, pale over limestone), survey stakes, core boxes and a drill rig or test shaft, and thin broken ore bands only in the lowest wall from level 2 on (`M54`). The ore's colour (`#94A3B8` limestone, `#6E9BB8` ironstone, `#D97B4F` copper) shows in the shovel, the trucks' load and the store, never as a tile; hazard posts at ramp crests; seams never run out, the pit grows by levels (`EC46`). Wide enough for two `2×` trucks to pass and multiple (even rival) rigs on separate seams | **Mobile mine** (`2×`, ~`3 × 2` tiles) unpacked off-grid on a seam tile (stays for good, `Q63`, `EC13`) + **metal truck** (`HM04`) | `5`/load (`concrete`, `steel`), `4`/load (`copper`); lasts the whole match (`EC23`) |
| **Diesel seep — onshore** (`diesel`, + `helium` w/ separator) | Dark bubbling pool + oily sheen ring, **`~4 × 4` tiles**, with a clear seep tile (`HM05`) | Glossy pitch core (`#1C1917`), amber iridescence rim (`#D97706`), low rising vapor wisps; brief **burning oil-fire** hazard if an active rig is destroyed (seep stays intact) | **Mobile Drilling Rig (`oil-rig`, `2×`, T2)** unpacked off-grid (stays for good, `Q63`) + **oil tanker** (`EC51`) | `5`/load; strong at first, then a steady flow for the whole match, more by levels (`EC48`) |
| **Marine oil seep — offshore** (`diesel` + rich `helium`) | Dark iridescent subsea slick & gas-bubble plume, **`~4 × 4` tiles** in coastal bays, seas or deep lakes (`HM08`) | Deep oil-black core (`#0F172A`), rainbow-amber sheen rings, rising white/cyan bubble rings; **burning water-slick** hazard if destroyed | **Offshore Hover-Barge Rig (`offshore-oil-rig`, `2×` amphibious, T3)** + **Hover-Tanker Barge (`tanker-barge`, `2×` amphibious, T3)** | Richer than on land (`diesel`) + **`2×` wellhead `helium`** yield with Separator; lasts the whole match (`EC48`) |
| **Crystal field — common** (`crystal`) | Organic cluster of faceted glowing light-blue shards (`#4CB8FF`) | Multi-height shards with soft translucent halo (`0.2` alpha) over stained ground; regenerates from **Blossom Trees** | **Crystal Harvester** directly (**no mine needed**) | `4`/load, `200`/field (`M05`: `100` amount/tile, `regrowRate: 2`/s); **regrows** |
| **Crystal field — rich** (`crystal`) | Tight crystalline ridge of luminous violet-blue shards (`#7B61FF`) | Taller sharp shards, stronger halo, placed at contested map center | **Crystal Harvester** directly (**no mine needed**) | `3×` value (`M05`: `300` amount/tile); **does not regrow** (`Q08`) |
| **Farm Tier 1 — Grain Fields** (`food`) | Rectangular furrowed wheat plot (`r = 2` tiles) | Golden stalks (`#EAB308`) swaying gently with dirt path borders | **Food Harvester** | **`4` food/cycle**; upgrade cost: base farm (`upgradeCost: null`) |
| **Farm Tier 2 — Green Pastures & Livestock** (`food`) | Fenced meadow (`r = 2` tiles) | Lush grass (`#5C7F43`), timber fences, **sheep, pigs, hens** that walk about (`EC14`) | **Food Harvester** | **`7` food/cycle**; upgrade: `{ food: 4, concrete: 2, steel: 1, clean-energy: 1 }` |
| **Farm Tier 3 — Cattle Ranch & Grazing Herds** (`food`) | Large corrals & barn pad (`r = 3` tiles) | Broad grazing paddocks, watering trough, **cattle** beside the smaller animals | **Food Harvester** | **`11` food/cycle**; upgrade: `{ food: 6, concrete: 3, steel: 2, copper: 1, clean-energy: 2 }` |
| **Wild herds** (`food` bonus) | Roaming 3–6 animal group outside bases | Distinct tan/brown silhouettes with soft ground shadows; scatter on gunfire | **Food Harvester** / hunters | `food` for each animal; grows while two grown ones are left; a new pair comes out of the forest when a herd is gone (`M50`) |

> **Farm yield formula (`src/game/resources.js`):** `Math.max(1, Math.round(tier.foodPerCycle * smog.farmMultiplier))`.

---

## 3. Smog tiers and battlefield haze (`0–100`)

Match-wide smog (`0–100`) is raised by burning `diesel` (`burnDieselForDirtyEnergy`: `2 diesel → 3 dirty-energy, +3 pollution`) and **Petrochemical Plant** cracking, by power plants that burn dirty coal (three times their usual smoke), and scrubbed by clean power plants (`-1` smog/load), and *Scrubbed Cracking & Pipeline* tech (`-50%` smog from diesel & cracking).

**Where energy comes from (Markus, 28 Dec 2026).** Energy is made by the power plants, not by buttons in the resource bar:

| Source | What it gives | Where it is set |
|---|---|---|
| Power plant | 1 `dirty-energy` every 75 s by itself | `dirtyPowerTrickle` in `rules.json` |
| Power plant, *Burn dirty coal* on its card | 1 `dirty-energy` every 15 s with three times the smoke, until switched off; costs no material | `dirtyCoal` in `buildings.json` |
| Power plant, *Burn diesel* on its card | 3 `dirty-energy` for 2 `diesel` of that base; needs a running dirty plant | `DIESEL_BURN` in `resources.js` |
| Advanced power plant | 1 `clean-energy` every 45 s by itself, times the clean share of the side's power, never slower than a quarter speed | `cleanPowerTrickle` in `rules.json` |

`clean-energy` has no other source: copper and crystal are no longer turned into it. Computer players burn dirty coal while dirty energy is short.

**How it fills and clears (`smog` in `rules.json`).** Wind and rain take away the same share of the smog all the time, about two thirds in 10 minutes. Smog therefore settles where the dirt that bases make equals what the air takes away: about 15 with one base of three dirty power plants and a refinery on a 256 x 256 map, haze from three such bases, acid smog from five and the crisis from six or seven. A map four times as big takes four times the dirt. Corrosion stops at 65% of a building's health.

| Smog tier | Pollution | Visual haze overlay | Sight penalty | Crystal regrowth | Harvest mult. | Farm yield mult. | Dirty plant output | Corrosion / tick |
|---|---|---|---|---|---|---|---|---|
| **Clean Skies** | `0–29` | None (`0%` opacity, cool sky tint `#38BDF8` gauge) | `0` tiles | `1.00×` | `1.00×` | `1.00×` | `1.00×` | `0` |
| **Industrial Haze** | `30–59` | Warm ochre tint `#EAB308` at `8%` alpha over world | `-1` tile | `0.75×` | `1.00×` | `0.90×` | `1.00×` | `0` |
| **Acid Smog** | `60–84` | Sickly amber-olive `#EA580C` at `16%` alpha + slow drifting wisps | `-1` tile | `0.50×` | `0.85×` | `0.70×` | `1.00×` | `1` HP |
| **Blackout Crisis** | `85–100` | Heavy sepia-red `#DC2626` at `24%` alpha + desaturated UI gauge pulse | `-2` tiles | `0.25×` | `0.75×` | `0.50×` | `0.60×` | `2` HP |

### Power grid thresholds (`calculateGridStatus`)
- **Clean-grid bonus (`>= 75%` clean share, no shortage):** `productionSpeedMultiplier = 1.10×`.
- **Normal (`>= demand` and `cleanSupply >= cleanDemand`):** `1.00×`.
- **Low power (`totalSupply < demand` or `cleanSupply < cleanDemand`):** `0.50×–1.00×` clamped ratio; defences disabled (`Q16`).
- **Off-grid field rigs:** Unpacked `mobile-mine`, `oil-rig`, and `offshore-oil-rig` units draw **`0` base power**. The base `petrochem` building draws base power and slows under low power.

---

## 4. Trading ratios (Catan-style bank trades)

From `src/game/resources.js` (`getTradeRatio` / `tradeResources`): players give `ratio` units of one commodity/energy to receive `1` unit of any other distinct resource (applies to all **8 commodities** once `EC15` lands).

| Structure owned | Active ratio | Constant |
|---|---|---|
| Base HQ only | **`4 : 1`** | `DEFAULT_TRADE_RATIO` |
| Refinery | **`3 : 1`** | `REFINERY_TRADE_RATIO` |
| Trade Depot | **`2 : 1`** | `DEPOT_TRADE_RATIO` |

---

## 5. Oil Rig & Petrochemical technology tree (`petrochem`, `3×3`, Tier 3)

Built at the base (`petrochem`, requires `refinery` + at least one unpacked `oil-rig` or `offshore-oil-rig`, draws base power). Hosts all **6 Oil Rig & Petrochemical technologies** and cracks `diesel` into `plastics`:

| Technology | Effect | Unlocks / Synergy |
|---|---|---|
| **1. Deep-Drill & Offshore Platform** | Unlocks deep wells, which lift the flow of land seeps, and enables offshore marine drilling | Builds `offshore-oil-rig` & `tanker-barge` from Vehicle Factory |
| **2. Wellhead Helium Separator** | Equips unpacked onshore & offshore Oil Rigs to co-extract `helium` alongside crude `diesel` | `2×` `helium` yield on offshore marine & deep-core wells |
| **3. Polymer Cracking** | Activates continuous/batch `diesel → plastics` cracking at the Petrochemical Plant | Supplies Tier 3–4 composite armour, hover skirts, stealth & airframes |
| **4. High-Octane Refining** | `+15%` move speed and acceleration for friendly diesel-powered ground vehicles | Strong synergy for armoured thrusts and fast raider flanks |
| **5. Napalm & Chem-Fuel Munitions** | Unlocks and boosts flame, napalm, and volatile chemical weapons across factions | Buffs air napalm strikes, flame tanks/troopers, and slag shells |
| **6. Scrubbed Cracking & Pipeline** | `+50%` dirty-energy per `diesel` burned with `-50%` smog, halves `petrochem` smog emissions | Enables direct pipeline trickle from nearby onshore rigs to Refinery |

---

## 6. Recipe cost ranges per role, tier and faction (`Q04`, `Q05`, `Q53`, `Q59`, `DS20`)

Every unit and building is priced in multi-resource recipes rather than flat credits (`EC01`). Tier 1 rows **never** spend Tier 2+ resources (`diesel`, `copper`, `crystal`, `plastics`, `helium`, `clean-energy`).

| Role | Tech tier | Faction A (Heavy Armour) | Faction B (Speed & Stealth) | Faction C (Experimental) |
|---|---|---|---|---|
| **Basic infantry** (`rifle`, `rocket`) | **T1** | `2–4 food`, `0–1 steel` | `2–3 food`, `0–1 steel` | `2–3 food`, `0–1 steel` |
| **Harvesters, metal truck & mobile mine** (`food-harvester`, `mine-truck`, `mobile-mine`) | **T1** | `2–3 food`, `3–5 concrete`, `5–7 steel` | `2 food`, `2–4 concrete`, `4–6 steel` | `2 food`, `2–4 concrete`, `4–6 steel` |
| **Core T1 buildings** (`power`, `farm`, `barracks`, `refinery`, `factory`) | **T1** | `2–3 food`, `4–10 concrete`, `4–9 steel`, `0–5 dirty-energy` | `1–2 food`, `3–9 concrete`, `3–8 steel`, `0–4 dirty-energy` | `1–2 food`, `3–9 concrete`, `3–8 steel`, `0–4 dirty-energy` |
| **Specialist infantry** (`engineer`) | **T2** | `3–4 food`, `2 steel`, `1 diesel` | `3 food`, `1 steel`, `1 diesel` | `3 food`, `1 copper`, `1 crystal` |
| **Crystal harvester** (`harvester`) | **T2** | `2 food`, `2 concrete`, `5–7 steel`, `3–4 diesel`, `1–2 copper` | `2 food`, `2 concrete`, `4–6 steel`, `3–4 diesel`, `1–2 copper` | `2 food`, `2 concrete`, `4–6 steel`, `2 copper`, `2 crystal` |
| **Light vehicles** (`scout`, `apc`, `aa`) | **T2** | `4–6 concrete/steel`, `2–4 diesel` | `3–5 steel`, `2–4 diesel` | `3–5 steel`, `1–2 copper`, `1–2 crystal` |
| **Main battle tank** (`main-tank`) | **T2** | `8–10 steel`, `4–5 diesel`, `2 copper` | `6–8 steel`, `4 diesel`, `2 copper` | `6–7 steel`, `3 copper`, `3 crystal` |
| **Petrochemical Plant & Offshore rigs/barges** (`petrochem`, `offshore-oil-rig`, `tanker-barge`) | **T3** | `8–12 concrete`, `8–12 steel`, `4–6 diesel`, `3–5 copper`, `2–4 plastics` | `7–10 concrete`, `7–10 steel`, `4–6 diesel`, `3–4 copper`, `2–4 plastics` | `7–10 concrete`, `6–9 steel`, `3–5 copper`, `3–4 crystal`, `2–4 plastics`, `1–2 helium` |
| **Heavy / artillery / special** | **T3** | `12–16 steel`, `6–8 diesel`, `3–5 copper`, `2–4 crystal`, `2–4 plastics` | `10–13 steel`, `5–7 diesel`, `3–4 copper`, `3–5 crystal`, `2–4 plastics` | `9–12 steel`, `4–6 copper`, `5–8 crystal`, `2–4 clean-energy`, `2–3 plastics`, `1–2 helium` |
| **Aircraft, dirigibles & bomber** | **T3–T4** | `10–16 steel`, `6–10 diesel`, `4–6 copper`, `3–5 crystal`, `3–5 plastics`, `2–3 helium` | `9–14 steel`, `6–9 diesel`, `3–5 copper`, `3–4 crystal`, `3–5 plastics`, `2–3 helium` | `8–12 steel`, `5–8 copper`, `5–8 crystal`, `3–5 clean-energy`, `3–4 plastics`, `3–5 helium` |
| **Superweapon** (`Q14`) | **T4** | `24–30 concrete`, `20–26 steel`, `10–14 copper`, `10–14 crystal`, `8–10 plastics`, `4–6 helium`, `8–10 clean-energy` | `20–26 concrete`, `18–24 steel`, `10–12 copper`, `12–16 crystal`, `8–10 plastics`, `4–6 helium`, `6–8 clean-energy` | `18–24 concrete`, `16–22 steel`, `12–16 copper`, `16–20 crystal`, `8–10 plastics`, `6–8 helium`, `10–14 clean-energy` |

---

## 7. Do / Don't checklist

- **Do** show both the `24×24` shape icon and the numeric count for every resource readout — never colour alone (`DS22`).
- **Do** give each player `1` free `mobile-mine` and `1` free `mine-truck` at match start alongside `40` concrete / `35` steel (`Q71`).
- **Do** keep Tier 1 units and buildings strictly within Tier 1 resources (`food`, `concrete`, `steel`, `dirty-energy`).
- **Do** treat **crystal fields** as directly harvestable by the Crystal Harvester without a mine (Markus, 26 Dec 2026).
- **Do** generate strip mines as **organic, variable-shape terraced terrain excavations** (`>= 12×12`) holding distinct ore seam pockets (`HM07`), never identical rigid squares.
- **Do** allow unpacked `mobile-mine`, `oil-rig`, and `offshore-oil-rig` units to run off-grid (`0` base power). They stay where they unpack (`Q63`, `Q68`).
- **Do** trigger a brief **burning oil-fire / slick** when an active Oil Rig or loaded Tanker Barge is destroyed while leaving the underlying seep intact to re-tap.
- **Do** render **clean-energy** and **dirty-energy** as separate gauges alongside the `0–100` smog dial, and reveal `plastics` & `helium` cleanly at Tier 3 (`Q59`, `Q69`).
- **Do** keep smog haze translucent (`<= 24%` alpha at Blackout Crisis) so unit silhouettes and team masks remain readable.
- **Don't** substitute `dirty-energy` for a `clean-energy` requirement.
- **Don't** make rich blue crystal fields regrow (`Q08`).
- **Don't** deploy a `mobile-mine` on oil/diesel seeps — solid seams use `mobile-mine`, onshore oil seeps use `oil-rig`, and marine oil seeps use `offshore-oil-rig` (`Q68`).
- **Do** give each kind of load its own vehicle — `mine-truck` hauls `steel`, `copper` and `concrete` (`HM04`), `oil-tanker` hauls onshore `diesel` and `helium` (`EC51`), amphibious `tanker-barge` hauls offshore `diesel` and `helium` (`Q68`).
- **Don't** show the mine or oil rig as build-menu buildings: they are vehicles that unpack in the field.
