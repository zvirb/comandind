# Pictures for a review

A picture that is meant to be judged shows what a player would see. Nine pictures of 2 January 2027 did not: general buildings that no side gets, planes on top of each other, and a harbour that nobody could have built ([the review](nine-match-pictures.md)). Six of their points were only the staging.

1. **A real match first.** Play it, or take a base that a computer player built: `node .agents/skills/game-check/scripts/base-shots.mjs --seed 5 --minutes 5,10,20 --out <folder>`.
2. **Cheats only for what a match doesn't show in time**, and then say so under the picture, with the commands.
3. Say below each picture the seed, the kind of ground, the zoom and the size of the window.

## What the cheats do (`?debug=1`)

| Command | What it puts on the map |
|---|---|
| `build barracks a` | The side's own barracks at the nearest place where a player may build. The console says what was built and where |
| `build barracks a 100 4,-2` | The same at this place, counted in tiles from the middle of the screen. If it can't stand there, the console says why |
| `spawn main-tank 3 b` | The side's own tank. Ships come up in the water. Aircraft take free stands at an airfield, else they fly with room between them |
| `expand airfield`, `station`, `yard`, `pier`, `harbour` | The parts, each where a player could have put it. Parts that a side lacks are left out. `coast` moves the view to a shore |
| `line power-line a` | A line between two buildings, or the reason why not. `resource copper 500 a` pays for it; without a side, side a gets the goods |
| `reveal` | The whole map, without a message for each enemy on it |

- `raw` takes the general building or unit as it is named, for art that is being drawn: `spawn main-tank 1 a raw`.
- `force` skips the rules for the place: `build barracks a 100 4,-2 force`.
- A side without a headquarters may build anywhere that the ground allows, so that the first building needs no `force`.
