/**
 * Pure helpers and high-resolution Canvas2D procedural art for farm wheat
 * fields, continuous ridge-and-furrow soil beds, 2x Retina 6-stage swaying
 * wheat canopies, harvested conical stooks, pasture props, and day/night
 * farm lighting (RA13).
 *
 * Geometry, neighbor masking, prop placement, and lighting math are 100%
 * deterministic (no Math.random(), no wall-clock timers). Texture generation
 * degrades gracefully to null in headless/JSDOM environments without Canvas2D.
 */

import { lerpColor } from "../game/dayNight.js";

/** Canvas pixel dimensions for 2x Retina wheat canopy sprites (48x48 core + 4px world bleed skirt). */
export const WHEAT_CANVAS_SIZE = 112;
export const WHEAT_CORE_PX = 96;
export const WHEAT_BLEED_PX = (WHEAT_CANVAS_SIZE - WHEAT_CORE_PX) / 2; // 8px -> 4 world px
export const WHEAT_DISPLAY_SCALE = 0.5;
export const WHEAT_STAGES = 6; // 0..4 growing, 5 cut stubble + stooks
export const WHEAT_VARIANTS = 3;

export const FIELD_PALETTES = Object.freeze({
    temperate: Object.freeze({
        verge: 0x4b5f33,
        soil: 0x5c442c,
        furrowDark: 0x3b2a19,
        furrowSun: 0x7b5d3c,
        pastureBase: 0x537a39,
        pastureEdge: 0x43662c,
        pastureTuft: 0x78ad48,
        pastureClover: 0x93be68,
        wornDirt: 0x6f593b,
        wornCore: 0x5a472e,
        fencePost: 0x6a492b,
        fencePostTop: 0x916b43,
        fenceRailMid: 0x8f6940,
        fenceRailHi: 0xb38a59,
        fenceRailLow: 0x47301b,
        waterDay: 0x4c9ec4,
        waterNight: 0x263f57,
        waterEdge: 0x86c7e2,
        hayBase: 0xc29330,
        hayHi: 0xe3ba52,
        hayDark: 0x7f5b19,
        rillColor: null
    }),
    desert: Object.freeze({
        verge: 0x8b754c,
        soil: 0x735636,
        furrowDark: 0x4b3620,
        furrowSun: 0x9a7850,
        pastureBase: 0x978550,
        pastureEdge: 0x7f6e40,
        pastureTuft: 0xa2a052,
        pastureClover: 0xb9ae68,
        wornDirt: 0x967c52,
        wornCore: 0x78613d,
        fencePost: 0x7d6141,
        fencePostTop: 0xa88a62,
        fenceRailMid: 0x9d8159,
        fenceRailHi: 0xc0a578,
        fenceRailLow: 0x564129,
        waterDay: 0x3b9aa8,
        waterNight: 0x1f3d48,
        waterEdge: 0x80cdd8,
        hayBase: 0xc69d3c,
        hayHi: 0xe7c768,
        hayDark: 0x856620,
        rillColor: 0x3d8a96
    }),
    winter: Object.freeze({
        verge: 0xb9c5cc,
        soil: 0x524840,
        furrowDark: 0x312a25,
        furrowSun: 0x7d7670,
        pastureBase: 0xb4c2c7,
        pastureEdge: 0x98aab2,
        pastureTuft: 0x7e9283,
        pastureClover: 0xd9e3e8,
        wornDirt: 0x6f6860,
        wornCore: 0x564f47,
        fencePost: 0x5c4a3a,
        fencePostTop: 0xb8c2c8,
        fenceRailMid: 0x78624d,
        fenceRailHi: 0xcad4da,
        fenceRailLow: 0x382c22,
        waterDay: 0x5c8fa8,
        waterNight: 0x24364a,
        waterEdge: 0xb5d3e0,
        hayBase: 0xba9642,
        hayHi: 0xdcc06e,
        hayDark: 0x7b6024,
        rillColor: null
    })
});

function clamp01(value) {
    if (!Number.isFinite(value)) return 0;
    return Math.max(0, Math.min(1, value));
}

function detHash(a, b) {
    let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
}

