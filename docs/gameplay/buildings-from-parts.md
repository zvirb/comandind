# Buildings from parts

Markus, 28 Dec 2026: "Airports for players should not be a single building but multiple buildings placed together. Different lengths of runways can be built by adding runway "tiles". More hangers to store and repair planes, helipads for helicopters. Heli pads added to other buildings to allow quicker supply of materials or manpower. But only add these to where they make sense as far as the timeline is concerned", and "Use the airport example to look at what other buildings should be able to do and operate."

Numbers here are first ones. They go in the data, and QA06 tunes them.

## One rule for all buildings

- A building stands on its own, as today. **Parts** placed against it, or within 2 tiles of a part that already belongs to it, make it do more.
- You see what a part does before you pay: more room, more speed, or something new.
- **A building still makes one thing at a time.** Parts shorten the work or widen the choice. To make two things side by side you build a second building.
- Each part has its own health. A bomb takes away one part and what it did, not the whole building. When the main building falls, its parts stand idle until a new one takes them over.
- There is no limit on parts, and none on units. Materials, power, fuel, food and ground set the size of a base.

## The airfield

The airfield building that exists today stays. It is the heart: control tower, first hangar and, for the UN and the Front, the first 6 tiles of runway.

| Part | Size in tiles | What it does |
|---|---|---|
| Runway piece | 3 x 3 | Joins the end of the runway. Drag to lay several. The length decides which planes can use it. |
| Hangar | 4 x 3 | Room for 2 more planes, out of sight and safe from splinters. Repairs one plane at a time. |
| Open stand | 2 x 2 | Cheap room for 1 plane. It stands in the open, where one bomb can burn a whole row. |
| Fuel and bomb store | 2 x 2 | Fuels and arms planes twice as fast. Explodes when hit, so keep it apart. |
| Second tower | 1 x 1 | With a second runway: two planes start or land at once. |
| Helipad | 2 x 2 | Room for 1 helicopter, and fuel for it. No runway needed. |

### Runway length

| Length | Pieces to add: UN and Front | Geneva | Who can start and land |
|---|---|---|---|
| 6 tiles | none | 2 | Spotter Plane, Armed Trainer |
| 12 tiles | 2 | 4 | those above, Ground Attack Plane, Turboprop Strike, Propeller Cargo Plane |
| 18 tiles | 4 | 6 | those above and both jet fighters |
| 24 tiles | 6 | 8 | those above and the Four-Engine Bomber, with or without the atom bomb |

