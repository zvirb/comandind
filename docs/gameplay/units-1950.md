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
| Guns, flak, mortars, unguided rockets, napalm; for Geneva also a missile steered by hand along a wire (1955) | Lasers, rail guns, ion cannon, missiles that find their own target |
| Glass tubes, dials, chemical propellants, rangefinders; for Geneva also cabinet-sized computers, crystal wafers and small batteries | Coil, lightning and magnet weapons, screens, robots, pocket electronics |
| One atom bomb under a propeller bomber, and one big rocket each for the Front and Geneva | Rockets that cross continents, weapons in orbit |

Two things are the story's own exaggeration within 1950s physics: what Cherenkovite does in Geneva's hands, and the glare slats of the Front's Mirage Ambush Car. For the UN and the Front it only makes fuel last longer, and neither knows why. Geneva understands it: clean fuel, batteries, and a conductor without loss at room temperature, which makes its computers and instruments small and puts them about ten years ahead (Markus, 27 December 2026). It has no coil, lightning, magnet or beam machines: Markus, 27 December 2026, *No coil, that is unrealistic*. Offshore barges are wheeled or pontoon amphibians, without hover skirts.

## What each side answers with

|  | UNCC | NALF | GEC |
|---|---|---|---|
| Aircraft | Twin Flak Tank, Straight-Wing Jet Fighter, 40 mm Flak Pit | Quad Gun Truck, Swept-Wing Jet, Quad Gun Pit | Oerlikon Twin-Flak Track, Oerlikon Radar Flak Post |
| Tanks | Line Tank, Heavy Gun Tank, Bazooka Soldier, Twin Gun Battery | Ambush Gun, Recoilless Gun Jeep, Recoilless Gunner, Dug-in Gun | Precision Rangefinder Tank, Casemate Tank Destroyer, Wire-Guided Missile Carrier, Recoilless AT Guard |
| Soldiers | Containment Rifleman, Crystal Burner, Pillbox | Militia Fighter, Mortar Gunner, Wedge Raider Car | Alpine Security Guard, Volatile Charge Sapper, Alpine Hazmat Trooper, Alpine Marksman |
| Buildings | Siege Howitzer, Breaching Tank, Four-Engine Bomber | Rocket Truck, Saboteur, Armed Trainer | Rocket-Assisted Chemical Mortar, Squash-Head Tank, Pressurized Chemical Projector, Rigid Helium Airship Bomber |
| Finding hidden things | Searchlight Tower, Field Engineer (mines) | Radio Listening Post | Rangefinder Recon Car, Chemical Survey Engineer |
| Seeing far | Spotter Plane, Radar Station | Sidecar Motorcycle, Radio Listening Post | Optical & Radar Fire-Control Station, Tethered Rangefinder Balloon, Rangefinder Recon Car |
| Taking buildings | Field Engineer | Salvage Mechanic | Chemical Survey Engineer |
| Moving soldiers | Tracked Troop Carrier, Tandem-Rotor Helicopter | Troop Truck, Tunnel Entrance | Alpine Half-Track Carrier |
| Repairs in the field | Recovery Tank, Field Engineer | Salvage Mechanic | Chemical Survey Engineer |
| Its hero | Wall Commander | Raid Leader | Alpine Marksman |
| Its own trick | Wall Layer: the cordon moves with the army | Decoys, smoke, mines and glare-slat camouflage | Small computers, batteries and clean fuel years ahead of everyone, and compounds that sometimes blow up |

## UN Containment Command (UNCC)

*Everyone is equal, and everyone must be protected from the crystal, whether they asked for it or not.*

- **Who:** The member states of the UN under one blue flag, with American money behind them. Politicians, doctors and engineers first, then many soldiers and much steel.
- **How it fights:** Its doctors found that the crystal makes people sick, so it moves everyone out and walls it in. Engineers go first, artillery does the killing, tanks and aircraft hold what was won. Nobody is left behind: the wounded are treated and wrecked tanks are towed home.
- **What it goes without:** No hidden units, no fast raiders, no crystal weapons. It fears the crystal, yet stirs a little into its fuel and its power stations, because that burns longer. Nobody there knows why.
- **Real models:** American, British and Commonwealth forces in Korea and Suez: Centurion, Conqueror, Duster, Skyraider, Nissen huts, blue helmets (first worn in 1956), and the field hospitals and health teams of the early UN.
- **Look:** Wide, cast and riveted, on broad tracks. Olive drab, raw concrete, pale blue helmets and stencilled white numbers.

