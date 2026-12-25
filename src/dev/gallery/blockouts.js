/**
 * Block-outs that show the DS13 and DS14 rules (view, light, height, team
 * panels, damage). They are spec drawings, not game art: the G* rows make that.
 */
import { SHARED_COLORS, TEAM_COLORS, TILE } from "../../theme/index.js";
import { poly, seeded, shade } from "./helpers.js";

export const LIFT = Math.SQRT1_2; // 1px of height moves a point this far up the screen (45 degree view)
const OUTLINE = "rgba(20, 24, 29, 0.85)";
const SHADOW = "rgba(8, 10, 14, 0.45)";

export const PAINT = {
    factionA: { hull: "#6B7059", dark: "#4A4F42", trim: "#C59B38", plinth: "#8C8A80", glow: "#F5B447" },
    factionB: { hull: "#5B6675", dark: "#363F4B", trim: "#B8C4D0", plinth: "#59616B", glow: "#CFE6F5" },
    factionC: { hull: "#DDD6C2", dark: "#4B4F55", trim: "#C87643", plinth: "#6A7078", glow: "#7DD3FC" }
};

/** Box on the ground: x, y, w, d is its footprint, h its height; `lift` raises it. */
export function box(ctx, x, y, w, d, h, color, { lift = 0, chamfer = 0 } = {}) {
    const up = h * LIFT;
    const base = y - lift * LIFT;
    const c = Math.min(chamfer, w / 2);
    poly(ctx, [[x, base + d - up], [x + w, base + d - up], [x + w, base + d], [x, base + d]], shade(color, -0.42), OUTLINE);
    poly(ctx, [[x + c, base - up], [x + w - c, base - up], [x + w, base - up + c], [x + w, base + d - up], [x, base + d - up], [x, base - up + c]], color, OUTLINE);
    ctx.fillStyle = shade(color, 0.3);
    ctx.fillRect(x + c, base - up + 1, w - 2 * c, 1.5);
    ctx.fillRect(x + 1, base - up + c, 1.5, d - c);
}

export function cylinder(ctx, x, y, r, h, color, { lift = 0, top } = {}) {
    const up = (h + lift) * LIFT;
    const base = y - lift * LIFT;
    const body = ctx.createLinearGradient(x - r, 0, x + r, 0);
    body.addColorStop(0, shade(color, 0.1));
    body.addColorStop(0.35, shade(color, 0.22));
    body.addColorStop(1, shade(color, -0.5));
    ctx.beginPath();
    ctx.ellipse(x, base, r, r * LIFT, 0, 0, Math.PI);
    ctx.lineTo(x - r, y - up);
    ctx.ellipse(x, y - up, r, r * LIFT, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fillStyle = body;
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, y - up, r, r * LIFT, 0, 0, Math.PI * 2);
    ctx.fillStyle = top || shade(color, 0.2);
    ctx.fill();
    ctx.stroke();
}

export function sphere(ctx, x, y, r, color, glow = false) {
    const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r);
    g.addColorStop(0, glow ? "#ffffff" : shade(color, 0.55));
    g.addColorStop(0.5, color);
    g.addColorStop(1, shade(color, glow ? -0.2 : -0.5));
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
}

function shadowOf(ctx, x, y, w, d, h) {
    const s = h * 0.45;
    poly(ctx, [[x, y + d], [x + w, y + d], [x + w, y], [x + w + s, y + s], [x + w + s, y + d + s], [x + s, y + d + s]], SHADOW);
}

