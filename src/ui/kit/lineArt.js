/**
 * How the lines between bases look on the ground: tracks, pipes, cables and
 * the marks on them. Points are world pixels. Each function only adds shapes.
 */
import { PIXI_COLORS } from "../../theme/pixi.js";
import { dashes } from "./worldOverlays.js";

const HALO = 0x0b0d10;
const TORN = 0x8a929e;

function path(g, points) {
    points.forEach(({ x, y }, i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
}

/** The same point every `step` pixels along the points, with its direction. */
export function marksAlong(points, step, offset = step / 2) {
    const marks = [];
    let next = offset;
    let passed = 0;
    for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        for (; next <= passed + length && length > 0; next += step) {
            const t = (next - passed) / length;
            marks.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle });
        }
        passed += length;
    }
    return marks;
}

/** Two hanging wires between posts. */
function drawPowerLine(g, points, live) {
    for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]];
        const sag = Math.min(18, Math.hypot(b.x - a.x, b.y - a.y) * 0.06);
        for (const [width, color, alpha] of [[4, HALO, 0.35], [1.75, live ? 0xf4d35e : TORN, 0.95]]) {
            for (const side of [-8, 8]) {
                g.moveTo(a.x + side, a.y - 14).quadraticCurveTo((a.x + b.x) / 2 + side, (a.y + b.y) / 2 - 14 + sag * 2, b.x + side, b.y - 14);
            }
            g.stroke({ width, color, alpha });
        }
    }
}

function drawRailway(g, points, live) {
    path(g, points);
    g.stroke({ width: 30, color: 0x4b4438, alpha: 0.85, join: "round", cap: "round" }); // ballast
    for (const { x, y, angle } of marksAlong(points, 16)) {
        const [dx, dy] = [-Math.sin(angle) * 13, Math.cos(angle) * 13];
        g.moveTo(x - dx, y - dy).lineTo(x + dx, y + dy);
    }
    g.stroke({ width: 5, color: 0x6e4d2f });
    for (const side of [-7, 7]) {
        for (let i = 1; i < points.length; i++) {
            const [a, b] = [points[i - 1], points[i]];
            const angle = Math.atan2(b.y - a.y, b.x - a.x);
            const [dx, dy] = [-Math.sin(angle) * side, Math.cos(angle) * side];
            g.moveTo(a.x + dx, a.y + dy).lineTo(b.x + dx, b.y + dy);
        }
    }
    g.stroke({ width: 3, color: live ? 0xc9d1da : 0x7a5a4a });
}

/** A tube with couplings, or the same thing dimmed under water. */
function drawTube(g, points, live, { width, color, band, alpha = 1 }) {
    for (const [w, c, a] of [[width + 5, HALO, 0.55], [width, live ? color : TORN, 1], [width * 0.3, 0xffffff, 0.3]]) {
        path(g, points);
        g.stroke({ width: w, color: c, alpha: a * alpha, join: "round", cap: "round" });
    }
    for (const { x, y, angle } of marksAlong(points, 72)) {
        const [dx, dy] = [-Math.sin(angle) * (width / 2 + 3), Math.cos(angle) * (width / 2 + 3)];
        g.moveTo(x - dx, y - dy).lineTo(x + dx, y + dy);
    }
    g.stroke({ width: 7, color: live ? band : HALO, alpha });
}

/** What is left to see of a line under the ground: thin dashes, for its owner only. */
function drawBuried(g, points, color) {
    for (const [width, c, alpha] of [[5, HALO, 0.35], [2.5, color, 0.8]]) {
        for (let i = 1; i < points.length; i++) {
            const [a, b] = [points[i - 1], points[i]];
            for (const [x1, y1, x2, y2] of dashes(a.x, a.y, b.x, b.y, 14, 10)) g.moveTo(x1, y1).lineTo(x2, y2);
        }
        g.stroke({ width, color: c, alpha });
    }
}

const LOOKS = {
    "power-line": { draw: drawPowerLine, buried: 0xf4d35e },
    railway: { draw: drawRailway },
    pipeline: { draw: (g, points, live) => drawTube(g, points, live, { width: 12, color: 0x9a5b2c, band: 0x3b2a1c }), buried: 0xd98a4a },
    "sea-pipe": { draw: (g, points, live) => drawTube(g, points, live, { width: 11, color: 0x8a6a4c, band: 0x24323d, alpha: 0.6 }) },
    "sea-cable": { draw: (g, points, live) => drawTube(g, points, live, { width: 6, color: 0xe3c04a, band: 0x24323d, alpha: 0.65 }) }
};

/** One unbroken stretch of a line. */
export function drawLine(g, kind, points, { live = true, buried = false } = {}) {
    if (points.length < 2) return;
    const look = LOOKS[kind];
    if (buried) drawBuried(g, points, look.buried);
    else look.draw(g, points, live);
}

/** The line the player clicked: a bright edge, and arrows where goods run. `direction` is 1, -1 or 0. */
export function drawPickedLine(g, points, direction = 0) {
    const color = PIXI_COLORS["signal-select"].color;
    path(g, points);
    g.stroke({ width: 44, color, alpha: 0.22, join: "round", cap: "round" });
    if (direction === 0) return;
    for (const { x, y, angle } of marksAlong(points, 120)) {
        const a = direction > 0 ? angle : angle + Math.PI;
        const at = (forward, side) => [x + Math.cos(a) * forward - Math.sin(a) * side, y + Math.sin(a) * forward + Math.cos(a) * side];
        g.poly([at(16, 0), at(-9, -13), at(-9, 13)].flat()).fill(color).stroke({ width: 2, color: HALO });
    }
}

/** Two substations joined through the air. */
export function drawAirLink(g, a, b) {
    for (const [width, color, alpha] of [[8, 0x5eead4, 0.18], [2, 0xa7f3ff, 0.9]]) {
        for (const [x1, y1, x2, y2] of dashes(a.x, a.y, b.x, b.y, 6, 12)) g.moveTo(x1, y1).lineTo(x2, y2);
        g.stroke({ width, color, alpha });
    }
}
