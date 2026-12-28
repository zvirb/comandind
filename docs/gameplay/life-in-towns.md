# Life in towns

> "working out logic of how towns should be layed out and what people, cars and other things need to be in a town as ratios. Do we have possible weddings at churches sometimes? Can we have a fire brigade that will send out trucks to put out fires (but stay away from fighting). Do people run and hide around corners in towns? Do they cheer if the town is saved from invaders? Do we have civilians doing chores like mowing the lawn on sunny days? Can we have drunks at night stumbling around and being a neuscence. Can we have car accidents?" (Markus, 27 Dec 2026)

| What | Row |
|---|---|
| Layout rules and ratios | `TW01` |
| People with a day of their own, chores by weather | `TW02` |
| Running for cover, hiding around corners, cheering | `TW03` |
| Fire brigade | `TW04` |
| Cars, buses, carts and accidents | `TW05` |
| Weddings, drunks and other small events | `TW06` |
| Many more events: every day, feast days, troubles, the war | `TW08`, `TW09`, `TW10` |
| Liaison, propaganda and advertising | `TW11`, `AI17`, `AU15` |
| Pets, stray animals and village chickens | `TW12` |
| Standard civilian archetypes and visual/vocal variations | `TW13`, `GV30`, `VO07` |
| Pictures and animations | `TW07`, `GV21`, `GV22`, `GV23`, `GV30` |
| Ambulances, police, civil flights and people at work ([page](civil-services-and-flights.md)) | `TW14` to `TW17` |
| The civilian side, which builds and gives orders ([page](civilian-side.md)) | `TW18` to `TW22` |
| Playing as the civilians: people, work, gathering, technology tree ([page](play-as-civilians.md)) | `TW33` to `TW44`, `GM39`, `GM40` |
| Sounds | `AU14` |

The buildings themselves are in [civilian-buildings.md](civilian-buildings.md), and the 24 civilian archetypes, per-resident variations, and 57 campaign characters are in [characters-and-civilians.md](characters-and-civilians.md).

## Real 1950s places behind the numbers

All base ratios for `TW01` come from four real post-war benchmarks spanning our three climates plus urban European retail and motorization records, encoded in [`public/assets/data/town-rules.json`](../../public/assets/data/town-rules.json) and checked by [`src/mapgen/townRules.js`](../../src/mapgen/townRules.js).

| Benchmark | Real place (year) | Key figures used | Source |
|---|---|---|---|
| Desert coast port (`Marsa Zarqa` model) | Coastal & canal Egypt (1947) | Suez 108,250; Damietta 124,104; Frontiers & Red Sea ports 216,872; ~5.0–5.2 persons per household (courtyard homes); ~2.6–3.0 private cars per 1,000 nationwide (~8–15 per 1,000 in port towns), with donkeys, handcarts and buses carrying daily trade | Kingdom of Egypt, *Population Census of Egypt, 1947* (Dept. of Statistics and Census, Cairo); UN *Statistical Yearbook 1952/1953* |
| Alpine pass village | Andermatt, Canton Uri, 1,447 m (1950) | 1,231 inhabitants along Gotthardstrasse and the Furka-Oberalp station; ~4.4–4.8 persons per household, 1 parish church, 1 village hall (*Talamt*), 1 primary school, volunteer hand/trailer fire pump (*Feuerwehrspritze*) | Swiss Federal Statistical Office (BFS), *Eidgenössische Volkszählung 1950*; *Historical Dictionary of Switzerland (HLS/DSS, "Andermatt")* |
| Small European town & shops | Altdorf, Canton Uri (1950) & Great Britain retail census (1950) | 6,576 inhabitants in 701 buildings, 1,471 apartments and 1,498 households (**4.39 persons per household**, **2.14 households per building**); **551,214 shops** for 48.85M people (**11.3 shops per 1,000 inhabitants**, ~1 shop per 20 households) | BFS *1950 Census*; *HLS/DSS ("Altdorf (UR)")*; UK Board of Trade, *Census of Distribution and Other Services, 1950* (Hansard, HL Deb 12 Feb 1957 vol 201 col 668) |
| European city centre & cars | Bern (1950) & Western Europe motorization (1950) | 146,499 inhabitants in Bern; urban household size ~3.1–3.4 with 8–12 flats per multi-storey block (**~28–36 residents per building**); **147,000 private cars** in Switzerland (**31.2 cars per 1,000 inhabitants**; UK ~46, France ~36, West Germany ~11). First European parking meters installed in Basel (1952) | BFS *1950 Census* ("Bern"); Swiss National Museum (*"Black Maria – the world's first parking meter"*, 2023); UN *Statistical Yearbook* |

