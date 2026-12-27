/**
 * Draws shots, muzzle flashes and explosions of a running match (C17, DS16).
 *
 * It only reads the simulation, through the hooks of ProjectileSystem and
 * BuildingDamageSystem, and runs on match time: a paused match holds still and
 * a fast one plays fast. Nothing here is saved.
 */

import * as PIXI from "pixi.js";
import { System } from "../ecs/System.js";
import { BuildingComponent, MovementComponent } from "../ecs/Component.js";
import { halfSize } from "../ecs/combat/targeting.js";
import { PROJECTILES } from "../ecs/combat/weapons.js";
import { facingForRotation } from "./atlasManifest.js";
import { collapseBlasts, explosionPicture, impactPicture, muzzlePicture, shotPicture } from "./effectLooks.js";

export const MAX_EFFECTS = 200;
const MUZZLE_MS = 80;
/** A bullet hits at once in the engine; its streak takes this long at most, and the hit shows when it arrives. */
const MAX_TRACER_MS = 120;
const TRACER_PX_PER_MS = 4;
/** How far outside the screen a picture may start and still reach into it. */
const MARGIN = 200;

export class BattleEffectsSystem extends System {
    constructor(world, { application, textures, camera = null, projectiles, tileSize = 48, reducedMotion = false }) {
        super(world);
        this.priority = 11;
        Object.assign(this, { textures, camera, projectiles, tileSize, reducedMotion });
        this.effects = []; // { picture, x, y, start, ms, ... } in match time
        this.sprites = []; // reused from frame to frame
        this.tracerMs = 0;
        this.stepSeconds = 0;
        this.container = new PIXI.Container();
        this.container.eventMode = "none";
        application.addToLayer(this.container, "effects");
    }

    matchesEntity() {
        return false;
    }

    // ---- what happened -------------------------------------------------------

    /** How far from its middle a unit or building holds its muzzle. */
    muzzleReach(attacker) {
        if (attacker.getComponent(BuildingComponent)) {
            const { halfW, halfH } = halfSize(attacker);
            return Math.min(halfW, halfH) * 0.7;
        }
        return (attacker.getComponent(MovementComponent)?.navWidth ?? 1) * this.tileSize * 0.4;
    }

    shotFired({ type, weapon, attacker, x, y, targetX, targetY }) {
        const angle = Math.atan2(targetY - y, targetX - x);
        const reach = this.muzzleReach(attacker);
        const from = { x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach };
        const flash = muzzlePicture(weapon);
        if (flash) this.add({ picture: { ...flash, facing: facingForRotation(angle, 16) }, ...from, ms: MUZZLE_MS });
        if (type !== PROJECTILES.INSTANT) return;
        const ms = Math.min(MAX_TRACER_MS, Math.max(0, Math.hypot(targetX - x, targetY - y) - reach) / TRACER_PX_PER_MS);
        this.tracerMs = ms;
        if (ms > 0) this.add({ picture: shotPicture(weapon), ...from, toX: targetX, toY: targetY, rotation: angle, ms, minor: true });
    }

    /** An instant shot lands within the same call that fired it, so its hit waits for the streak that was just added. */
    shotLanded({ type, weapon, x, y }) {
        const { minor, clear, ...picture } = impactPicture(weapon);
        this.add({ picture, x, y, delay: type === PROJECTILES.INSTANT ? this.tracerMs : 0, ms: clear, minor });
    }

    buildingFell({ entity, x, y, explosionSize, footprintWidth, footprintHeight }) {
        for (const blast of collapseBlasts(entity.id, explosionSize, footprintWidth, footprintHeight, this.tileSize)) {
            const { clear, ...picture } = explosionPicture(blast.size);
            this.add({ picture, x: x + blast.x, y: y + blast.y, delay: blast.delay, ms: clear });
        }
    }

