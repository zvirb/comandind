# Six styles of computer player

Markus, 28 December 2026: "please also make the ai players who play as computer players have different personalities. Have some that are "messy" and just build whatever is quickest and most efficient without much regard for layout, have one that is defensive and builds walls and defeses, have one that plays for neatness and beauty with very well layed out bases and walls with a grid that lines up with the surrounding landscape blockers, and think of three other styles to play."

The six bases on the same piece of land, minute by minute: https://claude.ai/artifact/EkShMzwzq1A1gucTN9fyV1 (sample layouts made by hand, not pictures from a match).

## Today

All computer players of one faction and level play alike. `BaseEconomist` puts every building on the nearest free spot, and `AttackWavePlanner` sends waves by one rule. Only the level (`AIDifficulty.js`) and the faction change anything.

## Three things that add up

```mermaid
flowchart LR
  L["Level: how well and how fast"] --> P["Decisions of the computer player"]
  F["Faction: what it has and favours"] --> P
  S["Style: what it wants"] --> P
  N["Need: power, food, an attack on the base"] -->|comes first| P
  P --> B["Base layout"]
  P --> A["Army and targets"]
  P --> T["Trade, towns, talks"]
```

A style is a row of weights in a table. It brings no bonus, no lower price and no extra sight, so any style can be easy or brutal.

## The six

| Style | Base | Fights | Strong | Weak |
|---|---|---|---|---|
| **Messy** | Nearest useful spot, no streets, no walls. Vehicles can always get out | Early, often, from one side | First with tanks, never idle | One fire spreads, trucks queue, guns stand anywhere |
| **Defender** | Closes the narrow ways in with walls, gates and guns, then a second line | Lets you come, strikes back, moves its line forward | Very hard to storm | Slow, leaves the map to others |
| **Architect** | One grid in line with cliffs, water and woods. Streets, avenue, lamps, walls that end flush against the land | Few, complete attacks with repair and supplies | Trucks never wait, quick repairs, no gaps | Late to start, easy to read for bombers |
| **Raider** | Small and cheap, near a way out | Fast groups from the first minutes against trucks, mines and power lines | Starves you early | Weak at home, runs dry if raids fail |
| **Tycoon** | Stores and trade in the middle, small bases at every good field | Guards early, then one large wave after the other | Richest late | Thin army early, long roads to guard |
| **Schemer** | Tidy, with posts near towns and allies | Joins fights against whoever is weak, scouts, sabotages | Never stands alone, knows what you do | Little of its own if its friends leave |

## Starting weights

Out of 5. They are a first guess for AI45, and QA20 corrects them.

| | Army | Defence | Economy | Order | Friends | First attack, normal level | Leans to |
|---|---|---|---|---|---|---|---|
| Messy | 4 | 2 | 4 | 1 | 1 | minute 6 | Destroy the enemy |
| Defender | 2 | 5 | 3 | 3 | 1 | minute 18 | Hold out, close the ring |
| Architect | 3 | 4 | 3 | 5 | 2 | minute 15 | Towers, set end time |
| Raider | 5 | 1 | 2 | 2 | 1 | minute 3 | Destroy the enemy, junctions |
| Tycoon | 2 | 2 | 5 | 3 | 3 | minute 25 | Trade |
| Schemer | 3 | 3 | 3 | 3 | 5 | minute 12 | Towns, council vote |

A way to win counts only if it is ticked in the setup and open to that faction (docs/gameplay/ways-to-win.md).

## How the Architect finds its grid

1. Collect the edges of everything that blocks the way within about 40 tiles of headquarters: cliff, water, thick wood, road, rail.
2. Take the longest straight one. It gives the direction and the first line of the grid.
3. Lay blocks and streets from there, with an avenue from headquarters to the widest way out.
4. Look for the gaps between the obstacles and close them with walls on grid lines, with a gate where a street ends.
5. Where the land bends, the wall takes a step. If there is too little room, blocks get smaller, then a second grid starts behind the next obstacle.

Buildings stand on whole tiles, so the grid follows the map's own two directions and lines up with an edge by where it starts. Along a diagonal cliff the rows and the wall go in steps.

## Jobs

| Job | What |
|---|---|
| AI45 | The styles as data, with need before style |
| AI46 | Base layouts: messy, walled, grid that lines up with the land, and the other three |
| AI47 | Fighting, raiding, trade and friends |
| UI53 | Pick a style in the setup, or be surprised |
| QA20 | Every style against every other, none too strong |

B19 (streets) is the plan for everyone until AI46. AI38 (way to win), AI41 (what to build) and AI44 (trade) read the style once it exists.
