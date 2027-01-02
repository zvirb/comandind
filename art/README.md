# Source art

Unit and building art uses the Three.js HD PBR sprite pipeline (`scripts/art/hd/`) or procedural canvas sprites packed by `npm run atlas`. `npm run atlas` packs everything here into `public/assets/atlases/`, which is generated and not committed. `npm run dev` and `npm run build` run it first; run it again by hand after changing art while the dev server is up.

One folder per sprite: `art/<group>/<sprite-id>/`. In `units` and `buildings` the id must match the game data, e.g. `a-main-tank` is Faction A's `main-tank`. Other groups accept any id.

A match loads only what it can show (`src/data/matchArt.js`): the drawings of its sides that a definition in `public/assets/data` uses, the 1950s one before the 2050 one, plus everything in `shared`. Ships, naval yards and piers are loaded on maps with a sea. New art without a definition is packed on `-unused` pages and costs a match nothing. `npm run atlas` prints the download and texture memory per match.

## Articulated trains

Run `node scripts/art/hd/render-hd-units.mjs a-train b-train c-train` to render the engines and freight wagons in 32 directions. The combined train sheets and cameos stay in place. Each car faces north in row zero. Its anchor is the midpoint between bogies, with `bogieSpacingPx` and the front and rear `couplerPx` offsets in game pixels. Run `npm run atlas` to pack all five picture sets.

## sprite.json

```json
{
  "size": [32, 32],
  "anchor": [0.5, 0.5],
  "facings": 8,
  "team": true,
  "placeholder": true,
  "animations": {
    "idle": { "frames": 1 },
    "move": { "frames": 4, "fps": 12, "loop": true }
  }
}
```

| Key | Meaning | Default |
|---|---|---|
| `size` | Frame size in pixels, before trimming | required |
| `anchor` | Point that sits on the entity's position | `[0.5, 0.5]` |
| `facings` | Directions drawn. Facing 0 points up the screen, the rest go clockwise | `1` |
| `team` | Every frame also has a team-colour mask | `false` |
| `shadow` | Every frame also has a separate ground-shadow picture (`sheet.shadow.png` or `<stem>.shadow.png`, shared format for units GV138 and buildings B33) | `false` |
| `shadowSize` | Cell size `[width, height]` of the shadow sheet in whole pixels (required when `shadow` is `true`) | — |
| `shadowAnchor` | Normalized `[x, y]` (`0..1`) inside the shadow cell matching the main sprite's `anchor` | `[0.5, 0.5]` |
| `shadowScale` | Shadow sheet pixels per main-sprite pixel (`0.5` = half size since shadows are soft) | `0.5` |
| `placeholder` | Temporary art; the build report says so | `false` |
| `animations` | Frame count, `fps` and `loop` per animation | required |

**Separate shadow format (GV138 / B33):** `sheet.shadow.png` uses the exact same `rows × cols` layout (`facings × sorted (animation, frame)`) as `sheet.png`, with each cell sized `shadowSize` at `shadowScale` (default `0.5`) of the main sprite's `size` coordinate space. `shadowAnchor` points at the exact same world origin `(0, 0, 0)` as `anchor`. When `shadow` is `true`, `sheet.png` holds only the colour body and contour (no baked shadow). `shadowFrameGeometry` in `src/rendering/atlasManifest.js` projects each packed shadow frame back into full main-sprite pixel space so `AtlasSprite` mounts `shadowLayer` as a sibling sprite below the unit/building with the same `position`, `scale` and `shadowAlpha` (ready for M40 night fading). Sprites without a separate shadow sheet automatically fade legacy dark semi-transparent edge shadows out over the last 8 px during atlas packing.

Sprites are never rotated by the game: a moving unit shows its nearest facing.

## Frames, either way

- **Image files:** `<animation>/<facing>-<frame>.png` (or `.svg`), both counted from 0, e.g. `move/3-0.png`. The mask goes beside it as `move/3-0.team.png`. Missing, extra or wrongly sized images fail the build.
- **Drawn in code:** a `draw.js` exporting `drawFrame(ctx, info)`, called once per frame and layer with a blank canvas. `info` holds `layer` (`"base"` or `"team"`), `animation`, `facing`, `facings`, `angle` (radians clockwise from up), `frame`, `frames`, `width` and `height`.

- **Simulated effects:** explosions, fire, smoke, gun flashes and shots (`shared/fx-explosions`, `fx-fire`, `fx-damage-smoke`, `fx-muzzle-flash`, `fx-projectiles`) are strips made in Blender. Change `scripts/art/hd/fx/catalog.py` and run `scripts/art/hd/fx/make.sh`, which says what it needs. The strips are committed, so nobody else needs Blender.
- **Trees, bushes and ground details** (`shared/n-trees-<climate>`, `n-ground-<climate>`) are 3D models grown from random seeds. For more of them, raise a count in `CATALOG` in `scripts/art/hd/nature/plants.mjs` and run `node scripts/art/hd/nature/render-nature.mjs`. A new kind also needs a weight in `src/rendering/terrainVariety.js`.
- **Animals** (`shared/n-animal-<species>`) are 16-facing 3D HD PBR rigs with `graze`, `idle`, `walk`, `run`, and `death` animations. Edit `scripts/art/hd/animals/animals.mjs` and run `npm run render:animals`.
- **One climate only:** a shared sprite whose name ends in `-temperate`, `-desert` or `-winter` loads only in matches of that climate.

**Team mask:** paint the team-coloured parts in white or greys on transparency. The game multiplies them by the faction colour and draws them over the base frame.

## Check it in the game

Open the game with `?debug=sprites` and start a match: both sample units in all 8 facings, plus units and a building with no art, which show a placeholder labelled with their id.
