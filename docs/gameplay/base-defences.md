# Base defences of the 1950s

Markus, 28 Dec 2026: "we also need more defensive buildings, like pill boxes and rocket launchers. Please look at what each faction should be capable and come up with an option. I like the idea of a vertical lift off defence missile that uses spotters to find the target for the geneva team and something like mortor shells for the cheaper faction and something else for the UN team... a few more options."

The same evening: "ok, but what about 2 more for each faction?"

A little later: "make the leberation front ones that only last the one turn to be incredibly effective and very cheap to keep them ballanced"

Each side gets six new defences beside the ones in [buildings-1950.md](buildings-1950.md), all from 1947 to 1956. Numbers here are first ones. They go in the data, and QA06 tunes them.

Page with drawings, and the three big ones to try: https://claude.ai/artifact/AtnmvqCS2PVARJff7PCK9Z

## What each side is like behind its walls

| Side | How it defends | Has already | New |
|---|---|---|---|
| UN Containment Command | Concrete, soldiers and much firepower. It waits, then answers. | Pillbox, Twin Gun Battery, 40 mm Flak Pit, wall and wire | Garrison Blockhouse, Rocket Barrage Battery, **Counter-Battery Post**, Air Defence Missile Site, Battleship Turret, Dragon's Teeth |
| Non-Aligned Liberation Front | Cheap, hidden, many. What is lost is soon dug again. | Dug-in Gun, Quad Gun Pit, Minefield, Tunnel Entrance | **Mortar Nest**, Log and Earth Bunker, Crate Rockets, Fuel Drum Trap, Torpedo Boathouse, Buried Tank |
| Geneva Energetics Commission | Few, dear and exact. Its eyes stand far in front of its guns. | Autocannon Pillbox, Radar Flak Post, Hypergolic Casemate, Rangefinder Balloon | Telephone Observation Post, Gun Chalet, Wire-Guided Missile Post, **Upright Missile Battery**, Harbour Mine Station, Rising Turret |

## How the three big ones beat each other

```mermaid
flowchart LR
  M[Front: Mortar Nest<br>shells the wall from behind a hill] -->|its shells show where it is| C
  C[UN: Counter-Battery Post<br>radar and two howitzers] -->|stands in one place, seen by a spotter| U
  U[Geneva: Upright Missile Battery<br>hits what a spotter sees] -->|blind without spotters, few missiles| M
```

- The UN radar finds what flies in an arc: mortars, rockets, howitzers. It can't answer Geneva's missile, which starts too far away.
- Geneva's missile hits one thing exactly. Ten cheap mortar pits cost less than the missiles for them, and raiders go for the spotters.

## Numbers to start with

Ranges in tiles. "Seen by" means that somebody of that side has to see the target.

| Building | Tier | Range | Nearest | Needs power | In short |
|---|---|---|---|---|---|
| Garrison Blockhouse | 1 | by soldier | 0 | no | room for 6, rifles to rockets |
| Rocket Barrage Battery | 2 | 9 | 3 | no | 24 rockets in 4 s over a patch 5 wide, reload 45 s |
| Counter-Battery Post | 3 | 14 | 4 | yes | answers the third shell from the same place, 2 howitzers |
| Air Defence Missile Site | 3 | 18, aircraft only | 5 | yes | 3 missiles, one new one in 20 s; not at low helicopters |
| Mortar Nest | 1 | 7.5 | 2 | no | small splash, one shell in 3 s; smoke and light too |
| Log and Earth Bunker | 1 | by soldier | 0 | no | room for 3, hidden until it fires |
| Crate Rockets | 2 | 10 | 4 | no | costs 150; 4 rockets of 400 damage, once |
| Fuel Drum Trap | 2 | 2.5 | 0 | no | costs 50; 500 damage to all in the fire, once |
| Telephone Observation Post | 1 | sees 12, no gun | | no | spots for every Geneva gun in reach |
| Gun Chalet | 2 | 7 | 0 | no | looks like a house until it fires |
| Wire-Guided Missile Post | 3 | 8 | 1.5 | no | one missile at a time, follows a tank |
| Upright Missile Battery | 3 | 16 | 5 | yes | 4 tubes, one shot in 12 s, each missile costs material |
| Battleship Turret | 3 | 18 | 5 | to turn | 3 shells every 25 s, big ships first, then heavy things on land |
| Dragon's Teeth | 1 | none | | no | stops vehicles, own ones too; soldiers walk through |
| Torpedo Boathouse | 2 | 10, straight ahead | 0 | no | costs 200; one sinks a frigate, two a cruiser; 2 new ones cost 100 |
| Buried Tank | 2 | like the tank it was | 0 | no | half damage from the front; made from a wreck it is cheaper |
| Harbour Mine Station | 2 | mines within 12 | | yes | 6 mines on the sea bed, own and civilian ships pass |
| Rising Turret | 3 | 9 | 1 | yes | up, 2 shots, down for 6 s; a tenth of the damage while down |

