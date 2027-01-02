# Nine pictures of matches

Markus passed on a second review on 2 January 2027, of nine pictures from the page of gameplay pictures. This page lists each point, what the code and the pictures show about it, and the row that mends it.

Five of the nine were staged with test cheats: the three battles, the base at night and the airfield. They showed stand-in units and buildings that no player gets. They were taken again with the real UN and Front units, and every point below was checked against the new ones. The two bases of the Front were built by computer players in two different matches and are the best evidence.

Causes marked "most likely" come from reading the code. Nobody has made the case again yet.

## Land and roads

![Road and ground marks in the desert](desert-road-and-marks-2027-01-02.jpg)

| Point | What is behind it | Row |
|---|---|---|
| Roads like ribbed rock, crossings that don't join | Two pairs of tracks are painted, each groove with a dark line and a light lip. Mended with M104, see below | M104, then M80 with GV121 |
| Dark stairs over the grass | The shadow of a step in height where no cliff is drawn (most likely) | M100, later M83 |
| "Scrub" in rows in the desert | No plants: patches of cracked dry ground, one in the middle of a tile, on 28% of tiles | M85 |
| Brown puddle with a hard edge | An oil seep without a soft edge (most likely) | M85 |
| Steep bank with the same piece over and over | The rim of a strip mine | M59, GV121 |
| Black stripes from base to mine | Marks are limited on grass only. On mud, sand and snow each pass adds one. Mended with M105, see below | M105 |
| Farms like stamps | One picture in the middle of a square field | EC87, GV148 |
| Crystals in rows | Every field has the same shape | M93, M94, GV132, EC83 |
| Water in flat steps, straight coast | Three values for the depth | M96, M97, M78, M29 |

![Wheel tracks of a base of the Front after eight minutes](front-base-wheel-tracks-2027-01-02.jpg)

## Bases and buildings

| Point | What is behind it | Row |
|---|---|---|
| Road runs below a slab | The road stays painted on both sides of a building on it. Mended with B51, see below | B51 |
| Runway with seams, 09 and 27 in the middle | One picture for each piece | B42, GV123 |
| Helipad and shed against the runway | Placed by a cheat that skips the rules; whether a match allows it is the first step of the row | B43 |
| Docks lie on the water | The same drawing and shadow as on land, no wet line | NV23, GV149 |
| Hangar like a mirror, tents over the edge | Single drawings | QA42 |
| Plain beige square | The stand-in `barracks`. The UN has three huts | none; QA45 |
| Four planes on one pad | Set there by hand | none; QA45 |

![Harbour on flat water](harbour-on-flat-water-2027-01-02.jpg)

## Units and fights

| Point | What is behind it | Row |
|---|---|---|
| Hulls are black blocks | A third of a typical 1950s unit is nearly black; 41 of 72 have more than 30% | GV153 |
| Shadows of aircraft hide tanks | Each shadow is added to the others, with a hard edge | M40 |
| Flat red and orange explosions | Small ones spend about half their time in one even colour | GV151 |
| Shots can't be seen | Specks of a few pixels when zoomed out | C34 |
| Bars and rings too thin | They shrink with the map and have no outline. Markus asked on 27 December for them to be less in the way, so they get contrast and not size | UI90 |
| Soldiers too small beside tanks | Chosen sizes | none |
| Buildings seen at different slants | One camera for all; flat things have nothing to show (GV136) | GV136 |

## Light and fog

| Point | What is behind it | Row |
|---|---|---|
| Bands at the edge of the fog | Both pictures are GIFs with 256 colours, which makes part of it | M96 |
| Base at night lit as by day, one building black | Two rules for the night; a building without power is darkened twice | M98 |
| Headlamps are small pale triangles | They end after 1.5 to 2 tiles and fall on nothing | M99 |

## Screen