| Row | Unit | Tier | What it does | Look | Real model |
|---|---|---|---|---|---|
| V01 | **Construction Crawler** | 1 | Unpacks into the headquarters. | A steel works on two broad tracks: folded crane boom, boiler-plate cab, twin diesel stacks and concrete forms strapped to its sides. | Crawler cranes and army engineer plant |
| V02 | **Armoured Harvester** | 2 | Gathers Cherenkovite. Slow, and very hard to rob. | The broad-shouldered harvester of story panel 2.2: tracked, thick side plates, a toothed scoop in front and lidded steel bins that glow pale blue at the seams. | Mining crawlers with tank armour |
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
| V22 | **UN Doctor** | 2 | Heals soldiers and townspeople and treats crystal sickness. Unarmed. | Rolled-up sleeves under a white coat, pale blue helmet and armband, a canvas medical bag and a stethoscope. No red cross: that emblem is protected by law. | Story panel 1.3; field doctors in Korea and the health teams of the early UN |

## Non-Aligned Liberation Front (NALF)

*This is our land, and the people who live on it choose for themselves. Be everywhere, hold nothing.*

- **Who:** Families the UN moved out, farmers, dock workers and militias of the newly independent south, of many faiths side by side. One paper calls them terrorists, another heroes. They fight with bought and captured war surplus and their own desert workshops.
- **How it fights:** Each prays in their own way, then all drive out together: hit, take the cargo, be gone. Every machine is cheap, light or stolen, and what the enemy sees may be made of canvas.
- **What it goes without:** No heavy tank, no heavy bomber, no concrete walls, no radar. A fair fight in the open is a lost one. It burns raw crystal in its boilers and tanks because fuel lasts longer that way, and does not believe that the crystal itself is the danger.
- **Real models:** Egypt after its 1955 arms deal (T-34, self-propelled guns, MiG-15, Il-28), the Algerian and Indochina wars, jeeps with recoilless rifles, the dummy tanks of the Second World War.
- **Look:** Two kinds of machine side by side (Markus, 27 December 2026). Tanks and guns are war surplus: olive, patched hulls, spare tracks, crates. Cars and raiders come from its own workshops: long, low, dark slate with chrome strips and fins. Canvas and camouflage nets over both.

