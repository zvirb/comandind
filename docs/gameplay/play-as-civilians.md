# Playing as the civilians

You lead people, not an army. You found a town, give people a reason to come and to stay, and make a city out of a few tents.

**Markus, 29 Dec 2026:** "Build roads, train stations and let them have their own mines" and, first, "add a gameplay version to the queue where you can play as the civilian player and construct cities and towns. Make sure we have all buildings available and a proper technology tree and think through how a town and city really work and how people are generated and how a civilian population might also collect resources"

This builds on the [civilian side](civilian-side.md) that the computer runs (`TW18` to `TW22`, `TW31`). It is a plan: nothing here is in the game yet. All numbers are first guesses, to be tuned in play. The technology tree and building list as data: [play-as-civilians.json](play-as-civilians.json). The numbers were tried in a small model: [town-model.mjs](town-model.mjs).

## Two ways to play it

| | **Build a town** (`GM39`) | **In the mayor's chair** (`GM18`) |
|---|---|---|
| Who else is there | Nobody, or other mayors run by the computer or by friends | Two to eight armies at war around you |
| What presses you | Winter, drought, fire, fever, a flooded mine | All that, and the front |
| Start | Five carts of refugees, a village, or a town in ruins | The towns of the map, or a new one |
| End | Open end, a set time, or a goal (`GM40`) | When the war ends: how many people live, with three medals |

In both you have no army and can't attack. The town is lost when the last person has gone. Armies still win and lose by their own rules.

## How a town works

```mermaid
flowchart LR
  L["A living:<br>farms, port, mine,<br>factory, market"] -->|sells outside| M[Money]
  L -->|jobs| P[People]
  P -->|spend at home| S["Shops, school,<br>doctor: more jobs"]
  S -->|jobs| P
  M -->|pays for| B[Buildings]
  B -->|roof, water, light| P
  P -->|hands| L
  P -->|crowding, dirt, smoke| T[Trouble]
  T -->|sends away| P
```

Seven rules, each taken from real towns:

1. **Every town needs a living.** Some work sells outside the town and brings money in. The rest, such as shops, schools and doctors, serves the people who are already there and grows with them [1]. A town of only homes dies.
2. **A business needs enough customers.** A baker lives on few, a theatre needs many, and people walk further for the rarer thing [2]. So shops open by themselves when enough people live near, and close when they leave.
3. **Things must be within a walk.** Homes, school and shops belong together: a child should walk about 400 m to school, and at least a tenth of the ground should stay open [3]. In the game each service has a reach along the streets, not a circle.
4. **Water comes before size.** Wells carry a village. More people need pressure, drains and a dust cart, or fever comes.
5. **Homes and work must come together.** Stevenage, a new town of 1946 for 60,000 people, planned industry and commerce to grow with the population, on ground of its own beside the homes, so that it wouldn't be only a place to sleep [4].
6. **Dirty work goes downwind.** Smoke, noise and lorries make the homes beside them empty (`TW01`, `EC11`).
7. **A town that shrinks costs as much as before.** Streets and pipes stay. That is how a town falls into a hole, and why the game warns early.

## Where people come from

Nobody is trained in a barracks. Every person belongs to a household with a home, and there are five ways into a town and three out of it (`TW33`).

```mermaid
flowchart TD
  A["Arrivals: free home<br>+ free job + good mood"] --> T((People))
  B["Births: fed, housed,<br>quiet town"] --> C[Small child, 1 day] --> D[Pupil, 1 day] --> T
  R[Refugees from<br>a lost town] --> T
  H[Soldiers who<br>come home] --> T
  K[People who<br>come back] --> T
  T --> O[Old age] --> X[Die, are mourned]
  T --> E["Leave: no work,<br>no food, danger"]
  T --> V[Volunteers for an army]
```

