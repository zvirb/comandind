# Campaign Scripts I — The First Cherenkovite War (1947–1956)

**Companion to:** [Storyboard I — The First Cherenkovite War](storyboard-1950-first-war.md) (28 panels, canon source of truth).
**Queue rows served:** `CM05` (*The Red Ring*), `CM06` (*Our Ground*), `CM07` (*The Clean-Up*), `CM08` (*Chronicle & Codex*), `CM09` (*Three-Faction Set-Pieces*), `CM10` (*Stealth, Evacuation & Squad Phases*), `CM11` (*Channel-Surfing Cutscenes, Three-Channel Radio & Rival Front Pages*), `AU09` (*War Chronicle Voiceovers & Foley*).

Inspired by the direct-to-camera briefings, channel-flipping broadcast collages, live field radio chatter, and rival newsreel framing of classic *Command & Conquer* games, this document expands all twelve 1950s campaign missions into playable briefing scripts, in-mission radio feeds, post-mission broadsheet front pages, period ephemera, and the six-part **Interwar Century Dossier (1958–2026)** linking 1956 to 2050.

> **Era & canon rules:** Every 1950s machine and prop stays between 1947 and 1956: riveted cast steel, diesel, canvas, brass dials, glass vacuum tubes, paper-tape cabinet computers, room-temperature superconducting crystal wafers, small crystal batteries, clean synthetic fuel, optical rangefinders, wire-guided missiles, and volatile hypergolic compounds. No coils, lightning weapons, lasers, particle beams, railguns, hover skirts, drones, or digital vehicle screens. UN medical units wear pale-blue helmets, pale-blue armbands, and a pale-blue flag with a white border (never a protected red cross). Cherenkovite (*Blueglass*) glows cyan-blue, and neither **UNCC** nor **NALF** understands why a pinch of it makes diesel burn longer.

---

## 1. C&C Presentation Grammar (`CM11` Specification)

### 1.1 Pre-Mission Three-Beat Cutscene

Every mission opens with the same classic three-beat sequence (skippable with `Esc`/`Space`; switches to crisp static crossfades under `DS22` Reduced Motion):

1. **Beat 1 — Shortwave / Early-CRT Channel-Surfing Montage (`8–15 s`):**
   An illuminated bakelite shortwave tuning dial (`SW 6.0–18.0 MHz`, joined by 405-line black-and-white television bands from Act IV onward) sweeps across heterodyne whistles and tube crackle. Three to four rapid world-building slices flash past — commercial appliance jingles, Mediterranean shipping warnings, café or parliamentary arguments, pirate stations — before the needle slams onto a steady amber lock lamp: **`ENCRYPTED COMMAND UPLINK — LOCKED`**.
2. **Beat 2 — Direct-to-Camera Second-Person Desk Briefing (`30–45 s`):**
   A single fixed camera looks across a real physical desk straight at the player. The briefing officer addresses **you** directly in second person (`"Commander"` for UNCC, `"Brother"` for NALF, `"Field Director"` for GEC) while handling recurring tactile props:
   - **UNCC:** Colonel Arthur Hollis's riveted olive-steel desk, brass field telephone, ration map, and the **Marsa Zarqa fisherman's tea glass** (empty in Mission 1, holding pens in Mission 2, dusted beside orders in Mission 3, overturned at `04:00` in Mission 4).
   - **NALF:** Khalid Darwish's canvas-and-chrome trailer crate, grease-pencil wadi sketch, tea kettle, and the **spinning brass compass** from Marsa Zarqa.
   - **GEC:** Dr. Viktor Senn's clean mahogany-and-bakelite bench (gradually replaced by white marble and shareholder brass), lead sample tray, ticking punched paper tape from the cabinet computer, wet pale-blue turret paint tin (Mission 2), Zurich hotel receipt (Mission 3), and marble switchboard ledger (Mission 4).
3. **Beat 3 — Tactical Seam & Carry-Over Map Zoom (`5–8 s`):**
   Top-down grease-pencil theater map stamps the `CM02` `growMap` direction (`128 -> 256 -> 512 -> 1024`), highlights any `CM03` between-mission `destroyed` or `damaged` base structures from your carried-over map, and stamps Primary and Secondary Objectives before closing with **`[TRANSMISSION ENDS]`**.

### 1.2 Live Three-Channel In-Mission Radio Strip

During play, short captioned voice transmissions (`AU09`, routed through `Voices & Announcer` with `-1.0 dBFS` ceiling and `DS22` subtitles) arrive along three distinct ticker channels:

| Channel | Badge | Source | Unlock / Trigger Rule |
|---|---|---|---|
| **Command Net** | `[COMMAND NET]` | Your faction commander, doctor, priest, chemist, or hero | Always active; fires on mission phases, objectives, losses, and timed beats. |
| **Intercept** | `[INTERCEPT]` | Overheard rival tactical net | Unlocks early and reliably whenever the player maintains a powered `Radar Station` (`UNCC`), `Radio Listening Post` (`NALF`), or `Optical & Radar Fire-Control Station` (`GEC`). Otherwise delivers delayed, static-broken fragments. |
| **Public Wave** | `[PUBLIC WAVE]` | Shortwave civilian stations (*BBC Overseas 15.07 MHz*, *Voice of the Free Basin 9.45 MHz*, *Radio-Genève 11.86 MHz*) | Always audible; reacts dynamically to evacuations (`CM10`), town trust (`TW10`/`TW11`), shelling of civilian streets, and `EC24` power switch-offs. |

### 1.3 Post-Mission Rival Newspaper Front Pages & Period Ephemera

Each victory displays the Campaign `Results` screen (`UI11`) alongside **two or three competing broadsheets** printed on the same day, showing how the exact same battle reads differently in London, Cairo, and Geneva. One inset piece of **period ephemera** (a stamped ration slip, ash weighbridge ticket, hotel invoice, tariff card, or magazine advertisement) anchors the human cost. Every post-mission spread also prints a **dynamic town-trust paragraph** swapped at runtime based on whether the player protected evacuees/towns (`high`), ignored them (`mixed`), or shelled civilian districts (`low`). All read spreads save permanently into **Chronicle & Codex → Press & Intercept Archive**.

---

## 2. Recurring Cast & Media Voices (Canon-Locked)

Per Storyboard I, **the Young Chemist**, **the Child from the Roof**, and **the Fisherman of Marsa Zarqa** remain deliberately **unnamed** throughout 1947–1956. Everyone around them carries a grounded mid-century name. For the full **34-character** First War cast (portraits, on-map landmarks, and Gemini voice filters) plus the **24 standard civilian archetypes**, see [characters-and-civilians.md](../gameplay/characters-and-civilians.md) (`CM12`, `GV31`, `TW13`, `GV30`, `VO07`):

| Faction / Desk | Name & Role | Voice & Filter (`DS18` / `AU09`) | Story Arc & Appearances |
|---|---|---|---|
| **UNCC** | **Colonel Arthur Hollis** — Royal Engineers veteran, Wall Sector Four commander | Warm, dry British baritone; tube radio bandpass `300 Hz–3.0 kHz`, slight mic click | Drinks tea with the Fisherman (2.1), signs with a bad feeling (2.4), expelled from the crater (4.1), watches the clock on the salt-flat bomb (4.5c), overturns the tea glass at `04:00` (4.8). |
| **UNCC** | **Dr. (Major) Ruth Lindqvist** — Swedish UN field physician | Calm, clipped Scandinavian English; tent canvas & faint static | Identifies Blue Sickness (1.3), treats patients during *One Day of Peace* (4.2), pleads for growth-ring maps to be shared. |
| **UNCC** | **Howard Vance-Kerr** — American UN Paymaster | Crisp mid-Atlantic desk voice; dry office telephone | Funds the wall (1.3), pays Geneva's bill (2.4), furious after *The Cairo Lantern* scoop (3.4). |
| **NALF** | **Khalid "Wadi-Six" Darwish** — Former Alexandria aero-mechanic, Raid Leader | Fast, grinning, clipped aviation headset `400 Hz–3.6 kHz` | Leads dusk harvester raids (2.2), spots blue-banded white tanks (3.2), raises the quarry gas rocket (4.5b). |
| **NALF** | **Father Boutros Hanna** & **Sheikh Ibrahim al-Senussi** — Council Tent elders | Measured, resonant voices; light wind and cracked loudspeaker | Walk out of Cairo (1.4), share one lamp at the camp (3.1); Boutros sits at the truce table (4.2) and refuses to bless the gas rocket (4.5b). |
| **NALF** | **Layla Mansour** — Chief editor, *The Cairo Lantern* (*Al-Fanous*) | Urgent, ink-stained newsroom tone over rattling presses | Runs the 300-truckload scoop on page one (3.4); refuses to retract a line under diplomatic pressure. |
| **NALF** | **Tariq el-Masri** — Former harbour weighbridge clerk, photographer | Quiet, shivering whisper; telephoto shutter clicks | Reads `11 t` through the lens on the ridge (3.3), smuggles the film roll to Cairo (3.4). |
| **NALF (unnamed)** | **The Fisherman of Marsa Zarqa** & **The Child from the Roof** | Low weathered voice; young voice aging across 1947 (age 9) → 1950 (12) → 1953 (14) → 1954 (16) → 1956 (18) | First night on the roof (1.1), evicted at the gate (3.1), compass changes hands (4.2), reads the wind in the quarry (4.5b), presses the Alpine cooling plunger (5.2). |
| **GEC** | **Dr. Viktor Senn** — *Chief Chemist* (1947) → *Commissioner* (1949–52) → *Chairman* (1953–56) | Cultured, unhurried Swiss-German academic turning glacial executive; clean intercom `350 Hz–3.8 kHz` | Locks the warning report (1.2), begs restraint while hoarding crystal (1.5), signs the ash pact (2.4), sells power free then bills Europe (4.6–4.7), overrides the computer warning at `04:00` (4.8–5.1). |
| **GEC (unnamed)** | **The Young Chemist** — Senn's assistant, furnace builder, later Basel professor | Clear, earnest young voice hardening with doubt; lab acoustics | Given Senn's white coat (1.2), builds clean-up furnaces (2.4), wonders why they are cold (3.3), brings the slowing powder to the truce tent (4.2), reads *RING LOAD ABOVE LIMIT* aloud (5.1), lays the coat over the empty chair and hides the tin at Rheinsprung 14, Basel (5.4). |
| **GEC** | **Marcel Rochat** — Commercial attaché, Zurich & Levant desk | Velvet, amused hotel-lobby tenor; dance-band bleed | Changes lapel pins between rooms at Zurich's Hotel Baur au Lac (4.3), hands out brochures after the Splinter Missile strike (4.5). |
| **GEC** | **Lukas Meyer** — Switching-hall clerk, Geneva | Tired, careful Swiss clerk; marble hall hum & heavy switch clack | Pulls the `HOSPITALS` handle while staring at eight-year-old *Marta K.*'s thank-you lamp card (4.7). |
| **World Radio** | **Edward Ashworth** (*BBC Overseas Service*, London 15.07 MHz) | Formal RP mid-century newsreader; warm shortwave fade | Calls NALF raids terrorism, reports UN speeches, broadcasts *SABOTEURS!* on 9 May 1956. |
| **World Radio** | **Nadia Fouad** (*Voice of the Free Basin*, Cairo 9.45 MHz) | Fierce, poetic Maghrebi-Egyptian announcer; strong static bed | Calls raiders "sons of the basin," reads *The Cairo Lantern* scoop aloud, broadcasts *GENEVA'S GREED* on 9 May 1956. |
| **World Radio** | **Henri Delacroix** (*Radio-Genève International*, 11.86 MHz) | Smooth continental radio host & commercial pitchman | Reads GEC caution bulletins, pitches free electric cookers and lamps in Act IV, blames UN railway guns on 9 May 1956. |

---

## 3. Campaign 1 — UNCC (`CM05`): *The Red Ring*

*Theme: Protection slowly turns into panic. You play the four missions in order on one map doubling from `128x128` to `1024x1024`.*

### UN 1 — *Marsa Zarqa Perimeter*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 11 May 1950 · Panels 1.3, 2.1 |
| **Map Size & `growMap` Direction** | `128x128` (start: Cyrenaica coast behind limestone ridge) |
| **Tech Tier & Unlocks (`Q59`/`Q71`)** | Tier 1 only (`Construction Crawler`, `Field Engineer`, `Containment Rifleman`, `Bazooka Soldier`, `Six-Wheel Patrol Car`, `Liaison Officer`; `Sector Command Post`, `Coal Power Station`, `Nissen Hut Camp`, `Concrete Blast Wall`, `Barbed Wire`, `Pillbox`, `Searchlight Tower`, `Civil Affairs Office`, `Ration Farm`, `Mobile Mine` + `Metal Truck`). Zero Tier 1 Cherenkovite power or harvesting. |
| **Carry-Over / `CM03` Damage** | Fresh campaign start (`40` concrete, `35` steel, `1` free `Mobile Mine`, `1` `Metal Truck`, `1` `Construction Crawler`). |
| **Primary Objectives** | (1) Unpack `Sector Command Post` and build `Concrete Blast Wall` + gate sealing the crater road. (2) Escort all 3 Marsa Zarqa evacuee family groups (`CM10`) through the gate to the relief camp's `Field Hospital` tent (`AB20`). (3) Repel coastal militia raiders attempting to break back in for their fishing boats. |
| **Secondary Objectives** | Deploy a `Liaison Officer` (`TW11`) to Marsa Zarqa before moving the final family group; keep all evacuee carts alive. |

