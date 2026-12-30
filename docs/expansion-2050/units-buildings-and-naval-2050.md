# 2050 Unit, Naval & Building Roster (`DS20` Extension)

**Status: Expansion specification (updated for 2050 realism, modern unmanned warfare, economy/grid/rail roles & Peace-Merger swaps).** Extends the 1950s base roster into a **complete standalone 2050 era ruleset** preserving **all 48 drawn unit models (`a-*`, `b-*`, `c-*`) and all 63 drawn building models** intact in the repo while grounding weapon physics in real **2020s–2050 defence engineering** (no cartoon Tesla lightning tanks):
- **Post-Peace Mergers & Swaps (`1979–2014` → `2050`):** `NCZM` inherits **thermobaric firebreak purge armour** (*swapped from ERF!*) and **Peace-Era railguns** (only the Syndicate has a weapon in orbit, as in the story); `ERF` inherits **Dead-Lattice sonic-catalysis** (`b-2050-special-2`), **Bio-Acoustic Reclamation Lab** (`b-tech`), and **vehicle hijacking/salvage** (*swapped back from GOS!*), and fixes broken Tier 1 infantry by giving `ERF` ranged rifle/ATGM soldiers at Tier 1 (`b-2050-rifle`, `b-2050-rocket`) while moving `b-2050-grenadier-chem` (**Dead-Lattice Catalyst Purger**, spraying blue-grey acoustic-catalyst mist with zero green poison) to Tier 2–3; `GOS` fields **uncrewed ETC/rail & CERN LINAC neutral particle-beam vehicles on ordinary tracks and wheels**, **High-Power Microwave (`HPM`) C-UAS**, and a **solar flying-wing bomber**.
- **2050 Blue Cherenkovite & Clean `c-2050-*` Assets:** Existing `a/b-harvester`, `a/b-refinery`, and `a/b-silo` show legacy neon-green `#39FF14` crystals (`GT09`), so 2050 matches draw cyan-blue Cherenkovite `a/b-2050-*` replacements while keeping the original PNGs untouched. All `GOS` (`factionC`) 2050 units **and** buildings resolve to clean `c-2050-*` models (`SY01`–`SY18`, `GC-X*`, `GC-Y*`, `CU02`) with zero Voltaic Tesla coils, domes, pods, hover skirts, legs, or green crystal.
- **First-class Unmanned Units:** Full-size **heavy combat/cargo quadcopters**, **tracked & wheeled UGVs**, **jam-proof fiber-optic FPV swarms**, and **USV sea-drones** are buildable units (`Q64`: unmanned units never panic, but take `2.0×` damage from `hpm-cuas` microwave strikes; the shielded fiber-optic FPVs take `1.0×` and are not stunned, Storyboard II panel 2.4).
- **No walking machines (`Q54`):** Infantry and creatures walk; vehicles never have legs. All `GOS` (`factionC`) vehicles and aircraft move on tracks, wheels or wings: no pods, hover skirts, rotors or airships (Markus, 27 Dec 2026). What sets them apart is money: smooth white hulls, no crew, the best weapons. Queue rows `SY01`–`SY18`, `GC-X*`, and `GC-Y*` draw them as `c-2050-<id>`; the first drawings (`c-<role>`) stay in the repo.
- **Per-unit & per-building 2050 queue:** Every 2050 unit and building has its own stats/wiring row in `public/assets/data/units-2050.json` (`SA/B/C/N-X*`) or `public/assets/data/buildings-2050.json` (`SA/B/C/N-Y*`), and every missing or replaced drawing has its own `<prefix>-2050-<id>` graphics row (`GA/B/C/N-X*`, `GA/B/C/N-Y*`, `SY*`, `CU*`).
- **Tech tree (`Q17` / `Q59`):** Four tiers (`T1`–`T4`), zero Tier 1 crystal power or harvesting; `diesel` / `copper` / `crystal` at Tier 2, `plastics` & `helium` at Tier 3–4.

---

## 1. 2050 Armour & Mobility Classes

Expands the 5 core `armour.json` classes to cleanly cover drones, hovercraft, and blue-water ships:

| Armour ID | Name | Typical entities | Crushable (`Q15`)? | Ecological hazard rule |
|---|---|---|---|---|
| `infantry` | NBC Infantry | Rifle, Anti-armour, Grenadier, Chem/Flame, Commando, Engineer | Yes — crushed by heavy tracked hulls | Sealed suits immune to Tier 1 Yellow; vulnerable to Tier 2/3 razor-veins & vents. |
| `light` | Light Armour | Scout, APC, Light Tank, Artillery, AA, EW Rig | No | Damaged by Tier 2 razor-veins (`-35%` speed); sensitive to vents. |
| `heavy` | Heavy Armour | Builder, Harvester, Main Tank, Mammoth/Heavy Tank, Reclamation Rig, Tracked Crystal Rigs | No | Crushes `infantry` & clears low razor-veins; resistant to Yellow/Amber corrosion. |
| `hover` | Hover / Amphibious | Hover Assault (`U20`), select ERF rigs | No | Glides over rivers, surf, flooded basins & razor-veins with zero penalty. |
| `drone` | Autonomous Drone | Loitering munitions, recon/PD micro-drones (`U18`) | No | Tiny profile; vulnerable to `c-uas-microwave` / flak; grounded outside EW relay in Ion Storms. |
| `aircraft` | VTOL / Aircraft | **Orca Mk.IV** / Apache / Gyro (`U14`), **Orca Bomber** (`U16`), **Orca Carryall / Chinook** (`U24`), **A-10II / C-17** (`U25`) | No | Flies above terrain & sea; **grounded** inside active piezoelectric Ion Storms. |
| `naval` | Blue-Water Vessel | **NCZM Missile Gunboat**, Landing Transport, Corvette, Capital Ship (`N01`–`N05`) | No | Ocean/deep-river navigation layer; immune to land storms/veins. |
| `structure` | Structure | Buildings, walls, seawalls, shipyards, defences | No | Fixed footprint; turrets/radar/EW offline during brownout (`Q16`). |

---

## 2. 2050 Weapon Classes & Damage Multiplier Matrix

Values are baseline `versus` multipliers (`damage = baseDamage × versus[targetArmour]`). `—` indicates cannot target.

