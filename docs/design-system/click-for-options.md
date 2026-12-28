# DS29 Click a thing to get its own options

**Status: asked for by Markus on 28 December 2026.** It adds to [menus during a match](in-play-menus.md) (`DS28`). Where the two differ, this page wins. Rows: `UI02`, `UI03`, `UI41`, `UI42`, `B14`, and for section 7 `EC55`, `UI49`, `UI50`. Keys: `docs/gameplay/keyboard-shortcuts.md`.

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
| Rate | That of the exchange: 4 for 1, 3 for 1 with a working refinery, 2 for 1 with a trade depot |
| Several things missing | Several lines, accepted together |
| Not enough to give | The part that is possible, and what else would help |
| Another own base has it, and a line joins them | Offered first, because it costs nothing |
| Energy is missing | Can't be traded for: diesel to burn, or a power plant |
| Where it goes | To the base that builds, by vehicle (`EC40`) |
| Another side | Second page of the menu: the same trade as an offer in the talks (`UI50`) |

Nothing is ever traded without the click.
