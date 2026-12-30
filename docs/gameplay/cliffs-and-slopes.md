# Cliffs and slopes

Cliffs stop everything on the ground. You go up or down on a ramp, and vehicles tilt while they do.

**Markus, 28 Dec 2026:** "vehicles need to show when they are going up and down a slope, unless the strip mine walls should be stopping vehicles from being able to drive directly over the cliff edges (are those cliffs? if so they don't look like cliffs -> please look at how the original command and conquer games made them and update the methodology for the tiles and add to the queue the fix)".

**Markus, 30 Dec 2026 (`Q89`, `Q90`, `U67`):** Terrain uses a unified signed per-tile `terrainHeight` layer (combining `waterDepth.js` discrete depth levels with `flightHeight.js` vertical screen lift and shadow offsets): up to **10 land height levels maximum** (`-3..+6`: `-1..-3` quarry benches and deep pit floors, `0` base plain, `+1..+6` stepped plateaus and mountains; water tiles keep `waterDepth` `1..3` below `0`), with the **maximum height span determined by map size** (`<= 96`: 4 levels `-2..+1`; `128–192`: 6 levels `-2..+3`; `256–384`: 8 levels `-3..+4`; `512–1024`: all 10 levels `-3..+6`). Base buildings and defences require uniform-height flat ground at `h >= 0` clear of downward cliff/pit rims (except walls and watchtowers/turrets on plateau rims), while negative pit levels (`h < 0`) stay reserved for mobile mines and haul trucks. Mapgen and the Map Editor build terrain by raising and lowering height levels so cliffs and ramps form automatically at `Δh !== 0` boundaries instead of standalone 1-tile rock strips. Airborne planes look ahead and climb smoothly to clear taller plateaus and mountains (`U67`), and crashing aircraft impact tall terrain at its ground height (`C27`).

This page is the plan. The walls of strip mines are meant to be cliffs, but nothing in the game says so yet.

## What is wrong today

| What you see | Why | Row |
|---|---|---|
| Vehicles drive over pit walls | A pit tile knows its depth, but the map never turns it into height. On two test maps 0 of 1,068 wall edges stop anything | `M51` |
| Ground and units look flat regardless of height | Terrain has no vertical screen lift or height-scaled cast shadows like `flightHeight.js` | `M69` |
| Planes fly at fixed heights above level `0` | `flightHeight.js` uses fixed pixel lifts (`110/140/170 px`) and would clip through tall `+2..+6` plateaus | `U67`, `C27` |
| Vehicles look the same on a ramp as on flat ground | Nothing draws a lean | `U44` |
| Building rules ignore plateau rims and pit floors | `elevation` stays `0` everywhere, so builders sit across pit edges and there are no raised buildable plateaus | `B39` |
| Pit walls look like a flat stain | Each tile has its own small rounded piece, a third of a tile high | `M52`, `GV68` |
| Cliffs look like brown pipes | One small lump per tile, the same on both sides, so there is no high and low side | `M52`, `M70`, `GV68` |
| No high ground or height brushes | Generated maps lay 1-tile rock strips with level `0` on both sides, and the editor paints 1-tile cliff blobs instead of raising/lowering height | `M70`, `M71` |

## Unified terrain height and screen lift (`Q89`, `Q90`)

| Map size (longest side) | Max land levels | Height range | Notes |
|---|---|---|---|
| `<= 96` tiles | 4 | `-2..+1` | Pits (`-1` bench, `-2` floor), plain (`0`), low plateau (`+1`) |
| `128–192` tiles | 6 | `-2..+3` | Adds stepped hills/mesas (`+2`, `+3`) |
| `256–384` tiles | 8 | `-3..+4` | Adds deeper shafts/pits (`-3`) and high ridges (`+4`) |
| `512–1024` tiles | 10 | `-3..+6` | Full 10-level span including alpine plateaus (`+5`, `+6`) |

Water keeps `waterDepth` (`1` shallow, `2` middle, `3` deep) below `0`. Simulation coordinates stay deterministic on the flat 2D grid; the renderer applies `groundLiftAt(tileMap, worldX, worldY)` (`M69`) for visual Y offset and shadows, while aircraft add lookahead terrain clearance (`U67`) so planes rise over tall ridges, operate from plateau airfields, and compress cast shadows over high ground.