| Weapon Archetype | Targets | `infantry` | `light` | `heavy` | `hover` | `drone` | `aircraft` | `naval` | `structure` | Primary Role |
|---|---|---|---|---|---|---|---|---|---|---|
| **Kinetic rifle / LMG** (`kinetic-rifle`) | Ground | **`1.25`** | `0.45` | `0.15` | `0.40` | `0.60` | — | `0.10` | `0.15` | Anti-infantry screening & close drone potshots |
| **Autocannon / CIWS** (`autocannon`) | Ground + Drone + Air | `1.00` | `1.05` | `0.45` | `1.00` | **`1.25`** | `0.70` | `0.50` | `0.45` | Versatile skirmishers, APCs & C-UAS defence |
| **ATGM / Smart Rocket** (`atgm`) | Ground + Air | `0.35` | `1.05` | **`1.30`** | `1.10` | `0.40` | `0.90` | `0.95` | `0.90` | Infantry AT, hover hunters & emergency AA |
| **Composite Main Gun** (`composite-main-gun`) | Ground + Hover | `0.45` | `1.05` | **`1.25`** | `1.10` | — | — | `0.85` | `1.00` | Frontline armour duelists |
| **Rail / ETC Gun** (`etc-railgun`) | Ground + Naval | `0.65` | `1.10` | **`1.40`** | `1.05` | — | — | `1.20` | **`1.30`** | Supercapacitor `Mach 6–7` tungsten darts (`GOS` UGVs & Peace-Merger `NCZM` siege guns) |
| **Thermobaric / Flame Purge** (`thermobaric`) | Ground *(splash)* | **`1.50`** | `1.05` | `0.75` | `1.05` | `0.80` | — | `0.60` | **`1.35`** | `NCZM` Purge Flamethrowers & firebreak tanks: burns crystal/seed residue, clears bunkers & hurts vehicles |
| **Cherenkovite Seeding Spray** (`chem-sprayer`) | Ground *(organic & garrisons)* | **`1.40`** | — | — | — | — | — | — | `0.25` *(garrison)* | `GOS` chemical sprayers (`Q87`): **`0` vehicle damage**; rapidly spawns crystal fields where organics die & slowly seeds crystal on ground |
| **HPM Microwave / 35mm C-UAS** (`hpm-cuas`) | Drone + Light/Air *(debuff)* | `0.25` | `0.70` | `0.35` | `0.75` | **`2.00`** | `0.90` | `0.30` | `0.40` | Fries the flight controllers of unhardened drones & breaks RF links. Shielded fiber-optic FPVs take `1.00` and no stun (Storyboard II, 2.4) |
| **Fiber-Optic FPV / Loitering** (`fpv-loitering`) | Ground + Hover + Naval | `0.90` | **`1.25`** | `1.15` | **`1.25`** | `0.50` | — | `1.00` | `0.95` | Jam-proof spool-guided ambush drones (`ERF` asymmetric swarm) |
| **Sonic-Catalyst Pulse** (`sonic-catalyst`) | Ground + Crystal | `0.50` | `0.90` | `0.85` | `0.85` | `0.70` | — | `0.50` | `1.15` | `ERF` Dead-Lattice soil cure; shatters crystal lattices & stuns `GOS` capacitors |
| **CERN LINAC Particle Beam** (`linac-particle-beam`) | Ground + Naval *(select Air)* | `1.05` | `1.10` | **`1.45`** | `1.00` | `0.80` | `0.75` | `1.15` | `1.05` | Pulsed neutral atomic / relativistic beam (`GOS`); cooks electronics & heavy armour |
| **AA Missile / Flak** (`aa-missile`) | Air + Drone | — | — | — | — | **`1.35`** | **`1.40`** | — | — | Dedicated airspace denial |
| **Naval Deck Gun** (`naval-gun`) | Ground + Naval | `0.95` | `1.10` | `1.10` | `1.15` | — | — | `1.15` | `1.20` | Shore bombardment & surface combat |
| **Anti-Ship Missile / Torpedo** (`anti-ship-missile`) | Naval *(sub-surface/sea)* | — | — | — | `0.90` | — | — | **`1.45`** | `1.05` | Fleet killers & amphibious escort breaking |

---

## 3. Complete 31-unit role envelopes (`U01`–`U26` + `N01`–`N05`)

### 3.1 Evolved Core Roles (`U01`–`U16`)

