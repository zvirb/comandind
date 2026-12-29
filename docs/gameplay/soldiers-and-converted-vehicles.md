# Soldiers of the three sides, and the Front's cars, vans and trucks

Markus, 29 Dec 2026: "there are not enough soldier like units in all factions but espetially the liberian front, which also requires regular cars and vans and trucks to get around and modify as attack vehicles (as per the storyboard)".

Until now each side had only four fighting soldiers in the 1950s base game (plus one hero and two or three unarmed specialists) and five in 2050, and the Non-Aligned Liberation Front (`NALF`, `ERF` in 2050) built every raider straight out of the factory as an already-armed war machine. In [Storyboard I](../expansion-2050/storyboard-1950-first-war.md) (panels 1.4, 2.2, 3.1 to 3.3, 4.8 and 5.2) and [Storyboard II](../expansion-2050/storyboard-2050-reclamation-war.md) (panels 2.1, 2.4, 2.5 and 3.4), the Front is a movement of displaced families, dockworkers, mechanics, scouts and neighbourhood fighters who move along ordinary roads in everyday cars, delivery vans and flatbed trucks, then bolt stolen and workshop weapons onto them.

This page adds:
1. **Fourteen new 1950s soldiers** (`4` for UNCC, `6` for NALF, `4` for GEC) and **eleven new 2050 soldiers** (`3` for NCZM, `5` for ERF, `3` for GOS), giving every side a complete infantry line while keeping the Front the deepest and most varied on foot.
2. **Three regular Tier 1 civilian-bodied vehicles for the Front** in both eras (**Road Car**, **Panel Van** and **Flatbed Pickup** in the 1950s; **Basin Utility Car**, **Coastal Commercial Van** and **4x4 Utility Pickup** in 2050), plus **commandeering parked or abandoned town cars, vans and trucks** (`TW05`, `GV105`) and **modifying any of them into nine asymmetric attack vehicles** at a workshop or in the field.

---

## 1. How the three sides fight on foot (1950s)

Each side's soldiers reflect who they are in the story, never mirrored clones with different coats:

| Side | Infantry doctrine | Already in [units-1950.md](units-1950.md) | Added now | Total infantry |
|---|---|---|---|---|
| **UN Containment Command (`UNCC`)** | Regular battalions behind concrete walls: heavy tripod weapons, spigot rifle grenades, battalion mortars and backpack wireless observers calling down artillery. | Containment Rifleman, Bazooka Soldier, Field Engineer, Crystal Burner, Wall Commander *(hero)*, UN Doctor, Liaison Officer (`7`) | **Heavy Machine-Gun Crew**, **Rifle Grenadier**, **Trench Mortar Soldier**, **Radio Spotter** (`+4`) | **`11`** |
| **Non-Aligned Liberation Front (`NALF`)** | Popular militia and wadi guerrillas: submachine-gun stormers from tunnels and vans, glass petrol bombs, ridge runners with compasses, captured light machine guns, hunting-rifle sharpshooters and dockyard heavy AA guns. | Militia Fighter, Recoilless Gunner, Salvage Mechanic, Saboteur, Mortar Gunner, Raid Leader *(hero)*, Street Speaker (`7`) | **Submachine-Gun Raider**, **Petrol-Bomb Fighter**, **Wadi Runner**, **Light Machine-Gunner**, **Wadi Sharpshooter**, **Heavy Anti-Air Gunner** (`+6`) | **`13`** |
| **Geneva Energetics Commission (`GEC`)** | Small, exact treaty-security cadres guarding passes, laboratories and cooling stations: Swiss automatic riflemen, portable coincidence rangefinders, man-pack wire-guided missiles and flash-smoke facility guards. | Alpine Security Guard, Recoilless AT Guard, Chemical Survey Engineer, Volatile Charge Sapper, Alpine Marksman *(hero)*, Alpine Hazmat Trooper, Sales Representative (`7`) | **Fortress Automatic Rifleman**, **Optical Rangefinder Soldier**, **Wire-Guided Anti-Tank Operator**, **Facility Shock Guard** (`+4`) | **`11`** |