- **One day in the game, 24 minutes, counts as about eight years for people.** Real rates of 1950 then fit: 24.1 births and 9.6 deaths a year for each 1,000 people in the United States [5]. In the game that is about 19 births and 8 deaths a day in a town of 100.
- **A newborn starts work after two days** (48 minutes): one as a small child, one as a pupil. Six days of working age follow, then old age.
- **Arrivals are what makes a town grow fast.** A household of three to five comes when three things are there at once: an empty home, a free job and a mood above the middle. The road decides how many can come: a cart track 4 people a minute, a gravel road 6, buses 8, a railway 16, a great station 24.
- **They are seen.** Carts, a bus, a train platform: people step out with suitcases, ask at the town hall and walk to their new home.
- **People can be lost, not made again.** Shells, fever and cold cost lives. Homes alone don't bring them back.
- Homes hold 5 people, flats 12, high blocks 30, as in the town rules (`TW01`).

### What the model says

The same start with 20 people each time, with one thing left out.

| | After 30 min | 1 hour | 2 hours | What happens |
|---|---|---|---|---|
| All in balance | 86 | 215 | 762 | Village after 8 minutes, small town 19, big town 42, city 89 |
| No doctor, no school | 61 | 109 | 326 | Grows slowly, many die, never becomes a city |
| No fields | 90 | 73 | 61 | Shoots up, then hunger sends 322 people away |
| Homes, but no work | 27 | 35 | 39 | Hardly anybody stays |
| Cart tracks only, no better road or railway | 85 | 164 | 476 | Every step is reached, but a third fewer people come |
| Births only, nobody arrives | 20 | 23 | 31 | A town can't grow large from its own children in one match |

## Work

- About half the people work. Children, pupils and the old don't. Each building needs workers: a shop 2 or 3, a factory 10, a steelworks 20. With half of them it does half the work.
- **You don't order single persons.** You set what comes first: food, building, gathering, works, care. People take the nearest job that fits.
- **Three kinds of skill:** hands (everybody), trained (after school: shops, clinic, trains) and learned (after college: hospital, university, large works). A school you build now gives trained workers a day later.
- Too few jobs: young people leave first. Too few workers: buildings stand half empty, and the town asks for homes.

## How civilians collect resources

An army digs with a mobile mine and big trucks. A town does it with hands, carts and time: many small sources, close to home, none as rich as an army's (`TW35`).

| Resource | Who and how | From where | A minute, all places filled |
|---|---|---|---|
| **Food** | Farmers, gardeners, shepherds, fishermen, beekeepers, bakers | Fields, orchards, gardens, sea and river | Farm 4 to 11, garden 1, boats 3 |
| **Water** | Buckets from the well, later pipes | Ground, river, rain in cisterns | Not stored as goods: enough or not enough |
| **Timber** | Woodcutters fell, a cart brings the trunks, the sawmill cuts; a nursery plants again | Real trees on the map, near the hut | 6 |
| **Concrete** (stone, lime, bricks) | Quarrymen with picks, lime burners, brick makers; later the town's own mine | The edge of a strip mine, or clay by a river | Pit 6, own mine 20 to 45 |
| **Steel and copper** | Rag-and-bone cart and scrap yard; from small town on the town's own mine | Ruins and wrecks after a battle (`EC10`); a seam of the town's own | Scrap 2 to 4, own mine 20 to 45 |
| **Fuel** (firewood, coal, diesel) | Woodcutters, colliers, coal merchant, tanker | Forest, a coal gallery in a hillside, trade | By need |
| **Goods** | Smiths, weavers, dairy, cannery, factory | Made from the above | By workers |
| **Money** | Shops, works, market, travellers, fares, small taxes | People and other towns | About 1 coin for four workers who sell outside |

- **Bricks from rubble.** After the war Germany had about 500 million cubic metres of rubble; people broke it down to single bricks, cleaned them and built with them again [6]. A ruin gives back a quarter of its material, a chain of people passes the bricks, and it costs no money.
- **Timber and goods stay in the towns.** Armies don't use them, so the resource bar of an army doesn't change.
- **It begins with a small pit.** Up to four quarrymen at the rim of a strip mine. An army's mobile mine digs about fifteen times as much (90 a minute) and may dig in the same pit. From small town on the town opens [a mine of its own](#a-mine-of-its-own).
- **Nobody gathers Cherenkovite.** It makes people sick (`EC09`). A town can only rent out land beside it.
- **Forests can be used up.** Without a tree nursery the woodcutters walk further every time, and slopes without trees slide in rain.
- People carry everything on the real map: a cart can be stopped, robbed or guarded.

