# Units of the 1950s base game

Written by `docs/work-queue/roster_1950.py`; change the lists there, then run `python3 docs/work-queue/roster_1950.py`.

The base game plays in the First Cherenkovite War, 1947 to 1956 ([story](../expansion-2050/storyboard-1950-first-war.md)). Markus, 27 December 2026: "please don't try to make the units and buildings match the existing ones, it is more important that they match the time and the factions and their philosophy but leaning also on realism".

- **Each side has its own list.** There is no shared list of roles to fill in, so the sides lack things on purpose.
- **The 48 units drawn first stay, as the 2050 set** ([2050 list](../expansion-2050/units-buildings-and-naval-2050.md)). Nothing is deleted, and nothing here is a version of them.
- **New drawings have `1950` in the sprite id**, such as `a-1950-line-tank`. A match shows today's drawing until there is one.
- **The crystal is Cherenkovite**, which people call Blueglass. It glows blue. Its data id stays `crystal`.
- **Row**: `GA-V09` draws the unit, `SA-V09` sets its numbers. Buildings are in [buildings-1950.md](buildings-1950.md).

## What fits the 1950s

| Yes | No, that is 2050 |
|---|---|
| Rivets, cast steel, canvas, wood, brass, enamel | Composite armour, smooth facets |
| Diesel, propellers, early jets | VTOL, ducted fans, drones, flying wings, hover skirts |
| Guns, flak, mortars, unguided rockets, napalm | Guided missiles, lasers, rail guns, ion cannon |
| Glass tubes, dials, open copper coils | Screens, sealed electronics |
| One atom bomb under a propeller bomber | Ballistic missiles with warheads |

Three things are the story's own invention: crystal weapons, the arcs of the Geneva side, and the mirror plates of the Mirage Raider.

## What each side answers with

|  | UNCC | NALF | GEC |
|---|---|---|---|
| Aircraft | Twin Flak Tank, Straight-Wing Jet Fighter, 40 mm Flak Pit | Quad Gun Truck, Swept-Wing Jet, Quad Gun Pit | Radar Flak Track, Radar Flak Post |
| Tanks | Line Tank, Heavy Gun Tank, Bazooka Soldier, Twin Gun Battery | Ambush Gun, Recoilless Gun Jeep, Recoilless Gunner, Dug-in Gun | Coil Tank, Marx Cannon, Faraday Lancer, Coil Tower |
| Soldiers | Containment Rifleman, Crystal Burner, Pillbox | Militia Fighter, Mortar Gunner, Wedge Raider Car | Laboratory Guard, Shard Thrower, Arc Sniper |
| Buildings | Siege Howitzer, Breaching Tank, Four-Engine Bomber | Rocket Truck, Saboteur, Armed Trainer | Crystal Mortar Carrier, Crystal Beam Rig, Helium Airship |
| Finding hidden things | Searchlight Tower, Field Engineer (mines) | Radio Listening Post | Survey Car, Field Physicist |
| Seeing far | Spotter Plane, Radar Station | Sidecar Motorcycle, Radio Listening Post | Radio Telescope, Observation Balloon, Survey Car |
| Taking buildings | Field Engineer | Salvage Mechanic | Field Physicist |
| Moving soldiers | Tracked Troop Carrier, Tandem-Rotor Helicopter | Troop Truck, Tunnel Entrance | Alpine Carrier |
| Repairs in the field | Recovery Tank, Field Engineer | Salvage Mechanic | Field Physicist |
| Its hero | Wall Commander | Raid Leader | Arc Sniper |
| Its own trick | Wall Layer: the cordon moves with the army | Decoys, smoke, mines and mirror plates | Relay Carrier: power goes where the army goes |

## UN Containment Command (UNCC)

*The crystal is a disease. Wall it in, hold the wall, then move the wall forward.*

