/**
 * Renders 1950s superweapon effects on the PixiJS `"effects"` layer (C10):
 * - Targeting reticle (plus 20-second downwind drift preview for Crystal Gas Rocket)
 * - Incoming global strike target warning rings
 * - UNCC Atomic Bomber detonation: flash, double shockwave, fiery mushroom cloud
 * - NALF Crystal Gas Rocket: rocket raising on pad, ballistic arc, and drifting
 *   pale blue-grey Cherenkovite cloud with a drawn perimeter edge (never green!)
 * - GEC Splinter Missile: ascending ivory rocket, high-altitude split flash,
 *   and 24 steel dart streaks diving onto their exact targets.
 *
 * Read-only visual layer: mutates zero simulation state and nothing here is saved.
 */

import * as PIXI from "pixi.js";
import { System } from "../ecs/System.js";
import {
    SUPERWEAPON_KINDS,
    getSuperweaponRadiusTiles,
    predictGasDrift
} from "../ecs/combat/SuperweaponSystem.js";

const GAS_FILL = 0x9db4c4; // Pale blue-grey story dust (never green)
const GAS_INNER = 0x7d9cb2;
const GAS_EDGE = 0xcbdbe6;
const ATOM_CORE = 0xfff7d6;
const ATOM_FIRE = 0xff7b29;
const ATOM_SMOKE = 0x5c4033;
const SPLINTER_CYAN = 0x7be0ff;
const SPLINTER_WHITE = 0xf4f9ff;
const WARN_RED = 0xf97316;
const WARN_AMBER = 0xfacc15;

export class SuperweaponLookSystem extends System {
    constructor(world, {
        application,
        camera = null,
        superweaponSystem = null,
        selectionSystem = null,
        getAimWeaponId = null,
        getPointerWorld = null,
        getWind = () => world?.getWind?.() ?? null,
        tileSize = 48,
        reducedMotion = false
    } = {}) {
        super(world);
        this.priority = 11.2;
        this.superweaponSystem = superweaponSystem;
        this.selectionSystem = selectionSystem;
        this.getAimWeaponId = typeof getAimWeaponId === "function" ? getAimWeaponId : null;
        this.getPointerWorld = typeof getPointerWorld === "function" ? getPointerWorld : null;
        this.getWind = getWind;
        this.tileSize = tileSize || 48;
        this.reducedMotion = Boolean(reducedMotion);
        this.camera = camera;

        this.container = new PIXI.Container();
        this.container.eventMode = "none";
        this.gfx = new PIXI.Graphics();
        this.container.addChild(this.gfx);
        application.addToLayer(this.container, "effects");
    }

    matchesEntity() {
        return false;
    }

    _drawAimReticle(g, nowMs) {
        if (this.selectionSystem?.pointPickMode !== "target") return;
        const pt = this.getPointerWorld?.() ?? null;
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
        const weaponId = this.getAimWeaponId?.() ?? SUPERWEAPON_KINDS.ATOMIC_BOMBER;
        const sw = this.superweaponSystem;
        const radiusPx = getSuperweaponRadiusTiles(weaponId, sw?.rules) * (sw?.tileSize ?? this.tileSize);
        const pulse = this.reducedMotion ? 1 : (0.94 + 0.06 * Math.sin(nowMs / 160));
        const ringColor = weaponId === SUPERWEAPON_KINDS.SPLINTER_MISSILE
            ? SPLINTER_CYAN
            : (weaponId === SUPERWEAPON_KINDS.CRYSTAL_GAS_ROCKET ? GAS_EDGE : WARN_AMBER);

        g.circle(pt.x, pt.y, radiusPx * pulse)
            .fill({ color: ringColor, alpha: 0.09 })
            .stroke({ width: 2.5, color: ringColor, alpha: 0.92 });
        g.circle(pt.x, pt.y, 10).stroke({ width: 2, color: ringColor, alpha: 0.95 });
        g.moveTo(pt.x - radiusPx, pt.y).lineTo(pt.x - 14, pt.y).stroke({ width: 1.5, color: ringColor, alpha: 0.65 });
        g.moveTo(pt.x + 14, pt.y).lineTo(pt.x + radiusPx, pt.y).stroke({ width: 1.5, color: ringColor, alpha: 0.65 });
        g.moveTo(pt.x, pt.y - radiusPx).lineTo(pt.x, pt.y - 14).stroke({ width: 1.5, color: ringColor, alpha: 0.65 });
        g.moveTo(pt.x, pt.y + 14).lineTo(pt.x, pt.y + radiusPx).stroke({ width: 1.5, color: ringColor, alpha: 0.65 });

        if (weaponId === SUPERWEAPON_KINDS.CRYSTAL_GAS_ROCKET) {
            const wind = this.getWind?.() ?? null;
            const drift = predictGasDrift(pt.x, pt.y, wind, 20, sw?.tileSize ?? this.tileSize);
            if (Math.hypot(drift.dx, drift.dy) > 4) {
                g.circle(drift.x, drift.y, radiusPx * 1.08)
                    .fill({ color: GAS_FILL, alpha: 0.07 })
                    .stroke({ width: 2, color: GAS_EDGE, alpha: 0.55 });
                g.moveTo(pt.x, pt.y).lineTo(drift.x, drift.y).stroke({ width: 2, color: GAS_EDGE, alpha: 0.72 });
                const ang = Math.atan2(drift.dy, drift.dx);
                g.moveTo(drift.x, drift.y)
                    .lineTo(drift.x - Math.cos(ang - 0.5) * 14, drift.y - Math.sin(ang - 0.5) * 14)
                    .lineTo(drift.x - Math.cos(ang + 0.5) * 14, drift.y - Math.sin(ang + 0.5) * 14)
                    .closePath()
                    .fill({ color: GAS_EDGE, alpha: 0.85 });
            }
        }
    }