## Roads, railways and mines

### Roads

The town builds its roads itself, inside and across the map (`TW42`). Today nobody in the game can build one. You draw from the town to a mine, a wood, a harbour, another town or the edge of the map; a crew from the road builders' yard walks along and lays it, tile by tile.

| Road | From | Costs | Vehicles | People who can arrive a minute |
|---|---|---|---|---|
| Cart track | Camp | Nothing: feet and carts wear it in | A little faster than open ground | 4 |
| Gravel road | Village | Stone | As fast as the roads of today | 6 |
| Asphalt road | Small town | Stone and fuel | A third faster | 8, with buses |

- **Only a road that leads somewhere counts.** People and goods come from the edge of the map or from another town. A cut road stops them until it is mended.
- Bridges, crossings and underpasses follow the rules all lines have (`EC72`, `BR04`). A road never closes a way.
- Heavy traffic wears a road down. Two men with a barrow keep a gravel road, a steam roller an asphalt one. Without them it falls back one kind and never vanishes.
- **Everybody may use it,** in a war also armies. That makes a road worth something, and a danger.

### Railways and stations

A town builds stations, lays track and runs trains, with the same track, trains and rules as the armies (`TW43`, on `EC70`).

| Step | What you can build | What it is for |
|---|---|---|
| Small town | A wayside halt, where a line already passes and its owner agrees | A few travellers, milk churns, the post |
| Big town | Railway station, goods platform, signal box and siding, engine shed, own track | 16 people a minute, travellers with money, goods to other towns, ore from the mine |
| City | Great station with several platforms | 24 people a minute, two lines that meet |

- **A station alone brings nobody.** Its line must reach another town or the edge of the map, where the rest of the country lies.
- Two kinds of train: passenger trains by timetable, goods trains when something waits. Fares and freight pay for them, coal or diesel is burnt.
- People really get on and off: arrivals with suitcases, workers to the mine, visitors on a feast day.
- In a war a side can ask to use your line. You can say yes, ask for a price, or say no. A torn track is mended by your own crew.

### A mine of its own

```mermaid
flowchart LR
  A["Town pit<br>village, 4 people<br>6 a minute"] --> B["Town mine<br>small town, 12 people<br>20 a minute"] --> C["Winding tower<br>big town, 24 people<br>45 a minute"]
  B -->|stone| L[Lime kiln: concrete]
  B -->|ore| S[Sold as ore,<br>by road or rail]
  C -->|ore| F[Foundry:<br>steel and copper]
  H["Coal gallery in a hillside<br>small town, 8 people"] --> P[Warm homes,<br>light, trains]
```

- **It belongs to the town** and lies on a patch of seam of its own, as an army's mine does (`EC19`). Iron, copper or stone, whatever lies there. Nobody else can dig on that patch.
- **It never runs dry,** like every mine in the game. More comes from going deeper, not from moving on.
- **An army still digs more:** 90 a minute with its first shovel. A city may have two mines and then comes to about the same.
- **Ore has to be melted.** A small town sells it as ore. A big town with a foundry makes steel and copper at home and keeps the gain.
- **Coal is only for the town:** heating, the power plant, the engines. It is no new resource of the armies.
- Miners need homes near by and a wash house. Dust settles on the washing downwind, water rises when the pumps stand still, and a gallery that cracks gives a warning before it falls. People who are trapped can be dug out.
- **In a war** the map gives each town that a person plays a patch beside the pits of the armies, never one of theirs. An army can buy the ore or guard the mine. If it drives the miners out, every town on the map hears of it.
- Towns led by the computer do the same, at their calmer pace (`AI55`, `TW31`).

In the model a mine of its own leaves a city with nearly twice the building material after two and a half hours (13,600 instead of 7,300), and hardly changes the number of people. Roads do the opposite: with cart tracks only, 476 people after two hours instead of 762.

## Building the town

- **You draw streets, people build along them.** Draw a street and mark its sides as homes, shops, workshops or free. Households and shopkeepers then build what fits, in the look of the region, when they have money and materials. That is how real streets fill (`TW39`).
- **You place what a town decides together:** wells, town hall, school, clinic, power plant, station, park, works.
- Any single house can also be placed by hand, and any plot can be protected from change.
- Homes improve by themselves: tent, house, row house, flats, high block, when the plan is known and the ground there is in demand. You can forbid that for a street.
- One building crew at first, five in a city. The fast pace belongs to a person who plays: towns led by the computer keep the calm pace of `TW31`.