| Point | What is behind it | Row |
|---|---|---|
| Blue hint box covers a bridge | Colours and place written straight into the scene | UI91 |
| Top bar hard to read, `none` twice | `none` is the text for "no power plant yet" | UI92 |
| Radar too colourful | Ground is painted in full colours | UI93 |
| BUILD strip looks broken | Dashed edges mean "no such building yet"; the reason shows only on pointing | UI94 |
| Large alerts, "x12" | The number counts hits on one truck | UI95 |

QA45 makes the cheats place what a player would get, so that later pictures don't show faults which the game doesn't have.

## What is mended

### Roads (M104)

![Roads before, left, and after, right: grass, snow, desert and wetland](roads-before-after-2027-01-02.jpg)

A road is now drawn along smoothed lines worked out from its tiles (`roadLines.js`), no longer tile by tile. So its steps turn into curves, both roads run through at a crossing, and a side road joins the one it meets. Each lane has two soft wheel tracks (`roadGround.js`), the edge runs out into the ground, and a ditch shows only here and there. The deck of a bridge now lies a little way on the bank; before, a strip of water showed between road and bridge.

What a road does for speed has not changed, as its tiles are the same. Painting a piece of 16 by 16 tiles took 21 to 31 ms in the middle, against 27 to 33 ms before (two maps, three rounds each). Bridges that run at a slant still have a stepped edge.

### Roads at a start and at buildings (M106, B51)

![Before, left, and after, right: a start in snow, a start in wetland, and two buildings beside roads](roads-into-bases-before-after-2027-01-02.jpg)

The map maker clears a round place at each start and so cuts the road there. In the picture the cut roads now run on into a worn yard, and a road that passes close by gets a short way in. Nothing changes on the map itself: the ground stays free to build on.

Around a building that stands on or beside a road lies worn ground which covers the wheel tracks. It goes when the building goes. Computer players now rather build beside a road than on it; in 10 matches of 10 minutes they built exactly as many buildings as before (272).

On wetland maps pits, cliffs, rocks and ruins had no pictures of their own and were drawn as flat squares with orange dashes. They now use the temperate ones (part of M87).

### Wheel tracks (M105)

![Above: a base after 8 minutes before, left, and after, right. Below: one, five and 22 passes on mud and on sand](wheel-tracks-before-after-2027-01-02.jpg)

One truck leaves its marks as before. At each place only the newest two passes are drawn, and the more often a way is used, the fainter they get and the paler and smoother the ground below becomes (`wornTracks.js`). The marks of a pass last up to 300 seconds, and the worn track fades with them. Only the picture has a limit: soldiers still notice every track. Vehicles that stand ready at the start of a match have four tiles of their own track behind them.

### Sea (M96) and oil seeps (M110)

![A winter and a desert coast before, left, and after, right](sea-before-after-2027-01-02.jpg)

- **Depth.** The rules still know three depths. The picture smooths them to one slope of about ten tiles, and slow noise makes its edge uneven (`smoothWaterDepth` in `waterMath.js`). Before, each change was a stripe one tile wide that followed every step of the coast.
- **Lines.** The bundles of lines came from long straight bands of light. Waves now run with the wind, have a side to the light and a side away from it, and short chop breaks them up. Rivers and shallows are calmer, and there the ground shows through.
- **Cliffs at the sea.** Rock on the coast had a whole tile of plain ground below it, which made square steps in the water. It now stands on the shore.
- **Oil seeps** are drawn into the water: a ragged dark patch, a thin film of colour, a bubble now and then, and no glow at night. At most eight are drawn at once. With still water (the lowest two graphics levels) the old picture stays.
- **Bands.** Half a step of noise on the screen hides steps in dark water. The edge of the fog goes from clear to black within one tile, about five steps of brightness for each pixel, so it can't show bands in the game and has no noise; the rings in the review were the 256 colours of the GIF.
- **Cost.** Noise comes from one small picture in place of being worked out for each pixel. Not measured on a real graphics card: the cloud container has none.

### One night for everything (M98)

