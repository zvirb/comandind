# Across the water: a skirmish that has to be shipped

> "add a skirmish game mode that encourages expansive play. That is, large maps with large seperating seas or large rivers that mean that attacking an enemy requires better resource management and beach head invasion and base building or logistics considerations to win the skirmish. Add this to the queue and consider how it modifies campaigns as well." (Markus, 29 Dec 2026)

In one sentence: **you win by keeping an army alive on somebody else's shore, not by having the most tanks at home.**

Everything here is planned. Numbers are first guesses for the data files, to be tuned by `QA30`. Page with the maps and a landing to try: https://claude.ai/artifact/23yvAFyhiqScZyeay8ZGYb (private to Markus).

## What there was already, and what was missing

| Already queued or built | Missing until now |
|---|---|
| Ships from tier 1, naval yard, landing craft, pier (`NV01` to `NV09`) | A map so wide that the crossing itself is the problem |
| A water choice in the setup: land, coast, islands (`NV08`) | A reason to leave home: everything needed lay beside the start |
| Every base has its own stock, and lines carry goods (`EC22`, `EC68`) | Supplies for a beach where no headquarters stands yet, and a sea route in tier 1. The container ship (`NV16`) is tier 3 |
| Vehicles run dry (`FU01`) | Ships that need fuel too |
| Steel, pontoon and lifting bridges (`BR01` to `BR03`) | Rivers too wide for them, except at a few places |
| Computer players that march on land (`AI42`) and "land an army" in one sentence (`NV10`) | Computer players that plan, supply, hold and repel a landing |

## The maps (`M66`, `M67`, `M68`)

| Kind | Shape | How you get across |
|---|---|---|
| **Two shores** | One sea between two coasts, small islands in the middle. Sides of an alliance share a coast | Ships and aircraft |
| **Islands** | Every start has a large island of its own, with smaller ones between | Ships and aircraft |
| **Great river** | A river 16 to 30 tiles wide cuts the map, with narrows, river islands and two or three long bridges | Bridges that can fall, pontoons at the narrows, landing craft |

| Sides | Normal skirmish | This mode | Water |
|---|---|---|---|
| 2 | 256 x 256 | 384 x 384 | 35 to 50% |
| 3 to 4 | 384 x 384 | 512 x 512 | 35 to 50% |
| 5 to 8 | 512 x 512 | 768 x 768 | 35 to 50% |

The open sea is as wide as a landing craft sails in **2 to 3 minutes**, about 120 tiles. The width follows from the speed in the data, so a change of speed doesn't spoil the maps.

**Beaches.** A coast is mostly cliff, rock and marsh. Each home shore has four to six beaches of three kinds, so a defender can't guard them all, and an attacker has something to choose:

| Beach | Craft side by side | Way inland |
|---|---|---|
| Wide | 4 or more | Open, near the base: strongest guard |
| Narrow | 2 | One road through a gap |
| Hidden | 1 | Long way round, infantry and light vehicles |

**What lies where (`M68`).** Home has all that tier 1 needs and enough of the rest to reach tier 2. The rich ground lies on the islands or river islands in the middle: copper, oil and large crystal fields. Who sits at home is not starved, but falls behind.

*What the maps really hold on 2 January 2027:* the middle islands hold crystals, and on two shores a few have a copper pit near them. The oil and copper of `M68` stand in the data of the map (`middleDeposits`), but nothing puts them on the ground. The bridge and the narrows in the middle of the great river are in the data only, too. The hints (`UI100`) therefore check the ground and speak of crystals alone.

## From home to the far shore

```mermaid
flowchart LR
  A[Home: yard, pier,<br>stock and craft] --> B[Middle islands:<br>copper, oil, airfield]
  B --> C[Look for a beach]
  C --> D[Landing in waves]
  D --> E[Supply dump<br>on the beach]
  E --> F[Field works and<br>towed harbour]
  F --> G[Headquarters:<br>a full base]
  G --> H[March on the enemy]
  E -. sea route .- A
  F -. sea route .- A
```

### 1. The landing (`NV19`)

One order for the whole operation: choose a beach, sort the ships into waves, press go. Ships gather, sail at the pace of the slowest, warships shell first, waves arrive one after the other. A landing can be called off until the ramps drop, and an army can be taken home again.

**In a match (`UI88`).** Select landing craft together with the units that go, and warships if you have them, and choose *Land here…* on their card. The coast where craft can land lights up: whole squares for a wide beach, smaller ones for a narrow beach, dots for a small cove. Only coast you have seen counts. The plan then shows who goes in which wave, and two ticks: *bring supplies* (the first craft takes 12 diesel, 6 food and 6 steel, at most half of what the base has) and *keep it supplied* (the craft become a sea route afterwards). Soldiers and vehicles go to the water by themselves and wait at most two minutes for each other. Anybody who gets another order leaves the plan.

### 2. The supply dump (`EC73`)

The first craft that lands with goods sets up a dump: crates, drums and nets, 3 x 3 tiles, no builder needed. It is a small base with its own stock (60 of all goods together). Vehicles refuel and are repaired there. Engineers build field works within 8 tiles: sandbags, light poles, small guns. Everything else needs a headquarters. A dump burns, and enemy engineers can take it with all that lies there.

### 3. The sea route (`EC74`)