/**
 * 8-neighbor connectivity mask for a tile belonging to `tileSet` (indexed by `ty * width + tx`).
 */
export function computeFieldTileMask(tileSet, width, tile) {
    const x = tile % width;
    const y = Math.floor(tile / width);
    const has = (dx, dy) => {
        const nx = x + dx;
        if (nx < 0 || nx >= width) return false;
        const ny = y + dy;
        if (ny < 0) return false;
        return tileSet.has(ny * width + nx);
    };
    return {
        n: has(0, -1),
        s: has(0, 1),
        w: has(-1, 0),
        e: has(1, 0),
        nw: has(-1, -1),
        ne: has(1, -1),
        sw: has(-1, 1),
        se: has(1, 1)
    };
}

/**
 * Opacity multiplier (0..1) for directional sun shadows on fields, stooks, fences, and troughs.
 * Smoothly vanishes to 0 at night so nothing casts impossible noon shadows under moonlight.
 */
export function farmSunShadowAlpha(clock) {
    if (!clock) return 1;
    if (clock.sunlight >= 1) return 1;
    if (clock.sunlight <= 0.05) return 0;
    return clamp01((clock.sunlight - 0.05) / 0.95);
}

/**
 * Tint multiplier for ground-level field soil and pasture beds under `clock` and per-tile light.
 */
export function farmGroundTintAt(clock, tileLight = 1, lanternProximity = 0) {
    if (!clock || clock.sunlight >= 1) return 0xffffff;
    const unlit = lerpColor(0x465874, 0x5c708e, clock.clearMoon ?? 0);
    const lit = 0xc9a374;
    const rawLit = clamp01((tileLight - clock.ambientLight) / Math.max(0.08, 0.9 - clock.ambientLight));
    const localLit = clamp01(Math.max(lanternProximity, rawLit * 0.42));
    const darkTint = lerpColor(unlit, lit, localLit);
    return lerpColor(darkTint, 0xffffff, clock.sunlight);
}

/**
 * Tint multiplier for upright crop stalks, stooks, fences, troughs, and hay racks.
 * Outer field rows drop cleanly into deep moonlit blue-slate while tiles right next
 * to glowing barn windows, glasshouses, or the gatepost lantern catch warm amber spill.
 */
export function farmPropTintAt(clock, tileLight = 1, lanternProximity = 0) {
    if (!clock || clock.sunlight >= 1) return 0xffffff;
    const unlit = lerpColor(0x43536d, 0x5a6e8d, clock.clearMoon ?? 0);
    const lit = 0xdcb47e;
    const rawLit = clamp01((tileLight - clock.ambientLight) / Math.max(0.08, 0.9 - clock.ambientLight));
    const localLit = clamp01(Math.max(lanternProximity, rawLit * 0.34));
    const darkTint = lerpColor(unlit, lit, localLit);
    return lerpColor(darkTint, 0xffffff, clock.sunlight);
}

/**
 * Brightness of warm pasture gatepost storm lanterns (0 by day, 1 at midnight).
 */
export function gateLanternAlpha(clock) {
    if (!clock || clock.sunlight >= 0.85) return 0;
    return clamp01((0.85 - clock.sunlight) / 0.75);
}

/**
 * Deterministically choose pasture tiles for a watering trough, a hay fodder rack,
 * and (on large Tier 3 ranches) a secondary feed bunk. Never blocks the open gate tile.
 */
