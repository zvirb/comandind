/**
 * Shows what HerdSystem runs: the wheat round each farm as it ripens, the
 * pasture with its fence and gate, and the animals as they walk, run, graze,
 * look around, and fall when hunted (EC14 / RA12).
 * It only reads the simulation.
 */

import * as PIXI from "pixi.js";
import { HealthComponent, SpriteComponent, TransformComponent } from "../ecs/Component.js";
import { AnimalComponent } from "../ecs/ResourceComponents.js";
import { System } from "../ecs/System.js";
import { SPECIES } from "../game/livestock.js";
import { AtlasSprite } from "./AtlasSprite.js";
import { ANIMAL_FALL_MS, advanceAnimalMotion, animalMotionPicture, startAnimalMotion } from "./animalMotion.js";

/** Under the lines and rubble on the ground (-1 and -0.5). */
const FIELD_Z = -2;
/** Wheat frames: 0 to 4 grow, 5 is just cut. */
const CUT = 5;
const CUT_SHARE = 0.12;
const TURF = { temperate: [0x5d8641, 0x7eb34d], desert: [0xae9563, 0x9c9b4d], winter: [0xcfd9df, 0x8da18f] };
const [POST, RAIL, OUTLINE] = [0x7a5230, 0xa4784b, 0x141418];
const RAIL_HEIGHTS = [-10, -5];
/** Fallen hunted animals lie briefly then fade out cleanly. */
const LIE_MS = 7000;
const FADE_MS = 2000;
const MAX_FALLEN = 60;
const FALLEN_Z = -0.4;

export class FarmLookSystem extends System {
    constructor(world, { application, textures, herds, tileMap, biome }) {
        super(world);
        this.requiredComponents = [AnimalComponent, SpriteComponent];
        this.priority = 9.5; // before RenderingSystem
        Object.assign(this, { application, textures, herds, tileMap, turf: TURF[biome] ?? TURF.temperate });
        this.fields = new Map(); // farm id -> { key, container, wheat, frame }
        this.motions = new Map(); // entity -> { sprite, motion, scaleY }
        this.fallen = []; // { sprite, start }
        this.stepMs = 0;
    }

    update(deltaTime) {
        this.stepMs = deltaTime * 1000;
    }

    onEntityRemoved(entity) {
        const entry = this.motions.get(entity);
        this.motions.delete(entity);
        if (entry && entity.getComponent(HealthComponent)?.isDead) this.fall(entry);
    }

    render(interpolation = 1) {
        super.render(interpolation);
        if (this.destroyed) return;
        const now = (this.world?.simTimeMs ?? 0) + (interpolation - 1) * this.stepMs;
        for (const entity of this.entities) this.showAnimal(entity, interpolation, now);
        this.showFallen(now);
        for (const id of [...this.fields.keys()]) if (!this.herds.farms.has(id)) this.clear(id);
        for (const [id, laid] of this.herds.farms) this.showFields(id, laid);
    }

    showAnimal(entity, interpolation, now) {
        const spriteComponent = entity.getComponent(SpriteComponent);
        const { sprite } = spriteComponent;
        const animal = entity.getComponent(AnimalComponent);
        if (sprite instanceof AtlasSprite && sprite.spriteDef.facings > 1) {
            const transform = entity.getComponent(TransformComponent);
            const { x, y } = transform.getInterpolated(interpolation);
            const scaleY = Math.abs(transform.scaleY || 1);
            let entry = this.motions.get(entity);
            if (entry?.sprite !== sprite) {
                sprite.setSmooth();
                entry = {
                    sprite,
                    scaleY,
                    motion: startAnimalMotion({ x, y, heading: transform.rotation, now, seed: animal.seed || entity.id })
                };
                this.motions.set(entity, entry);
            }
            entry.scaleY = scaleY;
            const stridePx = (SPECIES[animal.species]?.stridePx ?? 18) * Math.max(0.55, scaleY);
            advanceAnimalMotion(entry.motion, {
                x, y, now,
                course: transform.rotation,
                moving: animal.path.length > 0,
                fleeing: Boolean(animal.fleeing),
                stridePx
            });
            const { animation, frame } = animalMotionPicture(entry.motion, (name) => sprite.frameCount(name));
            sprite.showFrame(animation, frame);
            spriteComponent.heading = entry.motion.heading;
            return;
        }
        // Fallback for legacy 1-facing `livestock` sheet
        const animation = `${animal.species}-${animal.path.length > 0 ? "walk" : "graze"}`;
        if (sprite?.setAnimation && sprite.animation !== animation) sprite.setAnimation(animation);
    }

    fall({ motion, sprite, scaleY }) {
        if (sprite.frameCount("death") === 0) return;
        const body = new AtlasSprite(sprite.spriteDef, sprite.frameTextures, { animation: "death", teamColor: sprite.teamColor });
        body.setSmooth();
        body.setHeading(motion.heading);
        body.showFrame("death", 0);
        body.position.set(motion.x, motion.y);
        const artScale = sprite.displayScale ?? 1;
        body.scale.set(scaleY * artScale, scaleY * artScale);
        body.zIndex = FALLEN_Z;
        body.eventMode = "none";
        this.application.addToLayer(body, "buildings");
        this.fallen.push({ sprite: body, start: motion.now });
        if (this.fallen.length > MAX_FALLEN) this.fallen.shift().sprite.destroy({ children: true });
    }

