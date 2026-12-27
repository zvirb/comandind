# Characters and civilian archetypes

> "please add to the queue, lots of characters for the campaign or set up standard archetypes for all of the civilian population and give them slight variations so that they look and sound unique" (Markus, 27 December 2026)

This page defines **both** on one shared modular rig and voice-print kit: **24 standard civilian population archetypes** (with deterministic visual, gait, and vocal micro-variations across all four climates and both eras) and **57 named and canon-unnamed campaign characters** (**34 in the 1950s First War** and **23 in the 2050 Reclamation War**).

| What | Row |
|---|---|
| 24 civilian archetypes, `civilian-archetypes.json` and deterministic resident generator | `TW13` |
| Modular 3D civilian wardrobe rig, four-region kits and 2-channel garment-tint masks | `GV30` |
| Regional Gemini voice matrix and per-resident Web Audio `voicePrint` shaping | `VO07` |
| 1950s campaign character roster, on-map presences and Codex People dossiers (34 characters) | `CM12` |
| 1950s campaign character portraits, radio callsign badges and bespoke on-map sprites | `GV31` |
| 2050 campaign characters (23 characters) and 2050 civilian archetype kit (after `QA11`) | `EX21` |

See also [life-in-towns.md](life-in-towns.md), [what-people-say.md](what-people-say.md), [campaign-scripts-1950-first-war.md](../expansion-2050/campaign-scripts-1950-first-war.md), and [campaign-scripts-2050-reclamation-war.md](../expansion-2050/campaign-scripts-2050-reclamation-war.md).

```mermaid
flowchart LR
  A["Modular 3D wardrobe rig (GV30)<br/>+ 2-channel cloth masks"] --> B["24 civilian archetypes<br/>4 regions x 2 eras (TW13)"]
  C["Gemini regional voice matrix (VO05)<br/>6 accents x 3 ages x 5 moods"] --> D["Per-resident voicePrint (VO07)<br/>pitch, rate, EQ, murmur"]
  B --> E["Unique town crowds<br/>seeded by match, town, index"]
  D --> E
  A --> F["Pinned hero presets &<br/>bespoke portraits (GV31, EX21)"]
  C --> F
  F --> G["57 campaign characters<br/>34 (1950s CM12) + 23 (2050 EX21)"]
```

## Rules that hold for all of it

- **No red cross or red crescent:** town doctors, nurses, and field medical staff wear a **pale-blue armband or coat badge** and work beneath a pale-blue lamp or pale-blue flag with a white border (`civilian-buildings.md`, `AB20`).
- **Multi-faith with equal respect:** clergy and faith elders represent several traditions side by side by region, never favouring or mocking any faith (`TW06`, `AB21`).
- **Adult voices only for schoolchildren:** archetype `#22` (`schoolchild`) uses light adult Gemini TTS voices per `VO05` rule 3.
- **No horizontal sprite mirroring:** every angle is rendered under the fixed HD sun direction (`M12`) so shadows never flip.
- **Non-military cloth dyes only:** civilian 2-channel garment-tint masks use grounded regional cloth palettes, completely separate from faction `.team.png` masks, so townspeople never flash military team colours.
- **Zero lockstep bloat:** resident identity, clothes, gait, temperament, and voice print are pure deterministic functions of `(matchSeed, townId, residentIndex)` evaluated outside lockstep command packets (`VO01`).
- **First War first:** all 2050 archetype extensions and the 23 Reclamation War characters (`EX21`) wait on **`QA11`** so the 1950s campaigns stay playable first.

---

## 1. Standard civilian population archetypes (24 archetypes, 4 regions x 2 eras)

Mapped directly onto `public/assets/data/town-rules.json` (`TW01`) building categories (`homes`, `shopsAndInns`, `workFarmsAndStores`, `publicAndFaith`, `daysOut`) and street zones (`Square`, `Main street`, `Residential`, `Edge`, `Downwind`, `Waterfront`). Climates: **Desert** (Cyrenaica/Levant), **Temperate** (Europe), **Alpine / Winter** (Valais/50°N), and **Wetland / Jungle** (`M37`).

