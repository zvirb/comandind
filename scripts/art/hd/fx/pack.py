"""Turns rendered effects into art/shared/<id>/<animation>.png strips with a sprite.json.

python pack.py <work folder>   (needs pillow, numpy and the pngquant command)
"""
import glob, json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageFilter
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import catalog, flashes

work = sys.argv[1]
art = os.path.join(here, "../../../../art/shared")
SMOKE = 0.6  # DS16: how solid smoke may be once the fire is out


def ramp(a, b, v):
    t = min(1, max(0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)


def load(effect):
    files = sorted(glob.glob(os.path.join(work, "frames", f"{effect['id']}-{effect['animation']}", "*.png")))
    frames = []
    for file in files:
        a = np.asarray(Image.open(file).convert("RGBA")).astype(float) / 255
        frames.append(np.dstack([a[..., :3] * a[..., 3:], a[..., 3]]))  # colour already times alpha
    return frames


def flash(f, strength):
    """The pale core of the first moments. It fades to the edge, so it stays under 55% of the radius (DS16)."""
    alpha = f[..., 3]
    wide = float(max(2, np.sqrt((alpha > 0.5).sum()) * 0.28))
    soft = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(wide))) / 255
    core = (np.clip((soft - 0.45) / 0.45, 0, 1) * strength * alpha)[..., None]
    pale = np.array([1, 0.96, 0.8])
    return np.dstack([f[..., :3] * (1 - core) + pale * core * alpha[..., None], alpha])


def deepen(f):
    """More difference between the hot folds and the cooler bulges of a fireball, and no pink."""
    alpha = np.maximum(f[..., 3], 0.004)
    r, g, b = (f[..., c] / alpha for c in range(3))
    burning = np.clip((r - b) * 2 - 0.3, 0, 1)
    red = np.clip(r * (0.72 + 0.75 * g), 0, 1)
    green = np.clip((g - 0.4) * 1.9 + 0.42, 0, 1) * np.clip(r * 1.1, 0, 1)
    fire = np.dstack([red, green, np.clip(green * 0.55 - 0.1, 0, 1)])
    mixed = np.dstack([r, g, b]) * (1 - burning[..., None]) + fire * burning[..., None]
    return np.dstack([mixed * f[..., 3:], f[..., 3]])


def finish_blast(frames, animation="ground-small-1"):
    """Apply GV151 curve: white-yellow core for first 2 frames, immediate breakup into dark smoke."""
    out = []
    for i, f in enumerate(frames):
        if i < 2:
            f = flash(f, (1.0, 0.82)[i])
        else:
            f = deepen(f)
            # Suppress prolonged flat orange/red phase so smoke takes over immediately (GV151)
            fade = max(0.0, 1.0 - (i - 1) * (0.45 if "small" in animation else 0.35))
            alpha = f[..., 3:4]
            lum = (f[..., 0:1] * 0.299 + f[..., 1:2] * 0.587 + f[..., 2:3] * 0.114) * 0.55
            soot = np.concatenate([lum, lum * 0.94, lum * 0.90], axis=2)
            f = np.concatenate([f[..., :3] * fade + soot * (1.0 - fade), alpha], axis=2)
        u = i / (len(frames) - 1)
        burning = np.clip((f[..., 0] - f[..., 2]) * 2.2, 0, 1)
        solid = 0.88 + (SMOKE - 0.88) * ramp(0.45, 0.75, u)
        out.append(f * ((solid + (1 - solid) * burning) * (1 - 0.55 * ramp(0.75, 1, u)))[..., None])
    if min((f[..., 3] > 0.1).sum() for f in out) < 60:  # nothing left to see at the end
        return finish_blast(frames[:-1], animation)
    return out


