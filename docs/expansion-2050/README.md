# Cherenkovite Century — 2050 Expansion Master Plan

**Status: Active 2050 Expansion design bible & specification.** The two storyboards are the source of truth for the whole game (Markus, 27 December 2026). The other pages here follow them, and `docs/VISION.md` stays Markus's own. The work is in the queue: rows `CM01`–`CM11` for the First War, and `EX01`–`EX20`, `SY01`–`SY18`, `CU01`–`CU05`, `G*-X/Y*`, `S*-X/Y*`, `QA13`–`QA14`, `R12` for the second.

This directory defines the lore timeline, narrative storyboards, 2050 faction evolution, hostile xeno-ecosystem mechanics, and full standalone 2050 land/air/hover/naval roster for **Command & Independent Thought**.

> **Canon anchor:** History diverges in **1947** when fragmented extraterrestrial bolides strike the subtropical belt from the Mediterranean and North Africa across the Levant and southern Asia, depositing **Cherenkovite** (colloquially **Blueglass**). The mineral's extreme energy density derails the nuclear Cold War and sparks the **First Cherenkovite War (1947–1956)** — the setting of the 1950s base game. Ninety-four years after the 1956 Station One catastrophe (and just over a century after the 1947 fall), runaway non-sentient crystal ecology covers roughly **70% of Earth's landmass**, setting the stage for **The Reclamation War (2050)**.

---

## Document index

| Document | Scope |
|---|---|
| [storyboard-1950-first-war.md](storyboard-1950-first-war.md) | **Storyboard I (1947–1956):** 5-act, 28-panel war chronicle of the First Cherenkovite War (`UNCC`, `NALF`, `GEC`) culminating in the Alpine Resonance Catastrophe. |
| [campaign-scripts-1950-first-war.md](campaign-scripts-1950-first-war.md) | **Campaign Scripts I (1947–1956):** All 12 First War missions (`CM05`–`CM07`) with C&C-style channel-surfing briefings, 3-channel live radio broadcasts, rival newspaper front pages, period ephemera, and the 6-part Interwar Century Dossier (1958–2026). |
| [storyboard-2050-reclamation-war.md](storyboard-2050-reclamation-war.md) | **Storyboard II (2050):** 4-act, 19-panel war chronicle of the Reclamation War (`NCZM`, `ERF`, `GOS`), from the Basel hidden-tin discovery and Dead-Lattice breakthrough to the Primary Crater convergence and the ERF player's truth-or-silence ending choice. Also holds the recurring people, the limits on the Syndicate's power, and the outline of three 2050 campaigns of four missions. |
| [campaign-scripts-2050-reclamation-war.md](campaign-scripts-2050-reclamation-war.md) | **Campaign Scripts II (2050):** All 12 Reclamation War missions (`EX15`–`EX17`) with SDR waterfall channel-flip cutscenes, 3-channel live packet/radio broadcasts, post-mission rival media feeds, and full `2050-A` / `2050-B` ending scripts. |
| [factions-and-xeno-ecology-2050.md](factions-and-xeno-ecology-2050.md) | **2050 Faction Identity Sheets & Hostile Xeno-Ecosystem:** `DS02`-grade silhouette, material, HUD, and superweapon specs for `NCZM`, `ERF`, and `GOS`, plus Tier 1–3 crystal zones, razor-veins, spore-vents, vitrified fauna, and piezoelectric Ion Storms. |
| [units-buildings-and-naval-2050.md](units-buildings-and-naval-2050.md) | **2050 Unit, Naval & Building Roster (`DS20` extension):** Armour/weapon matrix, **31 unit roles** (`U01`–`U26` + `N01`–`N05`) carrying forward **every original C&C Tiberian Dawn unit** — headlined by the **2050 NCZM Orca Air Wing** (`Orca Mk.IV Assault VTOL`, `Orca Strike Bomber`, `Orca Carryall`) and **NCZM Missile Gunboat Mk.III** — plus **24 building envelopes** (`B01`–`B24`), per-faction asymmetry breakdown, autonomy/veterancy notes, and counter chart. |

---

> **Units:** the 48 units drawn first belong to 2050. The 1950s units are listed in [`docs/gameplay/units-1950.md`](../gameplay/units-1950.md) (Markus, 27 Dec 2026).

## Century timeline (1947–2050)

