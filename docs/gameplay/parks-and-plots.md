# Parks, plots and streets that turn

Markus, 28 Dec 2026: "do we have queued rows for parks and other features for towns? also I noticed that most of the town and city buildings seem to face in the same direction, do we have queued rows for buildings that face away or to the left and right? or even on diaganals? do we have fenced houses and paddocks and other features like it? do we have park benches, streets with trees and playgrounds for children? Do we have other features like those needed for an amusement park to be built of multiple buildings?" And: "do we have industrial estate style buildings in the queue as well?"

## What was there and what was missing

| Asked for | Was in the queue | Added |
|---|---|---|
| Parks | One park of 3x3 (`CV15`) | Parks in four sizes, each one different: `TW28`, `CV35` |
| Buildings that face other ways | Nothing: every model is drawn from its front | `CV34` draws them from up to eight sides, `M58` turns them to their street |
| Fenced houses, paddocks | Drawings of fences (`GV56`, `RA05`), and how they break (`M44`) | Where they stand: `TW27` |
| Benches, trees along streets | Drawing of a bench (`GV56`); how many of each (`TW01`) | Trees for streets (`CV35`), and both put in place (`TW28`) |
| Playgrounds | One, inside the park | Swings, slides and more, by schools and homes: `CV35`, `TW28` |
| Amusement park | One fixed area of 6x5 | Single rides and stalls (`CV36`), laid out in three sizes (`TW29`) |
| Industrial estate | Big works: factory, mill, steelworks (`CV16`, `CV22`, `CV25`) | Small works, yards and docks (`CV37`) on a road of their own (`TW30`) |

Sounds for all of it: `AU33`.

## Buildings that face their street

![The same village twice: above, all houses look at the player; below, each house stands to its street](buildings-face-their-street.jpg)

The same finished models in both pictures. Only their direction is different. The lower one also shows what is still to do: backs and sides are bare walls, since nobody has seen them yet.

| Kind | Sides drawn |
|---|---|
| Homes, shops, workshops | 8 |
| Large places, 3x3 and up | 4 |
| Landmarks and rides | 2 |
| Wells, towers | 1 |

- The model is turned and drawn again. A picture is never mirrored, since its shadow would fall the wrong way.
- A match loads only the sides that its towns use.
- From behind, the card and a sign above the roof still tell what a building is.

## How a plot is made

```mermaid
flowchart LR
  A[Street] --> B[Plot with a<br>front to the street]
  B --> C[House, door<br>to the street]
  B --> D[Fence by<br>climate and place]
  B --> E[Garden from a<br>table with chances]
  D --> F[Neighbours share<br>one fence]
```

## Green places by size of town

| Place | What it gets |
|---|---|
| Village | Green with a tree, a bench and a pond |
| Small town | Small park, playground by the school |
| Big town | Two parks, playgrounds near homes, sports field, allotments |
| City | A large park with a lake, avenues, squares with fountains |

## What it does in a match

| Thing | Effect |
|---|---|
| Hedge, garden wall | Cover for soldiers; vehicles break through |
| Paddock | Animals get out when the fence breaks |
| Park | The town's mood and air recover a little sooner; room for a helicopter to land |
| Playground | Children leave before danger comes and can never be hit; trenches there cost trust |
| Amusement park | Lookout from the wheel; lamps show who stands in them; a falling wheel crushes what is under it |
| Industrial estate | Long walls and yards; repairs and goods for a side the town trusts |
