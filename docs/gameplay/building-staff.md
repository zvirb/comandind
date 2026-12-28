# People at work in every building

Markus, 28 Dec 2026: "buildings have staff relevant to their function that automatically appear and walk around the base or do work around and in their respective building. For example: mechanics fixing vehicles, generals and their staff and a pair of guards on duty at headquaters, refinery workers, maintenance people, etc..." and "this includes civilian buildings as well".

Today a base has soldiers and vehicles, but nobody who works there.

```mermaid
flowchart LR
  A[Building stands<br>and has power] --> B[Its staff<br>come out]
  B --> C[Work that really<br>happens shows]
  C --> D[Breaks, meals,<br>night shift]
  D --> B
  C --> E[Alarm: guards stand to,<br>others take shelter]
  E --> B
  C --> F[Building falls:<br>survivors get out]
```

## The same logic for every building

Markus, 28 Dec 2026, on the general, his staff and the two guards at headquarters: "yes, use that same logic for all other buildings". So every building has:

1. **Somebody in charge,** who can be told apart: general, foreman, head baker, station master.
2. **People who do its work,** each with a task, tools and clothes of their own.
3. **Somebody at the door,** where it makes sense: guard, porter, ticket seller, shopkeeper on the step.
4. **Shifts:** day, night and the change between them.
5. **Work that shows the truth:** one scene when it is busy, one when it waits, one without power or goods.

A test goes through all buildings in the data and fails when one lacks any of these without a reason. Reasons are few: walls, wire, mines, pipes, pylons, poles and ruins have nobody, and small things such as a well or a tap have only visitors.

## Rules

- **They come by themselves.** Finished buildings have staff, for no price and with nothing to manage. Nobody can select or command them, they are not counted as units, and they step aside for everyone.
- **They show what is true.** Mechanics weld when a vehicle is being repaired, and drink tea when none is. A building that is dark, damaged or without supplies looks it: lamps in hand, people waiting at an empty dock.
- **Inside and outside.** Work inside is seen through open gates, windows, tents and yards. People go in and out by the real door.
- **Between buildings.** A clerk carries papers from the laboratory to the headquarters, a cook brings soup to the gun posts, an electrician walks along the power line.
- **Day and night.** A day shift, a smaller night shift, meals at the mess, sleep in the huts.
- **Danger.** At an alarm the guards stand to and the others run for shelter: a trench, a cellar, a building of concrete. Afterwards they come back out.
- **Never a trick against a player.** Enemy staff can be seen only where you can see. Shooting at staff wins nothing: a building doesn't work slower because of it.
- **How many** are drawn depends on the graphics level. It never changes the match.

## Bases

| Building | Who | What you see |
|---|---|---|
| Headquarters | General or leader, two or three staff officers, signaller, messenger, driver, **two guards at the door** | A map table under a lamp or awning, the general looking through field glasses, messengers running when an attack is reported, a staff car that waits. The guards stand still, salute, and are relieved every few minutes |
| Barracks | Drill sergeant, recruits, cook, quartermaster | Drill and press-ups while soldiers are in training, washing, boots being cleaned, a queue for food |
| Vehicle factory | Fitters, welder, crane driver, foreman, test driver | Sparks and a hull on the crane while something is built, the foreman waves the finished vehicle out |
| Repair building | Mechanics, tyre fitter, spare parts clerk | Two or three crowd round the vehicle that stands in it: one under it, one in the engine, one hands up tools |
| Refinery | Dock hands, loader driver, crusher man, furnace man, chemist in protective clothing, weigher | A dock hand waves each truck to the bay of its material; the heap there is worked in its own way ([refinery and food](refinery-and-food.md)) |
| Food depot | Storekeeper, miller, bakers, butcher, drover | Sacks on the platform, bread out at five in the morning, a cook who fetches it for the mess |
| Power station | Stokers, engineer with a clipboard, electricians | Coal shovelled, gauges read; electricians climb a pylon that was mended |
| Radar or listening post | Operators, plotter, technician | Headphones and a plotting table; somebody points at the sky when planes come |
| Laboratory | Scientists, assistant, guard | A blackboard, cases carried with tongs, heads round the door after a bang |
| Airfield, hangar, helipad | Ground crew, armourers, fuel men, marshaller, controller, pilots | Chocks away, bombs on trolleys, hoses, a marshaller with two bats, pilots who run to their planes |
| Naval yard, pier | Shipwrights, riveters, crane driver, dockers, harbour master | Rivets glow, ropes are thrown and tied, cargo is slung |
| Farm | Farmhands, milker, driver | As in the pages on farms and wheat |
| Hospital | Doctor, nurses, stretcher bearers, ambulance driver | Stretchers from the ambulance, patients who sit in the sun. Pale blue, never a red cross |
| Stores, fuel and ammunition | Storeman, loaders, fire watch | Crates checked off a list, no smoking near the fuel |
| Railway station | Station master, shunter, loaders | Whistle and lamp, points changed by hand |
| Gun posts, bunkers, walls | Crew, gate guard | The crew passes shells and sleeps in turns; the guard opens the gate for own vehicles |
| Everywhere | Maintenance people, sweeper, electrician, painter, fire watch, a dog or a cat | They mend what is damaged when you press repair, clear rubble (C24), sweep sand or snow |

