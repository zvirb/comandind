# DS21 Screen flows and wireframes

**Status: approved by Markus.** Signed off on 26 December 2026. The menu, setup, lobby, settings, pause and results rows (`UI*`, `N*`) build these screens.

**Decisions this page follows**

| Question / Row | Decision | What it means for screens |
|---|---|---|
| Q14 Superweapons | A switch in skirmish setup | It sits with the match rules. |
| Q22 Players | Up to 8 | Setup and lobby have eight rows; the list scrolls inside its panel at 125% size. |
| Q26 Game speed | Chosen in setup, Medium first | It can't be changed during a match. |
| Q36 Platforms | Desktop browsers, tablets and phones (Markus, 28 Dec 2026); phones in [DS30](phone-controls.md) | Everything fits 1280 × 720. |
| DS23 Title screen | Dusk horizon with three factions | It is the backdrop for every screen outside a match. |

<!-- preview: screens -->

## 1. How the screens connect

```text
Main menu -+-> Skirmish setup -+-> Loading --> Match --> Results --> Main menu
           +-> Lobby ----------+                ^
           +-> Settings                         | Esc
                  ^                             v
                  +------------------------- Paused
```

- **Esc** always goes one step back. In a match it first cancels what the player is doing, such as placing a building, and only then pauses.
- **Settings** returns to where it was opened from.
- **Back** keeps what was filled in. The last skirmish setup is there next time.

## 2. The screens

| Screen | Holds | Main button | Other ways out |
|---|---|---|---|
| **Main menu** | Skirmish, Multiplayer, Map editor, Tutorial, Settings, Credits and licences | Skirmish | None |
| **Skirmish setup** | A row for each player: AI level, faction, team, colour. Map with preview, win condition, speed, superweapons. | Start match | Back |
| **Lobby** | Code to share, player rows with ready state, the host's rules | Ready, or Start match for the host | Leave lobby |
| **Settings** | Six tabs: Controls, Hotkeys, Sound, Display, Accessibility, Advisor | Done | Reset this page |
| **Loading** | Map name, rules, progress bar, what is loading, one tip | None | Esc, back to setup |
| **Paused** | Resume, Save game, Load game, Settings, Restart, Surrender, Save and exit, Exit without saving | Resume | Esc |
| **Results** | Victory or Defeat, time, a table of players, army value over time | Play again | Main menu |

## 3. Layout rules

- One panel in the middle, over the backdrop. During a match, the scrim (`color-scrim`) darkens the battlefield instead.
- Title at the top left. Main button at the bottom right, way back at the bottom left.
- Panels are 320 px (menu), 832 px (settings, results) or up to 1056 px (setup) wide at 100%.
- Screens before a match use the skin of the faction last played.

## 4. States to handle

| Screen | State | What shows |
|---|---|---|
| Skirmish setup | Can't start (one team, or too many players for the map) | Start match is off, and a line says what to change |
| Lobby | Wrong or old code | "No lobby with that code. Check it with the host." |
| Lobby | Someone's connection drops | Their row says "Reconnecting" for 60 s |
| Settings | A key is used twice | Both rows are marked, with Swap and Cancel |
| Loading | A file won't load | What failed, Try again, Main menu |
| Paused | Multiplayer | The match keeps running, the title is "Menu", and Restart is hidden |
| Results | Draw or left early | "Draw" or "You left the match". Same table. |

## 5. Confirming

Only Surrender, Restart, Leave lobby (host) and Reset this page ask first. The question names the result: "Surrender this match?" with **Surrender** and **Keep playing**.

## 6. Checks

1. Every screen can be used with the keyboard alone, and focus starts on the main button.
2. Nothing is cut off at 1280 × 720 and 125%.
3. Every screen has a way out.