## Rules of place and street layout

| Zone | What belongs there | Placement rules |
|---|---|---|
| Square | Town or village hall, main church/mosque, well/street tap/fountain, market stalls, corner café, monument | Hall within `3` tiles and main faith building (plus village/small-town water tap) within `4` tiles of the square |
| Main street | Shops (baker, grocer, chemist), inn/hotel, bank, post office, fire station, police station, cinema | Fire station sits on or within `2` tiles of a `3`-tile main road (`CV09`/`CV18`) so engines always reach every street |
| Residential | Homes, primary school, clinic (pale-blue lamp emblem, never a red cross or crescent), hospital, park, gardens | School within `6` tiles of homes; homes make up at least half of buildings in villages, small towns and big towns (`CV09`) |
| Edge | Farms, livestock barns, windmill, water tower, cemetery, sports ground, airfield, camp site, warehouse | Cemetery at least `6` tiles from water supply; airfield at least `12` tiles from the square |
| Downwind | Coal plant, gasworks, waste plant, factory, steelworks, chemical works, scrapyard, fuel/repair depot, rail yard | Within `6` tiles of railway or town edge, downwind of prevailing wind, at least `8` tiles from homes and square and `10` tiles from schools and hospitals |
| Waterfront (`coastal: true`) | Quay/pier, boat shed/net loft, customs house, ferry or industrial port, lighthouse | Minimum `1` / `2` / `3` / `4` waterfront buildings by size (`village` to `major-city`) |

- **How streets grow:** Villages and small towns grow along one main road or crossroads around a central square (`organic-radial`). Big towns and major cities keep an older core square and add a `planned-grid` extension toward the railway or harbour (`hybrid-core-and-grid`).
- **Street widths:** Main roads are at least **`3` tiles wide** (fits 3-tile builder rigs and two-way lorries). Side streets are at least **`2` tiles wide** (fits tanks and fire engines). Footpaths and shaded souk alleys are **`1` tile wide** (people on foot only; never the sole access to a block).
- **Old quarters (planned, `TW23`):** in desert towns, blocks of 6 to 20 houses share walls along crooked lanes of 1 tile, some of them covered, and may climb a hill. A street of 2 or 3 tiles runs around each block of lanes, so vehicles never need a lane.
- **Parking, gardens and street furniture:** Kerbside bays (`1` tile long) carry `55%` of parked cars in towns and cities (at most `4` parked cars on a square edge); city car parks carry `45%`. Rear gardens sit behind `80%` of village homes, `65%` in small towns, `40%` in big towns and `15%` in major cities. Street lamps stand every `4` tiles along main roads and `6` tiles along side streets, avenue trees every `3` tiles, and benches at roughly one per `6` square tiles.
- **Facing (planned, `M58`):** every door looks at the street or square its plot belongs to, and at most half of a town looks the same way. Fenced plots, parks and estates: [parks and plots](parks-and-plots.md).
- **Unique large landmarks:** No town or city repeats the same large landmark (`town-hall`, `cathedral`, `grand-mosque`, `hospital`, `university`, `stadium`, `opera`, `parliament`, `zoo`, `amusement-park`, `airport`, `main-station`).

## Three example town plans

All three plans below pass `checkTown(plan, townRules)` with zero missing buildings, excess civic buildings, narrow streets or placement violations.

![1950s desert coast small town plan (Marsa Zarqa model)](town-plan-desert-port.png)

*Plan A — Desert coast small town (16 buildings, 8 homes = 50%):* seaward quay with boat shed and customs house, 3-tile main road into an arcaded square (town hall, Friday mosque, street tap), shaded 1-tile souk alley, school beside the northern homes, and a dashed downwind reserve (`NW → SE`) kept at least 8 tiles from homes for a future fuel/repair yard.

![1950s Alpine pass village plan (Andermatt model)](town-plan-alpine-village.png)

*Plan B — Alpine pass village (11 buildings, 6 homes = 54.5%):* linear 3-tile mountain pass road crossing a stream bridge to a compact square (village hall, parish church, covered well), pass inn on the main road, livestock barn at the meadow edge, and a narrow-gauge rail siding with a downwind coal/timber reserve (`SW → NE`).

