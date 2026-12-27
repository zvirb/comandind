# Cherenkovite Century — 2050 Expansion Master Plan

**Status: Design bible & unit specification draft (for Markus's review).** Does not alter `docs/VISION.md` or commit the repository to campaign engine work until Markus schedules implementation rows.

This directory defines the lore timeline, narrative storyboards, 2050 faction evolution, hostile xeno-ecosystem mechanics, and full standalone 2050 land/air/hover/naval roster for **Command & Independent Thought**.

> **Canon anchor:** History diverges in **1947** when fragmented extraterrestrial bolides strike the subtropical belt from the Mediterranean and North Africa across the Levant and southern Asia, depositing **Cherenkovite** (colloquially **Blueglass**). The mineral's extreme energy density derails the nuclear Cold War and sparks the **First Cherenkovite War (1947–1956)** — the setting of the 1950s base game. One century later, runaway non-sentient crystal ecology covers roughly **70% of Earth's landmass**, setting the stage for **The Reclamation War (2050)**.

---

## Document index

| Document | Scope |
|---|---|
| [storyboard-1950-first-war.md](storyboard-1950-first-war.md) | **Storyboard I (1947–1956):** 5-act, 26-panel war chronicle of the First Cherenkovite War (`UNCC`, `NALF`, `GEC`) culminating in the Alpine Resonance Catastrophe. |
| [storyboard-2050-reclamation-war.md](storyboard-2050-reclamation-war.md) | **Storyboard II (2050):** 4-act, 19-panel war chronicle of the Reclamation War (`NCZM`, `ERF`, `GOS`), from the Basel hidden-tin discovery and Dead-Lattice breakthrough to the Primary Crater convergence and the ERF player's truth-or-silence ending choice. Also holds the recurring people, the limits on the Syndicate's power, and the outline of three 2050 campaigns of four missions. |
| [factions-and-xeno-ecology-2050.md](factions-and-xeno-ecology-2050.md) | **2050 Faction Identity Sheets & Hostile Xeno-Ecosystem:** `DS02`-grade silhouette, material, HUD, and superweapon specs for `NCZM`, `ERF`, and `GOS`, plus Tier 1–3 crystal zones, razor-veins, spore-vents, vitrified fauna, and piezoelectric Ion Storms. |
| [units-buildings-and-naval-2050.md](units-buildings-and-naval-2050.md) | **2050 Unit, Naval & Building Roster (`DS20` extension):** Armour/weapon matrix, **31 unit roles** (`U01`–`U26` + `N01`–`N05`) carrying forward **every original C&C Tiberian Dawn unit** — headlined by the **2050 NCZM Orca Air Wing** (`Orca Mk.IV Assault VTOL`, `Orca Strike Bomber`, `Orca Carryall`) and **NCZM Missile Gunboat Mk.III** — plus **18 building envelopes** (`B01`–`B18`), per-faction asymmetry breakdown, autonomy/veterancy notes, and counter chart. |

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
    M["1979–2014: Long Peace & Two Grand Mergers<br/>1) UNCC + GEC Grid Dir. -> Railguns & Orbitals<br/>2) NALF + Dissident Basel Chemists -> Dead-Lattice"]
    F["2015–2049: The Great Schism<br/>NCZM (Biosecurity Statism) · ERF (Ecological Commons)<br/>GOS (Corporate Energy Monopoly)"]
    G["2050: The Reclamation War<br/>Full-size Quadcopters, UGVs, Fiber-Optic FPVs,<br/>USV Sea-Drones, Railguns & CERN Particle Beams"]

    A --> B --> C --> D --> E --> M --> F --> G
```

| Period | Milestone | Strategic consequence |
|---|---|---|
| **1947** | Cyrenaica, Levant & South Asian meteor shower | Cherenkovite discovered; ozone-blue luminescence named in Geneva; atomic R&D budgets diverted into crystal energetics. |
| **1948–1949** | Quarantine Charter & Three-Way Split | UN doctors find that the crystal makes people sick. To protect everyone equally, and with American money, the Security Council forms **UN Containment Command (`UNCC`)**. The people it moves off their land, of many faiths, walk out and form the **Non-Aligned Liberation Front (`NALF`)**. Alpine physics consortium wins treaty autonomy as the **Geneva Energetics Commission (`GEC`)**. In public it preaches caution. In private it wants all the crystal it can use: clean synthetic fuel, small batteries, and a room-temperature superconductor that puts its computers and electronics years ahead. |
| **1950–1951** | The Wall | The UN walls off the Cyrenaica crater and moves a town out. The Front raids its convoys. Crystal cracks the wall, and the UN invites Geneva in to clean up, on the promise that everything is destroyed. |
| **1951–1952** | The Night Trucks | Geneva's precision tanks guard the clean-up under the UN flag, while trucks carry the crystal to its laboratories. The Front photographs them, and a Cairo newspaper prints it. |
| **1952–1955** | Three-Way War | The UN throws Geneva out in March 1952. Geneva keeps the crater, and all three fight each other. A one-day medical truce in December 1952 (*One Day of Peace*) reveals the crystal has doubled, before commanders shut it down. In 1954 Geneva fires a missile that splits and hits dozens of exact targets, and leaves crystal growing in each. All quietly burn Blueglass to sustain Tier 3–4 war economies; shallow blooms begin outpacing containment aprons. |
| **1956** | Alpine Resonance Catastrophe | After a year of free light Geneva starts to charge for it, and switches off a capital that votes against it. In May it runs its twelve crystal power towers at full load for the first time. The hour is public, and it is the towers' weakest minute. Sabotage cuts the cooling, Station One opens its dome to let out the heat, and stratospheric railway-gun fire falls through it. That releases all the stored power at once and shatter the deep meteor core into stratospheric vapour plumes. |
| **1957–1978** | Exhaustion & The 1962 Lisbon Truce | Each side blames another for 1956, and nobody learns that it took all three. Geneva locks the unread full-load printout in vault `1956-B`, while a young Basel chemist hides a duplicate rolled inside the two truce maps behind a brick wall—unfound until 2050. Multi-continent Yellow Spore Blooms consume mid-latitude agriculture; bankrupt states freeze open war under the **1962 Lisbon Truce**, standardising NBC sealing and maritime lanes. |
| **1979–2014** | The Long Peace & Two Asymmetric Mergers | Former enemies cross-pollinate across old borders: **(1) Northern Grid Pact** (`UNCC` heavy industry + `GEC` high-energy directorate) shares supercapacitors, electromagnetic railguns & orbital uplinks; **(2) Basin Technical Concordat** (`NALF` republics + dissident `GEC` Basel chemists) develops the sonic-catalytic **Dead-Lattice** cure, hovercraft & decentralized workshops. |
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

### What links the two stories

| Thread | First war | 2050 |
|---|---|---|
| **Marsa Zarqa** | The fall, seen from its roofs (Storyboard I, 1.1) | The array stands on its ruins (Storyboard II, 4.1) |
| **The compass** | Spins on the first night (1.1), proves the trucks are full (3.3), passes to the child (4.2), spins again at the end (5.2) | Nour wears it (1.3); it spins at the crater (4.1) and stops at north (4.3, 4.4) |
| **The white coat** | A gift from teacher to assistant (1.2), left on an empty chair (5.4) | Left on the chair by Nour every night (1.2, 2.1, 3.2), and for good in the silent ending (4.4) |
| **The tin** | Held the powder for the sick (4.2), then the warning (5.4) | Found (1.3), tested against the vault (3.5), shown to the world or locked away (4.4) |
| **"It's morning."** | *"No."* (1.1, 5.2) | *"Yes. This time it is."* (4.4) |
| **The machine's advice** | *"The machine has no customers."* (4.8) | The same voice on tape in the vault (3.5) |
| **Falling rock & exact guidance** | The 1947 meteor (1.1), and the splitting missile of 1954 (4.5) | The Syndicate steers a captured mining asteroid down with the grandchild of that guidance — crushing a target and leaving a new ore mine (1.4, 4.3) |

> **Scope note on campaign:** on 26 December 2026 Markus asked for a campaign on one growing map (work-queue rows CM01-CM07). The 1950s storyboard is its story source. On 27 December 2026 he also approved the three 2050 campaigns at the end of Storyboard II (rows EX14 to EX17, tested by QA14). They start only when the First War campaigns can be played, which QA11 has to prove first.

---

## Phased implementation roadmap (future work-queue epics)

These phases are **proposed future epics**, not active queue rows. No code or `queue_data.py` rows are changed by this document.

| Phase | Proposed Epic | Core Deliverables | Key Technical Dependencies |
|---|---|---|---|
| **Phase 1** | Era Selector & Data Schema | Add `"era": "1950" \| "2050"` filter to `public/assets/data/` loader, schemas, and skirmish setup; add `factionA/B/C` 2050 name/skin overrides (`NCZM`, `ERF`, `GOS`). | Existing `src/data/gameData.js`, `src/theme/colors.js`, `src/ui/MenuScreen.js`. |
| **Phase 2** | Tiered Cherenkovite & Hostile Xeno-Ecology | Tile contamination layer (`yellow` / `amber` / `red`), encroachment tick, `razor-vein` movement/damage hazard, `spore-vent` periodic hazard, territorial `vitrified-fauna` neutral AI, and `ion-storm` weather state machine. | Deterministic simulation clock (`Q32`), `src/mapgen`, `src/ecs`. |
| **Phase 3** | Amphibious/Hover & Blue-Water Naval Layer | Separate navigation layers (`ground`, `hover-amphib`, `naval`, `air`), coastal `B15 shipyard` placement validator, shore-to-sea unloading for `N02 amphibious-transport`, and shallow-water crossing transitions. | `src/pathfinding/NavMap.js`, `src/ecs/PathfindingSystem.js`. |
| **Phase 4** | Drone Swarms, Reclamation Rigs & EW Systems | Sub-entity/loitering munition lifecycle for `U18 drone-carrier`, faction-polymorphic terrain actions for `U17 reclamation-rig` (clear/burn/overcharge), C-UAS microwave/jamming aura for `U19 ew-rig`, and `B16` reclamation/coastal structure. | `src/ecs`, `src/ai` autonomy & Q-learning hooks. |
| **Phase 5** | 2050 Pre-Rendered Low-Poly Sprite Pipeline | Dedicated 2050 low-poly 3D model set, 16-facing renders (`Q52`), team-colour masks, cameos, and `audio-language` expansion bank (composite/VTOL/drone/sonar SFX + TTS voice packs). | `scripts/atlas`, `docs/design-system/unit-art-spec.md`, `Q10`. |
| **Phase 6** | Briefing Codex & Optional Mission Gate | In-game illustrated briefing viewer for both storyboards; optional scripted skirmish-mission mode **only if** Markus approves amending `VISION.md`. | `src/ui`, explicit Markus approval. |

---

## Visual era contrast at a glance

| Dimension | 1950s Base Game (*First War*) | 2050 Expansion (*Reclamation War*) |
|---|---|---|
| **Core technology** | Riveted steel, heavy diesel, brass dials, glass vacuum tubes, Geneva's cabinet-sized computers, crystal wafers and small batteries | NBC-sealed composite armour, active protection systems, autonomous drones, VTOLs, hovercraft, rail/beam rigs, warships |
| **Atmosphere** | Post-war optimism pushing 1950s engineering too far; localized glowing craters | Hard-SF utilitarian survival on an ecologically overtaken Earth; overcast spore skies, crackling Ion Storms, blue-water ocean corridors |
| **Resource presence** | Bright isolated crystal fields (`Q07`/`Q08`) standing out against calm terrain | Planet-spanning Yellow/Amber/Red tiered contamination biomes with live encroachment and hazardous ecology |
| **Combat domains** | Land + Air (`Q12`), ships with a naval yard and pier (`Q13`) | Full Land + Hover/Amphibious + Air/VTOL + Drone/EW + Blue-Water Naval |
