# DS02 Faction identity sheets

**Status: approved by Markus.** Signed off on 26 December 2026. Rows that start after DS02 (DS03 colour tokens, DS18 audio language, DS20 unit roles and balance, DS23 logo and title screen art direction) build on it.

> **For the 1950s base game, the lists win.** Markus, 27 December 2026: units and buildings should match the time, the factions, their philosophy and realism, and not be made to match each other or the existing ones. What each side has is in [units-1950.md](../gameplay/units-1950.md) and [buildings-1950.md](../gameplay/buildings-1950.md). Where a unit or building named here is not in those lists, it is not in the base game.

> **The story is the source of truth** (Markus, 27 December 2026). The sheets below were written before it and describe the first drawings, which are kept as the 2050 set. For anything new, use this table. It wins over every line below that says something else.

### The three sides as the story shows them

| | UN Containment Command | Non-Aligned Liberation Front | Geneva Energetics Commission |
|---|---|---|---|
| **1947 to 1956** ([story](../expansion-2050/storyboard-1950-first-war.md)) | Walls, heavy riveted tanks, doctors, American money. Wants to protect everyone, and decides for them. | War surplus, patched trucks and low fast cars, night raids. Hides with nets, smoke, darkness and digging, **not with cloaking devices**. | Slim ivory precision tanks that shoot twice as far, chemistry, the first computers, thin cables, clean power. **No coils, lightning, beams, magnet weapons, domes or saucers.** |
| **Shapes** | Wide blocks, thick plate, concrete | Low wedges, canvas, netting, chrome on their own cars | Narrow clean hulls on ordinary tracks, long thin barrels, rangefinder ears, long windows |
| **Crystal light** | Pale blue, in the harvester's bins | Faint blue at the lids of drums | Small cyan windows, wafers and vials, from tier 3 |
| **Superweapon** | Atom bomb from a bomber | Crystal gas rocket | Splinter Missile |
| **2050** ([story](../expansion-2050/storyboard-2050-reclamation-war.md)) | Mandate: crewed composite armour, fire | Reclamation Front: drones, hovercraft, the cure | Syndicate: white unmanned machines on ordinary tracks, wheels and wings, and the only weapon in orbit |