- **Who:** The heavy industry of the northern states, under one blue flag. Many soldiers, much steel, all paid for by taxpayers.
- **How it fights:** Engineers go first, artillery does the killing, tanks and aircraft hold what was won. Nothing is quick and nothing is thrown away: wrecked tanks are towed home.
- **What it goes without:** No hidden units, no fast raiders, no crystal weapons. It fears the crystal and only burns it for power.
- **Real models:** British, American and Commonwealth forces in Korea and Suez: Centurion, Conqueror, Duster, Skyraider, Nissen huts, blue helmets (first worn in 1956).
- **Look:** Wide, cast and riveted, on broad tracks. Olive drab, raw concrete, pale blue helmets and stencilled white numbers.

| Row | Unit | Tier | What it does | Look | Real model |
|---|---|---|---|---|---|
| V01 | **Construction Crawler** | 1 | Unpacks into the headquarters. | A steel works on two broad tracks: folded crane boom, boiler-plate cab, twin diesel stacks and concrete forms strapped to its sides. | Crawler cranes and army engineer plant |
| V02 | **Armoured Harvester** | 1 | Gathers Cherenkovite. Slow, and very hard to rob. | The broad-shouldered harvester of story panel 2.2: tracked, thick side plates, a toothed scoop in front and lidded steel bins that glow pale blue at the seams. | Mining crawlers with tank armour |
| V03 | **Containment Rifleman** | 1 | Holds ground and trenches. Better than other soldiers when he stands behind a wall. | Pale blue steel helmet, padded greatcoat, gas mask on the chest and a long battle rifle with a wooden stock. | UN troops in Korea and Suez |
| V04 | **Bazooka Soldier** | 1 | Stops tanks at short range. | Pale blue helmet and greatcoat, a plain steel bazooka tube on the shoulder and two rockets on the back. | 3.5 inch Super Bazooka, Korea 1950 |
| V05 | **Field Engineer** | 1 | Repairs and captures buildings and clears mines. | Canvas overalls, pale blue helmet, tool chest and a mine detector with a round plate on a pole. | Royal Engineers and Seabees |
| V06 | **Crystal Burner** | 2 | Burns back crystal growth and clears bunkers with a flamethrower. | Silver-grey asbestos suit with a square glass visor, two fuel bottles on the back and a long flame pipe. | Army flamethrowers and asbestos fire suits |
| V07 | **Six-Wheel Patrol Car** | 1 | Patrols the wall and spots raiders. Well armoured for a scout, not fast. | Six equal wheels, a sloped riveted nose, a small round turret with a machine gun and a searchlight beside it. | Alvis Saracen and other six-wheelers of the 1950s |
| V08 | **Tracked Troop Carrier** | 2 | Brings soldiers to the front line behind steel. | A high steel box on tracks with firing slits, a rear ramp and one ring-mounted machine gun. | M75 and M59 carriers |
| V09 | **Line Tank** | 2 | The tank everything else is built around. Shoots well standing still. | Wide slab hull with side skirts, a big rounded cast turret, one long gun, a stowage basket and two exhaust boxes at the back. | Centurion |
| V10 | **Breaching Tank** | 3 | Opens fortifications: a huge short gun against bunkers and walls, and a blade that clears mines and barricades. | Old, slow hull with tall tracks that run all the way round it, a stubby wide-mouthed gun in the turret, a dozer blade in front and a bundle of logs on top. | Churchill tanks of the Royal Engineers |
| V11 | **Heavy Gun Tank** | 4 | Destroys any tank from far away. The slowest thing on tracks. | The biggest hull of the war: one very long, thick gun with a bulge halfway, a turret like an upturned boat and wide tracks with many wheels. One gun, not two. | Conqueror and M103 |
| V12 | **Siege Howitzer** | 3 | Shells far targets. Reaches furthest when a Spotter Plane sees for it. | Tracked chassis with a boxy gun house at the back, a short fat barrel at a high angle and a spade that digs in when it fires. | M53 and M44 howitzers |
| V13 | **Twin Flak Tank** | 2 | Shoots down aircraft and tears up light cars and soldiers. | Light tank hull with an open round tub and two long 40 mm guns side by side. | M42 Duster |
| V14 | **Wall Layer** | 2 | Lowers ready-made concrete wall pieces while it drives, so the cordon moves with the army. | Tracked crane carrier with a rack of six stepped concrete slabs on its bed and a short jib over the back. | Bridge and block laying vehicles of the engineers |
| V15 | **Recovery Tank** | 2 | Repairs vehicles in the field and tows wrecks home for steel. | Turretless tank hull with an A-frame crane, a winch, tow bars and a welding set. | Centurion and Sherman recovery vehicles |
| V16 | **Spotter Plane** | 2 | Unarmed eyes in the sky. Lifts the fog and guides the howitzers. | Small high-winged propeller plane with a big glass cabin, thin tail and fixed wheels. | L-19 Bird Dog, 1950 |
| V17 | **Ground Attack Plane** | 3 | Slow, tough propeller plane with rockets and napalm. | Big round engine, straight thick wings with rows of rockets and two napalm tanks below, bubble canopy far back. | Skyraider |
| V18 | **Straight-Wing Jet Fighter** | 3 | Keeps enemy aircraft away. | Two round jet engines set in straight wings, a high tail and a short nose with four guns. | Gloster Meteor |
| V19 | **Four-Engine Bomber** | 4 | Flies high and lays a carpet of bombs. Needs fighters beside it. | Long bare-metal body, four propellers, a glass nose and gun blisters. | B-29 and Lincoln |
| V20 | **Tandem-Rotor Helicopter** | 3 | Lifts a squad of soldiers over walls and water. | Bent banana-shaped body with a rotor at each end, round windows and a sliding door. | Piasecki H-21, 1952 |
| V21 | **Wall Commander** | 4 | The UN's hero, one at a time: soldiers and crews nearby stay calm and hold their ground. | Officer in a long greatcoat and pale blue helmet, with field glasses, a map case and a radio man's handset on a curly cord. | Field commander of story panel 2.1; Markus's choice of 27 December |

