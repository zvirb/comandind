# What work vehicles do by themselves

A player gives a work vehicle one order at most. After that it does its job, keeps itself alive, and says so when it can't go on.

**Markus, 27 Dec 2026:** "harvester behaviour and all other similar units need to have behaviour programmed in... what they do automatically"

## One set of rules for all of them

```mermaid
flowchart TD
  A[Looks around once a second] --> B{Player gave an order?}
  B -->|yes| C[Does that first]
  B -->|no| D{Shot at, or enemy guns in reach?}
  D -->|yes| E[Drives to safety,<br>comes back later]
  D -->|no| F{Low on fuel or badly damaged?}
  F -->|yes| G[Refuels, gets repaired]
  F -->|no| H{Work to do?}
  H -->|yes| I[Works]
  H -->|no| J{Work further away<br>that is safe?}
  J -->|yes| I
  J -->|no| K[Goes home, waits,<br>shows why]
  C --> A
  E --> A
  G --> A
  I --> A
  K --> A
```

- **Order first.** An order to move is done, then the vehicle goes back to work. **Stop** parks it until its next order.
- **A click on work is an order to work there:** crystal, wheat, a mine, a wreck, a broken building, a refinery to unload at now.
- **Safe way.** It goes round the reach of enemy guns, unless that is more than twice as long. It only knows what its side has seen: turrets until somebody sees that they are gone, units for 30 seconds.
- **Fleeing.** It drives to the nearest guns, turret or base of its side, stays 20 seconds after the last shot, then returns to its work. If it is attacked again at the same place, it avoids that place for 3 minutes. An order from you goes first, also into danger. Own guards within 15 tiles come to help, as far as their stance lets them leave their post. With nowhere to go, or without a gun or building of its side left, it works on. The UN Containment Command's armoured harvester stays while only rifles shoot at it and it is above half health.
- **No crowding.** Two vehicles don't take the same job while another job is free.
- **It keeps out of the way:** an empty truck leaves the dock, idle vehicles clear docks, gates and ramps, and one that waits honks until the others make room (planned, `U45`, `U46`).
- **It doesn't stay stuck.** A truck, tanker or harvester that gets nowhere for 30 seconds looks for another mine, field or refinery, and for another way. It stays away from the blocked place for 2 minutes, longer if it gets stuck there again. Loading, unloading, and waiting its turn at a working refinery don't count.
- **It says why it waits:** no crystal, no refinery, no way through, no fuel, storage lost, too dangerous.
- **The same for all three sides and for computer players.**

## Each unit

"Today" was read from the code on 27 December 2026.

| Unit | By itself | Today | Click it on | Row |
|---|---|---|---|---|
| Crystal harvester | Finds crystal, fills up, unloads at the best refinery, goes again. Field empty: next field. Nothing left: waits at the refinery | Does the round trip. Takes the field that is nearest by road over the whole explored map, counting the way on to a refinery, and stays with it until it is empty. Takes the refinery where it unloads soonest. Nearly full and far from the next crystal, it goes home first | Crystal, refinery | Done |
| Food harvester | The same with ripe wheat, then animals. Leaves two animals of each herd, so that it grows back | Does the round trip, to the refinery. Planned: to the food depot (EC54) | Field, herd, food depot | HM03, EC54 |
| Metal truck | Goes to the mine with the material its base is lowest on, waits until it is at least half full, unloads at the refinery where it is done soonest, goes again | Works, and trucks spread over the mines | Mine, refinery | Done |
| Oil tanker | The same between oil rigs and the refinery | Does the round trip, by the same rules as the metal truck. Leaves a rig alone while a pipeline takes its oil (`EC67`) | Rig, refinery | Done |
| Mobile mine, oil rigs | Dig and fill their store. They choose no spot themselves, since that is final. They never run out and grow by upgrades. A stopped one tells you why | Works, but seams still run out; warning missing | Seam, seep | EC23, EC46, U33, EC51, EC16 |
| Tanker barge | As the metal truck, between sea rigs and a refinery | Not built | Sea rig, refinery | EC16 |
| Supply truck | Drives to whoever is empty or low, reloads at the base, returns to its post | Works. Waits outside the reach of enemy guns until it is quiet | Vehicle, place | Done |
| Train | Brings bases what they build with, evens out the stocks, fetches stranded vehicles near the track | Works | Line | Done |
| Builder | Stays where you leave it, and flees. It never unpacks by itself. | Stays, flees, and comes back | Building ground | Done |
| Engineer | Walks to damaged buildings, bridges and lines of the base, the most important first | Mends only what is beside them | Damaged building | U32 |
| Recovery Tank | Follows its group, mends the worst damaged vehicle, tows wrecks in quiet times | Not built | Vehicle, wreck | AB07, EC10, U32 |
| Damaged vehicle | When it has nothing to do and is below half, drives to the repair bay and back to its post | Mended only if you drive it there | Repair bay | U32 |
| UN Doctor | Walks to the wounded and sick nearby, those who can be saved first. Never leaves the group | Not built | Soldier | AB20, U32 |
| Wreck Cutter, Scrap Truck, Alloy Reclaimer | Go from wreck to wreck, unload, go again. Leave wrecks near the enemy alone | Not built | Wreck, area | EC33 |
| Foam Tender | Drives to fires of its side within 25 tiles, refills at the base | Not built | Fire | AB14, U32 |
| Soldiers in a base | Clear rubble, fight fires | Not built | Rubble, fire | C24, WL06 |

Combat units don't belong here: how they guard, chase and hold is their stance (U07).

## Who comes first

Engineers, Recovery Tanks and Foam Tenders choose by this order: something on fire, power and headquarters, turrets under attack, refinery and factory, the rest. The nearest wins within a step.

## How the player steers all of them

- A small sign over a waiting vehicle, and a button with the number of idle workers. A click goes to the next one (UI38, UI21).
- **Automatic work** can be switched off for one vehicle or for all of a kind. It then only does what you say.
- Standing orders for a base (B11) decide what is replaced. This page decides what a vehicle does while it lives.
- Real-match traffic regressions (stuck haulers, units inside buildings, wayless movement) are measured with `npm run traffic:check`; see [`docs/gameplay/traffic-check.md`](traffic-check.md).