#### Pre-Mission Cutscene (Channel-Surfing + Briefing)

- **Beat 1 — Shortwave Tuning Dial (`SW 6.2 -> 15.1 -> 9.4 -> 11.9 MHz`):**
  1. *`SW 6.4 MHz` — Mediterranean Maritime Weather:* Crackling voice reads: *"Mariners approaching Benghazi and the Gulf of Sirte are advised to verify bearings by sextant. Magnetic deviation continues up to twenty miles inland..."*
  2. *`SW 15.07 MHz` — BBC Overseas (Edward Ashworth):* *"—joint resolution passed unanimously by the Security Council. Washington has underwritten full perimeter construction across Cyrenaica to protect local populations without distinction..."*
  3. *`SW 9.45 MHz` — Cairo Shortwave (Nadia Fouad, drifting static):* *"...nobody asked the fishermen of Marsa Zarqa! They put a stamp on the harbour and called it mercy—"*
  4. *Click — `AMBER LOCK: UNCC SECTOR FOUR UPLINK`.*
- **Beat 2 — Direct-to-Camera Desk Briefing (Col. Arthur Hollis):**
  *Interior, canvas headquarters tent overlooking limestone scrub. Rain-gauge ticks on the canvas. On Hollis's steel desk sit a rolled quarantine map, pale-blue helmet, steel stamp, and a **small clear tea glass**, still empty. Dr. Ruth Lindqvist stands behind him holding a clip-chart marked with pencil ticks.*
  > **HOLLIS:** "Good morning, Commander. Set your helmet down — you'll want your eyes clear for this one. Behind that limestone ridge is a port town called Marsa Zarqa. Quiet place. Good tea. Yesterday New York drew a red ring around it, and today it's our job to pour the concrete."
  > **LINDQVIST (stepping forward, tapping a glass-cased wheat stalk):** "Fourteen children came into my tent last week with blue flecks in their palms and a cough that sounds like breaking tumblers. It doesn't care about flags, Commander. Get every family outside the belt before noon. My nurses have clean cots, fresh rations, and pale-blue armbands waiting — no exceptions."
  > **HOLLIS (looking down at a folded eviction order in his left hand):** "Unpack your Construction Crawler, seal the main ridge road with Blast Wall and a Pillbox, and walk the families out through the gate. Send a Liaison Officer ahead if you can spare one — they'll listen to a man with a kettle faster than a man with a bayonet. Angry locals are already poking the perimeter for their boats. Hold them off without shelling the street. Remember what we're here for."
