# Work you can see and hear

Every machine shows what it does, how full it is and what it carries. Every resource looks, sounds and behaves like itself.

**Markus, 27 Dec 2026:** "we need queue rows dealing with animations of harvesting, mining, trucks and harvestors being filled and emptied and sounds associated with each" and "extrapolate further what other animations and behaviours we need when considering the other units and other resources"

## What a match shows today

Read from the code and the picture lists on 27 December 2026.

- Vehicles only ever play their driving pictures, even when they stand still. The pictures for harvesting, firing, unpacking and being destroyed exist and are never shown. (U34)
- Buildings have pictures for being at work, six each, that are never shown either. (U34)
- Nothing shows how full a vehicle is. A harvester makes one soft crystal sound; mines, trucks and refineries make none.

## A trip, step by step

```mermaid
flowchart LR
  A[Arrives] --> B[Backs up,<br>brakes hiss]
  B --> C[Fills:<br>load rises in 4 steps]
  C --> D[Closes up,<br>drives heavier]
  D --> E[Docks at<br>the refinery]
  E --> F[Empties:<br>load falls in 4 steps]
  F --> G[Refinery works<br>for a while]
  G --> H[Drives off light]
```

Picture, sound and stock follow the same steps (EC36). The load on the vehicle is always the true one.

## Resources

| Resource | Getting it | Filling | Emptying | Sound | Behaves like this (EC37) |
|---|---|---|---|---|---|
| Cherenkovite | The scoop, drum or jaws break crystals, which get smaller | Blue glow rises in the bin | Slides into a shielded hopper, blue flash | Glass cracking, a low hum | Glows at night, so a full harvester is seen in the dark |
| Wheat | Reaper turns, stalks fall in rows, chaff flies | Grain pours into the trailer | Tips into the grain pit of the food depot, dust | Clatter of the reaper, rustling | Dust burns: a full trailer catches fire easily |
| Animals | Walk up a ramp, a farmhand drives them | Heads show behind the slats | Walk down into the pen of the food depot | Hooves on wood, the animals | Run away when the trailer is destroyed |
| Steel ore | Shovel or drill bites, rock breaks | Bucket by bucket, springs sink | Tipper lifts, ore slides, red dust | Rock on steel, engine under load | Heavy: a full truck is slower |
| Copper ore | The same, green and orange veins | The same | The same, green dust | The same, brighter ring | Thieves in towns like it: stores in the open lose a little |
| Stone for concrete | The same, pale rock, white dust | The same | Tips into the crusher, white cloud | Crusher, gravel | Dust whitens vehicles and people until rain |
| Diesel | Pump beam nods, sea rig flare burns | Hose swings out, gauge rises | Hose to the tank, drips | Slow creak of the beam, gurgling | Burns, leaks when hit (C23) |
| Helium | Bottles are filled at the rig | Bottles lifted on in racks | Swapped for empty ones | Hiss, clank of bottles | Never burns; a hit bottle shoots away |
| Plastics | Made in the petrochemical works | Sacks and drums on pallets | Unloaded by hand or crane | Presses, rollers | Burn with black, poisonous smoke (C19) |
| Electricity | Turbines, boilers, wind and sun | Lamps come on one by one | Lamps flicker when it runs short | Hum that rises with the load | Sparks at broken lines |

Where each load goes, how it is tipped, and the heaps in the refinery yard: [refinery and food](refinery-and-food.md).

## Units

Every vehicle also needs: starting up, idling with a shake, braking, backing up instead of turning on the spot in a dock, hatches that open for the crew, dust or mud by the ground, and leaning into turns.

| Kind | What it should show | Row |
|---|---|---|
| Harvesters, food harvesters | Working tool, four load steps, unloading, crew that checks the tool when idle | GV32, GV33 |
| Mines, metal trucks | Digging in rhythm, bucket over the truck, tipper, growing heaps, a mine that stops when hit or flooded, pits that get deeper | GV34, GV66 |
| Rigs, tankers | Drilling, pumping, hoses, flare, floating in the waves | GV35 |
| Refineries, farms, stores, stations | Take each resource in, work it, fill up visibly, load trains and ships by crane | GV36 |
| Builders, wall layers, engineers, repair and recovery | Crane lifts slabs, welding, winch and tow bar, tool chest | GV38 |
| Supply, foam, smoke, decoy, computing, scrap trucks | Hose out, foam jet, chimney, canvas tank unfolding, antenna, claw | GV38 |
| Tanks and guns | Recoil, casings, hatches, reloading, spade digging in, barrel up to fire, breech smoke | GV39 |
| Rocket and missile carriers | Rails empty one by one, crew loads new ones, wire behind the missile | GV39 |
| Soldiers | Reload, climb in and out, dig in, treat wounded, clear mines, carry, warm hands, sleep | GV40 |
| Aircraft | Start the engine, taxi, wheels up, bomb doors, rearm on the pad, land damaged | GV41 |
| Ships | Bow ramp, turrets, crane, deck crew, anchor, list when hit | GV41 |
| Trains | Couple, steam, load by crane, sand on the rails | GV41 |

## Every vehicle that carries something, looked at one by one

**Markus, 2 January 2027:** "queued rows for all resource carying vehicles to be assessed for: accuracy according to their jobs, ability to identify if their is a resource in each or not (i.e. open bed trucks with the resource in them vs empty) and animations of them being filled and animations of them being emptied."

The pictures that exist on 2 January 2027. "Plain shape" means that a coloured rectangle stands in for the load (`src/rendering/cargoOverlay.js`).

| Vehicle | Right for its job | Full or empty | Filling | Emptying | Row |
|---|---|---|---|---|---|
| Crystal harvesters | To assess | Plain shape | Harvest | None | QA32 |
| Food harvesters | To assess: one machine for grain and animals | One `full` picture | Harvest | None | QA33 |
| Metal trucks | To assess | Plain shape | Load | Unload | QA34 |
| Oil tankers | **No picture at all:** the data asks for `a-oil-tanker`, which does not exist, so a stand-in is shown | None | None | None | QA35 |
| Goods trucks | **No picture at all**, same reason | None | None | None | QA36 |
| Supply trucks, scrap trucks | To assess | Supply truck `empty`; scrap truck none | None | Supply; scrap none | QA37 |
| Trains | To assess | One `loaded` picture for the whole train | None | None | QA38 |
| Tanker barges, container ships, landing craft | To assess | Container ship `deep` | Load | Barge and craft unload, ship none | QA39 |

Each job looks at the three sides in a running match, by day and night, at 100% and 50% zoom, and answers four questions: would somebody who knows the job believe the vehicle; can one tell at half zoom whether it is full, half full or empty, and of what; does filling look like filling; does emptying look like emptying. What can be mended in code is mended there. What needs drawing goes as an exact order into the art row that is named.

## Rules for pictures

- **Load as a layer of its own.** The empty vehicle is drawn once, the load on top in four steps for 16 directions. A full second set of pictures for each step would multiply the memory.
- **Moving parts as layers too:** bucket arm, tipper, pump beam, hose. They are drawn from the same 3D model.
- The true cargo decides what is shown: ore looks different from stone or copper.
- Lower graphics levels show two load steps and fewer flying bits. The load itself is always shown, since players hunt full harvesters.

## Rules for sounds

- Made by code like the other effects. At most two work sounds of one kind at once, the nearest ones, quieter when zoomed out.
- Three versions or more of each, so that a mine doesn't tick like a clock.
- They follow the picture: the thud comes when the bucket lands.
- An enemy's work can be heard only where the player can see.
