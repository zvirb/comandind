# A match with a set end

Two hours or more is the normal length of a match. An evening with friends sometimes has only one. At the setup, **Ends** can be set to 30, 60, 90 or 120 minutes; "No end" is the default. The side with the most points when the clock stops wins. Queue row `GM35`; all numbers are in `setEnd` of `public/assets/data/rules.json`.

## The points

Everybody sees the clock and the points of all sides below the top bar for the whole match. A click opens the list they come from.

| Part | At most | What counts |
|---|---|---|
| Land | 33 | The map is split into blocks of 8 by 8 tiles. A block belongs to the side with the most buildings in it. A headquarters counts as 4 blocks more. Walls and the posts of lines hold no land. |
| Goods | 15 | All that trucks, pipes and farms brought in since the start. What only moves from one base to another, and what is traded, doesn't count. |
| Enemy losses | 20 | What the units and buildings that you destroyed had cost. |
| Towns | 20 | Towns that trust you with at least 50, and no rival as much. |
| Promises | 12 | Requests of towns that you accepted and met. |

In each part the best side gets all the points, and the others get their share of it: with half as much land as the best side you get 15. Every part also needs a certain amount before it gives all its points, so a first truckload isn't worth 25. The size of an army gives no points at all.

## The end

- **The last 10 minutes** are counted every minute, and the average of the ten counts decides. A raid in the last second changes nothing.
- **A tie** goes on until somebody leads for one whole minute.
- **Other ways to win** still end the match earlier, such as destroying everybody else.
- **Alliances** count as one side. One that was made in the match counts once it is 10 minutes old.
- **A beaten side** drops off the list. If it was in a team, it still wins with its team.
- All sides are told at the start, at half time, and when 10 minutes, 5 minutes and one minute are left.

## Faster tiers

The research of a tier takes its usual time in a match of 120 minutes or without an end. In a shorter one it takes that much less: half in 60 minutes, a quarter in 30. What it costs stays the same.