![1950s European big town plan (Altdorf model)](town-plan-big-town.png)

*Plan C — European big town (30 buildings, 15 homes = 50%):* old market square transitioning into a planned grid of 3-tile main avenue and 2-tile side streets, fire station (2 engines) on the avenue, school and clinic (pale-blue lamp emblem) near homes and town park, kerb parking bays, and railway station with factory and gasworks grouped downwind along the eastern rail edge (`W → E`, ≥10 tiles from homes, school and clinic).

## Ratios by town size, climate, era and condition

### Four town sizes (1950s temperate baseline)

Building counts match `CV09` and `CV18`; category shares sum to exactly `100%` for every size.

| | Village | Small town | Big town | Major city |
|---|---|---|---|---|
| Buildings (min / typical / max) | 8 / 10 / 11 | 12 / 14 / 16 | 20 / 28 / 35 | 60 / 75 / 90 |
| Street growth | Organic radial | Organic radial | Hybrid core + grid | Hybrid core + grid |
| Homes | 65% | 55% | 50% | 45% |
| Shops and inns | 10% | 15% | 20% | 22% |
| Work, farms and stores | 15% | 15% | 14% | 16% |
| Public and faith | 10% | 15% | 12% | 10% |
| Days out | 0% | 0% | 4% | 7% |
| Churches, mosques and temples (min–max) | 1–1 | 1–1 | 1–2 | 2–4 |
| Schools (min–max) | 0–1 | 1–1 | 1–2 | 2–4 |
| Fire brigade | Hand pump | Hand pump | 1 station, 2 engines | 2 stations, 4 engines |
| Residents in the story, per home | 5 | 5 | 12 | 30 |
| People outside at noon (cap to draw) | 10 (14) | 20 (24) | 40 (45) | 90 (95) |
| People outside at midnight | 0–1 | 1–2 | 3–5 | 8–12 |
| Cars per 10 homes (`1950s`) | 1 | 2 | 4 | 6 |
| Share of cars driving at noon | 20% | 25% | 30% | 35% |
| Bicycles / carts & tractors / buses (`1950s`) | 2 / 2 / 0 | 3 / 2 / 1 | 4 / 2 / 1 | 5 / 3 / 3 |
| Drawn vehicle cap (per town) | 5 | 8 | 16 | 30 |
| Dogs & cats / pigeons / hens / goats & donkeys | 3 / 1 / 4 / 2 | 4 / 2 / 2 / 1 | 6 / 5 / 1 / 0 | 9 / 10 / 0 / 0 |
| Drawn animal cap (per town) | 10 | 10 | 14 | 22 |

### Climate and coastal adjustments

| Climate | Household size | Cars | Bicycles | Carts & pack animals | Midday outside | Evening outside | Gardens | Local animals |
|---|---|---|---|---|---|---|---|---|
| Temperate | 100% | 100% | 100% | 100% | 100% | 100% | 100% | Hens on village edge, dogs in yards, pigeons on civic roofs |
| Desert | 115% | 60% | 75% | 150% | 65% | 130% | 45% | Harbour/alley cats, goats and donkeys on lanes, coastal gulls |
| Winter | 95% | 75% | 40% | 110% | 85% | 60% | 55% | Barn cattle and sheep indoors in snow, mountain dogs, fewer birds |

Coastal towns (`coastal: true`) reserve at least `1` / `2` / `3` / `4` waterfront buildings (`village` to `major-city`) inside `workFarmsAndStores` and add `+3` gulls and harbour cats before weather and condition scaling.

### Era comparison (`1950s` vs `2050`)

| Era | Household size | Cars | Bicycles | Carts | Buses | Electric / autonomous | Dirty share of work |
|---|---|---|---|---|---|---|---|
| `1950` | 100% | 100% | 100% | 100% | 100% | 0% | 50% |
| `2050` | 85% | 220% | 125% | 25% | 160% | 80% | 30% |

### Outdoor activity by hour and weather

| Hour phase | Midnight | Dawn | Morning | Noon | Afternoon | Evening | Night |
|---|---|---|---|---|---|---|---|
| Share of noon target outside | 10% | 35% | 85% | 100% | 90% | 75% | 25% |

| Weather | Sunny | Cloudy | Rain | Snow | Heatwave | Storm |
|---|---|---|---|---|---|---|
| Outdoor multiplier | 100% | 90% | 35% | 45% | 55% | 10% |

