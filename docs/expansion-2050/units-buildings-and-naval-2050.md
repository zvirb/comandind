# 2050 Unit, Naval & Building Roster (`DS20` Extension)

**Status: Expansion specification (draft).** Extends the 1950s Command & Conquer (Tiberian Dawn) roster and role framework (`DS20`, `docs/design-system/unit-roles-balance.md`) into a **complete standalone 2050 era ruleset** with **30 unit roles** (16 evolved core roles + 4 new 2050 land/hover/drone roles + 6 additional classic C&C unit lineages + 4 blue-water naval roles anchored by the **Missile Gunboat**) and **18 buildings** per faction.

- **Faction lineage:** The factions follow from the base game (`UNCC` → `NCZM`, `NALF` → `ERF`, `GEC` → `GOS`). GDI, Nod, The Forgotten and mutants are out (Markus, 26 Dec 2026). Every original Tiberian Dawn unit — especially the **Orca** Air Wing — has an explicit 2050 evolution.
- **Already drawn:** the 48 unit drawings in the repository (`a-*`, `b-*`, `c-*`, 16 per faction) are the start of this 2050 set and stay as they are (Markus, 27 Dec 2026). The 1950s base game has its own list: [`units-1950.md`](../gameplay/units-1950.md). So do the 60 building drawings (20 per faction); the 1950s ones are in [`buildings-1950.md`](../gameplay/buildings-1950.md).
- **No walking machines (`Q54`):** Infantry and creatures walk; vehicles never have legs. All `GOS` (`factionC`) heavy ground units run on narrow raised composite track pods or hover skirts, never walker legs.
- **Tech tree (`Q17`):** Four tiers (`T1`–`T4`), preserving `DS20` build-time (`~1.0 s / 80 cr`), power brownout (`Q16`), soft upkeep cap (`Q18`), and 5-rank veterancy (`Q27`).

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
| `naval` | Blue-Water Vessel | **NCZM Missile Gunboat**, Landing Transport, Corvette, Capital Ship (`N01`–`N04`) | No | Ocean/deep-river navigation layer; immune to land storms/veins. |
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
| **Rail-Assisted Siege / Heavy** (`rail-siege`) | Ground + Naval | `0.65` | `1.10` | **`1.40`** | `1.05` | — | — | `1.20` | **`1.30`** | Tier 4 breakthroughs & coastal counter-battery |
| **Thermobaric / Splash** (`thermobaric`) | Ground *(splash)* | **`1.50`** | `1.05` | `0.75` | `1.05` | `0.80` | — | `0.60` | **`1.35`** | Anti-garrison, firebreaks & clearing razor-veins |
| **Microwave / C-UAS EW** (`c-uas-microwave`) | Drone + Light/Air *(debuff)* | `0.25` | `0.70` | `0.35` | `0.75` | **`2.00`** | `0.90` | `0.30` | `0.40` | Instant drone-swarm killer & sensor disruption |
| **Loitering Munition** (`loitering-drone`) | Ground + Hover + Naval | `0.90` | **`1.25`** | `1.15` | **`1.25`** | `0.50` | — | `1.00` | `0.95` | Autonomous flankers & over-cover ambush |
| **Sonic-Catalyst Beam** (`sonic-catalyst`) | Ground + Crystal | `0.50` | `0.90` | `0.85` | `0.85` | `0.70` | — | `0.50` | `1.15` | Kills Blueglass tiles; bonus stun vs GOS systems |
| **Cherenkovite Beam** (`cherenkovite-beam`) | Ground + Naval *(select Air)* | `1.05` | `1.10` | **`1.45`** | `1.00` | `0.80` | `0.75` | `1.15` | `1.05` | GOS directed-energy armour shredder |
| **AA Missile / Flak** (`aa-missile`) | Air + Drone | — | — | — | — | **`1.35`** | **`1.40`** | — | — | Dedicated airspace denial |
| **Naval Deck Gun** (`naval-gun`) | Ground + Naval | `0.95` | `1.10` | `1.10` | `1.15` | — | — | `1.15` | `1.20` | Shore bombardment & surface combat |
| **Anti-Ship Missile / Torpedo** (`anti-ship-missile`) | Naval *(sub-surface/sea)* | — | — | — | `0.90` | — | — | **`1.45`** | `1.05` | Fleet killers & amphibious escort breaking |

