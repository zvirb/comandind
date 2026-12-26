# 2050 Unit, Naval & Building Roster (`DS20` Extension)

**Status: Expansion specification (draft).** Extends the approved 1950s role framework (`DS20`, `docs/design-system/unit-roles-balance.md`) into a **complete standalone 2050 era ruleset** with **24 units** (16 evolved core roles + 4 new land/hover/drone roles + 4 blue-water naval roles) and **16 buildings** per faction.

- **Naming rule (`Q06`):** Every unit and building keeps a clear, universal role name across all three 2050 factions (`NCZM` = `factionA`, `ERF` = `factionB`, `GOS` = `factionC`). Only faction proper names and signature tactical implementations diverge.
- **Tech tree (`Q17`):** Four tiers (`T1`–`T4`), preserving `DS20` build-time (`~1.0 s / 80 cr`), power brownout (`Q16`), soft upkeep cap (`Q18`), and 5-rank veterancy (`Q27`).

---

## 1. 2050 Armour & Mobility Classes

Expands the 5 core `armour.json` classes to cleanly cover drones, hovercraft, and blue-water ships:

| Armour ID | Name | Typical entities | Crushable (`Q15`)? | Ecological hazard rule |
|---|---|---|---|---|
| `infantry` | NBC Infantry | Rifle, Anti-armour, Engineer | Yes — crushed by heavy tracked hulls & walkers | Sealed suits immune to Tier 1 Yellow; vulnerable to Tier 2/3 razor-veins & vents. |
| `light` | Light Armour | Scout, APC, Light Tank, Artillery, AA, EW Rig | No | Damaged by Tier 2 razor-veins (`-35%` speed); sensitive to vents. |
| `heavy` | Heavy Armour | Builder, Harvester, Main Tank, Heavy Tank, Reclamation Rig, Heavy Walkers | No | Crushes `infantry` & clears low razor-veins; resistant to Yellow/Amber corrosion. |
| `hover` | Hover / Amphibious | Hover Assault (`U20`), select ERF rigs | No | Glides over rivers, surf, flooded basins & razor-veins with zero penalty. |
| `drone` | Autonomous Drone | Loitering munitions, recon/PD micro-drones (`U18`) | No | Tiny profile; vulnerable to `c-uas-microwave` / flak; grounded outside EW relay in Ion Storms. |
| `aircraft` | VTOL / Aircraft | Attack Aircraft (`U14`), Bomber (`U16`) | No | Flies above terrain & sea; **grounded** inside active piezoelectric Ion Storms. |
| `naval` | Blue-Water Vessel | Patrol, Transport, Corvette, Capital Ship (`N01`–`N04`) | No | Ocean/deep-river navigation layer; immune to land storms/veins. |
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

## 3. Complete 24-unit role envelopes (`U01`–`U20` + `N01`–`N04`)

### 3.1 Evolved Core Roles (`U01`–`U16`)

