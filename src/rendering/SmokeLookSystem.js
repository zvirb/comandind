/**
 * Draws the smoke that lies on the battlefield (AB04): soft puffs that swell up, roll slowly and thin out at the end.
 * It only reads the match. Every puff follows from its patch and the time, so the smoke is right again after loading
 * and holds still in a paused match.
 */

import * as PIXI from "pixi.js";
import { System } from "../ecs/System.js";
import { smokePatchesOf } from "../ecs/combat/smoke.js";
import { STANDING_LAYER } from "./StandingLayerSystem.js";

const PUFFS = 16;
const SWELL_MS = 900;
const FADE_MS = 1800;
const TINTS = [0xf4f2ec, 0xe2e0da, 0xd0cec8];
const ART = 128; // px of a puff's picture
const VERSIONS = 4;
const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // spreads the puffs evenly over a circle

/** A soft, lumpy ball of smoke, lit from the top left like everything else. */
function paintPuff(seed, artSize = ART) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = artSize;
    const context = canvas.getContext("2d");
    if (!context) return null;
    let state = seed * 7919 + 17;
    const next = () => ((state = (Math.imul(state, 48271) >>> 0) % 2147483647) / 2147483647);
    const blob = (x, y, r, shade, alpha) => {
        const paint = context.createRadialGradient(x, y, 0, x, y, r);
        paint.addColorStop(0, `rgba(${shade},${shade},${shade},${alpha})`);
        paint.addColorStop(0.55, `rgba(${shade},${shade},${shade},${alpha * 0.55})`);
        paint.addColorStop(1, `rgba(${shade},${shade},${shade},0)`);
        context.fillStyle = paint;
        context.fillRect(x - r, y - r, 2 * r, 2 * r);
    };
    const middle = artSize / 2;
    blob(middle, middle, middle, 176, 0.75);
    for (let i = 0; i < 46; i++) {
        const angle = next() * Math.PI * 2;
        const out = Math.sqrt(next()) * artSize * 0.31;
        const r = artSize * (0.08 + next() * 0.1);
        const [x, y] = [middle + Math.cos(angle) * out, middle + Math.sin(angle) * out];
        blob(x + r * 0.25, y + r * 0.3, r, 140, 0.3);
        blob(x, y, r, 205 + Math.round(next() * 50), 0.42);
    }
    return PIXI.Texture.from(canvas);
}

/** Where puff `i` of a patch is, `now`: its middle, its size in px, and how solid it is. */
export function puffAt({ x, y, radiusPx, fromMs, untilMs, thick }, i, now, isStill = false, puffsCount = PUFFS) {
    const age = now - fromMs;
    const swell = 1 - (1 - Math.min(1, Math.max(0, age / SWELL_MS))) ** 3;
    const fade = Math.min(1, Math.max(0, (untilMs - now) / FADE_MS));
    const turn = i * GOLDEN + (isStill ? 0 : age / (9000 + i * 400));
    const out = Math.sqrt((i + 0.5) / Math.max(1, puffsCount)) * radiusPx * 0.86 * (0.25 + 0.75 * swell);
    const roll = isStill ? 0 : Math.sin(age / 1100 + i * 2.1);
    return {
        x: x + Math.cos(turn) * out,
        y: y + Math.sin(turn) * out * 0.9 - 10 * swell + roll * 4,
        size: radiusPx * (1.15 + (i % 4) * 0.12) * (0.35 + 0.65 * swell) * (1.25 - 0.25 * fade),
        alpha: (thick ? 0.4 : 0.14) * fade * Math.min(1, age / 250)
    };
}

export class SmokeLookSystem extends System {
    constructor(world, { application, reducedMotion = false, puffsPerPatch = PUFFS, artSize = ART }) {
        super(world);
        this.priority = 10.35;
        Object.assign(this, { application, reducedMotion });
        this.puffsPerPatch = Math.max(1, puffsPerPatch);
        this.artSize = Math.max(16, artSize);
        this.art = null;
        this.pictures = new Map(); // patch -> sprites
        this.stepSeconds = 0;
    }

    matchesEntity() {
        return false;
    }

    update(deltaTime) {
        this.stepSeconds = deltaTime;
    }

    add(patch) {
        const puffs = [];
        this.art ??= Array.from({ length: VERSIONS }, (_, seed) => paintPuff(seed + 1, this.artSize)).filter(Boolean);
        for (let i = 0; i < this.puffsPerPatch && this.art.length > 0; i++) {
            const texture = this.art[i % this.art.length];
            const puff = new PIXI.Sprite({ texture, eventMode: "none", tint: TINTS[i % TINTS.length] });
            puff.anchor.set(0.5);
            puff.rotation = ((i % 5) - 2) * 0.25; // little, so that the light still comes from the top left
            this.application.addToLayer(puff, STANDING_LAYER);
            puffs.push(puff);
        }
        this.pictures.set(patch, puffs);
        return puffs;
    }

    drop(patch) {
        for (const puff of this.pictures.get(patch)) puff.destroy();
        this.pictures.delete(patch);
    }

    render(interpolation = 1) {
        super.render(interpolation);
        if (this.destroyed) return;
        const now = this.world.simTimeMs + (interpolation - 1) * this.stepSeconds * 1000;
        const patches = new Set(smokePatchesOf(this.world));
        for (const patch of [...this.pictures.keys()]) if (!patches.has(patch)) this.drop(patch);
        for (const patch of patches) {
            const puffs = this.pictures.get(patch) ?? this.add(patch);
            puffs.forEach((puff, i) => {
                const { x, y, size, alpha } = puffAt(patch, i, now, this.reducedMotion, this.puffsPerPatch);
                puff.position.set(x, y);
                puff.scale.set(size / this.artSize);
                puff.alpha = alpha;
                puff.zIndex = y + patch.radiusPx * 0.4;
            });
        }
    }

    destroy() {
        for (const patch of [...this.pictures.keys()]) this.drop(patch);
        for (const texture of this.art ?? []) texture.destroy(true);
        super.destroy();
    }
}