| Row | Unit | Tier | What it does | Look | Real model |
|---|---|---|---|---|---|
| V01 | **Camouflaged Workshop Truck** | 1 | Unpacks into the headquarters. | A long eight-wheeled truck under canvas and netting, with a folding crane, oil drums and a chrome-nosed cab. | Surplus tank transporters |
| V02 | **Fast Harvester** | 2 | Gathers Cherenkovite and outruns trouble. Carries less. | Low six-wheeled harvester with a teardrop nose, open louvers and a tarpaulin over the bin; blue light leaks out under the edge. | Desert trucks and farm loaders |
| V03 | **Militia Fighter** | 1 | The cheapest soldier of the war, and quick on foot. | Headscarf, rolled sleeves, chest pouches and an old carbine. No two carry the same bag. | Independence fighters of the 1950s |
| V04 | **Recoilless Gunner** | 1 | Stops tanks from an ambush, from further away than a bazooka. | Lean fighter with a long, thin recoilless rifle on the shoulder and two shells across the chest. | 57 mm recoilless rifles |
| V05 | **Salvage Mechanic** | 1 | Repairs, captures buildings, strips wrecks for steel and copper, and drives off with damaged enemy vehicles. | Goggles, oily overalls with rolled sleeves, a cutting torch and a coil of cable. | Desert workshops that ran on captured trucks |
| V06 | **Saboteur** | 2 | Lays mines on the haul roads and blows up buildings with satchel charges. Hard to see until he acts. | Dark work clothes, flat cap, a satchel with a clockwork timer and a flat round mine under the arm. | Story panel 5.2; railway and pipeline sabotage of the 1950s |
| V07 | **Mortar Gunner** | 2 | Carries his artillery on his back and shells from behind a hill. | Kneeling fighter with a short mortar tube on a round base plate; carries the tube over the shoulder when he moves. | 82 mm mortars |
| V08 | **Sidecar Motorcycle** | 1 | The fastest eyes on the map, with one machine gun. | Low motorcycle with a rider in goggles and a gunner in the sidecar. | BMW and Ural sidecar machines |
| V09 | **Wedge Raider Car** | 1 | Races around the flank and shoots up harvesters. | The wedge-shaped car of story panel 1.4: pointed nose, open wheels, a tail fin and two small guns behind the driver. | Land speed record cars and long range desert patrols |
| V10 | **Recoilless Gun Jeep** | 2 | One shot into a tank's side, then away. No armour at all. | Open jeep with the windscreen down, a very long recoilless rifle over the bonnet and three crew holding on. | 106 mm recoilless rifle on a jeep |
| V11 | **Troop Truck** | 1 | Moves a whole squad fast and cheaply. Burns easily. | Bonneted lorry with a patched canvas roof, sandbags on the bed floor and painted stripes on the doors. | Surplus army lorries |
| V12 | **Salvaged Tank** | 3 | The only real tank the Front has, flown in one by one. Good enough, not great. | A wartime tank with a sloped hull and big road wheels, a longer gun than it was built for, spare tracks and patches of other steel, one skirt missing. | T-34-85, delivered to Egypt from 1955 |
| V13 | **Ambush Gun** | 3 | Kills heavy tanks from hiding, and has to turn its whole hull to aim. | Very low tracked hull without a turret, one long gun fixed in front, a camouflage net and cut branches over the roof. | SU-100 tank destroyer |
| V14 | **Mirage Ambush Car** | 3 | Hides in heat-haze and wadis behind glare slats, nets and oil-smoke until it strikes convoys from the side. | The raider of story panel 2.2: a low wedge desert ambush car with reversible sun-glare slats, sand-painted disruptive camouflage nets and exhaust oil-smoke baffles. | Story; 1950s desert camouflage nets, glare-slats and smoke baffles |
| V15 | **Rocket Truck** | 3 | Fires all its rockets at once over a wide area, then must drive off to reload. | Truck with a sloped rack of sixteen rails over the cab and steel shutters on the windscreen. | Katyusha |
| V16 | **Quad Gun Truck** | 2 | Four heavy machine guns against aircraft and soldiers. | Light truck with a square of four thin barrels on a turning mount and a gunner's seat on the bed. | Quadruple 14.5 mm guns of 1949 |
| V17 | **Smoke Truck** | 2 | Lays a wall of smoke that nobody can shoot or see through. | Small truck with a boiler and a fat chimney on the bed, canisters along both sides and a whip aerial. | Wartime smoke generator trucks |
| V18 | **Decoy Truck** | 2 | Unfolds canvas tanks that the enemy sees as real ones until they are hit. | Truck with rolled canvas and wooden frames on the bed; its dummies are Salvaged Tanks of painted canvas with ropes and creases. | Dummy tanks before El Alamein and D-Day |
| V19 | **Swept-Wing Jet** | 3 | The best fighter in the sky, but there are never many. | Round open nose, bubble canopy, short barrel body, swept wings and a tall tail fin. | MiG-15, delivered to Egypt from 1955 |
| V20 | **Armed Trainer** | 2 | A cheap school plane with rockets. Flies from any dirt strip. | Two-seat propeller plane with a long glass canopy, fixed gun pods and four rockets under straight wings. | T-6 trainers in the Algerian war |
| V21 | **Propeller Cargo Plane** | 3 | Flies in the vehicles bought abroad. In need, the crew rolls bombs out of the side door. | Twin-engine cargo plane with a rounded nose, tail wheel and open side door, patched and repainted. | Dakota |
| V22 | **Raid Leader** | 4 | The Front's hero, one at a time: cars and raiders nearby drive and reload faster. | Leather flying jacket, goggles pushed up on a headscarf, a throat microphone and a short submachine gun. | Raid leader of story panel 2.2; Markus's choice of 27 December |