### Bases, the special ones

| Building | In charge | At work | Busy scene |
|---|---|---|---|
| Atomic Bomber Field (UN) | Colonel with a sealed envelope | Bomb crew on trolleys, fire crew, four guards | The bomb is wheeled out under a sheet, everyone else steps back |
| Crystal Gas Rocket Site (Front) | Chief gunner | Masked loaders, winch men, lookouts | The rocket is raised by hand winch, families are led away |
| Splinter Missile Site (Geneva) | Launch director | Technicians in sealed suits, surveyor, two guards | Checklist read aloud, the hatch slides open |
| Railway gun (UN) | Battery commander | Loaders with a shell crane, rangefinder crew, ear covers | Shell hoisted, all crouch, the gun fires |
| Civil Affairs Office (UN) | Liaison major | Clerks, interpreter, parcel packers | Townspeople in a queue, parcels carried to a lorry |
| Council Tent (Front) | The eldest of the evening | Clergy of several faiths, tea maker, scribe | A circle of people talking, shoes at the door |
| Hidden Print Shop (Front) | Printer | Typesetter, paste-up girl, lookout in the street | The press turns, sheets hang to dry; a knock, and all goes under a cloth |
| Exhibition Pavilion (Geneva) | Sales manager | Hostess, demonstrator at the model kitchen, doorman | Visitors watch a lamp light up without a wire |
| Vault, buried cache, reagent silo | Storekeeper | Handlers with tongs and long gloves, gauge reader, guard | A cask goes down on a chain while a counter ticks |
| Cave Arsenal, Tunnel Entrance, Decoy Site (Front) | Tunnel chief | Diggers, lamp carrier; at the decoy two men who move canvas tanks and light smoky fires | Earth is carried out in baskets at night |
| Searchlight, rangefinder balloon, pillbox, casemate | Crew sergeant | Crew of two to four who sleep in turns | Beam swings, winch pays out the cable, shells are passed |
| Substation, fuel depot, helipad | Technician on duty | Switchman, fuel man, marshaller | Switch thrown with a long rod, hose rolled out |
| Mine, oil rig, stone pit | Shift foreman | Drillers, winch man, greaser, lamp man | Bucket after bucket, shift change on the ladder |
| Petrochemical works | Chief chemist | Valve men, sample taker, fire watch | A flame on the stack, a valve wheel turned by two |

### Each side in its own way

| | UN Command | Liberation Front | Geneva |
|---|---|---|---|
| Leaders | A general with staff officers, everything by the clock | A leader among the fighters, tea and an argument over the map | A director in a coat and engineers with slide rules |
| Workers | Uniformed trades, helmets, orders on a board | Families, old mechanics and boys who learn, in what they have | Clean overalls by task, badges, sealed suits near the crystal |
| Guards | A pair in helmets, straight as posts, relieved on the minute | Two on boxes with rifles on their knees, who miss nothing | A pair in grey capes with a check of papers |

## Towns

The same idea works in the buildings of a town, on top of the people who live there (TW02) and of the trades that go about in the streets (TW17, on the page [civil services and flights](civil-services-and-flights.md)).