| # | Archetype ID | Label | `town-rules` category / zone | 1950s look & trade prop (Desert · Temperate · Alpine · Wetland/Jungle) | 2050 update (`EX21`, after `QA11`) |
|---|---|---|---|---|---|
| 1 | `farmer` | Farmer / Fieldhand | `workFarmsAndStores` · Edge | Straw/felt hat, rolled shirt, hoe or grain sack; oilskin or reed sun-hat in wetland | Solar-brimmed sun hat, soil-test tube or hydro-crate |
| 2 | `dockworker` | Dockworker / Stevedore | `workFarmsAndStores` · Waterfront | Canvas apron, flat cap or headscarf, rope coil or wooden crate | Hi-vis patched vest, pallet hook, respirator at neck |
| 3 | `fisherman` | Fisherman / Boatman | `workFarmsAndStores` · Waterfront | Rolled trousers, wool cap or woven hat, net bundle or oar | Composite rain slicker, hand-beacon or mesh trap |
| 4 | `market-seller` | Market Seller / Grocer | `shopsAndInns` · Square / Main street | Apron over tunic or waistcoat, produce basket or brass scales | Folding stall strap, digital tally clip or waxed sack |
| 5 | `baker` | Baker / Cook | `shopsAndInns` · Main street | White flour apron, soft cap, wicker bread tray or ladle | Insulated crate, apron dusted with grain-substitute flour |
| 6 | `shopkeeper-clerk` | Shopkeeper / Office Clerk | `shopsAndInns` · Main street | Pressed shirt, spectacles, ledger book, pencil behind ear | Faded utility cardigan, handheld slate or paper folder |
| 7 | `mechanic-worker` | Mechanic / Factory Hand | `workFarmsAndStores` · Downwind | Greasy overalls, goggles or cloth cap, spanner or oil can | Patched insulated coveralls, crimp pliers or bypass cable |
| 8 | `miner-quarryman` | Miner / Quarryman | `workFarmsAndStores` · Edge / Downwind | Heavy boots, canvas cap, dusty shirt, pick or lunch tin | Hard hat, dust scarf, filter mask hung on chest |
| 9 | `builder-mason` | Builder / Mason | `workFarmsAndStores` · Edge / Main street | Brimmed cloth hat, lime-dusted trousers, trowel or timber board | Composite vest, polymer patch reel or rebar hook |
| 10 | `doctor-nurse` | Town Doctor / Nurse | `publicAndFaith` · Residential | White coat or tunic, **pale-blue armband** (zero red cross), canvas bag | Sealed-seam lab coat, **pale-blue stripe**, assay wand |
| 11 | `teacher-librarian` | Schoolteacher / Librarian | `publicAndFaith` · Residential | Neat skirt/jacket, shawl or cardigan, stack of exercise books | Mended knitwear, slate pack and chalk box |
| 12 | `driver-postman` | Bus/Lorry Driver, Postman & Rail Guard | `workFarmsAndStores` · Main street / Edge | Peaked cap, leather satchel, whistle or route clipboard | Reflective shoulder tab, parcel pouch, route pad |
| 13 | `fireman` | Fire Brigade Crew (`TW04`) | `publicAndFaith` · Main street | Brass/leather helmet, dark turnout coat, coiled canvas hose or axe | Modern matte helmet, aluminised trim, foam nozzle |
| 14 | `watchman-constable` | Policeman / Night Watchman (`TW05`) | `publicAndFaith` · Main street / Square | Cap, belted coat, torch/lantern or whistle (unarmed traffic duty) | High-collar windbreaker, baton lamp, radio shoulder clip |
| 15 | `mayor-councillor` | Mayor / Town Councillor | `publicAndFaith` · Square | Dark suit, sash or wool coat, folded paper roll or umbrella | Weathered blazer, council tablet or paper decree |
| 16 | `faith-elder` | Multi-Faith Clergy / Elder | `publicAndFaith` · Square | Region-matched robe, stole, headscarf, turban, or dark coat with prayer book | Same respectful multi-faith dress, weathered rain cloak |
| 17 | `journalist-newsboy` | Reporter, Photographer & Newsboy (`TW10`/`CM11`) | `shopsAndInns` · Square / Main street | Trench coat with bellows camera, or flat-cap newsboy with paper bundle | Compact lens strap, packet-press satchel or audio stick |
| 18 | `cafe-innkeeper` | Café Keeper / Innkeeper | `shopsAndInns` · Square / Main street | Long waist apron, tray of tea glasses or coffee pot, cloth over arm | Apron over thermal vest, mug rack or lantern |
| 19 | `homemaker-parent` | Homemaker / Parent | `homes` · Residential | Headscarf/cardigan or regional wrap, woven basket, laundry bundle or child's hand | Patched coat, water jerrycan or folding market tote |
| 20 | `village-elder` | Elder / Bench Watcher | `homes` · Square / Residential | Wool cloak or djellaba/cardigan, walking stick, knitted cap or shawl | Heavy shawl/fleece, cane, tin cup or old spectacles |
| 21 | `apprentice-student` | Apprentice / University Student | `homes` · Main street / Residential | Open-collar shirt, canvas book strap, rolled sleeves or satchel | Wind-jacket, rolled schematic tube or multimeter pouch |
| 22 | `schoolchild` | Schoolchild *(light adult voice, `VO05`)* | `publicAndFaith` · Residential | Shorts/pinafore, sweater or tunic, satchel or hoop/football | Layered jacket, canvas school bag, dust scarf |
| 23 | `evacuee-traveller` | Evacuee / Traveller (`CM10`/`TW10`) | `homes` · Edge / Road | Dusty overcoat or blanket shawl, tied suitcase, mat roll or handcart | Survival tarp pack, bus ticket tag, insulated roll |
| 24 | `musician-reveller` | Town Musician / Night Reveller (`TW06`/`TW08`) | `daysOut` · Square / Main street | Bright scarf or braces, oud/accordion/brass horn or glass bottle | Acoustic guitar/drum case, patched jacket, string lamp |

