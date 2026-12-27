# DS20 Unit roles and balance framework

**Status: approved by Markus.** Signed off on 26 December 2026. All stats rows (`SA-*`, `SB-*`, `SC-*`), combat data (`C01`, `C02`) and balance tests (`QA03`) sit inside these targets.

> **For the 1950s base game, the lists win.** Markus, 27 December 2026: units and buildings should match the time, the factions, their philosophy and realism, and not be made to match each other or the existing ones. What each side has is in [units-1950.md](../gameplay/units-1950.md) and [buildings-1950.md](../gameplay/buildings-1950.md). The 16 shared roles below stay as targets for cost, damage and pace, and as stand-ins until job F19 is done; no faction has to fill all of them.

**Decisions this page follows**

| Question | Markus's answer | What it means for balance |
|---|---|---|
| Q02 Asymmetry | Fully asymmetric rosters and mechanics | Shared role envelopes anchor fairness while faction modifiers drive distinct playstyles. |
| Q03 Factions | Three | `factionA`, `factionB` and `factionC` balanced in a three-way triangle with clear counter tools. |
| Q04 / Q05 / Q53 | Heavy armour (`A`), speed/stealth (`B`), experimental tech (`C`) | Each faction trades strengths against explicit weaknesses in cost, HP, speed or power demand. |
| Q06 Naming | Keep role names and only name the factions | Every data entry uses universal role ids (`main-tank`, `aa`, `bomber`, etc.). |
| Q12 Air layer | Full air layer with AA counters | Dedicated anti-air infantry, vehicles and base defences keep aircraft checkable. |
| Q14 Superweapons | One per faction, toggle in skirmish setup | High cost, high power draw, visible spool-up warning and counterplay. |
| Q15 Crushing | Vehicles can crush infantry | Tracked medium/heavy armour, harvesters, builders and heavy raised-track `factionC` chassis crush `infantry`. |
| Q16 Power system | Low power slows production and disables defences | Power is a live tactical resource and raid target (especially acute for Faction C). |
| Q17 Tech tree | Four tiers | Clear pacing from Tier 1 skirmishes to Tier 4 siege units and superweapons. |
| Q18 Unit cap | Soft cap: upkeep reduces income | Discourages infinite turtling while never blocking emergency reinforcement. |
| Q27 Veterancy | Five ranks | Gradual combat reward capped so base unit counters stay valid. |
| Q46 / Q47 Repairs & capture | Button, engineer, repair bay; engineers capture | Engineers create high-leverage tactical plays; repair bays sustain heavy pushes. |
| Q49 Roster size | About 16 units and 14 buildings per faction | Defines the complete slot table below (`builder`..`bomber`, `hq`..`superweapon`). |

This framework builds directly on the existing placeholder schema in `public/assets/data/` (`armour.json`, `weapons.json`, `units.json`, `buildings.json`, `rules.json`). Exact per-faction stats land in the `S*` stats rows.

---

## 1. Armour classes (5) and infantry crushing (`Q15`)

Matches `public/assets/data/armour.json`:

| Armour ID | Name | Typical entities | Crushable (`Q15`)? |
|---|---|---|---|
| `infantry` | Infantry | Rifle, Anti-armour, Engineer | Yes — crushed on contact by heavy ground hulls |
| `light` | Light armour | Scout, Transport, Light Tank, Artillery, AA Vehicle | No |
| `heavy` | Heavy armour | Main Battle Tank, Heavy Assault Tank, Builder, Harvester, heavy `factionC` tracked chassis | No |
| `aircraft` | Aircraft | Attack Aircraft, Bomber | No (flies above ground layer) |
| `structure` | Structure | All buildings, walls, gates, defences, neutral tech structures | No |

### Crush rules (`Q15`)
- **Can crush `infantry`:** `builder`, `harvester`, `main-tank`, `heavy-tank`, and tracked/heavy `special-1` variants (including heavy raised-track `factionC` vehicles).
- **Cannot crush `infantry`:** `scout`, `apc` (fast wheeled), `light-tank` *(optional per faction only if tracked and heavy)*, `artillery`, `aa`, and all `aircraft`.
- **Counterplay:** Infantry fleeing in spread formation and `rocket` squads positioned behind walls or rough terrain deter tank rushes.

---

## 2. Weapon classes and damage multiplier matrix (`C01`, `C02`)

Baseline `versus` multipliers (damage dealt = `baseDamage × versus[targetArmour]`). Matches the 5 armour IDs in `armour.json` and expands the weapon table for `DS16` / `C01`:

| Weapon archetype | Targets | `infantry` | `light` | `heavy` | `aircraft` | `structure` | Primary role |
|---|---|---|---|---|---|---|---|
| **Small arms** (`rifle`, `machine-gun`) | Ground | **`1.25`** | `0.50` | `0.20` | — | `0.20` | Anti-infantry screening & scouting |
| **Light gun / Autocannon** (`light-gun`) | Ground | `1.00` | `1.00` | `0.45` | — | `0.50` | Versatile skirmishers & transports |
| **Anti-armour rocket** (`rocket`) | Ground + Air | `0.35` | `1.00` | **`1.30`** | `0.90` | `0.90` | Infantry AT / emergency AA |
| **Light cannon** (`light-cannon`) | Ground | `0.50` | **`1.15`** | `0.85` | — | `0.80` | Fast flankers & raider hunters |
| **Main cannon** (`main-cannon`) | Ground | `0.45` | `1.00` | **`1.25`** | — | `1.00` | Line combat tanks |
| **Heavy siege / assault** (`heavy-cannon`) | Ground | `0.70` | `1.10` | **`1.35`** | — | **`1.25`** | Tier 4 frontline breakers |
| **Artillery shell** (`artillery-shell`) | Ground *(splash)* | **`1.30`** | `1.00` | `0.80` | — | **`1.25`** | Long-range siege & anti-bunker |
| **Anti-air flak / missile** (`flak`, `aa-missile`) | Air | — | — | — | **`1.35`** | — | Dedicated airspace denial |
| **Air-to-ground** (`air-missile`, `bomb`) | Ground | `0.90` | `1.15` | **`1.30`** | — | **`1.25`** | Precision strikes & demolition |
| **Particle beam** *(Syndicate, 2050 only; no side has beams or arcs in the 1950s)* | Ground *(select Air)* | `1.10` | `1.05` | **`1.40`** | `0.80` | `0.95` | High-voltage armour shredder (power-hungry) |
| **Base turret gun** (`turret-gun`) | Ground | `0.80` | **`1.15`** | `1.00` | — | — | Defensive perimeter control |

---

## 3. Baseline curves & 16 unit role envelopes (`Q17`, `Q49`)

- **Build time curve:** Base ≈ **`1.0 s` per `80` credits** at `100%` power (clamped between `3 s` for cheap infantry and `35 s` for Tier 4 heavies/superweapons).
- **DPS-per-100-credits target:**
  - General frontline units: **`1.8 – 2.8` effective DPS / 100 cr** (against their preferred target class).
  - Glass-cannon / fragile specialists (`rocket`, `artillery`, `special-2`): **`2.8 – 4.2` effective DPS / 100 cr**, offset by low HP or short range.
  - Heavy / durable anchors (`main-tank`, `heavy-tank`): **`1.4 – 2.2` effective DPS / 100 cr**, offset by high HP & crush.

- **Speed:** the numbers compare units with each other. A match multiplies them by `unitSpeedScale` in `rules.json` (2.8) to get pixels a second on 48 px tiles, so a main tank (18) drives about one tile a second, the pace the map sizes and match lengths were chosen for.

