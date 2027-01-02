/**
 * Renders neutral timed vehicle wrecks, early wreck fire, wind-leaning smoke,
 * and ground scorch marks (C06, DS16 §4–§5).
 *
 * Pure observer over `WreckComponent` entities — nothing here mutates the
 * simulation or gets saved.
 */

import * as PIXI from "pixi.js";
import { TransformComponent } from "../ecs/Component.js";
import { WreckComponent } from "../ecs/combat/UnitDeathSystem.js";
import { System } from "../ecs/System.js";
import { windSmokeLean } from "../map/wind.js";

export const WRECK_Z = -0.45;
export const SCORCH_Z = -0.6;
export const WRECK_FADE_MS = 4000;
export const WRECK_BURN_MS = 6000;
export const WRECK_SMOKE_MS = 15000;
export const SCORCH_MS = 60000;
export const SCORCH_FADE_MS = 8000;
export const MAX_SCORCHES = 60;

const WRECK_SCALES = Object.freeze({
    light: 0.95,
    medium: 1.12,
    heavy: 1.32
});
const MAX_SMOKE_ALPHA = 0.55; // DS16 §5: smoke <= 60% opacity

export class WreckLookSystem extends System {
    constructor(world, {
        application,
        textures,
        camera = null,
        getWind = () => world?.getWind?.() ?? null,
        reducedMotion = false,
        maxScorches = MAX_SCORCHES
    }) {
        super(world);
        this.priority = 9.6;
        this.requiredComponents = [TransformComponent, WreckComponent];
        Object.assign(this, { application, textures, camera, getWind, reducedMotion });
        this.maxScorches = Math.max(0, maxScorches);
        this.wrecks = new Map(); // entity -> { sprite, fire, smoke, fireAnim, smokeAnim }
        this.revealDelays = new Map(); // entity -> simTimeMs when wreck begins fading in
        this.scorches = []; // { sprite, start }
        this.container = new PIXI.Container();
        this.container.eventMode = "none";
        application.addToLayer(this.container, "effects");
    }

    /** Adjust maximum live ground scorch sprites and trim any excess (P11). */
    setMaxScorches(limit) {
        if (!Number.isFinite(limit)) return;
        this.maxScorches = Math.max(0, limit);
        while (this.scorches.length > this.maxScorches) {
            this.scorches.shift().sprite?.destroy?.({ children: true });
        }
    }

    /** Defer revealing a burnt wreck until the dying vehicle's sheet animation finishes (U34). */
    delayWreck(wreckEntity, delayMs = 320) {
        if (!wreckEntity || delayMs <= 0) return;
        const now = this.world?.simTimeMs ?? 0;
        this.revealDelays.set(wreckEntity, now + delayMs);
    }

    onEntityRemoved(entity) {
        this.revealDelays.delete(entity);
        const entry = this.wrecks.get(entity);
        if (!entry) return;
        entry.sprite?.destroy?.({ children: true });
        entry.fire?.destroy?.({ children: true });
        entry.smoke?.destroy?.({ children: true });
        this.wrecks.delete(entity);
    }

    addScorch({ x, y, heavy = false }) {
        if (this.destroyed || this.maxScorches <= 0) return null;
        const texture = this.textures?.getFrameTexture("fx-wrecks-debris", "scorch", heavy ? 1 : 0, 0);
        if (!texture) return null;
        const sprite = new PIXI.Sprite(texture);
        const cfg = this.textures?.getSpriteConfig("fx-wrecks-debris");
        const [ax, ay] = cfg?.anchor ?? [0.5, 0.5];
        sprite.anchor?.set?.(ax, ay);
        sprite.position?.set?.(x, y);
        sprite.scale?.set?.(heavy ? 1.35 : 0.95);
        sprite.alpha = 0.75;
        sprite.zIndex = SCORCH_Z;
        sprite.eventMode = "none";
        this.application.addToLayer(sprite, "buildings");
        this.scorches.push({ sprite, start: this.world?.simTimeMs ?? 0 });
        while (this.scorches.length > this.maxScorches) {
            this.scorches.shift().sprite?.destroy?.({ children: true });
        }
        return sprite;
    }

