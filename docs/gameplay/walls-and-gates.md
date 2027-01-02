# Walls, corners, gun placements and gates

Markus, 29 Dec 2026: "wall sections automatically join walls between segments by dragging from previous segment to next (non click drag) or automatically to closest if only one segment is closest. with maximum length... the in between segments need to actually look like wall segments, this needs careful review of what the wall segments look like when built with different directions built in... segments should actually be corners or gun placements or gates."

Numbers here are starting values for `rules.json` and `buildings.json`; `QA06` tunes them.

## Segments and the wall sections between them

A fortified line is not built by clicking thirty `1 x 1` tiles one by one, and a plain stretch of wall does not carry a tiny gate door on every tile. Players place **segments** (anchor nodes), and the game fills the **in-between wall sections** along the straight span between them:

| Kind of piece | Footprint | Role in the line |
|---|---|---|
| **Wall corner / post** | `1 x 1` | End post, 90° corner, 135° bend, T-junction or 4-way cross for that barrier family (`blast-wall`, `wire-fence`, `dragons-teeth`, `rubble-barricade`, `perimeter-fence`, and the 2050 walls). |
| **Gate** | `3 x 1` or `1 x 3` | Dedicated road gate flanked by two gate piers, clearing a full 3-tile pass when open so harvesters, metal trucks, tanks and `3x` builders (`Q55`, `U03`) drive through base streets (`B19`). Turns automatically across the wall span or road (`R` / **Turn** flips it). Opens by itself for own and allied units, blocks enemies and ground fire when shut, and can be locked open or shut on its card. |
| **Gun placement** | `1 x 1` or `2 x 2` | Perimeter defences (`wallAnchor: true`: UNCC Pillbox, Twin Gun Battery, 40 mm Flak Pit, Searchlight Tower, Garrison Blockhouse; NALF Dug-in Gun, Quad Gun Pit, Mortar Nest, Log and Earth Bunker, Buried Tank; GEC Autocannon Pillbox, Oerlikon Radar Flak Post, Heavy Hypergolic Casemate, Wire-Guided Missile Post, Rising Turret; plus shared `turret` / `aa-site` and 2050 perimeter turrets) sit inside the wall line as bastions. Wall spans join their outer abutment sockets without covering firing slits, turret traverse or rear doors. |
| **In-between wall section** | `1 x 1` per span tile | Pure continuous barrier span laid automatically between two segments — no gate shutter, no lifting boom, and no repeated end bollards on every middle tile. Each section has its own health, armour, cover (`C13`), damage look and rubble breach, so shells or a Breaching Tank blow a 1–2 tile gap in a span while the rest of the wall stands. |

### What a gate does

- **Turns with its wall.** Over or beside a wall the ghost turns the way the wall runs; `R` turns it by hand. It takes the place of up to three pieces of the same wall and gives back what they cost, less for damaged ones. It can't replace another kind of wall, another building or somebody else's wall.
- **Opens by itself** in 0.6 seconds for units of its owner and of allies that are on their way through, from 3 tiles off, and shuts 1.2 seconds after the last one. Standing beside it or driving past doesn't open it.
- **Who gets through** is part of the ground each side drives on (`NavMap.gates`, one way map for each side that owns or may use a gate), so routes lead through a shut gate of your own and around an enemy's. Nobody stops or gets built inside one.
- **Locks.** Its box has **By itself**, **Keep open** (enemies get through too) and **Keep shut** (nobody does). A gate waits with shutting until nobody stands in it.
- **Shots** stop at a shut gate and pass an open one. Wire and rubble barricades never stop them.
- **Its picture** is `src/rendering/gateLook.js`: the gate's own sheet once it exists, and until then three pieces of its wall with a striped bar, which fade while it is open.

`src/ecs/building/gates.js` has the rules. A lock is saved with the match, and the command `lock_gate` carries it, so replays and matches over a network stay the same.

## Chain-link fences: vehicles drive over, idle soldiers mend for steel (`B37`)

 Markus, 29 Dec 2026: "do we also have chain link fences and do they operate in the same way? do vehicles drive directly over them and can they be repaired by soldiers nearby when they are idle? (costs steel)"