| # | Role ID | Name | Tier | Class / Armour | Cost band | HP band | Speed band | Range (tiles) | DPS / 100 cr *(pref.)* | Core job |
|---|---|---|---|---|---|---|---|---|---|---|
| U01 | `builder` | Builder vehicle | T1 | `vehicle` / `heavy` | `1,400–1,700` | `550–750` | `16–22` | — | — | Deploys into HQ; expands base |
| U02 | `harvester` | Harvester | T1 | `vehicle` / `heavy` | `1,000–1,200` | `650–850` | `16–22` | — | — | Harvests crystal fields |
| U03 | `rifle` | Rifle infantry | T1 | `infantry` / `infantry` | `80–120` | `70–100` | `12–16` | `3.5–4.0` | `5.0–7.5` | Cheap scout, meatshield, anti-infantry |
| U04 | `rocket` | Anti-armour infantry | T1 | `infantry` / `infantry` | `220–280` | `65–90` | `11–14` | `4.5–5.5` | `4.0–5.5` | Cheap AT + light AA |
| U05 | `engineer` | Engineer | T1 | `infantry` / `infantry` | `350–450` | `55–75` | `12–15` | `1.0` | — | Repairs friendly, captures enemy (`Q47`) |
| U06 | `scout` | Scout vehicle | T1 | `vehicle` / `light` | `300–400` | `130–190` | `36–46` | `4.0–4.5` | `2.8–3.8` | Fast vision, harassment, raider |
| U07 | `apc` | Armoured transport | T2 | `vehicle` / `light` | `550–650` | `260–340` | `26–34` | `3.5–4.0` | `1.2–1.8` | Carries 5 infantry; engineer rush |
| U08 | `light-tank` | Light tank | T2 | `vehicle` / `light` | `550–650` | `260–350` | `22–30` | `4.5–5.0` | `2.4–3.2` | Early mobile armour |
| U09 | `main-tank` | Main battle tank | T2 | `vehicle` / `heavy` | `850–1,050` | `420–560` | `16–22` | `5.0–5.5` | `2.0–2.8` | Bread-and-butter frontline |
| U10 | `artillery` | Artillery | T3 | `vehicle` / `light` | `800–950` | `110–160` | `12–18` | `8.5–10.5` | `1.8–2.6` *(splash)* | Outranges turrets; cracks fortifications |
| U11 | `aa` | Anti-air vehicle | T2 | `vehicle` / `light` | `650–800` | `180–240` | `20–26` | `6.5–7.5` | `2.6–3.6` *(air)* | Mobile air-layer umbrella |
| U12 | `special-1` | Signature unit 1 | T3 | `vehicle` / `heavy` | `1,150–1,400` | `360–560` | `14–26` | `5.0–6.5` | `2.2–3.2` | Faction-defining flagship unit |
| U13 | `special-2` | Signature unit 2 | T3 | `vehicle` / `light–heavy` | `1,050–1,300` | `240–420` | `18–34` | `4.0–6.5` | `2.4–3.4` | Faction tactical specialist |
| U14 | `air` | Attack aircraft | T3 | `air` / `aircraft` | `1,100–1,350` | `140–220` | `42–55` | `5.0–6.0` | `2.4–3.4` | Fast precision striker |
| U15 | `heavy-tank` | Heavy assault tank | T4 | `vehicle` / `heavy` | `1,500–1,900` | `720–980` | `12–16` | `5.5–6.5` | `1.6–2.4` | Game-closing breakthrough unit |
| U16 | `bomber` | Bomber | T4 | `air` / `aircraft` | `1,800–2,200` | `260–380` | `34–46` | `4.0–5.0` *(payload)* | `2.2–3.2` *(splash)* | Heavy base-strike aircraft |

---

## 4. 14 building role envelopes (`Q49`, `buildings.json`)

| # | Role ID | Name | Tier | Footprint | Cost band | HP band | Power (`+` / `-`) | Core role |
|---|---|---|---|---|---|---|---|---|
| B01 | `hq` | Headquarters | T1 | `3×3` | `2,500` | `1,000–1,400` | `+10` | Build hub, unpacks from `builder` |
| B02 | `power` | Power plant | T1 | `2×2` | `300–350` | `380–500` | `+100` *(C: `+150`)* | Base power supply |
| B03 | `power-adv` | Advanced power plant | T2 | `2×3` | `650–800` | `550–700` | `+220` *(C: `+320`)* | Mid/late power scaling |
| B04 | `refinery` | Refinery | T1 | `3×3` | `1,800–2,100` | `850–1,100` | `-40` | Crystal drop-off (includes 1 harvester) |
| B05 | `barracks` | Barracks | T1 | `2×2` | `300–400` | `450–600` | `-20` | Produces U03–U05 |
| B06 | `factory` | Vehicle factory | T1 | `3×3` | `1,800–2,100` | `900–1,200` | `-30` | Produces U01–U02, U06–U13, U15 |
| B07 | `radar` | Radar / command centre | T2 | `2×2` | `900–1,100` | `550–700` | `-40` | Unlocks minimap (`B08`) & detectors |
| B08 | `repair` | Repair bay | T2 | `3×3` | `1,100–1,300` | `750–950` | `-30` | Repairs friendly vehicles (`Q46`) |
| B09 | `tech` | Tech centre | T3 | `2×2` | `1,400–1,700` | `550–750` | `-100` | Unlocks T3/T4 units & superweapon |
| B10 | `turret` | Ground defence turret | T1–T2 | `1×1` | `550–750` | `380–520` | `-20` *(C: `-45`)* | Anti-ground perimeter defence (offline at low power) |
| B11 | `aa-site` | Anti-air defence | T2 | `1×1` | `700–850` | `320–450` | `-20` *(C: `-40`)* | Base air defence (offline at low power) |
| B12 | `wall` | Wall segment / gate | T1 | `1×1` | `50–80` | `200–320` | `0` | Blocks movement & direct rushes |
| B13 | `airfield` | Airfield | T3 | `3×2` | `1,800–2,200` | `750–950` | `-30` | Produces & re-arms U14, U16 |
| B14 | `superweapon` | Superweapon | T4 | `3×3` | `4,500–5,500` | `1,100–1,500` | `-150` *(C: `-220`)* | Optional match toggle (`Q14`), `5 min` cooldown |