```mermaid
flowchart TD
    A["1947: Subtropical Bolide Fall<br/>Cherenkovite ('Blueglass') deposited across<br/>Mediterranean, North Africa, Levant & S. Asia"]
    B["1948–1949: Institutional Fracture<br/>UNCC formed for quarantine; NALF rejects mandate;<br/>GEC granted autonomous Alpine research charter"]
    C["1950–1955: First Cherenkovite War<br/>Riveted diesel armour, glare-slat ambush cars &<br/>Swiss/French oscillating-turret chemical tanks"]
    D["1956: Alpine Resonance Catastrophe<br/>Geneva's power towers at full load, sabotage &<br/>railway-gun barrage seed jet-stream spores"]
    E["1957–1978: Collapse & 1962 Lisbon Truce<br/>Yellow Spore Blooms break mid-latitudes;<br/>bankrupt blocs halt open war for survival"]
    M["1979–2014: Long Peace & Two Grand Mergers<br/>1) UNCC + GEC Grid Dir. -> Railguns & Fire Control<br/>2) NALF + Dissident Basel Chemists -> Dead-Lattice"]
    F["2015–2049: The Great Schism<br/>NCZM (Biosecurity Statism) · ERF (Ecological Commons)<br/>GOS (Corporate Energy Monopoly)"]
    G["2050: The Reclamation War<br/>Full-size Quadcopters, UGVs, Fiber-Optic FPVs,<br/>USV Sea-Drones, Railguns & CERN Particle Beams"]

    A --> B --> C --> D --> E --> M --> F --> G
```

| Period | Milestone | Strategic consequence |
|---|---|---|
| **1947** | Cyrenaica, Levant & South Asian meteor shower | Cherenkovite discovered; ozone-blue luminescence named in Geneva; atomic R&D budgets diverted into crystal energetics. |
| **1948–1949** | Quarantine Charter & Three-Way Split | UN doctors find that the crystal makes people sick. To protect everyone equally, and with American money, the Security Council forms **UN Containment Command (`UNCC`)**. The people it moves off their land, of many faiths, walk out and form the **Non-Aligned Liberation Front (`NALF`)**. Alpine physics consortium wins treaty autonomy as the **Geneva Energetics Commission (`GEC`)**. In public it preaches caution. In private it wants all the crystal it can use: clean synthetic fuel, small batteries, and a room-temperature superconductor that puts its computers and electronics years ahead. |
| **1950–1951** | The Wall | The UN walls off the Cyrenaica crater and moves a town out. The Front raids its convoys. Crystal cracks the wall, and the UN invites Geneva in to clean up, on the promise that everything is destroyed. |
| **1951–1952** | The Night Trucks | Geneva's precision tanks guard the clean-up under the UN flag, while trucks carry the crystal to its laboratories. The Front photographs them, and Cairo's *The Cairo Lantern* prints the 300-truckload story. |
| **1952–1955** | Three-Way War | The UN throws Geneva out in March 1952. Geneva keeps the crater, and all three fight each other. A one-day medical truce in December 1952 (*One Day of Peace*) reveals the crystal has doubled, before commanders shut it down. In 1954 Geneva fires a missile that splits and hits dozens of exact targets, and leaves crystal growing in each. All quietly burn Blueglass to sustain Tier 3–4 war economies; shallow blooms begin outpacing containment aprons. |
| **1956** | Alpine Resonance Catastrophe | After a year of free light Geneva starts to charge for it, and switches off a capital that votes against it. In May it runs its twelve crystal power towers at full load for the first time. The hour is public, and it is the towers' weakest minute. Sabotage cuts the cooling, Station One opens its dome to let out the heat, and stratospheric railway-gun fire falls through it. That releases all the stored power at once and shatters the deep meteor core into stratospheric vapour plumes. |
| **1957–1978** | Exhaustion & The 1962 Lisbon Truce | Each side blames another for 1956, and nobody learns that it took all three. Geneva locks the unread full-load printout in vault `1956-B`, while a young Basel chemist hides a duplicate rolled inside the two truce maps behind a brick wall—unfound until 2050. Multi-continent Yellow Spore Blooms consume mid-latitude agriculture; bankrupt states freeze open war under the **1962 Lisbon Truce**, standardising NBC sealing and maritime lanes. |
| **1979–2014** | The Long Peace & Two Asymmetric Mergers | Former enemies cross-pollinate across old borders: **(1) Northern Grid Pact** (`UNCC` heavy industry + `GEC` high-energy directorate) shares supercapacitors, electromagnetic railguns & fire control; **(2) Basin Technical Concordat** (`NALF` republics + dissident `GEC` Basel chemists) develops the sonic-catalytic **Dead-Lattice** cure, hovercraft & decentralized workshops. |
| **2015–2049** | The Great Schism & Ideological Divergence | Frost-tolerant blooms and energy tariffs shatter both coalitions into three *new* ideological blocs: **NCZM** (authoritarian biosecurity statism above 50°N), **ERF** (ecological commons & soil reclamation below the belt), and **GOS** (post-national corporate grid monopoly in Alpine arcologies, sea-platforms & LEO). |
| **2050** | The Reclamation War | February to November. Cold-tolerant blooms breach the 50th parallel; **GOS** first tries injunctions, blackouts and hired guards; **ERF** proves **Dead-Lattice** soil recovery using drones, heavy quadcopters & USVs; **NCZM** executes *Operation Scorched Border* with manned composite tanks & breaching UGVs; **GOS** intervenes with uncrewed ETC/rail & CERN-lineage particle-beam vehicles on ordinary tracks and wheels, dropped on parachutes from white cargo jets, and HPM C-UAS arrays. |

