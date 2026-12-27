# Campaign Scripts II — 2050: The Reclamation War

**Companion to:** [Storyboard II — 2050: The Reclamation War](storyboard-2050-reclamation-war.md) (19 panels + `Ending 2050-A` / `Ending 2050-B`, cover tagline: *Ninety-four years after the Station One catastrophe.*)
**Queue rows served:** `EX13` (*Chronicle & Scenarios*), `EX14` (*2050 Campaign Rules*), `EX15` (*The Frozen Line — NCZM*), `EX16` (*Market Correction — GOS*), `EX17` (*Soil and Signal — ERF*), `EX18` (*Crystal-Dependent Towns & Strait Blockades*), `CU01`–`CU05` (*Sabotage Teams, Bypass Rigs, Desalination, Civilian Boats*), `CM11` (*Channel-Surfing Cutscenes, Three-Channel Radio & Rival Front Pages*), `AU09` (*Voiceovers & Foley*), `QA13`–`QA14`.

This document expands the three 4-mission 2050 campaigns (`128x128 -> 256x256 -> 512x512 -> 1024x1024`) into classic *Command & Conquer*-inspired SDR channel-surfing briefing cutscenes, direct-to-camera desk scenes, three-channel live packet/radio broadcasts, post-mission rival media feeds, and full branching scripts for both **`Ending 2050-A` (*Tell the World*)** and **`Ending 2050-B` (*Keep it Quiet*)**.

> **2050 hardware & canon rules:** Zero walking machines, zero Voltaic coils/domes, zero pods, and zero hover skirts/rotors/airships on **GOS** (`factionC` uses smooth, expensive white-ceramic-and-copper uncrewed machines on ordinary tracks, 6 or 8 wheels, and wings). Only **GOS** owns an orbital weapon (`Orbital Asteroid Drop` — officially registered under Lisbon Truce Article 19 as an orbital mining-tug recovery drop that leaves a rich neutral steel+copper strip-mine seam pocket, requires a clear sky and ground transponder aiming beacon, and fires once per campaign). **NCZM** fields crewed composite tanks, Peace-Era railguns, `Thermobaric Barrage Bunker`, and the 3-airframe `Orca` Air Wing (`Orca Mk.IV Assault VTOL`, `Orca Strike Bomber`, `Orca Carryall`, plus `Orca Carrier`). **ERF** fields `Dead-Lattice` sonic-catalysis, hovercraft, `USV` sea-drones, full-size bombardment quadcopters, `Converted Drone Carrier`, and jam-proof fiber-optic FPV spools (`1.0×` vs `HPM`, no stun).

---

## 1. 2050 C&C Presentation Grammar (`CM11` / `EX14`)

### 1.1 Pre-Mission Three-Beat Cutscene (2050 Edition)

1. **Beat 1 — SDR Waterfall Channel-Flip (`8–15 s`, skippable; static fades in `DS22` Reduced Motion):**
   A live software-defined radio (SDR) waterfall bar sweeps rapidly across 2050 feeds: **GOS *Alpine Living* smart-grid commercials** (clean ceramic kitchens, tariff disclaimers), **NCZM frost-wall telemetry** (sub-zero wind, digital sector alerts), **monochrome fiber-optic FPV video corners** trailing static lines, and **Free Basin Amateur HF packet bursts**, snapping to **`COMMAND UPLINK VERIFIED`**.