### When a town is hungry, dark, shot at or abandoned

| Condition | People outside | Driving vehicles | Parked cars | Open shops | Animals outside | Extra night drop | Special behaviour |
|---|---|---|---|---|---|---|---|
| Normal (fed and lit) | 100% | 100% | 100% | 100% | 100% | 0% | Full daily chores and street lamps lit |
| Hungry | 75% | 60% | 95% | 45% | 60% | 0% | Queues form at bakery and town hall; fewer deliveries |
| Dark | 80% | 70% | 100% | 55% | 90% | 60% | Street lamps off; steep outdoor drop after dusk |
| Shot at | 5% | 0% | 90% | 0% | 15% | 100% | Civilians shelter indoors/behind corners (`TW03`); fire brigade holds back from combat (`TW04`) |
| Abandoned | 0% | 0% | 25% | 0% | 35% | 100% | Zero residents, lamps off, only left-behind cars and strays |

## Story scale, frame-rate budget and town checker

A 12-building town represents **hundreds of residents in the story**, never 500 drawn sprites on screen. `computeTownTargets(options, rules)` keeps both numbers separate and clamps drawn counts to per-town caps **and** global 60 FPS caps (`120` people, `48` vehicles, `40` animals on screen at `High` quality; scaled to `75%` at `Medium` and `50%` at `Low`). `checkTown(town, rules)` verifies total counts, homes share, civic min/max (catching a town with no homes or a village/town with four churches), duplicate landmarks, street widths, proximity rules and downwind placement.


## Rules that hold for all of it

- The match seed and step decide everything, so all players and replays see the same.
- Nothing in a town blocks an army, and nobody loses a vehicle to bad luck.
- Town life stops when shots fall, and comes back when it is quiet.
- No blood. The fallen are carried away.
- Harming a town costs trust, and helping it earns trust (`GM05`).

## Many more events

> "Think of many more events that might occur in a town and add those to the plan" (Markus, 27 Dec 2026)

One event at a time per town. Sizes: V village, T town, C city.

### Every day (`TW08`)

| Event | When and where | What you see |
|---|---|---|
| Market day | Morning, square, all | Stalls go up, people haggle, a dog steals a sausage |
| School break | Late morning, V T C | Children pour out, play, and run back at the bell |
| Football in the street | Afternoon, dry, all | Two crates as a goal; the game stops for every truck |
| A ball through a window | During that game | Glass, shouting, children vanish |
| Cat in a tree | Any quiet time | The fire brigade comes with its ladder |
| Moving house | Morning, T C | A sofa stuck in a door, a full cart |
| Lost dog | Any | An owner walks round calling, and finds it |
| Escaped chickens or pigs | V, near a farm | Half the village runs after them |
| Sheep on the main street | Morning and evening, V | A herder leads the flock through, cars wait |
| Bread van is late | Early morning | A queue, then a rush |
| Men playing chess or dominoes | Warm days, café | Watchers who know better |
| Fishermen come home | Evening, by the sea | Baskets of fish, cats and gulls |
| Open-air cinema | Warm nights, T C | A white wall flickers, rows of chairs |
| Dance evening | Evening, inn or hall | Light and music from open doors |
| Two neighbours quarrel | Any | Shouting over a fence, a third one laughs |
| Courting couple | Evening, bench | They jump apart when a patrol comes |
| Roof repair | Dry days | Ladder, tiles handed up a chain of people |
| New baby | Any | Neighbours bring food to one door |
| Photographer on the square | Sunny days, T C | A family stands stiffly for a long time |
| Police chase a pickpocket | Day, C | A short run round two corners |
| Power cut | When the town goes dark | Candles in windows, people on doorsteps |
| Sudden shower | When rain starts | Everybody runs, washing is pulled in |
| Heat wave | Hot days | Children in the fountain, dogs in the shade |
| Snowball fight | Snow | Two sides, one hits a soldier |

### Feast days (`TW08`)

| Event | What you see |
|---|---|
| Harvest feast | Carts with wreaths, long tables, a dance |
| Lantern night at the end of a fast | Lamps on strings, sweets, late visitors |
| Winter feast | A lit tree or candles, carol singers, presents |
| Spring feast | Eggs, green branches, a procession with drums |
| Travelling circus | A tent goes up, one elephant or camel walks through town |
| Fair | Carousel, shooting stall, big wheel in a city |
| Town anniversary | Mayor's speech that nobody hears, brass band |
| Bicycle or donkey race | Once round the square, one of them goes the wrong way |
| Kite day | Kites over a windy field |
| Wedding of two faiths | Two kinds of music at once |
| Funeral | A slow walk; traffic and patrols wait |
| Election day | A queue at the town hall, posters of two candidates |