| # | Role ID | Name | Tier | Class / Armour | Cost band | HP band | Speed band | Range | DPS/100cr *(pref.)* | Core 2050 Evolution |
|---|---|---|---|---|---|---|---|---|---|---|
| U01 | `builder` | **2050 MCV** (Builder Vehicle) | T1 | `vehicle` / `heavy` | `1,400–1,700` | `600–800` | `16–22` | — | — | NCZM Mk.IV Modular MCV / ERF Stealth Crawler MCV / GOS **Crawler Factory** (four track units). |
| U02 | `harvester` | **2050 Cherenkovite Harvester** | T2 | `vehicle` / `heavy` | `1,000–1,250` | `680–900` | `16–24` | — | — | NCZM Armoured Vacuum Harvester / ERF Skimmer Harvester / GOS **Magnetic Drum Harvester** (tracked) (`Q59`: Tier 2). |
| U03 | `rifle` | **2050 Minigunner** (Rifle Infantry) | T1 | `infantry` / `infantry` | `90–130` | `80–115` | `13–17` | `4.0–4.5` | `5.0–7.2` | NCZM Exo-Sealed Minigunner / ERF Militia Rifleman / GOS Shock Trooper. |
| U04 | `rocket` | **2050 Rocket Soldier** | T1 | `infantry` / `infantry` | `240–300` | `70–95` | `12–15` | `5.0–6.0` | `4.0–5.5` | NCZM Smart-ATGM & MANPADS Trooper / ERF Bazooka Raider / GOS Anti-Armour Contractor. |
| U05 | `engineer` | **2050 Combat Engineer** | T1 | `infantry` / `infantry` | `350–450` | `60–80` | `12–16` | `1.2` | — | NCZM NBC Engineer / ERF Saboteur Engineer / GOS Engineer (captures structures `Q47`, repairs hulls, strips wrecks). |
| U06 | `scout` | **2050 Hum-vee / Buggy / Recon Skiff** | T1 | `vehicle` / `light` | `320–420` | `140–200` | `36–48` | `4.5–5.0` | `2.8–3.8` | NCZM **Hum-vee Mk.IV** 6×6 sensor recon / **ERF Raider Buggy** / GOS **LiDAR Recon Car** (six wheels); spots cloaked units & fauna. |
| U07 | `apc` | **2050 APC** (Armoured Transport) | T2 | `vehicle` / `light` | `550–680` | `290–380` | `26–36` | `4.0–4.5` | `1.3–1.9` | **NCZM Amphibious Tracked APC** / **ERF Assault APC** / **GOS Eight-Wheel Security Carrier**; carries 6 infantry with firing ports & APS smoke. |
| U08 | `light-tank` | **2050 Light Tank** | T2 | `vehicle` / `light` | `580–700` | `280–380` | `24–32` | `5.0–5.5` | `2.4–3.2` | NCZM Light Escort Tank / **ERF Light Tank Mk.III** / GOS **Compact Combat Vehicle** (tracked, ETC gun). |
| U09 | `main-tank` | **2050 Medium Tank** (MBT) | T2 | `vehicle` / `heavy` | `900–1,120` | `460–620` | `16–24` | `5.5–6.0` | `2.0–2.8` | **NCZM Predator Mk.IV MBT** / **ERF Raider Tank** / GOS **Rail Combat Vehicle** (tracked, no crew) + APS missile intercept. |
| U10 | `artillery` | **2050 Mobile Artillery** | T3 | `vehicle` / `light` | `880–1,050` | `130–190` | `14–20` | `9.5–12.0` | `1.8–2.6` *(splash)* | **NCZM Self-Propelled MRSI Howitzer** / **ERF Mobile Artillery** / GOS **Automatic Gun Truck** (eight wheels). |
| U11 | `aa` | **2050 MLRS & Recon Bike** | T2 | `vehicle` / `light` | `680–840` | `200–270` | `20–28` | `7.0–8.0` | `2.6–3.6` *(air)* | **NCZM Dual-Mode MLRS** / **ERF Recon Bike Mk.III** interceptor / GOS **Microwave Air-Defence Truck** (eight wheels). |
| U12 | `special-1` | **2050 Stealth Tank & Siege Flagships** | T3 | `vehicle` / `heavy` | `1,250–1,550` | `420–640` | `15–28` | `5.5–7.5` | `2.3–3.2` | **NCZM Rail-Assisted Siege Tank** (*Geneva merger legacy*) / **ERF Stealth Tank Mk.IV** / GOS **Particle-Beam Carrier** (eight wheels). |
| U13 | `special-2` | **2050 Purge, Catalyst & HPM Rigs** | T3 | `vehicle` / `light–heavy` | `1,150–1,400` | `270–460` | `18–34` | `4.5–7.0` | `2.4–3.5` | **NCZM Thermobaric Purge & CIWS Bastion** (*swapped from ERF*) / **ERF Sonic-Catalyst Disruption Tank** (`b-special-2`) / GOS **Relay and Battery Truck** (eight wheels). |
| U14 | `air` | **NCZM ORCA Mk.IV & Heavy Quadcopters** | T3 | `air` / `aircraft` | `1,200–1,480` | `160–240` | `44–56` | `5.5–6.5` | `2.5–3.5` | **NCZM ORCA Mk.IV Assault VTOL** / **ERF Goliath Heavy Bombardment Quadcopter** & Whisper VTOL / **GOS Strike Drone Jet** (swept wings, lift fans). |
| U15 | `heavy-tank` | **2050 Mammoth Tank Mk.IV** | T4 | `vehicle` / `heavy` | `1,650–2,050` | `820–1,120` | `12–17` | `6.0–7.0` | `1.7–2.5` | **NCZM Mammoth Tank Mk.IV** twin 150mm rail-assisted cannons + APS + anti-FPV cage / ERF **Twin-Barrel Breakthrough Tank** / GOS **Twin-Rail Heavy Tank** (wide tracks, no crew). |
| U16 | `bomber` | **2050 Orca Strike Bomber & Stratospheric Cruisers** | T4 | `air` / `aircraft` | `1,950–2,350` | `290–420` | `36–48` | `4.5–5.5` *(payload)* | `2.3–3.3` *(splash)* | Heavy quad-ducted **NCZM Orca Strike Bomber** / ERF **Banshee Stealth Strike Wing** / GOS **Solar Wing Bomber**. |

> **Featured 2050 Air Wing — The NCZM ORCA Family (`U14`, `U16`, `U24`):**
> The **Orca** is the signature airborne icon of Command & Conquer and gets a full three-airframe **2050 Orca Air Wing** based at the **Orca VTOL Pad (`B13`)**:
> 1. **`ORCA Mk.IV Assault VTOL` (`U14`):** Direct 2050 descendant of the original Tiberian Dawn Orca — twin tilting high-output ducted turbofans with glowing blue-gold exhaust rings, shark-nose armoured tandem cockpit canopy, chin-mounted 30mm rotary chain gun (`autocannon`), twin ventral Hellfire-2050 / rail-guided anti-tank missile pods (`atgm`), and side countermeasure flares. Hover-strafes armour columns, clears cliffs/water, returns to `B13` to re-arm, and executes emergency auto-landings during piezoelectric Ion Storms.
> 2. **`ORCA Strike Bomber` (`U16`):** Heavy quad-ducted VTOL flying-fortress Orca variant dropping precision thermobaric and bunker-buster salvos on hardened fortifications and Red Hyper-Core ridges.
> 3. **`ORCA Carryall / Chinook Heavy VTOL` (`U24`):** Heavy-lift twin-duct **Orca Carryall** paired with the **Chinook** airframe, transporting up to `8` infantry or underslung-lifting `1` vehicle (including MCV/Harvester) across cliffs, rivers, and coastal bays.

### 3.2 New 2050 Land, Hover, Drone & EW Roles (`U17`–`U20`)

| # | Role ID | Name | Tier | Class / Armour | Cost band | HP band | Speed band | Range | DPS/100cr *(pref.)* | Core Tactical Job |
|---|---|---|---|---|---|---|---|---|---|---|
| U17 | `reclamation-rig` | Reclamation Rig | T2 | `vehicle` / `heavy` | `950–1,200` | `520–680` | `14–20` | `3.5–4.5` | — *(ecology)* | Polymorphic crystal-ecology engineer: reclaims soil (`ERF`), burns firebreaks (`NCZM`), or overcharges seams (`GOS`). Caps `spore-vent`s. |
| U18 | `drone-carrier` | Drone Carrier | T2–T3 | `vehicle` / `light` | `1,050–1,300` | `240–330` | `20–28` | `8.5–10.5` *(leash)* | `2.8–3.8` *(swarm)* | Mobile launch chassis maintaining `3–5` autonomous recon, strike, or point-defence `drone`s (self-rebuilds lost drones on cooldown). |
| U19 | `ew-rig` | EW & Counter-Drone Rig | T2–T3 | `vehicle` / `light` | `900–1,150` | `250–340` | `20–28` | `6.5–8.0` *(aura)* | `2.2–3.0` *(drone)* | Directional microwave C-UAS umbrella (`2×` vs `drone`), radar/stealth detector, guidance spoofing, and hardened Ion Storm drone-relay hub. |
| U20 | `hover-assault` | Hover Assault Craft | T2 | `hover` / `hover` | `780–980` | `300–410` | `30–40` | `5.0–5.5` | `2.3–3.1` | True amphibious hover skirmisher; crosses rivers, coastal surf, and Amber razor-vein corridors with zero slowdown or corrosion. The GOS one is tracked and swims with water jets: same rules, no skirt. |