---

## 5. Faction asymmetry budget (`Q02`, `DS02`)

Apply these relative offsets against the neutral baseline envelopes above so factions play differently while keeping equal army value balanced:

| Stat lever | Faction A (*UN Containment Command*) | Faction B (*Non-Aligned Liberation Front*) | Faction C (*Geneva Energetics Commission*) |
|---|---|---|---|
| **Unit HP** | `+20% to +30%` | `-15% to -25%` | `-15% to -25%` |
| **Unit cost** | `+15% to +20%` | `-10% to -15%` | `+5% to +15%` |
| **Move & turn speed** | `-15% to -20%` | `+20% to +30%` | `0%` *(raised tracks; turrets pivot freely)* |
| **DPS / anti-armour** | `0% to +10%` | `-5% to +5%` *(burst flank)* | `+15% to +25%` *(high burst)* |
| **Power draw (structures)** | `0%` *(baseline)* | `-15%` *(low signature)* | `+35% to +50%` *(compensated by higher output plants)* |
| **Unique lever** | Stronger walls, thicker armour, repair synergy | Hiding under nets, in smoke and at night; faster harvesters | Longest range and best aim, helped by computers; volatile ammunition |

---

## 6. Economy, power (`Q16`), upkeep (`Q18`) and veterancy (`Q27`)

### Power rules (`Q16`)
- `powerRatio = totalSupply / max(1, totalDemand)`.
- When `powerRatio >= 1.0`: `100%` production speed; all defences & radar online.
- When `powerRatio < 1.0`: production speed scales linearly down to a **`50%` floor** (`max(0.5, powerRatio)`); `turret`, `aa-site`, `radar` and `superweapon` shut down after a **`2.0 s` brownout grace delay**.

### Soft population cap / upkeep (`Q18`)
Supply points per unit: Infantry = `1`, Scout/APC/Light = `2`, Main/Artillery/AA/Special/Air = `3`, Heavy/Bomber = `5`. Harvesters/Builders = `0`.

| Total army supply | Harvest income multiplier | HUD status (`DS03`) |
|---|---|---|
| `0 – 25` | **`100%`** | Normal |
| `26 – 50` | **`85%`** | Amber warning |
| `51 – 80` | **`70%`** | Amber warning |
| `81+` | **`55%`** *(hard floor)* | Red warning |

### Five-rank veterancy (`Q27`)
XP earned by dealing killing blows weighted by target credit cost (`1.0×` cost). Cumulative bonuses are capped so base role counters remain intact:

| Rank | XP (target value killed) | Damage bonus | Reload speedup | Max HP bonus | Passive perk |
|---|---|---|---|---|---|
| **0** (Recruit) | `0` | `+0%` | `+0%` | `+0%` | — |
| **1** | `1×` own cost | `+6%` | `+4%` | `+6%` | — |
| **2** | `2.5×` own cost | `+12%` | `+8%` | `+12%` | — |
| **3** | `4.5×` own cost | `+18%` | `+12%` | `+18%` | Slow out-of-combat self-repair (`1 HP/s`) |
| **4** | `7.0×` own cost | `+24%` | `+16%` | `+24%` | Self-repair (`2 HP/s`) |
| **5** (Elite) | `10.0×` own cost | **`+30%`** | **`+20%`** | **`+30%`** | Self-repair (`4 HP/s`) + glowing rank pip (`Q29`) |

---

## 7. Core counter chart

```text
Infantry (rifle/rocket)  --> beats -->  Light AT / exposed artillery / unescorted heavy (rockets)
Tracked armour / Crush   --> beats -->  Infantry blobs, light vehicles, undefended harvesters
Artillery / Bomber       --> beats -->  Walls, base defences, slow clustered Faction A pushes
Anti-air (rocket/aa/site)--> beats -->  Attack aircraft & bombers
Scouts / Raiders (B)     --> beats -->  Harvesters, exposed power plants (C), artillery
Heavy tanks / Arc units  --> beats -->  Main battle tanks & light armour
Engineers (Q47)          --> beats -->  Unprotected tech buildings & key production structures
```

## 8. Balance verification gate (`S*` stats rows & `QA03`)
1. Every unit and building fits inside its role's cost/HP/speed/range/DPS envelope after applying its faction asymmetry modifier.
2. In equal-cost AI-vs-AI mirror and cross-faction skirmishes (`AI08` / `QA03`), target win rates sit within **`45%–55%`** across all three faction pairings.
3. No single Tier 1–2 unit dominates all 5 armour classes; aircraft always lose cleanly to equal-cost dedicated AA.
