/**
 * DS11 selection visuals and DS12 world feedback, drawn into a PIXI.Graphics.
 * Each function only adds shapes, so a caller can keep one Graphics per layer
 * and clear it every frame. Coordinates are world px at 1.0x zoom.
 */
import { MARKER } from "../../theme/motion.js";
import { SIZE_CLASSES, TILE, healthToken } from "../../theme/art.js";
import { PIXI_COLORS } from "../../theme/pixi.js";

const HALO = PIXI_COLORS["color-void"].color;
const token = (name) => PIXI_COLORS[name].color;
const RING_FLATTEN = 0.62;

/** Point on a flattened circle; angle in radians clockwise from the right. */
const onRing = (x, y, rx, ry, angle) => [x + Math.cos(angle) * rx, y + Math.sin(angle) * ry];

function dashedEllipse(g, x, y, rx, ry, dashes, offset = 0) {
    const step = (Math.PI * 2) / dashes;
    for (let i = 0; i < dashes; i++) {
        const from = (i + offset) * step;
        g.moveTo(...onRing(x, y, rx, ry, from));
        for (let k = 1; k <= 4; k++) g.lineTo(...onRing(x, y, rx, ry, from + (step * 0.6 * k) / 4));
    }
}

/** Split a line into dash segments; returns [[x1, y1, x2, y2], ...]. */
export function dashes(x1, y1, x2, y2, on = 8, off = 6, offset = 0) {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (!length) return [];
    const at = (d) => [x1 + ((x2 - x1) * d) / length, y1 + ((y2 - y1) * d) / length];
    const out = [];
    for (let d = (offset % (on + off)) - (on + off); d < length; d += on + off) {
        const from = Math.max(0, d);
        const to = Math.min(length, d + on);
        if (to > from) out.push([...at(from), ...at(to)]);
    }
    return out;
}

/** mode: "selected", "hover", "enemy" (dashed) or "ally" (dashed). */
export function drawSelectionRing(g, x, y, sizeClass, mode = "selected") {
    const { rx, ry, stroke } = SIZE_CLASSES[sizeClass];
    const dashed = mode === "enemy" || mode === "ally";
    const color = token({ enemy: "signal-attack", ally: "signal-ally" }[mode] || "signal-select");
    const alpha = mode === "hover" ? 0.55 : 1;
    const ring = () => (dashed || sizeClass === "air" || sizeClass === "bomber"
        ? dashedEllipse(g, x, y, rx, ry, 12) : g.drawEllipse(x, y, rx, ry));
    g.lineStyle(stroke + 2, HALO, 0.72 * alpha);
    ring();
    g.lineStyle(stroke, color, alpha);
    ring();
    if (sizeClass === "heavy") {
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            g.moveTo(x + dx * rx, y + dy * ry).lineTo(x + dx * (rx + 5), y + dy * (ry + 5));
        }
    }
    g.lineStyle(0);
}

/** Corner brackets round a building footprint; x, y is its top left corner. */
export function drawBuildingBrackets(g, x, y, tilesWide, tilesHigh, mode = "selected") {
    const w = tilesWide * TILE;
    const h = tilesHigh * TILE;
    const arm = 10;
    const color = token(mode === "enemy" ? "signal-attack" : "signal-select");
    for (const [width, c, a] of [[4.5, HALO, 0.72], [2.5, color, mode === "hover" ? 0.55 : 1]]) {
        g.lineStyle(width, c, a);
        for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x + w, y + h, -1, -1], [x, y + h, 1, -1]]) {
            g.moveTo(cx + sx * arm, cy).lineTo(cx, cy).lineTo(cx, cy + sy * arm);
        }
    }
    g.lineStyle(0);
}

/** Bar centred on x with its top at y. */
export function drawBar(g, x, y, width, height, fraction, name = healthToken(fraction)) {
    const left = Math.round(x - width / 2);
    const f = Math.min(1, Math.max(0, fraction));
    g.lineStyle(0);
    g.beginFill(token("status-hp-track")).drawRect(left - 1, y - 1, width + 2, height + 2).endFill();
    if (f > 0) g.beginFill(token(name)).drawRect(left, y, Math.max(1, Math.round(width * f)), height).endFill();
}

export function drawHealthBar(g, x, y, sizeClass, fraction) {
    const { barWidth, barHeight, barOffset } = SIZE_CLASSES[sizeClass];
    drawBar(g, x, y - barOffset, barWidth, barHeight, fraction);
}

/** Dark plate for the group number; put a font-micro text on its centre. */
export function drawGroupPlate(g, x, y) {
    g.lineStyle(1, 0x525c50).beginFill(0x151916).drawRect(x - 6.5, y - 6.5, 13, 13).endFill().lineStyle(0);
}

function star(x, y, r) {
    return Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const d = i % 2 ? r * 0.45 : r;
        return [x + Math.cos(a) * d, y + Math.sin(a) * d];
    }).flat();
}

/** Rank 1-5 (Q27), right-aligned at x: chevrons, then a star. */
export function drawRankPips(g, x, y, rank) {
    const gold = token("signal-vet-pip");
    const chevrons = rank >= 5 ? 0 : rank === 4 ? 1 : rank;
    if (rank >= 5) g.lineStyle(0).beginFill(gold, 0.25).drawCircle(x - 5, y, 9).endFill();
    if (rank >= 4) g.lineStyle(1, HALO).beginFill(gold).drawPolygon(star(x - 5, y, rank >= 5 ? 6.5 : 5)).endFill();
    for (const [width, color] of [[4, HALO], [2, gold]]) {
        g.lineStyle(width, color);
        for (let i = 0; i < chevrons; i++) {
            const cy = rank === 4 ? y + 8 : y + 3 - i * 4;
            g.moveTo(x - 9, cy).lineTo(x - 5, cy - 3).lineTo(x - 1, cy);
        }
    }
    g.lineStyle(0);
}