### 3.3 Additional Classic C&C Unit Lineages Evolved for 2050 (`U21`–`U26`)

Ensures **100% of original Command & Conquer (Tiberian Dawn) units** have a playable 2050 counterpart:

| # | Role ID | Name | Tier | Class / Armour | Cost band | HP band | Speed band | Range | DPS/100cr *(pref.)* | Classic C&C Lineage & 2050 Evolution |
|---|---|---|---|---|---|---|---|---|---|---|
| U21 | `grenadier-chem` | **Airburst Grenadier / Catalyst Purger / Seeder** | T2–T3 | `infantry` / `infantry` | `160–280` | `80–125` | `12–16` | `3.5–4.5` | `4.2–6.0` *(splash)* | **NCZM Airburst Grenadier** / **ERF Catalyst Purger** (neutralises Blueglass) / **GOS Bio-Crystal Seeder / Hazmat Contractor** (`chem-sprayer`: `0` vehicle damage, seeds crystal fields fast on dead organics & slowly on ground). |
| U22 | `commando` | **Commando, Hijacker & Remote Override** | T3–T4 | `infantry` / `infantry` | `950–1,250` | `110–150` | `16–20` | `6.5–7.5` | `5.5–7.5` *(anti-inf)* | **NCZM Heavy Recon Commando** (anti-materiel rifle & C4) / **ERF Vehicle Hijacker & Salvage Commando** / **GOS Neural-Link Remote Override Specialist**. |
| U23 | `ssm-launcher` | **SSM Launcher** | T3 | `vehicle` / `light` | `850–1,050` | `150–210` | `16–22` | `10.5–13.0` | `1.9–2.7` *(splash)* | **ERF SSM Launcher Mk.II ("Honest John" / Catalyst Cruise Launcher)** long-range ballistic napalm/cluster missile carrier / NCZM **Orca-Guided Tactical Missile Carrier** / GOS **Rocket Truck** (eight wheels). |
| U24 | `chinook-carryall` | **Orca Carryall & Chinook Transport** | T2–T3 | `air` / `aircraft` | `1,150–1,400` | `260–340` | `38–48` | — | — | **NCZM Orca Carryall / Chinook Heavy VTOL** (carries 8 infantry or lifts 1 vehicle across cliffs & sea) / **ERF Chinook Assault Transport** / GOS **White Cargo Jet**, which drops vehicles on parachutes. |
| U25 | `airstrike-support` | **A-10II Warthog & C-17 Drop-Jet** | Support | `air` / `aircraft` | *support call* | `300–420` | `58–70` | `pass` | `splash` | Off-map support passes: **NCZM A-10II Thunderbolt / Aurora Strike Jet** (twin-pass plasma-napalm strike called from `B07`) / **ERF C-17 Stealth Cargo Drop-Jet** (`B06` Airstrip vehicle delivery). |
| U26 | `visceroid` | **Visceroid** (wild, neutral) | T2–T3 | `creature` / `heavy` | `550–750` | `340–520` | `14–20` | `1.8–2.5` | `2.6–3.4` *(corrosive)* | Nobody controls them (Q66): wild small/large **Visceroids** spawned from unprotected infantry killed in Amber/Red Cherenkovite zones or by Chem Troopers (two small merge into one large). |

### 3.4 New 2050 Blue-Water Naval Roles (`N01`–`N05`)

| # | Role ID | Name | Tier | Class / Armour | Cost band | HP band | Speed band | Range | DPS/100cr *(pref.)* | Core Tactical Job |
|---|---|---|---|---|---|---|---|---|---|---|
| N01 | `patrol-craft` | **NCZM Missile Gunboat Mk.III** / Patrol Craft | T1–T2 | `naval` / `naval` | `480–620` | `260–350` | `34–46` | `5.5–6.5` | `2.6–3.6` | Direct 2050 evolution of Tiberian Dawn's classic **Gunboat** (twin rapid-fire missile turrets + point-defence autocannon) / ERF USV Sea-Drone Wolfpack / GOS Autonomous Trimaran Drone-Boat. |
| N02 | `amphibious-transport` | Landing Transport | T2 | `naval` / `naval` | `700–850` | `520–680` | `22–30` | `3.5` *(PD)* | — | Carries `6` infantry OR `2` heavy / `3` light vehicles across deep water; beaches cleanly on shore tiles. |
| N03 | `missile-corvette` | Missile Corvette | T2–T3 | `naval` / `naval` | `1,050–1,300` | `580–760` | `24–32` | `7.5–9.0` | `2.4–3.3` | Fleet AA + EW/anti-ship escort; protects transports & littoral push. |
| N04 | `naval-capital` | Capital Cruiser | T4 | `naval` / `naval` | `2,200–2,700` | `1,400–1,900` | `15–21` | `10.5–13.0` | `1.9–2.7` *(siege)* | Long-range offshore bombardment ship / mobile sea-control fortress. |
| N05 | `aircraft-carrier` | Aircraft Carrier | T4 | `naval` / `naval` | `2,600–3,200` | `1,300–1,700` | `15–21` | `4.0` *(PD)* | — | Airfield that sails: carries `4–6` of its side's own aircraft, which start, land, refuel and rearm aboard. Little to defend itself, so it needs escorts. |

### 3.5 2050 Economy, Mining, Oil, Fuel, Railway, Tactical Infantry & ERF Utility Vehicles

The 1950s `GA/B/C-U21..33` drawings are strictly 1947–1956 equipment (steam shovels, wooden carts, drum rafts, timber halts). In 2050 matches, each side fields modernised `*-2050-*` counterparts sized to `SZ01` / `unitCatalog.js` (`1x`–`3x`), reusing the proven `EC11`–`EC22` economy and railway rules, plus expanded specialist infantry across all three factions and **ERF's regular/convertible utility cars, commercial vans and 4×4 pickups** (`EX23`, [soldiers-and-converted-vehicles.md](../gameplay/soldiers-and-converted-vehicles.md)):