- **Same segment-and-span placement:** Chain-link perimeter fences (`wire-fence`, redrawn in `RA08` as see-through galvanised diamond wire mesh on thin steel posts with three top barbed-wire strands, plus dedicated `3 x 1` / `1 x 3` chain-link gates and corner posts) use the exact same `B06` / `B35` non-click drag chaining and unique-closest auto-join up to `maxWallSpanTiles` (`8`), rendered across all four straight 3D axes (`E-W`, `N-S`, `NE-SW`, `NW-SE`).
- **Stops infantry, see-through, vehicles drive directly over:** While intact, chain-link sections stop infantry (and light animals) while letting sight and direct gunfire pass through. Ground vehicles (cars, trucks, harvesters, tanks, builders) **pathfind and drive directly over** chain-link sections (`crushableByVehicles: true`, brief `10%` speed dip), bending and flattening each crossed `1 x 1` section onto the ground (`flattened` crushed state from `RA08`) instead of deleting it from the fence span. Once flattened, soldiers can walk through the gap too.
- **Nearby idle soldiers automatically mend for steel:** Friendly infantry standing **idle** within `2` tiles of a `flattened` or `damaged` friendly chain-link fence section (no active move/attack order, not panicking or under fire, no enemy in weapon range, and no unit currently occupying the fence tile) automatically walk up and stand/mend the section back to intact (`4 s` for ordinary soldiers, `2 s` for engineers), spending **`steel`** from the base stockpile (`idleRepairCost: { steel: 1 }` per section in `rules.json` / `buildings.json`, `EC22`). If the soldier gets an order, spots an enemy, or the base has `0 steel`, mending stops cleanly without spamming alerts.

## Two ways wall sections join automatically

Both ways share one maximum clear span (`maxWallSpanTiles: 8` in `rules.json`, configurable per barrier family) and one deterministic command (`PLACE_WALL_SPAN` in `CommandSystem.js`) so lockstep multiplayer, saves and replays stay identical.

### 1. Non-click drag from previous segment to next

1. Place a corner, gate or gun placement — or click an existing friendly corner, gate or gun placement while placing a wall, gate or perimeter defence.
2. Move the pointer toward the next spot **without holding the mouse button down** (non-click drag): the live ghost previews the next segment, every directional in-between wall section along the straight 8-way span (`E-W`, `N-S`, `NE-SW`, `NW-SE`), the span length against `maxWallSpanTiles`, and the combined material cost.
3. **Left-click** sets the next segment, builds all in-between wall sections, and keeps chaining from that new segment to the next as you move the pointer.
4. **Right-click** detaches the live chain back to single-segment placement; a second right-click or `Escape` leaves placement mode without losing a finished ready item.
5. The preview snaps to the nearest of the eight ways and stops at `maxWallSpanTiles`, so a click always builds the longest stretch towards the pointer. A tile that can't be built on turns the stretch red, and so do missing goods.
6. Pressing, dragging and letting go at the other end builds the same stretch. A wall that comes back to where it began, or reaches another one, is finished.

The first piece comes from the build list. Every stretch after it is paid at once by the base that the wall was ordered from: `cornerPostCosts` for the new end and `sectionCosts` for each piece in between. Pieces that stand already cost nothing. The pieces rise one after the other.

### 2. Automatic join to closest when only one segment is closest

1. When placing a segment without an active drag chain, the game checks all eligible friendly segments (corners, gates and wall-compatible gun placements) within `maxWallSpanTiles` that have an unobstructed straight 8-way wall path.
2. **If only one segment is closest** (either a single eligible segment lies within `maxWallSpanTiles`, or one is strictly nearer than every other with no distance tie), the ghost previews and placement automatically builds the in-between wall sections to join it.
3. **If two or more segments tie for closest**, or none lies within `maxWallSpanTiles`, the game does not guess: it places the segment without an automatic span, and the player can immediately non-click-drag from it to the desired neighbour.
4. Holding `Alt` (or toggling **Stand alone** on the build card) places an isolated gun post or corner without auto-joining, and automatic joining never seals off an active factory, refinery dock or headquarters exit without explicit player confirmation.

