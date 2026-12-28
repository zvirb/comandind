# Cliffs and slopes

Cliffs stop everything on the ground. You go up or down on a ramp, and vehicles tilt while they do.

**Markus, 28 Dec 2026:** "vehicles need to show when they are going up and down a slope, unless the strip mine walls should be stopping vehicles from being able to drive directly over the cliff edges (are those cliffs? if so they don't look like cliffs -> please look at how the original command and conquer games made them and update the methodology for the tiles and add to the queue the fix)".

This page is the plan. The walls of strip mines are meant to be cliffs, but nothing in the game says so yet.

## What is wrong today

| What you see | Why | Row |
|---|---|---|
| Vehicles drive over pit walls | A pit tile knows its depth, but the map never turns it into height. On two test maps 0 of 1,068 wall edges stop anything | `M51` |
| Vehicles look the same on a ramp as on flat ground | Nothing draws a lean | `U44` |
| Pit walls look like a flat stain | Each tile has its own small rounded piece, a third of a tile high | `M52`, `GV68` |
| Cliffs look like brown pipes | One small lump per tile, the same on both sides, so there is no high and low side | `M52`, `GV68` |
| No high ground | Generated maps have cliffs but nothing on top of them | `M52` |

## How the original games did it, and what we take

| Original games | In our game |
|---|---|
| Cliff faces are templates: groups of tiles placed as one picture [1] | Pieces of 2 to 4 tiles, drawn as one rock face |
| A template can be up to 10 by 10 tiles from the second generation on [2] | Long pieces first, small ones for what is left |
| Each tile of a piece has its own height, kind of land and slope [2] | Each piece says where units can go, so picture and rule agree |
| Tall faces carry a second, upright picture that fills the gap between two heights [2] | Faces towards the viewer are 1 to 2 tiles tall |
| Rock and cliff tiles let nobody pass [3] | The same for all ground units |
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

Sources: [1] [Tiberian Dawn editor terms](https://frimkron.github.io/TibDawnEditorRef/terms.html), [2] [ModEnc, terrain files](https://modenc.renegadeprojects.com/TMP), [3] [ModEnc, land types](https://modenc.renegadeprojects.com/LandTypes), [4] [Mapper's guide](https://www.ppmforums.com/post-505843/ti-mappers-guide/), about a fan-made game on the same engine, [5] [ModEnc, vehicle models](https://modenc.renegadeprojects.com/VXL), [6] [Cliffs and pathfinding](https://ppmforums.com/topic-43421/cliff-pathfinding-questions/). The sizes, speeds and looks in our columns are choices, not taken from there.