### New 1950s soldiers and numbers to start with

Numbers below are first balance targets inside `DS20` (tuned by `QA03` / `QA06`). Costs use only resources unlocked at that tier (`Q59`).

| Side & Row | Unit | Tier | Weapon / Tool | Range | In short | Story & real model |
|---|---|---|---|---|---|---|
| UNCC `V25` | **Heavy Machine-Gun Crew** | 1 | Belt-fed `.30` / `.303` tripod MG | `5.5` | Slow to carry; `1.5 s` tripod brace gives heavy suppression (`C14`) against crowds and unarmoured cars; deadly in a `Garrison Blockhouse` (`AB26`). | Browning M1919A4 and Vickers teams, Korea & Suez |
| UNCC `V26` | **Rifle Grenadier** | 1 | Spigot frag & smoke rifle-grenades | `4.5` *(arc)* | Lobs fragmentation or short smoke grenades over walls and barricades (`C29`) to clear trenches and bunkers. | Energa and Lee-Enfield / M1 cup-dischargers, 1950s |
| UNCC `V27` | **Trench Mortar Soldier** | 2 | `81 mm` infantry mortar | `7.5` *(min 2)* | Slower than the Front's mortar gunner, hits harder and reaches `9.0` tiles when a `Radio Spotter` or `Spotter Plane` sees the target (`AB02`). | Commonwealth 3-inch & US M29 81 mm mortars |
| UNCC `V28` | **Radio Spotter** | 2 | Backpack valve radio, glasses & carbine | `3.5` *(sees 9)* | Forward observer of Storyboard I panel 5.2 (*"The dome is opening. Mark!"*): lifts fog far ahead and tightens spread for howitzers, rocket batteries, battleship turrets and railway guns. | AN/PRC-10 forward artillery observers, 1951 |
| NALF `V25` | **Submachine-Gun Raider** | 1 | `9 mm` submachine gun & stick grenades | `3.0` | Fast sprint out of tunnels (`AB06`), alleys (`U40`), cars and vans; shreds gun crews, sappers and building garrisons up close. | Sten, MP 40 and MAT-49 raiders of 1950s uprisings |
| NALF `V26` | **Petrol-Bomb Fighter** | 1 | Glass petrol bottles & cloth wicks | `3.2` *(arc)* | Cheapest anti-armour/anti-bunker soldier of the war: throws burning petrol over walls or from roofs/cars, setting engines, bunkers and dry grass alight (`C20`). | Improvised anti-tank petrol bottles, 1936–1956 |
| NALF `V27` | **Wadi Runner** | 1 | Brass compass, field glasses & short carbine | `3.5` *(sees 8)* | Ridge watcher of Storyboard I panels 3.1 & 3.3: hidden while crouching still (`U14`), disturbs no birds (`M34`), spots from ridges (`C16`) and commandeers civilian cars, vans and trucks quickly. | Desert ridge scouts and dispatch runners |
| NALF `V28` | **Light Machine-Gunner** | 2 | Captured bipod light machine gun | `5.0` | Suppresses enemy riflemen (`C14`) while raiders flank, and adds heavy burst fire from roof slits or open truck beds. | Captured Bren and DP-28 light machine guns |
| NALF `V29` | **Wadi Sharpshooter** | 2 | Scoped surplus bolt-action rifle | `6.5` | Trainable regular marksman (not a unique hero; shorter range and slower reload than Geneva's Tier 4 `Alpine Marksman`): picks off gun crews, officers and open-top vehicle gunners from rocks and flat roofs (`U39`). | Surplus Lee-Enfield No. 4 (T) and hunting rifles |
| NALF `V30` | **Heavy Anti-Air Gunner** | 2 | `12.7 mm` heavy MG on shouldered tripod | `6.0` *(air/ground)* | Climbs ridges and flat roofs where quad-gun trucks cannot go, shooting down low `Spotter Planes`, attack planes and helicopters (`C09`). | DShK 1938/46 12.7 mm infantry mounts |
| GEC `V28` | **Fortress Automatic Rifleman** | 1 | Bipod precision automatic rifle | `5.2` | Steady, accurate bursts (`C14` suppression) holding mountain passes, laboratories and cooling stations (Storyboard I panel 5.2). | Swiss Lmg 25 and Stgw 57 fortress detachments |
| GEC `V29` | **Optical Rangefinder Soldier** | 2 | Portable coincidence rangefinder & machine-pistol | `3.2` *(sees 10)* | Carries stereoscopic optics and field wire up cliffs and roofs (`AB02`, `AB08`, `AB23`), feeding exact range to `Precision Rangefinder Tanks`, `Chemical Mortars` and `Upright Missile Batteries`. | Wild Heerbrugg infantry rangefinders, Swiss Army |
| GEC `V30` | **Wire-Guided Anti-Tank Operator** | 3 | Man-pack wire-guided missile box | `7.5` *(min 1.5)* | Sets a compact missile rail on rocks or a roof and steers one finned missile along a wire into a moving tank (`AB13`); must kneel still until impact. | Portable SS.10 (1955) and Swiss Mosquito / Cobra prototypes |
| GEC `V31` | **Facility Shock Guard** | 2 | Swiss SMG & magnesium flash-smoke canisters | `3.5` | Close-in vault and tower guard: flash-smoke canisters blind and flush saboteurs, tunnel raiders and hijackers around power towers and computing trucks. | Swiss Suomi / MP 43/44 facility security guards |

---

## 2. The Front's regular cars, vans and trucks — and modifying them for combat

```mermaid
flowchart LR
  subgraph Get["1. Get a regular road vehicle (Tier 1)"]
    B1["Build cheaply at Desert Workshop<br/>Road Car · Panel Van · Flatbed Pickup"]
    B2["Commandeer on the map (TW05 / GV105)<br/>Free if abandoned or friendly town;<br/>costs trust in neutral/hostile town"]
  end

  subgraph Move["2. Get around under civilian cover"]
    M1["Fast on roads (+35% road speed)<br/>Carries 4 (car) or 6 (van/pickup) soldiers<br/>Passes as civilian traffic while Hold Fire"]
  end

  subgraph Mod["3. Modify into an Attack Vehicle (AB31)"]
    W1["At Desert Workshop / Breaker's Yard (8 s)<br/>or in the field by Salvage Mechanic (12 s)<br/>50% cheaper using stripped wreck scrap (EC10)"]
    K1["Car Kits:<br/>• Twin-Gun Raider Car (T1)<br/>• Recoilless Ambush Car (T2)<br/>• Clockwork Charge Car (T2)"]
    K2["Van Kits:<br/>• Shutter-Gun Ambush Van (T1)<br/>• Mine & Drum-Trap Van (T2)<br/>• Concealed Crate-Rocket Van (T2)"]
    K3["Pickup / Lorry Kits:<br/>• Heavy MG Technical (T1, ground + AA)<br/>• Recoilless AT Gun Truck (T2)<br/>• Shoot-and-Scoot Mortar Truck (T2)"]
  end

  B1 --> M1
  B2 --> M1
  M1 --> W1
  W1 --> K1
  W1 --> K2
  W1 --> K3
```

### 2.1 Getting around: unmodified Road Car, Panel Van and Flatbed Pickup

In Storyboard I, the Front starts outside Marsa Zarqa with ordinary cars, tradesmen's vans and unnumbered lorries (panels 1.4, 3.1 to 3.3). The Front acquires them in two ways:

1. **Built cheaply at Tier 1** in the `Desert Workshop` (`Airstrip` / local garage bay in 2050) for `food` + a pinch of `steel` (no `diesel` or `copper` required at Tier 1, matching `Q59`).
2. **Commandeered on the map (`TW05`, `GV46`, `GV105`):** ordering any Front soldier (`Militia Fighter`, `Wadi Runner`, `Submachine-Gun Raider`, `Salvage Mechanic`, etc.) into an unoccupied parked or abandoned civilian saloon/taxi, delivery van (bread, water, newspaper or general van) or farm/flatbed lorry converts it into the Front's `Road Car`, `Panel Van` or `Flatbed Pickup` with that soldier aboard:
   - **Abandoned town** (`life-in-towns.md`: `25%` left-behind cars): free, zero trust loss.
   - **Friendly or protected town** (`GM05` / `GM11`): loaned willingly with zero trust loss (and a protected town with surplus vehicles occasionally sends a pickup or van with its `GM11` volunteer squad).
   - **Neutral or distrustful town:** taking a resident's vehicle costs a small amount of town trust (`GM05`), never works on fire engines or ambulances (`TW04`, `TW14`), and alerts nearby town police (`TW15`).

**How unmodified vehicles behave:**
- **Fast on roads:** `+35%` speed bonus on paved and dirt roads (`M30`); slower on rough sand, snow or mud than tracked military carriers.
- **Passenger capacity & window fire:** `Road Car` carries `4` soldiers; `Panel Van` and `Flatbed Pickup` carry `6`. While unmodified, the vehicle has no mounted gun of its own (`F8` "select combat army" leaves unmodified cars/vans/pickups out until they carry armed troops or get an attack kit). Embarked soldiers may fire small arms, bazookas or petrol bombs from the windows or open bed, or keep **Hold Fire** (`U24`) to stay concealed.
- **Civilian traffic cover (`U14`):** while an unmodified car, van or pickup has no external weapons and holds fire, enemy turrets, aircraft and computer players see an ordinary civilian road vehicle and do not open fire automatically. Cover breaks immediately if passengers shoot, if it drives within `3` tiles of an enemy detector or patrol (`Searchlight Tower`, `Six-Wheel Patrol Car`, `Rangefinder Recon Car`), or if it crosses inside an enemy base perimeter or gate.

### 2.2 Modifying into attack vehicles (`AB31`)

Any unmodified `Road Car`, `Panel Van` or `Flatbed Pickup` can be fitted with one permanent **Attack Kit**:
- **Where:** parked beside a friendly **`Desert Workshop`** or **`Breaker's Yard`** (`8 s`), or in the field by ordering a friendly **`Salvage Mechanic`** (`GB-V05`) onto it (`12 s`, welding sparks and hammering from `GV110` / `AU42`).
- **Scrap discount (`EC10`):** if the `Salvage Mechanic` or `Breaker's Yard` holds salvage stripped from a battlefield wreck, the steel and copper cost of the kit drops by **half**.
- **Aura & rules:** once fitted with an Attack Kit, the vehicle becomes an armed combat vehicle (`Raid Leader` `GB-V22` speed and reload aura applies, `F8` selects it, and open-mount kits lose civilian disguise permanently).

| Base chassis | Attack Kit | Tier | What changes visually & tactically |
|---|---|---|---|
| **Road Car** (`GB-V31`) | **Twin-Gun Raider Car** | 1 | Roof cut open for a welded ring with twin light machine guns, bolted radiator slats and mud-daubed doors; keeps `2` passenger seats and chases down scouts, spotters and harvesters. |
| **Road Car** (`GB-V31`) | **Recoilless Ambush Car** | 2 | Boot lid removed for a low rear-facing `57 mm` / `75 mm` recoilless rifle under a rolled desert net; darts out of alleys, fires one armour-piercing shot into a tank's flank (`C15`) and races off. |
| **Road Car** (`GB-V31`) | **Clockwork Charge Car** *(requires `Saboteur` tech)* | 2 | Boot packed with a heavy clockwork satchel charge and a notched wooden bar locking the steering wheel: `2` tiles before the target, **the driver leaps clear on foot** as a `Militia Fighter` while the driverless car slams into a wall, bunker or tank column and detonates. *(Zero suicide crews.)* |
| **Panel Van** (`GB-V32`) | **Shutter-Gun Ambush Van** | 1 | Keeps its closed civilian van disguise (`U14`) while moving! On firing, hinged side and rear steel shutters slam open so a tripod heavy machine gun rakes infantry and light vehicles; closing shutters for `15 s` out of sight restores cover (spotted tiles stay marked like `Gun Chalet` `AB27`). |
| **Panel Van** (`GB-V32`) | **Mine & Drum-Trap Van** | 2 | Rear roller-chute inside the double doors drops hidden anti-tank road mines (`AB05`) or quick `Fuel Drum Traps` (`AB25`) onto haul roads while moving, keeping the crew under steel cover. |
| **Panel Van** (`GB-V32`) | **Concealed Crate-Rocket Van** | 2 | Looks like a closed delivery van until it stops and swings its rear doors + roof flap wide to ripple-fire `4` heavy high-explosive crate rockets (`AB25` warhead, shorter range than the Tier 3 Katyusha `Rocket Truck`); must return to a workshop or supply truck to reload. |
| **Flatbed Pickup** (`GB-V33`) | **Heavy MG Technical** | 1 | `360°` welded pedestal in the wooden bed mounting a `12.7 mm` DShK heavy machine gun + scrap boiler-plate windscreen shutters; hits soldiers, cars and low aircraft (`C09`), with room for `2` riders. |
| **Flatbed Pickup** (`GB-V33`) | **Recoilless AT Gun Truck** | 2 | Heavy `106 mm` recoilless rifle on a tall flatbed pintle with sandbags around the cab; out-accelerates tanks and hits harder than the Tier 1 gun car, trading armour for speed. |
| **Flatbed Pickup** (`GB-V33`) | **Shoot-and-Scoot Mortar Truck** | 2 | Reinforced timber-and-steel bed plate mounting an `82 mm` / `120 mm` mortar (`HE`, `smoke` `AB04`, `flare` `AB18`); fires two quick rounds over a ridge and drives away before a `UNCC Counter-Battery Post` (`AB24`) can triangulate the third shell. |

---

## 3. Evolution in 2050 (`ERF`, `NCZM`, `GOS`)

In 2050 ([units-buildings-and-naval-2050.md](../expansion-2050/units-buildings-and-naval-2050.md), [Storyboard II](../expansion-2050/storyboard-2050-reclamation-war.md)), every side gains modern specialist infantry, and the **Equatorial Reclamation Front (`ERF`)** carries its 1950s workshop tradition into coastal harbour towns (panels 2.1, 2.4, 2.5 and 3.4):

### 3.1 New 2050 soldiers (`11` total)

- **`NCZM` (`+3`, `5 -> 8` infantry):**
  - **Exo-Braced Autocannon Gunner** (`T1`, `a-2050-heavy-weapons-squad`): sealed exo-harness heavy gunner firing `20 mm` airburst/kinetic bursts that suppress infantry and clip incoming FPVs.
  - **NBC Trauma Medic** (`T2`, `a-2050-field-medic`): armoured medic with **pale-blue medical stripe** (never a red cross), trauma auto-injectors and spore-neutralising wash.
  - **Laser-Target & C-UAS Spotter** (`T2`, `a-2050-spotter-team`): forward observer painting targets for `MRSI` rail-howitzers and `Orca` passes while spotting low-flying drones.
- **`ERF` (`+5`, `5 -> 10` infantry — largest 2050 foot roster):**
  - **Breacher & Submachine Raider** (`T1`, `b-2050-smg-raider`): fast coastal/platform boarding trooper (Storyboard II panel 3.4 *Helios-4* raid) with suppressed carbine and capacitor-stun breaching charges.
  - **Foot FPV & Recon Drone Operator** (`T1`, `b-2050-fpv-operator`): VR-visor guerrilla carrying a `2`-spool backpack **fiber-optic micro-FPV** pack (`linkType: 'fiber-optic'`, immune to `HPM` jamming, Storyboard II panel 2.4).
  - **Portable Acoustic- & Smoke-Mortar Gunner** (`T2`, `b-2050-mortar-team`): composite `81 mm` mortar soldier lobbing HE, multispectral smoke and Dead-Lattice catalyst shells over ridges.
  - **Thermal-Cloak Marksman** (`T2`, `b-2050-sharpshooter`): regular anti-personnel/anti-sensor marksman wrapped in matte thermal mesh (`U14` camouflage when still).
  - **Heavy C-UAS & MANPADS Gunner** (`T2`, `b-2050-manpads-gunner`): dual-seeker shoulder AA & counter-quadcopter gunner protecting reclamation dishes between Ion Storms.
- **`GOS` (`+3`, `6 -> 9` infantry):**
  - **Smart-LMG Security Contractor** (`T1`, `c-2050-heavy-contractor`): white-slate corporate perimeter heavy gunner guarding substations and coastal hangars.
  - **Laser-Uplink & Target Designator** (`T2`, `c-2050-spotter-operator`): extends unmanned UGV relay radius on foot and paints targets for `Automatic Gun Trucks` and `Strike Drone Jets`.
  - **Portable HPM Rifle Specialist** (`T2`, `c-2050-cuas-specialist`): carries a directional microwave counter-drone rifle (`hpm-cuas`, `2.0x` vs unhardened drones) and short-range vehicle-electronics disruptor.

### 3.2 2050 `ERF` regular cars, vans and pickups (`EX23`)

- **Basin Utility Car** (`T1`, `b-2050-road-car`, `4` seats) → modifies at `ERF Airstrip` / `Repair Facility` or by `Saboteur Engineer` into **ATGM Recon Car** or **Remote Breach-Charge Car** (uncrewed remote steering once armed).
- **Coastal Commercial Van** (`T1`, `b-2050-panel-van`, `6` seats, civilian disguise) → modifies into **Pop-Door Fiber-Optic FPV Van** (`3` jam-proof spools under civilian roof), **Concealed Sonic-Mortar Van**, or **Mobile Bypass-Rig & RF-Spoof Van** (Storyboard II panel 2.5).
- **4x4 Utility Pickup** (`T1`, `b-2050-pickup-truck`, `6` seats) → modifies into **30mm Airburst C-UAS Technical**, **Smart-ATGM Technical**, or **Multi-Tube Catalyst Rocket Pickup**.

---

## 4. Queue rows

- **1950s graphics & stats (`34` rows):** `GA`/`SA-V25`..`V28` (`UNCC`), `GB`/`SB-V25`..`V33` (`NALF` `6` soldiers + `Road Car`, `Panel Van`, `Flatbed Pickup`), `GC`/`SC-V28`..`V31` (`GEC`).
- **2050 graphics & stats (`28` rows):** `GA-X32`..`X34` & `SA-X42`..`X44` (`NCZM`), `GB-X31`..`X38` & `SB-X42`..`X49` (`ERF` `5` soldiers + `3` utility vehicles), `GC-X26`..`X28` & `SC-X43`..`X45` (`GOS`).
- **Mechanics, art layers, AI & audio (`6` rows):** `AB31` (regular cars/vans/pickups, commandeering & workshop/field attack conversions), `AB32` (new 1950s soldier tactical abilities), `EX23` (2050 soldier abilities & ERF vehicle conversions, after `QA11`), `GV110` (modular attack-kit overlay sprites & conversion animations), `AI58` (mixed infantry squads, town commandeering & technical refits), `AU42` (weapons, horns, sliding doors & welding conversion audio).
