# A warming world and its disasters

> "do we have dirty energy consequences like natural disasters and global warming consequences?" and "add them to the queue with all required animations and logic" (Markus, 28 Dec 2026)
>
> "please apply more queued rows that apply slower changes caused by global warming to work within a single long skirmish" (Markus, 28 Dec 2026)
>
> "dry thunder storms causing grass fires and also consider how to reverse global warming in the game as well" (Markus, 28 Dec 2026)

In one sentence: **what all sides burn makes the world warmer in steps; each step changes the land and makes bad weather more likely and stronger; together, and slowly, they can turn it round.**

Nothing on this page is built yet. Today the game counts smog for the whole match, and thick smog slowly damages buildings. The other effects of dirt are in [pollution.md](pollution.md).

```mermaid
flowchart LR
  A[Dirty energy<br>of all sides PL01] --> B[Warmth<br>steps 0 to 4 PL08]
  B --> C[Slow change]
  B --> D[Disasters<br>more often, stronger PL13]
  C --> C1[Snow, ice, frozen ground PL23]
  C --> C2[Rivers and wells PL24]
  C --> C3[Grass, sand, woods PL25]
  C --> C4[Farms, animals, people PL26]
  C --> C5[Sea PL22]
  D --> D1[Flood PL14]
  D --> D2[Cyclone, storm surge PL15]
  D --> D3[Heat, drought, dust PL16]
  D --> D4[Tornado, hail PL17]
  D --> D5[Landslide, avalanche PL18]
  D --> D6[Dry thunderstorm,<br>grass and bush fires PL31]
  E[Clean energy, woods,<br>wetlands, pact PL27, PL30] -->|slows and cools| B
  E --> G[Land recovers PL29]
  F[Dikes, shelters, fences,<br>rescue PL20] -->|protects| D
```

## The pace in a match of two hours

The warmth rises with what is burnt and falls when more is taken out of the air than goes in. What players do decides. First numbers, to be set by test matches:

| Match | Step 1 | Step 2 | Step 3 | Step 4 |
|---|---|---|---|---|
| **All sides dirty** | 30 min | 55 min | 80 min | 105 min |
| **Mixed** | 50 min | 95 min | not reached | not reached |
| **All sides clean** | not reached | not reached | not reached | not reached |

It is counted per side and by map size, so that eight players don't heat the world eight times as fast. Each step takes about 10 minutes to show in full, tile by tile.

A match stands for years, not for two hours. That is why the land may change so much.

## What changes slowly

| Step | Winter maps | Temperate maps | Desert maps | Coasts, on every map |
|---|---|---|---|---|
| **1. Warmer** | Snow line moves up, lakes melt at the edge | Dry patches in the grass, early autumn colours | Small wells give less | Higher waves on the beach |
| **2. Hot** | Lake ice carries people only; thawing ground turns soft | Streams narrow, new fords appear | Grass at the edge turns to sand, an oasis shrinks | The lowest tile of the shore is wet |
| **3. Hotter** | No lake ice left; buildings on thawed ground sink a little | Grass turns brown, first trees die, farms give less | Dunes creep over tracks and roads | Two to three tiles of low shore under water |
| **4. Another land** | Snow on the heights only, mud and rivers below | Dry steppe, bare woods, dead fields | Wells dry, only deep wells still give | Up to five tiles of low shore under water |

Farms, animals and townspeople follow the land (`PL26`): herds walk to green ground, and families move to where there is water.

## Turning it round

| Who acts | What happens to the warmth |
|---|---|
| **All sides** clean, planting woods and wetlands | One step back in about 45 minutes |
| **One side**, the enemy half dirty | One step back in about 90 minutes |
| **One side**, the enemy all dirty | The rise stops at best |
| Nobody | It goes on |

**What takes it out of the air:** growing woods, wetlands, meadows (`PL30`), and in 2050 air washers. A wood that burns gives it back.

**Why start alone?** Your own valleys heal first and are safer from floods, dust and slides. Your people stay healthy. Towns send volunteers, food and grants. Clean plants need no fuel convoys.

Deals with conditions, broken promises and war over the warming are in [climate-talks.md](climate-talks.md).

**What comes back** (`PL29`):

| Quick: about 5 minutes | Slower: 10 to 20 minutes | Only with work | Not at all |
|---|---|---|---|
| Calmer weather, streams, wells, green grass | Snow, ice, farms, herds, families | Woods (plant them), leaning buildings (repair), lost coast (dike and pump) | The sea doesn't draw back by itself |

## Disasters

Chance for a match of two hours on a map where it fits. First numbers.