/** Upper structure per faction and role. `u` is one tile; origin is the footprint's top left. */
const BUILDINGS = {
    power: {
        factionA: (ctx, u, p, team) => {
            box(ctx, 8, 26, 58, 58, 26, p.hull, { chamfer: 6 });
            box(ctx, 14, 34, 46, 20, 27, team.base);
            cylinder(ctx, 78, 34, 11, 52, p.plinth, { top: "#2a2b2a" });
            cylinder(ctx, 78, 66, 11, 52, p.plinth, { top: "#2a2b2a" });
        },
        factionB: (ctx, u, p, team) => {
            for (const y of [16, 52]) {
                box(ctx, 10, y, 72, 28, 15, p.hull, { chamfer: 12 });
                box(ctx, 26, y + 7, 40, 10, 16, team.base);
                for (let i = 0; i < 4; i++) { ctx.fillStyle = p.trim; ctx.fillRect(18 + i * 14, y + 20, 9, 2); }
            }
        },
        factionC: (ctx, u, p, team) => {
            for (const [x, y] of [[24, 28], [72, 28], [24, 70], [72, 70]]) box(ctx, x - 3, y - 3, 6, 6, 34, p.dark);
            box(ctx, 18, 24, 60, 48, 8, p.hull, { lift: 34, chamfer: 10 });
            box(ctx, 26, 30, 44, 12, 9, team.base, { lift: 34 });
            for (let i = 0; i < 3; i++) cylinder(ctx, 48, 50, 16 - i, 4, p.trim, { lift: 44 + i * 7 });
            sphere(ctx, 48, 50 - 80 * LIFT, 15, p.glow, true);
        }
    },
    hq: {
        factionA: (ctx, u, p, team) => {
            box(ctx, 10, 20, 124, 108, 22, p.hull, { chamfer: 14 });
            box(ctx, 28, 34, 88, 60, 24, p.dark, { lift: 22, chamfer: 10 });
            box(ctx, 36, 42, 72, 26, 3, team.base, { lift: 46 });
            for (let i = 0; i < 4; i++) box(ctx, 34 + i * 21, 126, 14, 3, 15, "#2f332c");
            cylinder(ctx, 112, 40, 8, 30, p.trim, { lift: 46 });
        },
        factionB: (ctx, u, p, team) => {
            box(ctx, 10, 34, 124, 88, 14, p.dark, { chamfer: 30 });
            box(ctx, 26, 44, 92, 60, 14, p.hull, { lift: 14, chamfer: 26 });
            box(ctx, 58, 46, 28, 56, 3, team.base, { lift: 28 });
            for (let i = 0; i < 5; i++) { ctx.fillStyle = p.trim; ctx.fillRect(22, 106 + i * 3, 100, 1.2); }
            box(ctx, 112, 52, 3, 3, 62, p.trim, { lift: 14 });
        },
        factionC: (ctx, u, p, team) => {
            cylinder(ctx, 72, 76, 56, 14, p.dark);
            cylinder(ctx, 72, 76, 46, 14, p.hull, { lift: 14 });
            for (let i = 0; i < 6; i++) {
                const a = (i / 6) * Math.PI * 2 + 0.5;
                ctx.fillStyle = team.base;
                ctx.beginPath();
                ctx.ellipse(72 + Math.cos(a) * 36, 76 - 28 * LIFT + Math.sin(a) * 36 * LIFT, 8, 6, 0, 0, 7);
                ctx.fill();
            }
            for (let i = 0; i < 4; i++) cylinder(ctx, 72, 76, 20 - i * 2, 5, p.trim, { lift: 28 + i * 10 });
            sphere(ctx, 72, 76 - 88 * LIFT, 15, p.glow, true);
        }
    },
    turret: {
        factionA: (ctx, u, p, team) => { cylinder(ctx, 24, 28, 17, 12, p.plinth); cylinder(ctx, 24, 28, 12, 11, team.base, { lift: 12 }); box(ctx, 21, 26, 6, 24, 5, p.dark, { lift: 16 }); },
        factionB: (ctx, u, p, team) => { box(ctx, 8, 12, 32, 28, 7, p.dark, { chamfer: 10 }); box(ctx, 14, 16, 20, 16, 9, team.base, { lift: 7, chamfer: 8 }); for (const x of [18, 26]) box(ctx, x, 24, 3, 22, 3, p.trim, { lift: 10 }); },
        factionC: (ctx, u, p, team) => { cylinder(ctx, 24, 32, 13, 6, p.dark); cylinder(ctx, 24, 32, 6, 34, p.hull, { lift: 6 }); for (let i = 0; i < 3; i++) cylinder(ctx, 24, 32, 10 - i, 3, i ? p.trim : team.base, { lift: 22 + i * 8 }); sphere(ctx, 24, 32 - 50 * LIFT, 7, p.glow, true); }
    }
};