## Night light and vision across heights (`M72`)

- **Elevated sources reach further downhill:** positive height drop (`sourceElevation - targetLevel > 0`, including watchtower/searchlight mounts `+1` and aerial flares `+3`) extends light reach downhill (`+1.5` tiles per level, capped in `rules.json`) and extends night sight and beacon spotting distance.
- **Light stays trapped in valleys and pits:** light is blocked completely across higher cliff/pit walls and behind intervening hill crests using 3D `traceGridRay` height-horizon checks, and sharply attenuated uphill on passable slopes/ramps (`-45%` reach per level of rise, `0` at `rise >= 3`).
- **Accurate fog and visual pools:** ground observers must have unoccluded 3D sight to spot a valley light from afar (aircraft still spot it from above), remote beacons reveal only the illuminated tiles rather than an unoccluded circle, and `NightLookSystem` renders a terrain-clipped night lightmap plus cliff-clipped headlamp and searchlight cones.

## How the original games did it, and what we take

| Original games | In our game |
|---|---|
| Cliff faces are templates: groups of tiles placed as one picture [1] | Pieces of 2 to 4 tiles, drawn as one rock face |
| A template can be up to 10 by 10 tiles from the second generation on [2] | Long pieces first, small ones for what is left |
| Each tile of a piece has its own height, kind of land and slope [2] | Each piece says where units can go, so picture and rule agree |
| Tall faces carry a second, upright picture that fills the gap between two heights [2] | Faces towards the viewer are 1 to 2 tiles tall |
| Rock and cliff tiles let nobody pass [3] | The same for all ground units |
| Tiberian Dawn has 38 cliff pieces, `S01` to `S38`, mostly 2 by 2 cells, the same shapes in every climate. 150 of their 164 cells block [7] | Each piece has a tile table; its face row and lip row block, only ramps and gaps are free (`GV115`) |
| A piece is painted in the map's own grass, so it disappears into the ground | No turf band or dirt strip baked into a piece: top and foot fade into the map ground (`GV115`) |
| A south face is about one cell tall, the height of a unit | South faces 1 to 1.25 tiles tall (`GV115`) |
| Shadows at the foot are laid over the ground as separate pieces [4] | A shadow and fallen stones at the foot |
| Vehicles tilt when they go up a slope; units made from flat pictures don't [5] | Ours are flat pictures, so we bend or redraw them |
| Units had trouble in the tiles just behind some cliffs [6] | Only the drawn face blocks; units behind it show their outline |

We learn the method and draw everything ourselves. No picture is copied.

## How a cliff is put together

```mermaid
flowchart TB
  A["Line with a high and a low side"] --> B["Longest straight or slanted piece that fits"]
  B --> C["Corners and ends"]
  C --> D["Gap or ramp piece, 4 tiles wide"]
  D --> E["Each tile: height, blocked or free, ramp"]
  E --> F["Pathfinding, sight and fire"]
  E --> G["Drawing"]
```

## A vehicle on a ramp

| Moment | What you see | Speed |
|---|---|---|
| Drives onto the ramp going up | Nose lifts, dark smoke, engine works harder | 80 percent, 65 loaded |
| Over the crest | Nose tips down onto flat ground | Back to normal |
| Going down | Nose down, brake lights on trucks | A little faster |
| Crossing sideways | Leans to the low side | 80 percent |

Sources: [1] [Tiberian Dawn editor terms](https://frimkron.github.io/TibDawnEditorRef/terms.html), [2] [ModEnc, terrain files](https://modenc.renegadeprojects.com/TMP), [3] [ModEnc, land types](https://modenc.renegadeprojects.com/LandTypes), [4] [Mapper's guide](https://www.ppmforums.com/post-505843/ti-mappers-guide/), about a fan-made game on the same engine, [5] [ModEnc, vehicle models](https://modenc.renegadeprojects.com/VXL), [6] [Cliffs and pathfinding](https://ppmforums.com/topic-43421/cliff-pathfinding-questions/), [7] [Tiberian Dawn source, `CDATA.CPP`](https://github.com/electronicarts/CnC_Remastered_Collection/blob/master/TIBERIANDAWN/CDATA.CPP), templates `TEMPLATE_SLOPE1` to `38`. The sizes, speeds and looks in our columns are choices, not taken from there.