---

## 2. Deterministic visual and vocal micro-variations (`TW13`, `GV30`, `VO07`)

Every resident inside a town derives its permanent appearance, walk rhythm, and voice from one pure function seeded by **`(matchSeed, townId, residentIndex)`**:

### 2.1 Visual variation kit (`GV30` + `TW13`)

| Layer | Variants | Rule & budget note |
|---|---|---|
| **Body build & posture** | `3` (`slight`, `medium`, `broad-or-stooped`) | Subtle shoulder/hip width and head height shifts; stays clearly smaller than soldiers (`TW07`). |
| **Headwear & hair mesh** | `3–4` per region | Flat cap, headscarf, turban, wool beanie, sun hat, bare hair variations appropriate to climate. |
| **Prop & outer layer** | `2–3` per archetype | Jacket/apron/shawl toggles plus carried trade prop (basket, ledger, satchel, cane, lamp, hose). |
| **2-channel cloth tint mask** | `upper` (R) + `lower/headwear` (G) | Tinted at runtime from grounded regional dye tables (ochre, indigo, slate, olive-grey, brick-brown, bleached linen — never faction neon/team colours), paired with skin and hair shade harmony. |
| **Scale & gait phase** | `0.93×–1.06×` scale · `±12%` speed & frame phase | Prevents synchronized marching inside crowds (`maxDrawnPeopleGlobal: 120`, `TW01`). |
| **Idle micro-gestures** | `6` loops | Checks pocket watch, wipes brow, shifts basket/load, talks with hands, leans on stick, adjusts spectacles. |

### 2.2 Vocal and personality variation kit (`VO07` + `VO05`)

To keep total voice downloads inside `VO06`'s **`15 MB` per-match streaming ceiling**, Gemini generates a compact matrix of reusable regional stems (`VO05`), and the browser applies deterministic per-resident Web Audio `voicePrint` shaping on playback:

| Axis | Pool | Detail |
|---|---|---|
| **Regional accent families** | `6` | North African / Levantine · Mediterranean / Southern European · Central / Alpine European · British / Atlantic · Northern / Steppe · Tropical / Wetland Basin (respectful, never caricatures). |
| **Adult age timbres** | `3` | Young adult / light *(also covers `schoolchild` per `VO05`)* · Middle-aged · Elder. |
| **Temperaments** | `5` | `warm` · `practical` · `wry` · `anxious` · `gruff` — picks greeting/interjection prefixes and opinion topic weight (`VO01`). |
| **Pitch / formant micro-shift** | `±60 cents` | Subtle deterministic shift per resident, applied identically to spoken lines and `AU14` non-verbal murmurs/cheers. |
| **Speaking rate & pause trim** | `0.94×–1.06×` rate · `0–140 ms` clause pause | Fast brisk clerks versus unhurried elders without sounding sped up or robotic. |
| **2-band EQ tilt** | `±2.5 dB` (`220 Hz` chest / `2.8 kHz` presence) | Separates neighbours standing at the same well or market stall so two voices never blend. |

---

## 3. 1950s First Cherenkovite War campaign cast (`CM12` & `GV31` — 34 characters)

> **Canon rule:** Per [Storyboard I](../expansion-2050/storyboard-1950-first-war.md), **The Young Chemist**, **The Child from the Roof** (four visual age stages: 9 in 1947, 12 in 1950, 16 in 1954, 18 in 1956), and **The Fisherman of Marsa Zarqa** remain deliberately **unnamed**. The other 31 characters carry grounded 1950s names. Every mission places **3–5** characters directly on the map at a landmark building, tent, ridge, quay, or vehicle alongside `CM11` portrait badges (`calm`, `urgent/speaking`, `shaken`, `static-cut`).

### 3.1 UN Containment Command (`UNCC` — 10 characters)

| ID | Character & Role | Missions & Panels | Desk / Radio / On-Map Landmark | Look & Signature Prop | Gemini Voice & `DS18` Filter |
|---|---|---|---|---|---|
| `C50-01` | **Col. Arthur Hollis** — Sector Four commander | UN 1–4 · Panels 2.1, 2.4, 4.1, 4.5c, 4.8 | HQ tent & bunker (`Sector Command Post`) | Greatcoat, pale-blue helmet, **Marsa Zarqa tea glass** | Warm British baritone; tube radio `300 Hz–3.0 kHz` |
| `C50-02` | **Dr. (Maj.) Ruth Lindqvist** — UN field physician | UN 1, 3 · Panels 1.3, 4.2 | `Field Hospital` & white truce tent | Rolled sleeves, white coat, **pale-blue armband** (no red cross) | Calm Swedish-English; canvas tent ambiance |
| `C50-03` | **Howard Vance-Kerr** — American UN Paymaster | UN 2–3 · Panels 1.3, 2.4, 3.4 | Briefing telephone & pact tent | Wool suit, spectacles, fountain pen & cheque ledger | Crisp mid-Atlantic desk voice; dry telephone |
| `C50-04` | **Sister Claire Moreau** — Field Hospital head nurse | UN 1–2 · Panel 2.1 | `Field Hospital` awning & relief desk | Starched linen veil/coat, **pale-blue lamp**, enamel clipboard | Steady French-English alto; soft ward bed |
| `C50-05` | **Capt. Sam "Bulldog" Kowalski** — Line/Heavy Tank lead | UN 2–4 · Panels 2.2, 4.1 | Forward `Tank Works` apron / lead column | Tanker coveralls, pale-blue beret, grease-stained map | Gruff Polish-American crew radio |
| `C50-06` | **Flt. Lt. Evelyn Shaw** — Spotter & Skyraider lead | UN 3–4 · Panels 4.5c, 5.2 | `Concrete Airbase` tower / `Spotter Plane` | Flying jacket, goggles, throat microphone | Clipped Commonwealth aviation VHF |
| `C50-07` | **Inspector Gen. Nils Bergström** — Daytime clean-up inspector | UN 2, GEC 2 · Panels 2.4, 3.3 | Clean-up gate weighbridge hut | Trench coat, homburg hat, stamped clipboard | Polite Nordic baritone; daytime yard |
| `C50-08` | **Sgt. Maj. Kwame Boateng** — Royal Engineers wall foreman | UN 1–2, 4 · Panels 2.1, 2.3 | Sector Four gate & `Wall Layer` rig | Khaki battledress, pale-blue helmet, steel trowel/rule | Deep West African-Commonwealth cadence |
| `C50-09` | **Cpl. Idris Mansoor** — Gate Four sentry & radio clerk | UN 1–2 · Panel 2.4 | Sector Four sliding gate booth | Greatcoat, rifle slung, field telephone handset | Young Levantine-English tenor; wind & mic click |
| `C50-10` | **Lt. Matteo Conti** — Civil Affairs Liaison Officer (`TW11`) | UN 1, 3 · Panel 2.1 | Marsa Zarqa square & `Civil Affairs Office` | Pale-blue beret, open khaki shirt, satchel of papers & sweets | Warm Italian-English voice; street acoustic |