- The lengths are squeezed to fit the map; only their order is real. In 1956 the US Air Force asked for 10,000 feet for a single-engine jet and 11,000 for a larger one ([source](https://www.airandspaceforces.com/article/0356requirements/)).
- **A shell hole cuts the runway.** The longest whole stretch counts. Jets that can't land any more go to another field, a carrier or a town's airport (U29) while engineers fill the hole.
- One plane at a time uses a runway. The others wait on the ground or circle, so a long line of bombers takes a while to get up.
- A plane that lands on too short a strip in an emergency may run off its end.
- At night a runway needs its lamps, and lamps can be seen from the air (B12).

### Each side's runway

| Side | Made of | Good | Bad |
|---|---|---|---|
| UN | Poured concrete | Hard to break, works in any weather | Dear and slow to build |
| Front | Rolled earth with oil-drum lamps | Cheap, quick, hard to see from the air | Mud after rain: only light planes until it dries |
| Geneva | Light alloy mats, bolted together | Quick to lay, can be picked up and used again | Tears easily under shells |

## Helicopters and the timeline

Geneva worked the crystal out: light, strong alloys and small engines come first there. So it flies helicopters a whole tier before anyone else, and it is the only side with a four-rotor machine in the 1950s.

| Tier | UN | Front | Geneva |
|---|---|---|---|
| 1 | none | none | none |
| 2 | none | none | **Light Mountain Helicopter**: 4 soldiers, 2 wounded or one crate |
| 3 | **Tandem-Rotor Helicopter**, late in the tier: big, slow, a whole squad | none | **Four-Rotor Lifter**, with a crew: a heavy crate or a light vehicle on a hook |
| 4 | the same | none | the same |

The Front never gets one. Its answer is light planes that need the shortest strip of all, parachutes and tunnels.

What this rests on:

- Four rotors are older than they look. De Bothezat's machine hovered in 1922 with four rotors ([source](https://en.wikipedia.org/wiki/De_Bothezat_helicopter)), and the Convertawings Model A flew in the mid 1950s; it ended for want of orders, not because it failed ([source](https://www.cradleofaviation.org/history/exhibits/exhibit-galleries/the_jet_age/convertawings_model_a_quadrotor.html)). In our story Geneva places the order.
- The first Swiss helicopter rescue was in Davos in December 1952 ([source](https://www.rega.ch/en/about-us/rega-in-brief/detail/the-beginnings-of-air-rescue)).
- The Alouette II of 1955 flew on a small turbine and carried four people or 500 kg on a hook ([source](https://en.wikipedia.org/wiki/A%C3%A9rospatiale_Alouette_II)).
- Small drones without a crew stay in 2050.

### Helipads on other buildings

A helipad placed beside a building joins it, like any part. Helicopters without an order then fly between pads by themselves, and you can say what goes where.

| Beside | What the helicopters do there |
|---|---|
| Headquarters | Bring crates from another base, also over water and past a siege. |
| Barracks | Fetch a finished squad and set it down at the rally point. |
| Field Hospital | Pick up the badly wounded from the front. They come back healed instead of being lost. |
| Vehicle repair building | Take a mechanic and spare parts to a tank that broke down. |
| Fuel depot | Take a crate of fuel or shells to vehicles that ran dry. |
| Pier, ships with a deck | Bring crates and squads ashore without a landing craft. |
| Radar building | Relieve lonely posts on hills that no road reaches. |

They fly low and slow, are heard from afar, and any flak can shoot them down with all aboard. Beside power stations, refineries and farms a pad makes no sense, so it does not join them: it is just a place to land there. Where a pad may stand and how helicopters come in: [runways.md](runways.md#helipads).

## The other buildings

| Building | Parts | What gets better |
|---|---|---|
| Headquarters | Signals hut, guard post, staff bunker | Sees calls for help from further away; guards by itself; keeps its orders and half its stock when it is destroyed. |
| Barracks | Sleeping huts, mess and kitchen, firing range, drill ground | Recruits train faster; tired soldiers recover; new ones start with a first bit of experience, for more food and time. |
| Vehicle factory | Assembly hall, parts store, paint shop, test track | Faster work; goes on for a while when supplies are cut; camouflage for the ground they will fight on; new tanks break down less. |
| Repair building | More bays, crane, spare parts shed | More vehicles at once; takes in wrecks that were towed; quicker repairs. |
| Refinery | More unloading docks, tank farm, settling pond | Trucks no longer queue; room for more; less dirt in the ground. The tank farm burns for a long time. |
| Food depot | Mill, bigger cold store, second grain pit | More food from the same wheat; room for more; two harvesters at once. See [refinery and food](refinery-and-food.md). |
| Farm | More fields, barn, well | Food by the number of fields; a store for bad weather; works through a drought. |
| Power station | More boilers, fuel heap, cooling tower, sandbag walls | More power; runs on when trucks don't come; more from the same fuel. Starting cold takes a minute, so a blackout lasts. |
| Radar building | Second mast, height finder, plotting room | Sees further; tells flak how high planes fly, so it hits more; warns the whole side sooner. Each side's own trick stays (B08). |
| Naval yard | Longer slipway, dry dock, crane, torpedo and shell store | **The slipway works like the runway: its length decides how big a ship you can build.** The dock repairs below the waterline. |
| Railway station | Longer platform, siding, water and coal, loading ramp, second track | The platform's length decides how long the train can be and how many wagons load and unload at once. Two trains can pass. Tanks travel by rail. More trains are bought (EC43), and a second track lets them run both ways at once (EC44). |
| Pier | More berths, crane, warehouse | More ships at once and faster loading. |
| Field hospital | More ward tents, operating tent, ambulance stand | More beds; the badly wounded are saved; it fetches them by road. |
| Laboratory | Test stand, drawing office | Research goes faster; a failed test on the stand makes a bang, not a crater where the laboratory was. |
| Stores and ammunition | More sheds, earth banks between them | More room. With banks between them one hit burns one shed; without, the fire goes through all of them. |
| Gun posts | Trench to the next post, ammunition pit, searchlight | Crews move under cover; fires longer in a siege; hits at night. |

Not every side builds every part, nor in the same shape: the Front spreads its parts out and hides them under nets, the UN builds them solid in rows, and Geneva's take the least ground.

## Parts have to fit together

**Markus, 2 January 2027:** "Inspect all existing building upgrades that can be built and identify opportunities for them to "fit" together with other tiles for the buildings. This applies to everything that fits this antipattern: airport runway runs left to right, even if you place two tiles above and below one another. Train stations always are oriented left and right, even if train lines approach from south. train station extra platforms don't link up with train lines."

![Two runway pieces one above the other with two separate centre lines, and a railway from the south that hooks round to the short end of a station](parts-that-dont-fit-2027-01-02.jpg)

Looked at on 2 January 2027, all 14 parts and the buildings they belong to:

| Part | Fault | Row |
|---|---|---|
| Runway piece | One picture, left to right, for all sides. The rules refuse a piece above or below. The two that do stand so show two short runways | B42 |
| Airfield, hangar, open stand, bomb store, second tower | The airfield's own ground and the runway don't meet: no taxiway. Hangars open to the south wherever the runway is | B43 |
| Railway station | One picture, lying. The code that turns a station to its line (`planStationJoin`, `rotateStationPreview` in `stationTrack.js`) is called by no part of the game, only by tests, though EC70 is done | EC81 |
| Platform extension | Its own small building with its own roof and steps, not a longer platform; the train disappears under a second roof | EC82 |
| Passing siding, loading ramp | One picture, no rails that lead to the track of the station | EC82 |
| Slipway, pier berth, dry dock | Four directions, good. The harbour crane has one, so on three coasts of four it reaches over land | B44 |
| Torpedo store, helipad | One picture, no path to what it serves | B44 |
| Walls, gates | In the queue: B06, B35, B36, GV111 | |
| Parts for power stations, radar and gun posts | Not built yet (B25): they follow the rule below from the start | B25 |
| Farm fields, substations and pylons, pipes at refineries and tanks | A field, a wire or a pipe ends at the edge of the building, not at a gate, mast or valve | B45 |

**The rule:** a part says on which sides it joins, and to what (runway end, platform end, rail, taxiway, quay, wire, pipe, path). When something is placed or lost, the piece and its neighbours choose the picture that fits: end, middle, corner, T or cross, lying or standing. The ghost shows the joined picture before it is paid for. `R` turns it. One table for all parts, tested for every direction.

## What this does to a match

- You can see what the other side is planning. A runway that grows to 24 tiles means bombers.
- A raid has a hundred small aims in place of one big one: the bomb store, the third runway piece, the coal heap.
- A base looks like a place that grew.

## No limit on units

Markus, 28 Dec 2026: "Please also cancel the limitation for number of units from rules and documentation and tests." So there is no largest army, no upkeep that lowers income, and no longest line in a factory. Computer players have none either.

Heroes stay one at a time per side, because Markus chose that on a card. A number of units in a test, such as 300, is a load to measure with. P10 raises that load to 2,000.