| # | Role ID | Name | Tier | Class / Armour | Cost band | HP band | Speed band | Range | DPS/100cr *(pref.)* | Core 2050 Evolution |
|---|---|---|---|---|---|---|---|---|---|---|
| U01 | `builder` | Builder Vehicle | T1 | `vehicle` / `heavy` | `1,400–1,700` | `600–800` | `16–22` | — | — | NBC-sealed modular HQ crawler / drop-frame unpacker. |
| U02 | `harvester` | Harvester | T1 | `vehicle` / `heavy` | `1,000–1,250` | `680–900` | `16–24` | — | — | Sealed vacuum-scoop/magnetic collector; resists Yellow/Amber corrosion. |
| U03 | `rifle` | Rifle Infantry | T1 | `infantry` / `infantry` | `90–130` | `80–115` | `13–17` | `4.0–4.5` | `5.0–7.2` | Sealed NBC trooper with optic rifle & squad med-injector. |
| U04 | `rocket` | Anti-Armour Infantry | T1 | `infantry` / `infantry` | `240–300` | `70–95` | `12–15` | `5.0–6.0` | `4.0–5.5` | Shoulder-fired top-attack ATGM + portable MANPADS AA. |
| U05 | `engineer` | Engineer | T1 | `infantry` / `infantry` | `350–450` | `60–80` | `12–16` | `1.2` | — | Captures enemy structures (`Q47`), repairs hulls, defuses hazards. |
| U06 | `scout` | Scout Vehicle | T1 | `vehicle` / `light` | `320–420` | `140–200` | `36–48` | `4.5–5.0` | `2.8–3.8` | Optical/thermal mast recon rig; spots cloaked raiders & fauna. |
| U07 | `apc` | Armoured Transport | T2 | `vehicle` / `light` | `550–680` | `290–380` | `26–36` | `4.0–4.5` | `1.3–1.9` | Carries 6 NBC infantry; minor firing ports + APS smoke screen. |
| U08 | `light-tank` | Light Tank | T2 | `vehicle` / `light` | `580–700` | `280–380` | `24–32` | `5.0–5.5` | `2.4–3.2` | Fast composite flanker / autocannon-IFV hunter. |
| U09 | `main-tank` | Main Battle Tank | T2 | `vehicle` / `heavy` | `900–1,120` | `460–620` | `16–24` | `5.5–6.0` | `2.0–2.8` | Composite hull + active protection intercept (blocks 1 missile / `12 s`). |
| U10 | `artillery` | Artillery | T3 | `vehicle` / `light` | `880–1,050` | `130–190` | `14–20` | `9.5–12.0` | `1.8–2.6` *(splash)* | Smart-fuze / rail-assisted indirect siege battery. |
| U11 | `aa` | Anti-Air Vehicle | T2 | `vehicle` / `light` | `680–840` | `200–270` | `20–28` | `7.0–8.0` | `2.6–3.6` *(air)* | Mobile radar-guided SAM + rotary flak vs. VTOLs & drones. |
| U12 | `special-1` | Signature Unit 1 | T3 | `vehicle` / `heavy` | `1,250–1,550` | `420–640` | `15–28` | `5.5–7.5` | `2.3–3.2` | Faction-defining 2050 land flagship (see Section 4). |
| U13 | `special-2` | Signature Unit 2 | T3 | `vehicle` / `light–heavy` | `1,150–1,400` | `270–460` | `18–34` | `4.5–7.0` | `2.4–3.5` | Faction tactical specialist (see Section 4). |
| U14 | `air` | VTOL Strike Aircraft | T3 | `air` / `aircraft` | `1,200–1,480` | `160–240` | `44–56` | `5.5–6.5` | `2.5–3.5` | Hover-capable VTOL gunship; lands automatically in Ion Storms. |
| U15 | `heavy-tank` | Heavy Assault Tank | T4 | `vehicle` / `heavy` | `1,650–2,050` | `820–1,120` | `12–17` | `6.0–7.0` | `1.7–2.5` | Dual-weapon breakthrough titan; crushes razor-vein ridges. |
| U16 | `bomber` | Heavy Bomber | T4 | `air` / `aircraft` | `1,950–2,350` | `290–420` | `36–48` | `4.5–5.5` *(payload)* | `2.3–3.3` *(splash)* | High-altitude precision/thermobaric strike craft (storm-grounded). |

### 3.2 New 2050 Land, Hover, Drone & EW Roles (`U17`–`U20`)

| # | Role ID | Name | Tier | Class / Armour | Cost band | HP band | Speed band | Range | DPS/100cr *(pref.)* | Core Tactical Job |
|---|---|---|---|---|---|---|---|---|---|---|
| U17 | `reclamation-rig` | Reclamation Rig | T2 | `vehicle` / `heavy` | `950–1,200` | `520–680` | `14–20` | `3.5–4.5` | — *(ecology)* | Polymorphic crystal-ecology engineer: reclaims soil (`ERF`), burns firebreaks (`NCZM`), or overcharges seams (`GOS`). Caps `spore-vent`s. |
| U18 | `drone-carrier` | Drone Carrier | T2–T3 | `vehicle` / `light` | `1,050–1,300` | `240–330` | `20–28` | `8.5–10.5` *(leash)* | `2.8–3.8` *(swarm)* | Mobile launch chassis maintaining `3–5` autonomous recon, strike, or point-defence `drone`s (self-rebuilds lost drones on cooldown). |
| U19 | `ew-rig` | EW & Counter-Drone Rig | T2–T3 | `vehicle` / `light` | `900–1,150` | `250–340` | `20–28` | `6.5–8.0` *(aura)* | `2.2–3.0` *(drone)* | Directional microwave C-UAS umbrella (`2×` vs `drone`), radar/stealth detector, guidance spoofing, and hardened Ion Storm drone-relay hub. |
| U20 | `hover-assault` | Hover Assault Craft | T2 | `hover` / `hover` | `780–980` | `300–410` | `30–40` | `5.0–5.5` | `2.3–3.1` | True amphibious hover skirmisher; crosses rivers, coastal surf, and Amber razor-vein corridors with zero slowdown or corrosion. |

### 3.3 New 2050 Blue-Water Naval Roles (`N01`–`N04`)

