# Flares, gas, smog and fires

> "flares, poisonous gas, smog, grass fires, bush fires. We need full animations, and reasons for each to be used in the game. for example, units should have flares to use if they are in trouble at night and if they are guarding and see an enemy." (Markus, 27 Dec 2026)

Each has a reason to use it, a price, and an answer. All follow one wind (`M31`), which the player sees one minute ahead.

| | Why use it | What it costs you | What stops it | Rules | Pictures |
|---|---|---|---|---|---|
| **White flare** | A guard lights up an enemy at night, and friends shoot as by day | The enemy sees where it came from | Holding flares, waiting for it to burn out | `U28` | `GV15` |
| **Red flare** | A unit in trouble calls guards nearby for help | Shows a weak spot | Holding flares | `U28` | `GV15` |
| **Green flare** | Marks a place for own aircraft and supply drops | Shows the place to everyone | Holding flares | `U28` | `GV15` |
| **Poison gas** | Drives soldiers out of bunkers, trenches and hollows | Drifts back when the wind turns, and towns never forget it | Masks, walking out, rain, foam, closed vehicles | `C18` | `GV16` |
| **Gas leak** | Shelling a rival's chemical works or crystal store sends a wall of gas through his troops | Yours leak too, and a gassed town blames you | Repairing in the 10 seconds of warning, running out sideways, masks, building it downwind | `C19` | `GV16` |
| **Smog** | Hides a base from aircraft and tanks from view | Less food, coughing soldiers, angry towns | Clean power, rain, strong wind, bombing the plants | `EC32` | `GV17` |
| **Grass fire** | Clears tall grass, burns a rival's wheat, closes a field for half a minute, makes smoke | Burns your own side downwind as well | Roads, water, wet ground, dug strips, beating it out, foam | `M32` | `GV18` |
| **Burning rubble** | Blow up a rival's refinery or fuel depot, and the pieces set light to what stands around it | Yours do the same to you | Gaps of three tiles, putting fires out quickly, building it away from woods | `C20`, `C21` | `GV20` |
| **Bush fire** | Forces raiders and guns out of a wood, closes a flank for minutes | Jumps roads in strong wind, may reach a base or a town | Cleared gaps, foam, rain, a fire lit on purpose | `M33` | `GV19` |

## What the wind does

The wind blows in one of eight directions, calm, as a breeze or strong, and turns slowly (`M31`).

| | In the wind |
|---|---|
| Gas and gas walls | Roll downwind, faster in a strong wind. In calm air they spread slowly to all sides |
| Smog | Drifts, and a strong wind thins it out |
| Grass fires | Run downwind, slowly against it |
| Bush fires | Burning leaves fly up to 4 tiles ahead in a strong wind |
| Burning buildings | Reach a neighbour two tiles away downwind, one tile otherwise |
| Burning rubble | Lands two or three tiles further downwind |
| Flares and smoke | Drift and lean with it |

## Which buildings leak

| Gas | Buildings | Danger |
|---|---|---|
| **Crystal gas** | Refineries, crystal stores, Pressurized Reagent Silo. Not the Lead-Lined Vault | Hurts and kills, and leaves crystal sickness |
| **Chlorine and ammonia** | Chemical works, cold stores, waterworks | Hurts and kills, the farthest reach |
| **Town gas** | Gasworks, gas refinery | Explodes when it meets a spark |

Computer players use them by the same rules (`AI16`), and each has its own sound (`AU13`).

Trip flares (`AB17`), star shells (`AB18`) and flares from aircraft (`C12`) were planned before and share the light and the pictures.

Broken oil and diesel pipelines burn too (`C23`): see [war-and-life.md](war-and-life.md).

## Smoke screens (`AB04`)

In the game since `AB04` (`src/ecs/combat/smoke.js` and `SmokeSystem.js`, numbers under `smokeScreenGenerator` of the Smoke Truck in `units.json`). The Smoke Truck lays a wall of thick smoke towards the nearest enemy that it knows of, about 10 tiles wide and 4 deep, for 10 seconds. It does so with `Lay smoke` on its card, or by itself when it is hit, and is ready again after 30 seconds. A Mortar Nest's smoke shells make the same smoke where they land.

Nobody can aim into thick smoke, out of it or through it, your own units included, and whoever stands in it is hidden. Three things still go: shots that are in the air already land, mortars, howitzers and aircraft aim past it at what somebody else sees, and units within 1.5 tiles see each other. A rifle grenade's smoke stays thin: hits through it are only less likely.