| Building | In charge | At work | At the door, or the busy scene |
|---|---|---|---|
| Homes of every kind, flats, tents | Parent or grandparent | Cooking, washing, mending, a child with homework; caretaker in flats | Someone on the step in the evening |
| Farms, dairy, mill, greenhouse | Farmer | Farmhands, milker, miller | Churns and sacks put out for the lorry |
| Shops of every kind, market, department store, trade depot | Owner | Seller, packer, delivery boy; floor walker and lift boy in the big store | Goods out in the morning, shutters down at night |
| Bakery, café, coffee house, tea house, restaurant | Head baker or keeper | Oven man, cook, waiter, dishwasher | Bread out at five, chairs up at closing time |
| Barber, tailor, smith, coppersmith, dyer, laundromat, bath house | Master | Journeyman, apprentice, attendant | Work done in the open door, a customer who waits |
| Pet shop, zoo, stables | Keeper | Feeders, vet, cage cleaner | Feeding time |
| Inn, hotel, guest house, caravan inn | Innkeeper or manager | Receptionist, maids, porter, stable boy | Doorman, luggage carried in |
| Bank, exchange, offices, company tower | Director | Clerks, typists, tea lady, brokers who shout | Porter; crowds at eight and at five |
| Post office, telegraph | Postmaster | Sorters, telegraphist, postmen on bicycles | Postmen leave together in the morning |
| Newspaper | Editor | Reporters, typesetters, printers | Bundles thrown on a van before dawn, newsboys |
| Town and village hall, parliament, ministry, courthouse, embassy | Mayor, minister, judge, ambassador | Secretary, clerks, archivist | Usher or guard; flag raised and lowered |
| School, university, library, museum | Head teacher, professor, curator | Teachers, students, librarian, caretaker | Bell, break in the yard |
| Mosque, church, cathedral, synagogue, shrine | Clergy | Caretaker, singer, gardener | People greeted at the door, bell or call at the right times |
| Hospital, clinic, doctor's house | Chief doctor | Doctors, nurses, porter, ambulance crew (TW14) | Night lamp, ambulance leaves |
| Police, police fort, checkpoint, customs | Sergeant | Constable, clerk, weigher at customs (TW15) | One on guard, papers checked |
| Fire station, coastguard, lighthouse, lookout tower | Captain, keeper | Firemen, lifeboat crew, watcher with field glasses | Engine polished; bell, and everyone runs (TW04) |
| Railway, bus and tram station, taxi rank | Station master | Ticket clerk, porter, shunter, conductor, drivers | Whistle, flag, luggage barrow |
| Port, quay, ferry, fishing harbour, shipyard, net loft | Harbour master | Dockers, crane driver, net menders, shipwrights, fish seller | Boats come in, catch sold on the quay |
| Airfield, airport | Controller | Ground crew, porters, ticket clerk, customs (TW16) | Steps rolled to the plane |
| Petrol station, garage, car yard, repair yard, scrapyard | Owner | Pump attendant, mechanic, salesman, crane man | Bonnet up, tyre changed |
| Factory, sawmill, cannery, textile mill, steelworks, chemical works, refineries | Foreman | Machine hands, stokers, packers, lorry loaders | Siren and change of shift at the gate |
| Power plant, gasworks, waterworks, heating plant, substation | Engineer on duty | Stokers, valve men, meter reader | Coal in, gauges read |
| Waste works, street cleaning, cemetery, park | Head gardener or overseer | Dustmen, sweeper, gardener, grave digger | The round in the early morning |
| Theatre, opera, cinema, stadium, sports ground, pool, amusement park | Manager | Ticket seller, usher, projectionist, players, lifeguard, ride operator | Queue before the show, people stream out after it |
| Building sites | Master builder | Masons, carpenters, hod carriers (TW19) | Break on a beam |
| Refugee camp | Camp doctor or warden | Cook, teacher, water carriers | Queue at the kitchen |
| Places of the story: loading bay, laboratory under the hill, Switching Hall, power towers | As the story says | Harvester loaders, scientists with badges, switch operators | Guards who let nobody look |

A shop without goods stays shut, and in a hungry, dark or frightened town fewer people come to work.

## Jobs

| Job | Row |
|---|---|
| The staff of a base: who, where, when | `B26` |
| Work that shows what really happens | `B27` |
| Alarm, shelter and the guards | `B28` |
| Staff in the buildings of towns | `TW24` |
| Pictures of military staff, three sides | `GV53` |
| Open gates, windows and work places | `GV54` |
| Clothes and tools for the trades of a town | `GV55` |
| What they say | `VO09` |

People of 2050 follow when the First War can be played.
