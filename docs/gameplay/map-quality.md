# Maps and towns that hold together

**Markus, 2 January 2027:** "fix map generation - generate maps, inspect every visible screen to identify issues with how maps are generated using the pated text. Fix the generation of maps to ensure that we fix all identified issues." "Do something similar for town generation and the rules that surround it." "please identify issues on maps like crystals growing in water and add queued rows to fix each identified issue."

Part 1 is the guidance Markus gave, in full. Part 2 is what the maps of 2 January 2027 show. Every job on maps or towns is checked against part 1 before it is done.

## Part 1: the guidance

A generated RTS map fails these concepts in two opposite ways: too much randomness (which breaks seamlessness, cohesion, and coherence) and too much regularity (where periodicity and uniformity expose the underlying grid and kill realism).

### 1. How a generated map breaks each concept

| Concept | How it fails on an RTS map | What it looks like |
|---|---|---|
| **Seamlessness** | Tile edges don't match in color, texture, or geometry. | Visible grid lines, sharp color steps between adjacent tiles, or ground textures that abruptly stop at a tile border. |
| **Cohesion** | Adjacent tiles don't look like they belong to the same world or lighting setup. | One tile has warm shadows pointing left while its neighbor has cool shadows pointing right; mismatched pixel density, saturation, or contrast. |
| **Coherence** | Individual tiles look fine, but the macro layout makes no physical or tactical sense. | A lush forest tile sitting directly next to cracked desert with no transition; a road that dead-ends into a cliff; buildings or ruins placed on steep slopes. |
| **Continuity / Contiguity** | Multi-tile features fail to connect cleanly from tile A to B to C. | Cliffs that suddenly vanish into flat ground without a ramp or taper; rivers that break into disconnected puddles; shorelines with missing corner pieces. |
| **Periodicity / Uniformity (the reverse trap)** | In terrain, unwanted periodicity or uniformity is a bug, not a feature. | The "wallpaper effect": identical rock clusters, grass tufts, or sand ripples repeating at fixed intervals across the map. |

### 2. Unrealistic and inconsistent patterns to look for

When auditing a generated map, scan for these specific failure patterns:

- **Grid-aligned repetition (checkerboarding and striping):** A distinct detail (a dark pebble, a tuft of scrub, a crack) repeats in straight horizontal, vertical, or diagonal lines. The human eye is wired to spot repeating landmarks even if the base texture is subtle.
- **Orphaned and illegal adjacencies:** A transition tile (like a sand-to-grass edge or a cliff face) placed next to a tile it wasn't designed to touch, leaving a jagged "bite" or an exposed flat edge.
- **Impossible geography:** Water that flows uphill or terminates without a basin; cliffs that form an open wall with flat ground on both ends (creating an optical illusion where elevation is ambiguous).
- **Micro-clutter and "confetti" noise:** Single-tile patches of terrain (one lone water tile, one isolated tile of mud) scattered randomly across a biome. Real terrain clusters in organic patches, not static noise.
- **Scale and readability mismatches:** Ground detail that is too high-contrast or too large relative to units, making the terrain compete with tanks and infantry for visual attention.

### 3. How to identify these patterns so you can fix them

Catching these issues reliably requires combining visual inspection passes (to catch what the eye hates) with automated checks (to catch what scales across huge maps).

**Visual inspection passes**

- **The macro zoom-out pass (25%–50% zoom):** Zoom far out until individual tiles disappear. Unwanted periodicity (wallpaper tiling, diagonal striping) and broken coherence (confetti noise, unnatural biome borders) jump out immediately at low zoom even when they look fine up close.
- **The grayscale / luminance pass:** Desaturate the map to black and white. This strips away color distraction and instantly exposes broken cohesion (tiles that are too bright or too dark compared to neighbors) and seamlessness errors (bright/dark seams along tile edges).
- **The grid-toggle pass:** Flick a 1-pixel tile grid overlay on and off. If your eye can still see where the grid lines were after turning the overlay off, you have a seamlessness or edge-contrast problem.
- **The pathing and silhouette pass:** Overlay walkability/elevation data (e.g., red for impassable, green for passable) on top of the art. Anywhere the visual terrain looks passable but the data says blocked, or vice versa, is a coherence bug.

**Automated / programmatic detection**

If you are generating maps via code, you can flag most inconsistencies automatically before a human ever looks at them:

- **Edge-socket / adjacency validation (catches broken continuity):** Assign each tile edge a tag (e.g., sand, grass, cliff_high, water_edge). Loop through every (x, y) cell and verify its North/South/East/West sockets match its neighbors' opposite sockets. Any mismatch is logged with exact coordinates.
- **Edge-pixel delta check (catches broken seamlessness):** For every pair of adjacent tiles, compare the average brightness and RGB values along their shared 1-pixel border. Flag any border where the average color jump exceeds a set threshold (excluding intentional hard edges like cliffs or walls).
- **Connected-component and orphan checks (catches confetti noise and broken contiguity):** Run a flood-fill across each terrain type and elevation layer. Flag any isolated region smaller than a minimum tile count (e.g., a 1–2 tile puddle or rock patch) and any cliff/shoreline chain that doesn't form a closed loop or exit the map edge.
- **Autocorrelation / frequency check (catches unwanted periodicity):** Slide a window of the map over itself (or check variant IDs in a local radius). If the same tile variant ID appears within a 3×3 or 4×4 neighborhood, or if pixel brightness repeats at exact multiples of the tile width, flag it for variant swapping or macro-noise tinting.

## Part 2: what the maps show

Measured on 2 January 2027 on 61 generated maps (four climates; land, coast, islands and the across-the-water kinds; 2, 4 and 8 players), and looked at in a running match in all four climates.

![Crystals in the open sea, a pit in the sea with a square ring, a town on a crystal crater, crystals on a road with step lines on the hills, desert scrub in rows, a river bed beside scraps of road](map-faults-2027-01-02.jpg)

![A common field, a diamond of equal blue crystals, and a rich one, a diamond of equal violet spires](crystal-fields-2027-01-02.jpg)

![A crater core of flat blue circles with cut blocks round it, and the spore tree in the middle of a common field](crystal-cores-2027-01-02.jpg)

| Fault | What was measured | Row |
|---|---|---|
| Crystals and their spore tree stand in the open sea | Island maps: 8 of 19 fields are crystals with water all round, no other land. Two shores: 4 of 19. Coast maps: 5 fields on round islets of one shape | M74 |
| Pits lie in the sea or over a lake, inside a square ring of earth | 41 of 61 maps have a pit area with water in it, 110 pits | M75 |
| Crystals look copied and pasted | Match for two, seed 23: 14 common fields are one and the same diamond of 25 tiles, 4 rich ones the same diamond of 13. All start full grown, one in the middle of each tile, from one picture of each kind (picture below). Since M93 and M94 each field is a seam of its own, with crystals of all sizes along a crack in dead, torn earth that glows where it is deep, and the spore tree stands in front of them; only islets in the sea keep the diamond until M74 | M93 and M94, done; GV132 |
| Crystal cores look like a target | Three flat blue circles, six straight lines and square blocks, drawn over the grass. Common fields have a white star on the tree in their middle (picture below) | GV133, M95 |
| Spreading crystal fills a square, then stops | The next one always comes on the first free tile of a square ring round the spore tree, at most 2 tiles from it. 25 crystals become 29 to 41 within 90 seconds, and no more in an hour. Since EC83 a seam gets longer at the ends of its cracks over 15 minutes | EC83, done |
| Crystals grow across the road out of the base | Seen at the start of a temperate land map | M76 |
| The same 19 fields at the same places on every map, in 3 shapes | 1 layout for 3 seeds, in each of 6 kinds of map | M77 |
| Water touches grass with no shore, lakes have straight and stepped sides, every base has the same round pond behind it | 296 to 457 tile borders per land map, 676 to 768 on islands; the pond has 61 tiles every time | M78 |
| Rivers stop in the grass and start again | Several separate pieces on a wetland map | M79 |
| Roads end in a field with a cut edge, and lie about as single slabs | 94 scraps under 30 tiles on 61 maps; on coast maps up to 18 pieces | M80 |
| Bridges of loose rows in two materials, across lakes that one could drive round | Temperate, desert and wetland maps | M81 |
| Islands are the same two round cakes for every seed, cut by a straight channel, without beach, tree or road | 0% trees, 0.1% shore on temperate, desert and winter islands | M82 |
| Hills are drawn as thin right-angled lines, like a plan of stairs | All climates; 670 to 3,900 steps per map without a slope or a face | M83 |
| Confetti: patches of 1 or 2 tiles | Wetland: 245 to 289 of 303 to 374 shore patches | M84 |
| Desert scrub stands in straight rows | Seen at half zoom over the whole screen | M85 |
| The same crystal crater five times, with blocks of cut sandstone in every climate, also in the sea | All kinds of map | M86 |
| Wetland water looks like wet earth, and its pits are drawn with the old flat orange tiles | Wetland maps | M87 |
| Herds start inside woods, on roads and across steps | 26 maps with herds in woods, 50 across a step | M88 |
| The validator gives these maps 86 to 100 of 100 points | It looks at none of the faults above. The map check does, see below | M73 |

### The check

