# Ships and docks (`NV01`)

Rules and target bands for ships, the naval yard and the pier across the 1950s base game and the 2050 expansion (`Q13`, `Q59`, `Q75`, `DS20`).

---

## 1. Availability (`Q13`, `Q75`)

- **Only offered on maps with a sea (`Q75`):** `naval-yard`, `pier` and all `"movementClass": "naval"` ships appear in the build menu only when the map has a sea (`hasSea` in `src/data/matchArt.js`, a connected body of water covering at least 5% of the map). On land-only maps with small ponds, neither the naval yard nor ships clutter the build cards.
- **Basic ships from the start (`Q75`):** `naval-yard` (`tier 1`, requires only `hq`), `gunboat` (`tier 1`, requires only `naval-yard`) and `landing-craft` (`tier 1`, requires only `naval-yard`) need **no building or research above Tier 1** and cost only Tier 1 resources (`food`, `concrete`, `steel`, `dirty-energy`).
- **Hover barges (`EC16` / `Q68`)** Only a naval yard launches the tier 3 offshore rig (`offshore-oil-rig`). It needs a clear water exit and remains amphibious after launch. The tanker barge keeps its existing producer. Land oil rigs still use the factory.

---

Generated land maps keep their natural lakes and use land oil. On naval maps each side gets a four-by-four deposit in existing water off a [usable berth](map-quality.md#open-banks-and-working-harbours). It sits 10 to 13 tiles out, with two clear lanes on either side. If any start lacks room, all sides use land oil alone. Authored deposits and existing saves are preserved.

## 2. Coastal buildings (`buildings.json`)

Both coastal structures straddle the shoreline (`terrain: ["coast"]`), rotated to face open water (`NV03`):

| Role ID | Name | Tier | Prerequisites | Footprint (`W × H`) | Placement split | Cost band | HP band | Armour | Power | Core job |
|---|---|---|---|---|---|---|---|---|---|---|
| `naval-yard` | Naval yard | T1 | `hq` | `6 × 4` | Half (`6 × 2`) on buildable shore/land, half (`6 × 2`) in open water | `1,200–1,600` | `1,000–1,300` | `wood` | `-25` | Builds and repairs all ships (`NV04`) |
| `pier` | Pier | T2 | `naval-yard` | `2 × 6` | First `2` rows (`2 × 2`) on land, outer `4` rows (`2 × 4`) over water | `650–850` | `650–850` | `concrete` | `-10` | Fast ship loading/unloading (2 ships alongside) & tanker barge drop-off (`NV06`) |

---

## 3. Ship roles, real water sizes and stat bands (`units.json`)

All ships use `"movementClass": "naval"` and `"armour": "naval"`. Speeds follow `DS20` (`pixels/s = speed × unitSpeedScale`, `2.8` on `48 px` tiles, so a `landing-craft` at `speed 14` sails `~0.82` tiles/s, covering an open sea of `~120` tiles in `2.5` minutes per `M66`).

| Role ID | Kind | Tier | Real size (`L × W` tiles) | Cost band | HP band | Speed band | Range (tiles) | DPS / 100 cr | Core job |
|---|---|---|---|---|---|---|---|---|---|
| `gunboat` | Warship | T1 | `3 × 1` | `480–620` | `260–350` | `26–34` | `5.5–6.5` | `2.6–3.6` | Fast, cheap coastal patrol, convoy escort and landing-craft hunter |
| `landing-craft` | Warship / Transport | T1 | `5 × 3` | `650–800` | `500–660` | `13–17` | `3.5` *(PD)* | `0.5–0.9` | Beaches on `shore` tiles without a pier (`NV05`): carries `6` infantry, `3` light vehicles, `2` heavy vehicles, or `1` builder; hauls `24` goods on sea routes (`EC74`) |
| `frigate` | Warship | T3 | `5 × 2` | `1,050–1,300` | `580–760` | `20–26` | `7.5–9.0` | `2.4–3.3` | Fleet anti-air umbrella and anti-ship escort (`NV07`) |
| `cruiser` | Warship | T4 | `8 × 3` | `2,200–2,700` | `1,400–1,900` | `11–15` | `10.5–13.0` | `1.9–2.7` | Slow long-range shore bombardment and capital surface gunnery (`NV07`) |
| `aircraft-carrier` | Warship | T4 | `10 × 3` | `2,600–3,200` | `1,300–1,700` | `10–14` | `4.0` *(PD)* | `0.4–0.8` | Floating airfield carrying `4–6` carrier-capable aircraft (`NV11`); lightly armed, requires escorts |
| `container-ship` | Working ship | T3 | `12 × 3` *(2050: `16 × 4`)* | `1,400–1,800` | `1,100–1,500` | `10–14` | — | — | Unarmed bulk freighter carrying multi-resource cargo between container quays (`NV16`, `NV17`) |

### Resource cost rules (`Q59`)
- **Tier 1 (`naval-yard`, `gunboat`, `landing-craft`):** Only Tier 1 resources (`food`, `concrete`, `steel`, `dirty-energy`).
- **Tier 2 (`pier`):** Tier 1–2 resources (`concrete`, `steel`, `diesel`, `copper`, `dirty-energy`).
- **Tier 3 (`frigate`, `container-ship`):** Tier 1–3 resources unlocked in play (`food`, `steel`, `diesel`, `copper`, `crystal`, `clean-energy`).
- **Tier 4 (`cruiser`, `aircraft-carrier`):** Tier 1–4 resources unlocked in play (`food`, `concrete`, `steel`, `diesel`, `copper`, `crystal`, `clean-energy`).

---

## 4. `naval` armour class (`armour.json`, `warheads.json`)

Every warhead in `warheads.json` defines a baseline multiplier against `"naval"` hulls:

| Warhead | `versus.naval` | Rationale |
|---|---|---|
| `small-arms` | `0.15` | Rifle and machine-gun fire barely scratches steel hulls |
| `high-explosive` | `1.00` | Standard shell, bomb and flak splash against superstructures |
| `armour-piercing` | `1.15` | Tank shells, rockets and naval guns punch waterline plating |
| `fire` | `0.60` | Deck fires hurt crews/fittings without melting steel hulls outright |
| `laser` | `1.10` | Precision thermal/beam strikes (2050) |
| `chem` | `0.35` | Sealed steel compartments limit chemical spray damage |

## 5. Faults seen on 2 January 2027

Markus, while playing: "Boats don't face the direction they travel and they are not sized appropriately compared to their units".

![Ships that point the wrong way, and the drawn length of each ship beside the length in the rules](ship-faults-2027-01-02.jpg)

**Direction (GV128).** The match is right, the pictures are mirrored. Rows of a sheet go clockwise from up; 27 drawing scripts turned the model anticlockwise. North and south look right, every other direction is mirrored, so a ship that sails east shows its bow to the west. It concerns frigate, cruiser, aircraft carrier, container ship and tanker barge of all sides, and also salvage ships, civilian boats, town cars, buses, ambulances and airliners. Gunboats, landing craft and army vehicles are right.

**Size (GV129, GV130).** Longest row of each sheet, in tiles:

| Ship | In the rules | Drawn | Share |
|---|---|---|---|
| Gunboat | 3 | 1.1 to 1.2 | 37 to 39% |
| Landing craft | 5 | 1.2 | 24% |
| Frigate | 5 | 1.2 | 24% |
| Cruiser | 8 | 1.8 to 1.9 | 23% |
| Aircraft carrier | 10 | 2.2 to 2.3 | 22% |
| Container ship | 12 | 2.3 | 19% |
| Tanker barge | 2.4 | 1.1 | 46% |
| For comparison: metal truck | 2.7 | 2.7 | 100% |

**Room for the hull (NV21).** Routes know only the width of a ship, so long hulls need a rule of their own once they are drawn at their real length.
