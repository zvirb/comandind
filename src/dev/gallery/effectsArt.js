/** DS16 effects as functions of time, so one drawing shows both a still and the motion. */
import { EFFECT_COLORS, EXPLOSIONS, WEAPON_EFFECTS } from "../../theme/index.js";
import { seeded } from "./helpers.js";

const lerp = (a, b, t) => a + (b - a) * t;
const between = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));

function blob(ctx, x, y, r, color, alpha = 1) {
    if (r <= 0 || alpha <= 0) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
}

/** Explosion at `ms` after impact: flash, fire, debris, then smoke that thins out. */
export function drawExplosion(ctx, x, y, size, ms, seed = 4) {
    const e = EXPLOSIONS[size];
    if (ms < 0 || ms > e.clear) return;
    const random = seeded(seed);
    const { explosive, smoke } = EFFECT_COLORS;
    const grow = Math.sqrt(between(ms, 0, e.fire));
    const fade = between(ms, e.fire * 0.5, e.clear);
    const lobes = Array.from({ length: 9 }, () => [random() * Math.PI * 2, 0.25 + random() * 0.45, 0.35 + random() * 0.25]);
    if (ms > e.fire * 0.35) {
        for (const [a, d, r] of lobes) blob(ctx, x + Math.cos(a) * d * e.radius, y + Math.sin(a) * d * e.radius * 0.7 - fade * e.radius * 0.7, r * e.radius * (0.7 + fade * 0.5), smoke.mid, 0.6 * (1 - fade));
    }
    if (ms < e.fire) {
        const heat = 1 - between(ms, e.fire * 0.45, e.fire);
        for (const [color, k] of [[explosive.edge, 1], [explosive.mid, 0.74], [explosive.core, 0.42]]) {
            for (const [a, d, r] of lobes) blob(ctx, x + Math.cos(a) * d * e.radius * grow * k, y + Math.sin(a) * d * e.radius * grow * k * 0.8, r * e.radius * grow * k * 1.15, color, heat);
        }
    }
    if (ms < e.flash) blob(ctx, x, y, e.radius * 0.55, "#FFFFFF", 0.9);
    const flight = between(ms, 0, e.fire * 1.6);
    if (ms > e.flash && flight < 1) {
        ctx.fillStyle = "#25282b";
        for (let i = 0; i < e.debris; i++) {
            const a = random() * Math.PI * 2;
            const d = (0.9 + random() * 0.7) * e.radius * flight;
            const up = Math.sin(flight * Math.PI) * e.radius * 0.7;
            ctx.fillRect(x + Math.cos(a) * d - 1.5, y + Math.sin(a) * d * 0.6 - up - 1.5, 3, 3);
        }
    }
}

function muzzle(ctx, x, y, size, colors) {
    for (const [color, k] of [[colors.edge, 1], [colors.mid, 0.72], [colors.core, 0.4]]) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, y - size * 0.22 * k);
        ctx.lineTo(x + size * 1.3 * k, y);
        ctx.lineTo(x, y + size * 0.22 * k);
        ctx.lineTo(x + size * 0.25 * k, y + size * 0.62 * k);
        ctx.lineTo(x - size * 0.1 * k, y);
        ctx.lineTo(x + size * 0.25 * k, y - size * 0.62 * k);
        ctx.closePath();
        ctx.fill();
    }
}