def finish_shot(frames, effect, count):
    """Gun smoke, thinner than that of an explosion, with the flame over its first moments."""
    out = []
    size = round(effect["px"] * catalog.VIEW)
    y, x = (np.mgrid[0:size, 0:size] + 0.5) / size * 2 - 1
    near = np.clip((0.93 - np.maximum(np.hypot(x, y * 0.8), np.abs(x))) / 0.4, 0, 1)[..., None]  # gone before it meets the wall of its box
    for i in range(count):
        f = np.zeros((size, size, 4))
        if frames:
            u = i / (count - 1)
            f = frames[i] * near
            f[..., :3] = np.minimum(f[..., :3] * 1.4, f[..., 3:])  # powder smoke is pale
            f = f * (0.58 * (1 - 0.8 * ramp(0.35, 1, u)))
        if effect["id"] == "fx-muzzle-flash" and i < 3:
            f = flashes.over(flashes.muzzle(effect["animation"][:-2], effect["layers"][0]["seed"] if frames else effect["seed"], i, size, effect["px"]), f)
        out.append(f)
    return out if not frames or (out[-1][..., 3] > 0.06).sum() > 12 else finish_shot(frames[:-1], effect, count - 1)


def shells():
    """Shells with what burns behind them, and the light of bullets."""
    size, strips = catalog.FRAME["fx-projectiles"], {}
    for name in catalog.SHELLS:
        a = np.asarray(Image.open(os.path.join(work, "shells", f"{name}.png")).convert("RGBA")).astype(float) / 255
        body = flashes.shrink(np.dstack([a[..., :3] * a[..., 3:], a[..., 3]]))
        length, half, count = catalog.TAILS.get(name, (0, 0, 1))
        tail = -catalog.SHELLS[name][1] / 2
        strips[name] = [flashes.over(body, flashes.jet(size, tail + 1.5, length, half, 50 + i)) if length else body for i in range(count)]
    strips["tracer"] = [flashes.tracers(size, *weight) for weight in catalog.TRACERS]
    return strips


def flame_colours(f):
    """Dark red where a flame is thin, then orange, with a pale core only where it is thickest (DS16)."""
    alpha = np.clip(f[..., 3] * 1.25, 0, 1)
    thick = f[..., 1] ** 1.3
    stops = [0, 0.18, 0.45, 0.75, 1]
    ramp = np.dstack([np.interp(thick, stops, c) for c in ((0.6, 0.93, 1, 1, 1), (0.07, 0.24, 0.48, 0.74, 0.92), (0.01, 0.03, 0.08, 0.26, 0.6))])
    return np.dstack([ramp * alpha[..., None], alpha])


def finish_loop(frames, count, smoke):
    blend = catalog.LOOP_BLEND
    out = []
    for i in range(count):
        f = frames[i]
        if i < blend:  # the end fades into the start
            w = (i + 1) / (blend + 1)
            f = f * w + frames[count + i] * (1 - w)
        h, w = f.shape[:2]
        x, y = np.arange(w), np.arange(h)[:, None]
        edge = np.clip(np.minimum(x, w - 1 - x) / 8, 0, 1) * np.clip(y / (h * (0.3 if smoke else 0.1)), 0, 1) * np.clip((h - 1 - y) / 5, 0, 1)
        out.append(f * (edge * (SMOKE if smoke else 1))[..., None])
    return out


def to_image(f):
    alpha = f[..., 3:]
    colour = np.where(alpha > 0.004, f[..., :3] / np.maximum(alpha, 0.004), 0)
    rgba = np.dstack([colour, np.where(alpha > 0.03, alpha, 0)])
    return (np.clip(rgba, 0, 1) * 255).round().astype(np.uint8)


def glow():
    """A soft round light; the game tints it and adds it to what is below."""
    y, x = np.mgrid[0:128, 0:128]
    far = np.hypot(x - 63.5, (y - 63.5)) / 63.5
    light = np.clip(1 - far, 0, 1) ** 2.2
    return [np.dstack([light, light, light, light])]


