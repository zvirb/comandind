"""Muzzle flames, tracers and rocket jets: too fast and too small for the smoke solver, so they are computed here.

Everything points to the right and is drawn at SHARP times the size, then made smaller.
"""
import math
import numpy as np
from PIL import Image

SHARP = 4
# Directions a gun throws its flame: angle, length and half width, in flash lengths
FLAMES = {
    "ballistic": [(0, 1, 0.15), (0.75, 0.42, 0.07), (-0.8, 0.4, 0.07), (1.7, 0.26, 0.06), (-1.65, 0.28, 0.06)],
    "explosive-small": [(0, 1, 0.2), (0.5, 0.4, 0.09), (-0.5, 0.4, 0.09)],
    "explosive-heavy": [(0, 1, 0.21), (1.75, 0.62, 0.12), (-1.75, 0.62, 0.12), (0.45, 0.45, 0.1), (-0.45, 0.45, 0.1)],
    "rocket": [(math.pi, 1, 0.2), (math.pi + 0.35, 0.6, 0.11), (math.pi - 0.35, 0.6, 0.11), (0, 0.4, 0.13)],
    "flak": [(0.1, 0.95, 0.1), (-0.1, 0.95, 0.1), (0.9, 0.35, 0.07), (-0.9, 0.35, 0.07)],
}
HEAT = [0, 0.12, 0.3, 0.55, 0.8, 1]
FIRE = ((0.35, 0.72, 1, 1, 1, 1), (0.03, 0.14, 0.42, 0.72, 0.93, 1), (0, 0.01, 0.06, 0.24, 0.66, 0.93))


def noise(rng, height, width, cell):
    """Smooth noise from 0 to 1 with details down to a few pixels."""
    total, weight = np.zeros((height, width)), 0
    strength = 1.0
    while cell >= 2:
        small = rng.random((max(2, math.ceil(height / cell) + 1), max(2, math.ceil(width / cell) + 1)))
        big = Image.fromarray((small * 255).astype(np.uint8)).resize((width, height), Image.BICUBIC)
        total += np.asarray(big) / 255 * strength
        weight += strength
        strength, cell = strength * 0.55, cell / 2
    return total / weight


def burn(heat, solid=1.0):
    """Heat to colour: dark red, orange, then a pale core. Colour is already times alpha."""
    heat = np.clip(heat, 0, 1)
    alpha = np.clip(heat * 2.4, 0, 1) * solid
    return np.dstack([np.interp(heat, HEAT, c) * alpha for c in FIRE] + [alpha])


def shrink(f):
    h, w, c = f.shape
    return f.reshape(h // SHARP, SHARP, w // SHARP, SHARP, c).mean(axis=(1, 3))


def over(top, below):
    return top + below * (1 - top[..., 3:])


def muzzle(kind, seed, frame, size, px):
    """The flame of a gun: `frame` 0 is the fullest, 1 has left the barrel, 2 is the last glow."""
    rng = np.random.default_rng(seed)
    big, unit = size * SHARP, px * SHARP
    y, x = (np.mgrid[0:big, 0:big] - big / 2 + 0.5) / unit
    y = y * 1.12
    heat = np.zeros((big, big))
    bend = noise(rng, big, big, unit * 0.45) - 0.5
    for angle, length, half in FLAMES[kind]:
        angle += (rng.random() - 0.5) * 0.22
        length *= (1.02 + rng.random() * 0.3) * (1, 1.08, 1.05)[frame]
        along, across = x * math.cos(angle) + y * math.sin(angle), y * math.cos(angle) - x * math.sin(angle)
        u = along / length
        across = across + bend * 0.32 * np.clip(u, 0, 1)
        wide = half * (0.35 + 1.5 * np.sqrt(np.clip(u, 0, 1)) * (1 - 0.55 * np.clip(u, 0, 1)))
        body = np.exp(-(across / wide) ** 2 * 1.6)
        ends = np.clip((u + 0.05) / 0.08, 0, 1) * np.clip((1 - u) / 0.75, 0, 1) ** 0.7
        gone = np.clip((u - (-1, 0.12, 0.35)[frame]) / 0.25, 0, 1)  # it lets go of the barrel
        jet = body * ends * gone * (1.35, 0.95, 0.5)[frame]
        # Torn into tongues that are longer than they are wide
        tears = noise(rng, big, big, unit * 0.16)
        rows, columns = (np.clip((v + 2.1) / 4.2 * big, 0, big - 1).astype(int) for v in (across, along * 0.3))
        torn = np.clip((tears[rows, columns] - 0.5) * 3 + 0.5, 0, 1)
        heat = np.maximum(heat, jet - torn * np.clip(u * 1.4 + 0.12, 0, 1) * (0.8, 0.85, 0.5)[frame])
    if frame == 0:
        heat += np.exp(-((x - 0.06) ** 2 + y ** 2) / 0.006) * 0.7
    return shrink(burn(heat))


def jet(size, tail, length, half, seed, white=False):
    """The burning end of a shell or a rocket: it starts at `tail` and points to the left."""
    rng = np.random.default_rng(seed)
    big = size * SHARP
    y, x = (np.mgrid[0:big, 0:big] - big / 2 + 0.5) / SHARP
    u = (tail - x) / (length * (0.85 + rng.random() * 0.3))
    wide = half * (1.05 - 0.75 * np.clip(u, 0, 1))
    tears = noise(rng, big, big, half * SHARP * 1.2)
    rows, columns = np.arange(big)[:, None], (np.arange(big) * 0.35).astype(int)[None, :]
    torn = np.clip((tears[rows, columns] - 0.5) * 3 + 0.5, 0, 1)
    heat = np.exp(-(y / wide) ** 2 * 1.3) * np.clip((u + 0.03) / 0.05, 0, 1) * np.clip(1 - u, 0, 1) ** 0.6 * 1.25
    heat -= torn * np.clip(u * 1.2, 0, 1) * 0.7
    return shrink(burn(heat + (0.15 if white else 0) * (heat > 0.3)))


def tracers(size, length, half):
    """Three bullets as streaks of light: white hot at the front, thin and dim behind. The game adds them to what is below."""
    big = size * SHARP
    y, x = (np.mgrid[0:big, 0:big] - big / 2 + 0.5) / SHARP
    out = np.zeros((big, big, 4))
    for ahead, side in ((0.34, -1), (-0.06, 0.12), (-0.38, 0.95)):
        u = (x - (ahead + 0.5) * length) / -length  # 0 at the bullet, 1 at the end of its light
        fade = np.where(u < 0, np.exp(-(u * length / half) ** 2 * 1.5), np.clip(1 - u, 0, 1) ** 1.6)
        across = (y - side * half * 3.2) / half
        core, halo = np.exp(-across ** 2 * 3.5) * fade, np.exp(-(across / 2.6) ** 2) * fade * 0.4
        light = np.dstack([core + halo, core * 0.86 + halo * 0.55, core * 0.5 + halo * 0.12, np.clip(core + halo, 0, 1)])
        out = np.maximum(out, light)
    return shrink(np.clip(out, 0, 1))