---

## 3. Complete 30-unit role envelopes (`U01`–`U26` + `N01`–`N04`)

### 3.1 Evolved Core Roles (`U01`–`U16`)

| # | Role ID | Name | Tier | Class / Armour | Cost band | HP band | Speed band | Range | DPS/100cr *(pref.)* | Core 2050 Evolution |
|---|---|---|---|---|---|---|---|---|---|---|
| U01 | `builder` | **2050 MCV** (Builder Vehicle) | T1 | `vehicle` / `heavy` | `1,400–1,700` | `600–800` | `16–22` | — | — | NCZM Mk.IV Modular MCV / ERF Stealth Crawler MCV / GOS Coil Foundry Crawler. |
| U02 | `harvester` | **2050 Cherenkovite Harvester** | T1 | `vehicle` / `heavy` | `1,000–1,250` | `680–900` | `16–24` | — | — | NCZM Armoured Vacuum Harvester / ERF Skimmer Harvester / GOS Magnetic Siphon Harvester; resists Yellow/Amber corrosion. |
| U03 | `rifle` | **2050 Minigunner** (Rifle Infantry) | T1 | `infantry` / `infantry` | `90–130` | `80–115` | `13–17` | `4.0–4.5` | `5.0–7.2` | NCZM Exo-Sealed Minigunner / ERF Militia Rifleman / GOS Shock Trooper. |
| U04 | `rocket` | **2050 Rocket Soldier** | T1 | `infantry` / `infantry` | `240–300` | `70–95` | `12–15` | `5.0–6.0` | `4.0–5.5` | NCZM Smart-ATGM & MANPADS Trooper / ERF Bazooka Raider / GOS Arc-Lance Trooper. |
| U05 | `engineer` | **2050 Combat Engineer** | T1 | `infantry` / `infantry` | `350–450` | `60–80` | `12–16` | `1.2` | — | NCZM NBC Engineer / ERF Saboteur Engineer / GOS Engineer (captures structures `Q47`, repairs hulls, strips wrecks). |
| U06 | `scout` | **2050 Hum-vee / Buggy / Recon Skiff** | T1 | `vehicle` / `light` | `320–420` | `140–200` | `36–48` | `4.5–5.0` | `2.8–3.8` | NCZM **Hum-vee Mk.IV** 6×6 sensor recon / **ERF Raider Buggy** / GOS Tracked LIDAR Skiff; spots cloaked units & fauna. |
| U07 | `apc` | **2050 APC** (Armoured Transport) | T2 | `vehicle` / `light` | `550–680` | `290–380` | `26–36` | `4.0–4.5` | `1.3–1.9` | **NCZM Amphibious Tracked APC** / **ERF Assault APC** / **GOS Domed Troop Carrier**; carries 6 infantry with firing ports & APS smoke. |
| U08 | `light-tank` | **2050 Light Tank** | T2 | `vehicle` / `light` | `580–700` | `280–380` | `24–32` | `5.0–5.5` | `2.4–3.2` | NCZM Light Escort Tank / **ERF Light Tank Mk.III** / GOS Arc Tank. |
| U09 | `main-tank` | **2050 Medium Tank** (MBT) | T2 | `vehicle` / `heavy` | `900–1,120` | `460–620` | `16–24` | `5.5–6.0` | `2.0–2.8` | **NCZM Medium Tank (X-66 Predator lineage)** / **ERF Raider Tank** / GOS Cherenkovite Coil Tank (tracked) + APS missile intercept. |
| U10 | `artillery` | **2050 Mobile Artillery** | T3 | `vehicle` / `light` | `880–1,050` | `130–190` | `14–20` | `9.5–12.0` | `1.8–2.6` *(splash)* | **NCZM Self-Propelled Siege Howitzer** / **ERF Mobile Artillery** / GOS Arc-Lobber Artillery. |
| U11 | `aa` | **2050 MLRS & Recon Bike** | T2 | `vehicle` / `light` | `680–840` | `200–270` | `20–28` | `7.0–8.0` | `2.6–3.6` *(air)* | **NCZM MLRS (Mobile Rocket Launch System)** / **ERF Recon Bike Mk.III** twin-missile interceptor / GOS Sky-Coil Flak Track. |
| U12 | `special-1` | **2050 Stealth Tank & Siege Flagships** | T3 | `vehicle` / `heavy` | `1,250–1,550` | `420–640` | `15–28` | `5.5–7.5` | `2.3–3.2` | **NCZM Juggernaut / Thermobaric Rail Tank** / **ERF Stealth Tank (Ezekiel's Wheel Mk.IV)** / GOS Quad-Coil Heavy Tank (tracked). |
| U13 | `special-2` | **2050 Flame Tank & Tactical Rigs** | T3 | `vehicle` / `light–heavy` | `1,150–1,400` | `270–460` | `18–34` | `4.5–7.0` | `2.4–3.5` | **NCZM Mobile Rig (Deployable Repair/Bastion)** / **ERF Flame Tank ("Devil's Tongue" / Twin-Plasma Projektor)** / GOS Beam Projector Track. |
| U14 | `air` | **NCZM ORCA Mk.IV Assault VTOL** / Faction VTOLs | T3 | `air` / `aircraft` | `1,200–1,480` | `160–240` | `44–56` | `5.5–6.5` | `2.5–3.5` | Flagship evolution of the original Tiberian Dawn **Orca** (plus ERF **Apache / Venom** & GOS **Storm-Ring Gyro**); re-arms at `B13` **Orca VTOL Pad**. |
| U15 | `heavy-tank` | **2050 Mammoth Tank Mk.IV** | T4 | `vehicle` / `heavy` | `1,650–2,050` | `820–1,120` | `12–17` | `6.0–7.0` | `1.7–2.5` | **NCZM Mammoth Tank Mk.IV (X-666)** twin 150mm cannons + dual **Mammoth Tusk** missiles + 50% self-repair / ERF **Devil's Fist** / GOS **Behemoth Dual-Lance Dreadnought** (tracked). |
| U16 | `bomber` | **2050 Orca Strike Bomber** / Heavy Bombers | T4 | `air` / `aircraft` | `1,950–2,350` | `290–420` | `36–48` | `4.5–5.5` *(payload)* | `2.3–3.3` *(splash)* | Heavy quad-ducted **NCZM Orca Strike Bomber** / ERF **Banshee Stealth Flying-Wing** / GOS **Dirigible Ion-Bombardment Cruiser**. |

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
| U20 | `hover-assault` | Hover Assault Craft | T2 | `hover` / `hover` | `780–980` | `300–410` | `30–40` | `5.0–5.5` | `2.3–3.1` | True amphibious hover skirmisher; crosses rivers, coastal surf, and Amber razor-vein corridors with zero slowdown or corrosion. |

### 3.3 Additional Classic C&C Unit Lineages Evolved for 2050 (`U21`–`U26`)

Ensures **100% of original Command & Conquer (Tiberian Dawn) units** have a playable 2050 counterpart:

| # | Role ID | Name | Tier | Class / Armour | Cost band | HP band | Speed band | Range | DPS/100cr *(pref.)* | Classic C&C Lineage & 2050 Evolution |
|---|---|---|---|---|---|---|---|---|---|---|
| U21 | `grenadier-chem` | **Grenadier / Flamethrower & Chem Warrior** | T1–T2 | `infantry` / `infantry` | `160–280` | `80–125` | `12–16` | `3.5–4.5` | `4.2–6.0` *(splash)* | **NCZM Sonic/EMP Grenadier** (explosive disc/cluster grenades; explodes on death) / **ERF Flamethrower & Chem-Warrior** (pressurised Blueglass toxin/plasma flame) / **GOS Shard Thrower**. |
| U22 | `commando` | **Commando & Hijacker** | T3–T4 | `infantry` / `infantry` | `950–1,250` | `110–150` | `16–20` | `6.5–7.5` | `5.5–7.5` *(anti-inf)* | **NCZM Ghost Stalker / Commando** (rail-sniper & C4 building demolition) / **ERF Cyborg Commando** / **GOS Hijacker** (steals enemy vehicles) and **Arc Sniper** (human, longest range). |
| U23 | `ssm-launcher` | **SSM Launcher** | T3 | `vehicle` / `light` | `850–1,050` | `150–210` | `16–22` | `10.5–13.0` | `1.9–2.7` *(splash)* | **ERF SSM Launcher Mk.II ("Honest John" / Catalyst Cruise Launcher)** long-range ballistic napalm/cluster missile carrier / NCZM **Orca-Guided Tactical Missile Carrier** / GOS **Resonance Mortar Carrier**. |
| U24 | `chinook-carryall` | **Orca Carryall & Chinook Transport** | T2–T3 | `air` / `aircraft` | `1,150–1,400` | `260–340` | `38–48` | — | — | **NCZM Orca Carryall / Chinook Heavy VTOL** (carries 8 infantry or lifts 1 vehicle across cliffs & sea) / **ERF Chinook Assault Transport** / GOS **Drop-Cradle VTOL**. |
| U25 | `airstrike-support` | **A-10II Warthog & C-17 Drop-Jet** | Support | `air` / `aircraft` | *support call* | `300–420` | `58–70` | `pass` | `splash` | Off-map support passes: **NCZM A-10II Thunderbolt / Aurora Strike Jet** (twin-pass plasma-napalm strike called from `B07`) / **ERF C-17 Stealth Cargo Drop-Jet** (`B06` Airstrip vehicle delivery). |
| U26 | `visceroid` | **Visceroid** (wild, neutral) | T2–T3 | `creature` / `heavy` | `550–750` | `340–520` | `14–20` | `1.8–2.5` | `2.6–3.4` *(corrosive)* | Nobody controls them (Q66): wild small/large **Visceroids** spawned from unprotected infantry killed in Amber/Red Cherenkovite zones or by Chem Troopers (two small merge into one large). |

### 3.4 New 2050 Blue-Water Naval Roles (`N01`–`N04`)

| # | Role ID | Name | Tier | Class / Armour | Cost band | HP band | Speed band | Range | DPS/100cr *(pref.)* | Core Tactical Job |
|---|---|---|---|---|---|---|---|---|---|---|
| N01 | `patrol-craft` | **NCZM Missile Gunboat Mk.III** / Patrol Craft | T1–T2 | `naval` / `naval` | `480–620` | `260–350` | `34–46` | `5.5–6.5` | `2.6–3.6` | Direct 2050 evolution of Tiberian Dawn's classic **Gunboat** (twin rapid-fire missile turrets + point-defence autocannon) / ERF Hydrofoil Raider / GOS Autonomous Arc-Boat. |
| N02 | `amphibious-transport` | Landing Transport | T2 | `naval` / `naval` | `700–850` | `520–680` | `22–30` | `3.5` *(PD)* | — | Carries `6` infantry OR `2` heavy / `3` light vehicles across deep water; beaches cleanly on shore tiles. |
| N03 | `missile-corvette` | Missile Corvette | T2–T3 | `naval` / `naval` | `1,050–1,300` | `580–760` | `24–32` | `7.5–9.0` | `2.4–3.3` | Fleet AA + EW/anti-ship escort; protects transports & littoral push. |
| N04 | `naval-capital` | Capital Cruiser | T4 | `naval` / `naval` | `2,200–2,700` | `1,400–1,900` | `15–21` | `10.5–13.0` | `1.9–2.7` *(siege)* | Long-range offshore bombardment ship / mobile sea-control fortress. |

---

## 4. Per-faction asymmetric specs (`NCZM`, `ERF`, `GOS`)

Every unit slot manifests distinctly per faction — never recolours:

| Role | `NCZM` (`factionA`, Heavy/NBC) | `ERF` (`factionB`, Stealth/Hover/Swarm) | `GOS` (`factionC`, Tracked Crystal/Beam) |
|---|---|---|---|
| **U03 Rifle** | Heavy sealed exo-assist **NCZM Minigunner**, high HP | Agile desert-sealed **ERF Rifleman / Militia** with optical-camo cloak when still | **GOS Shock Trooper** with porcelain-insulated beam carbine |
| **U06 Scout** | **NCZM Hum-vee Mk.IV** 6×6 sensor carrier with light autocannon | **ERF Raider Buggy** with thermal shroud & beacon jammer | Tracked **LIDAR Recon Skiff** on narrow raised pods |
| **U09 Main Tank** | **NCZM Medium Tank (X-66 Predator)** broad dual-track MBT, ERA + APS | **ERF Raider Tank** low wedge-turret rapid flanker, burst-fire gun | Tracked **Cherenkovite Coil Tank** (no legs, `Q54`) with lance cannon |
| **U12 `special-1`** | **NCZM Juggernaut / Thermobaric Rail Tank:** quad-track bunker breaker with deployable slag blade | **ERF Stealth Tank (Ezekiel's Wheel Mk.IV):** low-signature faceted skimmer that cloaks out of combat | **Quad-Coil Heavy Tank:** towering tracked laboratory tank firing chaining arc-beams (no legs, `Q54`) |
| **U13 `special-2`** | **NCZM Mobile Rig (Bastion Repair):** thick armoured hull repairing nearby vehicles + dual CIWS dome | **ERF Flame Tank ("Devil's Tongue" / Plasma Projektor):** heavy assault hull clearing infantry, razor-veins & structures | **Beam Projector Track:** raised tracked chassis mounting a gimballed long-range Cherenkovite thermal-lance |
| **U14 VTOL Air** | **NCZM ORCA Mk.IV Assault VTOL:** iconic twin tilting ducted turbofans, shark-nose canopy, chin 30mm chain gun & twin Hellfire-2050 missile pods | **ERF Apache / Venom Stealth VTOL Gunship:** whisper-shrouded fans, nose cannon & laser-guided rockets | **Storm-Ring Gyro Gunship:** ringed ducted-fan discharge craft carrying suspended beam pods |
| **U15 Heavy Tank** | **NCZM Mammoth Tank Mk.IV (X-666):** quad-track composite titan with twin 150mm rail-assisted cannons, dual **Mammoth Tusk** AA/ground missile pods & 50% self-repair | **ERF Devil's Fist / Avatar Heavy Tank:** modular missile-carrier tank firing salvos + launching 2 escort drones | **Behemoth Dual-Lance Dreadnought:** heavy wide-tracked hull (no legs, `Q54`) pairing dual crystal lances with capacitor shielding |
| **U16 Bomber** | **NCZM ORCA Strike Bomber:** quad-ducted heavy VTOL flying-fortress dropping thermobaric & bunker-buster salvos | **ERF Banshee Stealth Flying-Wing Bomber:** radar-evading precision strike craft | **Dirigible Ion-Bombardment Cruiser:** armoured rigid airship dropping catalyst payloads |
| **U17 Reclamation Rig** | **Slag-Burner Rig:** scorches crystal tiles into sterile firebreaks (`90 s` regrowth lock), yields salvage credits | **Dead-Lattice Reclaimer:** catalytically converts Yellow/Amber tiles into fertile green earth + high credit yield | **Resonance Seeder Rig:** overcharges live crystal seams for `+50%` harvest rate & local power bonus |
| **U18 Drone Carrier** | Launches `3` tough **armoured point-defence/mortar drones** | Launches `5` fast **autonomous loitering-munition strike drones** | Launches `4` long-range **beam-painter / micro-arc recon drones** |
| **U19 EW Rig** | Heavy tracked **CIWS/EMP Bastion Truck** protecting advancing tank columns | Mobile **Spoofing/Relay Hover Van** projecting decoy radar blips & storm drone links | **Planar Microwave Tracked Rig** frying drone swarms at long range & disabling smart guidance (no legs, `Q54`) |
| **U20 Hover Assault** | Boxy armoured **Amphibious Gun-Barge** with heavy front ramp & twin autocannons | Sleek **Hydro-Skimmer Raider** with ATGM pod & smoke/thermal screen | **Trimaran Hover Pod** pairing high mobility with a short-range beam turret |
| **U21 Grenadier/Chem** | **NCZM Sonic/EMP Grenadier** lobbing volatile disc/cluster grenades | **ERF Flamethrower & Chem-Warrior** spraying toxin/plasma flame | **GOS Shard Thrower** lobbing explosive Cherenkovite crystals |
| **U22 Commando** | **NCZM Ghost Stalker / Commando** (rail-sniper & C4 demolition) | **ERF Cyborg Commando** | **GOS Hijacker** and **Arc Sniper** |
| **U23 SSM Launcher** | **Orca-Guided Tactical Missile Carrier** | **ERF SSM Launcher Mk.II ("Honest John")** napalm/catalyst cruise carrier | **Resonance Mortar Carrier** |
| **U24 Transport VTOL** | **NCZM ORCA Carryall / Chinook Heavy VTOL** (8 infantry or 1 underslung vehicle) | **ERF Chinook Assault Transport** | **GOS Drop-Cradle VTOL** |
| **U25 Support Air** | **NCZM A-10II Thunderbolt / Aurora Strike Jet** (twin-pass napalm run) | **ERF C-17 Stealth Cargo Drop-Jet** (Airstrip vehicle delivery) | **Storm-Pulse Relay Glider** |
| **U26 Visceroid** | *Containment only (wild hazard)* | *Catalyst exposure hazard* | *Wild hazard, never tamed* |
| **N01 Patrol Craft** | **NCZM Missile Gunboat Mk.III** (classic Tiberian Dawn Gunboat evolution) | High-speed **Hydrofoil Raider** with twin burst pods | Sleek **Autonomous Drone-Boat** firing micro-arc darts |
| **N02 Landing Transport** | Reinforced bow-ramp heavy steel landing craft (highest HP) | Fast wide-deck **Air-Cushion Hover Ferry** (launches slightly inland) | Enclosed **Catamaran Drop-Barge** with magnetic cranes |
| **N03 Missile Corvette** | Heavy VLS **Flak/AA Littoral Frigate** | Fast **Stealth Anti-Ship Corvette** with sea-skimming salvos | **Trimaran Beam-Screen Corvette** with anti-drone microwave dome |
| **N04 Capital Cruiser** | **Railgun Bombardment Cruiser** (longest shore-siege range) | **Swarm-Carrier Cruiser** (launches maritime drone waves + cruise missiles) | **Orbital-Relay Sea Fortress** (boosts Orbital Lance precision & charges faster in storms) |

---

## 5. Complete 18-building role envelopes (`B01`–`B18`)

| # | Role ID | Name | Tier | Footprint | Cost band | HP band | Power (`+` / `-`) | Core 2050 Role |
|---|---|---|---|---|---|---|---|---|
| B01 | `hq` | **Construction Yard** (Headquarters) | T1 | `5×5` (`Q56`) | `2,500` | `1,200–1,600` | `+15` | Build hub; unpacks from `U01` MCV |
| B02 | `power` | Power Plant | T1 | `2×2` | `320–380` | `420–560` | `+110` *(GOS: `+170`)* | Base power supply |
| B03 | `power-adv` | Advanced Power Plant | T2 | `2×3` | `700–850` | `600–780` | `+240` *(GOS: `+360`)* | Mid/late power scaling; GOS surges in Ion Storms |
| B04 | `refinery` | **Cherenkovite (Blueglass) Refinery** | T1 | `4×4` (`Q56`) | `1,850–2,150` | `900–1,150` | `-40` | Cherenkovite drop-off (includes 1 `U02` harvester) |
| B05 | `barracks` | **Barracks** | T1 | `2×2` | `320–420` | `480–640` | `-20` | Produces `U03`–`U05`, `U21`–`U22` |
| B06 | `factory` | **NCZM Weapons Factory / ERF Airstrip / GOS Vehicle Factory** | T1 | `5×5` (`Q56`) | `1,900–2,200` | `950–1,250` | `-35` | Produces ground/hover vehicles (`U01`–`U02`, `U06`–`U13`, `U15`, `U17`–`U20`, `U23`); ERF vehicles drop via `U25` C-17 |
| B07 | `radar` | **Communications Center** (Radar & A-10 Uplink) | T2 | `2×2` | `950–1,150` | `600–760` | `-45` | Minimap, stealth detection, **A-10II strike uplink**, **hardened Ion Storm drone relay** |
| B08 | `repair` | **Repair Facility** (Repair Bay) | T2 | `5×5` (`Q56`) | `1,150–1,350` | `800–1,000` | `-35` | Repairs vehicles & hovercraft (`Q46`); the GOS repair bay recycles hijacked hulls |
| B09 | `tech` | **Tech Center** (Research Lab / Cybernetics Lab / High-Voltage Lab) | T3 | `2×2` | `1,500–1,800` | `600–800` | `-110` | Unlocks T3/T4 units, capital ships & superweapon |
| B10 | `turret` | **NCZM Guard Tower / ERF Gun Turret / GOS Arc Turret** | T1–T2 | `1×1` | `580–780` | `420–560` | `-20` *(GOS: `-50`)* | Perimeter defence (offline in brownout) |
| B11 | `aa-site` | **NCZM Advanced Guard Tower / ERF SAM Site / Flak Nest** | T2 | `1×1` | `720–880` | `360–490` | `-25` *(GOS: `-45`)* | Ground/air missiles (`AGT`) or dedicated pop-up AA/C-UAS (`SAM Site`) |
| B12 | `wall` | **Sandbag / Chain-Link / Concrete Seawall Gate** | T1 | `1×1` | `55–85` | `240–380` | `0` | Blocks movement AND **halts Tier 1 crystal creep** |
| B13 | `airfield` | **Orca Helipad / VTOL Airfield** | T3 | `3×2` | `1,850–2,250` | `800–1,000` | `-35` | Produces, re-arms & **shelters** **Orca Mk.IV**, **Orca Strike Bomber**, **Orca Carryall**, `U14`/`U16`/`U24` during storms |
| B14 | `superweapon` | **Ion Cannon Uplink / Missile Bunker / Orbital Lance Uplink** | T4 | `3×3` | `4,800–5,800` | `1,250–1,650` | `-160` *(GOS: `-240`)* | **NCZM Ion Cannon**, **ERF** Nuclear/Catalyst Missile, **GOS Orbital Resonance Lance** (`Q14` toggle, `5 min` cooldown) |
| B15 | `shipyard` | Naval Shipyard | T1–T2 | `3×4` *(coastal)* | `1,600–1,950` | `1,050–1,350` | `-40` | Half-shore/half-water placement; produces & repairs `N01`–`N04` (incl. **NCZM Missile Gunboat Mk.III**) |
| B16 | `reclamation-post` | **Sonic Inhibitor / Reclamation & Coastal Post** | T2 | `2×2` | `850–1,050` | `560–720` | `-35` | Local environmental aura: pushes back Yellow creep (`ERF`/`NCZM`) or harvests storm power (`GOS`); doubles as short-range coastal defence beacon |
| B17 | `silo` | **Cherenkovite (Blueglass) Silo** | T1 | `2×2` | `150–200` | `260–360` | `0` | Extra commodity storage; spills/transfers stored value if destroyed or captured |
| B18 | `obelisk` | **Obelisk of Light Mk.III / Vulcan-Rail Bastion / Spore-Arc Tower** | T3–T4 | `2×2` | `1,500–1,900` | `700–900` | `-100` *(GOS: `-140`)* | Iconic high-power charging defence tower (`ERF`: **Obelisk of Light Mk.III** laser; `NCZM`: Vulcan-Rail Bastion; `GOS`: Spore-Arc Tower) |

---

## 6. Autonomy, Learning & Veterancy Integration (`V2`, `V3`, `Q27`)

- **Autonomous Drone Behaviour (`U18`):** Players issue *goal-level orders* to the Drone Carrier (Escort, Recon Sweep, Harass Harvesters, Screen Air). Individual drones run lightweight steering/target selection via the existing ECS/AI stack — avoiding manual click-tax on micro-units.
- **Veterancy (`Q27`) on New 2050 Roles:**
  - `U17 reclamation-rig`: gains XP from clearing Amber/Red tiles and capping spore-vents -> Rank 5 clears `+30%` faster and grants `+25%` bonus credit salvage.
  - `U18 drone-carrier`: gains XP from kills scored by its drones -> Rank 5 spawns `+1` bonus drone cap and `-20%` rebuild cooldown.
  - `U19 ew-rig`: gains XP from disabling drones/missiles -> Rank 5 expands EW & Ion Storm relay aura by `+2` tiles.
  - `N01`–`N04` naval craft: standard damage/reload/HP/self-repair curve across Ranks 1–5.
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
