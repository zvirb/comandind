# DS14 Building art spec

**Status: approved by Markus.** Signed off on 26 December 2026. Every building model row (`GA-B*`, `GB-B*`, `GC-B*`) follows it.

> **Geneva in the story builds no coils, spheres or needle spires** (Markus, 27 December 2026: the story is the source of truth). Where this page names them for Faction C, it means the first drawings, which are kept. New 1950s buildings follow [buildings-1950.md](../gameplay/buildings-1950.md): pale concrete, long windows, thin cables and slim tapered towers.

**Decisions this page follows**

| Question / Row | Decision | What it means for buildings |
|---|---|---|
| Q09 Camera, Q10 Art | Three-quarter view, low-poly 3D turned into sprites | Same camera, light, outline and shadow as units (`DS13`). |
| Q02 Asymmetry | Three different factions | The same job must have a different outline in each faction. |
| DS02 Factions | Blocks, wedges, coils | UNCC builds heavy blocks and stacks, NALF low swept halls, GEC round domes, raised gantries and coils in the first drawings; pale concrete, long windows and slim towers in the 1950s ones. |
| DS13 Units | 48 px tiles, team masks | Buildings use the same tile and the same mask files. |

<!-- preview: buildings -->

These are block-outs that show the rules, not final art.

## 1. Footprint and frame

- The **ground plate** fills the footprint exactly: tiles × 48 px. Players must see from the plate which tiles are taken.
- The building stands 6 px or more inside the plate.
- **Height** moves a point up the screen by 0.707 of its height, into the head room above the plate. It never spreads over the tiles beside or below.
- The **anchor** is the middle of the footprint.

Frame width is the footprint plus 8 px each side. Frame height adds head room of half the longest side plus half a tile.

| Footprint | Frame | Anchor |
|---|---|---|
| 1 × 1 | 64 × 112 | 0.5, 0.7143 |
| 2 × 2 | 112 × 184 | 0.5, 0.6957 |
| 3 × 3 | 160 × 256 | 0.5, 0.6875 |

`buildingFrame(width, height)` in `src/theme/art.js` works these out for any footprint. A tall building may ask for more head room, up to two tiles more.

## 2. Outline

- Each building passes the black shape test of `DS13` at 100% and 50% zoom, against its own faction and against the same job in the other two.
- One big shape says what it does: stacks for power, a wide door for a factory, a dish for radar, a silo for the refinery.
- Doors and exits face down the screen, so units come out where the player can see them.

## 3. Team colour

- 15% to 25% of the visible building, in one or two large areas on top, where shadow never falls.
- Never on the ground plate, glass, coils or crystals.

## 4. Building up and selling

| Stage | Share of the time | What shows |
|---|---|---|
| Plate and frame | 0% to 15% | The plate appears with a scaffold frame |
| Rising | 15% to 85% | The building rises out of the plate |
| Finishing | 85% to 100% | The frame goes, lights come on, first idle movement |

- Eight frames (`build`). The longest side sets the time: 1.2 s, 1.8 s or 2.4 s for one, two or three tiles (`DS17`).
- Selling plays the same frames backwards in 60% of the time.
- The building can be hit from the first frame. It works after the last one.

## 5. Damage

| State | Health | What shows |
|---|---|---|
| **Intact** | Above 60% | Clean, idle movement on |
| **Damaged** | 60% to 26% | Scorch marks, a few holes, thin smoke |
| **Critical** | 25% and below | Broken outline, two or more fires, heavy smoke, lights flicker off |
| **Destroyed** | 0% | A `large` explosion for 1 to 2 tiles, `huge` for 3 (`DS16`), then low rubble on the plate for 20 s |

The limits match the health bar colours of `DS11`. Fire and smoke are effects, not part of the sprite. Rubble does not block units.

## 6. Movement while working

| Animation | Frames | Rate | When |
|---|---|---|---|
| `idle` | 4 | 6 a second | Always, when powered |
| `active` | 6 | 10 a second | Making something, or a turret turning |
| `unpowered` | 1 | | Lights off, moving parts stopped |
| `build` | 8 | By `DS17` | Going up, or backwards when sold |

One moving thing per building is enough. Movement stays inside the plate.

## 7. Cameo picture

144 × 108 px (`DS10`), the intact building in the same view, plate included, with the whole building inside the middle 100 × 90 px.

## 8. Example `sprite.json` (a 2 × 2 power plant)

```json
{
  "size": [112, 184],
  "anchor": [0.5, 0.6957],
  "facings": 1,
  "team": true,
  "animations": {
    "idle": { "frames": 4, "fps": 6, "loop": true },
    "active": { "frames": 6, "fps": 10, "loop": true },
    "unpowered": { "frames": 1, "fps": 1, "loop": true },
    "damaged": { "frames": 1, "fps": 1, "loop": true },
    "critical": { "frames": 1, "fps": 1, "loop": true },
    "build": { "frames": 8, "fps": 5, "loop": false }
  }
}
```

Turret heads are separate sprites with 16 facings, placed on the same anchor.

## 9. Checks for each building PR

1. The plate covers its footprint exactly in the gallery's frame view.
2. The black shape is different from its neighbours and rivals.
3. All four damage states and the build-up are in the pull request screenshots.
4. The cameo reads at 69 × 52 px.
