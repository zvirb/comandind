# Traffic check: does anything get stuck?

All movement tests passed while tanks jammed for good in real matches. So this check plays whole matches between computer players without drawing, and counts what gets stuck (`QA27`).

```
npm run check:traffic                      # the five matches below, about 3 minutes
npm run check:traffic -- 4:11:10 2:3:15    # players:seed:minutes
npm run check:traffic -- --out <folder>    # default: traffic-report
```

It prints the table and the worst places, and writes the figures and a map with the places for each match into the folder.

## What it counts

| Word | Meaning |
|---|---|
| Stuck | Wants to go somewhere and moved less than half a tile in 10 seconds or more. |
| Unit-seconds lost | The sum of all those times. |
| In a building | Stands on the ground of a building it has no business in. |
| No way on | Says that it is moving, but has no route. |
| Gave up | Stands still, far from where it was told to drive. |

A unit that fires, loads, unloads, waits at a dock or has no fuel is not stuck. Neither is the leader of a group that lets the last ones catch up. A unit that lets others pass does count, so that such waits stay short.

## Figures

The five matches (4 players with seeds 4, 11 and 12 for 10 minutes, 2 players with seeds 3 and 9 for 15 minutes) on 28 December 2026:

| Version | Times stuck | 30 s or longer | Longest | Unit-seconds lost |
|---|---|---|---|---|
| `a970b4f4`, with stuck haulers fixed (PR 617) | 8 | 1 | 43 s | 154 |
| `871089ee`, with building sites cleared too (`B34`) | 3 | 0 | 24 s | 54 |
| The same with `U64` | 2 | 0 | 24 s | 34 |

Computer players seldom send two groups through one narrow pass, so these matches show little of what `U64` is for. Two groups of eight tanks that meet in a lane do: on `871089ee` all ten trials in lanes two to four tiles wide jammed for good, with `U64` all are through in 49 to 120 seconds. `Knots.test.js` holds such trials.

The same version and seed always play the same match. A small change to the game plays another one, so a difference of a few short waits means nothing. A unit that is stuck for 30 seconds or longer does.

## In every test run

`src/scenes/__tests__/GameSceneTraffic.test.js` plays the first four minutes of the match with seed 4, with limits for the three figures. Whoever makes traffic better lowers a limit in the same pull request. Nobody raises one without saying why.

## How groups untangle

Units of one side, and of allies, that block each other are a knot (`U64`, `src/pathfinding/Knots.js`):

```mermaid
flowchart TD
  A[Units touch, want to go on,<br>and got nowhere for 3 seconds] --> B{Do they pull<br>different ways?}
  B -->|yes| C[The ones with the shortest way out<br>drive to a place beside the route]
  B -->|no, but wedged for 8 seconds| D[The front one goes,<br>those in its way step aside]
  C --> E[The others pass]
  D --> E
  E --> F[Those who waited go on<br>with their own order]
```

- A new order from the player is followed at once.
- Units that arrive meanwhile join the ones that pass, or wait outside.
- Enemies don't make way for each other.