    _createWreckEntry(entity, wreck) {
        const anim = `wreck-${wreck.wreckClass || "light"}`;
        const cfg = this.textures?.getSpriteConfig("fx-wrecks-debris");
        const frameCount = cfg?.animations?.[anim]?.frames?.[0]?.length ?? 1;
        const frame = Math.abs(Math.trunc(wreck.variant || 0)) % Math.max(1, frameCount);
        const texture = this.textures?.getFrameTexture("fx-wrecks-debris", anim, frame, 0);

        let sprite = null;
        if (texture) {
            sprite = new PIXI.Sprite(texture);
            const [ax, ay] = cfg?.anchor ?? [0.5, 0.65];
            sprite.anchor?.set?.(ax, ay);
            sprite.scale?.set?.(WRECK_SCALES[wreck.wreckClass] ?? 1);
            sprite.tint = 0xffffff; // DS16 §4: burnt hull, no team colour
            sprite.zIndex = WRECK_Z;
            sprite.eventMode = "none";
            this.application.addToLayer(sprite, "buildings");
        }

        const fireAnim = `small-${1 + (Math.abs(entity.id) % 3)}`;
        const smokeAnim = `thin-${1 + (Math.abs(entity.id) % 3)}`;
        let fire = null;
        let smoke = null;

        if (this.textures?.getSpriteConfig("fx-fire")?.animations?.[fireAnim]) {
            fire = new PIXI.Sprite();
            const [fx, fy] = this.textures.getSpriteConfig("fx-fire").anchor ?? [0.5, 0.8];
            fire.anchor?.set?.(fx, fy);
            fire.eventMode = "none";
            this.container.addChild(fire);
        }
        if (this.textures?.getSpriteConfig("fx-damage-smoke")?.animations?.[smokeAnim]) {
            smoke = new PIXI.Sprite();
            const [sx, sy] = this.textures.getSpriteConfig("fx-damage-smoke").anchor ?? [0.5, 0.85];
            smoke.anchor?.set?.(sx, sy);
            smoke.eventMode = "none";
            this.container.addChild(smoke);
        }

        const entry = { sprite, fire, smoke, fireAnim, smokeAnim, wreckAnim: anim, wreckFrame: frame };
        this.wrecks.set(entity, entry);
        return entry;
    }

    /** Rebind wreck/fire/smoke sprite textures after a P11 picture-set hot-swap. */
    refreshTextures() {
        for (const entry of this.wrecks.values()) {
            if (entry.sprite) {
                const tex = this.textures?.getFrameTexture("fx-wrecks-debris", entry.wreckAnim, entry.wreckFrame, 0);
                entry.sprite.texture = tex || PIXI.Texture.EMPTY;
                entry.sprite.visible = Boolean(tex);
            }
            if (entry.fire && (!entry.fire.texture || entry.fire.texture.destroyed || !entry.fire.texture.source?.style)) {
                entry.fire.texture = PIXI.Texture.EMPTY;
                entry.fire.visible = false;
            }
            if (entry.smoke && (!entry.smoke.texture || entry.smoke.texture.destroyed || !entry.smoke.texture.source?.style)) {
                entry.smoke.texture = PIXI.Texture.EMPTY;
                entry.smoke.visible = false;
            }
        }
    }