### Troubles that a player can help with (`TW09`)

| Trouble | What helps | What it earns |
|---|---|---|
| Sickness in town | A doctor, or a truck of medicine | Trust, and beds for soldiers |
| Burst water main | An engineer | Trust; the road is free again |
| Dry well | A truck of water | Trust |
| Bridge or road blocked by a landslide or tree | An engineer or a builder | Trust, and a short cut for you |
| Lost child | Soldiers searching near the marked wood | Trust and cheering |
| Unexploded shell in a garden | An engineer | Trust; if nobody comes the town fences it off |
| Bus stuck in mud or snow | A tank or recovery vehicle | Trust |
| Flooded street | A boat, or sandbags by soldiers | Trust |
| Robbers on the road | A patrol | Trust, and what they had stolen |
| Wolves or a stray crystal creature | Soldiers with guns | Trust and food |
| Bakery out of flour | A food truck | Trust |
| A birth on the way | Any vehicle that drives her to the hospital | Trust, and the child is named after your side |
| Mine accident | An engineer and a doctor | Trust, and miners who help repair |
| Crystals growing in a garden | A crystal harvester | Trust, and the crystal |

### The war comes to town (`TW10`)

| Event | Cause in the match |
|---|---|
| Families arrive with handcarts | A town nearby was lost or shelled |
| Air raid warning, everybody to the cellars | Bombers of any side come near |
| Windows painted dark | Bombers came at night before |
| Queue for bread | The town is short of food |
| Black market in a back street | Short of food for longer |
| Protest with signs at the town hall | A side shelled houses, or switched off the light |
| Strike at a works | Bills too high, or no food |
| Soldiers' farewell at the station | Volunteers leave (`GM11`) |
| Homecoming | Volunteers come back alive |
| News boy shouts the headline | A big battle, a lost base or a new weapon |
| Children play soldiers | An army has camped there for a while |
| Soldiers help with the harvest | Resting troops in a friendly village |
| Football, soldiers against the town | A long quiet spell |
| A soldier falls in love | Long stay; a wedding may follow |
| Rebuilding | Quiet after damage; scaffolds, a chain of buckets |
| Memorial | One year of match time after a street was lost |
| White flags in windows | An army stronger than the guards draws near |
| Barricade across the street | Enemies come and the town trusts the defender |
| Truce for a feast day | Rare: both sides near the town rest for two minutes, if both players agree |
| Spy unmasked | A cell or a hidden enemy was found |

## Liaison, propaganda and advertising

> "can you add buildings and soldiers who do civilian liason, or civilian propoganda, or civilian advertising" (Markus, 27 Dec 2026)

Each side does one of the three, as its story suggests. All three soldiers are unarmed, and both the soldier and the building come in tier 1.

| | UN: liaison | Front: propaganda | Geneva: advertising |
|---|---|---|---|
| Soldier | Liaison Officer (`GA-V23`) | Street Speaker (`GB-V23`) | Sales Representative (`GC-V24`) |
| Building | Civil Affairs Office (`GA-W25`) | Hidden Print Shop (`GB-W24`) | Exhibition Pavilion (`GC-W23`) |
| Says | "What do you need?" | "Whose land is this?" | "Free power for all" |
| Works | Slowly | Fast | Fast while the lights are on |
| Lasts | Long | Wears off | Falls twice as fast when they go out |
| Extra | Shows what a town lacks | Weakens a rival, helps hidden cells | Longer free period before the bill |

Deeds beat words: talking alone never lifts trust above half.

```mermaid
flowchart LR
  A[Soldier talks in a town] --> B{Do the deeds fit?}
  B -->|fed, lit, guarded| C[Trust grows past half]
  B -->|only words| D[Trust stops at half]
  B -->|side shelled the town| E[Pelted with vegetables, words are lost]
```

## Animals in towns

> "do we have pets, do we have chickens?" (Markus, 27 Dec 2026)

Hens already live on farms from the second level on ([farms-and-herds.md](farms-and-herds.md)). `TW12` adds dogs, cats, pigeons and cage birds to towns, and chickens, ducks, goats and donkeys to village streets.