![By dusk, at night, at night in winter and without power: before, left, and after, right](night-before-after-2027-01-02.jpg)

There were two rules for the night: the ground turned blue, and buildings hardly changed. Lamps then laid a grey veil over both. Now the ground is painted in the colours of the day and multiplied with one small picture of the light (`GroundLight.js`): dark blue where no lamp reaches, nearly white where one does. Buildings, trees and small things take the same colour (`groundTintAt` in `dayNight.js`), so grass under a lamp is green and a roof has its own colour.

| At midnight, share of the brightness by day | Before | After |
|---|---|---|
| Lit ground | 1.47 | 0.94 |
| Lit factory roof | 2.26 | 0.93 |
| Ground without light | 0.54 | 0.54 |

Units stay a little lighter than the ground, as before, so that they are easy to find. How far anyone sees at night has not changed. Without a graphics card that can draw into a picture, the old way stays.

### Searchlights and headlamps (M99)

![A searchlight that turns in a base](searchlight-2027-01-02.gif)

A beam is now a fan of rays that lies on the land (`lightRays.js`). Each ray ends at a cliff or at a building taller than the lamp, and leaves a short dark stretch behind a lower one. From a plateau it is dark right below the edge and light farther out. Headlamps follow the same rules. What the fog hides throws no shadow, as that would give it away. Working out the rays of twenty searchlights takes 0.5 ms (0.8 ms in the slowest 5% of pictures).

![Placing a searchlight tower beside a factory: the light part is what it will reach](searchlight-preview-2027-01-02.jpg)

While such a tower is placed, the ground that its beam will reach shows in a pale yellow, with the shadows cut out. The ring in which the tower lets you see is wider than that and stays as it was: it follows the rules of sight (M16, M72), not the picture.

### Fine grain of the ground (M107)

![Temperate, desert, winter and wetland at 150% zoom: before, left, and after, right](ground-grain-before-after-2027-01-02.jpg)

Blades, crumbs, sand ripples and snow crust of 1 to 3 pixels lie over the painted ground (`GroundGrain.js`, `grainMath.js`). It is one rectangle over the view, so no ground is painted again, and it takes 1.5 MB of graphics memory. Two turned looks at one picture take turns in patches, so no repeat shows. Grass runs out into bare earth in single blades. The grain fades from 86% to 60% zoom and is gone below; only the high graphics level has it. The ground is as light as before (41.0 against 40.9 of 100), so units stand out as they did.

Pebbles and tufts let a little of the ground through, which makes their shadow paler. In winter small drifts lie at the foot of stones and trees. Snow on top of trees and rocks needs new drawings. The time for a picture was not measured on a real graphics card.

### Ground, rock, water and roads apart (M101)

![Three coasts in colour and in grey: each time before, then after](lightness-before-after-2027-01-02.jpg)

Lightness from 0 (black) to 100 (white), measured in real pictures at the same places:

| By day | Temperate, before | after | Winter, before | after | Desert, before | after |
|---|---|---|---|---|---|---|
| Water | 43 | 25 | 46 | 34 | 50 | 35 |
| Rock, on average | 38 | 37 | 48 | 47 | 45 | 43 |
| Rock, its dark side | 33 | 28 | 41 | 37 | 38 | 34 |
| Ground | 41 | 41 | 67 | 68 | 56 | 56 |
| Road | 44 | 53 | 47 | 47 | 54 | 65 |
| Power plant of a base | 23 | 23 | 23 | 23 | 23 | 23 |

At night, without lamps, the water lies at 12, 18 and 18, and the ground at 21, 37 and 29. Before, temperate water was lighter than the ground at night (23 against 21).

Every pair that touches is now at least 8 apart: water and rock by the lit top of the rock, rock and ground by its dark side. The colour tokens stay: they are the colour of water in the light. Not reached: concrete and steel should be lighter than the ground, but the buildings are painted nearly black. That needs new drawings or a lighter render of the old ones, which is a job for the drawing queue.