    render(interpolation = 1) {
        super.render(interpolation);
        if (this.destroyed) return;
        const now = this.world?.simTimeMs ?? 0;
        const wind = this.getWind?.() ?? null;
        const lean = wind ? windSmokeLean(wind) : { skewX: 0, offsetX: 0, offsetY: 0, scaleY: 1 };
        const factor = wind?.factor ?? 0;

        for (const entity of this.entities) {
            if (!entity.active || entity.destroyed) continue;
            const wreck = entity.getComponent(WreckComponent);
            const transform = entity.getComponent(TransformComponent);
            if (!wreck || !transform) continue;

            const entry = this.wrecks.get(entity) || this._createWreckEntry(entity, wreck);
            const age = Math.max(0, now - wreck.createdAtMs);
            const left = wreck.durationMs > 0 ? Math.max(0, wreck.durationMs - age) : WRECK_FADE_MS;
            let revealFactor = 1;
            const revealAt = this.revealDelays.get(entity);
            if (revealAt !== undefined) {
                if (now < revealAt) {
                    revealFactor = 0;
                } else if (now < revealAt + 120) {
                    revealFactor = (now - revealAt) / 120;
                } else {
                    this.revealDelays.delete(entity);
                }
            }
            const alpha = (wreck.durationMs > 0 ? Math.min(1, left / WRECK_FADE_MS) : 1) * revealFactor;

            if (entry.sprite) {
                if (!entry.sprite.texture || entry.sprite.texture.destroyed || !entry.sprite.texture.source?.style) {
                    const tex = this.textures?.getFrameTexture("fx-wrecks-debris", entry.wreckAnim, entry.wreckFrame, 0);
                    entry.sprite.texture = tex || PIXI.Texture.EMPTY;
                    entry.sprite.visible = Boolean(tex);
                }
                entry.sprite.position?.set?.(transform.x, transform.y);
                entry.sprite.alpha = alpha;
            }

            if (entry.fire) {
                const fireCfg = this.textures?.getSpriteConfig("fx-fire");
                const animCfg = fireCfg?.animations?.[entry.fireAnim];
                const showFire = Boolean(animCfg) && age < WRECK_BURN_MS && !wreck.isCold;
                entry.fire.visible = showFire;
                if (showFire) {
                    const count = animCfg.frames[0].length || 1;
                    const frame = (Math.floor(now * (animCfg.fps || 12) / 1000) + entity.id) % count;
                    const tex = this.textures.getFrameTexture("fx-fire", entry.fireAnim, frame, 0);
                    if (tex) entry.fire.texture = tex;
                    else entry.fire.visible = false;
                    const baseScale = (fireCfg.displayScale ?? 1) * (wreck.wreckClass === "heavy" ? 0.95 : 0.72);
                    entry.fire.scale?.set?.(baseScale, baseScale);
                    entry.fire.skew?.set?.(lean.skewX * 0.42, 0);
                    entry.fire.position?.set?.(transform.x + lean.offsetX * 0.25, transform.y - 6 + lean.offsetY * 0.25);
                    entry.fire.alpha = Math.min(1, (WRECK_BURN_MS - age) / 1500) * alpha;
                }
            }

            if (entry.smoke) {
                const smokeCfg = this.textures?.getSpriteConfig("fx-damage-smoke");
                const animCfg = smokeCfg?.animations?.[entry.smokeAnim];
                const showSmoke = Boolean(animCfg) && age < WRECK_SMOKE_MS;
                entry.smoke.visible = showSmoke;
                if (showSmoke) {
                    const count = animCfg.frames[0].length || 1;
                    const frame = (Math.floor(now * (animCfg.fps || 8) / 1000) + entity.id) % count;
                    const tex = this.textures.getFrameTexture("fx-damage-smoke", entry.smokeAnim, frame, 0);
                    if (tex) entry.smoke.texture = tex;
                    else entry.smoke.visible = false;
                    const baseScale = (smokeCfg.displayScale ?? 1) * (wreck.wreckClass === "heavy" ? 1.05 : 0.8);
                    const gust = !this.reducedMotion && factor > 0
                        ? Math.sin(now * 0.004 + entity.id) * 0.035 * factor
                        : 0;
                    entry.smoke.scale?.set?.(baseScale, baseScale * lean.scaleY);
                    entry.smoke.skew?.set?.(lean.skewX + gust, 0);
                    entry.smoke.position?.set?.(transform.x + lean.offsetX, transform.y - 10 + lean.offsetY);
                    entry.smoke.alpha = Math.min(1, (WRECK_SMOKE_MS - age) / 3000) * MAX_SMOKE_ALPHA * alpha;
                }
            }
        }

        this.scorches = this.scorches.filter(({ sprite, start }) => {
            const age = Math.max(0, now - start);
            if (age >= SCORCH_MS) {
                sprite?.destroy?.({ children: true });
                return false;
            }
            const left = SCORCH_MS - age;
            sprite.alpha = 0.75 * Math.min(1, left / SCORCH_FADE_MS);
            return true;
        });
    }

    /** Keep scorch marks aligned after map expansion (LM02). */
    shiftPosition({ x = 0, y = 0 }) {
        for (const { sprite } of this.scorches) {
            if (sprite) sprite.position?.set?.(sprite.x + x, sprite.y + y);
        }
    }

    destroy() {
        for (const entity of [...this.wrecks.keys()]) this.onEntityRemoved(entity);
        this.revealDelays.clear();
        for (const { sprite } of this.scorches) sprite?.destroy?.({ children: true });
        this.scorches.length = 0;
        super.destroy();
        this.container.destroy({ children: true });
    }
}