## Five steps

| Step | Buildings | People | What you get |
|---|---|---|---|
| **Camp** | from the start | 20 | Tents, a well, first gardens |
| **Village** | 8 | 24 | A hall that keeps 1 plan in work |
| **Small town** | 12 | 45 | Two crews, police and a fire engine |
| **Big town** | 20 | 100 | Three crews, trained people, trade with the whole country |
| **City** | 60 | 300 | Five crews, great landmarks |

A step needs the buildings, the people, and **four of the seven to nine plans** of the step you are in. So no two towns learn the same first. A town never falls back a step in what it knows, only in people.

## Technology tree

38 plans in seven branches and five steps. The seven of the camp are known from the start. The others are worked out at the hall, one at a time, with learning points: one a minute from the hall, a quarter more from every school, clinic or library that has its people. The arrows are real needs: no hospital without water, light and trained nurses (`TW38`).

```mermaid
flowchart LR
  W[Workshops] --> E[Electric light] --> F[Factories] --> G[Offices, heavy works]
  V[Hall, school room] --> S[School, town hall] --> F
  C[Cisterns] --> PW[Piped water] --> D[Drains, dust carts] --> HB[High blocks]
  PW --> FL[Flats] --> HB
  E --> FL
  R[Gravel roads] --> BU[Buses, quay] --> RW[Railway, port] --> GS[Great station, airport]
  W --> MI[Own mine] --> DM[Deep mine, foundry]
  R --> MI
  E --> DM
  S --> DM
  S --> H[Hospital] --> CC[City care]
  PW --> H
  E --> H
  S --> CO[College] --> CC
  CO --> G
  RW --> G
```

**269 buildings, all in one place in the tree.** 218 are drawn already, 21 wait on rows that were in the queue before, and 30 were missing everywhere and are new (`CV38`, `CV39`, `CV40`). A row in brackets means: not drawn yet. Each region shows its own homes, shops and faiths, so a player sees about a third of the list in one match.

### Homes

| Step | Plan | Needs first | Buildings |
|---|---|---|---|
| Camp | **Tents and a kitchen.** People need a roof the same night. | - | family tent, camp kitchen, camp water tank, goat tent, palm hut |
| Village | **Solid homes.** Wood, stone or mud brick from close by, as everywhere before railways. | builder's yard | desert house, terrace house, courtyard house, mudbrick house, farmhouse, chalet, duplex, stilt house (`CV17`) |
| Small town | **Rows and gardens.** Shared walls save material and heat, gardens feed the kitchen. | solid homes, gravel roads and an inn | row house, suburban house, villa, palm villa, allotments (`CV35`), carved window house, wind tower house, brick tower house, bazaar house (`CV31`) |
| Big town | **Flats.** Upper floors need water under pressure and light on the stairs. | rows and gardens, piped water, electric light | flats, city block, balcony flats, workers dormitory, university dormitory, old people's home (`CV39`) |
| City | **High blocks.** Steel frames and lifts. | flats, drains and dust carts, factories | apartment tower, courtyard block, tenement, grand residence, student hostel |

### Food and land

| Step | Plan | Needs first | Buildings |
|---|---|---|---|
| Camp | **Gathering.** A camp lives from what lies around it. | - | woodcutters hut (`CV38`), store shed, fishing boats, town garden (`CV38`) |
| Village | **Fields, mill and oven.** Bread is grain, then flour, then an oven. | gathering | town farm (`EC14`), village barn, grain silo, windmill, bakery, village oven, threshing floor, walled farm, pigeon tower, boat shed, net loft |
| Small town | **Orchards, milk and meat.** Milk, meat and fish keep only when cold. | fields, mill and oven, electric light | orchard (`CV38`), greenhouse (`CV35`), dairy, cold store, slaughterhouse (`CV38`), tree nursery (`CV38`), smokehouse (`CV38`) |
| Big town | **Food works.** Tins and bottles let a town sell its harvest far away. | orchards, milk and meat, workshops and a market, piped water | cannery, bottling plant, brewery (`CV38`), covered market hall |
| City | **The city's larder.** A city eats far more than its own fields give. | food works, railway, port and airfield | cold storage hall, freight warehouse, grand bazaar |