---

## Faction continuity (1950s base game -> 2050 expansion)

Internal data IDs (`factionA`, `factionB`, `factionC`) remain identical across both eras so HUD token slots, AI configs, and match rules stay clean and uniform.

| Slot ID | 1950s Base Game (*First War*) | 2050 Expansion (*Reclamation War*) | Continuity & shift |
|---|---|---|---|
| `factionA` | **UN Containment Command (`UNCC`)** | **Northern Clean-Zone Mandate (`NCZM`)** | Northern `UNCC` steelworks + northern `NALF` port states, enriched by **Peace-Era Geneva railgun/fire-control tech**; expelled corporate grid operators in the 2026 nationalisations. Doctrine: **authoritarian biosecurity statism**, crewed NBC tanks + loyal-wingman UGVs + hard-kill 35mm C-UAS. |
| `factionB` | **Non-Aligned Liberation Front (`NALF`)** | **Equatorial Reclamation Front (`ERF`)** | Southern `NALF` republics + **defecting Basel `GEC` catalytic chemists** + stranded southern `UNCC` garrisons. Doctrine: **ecological commons**, asymmetric modern drone warfare (full-size combat quadcopters, fiber-optic FPVs, USV sea-drones), vehicle salvage & **Dead-Lattice** soil reclamation. |
| `factionC` | **Geneva Energetics Commission (`GEC`)** | **Geneva-Orbital Syndicate (`GOS`)** | The corporations that grew out of `GEC`: scientists who turned businessmen in the 1950s, sold to both sides, and take whichever pays better, war or peace. Privatised Alpine grid & Basel/CERN aerospace labs + northern orbital/shipping capital. Doctrine: **post-national corporate technocracy**, tiny human cadre commanding **uncrewed ETC/rail & CERN LINAC particle-beam vehicles on ordinary tracks and wheels**, **HPM C-UAS** arrays, drone jets & solar flying wings: ordinary shapes, far more money. |

---

## Alignment with `VISION.md` (V1–V7)

