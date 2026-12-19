# DS01 Mood board and visual pillars

**Status: draft for Markus's approval.** Merging the DS01 PR approves this page. Rows that start after DS01 (DS02 faction sheets, DS04 typography, DS19 gameplay feel) build on it.

**Decisions this page follows**

| Question | Markus's answer | What it means for the look |
|---|---|---|
| Q01 Setting | Alternate-history dieselpunk (1950s tech gone wild) | Riveted steel, diesel smoke, valves and gauges, sheet-metal curves, pushed past what the 1950s could really build. |
| Q09 Camera | Three-quarter oblique (classic RTS) | Everything is drawn from one fixed high angle; shapes must read from the top and one side at once. |
| Q10 Art pipeline | Pre-rendered low-poly 3D to sprites | Models are simple and chunky; detail comes from shape, lighting and paint, not from fine geometry or texture noise. |

Other answers that touch the look and are only noted here, not designed: glowing crystal resource fields (Q07), temperate, desert and winter maps (Q21), faction-coloured HUD (Q51), and the three faction directions (Q04 heavy armour and fortification, Q05 speed and stealth, Q53 experimental tech). Faction detail belongs to DS02, colours to DS03, art specs to DS13-DS16.

## The three pillars

### 1. Heavy machines you can read at a glance

Every unit and building is a bold, chunky silhouette that says its role from the three-quarter view at gameplay zoom, before colour or detail is seen.

- Big shapes first: hull, turret, legs or wings, chimney. One dominant feature per role (a long barrel, a tall mast, a drum magazine, a pair of walker legs).
- Low-poly honesty: flat planes and bevelled edges catch one key light; no fine greebles that turn to noise when shrunk to sprite size.
- Size matches power: light units are small and low, heavy units tall and wide. A player should rank threats by outline alone.
- Test: shrink to gameplay size, fill solid black. If two roles look the same, one changes.

### 2. 1950s optimism, overbuilt

The world looks like a 1950s engineer's dream that got the budget and the go-ahead: confident, mechanical, a little too big.

- Materials: riveted plate, cast steel, brass fittings, enamel paint, glass dials, rubber hoses, canvas. Wear shows as chipped paint and soot, not rust heaps.
- Shapes: streamlined cowlings, round portholes, fins, stacked exhausts, searchlights, radio masts, pressure tanks.
- Motion and life: smoke puffs from stacks, pistons and gears that move when a building works, lights that blink on masts.
- Graphic language for UI comes from the same era: stencilled numbers, enamel plates, dial gauges and toggle switches, kept clean and flat enough to read at small size.

### 3. Clear battlefield, bright signals

The ground is calm and muted so that what matters glows: crystals, team colour, fire and the player's own orders.

- Terrain (temperate, desert, winter) uses low-saturation, mid-value colour with soft lighting. It never competes with units.
- Crystals are the brightest natural thing on the map: they glow and give off light onto nearby ground, so resource fields are found instantly.
- Team colour sits on large, flat panels of every unit and building (DS13 team-colour mask), never only on small trim.
- Effects follow a code: what a weapon is tells you how it looks (DS16). Explosions are short and readable, then smoke clears quickly so the fight stays visible.
- One light direction for every sprite (set in DS13), so shadows agree and the scene feels like one place.

## Reference images (described, not copied)

These are kinds of real-world and generic material to look at for mood. They are descriptions to search for and study, not files to copy into the repo. Nothing here names or shows another game.

| # | Reference | What to take from it | Pillar |
|---|---|---|---|
| 1 | Black-and-white photos of 1940s-50s tank factories: hulls on assembly lines under skylights | Scale of heavy industry, repeated shapes, hard top light | 2 |
| 2 | Cutaway drawings of 1950s locomotives and diesel engines | How machines show their insides: pistons, pipes, tanks, readable mechanical logic | 2 |
| 3 | 1950s streamlined industrial design: radios, toasters, cars with chrome fins | Rounded cowlings, fins and chrome strips for the "optimistic" side of the world | 2 |
| 4 | Aerial photos of mid-century airfields and depots from a high angle | How buildings, roads and vehicles read from above at an oblique angle | 1, 3 |
| 5 | Painted tin and die-cast toy vehicles from the 1950s | Chunky simplified forms, flat enamel colour, bevelled edges: close to the low-poly look | 1 |
| 6 | Architectural scale models of factories and power plants | Simplified buildings that still read clearly, clean materials, soft shadows | 1, 3 |
| 7 | Mid-century public-information and industrial posters | Bold flat colour, strong silhouettes, stencil and geometric lettering for UI and title art | 2 |
| 8 | Cockpit and control-room panels from 1950s aircraft and power stations | Dials, toggle switches, enamel labels: source for HUD widgets and the sidebar | 2 |
| 9 | Tesla-coil and high-voltage lab photographs | Arcs, coils, insulators, ozone-blue light for the experimental-tech direction | 2, 3 |
| 10 | Prototype walking machines and early robotics experiments (photos and engineering sketches) | Walker legs, hydraulics, believable weight for walker units | 1, 2 |
| 11 | Mineral and geode macro photography, especially fluorescent minerals under UV | Facets, inner glow and colour of the resource crystals | 3 |
| 12 | Concrete coastal bunkers and fortifications photographed in daylight | Thick sloped walls, firing slits, the heavy-fortification direction | 1, 2 |
| 13 | Fast racing boats and record cars of the 1950s | Long, low, aerodynamic shapes for the speed-and-stealth direction | 1 |
| 14 | Satellite and high-altitude photos of farmland, desert and snowfields | Calm, low-saturation ground colour and texture scale for the three biomes | 3 |
| 15 | Night photos of industrial sites lit by sodium lamps and searchlights | How light pools and glows pick out important things against a dark scene | 3 |
| 16 | Wartime camouflage and dazzle-paint pattern sheets | Large flat paint areas and patterns; where team colour can live on a vehicle | 1 |

## What the game must never look like

- **Like another game.** No unit, building, faction, logo, HUD or effect that copies or closely recalls an existing RTS. If a sketch reminds a reviewer of a specific game, it is redrawn.
- **Photoreal or gritty-grey.** No muddy brown-grey palettes, no photo textures, no realistic gore.
- **Modern military.** No present-day camouflage, stealth fighters, drones, digital screens or modern weapons. Technology stops at what 1950s engineers could imagine.
- **Cartoon or chibi.** Proportions stay believable and heavy; no big heads, bouncy squash-and-stretch or toy-box colours.
- **Noisy detail.** No fine greebles, thin lines or texture noise that flicker or blur when sprites are scaled down or zoomed.
- **Neon sci-fi.** No glowing circuit lines, holograms or energy weapons everywhere. Glow is kept for crystals, experimental tech and effects, so it stays special.
- **Mixed angles or lights.** No sprite drawn from another camera angle or lit from another side.
- **Ripped or traced art.** Every image is made for this game, in code or by hand, from scratch.

## Quick checks for every art PR

1. Does the role read from the black silhouette at gameplay zoom? (Pillar 1)
2. Could this machine have been dreamed up by a 1950s engineer, and does it look built from steel, rivets and paint? (Pillar 2)
3. Does the ground stay calm while crystals, team colour and effects stand out? (Pillar 3)
4. Does anything on the "never" list apply?