### 3.2 Non-Aligned Liberation Front (`NALF` — 10 characters)

| ID | Character & Role | Missions & Panels | Desk / Radio / On-Map Landmark | Look & Signature Prop | Gemini Voice & `DS18` Filter |
|---|---|---|---|---|---|
| `C50-11` | **Khalid "Wadi-Six" Darwish** — Raid Leader (`GB-V22`) | Front 1–4 · Panels 2.2, 3.2, 4.5b | `Desert Workshop` & command trailer | Leather flying jacket, goggles on headscarf, SMG | Fast, grinning Egyptian-English aviation headset |
| `C50-12` | **Father Boutros Hanna** — Coptic priest & truce delegate | Front 1, 4 · Panels 1.4, 3.1, 4.2, 4.5b | `Council Tent` & quarry launch lip | Dark cassock, worn wooden book *(closed in 4.5b)* | Gentle resonant Coptic-Egyptian baritone |
| `C50-13` | **Sheikh Ibrahim al-Senussi** — Desert council elder | Front 1–2 · Panels 1.4, 3.1 | `Council Tent` lamp & kettle ring | White cotton robe, wool cloak, brass kettle | Unhurried, dignified Cyrenaican elder |
| `C50-14` | **Pandit Devraj Mehta** — South Asian basin delegate | Front 1 · Panel 1.4 | `Council Tent` & Cairo walkout archive | Khadi waistcoat, round glasses, rolled charter | Measured Indian-English tenor |
| `C50-15` | **The Fisherman of Marsa Zarqa** *(unnamed)* | UN 1, Front 1, 3 · Panels 1.1, 2.1, 3.1, 3.3, 4.2 | Harbour boat crate, camp tent, ridge three | Sun-faded sweater, wool cap, **spinning brass compass** | Low weathered coastal voice; soft cough by 1953 |
| `C50-16` | **The Child from the Roof** *(unnamed — 4 age stages)* | UN 1, Front 1, 3–4 · Panels 1.1, 3.1, 4.2, 4.5b, 4.8, 5.2 | Roof (9), gate (12), quarry (16), Valais snow (18) | Cotton shirt → patched jacket → Alpine coat + **compass** | Light adult voice (9/12) → quiet steady young adult (16/18) |
| `C50-17` | **Layla Mansour** — Chief editor, *The Cairo Lantern* | Front 3 · Panel 3.4 | *The Cairo Lantern* pressroom exit | Ink-smudged blouse, visor shade, galley proof | Urgent, sharp Cairo newsroom alto |
| `C50-18` | **Tariq el-Masri** — Former weighbridge clerk, photographer | Front 3 · Panels 3.3, 3.4 | Ridge three above clean-up quay | Cut-finger wool gloves, long-lens 35 mm camera | Quiet shivering whisper; shutter click |
| `C50-19` | **Amira "Mirage" Haddad** — Ambush-car mechanic & driver | Front 2–3 · Panels 2.2, 3.2 | `Mirage Ambush Car` & `Decoy Site` | Oily overalls, bright headscarf, glare-slat wrench | Brisk, wry Levantine-English alto |
| `C50-20` | **Youssef "Tin-Ear" Saleh** — `Radio Listening Post` operator | Front 2, 4 · Panels 3.2, 4.8 | `Radio Listening Post` mud hut | Rolled shirt sleeves, dual bakelite headphones | Focused, husky radio-tuner voice |

### 3.3 Geneva Energetics Commission (`GEC` — 7 characters)