`npm run maps:check` generates 13 maps in all climates and kinds, lists each fault of the table below with its tile, draws the worst ones, and fails when a map has more than [limits.json](../../scripts/maps/limits.json) allows. CI runs it with three maps. In a match, `?debug=mapcheck` shows the same faults, with a grid, in black and white, and in red and green for where units can go. Most on one map, for each 256 x 256 tiles, on 2 January 2027:

| Fault | Land | Coast | Islands | Across the water | Mirrored | Row |
|---|---|---|---|---|---|---|
| Crystal fields in or cut by water (`crystal-in-water`) | 0 | 4 | 9 | 9 | 0 | M74 |
| Crystal fields that are a copy of another (`copied-field`) | 0 | 4 | 7 | 7 | 0 | M93 |
| Crystal fields where every tile holds the same (`even-field`) | 0 | 4 | 8 | 8 | 0 | M94 |
| Pits in or beside water (`pit-in-water`) | 1 | 6 | 4 | 4 | 0 | M75 |
| Borders of water and land without a bank (`no-shore`) | 10 | 1296 | 1930 | 1164 | 214 | M78 |
| Straight shores longer than 4 tiles (`straight-shore`) | 54 | 84 | 66 | 75 | 53 | M78 |
| Shores like a staircase (`stepped-shore`) | 26 | 22 | 8 | 12 | 0 | M78 |
| Lakes that are a copy of another (`copied-water`) | 2 | 15 | 6 | 5 | 21 | M78 |
| Rivers that stop in a field (`river-stops`) | 2 | 0 | 2 | 2 | 0 | M79 |
| Scraps of road under 30 tiles (`road-scrap`) | 0 | 0 | 0 | 0 | 0 | M80 |
| Roads that end in nothing (`road-end`) | 1 | 6 | 0 | 0 | 2 | M80 |
| Steps in height that nothing shows (`step-without-face`) | 3771 | 4084 | 5055 | 8172 | 3416 | M83 |
| Straight steps longer than 5 tiles (`straight-step`) | 102 | 176 | 107 | 230 | 138 | M83 |
| Patches of 1 or 2 tiles (`confetti`) | 6 | 28 | 1 | 2 | 12 | M84 |
| The same plant twice within 4 tiles (`same-plant`) | 4867 | 4579 | 2947 | 5529 | 3896 | M85 |
| Herds in woods, on roads or across steps (`herd-blocked`) | 3 | 5 | 2 | 3 | 2 | M88 |

None on any of these maps: colour jumps between neighbouring tiles, grids in the pictures, plants in rows, cliff pieces that don't fit, seeps or towns on blocked ground. Every row that mends a fault lowers its limit with `npm run maps:check -- --lower-limits`.

**Walls along the water (M92).** Markus, 2 January 2027: "Most maps have too little exposure to the water with a ridge at the waters edge". In his match on islands 826 of the 896 tile borders between a home island and the sea are cliff, 92%, as a ring one tile thick on flat land.

![A base on flat land behind a wall of rock, with the sea on the other side](shore-wall-2027-01-02.jpg)

Since M41 random land maps are no longer mirrored ([fair-maps.md](fair-maps.md)). Already in the queue: cliff faces (M52), pits by ironstone and copper (M53), fields further out (M56).

### Towns

| Fault | What was measured | Row |
|---|---|---|
| Towns are put at fixed places without looking at the map: the middle one stands on the crystal crater, others in lakes and woods | `placeNeutralTowns` gets no tile map. Centres at the same five places on four maps of four climates | TW50 |
| A third to four fifths of a town is missing | Land maps lose 28 to 47% of the buildings, coast and islands 49 to 81%. Some towns have 1 building of 14. Mended: on 120 maps every building planned stands, 16 in each town, and a place without room gets a village or a hamlet | TW51 |
| Every town has the same plan: a square with two crossing streets | One plan for all. Districts, parks, fenced plots and industrial estates exist in code, and no match uses them | TW52 |
| Streets exist only as numbers | No street is painted, and no town joins the roads of the map | TW53 |
| All houses look the same way | 226 of 269 town buildings have side pictures (M58), yet in a match every one gets facing 0 | TW48 |
| People, cars, vans and buses walk and drive on the sea | Seen on island, coast and wetland maps, and by Markus in a match | TW54 |
| Towns that grow build houses in the sea | 87 minutes into a match whole rows of houses stood in the water. The start of a match checks the ground, growth does not | TW58 |
| Wetland towns have alpine houses, no town has a harbour | `RURAL_SETS` has no wetland, `coastalTownIds` is never passed | TW55 |

Markus's picture of 2 January 2027, 1 hour 27 minutes into a match:

![Houses, people, cars, a van and a bus on the sea beside a coast town](town-in-the-sea-2027-01-02.jpg)

The rows TW57 and M89 look at every screen again when the rest is in.