/** How far a one-shot marker is: 0 at the click, 1 when it is gone. Reduced motion holds it still. */
export function markerProgress(kind, ageMs, reducedMotion = false) {
    const t = Math.min(1, Math.max(0, ageMs / MARKER[kind]));
    return { t, done: t >= 1, size: reducedMotion ? 0.5 : t };
}

/** Move and rally: a ring that closes in on the point. `size` runs 0 (wide) to 1 (closed). */
export function drawMoveMarker(g, x, y, size = 0.5, alpha = 1) {
    const r = 20 - 12 * size;
    for (const [width, color, a] of [[4, HALO, 0.6], [2, token("signal-move"), 1]]) {
        g.lineStyle(width, color, a * alpha).drawEllipse(x, y, r, r * RING_FLATTEN);
        for (const side of [-1, 1]) {
            g.moveTo(x + side * (r + 7), y - 4).lineTo(x + side * (r + 2), y).lineTo(x + side * (r + 7), y + 4);
        }
    }
    g.lineStyle(0).beginFill(token("signal-move"), alpha).drawEllipse(x, y, 3, 2).endFill();
}

/** Attack: a broken ring with four ticks pointing in, so it differs from move without colour. */
export function drawAttackMarker(g, x, y, rx = 28, size = 0.5, alpha = 1) {
    const r = rx + 8 * (1 - size);
    for (const [width, color, a] of [[5, HALO, 0.6], [2.5, token("signal-attack"), 1]]) {
        g.lineStyle(width, color, a * alpha);
        dashedEllipse(g, x, y, r, r * RING_FLATTEN, 4, 0.2);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            g.moveTo(x + dx * (r + 8), y + dy * (r * RING_FLATTEN + 8)).lineTo(x + dx * (r - 2), y + dy * (r * RING_FLATTEN - 2));
        }
    }
    g.lineStyle(0);
}

/** Order line through waypoints [[x, y], ...]. kind: "move", "attack" or "rally". */
export function drawOrderPath(g, points, { kind = "move", offset = 0 } = {}) {
    const color = kind === "attack" ? token("signal-attack") : kind === "rally" ? token("signal-move") : token("signal-waypoint");
    for (const [width, c, a] of [[4, HALO, 0.55], [2, color, 1]]) {
        g.lineStyle(width, c, a);
        for (let i = 1; i < points.length; i++) {
            const [on, off] = kind === "rally" ? [3, 5] : [8, 6];
            for (const [x1, y1, x2, y2] of dashes(...points[i - 1], ...points[i], on, off, offset)) g.moveTo(x1, y1).lineTo(x2, y2);
        }
    }
    g.lineStyle(1.5, HALO).beginFill(color);
    points.slice(1, -1).forEach(([x, y]) => g.drawPolygon([x, y - 5, x + 6, y, x, y + 5, x - 6, y]));
    g.endFill().lineStyle(0);
}

/** Flag planted at a rally point. */
export function drawRallyFlag(g, x, y) {
    for (const [width, color] of [[4, HALO], [2, token("signal-move")]]) {
        g.lineStyle(width, color).drawEllipse(x, y, 7, 7 * RING_FLATTEN).moveTo(x, y).lineTo(x, y - 24);
    }
    g.lineStyle(1.5, HALO).beginFill(token("signal-move")).drawPolygon([x, y - 25, x + 14, y - 20, x, y - 14]).endFill().lineStyle(0);
}

/**
 * Placement check per tile. cells: rows of true (free) or false (blocked).
 * Blocked tiles are hatched as well as red, so colour is never the only cue.
 */
export function drawPlacementGrid(g, x, y, cells) {
    cells.forEach((row, r) => row.forEach((free, c) => {
        const { color, alpha } = PIXI_COLORS[free ? "signal-place-ok" : "signal-place-bad"];
        const left = x + c * TILE;
        const top = y + r * TILE;
        g.lineStyle(1, color, 0.95).beginFill(color, alpha).drawRect(left + 1, top + 1, TILE - 2, TILE - 2).endFill();
        if (!free) {
            g.lineStyle(2, HALO, 0.6);
            for (let d = 12; d < TILE * 2; d += 14) {
                g.moveTo(left + Math.max(2, d - TILE + 2), top + Math.min(TILE - 2, d)).lineTo(left + Math.min(TILE - 2, d), top + Math.max(2, d - TILE + 2));
            }
        }
    }));
    g.lineStyle(0);
}

/** Range on the ground in tiles. kind: "weapon", "minimum" (dead zone), "sight" or "build". */
export function drawRangeCircle(g, x, y, tiles, kind = "weapon") {
    const r = tiles * TILE;
    const color = { weapon: token("signal-attack"), minimum: token("signal-attack"), sight: token("signal-waypoint"), build: token("signal-move") }[kind];
    if (kind === "weapon" || kind === "build") {
        g.lineStyle(0).beginFill(color, 0.07).drawCircle(x, y, r).endFill();
        g.lineStyle(3.5, HALO, 0.5).drawCircle(x, y, r).lineStyle(1.5, color, 0.9).drawCircle(x, y, r);
    } else {
        const count = Math.max(12, Math.round(r / (kind === "sight" ? 4 : 2)));
        g.lineStyle(3.5, HALO, 0.5);
        dashedEllipse(g, x, y, r, r, count);
        g.lineStyle(1.5, color, 0.9);
        dashedEllipse(g, x, y, r, r, count);
    }
    g.lineStyle(0);
}