| Role ID | Size | Tier | `NCZM` (`factionA`) | `ERF` (`factionB`) | `GOS` (`factionC`, uncrewed) |
|---|---|---|---|---|---|
| `food-harvester` | `1x` | T1 | NBC Sealed Combine Harvester | Hydro-Skim Agri-Harvester | Autonomous Agri-Combine |
| `mine-truck` | `2x` | T1 | Armoured 8×8 Ore Hauler | Articulated Basin Dump Truck | Automated 8-Wheel Ore Hauler |
| `mobile-mine` | `2x` | T1 | NBC Bucket-Wheel Seam Miner *(also mines `Q80` craters)* | Modular Core-Drill Rig *(also mines `Q80` craters)* | Uncrewed Tracked Asteroid/Seam Miner *(mines `Q80` craters)* |
| `oil-rig` | `2x` | T2 | Automated Land Drilling & Helium Rig | Modular Skid Drilling Rig | White Automated Bore Rig |
| `offshore-oil-rig` | `2x` | T3 | Armoured Jack-Up Offshore Rig | Amphibious Hover-Pontoon Rig | Autonomous Catamaran Drilling Rig |
| `tanker-barge` | `2x` | T3 | Armoured Amphibious Crude/Helium Tanker | Amphibious Fuel & Helium Barge | Autonomous Twin-Hull Tanker |
| `supply-truck` | `1x` | T1 | Armoured Field Fuel Bowser | Rapid-Refuel Pick-Up Rig | Mobile Battery & Coolant Truck |
| `train` | `3×1` *(articulated `~1.5×1` engine + carriage, `EC77`)* | T1 | Composite Electro-Diesel & Armoured Railgun Consist | Heavy Diesel-Electric Basin Consist | Autonomous White Mag-Traction Railcar |
| `heavy-infantry` | `1x` | T1 | **Exo-Braced Autocannon Gunner** (`a-2050-heavy-weapons-squad`) | **Breacher & Submachine Raider** (`b-2050-smg-raider`) & **Foot FPV Operator** (`b-2050-fpv-operator`) | **Smart-LMG Security Contractor** (`c-2050-heavy-contractor`) |
| `tactical-infantry` | `1x` | T2 | **Purge Flamethrower Trooper** (`a-2050-flamethrower`), **NBC Trauma Medic** *(pale-blue stripe, zero red cross)* & **Laser-Target Spotter** | **Acoustic/Smoke Mortar Gunner**, **Thermal-Cloak Marksman** & **Heavy C-UAS / MANPADS Gunner** | **Laser-Uplink & Target Designator** & **Portable HPM Rifle Specialist** (`2.0×` vs drones) |
| `chem-sprayer` | `1x` | T3 | *(see `Thermobaric Purge Bastion` & `Purge Flamethrower Trooper`)* | — | **GOS Autonomous Chemical Sprayer** (`c-2050-chem-sprayer`, tracked, `0` vehicle damage; fast crystal bloom on dead organics & slow ground seeding, `Q87`) |
| `road-car` / `panel-van` / `pickup-truck` | `1x` | T1 | — | **Basin Utility Car**, **Coastal Commercial Van** & **4×4 Utility Pickup** *(civilian cover + 8 workshop/engineer Attack Kits, `EX23`)* | — |
| `sabotage-team` | `1x` | T2 | — | — | **GOS Sabotage Team** (`CU01`/`CU02`, plain clothes, switches off buildings for `60 s`) |
| `vitrified-fauna` | `1x` | Neutral | *Wild Red Hyper-Core pack creature (`GN-X01`, `EX12`, `Q66`)* | *Wild hazard* | *Wild hazard* |

---

## 4. Per-faction asymmetric specs (`NCZM`, `ERF`, `GOS`)

Every unit slot manifests distinctly per faction — never recolours:

| Role | `NCZM` (`factionA`, Heavy/NBC) | `ERF` (`factionB`, Stealth/Hover/Swarm) | `GOS` (`factionC`, Uncrewed/Rail/Beam) |
|---|---|---|---|
| **U03 Rifle** | Heavy sealed exo-assist **NCZM Garrison Rifleman** (T1), high HP *(reuses `a-rifle`)* | **ERF Delta Reclamation Rifleman** (T1, ranged rifle, `b-2050-rifle`!) | **GOS Corporate Security Guard** (T1 flechette/pulse carbine, `c-2050-rifle`, zero T1 crystal) |
| **U06 Scout** | **NCZM Hum-vee Mk.IV** 6×6 sensor carrier with light autocannon | **ERF Raider Buggy** + **Wheeled ATGM / Acoustic-Mine UGV** (*"Sand-Hound"*) | **GOS LiDAR Recon Car** (very low six-wheeler without a crew, never panics) |
| **U09 Main Tank** | **NCZM Predator Mk.IV MBT** (crewed composite slab hull + roof APS + anti-FPV cage) | **ERF Raider MBT** (low wedge rapid flanker, burst gun) | **GOS Rail Combat Vehicle** (long low tracked hull without a crew, `Mach 6` tungsten dart, no lightning) |
| **U12 `special-1`** | **NCZM Rail-Assisted Siege Tank** (*Geneva Peace-Merger legacy!*): quad-track bunker breaker + deployable slag blade | **ERF Stealth Tank Mk.IV** (low-signature faceted ambush raider; cloaks out of combat) | **GOS Particle-Beam Carrier**: long eight-wheeled chassis around one straight accelerator tube, punching through ERA & frying electronics |
| **U13 `special-2`** | **NCZM Thermobaric Purge & CIWS Bastion** (*swapped from ERF!*): clears firebreaks + hard-kill 35mm airburst C-UAS | **ERF Sonic-Catalyst Disruption Tank** (*reframed `b-special-2`*): emits Dead-Lattice pulses clearing Blueglass & disrupting `GOS` capacitors | **GOS Relay and Battery Truck**: eight wheels, a folding flat antenna that fries FPV/quadcopter swarms in a wide cone, and batteries that power the vehicles beside it |
| **U14 VTOL / Heavy Quad** | **NCZM ORCA Mk.IV Assault VTOL**: twin tilting ducted fans, 30mm chain gun & anti-armour pods | **ERF Goliath Heavy Bombardment Quadcopter** *(full-size unmanned combat quad!)* + **Whisper VTOL** (`b-air`): drops AT mines & mortar bombs, hovers behind terrain | **GOS Strike Drone Jet**: swept-wing jet without a cockpit, weapons inside the belly; covered fans in its wings let it use the helipad, then it flies on its wings and extends the relay link |
| **U15 Heavy Tank** | **NCZM Mammoth Tank Mk.IV**: crewed quad-track composite titan with twin 150mm rail-assisted cannons, dual AA pods, APS & anti-FPV cage | **ERF Twin-Barrel Breakthrough Tank**: modular missile-carrier tank firing salvos + escorting 2 fiber-optic FPVs | **GOS Twin-Rail Heavy Tank**: the widest tracked hull of the set, no crew, two linear railguns side by side & battery boxes along the back |
| **U16 Bomber / Stratospheric** | **NCZM ORCA Strike Bomber**: heavy quad-ducted VTOL dropping thermobaric & bunker-buster salvos | **ERF Banshee Stealth Strike Wing**: radar-evading precision strike craft | **GOS Solar Wing Bomber**: one very long solar-covered wing with electric propellers that stays 20 km up and drops gliding bombs (takes over from the `c-bomber` airship) |
| **U17 Reclamation Rig** | **Slag-Burner Firebreak UGV**: scorches crystal tiles into sterile firebreaks (`90 s` regrowth lock) | **Dead-Lattice Soil Reclaimer**: catalytically converts Yellow/Amber tiles into fertile green earth | **Crystal Resonance Seeder UGV**: overcharges live seams for `+50%` harvest rate |
| **U18 Drone / UGV Carrier** | **Tracked Breaching & Wingman UGV** *(loyal-wingman mine/FPV absorber — NCZM distrusts uncrewed AI swarms)* | **Fiber-Optic FPV Swarm Van**: launches `5` jam-proof wire-guided loitering strike drones | **Drone Launch Truck**: eight wheels and tilting launch tubes, keeps `4` small winged recon/strike drones in the air |
| **U19 EW / C-UAS Rig** | **35mm Skyranger Hard-Kill C-UAS Truck**: programmable airburst shreds fiber-optic FPVs & heavy quads | **RF Spoofing & Hover Relay Van**: decoy radar blips & Ion Storm drone relays | **Microwave Counter-Drone Truck**: eight wheels, one flat square panel that fries electronics of entire unhardened drone swarms (`2.0×` vs `drone`) |
| **U20 Hover Assault** | Boxy armoured **Amphibious Gun-Barge** with heavy front ramp | Sleek **Hydro-Skimmer Raider** (ERF hover specialty: zero razor-vein penalty) | **Amphibious Assault Vehicle**: boat-shaped tracked hull with water jets and a compact ETC autocannon |
| **U21 Grenadier/Purger** | **NCZM Airburst Grenadier** lobbing programmable cluster grenades (`a-2050-grenadier-chem`) *(paired with **Purge Flamethrower Trooper**, `a-2050-flamethrower`)* | **ERF Dead-Lattice Catalyst Purger** (T2–3, `b-2050-grenadier-chem`, blue-grey acoustic-catalyst mist — neutralises Blueglass, zero green poison) | **GOS Bio-Crystal Seeder / Hazmat Contractor** (`c-2050-grenadier-chem`: `0` vehicle damage; rapidly grows new Cherenkovite fields where organics die & slowly seeds crystal on ground, `Q87`) |
| **U22 Commando / Specialist** | **NCZM Heavy Recon Commando** (anti-materiel rifle & C4 demolition) | **ERF Vehicle Hijacker & Salvage Commando** (*swapped back from GOS — inherits 1950s NALF Salvage Mechanics!*) | **GOS Neural-Link Remote Override Specialist** (tiny elite human cadre redirecting unmanned UGVs) |
| **U23 SSM / MRSI Launcher** | **Autonomous MRSI Rail-Howitzer** (*shoot-and-scoot 4-round burst*) | **ERF Catalyst Cruise-Rocket Truck** | **Rocket Truck** (eight wheels, closed white launcher) |
| **U24 Transport VTOL** | **NCZM ORCA Carryall / Heavy Tilt-Quad** (8 infantry or 1 underslung UGV/tank) | **ERF Heavy Cargo Octocopter / Chinook** | **GOS White Cargo Jet** (high wings, four engines; drops 3 vehicles on parachutes) |
| **U25 Support Air** | **NCZM Close-Support Strike Jet** (twin-pass thermobaric run) | **ERF Stealth Cargo Drop-Jet** (Airstrip delivery) | **Stratospheric Relay Glider** |
| **U26 Visceroid** | *Containment only (wild hazard)* | *Catalyst exposure hazard* | *Wild hazard, never tamed* |
| **N01 Patrol / USV** | **NCZM Missile Gunboat Mk.III** (twin rapid-fire missile turrets + 30mm C-UAS) | **ERF USV Sea-Drone Wolfpack** *(unmanned explosive & torpedo wave-piercers!)* | **GOS Autonomous Trimaran Drone-Boat** with compact HPM dome |
| **N02 Landing Transport** | Reinforced bow-ramp heavy steel landing craft (highest HP) | Fast wide-deck **Air-Cushion Hover Ferry** | Enclosed **Catamaran Drop-Barge** with autonomous gantry cranes |
| **N03 Missile Corvette** | Heavy VLS **35mm Airburst Littoral Frigate** | Fast **Stealth Anti-Ship Corvette** with sea-skimming salvos | **Trimaran HPM-Screen Corvette** with anti-drone microwave dome |
| **N04 Capital Cruiser** | **Railgun Bombardment Cruiser** (longest shore-siege range) | **USV / Drone-Carrier Cruiser** (launches sea-drone & quadcopter waves) | **Orbital-Relay Sea Fortress** (tightens Orbital Asteroid Drop guidance against EW scatter; its own guns charge faster in storms, which blind the asteroid) |
| **N05 Aircraft Carrier** | **Orca Carrier**: broad armoured crewed deck for `6` Orcas | **Converted Drone Carrier**: container ship with a flight deck for `5` heavy quadcopters, cheap and quickly rebuilt | **White Jet Carrier**: smooth white hull without a crew on deck, for `5` Strike Drone Jets (`U14`) |

---

## 5. Complete 2050 Building Envelopes (`B01`–`B24` + Neutral 2050 Structures)

Every building slot has an individual stats/wiring row in `public/assets/data/buildings-2050.json` (`SA/B/C/N-Y*`). Existing `a-*` (17 reused) and `b-*` (18 reused) drawings stay in place; any building with legacy green `#39FF14` crystal (`a/b-refinery`, `a/b-silo`), a new 2050 role (`reclamation-post`, `a-2050-orca-pad`, `a-2050-obelisk`), 2050 grid/rail gear (`substation`, `pylon`, `rail-station`), or belonging to `GOS` (`c-2050-*`, replacing all Voltaic coils/domes/spheres) gets its own `<prefix>-2050-<id>` sprite row while preserving the original drawing untouched.