What stays from the sheets for new work: the UN's and the Front's outlines and materials, the ivory of Geneva, the team-colour panels and the interface skins (Geneva's as a laboratory desk with dials and paper tape, without high voltage).

**Decisions this page follows**

| Question | Markus's answer | What it means for faction identity |
|---|---|---|
| Q01 Setting | Alternate-history dieselpunk (1950s tech gone wild) | All three factions are built from riveted plate, cast steel, brass, bakelite, enamel paint, glass vacuum tubes and heavy diesel or crystal-drive machinery. |
| Q02 Asymmetry | Fully asymmetric rosters and mechanics | Factions differ in silhouette, proportion, locomotion, materials, tech feel and signature mechanics — never simple recolours. |
| Q03 Factions at launch | Three | `factionA`, `factionB` and `factionC` each receive a full independent identity and roster. |
| Q04 Faction A identity | Heavy armour and fortification: slow, tough, expensive | Wide, low-slung cast-steel blocks, broad dual tracks, bunker-like fortifications, heavy firepower. |
| Q05 Faction B identity | Speed and stealth: raiders, hit-and-run, cloaking | Sleek, tapered aerodynamic hulls, swept fins, light frames, high mobility and low-profile stealth shrouds. |
| Q53 Faction C identity | Experimental tech: tesla coils, raised-track chassis and crystal-powered weapons; powerful but power-hungry and fragile | Tall, ringed, domed silhouettes on narrow raised track pods with copper road wheels, ribbed porcelain insulators, copper coils and crystal-containment globes (no legs, Q54). |
| Q06 Naming | Keep role names (e.g. Light Tank) and only name the factions | Units and buildings use universal role names across all factions; only the three factions carry proper names. |

Other answers noted here without designing them yet: glowing crystal resource fields — designated **Cherenkovite** (*Blueglass*) in 1947 surveys (Q07), full air layer with AA counters (Q12), one superweapon per faction toggled in skirmish setup (Q14), four-tier tech tree (Q17), about 16 units and 14 buildings per faction (Q49), faction-coloured HUD (Q51), and 16 unit facing directions (Q52). Exact hex palettes belong to DS03; sprite framing, masks and lighting belong to DS13–DS14; numerical stats belong to DS20 and the `S*` rows.

## Naming rule (Q06)

Units and buildings keep clear, universal role names in every faction (for example: `Builder Vehicle`, `Harvester`, `Rifle Infantry`, `Anti-Armour Infantry`, `Engineer`, `Scout Vehicle`, `Armoured Transport`, `Light Tank`, `Main Battle Tank`, `Artillery`, `Anti-Air Vehicle`, `Attack Aircraft`, `Heavy Assault Tank`, `Bomber`, `Headquarters`, `Power Plant`, `Refinery`, `Barracks`, `Vehicle Factory`, `Airfield`, `Superweapon`). Players read a unit's job instantly regardless of faction. Only the three factions carry proper names, and their two faction-unique units (`special-1`, `special-2`) are described by functional role until their stats rows land.

| Faction ID | Recommended name | Alternative 1 | Alternative 2 | Tone |
|---|---|---|---|---|
| `factionA` | **UN Containment Command** (`UNCC`) | North Atlantic Containment Pact | Joint Quarantine Directorate | UN-mandated heavy quarantine army, industrial steelworks, civil-defence fortifications |
| `factionB` | **Non-Aligned Liberation Front** (`NALF`) | Meridian Liberation Coalition | Southern Freeholds Front | Resource-rich post-colonial nations, covert militias, speed trials, aerodynamic stealth raids |
| `factionC` | **Geneva Energetics Commission** (`GEC`) | European Research Council | Alpine Energetics Directorate | Autonomous European high-voltage laboratories, ambitious raised-track prototypes, Cherenkovite research |

> **Selection rule:** Code, data files and sprite folders continue using `factionA` / `factionB` / `factionC` (prefix `a-`, `b-`, `c-`) so faction display names can be changed in `public/assets/data/factions.json` without touching art or logic.

---

## Faction A — UN Containment Command (`factionA`)

*Heavy armour and fortification: slow, tough, expensive.*

### Playstyle and asymmetric mechanics

- **Core fantasy:** An unstoppable steel foundry on the move. Faction A advances behind thick sloped armour, anchors territory with bunker walls and heavy turrets, and grinds opponents down through durability and artillery range.
- **Economy & power feel:** Sturdy, well-armoured harvesters and reinforced refineries; steady, dependable power plants with generous headroom for defensive emplacements.
- **Tier 1–4 progression feel:** Tier 1 establishes concrete defences and heavy infantry; Tier 2 brings broad-tracked tanks and repair support; Tier 3 unlocks heavy siege artillery and fortified forward posts; Tier 4 deploys multi-barrelled assault armour and the faction superweapon.
- **Air layer role (Q12):** Heavy, rugged ground-attack aircraft and high-altitude carpet bombers built like flying armoured gunships — slower to turn, hard to shoot down.
- **Signature units (role concepts):**
  - `special-1` *(Heavy Siege / Bunker Tank)*: Slow, dual-tracked fortification breaker with an extra-thick sloped prow and deployable bracing spades for long-range demolition fire.
  - `special-2` *(Mobile Field Bastion / Repair Cruiser)*: Heavily plated support hull that repairs adjacent friendly armour and projects an overlapping anti-infantry firing arc.
- **Superweapon (Q14):** *Orbital/Stratospheric Siege Barrage* (1950s heavy-gun/rocket rail bunker aesthetic) — a massive fixed concrete-and-steel silo/turret launching a concentrated cluster of bunker-busting shells after a visible spool-up warning.
- **Strengths:** Highest unit HP and armour values; best passive base defence and wall network; strong repair synergy; forgiving of momentary positioning mistakes.
- **Weaknesses:** Slowest march and turn speeds; highest unit and building costs; vulnerable to flanking, hit-and-run harassment and high-penetration crystal weaponry before reaching full mass.

### Silhouette language (DS01 Pillar 1)

- **Envelope:** Wide, grounded, rectangular-trapezoidal blocks with a low centre of gravity. Width-to-height ratio typically `1.3:1` to `1.5:1`.
- **Stance:** Planted and immovable. Tracks extend wider than the hull; buildings sit firmly on thick stepped concrete plinths.
- **At 100% and 50% zoom (solid black):** Reads as flat-topped, chamfered, broad-shouldered wedges and boxes with bold barrels and twin vertical exhaust stacks. No narrow raised pods, swept needle noses or exposed fragile trusses.

### Shape motifs (DS01 Pillar 2)

- Sloped cast-steel glacis plates and chamfered 45° corners.
- Broad dual continuous tracks (or quad tracks on the heaviest chassis) with bolted armour skirts.
- Oversized hemispherical or hexagonal cast turrets with raised commander cupolas.
- Twin vertical capped diesel exhaust stacks along the rear deck.
- Heavy rivet seams, tow shackles, folded entrenching blades, and recessed firing slits.
- Concrete blast aprons, buttresses and corrugated blast doors on all structures.

### Materials, wear and team-colour placement

- **Primary materials:** Rolled homogeneous steel, poured concrete plinths, cast iron grates, heavy rubber mudflaps.
- **Secondary trim:** Oxidised brass pressure valves, steel stencil plates, canvas stowage rolls, amber hazard beacons.
- **Wear cues:** Chipped paint along glacis edges and track skirts; dark soot around vertical exhaust stacks; mild oil streaks near hatches.
- **Team-colour panels (DS13 mask):** Placed across the large flat upper glacis, turret roof cheeks and broad side armour skirts — always prominent in the 3/4 oblique view.

### Colour and HUD skin direction (handoff to DS03 & Q51)

- **Surface palette direction:** Warm rolled olive-drab and heavy gunmetal steel, dark charcoal tracks, raw poured concrete, subtle brass accents. Exact hex values and colour-blind checks belong to DS03.
- **HUD skin (`Q51`):** Riveted industrial-enamel console — bevelled steel plates, circular brass pressure dials for power and credits, amber indicator bulbs, bold stamped tab headers, and heavy mechanical toggle switches.

### Key role silhouettes

| Role | Silhouette notes |
|---|---|
| Rifle Infantry | Bulky steel-helmeted trooper with broad padded trench-coat shoulders and thick-stocked battle rifle. |
| Scout Vehicle | Stubby four-wheel armoured car with sloped nose, flat roof deck and compact rotating turret cup. |
| Main Battle Tank | Wide dual-track slab hull, chamfered glacis, broad low turret, thick single long barrel, twin rear stacks. |
| Artillery | Elongated heavy chassis with wide rear recoil spades and a single high-angle braced siege howitzer barrel. |
| Attack Aircraft | Twin-boom or thick-winged prop/turbo-prop armoured gunship with bulky fuselage and slung rocket pods. |
| Headquarters | Stepped concrete foundation supporting a boxy command bunker, armoured blast shutters, crane boom and roof dish. |
| Power Plant | Squat brick-and-concrete boiler house with twin stubby tapered cooling stacks and steel coal/diesel hopper. |
| Superweapon | Thick hexagonal concrete bastion housing a massive elevating siege barrel / rocket gantry ring. |

---

## Faction B — Non-Aligned Liberation Front (`factionB`)

*Speed and stealth: raiders, hit-and-run, cloaking.*

### Playstyle and asymmetric mechanics

- **Core fantasy:** Precision speed and disappearance. Faction B wins by dictating where and when fights happen — probing weak flanks, striking harvesters, breaking line of sight and vanishing behind active stealth shrouds before retaliation lands.
- **Economy & power feel:** Fast, agile harvesters able to dodge raids and pull out of contested Cherenkovite (*Blueglass*) fields; compact, low-signature power generators built for hidden forward outposts.
- **Tier 1–4 progression feel:** Tier 1 floods scouting lanes with fast raiders and skirmishers; Tier 2 introduces cloaking scouts, fast transports and ambushes; Tier 3 deploys stealth-capable armour and mobile radar disruption; Tier 4 adds high-speed strike aircraft, precision raiders and the faction superweapon.
- **Air layer role (Q12):** Sleek, fast swept-wing interceptors and low-altitude stealth strike craft designed for rapid surgical passes and fast exit.
- **Signature units (role concepts):**
  - `special-1` *(Stealth Raider / Cloaked Tank)*: Low-profile wedge tank fitted with retractable dieselpunk optical-baffle shroud plates; briefly cloaks when stationary or between firing cycles to ambush armour columns.
  - `special-2` *(Disruptor / Recon Skimmer)*: High-speed light flanker armed with short-range burst cannons and smoke/signal-jamming canisters that blind nearby turrets and cover retreats.
- **Superweapon (Q14):** *Stealth Jammer & Precision Strike Beacon* (1950s wind-tunnel glider-bomb aesthetic) — a recessed launch pad that hides surrounding structures under a brief radar/shroud field or calls in a high-speed wave of low-observable rocket gliders on the target area.
- **Strengths:** Highest movement and turret-traverse speeds; unmatched scouting and map control; cloaking forces enemies to invest in detectors; excels at multi-front harassment and punishing slow armies.
- **Weaknesses:** Lowest per-unit HP and light armour; loses straight head-on slugfests against Faction A; demands active micro and flank angles; vulnerable to splash damage and dedicated anti-air/detector screens.

### Silhouette language (DS01 Pillar 1)

- **Envelope:** Long, low, sharply tapered wedges and teardrop profiles. Length-to-width ratio typically `1.6:1` to `2.0:1`, keeping height compressed.
- **Stance:** Leaning forward, built for motion. Narrow angled tracks, oversized high-speed wheels, or sleek half-track layouts. Buildings hug the ground with angled canopies and minimal vertical bulk.
- **At 100% and 50% zoom (solid black):** Reads as razor-edged darts, swept chevrons, twin tailfins and streamlined nacelles — immediately distinct from Faction A's boxy rectangles and Faction C's tall towers.

### Shape motifs (DS01 Pillar 2)

- 1950s land-speed record car and racing-boat teardrop cowlings.
- Sharp wedge prows and swept-back vertical tailfins.
- Recessed louver cooling vents instead of exposed smokestacks.
- Brushed chrome speed-strips running front-to-back along engine cowlings.
- Folding hexagonal/faceted stealth baffle skirts and low panoramic cockpit canopies.
- Cantilevered hangar roofs and streamlined curved Quonset-inspired workshops on buildings.

### Materials, wear and team-colour placement

- **Primary materials:** Anodised dark slate alloy, pressed sheet aluminium, brushed chrome trim, tinted aviation plexiglass.
- **Secondary trim:** Matte rubber bellows, canvas aero-covers, perforated heat-shields, crisp stencilled racing numerals.
- **Wear cues:** Light wind-scoured leading-edge paint chips and faint dark exhaust streaks swept horizontally along rear louvers (never heavy mud or rust crusts).
- **Team-colour panels (DS13 mask):** Swept racing stripes, broad dorsal hood cowlings, side fairings and twin tailfin flanks — legible even when units race diagonally across the screen.

### Colour and HUD skin direction (handoff to DS03 & Q51)

- **Surface palette direction:** Dark charcoal/anodised gunmetal slate, matte graphite stealth plates, bright brushed aluminium/chrome strips, high-contrast cockpit canopy glint. Exact hex values belong to DS03.
- **HUD skin (`Q51`):** Streamlined 1950s aviation-cockpit console — curved chamfered bezels, brushed-chrome divider strips, clean recessed pill lamps, crisp needle tachometer gauges, and compact quick-toggle switches.

### Key role silhouettes

| Role | Silhouette notes |
|---|---|
| Rifle Infantry | Lean trooper in sleek visor helmet, angled chest harness, light compact carbine and forward-leaning sprint pose. |
| Scout Vehicle | Ultra-low record-car buggy/trike with sharp pointed nose, exposed rear suspension and twin stubby dorsal guns. |
| Main Battle Tank | Low wedge hull, wide-spaced chevron fenders, flat swept turret sloping back into a short bustle fin. |
| Artillery | Fast wheeled/half-track chassis with a streamlined sloped missile/rocket pod rack angled forward over the cab. |
| Attack Aircraft | Sleek swept-wing dart jet/rocket-interceptor with bubble canopy, needle nose and twin angled vertical fins. |
| Headquarters | Low-profile curved stealth hangar with sloped blast doors, recessed antenna mast and horizontal louver decks. |
| Power Plant | Compact twin-turbine teardrop generator shed with horizontal chrome intake grilles and swept exhaust shrouds. |
| Superweapon | Low recessed triangular launch apron with sliding blast doors revealing a sleek finned rocket-glider ramp. |

---

## Faction C — Geneva Energetics Commission (`factionC`)

*Experimental tech: tesla coils, raised-track chassis and crystal-powered weapons; powerful but power-hungry and fragile.*

### Playstyle and asymmetric mechanics

- **Core fantasy:** Ambition pushing past 1950s safety limits. Faction C fields towering raised-track machines, crackling arc coils and crystal-charged beams that chew through heavy armour — provided the player feeds their enormous power appetite and screens their delicate frames.
- **Economy & power feel:** Harvesters feature magnetic Cherenkovite (*Blueglass*) extraction prongs and glow strongly when loaded; power plants are giant, fragile high-voltage reactors with high output and dramatic chain-reaction risk if neglected or destroyed.
- **Tier 1–4 progression feel:** Tier 1 relies on fragile light infantry and coil pylons that demand early power expansion; Tier 2 brings nimble raised-track chassis and arc-discharge weaponry; Tier 3 deploys crystal-beam artillery and power-boosting relays; Tier 4 unleashes giant heavy-tracked experimental coil tanks and the faction superweapon.
- **Air layer role (Q12):** High-visibility experimental airships, twin-rotor ducted craft or crystal-lit saucer/gyroplanes with fragile lift frames and heavy energy-discharge payloads.
- **Signature units (role concepts):**
  - `special-1` *(Heavy Arc Tank)*: Towering raised-track laboratory tank carrying oversized twin copper induction coils that chain lightning jumps between nearby steel targets.
  - `special-2` *(Crystal Beam Rig)*: Delicate mobile projector mounting a gimballed glowing-crystal lens that fires a concentrated thermal-arc beam, devastating heavy armour while running hot.
- **Superweapon (Q14):** *Resonance Storm Spire* (1950s high-voltage lab tower aesthetic) — a soaring needle spire wrapped in graduated copper rings and glass capacitors that charges visibly before triggering a localised high-voltage arc discharge.
- **Strengths:** Highest burst DPS and anti-armour potency; unique chain-arc and crystal-beam effects; narrow raised track pods with copper road wheels clear tight clutter smoothly and turrets rotate freely of the hull; dramatic battlefield control when fully powered.
- **Weaknesses:** Highest power consumption (low power cripples defences and key weapons immediately per Q16); fragile chassis and high cost per unit; tall silhouettes are easy to spot; losing power plants cripples both offence and defence simultaneously.

### Silhouette language (DS01 Pillar 1)

- **Envelope:** Tall, narrow, ringed and domed vertical silhouettes perched on narrow raised track pods with copper road wheels (distinct from Faction A's broad, low heavy tracks), open space beneath gantry trusses and between coil rings. Height-to-width ratio typically `1.2:1` to `1.8:1` (taller than both other factions in 3/4 oblique view).
- **Stance:** Elevated, poised and slightly top-heavy. Vehicles ride on narrow raised track pods with exposed copper road wheels (no machine has legs, Q54); buildings rise into tiered spheres, ribbed porcelain towers and open steel lattice masts.
- **At 100% and 50% zoom (solid black):** Reads as tall domed hulls over narrow raised track pods, ringed spires, stacked ceramic insulators, glass orbs and open frames — unmistakable against Faction A's broad-tracked blocks and Faction B's flat wedges.

### Shape motifs (DS01 Pillar 2)

- Narrow raised track pods with exposed copper road wheels and visible vertical suspension housings (no legs, Q54).
- Ribbed porcelain high-voltage insulator stacks.
- Stacked copper/brass toroidal induction coils and lightning-rod corona spheres.
- Thick cylindrical glass containment vessels housing glowing resource crystals.
- Curved enamel ivory fairings bolted over exposed dark steel internal frames.
- Open steel lattice gantry cranes, domed observation skylights and sweeping circular power conduits.

### Materials, wear and team-colour placement

- **Primary materials:** Glossy cream/ivory industrial enamel plating, bare brushed copper and brass windings, glazed white/slate porcelain insulators, dark wrought-iron truss frames.
- **Secondary trim:** Thick greenish/clear borosilicate glass domes, rubber high-voltage cabling, bakelite switch panels, glowing ozone-blue/cyan crystal cores (DS01 Pillar 3 reserves glow for crystals, experimental tech and effects).
- **Wear cues:** Heat-blued copper rings, light ozone scorch marks around coil tips and clean lab-maintained enamel panels with sharp caution striping.
- **Team-colour panels (DS13 mask):** Curved ivory carapace domes, upper turret hoods, shoulder cowls and broad structural arch fins — kept separate from the glowing crystal/arc areas so team colour and energy glow never fight each other.

### Colour and HUD skin direction (handoff to DS03 & Q51)

- **Surface palette direction:** Industrial enamel ivory/warm off-white, deep burnished copper/brass, dark iron latticework, glazed porcelain, crisp ozone-blue/cyan crystal glow on weapon emitters and reactors. Exact hex values belong to DS03.
- **HUD skin (`Q51`):** 1950s high-voltage laboratory control desk — matte slate and ivory enamel panels, bakelite rotary dials, glowing glass vacuum-tube power meters, curved oscilloscope readouts, and copper busbar trim.

### Key role silhouettes

| Role | Silhouette notes |
|---|---|
| Rifle Infantry | Lab-security trooper in domed insulated helmet, coiled copper backpack capacitor and boxy arc-projector carbine. |
| Scout Vehicle | Lightweight raised-track scout chassis with a bulbous glass-fronted cockpit dome and exposed copper road wheels. |
| Main Battle Tank | Mid-size raised-track combat tank: curved domed upper hull over narrow track pods, exposed copper road wheels and underslung twin-ring emitter cannon. |
| Artillery | Elevated wide-stanced tracked siege platform unfolding tall vertical crystal-focusing rings and an exposed rear capacitor bank. |
| Attack Aircraft | Twin-ducted-rotor experimental gyro-craft or ringed lift-pod carrying suspended copper discharge coils underneath. |
| Headquarters | Circular domed central laboratory flanked by open gantry arches, spinning induction ring and glowing crystal core chamber. |
| Power Plant | Tall glass-and-copper dynamo sphere perched atop an open truss pedestal with stacked ribbed porcelain insulators. |
| Superweapon | Soaring tapering needle spire encircled by graduated brass torus rings and a crowning oversized corona sphere. |

---

## Cross-faction comparison matrix

| Attribute | Faction A (`UN Containment Command`) | Faction B (`Non-Aligned Liberation Front`) | Faction C (`Geneva Energetics Commission`) |
|---|---|---|---|
| **Core identity** | Heavy armour & fortification | Speed, stealth & hit-and-run | Experimental tech & high voltage |
| **Silhouette geometry** | Wide, flat, chamfered monoliths | Long, low, sharp swept wedges | Tall, open, ringed & articulated |
| **Typical proportions** | Wide & squat (`1.3–1.5 : 1` W:H) | Long & compressed (`1.6–2.0 : 1` L:W) | Tall & vertical (`1.2–1.8 : 1` H:W) |
| **Primary locomotion** | Broad dual/quad tracks | High-speed wheels, half-tracks, low wedges | Narrow raised track pods with copper road wheels (no legs, Q54) |
| **Signature mechanical detail** | Rivets, twin exhaust stacks, concrete plinths | Louvers, chrome speed-strips, swept fins | Copper coils, porcelain insulators, crystal glass |
| **Materials** | Rolled steel, cast iron, concrete, brass | Anodised slate, aluminium, chrome, plexiglass | Enamel ivory, copper/brass, iron truss, glass |
| **Glow budget (DS01 P3)** | None / amber hazard lamps only | Minimal / cockpit glint & faint vents | Controlled ozone-blue crystals & coil arcs |
| **Team-colour panels** | Upper glacis, turret cheeks, side skirts | Racing stripes, dorsal hoods, tailfins | Domed carapaces, turret shoulders, arch fins |
| **Air layer flavour (Q12)** | Heavy armoured gunships & bombers | Sleek swept-wing interceptors & stealth craft | Ducted-rotor / experimental coil-craft |
| **HUD skin feel (Q51)** | Riveted enamel & brass pressure dials | Streamlined aviation cockpit & needle gauges | Lab desk with bakelite dials & vacuum tubes |
| **Primary strength** | Durability, base defence, repair synergy | Mobility, flanking, cloaking, scouting | Burst DPS, anti-armour arcs, crystal beams |
| **Primary weakness** | Slow, expensive, flankable | Fragile, weak head-on, micro-heavy | Power-hungry, fragile, high-risk reactors |

---

## Visual separation examples (role-to-role check)

The three silhouettes below illustrate how the **same universal role name** (`Main Battle Tank`) separates in solid black from the 3/4 oblique camera before colour or team paint is applied:

- **Faction A `Main Battle Tank`:** Broad rectangular dual-track footprint → chamfered slab glacis → wide flat-topped turret → thick barrel → twin vertical rear stacks.
- **Faction B `Main Battle Tank`:** Narrow elongated wedge footprint → pointed fender skirts → low sloped aerodynamic turret → sleek medium barrel → swept rear bustle fin.
- **Faction C `Main Battle Tank`:** Narrow raised track pods with copper road wheels → curved domed rotating turret → side-mounted copper coil drums → twin-ringed crystal projector barrel.

The same distinction applies to **Headquarters**, **Power Plant** and **Superweapon**: a player glancing at any silhouette on the map identifies both **which faction** owns it and **what role** it performs.

## Art and silhouette review checklist (for DS03, DS13–DS14, DS20, DS23)

1. **Solid-black test (DS01 Pillar 1):** Shrink all three factions' equivalents of a role to 100% and 50% gameplay zoom and fill solid black; all three silhouettes must be unmistakable from one another and from neighbouring roles.
2. **Material cohesion (DS01 Pillar 2):** Confirm every motif matches its faction's riveted military-industrial, stealth-raider, or high-voltage lab palette and PBR materials.
3. **Controlled glow (DS01 Pillar 3):** Reserve glowing emissions for resource crystals, Faction C experimental hardware and active weapon effects so the battlefield stays readable.
4. **Universal role names (Q06):** Keep role names identical across factions in data and UI; only faction names and two faction-unique concepts diverge.
