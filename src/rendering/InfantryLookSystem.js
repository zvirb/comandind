/**
 * Makes people on foot move like people: they run at the pace they travel,
 * stand still when they stop, turn instead of snapping round, raise their
 * weapon at a target, and fall when they die.
 *
 * It only reads the simulation and runs on match time. Nothing here is saved.
 */

import * as PIXI from "pixi.js";
import { CombatComponent, HealthComponent, SpriteComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { System } from "../ecs/System.js";
import { AtlasSprite } from "./AtlasSprite.js";
import { FALL_MS, advanceMotion, motionPicture, startMotion } from "./infantryMotion.js";

/** The fallen lie a while and fade. The oldest go first when there are too many. */
const LIE_MS = 9000;
const FADE_MS = 2500;
const MAX_FALLEN = 80;
/** On the ground, above rubble (-0.5) and under everything that stands (0). */
const FALLEN_Z = -0.4;

export class InfantryLookSystem extends System {
    /** @param {(unitType: string) => boolean} isOnFoot whether a unit type is a person */
    constructor(world, { application, textures = null, isOnFoot }) {
        super(world);
        this.priority = 9.5; // before RenderingSystem, which places the sprite and turns it to `heading`
        Object.assign(this, { application, textures, isOnFoot });
        this.people = new Map(); // entity to { motion, sprite, tint }
        this.fallen = []; // { sprite, start, fallbackId?, fallbackAnim? }
        this.stepMs = 0;
    }

    matchesEntity(entity) {
        const unit = entity.getComponent(UnitComponent);
        return Boolean(unit) && this.isOnFoot(unit.unitType) && entity.hasComponent(TransformComponent) && entity.hasComponent(SpriteComponent);
    }

    onEntityRemoved(entity) {
        const person = this.people.get(entity);
        this.people.delete(entity);
        if (person && entity.getComponent(HealthComponent)?.isDead) this.fall(person);
    }

    update(deltaTime) {
        this.stepMs = deltaTime * 1000;
    }

    render(interpolation = 1) {
        super.render(interpolation);
        if (this.destroyed) return;
        // Between two steps the last one is still being shown, as RenderingSystem does
        const now = this.world.simTimeMs + (interpolation - 1) * this.stepMs;
        for (const entity of this.entities) this.show(entity, interpolation, now);
        this.showFallen(now);
    }

    show(entity, interpolation, now) {
        const spriteComponent = entity.getComponent(SpriteComponent);
        const { sprite } = spriteComponent;
        if (!(sprite instanceof AtlasSprite)) return; // a placeholder shape
        const transform = entity.getComponent(TransformComponent);
        const { x, y } = transform.getInterpolated(interpolation);
        const course = transform.rotation;
        let person = this.people.get(entity);
        if (person?.sprite !== sprite) {
            sprite.setSmooth();
            person = { sprite, motion: startMotion({ x, y, heading: course, now, seed: entity.id }) };
            this.people.set(entity, person);
        }
        const combat = entity.getComponent(CombatComponent);
        const target = combat?.target?.active ? combat.target.getComponent(TransformComponent) : null;
        const unit = entity.getComponent(UnitComponent);
        advanceMotion(person.motion, {
            x, y, now, course,
            aimAt: target ? Math.atan2(target.y - y, target.x - x) : null,
            shotAt: combat?.lastAttackTime || undefined,
            prone: Boolean(unit?.isProne)
        });
        const { animation, frame } = motionPicture(person.motion, (name) => sprite.frameCount(name));
        sprite.showFrame(animation, frame);
        spriteComponent.heading = person.motion.heading;
    }

    fall({ motion, sprite }) {
        if (sprite.frameCount("death") > 0) {
            const body = new AtlasSprite(sprite.spriteDef, sprite.frameTextures, { animation: "death", teamColor: sprite.teamColor });
            body.setSmooth();
            body.setHeading(motion.heading);
            body.showFrame("death", 0);
            body.position.set(motion.x, motion.y);
            body.zIndex = FALLEN_Z;
            body.eventMode = "none";
            this.application.addToLayer(body, "buildings");
            this.fallen.push({ sprite: body, start: motion.now });
        } else {
            const cfg = this.textures?.getSpriteConfig("fx-wrecks-debris");
            if (!cfg?.animations?.["infantry-death"]) return;
            const texture = this.textures.getFrameTexture("fx-wrecks-debris", "infantry-death", 0, 0);
            if (!texture) return;
            const body = new PIXI.Sprite(texture);
            const [ax, ay] = cfg.anchor ?? [0.5, 0.65];
            body.anchor?.set?.(ax, ay);
            body.position.set(motion.x, motion.y);
            body.zIndex = FALLEN_Z;
            body.eventMode = "none";
            this.application.addToLayer(body, "buildings");
            this.fallen.push({ sprite: body, start: motion.now, fallbackId: "fx-wrecks-debris", fallbackAnim: "infantry-death" });
        }
        if (this.fallen.length > MAX_FALLEN) this.fallen.shift().sprite.destroy({ children: true });
    }

    showFallen(now) {
        this.fallen = this.fallen.filter(({ sprite, start, fallbackId, fallbackAnim }) => {
            const age = now - start;
            if (age >= LIE_MS + FADE_MS) {
                sprite.destroy({ children: true });
                return false;
            }
            if (fallbackId) {
                const count = this.textures?.getSpriteConfig(fallbackId)?.animations?.[fallbackAnim]?.frames?.[0]?.length ?? 1;
                const frame = Math.min(count - 1, Math.floor(Math.max(0, age) / FALL_MS * count));
                const tex = this.textures?.getFrameTexture(fallbackId, fallbackAnim, frame, 0);
                if (tex) sprite.texture = tex;
            } else {
                const count = sprite.frameCount("death");
                sprite.showFrame("death", Math.min(count - 1, Math.floor(Math.max(0, age) / FALL_MS * count)));
            }
            sprite.alpha = Math.min(1, (LIE_MS + FADE_MS - age) / FADE_MS);
            return true;
        });
    }

    /** The map grew on its north or west side (LM02). */
    shiftPosition({ x = 0, y = 0 }) {
        for (const { motion } of this.people.values()) {
            motion.x += x;
            motion.y += y;
        }
        for (const { sprite } of this.fallen) sprite.position.set(sprite.x + x, sprite.y + y);
    }

    destroy() {
        for (const { sprite } of this.fallen) sprite.destroy({ children: true });
        this.fallen.length = 0;
        this.people.clear();
        super.destroy();
    }
}