    showFallen(now) {
        this.fallen = this.fallen.filter(({ sprite, start }) => {
            const age = now - start;
            if (age >= LIE_MS + FADE_MS) {
                sprite.destroy({ children: true });
                return false;
            }
            const count = sprite.frameCount("death");
            sprite.showFrame("death", Math.min(count - 1, Math.floor((Math.max(0, age) / ANIMAL_FALL_MS) * count)));
            sprite.alpha = Math.min(1, (LIE_MS + FADE_MS - age) / FADE_MS);
            return true;
        });
    }

    /** The map grew on its north or west side (LM02). */
    shiftPosition({ x = 0, y = 0 }) {
        for (const { motion } of this.motions.values()) {
            motion.x += x;
            motion.y += y;
        }
        for (const { sprite } of this.fallen) sprite.position.set(sprite.x + x, sprite.y + y);
    }

    clear(id) {
        this.fields.get(id)?.container.destroy({ children: true });
        this.fields.delete(id);
    }

    showFields(id, { farm, wheat, pen }) {
        const key = JSON.stringify([this.tileMap.width, wheat, pen]);
        if (this.fields.get(id)?.key !== key) {
            this.clear(id);
            this.fields.set(id, this.drawFields(key, wheat, pen));
        }
        const field = this.fields.get(id);
        const frame = farm.ripe < CUT_SHARE ? CUT : Math.min(CUT - 1, Math.floor(((farm.ripe - CUT_SHARE) / (1 - CUT_SHARE)) * CUT));
        if (frame === field.frame) return;
        field.frame = frame;
        const texture = this.textures?.getFrameTexture("farm-resources", "wheat", frame);
        if (texture) for (const sprite of field.wheat) sprite.texture = texture;
    }

    drawFields(key, tiles, pen) {
        const container = new PIXI.Container();
        container.eventMode = "none";
        container.zIndex = FIELD_Z;
        if (pen) container.addChild(this.drawPen(pen));
        const { tileSize, width } = this.tileMap;
        const wheat = tiles.map((tile) => {
            const sprite = container.addChild(new PIXI.Sprite());
            // The plot on the picture has its middle a little under that of the picture
            sprite.anchor.set(0.5, 0.57);
            sprite.position.set((tile % width + 0.5) * tileSize, (Math.floor(tile / width) + 0.5) * tileSize);
            sprite.scale.set(1.16, 1.5);
            return sprite;
        });
        this.application.addToLayer(container, "buildings");
        return { key, container, wheat, frame: null };
    }

    drawPen({ tiles, gate }) {
        const { tileSize: t, width } = this.tileMap;
        const inside = new Set(tiles);
        const g = new PIXI.Graphics();
        const [turf, tuft] = this.turf;
        for (const tile of tiles) g.rect(tile % width * t, Math.floor(tile / width) * t, t, t);
        g.fill(turf);
        for (const tile of tiles) {
            const [x, y] = [tile % width * t, Math.floor(tile / width) * t];
            for (let i = 0; i < 4; i++) {
                // Scattered, but the same each time it is drawn
                const [tx, ty] = [x + 6 + (tile * 13 + i * 17) % (t - 12), y + 8 + (tile * 7 + i * 23) % (t - 12)];
                g.moveTo(tx - 2, ty - 4).lineTo(tx, ty).lineTo(tx + 2, ty - 4);
            }
        }
        g.stroke({ width: 1.5, color: tuft });

        const posts = new Map();
        const rails = [];
        for (const tile of tiles) {
            const [tx, ty] = [tile % width, Math.floor(tile / width)];
            for (const [dx, dy, x1, y1, x2, y2] of [[0, -1, 0, 0, 1, 0], [0, 1, 0, 1, 1, 1], [-1, 0, 0, 0, 0, 1], [1, 0, 1, 0, 1, 1]]) {
                const next = tile + dx + dy * width;
                if (inside.has(next)) continue;
                const [a, b] = [{ x: (tx + x1) * t, y: (ty + y1) * t }, { x: (tx + x2) * t, y: (ty + y2) * t }];
                for (const post of [a, b]) posts.set(`${post.x},${post.y}`, post);
                // The gate stands open
                if (gate?.inside !== tile || gate.outside !== next) rails.push([a, b]);
            }
        }
        for (const [w, color] of [[4, OUTLINE], [2.2, RAIL]]) {
            for (const [a, b] of rails) for (const h of RAIL_HEIGHTS) g.moveTo(a.x, a.y + h).lineTo(b.x, b.y + h);
            g.stroke({ width: w, color });
        }
        for (const { x, y } of [...posts.values()].sort((a, b) => a.y - b.y)) g.rect(x - 2.5, y - 13, 5, 15);
        g.fill(POST).stroke({ width: 1, color: OUTLINE });
        return g;
    }

    destroy() {
        for (const { sprite } of this.fallen) sprite.destroy({ children: true });
        this.fallen.length = 0;
        this.motions.clear();
        for (const id of [...this.fields.keys()]) this.clear(id);
        super.destroy();
    }
}
