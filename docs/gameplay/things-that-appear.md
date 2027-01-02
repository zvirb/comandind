# Nothing just appears

**Markus, 2 January 2027:** "Inspect how vehicles unpack, how vehicles pick up and drop of units, how anything is animated currently, find missing animations (if a vehicle or unit or building just "appears" it instead needs an animation that adds continuity) and add a single queue row per identified missing piece."

Read from the code of 2 January 2027. "At once" means: within one step of the game, in full view.

| What happens | What is seen today | Row |
|---|---|---|
| Builder unpacks into the headquarters, and packs up again | The truck goes and the finished building of 5x5 tiles stands there; packing up, the building goes and the truck stands there | U69 |
| Soldiers get into a carrier, truck or boat, and out | Invisible at once, and there again at once beside it | U35, step 1 |
| Vehicles are loaded onto a landing craft or ship, and driven off | The same | U70 |
| A helicopter takes soldiers or a vehicle on its hook | The same | U71 |
| A new soldier or vehicle leaves its building, also the free harvester of a refinery | It stands outside, no door opens | U72 |
| A new ship | It lies in the water beside the yard, the slipway stays empty | U73 |
| A new aircraft | It stands on its stand | U74 |
| An engineer takes over a building, a soldier goes into a house or a tunnel | The person is gone, the building has another colour at once | U75 |
| A crew takes over a vehicle, or a civilian car is fitted out | The person is gone and another vehicle stands there | U76 |
| A new train, a longer train, a train that is taken out of service | Engine and wagons are there or gone at once | EC79 |
| An aircraft lands on a carrier and goes below | Gone at the end of a timer, and there again over the deck | U77 |
| Supplies from the air | The crate lies on the ground, no parachute; empty it vanishes | U78 |
| Mines laid and cleared | There and gone | U79 |
| A wreck is salvaged | It stays whole to the end, then it is gone | U80 |
| A supply dump is set up and used up | There and gone | U81 |
| People and cars in towns | Shown and hidden in the street, no door, no gate | TW56 |
| Herds and wild animals that are new | There at once | EC80 |
| A decoy is uncovered, a disguise dropped | The picture changes at once | U82 |
| Poles, pipes, track; buildings | At once, or growing without anybody at work | B40, EC78 |

Fine already: buildings go up in stages, selling takes them down in stages, rubble fades, vehicles have a picture of being destroyed, farms grow. Mines and oil rigs have pictures of unpacking for all three sides, and GV34 and GV35 redraw them.

A check (QA31) plays a match and lists everything that comes into view or leaves it without an animation, so that later work can't bring the fault back.

## Rules

1. The animation tells what the game does. It never holds up an order for longer than the work takes in the rules already, and it can be broken off by being shot at.
2. Whoever gets in or out walks or drives the way, and can be hit on it. Inside he can't.
3. Out of sight, in the fog or far zoomed out, nothing of it is worked out, and the match goes the same way for all players.
4. Where a picture is missing, a simple one stands in (door flap, ramp, dust), so that no row waits for art.