| Disaster | Clean | Step 4 | Where | Warning signs | What helps |
|---|---|---|---|---|---|
| **River flood** `PL14` | 10% | 60% | Rivers | Long rain, brown and rising water | Sandbags, dikes, woods upstream, higher ground |
| **Cyclone and storm surge** `PL15` | 10% | 40%, and more of them strong | Warm coasts | Swell, a dark band of cloud, falling glass | Ships in harbour, aircraft away or in hangars, dikes |
| **Heat and drought** `PL16` | 15% | 60% | Temperate, desert | Shimmering air, low wells | Deep wells, food in store, night work |
| **Dust wall** `PL16` | 10% | 40% | Desert, dry fields | A brown wall on the horizon | Hedges, engines off, stay inside |
| **Tornado and hail** `PL17` | 10% | 15% | Open plains | Green-black sky, a turning cloud | Cellars, trenches, driving out of its way |
| **Landslide** `PL18` | 10% | 40% | Steep, wet or shelled slopes | Cracks, leaning trees | Trees, drains, no shelling above your road |
| **Avalanche** `PL18` | 15% | 25%, then none where the snow is gone | Snowy slopes | Cracking, small slides | Protective woods, snow fences, setting it off early |
| **Dry thunderstorm** `PL31`, with grass and bush fires | 20% | 70%, up to three | Dry grass and woods | Dark clouds, rain that ends in the air, gusts | Lightning rods, bare strips, fire watch, foam |
| **Earthquake, volcano** `PL19` | 2% | 2% | By map | Animals uneasy, small tremors | Repair, leave the marked ground |

Earthquakes and volcanoes **don't come from pollution**. They are there for rare surprise, and the game says so.

## Rules

- **Always announced.** A disaster is seen about 3 minutes ahead and its path 1 minute ahead; a slow change 6 minutes ahead, on the map.
- **Fair.** The same for all sides. Never in the first 15 minutes, never with its centre within 12 tiles of a starting headquarters, one at a time, at least 10 minutes apart.
- **It hurts, it doesn't decide.** One disaster takes at most a quarter of a side's buildings below half health and destroys none that was healthy, small huts and lines aside.
- **Something always helps**, before, during and after. Who rescues others wins trust.
- **Nobody is trapped.** When land turns to water, ways are checked first; a unit is moved to dry ground, and a building can be sold for its full price during the warning.
- **Slower to heal than to harm.** A step takes about 25 minutes to come and about 45 to go, if all help.
- At setup: warming on, slow or off; disasters rare, normal or off.
- Suffering is shown with restraint: no bodies, no hurt children.

## From real life

- **Heavy rain:** climate models show 4 to 8% more in the heaviest rains for each degree of warming. The share of strong tropical cyclones has likely risen over 40 years ([Carbon Brief on the IPCC report of 2021](https://www.carbonbrief.org/explainer-what-the-new-ipcc-report-says-about-extreme-weather-and-climate-change)). For tornadoes the same summary has low confidence in any past trend, so in the game their number hardly rises.
- **North Sea flood, 31 January 1953:** 1,836 people died in the Netherlands, with some 150 breaches in the sea dikes. Only 30 places subscribed to the warning telegrams, and the radio was off the air at night ([Natural Hazards Center](https://hazards.colorado.edu/article/the-1953-north-sea-flood-in-the-netherlands-impact-and-aftermath)). So in the game a warning has to reach people: siren, radio, rider.
- **Avalanche winter 1950/51:** 98 people died in Switzerland and about 1,500 buildings were destroyed ([SLF](https://www.slf.ch/en/news/the-avalanche-winter-of-1951-a-disaster-unfolds/)). Afterwards woods were replanted as protection ([SLF](https://www.slf.ch/en/news/avalanche-winter-1951-forest-as-protection/)).
- **First official tornado forecast, 25 March 1948:** by two US Air Force officers in Oklahoma, days after a tornado had wrecked 117 aircraft there ([NOAA](https://vlab.noaa.gov/web/nws-heritage/-/the-start-of-tornado-forecasts)). Military weathermen fit the First War well.
- **Dry thunderstorms:** the rain evaporates between the cloud and the ground, while lightning still strikes and can light many fires ([US National Weather Service](https://www.weather.gov/abq/clifeature2010drythunderstorms)).
- **Not everything goes back:** sea level goes on rising after temperatures settle, and thawed frozen ground recovers over centuries at best ([University of Oxford](https://www.eci.ox.ac.uk/news/stopping-sea-level-rise-and-permafrost-thaw-could-take-centuries-carbon-removal-new-study)). The game is kinder to frozen ground and strict with the sea.
- **Land won from the sea in the 1950s:** the dike round Eastern Flevoland was closed on 13 September 1956, and pumps had emptied it by June 1957 ([Wikipedia](https://en.wikipedia.org/wiki/Zuiderzee_Works)).
- The pace and the size of the slow changes are made for play, not taken from a forecast.
