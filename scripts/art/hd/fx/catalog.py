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
FRAME = {"fx-explosions": 352, "fx-muzzle-flash": 200, "fx-projectiles": 96}  # px, room for the largest one

def blast(name, versions, layers, frames, radius, px, res, seed, sprite="fx-explosions", **more):
    return [dict(id=sprite, animation=f"{name}-{i + 1}", kind="blast", frames=frames, radius=radius, px=px,
                 res=res, layers=[dict(layer, seed=seed + i * 10 + j) for j, layer in enumerate(layers)], **more)
            for i in range(versions)]

def loop(sprite, name, versions, sim, seed, **more):
    return [dict(id=sprite, animation=f"{name}-{i + 1}", kind="loop", layers=[dict(sim, seed=seed + i)], **{"res": 64, **more})
            for i in range(versions)]

FIREBALL = dict(sim="fireball", soot=SOOT)
DIRT = dict(sim="dirt", soot=EARTH)
SKIRT = dict(sim="skirt", soot=EARTH)
FLAK = dict(sim="flak", soot=SOOT)

def shot(name, versions, sim, frames, ms, px, seed):
    """Gun flashes point to the right, from the middle of the frame. One radius is the length of the flash."""
    return blast(name, versions, [dict(sim=sim, soot=GREY)], frames, 1, px, 64, seed, sprite="fx-muzzle-flash", ms=ms, middle=True)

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
    *blast("air-small", 4, [FLAK], 12, 12, 22, 56, 700, middle=True),
    # Guns: the smoke out of the barrel; its flame is added by flashes.py
    *[dict(id="fx-muzzle-flash", animation=f"ballistic-{i + 1}", kind="blast", frames=3, ms=80, px=22, layers=[], middle=True, seed=1000 + i) for i in range(4)],
    *shot("explosive-small", 4, "cannon", 12, 460, 36, 1020),
    *shot("explosive-heavy", 4, "brake", 14, 640, 46, 1040),
    *shot("rocket", 3, "backblast", 12, 560, 30, 1060),
    *shot("flak", 3, "twin", 10, 340, 30, 1080),
    # What a rocket leaves behind, puff by puff
    *blast("puff", 4, [dict(sim="puff", soot=[0.62, 0.61, 0.59])], 10, 1, 14, 40, 1100, sprite="fx-projectiles", ms=700, middle=True),
    # Burning and smoking buildings and wrecks
    *loop("fx-fire", "small", 3, dict(sim="flames", soot=SOOT, wide=0.32), 900, size=[96, 128], view=2.6, frames=16, fps=12),
    *loop("fx-fire", "large", 4, dict(sim="flames", soot=SOOT, wide=0.62), 920, size=[96, 128], view=2.6, frames=16, fps=12),
    *loop("fx-damage-smoke", "thin", 3, dict(sim="plume", soot=GREY, wide=0.14, dense=0.5), 940, size=[112, 176], view=3.4, frames=20, fps=12, res=80),
    *loop("fx-damage-smoke", "heavy", 4, dict(sim="plume", soot=SOOT, wide=0.24, dense=0.9), 960, size=[112, 176], view=3.4, frames=20, fps=12, res=80),
]
# Shells and rockets are 3D models (shells.py), drawn at twice their size (DS16): the model and its length in px
SHELLS = {
    "shell-light": ("shell", 15), "shell-main": ("shell", 20), "shell-heavy": ("shell", 28),
    "artillery-lob": ("lob", 23), "bomb": ("bomb", 34), "rocket": ("rocket", 32), "missile": ("missile", 34),
}
# What burns behind them: length and half width in px, and how many pictures it flickers through
TAILS = {"shell-light": (15, 2.2, 3), "shell-main": (20, 3, 3), "shell-heavy": (27, 4.2, 3), "rocket": (22, 3.4, 4), "missile": (24, 2.8, 4)}
# Bullets by weight: length and half width of their light in px
TRACERS = [(20, 1.1), (26, 1.4), (34, 1.9)]
LOOP_START = 40   # simulated frames before a loop has settled
LOOP_BLEND = 6    # pictures that fade the end of a loop into its start

def sim_frames(effect):
    if effect["kind"] == "loop":
        return LOOP_START + (effect["frames"] + LOOP_BLEND) * 2
    return 36

def key(effect, layer):
    return f"{effect['id']}-{effect['animation']}-{layer['sim']}"