    /** When there are too many, sparks and streaks go first, then the oldest. */
    add({ delay = 0, ...effect }) {
        if (this.effects.length >= MAX_EFFECTS) {
            const spare = this.effects.findIndex(({ minor }) => minor);
            if (spare < 0 && effect.minor) return;
            this.effects.splice(Math.max(0, spare), 1);
        }
        this.effects.push({ ...effect, start: this.world.simTimeMs + delay });
    }

    // ---- drawing -------------------------------------------------------------

    isOnScreen(x, y) {
        if (!this.camera) return true;
        const { camera } = this;
        return x > camera.x - MARGIN && y > camera.y - MARGIN
            && x < camera.x + camera.screenWidth / camera.scale + MARGIN
            && y < camera.y + camera.screenHeight / camera.scale + MARGIN;
    }

    /** Put one picture on the screen, in the next free sprite. */
    draw({ id, animation, facing = 0, scale = 1 }, frame, x, y, rotation = 0) {
        if (!this.isOnScreen(x, y)) return;
        const texture = this.textures?.getFrameTexture(id, animation, frame, facing);
        if (!texture) return; // the art is not loaded
        let sprite = this.sprites[this.used];
        if (!sprite) {
            sprite = new PIXI.Sprite();
            sprite.anchor.set(0.5);
            this.sprites.push(this.container.addChild(sprite));
        }
        this.used++;
        sprite.visible = true;
        sprite.texture = texture;
        sprite.position.set(x, y);
        sprite.rotation = rotation;
        sprite.scale.set(scale);
    }

    framesOf({ id, animation }) {
        return this.textures?.getSpriteConfig(id)?.animations[animation]?.frames[0].length ?? 1;
    }

    render(interpolation = 0) {
        if (this.destroyed) return;
        const stepMs = 1000 * this.stepSeconds;
        // Between two steps the last one is still being shown, as RenderingSystem does for units
        const now = this.world.simTimeMs + (interpolation - 1) * stepMs;
        this.used = 0;
        this.drawShots(now, (interpolation - 1) * this.stepSeconds);
        this.effects = this.effects.filter((effect) => now < effect.start + effect.ms);
        for (const effect of this.effects) {
            const { picture, x, y, start, ms } = effect;
            if (now < start) continue;
            const part = (now - start) / ms;
            if (effect.toX !== undefined) {
                this.draw(picture, picture.frame, x + (effect.toX - x) * part, y + (effect.toY - y) * part, effect.rotation);
                continue;
            }
            const count = this.framesOf(picture);
            // The first frame of an explosion is a white flash, which reduced motion leaves out
            const first = this.reducedMotion && picture.id === "fx-explosions" ? 1 : 0;
            this.draw(picture, Math.max(first, Math.min(count - 1, Math.floor(part * count))), x, y);
        }
        for (let i = this.used; i < this.sprites.length; i++) this.sprites[i].visible = false;
    }

    /** Shells, bombs and rockets in the air. `lag` is how many seconds the picture is behind the engine. */
    drawShots(now, lag) {
        for (const shot of this.projectiles.getActiveProjectiles()) {
            const flown = Math.hypot(shot.x - shot.startX, shot.y - shot.startY) + shot.speedPx * lag;
            if (flown < this.tileSize * 0.4) continue; // still in the barrel
            const picture = shotPicture(shot.weapon);
            const frame = picture.frame ?? Math.floor(Math.max(0, now) / 80) % this.framesOf(picture);
            this.draw(picture, frame, shot.x + shot.vx * lag, shot.y + shot.vy * lag - shot.z, shot.rotation);
        }
    }

    update(deltaTime) {
        this.stepSeconds = deltaTime;
    }

    shiftPosition({ x = 0, y = 0 }) {
        for (const effect of this.effects) {
            effect.x += x;
            effect.y += y;
            if (effect.toX !== undefined) {
                effect.toX += x;
                effect.toY += y;
            }
        }
    }

    destroy() {
        super.destroy();
        this.effects.length = 0;
        this.sprites.length = 0;
        this.container.destroy({ children: true });
    }
}
