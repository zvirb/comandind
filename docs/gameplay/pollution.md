# Pollution

> "please think of some ideas for how polution effects the game, including civilians, soldiers, sentiment, politics, sick staff and soldiers, acid rain, global warming, etc..." (Markus, 27 Dec 2026)

In one sentence: **dirty industry is quick and cheap at first, and somebody pays for it later: your soldiers, your towns, your neighbours, and in the end everyone.**

```mermaid
flowchart LR
  A[Plants, refineries,<br>spills, burning oil] --> B[Air]
  A --> C[Water]
  A --> D[Ground]
  B -->|wind| E[Sick towns<br>PL02]
  C -->|downstream| E
  B --> F[Sick soldiers and staff<br>PL03]
  D --> F
  B -->|rain| G[Acid rain: woods,<br>farms, metal PL06]
  B -->|no wind| H[Great smog<br>PL10]
  E --> I[Anger, protest, strikes<br>PL04]
  F --> I
  I --> J[Council, inspectors,<br>fines PL05]
  A --> K[Warmer world<br>PL08]
  L[Filters, trees, clean power,<br>cleaning up PL09] -->|less| A
```

## Who feels it

| Who | What happens | Row |
|---|---|---|
| **Townspeople** | Cough, wear masks, stay away from work, and finally move away | `PL02` |
| **Soldiers** | A cough that slows them and gives them away when hidden | `PL03` |
| **Staff** | Up to a third off sick, so buildings work slower | `PL03` |
| **Feelings** | Soldiers lose loyalty, towns lose trust; cleaning up makes people proud | `PL04` |
| **Politics** | The towns' council votes on rules; inspectors, fines, secret readings | `PL05` |
| **Nature** | Acid rain, dead fish, bare woods, rusty tanks | `PL06`, `PL07` |
| **Everyone** | A warmer world in four steps, which changes the land and brings disasters: [warming-and-disasters.md](warming-and-disasters.md) | `PL08`, `PL13` to `PL31` |

## The three sides

| | UN | Front | Geneva |
|---|---|---|---|
| Says | "Rules for everyone" | "You are poisoning our land" | "We have the clean answer" |
| Does | Sends inspectors, while its own old plants smoke | Shows photographs, fair or not, and burns raw crystal itself | Sells filters and clean power, and hides its readings |

## From real life

From general knowledge; check before use. They show that all this was known or happened at the time of the First War.

- **London, December 1952:** cold, still air and coal smoke made a smog of about five days. Thousands died. It led to the Clean Air Act of 1956.
- **Donora, Pennsylvania, 1948:** the smoke of a zinc works was trapped in a valley for days and made thousands ill.
- **Warming:** Guy Callendar wrote about carbon dioxide and rising temperatures in 1938, and Gilbert Plass in 1956.
- **Tall chimneys** made the air near a plant cleaner and brought acid rain to countries far downwind.

## Rules

- No new bars: the smog icon stays, and a map view shows the rest (`PL12`).
- Every trouble has a cause that the player can see and something that helps.
- Dirt is a choice with a price, never a punishment without warning.
- What people suffer is shown with restraint.

Smog that hides a base from aircraft is in [flares-gas-smog-and-fire.md](flares-gas-smog-and-fire.md) (`EC32`), and burning pipelines are in [war-and-life.md](war-and-life.md) (`C23`).