## Non-Aligned Liberation Front (NALF)

*The land and what falls on it belong to the people who live there. Be everywhere, hold nothing.*

- **Who:** Militias of the newly independent south, with bought and captured war surplus and their own desert workshops.
- **How it fights:** Hit, take the cargo, be gone. Every machine is cheap, light or stolen, and what the enemy sees may be made of canvas.
- **What it goes without:** No heavy tank, no heavy bomber, no concrete walls, no radar. A fair fight in the open is a lost one.
- **Real models:** Egypt after its 1955 arms deal (T-34, self-propelled guns, MiG-15, Il-28), the Algerian and Indochina wars, jeeps with recoilless rifles, the dummy tanks of the Second World War.
- **Look:** Two kinds of machine side by side (Markus, 27 December 2026). Tanks and guns are war surplus: olive, patched hulls, spare tracks, crates. Cars and raiders come from its own workshops: long, low, dark slate with chrome strips and fins. Canvas and camouflage nets over both.

| Row | Unit | Tier | What it does | Look | Real model |
|---|---|---|---|---|---|
| V01 | **Camouflaged Workshop Truck** | 1 | Unpacks into the headquarters. | A long eight-wheeled truck under canvas and netting, with a folding crane, oil drums and a chrome-nosed cab. | Surplus tank transporters |
| V02 | **Fast Harvester** | 1 | Gathers Cherenkovite and outruns trouble. Carries less. | Low six-wheeled harvester with a teardrop nose, open louvers and a tarpaulin over the bin; blue light leaks out under the edge. | Desert trucks and farm loaders |
| V03 | **Militia Fighter** | 1 | The cheapest soldier of the war, and quick on foot. | Headscarf, rolled sleeves, chest pouches and an old carbine. No two carry the same bag. | Independence fighters of the 1950s |
| V04 | **Recoilless Gunner** | 1 | Stops tanks from an ambush, from further away than a bazooka. | Lean fighter with a long, thin recoilless rifle on the shoulder and two shells across the chest. | 57 mm recoilless rifles |
| V05 | **Salvage Mechanic** | 1 | Repairs, captures buildings, strips wrecks for steel and copper, and drives off with damaged enemy vehicles. | Goggles, oily overalls with rolled sleeves, a cutting torch and a coil of cable. | Desert workshops that ran on captured trucks |
| V06 | **Saboteur** | 2 | Lays mines on the haul roads and blows up buildings with satchel charges. Hard to see until he acts. | Dark work clothes, flat cap, a satchel with a clockwork timer and a flat round mine under the arm. | Story panel 4.2; railway and pipeline sabotage of the 1950s |
| V07 | **Mortar Gunner** | 2 | Carries his artillery on his back and shells from behind a hill. | Kneeling fighter with a short mortar tube on a round base plate; carries the tube over the shoulder when he moves. | 82 mm mortars |
| V08 | **Sidecar Motorcycle** | 1 | The fastest eyes on the map, with one machine gun. | Low motorcycle with a rider in goggles and a gunner in the sidecar. | BMW and Ural sidecar machines |
| V09 | **Wedge Raider Car** | 1 | Races around the flank and shoots up harvesters. | The wedge-shaped car of story panel 1.4: pointed nose, open wheels, a tail fin and two small guns behind the driver. | Land speed record cars and long range desert patrols |
| V10 | **Recoilless Gun Jeep** | 2 | One shot into a tank's side, then away. No armour at all. | Open jeep with the windscreen down, a very long recoilless rifle over the bonnet and three crew holding on. | 106 mm recoilless rifle on a jeep |
| V11 | **Troop Truck** | 1 | Moves a whole squad fast and cheaply. Burns easily. | Bonneted lorry with a patched canvas roof, sandbags on the bed floor and painted stripes on the doors. | Surplus army lorries |
| V12 | **Salvaged Tank** | 3 | The only real tank the Front has, flown in one by one. Good enough, not great. | A wartime tank with a sloped hull and big road wheels, a longer gun than it was built for, spare tracks and patches of other steel, one skirt missing. | T-34-85, delivered to Egypt from 1955 |
| V13 | **Ambush Gun** | 3 | Kills heavy tanks from hiding, and has to turn its whole hull to aim. | Very low tracked hull without a turret, one long gun fixed in front, a camouflage net and cut branches over the roof. | SU-100 tank destroyer |
| V14 | **Mirage Raider** | 3 | Vanishes in shimmering air, strikes convoys from the side and vanishes again. | The raider of story panel 2.2: a low wedge tank with six-sided mirror plates that unfold on visible hinges. | Story; the mirror and light tricks of wartime camouflage units |
| V15 | **Rocket Truck** | 3 | Fires all its rockets at once over a wide area, then must drive off to reload. | Truck with a sloped rack of sixteen rails over the cab and steel shutters on the windscreen. | Katyusha |
| V16 | **Quad Gun Truck** | 2 | Four heavy machine guns against aircraft and soldiers. | Light truck with a square of four thin barrels on a turning mount and a gunner's seat on the bed. | Quadruple 14.5 mm guns of 1949 |
| V17 | **Smoke Truck** | 2 | Lays a wall of smoke that nobody can shoot or see through. | Small truck with a boiler and a fat chimney on the bed, canisters along both sides and a whip aerial. | Wartime smoke generator trucks |
| V18 | **Decoy Truck** | 2 | Unfolds canvas tanks that the enemy sees as real ones until they are hit. | Truck with rolled canvas and wooden frames on the bed; its dummies are Salvaged Tanks of painted canvas with ropes and creases. | Dummy tanks before El Alamein and D-Day |
| V19 | **Swept-Wing Jet** | 3 | The best fighter in the sky, but there are never many. | Round open nose, bubble canopy, short barrel body, swept wings and a tall tail fin. | MiG-15, delivered to Egypt from 1955 |
| V20 | **Armed Trainer** | 2 | A cheap school plane with rockets. Flies from any dirt strip. | Two-seat propeller plane with a long glass canopy, fixed gun pods and four rockets under straight wings. | T-6 trainers in the Algerian war |
| V21 | **Propeller Cargo Plane** | 3 | Flies in the vehicles bought abroad. In need, the crew rolls bombs out of the side door. | Twin-engine cargo plane with a rounded nose, tail wheel and open side door, patched and repainted. | Dakota |
| V22 | **Raid Leader** | 4 | The Front's hero, one at a time: cars and raiders nearby drive and reload faster. | Leather flying jacket, goggles pushed up on a headscarf, a throat microphone and a short submachine gun. | Raid leader of story panel 2.2; Markus's choice of 27 December |

