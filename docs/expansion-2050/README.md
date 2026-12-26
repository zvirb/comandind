# Cherenkovite Century — 2050 Expansion Master Plan

**Status: Design bible & unit specification draft (for Markus's review).** Does not alter `docs/VISION.md` or commit the repository to campaign engine work until Markus schedules implementation rows.

This directory defines the lore timeline, narrative storyboards, 2050 faction evolution, hostile xeno-ecosystem mechanics, and full standalone 2050 land/air/hover/naval roster for **Command & Independent Thought**.

> **Canon anchor:** History diverges in **1947** when fragmented extraterrestrial bolides strike the subtropical belt from the Mediterranean and North Africa across the Levant and southern Asia, depositing **Cherenkovite** (colloquially **Blueglass**). The mineral's extreme energy density derails the nuclear Cold War and sparks the **First Cherenkovite War (1947–1956)** — the setting of the 1950s base game. One century later, runaway non-sentient crystal ecology covers roughly **70% of Earth's landmass**, setting the stage for **The Reclamation War (2050)**.

---

## Document index

| Document | Scope |
|---|---|
| [storyboard-1950-first-war.md](storyboard-1950-first-war.md) | **Storyboard I (1947–1956):** 4-act, 16-panel war chronicle of the First Cherenkovite War (`UNCC`, `NALF`, `GEC`) culminating in the Alpine Resonance Catastrophe. |
| [storyboard-2050-reclamation-war.md](storyboard-2050-reclamation-war.md) | **Storyboard II (2050):** 4-act, 16-panel war chronicle of the Reclamation War (`NCZM`, `ERF`, `GOS`), from the Dead-Lattice breakthrough to the Primary Crater convergence. |
| [factions-and-xeno-ecology-2050.md](factions-and-xeno-ecology-2050.md) | **2050 Faction Identity Sheets & Hostile Xeno-Ecosystem:** `DS02`-grade silhouette, material, HUD, and superweapon specs for `NCZM`, `ERF`, and `GOS`, plus Tier 1–3 crystal zones, razor-veins, spore-vents, vitrified fauna, and piezoelectric Ion Storms. |
| [units-buildings-and-naval-2050.md](units-buildings-and-naval-2050.md) | **2050 Unit, Naval & Building Roster (`DS20` extension):** Armour/weapon matrix, **30 unit roles** (`U01`–`U26` + `N01`–`N04`) carrying forward **every original C&C Tiberian Dawn unit** — headlined by the **2050 NCZM Orca Air Wing** (`Orca Mk.IV Assault VTOL`, `Orca Strike Bomber`, `Orca Carryall`) and **NCZM Missile Gunboat Mk.III** — plus **18 building envelopes** (`B01`–`B18`), per-faction asymmetry breakdown, autonomy/veterancy notes, and counter chart. |

---

> **Units:** the 48 units drawn first belong to 2050. The 1950s units are listed in [`docs/gameplay/units-1950.md`](../gameplay/units-1950.md) (Markus, 27 Dec 2026).

## Century timeline (1947–2050)

```mermaid
flowchart TD
    A["1947: Subtropical Bolide Fall<br/>Cherenkovite ('Blueglass') deposited across<br/>Mediterranean, North Africa, Levant & S. Asia"]
    B["1948–1949: Institutional Fracture<br/>UNCC formed for quarantine; NALF rejects mandate;<br/>GEC granted autonomous Alpine research charter"]
    C["1950–1955: First Cherenkovite War<br/>Dieselpunk armour, stealth raids & raised-track coil rigs<br/>fuelled by open-air Blueglass refining"]
    D["1956: Alpine Resonance Catastrophe<br/>GEC stabilization pulse collides with NALF raid &<br/>UNCC siege barrage; spores enter jet stream"]
    E["1957–2019: The Spreading Century<br/>Unchecked xeno-ecology consumes ~70% of land;<br/>UNCC collapses; maritime trade & arcologies rise"]
    F["2020–2049: Global Realignment<br/>Northern Clean-Zone Mandate (NCZM) walls 50th parallel;<br/>Equatorial Reclamation Front (ERF) unites basin survivors;<br/>Geneva-Orbital Syndicate (GOS) monopolises power"]
    G["2050: The Reclamation War<br/>Cold-adapted spores breach 50th parallel;<br/>ERF proves catalytic Dead-Lattice soil recovery;<br/>Three-way land, sea, air & storm war erupts"]

    A --> B --> C --> D --> E --> F --> G
```

| Period | Milestone | Strategic consequence |
|---|---|---|
| **1947** | Cyrenaica, Levant & South Asian meteor shower | Cherenkovite discovered; ozone-blue luminescence named in Geneva; atomic R&D budgets diverted into crystal energetics. |
| **1948–1949** | Quarantine Charter & Three-Way Split | UN Security Council forms **UN Containment Command (`UNCC`)**. Impact-belt nations form the **Non-Aligned Liberation Front (`NALF`)**. Alpine physics consortium wins treaty autonomy as the **Geneva Energetics Commission (`GEC`)**. |
| **1950–1952** | Cordon & Ambush | Concrete quarantine walls meet fast optical-baffle raiders and experimental raised-track coil tanks. |
| **1953–1955** | The Energetics Addiction | All three blocs quietly burn raw Blueglass to sustain Tier 3–4 war economies; shallow blooms begin outpacing containment aprons. |
| **1956** | Alpine Resonance Catastrophe | Simultaneous harmonic discharge, sabotage, and stratospheric siege fire shatter deep meteor cores into stratospheric spore plumes. |
| **1957–1989** | Collapse of the Cordons | Multi-continent Yellow Spore Blooms emerge along mid-latitude wind belts; conventional agriculture collapses south of 45°N; **UNCC** dissolves into regional emergency authorities. |
| **1990–2019** | Arcology & Littoral Migration | Surviving northern states fuse into the **Northern Clean-Zone Mandate (`NCZM`)**. Basin/island populations form the **Equatorial Reclamation Front (`ERF`)**. **GEC** merges with aerospace/mining conglomerates to build orbital collectors and Alpine arcologies as the **Geneva-Orbital Syndicate (`GOS`)**. |
| **2020–2049** | The Vitrified World | ~70% of landmass is Yellow, Amber, or Red Cherenkovite. Blue-water ocean lanes become humanity's sole clean bulk-freight network. |
| **2050** | The Reclamation War | Cold-tolerant blooms cross the 50th parallel; **ERF** demonstrates the sonic-catalytic **Dead-Lattice Process**; **NCZM** launches *Operation Scorched Border*; **GOS** intervenes to protect its energy monopoly. |

---

## Faction continuity (1950s base game -> 2050 expansion)

Internal data IDs (`factionA`, `factionB`, `factionC`) remain identical across both eras so HUD token slots, AI configs, and match rules stay clean and uniform.

| Slot ID | 1950s Base Game (*First War*) | 2050 Expansion (*Reclamation War*) | Continuity & shift |
|---|---|---|---|
| `factionA` | **UN Containment Command (`UNCC`)** | **Northern Clean-Zone Mandate (`NCZM`)** | Inherited northern steelworks, quarantine doctrine, and concrete barrier engineering; abandoned global diplomacy for brutalist clean-zone survival above the 50th parallel. |
| `factionB` | **Non-Aligned Liberation Front (`NALF`)** | **Equatorial Reclamation Front (`ERF`)** | Evolved from subtropical anti-quarantine militias into a pragmatic military-scientific federation of basin and archipelago survivors fighting to restore living soil. |
| `factionC` | **Geneva Energetics Commission (`GEC`)** | **Geneva-Orbital Syndicate (`GOS`)** | Merged autonomous Alpine research labs with aerospace and crystal-mining capital; relocated leadership to sealed high-altitude arcologies, offshore sea-platforms, and low-Earth orbit. |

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
| **V7 Classic C&C lineage** | Carries forward classic Command & Conquer (Tiberian Dawn) units and buildings, under our own factions — especially the **Orca Air Wing**, **Mammoth Tank Mk.IV**, **Stealth Tank Mk.IV**, **Obelisk of Light Mk.III**, and **Missile Gunboat Mk.III** — evolved into the 2050 Reclamation War era (tracked/hover only, zero walking machines per `Q54`). |

> **Scope note on campaign:** on 26 December 2026 Markus asked for a campaign on one growing map (work-queue rows CM01-CM07). The 1950s storyboard is its story source. A 2050 campaign still needs its own go-ahead from him.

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
| **Phase 6** | Briefing Codex & Optional Mission Gate | In-game illustrated briefing viewer for both 16-panel storyboards; optional scripted skirmish-mission mode **only if** Markus approves amending `VISION.md`. | `src/ui`, explicit Markus approval. |

---

## Visual era contrast at a glance

| Dimension | 1950s Base Game (*First War*) | 2050 Expansion (*Reclamation War*) |
|---|---|---|
| **Core technology** | Riveted steel, heavy diesel, brass dials, glass vacuum tubes, early copper coils | NBC-sealed composite armour, active protection systems, autonomous drones, VTOLs, hovercraft, rail/beam rigs, warships |
| **Atmosphere** | Post-war optimism pushing 1950s engineering too far; localized glowing craters | Hard-SF utilitarian survival on an ecologically overtaken Earth; overcast spore skies, crackling Ion Storms, blue-water ocean corridors |
| **Resource presence** | Bright isolated crystal fields (`Q07`/`Q08`) standing out against calm terrain | Planet-spanning Yellow/Amber/Red tiered contamination biomes with live encroachment and hazardous ecology |
| **Combat domains** | Land + Air (`Q12`), ships with a naval yard and pier (`Q13`) | Full Land + Hover/Amphibious + Air/VTOL + Drone/EW + Blue-Water Naval |