export function pickPastureProps(penTiles = [], gate = null, width = 1) {
    if (!Array.isArray(penTiles) || penTiles.length === 0) return { trough: null, hay: null, bunk: null };
    const gateInside = gate?.inside ?? -1;
    const insideSet = new Set(penTiles);
    const usable = penTiles.filter((t) => t !== gateInside).sort((a, b) => a - b);
    if (usable.length === 0) return { trough: null, hay: null, bunk: null };

    const coords = (t) => ({ x: t % width, y: Math.floor(t / width) });
    const dist = (a, b) => {
        const ca = coords(a);
        const cb = coords(b);
        return Math.hypot(ca.x - cb.x, ca.y - cb.y);
    };
    const isEdge = (t) => {
        const { x, y } = coords(t);
        return !insideSet.has((y - 1) * width + x)
            || !insideSet.has((y + 1) * width + x)
            || (x === 0 || !insideSet.has(y * width + (x - 1)))
            || (x + 1 >= width || !insideSet.has(y * width + (x + 1)));
    };

    // Prefer a southern/eastern interior-adjacent tile for the trough, away from the gate
    const edgeUsable = usable.filter(isEdge);
    const troughPool = edgeUsable.length > 0 ? edgeUsable : usable;
    const trough = troughPool[Math.floor(troughPool.length * 0.25)] ?? usable[0];

    let hay = null;
    let bestHayDist = -1;
    for (const tile of usable) {
        if (tile === trough) continue;
        const d = dist(tile, trough) + (gateInside >= 0 ? dist(tile, gateInside) * 0.35 : 0);
        if (d > bestHayDist) {
            bestHayDist = d;
            hay = tile;
        }
    }

    let bunk = null;
    if (penTiles.length >= 20) {
        let bestBunkScore = -1;
        for (const tile of usable) {
            if (tile === trough || tile === hay) continue;
            const dMin = Math.min(dist(tile, trough), hay !== null ? dist(tile, hay) : 99);
            if (dMin > bestBunkScore) {
                bestBunkScore = dMin;
                bunk = tile;
            }
        }
    }

    return { trough, hay, bunk };
}