| ID | Character & Role | Missions & Panels | Desk / Radio / On-Map Landmark | Look & Signature Prop | Gemini Voice & `DS18` Filter |
|---|---|---|---|---|---|
| `C50-21` | **Dr. Viktor Senn** — *Chief Chemist / Commissioner / Chairman* | GEC 1–4, UN 2 · Panels 1.2, 1.5, 2.4, 4.5–5.4 | Lab safe, pact tent, `1956-B` gallery | Lab coat → dark suit → tailored overcoat | Cultured Swiss-German; clean intercom `350 Hz–3.8 kHz` |
| `C50-22` | **The Young Chemist** *(unnamed)* | GEC 1–4, UN 3 · Panels 1.2, 2.4, 3.3, 4.2, 4.3, 4.6, 5.1, 5.4 | Lab bench, furnaces, truce tent, Basel brick | **Oversized white coat** (singed sleeve), powder tin | Clear, earnest young Swiss-French/German voice |
| `C50-23` | **Marcel Rochat** — Zurich commercial attaché | GEC 3–4 · Panels 4.3, 4.5 | Hotel Baur au Lac & `Exhibition Pavilion` | Slim grey suit, **flippable lapel flag pin**, brochure | Velvet, amused hotel-lobby tenor |
| `C50-24` | **Lukas Meyer** — Switching-hall clerk | GEC 4 · Panel 4.7 | Marble European switchboard hall | Sleeve garters, spectacles, **Marta K.'s lamp card** | Tired, careful Swiss clerk |
| `C50-25` | **Heinrich Vetter** — Chief engineer, cabinet computer | GEC 1, 3 · Panels 1.5, 4.1 | Sub-level lab & `Computing Truck` | Slate coat, brass calipers, sand bucket, tape strip | Dry, precise Zurich technical bass |
| `C50-26` | **Commandant Rolf Steiger** — Escort column commander | GEC 2–3 · Panels 3.2, 4.1 | Blue-banded `Precision Rangefinder Tank` | Swiss M18/40 helmet, ivory greatcoat, binoculars | Crisp Alpine garrison intercom |
| `C50-27` | **Benoît "Quay-Book" Favre** — Night quay & manifest clerk | GEC 2 · Panel 3.3 | `Precision Loading Quay` weighbridge | Raincoat, ledger book, wax `ASH` stamp | Soft, uneasy Romandy French-English |

### 3.4 Townspeople, civic leaders and world broadcasters (7 characters)

| ID | Character & Role | Missions & Panels | Desk / Radio / On-Map Landmark | Look & Signature Prop | Gemini Voice & `DS18` Filter |
|---|---|---|---|---|---|
| `C50-28` | **Harbourmaster Mahmoud Ben-ali** — Marsa Zarqa port elder | UN 1, Front 1 · Panel 2.1 | Marsa Zarqa quay & boat shed | Peaked sea cap, wool vest, harbour bell rope | Gruff, warm coastal elder |
| `C50-29` | **Umm Salma** — Quarry-village grandmother | Front 4 · Panel 4.5b | Quarry village courtyard & washing line | Patterned shawl, **glass-ringing blue sleeve** | Quiet, piercing elder alto |
| `C50-30` | **Frau Hanna Zahnd** — Valais Alpine village mayor | GEC 1, 4, Front 4 · Panels 4.6, 5.1 | Valais square & coal-plant gate | Loden coat, knitted scarf, town-hall keys | Practical Swiss-Alpine alto |
| `C50-31` | **Minister Antonín Dvořák** — Dissenting capital official | GEC 4 · Panel 4.7 | Darkened European parliament window | Overcoat draped over suit, candle stub | Shaken, dignified Central European baritone |
| `C50-32` | **Edward Ashworth** — *BBC Overseas* (`15.07 MHz`) | All campaigns · Act I–V | `[PUBLIC WAVE]` London radio | Studio portrait, desk ribbon mic | Formal RP mid-century newsreader |
| `C50-33` | **Nadia Fouad** — *Voice of the Free Basin* (`9.45 MHz`) | All campaigns · Act I–V | `[PUBLIC WAVE]` Cairo shortwave | Studio portrait, coil mic, ink notes | Fierce poetic Maghrebi-Egyptian announcer |
| `C50-34` | **Henri Delacroix** — *Radio-Genève* (`11.86 MHz`) | All campaigns · Act I–V | `[PUBLIC WAVE]` Geneva radio / TV ad | Double-breasted suit, studio placard | Smooth continental radio host & pitchman |

