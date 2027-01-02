# DS29 Click a thing to get its own options

**Status: asked for by Markus on 28 December 2026.** The strip and the cards of buildings that make things are in the game (`UI02`). It adds to [menus during a match](in-play-menus.md) (`DS28`). Where the two differ, this page wins. Rows: `UI02`, `UI03`, `UI41`, `UI42`, `B14`, and for section 7 `EC55`, `UI49`, `UI50`. Keys: `docs/gameplay/keyboard-shortcuts.md`.

Mock-up to try: https://claude.ai/artifact/BtFvaNhtDfTAShE9YuBKrd (private to Markus).

> "you don't press the button once and get two infantry at once from both barracks, you get one infantry from the building that you are building from." "perhaps we should actually move those options to when you click on the buildings that build them instead of having a permenently open window"
>
> "apply this logic further in the game"

## 1. The choice

| Way | For | Against |
|---|---|---|
| A build window that is always open | Everything in one place, from anywhere | Covers the battlefield all match, and does not say which building it means |
| Options only on the building | Always clear which building works. Nothing on the screen until it is needed | A base off the screen can't be ordered from without scrolling there. In a match of two hours with many bases that is slow |
| **Both: a card on click, and a thin strip that opens the same card from anywhere (chosen)** | Clear, small and quick | Two ways in, so both must open the very same card |

What Markus asked for before stays: tabs as icons, thumbnails, panels that move, snap, resize, close and hide, and a key for everything.

## 2. The rules

1. **Click a thing, get its card.** The card has the name, health, what it does now, and what it can do. With nothing selected there is no card.
2. **An order goes to the thing on the card, and to nothing else.** One press makes one unit, in that building. Scrolling the map never changes which one it is. Shift and click orders five there.
3. **Every thing does its own work.** Two barracks train two soldiers at once when each was told to. The base in which a building stands pays.
4. **The strip opens the same card from anywhere.** It is a row of icons, 28 px high: Base, Defence, Infantry, Vehicles, Air, and Ships on maps with a sea. A click or its key (`Q` `W` `E` `R` `T` `Z`) selects the building of that kind that was used last, or at first the one nearest the middle of the screen. The map stays where it is.
5. **Several of a kind have numbers.** The card has a small button for each, with its progress. A click changes to that one, a double click goes there. The same strip key again takes the next one. The buttons also name the base.
6. **Nothing hides trouble.** A strip icon shows how many buildings of that kind work and turns to a warning sign when one stands still. The card says why: no power, no steel, exit blocked.
7. **Alerts are a way in too.** A click on "Research finished" or "Vehicle factory waits for steel" opens the card of that thing. A double click goes there.
8. **What is urgent, or belongs to no place, is never only on a card** (section 4).
9. **The pin keeps the card open.** It then shows the building used last while nothing is selected. That is the old window, for those who like it.
10. **Cards are the same everywhere.** Same frame, same order from top to bottom: name and health, work now, options, line of orders, tools (rally point, repair, sell). A thing without options has only the parts that it needs.

Several things selected at once: units come before buildings. Several buildings of one kind give one card with those numbers marked, and one press still makes one thing, in the building whose number is chosen. Different kinds of buildings give a row of their pictures to choose from.

Which card is open belongs to the player's window. It is not part of the match, so saves, replays and other players don't notice. The order itself always names the building.

## 3. Whose card has what

| Thing | On its card |
|---|---|
| Headquarters | Buildings and defences as two pages, power lines, pipes and railways, side-wide transport upgrades, the standing order of its base (`B11`), lights (`B12`) |
| Barracks, vehicle factory | Its units, its line, hold and repeat (`B14`), rally point (`B05`) |
| Airfield | Aircraft; its runway pieces and hangars (`B20`, `B21`); which plane stands where |
| Naval yard | Ships and repairs (`NV04`) |
| Lab | Research for the next tier (`B10`) |
| Refinery | Its harvesters and trucks, a new one on request, trade for the stock of its base (`EC12`) |
| Mine, oil rig | What comes out per minute, its trucks, digging deeper (`EC23`) |
| Farm | Herd, fields, next tier |
| Power plant | Burn dirty coal, burn diesel, how fast it stores energy (built); made and used in its network, fuel, on or off (`EC50`, `B13`) |
| Substation, pylon, pipe, railway | What it joins and carries, direction, stop a material, faster or longer line |
| Repair bay, fuel depot | Who is served now and who waits, what is left |
| Radar building | Open the big map, its special power (`B08`) |
| Defence | Range, target now, hold fire |
| Superweapon | Charge, cost, aim |
| Builder | Unpack, repair, and what it is doing |
| Harvester, truck, supply vehicle | Its field, mine and refinery: a click on another one changes it. Go home, refuel |
| Soldiers, tanks, aircraft, ships | Orders with keys, up to eight (`UI03`) |