## Geneva Energetics Commission (GEC)

*Science first, profit first. In public it asks the world for caution; in private it uses all the crystal it can get.*

- **Who:** Chemists, physicists and engineers of Geneva, Zurich and Basel who are turning into businessmen, guarded by professional treaty troops. They sell to both armies, and to peace whenever that pays better. In 2050 they are a group of corporations.
- **How it fights:** Ahead of everyone, because only Geneva worked the crystal out. In its hands it conducts without loss at room temperature, so machines are small and need little power: gun computers, small batteries, clean synthetic fuel and more electricity than anyone. Few, quick and exact vehicles hit first from far away. The newest compounds are still unstable and sometimes blow up.
- **What it goes without:** No slow slab-armoured juggernauts, no conscript waves, no vehicle thieves, and no lightning, coil or beam weapons. Badly placed propellant stores are its weak spot.
- **Real models:** Swiss Panzer 58 prototypes, G-13 tank destroyers, French AMX-13, Oerlikon flak and Contraves fire control, Pilatus P-3, Basel chemical works, and the first computers and guided weapons: ERMETH in Zurich, the airborne transistor computer TRADIC of 1954 and the wire-guided SS.10 of 1955.
- **Look:** Clean, narrow 1950s European hulls in alpine slate-ivory and olive-grey steel: rangefinder ears wired to a small enamelled computer box with dials and paper tape, long thin barrels, brass autoloader drums, and thinner cables and smaller engines than they should be. Cyan crystal shows only in small wafers and vials, from tier 3.