On phones and tablets ([DS30](../design-system/phone-controls.md)): tap a start segment (or place near a unique closest segment within max length), tap or drag the next segment up to max length, see the directional wall sections and total price, then tap **Build here**.

## Directional wall art and visual review

Under the 45° three-quarter oblique camera (`Q09`, `DS14`) and fixed upper-left sun `(-10, 14, -8)`, rotating or mirroring a single 2D East-West PNG flips sun shadows and breaks foreshortening (`M12`). Every barrier family therefore renders real 3D geometry in `scripts/art/hd/buildings/` for every built direction:

- **Four straight in-between wall axes** (`E-W`, `N-S`, `NE-SW`, `NW-SE`):
  - `E-W` (`—`) and `N-S` (`|`) meet flush across the `48 x 48` tile edges with continuous parapet caps, batters, tie-beams or rubble crests.
  - `NE-SW` (`/`) and `NW-SE` (`\`) span $\sqrt{2}$ tile diagonals across corner-to-corner sockets inside skirted frames so diagonal runs never break into disconnected horizontal ladder rungs or leave step-gaps.
- **Corner and junction posts**: end post, four 90° L-corners (`NE`, `NW`, `SE`, `SW`), 135° cardinal-to-diagonal bends, T-junctions and 4-way crosses, each shaped as a proper bastion pier, timber-and-stone pile or granite pylon rather than two straight walls colliding.
- **Dedicated gates** (`E-W` wall / `N-S` road and `N-S` wall / `E-W` road): UNCC riveted twin-leaf sliding steel blast gate, NALF swung iron-and-timber roadblock gate, GEC hinged red-and-ivory Alpine barrier boom with retracting dragon-tooth sill, plus 2050 composite gates (`idle` shut, `active` opening and open, `damaged`, `critical`, `destroyed`, `build`).
- **Gun-placement abutment collars**: short directional wall collars tying into `1 x 1` and `2 x 2` gun placements flush with their concrete slab or earth revetment while keeping barrels, slits and doors clear.
- **Existing files stay**: the original single-tile sprites (`a-1950-blast-wall`, `a-1950-wire-fence`, `a-1950-dragons-teeth`, `b-1950-rubble-barricade`, `c-1950-perimeter-fence`, `a-wall`, `a-concrete-wall`, `b-wall`, `c-wall`) remain untouched in the repository.

### The drawing contract

The game decides which picture a piece shows. `src/data/wallShapes.js` lists the 47 shapes a piece can have, from a lone post to a cross, and `BuildingLookSystem` turns each wall to the shape that fits what stands beside it. So a wall is joined the moment its sheet exists, with no change to game code.

| | |
|---|---|
| Ids | `<wall id>-joined`: `a-1950-blast-wall-joined`, `a-1950-wire-fence-joined`, `a-1950-dragons-teeth-joined`, `b-1950-rubble-barricade-joined`, `c-1950-perimeter-fence-joined` |
| Sheet | one row for each of `WALL_SHAPES`, in that order. Frame size, anchor and animations come from `WALL_SPECS_1950` in `scripts/art/buildingCatalog.js` |
| Animations | `idle` 1, `damaged` 1, `critical` 1, `destroyed` 1, `build` 4 |
| Model | `scripts/art/hd/buildings/<id>.mjs` with `buildBuilding(THREE, materials, { wallShapes, palette })`, which returns `{ root, applyPose(anim, frame, total, row) }` |

In `applyPose`, `wallShapes[row]` is `{ mask, kind, links }`. Show one arm of wall for each name in `links` (`"N"`, `"NE"`, ...) and the post for every `kind` except `"straight"`.

- **An arm runs on about one whole tile past the edge of its tile.** The script cuts every arm half way to its neighbour. Because the wall goes on behind the cut, colour, outline and shadow of two neighbours meet without a seam. An arm that ends at the edge of the tile leaves a dark line there.
- North to south is foreshortened by the camera, so the model stretches `z` by `√2`, as all buildings do.
- The pattern of an arm must look the same at both of its ends, half way between two tiles, or the joints show.
- Keep a post only a little taller than the wall: the shadow of a tall one is cut off at the next piece.
- Scorch marks and rubble follow the links too, so a shot-up wall still reads as one wall.

`node scripts/art/hd/render-hd-buildings.mjs <id>` draws the sheet in about ten seconds. `node scripts/art/hd/preview-wall.mjs a-1950-blast-wall out.png [idle|damaged|critical|destroyed]` shows all 47 shapes and a sample fort.

Gates have an id of their own (`a-1950-blast-gate`, `a-1950-wire-gate`, `b-1950-barricade-gate`, `c-1950-perimeter-gate`) and two rows: row 0 in a wall that runs east to west, row 1 in one that runs north to south. Animations: `idle` 1 (shut), `opening` 8 (shut to fully open), `damaged` 1, `critical` 1, `destroyed` 1, `build` 4.

Fences of towns, parks and paddocks follow the same contract (`GV163`): `n-1950-fence-<name>-joined` for `cemetery`, `brick`, `railings`, `estate`, `fair`, `post-rail`, `farm-wire`, `hedge` and `drystone`, each with a gate `n-1950-fence-<name>-gate`, 1 tile wide and 3 for the estate. `TW64` puts them in matches. Garden fences in front of homes are small things with pieces of their own ([small things](small-things.md), `GV162`).

### The look to match

A comment on #1149 about the joined walls asks for them to come "closer to what the images and Cutscene images look like". The painted story pictures show what that means (`art/story/storyboard-1/plates/`). Put the picture beside the sheet while drawing:

| Picture | What to take from it |
|---|---|
| `panel-2-1.webp` | The UN wall in the sun: tall slabs of warm grey concrete with joints, a sloped foot, a thick pier at every post that leans against the wall, coiled wire on top. Gate: two leaves of riveted brown steel with crossed braces between two bigger piers |
| `panel-2-3.webp` | The same wall broken: cracks that spread from the hole, bent steel bars, big slabs and small rubble at its foot, rain streaks, small round holes from the formwork |
| `panel-3-1.webp` | The same wall at dusk: each slab a little lighter or darker than the next, a row of wire on brackets |
| `panel-4-6.webp` | Geneva: square stone pillars with a cap, a gate of black iron bars, wire on posts along a low wall, snow on every ledge |
| `panel-1-1.webp` | Dry stone: uneven blocks in warm light |

At match size that means: **joints, stains and worn edges on every face**, no plain flat areas; at least three tones of the same material next to each other; piers that stand out by their width and depth and not by height alone; a light top edge towards the sun and a dark foot where the wall meets the ground. Compare at 100% zoom, because what can't be seen there doesn't help.

### Multi-direction visual review (`B36`)

Every barrier family must be checked both in `?debug=roster&view=walls` and in a live match (`game-check`) across temperate grass, desert sand and winter snow at `100%`, `50%` and `4x` zoom:

1. Closed compound combining `E-W`, `N-S`, `NE-SW` and `NW-SE` spans with 90° and 135° corners, T-junctions, a 4-way cross and free end posts — zero gaps, zero ladder-rung stepping, zero flipped upper-left sun shadows, and zero clipped sprite cells.
2. A `2x` truck and a `3x` builder driving cleanly through an open gate in both orientations, and enemy units blocked when shut.
3. A `1 x 1` pillbox/bunker and a `2 x 2` gun battery/casemate built as segments inside the wall line with spans joining two sides and full weapon traverse/sight clear.
4. One middle section destroyed into rubble between two standing directional neighbours (`E-W`, `N-S` and diagonal), leaving a clear breach that units can drive or walk through and engineers/repairs can mend.
5. Depth sorting (`M28`): soldiers and vehicles standing behind (north of) an `E-W` or diagonal wall section are occluded properly with their owner silhouette, while units in front (south) render cleanly in front of the wall face.

## Rows

`B06` wall segments, gates, gun-placement anchors and span simulation · `B35` non-click drag chaining and closest-segment auto-join UI · `B37` chain-link vehicle overrun & idle-soldier steel repair · `GV111` 1950s directional wall sections, corners, gates and gun joins · `RA08` directional chain-link barbed wire · `B36` multi-direction wall visual review, match wiring and seam audit · `GV112` 2050 directional wall sections, corners, gates and gun joins.