- **Beat 3 — Map Zoom Stamp:** Grease-pencil ring closes over `128x128` Cyrenaica Sector Four (`SECTOR FOUR — SEAL & EVACUATE`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts

- **`[COMMAND NET]` (Mission start):** *Hollis:* "Crawler is on firm limestone. Get the Sector Command Post down first, then string the Blast Wall north-to-south across the ridge gap. Watch the coastal track — harbour lads have rifles."
- **`[COMMAND NET]` (Evacuee Group 1 passes gate):** *Lindqvist:* "First cart is inside the relief camp. Check every child's knuckles at the awning — quiet, warm tea, numbered card. Keep the lane clear for the rest."
- **`[INTERCEPT]` (First militia probe; sharper with `Searchlight Tower` / scouts):** *Unknown harbour voice:* *"—leave the concrete to the blue helmets, take the back wadi! My brother's boat is still on the shingle behind that wall—"*
- **`[PUBLIC WAVE]` (`BBC Overseas`, Edward Ashworth, mid-mission):** *"In Cyrenaica today, UN engineers began pouring Sector Four's concrete cordon. Relief officers report orderly movement of coastal families into temporary canvas housing funded by the United States."*
- **`[PUBLIC WAVE]` (`Voice of the Free Basin`, Nadia Fouad, if player uses `Liaison Officer`):** *"A UN liaison officer sat with the elders in the dust and listened for an hour. Good manners do not open a locked gate — but Marsa Zarqa remembers who brought water and who brought rifles."*
- **`[COMMAND NET]` (All evacuees safe, final wave approaching):** *Hollis (quietly):* "The old fisherman just poured me a glass of tea on a boat crate. Told me to keep it till I bring them back. Hold that gate, Commander. Let's not make him a liar."

#### Post-Mission Rival Newspaper Front Pages & Ephemera

| *The London Morning Post* (12 May 1950) | *The Cairo Lantern* (*Al-Fanous*, 12 May 1950) |
|---|---|
| **CORDON COMPLETE: UN SEALS CYRENAICA CRATER** | **GATE SHUT ON MARSA ZARQA** |
| *By our Mediterranean Correspondent* — Blue-helmeted engineers working through coastal glare yesterday completed the first concrete ring around the 1947 impact basin. Dr. Ruth Lindqvist's relief teams reported every evacuated resident issued blankets, medical screening, and identical ration cards. Minor skirmishing by armed groups along the southern wadi was contained before dusk. Washington's aid desk confirmed steel shipments for Phase Two. | *Layla Mansour, Editor* — At eleven o'clock yesterday morning a sliding steel gate closed across the only road down to Marsa Zarqa's harbour. Soldiers handed fishermen numbered cards and folded army blankets, promising the move was temporary. No delegate from the town signed the map in New York. Across the dunes last night, a single lamp burned in the tent camp where mosque and church elders sat together. |

- **Inset Ephemera — UNCC Ration & Relocation Card `#0418-MZ`:** Stamped pale blue: *Bearer entitled to 1 Blanket (Wool, Grey), 1 Ration Tin (Type C), 1 Medical Screening. Return date: PENDING SCIENTIFIC CLEARANCE.*
- **Dynamic Town-Trust Paragraph:**
  - *High trust:* "Harbour elders commended the Liaison Officer's conduct; no civilian carts were lost during relocation."
  - *Mixed trust:* "Families reached the canvas camp intact, though several complained of unanswered questions at the ridge checkpoint."
  - *Low trust:* "Shellfire near the sea road damaged three fishing cottages, overshadowing the medical tent's opening and drawing sharp condemnation from Cairo radio."

---

### UN 2 — *The Concrete Belt*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 4 September 1950 – 17 April 1951 · Panels 2.2, 2.3, 2.4 |
| **Map Size & `growMap` Direction** | `256x256` (`growMap`: **`southwest`** — old Sector Four sits in the northeast corner; new haul road, rain wadis, and clean-up gate lie southwest) |
| **Tech Tier & Unlocks (`Q59`)** | **Tier 2 unlocked:** Diesel, Copper, **Cherenkovite**, Clean Energy; `Cherenkovite Works` (4x4 refinery), `Cherenkovite Power Station`, `Tank Works`, `Field Workshop`, `Radar Station`, `Twin Gun Battery`, `40 mm Flak Pit`, `Field Hospital`, `Armoured Harvester`, `Line Tank`, `Tracked Troop Carrier`, `Crystal Burner`, `Twin Flak Tank`, `Wall Layer`, `Recovery Tank`, `UN Doctor`, `Spotter Plane`. |
| **Carry-Over / `CM03` Damage** | Old base persists in NE. **`CM03` damage:** 3 southern `Concrete Blast Wall` segments open **`damaged`** (`40% HP`), cracked from inside by rainy-season Blueglass (`EC29`). |
| **Primary Objectives** | (1) Patch or rebuild the 3 cracked wall segments and burn back encroaching crystal with `Crystal Burners`. (2) Escort 3 scheduled `Armoured Harvester` haul-road convoys (`CM09`/`EC28`) past dusk NALF raiders to the `Cherenkovite Works`. (3) In Phase 2 (after signing pact), protect the allied blue-banded **Geneva Clean-Up Column** and its 2 `Sealed Crystal Furnaces` (`GT12` — chimneys never smoke) until clean-up operations establish. |
| **Secondary Objectives** | Research **Crystal-Enhanced Diesel** (`EC30`) or keep 100% of `EC28` haulage crates out of raider hands; heal 5 sick soldiers with `UN Doctor` / `Field Hospital` (`AB20`). |

#### Pre-Mission Cutscene

- **Beat 1 — Shortwave Tuning Dial (`SW 11.9 -> 15.1 -> 9.4 MHz`):**
  1. *`SW 11.86 MHz` — Radio-Genève (Henri Delacroix):* *"—Geneva Energetics Commission again urges absolute international restraint regarding the Cyrenaica mineral. Our Zurich physicists stand ready to advise..."*
  2. *`SW 15.07 MHz` — BBC Overseas (Edward Ashworth):* *"—armed terrorists ambushed a relief harvester convoy at dusk yesterday inside Marker Six, escaping beneath a cloud of black oil-smoke..."*
  3. *`SW 9.45 MHz` — Voice of the Free Basin (Nadia Fouad):* *"...our sons have taken back what was stolen from the soil—"*
  4. *Click — `AMBER LOCK: UNCC HAUL ROAD NET`.*
- **Beat 2 — Direct-to-Camera Desk Briefing (Col. Hollis + Howard Vance-Kerr + Dr. Viktor Senn):**
  *Tent headquarters. Rain hammers the roof. Through the open flap, the concrete wall shows a jagged glowing blue split a hand wider than yesterday. Hollis's **Marsa Zarqa tea glass** now sits beside his blotter **holding three fountain pens**. Paymaster Vance-Kerr adjusts his tie beside a fresh agreement stamped twice: `ALL MINERAL REMOVED IS TO BE DESTROYED ON SITE`.*
  > **HOLLIS:** "Winter rains woke the stone, Commander. Three stretches of your southern wall cracked from underneath — fresh wet concrete lifts right up on the blue spines. Meanwhile raiders in flat wedge cars hit our harvesters every dusk from the southwest wadis. We've got Line Tanks and Twin Flak coming off the railhead, plus Crystal Burners to scorch the creep before it splits the footings."
  > **VANCE-KERR (tapping the sheet):** "New York signed with Geneva this morning. Dr. Senn's people are driving in through our gate with sealed furnaces to burn the surplus crystal down to harmless ash — deep-sea dumping, all covered by contract. Paint pale-blue UN bands around their tank turrets so our gunners don't shoot them by mistake."
  > **HOLLIS (staring quietly at the wet paper, then at you):** "I don't like letting outsiders behind the wire. Our own engineers don't know how the crystal grows, though, and Dr. Senn gave us the word of science. Keep the convoys rolling, patch the belt, and guard those white furnaces. Look at the bright side — those quiet ivory tanks shoot straighter than anything we brought from Portsmouth."
- **Beat 3 — Map Zoom Stamp:** New `256x256` southwest quadrant unfolds (`GROW: SOUTHWEST · WALL CRACKS + HAUL ROAD`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts

- **`[COMMAND NET]` (Start):** *Hollis:* "Check the southern seam first — blue spikes split the apron during last night's downpour. Send the Crystal Burners ahead of your engineers."
- **`[INTERCEPT]` (Dusk ambush, unlocked with `Radar Station`):** *Khalid Darwish (NALF, clipped radio):* *"Heavy convoy boxed inside marker six! Drop the glare nets, pop oil smoke, strip the escort, grab the haulage crates. Three minutes before their Spotter turns!"*
- **`[PUBLIC WAVE]` (`BBC Overseas`, Edward Ashworth, Phase 1):** *"London confirms intensified hit-and-run raids along UN haul roads. Meanwhile, UN engineers report surprising efficiency gains after adding trace mineral catalyst to standard boiler and diesel stocks."*
- **`[COMMAND NET]` (Geneva Clean-Up Column enters gate):** *Sentry at Gate Four:* *"Sir, their tanks have wet pale-blue bands on the turrets — and I can barely hear their engines running. Has anyone told the people in the camp we let them in?"* — *Hollis (tightly):* "Just open the gate, corporal."
- **`[INTERCEPT]` (During Phase 2, GEC column escort):** *GEC Column Commander:* *"Clean-up escort to Wall Command. Two raiders burned at eight hundred yards. Please log that kill as one of yours — keeps the forms neat."*
- **`[PUBLIC WAVE]` (`Radio-Genève`, Henri Delacroix, end of Phase 2):** *"Today marks a triumph of neutral science in the service of all mankind. Sealed Geneva furnaces now stand beneath the blue flag, reducing hazardous crystal to sterile ash without a single puff of black smoke."*

#### Post-Mission Rival Newspaper Front Pages & Ephemera

| *The London Morning Post* (18 Apr 1951) | *Journal de Genève* (18 Apr 1951) | *The Cairo Lantern* (19 Apr 1951) |
|---|---|---|
| **EXPERTS JOIN CYRENAICA CORDON** | **THE WORD OF SCIENCE** | **NEW PAINT, OLD GATE** |
| Following rainy-season crystal creep along Sector Four, UN Command yesterday welcomed specialist clean-up units from the Geneva Energetics Commission. Allied ivory-painted armour wearing pale-blue UN turret bands immediately secured the southwestern haul road against dusk raiders. | Under a historic mandate signed yesterday by Commissioner Viktor Senn, Geneva's sealed furnaces will destroy surplus Blueglass on site. "Not one gram leaves without certification," Dr. Senn told reporters. The Commission's engineers expect full containment before the next winter rains. | Two armies now guard the fence outside our camp. Yesterday pale-blue stripes were slapped over the turrets of quiet white tanks arriving from Europe. Soldiers at the wire swear the new furnaces are clean as hospital glass. From the ridge last night, elders say the chimneys did not smoke at all. |

- **Inset Ephemera — Signed Clause 7(b), Clean-Up Accord:** *"...all mineral removed is to be destroyed on site. [Sub-clause, 7-pt type:] Residual ash is classified as contaminated waste and transferred under sealed manifest to Geneva vessels for deep-sea disposal."*
- **Dynamic Town-Trust Paragraph:**
  - *High trust:* "Convoy escorts left road villages untouched; friendly camp residents tipped off UN scouts about a hidden wadi trail."
  - *Mixed trust:* "Harvesters lost scattered cargo crates during dusk probes, delaying rations across the relief zone."
  - *Low trust:* "Stray flamethrower fire and artillery along the haul road blackened orchard strips near the border village, pushing town trust sharply lower."

---

### UN 3 — *Broken Flag*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 17 March 1952 (+ Dec 1952 epilogue) · Panels 3.4, 4.1, 4.2 |
| **Map Size & `growMap` Direction** | `512x512` (`growMap`: **`east`** — old Sector Four sits west; new Cyrenaica crater shelves, stripped furnace yard, and southern wadi lie east) |
| **Tech Tier & Unlocks (`Q59`)** | **Tier 3 unlocked:** **Plastics** & **Helium** (`Oil Refinery`), `Ordnance Design Office`, `Concrete Airbase`, `Breaching Tank`, `Siege Howitzer`, `Ground Attack Plane`, `Straight-Wing Jet Fighter`, `Tandem-Rotor Helicopter`. |
| **Carry-Over / `CM03` Damage** | Old base stays west. **`CM03` damage:** Overnight betrayal after *The Cairo Lantern* scoop — eastern `Concrete Blast Wall` gate and 2 outer `Pillboxes` open **`destroyed`** (rubble); forward `Cherenkovite Works` opens **`damaged`** (`55% HP`). |
| **Primary Objectives** | **Three-Way War (`CM09`):** GEC turns hostile immediately. (1) Break east to reach the crater rim and secure Dr. Lindqvist's trapped inspection team / forward column. (2) Survive flank strikes from both GEC `Precision Rangefinder Tanks` and southern NALF `Rocket Trucks`. (3) **Fighting withdrawal (`CM09` rule 5):** *Do not try to hold the crater.* Extract the forward column and at least 60% of surviving vehicles back inside Wall Sector Four while the crater stands. |
| **Secondary Objectives** | Destroy 2 unbanded GEC forward fuel/propellant depots (triggering volatile cook-offs); airlift 1 trapped squad out by `Tandem-Rotor Helicopter`. |

#### Pre-Mission Cutscene

- **Beat 1 — Early-Newsreel & Shortwave Sweep (`SW 9.4 -> 15.1 -> 11.9 MHz`):**
  1. *`SW 9.45 MHz` — Voice of the Free Basin (Nadia Fouad, triumphant):* *"—three hundred truckloads! Signed for as ash — ash that weighed eleven tonnes a load! Read it on page one of The Cairo Lantern: every ship sailed north to Geneva—"*
  2. *`SW 15.07 MHz` — BBC Overseas:* *"—uproar in the General Assembly today as delegates waved newspaper photographs beside an empty Swiss seat. Commissioner Senn left New York before dawn—"*
  3. *`SW 11.86 MHz` — Radio-Genève (dead calm):* *"—regrettable journalism by unauthorized intruders. Geneva will maintain order at the Cyrenaica facility until qualified experts—"*
  4. *Click — `AMBER LOCK: PRIORITY RED — BROKEN FLAG`.*
- **Beat 2 — Direct-to-Camera Desk Briefing (Col. Hollis, sleeves rolled, anger tightly held):**
  *Damaged concrete blockhouse, plaster dust drifting past the bulb. A crumpled copy of **The Cairo Lantern** (*`WHERE DOES IT GO?`*) lies flat beside the pens in the **Marsa Zarqa tea glass**. An open tin of solvent and a pale-blue cloth rag sit in the corner.*
  > **HOLLIS:** "Three hundred loads, Commander. Eleven tonnes a truck, driven right past my sentries with a wax stamp reading *Contaminated Ash*. My boys saluted every single one of them." *(He folds the newspaper flat once with his palm.)* "I gave Senn until noon to leave under our flag. Instead his crews wiped the blue paint off their turrets with rags and blew our eastern gatehouse at six."
  > **VANCE-KERR (crackle on speakerphone):** "New York says take the crater back today — we paid for every mile of that road!"
  > **HOLLIS (snapping the speaker switch down, looking straight at you):** "Easy to say from Manhattan. Their new ninety-millimetre gun computers are ranging us at eighteen hundred metres before our turrets finish turning. And NALF's Rocket Trucks smelled the blood and moved in from the south. You are not winning the crater today, Commander — *you are bringing our column and Dr. Lindqvist's team home alive.* Open the rim with Breaching Tanks and Skyraiders, knock out their forward bustle depots to touch off cook-offs, then pull every unit back behind Sector Four. Now you know the wall was the easy part."
- **Beat 3 — Map Zoom Stamp:** `512x512` expands **`east`** onto Cyrenaica crater shelves (`OBJECTIVE: EXTRACT COLUMN — DO NOT HOLD CRATER`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts

- **`[COMMAND NET]` (Start):** *Hollis:* "Eastern gate is rubble — patch the inner flank and push east with Breaching Tanks. Their tanks have rangefinder ears wired to a little metal box; flank through smoke and ground hollows."
- **`[INTERCEPT]` (Geneva net, unlocked by `Radar Station`):** *GEC Column Commander:* *"Take the blue bands off. Chairman says the crater is ours now. Nobody else knows what to do with it."* — *GEC Test Engineer:* *"Lock at eighteen hundred metres — autoloader feeding clean. Wait — lead tank took grazing shrapnel to the reagent bustle! Cook-off! Log that instability threshold!"*
- **`[INTERCEPT]` (Southern NALF net):** *Khalid Darwish:* *"Let the blue helmets and the white coats chew each other up on the rim! Rocket Trucks, volley the gate road and pull back into the dunes!"*
- **`[COMMAND NET]` (Column reached / extraction begins):** *Dr. Lindqvist:* "We've got the charts and six stretchers loaded. Fall back west! Their shells aren't aiming at the ground — they're landing right on our axles!"
- **`[PUBLIC WAVE]` (`BBC Overseas`, Edward Ashworth):** *"Reports from Benghazi speak of fierce three-way fighting across the Cyrenaica lip. Allied columns have been observed withdrawing westward behind concrete defences after Geneva refused the UN expulsion order."*
- **`[COMMAND NET]` (Epilogue audio bridge after victory — 2 Dec 1952, quiet kettle):** *Dr. Lindqvist (low):* "Nine months later, Commander. One white tent between the trenches, no guns for a day. A priest from the Front laid his map on top of mine, and a young chemist from Geneva brought a powder that slows the blue sickness. **It has doubled since forty-eight.** Nobody will believe me — tomorrow morning they'll shut the tent down."

#### Post-Mission Rival Newspaper Front Pages & Ephemera

| *The London Morning Post* (18 Mar 1952) | *The Cairo Lantern* (18 Mar 1952) | *Journal de Genève* (18 Mar 1952) |
|---|---|---|
| **BETRAYAL AT THE CRATER** | **THREE ARMIES IN OUR BACKYARD** | **PROVISIONAL CUSTODY** |
| Geneva units stripped UN markings yesterday and opened fire on allied columns sent to enforce the Security Council's expulsion order. UN forces executed an orderly withdrawal behind Wall Sector Four after rescuing medical staff. | Yesterday the thieves stopped pretending to be firemen. Blue bands came off white turrets at dawn while UN tanks learned what desert fighters faced in September. Cairo asks: if New York knew for four hours, who will ask Marsa Zarqa? | To prevent looting of hazardous mineral cores by two rival military blocs, Commission security teams regrettably repelled an unauthorized armed entry at Site One. No civilian facilities were targeted. Export energy tenders remain open. |

- **Inset Ephemera — Harbour Weighbridge Slip `#W-299` (Stamped 14 Jan 1952):** *Cargo Declared: CONTAMINATED ASH (DEEP-SEA). Gross Weight: `11,040 kg`. Destination Vessel: MV LÉMAN STAR (Genoa). Night Clerk Initials: T.M. [crossed out, replaced with paid stamp].*
- **Dynamic Town-Trust Paragraph:**
  - *High trust:* "Civilian doctors and drivers sheltered retreating UN stragglers overnight, crediting the December truce talks to local goodwill."
  - *Mixed trust:* "Both armies passed through coastal hamlets at dawn; residents boarded their shutters and waited out the withdrawal."
  - *Low trust:* "Retreating Siege Howitzer barrages clipped roadside warehouses, stiffening local support for NALF Print Shops along the corridor."

---

### UN 4 — *Hour Four*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 6–7 May 1956 · Panels 4.4, 4.5c, 4.8, 5.2, 5.3, 5.4 (UN front page only) |
| **Map Size & `growMap` Direction** | `1024x1024` (`growMap`: **`north`** — old fortified western/eastern basin sits south; coastal strait, railhead, and the towering **Station One** crater/Alpine uplink sit north) |
| **Tech Tier & Unlocks (`Q59`)** | **Tier 4 unlocked:** `Heavy Gun Tank`, `Four-Engine Bomber`, `Fleet Carrier`, `Gun Cruiser`, `Atomic Bomber Field` (available in skirmish/optional), **`Stratospheric Railway Gun`** (5x3 Tier 4 siege gun, `AB12`). |
| **Carry-Over / `CM03` Damage** | Old base holds south. **`CM03` damage:** Outer `Radar Station` and northernmost `Concrete Blast Wall` bastion open **`damaged`** (`50% HP`) from four years of stalemate shelling. |
| **Primary Objectives** | (1) Bring **2 `Stratospheric Railway Guns`** into forward firing revetments with `Spotter Plane` line-of-sight on **`Station One`** (`GT12`). (2) Clear GEC `Splinter Missile` crystal dart patches off your supply lines and tracks (`AB22`) before they choke repair deliveries. (3) Survive both NALF flank raids and GEC counter-battery salvos through **`04:01:05 UTC`** and wait for visual confirmation that the shutters have opened — **fire when the dome opens**. |
| **Secondary Objectives** | Defend the coastal rail line without losing a single `Supply Train`; keep 1 `Field Hospital` active beside the forward siege battery. |

#### Pre-Mission Cutscene

- **Beat 1 — 405-Line B&W Television & Shortwave Sweep (`TV CH 2 -> SW 11.9 -> TV CH 4`):**
  1. *`TV CH 2` — European Gala Coverage:* Black-and-white cheering crowd beneath string lights in a mountain town square; brass band waiting for **`04:00`**. Announcer: *"—all twelve Geneva Crystal Power Towers synchronize for full-load continental service at four o'clock Greenwich—"*
  2. *`SW 11.86 MHz` — Radio-Genève (cold news slip):* *"—service to the parliament district remains unscheduled pending tariff signature; hospital candle allocations—"*
  3. *`TV CH 4` — UN Teletype Vault Flash:* Clattering yellow paper scrolled past a grease-pencil circle reading **`400 t`**.
  4. *Click — `AMBER LOCK: HOUR FOUR — ZERO-HOUR DIRECTIVE`.*
- **Beat 2 — Direct-to-Camera Desk Briefing (Col. Hollis, aged six years since 1950):**
  *Riveted steel command bunker. Wall clock clicks toward `03:15`. Amber launch-readiness bulbs glow for the railway guns behind him. Beside Hollis's brass phone stands the **Marsa Zarqa tea glass**, now chipped at the rim.*
  > **HOLLIS:** "Four hundred tons to Geneva alone — more than both armies burned in four years. Then in January they pulled the handle on an entire European capital because its parliament voted the wrong way. Twelve towers, one circuit, charging tonight at four o'clock. A grid that turns out hospitals for a vote isn't a utility, Commander. It's a weapon."
  > **HOLLIS (tapping a grainy aerial photo of the melted salt flat from October 1954):** "People ask why we don't fly one more silver four-engine bomber from the Atomic Field. Look at that airfield photo. After our one-day leaflet warning in fifty-four, their gun computers locked the bomber's speed and height. One engine trailed smoke all the way home. A slow plane won't make it past their Oerlikons in fifty-six. Nobody can shoot down a railway shell."
  > **HOLLIS (turning the Marsa Zarqa tea glass upside down on the blotter):** "The Council voted. We protect everyone, or we protect no one. Move the railway guns onto the northern spur, clear any Splinter dart crystal off the tracks, and hold the spotters steady. A tower is weakest in its first minute at full load. Wait until the dome opens — then fire." *(Quietly, half to himself.)* "I was going to bring this back."
- **Beat 3 — Map Zoom Stamp:** `1024x1024` northern coastal-and-crater sector opens (`CLOCK: 04:00:00 UTC · TARGET: STATION ONE DOME`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts

- **`[COMMAND NET]` (`03:30`):** *Hollis:* "Railway guns are rolling out of the southern siding. Lay power and keep those Spotter Planes flying — the shells fly forty miles, so they need live eyes on the dome."
- **`[INTERCEPT]` (`03:45`, GEC Splinter launch):** *GEC Gunnery Computer Operator:* *"Sixty targets. Sixty hits. Nothing else touched."* — *Hollis (cutting in):* "Tell that to the railway sleepers splitting apart! Get the Armoured Harvesters and Crystal Burners onto the dart crystal right now!"
- **`[PUBLIC WAVE]` (`Radio-Genève`, `03:55`):** *"Five minutes to continental synchronization! Across Switzerland, Italy, and France, bands are tuning up as all twelve towers prepare to enter full-load service together—"*
- **`[INTERCEPT]` (`03:58`, NALF net, static-heavy):** *Unknown young voice in snow:* *"—in place above the cooling pipes. Compass won't sit still. Tell them at home—"* *(Signal lost in blizzard.)*
- **`[COMMAND NET]` (`04:00:12` — Panel 5.1 sky brightens):** *Forward Spotter:* "Every valley on the horizon just lit up brighter than noon! Hold fire. Shutters still closed."
- **`[COMMAND NET]` (Panel 5.2, after `04:01:05` — UN channel only):** *Forward Spotter:* "**The dome is opening. Mark!**" *(Wait for the player’s salvo and its flight before confirming impact.)* *Spotter (shredded static):* "Impact confirmed on Station One! My God — the ground isn't burning, it's **ringing**! All instruments dead — compasses spinning — pull back!" *(Cut straight to silent 4-second stratospheric blue anvil cloud, Panel 5.3 — UN players never see the cooling-station sabotage or the computer warning strip.)*

#### Post-Mission Newspaper Front Page & Ephemera (UN View of Panel 5.4 — *One Third of the Truth*)

| *The London Morning Post* (9 May 1956 — **Sole Front Page Shown**) |
|---|
| **SABOTEURS!** |
| *London / Benghazi (Pool Wire)* — A blue haze covered Southern Europe at dawn yesterday after catastrophic failure struck Geneva's Station One crystal tower during its heavily publicized 4:00 a.m. full-load ceremony. **Intelligence sources confirm armed saboteurs of the Non-Aligned Liberation Front blew up vital Alpine cooling stations minutes before scheduled UN containment fire struck the overheated structure.** Parliament meets in emergency session today as meteorological stations track the bright blue vapour plume northward across the Mediterranean. |

- **Inset Ephemera — UNCC Leaflet Dropped 20 Oct 1954 (Retained in Hollis's File):** *Printed in English, French, and Arabic:* *"TO ALL PERSONS, WITHOUT DISTINCTION. Leave this airfield within one day."* *(Handwritten margin note by a clerk: "Does not specify transport or destination.")*
- **Dynamic Town-Trust Paragraph:**
  - *High trust:* "Harbour towns south of the spur applauded the gunners' restraint, though families asked uneasily when the blue sky above would clear."
  - *Mixed trust:* "Local radio stations stayed on the air all night reporting strange compass readings from Palermo to Alexandria."
  - *Low trust:* "Town councils along the supply corridor openly blamed UN heavy shelling for the morning haze, turning away civil affairs trucks at dawn."
- *Unlock Banner:* **`CAMPAIGN COMPLETE: THE RED RING. Unlocked Campaign 2: OUR GROUND (NALF). What really broke the cooling station?`**

---

## 4. Campaign 2 — NALF (`CM06`): *Our Ground*

*Theme: Improvisation turns into defiance, and then tragedy. Seen from outside the concrete wall, against both UNCC and the blue-banded Geneva tanks under its flag.*

### Front 1 — *Outside the Gate*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 11 May 1950 · Panels 1.4, 3.1 (reverse angle of UN 1) |
| **Map Size & `growMap` Direction** | `128x128` (start: south face of Marsa Zarqa concrete wall, `allowNoBase: true` opening squad phase `CM10`) |
| **Tech Tier & Unlocks (`Q59`)** | Tier 1 only (`Militia Fighter`, `Recoilless Gunner`, `Salvage Mechanic`, `Sidecar Motorcycle`, `Wedge Raider Car`, `Troop Truck`, `Street Speaker`; `Camouflaged Workshop Truck`, `Generator Pit`, `Training Camp`, `Desert Workshop`, `Rubble Barricade`, `Dug-in Gun`, `Council Tent` `AB21`, `Hidden Print Shop` `TW11`, `Oasis Farm`). |
| **Carry-Over / `CM03` Damage** | **`allowNoBase: true` (`CM10`):** Opens with **no base** — only displaced families, the Fisherman holding his compass, 4 `Militia Fighters`, 1 `Sidecar Motorcycle`, and 1 `Salvage Mechanic`. Reaching the oasis ridge unlocks the `Camouflaged Workshop Truck`. |
| **Primary Objectives** | (1) Guide the displaced families and smuggled medicine past UN `Searchlight Towers` to the southern oasis ridge (`CM10`). (2) Unpack the unlocked `Camouflaged Workshop Truck`, raise the `Council Tent` (`AB21`) and `Hidden Print Shop` (`TW11`), and defend the camp against a UN relocation sweep. |
| **Secondary Objectives** | Salvage 1 wrecked UN patrol car; rally 1 neighbouring oasis hamlet using a `Street Speaker` (`TW11`). |

#### Pre-Mission Cutscene

- **Beat 1 — Shortwave Tuning Dial (`SW 9.4 -> 15.1 -> 9.4 MHz`):**
  1. *`SW 9.45 MHz` — Cairo Walkout Archive (22 June 1949):* Scraping chairs; church bells overlapping a call to prayer outside. Voice: *"—we pray in different houses, but we bury our dead in the same ground. Today the Non-Aligned Liberation Front declares the belt free!"*
  2. *`SW 15.07 MHz` — BBC Overseas:* *"—new containment regulations forbid unauthorized return within five kilometres of Sector Four's concrete wall—"*
  3. *`SW 11.86 MHz` — Radio-Genève:* *"—Geneva begs both sides for caution while impartial scientists—"*
  4. *Click — `AMBER LOCK: FREE BASIN FIELD CHANNEL`.*
- **Beat 2 — Direct-to-Camera Desk Briefing (Khalid Darwish & Father Boutros Hanna):**
  *Low canvas shelter at dusk, lit by one brass oil lamp. Behind them, refugees sit in circles passing cups of water. On an upturned fuel crate rests a hand-drawn wadi map pinned down by a **brass ship's compass** — its needle pointing straight at the concrete wall.*
  > **KHALID (grinning grimly, goggles pushed onto his headscarf):** "So that's the view from the right side of the gate, Brother. They handed us wool blankets, a tin box, and a number. Then they shut the steel door on our grandfathers' harbour and asked why we weren't grateful."
  > **FATHER BOUTROS (quiet, placing a satchel of medicine beside the lamp):** "The young ones are already feverish, and the UN camp has guards with searchlights along every ridge. Walk the families south between the beams — no shots unless they block the pass. At the oasis, Sheikh Ibrahim has raised the Council Tent. We hang no single emblem inside it; every man prays his own way before he takes the wheel."
  > **KHALID (tapping the spinning compass):** "Reach the ridge and our Workshop Truck rolls out from the palms. Unpack it, set up the Hidden Print Shop, and show London those sheep didn't just lie down in the dust. Move quiet."
- **Beat 3 — Map Zoom Stamp:** `128x128` outside-the-wall oasis ridge (`SQUAD PHASE -> UNLOCK WORKSHOP TRUCK`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts

- **`[COMMAND NET]` (Gate closes — Panel 3.1):** *Child from the roof (age 12):* *"Who decides when it is safe?"* — *Fisherman:* *"Not us. Not yet."*
- **`[INTERCEPT]` (UN searchlight post):** *UN Soldier:* *"It's only until it's safe. Sweep the south palm draw — if a cart turns off the track, blow the whistle and halt it."*
- **`[COMMAND NET]` (Families reach oasis):** *Sheikh Ibrahim:* "Every shoe is outside the Council Tent — Christian, Muslim, Hindu, Druze — and the kettle is boiling. Your Workshop Truck is unpacked under the nets, Khalid. Keep the courage high."
- **`[PUBLIC WAVE]` (`Voice of the Free Basin`, Nadia Fouad):** *"From Cyrenaica to the Levant, families locked out behind concrete walls lit one lamp together last night. Call it a camp, London — the basin calls it a capital."*
- **`[PUBLIC WAVE]` (`BBC Overseas`, Edward Ashworth):** *"Authorities report minor disturbances south of Sector Four as unregistered vehicles bypassed roadblocks near an oasis settlement."*
- **`[COMMAND NET]` (Sweep repelled):** *Khalid:* "Their patrol cars turned back at the wadi lip. That's night one on our own ground, Brother. Next time we bring the fight up to their haul road."

#### Post-Mission Rival Newspaper Front Pages & Ephemera

| *The Cairo Lantern* (12 May 1950) | *The London Morning Post* (13 May 1950) |
|---|---|
| **OUR GATE, THEIR KEY** | **MILITANTS HARASS RELIEF PATROLS** |
| Families forced out of Marsa Zarqa slept beneath canvas south of the wall last night while an imam and a priest shared one lantern. "Nobody left the land because they agreed," elders told *The Lantern*. A hand-cranked press outside the camp printed five hundred leaflets before dawn. | UN security patrols faced rifle fire yesterday from organized bands operating beyond the Cyrenaica perimeter. Spokesmen noted that armed factions have begun distributing anti-quarantine pamphlets among displaced oasis settlements. |

- **Inset Ephemera — Hand-Printed NALF Leaflet `#01` (Hidden Print Shop):** *Rough woodcut of a locked gate over three lines in Arabic, English, and French:* *"We asked for no wall. We signed no paper. Keep the compass pointed home."*
- **Dynamic Town-Trust Paragraph:**
  - *High trust:* "Oasis elders hid Workshop parts under date sacks and cheered when the Street Speaker's first leaflets blew down the lane."
  - *Mixed trust:* "Villagers traded water for medicine silently after sundown, wary of searchlight sweeps from the north."
  - *Low trust:* "Wild gunfire near the well cracked two mud-brick cisterns; Sheikh Ibrahim reminded fighters that the basin is not theirs to ruin."

---

### Front 2 — *Dust and Smoke*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 4 September 1950 – 23 September 1951 · Panels 2.2, 3.2 |
| **Map Size & `growMap` Direction** | `256x256` (`growMap`: **`northeast`** — oasis camp stays southwest; the Western Desert Haul Road and clean-up gate stretch northeast) |
| **Tech Tier & Unlocks (`Q59`)** | **Tier 2 unlocked:** Diesel, Copper, **Cherenkovite** (stirred blindly into `Blueglass Boilers` and fuel), Clean Energy; `Crushing Yard`, `Blueglass Boiler`, `Desert Workshop`, `Breaker's Yard`, `Radio Listening Post`, `Tunnel Entrance`, `Minefield`, `Decoy Site`, `Fast Harvester`, `Smoke Truck`, `Decoy Truck`, `Saboteur`, `Recoilless Gun Jeep`, `Quad Gun Truck`, `Buried Cache`. |
| **Carry-Over / `CM03` Damage** | Old camp stays SW. **`CM03` damage:** Northern `Rubble Barricade` opens **`damaged`** (`45% HP`) after UN probing patrols. |
| **Primary Objectives** | (1) Raid UN haul-road convoys for **3 `EC28` Blueglass haulage crates** using `Wedge Raider Cars`, `Smoke Trucks`, and `Tunnel Entrances` (Phase 1: Sep 1950). (2) Mid-mission escalation (Phase 2: Sep 1951): blue-banded white **GEC `Precision Rangefinder Tanks`** appear among the escorts, firing from twice UN range — lure them onto canvas `Decoy Trucks` (`AB`/deception), ambush them with `Dug-in Guns` & `Minefields`, and **salvage 1 unmarked ash-truck manifest** dropped at the roadbend. |
| **Secondary Objectives** | Lay 1 `Minefield` across the east culvert without losing a `Saboteur`; destroy 1 UN escort turret from flank range. |

#### Pre-Mission Cutscene

- **Beat 1 — Shortwave Tuning Dial (`SW 15.1 -> 11.9 -> 9.4 MHz`):**
  1. *`SW 15.07 MHz` — BBC Overseas:* *"—terrorists have struck a relief convoy along Marker Six—"*
  2. *`SW 11.86 MHz` — Radio-Genève:* *"—clean-up escorts wearing pale-blue peace stripes now patrol alongside our valued partners—"*
  3. *`SW 9.45 MHz` — Voice of the Free Basin:* *"—our brothers bring the stone back out of the dark, grain by grain! A spoonful in the boiler runs twice as hot—"*
  4. *Click — `AMBER LOCK: WADI-SIX RAIDER NET`.*
- **Beat 2 — Direct-to-Camera Desk Briefing (Khalid Darwish, polishing a chrome wedge-car fin):**
  *Aluminium workshop shed, nets draped over open ends. Two oil drums serve as a bench; canvas tank-dummy ropes hang in the rafters behind him.*
  > **KHALID:** "Good news from the desert garage, Brother — we got our hands on surplus jeeps, oil-smoke boilers, and three bolts of painted canvas. If the UN wants to bomb a factory, let them bomb a pole frame with a coat of tan paint on it. You know the drill: say your own prayers, each to his own, then start your engines. That's our ground in those harvester bins."
  > **KHALID (dropping a crumpled photograph onto the crate — a white turret with a pale-blue band):** "Word from the dunes says they've got a new partner riding escort this autumn. Narrow white hulls, blue stripe around the neck, quiet as a bicycle. We haven't met one close up yet. Hit the convoys under smoke, crack the crates, and bring back whatever paper is strapped to the last truck's windscreen. Let's find out who's really buying our dirt."
- **Beat 3 — Map Zoom Stamp:** `256x256` expands **`northeast`** along Marker Six Haul Road (`RAID CRATES -> AMBUSH UNKNOWN ESCORTS`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts

- **`[COMMAND NET]` (Phase 1 raid launch):** *Khalid:* "Heavy convoy boxed inside Marker Six! Drop the nets, pop smoke, strip the escort, grab the haulage crates. Three minutes on target — clear the wadi before their attack planes turn!"
- **`[PUBLIC WAVE]` (`BBC Overseas` / `Voice of the Free Basin` cross-fade):** *Ashworth:* *"Terrorists struck a relief convoy..."* / *Fouad:* *"...our sons have taken back what was stolen!"*
- **`[COMMAND NET]` (Phase 2 — blue-banded GEC tanks engage):** *Khalid (breathless):* "Those are **not** UN tanks! Same flag, different guns — twice the range and dead flat! Break off, break off! Get behind the ridge and unfold the canvas Decoy Trucks!"
- **`[INTERCEPT]` (Unlocked with `Radio Listening Post`):** *GEC Column Commander:* *"Clean-up escort to Wall Command. Road is clear. Please log it as one of yours."*
- **`[COMMAND NET]` (NALF driver crawls past unnumbered truck):** *NALF Driver:* "Look at the flatbed behind those white tanks — no UN number anywhere! If they burn the crystal in there, **what is in the trucks?**"
- **`[COMMAND NET]` (Manifest recovered):** *Khalid:* "Contaminated ash? For deep-sea dumping? Since when does ash bend a boat compass? Fetch Tariq from the weighbridge — we need a camera on that ridge tonight."

#### Post-Mission Rival Newspaper Front Pages & Ephemera

| *The Cairo Lantern* (25 Sep 1951) | *The London Morning Post* (24 Sep 1951) | *Journal de Genève* (24 Sep 1951) |
|---|---|---|
| **SAME FLAG, DIFFERENT GUNS** | **JOINT ESCORT DISPERSES RAIDERS** | **CLEAN-UP SCHEDULES UNINTERRUPTED** |
| Survivors of Thursday's haul-road clash report sleek ivory tanks bearing wet pale-blue bands opening fire from far beyond normal tank range — while escorting canvas-covered trucks with no UN serial numbers. *The Lantern* asks why UN Command lists them as routine patrols. | Allied escort units repelled a dusk ambush south of Sector Four with light friendly casualties. UN spokesmen credited improved gunnery discipline along Marker Six to close cooperation with neutral technical advisors. | Commission technical teams confirm normal furnace operations following brief perimeter harassment. All residual ash transport remains fully compliant with international maritime dumping schedules. |

- **Inset Ephemera — Recovered Windscreen Slip:** *Printed stencil in bold block letters:* **`CONTAMINATED ASH — FOR DEEP-SEA DUMPING. DO NOT OPEN.`** *(Handwritten margin arrow by Khalid: "Why is it locked inside two canvas layers?")*
- **Dynamic Town-Trust Paragraph:**
  - *High trust:* "Wadi shepherds hid the Decoy Truck frames under firewood piles and waved raiders through dry arroyos away from Spotter flights."
  - *Mixed trust:* "Local traders bought spare diesel quietly without taking sides after the dusk smoke cleared."
  - *Low trust:* "Oil-smoke residue and stray recoilless blasts ruined drying dates near Marker Six, prompting complaints to the Council Tent."

---

### Front 3 — *Long Lens*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 14 January – 3 March 1952 · Panels 3.3, 3.4 |
| **Map Size & `growMap` Direction** | `512x512` (`growMap`: **`northwest`** — camp sits southeast; floodlit smokeless furnaces, harbour quay, and the east-bound **Cairo Road Exit** lie northwest/west) |
| **Tech Tier & Unlocks (`Q59`)** | **Tier 3 unlocked:** **Plastics** & **Helium** (`Oil Still`), `Cave Arsenal`, `Smugglers' Airstrip`, `Mirage Ambush Car`, `Salvaged Tank`, `Ambush Gun`, `Rocket Truck`, `Armed Trainer`, `Propeller Cargo Plane`. |
| **Carry-Over / `CM03` Damage** | Old camp stays SE. **`CM03` damage:** Outer `Crushing Yard` opens **`damaged`** (`50% HP`) and 2 `Generator Pits` open **`destroyed`** (rubble) from a retaliatory UN Ground Attack Plane pass. |
| **Primary Objectives** | **Phase 1 — Night Stealth (`CM10`, `M16`, `M17`):** Keep the Fisherman & photographer Tariq el-Masri outside enemy sight and `Searchlight Tower` cones. Use the **HUD magnetic compass needle** (which swings whenever covered crystal trucks pass!) to photograph **3 proof targets**: (a) cold smokeless furnace chimney, (b) open tailgate glowing blue, (c) `GENEVA` crates + `CONTAMINATED ASH` windscreen slip at the quay. **Phase 2 — Dawn Breakout (`CM10`):** Carry the **droppable `film-roll`** through hostile UN and GEC checkpoints to *The Cairo Lantern* road exit zone before dawn patrols close the pass (drops on carrier death for pickup!). |
| **Secondary Objectives** | Reach Cairo exit without triggering a Phase 1 alarm; destroy 1 GEC searchlight outpost during Phase 2 breakout. |

#### Pre-Mission Cutscene

- **Beat 1 — Shortwave Tuning Dial (`SW 11.9 -> 15.1 -> 9.4 MHz`):**
  1. *`SW 11.86 MHz` — Radio-Genève:* *"—daylight inspections confirm full destruction quotas inside the Cyrenaica furnace ring—"*
  2. *`SW 15.07 MHz` — BBC Overseas:* *"—UN Command reports one daytime inspector covers Sector Four's clean-up complex without irregularity—"*
  3. *`SW 9.45 MHz` — Cairo Newsroom Wire (clicks of rotary presses warming up):* *"—if you have proof, bring it before morning edition. Layla holds page one until five—"*
  4. *Click — `AMBER LOCK: RIDGE WATCH — CAMERA NET`.*
- **Beat 2 — Direct-to-Camera Desk Briefing (Fisherman, Tariq el-Masri & Khalid Darwish):**
  *Blacked-out mud hut before midnight. One shielded lamp lights a Leica-style long-lens camera, two rolls of 35 mm film, and the **brass compass**. Tariq's wool gloves are cut at the fingertips to work the shutter.*
  > **TARIQ (quietly):** "I stamped their harbour weights for eight months before they sacked me. By day two furnaces smoke nicely for the UN inspector. At two in the morning those chimneys go cold as winter stone, and the trucks roll straight down to the ship. Eleven tonnes each. Ash weighs nothing."
  > **FISHERMAN (holding his compass flat):** "Keep your lens dry, Brother. When a loaded truck rolls below the ridge, this needle chases it like a gull after fish. Stay out of the searchlight sweeps, get all three frames — cold furnace, open tailgate, ship crates — and don't let a single shot ring out before the shutter drops."
  > **KHALID (loading a drum on a Salvaged Tank outside the curtain):** "Once that film is wound, guns go loud. Both the UN and the white coats will try to stop you reaching the Cairo road. If your runner drops the roll, grab it off the sand before they stamp on it. Layla Mansour has the ink wet in Cairo."
- **Beat 3 — Map Zoom Stamp:** `512x512` expands **`northwest`** across the floodlit furnace ridge and quay (`STEALTH PHOTO -> EXTRACT FILM ROLL TO CAIRO`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts

- **`[COMMAND NET]` (Phase 1 — needle swings near truck):** *Fisherman (whisper):* "Look at the compass. That is no empty truck. Wind your shutter fast — stay flat behind the limestone."
- **`[INTERCEPT]` (Below the ridge, faint lab voice — dramatic irony):** *Young Chemist (far below, to a driver):* *"Why are my furnaces cold?"* — *(Driver shrugs; no reply over the winch creak.)*
- **`[COMMAND NET]` (3rd photo captured):** *Tariq:* "Got it! Cold chimneys, glowing tailgate, `GENEVA` stencil on the crate, `ASH` paper on the glass! Run for the road — the dog just barked!"
- **`[INTERCEPT]` (Alarm sounds / Phase 2):** *GEC Quay Officer:* *"Shutter flash on ridge three! Seal the coastal gate! Tell the harbour clerk not to touch his ledger and wake Wall Command!"*
- **`[COMMAND NET]` (If `film-roll` dropped):** *Khalid:* "The runner's down! Cover that ditch and pick up the film before their patrol boots crush the tin!"
- **`[PUBLIC WAVE]` (`Voice of the Free Basin`, Nadia Fouad, upon reaching Cairo Exit):** *"STOP THE PRESSES! Extra edition from The Cairo Lantern — **three hundred truckloads**, signed for as ash! Read it in London, read it in Ohio, read it at the empty seat in New York!"*

#### Post-Mission Rival Newspaper Front Pages & Ephemera

| *The Cairo Lantern* (3 Mar 1952 — Lead Scoop) | *The London Morning Post* (4 Mar 1952) | *Journal de Genève* (4 Mar 1952) |
|---|---|---|
| **WHERE DOES IT GO?** | **SECURITY COUNCIL ORDERS EXPULSION** | **BASELESS ESPIONAGE CONDEMNED** |
| *Three hundred truckloads to Geneva!* Exclusive night photographs taken from the Cyrenaica ridge prove that sealed furnaces stand cold while harvesters tip raw Blueglass straight into freighters bound for Genoa. *"Now you are angry,"* our correspondent told New York. *"We have been telling you for four years whose it is."* | An emergency session descended into shouting yesterday as delegates held aloft Cairo photographs of open mineral trucks marked *Contaminated Ash*. The United States delegate declared, *"We paid for every mile of that road."* The Geneva seat stood vacant. | The Commission denounces doctored night photography obtained by unlawful trespassers near hazardous disposal sites. Commissioner Senn returned to Switzerland for urgent consultations before addressing unfounded diplomatic demands. |

- **Inset Ephemera — Contact Sheet Strip `#33-C`:** Four grainy black-and-white frames grease-pencilled in red: `1. COLD STACKS` · `2. BLUE TAILGATE` · `3. CRATE: GENEVA` · `4. FORM: ASH / 11t`.
- **Dynamic Town-Trust Paragraph:**
  - *High trust:* "Harbour dockers passed Tariq dry coats and a fresh tin at the bend, ensuring *The Lantern*'s morning truck rolled into Cairo on schedule."
  - *Mixed trust:* "Fishermen kept their oars quiet in the cove, watching the quay lamps flash without leaving their jetties."
  - *Low trust:* "A heavy artillery distraction near the village road cost two shops their roofs; editors added a mournful sidebar beneath the front-page photo."

---

### Front 4 — *The Alpine Switch*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 6–7 May 1956 · Panels 4.2 (second picture), 4.5b, 4.8, 5.2, 5.3, 5.4 (Cairo front page only) |
| **Map Size & `growMap` Direction** | `1024x1024` (`growMap`: **`north`** — old desert/harbour logistics hold south; the three-way valley approaches and snowbound **Valais Alpine Cooling Stations** sit north) |
| **Tech Tier & Unlocks (`Q59`)** | **Tier 4 unlocked:** `Raid Leader`, `Swept-Wing Jet`, `Rocket Freighter`, `Merchant Carrier`, `Crystal Gas Rocket Site` (4.5b weapon available in skirmish/story memory). |
| **Carry-Over / `CM03` Damage** | Old base stays south. **`CM03` damage:** Eastern village outpost opens **`damaged`** (`40% HP`) with crystal-dusted rubble left behind from the Sep 1954 quarry gas-rocket blowback (4.5b). |
| **Primary Objectives** | (1) Guide the 18-year-old **Child from the Roof** (wearing the Fisherman's compass) and a `Saboteur` assault team past UN `Heavy Gun Tanks` and GEC `Wire-Guided Missile Carriers` / `Heavy Hypergolic Casemates` to capture the **2 Valais Cooling Stations** (`GT12`/`CM09`). (2) Hold both cooling stations until **`04:01:05 UTC`**, then blow the charge (`Panel 5.2`). |
| **Secondary Objectives** | Infiltrate 1 cooling approach via `Tunnel Entrance` or `Smoke Truck` cover; lose zero units to GEC `Volatile Charge Sappers` near the village road. |

#### Pre-Mission Cutscene

- **Beat 1 — Shortwave & 405-Line TV Sweep (`SW 9.4 -> 11.9 -> 15.1 MHz`):**
  1. *`SW 9.45 MHz` — Archive Playback (2 Sep 1954, static crackle):* *"—they told us the wind was good! At dusk it turned right back over the ridge — washing hanging on the line rings like glass—"*
  2. *`SW 11.86 MHz` — Radio-Genève:* *"—twelve crystal towers unite a continent at four o'clock! Station One stands proud on the Cyrenaica basin—"*
  3. *`TV CH 1` — Snow-flecked Alpine gala:* Brass trumpets tuning beneath glowing cables.
  4. *Click — `AMBER LOCK: ALPINE SWITCH — ZERO-HOUR CHANNEL`.*
- **Beat 2 — Direct-to-Camera Desk Briefing (Khalid Darwish & The Child from the Roof, age 18):**
  *Dim canvas-and-chrome trailer vibrating faintly in a snow-lined pass. The **brass compass** hangs on a frayed string around the eighteen-year-old's neck — no longer asking questions. Father Boutros sits quietly at the edge of frame with his prayer book **closed**.*
  > **KHALID (low, older now):** "Three years ago the UN and Geneva ended the one-day truce and cut off the chemist's powder. The fisherman didn't last the winter. Back in fifty-four our quarry rocket reminded us the wind doesn't salute anyone." *(He glances at Boutros, who keeps his eyes down.)* "Tonight Geneva throws the switch on all twelve towers at four o'clock. Their biggest one stands right on top of Marsa Zarqa's crater, and nobody asked a soul who lived there."
  > **NALF OPERATIONS (headset):** "At full load those towers need every drop of mountain cooling. That is the minute. Take the two Valais cooling stations before four and hold them past the chimes. Wait for the signal at four oh one and five seconds."
  > **CHILD FROM THE ROOF (touching the compass once, flat and calm):** "I stopped asking who decides. Tell them at home they'll sleep in their own beds."
- **Beat 3 — Map Zoom Stamp:** `1024x1024` pushes **`north`** into snowbound Valais passes (`CAPTURE & HOLD COOLING STATIONS -> 04:01:05 UTC`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts

- **`[COMMAND NET]` (Start):** *Khalid:* "Push north with Swept-Wing Jets and Ambush Guns while the Saboteurs hug the granite ledges. Watch those wire-guided missiles — shoot the carrier before it finishes steering!"
- **`[INTERCEPT]` (UNCC net):** *UN Spotter:* *"Blue-helmet heavy column holding the southern ridge line — keep clear of the Alpine valley, we're only watching the dome."*
- **`[PUBLIC WAVE]` (`Voice of the Free Basin`, Nadia Fouad, `03:50`):** *"Tonight Europe dances beneath electricity stolen from North African sand. Across the camps, people watch the southern sky and listen for the wind."*
- **`[INTERCEPT]` (GEC net, `03:56`):** *GEC Officer:* *"Guards to Cooling Station Two — snow blowing hard off the ridge. Keep the flares up; perimeter sensors look jumpy."*
- **`[COMMAND NET]` (`04:00:12` — Cooling Stations held):** *Child from the Roof (radio, in the snow):* "We are in place. Wire is tight. Waiting for the signal."
- **`[COMMAND NET]` (`04:01:05` — Panel 5.2 NALF channel only):** *(The plunger clicks. Two blasts roll down the valley. Cut ahead to the flash after impact.)* *Young Saboteur (in the snow, as the whole southern sky turns blue):* **"Look. It's morning."** — *Child from the Roof (looking down at the spinning compass needle):* **"No."** *(Cut straight to silent 4-second stratospheric blue anvil cloud, Panel 5.3 — Front players never see the UN shells hitting the dome or Geneva's computer warning.)*

#### Post-Mission Newspaper Front Page & Ephemera (Front View of Panel 5.4 — *One Third of the Truth*)

| *The Cairo Lantern* (9 May 1956 — **Sole Front Page Shown**) |
|---|
| **GENEVA'S GREED** |
| *Cairo / Valais (Wire)* — The southern sky burned white-blue before sunrise yesterday after **Geneva Energetics Commission built its largest crystal tower directly on stolen Cyrenaica land and drove the entire twelve-tower circuit past every safe limit.** Reports of explosions in the Alpine cooling passes remain unconfirmed while blue vapour rolls northward over the sea. From Marsa Zarqa's camp last night, old residents watched the horizon without a word. |

- **Inset Ephemera — Empty Tin of Slowing Powder (Feb 1953):** Scratched lid from the December 1952 truce tent, saved beside the fisherman's last words: *"It still turns. When it stops, go home."*
- **Dynamic Town-Trust Paragraph:**
  - *High trust:* "Mountain villagers cleared snow from the south pass for raiders; *The Lantern* printed poems beside the morning banner."
  - *Mixed trust:* "Towns below the ridge shut their doors at midnight, listening to the distant hum of twelve turbines climbing together."
  - *Low trust:* "Shells and lingering crystal mist from the 1954 quarry rocket soured relations across the valley; even the Council Tent fell silent at dawn."
- *Unlock Banner:* **`CAMPAIGN COMPLETE: OUR GROUND. Unlocked Campaign 3: THE CLEAN-UP (GEC). Play the final side to learn the whole truth of 04:01.`**

---

## 5. Campaign 3 — GEC (`CM07`): *The Clean-Up*

*Theme: Careful science turns into an empire. Played third — reveals the full warning strip, the Basel tin, all three front pages, and `2050`.*

### Geneva 1 — *Four Months Left*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 21 December 1949 – Early 1950 · Panels 1.2, 1.5 |
| **Map Size & `growMap` Direction** | `128x128` (start: Alpine test valley outside Geneva/Thun) |
| **Tech Tier & Unlocks (`Q59`)** | **Tier 1 (`Oil-Boiler Turbine House` — zero Tier 1 crystal power)** + fragile early prototype unlocks (`Expedition Builder Tractor`, `Alpine Security Guard`, `Recoilless AT Guard`, `Chemical Survey Engineer`, `Rangefinder Recon Car`, `Alpine Half-Track Carrier`, `Oscillating Light Tank`). |
| **Carry-Over / `CM03` Damage** | Fresh start with a strict **finite sliver crystal cache** ("four months left"); sand buckets sit beside the test lab. |
| **Primary Objectives** | (1) Establish `Central Assay Institute` on conventional oil-boiler power. (2) Keep your finite sliver cache above zero while completing **3 timed prototype field trials** (silent crystal-battery half-track run, optical rangefinder lock, cabinet-computer fire-control run). (3) Stop foreign espionage scouts from photographing the valley test pad before completion. |
| **Secondary Objectives** | Extinguish any prototype propellant fire quickly without losing the test truck; keep zero public alarms. |

#### Pre-Mission Cutscene

- **Beat 1 — Shortwave & Flashbulb Hall Sweep (`SW 11.9 -> 15.1 -> 11.9 MHz`):**
  1. *`SW 11.86 MHz` — Press Hall Above (Dr. Viktor Senn, muffled applause & flashbulbs):* *"—restraint, gentlemen! We ask the world for restraint while neutral science examines this mineral—"*
  2. *`SW 15.07 MHz` — BBC Overseas:* *"—Geneva's warning pamphlet on Blueglass dust received polite applause in the Assembly today—"*
  3. *`Cut downward through floorboards` — dry clicking of relays & smoking glass valve.*
  4. *Click — `AMBER LOCK: COMMISSION SUB-LEVEL TEST RANGE`.*
- **Beat 2 — Direct-to-Camera Desk Briefing (Dr. Viktor Senn & The Young Chemist):**
  *Split lab bench. A small steel magnet floats and spins silently in the air above a cyan slab in a lead tray. Beside it sits a thick dossier locked into a safe, a thin report stamped `WARNING`, and a tiny crystal sprout growing on the dusty windowsill. **The Young Chemist** wears **Senn's oversized white coat** over a singed sleeve.*
  > **YOUNG CHEMIST (pointing to the windowsill):** "Whole, it carries current forever, sir — no cold, no pressure, no loss. Heat it or break it, and it turns to dust. And the dust grows. We could light every house on Earth. What do we tell the press?"
  > **SENN (calm, patting the safe shut):** "That it is dangerous. Which is true. Lock up the rest." *(He turns straight to the camera, coat still on.)* "Field Director, our wardrobe-sized computer thinks faster than a hundred clerks — for eleven minutes, before a valve blows. Our battery van runs silent until it smokes. One flask of clean fuel takes a month. With slivers these are toys. With a truckload they would be reliable. We have four months of stock if nothing catches fire. Complete the trials, keep the press away from the valley fence, and keep it quiet. Somebody will have to invite us to a crater."
- **Beat 3 — Map Zoom Stamp:** `128x128` Valais/Thun secret test valley (`PROTOTYPE TRIALS · 4-MONTH STOCK LIMIT`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts

- **`[COMMAND NET]` (Start):** *Senn:* "Conventional oil boilers only — keep the crystal slivers inside the test bay. Every wasted gram is a week off our research calendar."
- **`[COMMAND NET]` (Trial 1 — battery half-track):** *Young Chemist (delighted):* "It's moving with no exhaust sound at all! Wait — temperature needle rising! Pull it back beside the sand buckets before the cell pops!"
- **`[INTERCEPT]` (Espionage scout near fence):** *Unidentified spotter:* *"—something white and square just drove up the pass without making a noise. Get a bearing before their Rangefinder car spots us—"*
- **`[PUBLIC WAVE]` (`Radio-Genève`, Henri Delacroix):** *"In Geneva this evening, Commissioner Senn reiterated that the Commission holds no commercial interest in the Mediterranean mineral, urging strict international prudence."*
- **`[COMMAND NET]` (Trial 3 — computer lock):** *Chief Engineer:* "Eleven minutes on the valves and it just beat three optical plotters by four seconds! Imagine what we could build with three hundred tonnes."
- **`[COMMAND NET]` (Victory):** *Senn:* "Excellent, Director. The UN's concrete wall in Cyrenaica is beginning to crack in the winter rain. I have drafted a very polite letter offering to clean it up."

#### Post-Mission Rival Newspaper Front Pages & Ephemera

| *Journal de Genève* (24 Dec 1949) | *The London Morning Post* (28 Dec 1949) |
|---|---|
| **CAUTION, NOT COMMERCIALISM** | **SWISS COMMISSION OFFERS ADVISORY ROLE** |
| Commissioner Viktor Senn yesterday warned Europe's academies against hasty exploitation of Blueglass. "Our laboratories operate strictly on modest samples under international precaution," Dr. Senn stated beneath the Commission's banner of restraint. | Diplomatic desks confirmed receipt of neutral technical papers from Geneva warning that existing concrete quarantine methods may fail under prolonged seasonal rainfall. |

- **Inset Ephemera — Commission Safe Memo (`21 Dec 1949`, Restricted):** *Current crystal reserve: `4.0 months` (assuming zero valve fires). Projected requirement for reliable transistorized fire-control & clean-fuel scaling: **`> 300 tonnes`**.*
- **Dynamic Town-Trust Paragraph:**
  - *High trust:* "Mountain farmers near Thun enjoyed free winter fence repairs and asked no questions about the silent ivory vans."
  - *Mixed trust:* "Local innkeepers murmured about flashing blue light behind glazed test sheds after midnight."
  - *Low trust:* "Emergency foam runoff and gunfire near the valley gate drew complaints to cantonal police before Senn's lawyers calmed the mayor."

---

### Geneva 2 — *Blue Bands*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 17 April 1951 – 14 January 1952 · Panels 2.4, 3.2, 3.3 |
| **Map Size & `growMap` Direction** | `256x256` (`growMap`: **`south`** — Alpine lab sits north; the Cyrenaica Clean-Up Gate, decoy furnaces, and coastal `Precision Loading Quay` sit south) |
| **Tech Tier & Unlocks (`Q59`)** | **Tier 2 unlocked:** Diesel, Copper, **Cherenkovite**, Clean Energy; `Mineral Assay & Smelting Works`, `Crystal Ring Power Station`, `Optical & Radar Fire-Control Station`, `Precision Ordnance Hall`, `Ordnance Calibration Bay`, `Oerlikon Radar Flak Post`, `Tethered Rangefinder Balloon`, `Sealed-Drum Harvester`, `Precision Rangefinder Tank` (**painted with wet pale-blue UN turret band**), `Oerlikon Twin-Flak Track`, `Alpine Hazmat Trooper`, `Volatile Charge Sapper`, `Precision Loading Quay`. |
| **Carry-Over / `CM03` Damage** | Old Swiss works anchor north. **`CM03`:** **`UNCC` starts ALLIED (`CM09`)** inside the gate, guarded by a daytime UN inspector. |
| **Primary Objectives** | (1) **Day cycle (`M16`):** Keep 2 decoy `Sealed Crystal Furnaces` running visibly when the daytime UN inspector passes, and escort UN haulers against NALF raiders. (2) **Night cycle (`M16`):** Route covered `CONTAMINATED ASH` crystal trucks past your cold furnaces to the `Precision Loading Quay` freighter until **all 300 loads** sail north (compressed scripted quota: 6 night convoy dispatches representing 300 tonnes). |
| **Secondary Objectives** | Keep zero `Sealed-Drum Harvesters` lost; maintain **0 alarms** with the daytime UN inspector. |

#### Pre-Mission Cutscene

- **Beat 1 — Shortwave Tuning Dial (`SW 15.1 -> 11.9 -> 9.4 MHz`):**
  1. *`SW 15.07 MHz` — BBC Overseas:* *"—historic clean-up pact inked beneath Cyrenaica rains. Neutral specialists vow total on-site destruction—"*
  2. *`SW 11.86 MHz` — Radio-Genève:* *"—not one gram uncertified! All residual ash safely transferred for deep-sea disposal—"*
  3. *`SW 9.45 MHz` — Voice of the Free Basin:* *"—white engines that make no sound, rolling under our own sky—"*
  4. *Click — `AMBER LOCK: COMMISSION CLEAN-UP SITE (BLUE BAND)`.*
- **Beat 2 — Direct-to-Camera Desk Briefing (Dr. Viktor Senn + Young Chemist):**
  *Canvas office behind the open Cyrenaica gate. A fresh tin of pale-blue paint and wet brush sit beside the manifest stamp marked **`CONTAMINATED ASH — DEEP-SEA`**. Outside, a soldier brushes a pale-blue band onto a sleek ivory turret.*
  > **YOUNG CHEMIST (beaming, genuinely proud, patting a sealed steel furnace):** "I built these myself, Director! They'll burn every last crystal down to dust — not a single puff of toxic smoke. Tell the world!"
  > **SENN (waiting until the canvas flap closes behind her, smiling politely at you):** "Let her run the daytime furnaces, Field Director. The UN inspector works nine to five and dislikes inspecting sealed hazardous loads. Once the sun drops, load the Sealed-Drum Harvesters straight into the covered trucks marked *Ash*, run them down to the Precision Loading Quay, and keep the harbour clerk's pocket warm. If raiders poke the haul road, let the blue-banded tanks clear it from twice the UN's range — and tell Wall Command to log it as one of theirs."
- **Beat 3 — Map Zoom Stamp:** `256x256` extends **`south`** to the Cyrenaica furnace yard & freighter quay (`DAY: DECOY FURNACES · NIGHT: SHIP 300 LOADS`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts

- **`[COMMAND NET]` (Day 1):** *Senn:* "Day shift active. Keep two decoy stacks hot while the inspector drives past the weighbridge. Smile, wave, and never open a crate in sunlight."
- **`[INTERCEPT]` (UN inspector radio):** *UN Inspector:* *"Forms look tidy, Hollis. Sealed ash drums stamped cleanly. Smells a bit crisp near the bay, though — suppose that's the sea air."*
- **`[COMMAND NET]` (NALF dusk probe):** *GEC Column Commander:* *"Blue bands forward. Lock at twelve hundred metres — road clear. Wall Command, please log two raiders as one of yours."*
- **`[COMMAND NET]` (Night shift begins):** *Young Chemist (confused, background):* *"Why are my furnaces cold tonight?"* — *Driver:* *(shrug)* *"Night directive, miss. Nobody told me either."*
- **`[PUBLIC WAVE]` (`Radio-Genève`):** *"Geneva's humanitarian clean-up operation enters its ninth spotless month, proving modern chemistry can heal even the harshest desert scars."*
- **`[COMMAND NET]` (Last truck hits quay — chilling beat):** *Quay Watchman:* *"Hold on — did you hear a shutter click up on ridge three? Dog barked once, too."* — *Senn (smoothly):* "Just night birds, watchman. Cast off the *Léman Star*. We have our three hundred loads."

#### Post-Mission Rival Newspaper Front Pages & Ephemera

| *Journal de Genève* (16 Jan 1952) | *The London Morning Post* (17 Jan 1952) |
|---|---|
| **THREE HUNDRED SAFE DISPOSALS** | **UN INSPECTOR PRAISES SWISS DISCIPLINE** |
| Maritime logs confirm three hundred certified loads transferred smoothly off the Cyrenaica quay this winter without a single spill or worker sickness incident. Commission laboratories report dramatic advances in civilian battery storage during the same period. | American paymasters expressed satisfaction yesterday that clean-up expenditures remain ahead of schedule, freeing UN armour to rotate out of Sector Four before spring. |

- **Inset Ephemera — Harbour Clerk Receipt Envelope (Stamped `PAID`):** *Unopened brown envelope left beside the weighbridge ledger: "Copy gross figures cleanly. Do not unseal rear canvas."*
- **Dynamic Town-Trust Paragraph:**
  - *High trust:* "Daytime harbour labourers appreciated prompt Swiss wages and never noticed what rode inside the midnight canvas trucks."
  - *Mixed trust:* "Local quay hands wondered aloud why ash ships rode so low in the surf line, though no one filed a formal complaint."
  - *Low trust:* "Aggressive night sweeps by blue-banded escorts alienated coastal families, sending a sharp-eyed former clerk straight up to ridge three with a camera."

---

### Geneva 3 — *Zurich and the Crater*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 17 March 1952 – 8 June 1954 · Panels 4.1, 4.3, 4.5 |
| **Map Size & `growMap` Direction** | `512x512` (`growMap`: **`southeast`** — Alpine/quay anchor north; the **Cyrenaica crater rim** and **Suez–Levant Corridor** towns stretch southeast) |
| **Tech Tier & Unlocks (`Q59`)** | **Tier 3 + early Tier 4:** **Plastics** & **Helium** (`Basel Petrochemical Works` — `Synthetic Catalytic Fuel`), `Crystal Electronics Laboratory`, `Heavy Hypergolic Casemate`, `Exhibition Pavilion`, **`Splinter Missile Site`** (`C10`), `Computing Truck`, `Wire-Guided Missile Carrier`, `Foam Tender`, `Pressurized Chemical Projector`, `Casemate Tank Destroyer`, `Squash-Head Tank`, `Sales Representative` (`TW11`). |
| **Carry-Over / `CM03` Damage** | Former **UNCC** allies switch **hostile** overnight (`CM09`). **`CM03` damage:** Decoy furnace pad and western perimeter wall open **`destroyed`** (rubble); western `Autocannon Pillboxes` open **`damaged`** (`55% HP`) from UN expulsion barrage. |
| **Primary Objectives** | (1) Wipe blue bands off your turrets and hold the Cyrenaica crater rim against Col. Hollis's *Broken Flag* column using `Computing Trucks` + `Foam Tenders` to prevent cook-offs. (2) Connect 2 Suez–Levant corridor towns via `Sales Representatives` (`TW11`) and `EC24` free clean power. (3) Fire **1 `Splinter Missile`** (`C10`) against the fortified corridor radar/fuel depot cluster (24 steel darts, zero explosives), **then dispatch `Sealed-Drum Harvesters` to clear every resulting crystal patch off your own roads and pipes (`AB22`)**. |
| **Secondary Objectives** | Keep zero `Computing Trucks` destroyed; complete Marcel Rochat's covert Zurich hotel trade delivery to boost Plastics/Copper stock. |

#### Pre-Mission Cutscene

- **Beat 1 — Shortwave & Newsstand Sweep (`SW 9.4 -> 15.1 -> 11.9 MHz`):**
  1. *`SW 9.45 MHz` — Cairo Newsboy:* *"**Where Does It Go?** Three hundred loads to Geneva!"*
  2. *`SW 15.07 MHz` — UN Chamber Broadcast:* *"—get them out of our crater today—"*
  3. *`TV CH 2` — Hotel Baur au Lac Dance Band, Zurich:* Faint violin waltz, two fountain pens scratching behind adjacent doors, a champagne cork popping (`POP!`), both buyers grabbing holsters.
  4. *Click — `AMBER LOCK: CHAIRMAN'S DESK — CRATER RETENTION`.*
- **Beat 2 — Direct-to-Camera Desk Briefing (Chairman Viktor Senn & Marcel Rochat):**
  *Split mahogany corridor. Senn wears a crisp dark bespoke suit now — the old Commission seal on his order book is half-covered by a commercial company stamp. Marcel Rochat flips a tiny lapel flag pin from blue to red between doors. On the glass table rests **one sleek, finned steel dart** — no explosive inside.*
  > **YOUNG CHEMIST (off-side in the corridor, clutching an invoice):** "The powder I made for the sick is on your price list, Marcel! And you're selling crates to **both** armies! What happens if they make peace?"
  > **ROCHAT (smiling smoothly):** "Then we sell them refrigerators, darling. This quarter, war pays better. Your old teacher set the prices himself."
  > **SENN (ignoring her, turning to you):** "The newspapers ended our blue-band courtesy, Director. Wipe the paint off the hulls and keep the crater — nobody else knows how to use it. Our transistor Computing Trucks and Foam Tenders make every duel unfair, and our new Splinter Missile is ready in the round shaft. Twenty-four steel darts, zero blast — *the most humane weapon ever built*. Fire it on the corridor depot, send our Sales Representatives into the towns with free model-kitchen displays, and mind the crystal sprouts left behind: harvesters clear them fast before they chew up our pipes."
- **Beat 3 — Map Zoom Stamp:** `512x512` expands **`southeast`** across the crater rim & Levant corridor (`HOLD CRATER -> FIRE SPLINTER MISSILE -> CLEAR DART CRYSTAL`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts

- **`[COMMAND NET]` (Start):** *GEC Column Commander:* "Blue bands off. Move the Computing Truck behind the ridge and keep the Foam Tender spraying behind any tank taking shrapnel to its bustle!"
- **`[INTERCEPT]` (UNCC net):** *Col. Hollis (loudhailer):* *"You came in under our flag. You will leave under it, and the trucks stay here!"*
- **`[COMMAND NET]` (Rochat hotel check-in):** *Rochat:* "Naturally, Colonel, we would never sell to the Front... naturally, Khalid, we would never sell to the UN. Both invoices cleared in Zurich before lunch."
- **`[COMMAND NET]` (Splinter Missile lands — Panel 4.5):** *GEC Gunnery Computer Operator:* *"Sixty targets. Sixty hits. Nothing else touched."* — *Chairman Senn:* *"Put that in the brochure."*
- **`[PUBLIC WAVE]` (`Voice of the Free Basin`, street interview 3 days later):** *Woman at the Corridor Tap:* *"You hit nothing else? Then what is growing in my street?"* — *Rochat (cutting smoothly onto the feed):* *"We can clean this up."*
- **`[COMMAND NET]` (Harvesters clear dart crystal):** *Engineer:* "All crystal seams around the rail culvert harvested clean. Pipe pressure restored — town signed the free-power trial card."

#### Post-Mission Rival Newspaper Front Pages & Ephemera

| *Journal de Genève* (11 Jun 1954) | *The Cairo Lantern* (11 Jun 1954) | *The London Morning Post* (12 Jun 1954) |
|---|---|---|
| **SURGICAL PRECISION — ZERO COLLATERAL** | **GLASS IN THE WATER PIPE** | **SWISS HOLD CRATER, SELL TO ALL SIDES** |
| Commission engineers demonstrated Europe's first computer-steered dart rocket along the Suez–Levant Corridor on Tuesday, neutralizing military depots between intact civilian blocks. Commercial electric exhibitions opened in two liberated towns immediately afterwards. | Three days after Geneva's "humane" dart struck the corridor depot, translucent blue veins cracked up through street pipes and railway ballast. Women queued with empty buckets while smiling salesmen handed out pamphlets for clean-up contracts. | Parliamentary questions deepened today over Swiss hotel invoices linking neutral fuel deliveries to rival battlefronts. UN officials warn Geneva's mineral consumption now eclipses both armies combined. |

- **Inset Ephemera — Hotel Baur au Lac Suite Receipt (`29 Dec 1952`, Zurich):** *Suites 401 & 402 (Adjoining Door Locked). Champagne Brut × 2. Clean Synthetic Fuel & Optical Rangefinders (Cross-Border Parcel). Commission Discount: `10% Cash`.*
- **Dynamic Town-Trust Paragraph:**
  - *High trust:* "Sales Representatives illuminated town squares with buzzing radios and glowing electric cookers; residents packed the Exhibition Pavilion nightly."
  - *Mixed trust:* "Shopkeepers loved the free lamps while quietly eyeing blue crystal dust left inside the Splinter crater holes."
  - *Low trust:* "Uncollected dart crystal split main water pipes across the market lane, leaving citizens fiercely suspicious of Geneva's clean-up brochures."

---

### Geneva 4 — *Twelve Towers* *(Full Truth Finale — Unlocks All of Act V)*

| Field | Value |
|---|---|
| **Date & Storyboard Panels** | 12 January – 7 May 1956 · Panels 4.6, 4.7, 4.8, 5.1, 5.2, 5.3, 5.4 (all three pages + Vault `1956-B` + Basel tin), 5.5 (`2050`) |
| **Map Size & `growMap` Direction** | `1024x1024` (`growMap`: **`north`** — old crater/corridor holdings south; **European contract towns**, chained old coal plants, and the **Valais Crystal Power Tower Chain** linked to **`Station One`** rise north) |
| **Tech Tier & Unlocks (`Q59`)** | **Full Tier 4:** `Crystal Power Tower` (3x3 Tier 4 generator, `GC-W22`), `Twin-Drum Experimental Tank`, `Rigid Helium Airship Bomber`, `Turboprop Carrier`, `Chemical-Rocket Cruiser`, `Alpine Marksman` (`Q67`). |
| **Carry-Over / `CM03` Damage** | Old southern crater holds; **`CM03` damage:** 1 corridor `Crystal Ring Power Station` opens **`damaged`** (`55% HP`) from sabotage probes. |
| **Primary Objectives** | (1) Bring European towns off free trial power onto **`EC24` billed tariffs** (pulling the switch on 1 dissenting capital when instructed by the board). (2) Defend the chained **Alpine Cooling Stations** (north) from NALF `Saboteurs` and **`Station One`** (south) from UNCC `Stratospheric Railway Gun` salvos. (3) Synchronize all towers to full load at **`04:00:00 UTC`** and **override the computer's `RING LOAD ABOVE LIMIT` hold warning** (`Panel 5.1`), triggering the complete uncensored Act V sequence (`5.2 -> 5.3 -> 5.4 -> 5.5`). |
| **Secondary Objectives** | Keep 0 `Crystal Power Towers` lost prematurely; purchase and padlock 2 old town coal plants before `04:00`. |

#### Pre-Mission Cutscene

- **Beat 1 — Marble Switchboard & European TV Sweep (`TV CH 1 -> SW 11.9 -> TV CH 3`):**
  1. *`TV CH 1` — Appliance Commercial (Henri Delacroix, cheerful organ jingle):* *"—free light for every home! Free stoves, free trams, free factories — courtesy of Geneva's Twelve Alpine Towers!"*
  2. *`SW 11.86 MHz` — Switching Hall Phone Click (Lukas Meyer, quiet room hum):* *"**Clerk:** Nobody has been switched off, Minister. You have simply not been switched on. Prices go up at noon." — **Doctor (candlelight):** "Who gave them the switch?"*
  3. *`TV CH 3` — Old Coal Plant Gate:* A man clicks a padlock shut and hangs an enamel plaque: **`PROPERTY OF GENEVA`**.
  4. *Click — `AMBER LOCK: CONTROL GALLERY — FULL LOAD 04:00`.*
- **Beat 2 — Direct-to-Camera Desk Briefing (Chairman Viktor Senn & Young Chemist):**
  *Bright, immaculate slate-ivory Alpine control gallery. Glass wall overlooking twelve glowing towers marching southward across snowy peaks toward distant Cyrenaica. The computer console ticks steadily beside **one empty chair** in front of the paper-tape printer. On the marble switchboard edge, **eight-year-old Marta K.'s crayon card** (`Thank you for the light`) stays pinned beside the brass handles.*
  > **SHAREHOLDER (quiet, beside the empty chair):** "Nobody can sell against free. We bought the bankrupt coal plants and put them to sleep — six weeks to boil one cold again. What if the computer tells us to wait on the fourth tower?"
  > **SENN (never blinking, straight into the camera):** "The machine advises waiting. The machine has no customers. Tonight at four, Director, every band in Europe watches us flip all twelve towers to full load. Hold the cooling passes against the Front, keep the UN's railway guns off Station One, and bill the dissenting towns cleanly. Contracts are kept at four o'clock — whatever the paper tape prints."
  > **YOUNG CHEMIST (holding out the trembling strip from behind him, eyes wide):** "Sir — the rings already hold more current than the rest of the world combined. Look at the printer—"
  > **SENN (softly, turning back to you):** "Begin synchronization."
- **Beat 3 — Map Zoom Stamp:** `1024x1024` joins Alps to Cyrenaica (`SYNCHRONIZE ALL TOWERS -> 04:00 FULL LOAD`). **`[TRANSMISSION ENDS]`**

#### In-Mission Three-Channel Radio Broadcasts

- **`[COMMAND NET]` (`EC24` tariff flip — Lukas Meyer):** *Meyer (to nobody):* "I only do the handles... *Marta K., thank you for the light.* Forgive me — turning off `HOSPITALS` now."
- **`[PUBLIC WAVE]` (`Radio-Genève`):** *"Trams halted briefly in the dissenting capital this evening pending parliamentary tariff approval; across the river, fully contracted cities shine brightly toward tomorrow's historic 4:00 a.m. ceremony!"*
- **`[INTERCEPT]` (UNCC net):** *Col. Hollis:* *"Twelve towers charging — Council voted. Fire when the dome opens."*
- **`[INTERCEPT]` (NALF net):** *Child from the Roof (18):* *"Cooling pipes ahead — compass is spinning blind. Wait for four."*
- **`[COMMAND NET]` (`04:00:12` — Panel 5.1):** *Young Chemist:* **"All twelve on line. The rings are holding more current than there is in the rest of the world. Sir, the machine still says to stop."** — *Paper tape rattles endlessly:* **`RING LOAD ABOVE LIMIT.`**
- **`[COMMAND NET]` (`04:01:05` — COMPLETE Panel 5.2 Causal Chain):**
  *Rapid triple-channel cross-cut:* **(1)** Alpine plunger clicks down — cooling stations erupt in snow. **(2)** Circuit heats; Station One's great dome opens to vent heat (*"The dome is opening. Mark!"*). **(3)** UNCC stratospheric railway-gun shells slam through the open dome into the heated core — *pure turbine chord bends out of tune into shattering glass roar.* **(4)** Silent 4-second stratospheric blue anvil cloud (`Panel 5.3`).

#### Post-Mission Full Act V Finale (All Three Front Pages, Vault `1956-B`, Basel Tin & `2050`)

| *The London Morning Post* (9 May 1956) | *The Cairo Lantern* (9 May 1956) | *Journal de Genève* (9 May 1956) |
|---|---|---|
| **SABOTEURS!** | **GENEVA'S GREED** | **UN GUNS DID THIS** |
| Non-Aligned Liberation Front infiltrators destroyed critical Alpine cooling facilities seconds before scheduled containment fire struck the overheated tower. | Geneva built Station One on stolen Cyrenaica soil and drove twelve linked crystal rings far beyond safe design tolerances in pursuit of European tariff monopolies. | United Nations stratospheric railway guns bombarded a civilian power station during Europe's celebrated synchronization ceremony, shattering the core beneath its open vent dome. |

*Every headline is true — and every one is a third of the truth.*

- **Cutscene Epilogue — Vault `1956-B` & Rheinsprung 14, Basel (Panels 5.4 & 5.5):**
  1. Control gallery printer spits out the final two unread lines beneath a hundred copies of `RING LOAD ABOVE LIMIT`: **`COOLING STATIONS LOST`** and **`STATION ONE HIT`**. Senn folds the top without reading down, locks the tape and twelve serial-numbered steel gauges inside a brass vault marked **`1956-B`**. *"Do they blame us?"* — *"Some of them. Some blame the others."* — *"Then there is nothing to add."*
  2. **The Young Chemist** slips off the **white coat** he gave her nine years ago, lays it carefully over the **empty chair**, and walks into the blue morning. *"Somebody will ask."*
  3. That night in Basel (`Rheinsprung 14`), she rolls her second printed copy inside the **two overlaid truce maps** from 2 December 1952, seals the roll inside the empty slowing-powder tin, and slides it behind a loose brick.
  4. **Time-Lapse (`1956 -> 1965 -> 1982 -> 2010 -> 2049`):** Cyan plumes ride the jet stream until **70% of Earth glows blue-ochre**. The brick in Basel cracks, is plastered over, and cracks again. Fade to black: **`2050`**.
- **Inset Ephemera — Child's Crayon Card (Pinned to Switching Handle):** *"Thank you for the light. — Marta K., age 8."* (Pencil note underneath by Lukas Meyer: *Put back in drawer 12 Jan 1956.*)
- *Unlock Banner:* **`ALL THREE FIRST WAR CAMPAIGNS COMPLETE. Unlocked: Complete 1956 Three-Side Record, Interwar Century Dossier (1958–2026) & Storyboard II (2050: The Reclamation War).`**

---

## 6. Interwar Century Dossier (1958–2026) — *"Ninety-Four Years Behind the Brick"*

*(Six archival radio transcripts & press clippings stored inside **`CM08` Chronicle & Codex → Interwar Archive**, bridging the 1956 catastrophe to the 2050 Reclamation War without violating the mystery of the Basel tin.)*

### 6.1 — *The Ash Hearings Deadlock* (14 October 1958 · Rome / New York)
- **Medium:** UN Sub-Committee Stenograph & Shortwave Summary (`Edward Ashworth`, BBC Overseas)
- **Clipping:** *"Two years after the blue sky of May fifty-six, the Joint Inquiry dissolved without subpoena power. London refuses to hand over railway telemetry citing active saboteur threats; Cairo demands Swiss tower logs prior to testifying; Geneva insists any archival inspection must await settlement of defaulted municipal electricity bills. Yesterday, Geneva's Energetics Commission quietly registered its Alpine grid assets under a new private holding charter."*
- **Archival Note:** *Vault `1956-B` never entered the hearing room. The twelve serial-numbered steel gauges were quietly shipped to offshore maritime storage.*

### 6.2 — *The Lisbon Truce & Article 19* (14 November 1962 · Lisbon)
- **Medium:** Joint Three-Bloc Broadcast (`SW 15.07 / 9.45 / 11.86 MHz`, simultaneous English/Arabic/French)
- **Transcript:** *"—facing crop failure across every mid-latitude basin between Gibraltar and Karachi, plenipotentiaries hereby freeze open combat under the Lisbon Truce. All surviving armoured divisions will adopt standard NBC hull sealing; neutral ocean lanes are declared free of blockade..."*
- **Fine-Print Clipping — Lisbon Truce, Annex IV, Article 19:** *"Captured mineral bodies held in stable parking orbit may be lowered under automated mass-tug guidance strictly onto uninhabited recovery ranges for surface strip-mining, provided clear atmospheric transponder lock is confirmed."* *(Marginalia, 2050 ERF analyst: "Nobody noticed who drafted Article 19. In 2050, it's the only thing keeping the Syndicate legal.")*

### 6.3 — *Rheinsprung 14 Seminar Notice* (28 June 1974 · Basel)
- **Medium:** University Chemistry Noticeboard Card (photographed before plastering)
- **Text:** *"Emeritus Colloquium — Farewell to our founding professor of solid-state catalysis (1947–1974). Please note laboratory custom remains unchanged for incoming doctoral fellows: **If you intend to return to a proof tomorrow, leave your white coat draped over your chair.** — Dr. A. Keller, Dept. Secretary."*
- **Archival Note:** *Her chair stood three metres east of a damp patch of cracked plaster above the basement boiler flue. Nobody tapped the brick behind it for seventy-six years.*

### 6.4 — *The Northern Grid Pact* (3 March 1984 · Stockholm / Zurich)
- **Medium:** *European Industrial Weekly* Clipping + Radio Commentary
- **Article:** **HEAVY STEEL MEETS SUPERCAPACITOR.** *"Under the bilateral Northern Grid Pact linking surviving UNCC steelworks and the former GEC High-Energy Directorate, joint engineering bureaus debuted the first electrothermal-chemical cannon demonstrators and shared digital fire-control computers. Northern army boards quietly codified one strict rule after last winter's Baltic fog-bank misfire: **every frontline tank turret must keep a human crew aboard.**"*
- **Note:** *Seeds of the 2050 `NCZM` composite-and-railgun doctrine.*

### 6.5 — *The Basel Acoustic Walkout* (19 September 1998 · Basel / Lagos)
- **Medium:** Pirate Shortwave Statement (`Basin Technical Concordat`, HF `7.18 MHz`)
- **Transcript:** *"—when corporate shareholders shelved our acoustic resonance soil-reclamation paper for 'threatening core regional tariff stability,' nineteen catalytic chemists resigned this morning and boarded a freighter south for Lagos. We did not leave science. We left the switchboard."*
- **Note:** *Their notebooks trained young **Dr. Mateo Alvarez** and set up the Gulf of Guinea lab where the `Dead-Lattice` cure worked in February 2050.*

### 6.6 — *The Winter Nationalisations & The Firmware Trap* (19 January 2026 · Oslo / Astana / Geneva)
- **Medium:** Dual Feed — *Northern Civic Radio* & *Alpine-Orbital Investor Notice*
- **Civic Radio:** *"—amid minus-thirty polar-vortex heating tariffs, northern parliamentary councils today nationalised all grid substations above the fiftieth parallel, ordering Geneva-Orbital Syndicate operators to vacate control rooms by midnight! The lights stay ours!"*
- **Investor Notice (Small Print, Clause 12):** *"...ownership of physical turbines, northern heating exchangers, and southern coastal desalination arrays transfers free of operator personnel. **Proprietary Alpine firmware, relay-link keys, and replacement spare-parts schedules remain exclusive intellectual property of Geneva-Orbital Syndicate.**"*
- **2050 Cross-Link:** *Twenty-four years later, when Region 41 goes dark and northern heating stalls, engineers in both the Mandate and the Front discover why throwing out the operators wasn't the same as throwing out the switch.*