There is no limit on how many a side may build. Price, material for each missile and power hold them back.

## The three big ones, step by step

**Upright Missile Battery (Geneva).**

1. A spotter sees a target: Telephone Observation Post, balloon, Rangefinder Recon Car, light helicopter, or any other Geneva unit.
2. A lid opens. The missile lifts straight up on a white plume that everybody can see, leans over high above and comes down. That takes about 5 seconds, so a fast car may get away.
3. While the spotter still sees the target, the missile follows it. If the spotter dies or smoke hides the target, it hits the last place that was seen.
4. The player chooses: fire at tanks and guns by itself (standard), only at what I order, or never. It never fires by itself at single soldiers.
5. Against it: kill the spotters, smoke, canvas decoys, night, a power cut, or come closer than 5 tiles.

**Mortar Nest (Front).** Shells what the Front sees, over walls and hills. The panel switches between explosive, smoke (AB04) and light (AB18). Its crew stands in the open, so shells, aircraft and flames clear it quickly. The pit stays, and new crew costs little.

**Counter-Battery Post (UN).** The radar watches a half circle that the player turns. From the third shell on it knows the place and marks it on the map for the whole side. Two howitzers answer by themselves, even into fog. A mortar that moves after two shots gets away. The Front's pit can't move, so it has to stop firing in time.

## The two more for each side

**One for the coast.** Ships are on the list (rows `NV01` to `NV09`), and a cruiser shells buildings from outside the range of other defences. No side had a building against that.

| Side | Building | How it stops a ship | How a ship gets past |
|---|---|---|---|
| UN | Battleship Turret | Reaches it far out, if somebody sees it | Aircraft first, small quick boats, close in under the guns |
| Front | Torpedo Boathouse | Lets it come near, then sinks it | Scouts on the shore; it fires in one direction only |
| Geneva | Harbour Mine Station | Closes a strait or harbour to the enemy alone | Cut the power or the cable, land elsewhere |

**One for the land.**

- **Dragon's Teeth (UN)** kill nothing. They send tanks to the gap where the guns wait. Barbed Wire stops soldiers but not tanks, the teeth stop tanks but not soldiers, and the wall stops both and costs most.
- **Buried Tank (Front)** turns a wreck of any side into a gun position. Who loses tanks at the Front's gates makes them stronger.
- **Rising Turret (Geneva)** can hardly be hurt while it is down. Shells and bombs on it are wasted. Tanks that wait for it to come up, or a power cut, beat it.

## Walls of computer players

Computer players of the UN and Geneva set walls in rows, never piece by piece (`src/ai/economy/wallRows.js`, AI62):

- A row has 4 to 10 pieces that join. It stands in front of a gun, on the side where the last attack came from, or else towards the middle of the map.
- Both ends meet a building, rock or water. On open ground the ends turn back to the gun. One end may stop beside a way instead, and a gun that itself stands beside the way out gets its row next to that way.
- Roads stay open, with a tile to each side. So do ways seven tiles wide, two lanes for the widest trucks: from headquarters, refinery and factory to the crystals, the mines, the rigs and towards the enemy.
- No piece stands within two tiles of a refinery, in a wheat field, behind another gun or behind the buildings of its own base. New guns go behind a row, not in front of it.
- A row that has begun is finished first, and mended when pieces are shot away. Where no row fits, the concrete goes into other buildings.

## The Front's one-shot defences

Crate Rockets, Fuel Drum Trap and Torpedo Boathouse work once. For that they are very cheap and wreck what they catch. For comparison: a main tank costs 900 and has 450 health, a factory has 1000, and the standard gun turret costs 600.

| | Price | What one use does | Again |
|---|---|---|---|
| Fuel Drum Trap | 50 | destroys a main tank, truck or squad that drives into it; the heaviest tank loses more than half | 50, 8 s |
| Crate Rockets | 150 | levels a factory if three of four land on it | 150, 20 s |
| Torpedo Boathouse | 200 | sinks a cruiser, or two smaller ships | 100, 60 s |

What keeps them fair is not the price:

- Used once, the place is empty until somebody sets it again.
- They stand where they were put, and fire over a small area or in one direction.
- Full ones that are hit blow up and set off their neighbours within 3 tiles. A stack of twenty is a bomb in one's own base.
- Fire and rockets hurt the Front too.
- An enemy who sends a scout or engineers ahead, and keeps his tanks apart, loses little.