    _drawClouds(g, clouds, nowMs) {
        const wobble = this.reducedMotion ? 0 : Math.sin(nowMs / 420) * 6;
        for (const c of clouds) {
            const alphaScale = Math.max(0.18, Math.min(1, c.strength));
            const r = c.radiusPx;
            // Inner billowing lobes
            for (let k = 0; k < 5; k++) {
                const a = (k / 5) * Math.PI * 2 + (this.reducedMotion ? 0 : nowMs / 3800);
                const ox = Math.cos(a) * r * 0.34;
                const oy = Math.sin(a) * r * 0.28;
                g.circle(c.x + ox, c.y + oy, r * 0.56 + wobble * 0.4)
                    .fill({ color: k % 2 === 0 ? GAS_FILL : GAS_INNER, alpha: 0.24 * alphaScale });
            }
            // Main hazy blue-grey body
            g.circle(c.x, c.y, r).fill({ color: GAS_FILL, alpha: 0.26 * alphaScale });
            // Clear drawn outer boundary so players immediately see where the gas ends (C18 Do #6)
            g.circle(c.x, c.y, r).stroke({ width: 2.5, color: GAS_EDGE, alpha: 0.85 * alphaScale });
            g.circle(c.x, c.y, r * 0.96).stroke({ width: 1, color: GAS_INNER, alpha: 0.45 * alphaScale });
        }
    }