A thing that isn't yours has a card without orders: name, side, health as far as it is seen, and what your selection could do with it, such as capture, repair, clear or trade. A town has its own panel (`UI39`). An ore sign, oil seep, wreck or bridge says what it is and what it needs.

Built with `UI42` (`src/ui/foundThings.js`): a left click on an enemy, a wreck, a sunken ship, crystals, ore, oil, a bridge or animals opens such a card when nothing of your own is selected. Two rules hold for every new line on it:

- It says only what you see now. An enemy's card has name, side and health, never orders, line or stock, and it closes when the thing goes out of sight. A canvas copy is called what it looks like until somebody finds it out. Ore, oil and bridges need land that you have seen once.
- It has at most one button, which sends the nearest vehicle or soldier that is free: a mobile mine, an oil rig, a harvester, a hunter, an engineer, or the Front's mechanic. Free means without an order of yours; a harvester at its usual work counts as free. When nobody is free, the card says where to get one.

## 4. What stays reachable from anywhere

| What | Where | Why |
|---|---|---|
| Resources, power, time, menu | Resource bar | Belong to no single place |
| Quick trade | Drawer of the resource bar, for the base in view | Needed at the moment something runs short |
| Placing a finished building | The Base icon blinks, a click starts placing | It waits for the player, not for the headquarters |
| Sell and repair as tools for many buildings | Keys `V` and `C` | One click for each building, without opening ten cards |
| Power range, big map, bases | `O`, `M`, `N` then `5` | They show the whole map |
| Superweapon that is ready | A button beside the strip, with its countdown | Must be quick, and the building is often far away |
| Control groups, idle workers | Digits and `.` | They find things, so they can't be on them |
| Pause, save, surrender | Menu | About the match |

## 5. Size

The strip is about 200 x 28 px and stands under the map by default. The card opens below it, 15 rem wide, only as tall as its contents. With nothing selected and the card not pinned, strip, map and resource bar cover at most 12% of a 1280 x 720 window.

## 6. For every later job

A job that adds a building, a unit or an ability adds its options to the card of that thing, through the one table of `UI02`, and gets no button of its own in the resource bar. If the option must be reachable from anywhere, the job says why and adds a line to section 4.

## 7. A build that stands still: ask for a trade

> "add an option to the queue to have a trade menu pop up if you click asking for a trade on the stopped build that needs resources.  It should automatically offer to trade the currently missing resource for the one you need." (Markus, 28 December 2026)

Mock-up to try: https://claude.ai/artifact/6tp8NfshAGnf7ZTKSm8wN4 (private to Markus).

A build that waits for a material has the button **Ask for a trade**. The menu opens beside it, already filled in. One more click accepts it, and the build goes on by itself.

| What | Rule |
|---|---|
| Get | All that the rest of the build is missing, not only the next payment |
| Give | What this base has most of to spare: its stock, less what is in line there, less a reserve of fuel and food |
| Rate | That of the exchange: 4 for 1, 3 for 1 with a working refinery, 2 for 1 with a captured trade depot |
| Several things missing | Several lines, accepted together |
| Not enough to give | The part that is possible, and what else would help |
| Another own base has it, and a line joins them | Offered first, because it costs nothing |
| Energy is missing | Can't be traded for: diesel to burn, or a power plant |
| Where it goes | To the base that builds, by vehicle (`EC40`) |
| Another side | Second page of the menu: the same trade as an offer in the talks (`UI50`) |

This menu trades nothing without the click. A base that should trade while you look elsewhere gets a building, and you write its orders:

## 8. A trading building that you set up

> "can we add a building to each side that allows auto trade of the most available resource into other materials.  A trade center like building (obviously named differently depending on the faction)" (Markus, 28 December 2026)

> "please think of ways that makes the trade building more flexible and that means players have to set it up, so that it does not just work automatically, and make sure that different level computer players know how to use it most effectively." (Markus, 28 December 2026)

Mock-up to try: https://claude.ai/artifact/JEnLKDQgeqjG7XZDqPEVh8 (private to Markus). It has sample numbers, and the storehouse, the speciality and the way on the map are not in it.

| Side | 1947 to 1956 | 2050 |
|---|---|---|
| UN Command / its successor | Relief Supply Exchange | Customs Depot |
| Liberation Front / its successor | Night Market | Salvage Bazaar |
| Geneva / the Syndicate | Commodity House | Automatic Exchange |

It does nothing until its player writes an order. An order is one sentence, and every part in brackets is a choice:

> Give [concrete] for [steel] while I have more than [20] concrete, until I have [30] steel. At most [2.5] for 1, from [the exchange].