---

## 4. 2050 Reclamation War campaign cast (`EX21` — 23 characters, after `QA11`)

Every 2050 character uses clean digital-telemetry portrait states (`live`, `storm-static`, `offline`), 2050 wardrobe (`CV10`–`CV11`, `CV19`–`CV20`), and reacts to the player's **Panel 3.5 / 4.4 choice** (`2050-A` *Tell the World* vs `2050-B` *Keep it Quiet*).

### 4.1 Northern Clean-Zone Mandate (`NCZM` — 6 characters)

| ID | Character & Role | Missions & Panels | Landmark / On-Map Presence | Look & Signature Prop | Voice & Branch Note |
|---|---|---|---|---|---|
| `C25-01` | **Captain Aigerim Sadyk** — Battery One commander | NCZM 1–4, ERF 4 · Panels 1.1, 2.2, 3.3, 4.2, 4.4 | Frost wall, Gibraltar gun, crater ridge | Heavy NBC greatcoat, thermal chart | Tired steppe officer; refuses fire & sits at table in `2050-A` |
| `C25-02` | **Marshal Ilya Voronov** — Mandate High Command | NCZM 1–2, 4 · Panels 2.2, 4.2 | Encrypted bunker feed | Stern grey service tunic, brass marshal tabs | Clipped encrypted bass; orders firebreak & barrage |
| `C25-03` | **Kairat & Elena Sadyk** — Sector 12 farm couple | NCZM 1 · Panel 1.1 | Snowed-in farmstead 9 km north of 50°N | Quilted winter coats, kerosene lamp, suitcase | Quiet elderly steppe couple (paired homestead card) |
| `C25-04` | **Mayor Grigory Melnik** — 48th Parallel buffer town | NCZM 2 · Panel 2.2 | Buffer-town schoolyard & bus stop | Fur-collared coat, bus whistle & town seal | Stubborn, protective civic baritone |
| `C25-05` | **Cmdr. Astrid Lindholm** — *Orca Carrier* air-boss | NCZM 3–4 · Panel 3.3 | `Orca Carrier` island deck (`10x3`) | Deck-crew vest, twin-cup headset, marshalling wands | Brisk Nordic naval officer |
| `C25-06` | **Sgt. Timur Bekov** — Battery One lead gunner | NCZM 3–4 · Panels 3.3, 4.2 | Gibraltar casemate / crater battery | Sealed tanker helmet, printed `STATION ONE HIT` slip | Steady young gunner; relays refusal in `2050-A` |

### 4.2 Geneva-Orbital Syndicate (`GOS` — 6 characters)

| ID | Character & Role | Missions & Panels | Landmark / On-Map Presence | Look & Signature Prop | Voice & Branch Note |
|---|---|---|---|---|---|
| `C25-07` | **Jonas Weller** — Alpine grid operator | GOS 1–2, 4, ERF 4 · Panels 2.1, 2.3, 2.5, 4.2, 4.4 | Lamp-map desk; school-line tablet | Minimalist slate cardigan, headset | Conscientious Swiss-German; resigns & walks to 3rd chair in `2050-A` |
| `C25-08` | **Executive Director Claire Vaucher** — Boardroom lead | GOS 1–4 · Panel 1.4 | Cloud-deck boardroom beside **1954 dart case** | Tailored white-ivory suit, ceramic mug | Serene, cool corporate alto |
| `C25-09` | **Marcus Chen** — Drop-Group Lead | GOS 2, 4 · Panel 2.3 | Coastal hangar / relay telemetry desk | Matte flight jacket, earpiece boom | Crisp tactical link; cuts past Weller's 6-second pause |
| `C25-10` | **Aurelia Senn-Vaucher** — Orbital tug director | GOS 3–4 · Panels 1.4, 3.5 | LEO telemetry inset (*Rock Seven*) | White pressure-crew pullover, stylus | Cool young technocrat pushing Article 19 |
| `C25-11` | **Chief Counsel Philippe Delmas** — Injunction & Article 19 lawyer | GOS 1 · Panel 2.1 | Region 41 gatehouse (legal notice) | Charcoal raincoat, sealed brief case | Dry legal French-English baritone |
| `C25-12` | **Platform Master Enzo Bellini** — *Helios-4* superintendent | GOS 3 · Panel 3.4 | *Helios-4* upper sea-wall control deck | Sea-rig jumpsuit, hard hat, vault key fob | Tense Italian-English maritime voice |