    _drawStrikes(g, sw, nowMs) {
        const pulse = this.reducedMotion ? 1 : (0.55 + 0.45 * Math.abs(Math.sin(nowMs / 180)));
        const ts = sw.tileSize ?? this.tileSize;
        for (const s of sw.activeStrikes) {
            const rad = getSuperweaponRadiusTiles(s.weaponId, sw.rules) * ts;
            if (!s.dropped) {
                const color = s.weaponId === SUPERWEAPON_KINDS.SPLINTER_MISSILE
                    ? SPLINTER_CYAN
                    : (s.weaponId === SUPERWEAPON_KINDS.CRYSTAL_GAS_ROCKET ? GAS_EDGE : WARN_RED);
                g.circle(s.targetX, s.targetY, rad)
                    .stroke({ width: 2.5, color, alpha: 0.45 + 0.4 * pulse });
                g.circle(s.targetX, s.targetY, 12)
                    .stroke({ width: 2, color: WARN_AMBER, alpha: 0.65 + 0.35 * pulse });
            }

            if (s.weaponId === SUPERWEAPON_KINDS.CRYSTAL_GAS_ROCKET) {
                if (s.phase === "raising") {
                    const frac = 1 - Math.max(0, s.raiseRemainingMs) / Math.max(1, s.raiseTotalMs);
                    const len = 18 + 38 * frac;
                    // Rising rocket silhouette on pad + warning halo
                    g.circle(s.launchX, s.launchY, 30 + 18 * pulse)
                        .stroke({ width: 2, color: GAS_EDGE, alpha: 0.6 });
                    g.moveTo(s.launchX, s.launchY).lineTo(s.launchX, s.launchY - len)
                        .stroke({ width: 9, color: 0xe2e8f0, alpha: 0.98 });
                    g.circle(s.launchX, s.launchY - len, 6).fill({ color: 0x38bdf8, alpha: 0.95 });
                    g.circle(s.launchX, s.launchY + 4, 14 + 10 * frac).fill({ color: GAS_FILL, alpha: 0.35 });
                } else {
                    const ry = s.y - (s.heightPx || 0);
                    // Smoke trail back toward launch
                    g.moveTo(s.launchX, s.launchY).lineTo(s.x, ry)
                        .stroke({ width: 2.5, color: GAS_FILL, alpha: 0.42 });
                    g.circle(s.x, s.y, 10).fill({ color: 0x000000, alpha: 0.25 });
                    g.circle(s.x, ry, 7).fill({ color: 0xf8fafc, alpha: 1 });
                    g.circle(s.x, ry + 7, 10).fill({ color: GAS_EDGE, alpha: 0.55 });
                }
            } else if (s.weaponId === SUPERWEAPON_KINDS.ATOMIC_BOMBER && !s.dropped) {
                const heading = Math.atan2(s.targetY - s.launchY, s.targetX - s.launchX);
                const bx = s.x;
                const by = s.y - 120;
                const dx = Math.cos(heading);
                const dy = Math.sin(heading);
                const px = -dy;
                const py = dx;
                for (const side of [-1, 1]) {
                    const ox = bx + px * 16 * side - dx * 12;
                    const oy = by + py * 16 * side - dy * 12;
                    g.moveTo(ox, oy).lineTo(ox - dx * 85, oy - dy * 85)
                        .stroke({ width: 2.2, color: 0xf1f5f9, alpha: 0.36 });
                }
            } else if (s.weaponId === SUPERWEAPON_KINDS.SPLINTER_MISSILE) {
                const ry = s.y - (s.heightPx || 0);
                // Clean ivory rocket plume
                g.moveTo(s.x, ry + 42).lineTo(s.x, ry + 4)
                    .stroke({ width: 4, color: SPLINTER_CYAN, alpha: 0.65 });
                g.moveTo(s.x, ry + 18).lineTo(s.x, ry - 14)
                    .stroke({ width: 6, color: SPLINTER_WHITE, alpha: 1 });
                g.circle(s.x, ry - 14, 4).fill({ color: SPLINTER_CYAN, alpha: 0.95 });
                g.circle(s.x, s.y, 7).fill({ color: 0x000000, alpha: 0.22 });
            }
        }
    }

    _drawDarts(g, darts) {
        for (const d of darts) {
            if (d.delayMs > 0) continue;
            const t = Math.max(0, Math.min(1, d.elapsedMs / Math.max(1, d.durationMs)));
            // Steep parabolic dive from high split apex onto exact target
            const startY = d.originY - (d.splitHeightPx || 240);
            const curX = d.originX + (d.targetX - d.originX) * t;
            const curY = startY + (d.targetY - startY) * (t * t);
            const prevT = Math.max(0, t - 0.16);
            const prevX = d.originX + (d.targetX - d.originX) * prevT;
            const prevY = startY + (d.targetY - startY) * (prevT * prevT);

            // Ground lock dot
            if (d.targetEntityId != null) {
                g.circle(d.targetX, d.targetY, 5).stroke({ width: 1.4, color: SPLINTER_CYAN, alpha: 0.72 });
            }
            // Steel dart streak
            g.moveTo(prevX, prevY).lineTo(curX, curY)
                .stroke({ width: 2.5, color: SPLINTER_CYAN, alpha: 0.55 });
            g.moveTo((prevX + curX) * 0.5, (prevY + curY) * 0.5).lineTo(curX, curY)
                .stroke({ width: 2.2, color: SPLINTER_WHITE, alpha: 1 });
            g.circle(curX, curY, 2.8).fill({ color: SPLINTER_WHITE, alpha: 1 });
        }
    }