| # | Role ID | Name | Tier | Footprint | Cost band | HP band | Power (`+` / `-`) | Core 2050 Role & Sprite Reuse |
|---|---|---|---|---|---|---|---|---|
| B01 | `hq` | **Construction Yard** (Headquarters) | T1 | `5×5` (`Q56`) | `2,500` | `1,200–1,600` | `+15` | Build hub; unpacks from `U01` MCV. Reuses `a-hq`, `b-hq`; draws `c-2050-hq`. |
| B02 | `power` | Power Plant | T1 | `2×2` | `320–380` | `420–560` | `+110` *(GOS: `+170`)* | Base power supply. Reuses `a-power`, `b-power`; draws `c-2050-power`. |
| B03 | `power-adv` | Advanced Power Plant | T2 | `2×3` | `700–850` | `600–780` | `+240` *(GOS: `+360`)* | Mid/late power scaling; GOS surges in Ion Storms. Reuses `a-power-adv`, `b-power-adv`; draws `c-2050-power-adv`. |
| B04 | `refinery` | **Cherenkovite (Blueglass) Refinery** | T1 | `4×4` (`Q56`) | `1,850–2,150` | `900–1,150` | `-40` | Refinery & ore drop-off (metals at T1, Cherenkovite at T2). Draws blue-crystal `a/b/c-2050-refinery`. |
| B05 | `barracks` | **Barracks** | T1 | `2×2` | `320–420` | `480–640` | `-20` | Produces `U03`–`U05`, `U21`–`U22` (plus GOS `sabotage-team`). Reuses `a-barracks`, `b-barracks`; draws `c-2050-barracks`. |
| B06 | `factory` | **NCZM Weapons Factory / ERF Airstrip / GOS Vehicle Factory** | T1 | `5×5` (`Q56`) | `1,900–2,200` | `950–1,250` | `-35` | Produces ground/hover vehicles; ERF drops via `U25` C-17. Reuses `a-factory`, `b-factory`; draws `c-2050-factory`. |
| B07 | `radar` | **Communications Center** (Radar & A-10 Uplink) | T2 | `2×2` | `950–1,150` | `600–760` | `-45` | Minimap, stealth detection, **A-10II strike uplink**, **hardened Ion Storm drone relay**. Reuses `a-radar`, `b-radar`; draws `c-2050-radar`. |
| B08 | `repair` | **Repair Facility** (Repair Bay) | T2 | `5×5` (`Q56`) | `1,150–1,350` | `800–1,000` | `-35` | Repairs vehicles & hovercraft (`Q46`); ERF recycles salvaged/hijacked hulls. Reuses `a-repair`, `b-repair`; draws `c-2050-repair`. |
| B09 | `tech` | **Tech Center** (Research Lab / **Bio-Acoustic Reclamation Lab** / **LINAC Accelerator Hall**) | T3 | `2×2` | `1,500–1,800` | `600–800` | `-110` | Unlocks T3/T4 units, capital ships & superweapon. Reuses `a-tech`, `b-tech` (assay vat from Panel 1.2); draws `c-2050-tech`. |
| B10 | `turret` | **NCZM Guard Tower / ERF Gun Turret / GOS Compact ETC Turret** | T1–T2 | `1×1` | `580–780` | `420–560` | `-20` *(GOS: `-50`)* | Perimeter defence (offline in brownout). Reuses `a-turret`, `b-turret`; draws `c-2050-turret`. |
| B11 | `aa-site` | **NCZM Advanced Guard Tower / ERF SAM Site / GOS HPM & SAM Battery** | T2 | `1×1` | `720–880` | `360–490` | `-25` *(GOS: `-45`)* | Ground/air missiles (`AGT`) or dedicated pop-up AA/C-UAS (`SAM Site`). Reuses `a-aa-site`, `b-aa-site`; draws `c-2050-aa-site`. |
| B12 | `wall` | **Sandbag / Chain-Link / Composite Barrier Wall** *(+ `NCZM` `concrete-wall`)* | T1 | `1×1` | `55–85` | `240–380` | `0` | Blocks movement AND **halts Tier 1 crystal creep**. Reuses `a-wall`, `a-concrete-wall`, `b-wall`; draws `c-2050-wall`. |
| B13 | `airfield` | **Orca VTOL Pad / Helipad / Automated Drone-Jet Deck** | T3 | `3×2` | `1,850–2,250` | `800–1,000` | `-35` | Produces, re-arms & **shelters** VTOLs/aircraft during storms. Reuses `b-airfield`; draws `a-2050-orca-pad`, `c-2050-airfield`. |
| B14 | `superweapon` | **Thermobaric Barrage Bunker / Missile Bunker / Orbital Asteroid Uplink** | T4 | `3×3` | `4,800–5,800` | `1,250–1,650` | `-160` *(GOS: `-240`)* | **NCZM** *Thermobaric Quarantine Barrage*, **ERF** *Catalytic Dead-Lattice Pulse*, **GOS Orbital Asteroid Drop** (`Q14`, `Q80`, `5 min` cooldown; the asteroid needs a clear sky and an aiming beacon near the target). Reuses `a-superweapon`, `b-superweapon`; draws `c-2050-superweapon` (`SY18`). |
| B15 | `shipyard` | Naval Shipyard | T1–T2 | `6×4` *(coastal, 4 facings)* | `1,600–1,950` | `1,050–1,350` | `-40` | Half-shore/half-water placement; produces & repairs `N01`–`N05`. Reuses `a-naval-yard`, `b-naval-yard`; draws `c-2050-naval-yard`. |
| B16 | `reclamation-post` | **Thermal Purge Post / Sonic Inhibitor / Storm-Harvest Post** | T2 | `2×2` | `850–1,050` | `560–720` | `-35` | Local aura: pushes back Yellow creep (`ERF`/`NCZM`) or harvests storm power (`GOS`). Draws `a/b/c-2050-reclamation-post`. |
| B17 | `silo` | **Cherenkovite (Blueglass) Silo** | T1 | `2×2` | `150–200` | `260–360` | `0` | Extra commodity storage; spills value if destroyed/captured. Draws blue-crystal `a/b/c-2050-silo`. |
| B18 | `obelisk` | **Vulcan-Rail Bastion / Obelisk of Light Mk.III / LINAC Particle Bastion** | T3–T4 | `2×2` | `1,500–1,900` | `700–900` | `-100` *(GOS: `-140`)* | High-power charging defence tower. Reuses `b-obelisk`; draws `a-2050-obelisk`, `c-2050-obelisk`. |
| B19 | `farm` | **2050 Farmstead / Agro-Compound** | T1 | `3×3` | `450–600` | `480–620` | `0` | Food supply (`EC14`). Reuses `a-farm`, `b-farm`; draws `c-2050-farm`. |
| B20 | `petrochem` | **Petrochemical & Polymer Plant** | T3 | `3×3` | `1,100–1,350` | `720–900` | `-45` | Cracks diesel into `plastics` & oil-rig techs (`Q69`). Reuses `a-petrochem`, `b-petrochem`; draws `c-2050-petrochem`. |
| B21 | `pier` | **Coastal Loading Pier** | T1 | `2×6` *(coastal, 4 facings)* | `420–560` | `500–650` | `0` | Loads/unloads vehicles onto `N02` transports & tankers (`NV03`). Reuses `a-pier`, `b-pier`; draws `c-2050-pier`. |
| B22 | `substation` | **2050 Power Substation** | T2 | `2×2` | `320–420` | `380–500` | `0` | Extends `EC21` power-grid range `60` tiles (`a/b/c-2050-substation`). |
| B23 | `pylon` | **2050 High-Voltage Pylon** | T2 | `1×1` | `45–65` | `140–200` | `0` | Carries overhead `EC21` power wires (`a/b/c-2050-pylon`). |
| B24 | `rail-station` | **2050 Intermodal Rail Terminal** | T1 | `3×2` | `480–620` | `560–720` | `0` | Loads/unloads `train` consists (`EC22`, `a/b/c-2050-rail-station`). |

