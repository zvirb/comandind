# Source art

Unit and building art uses the Three.js HD PBR sprite pipeline (`scripts/art/hd/`) or procedural canvas sprites packed by `npm run atlas`. `npm run atlas` packs everything here into `public/assets/atlases/`, which is generated and not committed. `npm run dev` and `npm run build` run it first; run it again by hand after changing art while the dev server is up.

One folder per sprite: `art/<group>/<sprite-id>/`. In `units` and `buildings` the id must match the game data, e.g. `a-main-tank` is Faction A's `main-tank`. Other groups accept any id.

A match loads only what it can show (`src/data/matchArt.js`): the drawings of its sides that a definition in `public/assets/data` uses, the 1950s one before the 2050 one, plus everything in `shared`. Ships, naval yards and piers are loaded on maps with a sea. New art without a definition is packed on `-unused` pages and costs a match nothing. `npm run atlas` prints the download and texture memory per match.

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
| `placeholder` | Temporary art; the build report says so | `false` |
| `bogieSpacingPx` | Distance between a rail car's bogies in frame pixels | omitted |
| `couplerPx` | `{ "front": { "x": 0, "y": -35 }, "rear": { "x": 0, "y": 35 } }` offsets from a rail car's entity anchor | omitted |
| `animations` | Frame count, `fps` and `loop` per animation | required |

Sprites are never rotated by the game: a moving unit shows its nearest facing.
1950s train models render to separate `a/b/c-1950-train-engine` and `a/b/c-1950-train-wagon` sheets with 32 facings; the combined train sheets remain as legacy fallback art.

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
