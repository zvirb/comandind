# Start, finish and cancel

Every order, tool and menu in a match starts, finishes and ends by the same rules, with the mouse, the keys or a finger. Markus, 2 January 2027: "It needs to be clearer how to exit or cancel or execute or complete a task with mouse buttons or touch controls." The gaps below were read in the code and tried in a real match on that day.

A **task** is anything that waits for the player: an order that needs a place, a building being placed, a line being laid, a weapon being aimed, a rally point being moved.

## 1. The rules

| To do this | Mouse | Keys | Finger |
|---|---|---|---|
| Start a task | Left click its button | Its key | Tap its button |
| Do it, or set a place | Left click the place | | Tap the place |
| Add another place | `Shift` + left click | | Tap the next place |
| Finish a task with several places | Click the last place without `Shift`, or **Done** | `Enter` | **Done** |
| One step back: the last place, then the task itself | Right click, or **Undo** | `Esc` | **Undo** |
| Leave the task at once | **Cancel**, or its button again | Its key again | **Cancel**, or its button again |
| Give an order without starting a task | Right click | | Tap the target |
| Pick, and let go | Left click the unit. Click empty ground or ✕ on the card | `Esc` | Tap the unit. ✕ on the card |
| Close a window or menu | ✕, a click outside it, or its button again | `Esc`, or its key again | ✕, a tap outside it, or its button again |

Behind the table:

1. **One task at a time.** Starting another one, or giving any other order, ends the one before. Picked units stay picked when a task ends.
2. **A task owns every click until it ends**, on the battlefield, the radar, the big map and in second windows. A left click there sets the place, a right click goes one step back. It never gives another order.
3. **The bar stays as long as the task.** It names the task, says what to do next, and has the buttons that count now: **Done**, **Undo**, **Cancel**. It is the same bar for all tasks, at the bottom in the middle, and its words fit the mouse or the finger, whichever was used last.
4. **The button of a running task is lit**, and goes out however the task ends.
5. **Nothing is ordered before a task with several places is finished.** Cancelling leaves the units doing what they did before.
6. **`Esc` takes back the newest thing first:** an open question, a window or menu, the last place, the task, the picked units. With nothing left it opens the menu. An open big map counts as a place to choose on, so during a task `Esc` goes to the task first.
7. **What can't be undone asks once**, always in the same way: the button turns into the question with **Yes** and **No** beside it. `Esc`, **No**, a click elsewhere or 5 seconds take the question away.
8. **Nothing exists only behind a right click or a hover.** Whatever a right click on a button does also has a button of its own.
9. **Everything works without the keyboard** and, once `UI16` and `UI61` are built, without a mouse.

On a phone **Done** reads **Build here** for a building or a line, as in [Playing on a phone](phone-controls.md).

### Several places for one order

In the game since `U84`, for patrol, attack-move, guard and convoy.

| | |
|---|---|
| Lay them | `Shift` + left click for each, the last one without `Shift`, or **Done** or `Enter`. By touch every tap adds one, and **Done** finishes. At most 64 |
| While they are laid | A dashed line in the colour of the order, and a numbered flag on each place. The units go on with what they did |
| Patrol | One place: from where they stand to there and back. More: there and back along all of them. The last one within 3 tiles of the first: round and round, and the order is finished with that click |
| Convoy | The same round. Also closed by a place where the convoy started |
| Attack-move | One place after the other |
| Guard | They clear one place after the other and stay at the last. A friendly unit among them is the last one, and they escort it |
| Afterwards | The ways of picked units show the same lines and flags. Drag a flag to move its place |
| Orders in line | `Shift` + right click still adds an order behind the others. `Shift` + `Esc`, or **Undo last order** on the card, takes back the last one that has not started |
| Orders without an end | Guard, patrol and harvesting go on until you stop them. An order behind one that runs starts at once and ends it; behind one that waits in line nothing is added. The game says so both times |

## 2. Who breaks which rule today

Tried on 2 January 2027 (mouse and keys at 1280 x 800, touch on a phone screen of 863 x 400), unless it says read.

| Task | Start | How it ends today | What is unclear | Row |
|---|---|---|---|---|
| Attack-move, guard, patrol, scout, air drop, mark the map | Key or button | Left click; right click or `Esc` cancels | The line `Right-click to cancel` is gone after 4 seconds while the order still waits. After cancelling it still stands there. The button never lights up, and pressing it again starts over | `UI79` |
| Power line, pipe, railway | Button | `Enter` or Build line; right click takes back a place | The only tool with lasting words and a Cancel button, but the other way round from the rest: clicks add places without `Shift` | `UI79` |
| Placing a building | Button | Left click; right click or `Esc` | Not a word about either. After a click on bad ground only the reason shows | `UI79` |
| `Unload at…`, a superweapon, shelling a spot, a rally point (read) | Button | Left click; right click | `Unload at…` says nothing at all, the others only change the word on their button | `UI79` |
| Any task, with the radar or big map | | | A right click there sends the units off and the task stays open. A left click moves the view and doesn't set the place | `UI80` |
| Attack-move, then stop (`S`) | | | The units stop, and the next left click still sends them off | `UI81` |
| `Mark map` after a defeat (read) | | Right click | The button says `Click map…` for good | `UI81` |
| Any task with the big map open (read) | | `Esc` | Closes the map first, while the key list promises the task | `UI81` |
| Report window | Button | `Esc`, Close | After a click beside its fields `Esc` no longer reaches it, and works on the match behind it | `UI81` |
| Menu, key list, report | | `Esc`, Close | A click outside does nothing, while it closes the big map and the trade drawer. Some have a ✕, some don't | `UI82` |
| Letting go of units | | Click on ground, `Esc`, ✕ | Nothing says so, and the ✕ looks as if it closed a window | `UI83` |
| Selling | `V` twice | | The question has no No, no end and ignores `Esc`: 5 seconds later the second `V` still sells | `UI84` |
| Packing up the headquarters, `U` | Key | | Happens at once, without a question | `UI84` |
| A build under way | Right click on its tile | | Stops and removes the whole build at once | `UI84`, `B14` |
| View the pit of a mine (read) | Right click on a button | | Nobody finds it, and a finger can't | `UI85` |
| Tutorial and key list | | | Neither teaches picking, letting go, ordering or cancelling | `UI86` |
| Anything by touch | | | A tap on `Attack` and then on the ground gives no order and lets go of the unit | `UI16`, `UI61` |
