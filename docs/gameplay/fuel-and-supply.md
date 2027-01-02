# Fuel and supply

Ground vehicles drive and shoot on one tank. Without fuel they do neither, until someone brings more.

**Markus, 27 Dec 2026:** "Vehicles have limited fuel/power and can't drive or shoot if empty. Need resupply via supply vehicles or return to base. Resupply vehicles include trains, air drops, and special resupply vehicles."

```mermaid
flowchart LR
  A[Full tank] -->|driving and shooting| B[Low: below 25%]
  B -->|idle or working| C[Goes to the base by itself]
  B -->|on your orders| D[Warns you]
  D --> E[Empty: stands still,<br>can't shoot]
  E --> F[Supply truck, air drop<br>or train]
  C --> A
  F --> A
```

## What uses fuel

- Each vehicle's `fuel` in `units.json`: `range` is tiles on a full tank, `shots` is shots on a full tank, `tank` is what filling it costs.
- All three factions' 1950s vehicles run on diesel (`supply.fuel` in `rules.json`) so Geneva never hits a Tier 1 crystal soft-lock. Geneva's high-efficiency engines get `+35%` range (`supply.fuelEfficiency.factionC = 1.35`).
- At Tier 2 (with a refinery), UN Command and the Liberation Front can research **Crystal-doped diesel** (`upgrades.crystal-fuel-additive` in `rules.json`), stirring `1` Cherenkovite crystal into every `4` diesel filled (`crystalPerFuel = 0.25`) so vehicles drive `+25%` further on that tank (`crystalFuelRange = 1.25`). They can switch it off on the headquarters card to save crystal, and whenever it is switched off or crystal runs out, vehicles fill up with plain diesel (`1x`) as before — staying well below Geneva's baseline high-efficiency diesel (`1.35x`) and Tier 3 Synthetic Catalytic Fuel (`2.7x`).
- At Tier 3, Geneva's Petrochemical Works unlocks **Synthetic Catalytic Fuel** (`upgrades.synthetic-catalytic-fuel` in `rules.json`), doubling Geneva's fuel range (`2x`, `2.7x` effective) and letting bases refuel Geneva vehicles from `clean-energy` whenever `diesel` runs out.
- People need none. A mine that is unpacked runs without fuel.
- Aircraft have a tank too, with rules of their own: see [Aircraft](#aircraft).
- An empty ship drifts on at a tenth of its speed, can still shoot, and goes to the nearest yard or pier by itself when it has no orders. A friendly ship with fuel that sails within 3 tiles of it takes it in tow: both then sail at 60% of the slower one's speed. Send the two together.
- An empty vehicle keeps its order and goes on once it has 20% again.

## Where it comes from

| Supply | How it works |
|---|---|
| Base | Headquarters, refinery, factory and repair bay fill vehicles within 5 tiles, out of the stock of their own base. With none left there they do it for free at a quarter of the speed. A building without power gives none; the headquarters needs no power. |
| Naval yard, pier | The same for ships, which can't reach the other buildings, and for vehicles beside them. |
| Supply truck | Carries 12, refuels within 3 tiles. By itself it drives to vehicles that are empty (40 tiles) or below half (12 tiles), goes back to its post, and loads up at the base. |
| Air drop | **Air drop (K)**, then click. Costs 5 steel, all from one base; a crate of 8 lasts 3 minutes. Every 3 minutes with a headquarters, every 90 seconds with an airfield. |
| Train | Carries 8, filled at its stations. Refuels within 3 tiles of its track, stops beside an empty vehicle until that can drive again, and goes out for one when it has no goods to carry. It needs no fuel itself. |

**Refuel (F)** sends the selected vehicles to the nearest of these, and they stay there. An idle vehicle that goes by itself comes back.

## Aircraft

Row `FU02`. Code: `src/ecs/air/AircraftFuel.js`. `range` in `units.json` is tiles there and back; `loiterBurnPerSec` or `hoverBurnPerSec` is what a second over one place costs.

| | Range in tiles | Diesel for a full tank | Tiles lost a second over one place |
|---|---|---|---|
| Spotter plane | 560 | 2 | 1 |
| Armed trainer | 440 | 3 | 1.2 |
| Ground attack plane | 480 | 5 | 1.6 |
| Jet fighter | 420 | 6 | 2 |
| Swept-wing jet | 400 | 6 | 2.2 |
| Transport helicopter | 440 | 5 | 1.6 |
| Cargo plane | 640 | 8 | 1.4 |
| Heavy bomber | 640 | 12 | 1.6 |

- **Before an order** the way there, and from there to the nearest airfield that can take the plane, is held against the tank. **Green**, with a tenth to spare: it goes. **Yellow**, with nothing to spare: it goes, and you are told. Beyond that it is refused, even if the fuel lasts for the way there (**red**). Only when there is no airfield left at all does it go as far as red.
- **Turning back** happens by itself when the fuel is just enough for the nearest airfield and the reserve. It goes to its own airfield if the fuel lasts that far, or else to the nearest one with a free place and enough runway, also when its own is lost on the way.
- **On the ground** it burns nothing and fills up in 8 seconds out of the stock of that airfield's base. Without diesel, or without power at the airfield, that takes four times as long.
- Off-map planes, such as the one that brings a fuel crate, need no fuel.
- One that runs dry in the air falls from the sky and hurts what it lands on, without a fire: see [aircraft-crashes.md](aircraft-crashes.md).
- **On the map** (`FU04`, `src/ui/FuelRangeOverlay.js`): selected aircraft show three lines. Inside the solid green one they get back with the reserve, inside the dashed yellow one with nothing to spare, and the dotted red one is as far as they get at all. Over their airfield these are circles; away from it they reach farther on the airfield's side, because the way back is shorter there. For a group the tightest aircraft counts. At the pointer a label says when an order leaves no fuel to spare or is refused, and the cursor is `blocked` when none of the selected units can go.
- A helicopter that has landed to let soldiers in or out burns nothing meanwhile: see [helicopters-carry.md](helicopters-carry.md).
- The panel and the sign over an aircraft warn a little before it turns back, not at a fixed part of the tank.

## In the code

`src/ecs/supply/SupplySystem.js` does the work, `src/ui/SupplyOverlay.js` draws it. Only matches with a map have it. When every base gets its own stockpile, `takeBaseFuel` is the one place to change.

To try it, type `fuel 0` or `spawn supply-truck` in the cheat console (`?debug=1`).
