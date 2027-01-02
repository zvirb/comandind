# DS16 Effects language

**Status: approved by Markus.** Signed off on 26 December 2026. The effect rows (`GV01` to `GV05`) and combat rows use these looks, sizes and times.

**Decisions this page follows**

| Question / Row | Decision | What it means for effects |
|---|---|---|
| Q01 Setting | 1950s dieselpunk | Real powder, oil smoke and sparks. No side has electric arcs or beams in the 1950s, as in the story. The Arc family below is only for the particle beams of 2050 and for the lightning of crystal storms. |
| DS01 Clear battlefield | Units stay visible | Effects are short and leave the view clear fast. |
| DS20 Weapons | 15 weapon types | Each has one look, so players can tell what is shooting. |
| DS22 Accessibility | Photosensitivity, colour never alone | Flashes are small and short. Families differ in shape. |

<!-- preview: effects -->

## 1. Five families

| Family | Weapons | Projectile | Colour | Told apart without colour by |
|---|---|---|---|---|
| **Ballistic** | `rifle`, `machine-gun`, `light-gun` | Three streaks of light, white at the front and thin behind | Brass yellow | Several thin lines |
| **Explosive** | `light-cannon`, `main-cannon`, `turret-gun`, `heavy-cannon`, `artillery-shell`, `bomb` | One dark steel shell with a hot tail. Tank guns shoot almost flat. Lobbed shells and bombs have no tail: they tip over in flight above their shadow | Orange | One solid block |
| **Rocket** | `rocket`, `air-missile` | A finned body with a burning jet, on a smoke trail | Orange flame, grey smoke | The trail |
| **Flak** | `flak`, `aa-missile` | Strings of dark dots, or a trail | Pale grey-white | Puffs in the air |
| **Arc** | `arc`, `beam` | Joins gun and target at once | Electric blue-white | A line from end to end |

Heavier weapons have longer and wider projectiles and bigger flashes. The exact px values are in `WEAPON_EFFECTS` in `src/theme/art.js`.

Shells, bombs and rockets are small 3D models. They are drawn at twice their size, pointing to the right, and the game turns them.

Projectiles never take the team colour: what a weapon does matters more than who owns it, and the units already show that.

**Trails (`C34`).** A short streak follows each shot, so that a still picture shows who shoots at whom. It is thin and pale for bullets, warm for shells, long for rockets, and stays for a moment along a beam. Every vehicle's shot has one, and every third shot of a soldier. Lobbed shells, bombs, torpedoes and flames have none. On the ground below a cannon a little dust blows away, and when zoomed out the flash grows a little. The numbers are in `TRAILS` in `src/rendering/effectLooks.js`.

## 2. Muzzle flash

- The flame shows for about 80 ms and is 6 px (rifle) to 28 px (heavy cannon) long, torn into tongues with a pale core.
- Cannons, rockets and flak leave simulated smoke for 340 to 640 ms, at most 60% solid. Rifles and machine guns leave none.
- Cannons and flak light the ground for a moment.
- Drawn pointing to the right and turned to the direction of the shot, from the end of the barrel.
- Heavy guns also blow to both sides, through their muzzle brake. A rocket's fire comes out of the back of its launcher.
- Three or four versions of each, so a row of guns doesn't flash in step.
- Bombs have none.

## 3. Explosions

| Size | Radius | White flash | Fire gone | View clear | Pieces | Used for |
|---|---|---|---|---|---|---|
| **Small** | 12 px | 60 ms | 220 ms | 500 ms | 3 | Tank shells, rockets, infantry |
| **Medium** | 24 px | 80 ms | 360 ms | 900 ms | 6 | Heavy shells, artillery, a vehicle's end |
| **Large** | 44 px | 100 ms | 560 ms | 1400 ms | 10 | Bombs, small buildings |
| **Huge** | 84 px | 140 ms | 900 ms | 2200 ms | 18 | Headquarters, superweapons |

Each runs in the same order: flash, fire in three colours (pale core, orange, dark red edge), pieces thrown out, then smoke that rises and thins.

They are simulated as real fire and smoke in Blender, with the camera angle and sunlight of the buildings, and saved as short animations (`scripts/art/hd/fx`). A match picks one of several versions each time, so blasts next to each other differ:

| Look | Versions | Used for |
|---|---|---|
| **Earth** (`ground-small`, `ground-medium`) | 4 and 4 | Artillery and bombs in the soil; bullets kick up a small one |
| **Fireball** (`fire-small`, `fire-medium`) | 3 and 4 | Shells and rockets that hit something |
| **Fireball and dust** (`ground-large`, `ground-huge`) | 4 and 3 | Bombs, falling buildings |
| **Flak burst** (`air-small`) | 4 | Flak and anti-air missiles |

The game adds two things live: orange firelight on the ground while it burns, and the pieces, which land and hop once.

Times are at Medium game speed and follow the speed setting.

## 4. Smoke, fire and debris

| Effect | Look | Limit |
|---|---|---|
| **Damage smoke** | A plume that rises and leans right, grey when damaged, black when critical; 3 and 4 versions | One source when damaged, two or more when critical (`DS14`) |
| **Fire** | Three-tone flame, 12 frames a second, 3 small and 4 large versions | Critical buildings and wrecks |
| **Debris** | Dark pieces, 3 px | Gone when they land |
| **Wreck** | Burnt hull, no team colour | Fades after 20 s. Never blocks. |
| **Scorch mark** | Dark patch on the ground | Fades after 60 s, at most 60 on the map |

## 5. Limits

- The white flash covers at most 55% of the explosion's radius.
- One spot never flashes more than three times a second. An arc changes shape at most three times a second.
- Smoke is never more than 60% solid, so a unit can be seen behind it. Only the smoke of an explosion that still burns may be thicker.
- At most 200 effects at once, 300 thrown pieces and 400 puffs of rocket smoke. Past that, sparks go first, then debris, then smoke. Projectiles always show.
- Nothing is drawn where the player can't see.

## 6. Reduced motion

No screen shake, no thrown pieces, and explosions skip their first, brightest frame. Projectiles stay, since they carry meaning.

## 7. Do and don't

- **Do** end every effect on time, so the fight stays readable.
- **Do** check each effect on grass, sand and snow.
- **Don't** use crystal blue or violet glow in weapons. Those colours mean crystals.
- **Don't** add lens flare or full-screen flashes, even for superweapons.