sprites = {}
for effect in catalog.EFFECTS:
    frames = load(effect)
    if not frames and effect["layers"]:
        print("not rendered yet:", effect["id"], effect["animation"])
        continue
    sprite = sprites.setdefault(effect["id"], {"animations": {}, "boxes": {}})
    if effect["kind"] == "loop":
        if effect["id"] == "fx-fire":
            frames = [flame_colours(f) for f in frames]
        frames = finish_loop(frames, effect["frames"], effect["id"] == "fx-damage-smoke")
        sprite.update(size=effect["size"], anchor=[0.5, 0.85], displayScale=0.75)
        about = {"frames": len(frames), "fps": effect["fps"], "loop": True}
        offset = (0, 0)
    else:
        blast = effect["id"] == "fx-explosions"
        frames = finish_blast(frames, effect["animation"]) if blast else finish_shot(frames, effect, effect["frames"])
        size, ground = frames[0].shape[0], 0.5 if effect.get("middle") else 0.66
        box, anchor = catalog.FRAME[effect["id"]], 0.66 if blast else 0.5
        sprite.update(size=[box] * 2, anchor=[0.5, anchor])
        clear = effect["ms"] / 1000 if "ms" in effect else {12: 0.5, 24: 0.9, 44: 1.4, 84: 2.2}[effect["radius"]]
        about = {"frames": len(frames), "fps": round(len(frames) / clear, 2), "loop": False}
        offset = (round(box / 2 - size / 2), round(box * anchor - size * ground))
    sprite["animations"][effect["animation"]] = about
    sprite.setdefault("strips", {})[effect["animation"]] = (np.stack([to_image(f) for f in frames]), offset)

if "fx-explosions" in sprites:
    sprites["fx-explosions"]["animations"]["glow"] = {"frames": 1, "fps": 1, "loop": False}
    sprites["fx-explosions"]["strips"]["glow"] = (np.stack([to_image(f) for f in glow()]), (112, round(352 * 0.66) - 64))

if "fx-projectiles" in sprites:
    for name, frames in shells().items():
        sprites["fx-projectiles"]["animations"][name] = {"frames": len(frames), "fps": 12, "loop": name in catalog.TAILS}
        sprites["fx-projectiles"]["strips"][name] = (np.stack([to_image(f) for f in frames]), (0, 0))

# Arcs and beams belong to 2050 and are still drawn by code (scripts/art/fxArcs.js)
for id, name in (("fx-muzzle-flash", "arc"), ("fx-projectiles", "arc-beam")):
    if id in sprites:
        sprites[id]["animations"][name] = {"frames": 2, "fps": 12, "loop": name == "arc-beam"}

for id, sprite in sprites.items():
    folder = os.path.join(art, id)
    os.makedirs(folder, exist_ok=True)
    for old in glob.glob(os.path.join(folder, "*.png")):
        os.remove(old)
    boxes = {}
    for name, (stack, (dx, dy)) in sprite["strips"].items():
        used = stack[..., 3].max(axis=0) > 0
        ys, xs = np.where(used.any(axis=1))[0], np.where(used.any(axis=0))[0]
        top, bottom, left, right = ys[0], ys[-1] + 1, xs[0], xs[-1] + 1
        cut = stack[:, top:bottom, left:right]
        file = os.path.join(folder, f"{name}.png")
        Image.fromarray(np.concatenate(list(cut), axis=1)).save(file)
        subprocess.run(["pngquant", "--force", "--strip", "--speed", "1", "--output", file, "256", file], check=True)
        boxes[name] = [int(left + dx), int(top + dy), int(right - left), int(bottom - top)]
    about = {k: sprite[k] for k in ("size", "anchor", "displayScale") if k in sprite}
    about.update(facings=1, team=False, animations=sprite["animations"])
    json.dump(about, open(os.path.join(folder, "sprite.json"), "w"), indent=2)
    # Where each strip's pictures sit in the frame: x, y, width, height
    json.dump(boxes, open(os.path.join(folder, "strips.json"), "w"), indent=2)
    print(id, len(boxes), "strips")