## Geneva Energetics Commission (GEC)

*Only those who understand the crystal may touch it. The armies are children playing with a reactor.*

- **Who:** A few thousand scientists, engineers and guards with the best laboratories and power stations of Europe. No conscripts.
- **How it fights:** Few machines, each one a numbered prototype. Everything hangs on electricity: near its own power it wins, away from it it stalls.
- **What it goes without:** No ordinary tanks, no jets, no cheap soldiers to waste. What is lost takes long to build again.
- **Real models:** CERN (founded 1954), Swiss flak and fire control radar, Tesla coils, Marx and Van de Graaff generators, airships, gyroplanes, tracked snow vehicles of the 1950s.
- **Look:** Tall, domed and ringed on narrow raised tracks with copper road wheels. Ivory enamel, copper, porcelain and glass, with a controlled blue glow.

| Row | Unit | Tier | What it does | Look | Real model |
|---|---|---|---|---|---|
| V01 | **Laboratory Crawler** | 1 | Unpacks into the headquarters. | A domed laboratory on narrow raised tracks with a folding lattice crane and hand-wound copper coils in the open. | Observatory domes on tracked carriers |
| V02 | **Magnet Harvester** | 1 | Draws crystals loose without breaking them, so more is left of each load. | Two copper magnet prongs in front pull crystals into a thick glass vat that glows blue. | Scrapyard magnets and glass process vessels |
| V03 | **Laboratory Guard** | 1 | Few and well equipped: his arc carbine stuns soldiers at short range. | Rubber coat and domed helmet, a backpack of glass batteries wired to a boxy carbine. | Story; plant guards in high-voltage rubber gear |
| V04 | **Faraday Lancer** | 2 | Arcs can't hurt him, so Coil Tanks may fire straight through him. His lance shorts out tanks. | A suit of fine copper mesh from hood to boots and a long insulated lance with porcelain rings. | Faraday suits of high-voltage laboratories |
| V05 | **Field Physicist** | 1 | Repairs, captures buildings, and finds hidden units and new crystal with his counter. | White laboratory coat over rubber boots, insulated gloves, a clicking counter box on a strap and a pole with a probe. | Field geologists with Geiger counters |
| V06 | **Shard Thrower** | 2 | Lobs charged crystals that burst over groups of soldiers. | Guard with a compressed-air launcher, a wide glass magazine of blue splinters and a bottle on the back. | Compressed-air line throwers |
| V07 | **Arc Sniper** | 4 | Geneva's hero: takes out soldiers from very far away. One at a time. | Lone marksman in a long insulated coat, with a two-metre rifle ringed in porcelain and a cable to a case on the ground. | Markus's choice of 26 December (Q67) |
| V08 | **Survey Car** | 1 | Unarmed. Sees far, and finds mines, hidden raiders and unmapped crystal. | Small raised-track car with a glass observation ball in front, a turning loop aerial and a drum of paper strip. | Geological survey vehicles |
| V09 | **Alpine Carrier** | 2 | Carries guards and physicists over snow, rock and crystal. | Ivory van body with round portholes on four separate track pods that swing with the ground. | Tucker Sno-Cat |
| V10 | **Coil Tank** | 2 | Its arcs jump from one steel vehicle to the next. Weak against people and wood. | The tank of story panel 2.3: tall and ringed, narrow raised tracks with copper road wheels, an ivory dome and two copper coils. | Story; Tesla coils |
| V11 | **Marx Cannon** | 3 | Charges for seconds, then one bolt that no tank survives. Helpless in between. | Open tracked frame carrying a leaning tower of stacked capacitors and spark gaps, with a long bare rod at the end. | Marx generators for lightning tests |
| V12 | **Crystal Mortar Carrier** | 3 | Lobs glowing shells that leave crystal where they land. | Tall tracked frame that unfolds two focusing rings around a wide mortar; a bank of capacitors behind. | Heavy mortar carriers |
| V13 | **Radar Flak Track** | 2 | Two Swiss-made guns aimed by radar: the best defence against aircraft in the war. | Raised-track hull with two slim long barrels and a small round radar dish between them. | Oerlikon guns with fire control radar |
| V14 | **Relay Carrier** | 2 | Brings electricity to the front: machines near it charge up and fire faster. | Tracked carrier with a folding lattice mast that ends in a copper ring, and cable drums on both sides. | Mobile transformer and generator stations |
| V15 | **Magnet Tractor** | 3 | Holds a steel vehicle in place or drags a wreck home. Does nothing to people. | Squat raised-track tractor with a crane arm and one huge round electromagnet hanging in front. | Scrapyard electromagnets |
| V16 | **Crystal Beam Rig** | 3 | A steady beam that cuts through armour and bunkers. Overheats. | Fragile carrier with a large crystal lens in a swinging frame, a mirror behind it and cooling pipes around. | Searchlights and solar furnaces (Mont-Louis, 1949) |
| V17 | **Storm Generator** | 4 | Builds up a charge while it stands, then strikes everything steel around it. | A great polished metal sphere on a porcelain column, on wide raised tracks, with a small cabin at its foot. | Van de Graaff generators |
| V18 | **Research Gyroplane** | 3 | Hovers almost on the spot and drops arcs on single targets. | Open steel-tube frame, one big free-turning rotor, a pushing propeller behind, a glass cockpit and a copper coil slung below. | Gyroplanes of the 1930s to 1950s |
| V19 | **Helium Airship** | 4 | Slow giant that relays power and drops charged bombs. Stays up while others refuel. | Ribbed ivory hull, four propeller pods and a long glass gondola under a copper ring. | Navy patrol airships of the 1950s |