/** Lightning from a to b. Three shapes a second at most, so it does not strobe. */
function arcBolt(ctx, x1, y1, x2, y2, colors, seed) {
    const random = seeded(seed);
    const points = Array.from({ length: 9 }, (_, i) => [lerp(x1, x2, i / 8), lerp(y1, y2, i / 8) + (i % 8 ? (random() - 0.5) * 20 : 0)]);
    for (const [width, color, alpha] of [[8, colors.edge, 0.35], [3.5, colors.mid, 0.9], [1.2, colors.core, 1]]) {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineJoin = "round";
        ctx.beginPath();
        points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
}

/** One shot of a weapon from x1 to x2. `t` runs 0-1 from trigger to the end of the hit. */
export function drawShot(ctx, weapon, x1, x2, y, t, seed = 1) {
    const { family, projectile, flash, impact, length = 9, width = 4 } = WEAPON_EFFECTS[weapon];
    const c = EFFECT_COLORS[family];
    const fly = between(t, 0.05, 0.5);
    const hitMs = between(t, 0.5, 1) * 900;
    const x = lerp(x1, x2, fly);
    if (t < 0.1 && flash) muzzle(ctx, x1, y, flash, c);
    if (projectile === "arc" || projectile === "beam") {
        if (t > 0.05 && t < 0.6) {
            if (projectile === "arc") arcBolt(ctx, x1, y, x2, y, c, seed + Math.floor(t * 4));
            else for (const [w, color, a] of [[9, c.edge, 0.4], [4, c.mid, 0.9], [1.5, c.core, 1]]) { ctx.globalAlpha = a; ctx.fillStyle = color; ctx.fillRect(x1, y - w / 2, x2 - x1, w); ctx.globalAlpha = 1; }
            blob(ctx, x2, y, 9, c.mid, 0.6);
            blob(ctx, x2, y, 4, c.core);
        }
        return;
    }
    if (fly > 0 && fly < 1) {
        const lift = projectile === "lob" ? Math.sin(fly * Math.PI) * 26 : 0;
        if (projectile === "tracer") {
            for (let i = 0; i < 3; i++) { const tx = x - i * 26; if (tx > x1) { ctx.fillStyle = c.mid; ctx.fillRect(tx - length, y - width / 2, length, width); ctx.fillStyle = c.core; ctx.fillRect(tx - length / 3, y - width / 2, length / 3, width); } }
        } else if (projectile === "shell" || projectile === "lob") {
            ctx.fillStyle = "rgba(8,10,14,0.4)";
            if (lift) ctx.fillRect(x - 4, y + 6, 8, 3);
            ctx.fillStyle = "#23262a"; ctx.fillRect(x - length, y - width / 2 - lift, length, width);
            ctx.fillStyle = c.mid; ctx.fillRect(x - length * 2, y - width / 4 - lift, length, width / 2);
        } else if (projectile === "burst") {
            for (let i = 0; i < 4; i++) { const fx = x - i * 15; if (fx > x1) { blob(ctx, fx, y + (i % 2 ? 4 : -4), width * 0.75, "#23262a"); blob(ctx, fx, y + (i % 2 ? 4 : -4), width * 0.4, c.mid); } }
        } else if (projectile === "drop") {
            ctx.fillStyle = "rgba(8,10,14,0.4)"; ctx.fillRect(x2 - 5, y + 2, 10, 4);
            ctx.fillStyle = "#23262a"; ctx.fillRect(x2 - 3, y - 34 * (1 - fly) - 6, 6, 11);
        } else {
            for (let i = 0; i < 9; i++) { const sx = x - 8 - i * 7; if (sx > x1) blob(ctx, sx, y + Math.sin(i * 1.7) * 1.5, 2 + i * 0.45, EFFECT_COLORS.rocket.edge, 0.55 - i * 0.055); }
            ctx.fillStyle = c.mid; ctx.fillRect(x - 9, y - 1.5, 4, 3);
            ctx.fillStyle = "#E8E4D8"; ctx.fillRect(x - 5, y - 2, 9, 4);
        }
    }
    if (hitMs > 0 && hitMs < 900) {
        if (impact === "spark") { if (hitMs < 160) { ctx.strokeStyle = c.mid; ctx.lineWidth = 1.5; for (let i = 0; i < 5; i++) { const a = -2.4 + i * 0.45; ctx.beginPath(); ctx.moveTo(x2, y); ctx.lineTo(x2 + Math.cos(a) * 9, y + Math.sin(a) * 9); ctx.stroke(); } } } else if (impact === "burst") { const k = between(hitMs, 0, 500); for (let i = 0; i < 6; i++) blob(ctx, x2 + Math.cos(i) * 9 * k, y + Math.sin(i * 1.3) * 7 * k, 3 + 5 * k, c.mid, 0.8 * (1 - k)); if (hitMs < 70) blob(ctx, x2, y, 8, c.core); } else drawExplosion(ctx, x2, y, impact, hitMs, seed);
    }
}