| # | Role ID | Name | Tier | Class / Armour | Cost band | HP band | Speed band | Range | DPS/100cr *(pref.)* | Core Tactical Job |
|---|---|---|---|---|---|---|---|---|---|---|
| N01 | `patrol-craft` | Fast Patrol Craft | T1–T2 | `naval` / `naval` | `480–620` | `260–350` | `34–46` | `5.5–6.5` | `2.6–3.6` | Sea scout, coastal raider, anti-transport & anti-hover picket. |
| N02 | `amphibious-transport` | Landing Transport | T2 | `naval` / `naval` | `700–850` | `520–680` | `22–30` | `3.5` *(PD)* | — | Carries `6` infantry OR `2` heavy / `3` light vehicles across deep water; beaches cleanly on shore tiles. |
| N03 | `missile-corvette` | Missile Corvette | T2–T3 | `naval` / `naval` | `1,050–1,300` | `580–760` | `24–32` | `7.5–9.0` | `2.4–3.3` | Fleet AA + EW/anti-ship escort; protects transports & littoral push. |
| N04 | `naval-capital` | Capital Cruiser | T4 | `naval` / `naval` | `2,200–2,700` | `1,400–1,900` | `15–21` | `10.5–13.0` | `1.9–2.7` *(siege)* | Long-range offshore bombardment ship / mobile sea-control fortress. |

---

## 4. Per-faction asymmetric specs (`NCZM`, `ERF`, `GOS`)

Every unit slot manifests distinctly per faction — never recolours:

| Role | `NCZM` (`factionA` — Heavy/NBC) | `ERF` (`factionB` — Hover/Swarm) | `GOS` (`factionC` — Walker/Beam) |
|---|---|---|---|
| **U03 Rifle** | Heavy sealed exo-assist rifleman, high HP, slow march | Agile desert-sealed skirmisher with optical-camo cloak when still | Porcelain-insulated beam-carbine security trooper, high burst |
| **U06 Scout** | Armoured 6×6 sensor carrier with light autocannon | Fast thermal-shroud dune/marsh buggy with beacon jammer | Nimble tripod recon walker with elevated LIDAR dome |
| **U09 Main Tank** | Broad dual-track composite MBT, heavy ERA + APS | Low wedge-turret rapid flanker tank, burst-fire gun | Articulated biped combat walker, Cherenkovite lance cannon |
| **U12 `special-1`** | **Thermobaric Siege Crawler:** quad-track bunker breaker with deployable slag blade & fuel-air mortars | **Stealth Hover Tank:** low-signature faceted skimmer that cloaks out of combat and ambushes columns | **Quad-Coil Heavy Walker:** towering four-legged laboratory walker firing chaining arc-beams across clustered armour |
| **U13 `special-2`** | **Mobile Bastion Repair Rig:** thick armoured hull repairing nearby vehicles + dual CIWS anti-infantry/drone dome | **Catalytic Disruptor Skimmer:** fast flanker firing micro-sonic pulses that stall enemy shields, turrets, and GOS rigs | **Beam Projector Walker:** delicate tripod mounting a gimballed long-range Cherenkovite thermal-lance |
| **U14 VTOL Air** | Heavy armoured twin-duct tilt-rotor gunship | Swept-wing stealth VTOL strike dart (brief radar dodge) | Ringed ducted-fan discharge craft carrying suspended beam pods |
| **U15 Heavy Tank** | Twin-barrel **Rail-Breakthrough Titan** with full NBC dome & bulldozer prow | Fast **Modular Missile-Carrier Tank** firing salvos + launching 2 escort drones | **Behemoth Tripod Strider** pairing dual crystal lances with directional capacitor shielding |
| **U17 Reclamation Rig** | **Slag-Burner Rig:** scorches crystal tiles into sterile firebreaks (`90 s` regrowth lock), yields salvage credits | **Dead-Lattice Reclaimer:** catalytically converts Yellow/Amber tiles into fertile green earth + high credit yield | **Resonance Seeder Rig:** overcharges live crystal seams for `+50%` harvest rate & local power bonus |
| **U18 Drone Carrier** | Launches `3` tough **armoured point-defence/mortar drones** | Launches `5` fast **autonomous loitering-munition strike drones** | Launches `4` long-range **beam-painter / micro-arc recon drones** |
| **U19 EW Rig** | Heavy tracked **CIWS/EMP Bastion Truck** protecting advancing tank columns | Mobile **Spoofing/Relay Hover Van** projecting decoy radar blips & storm drone links | **Planar Microwave Walker** frying drone swarms at long range & disabling smart guidance |
| **U20 Hover Assault** | Boxy armoured **Amphibious Gun-Barge** with heavy front ramp & twin autocannons | Sleek **Hydro-Skimmer Raider** with ATGM pod & smoke/thermal screen | **Trimaran Hover Pod** pairing high mobility with a short-range beam turret |
| **N01 Patrol Craft** | Heavy-plated armoured river/coastal gunboat | High-speed **Hydrofoil Raider** with twin burst pods | Sleek **Autonomous Drone-Boat** firing micro-arc darts |
| **N02 Landing Transport** | Reinforced bow-ramp heavy steel landing craft (highest HP) | Fast wide-deck **Air-Cushion Hover Ferry** (launches slightly inland) | Enclosed **Catamaran Drop-Barge** with magnetic cranes |
| **N03 Missile Corvette** | Heavy VLS **Flak/AA Littoral Frigate** | Fast **Stealth Anti-Ship Corvette** with sea-skimming salvos | **Trimaran Beam-Screen Corvette** with anti-drone microwave dome |
| **N04 Capital Cruiser** | **Railgun Bombardment Cruiser** (longest shore-siege range) | **Swarm-Carrier Cruiser** (launches maritime drone waves + cruise missiles) | **Orbital-Relay Sea Fortress** (boosts Orbital Lance precision & charges faster in storms) |