**Neutral & World 2050 Structures (`GN-Y01`, `GN-Y02`, `SN-Y01`, `CU03`, `CU05`):**
- `desalination-plant` (`3×2`, `CU03`): coastal water-to-food plant captured by engineers, switchable via `CU01` and linked to `EX18` crystal-dependent towns.
- `orbital-uplink-rig` (*Helios-4*, `EX12`/`CU05`): capturable deep-water mega-platform holding the `1956-B` vault.
- Capturable 2050 tech buildings (`GN-Y01`): **Field Trauma Clinic** (no red cross), **Bio-Reclamation Assay Lab**, and **Automated Shale/Helium Derrick**.
- World 2050 set-pieces (`GN-Y02`): Clean-Zone & Bypass-Rigged Towns, Five 2050 Junctions, Supercapacitor/Fuel Depot, and Composite Rail Bridge / Tunnel Portals.

### 5.1 What the three campaigns add (queue rows `CU01`–`CU05`, after the First War campaigns)

On top of the 31 shared roles and 18 buildings. Markus picked *"Yes, after the First War campaigns"* for building the 2050 campaigns (27 Dec 2026), so nobody starts these rows before that.

| What | Whose | Where it appears | What it does | Scene |
|---|---|---|---|---|
| **Sabotage Team** (`sabotage-team`) | `GOS` only, T2 | Normal matches and missions | Two unarmed people in work clothes, unseen until somebody is close. Switches a building off for `60 s` without damage. | 2.1 |
| **Bypass rig** | Engineers of `NCZM` and `ERF` | Normal matches and missions | A car battery, a circuit board and tape. The building ignores a switch-off but works `10%` slower. | 2.5 |
| **Desalination plant** | Neutral, captured by engineers | Coast maps and missions | Turns sea water into field water: a small steady amount of food. | 2.5 |
| **Hired guard without a badge** | `GOS` | Missions only | The Corporate Security Guard in a plain grey jacket, same stats. | 2.1 |
| **Aiming beacon** | `GOS` | Normal matches and missions | Comes down by parachute and must stand powered near the target until the asteroid lands (limit 4 of the story). Destroying it stops the call. | 4.2, 4.3 |
| **Evacuation bus**, **refugee boat**, families, dockworkers, farmers | Nobody | Missions only | Unarmed. No unit fires at the boat without an order. | 2.2, 2.5, 3.3 |

---

## 6. Autonomy, Learning & Veterancy Integration (`V2`, `V3`, `Q27`)

- **Autonomous Drone Behaviour (`U18`):** Players issue *goal-level orders* to the Drone Carrier (Escort, Recon Sweep, Harass Harvesters, Screen Air). Individual drones run lightweight steering/target selection via the existing ECS/AI stack — avoiding manual click-tax on micro-units.
- **Veterancy (`Q27`) on New 2050 Roles:**
  - `U17 reclamation-rig`: gains XP from clearing Amber/Red tiles and capping spore-vents -> Rank 5 clears `+30%` faster and grants `+25%` bonus credit salvage.
  - `U18 drone-carrier`: gains XP from kills scored by its drones -> Rank 5 spawns `+1` bonus drone cap and `-20%` rebuild cooldown.
  - `U19 ew-rig`: gains XP from disabling drones/missiles -> Rank 5 expands EW & Ion Storm relay aura by `+2` tiles.
  - `N01`–`N05` naval craft: standard damage/reload/HP/self-repair curve across Ranks 1–5.
- **ML / Live Adaptation (`Q28`–`Q29`):** Veteran units visibly glow with subtle rank pips (`Q29`) and adapt engagement distance automatically (e.g., experienced hover raiders automatically disengage out of `U19` microwave range or `razor-vein` edges when low HP).

---

## 7. 2050 Multi-Domain Counter Chart

```text
NBC Infantry (rifle/ATGM)       --> beats --> Light scouts, unescorted heavies/hover, undefended rigs
Heavy Composite Armour / Crush  --> beats --> Infantry, light vehicles, razor-vein corridors, fauna
Drone Swarms (U18)              --> beats --> Artillery, exposed harvesters, slow unescorted capital hulls
EW & C-UAS Rig (U19)            --> beats --> Drone swarms, stealth raiders, unhardened smart missiles
Hover Assault (U20)             --> beats --> River flanks, Amber razor-vein chokepoints, coastal rigs
VTOL Air / Orca Wing & Bombers (U14/U16) --> beats --> Slow pushes, isolated walls (grounded in Ion Storms!)
AA / Missile Corvettes (U11/N03)--> beats --> VTOL aircraft, bombers, drone waves
Reclamation Rigs (U17)          --> beats --> Crystal creep, razor-veins, spore-vents (must be escorted!)
Naval Capital Cruisers (N04)    --> beats --> Coastal fortifications, shipyards, shore staging areas
Anti-Ship Corvettes / Hydrofoils--> beats --> Capital cruisers, unescorted N02 landing transports
Engineers (U05 via APC/N02)     --> beats --> Unprotected tech hubs, shipyards, offshore uplink beacons
```

---

## 8. Balance & Verification Targets (`QA03` gate when implemented)

1. Every faction pair stays within **`45%–55%`** win rate in equal-cost skirmish simulations across **land-only**, **coastal/naval**, and **Hostile Xeno-Ecosystem** map pools.
2. `U18 drone-carrier` never invalidates ground AA or `U19 ew-rig`: an equal-cost `U19` cleanly shuts down a pure drone swarm.
3. On coastal maps, `N04 naval-capital` outranges land turrets slightly but loses decisively to combined `N01`/`N03` counter-fleets or `U14`/`U16` air strikes in clear weather.
4. No Ion Storm completely stalemates a match: all three factions remain fully playable on ground/hover/naval domains while air power waits out the `45–60 s` storm window.