### 4.3 Equatorial Reclamation Front (`ERF` — 7 characters)

| ID | Character & Role | Missions & Panels | Landmark / On-Map Presence | Look & Signature Prop | Voice & Branch Note |
|---|---|---|---|---|---|
| `C25-13` | **Dr. Mateo Alvarez** — Reclamation lead | ERF 1–4 · Panels 1.2, 2.1, 2.5, 3.2, 3.5, 4.1, 4.4 | Gulf dish shed, floating lab, crater array | Rolled lab shirt, acoustic tuning meter | Warm, exhausted scientist; alone by empty chair in `2050-B` |
| `C25-14` | **Nour** — Young Basel chemist *(grandchild of `C50-16`)* | ERF 1, 3–4 · Panels 1.3, 2.1, 3.2, 3.5, 4.1, 4.4 | Basel brick, ship cabin, Marsa Zarqa stump | **White coat on chair**, **1947 brass compass** | Clear, fierce voice; stays in `2050-A`, leaves in `2050-B` |
| `C25-15` | **Kofi Mensah** — *Free Basin HF* host (`7.18 MHz`) | ERF 1–4 · `[PUBLIC WAVE]` | Coastal pirate shack & packet desk | Headphones, battery bank, brass key | Warm, humorous West African HF voice |
| `C25-16` | **Skipper Ama Boateng** — Trawler generator lender | ERF 1 · Panel 2.1 | Tidal creek jetty behind dish shed | Oilskin bib, battery clamps, lantern | Practical, upbeat Ghanaian coastal alto |
| `C25-17` | **Tariq "Spool" Haddad** — Fiber-optic FPV operator | ERF 2, 4 · Panel 2.4 | `Fiber-Optic FPV Swarm Van` awning | VR headset pushed up, spare glass spool | Quick, sharp Levantine-English tenor |
| `C25-18` | **Capt. Sofia Mendes** — *Converted Drone Carrier* master | ERF 3 · Panel 3.4 | Converted container carrier bridge | Storm parka, brass divider, radio | Steady Lusophone sea-captain alto |
| `C25-19` | **Chief Engineer Priya Nair** — *Helios-4* vault breach lead | ERF 3 · Panels 3.4, 3.5 | *Helios-4* sub-level `1956-B` vault | NBC harness, rugged fibre cable, gauge case | Crisp focused South Asian-English voice |

### 4.4 Townspeople, skippers and independent witnesses (4 characters)

| ID | Character & Role | Missions & Panels | Landmark / On-Map Presence | Look & Signature Prop | Voice & Branch Note |
|---|---|---|---|---|---|
| `C25-20` | **Mayor Adama Diallo** — Gulf harbour mayor (`EX18`) | ERF 2 · Panel 2.5 | Half-dark quay beside `Desalination Plant` | Embroidered linen shirt, town register | Honest, worried West African elder |
| `C25-21` | **Chief Dock Steward Moussa Traoré** — Crystal-quay loaders | ERF 2, 4 · Panel 2.5 | Blue crystal wagons on the quay | Patched work vest, dock tally hook | Blunt baritone; withdraws town support in `2050-A` |
| `C25-22` | **Skipper Zahra** — Unflagged Gibraltar refugee boat (`CU04`) | NCZM 3 · Panel 3.3 | Open wooden fishing boat below Rock | Headscarf, soaked wool sweater, lantern | Quiet, resolute coastal alto |
| `C25-23` | **Dr. Henrik Lindqvist** — Independent crater-core driller | ERF 4, NCZM 4, GOS 4 · Panel 3.5 / `2050-A` | Crater drill-rig press link | Windbreaker, rock-core tray showing **3 dark rings** | Dry, factual Nordic geologist confirming `1956-B` |