---

## 5. Complete 16-building role envelopes (`B01`–`B16`)

| # | Role ID | Name | Tier | Footprint | Cost band | HP band | Power (`+` / `-`) | Core 2050 Role |
|---|---|---|---|---|---|---|---|---|
| B01 | `hq` | Headquarters | T1 | `3×3` | `2,500` | `1,200–1,600` | `+15` | Build hub; unpacks from `U01` |
| B02 | `power` | Power Plant | T1 | `2×2` | `320–380` | `420–560` | `+110` *(GOS: `+170`)* | Base power supply |
| B03 | `power-adv` | Advanced Power Plant | T2 | `2×3` | `700–850` | `600–780` | `+240` *(GOS: `+360`)* | Mid/late power scaling; GOS surges in Ion Storms |
| B04 | `refinery` | Refinery | T1 | `3×3` | `1,850–2,150` | `900–1,150` | `-40` | Cherenkovite drop-off (includes 1 `U02` harvester) |
| B05 | `barracks` | Barracks | T1 | `2×2` | `320–420` | `480–640` | `-20` | Produces NBC `U03`–`U05` |
| B06 | `factory` | Vehicle Factory | T1 | `3×3` | `1,900–2,200` | `950–1,250` | `-35` | Produces `U01`–`U02`, `U06`–`U13`, `U15`, `U17`–`U20` |
| B07 | `radar` | Command / Relay Centre | T2 | `2×2` | `950–1,150` | `600–760` | `-45` | Minimap, stealth detection, **hardened Ion Storm drone relay** |
| B08 | `repair` | Repair Bay | T2 | `3×3` | `1,150–1,350` | `800–1,000` | `-35` | Repairs vehicles & hovercraft (`Q46`) |
| B09 | `tech` | Tech Centre | T3 | `2×2` | `1,500–1,800` | `600–800` | `-110` | Unlocks T3/T4 units, capital ships & superweapon |
| B10 | `turret` | Ground Defence Turret | T1–T2 | `1×1` | `580–780` | `420–560` | `-20` *(GOS: `-50`)* | Perimeter defence (offline in brownout) |
| B11 | `aa-site` | AA / C-UAS Site | T2 | `1×1` | `720–880` | `360–490` | `-25` *(GOS: `-45`)* | Anti-aircraft & anti-drone defence |
| B12 | `wall` | Blast Wall / Seawall Gate | T1 | `1×1` | `55–85` | `240–380` | `0` | Blocks movement AND **halts Tier 1 crystal creep** |
| B13 | `airfield` | VTOL Airfield | T3 | `3×2` | `1,850–2,250` | `800–1,000` | `-35` | Produces, re-arms & **shelters** `U14`/`U16` during storms |
| B14 | `superweapon` | Superweapon | T4 | `3×3` | `4,800–5,800` | `1,250–1,650` | `-160` *(GOS: `-240`)* | Optional toggle (`Q14`), `5 min` cooldown |
| B15 | `shipyard` | Naval Shipyard | T1–T2 | `3×4` *(coastal)* | `1,600–1,950` | `1,050–1,350` | `-40` | Half-shore/half-water placement; produces & repairs `N01`–`N04` |
| B16 | `reclamation-post` | Reclamation / Coastal Post | T2 | `2×2` | `850–1,050` | `560–720` | `-35` | Local environmental aura: pushes back Yellow creep (`ERF`/`NCZM`) or harvests storm power (`GOS`); doubles as short-range coastal defence beacon |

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
VTOL Air & Bombers (U14/U16)    --> beats --> Slow pushes, isolated walls (grounded in Ion Storms!)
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
