# Keyboard shortcuts

**Status: asked for by Markus on 27 December 2026** ("please consider all keyboard shortcuts in game"). `UI12` builds the key map; every other job takes its keys from this page and adds new ones here. Every key can be changed in the settings (`DS22`).

## 1. Faults today

| Key | What happens | Why it is a fault |
|---|---|---|
| `Delete` | Removes the selected units at once | Left over from testing. No question, no wreck, and replays don't know about it |
| `End` | Ends the match at once | A stopgap, with no question asked |
| `F5` | Meant for the Air tab and a camera bookmark | It reloads the page in every browser, and both plans want the same key |
| `A`, `S`, `D` | Scroll the camera | `A` and `S` are also planned for attack-move and stop |
| `G`, `H` | Air drop and hunt | The settings call them guard and hold |
| `P` | Pause | Also planned for patrol |
| Settings, Hotkeys | Twelve keys can be changed | Only mute listens. The match has its keys written into the code |
| `Ctrl` + `W` | Closes the tab | Easy to hit when a player scrolls with `W` and sets a group with `Ctrl` |

## 2. Standard keys

| Use | Keys |
|---|---|
| **Match** | `Esc` one step back, and the menu when nothing is left to cancel · `P` or `Pause` pause · `F9` quick save · `?` list of all keys · `Shift` + `M` mute |
| **Camera** | Arrow keys, screen edge or middle-drag scroll · `+` `-` or wheel zoom · `Home` headquarters · `Backspace` next base · `Space` last alert · `F1` to `F4` go to a saved place, with `Shift` save it |
| **Panels** | `M` big map · `B` pin the card, so it stays open · `O` power range · `N` more panels: `N`, then `1` map, `2` build, `3` selection, `4` alerts or `5` bases, shows or hides it |
| **Build** | `Q` `W` `E` `R` `T` open the card of the building for Base, Def, Inf, Veh and Air, wherever it stands; again for the next building of that kind; then `1` to `9` a tile · `V` sell · `C` repair · while placing, `R` turns and `Enter` confirms a line |
| **Units** | `A` attack-move · `S` stop · `G` guard or escort · `H` hold position · `Y` hold fire · `L` patrol · `X` scatter · `U` unpack or unload · `F` refuel · `J` hunt · `K` air drop |
| **Buildings** | right click goes inside, `Ctrl` + right click goes to the roof (`U39`) |
| **Selection** | `1` to `9` group, with `Ctrl` set it, twice go there · `Ctrl` + `A` all units · `Tab` next type in the group · `.` next idle builder or truck · `Shift` + click add, or queue an order |
| **Flares** | `I` fires a white flare at the pointer, `Shift` and `I` a green one (`U28`) |
| **Ships** | `Z` the Ships tab, on maps with a sea (`UI02`) |
| **Free** | `F6` to `F8`, `F10`. `D` is kept for talks with other sides (`UI44`) |

## 3. Rules

1. One table in the code holds every key, its action and when it counts. Nothing else reads the keyboard in a match. A test fails when two actions share a key at the same moment.
2. The order in which a key is offered: a text field, an open window, placing or drawing a line, the chosen build tab, then the match. So `R` turns a building while one is being placed, and opens the vehicle tab otherwise.
3. After a tab key, the tiles show the digits `1` to `9` until a tile is picked, another key is pressed or 3 seconds pass. Otherwise digits are groups.
4. Never `F5`, `F11`, `F12`, or `Ctrl` with `W`, `T`, `N`, `R` or `Tab`: they belong to the browser. During a match the browser asks before the page closes.
5. Every button shows its key in its hint, and the hint follows the player's own keys and keyboard layout.
6. Three ready-made sets: Standard (above), Scroll with WASD, and Left-handed. In Scroll with WASD, the letters `W` `A` `S` `D` scroll and the commands and tabs that they had move to free keys.
7. Everything also works without the keyboard.