| Vision goal | How the 2050 expansion reinforces it |
|---|---|
| **V1 Classic base-building RTS** | Harvest tiered Blueglass, manage NBC-sealed power grids, build coastal shipyards alongside land factories, and push across contested zones. |
| **V2 Units think for themselves** | Autonomous `U18 drone-carrier` swarms, smart EW point-defence on `U19 ew-rig`, and automatic hazard-avoidance around razor-veins and spore-vents reward goal-level orders rather than micromanagement. |
| **V3 Units learn & show it** | Five-rank veterancy (`Q27`) carries forward; veteran drone controllers tighten target prioritisation, veteran reclamation rigs clear faster, and veteran naval captains coordinate screening arcs. |
| **V4 AI adviser (Ollama)** | Extended state summary feeds ecological creep rates, Ion Storm countdowns, coastal threat lanes, and reclamation ROI to the optional advisor without making it required to play. |
| **V5 Skirmish & multiplayer** | Designed first as a selectable **Era Ruleset (`1950` vs `2050`)** in skirmish and deterministic lockstep multiplayer (`Q32`). Both storyboards double as lore codex, intro briefings, and future mission templates. |
| **V6 Modern comfort** | Grounded Hard-SF 2050 readability: crisp high-contrast composite silhouettes, clear Yellow/Amber/Red zone shading, grounded aircraft telegraphing during Ion Storms, and clean coastal/amphibious pathing. |
| **V7 Classic C&C lineage** | Carries forward classic Command & Conquer (Tiberian Dawn) units and buildings, under our own factions — especially the **Orca Air Wing**, **Mammoth Tank Mk.IV**, **Stealth Tank Mk.IV**, **Obelisk of Light Mk.III**, and **Missile Gunboat Mk.III** — evolved into the 2050 Reclamation War era (tracks, wheels and wings, plus the ERF's hovercraft; zero walking machines per `Q54`). |

### Master chronology (1947–2050)

Unified panel-by-panel timeline linking Storyboard I (28 panels, 1947–1956) and Storyboard II (19 panels plus distinct **`2050-A`** / **`2050-B`** ending cards, Feb–Nov 2050).

| Date | Scene / Ref | Location | Key Event | Factions Involved |
|---|---|---|---|---|
| 14 Oct 1947 | I · 1.1 | Marsa Zarqa, Libya | Burning crystal rocks fall before dawn; compasses spin; glow lingers behind the ridge. | Civilians (fisherman & child) |
| 19 Nov 1947 | I · 1.2 | Geneva Lab | Magnet levitates over crystal; chief publishes warning and locks up the rest; young chemist disagrees. | Geneva |
| 8 Mar 1948 | I · 1.3 | Impact zones | Blue sickness identified; UN draws red rings and relocates residents without asking. | UN (US-funded) |
| 22 Jun 1949 | I · 1.4 | Cairo | Four-faith walkout forms the Liberation Front to reclaim land and self-determination. | Liberation Front |
| 21 Dec 1949 | I · 1.5 | Geneva | Publicly urges restraint; secretly builds fuel, batteries, and cabinet computer with 4 months of crystal left. | Geneva |
| 11 May 1950 | I · 2.1 / 3.1 | Marsa Zarqa | UN seals the crater with a concrete wall; families evacuated; compass points at the wall. | UN, Front, civilians |
| 4 Sep 1950 | I · 2.2 | Crater perimeter | Front raiders rob a UN crystal harvester under smoke cover. | Front vs. UN |
| 19 Feb 1951 | I · 2.3 | Crater wall | Rain accelerates crystal growth, splitting the wall from the inside. | UN, Geneva observing |
| 17 Apr 1951 | I · 2.4 | Crater gate | Clean-up pact signed; Geneva enters under painted blue UN turret bands. | UN, Geneva |
| 23 Sep 1951 | I · 3.2 | Convoy road | Front raids a convoy and discovers long-range slim white tanks under UN blue bands. | Front vs. UN/Geneva |
| 14 Jan 1952 | I · 3.3 | Furnace complex / Port | Cold furnaces; night trucks (marked *contaminated ash*) secretly ship crystal by sea; fisherman and photographer document it. | Front vs. Geneva |
| 3 Mar 1952 | I · 3.4 | *The Cairo Lantern* / Global | *The Cairo Lantern* publishes the photos (300 truckloads to Geneva). | All three |
| 17 Mar 1952 | I · 4.1 | Crater | UN expels Geneva; Geneva wipes blue bands, keeps the crater, defeats UN column. | Geneva vs. UN |
| 2 Dec 1952 | I · 4.2 | Field truce tent | UN doctor, Front priest, and young Geneva chemist share maps; see crystal has doubled. | All three (unauthorized) |
| 29 Dec 1952 | I · 4.3 | Zurich hotel | Geneva salesman sells identical crates to both UN and Front; young chemist watches from the corridor. | Geneva, UN, Front |
| 19 Aug 1953 | I · 4.4 | UN intel | Intercepted manifest shows Geneva uses more crystal (`400 t`) than UN and Front combined. | UN |
| 8 Jun 1954 | I · 4.5 | Urban corridor | Precision splitting missile hits 60 targets; crystal sprouts from every crater hole. | Geneva |
| 2 Sep 1954 | I · 4.5b | Quarry in the Western Desert | The Front raises a crystal gas rocket in full view and hits a UN supply base. At dusk the wind carries the gas back over its own people. | Front |
| 21 Oct 1954 | I · 4.5c | Salt flat with a Geneva airfield | One UN bomber flies in plain sight, is hit, and still drops an atom bomb after one day's warning by leaflet. | UN |
| 14 Nov 1954 | I · 4.6 | Valais Pass, Swiss Alps | Power towers rise over the passes, the largest on the crater. A year of free power is meant to bankrupt the old plants, which Geneva buys and chains shut. | Geneva |
| 12 Jan 1956 | I · 4.7 | Geneva Switching Hall | Free period ends; clerks cut power to non-paying or dissenting cities. | Geneva |
| 6 May 1956 | I · 4.8 | Three command rooms | Geneva prepares to switch on all 12 towers; UN and Front independently plan strikes. | All three |
| 7 May 1956, 4:00 AM | I · 5.1 | Europe / Alps | Towers ignite; computer prints `RING LOAD ABOVE LIMIT`; chemist's warning ignored. | Geneva |
| 7 May 1956, 4:01 AM | I · 5.2 | Alps & Station One | 18-year-old Marsa Zarqa youth blows Alpine cooling; Station One dome opens; UN shells hit through it. | Front, UN, Geneva |
| 7 May 1956, 4:04 AM | I · 5.3 | Station One crater | Stored energy vents into a silent blue column; crystal spores enter high winds. | Global |
| 9 May 1956 | I · 5.4 | London / Cairo / Geneva / Basel | Three front pages blame different culprits; chairman locks warning in vault `1956-B`; chemist hides tin copy behind a Basel brick. | All three |
| 1956–2049 | I · 5.5 | Global | Spores spread across 70% of land; the Basel tin waits behind the brick. | Global |
| 9 Feb 2050 | II · 1.1 | 50° North wall | Crystal breaches frost barrier, growing in snow 9 km inside Mandate territory on Sadyk's family farm. | Mandate |
| 14 Feb 2050 | II · 1.2 | Gulf of Guinea | Dr. Alvarez's dish turns crystal to grey dust; green sprout emerges; Nour hangs white coat on chair. | Reclamation Front |
| 18 Feb 2050 | II · 1.3 | Basel lab | Front chemists (incl. Nour) recover the 1956 tin naming all three causes. | Reclamation Front |
| 21 Feb 2050 | II · 1.4 | Syndicate HQ | Serving 2 billion power customers, directors order proving grounds shut down (courts first, then switch, then jets). | Syndicate |
| Mar–Apr 2050 | II · 2.1 | Gulf of Guinea / Alps | *The Quiet Audit*: injunctions, hired guards and Jonas Weller cutting regional grid power. | Syndicate vs. Front |
| 3 May 2050 | II · 2.2 | Southern border / Sector 12 | Mandate tanks burn a 50 km firebreak, evacuating Captain Sadyk's home town. | Mandate |
| 7 Jun 2050 | II · 2.3 / 2.4 | Gulf of Guinea bay | White cargo jets parachute unmanned tanks; Front counters microwave jamming with fibre-optic drones. | Syndicate vs. Front |
| Jul 2050 | II · 2.5 | Gulf harbour town | Town dependent on crystal income pushes back against reclamation; bypass rigs appear on both sides. | Front, civilians |
| 19 Aug 2050 | II · 2.6 | Multi-front | Three-way war breaks out; autumn crystal storms form overhead. | All three |
| 4 Sep 2050 | II · 3.1 | Storm zones | Crystal lightning grounds all aircraft; war shifts to surface and sea. | All three |
| 9 Sep 2050 | II · 3.2 | ERF floating lab | Alvarez and Nour argue over releasing the Basel strip; Nour leaves her white coat on the chair. | Reclamation Front |
| 22 Sep 2050 | II · 3.3 | Strait of Gibraltar | Mandate cruisers and Syndicate white ships fight for the last clean trade route, with the Front's sea drones darting between them; Sadyk lets an unmarked boat pass. | All three |
| 14 Oct 2050 | II · 3.4 / 3.5 | *Helios-4* platform | Night boarding captures vault tape `1956-B` + gauges matching the Basel tin; choice to Tell the World or Keep it Quiet. | Front vs. Syndicate |
| 23 Nov 2050 | II · 4.1–4.4 | First Crater (Marsa Zarqa) | Dawn dish array charges for 8 minutes amid a three-way battle; Syndicate asteroid drop hits 3 sec before completion (`+7:57`); compass settles due north; crystal dies around the crater. | All three |
| Epilogue | `2050-A` | Crater truce table | **Tell the World:** truce table in grey dust, Sadyk & Nour seated with compass settled north, third chair open as Weller walks in. | All three |
| Epilogue | `2050-B` | Victory rally / Locker | **Keep it Quiet:** victory rally; tin locked in steel locker `2050-B` (matching `1956-B`); Nour's white coat draped over empty chair, Nour gone. | All three |

### What links the two stories

**Character threading (1947 → 2050)**

- **The Young Chemist (1947–1956) → Basel Chemist / Nour & Dr. Alvarez (2050):** The 1956 chemist removes her white coat and hides the tin in Basel (`5.4`). In 2050, mirroring her with Nour's white coat left draped over an empty chair in `Ending 2050-B` (*Keep it Quiet*) turns an anonymous tragedy into a direct generational echo.
- **The Fisherman & Child (1947–1956) → Front Fighters & Nour (2050):** The child watches the fall in 1947 (`1.1`), stands at the closed gate in 1950 (`3.1`), and triggers the Alpine cooling charges at age 18 in 1956 (`5.2`). In 2050, Nour stands on Marsa Zarqa's ruins acknowledging her grandparent's role (`1.3`, `4.1`), connecting both wars' grievances.
- **The UN Commander (1950–1956) → Mandate Battery Officer / Captain Sadyk (2050):** In 1951 the UN commander signs the clean-up pact with a bad feeling (`2.4`); in `Ending 2050-A`, Captain Sadyk's Mandate gunners who read `STATION ONE HIT` stop firing and finally break that cycle of blind compliance.
- **Geneva Chairman / Clerk (1947–1956) → Syndicate Boardroom (2050):** Both prioritize customers over warnings (*"The machine advises waiting. The machine has no customers."* → *"Shut down the proving ground before the data spreads."*).

**Recurring visual & dialogue motifs**

| Thread | First war (1947–1956) | 2050 (*Reclamation War*) |
|---|---|---|
| **Marsa Zarqa** | The fall, seen from its roofs (Storyboard I, `1.1`) | The array stands on its ruins (Storyboard II, `4.1`) |
| **The compass** | Spins during the 1947 fall (`1.1`), points at the wall (`3.1`), swings past the night trucks (`3.3`), passes to the child (`4.2`), spins again in 1956 (`5.2`) | Nour wears it (`1.3`); it spins at the crater (`4.1`) and settles due north when the array turns the crystal to dust (`4.3`, `4.4`) |
| **The white coat & empty chair** | A gift from teacher to assistant (`1.2`), left on an empty chair in 1956 (`5.4`) | Draped over the chair by Nour every night (`1.2`, `2.1`, `3.2`), and left behind over an empty chair in **`Ending 2050-B`** (*Keep it Quiet*, `4.4`) |
| **The Basel tin, tape `1956-B` & locker `2050-B`** | Unread strip (`RING LOAD ABOVE LIMIT` / `COOLING STATIONS LOST` / `STATION ONE HIT`) + truce maps sealed in the Basel tin (`5.4`); chairman locks tape in vault `1956-B` | Tin recovered (`1.3`), matched to *Helios-4* reel `1956-B` (`3.5`), broadcast in **`2050-A`** (*Tell the World*) or locked in steel locker **`2050-B`** (*Keep it Quiet*) |
| **The "Morning" line** | *"It's morning." / "No. Look at the compass."* (`1.1`) → *"Look. It's morning." / "No."* (`5.2`) | *"Look. It's morning." / "For real this time."* (`4.4`) |
| **The machine's advice** | *"The machine advises waiting. The machine has no customers."* (`4.8`) | The same voice on tape in the *Helios-4* vault (`3.5`) |
| **Falling rock & exact guidance** | The 1947 meteor (`1.1`), and the splitting missile of 1954 (`4.5`) | The Syndicate steers a captured mining asteroid down with the grandchild of that guidance — crushing a target and leaving a new ore mine (`1.4`, `4.3`) |

> **Scope note on campaign:** on 26 December 2026 Markus asked for a campaign on one growing map (work-queue rows CM01-CM11). The 1950s storyboard and [campaign-scripts-1950-first-war.md](campaign-scripts-1950-first-war.md) are its story and presentation sources. On 27 December 2026 he also approved the three 2050 campaigns at the end of Storyboard II (rows EX14 to EX17, tested by QA14), scripted in [campaign-scripts-2050-reclamation-war.md](campaign-scripts-2050-reclamation-war.md). They start only when the First War campaigns can be played, which QA11 has to prove first.

---

## Phased implementation roadmap

These six implementation phases are now scheduled as active work-queue rows (`EX01`–`EX20`, `SY01`–`SY18`, `CU01`–`CU05`, per-unit/building `G*-X/Y*` & `S*-X/Y*` rows, `QA13`–`QA14`, and `R12`), sequenced after the 1950s First War base game; the queue rows win where they say more.

| Phase | Proposed Epic | Core Deliverables | Key Technical Dependencies |
|---|---|---|---|
| **Phase 1** | Era Selector & Data Schema | Add `"era": "1950" \| "2050"` filter to `public/assets/data/` loader, schemas, and skirmish setup; add `factionA/B/C` 2050 name/skin overrides (`NCZM`, `ERF`, `GOS`). | Existing `src/data/gameData.js`, `src/theme/colors.js`, `src/ui/MenuScreen.js`. |
| **Phase 2** | Tiered Cherenkovite & Hostile Xeno-Ecology | Tile contamination layer (`yellow` / `amber` / `red`), encroachment tick, `razor-vein` movement/damage hazard, `spore-vent` periodic hazard, territorial `vitrified-fauna` neutral AI, and `ion-storm` weather state machine. | Deterministic simulation clock (`Q32`), `src/mapgen`, `src/ecs`. |
| **Phase 3** | Amphibious/Hover & Blue-Water Naval Layer | Separate navigation layers (`ground`, `hover-amphib`, `naval`, `air`), coastal `B15 shipyard` placement validator, shore-to-sea unloading for `N02 amphibious-transport`, and shallow-water crossing transitions. | `src/pathfinding/NavMap.js`, `src/ecs/PathfindingSystem.js`. |
| **Phase 4** | Drone Swarms, Reclamation Rigs & EW Systems | Sub-entity/loitering munition lifecycle for `U18 drone-carrier`, faction-polymorphic terrain actions for `U17 reclamation-rig` (clear/burn/overcharge), C-UAS microwave/jamming aura for `U19 ew-rig`, and `B16` reclamation/coastal structure. | `src/ecs`, `src/ai` autonomy & Q-learning hooks. |
| **Phase 5** | 2050 Pre-Rendered Low-Poly Sprite Pipeline | Dedicated 2050 low-poly 3D model set, 16-facing renders (`Q52`), team-colour masks, cameos, and `audio-language` expansion bank (composite/VTOL/drone/sonar SFX + TTS voice packs). | `scripts/atlas`, `docs/design-system/unit-art-spec.md`, `Q10`. |
| **Phase 6** | Briefing Codex & Optional Mission Gate | In-game illustrated briefing viewer for both storyboards; the three 2050 campaigns (`EX14` to `EX17`), which Markus approved on 27 December 2026, after the First War campaigns can be played. | `src/ui`, `src/campaign`, `QA11`. |

---

## Visual era contrast at a glance

| Dimension | 1950s Base Game (*First War*) | 2050 Expansion (*Reclamation War*) |
|---|---|---|
| **Core technology** | Riveted steel, heavy diesel, brass dials, glass vacuum tubes, Geneva's cabinet-sized computers, crystal wafers and small batteries | NBC-sealed composite armour, active protection systems, autonomous drones, VTOLs, hovercraft, rail/beam rigs, warships |
| **Atmosphere** | Post-war optimism pushing 1950s engineering too far; localized glowing craters | Hard-SF utilitarian survival on an ecologically overtaken Earth; overcast spore skies, crackling Ion Storms, blue-water ocean corridors |
| **Resource presence** | Bright isolated crystal fields (`Q07`/`Q08`) standing out against calm terrain | Planet-spanning Yellow/Amber/Red tiered contamination biomes with live encroachment and hazardous ecology |
| **Combat domains** | Land + Air (`Q12`), ships with a naval yard and pier (`Q13`) | Full Land + Hover/Amphibious + Air/VTOL + Drone/EW + Blue-Water Naval |