2. **Beat 2 — Direct-to-Camera Second-Person Desk Briefing (`30–45 s`):**
   - **NCZM:** Cold steel bunker desk lit by frosted amber monitors (`Marshal Ilya Voronov` on encrypted feed, `Captain Aigerim Sadyk` in a heavy northern greatcoat beside a thermal farm chart and evacuation bus manifest).
   - **GOS:** Spotless white-ceramic-and-copper boardroom above sunlit clouds (`Executive Director Claire Vaucher`) cutting down to `Jonas Weller`'s alpine lamp-map switchboard where one tiny line tracks postponed maintenance above his children's school.
   - **ERF:** Rain-lashed freighter bridge / Gulf coastal shed (`Dr. Mateo Alvarez`, `Nour` wearing the **fisherman's brass compass** from 1947 with her **white coat draped over the back of her chair**, and `Kofi Mensah` on the amateur HF mike) with the **opened Basel tin** resting on the table beside the `1956` paper strip.
3. **Beat 3 — Orbital Telemetry Seam Zoom (`5–8 s`):**
   Stamps the `CM02` `growMap` direction (`128 -> 256 -> 512 -> 1024`), highlights `CM03` between-mission `destroyed`/`damaged` base structures, displays the persisted **Panel 3.5 Truth Status badge** (`UNDECIDED`, `2050-A: TOLD`, or `2050-B: KEPT QUIET`), and locks mission objectives.

### 1.2 Live Three-Channel In-Mission Broadcast Strip

| Channel | Badge | Source |
|---|---|---|
| **Command Net** | `[COMMAND NET]` | Sadyk / Voronov (`NCZM`), Weller / Vaucher (`GOS`), Alvarez / Nour (`ERF`). |
| **Intercept** | `[INTERCEPT]` | Rival tactical telemetry, sharpened when operating a powered radar / `EW Rig` / `Orbital-Relay` node. |
| **Public Wave** | `[PUBLIC WAVE]` | *NCZM Northern Civic Broadcast* (Astana/Oslo), *Free Basin Amateur HF* (`Kofi Mensah`, 7.18 MHz), *GOS Alpine-Orbital Market Wire* (Zurich/LEO). |

### 1.3 Post-Mission Rival Media Feeds & Corporate Notices

Every victory shows side-by-side 2050 news dispatches (*NCZM Northern Civic Wire*, *The New Lantern Packet Press*, *GOS Alpine-Orbital Market Wire*) plus an inset **2050 ephemera card** (GOS "Scheduled Maintenance" billing suspension notice, evacuation bus boarding ticket, Lisbon Truce Article 19 mining-drop filing, *Helios-4* 1956 gauge serial log, or bypass-rig wiring sketch) and a dynamic paragraph tied to town trust / civilian evacuation timing.

### 1.4 Recurring 2050 Cast & Media Voices

For the full **23-character** 2050 cast (telemetry portraits, on-map mission presences, and `2050-A`/`2050-B` bio states) plus the 2050 extensions of the **24 civilian archetypes**, see [characters-and-civilians.md](../gameplay/characters-and-civilians.md) (`EX21`, `TW13`, `GV30`, `VO07`).

| Side | Character | Voice & Tone (`AU09`) | Role |
|---|---|---|---|
| **NCZM** | **Captain Aigerim Sadyk** | Tired, steady steppe-officer timbre; clean digital headset | Commands Battery One at Sector 12 (her parents' wheat farm), evacuates her hometown (2.2), lets the unflagged boat pass under Gibraltar (3.3), leads Battery One's refusal in `2050-A` (4.2/4.4). |
| **NCZM** | **Marshal Ilya Voronov** | Hard, clipped encrypted HQ bass | Orders the 50 km firebreak (2.2), reassigns Sadyk to Gibraltar (3.3), directs thermobarics at the crater headland (4.2). |
| **GOS** | **Jonas Weller** | Quiet, conscientious Alpine grid engineer | Cuts Region 41 under orders (2.1), holds back the drop-tank relay for 6 seconds so dish crews run (2.3), watches his children's school valley appear on postponed repairs (2.5/4.2), resigns and walks to the third chair in `2050-A` (4.4). |
| **GOS** | **Executive Director Claire Vaucher** | Polished, serene corporate alto; HVAC whisper | Boardroom above clouds (1.4): courts first, then the switch, then white cargo jets, then Rock Seven. |
| **ERF** | **Dr. Mateo Alvarez** | Warm, exhausted reclamation scientist | Discovers `Dead-Lattice` acoustic catalysis (1.2), argues for holding back the Basel tin until the crater heals (3.2/3.5), stands alone beside the draped white coat in `2050-B` (4.4). |
| **ERF** | **Nour** | Clear, fierce young chemist — grandchild of the 1947 Marsa Zarqa **Child from the Roof** | Wears the fisherman's compass; reads the Basel tin to the end (1.3), leaves her white coat on the chair (3.2), watches the compass settle due north (4.3/4.4); stays in `2050-A`, departs in `2050-B`. |
| **Public Wave** | **Kofi Mensah** | Warm pirate-radio HF crackle (7.18 MHz, Accra/Lagos) | Broadcasts Dr. Alvarez's cure data globally in April 2050 after Region 41 goes dark; anchors *The New Lantern Packet Press*. |

---

## 2. Campaign A — NCZM (`EX15`): *The Frozen Line*

*Holding back what can't be held, until the orders stop making sense. You are Captain Aigerim Sadyk's commander.*

### NCZM 1 — *Crack in the Frost*

| Field | Value |
|---|---|
| **Date & Storyboard Panel** | 9 February 2050 · Panel 1.1 |
| **Map Size & `growMap` Direction** | `128x128` (start: Northern Wall Sector 12, Central Eurasian Steppe, `-11°C` snow) |
| **Tech Tier & Unlocks** | Tier 1 (`NBC MCV`, `Garrison Rifleman`, `ATGM Trooper`, `NBC Engineer`, `Hum-vee Mk.IV`, `Thermobaric/Scout` intro; zero T1 crystal power/harvesting). |
| **Carry-Over / `CM03` Damage** | Fresh start; wall sensors flickering across Sector 12. |
| **Primary Objectives** | (1) Contain all 3 cold-adapted Cherenkovite blooms **9 km north** of the 50°N buffer trench. (2) Keep the wall's radar/telemetry masts powered and online. (3) Evacuate the farming families (including Sadyk's parents' homestead) safely behind the inner railhead (`CM10`/`EX14`). |
| **Secondary Objectives** | Repair all 3 frost-cracked wall sensor relays before nightfall; lose zero civilian evacuee families. |

#### Pre-Mission Cutscene
- **Beat 1 — SDR Waterfall (`GOS -> Amateur HF -> NCZM Frost Telemetry`):**
  1. *`GOS Alpine Living`:* *"Zero-carbon heating for every clean-zone municipality—"*
  2. *`HF 7.18 MHz` (Kofi Mensah):* *"—word from the Gulf of Guinea labs: a tuned dish test turned Amber veins grey inside four seconds—"*
  3. *`NCZM Telemetry Beep`:* *"ALERT. Sector Twelve. Sub-zero drift. Minus eleven Celsius."*
  4. *Click — `MANDATE UPLINK VERIFIED`.*
- **Beat 2 — Desk Briefing (Captain Aigerim Sadyk & Marshal Ilya Voronov):**
  *Frost-edged bunker glass overlooking wheat fields under pale lamps. A blue glow pulses straight up through a snowdrift inside the safe side of the concrete wall.*
  > **SADYK (quietly, boots still dusted in snow):** "I grew up past marker four, Commander. Thirty-five years the frost kept it south of the trench. This morning I walked into my father's wheat field and found blue spines pushing through minus-eleven snow."
  > **VORONOV (screen inset, hard encrypted audio):** "The old frost barrier no longer holds. Seal the breach, keep every sensor mast fed, and move those farm families behind the inner siding before dark. No panic on the civic channels."
- **Beat 3 — Map Zoom Stamp:** `128x128` snow wall Sector 12 (`CONTAIN 3 BLOOMS · PROTECT SENSORS · EVACUATE FAMILIES`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts
- **`[COMMAND NET]`:** *Sadyk:* "It's inside. It's in my father's wheat. Keep the Hum-vees off the live spines — engineers first, get the sensor mast humming."
- **`[INTERCEPT]` (NCZM internal telemetry):** *Telemetry Officer:* *"Confirming biological drift across Sector Twelve — nine kilometres north of the buffer trench. Ambient temperature minus eleven Celsius. Escalate to Mandate High Command."*
- **`[PUBLIC WAVE]` (`Northern Civic Broadcast`):** *"Regional frost-barrier maintenance continues across Sector Twelve this morning. Grain quotas for Clean-Zone North remain unaffected."*
- **`[COMMAND NET]` (Last farm truck clears siding):** *Sadyk (exhaling):* "Father's got the stove lamp wrapped in a coat. Families are clear. I don't think the Marshal is going to let us stay north of that ridge, Commander."

#### Post-Mission Rival Media Feeds & Ephemera
| *Northern Civic Broadcast* (10 Feb 2050) | *Alpine-Orbital Market Wire* (10 Feb 2050) | *The New Lantern Packet* (10 Feb 2050) |
|---|---|---|
| **FROST WALL HOLDS AFTER LOCAL SEEP** | **NORTHERN GRAIN FUTURES TICK +4.2%** | **THE WALL NEVER ASKED THE WEATHER** |
| Mandate units swiftly isolated a localized subterranean seep inside Sector Twelve with zero interruption to continental heating supply. All farm families were relocated on schedule. | Satellite thermal scans confirm active biomass proliferation north of 50°N. Analysts note northern backup turbine contracts remain suspended since the 2026 nationalisations. | Nine kilometres past the concrete belt, winter stopped obeying treaties. In the south, Dr. Alvarez's crew just cleared the same blue glass with sound instead of fire. |

- **Inset Ephemera — Mandate Relocation Pass `#S12-408`:** *Household: Sadyk, K. & E. · Parcel 14 Wheat · Authorised Load: 2 suitcases, 1 kerosene lamp, 0 livestock.*
- **Dynamic Town-Trust Paragraph:** *High:* "Farmhands thanked Mandate engineers for waiting while livestock gates were latched." / *Mixed:* "Quiet resignation accompanied the evening boarding whistle." / *Low:* "Rushed evacuation left family cellars unsealed, fuelling angry rumours along the northern railhead."

---

### NCZM 2 — *The Fifty-Kilometre Ash*

| Field | Value |
|---|---|
| **Date & Storyboard Panel** | 3 May 2050 · Panel 2.2 (*Operation Scorched Border*) |
| **Map Size & `growMap` Direction** | `256x256` (`growMap`: **`south`** — Sector 12 sits north; 50 km of farmland, rail junction, Sadyk's hometown, and ERF lookouts stretch south) |
| **Tech Tier & Unlocks** | Tier 2 unlocked (`Predator Mk.IV MBT`, `Amphibious Tracked APC`, `Slag-Burner Firebreak UGV`, `Tracked Breaching UGV`, `Cherenkovite Harvester` `a-2050-harvester`, `Mobile Oil Rig`, `Diesel`/`Copper`/`Crystal`). |
| **Carry-Over / `CM03` Damage** | Old north wall holds. **`CM03` damage:** 2 outer sensor posts open **`damaged`** (`45% HP`) from expanding frost-bloom razor-veins. |
| **Primary Objectives** | (1) Establish the **50 km thermobaric firebreak** before southern crystal crosses the rail junction. (2) **Evacuation bus clock (`EX14`):** Dispatch slow evacuation buses into Sadyk's hometown and hold the roads until families board — **every bus costs time, and burning a street with families still near it sharply drops regional trust.** |
| **Secondary Objectives** | Keep 0 `ERF` lookout spotters alive near the rail junction; complete evacuation before Marshal Voronov's noon deadline. |

#### Pre-Mission Cutscene
- **Beat 1 — SDR Waterfall (`HF 7.18 -> GOS -> NCZM`):**
  1. *`HF 7.18 MHz` (Kofi Mensah):* *"—region forty-one is dark, my friends, court paper taped to a dish! So we ran the cure data off a fishing-boat battery — download it now—"*
  2. *`GOS Wire`:* *"—unverified coastal acoustic claims dismissed by independent institute fellows—"*
  3. *`NCZM Encrypted Burst`:* *"DIRECTIVE: OPERATION SCORCHED BORDER — FIFTY KILOMETRES — NO EXCEPTIONS."*
  4. *Click — `MANDATE UPLINK VERIFIED`.*
- **Beat 2 — Desk Briefing (Marshal Voronov & Captain Sadyk):**
  *Amber wall map scarred by a thick red 50-km bracket. Sadyk stands motionless, hands flat on a laminated bus timetable.*
  > **VORONOV:** "We will not bet the last clean harvests in the hemisphere on an untested southern experiment. Sterilise fifty kilometres, and every place where it has already come through. Clear the firebreak — no exceptions."
  > **SADYK (quiet, steady):** "Marshal, one of those places is mine. The school, the water tower, my street. People won't leave their cellars till they see the buses."
  > **VORONOV (after a silence):** "Then you will know the roads. Get them out by noon. Commander — bring up the Slag-Burners and twin rail-artillery. Every minute a bus dawdles, the crystal eats another hundred metres of wheat."
- **Beat 3 — Map Zoom Stamp:** `256x256` expands **`south`** across Sadyk's valley & rail junction (`BUS EVACUATION CLOCK + 50 KM FIREBREAK`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts
- **`[COMMAND NET]` (Start):** *Sadyk:* "Buses are rolling off the railhead. Hold fire on the town blocks until the white lanterns wave clear at the schoolyard!"
- **`[INTERCEPT]` (ERF lookout post):** *ERF Scout:* *"—Mandate heavy hulls stacked along the 48th parallel! They're burning their own orchards instead of testing Alvarez's waveform—"*
- **`[PUBLIC WAVE]` (`Free Basin Amateur HF`):** *Kofi Mensah:* *"Ask yourself what kind of rescue burns a school to save a fence! Hold steady, northern cousins — the dish frequency is free on band seven!"*
- **`[COMMAND NET]` (Heating hiccup, Mandate firmware echo):** *Quartermaster:* *"Heating boiler three dropped pressure — Syndicate cancelled the repair token again! Techs are taping a home-made bypass rig to the junction box."*
- **`[COMMAND NET]` (If town clears before firing):** *Sadyk (voice catching):* "School bus four is across the river. You waited, Commander. Thank you." — *Voronov:* "Good. Now turn the ridge to black glass."

#### Post-Mission Rival Media Feeds & Ephemera
| *Northern Civic Broadcast* (4 May 2050) | *The New Lantern Packet* (4 May 2050) | *Alpine-Orbital Market Wire* (4 May 2050) |
|---|---|---|
| **BUFFER ZONE STERILISED ON SCHEDULE** | **ASH WHERE THE WHEAT GREW** | **CONTRACT SUSPENSION ADVISORY** |
| Combined Mandate armour and Slag-Burner rigs successfully established a 50-km thermal barrier south of the 48th parallel, halting frost-bloom advance ahead of autumn sowing. | Satellite passes show black vitrified glass across northern family towns where Mandate commanders chose thermobarics over soil reclamation. | Following unilateral 2026 nationalisations, northern municipal heating parts remain on deferred dispatch pending outstanding licensing arbitration. |

- **Inset Ephemera — Bus Manifest `#B-04` (Water-stained):** *School Lane Pickup · Capacity: `42` · Departure: `11:48` (12 min before thermobaric salvo).*
- **Dynamic Town-Trust Paragraph:** *High:* "Every northern municipality praised Captain Sadyk's buses, holding calm despite the smoking southern horizon." / *Mixed:* "Late departures cost two outer barns, sparking quiet arguments in the council hall." / *Low:* "Thermobarics falling before the last bus cleared destroyed northern trust — later remembered bitterly in Sadyk's Battery One."

---

### NCZM 3 — *Chokepoint Gibraltar*

| Field | Value |
|---|---|
| **Date & Storyboard Panel** | 22 September 2050 · Panel 3.3 (*Blue-Water Chokepoint*) |
| **Map Size & `growMap` Direction** | `512x512` (`growMap`: **`southwest`** — inland ridge north; the **Strait of Gibraltar**, both coasts, fuel depots, and sea lanes open southwest) |
| **Tech Tier & Unlocks** | Tier 3/4 naval & air (`Railgun Bombardment Cruiser`, `35mm Airburst Littoral Frigate`, `Orca Mk.IV Assault VTOL`, `Orca Carryall`, **`Orca Carrier`** `10x3` `NV11`/`N05`, `Thermobaric Purge & CIWS Bastion`, `35mm Skyranger C-UAS Truck`). |
| **Carry-Over / `CM03` Damage** | Old ridge stays NE. **`CM03`:** Sadyk's Battery One has been **reassigned** to the Rock of Gibraltar after she spoke publicly about her town. |
| **Primary Objectives** | (1) Hold the Gibraltar shipping lane and protect your fuel depots on a **10-day supply clock** against **GOS** `Trimaran HPM-Screen Corvettes` / **`White Jet Carrier`** and **ERF** explosive `USV` wolfpacks (`EX18`). (2) **Keep your `Orca Carrier` alive** — it is your only sea-airfield out here. (3) *Unmarked script moment (`Panel 3.3`):* A small unflagged civilian boat creeps below your coast guns — **shoot or hold fire** (the game logs your choice silently and remembers it). |
| **Secondary Objectives** | Intercept 2 GOS contract tankers *only* if unescorted? No — per `EX18`, **selective blockade:** spare neutral/unflagged civilian boats (`CU04`). Sink 3 ERF explosive USVs before they reach the carrier. |

#### Pre-Mission Cutscene
- **Beat 1 — SDR Waterfall (`Ion Storm Static -> Maritime VHF -> GOS`):**
  1. *`Air Control` (tearing storm static):* *"—all fixed-wing sorties grounded inland until atmospheric charge drops! Surface and naval assets only—"*
  2. *`GOS Market Wire`:* *"—tankers serving compliant contract ports proceed uninterrupted through the strait; non-compliant vessels diverted—"*
  3. *`Maritime Ch 16`:* Foghorn echoing off stone cliffs; distant airburst rattle.
  4. *Click — `MANDATE COASTAL COMMAND`.*
- **Beat 2 — Desk Briefing (Captain Sadyk, posted on the Rock of Gibraltar):**
  *Concrete casemate above grey Atlantic swells. Through the slit, the broad crewed deck of the **`Orca Carrier`** launches two Orca Mk.IVs into a rare patch of clear sky. Sadyk's coat is zipped to the chin.*
  > **SADYK (dryly):** "Funny how asking one honest question about your own hometown gets you promoted to a damp rock five thousand miles away. At least the sky's clear over the water — the autumn crystal storms shut down every inland airfield last week."
  > **SADYK (pointing down at the strait radar):** "Down there is the only clean freight lane left between continents. The Syndicate runs a White Jet Carrier behind trimarans that fry drones in midair — while only turning back tankers headed for Front ports. The Front's sending low explosive USVs through the wave troughs. Protect our Orca Carrier's escorts; lose that deck and every plane overhead has nowhere to land."
- **Beat 3 — Map Zoom Stamp:** `512x512` expands **`southwest`** over the Strait of Gibraltar (`PROTECT ORCA CARRIER · 10-DAY SUPPLY LANE`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts
- **`[COMMAND NET]` (Start):** *Sadyk:* "Skyrangers on the seawall, frigates tight around the Orca Carrier. Keep her out of LINAC beam range."
- **`[INTERCEPT]` (ERF naval net):** *ERF Fleet Captain:* *"Send the explosive USVs wide in the wave troughs while corvettes screen behind the headland. If we lose this strait, our ports run out of fuel and clean water in ten days."*
- **`[INTERCEPT]` (GOS maritime net):** *GOS Trimaran Controller:* *"Contract tanker *Vaucher Star* cleared outbound. Divert non-contract hull bound for Lagos; preserve clean-channel optics."*
- **`[COMMAND NET]` (Unmarked civilian boat below coast guns — Panel 3.3):** *Mandate Gunner:* **"Captain, contact below us. Small. No flag."** — *Sadyk (if held):* **"I see nothing, and neither do you."** *(If player manually fires: dead silence on the net for 5 seconds.)*
- **`[PUBLIC WAVE]` (`Free Basin Amateur HF`):** *Kofi Mensah:* *"Ten days of clean water left on the Gulf docks — wait, word from a fishing skiff: somebody under the Rock kept their barrels pointed at the clouds tonight."*

#### Post-Mission Rival Media Feeds & Ephemera
| *Northern Civic Broadcast* (23 Sep 2050) | *Alpine-Orbital Market Wire* (23 Sep 2050) | *The New Lantern Packet* (23 Sep 2050) |
|---|---|---|
| **GIBRALTAR CORRIDOR SECURED** | **SELECTIVE TRANSIT MAINTAINED** | **THE STRAIT STILL BREATHES** |
| Mandate littoral cruisers and the *Orca Carrier* air group kept northern fuel convoys moving through heavy naval exchanges despite simultaneous raids from both rival blocs. | Compliant commercial vessels cleared the strait on schedule under trimaran escort. Uncontracted equatorial freighters remain barred pending maritime compliance. | Explosive wave-piercers forced a breach past the headland long enough for water barges to slip out in the swell. *(Conditional: "An unflagged family boat slipped safely past silent northern guns.")* |

- **Inset Ephemera — Maritime Notice to Mariners `#NT-884`:** *Contract Vessels Only · Transponder Code Required · Penalty for non-compliance: Turnback at Buoy 4.*
- **Dynamic Town-Trust Paragraph:** Determined directly by whether the player spared the unflagged boat (`high`: whispered gratitude in coastal docks) or shelled it (`low`: condemned across both rival wires).

---

### NCZM 4 — *Ridge Above the Crater* *(Branches on `2050-A` vs `2050-B`)*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 23 November 2050 · Panels 4.1, 4.2, 4.3, 4.4 (`Ending 2050-A` or `2050-B` from player's latest ERF campaign; defaults to `2050-B`) |
| **Map Size & `growMap` Direction** | `1024x1024` (`growMap`: **`southeast`** — strait/wall approaches west; the jagged Red Vitrified **Primary Crater**, headland, ridges, and erupting spore-vents span southeast) |
| **Tech Tier & Unlocks** | **Full Tier 4:** `Mammoth Tank Mk.IV`, `Orca Strike Bomber`, `Rail-Assisted Siege Tank`, `Thermobaric Barrage Bunker` (`EX08` Mandate superweapon), `Heavy Recon Commando`. |
| **Carry-Over / `CM03` Damage** | Forward supply depot opens **`damaged`** (`55% HP`) from autumn Ion Storm lightning strikes. |
| **Primary Objectives** | Push over the northern ridge between **GOS** parachute rail-tank drops and **ERF**'s charging `Continental Catalyst Array` (`8:00` countdown). **If `2050-A` (*Tell the World*):** Midway through the siege, **Captain Sadyk's `Battery One` refuses fire** (`EX14` scripted event — guns stop obeying after reading `STATION ONE HIT`!). Pick one of **3 ways to go on**: (1) **Hold the ridge** without firing on the array, (2) **Stand down**, or (3) **Turn your guns on the GOS aiming beacon**. **If `2050-B` (*Keep it Quiet*):** All Mandate guns keep firing under full orders to stop the broadcast. |

#### Pre-Mission Cutscene
- **Beat 1 — SDR Waterfall (`Storm Clearing -> GOS Orbital -> ERF -> NCZM`):**
  - *`2050-A` extra slice:* **All-channel broadcast (Nour's voice over cracking 1956 reel tape):** *"...the twelve steel gauges match, to the second! All three of us did it! And Geneva's chairman said on tape: 'The machine has no customers'—"*
  - *`2050-B` slice:* Static rumours only — *"unverified pamphlets circulating about 1956 — Mandate security classifies as hostile disinformation."*
  - *`GOS Orbital Link`:* *"Clearing sky over the Mediterranean crater — window open."*
  - *Click — `PRIMARY CRATER — CONVERGENCE DIRECTIVE`.*
- **Beat 2 — Desk Briefing (Marshal Voronov & Captain Sadyk):**
  *Wind rattling the glass above Marsa Zarqa's forty-metre glowing monoliths. Beyond the ridge, ERF's colossal acoustic dish begins warming up.*
  > **VORONOV:** "The Front's broadcast array stands on the first crater headland. If its untested harmonic cracks a Red Hyper-Core, we repeat 1956 on our heads. Battery One, drop thermobarics on the headland ridge — stop the broadcast!"
  > **SADYK *(if `2050-A`)*:** *(holds up a damp printout of the `STATION ONE HIT` strip beside three drill-core photographs of dark crater rings)* "Marshal, our gunners counted the rings in the stone themselves. My grandfather's generation fired through an open dome in fifty-six and never told anyone. If the truth is out there, we're not firing blind again."
  > **SADYK *(if `2050-B`)*:** "Understood, Marshal. Ridge guns ranged on the headland — clearing spore-vents and watching the eastern plateau for white cargo jets."
- **Beat 3 — Map Zoom Stamp:** `1024x1024` southeast Primary Crater (`TRUTH STATUS: [2050-A / 2050-B]`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts
- **`[INTERCEPT]` (GOS orbital drop):** *GOS Orbital Link:* *"Beacon is up. Asteroid de-orbit burn locked — impact in two minutes. Target the central acoustic mast."*
- **`[COMMAND NET]` (`+4:00`, if `2050-A` — Scripted Refusal):** *Battery One Gunner:* *"Captain — we read the line about the guns. We're not shooting at that dish."* — *Sadyk:* *"Commander, Battery One is holding its fire. Your call: hold the ridge, stand down, or drop that Syndicate aiming beacon."*
- **`[COMMAND NET]` (`+4:00`, if `2050-B`):** *Voronov:* *"No hesitation! All batteries fire on the headland — push Mammoth Mk.IVs past the erupting vent!"*
- **`[INTERCEPT]` (ERF array control):** *Alvarez:* *"Calibration from the 1956 archives checks clean. Charge time to planetary cascade: eight minutes."*
- **`[PUBLIC WAVE]` (`+7:57`, Panel 4.3 peak — 3 s silence after impact clap):** *Soldier on Harbour Wall:* **"Look. It's morning."** — *Nour (compass settled due north):* **"For real this time."**

#### Post-Mission Rival Media Feeds (Ending-Specific)
- **If `Ending 2050-A` (*Tell the World*):**
  - *Northern Civic Broadcast:* **THE SILENCE AT THE RIDGE — TRUCE TABLE OPENED.** *Battery One ceased fire after engineers confirmed the 1956 crater rings. Captain Sadyk sat opposite ERF chemist Nour with a brass compass pointing due north between them. A third chair remains empty as a resigned Syndicate operator walks across the grey dust.*
  - *Last Dialogue:* **SADYK:** *"Is it true?"* — **NOUR:** *"All of it. Ours too."*
- **If `Ending 2050-B` (*Keep it Quiet*):**
  - *Northern Civic Broadcast:* **CRATER INERT — DISPUTED CLAIM.** *Mandate batteries fired through the final minute until the Syndicate's deflected rock hit the basalt shelf. Grey earth spreads from the headland while Northern Command retains full combat readiness.*
  - *Note:* *No one at the Mandate ever saw the locker marked `2050-B`.*

---

## 3. Campaign B — GOS (`EX16`): *Market Correction*

*Keeping an empire with money, machines, and silence. You give the orders that Jonas Weller carries out.*

### GOS 1 — *Quiet Audit*

| Field | Value |
|---|---|
| **Date & Storyboard Panel** | March–April 2050 · Panel 2.1 |
| **Map Size & `growMap` Direction** | `128x128` (start: Gulf of Guinea dirt roads, fishing harbour, Region 41 substation, Alvarez's lab shed) |
| **Tech Tier & Unlocks** | Tier 1–2 covert ops (`GOS Sabotage Team` `CU01`/`CU02`, unbadged hired guards, `LiDAR Recon Car`, zero open war, zero T1 crystal power). |
| **Carry-Over / `CM03` Damage** | Fresh covert start — **strict alarm cap (`EX14`)**: too many sightings loses the mission! |
| **Primary Objectives** | (1) Slip `Sabotage Teams` unseen to **Region 41's substation** and cut grid power to Alvarez's shed (`60 s` switch-off). (2) Copy the `Dead-Lattice` acoustic data off the lab server block and extract off-road before being identified. (3) Keep hired guards unbadged — stay beneath the alarm cap. |
| **Secondary Objectives** | Zero lethal shots fired; tape court injunction notice on the outer shed gate. |

#### Pre-Mission Cutscene
- **Beat 1 — SDR Waterfall (`Corporate Muzak -> News Talk -> Lamp Switch`):**
  1. *`Alpine-Orbital Market Wire`:* *"—dividend yield holds steady across two billion metered connections—"*
  2. *`Independent Institute Expert` (TV clip):* *"—let us be blunt: Dr. Alvarez's coastal video is an unpeer-reviewed fraud—"*
  3. *`Click` — soft Alpine toggle switch cutting Region 41's lamp out.*
  4. *Click — `EXECUTIVE PRIVACY LOCK: ENGAGED`.*
- **Beat 2 — Desk Briefing (Executive Director Claire Vaucher -> Jonas Weller):**
  *White-ceramic-and-copper boardroom floating above sunlit clouds. In a glass display case by the door hangs **one steel dart from 1954** engraved **`Precision, since 1954`**. Cuts down to Weller's desk before a wall of small African lamps.*
  > **VAUCHER:** "Two billion people pay us because the basins cannot farm or burn fossil fuels. A working cure writes off ninety percent of what we own. Courts first, Director — then the switch. No flags, no logos, no headlines. If anyone photographs a Syndicate jacket on that road, our shareholders start asking about the white jets in the coastal hangar. We aren't ready for that."
  > **WELLER (quietly pressing Region 41 dark):** "Region forty-one, off. It says maintenance." *(Pause.)* "How long is the maintenance?"
  > **SUPERVISOR:** "Until they stop."
- **Beat 3 — Map Zoom Stamp:** `128x128` Gulf shed & harbour (`STEALTH AUDIT · DO NOT EXCEED ALARM CAP`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts
- **`[COMMAND NET]`:** *Weller (low):* "LiDAR car at the bend — zero noise, zero silhouette. Keep the hired guards unbadged and slip the Sabotage Team past the lantern to the server door."
- **`[INTERCEPT]` (Alvarez's shed):** *Nour:* *"They can't shut us down with paper!"* — *Alvarez:* *"They can. That is how it is always done. Light the lamp."*
- **`[COMMAND NET]` (Substation cut):** *Sabotage Team:* "Breaker tripped for sixty seconds. Shed is dark — wait, they just patched an old fishing-boat generator into the wall!"
- **`[PUBLIC WAVE]` (`Alpine-Orbital Market Wire`):** *"Scheduled voltage balancing is underway across coastal Region 41; accredited fellows advise against premature speculation over amateur reclamation clips."*

#### Post-Mission Rival Media Feeds & Ephemera
| *Alpine-Orbital Market Wire* (15 Apr 2050) | *The New Lantern Packet* (16 Apr 2050) |
|---|---|
| **PATENT INJUNCTION SERVED ON COASTAL TEST SITE** | **DARKNESS, THEN A FISHING BOAT** |
| Following routine grid-balancing maintenance, regulators filed safety and licensing injunctions against an unauthorized acoustic emitter in Region 41. Market analysts called the impact negligible. | Two men in grey jackets with no badges taped court papers over the dish switch last night. By morning, Dr. Alvarez ran the assay off a trawler's engine and mailed the frequency on band seven. |

- **Inset Ephemera — Legal Notice `GOS-IP-4109`:** *Cease & Desist · Unauthorized Acoustic Lattice Disruption · Maintenance Window: INDEFINITE.*

---

### GOS 2 — *White Drop*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 7 June 2050 · Panels 2.3, 2.4 |
| **Map Size & `growMap` Direction** | `256x256` (`growMap`: **`west`** — harbour east; the **ERF proving ground**, bay, and hidden coves stretch west) |
| **Tech Tier & Unlocks** | Tier 2–3 uncrewed armour (`White Cargo Jet` parachute drop `EX11`, `Rail Combat Vehicle` tracked, `Compact Combat Vehicle` tracked, `Eight-Wheel Security Carrier`, `Microwave Counter-Drone Truck` `HPM C-UAS`, `Relay and Battery Truck`, `Strike Drone Jet`). **Zero pods, zero hover skirts, zero rotors.** |
| **Carry-Over / `CM03` Damage** | **`CM03` damage:** East contractor checkpoint opens **`destroyed`** after amateur-radio leaks drew local militia. |
| **Primary Objectives** | (1) Parachute **uncrewed rail tanks and 8-wheeled HPM carriers** from `White Cargo Jets` onto the proving ground. (2) Keep your **winged relay link** online (`SY10`/relay range) while `HPM` dishes knock down unhardened quadcopters — **watch out for jam-proof fiber-optic FPV spools** (`1.0×` damage, immune to stun!). (3) Destroy the dish array & lab server block, then hold the LZ until jets clear the bay. |
| **Secondary Objectives** | Zero uncrewed hulls hijacked by `ERF` salvage commandos; lose 0 `White Cargo Jets` during descent. |

#### Pre-Mission Cutscene
- **Beat 1 — SDR Waterfall (`Amateur HF -> Hangar Whine -> Drop Link`):**
  1. *`HF 7.18 MHz`:* *"—the cure works in **two more towns**! Repeat, soil clean in seventy-two hours—"*
  2. *`Coastal Hangar Live Link`:* Row upon row of factory-new **white four-engine cargo jets**, tail ramps wide, loading smooth white tracked tanks with zero crew hatches.
  3. *`Click — DROP-GROUP TELEMETRY ONLINE`.*
- **Beat 2 — Desk Briefing (Claire Vaucher -> Drop-Group Lead -> Jonas Weller):**
  *Boardroom cuts sharply to Weller's headset console. His fingers hover over the relay-enable toggle.*
  > **VAUCHER:** "The courts, the blackout, and the guards all failed. Two more towns went clean on Tuesday. Fly the white jets — clean surgical drop, extract before their USVs close the bay. Everybody in this room knows what a desperate step this is."
  > **DROP-GROUP LEAD (remote arcology link):** "All loads down. Three unmanned rail tanks online and linking to the relay drone. Priority target is the acoustic array and lab server block."
  > **WELLER (staring at the optical feed):** "The dish crew have no armour. They're standing right next to it."
  > **DROP-GROUP LEAD:** **"Is the link up or not, Weller?"**
  *(Weller waits six full silent seconds — nobody ever asks him why — before flipping the toggle up.)*
- **Beat 3 — Map Zoom Stamp:** `256x256` extends **`west`** over salt flats & bay (`PARACHUTE DROP -> DESTROY ARRAY -> EXTRACT`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts
- **`[COMMAND NET]`:** *Drop-Group Lead:* "Parachutes clear — railguns online! Watch the ridge: their microwave-blind drones have hair-thin glass spools trailing behind them!"
- **`[INTERCEPT]` (ERF tactical VR headset):** *ERF Operator:* *"RF-jamming umbrella ahead — switching Group Two to fiber-optic spools! Heavy quads, lay mines on the drop apron!"*
- **`[COMMAND NET]` (HPM fires):** *Microwave Rig Telemetry:* *"Unguided drone wave neutralized — twelve static pops. Spool-guided contacts unaffected; shifting kinetic point-defence."*
- **`[PUBLIC WAVE]` (`Alpine-Orbital Market Wire`):** *"Syndicate asset-protection flights conducted limited compliance enforcement at an unlicensed Mediterranean facility; commercial customers experience zero service disruption."*

#### Post-Mission Rival Media Feeds & Ephemera
| *Alpine-Orbital Market Wire* (8 Jun 2050) | *The New Lantern Packet* (8 Jun 2050) |
|---|---|
| **ASSET-PROTECTION SORTIE CONCLUDED** | **WHITE PARACHUTES OVER THE SALT** |
| High-precision autonomous units executed a six-minute compliance operation against uninsured experimental equipment along the Gulf coast. All aircraft returned intact. | No crew hatches, no markings, and a microwave dish that dropped twenty drones like dry leaves. Only a six-second pause before their first shot gave our dish crew time to roll into the culvert. |

- **Inset Ephemera — Telemetry Log Excerpt `#R41-0607`:** `RELAY_HANDSHAKE_OK: 16:04:11 · WEAPON_ENABLE: 16:04:17 (+6.0s UNEXPLAINED OPERATOR HOLD — NOT FLAGGED)`.

---

### GOS 3 — *Helios-4 Blackout*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 14 October 2050 · Panels 3.1, 3.4, 3.5 |
| **Map Size & `growMap` Direction** | `512x512` (`growMap`: **`north`** — coastal drop apron south; choppy Tyrrhenian Sea and offshore mega-platform **`Helios-4`** rise north under active **Ion Storm**) |
| **Tech Tier & Unlocks** | Tier 3/4 naval & uncrewed (`Autonomous Trimaran Drone-Boat`, `Trimaran HPM-Screen Corvette`, `White Jet Carrier` — grounded in storm!, `Particle-Beam Carrier` 8-wheel, `Drone Launch Truck` 8-wheel). |
| **Carry-Over / `CM03` Damage** | **`CM03` damage:** Outer buoy radar ring opens **`damaged`** (`40% HP`) from autumn piezoelectric lightning. |
| **Primary Objectives** | (1) Active **Ion Storm** grounds aircraft (`EX12`): defend *Helios-4*'s concrete sea-walls at night using surface trimarans and deck weapons against `ERF` amphibious landing craft & `NCZM` raiders. (2) **Hold out while wiping or evacuating the secondary server banks** — *canon outcome:* you cannot save everything; **the `1956-B` vault is breached**, triggering Rock Seven's forty-day orbital burn (`Panel 3.5`). |
| **Secondary Objectives** | Keep *Helios-4*'s main uplink dome standing until server wipe reaches 100%; sink 1 `ERF` amphibious transport before it beaches. |

#### Pre-Mission Cutscene
- **Beat 1 — SDR Waterfall (`Ion Lightning -> Sea Swell -> Vault Alarm`):**
  1. *`Air Control`:* *"—all Strike Drone Jets lashed down; piezoelectric charge above threshold—"*
  2. *`Vault Tamper Ping`:* *"WARNING: SUB-LEVEL VAULT 1956-B — LEGACY SEAL ACCESSED."*
  3. *`Click — ORBITAL / PLATFORM LINK VERIFIED`.*
- **Beat 2 — Desk Briefing (Claire Vaucher, crisp urgency breaking her calm):**
  *Split screen: boardroom above clouds, and low-Earth orbit where mass-tug clamps glow crimson around a dark iron mining asteroid — **Rock Seven**.*
  > **VAUCHER:** "No jets can fly through an autumn Ion Storm, Director — and neither can their quadcopters. They're coming across the surf on landing ramps launched off a rusty container ship. Inside *Helios-4* sits a ninety-four-year-old brass-and-bakelite tape vault: the twelve gauges, the crater rocks, and the chairman's final tape from 1956. Wipe the auxiliary arrays and hold the sea-wall long enough to buy our tugs their burn. If they touch that tape, **Article 19 ends the moment we drop Rock Seven** — and we may have no other move left."
- **Beat 3 — Map Zoom Stamp:** `512x512` expands **`north`** across stormy Tyrrhenian waters (`NIGHT SEA-WALL DEFENCE · WIPE SERVERS`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts
- **`[COMMAND NET]`:** *Vaucher:* "Storm ceiling locked. Trimarans forward — watch the concrete caissons for low landing ramps under surf spray!"
- **`[INTERCEPT]` (ERF engineer squad):** *ERF Squad:* *"Ramp down — deck secured! Reaching the sub-level core vault now. Hold the sea-wall for ninety seconds while we pull the 1956 resonance archives!"*
- **`[COMMAND NET]` (Vault breaches — Panel 3.5):** *GOS Orbital Command:* **"We lost *Helios-4*. Fire the orbital tugs — move Rock Seven into a de-orbit pass over the Mediterranean crater. Forty days. When their array clears the sky, we drop it on the mast and mine what's left."**
- **`[PUBLIC WAVE]` (`Alpine-Orbital Market Wire`):** *"Unscheduled storm-weather communications blackout reported at offshore relay *Helios-4*; maritime insurance rates adjusted upward."*

#### Post-Mission Rival Media Feeds & Ephemera
| *Alpine-Orbital Market Wire* (15 Oct 2050) | *The New Lantern Packet* (15 Oct 2050) |
|---|---|
| **PIRACY ON OFFSHORE RELAY** | **TWELVE GAUGES, ONE TAPE** |
| Armed coastal insurgents boarded neutral research platform *Helios-4* under storm cover. Syndicate orbital mining assets entered routine forty-day trajectory repositioning immediately afterward. | Match confirmed to the second: serial numbers on twelve steel gauges in *Helios-4* match the Basel tin word for word — and a voice from 1956 saying, *"The machine has no customers."* |

- **Inset Ephemera — Lisbon Truce Article 19 Filing (`ROCK SEVEN — PROVISIONAL`):** *Classification: Uninhabited Mineral Recovery Drop · Estimated Transit: 40 days.*

---

### GOS 4 — *Falling Rock* *(Single-Shot Asteroid Finale — Branches on `2050-A` / `2050-B`)*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 23 November 2050 · Panels 4.2, 4.3, 4.4 (`Ending 2050-A` or `2050-B` from player's latest ERF campaign; defaults to `2050-B`) |
| **Map Size & `growMap` Direction** | `1024x1024` (`growMap`: **`southeast`** — stormy approaches NW; the **Primary Crater** plateau, ERF dish, and NCZM ridge span southeast) |
| **Tech Tier & Unlocks** | **Full Tier 4:** `Twin-Rail Heavy Tank` (no crew, wide tracks), `Solar Wing Bomber` (replaces old airship!), `Orbital-Relay Sea Fortress`, **`Orbital Asteroid Uplink`** (`SY18`/`Q80` — **fires ONCE per campaign!**). |
| **Carry-Over / `CM03` Damage** | **Rationed supplies (`EX14`):** Domestic Alpine grids rebel over deferred maintenance — ammunition & energy arrival slows as the clock runs. |
| **Primary Objectives** | (1) Drop a second parachute wave onto the eastern plateau (including the **transponder aiming beacon** crate). (2) Plant and power the **aiming beacon** as the ERF dish clears the sky (`EX11`). (3) Trigger **Rock Seven's single campaign `Orbital Asteroid Drop`** on the mast and **tap the resulting rich steel+copper ore crater** with an `Uncrewed Tracked Asteroid Miner` (`Q80`/`EX11`) if the siege drags on! |

#### Pre-Mission Cutscene
- **Beat 1 — SDR Waterfall (`Alpine Grid Alarm -> Orbital Tug -> Crater`):**
  1. *`Domestic Alpine Alert`:* *"—brownout warning, Valais Valley School District — maintenance deferred ninety days—"*
  2. *`2050-A` extra slice:* Regional investor shares plunging `-62%` across Zurich screens; customers cancelling contracts overnight.
  3. *`GOS Orbital Link`:* *"Rock Seven terminal trim armed. Needs clear sky + ground transponder."*
  4. *Click — `SYNDICATE FINAL DIRECTIVE`.*
- **Beat 2 — Desk Briefing (Claire Vaucher & Jonas Weller):**
  *Boardroom lamps flicker once on backup power. On Weller's own desk sits a glowing tablet showing the postponed repair ticket for **his children's school valley line**.*
  > **WELLER (shaking, furious for the first time):** "You're drawing it from the valley lines. The valley has a school. Nobody repaired that line since July because the money went into Rock Seven!"
  > **VAUCHER (cool, tired, eyes locked on you):** "If that southern dish neutralizes the crater, Director, we lose nine-tenths of Earth's energy leases before New Year. Drop the second wave, power the transponder beacon while the storm clears, and bring the rock down on the mast. Tap the exposed nickel-iron seam if supply lines thin. *(Pause.)* Make it exact."
- **Beat 3 — Map Zoom Stamp:** `1024x1024` southeast Primary Crater (`ONE SHOT · CLEAR SKY + AIMING BEACON`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts
- **`[COMMAND NET]`:** *GOS Orbital Link:* "Beacon is up. Asteroid de-orbit burn locked — impact in two minutes. Target the central acoustic mast."
- **`[COMMAND NET]` (Weller — mid-siege):** *Weller:* "Domestic supply throttled — grid committees in Zurich just pulled half the capacitor quota!"
- **`[INTERCEPT]` (ERF seawall):** *ERF Commander:* *"EW rigs forward! Spoof those terminal trim fins — shave it off the mast!"*
- **`[COMMAND NET]` (`+7:57`, Panel 4.3):** *White-hot rock deflected into basalt shelf beside seawall -> towering steam dome & freshly exposed metallic ore seam -> compass settles north.*

#### Post-Mission Rival Media Feeds (Ending-Specific)
- **If `Ending 2050-A` (*Tell the World*):**
  - *Alpine-Orbital Market Wire:* **TRADING HALTED — BOARD CONVENES IN GENEVA.** *Following global authentication of the 1956-B tape and twelve gauges, regional utilities severed Syndicate relay licences. Grid Director Jonas Weller resigned at noon; evening feeds show him walking unarmed across grey crater dust toward the third empty chair.*
- **If `Ending 2050-B` (*Keep it Quiet*):**
  - *Alpine-Orbital Market Wire:* **MINING DROP RECOVERS SEAM — MARKETS STABILIZE.** *Despite local interference deflecting Rock Seven onto the coastal basalt shelf, Syndicate orbital rights remain intact across six continents. No explanation was offered regarding the silent southern archive.*

---

## 4. Campaign C — ERF (`EX17`): *Soil and Signal*

*A war on borrowed power, to prove that the earth can heal. You decide for Alvarez and Nour — and **Mission 3 holds the single choice all three campaigns share.***

### ERF 1 — *First Frequency*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 14 February – April 2050 · Panels 1.2, 1.3, 2.1 |
| **Map Size & `growMap` Direction** | `128x128` (start: Gulf of Guinea coastal shed, tidal creeks, improvised barricades) |
| **Tech Tier & Unlocks** | Tier 1 (`Delta Reclamation Rifleman`, `Bazooka Raider`, `Saboteur Engineer`, `Raider Buggy`, car-battery **bypass rigs** `CU01`, `Dead-Lattice` prototype dish; zero T1 crystal harvesting). |
| **Carry-Over / `CM03` Damage** | Fresh start; fishing-boat generator hums behind the shed while Region 41 goes dark. |
| **Primary Objectives** | (1) Wire **bypass rigs** (`CU01`) and keep the fishing-boat generator feeding Dr. Alvarez's first **sonic-catalyst dish**. (2) Defend the lab shed through power blackouts and unbadged night `GOS` visitors (`CU02`) until the **72-hour green sprout** assay finishes. (3) Transmit the frequency over **amateur HF radio** before sunrise. |
| **Secondary Objectives** | Keep Nour's table / Basel tin intact inside the shed; lose zero engineers during the night raid. |

#### Pre-Mission Cutscene
- **Beat 1 — SDR Waterfall (`Basel Brick Scrape -> Dish Sub-Bass -> Region 41 Dark`):**
  1. *Torchlight, cracked plaster at Rheinsprung 14, Basel:* Brick scrapes out -> **empty powder tin** opens -> pencil line in margin: **`Somebody will ask.`**
  2. *`GOS TV Expert`:* *"—unfounded coastal claims—"*
  3. *`Click` — shed fan spins down into crickets and generator cough.*
  4. *Click — `FREE BASIN SIGNAL LOCKED`.*
- **Beat 2 — Desk Briefing (Dr. Mateo Alvarez & Nour):**
  *Bright humid lab shed beside a glass chamber packed with Amber veins. **Nour's white coat hangs draped over the back of her chair.** She wears the **1947 brass compass** on a string. On the table between them lies the open **Basel tin** and the **printed 1956 paper strip**.*
  > **ALVAREZ (watching a single green sprout frame appear on the spectrometer):** "No fire. No orbital slag. Tuned acoustic catalysis snaps the mineral bond and neutralises the spore sheath. The soil underneath tests clean in seventy-two hours. We don't have to retreat anymore — we can reclaim home."
  > **NOUR (fingers on the 1956 strip, stunned and quiet):** "Load above limit — that's Geneva. Station One hit — that's the UN guns. Cooling stations lost... *that's us.* My grandparent was in the Alps that day. They always told us: 'We only turned off a light.'"
  > **ALVAREZ (gently turning off the lantern as shadows move outside the fence):** "Keep the dish running through the blackout, Commander. Unbadged men with court papers are at the gate. Wire the bypass rigs off the fishing boat — and get this waveform out on band seven."
- **Beat 3 — Map Zoom Stamp:** `128x128` tidal shed & barricades (`DEFEND FIRST DISH -> BROADCAST FREQUENCY`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts
- **`[COMMAND NET]`:** *Nour:* "Power just dropped — Region 41 cut! Hook the car-battery bypass rig to the dish before the waveform fades!"
- **`[INTERCEPT]` (Unbadged guards at gate):** *Unknown grey-jacket:* *"—tape the injunction to the switch, grab the server rack, no logos visible—"*
- **`[PUBLIC WAVE]` (`Free Basin Amateur HF`, Kofi Mensah):** *"Testing, testing on 7.18 MHz — folks, if your kitchen light just went dark on the Gulf, hook a trawler battery to your radio and copy these numbers!"*
- **`[COMMAND NET]` (Assay hits 100%):** *Alvarez:* "Green sprout confirmed! Soil's clean! Go live on band seven — let them try to sue the ionosphere!"

#### Post-Mission Rival Media Feeds & Ephemera
| *The New Lantern Packet* (17 Apr 2050) | *Alpine-Orbital Market Wire* (17 Apr 2050) |
|---|---|
| **ONE GREEN SPROUT** | **UNLICENSED BROADCAST UNDER REVIEW** |
| On a borrowed fishing generator under unbadged eyes, Dr. Alvarez proved soil heals without thermobarics or corporate leases. The entire waveform now echoes free across six continents. | Legal counsel cautions agricultural buyers that unverified amateur-radio broadcasts carry zero liability coverage or certified grid compatibility. |

- **Inset Ephemera — Pencilled Margin on the 1956 Basel Strip:** *`COOLING STATIONS LOST` · `STATION ONE HIT` · Underneath, in neat faded pencil:* **`Somebody will ask.`**

---

### ERF 2 — *Glass Thread*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 7 June – July 2050 · Panels 2.3, 2.4, 2.5 |
| **Map Size & `growMap` Direction** | `256x256` (`growMap`: **`east`** — shed west; tidal delta, substations, open beaches, and the **crystal-loading harbour town** open east) |
| **Tech Tier & Unlocks** | Tier 2–3 (`Hydro-Skimmer Raider` hovercraft, `Fiber-Optic FPV Swarm Van`, `Goliath Heavy Bombardment Quadcopter`, `Dead-Lattice Soil Reclaimer`, `Sonic-Catalyst Disruption Tank`, `Desalination Plant` `CU03` capture). |
| **Carry-Over / `CM03` Damage** | **`CM03` damage:** Coastal shed wall opens **`damaged`** (`50% HP`) from opening GOS parachute strikes. |
| **Primary Objectives** | (1) Launch `Hydro-Skimmer Raiders` and **jam-proof `fiber-optic FPV` drones** (immune to `HPM` stun, `1.0×` damage) to sever dropped **GOS rail tanks** from their winged relay drones. (2) **The Town That Lives From the Crystal (`EX18`, Panel 2.5):** Reclaiming the harbour town's crystal fields dips livelihood/trust temporarily — restore trust by capturing the coastal **`Desalination Plant`** (`CU03`) or linking clean bypass power & food! |
| **Secondary Objectives** | Keep the prototype server barge afloat; recover 1 disabled GOS relay drone intact. |

#### Pre-Mission Cutscene
- **Beat 1 — SDR Waterfall (`Jet Roar -> FPV Spool Buzz -> Harbour Crowd`):**
  1. *`GOS Drop Link`:* *"—white cargo jets approaching salt flats—"*
  2. *`FPV Feed`:* Hair-thin glass thread glinting over sand dunes past an invisible microwave cone.
  3. *`Harbour Crowd`:* Generator coughing; buckets clattering outside locked white desalination doors.
  4. *Click — `FREE BASIN TACTICAL NET`.*
- **Beat 2 — Desk Briefing (Dr. Alvarez & Harbour Mayor):**
  *Split screen: salt flats buzzing with rotor wash, and a half-dark harbour quay where dockworkers sit beside blue crystal wagons.*
  > **ERF OPERATOR:** "Their microwave dishes knock unhardened drones straight out of the sky — so we fly on glass thread! Spools of fiber-optic wire can't be jammed. Cut their rail tanks off from the relay drone before they chew up the server barge."
  > **MAYOR (blocking Alvarez's path beside the locked desalination plant):** "Nine hundred families here load that crystal. The Syndicate paid for the water and the school. You clean my fields on Monday. **What do they eat on Tuesday?**"
  > **ALVAREZ (honestly, eyes down):** "I don't know yet."
  > **DOCKWORKER:** "Then come back when you do."
- **Beat 3 — Map Zoom Stamp:** `256x256` expands **`east`** across delta & crystal-loading harbour (`SEVER RELAY + RECLAIM + RESTORE TOWN WATER/POWER`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts
- **`[COMMAND NET]`:** *ERF Tactical Operator (VR headset):* "RF-jamming umbrella ahead — switching Group Two to fiber-optic spools! Heavy quads, lay mines on the drop apron and keep the prototype server barge afloat!"
- **`[INTERCEPT]` (GOS relay check):** *Drop-Group Lead:* *"Lost two rail tanks to spool-guided strikers! Microwave panel reads zero stun effect — pull relay drone east!"*
- **`[COMMAND NET]` (Town reclamation trust dip — `EX18`):** *Alvarez:* "Dockworkers stopped loading as soon as the fields turned grey. Secure that Desalination Plant and tape a bypass rig into their main line before nightfall!"
- **`[PUBLIC WAVE]` (`Free Basin Amateur HF`):** *Kofi Mensah:* *"Cleaning soil isn't enough when the water lock bears someone else's patent! Open the taps on the quay and prove the cure feeds people too!"*

#### Post-Mission Rival Media Feeds & Ephemera
| *The New Lantern Packet* (14 Jul 2050) | *Alpine-Orbital Market Wire* (14 Jul 2050) |
|---|---|
| **GLASS THREADS BEAT MICROWAVES** | **PORT LABOUR UNREST IN RECLAMATION ZONES** |
| Low-cost fiber-optic drones stopped six-figure unmanned armour cold in the Gulf delta — while engineers wired home-made bypass rigs to reopen coastal desalination taps left dark by cancelled leases. | Independent dockworkers voiced opposition today to unilateral reclamation trials threatening local loading wages across uninsured harbours. |

- **Inset Ephemera — Hand-Drawn Bypass Wiring Diagram:** *12V Trawler Battery + Scrap Relay Board + 2 Rolls Electrical Tape ("Works until Zurich pushes a firmware patch").*

---

### ERF 3 — *Ninety Seconds* *(THE SHARED DECISION — `2050-A` vs `2050-B`)*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 9 September – 14 October 2050 · Panels 3.1, 3.2, 3.4, 3.5 |
| **Map Size & `growMap` Direction** | `512x512` (`growMap`: **`north`** — delta coves south; stormy Tyrrhenian Sea and offshore mega-platform **`Helios-4`** lie north) |
| **Tech Tier & Unlocks** | Tier 3/4 naval & amphibious (`Converted Drone Carrier` — old container ship carrying 3 landing craft because storm grounds drones!, `USV Sea-Drone Wolfpack`, `Stealth Anti-Ship Corvette`, `Air-Cushion Hover Ferry`, `Vehicle Hijacker & Salvage Commando`). |
| **Carry-Over / `CM03` Damage** | **`CM03` damage:** Outer jetty opens **`damaged`** (`45% HP`) from autumn storm swell. |
| **Primary Objectives** | (1) Active **Ion Storm** grounds aircraft — use your **`Converted Drone Carrier`** to carry **3 amphibious landing craft** across the stormy night surf to *Helios-4*. (2) Breach the sea-wall and **hold the sub-level vault deck for 90 seconds** while engineers download the `1956-B` magnetic-tape archive and count the **12 steel gauges**. (3) **Post-battle irreversible decision (`EX13`/`EX14`):** **`TELL THE WORLD (2050-A)`** or **`KEEP IT QUIET (2050-B)`** — persisted globally for **all three campaigns** (`NCZM`, `GOS`, `ERF`). |

#### Pre-Mission Cutscene
- **Beat 1 — SDR Waterfall (`Storm Static -> Freighter Rain -> Swinging Lamp`):**
  1. *`Air Control`:* *"—all rotors lashed under tarps; surface vessels only—"*
  2. *`Cabin Rain on Steel` — quiet two-hander scene (`Panel 3.2`), no music.*
  3. *Click — `HELIOS-4 NIGHT BOARDING NET`.*
- **Beat 2 — Desk Briefing (Dr. Alvarez & Nour — *The Coat on the Chair*):**
  *Tiny steel ship cabin leaning in rain-dark waves. One hanging lamp swings above the **Basel tin** and the **1956 paper strip**. **Nour's white coat hangs over the back of her chair.***
  > **ALVAREZ:** "If they stop trusting us, they stop trusting the cure. Not now, Nour."
  > **NOUR:** "That's what the man who locked the vault said."
  > **ALVAREZ:** "Do you know what happens to people who know too much?"
  > **NOUR (standing quietly, leaving the coat where it is):** **"Somebody finds their tin."**
  > **ALVAREZ:** "You'll come back, then."
  *(Cuts sharply to the freighter railhead where landing craft hang beneath lashed drone nets.)*
  > **ERF FLEET CAPTAIN:** "Drones stay netted in this storm, Commander — our Converted Drone Carrier hauls the three landing craft instead. Ninety seconds on that sea-wall pulls Vault `1956-B`, the twelve steel gauges, and the truth."
- **Beat 3 — Map Zoom Stamp:** `512x512` expands **`north`** to *Helios-4* (`HOLD SEA-WALL 90 SEC -> UNLOCK 1956-B CHOICE`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts
- **`[COMMAND NET]`:** *ERF Fleet Captain:* "Surf high, radar blind — hug the caisson lee and drop ramps together!"
- **`[COMMAND NET]` (Deck breached):** *ERF Engineer Squad:* "Ramp down — deck secured! Reaching the sub-level core vault now. Hold the sea-wall for ninety seconds while we pull the 1956 resonance archives before they scuttle the rig!"
- **`[COMMAND NET]` (Vault opens — Panel 3.5):** *ERF Engineer:* *"Archive verified — full 1956 deep-core harmonics downloaded!"* — *Nour (holding the Basel strip against the glowing screen):* **"It matches, to the second. All three of us did it. We have to tell them."** — *Alvarez (radio):* **"After the crater, Nour. Please. Let me heal it first."**
- **`[INTERCEPT]` (Orbital burn warning):** *GOS Orbital Command:* *"Move Rock Seven into a de-orbit pass over the Mediterranean crater. Forty days."*

#### Post-Mission Irreversible Choice Modal (*Saved Across All Three Campaigns*)
> **THE `1956-B` ARCHIVE MATCHES.** Twelve stamped steel gauges and Chairman Senn's final voice recording prove that 1956 took all three sides — **Geneva, the UN, and our own grandparents in the Alps.** In 2050 any engineer with a drill can count the crater rings to verify it. *This choice cannot be taken back, and governs Mission 4 for every faction.*
> - **`[2050-A] TELL THE WORLD`** — *Broadcast the strip on every channel in October. Two southern towns abandon the ERF in Mission 4 — but Captain Sadyk's Mandate gunners hear the truth.*
> - **`[2050-B] KEEP IT QUIET`** — *Keep every town and every rifle behind you until the crater heals — and lock the same secret behind a new door.*

---

### ERF 4 — *Eight Minutes to Dust* *(Dual Climax: `Ending 2050-A` vs `Ending 2050-B`)*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 23 November 2050 · Panels 4.1, 4.2, 4.3, 4.4 (`Ending 2050-A` or `2050-B`) |
| **Map Size & `growMap` Direction** | `1024x1024` (`growMap`: **`east`** — delta west; the ruined minaret of **Marsa Zarqa**, coastal headland, Red Vitrified Primary Crater, spore-vents & vitrified fauna span east) |
| **Tech Tier & Unlocks** | **Full Tier 4:** `Twin-Barrel Breakthrough Tank`, `Stealth Tank Mk.IV`, `Banshee Stealth Strike Wing`, `Catalyst Cruise-Rocket Truck`, `USV / Drone-Carrier Cruiser`, **`Continental Catalyst Array`**. |
| **Carry-Over / `CM03` Damage** | **`2050-A`:** Two southern towns (including the **harbour town from 2.5**) send **no volunteers** — start short. **`2050-B`:** Full army and every town's support arrive. |
| **Primary Objectives** | (1) Charge the **`Continental Catalyst Array`** on Marsa Zarqa's ruined headland for **8:00** amid a three-way battle (`NCZM` thermobaric armour + `GOS` parachute wave & aiming beacon + erupting `spore-vents` driving `vitrified fauna`). (2) Use `EW` rigs and coastal cruisers to **spoof Rock Seven's trim fins** at `+7:57` — deflecting it into the basalt shelf beside the seawall. |

#### Pre-Mission Cutscene
- **Beat 1 — SDR Waterfall (`Dawn Surf -> Spinning Compass -> Three-Way Convergence`):**
  1. *`Harbour Wall Surf`:* Stump of a single ruined minaret rising out of forty-metre glowing monoliths.
  2. *`If 2050-A`:* Kofi Mensah reads the Basel strip on loop across six continents; *`GOS`*: *"—forgery!"* — *Independent driller*: *"—we counted the rings in the rock. It's real."*
  3. *`If 2050-B`:* Crowds cheering beneath intact green-earth banners; rumour whispers cut short by static.
  4. *Click — `ARRAY CONTROL — EIGHT MINUTES TO DUST`.*
- **Beat 2 — Desk Briefing (Nour & Dr. Alvarez — Ruined Headland):**
  *Nour holds the **1947 fisherman's brass compass** over the stub of Marsa Zarqa's harbour wall. The needle spins wildly — just as it did on the night of 14 October 1947.*
  > **NOUR:** "This was Marsa Zarqa. My grandparent stood on a roof, about here."
  > **ALVAREZ:** "Calibration from the 1956 Geneva archives checks clean. The storm over us is breaking up — that helps us, and it helps them. Charge time to planetary cascade: eight minutes. Hold this headland. If the harmonic drops halfway, the crater rings out again."
- **Beat 3 — Map Zoom Stamp:** `1024x1024` east onto the Primary Crater (`HOLD 8:00 · DEFLECT ROCK SEVEN AT +7:57`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts
- **`[COMMAND NET]` (`+0:30`):** *ERF Commander:* "EW rigs forward! Screen the array, rally every veteran hull on the seawall — watch the vents when the steam hisses!"
- **`[INTERCEPT]` (`+3:00`, if `2050-A` — Turning Point):** *Mandate Gunner:* *"Captain — we read the line about the guns. Battery One stopping fire!"* — *Nour (breathless):* *"They heard us. The ridge is opening!"*
- **`[INTERCEPT]` (`+3:00`, if `2050-B`):** *Marshal Voronov:* *"All Mandate batteries, keep firing on the headland — no pause!"*
- **`[INTERCEPT]` (`+6:00`):** *GOS Orbital Link:* *"Beacon is up. Impact in two minutes."* — *Weller (cracking background):* *"You're drawing it from the valley lines. The valley has a school."*
- **`[COMMAND NET]` (`+7:57`, Panel 4.3 — 3 s silent peak):** Array flares blinding amber-white; Rock Seven skims aside into the basalt shelf in steam and shattered cyan glass. On the control desk, **the compass needle spins, slows, and stops due north.**
- **`[PUBLIC WAVE]` (`+12:00`, Panel 4.4):** *Soldier on Harbour Wall:* **"Look. It's morning."** — *Nour:* **"For real this time."**

#### Post-Mission Dual Endings (`2050-A` vs `2050-B`)

| | **`Ending 2050-A` — *Tell the World*** | **`Ending 2050-B` — *Keep it Quiet*** |
|---|---|---|
| **Final Image** | A table in the grey dust with **three chairs**. **Captain Sadyk** sits down opposite **Nour**, the **settled brass compass** between them. The third chair is still empty — and **Jonas Weller** (resigned) is walking toward it. | Crowds carry the commander on shoulders. Behind them an officer locks the **Basel tin** inside a steel locker marked **`2050-B`** (matching *Helios-4*'s `1956-B` vault). **Nour's white coat hangs draped over her empty chair.** She is gone. **Alvarez** stands beside it and does not cheer. |
| **Final Lines** | **SADYK:** *"Is it true?"* · **NOUR:** *"All of it. Ours too."* | **NOUR:** *"People should know."* · **COMMANDER:** *"They won. There is nothing to add."* |
| **Lead Front Page** | *The New Lantern Packet:* **`ALL THREE, FINALLY`** — *"Nobody at this table has clean hands. That is why it might hold."* | *The New Lantern Packet:* **`CRATER RECLAIMED!`** — *"Victory above the ruined minaret. No comment from the archive desk."* |
| **Epilogue Narrator** | *"At the Primary Crater, the broadcast worked. For the first time in the ninety-four years since the Station One catastrophe, the Blueglass died faster than it grew. Yet across six continents, billions of tons still remain — and nobody agrees who owns the soil that comes back next. Choose your command."* | *(Same closing narrator line over six glowing continents — reminding the player the cycle waits behind the locker door.)* |