| Row | Unit | Tier | What it does | Look | Real model |
|---|---|---|---|---|---|
| V01 | **Expedition Builder Tractor** | 1 | Unpacks into the headquarters. | Alpine articulated heavy diesel tractor in slate-ivory and olive-grey steel with a folding lattice jib crane, precision survey theodolite cab and modular concrete laboratory forms. | Swiss army heavy artillery tractors and mobile workshop trailers |
| V02 | **Sealed-Drum Harvester** | 2 | Gathers Cherenkovite in sealed drums, so that nothing is lost and its crew stays healthy. | Narrow high-clearance tracked chemical tender with front rotary mineral jaws and twin pressurized stainless-and-brass rotary drums whose sight-glasses glow pale blue when full. | Basel rotary kiln feeders and sealed chemical haulers |
| V03 | **Alpine Security Guard** | 1 | Accurate treaty-security rifleman with steady discipline and good range. | Slate-grey mountain wool tunic, Swiss M18/40 steel helmet, optical binoculars and a long precision battle rifle. | Swiss fortress guards with K31 and early Stgw 57 prototypes |
| V04 | **Recoilless AT Guard** | 1 | Light anti-tank specialist with shaped-charge rounds and crisp optical sights. | Slim steel 83 mm shoulder rocket tube with optical sight and two shaped-charge canisters strapped to an alpine pack frame. | Swiss 8.3 cm Raketenrohr 50 |
| V05 | **Chemical Survey Engineer** | 1 | Repairs, captures buildings, and spots buried mines and hidden raiders with assay probes. | Olive-ivory protective coat, rubberized apron, gas-sampling case and a catalytic scintillator wand. | Alpine geological and chemical assay teams |
| V06 | **Volatile Charge Sapper** | 2 | Throws unstable liquid-propellant glass flasks with heavy blast damage; bursts violently if killed. | Cushioned brass racks of pressurized amber-and-cyan flasks launched from a compact spigot carbine. | Spigot grenade launchers and hypergolic demolition charges |
| V07 | **Alpine Marksman** | 4 | Geneva's hero, one at a time: takes out soldiers from very far away. | Lone mountain soldier in a slate greatcoat and white hood, with a long wooden-stocked precision rifle on two folding legs, a telescopic sight and a muzzle brake. | Swiss ZfK 55 sniper rifle, 1955; Markus's choices of 26 and 27 December (Q67) |
| V08 | **Rangefinder Recon Car** | 1 | Fast unarmed scout that spots hidden units and feeds pinpoint range data to tanks and mortars. | Brisk four-wheel armoured scout car in slate-ivory steel with wide stereoscopic rangefinder ears on a compact cupola and chemical sniffer tubes. | Mowag 4x4 armoured reconnaissance cars of the early 1950s |
| V09 | **Alpine Half-Track Carrier** | 2 | Carries guards quickly over rock and gravel. On its crystal battery it runs without a sound for a while. | Sloped olive-ivory troop cabin over front steer wheels and narrow rear tracks, roof machine-gun ring, a suitcase-sized battery in a brass-latched case on the running board and a very short exhaust. | Saurer and Mowag 1950s mountain troop carriers; the silent van of story panel 1.5 |
| V10 | **Oscillating Light Tank** | 2 | Quick autoloading scout-killer with high-velocity 75 mm rounds; mild propellant blast on destruction. | Compact narrow-tracked tank with a two-part oscillating turret, twin six-round brass autoloader drums, stereoscopic rangefinder ears and a long muzzle-braked 75 mm barrel. | French AMX-13, entered service 1952 |
| V11 | **Precision Rangefinder Tank** | 2 | Geneva's signature battle tank (story panel 4.1): a small gun computer finds the range before the gunner does, so it hits first and from further away. Mild blast if destroyed. | Crisp cast-and-welded alpine slate-ivory hull, optical rangefinder blisters on both turret cheeks, wired to a small enamelled computer box behind the turret, long high-velocity 90 mm hypergolic cannon and pressurized rear propellant bustle. | Swiss Panzer 58 prototype lineage, 1953–1955 |
| V12 | **Oerlikon Twin-Flak Track** | 2 | Fast tracked flak mount aimed by radar and a small computer; shreds aircraft and light raiders. | Raised narrow-tracked chassis carrying twin high-velocity 35 mm belt-fed autocannons and a compact fire-control computer box with dials. | Swiss Oerlikon twin automatic AA mounts |
| V13 | **Alpine Hazmat Trooper** | 2 | Sealed chemical-suit specialist immune to Cherenkovite dust; sprays pressurized neutraliser that clears infantry and bunkers. | Rubberized hooded hazard suit with twin breathing bottles and a brass lance spraying pressurized chemical mist. | 1950s Basel industrial chemical-hazard response crews |
| V14 | **Casemate Tank Destroyer** | 3 | Low ambush hull punching straight through thick steel with Cherenkovite-catalysed rounds; risks breech misfire and violent cook-off below 35% HP. | Low turretless sloped hull mounting an over-long 105 mm liquid-propellant anti-tank gun, roof periscope rangefinder and pressurized reagent tubes along the engine deck. | Swiss G-13 Hetzer and Nahkampfkanone II tank destroyers |
| V15 | **Pressurized Chemical Projector** | 3 | Sprays burning exothermic Cherenkovite compound over armour and bunkers; violently explosive when hit critically. | Nimble tracked chassis carrying twin insulated brass-and-cyan reagent tanks and a turreted high-pressure chemical nozzle. | 1950s mechanized flame and chemical-agent projector tanks |
| V16 | **Rocket-Assisted Chemical Mortar** | 3 | Lobs rocket-boosted Cherenkovite shells from afar, leaving unstable reactive residue; prone to catastrophic cook-off. | Tracked breech-loading siege mortar with hydraulic bracing spades, optical elevation sector and ready racks of cyan-banded rocket shells. | Heavy rocket-assisted breech mortars of the 1950s |
| V17 | **Twin-Drum Experimental Tank** | 4 | High-speed dual-autoloader prototype with massive burst precision and a dangerous volatile detonation radius. | Heavy alpine hull with an oversized oscillating turret fed by dual glowing pressurized Cherenkovite propellant drums and twin rapid-fire 90 mm barrels. | 1950s dual-autoloader heavy oscillating-turret studies |
| V18 | **Turboprop Observation & Strike Plane** | 3 | Crisp mountain turboprop spotting artillery targets and firing high-velocity chemical rocket pods. | Clean Swiss straight-wing single-turboprop aircraft in slate-ivory and olive livery with optical camera blisters and underwing rocket pods. | Pilatus P-3 light-strike lineage, first flown 1953 |
| V19 | **Rigid Helium Airship Bomber** | 4 | High-altitude streamlined airship dropping precision volatile Cherenkovite demolition bombs; burns helium and plastics to build. | Ribbed silver-ivory rigid hull filled with non-flammable wellhead helium, four diesel-propeller pods and a long underslung bomb gondola. | 1950s ZPG-2 long-endurance patrol dirigibles |
| V20 | **Squash-Head Tank** | 3 | Its plastic-explosive shells flatten on the target and break it from behind: good against armour, best against bunkers and buildings. | The hull of the Precision Rangefinder Tank with a bigger rounded turret, one short, fat gun and long thin-walled shells racked behind the turret. | High-explosive squash head shells, a British wartime 'wallbuster' that armies kept after 1945 |
| V21 | **Wire-Guided Missile Carrier** | 3 | Steers one slow missile at a time along a thin wire and hardly ever misses a tank. It must stand still until the missile lands. | Low, open tracked carrier with four short finned missiles on a tilting rail frame, a periscope sight, a gunner's stick and two spools of fine wire. | SS.10 wire-guided missile, in French service from 1955; Oerlikon and Contraves worked on the Cobra from 1954 |
| V22 | **Foam Tender** | 3 | Lays thick foam: puts out fires, stops friends from cooking off, and slows vehicles that drive through it. Has no gun. | Squat tracked diesel tanker with a ribbed foam tank, a hose reel on each side and a swivelling foam nozzle on the cab roof. | Foam tenders of 1950s airfields and chemical works |
| V23 | **Computing Truck** | 3 | Its computer aims for its neighbours: Geneva's guns nearby shoot further and more exactly. Unarmed, and worth hunting. | Six-wheeled box-bodied truck in slate-ivory with an open side hatch showing a cabinet-sized computer: rows of small lamps, dials and paper tape, a folding aerial and one thin cable. | The airborne transistor computer TRADIC of 1954 and army signals trucks; story panels 1.5 and 4.1 |

