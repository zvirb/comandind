/**
 * DS11 selection visuals and DS12 world feedback, drawn into a PIXI.Graphics.
 * Each function only adds shapes, so a caller can keep one Graphics per layer
 * and clear it every frame. Coordinates are world px at 1.0x zoom.
 */
import { MARKER } from "../../theme/motion.js";
import { RING_ALPHA, RING_HALO_ALPHA, SIZE_CLASSES, TILE, barAlpha, healthToken } from "../../theme/art.js";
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
    const strength = mode === "hover" ? 0.55 : 1;
    const alpha = RING_ALPHA * strength;
    for (const line of [{ width: stroke + 2, color: HALO, alpha: RING_HALO_ALPHA * strength }, { width: stroke, color, alpha }]) {
        if (dashed || sizeClass === "air" || sizeClass === "bomber") dashedEllipse(g, x, y, rx, ry, 12);
        else g.ellipse(x, y, rx, ry);
        g.stroke(line);
    }
}

/** The sign over something that is being repaired: the plus of the repair cursor, or two bars while materials are missing. */
export function drawRepairBadge(g, x, y, waiting = false) {
    const color = token(waiting ? "status-power-warn" : "status-hp-high");
    g.circle(x, y, 11).fill({ color: HALO, alpha: 0.85 }).stroke({ width: 2, color });
    if (waiting) g.rect(x - 4, y - 5, 3, 10).rect(x + 1, y - 5, 3, 10).fill(color);
    else g.rect(x - 6, y - 1.5, 12, 3).rect(x - 1.5, y - 6, 3, 12).fill(color);
}

/** Corner brackets round a building footprint; x, y is its top left corner. */
export function drawBuildingBrackets(g, x, y, tilesWide, tilesHigh, mode = "selected") {
    const w = tilesWide * TILE;
    const h = tilesHigh * TILE;
    const arm = 10;
    const color = token(mode === "enemy" ? "signal-attack" : "signal-select");
    for (const [width, c, a] of [[4, HALO, RING_HALO_ALPHA], [2, color, mode === "hover" ? 0.55 : 0.85]]) {
        for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x + w, y + h, -1, -1], [x, y + h, 1, -1]]) {
            g.moveTo(cx + sx * arm, cy).lineTo(cx, cy).lineTo(cx, cy + sy * arm);
        }
        g.stroke({ width, color: c, alpha: a });
    }
}

/** Bar centred on x with its top at y. A full one is fainter. `edge` is the width of its dark frame. */
export function drawBar(g, x, y, width, height, fraction, name = healthToken(fraction), edge = 1) {
    const left = Math.round(x - width / 2);
    const f = Math.min(1, Math.max(0, fraction));
    const alpha = barAlpha(f);
    g.rect(left - edge, y - edge, width + 2 * edge, height + 2 * edge).fill({ color: token("status-hp-track"), alpha });
    if (f > 0) g.rect(left, y, Math.max(1, Math.round(width * f)), height).fill({ color: token(name), alpha });
}

export function drawHealthBar(g, x, y, sizeClass, fraction) {
    const { barWidth, barHeight, barOffset } = SIZE_CLASSES[sizeClass];
    drawBar(g, x, y - barOffset, barWidth, barHeight, fraction);
}

/** Dark plate for the group number; put a font-micro text on its centre. */
export function drawGroupPlate(g, x, y) {
    g.rect(x - 6.5, y - 6.5, 13, 13).fill(0x151916).stroke({ width: 1, color: 0x525c50 });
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
    if (rank >= 5) g.circle(x - 5, y, 9).fill({ color: gold, alpha: 0.25 });
    if (rank >= 4) {
        const pts = star(x - 5, y, rank >= 5 ? 6.5 : 5);
        if (typeof g.poly === "function") {
            g.poly(pts);
        } else {
            g.moveTo(pts[0], pts[1]);
            for (let i = 2; i < pts.length; i += 2) {
                g.lineTo(pts[i], pts[i + 1]);
            }
            g.lineTo(pts[0], pts[1]);
        }
        g.fill(gold).stroke({ width: 1, color: HALO });
    }
    if (!chevrons) return;
    for (const [width, color] of [[4, HALO], [2, gold]]) {
        for (let i = 0; i < chevrons; i++) {
            const cy = rank === 4 ? y + 8 : y + 3 - i * 4;
            g.moveTo(x - 9, cy).lineTo(x - 5, cy - 3).lineTo(x - 1, cy);
        }
        g.stroke({ width, color });
    }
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
        g.ellipse(x, y, r, r * RING_FLATTEN);
        for (const side of [-1, 1]) {
            g.moveTo(x + side * (r + 7), y - 4).lineTo(x + side * (r + 2), y).lineTo(x + side * (r + 7), y + 4);
        }
        g.stroke({ width, color, alpha: a * alpha });
    }
    g.ellipse(x, y, 3, 2).fill({ color: token("signal-move"), alpha });
}

/** Attack: a broken ring with four ticks pointing in, so it differs from move without colour. */
export function drawAttackMarker(g, x, y, rx = 28, size = 0.5, alpha = 1) {
    const r = rx + 8 * (1 - size);
    for (const [width, color, a] of [[5, HALO, 0.6], [2.5, token("signal-attack"), 1]]) {
        dashedEllipse(g, x, y, r, r * RING_FLATTEN, 4, 0.2);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            g.moveTo(x + dx * (r + 8), y + dy * (r * RING_FLATTEN + 8)).lineTo(x + dx * (r - 2), y + dy * (r * RING_FLATTEN - 2));
        }
        g.stroke({ width, color, alpha: a * alpha });
    }
}