const PLATES = { factionA: "#8C8A80", factionB: "#59616B", factionC: "#6A7078" };
const HEIGHT = { power: 44, hq: 60, turret: 30 };

/**
 * Draw a building with its footprint's top left at x, y.
 * raise: 0-1 build-up. damage: a DS14 state. black: silhouette test.
 */
export function drawBuilding(ctx, x, y, role, tilesWide, tilesHigh, faction, { raise = 1, damage = "intact", team = 0, black = false } = {}) {
    const w = tilesWide * TILE;
    const d = tilesHigh * TILE;
    const layer = document.createElement("canvas");
    const pad = 100;
    layer.width = (w + 2 * pad) * 2;
    layer.height = (d + 2 * pad) * 2;
    const c = layer.getContext("2d");
    c.scale(2, 2);
    c.translate(pad, pad);

    const paint = PAINT[faction];
    if (damage === "destroyed") rubble(c, w, d, paint);
    else {
        // The structure rises out of its plate behind a clip at ground level.
        const hidden = (1 - raise) * (HEIGHT[role] + d * 0.4);
        c.save();
        c.beginPath();
        c.rect(-pad, -pad, w + 2 * pad, pad + d - 3);
        c.clip();
        c.translate(0, hidden);
        BUILDINGS[role][faction](c, TILE, paint, TEAM_COLORS[team]);
        c.restore();
        // Damage marks only stick to the structure.
        c.globalCompositeOperation = "source-atop";
        if (damage !== "intact") scorch(c, w, d, damage === "critical" ? 16 : 7);
        c.globalCompositeOperation = "source-over";
    }
    if (black) {
        c.globalCompositeOperation = "source-in";
        c.fillStyle = "#000";
        c.fillRect(-pad, -pad, w + 2 * pad, d + 2 * pad);
    } else {
        ctx.save();
        ctx.translate(x, y);
        if (damage !== "destroyed") shadowOf(ctx, 6, 8, w - 12, d - 12, HEIGHT[role] * raise);
        poly(ctx, [[2, 2], [w - 2, 2], [w - 2, d - 2], [2, d - 2]], PLATES[faction], OUTLINE);
        ctx.strokeStyle = "rgba(0, 0, 0, 0.18)";
        for (let i = 1; i < tilesWide; i++) { ctx.beginPath(); ctx.moveTo(i * TILE, 3); ctx.lineTo(i * TILE, d - 3); ctx.stroke(); }
        for (let i = 1; i < tilesHigh; i++) { ctx.beginPath(); ctx.moveTo(3, i * TILE); ctx.lineTo(w - 3, i * TILE); ctx.stroke(); }
        ctx.restore();
    }
    ctx.drawImage(layer, x - pad, y - pad, w + 2 * pad, d + 2 * pad);
    if (black) return;
    if (raise < 1) scaffold(ctx, x, y, w, d, raise, paint);
    if (damage === "damaged") smoke(ctx, x + w * 0.65, y + d * 0.2, 3, 1);
    if (damage === "critical") { flame(ctx, x + w * 0.3, y + d * 0.4); flame(ctx, x + w * 0.72, y + d * 0.55); smoke(ctx, x + w * 0.3, y + d * 0.2, 5, 1.5); smoke(ctx, x + w * 0.72, y + d * 0.3, 4, 1.3); }
}