| What the player decides | Rule | Row |
|---|---|---|
| What to give and get | One material, or whatever this base has most of | `EC63` |
| When it stops | An amount to keep of the one, an amount to reach of the other, or only while a build stands still | `EC63` |
| Load | Small and quick, or large and a tenth cheaper | `EC63` |
| Price | It moves with what everybody trades. Wait for a price, take today's, or pay half as much again to hurry | `EC64` |
| Partner | Exchange, town, ally, rival or smuggler, see below | `EC65` |
| Way | By truck, train or ship, with or without escort. Loads can be raided, so the place of the building matters | `EC65` |
| How it is built out | Two orders at first, up to five with counters; a storehouse to buy cheap and sell dear; one speciality | `EC66` |

| Partner | Price | Risk |
|---|---|---|
| Exchange | normal, from 2 for 1 | the way from the edge of the map |
| Town | a fifth cheaper, only what it makes | stops when trust is low |
| Ally | 1 for 1 | needs a yes, and has only what it can spare |
| Rival | a quarter cheaper | makes the rival stronger, ends with an attack |
| Smuggler | half as dear again | the only one through a siege, at night; can cost trust |

| Level | How it uses the building |
|---|---|
| Easy | Late, one order for what stops it now, no price limit, looks again after ten minutes |
| Normal | Early in tier 2, two orders, a price limit, looks again every four minutes |
| Hard | Buys ahead for the next tier while it is cheap, towns and allies, escorts, raids routes it has seen |
| Brutal | Sells dear and stores cheap in every base, makes dear what the enemy lacks, two partners and two ways |

All levels pay the same prices as a person (`AI44`). Energy is never traded. Trading by hand from headquarters and refinery stays, at 4 or 3 for 1 (2 with a captured depot), times the price of the day.

Rows: `EC63` (building and orders), `EC64` (prices), `EC65` (partners and routes), `EC66` (parts), `UI52` (writing orders), `AI44` (computer players), `AU32` (sounds), and a drawing and a stats row per side and era.

![Before and after: clicking the vehicle factory, and a building refused at another base](click-for-options-built.jpg)

## 9. A short build menu, upgrades on the building itself, and plain names

**Markus, 2 January 2027:** "all building upgrades should be in their own buildings menus instead of in the main building page. the amount of things that can be built in the building menu is too large and complicated and so needs to be tidied up. Make it so that we can easily distinguish how to upgrade which building." "Having the faction title before all units and buildings makes it hard to identify each building and its function in the menu so that needs to be fixed. Make it so that the player can identify each buildings name more easily." "Bulding upgrades should be sometimes placable on the existing building as a tower (renovation style)."

Counted that day: the UN has 75 entries, Geneva 59 and the Front 57 among the 106 buildings of the data. 14 of them are parts of other buildings, such as `Platform extension` and `Loading ramp`, and they stand between power stations and barracks. 63 of 106 buildings and 66 of 99 units begin with the name of the side. On a tile of the menu that leaves `UNCC Cheren...` and nothing of what it does.

1. **The headquarters builds whole buildings only (UI69).** Every part and upgrade stands on the card of the building it belongs to, under the heading `Improve this building`. A tile there says what it brings in one line: `Longer platform: 1 more wagon`.
2. **A building that can be improved says so.** A small arrow on the building and on its button in the card. Pointing at it lights up the places where the new part would fit.
3. **The list of the headquarters is in groups (UI70):** Power, Resources, Army, Transport, Support, and Defences on its own page. At most eight tiles to a group. Every group starts with what can be built now. What is locked folds away under `Later`, with what it needs.
4. **One kind, one tile.** Better versions of the same building (three power stations of one side) are one tile with a choice, or an upgrade of the one that stands.
5. **Names say what it is (UI71).** `Coal power station`, not `UNCC Coal Power Station`. The side is shown by the colour and the emblem of the frame. The full name stays in the encyclopaedia and the tooltip. A name fits on two lines without dots; under it one line says what the thing is for: `Makes power from coal`. This holds for units, messages (`Needs uncc cherenkovite works`) and voices too.

## 10. Improvements on top of the building

Some parts take no new ground. They go on the building that stands there, as in a renovation: scaffolding round it, a storey or a tower on top, and it goes on working meanwhile at half speed (B46, GV120).

| Building | On top |
|---|---|
| Headquarters | Watch tower (sees further), radio mast |
| Barracks | Second storey (trains faster), sandbagged roof with a machine gun |
| Vehicle factory | Roof crane (builds faster) |
| Radar | Second mast, height finder |
| Power station | Second chimney or boiler house |
| Airfield | Taller control tower |
| Guard tower, pillbox | Searchlight, flak gun |
| Refinery, stores | Higher silo |

One place on top for each building, two on the headquarters. Choose it on the card, click the building, done: no hunting for free ground. Selling gives back the top first. A hit that takes a third of the health while the scaffolding stands brings it down.