## Working vehicles and ships

Their rules and sizes are the same for all three sides, so their rows keep the ids they had (`GA-U21` and so on). The machines differ.

The offshore rig and its tanker are amphibious barges on wheels or tracks, like the US Army's 60 ton [BARC lighter of 1952](https://en.wikipedia.org/wiki/LARC-LX). Hover skirts came only in 1959.

| Job | UNCC | NALF | GEC |
|---|---|---|---|
| Food harvester | **Combine Harvester.** A red-brown self-propelled combine with a wide reaper, a high seat and a slatted trailer for animals. | **Farm Tractor and Cart.** An old tractor with a mower at its side and a two-wheeled cart with wooden bars. | **Electric Mower.** A small ivory tractor with a cutter bar in front, a battery box and a glass-sided pen behind. |
| Metal truck | **Quarry Dump Truck.** A huge riveted dump truck with a short bonnet, tall wheels and a V-shaped tipper. | **Overloaded Lorry.** A long-nosed lorry with raised plank sides, ore heaped above them and a painted cab. | **Tracked Ore Tram.** A low electric ore wagon on narrow raised tracks with a tilting copper-edged tub and a glazed cab. |
| Mobile mine | **Steam Shovel.** A crawler power shovel with a corrugated cabin, a lattice boom and one big toothed bucket. | **Drill and Blast Truck.** A flatbed with a compressor, two rock drills on arms and a short belt that throws ore over the side. | **Bucket-Wheel Digger.** A slim tracked digger with a small bucket wheel on a counterweighted arm and cable drums. |
| Oil rig | **Crawler Drilling Rig.** A tracked platform with a folding lattice derrick and a walking-beam pump. | **Wildcat Rig.** A truck with a wooden and steel mast, a cable drum and a nodding pump made of scrap girders. | **Core Drilling Rig.** A raised-track carrier with a closed ivory mast, core samples in racks and a small copper-topped pump. |
| Offshore oil rig | **Amphibious Drilling Barge.** A giant steel lighter on four man-high wheels that drives into the sea, floats, and lowers four lattice legs. | **Landing Craft Rig.** An old landing craft with truck axles bolted on and a drilling mast in its hold; it stands on four pipes. | **Pontoon Drilling Laboratory.** Two pontoons with tracks along their keels, a round deck laboratory and three legs that jack up. |
| Offshore tanker | **Amphibious Tanker.** The same four-wheeled lighter with two riveted oil tanks and round helium bottles on its deck. | **Drum Raft.** A flat raft on wheels and floats, stacked with roped oil drums and a few gas bottles, with an outboard engine. | **Pontoon Tanker.** Two tracked pontoons that carry a row of ivory pressure spheres and a glazed bridge. |
| Supply truck | **Fuel Bowser.** A six-wheeled tank lorry with hose reels at the back and a red stripe. | **Jerrycan Pickup.** A pickup piled with jerrycans and oil drums, with a hand pump and a hose over the side. | **Battery Van.** An ivory raised-track van with a wall of glass batteries behind shutters and cables on arms. |
| Gunboat (tier 1) | **Patrol Gunboat.** A grey harbour launch with a 40 mm gun in front, depth charge racks and a boxy bridge. | **Torpedo Boat.** A wooden speedboat with a sharp bow, two torpedo tubes and a machine gun. | **Arc Launch.** A white launch with a glass cabin and a small coil on the foredeck. |
| Landing craft (tier 1) | **Tank Landing Ship.** A flat-bottomed grey ship with a bow ramp, an open deck and a small bridge at the back. | **Coastal Lighter.** An old flat cargo lighter with planks welded into a bow ramp and a tarpaulin over the load. | **Research Catamaran.** Two slim white hulls with an open deck between them and a ramp that swings down. |
| Frigate (tier 3) | **Flak Frigate.** A slim warship with twin gun turrets, flak tubs and a radar on a lattice mast. | **Armed Freighter.** A rusty little tramp steamer whose deck crates fall open and show flak guns. | **Radar Picket Ship.** A white converted research ship with a large dish amidships and radar-aimed flak fore and aft. |
| Cruiser (tier 4) | **Gun Cruiser.** A big armoured cruiser with three turrets of three guns, two funnels and a tall bridge. | **Rocket Freighter.** A long cargo ship with its holds open and rows of rocket racks inside. | **Cable Ship.** A tall white cable layer with a bow wheel, huge cable drums and a Marx tower on deck. |
| Goods train | **Supply Train.** A heavy black steam locomotive with a snow plough and one steel boxcar with a white number. | **Patched Goods Train.** A small, old tank engine in faded paint with a timber wagon, sacks and crates under a tarpaulin. | **Rail Motor.** A rounded white diesel railcar with copper grilles and one closed, sealed goods wagon. |

## Sources

Checked: [Egypt's arms deal of 1955](https://en.wikipedia.org/wiki/Egyptian%E2%80%93Czechoslovak_arms_deal) (T-34, MiG-15, Il-28), [tanks of the Royal Engineers](https://en.wikipedia.org/wiki/Armoured_Vehicle_Royal_Engineers), [Tucker Sno-Cat](https://en.wikipedia.org/wiki/Tucker_Sno-Cat), [blue helmets, 1956](https://ask.un.org/faq/209615). The other real models come from general knowledge; look for pictures of them before drawing.