function drawCanvasStook(ctx, cx, cy, scale, tilt, isShadow) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    if (isShadow) {
        ctx.fillStyle = "rgba(18, 16, 12, 0.36)";
        ctx.beginPath();
        ctx.ellipse(5.5 * scale, 4.5 * scale, 10.5 * scale, 5.2 * scale, 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
    }

    // Back golden cone body
    const grad = ctx.createLinearGradient(-8 * scale, -12 * scale, 9 * scale, 6 * scale);
    grad.addColorStop(0, "#F5CB42");
    grad.addColorStop(0.45, "#D9A11E");
    grad.addColorStop(1, "#8A5E10");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -14 * scale);
    ctx.quadraticCurveTo(-8.5 * scale, -4 * scale, -9.5 * scale, 6 * scale);
    ctx.quadraticCurveTo(0, 8.8 * scale, 9.5 * scale, 6 * scale);
    ctx.quadraticCurveTo(8.5 * scale, -4 * scale, 0, -14 * scale);
    ctx.closePath();
    ctx.fill();

    // Subtle stalk fan lines
    for (let i = -3; i <= 3; i++) {
        ctx.strokeStyle = i < 0 ? "rgba(255, 240, 155, 0.55)" : "rgba(92, 58, 8, 0.42)";
        ctx.lineWidth = 1.15 * scale;
        ctx.beginPath();
        ctx.moveTo(i * 0.7 * scale, -12 * scale);
        ctx.quadraticCurveTo(i * 1.9 * scale, -2 * scale, i * 2.5 * scale, 6.2 * scale);
        ctx.stroke();
    }

    // Dark hemp twine waist band
    ctx.strokeStyle = "#5B3B1E";
    ctx.lineWidth = 2.0 * scale;
    ctx.beginPath();
    ctx.moveTo(-5.2 * scale, -3.2 * scale);
    ctx.quadraticCurveTo(0, -1.6 * scale, 5.2 * scale, -3.2 * scale);
    ctx.stroke();

    // Bearded wheat crest highlight
    ctx.fillStyle = "#FEF08A";
    ctx.beginPath();
    ctx.ellipse(-1.2 * scale, -12.6 * scale, 3.2 * scale, 2.0 * scale, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawWheatCanopyCanvas(ctx, stage, variant) {
    const s = WHEAT_CANVAS_SIZE;
    const pad = WHEAT_BLEED_PX;
    const seed = stage * 97 + variant * 313 + 17;
    ctx.clearRect(0, 0, s, s);

    if (stage === 5) {
        // Subtle harvester tyre ruts along the cut soil
        ctx.strokeStyle = "rgba(42, 30, 18, 0.24)";
        ctx.lineWidth = 6;
        for (const ty of [pad + 26, pad + 68]) {
            ctx.beginPath();
            ctx.moveTo(pad - 2, ty);
            ctx.lineTo(s - pad + 2, ty);
            ctx.stroke();
        }
        // Crisp short golden stubble rows
        for (let row = 0; row < 6; row++) {
            const ry = pad + 8 + row * 16;
            for (let col = 0; col < 14; col++) {
                const idx = row * 19 + col;
                const sx = pad + 3 + col * 6.8 + (detHash(idx, seed + 11) - 0.5) * 2.4;
                const sy = ry + (detHash(idx, seed + 23) - 0.5) * 2.0;
                const h = 3.2 + detHash(idx, seed + 37) * 3.0;
                const lean = (detHash(idx, seed + 41) - 0.5) * 2.2;
                ctx.strokeStyle = idx % 3 === 0 ? "#D5AE52" : "#B88C34";
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(sx, sy);
                ctx.lineTo(sx + lean, sy - h);
                ctx.stroke();
            }
        }
        // Two or three conical harvested wheat stooks
        const spots = variant === 0
            ? [[34, 42, 1.0, -0.06], [76, 66, 0.94, 0.08]]
            : variant === 1
                ? [[46, 36, 0.92, 0.05], [78, 52, 1.0, -0.05], [34, 78, 0.88, 0.07]]
                : [[56, 54, 1.05, -0.03], [30, 68, 0.84, 0.09]];
        for (const [cx, cy, sc, tilt] of spots) drawCanvasStook(ctx, cx, cy, sc, tilt, false);
        return;
    }

    if (stage === 0) {
        // Newly drilled seedling rows poking through loam
        for (let row = 0; row < 6; row++) {
            const ry = pad + 8 + row * 16;
            for (let col = 0; col < 14; col++) {
                const idx = row * 17 + col;
                const sx = pad + 2 + col * 6.9 + (detHash(idx, seed + 3) - 0.5) * 2.2;
                const sy = ry + (detHash(idx, seed + 7) - 0.5) * 1.8;
                const h = 4.2 + detHash(idx, seed + 13) * 3.6;
                const lean = (detHash(idx, seed + 19) - 0.5) * 2.4;
                ctx.strokeStyle = idx % 2 === 0 ? "#5AA542" : "#77C455";
                ctx.lineWidth = 1.7;
                ctx.beginPath();
                ctx.moveTo(sx, sy);
                ctx.quadraticCurveTo(sx + lean * 0.4, sy - h * 0.5, sx + lean, sy - h);
                ctx.stroke();
            }
        }
        return;
    }

    // Stages 1..4: natural earthy-toned rows (avoid neon yellow carpet contrast)
    const config = [
        null,
        { rows: 6, cols: 14, h: 10, lean: 1.4, stemA: "#3D732E", stemB: "#55943F", ear: null, earHi: null, rootAlpha: 0.16 },
        { rows: 6, cols: 15, h: 14, lean: 2.0, stemA: "#316325", stemB: "#4C8737", ear: "#6A9E44", earHi: null, rootAlpha: 0.22 },
        { rows: 7, cols: 15, h: 18, lean: 2.8, stemA: "#657428", stemB: "#8B9534", ear: "#B8A53A", earHi: "#CEC164", rootAlpha: 0.25 },
        { rows: 7, cols: 16, h: 20, lean: 3.4, stemA: "#7A581B", stemB: "#A87E26", ear: "#C49730", earHi: "#DBB654", rootAlpha: 0.26 }
    ][stage];

    for (let row = 0; row < config.rows; row++) {
        const ry = pad + 5 + (row / (config.rows - 1)) * (WHEAT_CORE_PX - 10);
        // Subtle furrow-base occlusion beneath stalks
        ctx.fillStyle = `rgba(28, 22, 12, ${config.rootAlpha})`;
        ctx.fillRect(pad + 1, ry - 1.2, WHEAT_CORE_PX - 2, 3.2);

        for (let col = 0; col < config.cols; col++) {
            const idx = row * 31 + col;
            const jitterX = (detHash(idx, seed + 5) - 0.5) * 4.8;
            const jitterY = (detHash(idx, seed + 9) - 0.5) * 4.2;
            const sx = pad + 2 + (col / (config.cols - 1)) * (WHEAT_CORE_PX - 4) + jitterX;
            const sy = ry + jitterY;
            const h = config.h + detHash(idx, seed + 17) * 5.5;
            const lean = config.lean + (detHash(idx, seed + 29) - 0.44) * 3.4;

            ctx.strokeStyle = (idx + variant) % 2 === 0 ? config.stemA : config.stemB;
            ctx.lineWidth = stage >= 3 ? 1.9 : 1.7;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(sx + lean * 0.42, sy - h * 0.52, sx + lean, sy - h);
            ctx.stroke();

            if (config.ear) {
                const ex = sx + lean;
                const ey = sy - h;
                ctx.fillStyle = idx % 3 === 0 && config.earHi ? config.earHi : config.ear;
                ctx.beginPath();
                ctx.ellipse(ex, ey, stage === 4 ? 2.2 : 1.9, stage === 4 ? 4.4 : 3.6, lean * 0.055, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    if (stage === 4) {
        // Gentle golden variation across ripe ears (subtle, natural harvest ochre)
        const sheen = ctx.createRadialGradient(s * 0.46, s * 0.44, 6, s * 0.5, s * 0.5, s * 0.40);
        sheen.addColorStop(0, "rgba(226, 188, 92, 0.14)");
        sheen.addColorStop(1, "rgba(226, 188, 92, 0)");
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, s, s);
    }
}

function drawStookShadowCanvas(ctx, variant) {
    const s = WHEAT_CANVAS_SIZE;
    ctx.clearRect(0, 0, s, s);
    const spots = variant === 0
        ? [[34, 42, 1.0, -0.06], [76, 66, 0.94, 0.08]]
        : variant === 1
            ? [[46, 36, 0.92, 0.05], [78, 52, 1.0, -0.05], [34, 78, 0.88, 0.07]]
            : [[56, 54, 1.05, -0.03], [30, 68, 0.84, 0.09]];
    for (const [cx, cy, sc, tilt] of spots) drawCanvasStook(ctx, cx, cy, sc, tilt, true);
}

function makeCanvasTexture(PIXI, paintFn) {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = WHEAT_CANVAS_SIZE;
    canvas.height = WHEAT_CANVAS_SIZE;
    let ctx = null;
    try {
        ctx = canvas.getContext("2d");
    } catch {
        ctx = null;
    }
    if (!ctx || typeof ctx.quadraticCurveTo !== "function") return null;
    paintFn(ctx);
    const source = new PIXI.CanvasSource({ resource: canvas, scaleMode: "linear" });
    return new PIXI.Texture({ source });
}

/**
 * Create a cached set of 2x Retina wheat textures (`stages[0..5][0..2]` + `stookShadows[0..2]`).
 * Returns null if running without a real Canvas2D context (e.g. JSDOM mock tests).
 */
export function createWheatCanopyTextures(PIXI) {
    if (!PIXI?.CanvasSource || !PIXI?.Texture) return null;
    const stages = [];
    for (let stage = 0; stage < WHEAT_STAGES; stage++) {
        const variants = [];
        for (let v = 0; v < WHEAT_VARIANTS; v++) {
            const tex = makeCanvasTexture(PIXI, (ctx) => drawWheatCanopyCanvas(ctx, stage, v));
            if (!tex) return null;
            variants.push(tex);
        }
        stages.push(variants);
    }
    const stookShadows = [];
    for (let v = 0; v < WHEAT_VARIANTS; v++) {
        const tex = makeCanvasTexture(PIXI, (ctx) => drawStookShadowCanvas(ctx, v));
        if (!tex) return null;
        stookShadows.push(tex);
    }
    return {
        stages,
        stookShadows,
        destroy() {
            for (const row of stages) {
                for (const tex of row) {
                    tex.source?.destroy?.();
                    tex.destroy?.(false);
                }
            }
            for (const tex of stookShadows) {
                tex.source?.destroy?.();
                tex.destroy?.(false);
            }
        }
    };
}