### Water, light and waste

| Step | Plan | Needs first | Buildings |
|---|---|---|---|
| Camp | **Wells.** No water, no town. | - | street tap, covered well, shaduf well |
| Village | **Cisterns and oil lamps.** Rain is kept for the dry weeks. | wells | cistern, ox waterwheel, pump house, public fountain house |
| Small town | **Electric light.** A small power plant changes every other branch. | cisterns and oil lamps, workshops and a market | town power plant, utility poles, town substation, street lamp (`TW25`) |
| Small town | **Piped water.** A tower gives pressure without a pump at night. | cisterns and oil lamps | small water works, water tower (`GT04`), culvert |
| Big town | **Drains and dust carts.** Dirty water beside wells brings fever; pipes and drains end it. | piped water, school and town hall | sewage works (`CV39`), waterworks, waste works, scrapyard, gasworks, cemetery wall |
| City | **City networks.** Long lines from large works. | drains and dust carts, electric light, factories | city power plant, water reservoir, pumping station, radio mast, telephone exchange (`CV39`) |

### Work and trade

| Step | Plan | Needs first | Buildings |
|---|---|---|---|
| Camp | **Builder's yard.** Somebody has to put it all up. | - | builders yard, building site |
| Village | **Workshops and a market.** The first people who don't grow their own food. | builder's yard | smithy, sawmill, town pit (`CV38`), market, village shop, village grocer, village butcher, coffee house, tea house, roadside tea stall, lime kiln (`CV38`) |
| Small town | **Main street.** Enough customers now pass one door in a day. | workshops and a market, gravel roads and an inn | grocer, baker, butcher, clothes shop, chemist, barber, toy shop, flower stall, news kiosk, pet shop, hardware shop, bookshop, laundromat, restaurant, city cafe, coal merchant, bank, post office, tiny post office, arcaded shops, bazaar stalls (`CV31`), covered market lane, coppersmith, dyers workshop, travel kiosk (`CV39`) |
| Small town | **A mine of its own.** A pit fed whole towns, and a road has to carry the ore out. | workshops and a market, gravel roads and an inn | town mine (`CV40`), coal gallery (`CV40`), ore bunker (`CV40`), miners' wash house (`CV40`) |
| Big town | **Deep mine and foundry.** Pumps and lifts need current. A foundry turns ore into steel and copper at home. | a mine of its own, electric light, school and town hall | winding tower (`CV40`), foundry (`CV40`) |
| Big town | **Factories.** Sells to the whole country and brings the money in. | main street, electric light, school and town hall | factory hall, textile mill, timber yard, brickworks (`CV38`), workshop row (`CV37`), industrial estate, nissen shed, loading storehouse, lorry warehouse, small shipyard (`CV17`), oil derrick |
| City | **Offices and heavy works.** Offices sit where all lines meet. | factories, railway, port and airfield, college and days out | office building, company tower, stock exchange, department store, shopping arcade, grand hotel, newspaper office, steelworks, oil refinery, gas refinery, chemical works |

### Health and safety

| Step | Plan | Needs first | Buildings |
|---|---|---|---|
| Camp | **First aid.** A nurse with a box. | - | first aid tent (`CV39`) |
| Village | **Doctor and night watch.** One doctor in walking distance. | first aid | doctors house, lookout tower, checkpoint booth, hand pump shed (`CV39`), bath house, hammam |
| Small town | **Clinic, fire engine, police.** Engines need streets, a clinic needs clean water. | doctor and night watch, gravel roads and an inn | small clinic, fire station, police station, police fort, public shelter (`CV39`), warning siren (`CV39`), coastguard station (`CV17`) |
| Big town | **Hospital.** Wards, an operating theatre and people trained for them. | clinic, fire engine, police, piped water, electric light, school and town hall | town hospital, courthouse, night chemist |
| City | **City care.** Teaches the doctors of the whole region. | hospital, college and days out | teaching hospital, isolation wing, police headquarters, fire headquarters |