## Working vehicles and ships

Their rules and sizes are the same for all three sides, so their rows keep the ids they had (`GA-U21` and so on). The machines differ.

The offshore rig and its tanker are amphibious barges on wheels or tracks, like the US Army's 60 ton [BARC lighter of 1952](https://en.wikipedia.org/wiki/LARC-LX). Hover skirts came only in 1959.

| Job | UNCC | NALF | GEC |
|---|---|---|---|
| Food harvester | **Combine Harvester.** A red-brown self-propelled combine with a wide reaper, a high seat and a slatted trailer for animals. | **Farm Tractor and Cart.** An old tractor with a mower at its side and a two-wheeled cart with wooden bars. | **Alpine Forage Tractor.** A compact diesel mountain tractor in slate-ivory with a front sickle-bar mower and a covered livestock trailer. |
| Metal truck | **Quarry Dump Truck.** A huge riveted dump truck with a short bonnet, tall wheels and a V-shaped tipper. | **Overloaded Lorry.** A long-nosed lorry with raised plank sides, ore heaped above them and a painted cab. | **Articulated Ore Lorry.** A cab-over Swiss diesel dump lorry with a sealed steel tipping tub and twin amber roof lamps. |
| Mobile mine | **Steam Shovel.** A crawler power shovel with a corrugated cabin, a lattice boom and one big toothed bucket. | **Drill and Blast Truck.** A flatbed with a compressor, two rock drills on arms and a short belt that throws ore over the side. | **Rotary Core Shovel.** A narrow high-efficiency diesel crawler with a counterweighted bucket-wheel arm and covered conveyor. |
| Oil rig | **Crawler Drilling Rig.** A tracked platform with a folding lattice derrick and a walking-beam pump. | **Wildcat Rig.** A truck with a wooden and steel mast, a cable drum and a nodding pump made of scrap girders. | **Alpine Core-Drilling Rig.** A tracked diesel drilling carrier with an enclosed slate-ivory derrick mast and brass pressure-head gauges. |
| Offshore oil rig | **Amphibious Drilling Barge.** A giant steel lighter on four man-high wheels that drives into the sea, floats, and lowers four lattice legs. | **Landing Craft Rig.** An old landing craft with truck axles bolted on and a drilling mast in its hold; it stands on four pipes. | **Pontoon Drilling Barge.** Two welded steel pontoons carrying a compact slate-ivory drilling deck and three jack-up lattice legs. |
| Offshore tanker | **Amphibious Tanker.** The same four-wheeled lighter with two riveted oil tanks and round helium bottles on its deck. | **Drum Raft.** A flat raft on wheels and floats, stacked with roped oil drums and a few gas bottles, with an outboard engine. | **Pontoon Chemical Tanker.** Two steel pontoons carrying a row of pressurized slate-ivory spheres and a compact diesel bridge. |
| Supply truck | **Fuel Bowser.** A six-wheeled tank lorry with hose reels at the back and a red stripe. | **Jerrycan Pickup.** A pickup piled with jerrycans and oil drums, with a hand pump and a hose over the side. | **Propellant Bowser.** A fast six-wheeled Swiss tank lorry carrying high-grade diesel and pressurized propellant drums with metered hose reels. |
| Gunboat (tier 1) | **Patrol Gunboat.** A grey harbour launch with a 40 mm gun in front, depth charge racks and a boxy bridge. | **Torpedo Boat.** A wooden speedboat with a sharp bow, two torpedo tubes and a machine gun. | **Oerlikon Patrol Launch.** A fast aluminium-and-steel motor launch with a twin 20 mm Oerlikon bow mount and optical rangefinder mast. |
| Landing craft (tier 1) | **Tank Landing Ship.** A flat-bottomed grey ship with a bow ramp, an open deck and a small bridge at the back. | **Coastal Lighter.** An old flat cargo lighter with planks welded into a bow ramp and a tarpaulin over the load. | **Twin-Hull Landing Lighter.** Two slim welded steel hulls bridged by a vehicle deck and hydraulic bow ramp. |
| Frigate (tier 3) | **Flak Frigate.** A slim warship with twin gun turrets, flak tubs and a radar on a lattice mast. | **Armed Freighter.** A rusty little tramp steamer whose deck crates fall open and show flak guns. | **Fire-Control Frigate.** A sleek slate-ivory escort ship mounting radar-predicted twin 35 mm guns and an anti-ship autocannon turret. |
| Cruiser (tier 4) | **Gun Cruiser.** A big armoured cruiser with three turrets of three guns, two funnels and a tall bridge. | **Rocket Freighter.** A long cargo ship with its holds open and rows of rocket racks inside. | **Chemical-Rocket Cruiser.** A long high-speed cruiser carrying twin rapid-loading 120 mm hypergolic gun turrets and a stern rack of volatile chemical rockets. |
| Goods train | **Supply Train.** A heavy black steam locomotive with a snow plough and one steel boxcar with a white number. | **Patched Goods Train.** A small, old tank engine in faded paint with a timber wagon, sacks and crates under a tarpaulin. | **Diesel-Hydraulic Railcar.** A streamlined slate-ivory Swiss diesel-hydraulic locomotive pulling a pressurized tank and ordnance wagon. |

## Sources

Checked: [Egypt's arms deal of 1955](https://en.wikipedia.org/wiki/Egyptian%E2%80%93Czechoslovak_arms_deal) (T-34, MiG-15, Il-28), [tanks of the Royal Engineers](https://en.wikipedia.org/wiki/Armoured_Vehicle_Royal_Engineers), [Tucker Sno-Cat](https://en.wikipedia.org/wiki/Tucker_Sno-Cat), [blue helmets, 1956](https://ask.un.org/faq/209615), [SS.10 guided missile, 1955](https://en.wikipedia.org/wiki/SS.10), [Cobra missile](https://en.wikipedia.org/wiki/Cobra_(missile)), [TRADIC computer, 1954](https://en.wikipedia.org/wiki/TRADIC), [ERMETH computer, 1956](https://en.wikipedia.org/wiki/ERMETH). The other real models come from general knowledge; look for pictures of them before drawing.
