# War and life: twenty more ideas

Markus asked on 27 December 2026 for "10 that are inspired by what has been written here and 10 that are absolute gaps that nobody was expecting to see". Of the list he wrote: "Radio broadcasts instead of music -> playing in towns so you can hear when you are looking at the town. All of the others are great".

## Inspired by his own ideas

| Row | Idea | Comes from |
|---|---|---|
| `WL01` | War dogs that smell mines, hidden soldiers and gas | Pets, tired guards |
| `WL02` | Soldiers hide their own tracks | Tracks and footprints |
| `WL03` | A herd is driven through a camp or a minefield | Herds |
| `WL04` | One famous dangerous animal with a name | Dangerous animals |
| `WL05` | Plant rows of trees against sand, snow, gas and looks | Trees that grow back, wind |
| `WL06` | Soldiers fight fires: hoses in a base, bucket chains elsewhere | Fire brigade |
| `WL07` | Turned road signs mislead supply trucks | Towns and roads, supply |
| `WL08` | Veterans settle in a town | Volunteers, trust |
| `WL09` | Messenger pigeons | Birds and pets |
| `WL10` | Radio broadcasts, heard when the view is over a town | Propaganda, soundtrack |

## Gaps

| Row | Idea | What was missing |
|---|---|---|
| `WL11` | Soldiers surrender, prisoners | A fight could only end with the last man |
| `WL12` | Soldiers with names, a home and letters | Nobody in the army was a person |
| `WL13` | Listening in, and radio silence | Orders were free and secret |
| `WL14` | The dam breaks and floods the valley | The dam was only a prize |
| `WL15` | Drinking water in the desert | Only machines needed supply |
| `WL16` | Breakdowns and maintenance | Machines never wore out |
| `WL17` | Tides | The sea stood still |
| `WL18` | Two people lead one army | Every person had a side of their own |
| `WL19` | Reports that can be wrong | Every report was perfect |
| `WL20` | The same place, years later | Every battlefield was forgotten |

`AI19` teaches the computer players, and `GV27` has the pictures.

## Rules for all of them

- They add choices, not chores. What can run by itself does.
- Nothing decides a match by chance alone.
- Every side has the same chances, except where a row says how the sides differ.
- No blood and no cruelty, and mercy pays.

## Pipelines that burn

"oil/diesal pipelines should burn when broken." (Markus, 27 December 2026) That is `C23`.

```mermaid
flowchart LR
  A[Pipeline is hit] -->|empty or stopped| B[Only broken]
  A -->|diesel inside| C[Burns at both ends<br>and spreads]
  C -->|player stops the line,<br>or 20 seconds pass| D[Burns out]
  C -->|foam, fire brigade,<br>sand or rain| E[Put out]
  D --> F[Can be repaired]
  E --> F
```

## After the battle

> "please add reclamation vehicles to the queue -> i.e. vehicles that can reclaim materials from the wreckage of tanks. Also I want soldiers cleaning up rubble and putting out fires (fire hoses if in a base)." (Markus, 27 December 2026)

| What | Who does it | Row |
|---|---|---|
| Wrecks of tanks | **Wreck Cutter** (UN), **Scrap Truck** (Front), **Alloy Reclaimer** (Geneva) | `EC33`; drawings `GA-V24`, `GB-V24`, `GC-V25` |
| Rubble | Soldiers without an order, in a base or a friendly town | `C24` |
| Fires in a base | Soldiers with hoses from the nearest hose point | `WL06` |
| Fires elsewhere | A bucket chain, or the fire brigade | `WL06`, `TW04` |

| | Wreck Cutter | Scrap Truck | Alloy Reclaimer |
|---|---|---|---|
| Speed | Slow | Fast | Slow to load |
| Gets back | A third | A third, but only from half of the wreck | Half |
| Strong at | Armour, big load | Being first | Crystal and copper |

These numbers are a first guess for balancing.