### Learning and joy

| Step | Plan | Needs first | Buildings |
|---|---|---|---|
| Camp | **A place to meet.** People stay where they know each other. | - | school tent, roadside shrine |
| Village | **Hall, school room, faith.** The hall lets a village decide for itself. | a place to meet, solid homes | village hall, one room school, mosque, coptic church, village church, chapel, domed tomb, koran school, neighbourhood mosque, greek church, synagogue |
| Small town | **School and town hall.** Skilled work needs people who can read plans. | hall, school room, faith | town hall, school, kindergarten (`CV39`), library, cinema, desert cinema, park, playground (`CV35`), sports ground, bandstand, travelling fair |
| Big town | **College and days out.** Trains nurses, fitters and draughtsmen. | school and town hall, electric light | technical college (`CV39`), secondary school, museum, theatre, zoo, swimming pool, camp site, amusement park (`TW29`) |
| City | **University and capital.** A city that others look to. | college and days out, offices and heavy works | university lab, university lecture hall, university library, university laboratory, opera house, stadium, botanical garden, cathedral, grand mosque, parliament, ministry, embassy, national archive, statue square |

### Roads and transport

| Step | Plan | Needs first | Buildings |
|---|---|---|---|
| Camp | **Cart tracks.** Feet and carts make the first road. | - | cart track (`M30`) |
| Village | **Gravel roads and an inn.** Travellers bring the first money from outside. | cart tracks, builder's yard | gravel road (`M30`), road builders' yard (`CV40`), stone bridge, wooden jetty, inn, caravan inn, guest house, guides hut, trade depot, town gate |
| Small town | **Buses, lorries and a quay.** More people can reach the town in a day. | gravel roads and an inn | asphalt road (`M30`), wayside halt (`CV40`), bus station, petrol station, fuel kiosk, garage, repair yard, taxi rank, car yard, roadside inn, lorry garage, quay, fishing village (`CV17`), customs house, lighthouse, town weighbridge |
| Big town | **Railway, port and airfield.** Doubles what comes in and goes out, people as well as goods. | buses, lorries and a quay, workshops and a market | railway station, colonial station, goods platform, warehouse, signal box siding, engine shed (`CV40`), ferry port (`CV17`), civil airfield, gravel runway, concrete road bridge, steel truss bridge (`BR04`), lifting bridge (`BR04`), tram stop, tram depot (`CV39`), hotel, town fuel depot |
| City | **Great station, airport, port.** The doors to the world. | railway, port and airfield, factories | grand central station, metro entrance, airport, industrial port (`CV17`), car park, road flyover |

In 2050 the same tree has newer pictures (`CV19`, `CV20`, `CV28`) and three changed plans: charging instead of petrol, clean power instead of coal, a parcel hub instead of the department store.

## What a town is known for

At the step to small town you choose its living. It makes that work a quarter better and gives one landmark (`TW41`).

| Living | Needs on the map | Sells | Its danger |
|---|---|---|---|
| Farm town | Open green land | Food, tins, wool | Drought, crystal in the fields |
| Harbour town | Coast or river | Fish, ferries, freight | Storm flood, blockade |
| Mining town | A seam near by | Ore, stone, steel | Dust, water in the galleries, a day when nobody buys ore |
| Railway town | A line across the map | Freight, repairs | Cut lines |
| Factory town | Power and water | Goods, tools | Smoke, strikes |
| University town | Quiet, a big town near | Learning: plans a third faster | Young people move on |
| Holiday town | Beach, snow or hot spring | Beds and days out | Any war near by |

You can found a second town with a cart of settlers from big town on. Towns share plans, send each other what is spare, and lie at least 25 tiles apart.

## Why people are happy, or leave

| Need | Comes from | Without it |
|---|---|---|
| Food, water, a roof, warmth | Fields, wells, homes, fuel | They leave, the weak die |
| Work | Works, shops, services | The young leave |
| Health | Doctor, drains, clean air, no crowding | Fever spreads by the well |
| Safety | Watch, police, fire engine, no shots | Thefts, fires that spread |
| School, faith, parks, shops, a feast | Learning and joy | Slow growth, protests |