function scorch(ctx, w, d, count) {
    const random = seeded(7 + w);
    for (let i = 0; i < count; i++) {
        const [x, y, r] = [w * (0.1 + random() * 0.8), d * (-0.1 + random() * 1.05), 5 + random() * 9];
        const g = ctx.createRadialGradient(x, y, 1, x, y, r);
        g.addColorStop(0, "rgba(12, 11, 10, 0.92)");
        g.addColorStop(1, "rgba(12, 11, 10, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        if (i % 3 === 0) poly(ctx, [[x - 4, y - 2], [x + 1, y - 4], [x + 5, y + 1], [x, y + 4]], "#0d0e10");
    }
}

function rubble(ctx, w, d, paint) {
    const random = seeded(w + d);
    const pieces = Array.from({ length: Math.round((w * d) / 260) }, () => [w * (0.08 + random() * 0.78), d * (0.1 + random() * 0.72), 5 + random() * 11, 3 + random() * 9]);
    pieces.sort((a, b) => a[1] - b[1]);
    for (const [x, y, size, h] of pieces) box(ctx, x, y, size, size * 0.7, h, shade(random() > 0.5 ? paint.dark : paint.plinth, -0.35).replace(/rgb\((\d+), (\d+), (\d+)\)/, (_, r, g, b) => `#${[r, g, b].map((v) => Number(v).toString(16).padStart(2, "0")).join("")}`));
}

function scaffold(ctx, x, y, w, d, raise, paint) {
    const top = y + d - (d + 40) * raise;
    ctx.strokeStyle = paint.trim;
    ctx.lineWidth = 2;
    for (const px of [x + 5, x + w - 5]) { ctx.beginPath(); ctx.moveTo(px, y + d - 3); ctx.lineTo(px, Math.min(top, y + d - 20)); ctx.stroke(); }
    ctx.beginPath();
    ctx.moveTo(x + 5, Math.min(top, y + d - 20));
    ctx.lineTo(x + w - 5, Math.min(top, y + d - 20));
    ctx.stroke();
}

export function smoke(ctx, x, y, puffs, scale) {
    for (let i = 0; i < puffs; i++) {
        ctx.beginPath();
        ctx.arc(x + i * 5 * scale, y - i * 9 * scale, (4 + i * 2) * scale, 0, 7);
        ctx.fillStyle = `rgba(59, 63, 67, ${0.75 - i * 0.12})`;
        ctx.fill();
    }
}

export function flame(ctx, x, y, s = 1) {
    for (const [k, color] of [[1, "#B8401C"], [0.7, "#FF9A3C"], [0.38, "#FFE9B0"]]) {
        ctx.beginPath();
        ctx.moveTo(x - 7 * k * s, y);
        ctx.quadraticCurveTo(x - 8 * k * s, y - 9 * k * s, x, y - 19 * k * s);
        ctx.quadraticCurveTo(x + 8 * k * s, y - 9 * k * s, x + 7 * k * s, y);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
    }
}

/** Unit block-out facing right, its anchor (DS13) at x, y. */
export function drawUnit(ctx, x, y, role, faction, { team = 0, scale = 1 } = {}) {
    const p = PAINT[faction];
    const t = TEAM_COLORS[team];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = SHARED_COLORS["color-shadow-drop"];
    const infantry = role === "rifle" || role === "rocket" || role === "engineer";
    const big = { "heavy-tank": 1.35, "special-1": 1.3, builder: 1.3, bomber: 1.35, scout: 0.8, "light-tank": 0.85 }[role] || 1;
    if (infantry) {
        ctx.beginPath(); ctx.ellipse(3, 1, 7, 4, 0, 0, 7); ctx.fill();
        box(ctx, -4, -4, 3, 3, 6, p.dark); box(ctx, 1, -4, 3, 3, 6, p.dark);
        box(ctx, -5, -5, 10, 5, 9, t.base, { lift: 6 });
        sphere(ctx, 0, -17, 4, p.hull);
        if (role === "rocket") box(ctx, -7, -4, 17, 3, 3, p.trim, { lift: 14 });
        else if (role === "rifle") box(ctx, 0, -3, 12, 2, 2, "#2b2d30", { lift: 9 });
        else box(ctx, 5, -3, 6, 5, 6, p.trim, { lift: 2 });
    } else if (role === "air" || role === "bomber") {
        ctx.scale(big, big);
        ctx.save(); ctx.translate(16, 26); ctx.scale(0.85, 0.85); ctx.fillStyle = "rgba(8,10,14,0.4)"; ctx.fill(new Path2D("M8 -2L-6 -26H-14L-8 0L-14 26H-6L8 2Z M26 0L14 -5L-20 -4L-26 -10V10L-20 4L14 5Z")); ctx.restore();
        poly(ctx, [[8, -2], [-6, -26], [-14, -26], [-8, 0], [-14, 26], [-6, 26]], t.base, OUTLINE);
        poly(ctx, [[26, 0], [14, -5], [-20, -4], [-26, -10], [-26, 10], [-20, 4], [14, 5]], p.hull, OUTLINE);
        sphere(ctx, 12, -1, 4, p.glow);
        if (role === "bomber") for (const wy of [-15, 15]) sphere(ctx, -4, wy, 4, p.trim);
    } else {
        ctx.scale(big, big);
        ctx.beginPath(); ctx.ellipse(5, 5, 25, 12, 0, 0, 7); ctx.fill();
        if (faction === "factionC") {
            for (const [lx, ly] of [[-15, -6], [11, -6], [-15, 7], [11, 7]]) box(ctx, lx, ly, 4, 4, 18, p.dark);
            box(ctx, -18, -9, 36, 17, 9, p.hull, { lift: 16, chamfer: 7 });
            box(ctx, -12, -6, 18, 8, 3, t.base, { lift: 25 });
        } else {
            const len = faction === "factionB" ? 48 : 42;
            const h = faction === "factionB" ? 7 : 11;
            box(ctx, -len / 2, -12, len, 6, 6, "#2b2e31"); box(ctx, -len / 2, 6, len, 6, 6, "#2b2e31");
            box(ctx, -len / 2 + 2, -9, len - 4, 17, h, p.hull, { lift: 3, chamfer: faction === "factionB" ? 10 : 4 });
            box(ctx, -len / 2 + 5, -6, 12, 10, 1, t.base, { lift: h + 3 });
        }
        const lift = faction === "factionC" ? 26 : faction === "factionB" ? 9 : 13;
        if (role === "harvester") { box(ctx, -8, -7, 18, 13, 9, "#2a4a44", { lift }); for (const cx of [-3, 2, 7]) poly(ctx, [[cx - 2, -lift], [cx, -lift - 13], [cx + 3, -lift]], "#2EE6B8", "#0d5c49"); box(ctx, 19, -10, 5, 20, 5, p.trim); } else if (role === "builder") { box(ctx, -10, -8, 20, 15, 8, p.plinth, { lift }); box(ctx, 4, -2, 26, 3, 3, p.trim, { lift: lift + 9 }); } else if (role === "apc") box(ctx, -10, -8, 26, 15, 8, t.base, { lift, chamfer: 3 });
        else if (role === "artillery") { box(ctx, -8, -5, 14, 10, 6, p.dark, { lift }); poly(ctx, [[0, -lift - 8], [30, -lift - 28], [32, -lift - 24], [3, -lift - 3]], p.trim, OUTLINE); } else if (role === "aa") { box(ctx, -6, -6, 12, 11, 6, t.base, { lift }); for (const by of [-10, -5]) poly(ctx, [[0, -lift + by], [20, -lift - 18 + by], [22, -lift - 15 + by], [2, -lift + by + 3]], p.trim, OUTLINE); } else {
            cylinder(ctx, 0, 0, 9, 6, t.base, { lift });
            const barrels = role === "heavy-tank" || role === "special-1" ? [-4, 2] : [-1];
            for (const by of barrels) box(ctx, 7, by, role === "scout" ? 12 : 24, 3, 3, role === "special-2" ? p.glow : p.dark, { lift: lift + 2 });
        }
    }
    ctx.restore();
}