Landing craft with nothing else to do carry goods by the same orders as a railway (`EC68`): *Bring diesel from home to the beach, keep 40 there.*

| | Landing craft | Container ship (`NV16`) |
|---|---|---|
| Tier | 1 | 3 |
| Load | 24 | About ten wagons |
| Unloads at | Any beach, faster at a pier | A container quay |
| There and back over 120 tiles | About 6 minutes | Slower ship, far bigger load |

That makes **about 4 goods a minute for each craft**. Fourteen tanks in a hard fight burn some 5 to 6 diesel a minute (guess), so two craft keep them going, and two sunk craft stop them. There is no extra penalty for being cut off: vehicles that run dry stand still, and that is enough.

**In a match (`UI88`).** *Bring supplies to…* on the card of landing craft starts such a route to any dump or base of your own across the water. The craft keep 30 diesel, 12 food and 12 steel ready there. The card of the dump shows what is in store, how long it lasts at the present rate, and when the next craft comes; a warning comes once when less than three minutes are left. Routes show as dotted lines with a mark for each craft on the radar and the big map.

### 4. The towed harbour (`NV20`)

From tier 2, ships tow floating pier pieces to a beach without deep water in front. Unloading goes three times as fast. A storm or a bomb breaks it piece by piece.

### 5. Ships need fuel (`NV18`)

A ship's tank lasts for about four crossings. It fills at a yard, a pier or a towed harbour. An empty ship drifts slowly instead of standing still, and can be towed.

## Winning (`GM42`)

The usual end stays: the last side or alliance standing. A second way comes on by default in this mode: **the far shore**. Hold a base with a headquarters on a rival's home land, with a working sea route to your own, for 15 minutes. Against one rival one shore is enough, with 3 or 4 sides two, with more three. It breaks when the headquarters falls, and pauses while no goods have come through for 3 minutes. The defender can win it back on land or at sea.

## Computer players (`AI56`, `AI57`)

| Level | Attack | Defence |
|---|---|---|
| Easy | One wave on the nearest beach, a late dump | Guns at its base only |
| Normal | Looks first, two waves, one supply route | Watches the wide beaches |
| Hard | Takes a middle island first, warships and aircraft, spare craft | Reserve in the middle that drives to the landing |
| Brutal | Feint on one beach, landing on another, towed harbour | Hunts supply ships instead of tanks |

All play by the same rules and see only what a player would see.

## What it changes in the campaigns (`CM15`, `CM16`)

The base stays between missions and the map doubles (`CM01`, `CM02`). Today the code always paves one way across any water between the old and the new ground. With water left as water, the old base becomes **the home that feeds the front**, which is the heart of this mode.

No new missions and no other endings: the twelve missions and the story stay as they are. Four of the First War's missions already tell of a sea:

| Mission | In the story | What changes |
|---|---|---|
| Geneva 2, Blue Bands | From the Alps to the Cyrenaica coast; crystal goes north by freighter | Sea between the old and the new ground. The freighter's way is a real sea route, both ways |
| Geneva 3, Zurich and the Crater | "One thin supply line, by sea to Genoa" | The crater base lives from that line. The UN and the Front go for the ships |
| UN 4, Hour Four | Coastal strait between the old base and Station One | The railway guns must be shipped over or go the long way round by the coast. First a beach, then the harbour |
| Front 4, The Alpine Switch | From the desert to the Valais | A small night crossing with fishing boats and few people, no base on the other side |

The others stay on land. The missions are first built with a way by land, so the campaigns don't have to wait for the ships; `CM16` puts the sea in afterwards. In 2050, Chokepoint Gibraltar, Helios-4 Blackout and Ninety Seconds are at sea from the start and use `CM15` directly.

**Rules for every mission with a crossing** (beside `CM14`): the player always has a yard or gets craft, so nobody is stuck on the wrong side; the first crossing of each campaign is not shot at; a landing that fails costs time and material, never the mission.

## Rows

| Row | What |
|---|---|
| `M66`, `M67`, `M68` | Two shores and islands; great river; what lies where |
| `NV18`, `NV19`, `NV20` | Fuel for ships; landing in waves; towed harbour |
| `EC73`, `EC74` | Supply dump; sea route |
| `GM41`, `GM42`, `GM43` | The playable mode in setup; the far shore as a win; full wave-landing, sea-route & AI56 integration |
| `AI56`, `AI57` | Computer players that invade; that defend and hunt convoys |
| `UI67` | Landing plan and supply at a glance |
| `CM15`, `CM16` | Water between old and new ground; the four missions |
| `GV107`, `AU41`, `QA30` | Pictures, sounds, proof that matches end and landings can work |

Also changed: `NV08`, `NV10`, `CM02`, `CM05` to `CM07`, `EX15` to `EX17`.

**Order.** The essential playable slice lands first (`M46`, `NV01`, `U09`, `NV08`, `NV02`–`NV05`, `M66`–`M68`, `GM41`) so `Across the water` (`Two shores`, `Islands`, `Great river`) appears in Skirmish Setup and is playable end-to-end; `BR01`–`BR02`, `NV18`–`NV20`, `EC73`–`EC74`, `AI56`–`AI57`, `GM43` and `GM42` layer full wave invasions, supply dumps, sea routes and far-shore victory on top. The sixteen rows that Markus put first stay first.
