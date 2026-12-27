"""Every effect that is simulated (GV12, DS16): what burns, how often, how large.

A version is one simulation with its own seed, so no two look alike.
`px` is how many pixels of art one explosion radius gets, and `radius` how many
it covers in the game (DS16). Loops have no radius: `shown` is the width of the
whole frame in the game.
"""
SOOT = [0.12, 0.11, 0.10]
EARTH = [0.46, 0.33, 0.205]
GREY = [0.34, 0.33, 0.32]

# Width and height of the box of air that is simulated, in radii; 4 by 4 unless given here
BOX = {"plume": (3, 5)}
VIEW = 4.2      # radii across a frame of an explosion
FRAME = 352     # px, room for the largest one

def blast(name, versions, layers, frames, radius, px, res, seed, **more):
    return [dict(id="fx-explosions", animation=f"{name}-{i + 1}", kind="blast", frames=frames, radius=radius, px=px,
                 res=res, layers=[dict(layer, seed=seed + i * 10 + j) for j, layer in enumerate(layers)], **more)
            for i in range(versions)]

def loop(sprite, name, versions, sim, seed, **more):
    return [dict(id=sprite, animation=f"{name}-{i + 1}", kind="loop", layers=[dict(sim, seed=seed + i)], **{"res": 64, **more})
            for i in range(versions)]

FIREBALL = dict(sim="fireball", soot=SOOT)
DIRT = dict(sim="dirt", soot=EARTH)
SKIRT = dict(sim="skirt", soot=EARTH)
FLAK = dict(sim="flak", soot=SOOT)

EFFECTS = [
    # Shells hitting the ground: a short flash and earth thrown up
    *blast("ground-small", 4, [DIRT], 12, 12, 22, 56, 100),
    *blast("ground-medium", 4, [DIRT], 16, 24, 38, 64, 200),
    # Vehicles, fuel and buildings: a rolling fireball that turns into black smoke
    *blast("fire-small", 3, [FIREBALL], 12, 12, 22, 56, 300),
    *blast("fire-medium", 4, [FIREBALL], 16, 24, 38, 64, 400),
    *blast("ground-large", 4, [FIREBALL, SKIRT], 20, 44, 60, 72, 500),
    *blast("ground-huge", 3, [FIREBALL, SKIRT], 26, 84, 84, 88, 600),
    # Flak in the air
    *blast("air-small", 4, [FLAK], 12, 12, 22, 56, 700),
    # Burning and smoking buildings and wrecks
    *loop("fx-fire", "small", 3, dict(sim="flames", soot=SOOT, wide=0.32), 900, size=[96, 128], view=2.6, frames=16, fps=12),
    *loop("fx-fire", "large", 4, dict(sim="flames", soot=SOOT, wide=0.62), 920, size=[96, 128], view=2.6, frames=16, fps=12),
    *loop("fx-damage-smoke", "thin", 3, dict(sim="plume", soot=GREY, wide=0.14, dense=0.5), 940, size=[112, 176], view=3.4, frames=20, fps=12, res=80),
    *loop("fx-damage-smoke", "heavy", 4, dict(sim="plume", soot=SOOT, wide=0.24, dense=0.9), 960, size=[112, 176], view=3.4, frames=20, fps=12, res=80),
]
LOOP_START = 40   # simulated frames before a loop has settled
LOOP_BLEND = 6    # pictures that fade the end of a loop into its start

def sim_frames(effect):
    if effect["kind"] == "loop":
        return LOOP_START + (effect["frames"] + LOOP_BLEND) * 2
    return 36

def key(effect, layer):
    return f"{effect['id']}-{effect['animation']}-{layer['sim']}"