/** Order line through waypoints [[x, y], ...]. kind: "move", "attack" or "rally". */
export function drawOrderPath(g, points, { kind = "move", offset = 0 } = {}) {
    const color = kind === "attack" ? token("signal-attack") : kind === "rally" ? token("signal-move") : token("signal-waypoint");
    for (const [width, c, a] of [[4, HALO, 0.55], [2, color, 1]]) {
        for (let i = 1; i < points.length; i++) {
            const [on, off] = kind === "rally" ? [3, 5] : [8, 6];
            for (const [x1, y1, x2, y2] of dashes(...points[i - 1], ...points[i], on, off, offset)) g.moveTo(x1, y1).lineTo(x2, y2);
        }
        g.stroke({ width, color: c, alpha: a });
    }
    points.slice(1, -1).forEach(([x, y]) => g.poly([x, y - 5, x + 6, y, x, y + 5, x - 6, y]).fill(color).stroke({ width: 1.5, color: HALO }));
}

/** Flag planted at a rally point. */
export function drawRallyFlag(g, x, y) {
    for (const [width, color] of [[4, HALO], [2, token("signal-move")]]) {
        g.ellipse(x, y, 7, 7 * RING_FLATTEN).moveTo(x, y).lineTo(x, y - 24).stroke({ width, color });
    }
    g.poly([x, y - 25, x + 14, y - 20, x, y - 14]).fill(token("signal-move")).stroke({ width: 1.5, color: HALO });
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
        g.rect(left + 1, top + 1, TILE - 2, TILE - 2).fill({ color, alpha }).stroke({ width: 1, color, alpha: 0.95 });
        if (!free) {
            for (let d = 12; d < TILE * 2; d += 14) {
                g.moveTo(left + Math.max(2, d - TILE + 2), top + Math.min(TILE - 2, d)).lineTo(left + Math.min(TILE - 2, d), top + Math.max(2, d - TILE + 2));
            }
            g.stroke({ width: 2, color: HALO, alpha: 0.6 });
        }
    }));
}

/** Range on the ground in tiles. kind: "weapon", "minimum" (dead zone), "sight" or "build". */
export function drawRangeCircle(g, x, y, tiles, kind = "weapon") {
    const r = tiles * TILE;
    const color = { weapon: token("signal-attack"), minimum: token("signal-attack"), sight: token("signal-waypoint"), build: token("signal-move") }[kind];
    if (kind === "weapon" || kind === "build") {
        g.circle(x, y, r).fill({ color, alpha: 0.07 }).stroke({ width: 3.5, color: HALO, alpha: 0.5 });
        g.circle(x, y, r).stroke({ width: 1.5, color, alpha: 0.9 });
    } else {
        const count = Math.max(12, Math.round(r / (kind === "sight" ? 4 : 2)));
        dashedEllipse(g, x, y, r, r, count);
        g.stroke({ width: 3.5, color: HALO, alpha: 0.5 });
        dashedEllipse(g, x, y, r, r, count);
        g.stroke({ width: 1.5, color, alpha: 0.9 });
    }
}

const TURN = Math.PI * 2;

/**
 * The outline of overlapping circles: for each circle the arcs no other circle covers.
 * @param {{x: number, y: number, r: number}[]} circles
 * @returns {{x: number, y: number, r: number, from: number, to: number}[]} angles in radians
 */
export function outlineArcs(circles) {
    return circles.flatMap((c, i) => {
        const covered = [];
        for (const [j, other] of circles.entries()) {
            if (i === j) continue;
            const d = Math.hypot(other.x - c.x, other.y - c.y);
            const same = d === 0 && other.r === c.r;
            if (same ? j < i : d + c.r <= other.r) return [];
            if (d >= c.r + other.r || d + other.r <= c.r) continue;
            const middle = Math.atan2(other.y - c.y, other.x - c.x);
            const half = Math.acos((c.r ** 2 + d ** 2 - other.r ** 2) / (2 * c.r * d));
            const from = (((middle - half) % TURN) + TURN) % TURN;
            const to = from + 2 * half;
            covered.push([from, Math.min(to, TURN)]);
            if (to > TURN) covered.push([0, to - TURN]);
        }
        covered.sort((a, b) => a[0] - b[0]);
        const arcs = [];
        let at = 0;
        for (const [from, to] of [...covered, [TURN, TURN]]) {
            if (from - at > 1e-6) arcs.push({ x: c.x, y: c.y, r: c.r, from: at, to: from });
            at = Math.max(at, to);
        }
        return arcs;
    });
}

/**
 * Where a network reaches, as one area. The filled circles go into `area`, which
 * the caller makes see-through as a whole, so that overlaps don't get darker.
 */
export function drawReach(area, edge, circles, color) {
    for (const { x, y, r } of circles) area.circle(x, y, r).fill(color);
    for (const [width, c, alpha] of [[6, HALO, 0.45], [3, color, 0.95]]) {
        for (const { x, y, r, from, to } of outlineArcs(circles)) {
            edge.moveTo(x + Math.cos(from) * r, y + Math.sin(from) * r).arc(x, y, r, from, to);
        }
        edge.stroke({ width, color: c, alpha });
    }
}

/** A bolt with a line through it, over a building without power. */
export function drawNoPower(g, x, y) {
    g.circle(x, y, 15).fill({ color: HALO, alpha: 0.85 }).stroke({ width: 2, color: token("status-power-low") });
    g.poly([x + 2, y - 10, x - 6, y + 2, x - 1, y + 2, x - 2, y + 10, x + 6, y - 2, x + 1, y - 2]).fill(token("status-power-warn"));
    g.moveTo(x - 10, y - 10).lineTo(x + 10, y + 10).stroke({ width: 2.5, color: token("status-power-low") });
}
