# Keyboard shortcuts

**Status: in the game since 28 December 2026 (`UI12`).** Asked for by Markus: "please consider all keyboard shortcuts in game" and "we also need shortcuts to take us home, select all units on the screen and other common rts shortcuts". The table itself is `src/core/keyMap.js`; `?` shows it in a match, and most keys can be changed in the settings (`DS22`). The keys in rows (`F1` to `F4`, the digits), `Esc` and `Enter` stay where they are. A new key gets its line in that file and on this page.

## 1. Faults before

`Delete` removed the player's own units at once, `F5` was planned for two things and reloads the page, `A` and `S` scrolled although they were planned for attack-move and stop, and of the twelve keys in the settings only mute listened. All are gone.

## 2. Standard keys

A row in brackets behind a key means that its action isn't built yet. The key is kept free for it, the list in the game leaves it out, and a player may use it for something else until then.

| Use | Keys |
|---|---|
| **Match** | `Esc` one step back, and the menu when nothing is left to cancel · `P` or `Pause` pause · `F9` quick save · `?` list of all keys · `Shift` + `M` mute |
| **Look around** | Arrow keys, screen edge or middle-drag scroll · `+` `-` or wheel zoom · `Home` headquarters, again for the next one (the builder while there is none) · `Backspace` next base · `Space` last alert (an attack on you, or an enemy on the radar), again for the one before · `F1` to `F4` go to a saved place, with `Shift` save it |
| **Pick units** | `Ctrl` + `A` all units on the screen, again for all on the map; never buildings · `F8` the whole army, without work vehicles · `1` to `9` group, with `Ctrl` set it, with `Shift` add to it, twice go there · `Ctrl` + `G` makes a team of the selected units, `Ctrl` + `Shift` + `G` splits it; `1` to `9` picks a team too, and with `Shift` what is picked joins it · `Tab` next kind of unit in the group, `Shift` + `Tab` the one before, and after the last the whole group · `.` next idle builder or truck · `Shift` + click add, or queue an order |
| **Orders** | `A` attack-move, then click · `S` stop · `G` guard, then click the place · `H` hold position: shoot, but don't move, until the next order · stances that last: `Shift` + `A` aggressive, `Shift` + `G` guard, `Shift` + `R` return fire · `U` unpack · `F` refuel · `J` hunt · `K` air drop · `Y` hold fire (`U24`) · `L` patrol (`U24`) · `Shift` + `L` convoy, `Shift` + `J` scout · `X` scatter (`U24`) · `F7` AI command: say what the group should do, or pick one of 24 commands (`LC06`); with no units picked, the base adviser (`LL03`) · `I` white flare, with `Shift` a green one (`U28`) |
| **Buildings** | `Q` buildings, `W` defences, `E` infantry, `R` vehicles, `T` aircraft and, with a sea, `Z` ships: open the card of the building that makes them, wherever it stands; again for the next building of that kind; then `1` to `9` a tile · `V` sell, twice to confirm · `C` repair · `B` pin the card, so it stays open · `O` power range · `Shift` + `O` base lights: on, off or automatic (`B12`) · `Enter` build the line being laid · while placing, `R` turns (`B06`) |
| **Panels** | `M` big map (`UI27`) · `N` more panels: `N`, then `1` map, `2` build, `3` selection, `4` alerts or `5` bases, shows or hides it (`UI24`) · `D` talks with other sides (`UI44`) |
| **Going inside** | right click goes inside a building, `Ctrl` + right click goes to the roof (`U39`) |
| **Orders in line** | `Shift` + right click adds an order behind the others: places to drive to, targets, mines, loading. Each unit starts the next one when it is done, and a line shows what is still ahead while it is selected. An order without `Shift`, or `S`, takes the place of them all (`U68`). `Shift` + `Esc` takes back the last one that has not started, and `Shift` + left click lays several places for one patrol, attack, guard or convoy (`U84`, [how](../design-system/start-finish-cancel.md)) |
| **After a defeat** | `X` marks the map for an ally |
| **Free** | `F10` |

## 3. Rules

1. One table in the code holds every key, its action and when it counts. Nothing else reads the keyboard in a match. A test fails when two actions share a key at the same moment.
2. The order in which a key is offered: a text field, an open window, placing or drawing a line, the chosen build tab, then the match. So `R` turns a building while one is being placed, and opens the vehicle tab otherwise.
3. After a tab key, the tiles show the digits `1` to `9` until a tile is picked, another key is pressed or 3 seconds pass. Otherwise digits are groups.
4. `Ctrl` + `G` and `Ctrl` + `Shift` + `G` are the browser's search for the next match, which the match keeps from it. Never `F5`, `F11`, `F12`, or `Ctrl` with `W`, `T`, `N`, `R` or `Tab`: they belong to the browser. During a match the browser asks before the page closes.
5. Every button shows its key in its hint, and the hint follows the player's own keys and keyboard layout.
6. Three ready-made sets: Standard (above), Scroll with WASD, and Left-handed. In Scroll with WASD, the letters `W` `A` `S` `D` scroll; defences move to `Shift` + `Q`, attack-move to `C`, stop to `V`, repair to `Shift` + `C`, aggressive to `Shift` + `E` and sell to `Shift` + `V`. Left-handed is the letters of the standard set in a mirror, so `Q` becomes `P` and `A` becomes `;`. Choosing a set replaces the player's own changes.
7. The settings store only what the player changed, so better defaults reach everybody. A change wins over a default: the action that had the key is left without one.
8. Everything also works without the keyboard.
9. How each order, tool and window starts, finishes and is cancelled stands on [Start, finish and cancel](../design-system/start-finish-cancel.md).