    _drawBlasts(g, blasts, nowMs) {
        for (const b of blasts) {
            const age = Math.max(0, nowMs - b.startMs);
            const frac = Math.min(1, age / Math.max(1, b.durationMs));
            const inv = 1 - frac;
            if (b.kind === "atomic-bomber") {
                const shockR = b.radiusPx * (0.2 + 1.15 * Math.sqrt(frac));
                // Blinding initial flash
                if (frac < 0.25) {
                    const fa = (1 - frac / 0.25) * 0.85;
                    g.circle(b.x, b.y, b.radiusPx * 0.9).fill({ color: ATOM_CORE, alpha: fa });
                }
                // Double shockwave rings
                g.circle(b.x, b.y, shockR).stroke({ width: 5 * inv + 1, color: ATOM_CORE, alpha: 0.75 * inv });
                g.circle(b.x, b.y, shockR * 0.78).stroke({ width: 3 * inv + 1, color: ATOM_FIRE, alpha: 0.65 * inv });
                // Rising mushroom stem + fireball cap
                const rise = Math.min(1, frac * 1.4) * 145;
                g.rect(b.x - 22 * (1 - 0.3 * frac), b.y - rise, 44 * (1 - 0.3 * frac), rise)
                    .fill({ color: ATOM_SMOKE, alpha: 0.65 * inv });
                g.ellipse(b.x, b.y - rise, b.radiusPx * 0.42 * (0.65 + 0.55 * frac), b.radiusPx * 0.24 * (0.6 + 0.4 * frac))
                    .fill({ color: frac < 0.45 ? ATOM_FIRE : ATOM_SMOKE, alpha: 0.82 * inv });
                g.ellipse(b.x, b.y - rise - 10, b.radiusPx * 0.28 * (0.6 + 0.45 * frac), b.radiusPx * 0.16)
                    .fill({ color: ATOM_CORE, alpha: 0.7 * Math.max(0, 1 - frac * 1.5) });
            } else if (b.kind === "crystal-gas-rocket") {
                g.circle(b.x, b.y, b.radiusPx * (0.4 + 0.8 * frac))
                    .fill({ color: GAS_FILL, alpha: 0.4 * inv })
                    .stroke({ width: 2.5, color: GAS_EDGE, alpha: 0.8 * inv });
            } else if (b.kind === "splinter-split") {
                const apexY = b.y - 240;
                g.circle(b.x, apexY, 24 + 90 * frac).fill({ color: SPLINTER_WHITE, alpha: 0.75 * inv });
                g.circle(b.x, apexY, 34 + 130 * frac).stroke({ width: 3, color: SPLINTER_CYAN, alpha: 0.85 * inv });
            } else if (b.kind === "core-breach") {
                this._drawCoreBreach(g, b, frac);
            } else if (b.kind === "splinter-dart") {
                g.circle(b.x, b.y, 6 + 22 * frac).stroke({ width: 2, color: SPLINTER_CYAN, alpha: 0.85 * inv });
                g.circle(b.x, b.y, 4 + 9 * frac).fill({ color: SPLINTER_WHITE, alpha: 0.9 * inv });
            }
        }
    }

    /** A white flash, rings that run out over the ground, and a blue column that spreads into an anvil. */
    _drawCoreBreach(g, { x, y, radiusPx }, frac) {
        const inv = 1 - frac;
        if (frac < 0.12) g.circle(x, y, radiusPx * 1.6).fill({ color: SPLINTER_WHITE, alpha: 0.9 * (1 - frac / 0.12) });
        for (const late of [0, 0.12, 0.24, 0.36]) {
            const t = (frac - late) / (1 - late);
            if (t > 0) g.circle(x, y, radiusPx * 1.5 * Math.sqrt(t)).stroke({ width: 10 * (1 - t) + 1, color: SPLINTER_CYAN, alpha: 0.7 * (1 - t) });
        }
        const rise = Math.min(1, frac * 2.2);
        const height = radiusPx * 0.75 * (1 - (1 - rise) ** 2);
        const fade = Math.min(1, inv * 3);
        for (const [wide, alpha] of [[0.16, 0.22], [0.1, 0.3], [0.05, 0.55]]) {
            g.rect(x - radiusPx * wide, y - height, radiusPx * wide * 2, height).fill({ color: wide < 0.06 ? SPLINTER_WHITE : SPLINTER_CYAN, alpha: alpha * fade });
        }
        const spread = Math.max(0, (frac - 0.2) / 0.8) ** 0.6;
        for (const [share, alpha] of [[1, 0.2], [0.72, 0.25], [0.45, 0.35], [0.2, 0.5]]) {
            g.ellipse(x, y - height, radiusPx * (0.14 + 0.7 * spread) * share, radiusPx * (0.07 + 0.11 * spread) * share)
                .fill({ color: share < 0.3 ? SPLINTER_WHITE : SPLINTER_CYAN, alpha: alpha * fade });
        }
    }

    render() {
        if (this.destroyed) return;
        const g = this.gfx;
        g.clear();
        const sw = this.superweaponSystem;
        if (!sw) return;
        const nowMs = Math.trunc(this.world?.simTimeMs ?? 0);
        this._drawClouds(g, sw.activeClouds, nowMs);
        this._drawStrikes(g, sw, nowMs);
        this._drawDarts(g, sw.activeDarts);
        this._drawBlasts(g, sw.recentBlasts, nowMs);
        this._drawAimReticle(g, nowMs);
    }

    destroy() {
        this.gfx.destroy();
        this.container.destroy({ children: true });
        super.destroy();
    }
}