By themselves they wait for something worth it, so that a single car can't waste them.

## Where it comes from

- **Rocket Barrage Battery:** the American T66 had 24 tubes for 4.5-inch rockets that flew almost 5 km, and fought in Korea ([source](https://en.wikipedia.org/wiki/M16_(rocket))).
- **Counter-Battery Post:** the radar AN/MPQ-10 came in 1951. It sees a shell at two points after the shot and draws the line back to the ground ([source](https://en.wikipedia.org/wiki/Counter-battery_radar), [source](https://en.wikipedia.org/wiki/AN/MPQ-4)).
- **Air Defence Missile Site:** Nike Ajax stood ready from 1954. It rose from a launcher at about 85 degrees and was meant for aircraft between 20,000 and 60,000 feet ([source](https://en.wikipedia.org/wiki/MIM-3_Nike_Ajax)).
- **Crate Rockets:** the heavy Soviet M-30 rocket was fired from a frame on the ground, four or eight at a time ([source](https://en.wikipedia.org/wiki/Katyusha_rocket_launcher)). Firing out of the crate is our own touch.
- **Fuel Drum Trap:** the British flame fougasse of 1940, a forty-gallon drum that threw burning oil about 27 m, was used again in Korea ([source](https://en.wikipedia.org/wiki/Flame_fougasse)).
- **Gun Chalet:** Switzerland hid cannons and machine guns in bunkers that look like villas and barns ([source](https://www.amusingplanet.com/2015/07/the-camouflaged-military-bunkers-of.html)).

- **Battleship Turret:** two gun turrets of the sunken USS Arizona, with three 14-inch guns each, became coast batteries on Oahu. One of them fired once, on 10 August 1945 ([source](https://fortwiki.com/Battery_Arizona), [source](https://imagesofoldhawaii.com/battery-pennsylvania/)).
- **Dragon's Teeth:** concrete pyramids about a metre high that slowed tanks and led them to where the guns were ([source](https://en.wikipedia.org/wiki/Dragon%27s_teeth_(fortification))).
- **Torpedo Boathouse:** in 1940 two torpedoes from a battery hidden in the rock of Oscarsborg in Norway sank a German cruiser. It stayed in secret service until 1993 ([source](https://en.wikipedia.org/wiki/Oscarsborg_Fortress)). The boathouse over it is our own touch.
- **Buried Tank:** Germany set tank turrets on buried bunkers, late in the war also on log bases ([source](https://tank-afv.com/ww2/germany/pantherturm.php)). Using the enemy's wrecks is our own touch.
- **Harbour Mine Station:** mines fired from the shore, and a cable loop on the sea bed that shows a ship passing over it, guarded Australian harbours in the Second World War ([source](https://navyhistory.au/ran-controlled-minefields-in-world-war-2/), [source](https://en.wikipedia.org/wiki/Controlled_mines)).
- **Rising Turret:** the Maginot Line had gun turrets that sank into the ground. The fort of Schoenenbourg was put back into service from 1951 ([source](https://en.wikipedia.org/wiki/Ouvrage_Schoenenbourg)).

- What bends the time: Geneva's missile. The real missiles that started almost upright were meant for aircraft and were led by big radars. Geneva's crystal computers do that work here, as with the Splinter Missile of the [story](../expansion-2050/storyboard-1950-first-war.md) (panel 4.5).

## Other ideas, not queued

| Side | Idea | Why not now |
|---|---|---|
| UN | Balloons on steel cables against low aircraft | Flak covers it, and they look like Geneva's spotter balloon |
| UN | Trench with a flamethrower in a fixed mount | The Fuel Drum Trap is the same idea and suits the Front better |
| Front | Rockets on a donkey cart | A unit, not a building |
| Geneva | Gas from the ground | Gas is in C18, and hurts whoever stands downwind |

2050 has its own defences in the [2050 lists](../expansion-2050/units-buildings-and-naval-2050.md).

## Rows

`C29` firing over walls · `AB23` upright missile · `AB24` counter-battery · `AB25` one-shot defences · `AB26` manned bunkers · `AB27` Geneva's hidden posts · `AB28` anti-aircraft missiles · `AB29` guarding the coast · `AB30` teeth, buried tank and rising turret · `AI50` computer players · `GV95` effects · `AU36` sounds. Drawings and numbers: `GA`/`SA-W28` to `W33`, `GB`/`SB-W27` to `W32`, `GC`/`SC-W26` to `W31`.