**The game always says why** (`UI65`): "12 people left: no work since this morning". One button on every number leads to the place where it is wrong. Trouble comes slowly and is shown before it hurts: a queue at the well, then fever, then empty houses.

## A town in a war

What the computer's towns can do, a player can do as well (`TW21`, `TW22`): shelter, leave by a chosen road, blackout, ration, ask, trade and refuse. New for a person:

- **What you make is worth something to armies.** Bread, beds, repairs and a railway station buy guards, steel and quiet.
- **You choose how close you stand to a side.** A friend protects you and makes you a target for the other. Staying neutral costs trade.
- **Volunteers are your own people** (`GM11`). Each one leaves a job empty, and may not come back.
- **You see what your people see.** Lookouts and travellers bring news.

## Goals

Free building has no end. For the rest (`GM40`): three medals for people, for how well they live and for what was saved. And six stories to play:

| Story | Start | Goal |
|---|---|---|
| Five carts | 20 refugees in a green valley | A small town before the first winter |
| Stones and bricks | A big town in ruins, no money | Roofs for 200, built from rubble |
| The dry town | Desert, three wells | A big town that never runs dry |
| Between two armies | A village on the front | Bring 100 people through two hours |
| When the mine closes | A mining town whose galleries are drowned | A new living before half have left |
| Smoke over the city | A city of 500 under smog | Clean air without losing jobs |

## What was decided for Markus, and can be changed

| Question | Chosen | Instead of |
|---|---|---|
| Is there a mode without war? | Yes, both ways | Only a seat in a war |
| How do people come? | Mostly by moving in, slowly by birth | Trained for a price like soldiers |
| Who builds homes and shops? | People do, along streets you draw | You place every house |
| New resources? | Timber and goods, only inside towns | Only the ten there are |
| Whose seams do the towns dig? | A patch of their own, never one of an army's | Sharing one seam with an army |
| When can a town lay track? | From big town on; a halt on somebody's line from small town | From the start |
| Can the civilians fight? | No, as decided for the civilian side | Their own militia |

## Queue rows

| Part | Rows |
|---|---|
| People, work, gathering, money, water and light, plans, streets, mood, livings | `TW33` to `TW41` |
| The mode, goals and stories; the seat in a war; live menu & match wiring | `GM39`, `GM40`, `GM18`, `GM45`, `GM46` |
| Building card and streets, figures and maps, technology tree, live HUD in `GameScene` | `UI64`, `UI65`, `UI66`, `UI87` |
| Full 269-building gameplay catalog, live airports/transit/boats and town services | `TW59`, `TW60`, `TW61` |
| Computer mayors that play by the same rules | `AI55` |
| Roads across the map; railways and stations; own mines; live tools & orientation | `TW42`, `TW43`, `TW44`, `TW48`, `TW49` |
| Missing buildings, people who gather | `CV38`, `CV39`, `CV40`, `GV104` |
| Sounds, balance | `AU40`, `QA29` |

The first playable version is `GM39` with what it needs. It doesn't wait for the war seat or for online play.

## Sources

1. [San José State University, T. Watkins: economic base](https://sjsu.edu/faculty/watkins/base.htm)
2. [Wikipedia: Central place theory](https://en.wikipedia.org/wiki/Central_place_theory) (Christaller, 1933)
3. [Wikipedia: Neighbourhood unit](https://en.wikipedia.org/wiki/Neighbourhood_unit) (Perry: a quarter of a mile to school, 5,000 to 9,000 people, 10% open space)
4. [Town and Country Planning Association: Stevenage](https://www.tcpa.org.uk/new-town/stevenage/) and [Wikipedia: Stevenage](https://en.wikipedia.org/wiki/Stevenage)
5. [Eco3min: US birth and death rate per year](https://eco3min.fr/en/us-birth-rate-vs-death-rate/); the birth rate also from the [Wisconsin Department of Health Services](https://www.dhs.wisconsin.gov/wish/fertility/birth-rate.htm)
6. [Wikipedia: Trümmerfrau](https://en.wikipedia.org/wiki/Tr%C3%BCmmerfrau)

Water, drains, skills and the order of the plans are general knowledge, not taken from a source read for this page.
