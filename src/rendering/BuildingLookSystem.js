/**
 * Shows the state of every building in a running match (C17, B03, EC06, DS14):
 * the stages of going up and being sold, scorched and burning looks with smoke
 * and fire on top, and the rubble that stays for a while.
 *
 * It only reads the simulation and runs on match time. Nothing here is saved:
 * a loaded match gets its smoke and rubble back from the components.
 */

import * as PIXI from "pixi.js";
import { System } from "../ecs/System.js";
import { BuildingComponent, SpriteComponent, TransformComponent } from "../ecs/Component.js";
import { RubbleComponent } from "../ecs/combat/BuildingDamageSystem.js";
import { matchSpriteIds } from "../data/gameData.js";
import { buildingPicture, damageEffects } from "./effectLooks.js";

/** Rubble fades over the end of its time. */
const RUBBLE_FADE_MS = 3000;
/** Over the lines on the ground (-1), under everything that stands (0). */
const RUBBLE_Z = -0.5;
/** How wide the drawn heap of the shared rubble picture is, in px. */
const RUBBLE_ART_WIDTH = 80;
/** A placeholder shape has no building stages, so it turns solid instead. */
const PLACEHOLDER_ALPHA = 0.3;

export class BuildingLookSystem extends System {
    constructor(world, { application, textures, teamColor = () => 0xffffff, tileSize = 48 }) {
        super(world);
        this.priority = 9.5; // before RenderingSystem, which applies tint and alpha
        Object.assign(this, { application, textures, teamColor, tileSize });
        this.smoke = new Map(); // entity to { key, parts: [{ sprite, id, animation, x, y }] }
        this.rubble = new Map(); // entity to its picture
        this.container = new PIXI.Container();
        this.container.eventMode = "none";
        application.addToLayer(this.container, "effects");
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent)
            && (entity.hasComponent(RubbleComponent) || (entity.hasComponent(BuildingComponent) && entity.hasComponent(SpriteComponent)));
    }

    onEntityRemoved(entity) {
        this.clearSmoke(entity);
        this.rubble.get(entity)?.destroy({ children: true });
        this.rubble.delete(entity);
    }

    clearSmoke(entity) {
        for (const { sprite } of this.smoke.get(entity)?.parts ?? []) sprite.destroy();
        this.smoke.delete(entity);
    }

    render() {
        super.render();
        if (this.destroyed) return;
        for (const entity of this.entities) {
            const rubble = entity.getComponent(RubbleComponent);
            if (rubble) {
                this.showRubble(entity, rubble);
                continue;
            }
            const building = entity.getComponent(BuildingComponent);
            this.showStage(entity.getComponent(SpriteComponent), building);
            this.showSmoke(entity, building);
        }
    }

    /** The right frames of the building's own sheet. */
    showStage(spriteComponent, building) {
        const { sprite } = spriteComponent;
        if (!sprite) return;
        const stages = sprite.spriteDef?.animations.build?.frames[0].length ?? 0;
        const { animation, frame } = buildingPicture(building, stages || undefined);
        const isPlaceholder = stages === 0;
        if (building.constructing && isPlaceholder) {
            spriteComponent.alpha = PLACEHOLDER_ALPHA + (1 - PLACEHOLDER_ALPHA) * building.constructionProgress;
        } else if (sprite.shownStage === "build" && isPlaceholder) {
            spriteComponent.alpha = 1;
        }
        if (sprite.shownStage !== animation) {
            // A sprite starts out idle, so it is left alone until something happens to it
            if (sprite.shownStage !== undefined || animation !== "idle") sprite.setAnimation?.(animation);
            sprite.shownStage = animation;
        }
        if (frame !== null && !isPlaceholder) sprite.gotoAndStop(frame);
    }

    showSmoke(entity, building) {
        const key = building.constructing ? "" : building.damageState;
        const shown = this.smoke.get(entity);
        if (!shown || shown.key !== key) {
            this.clearSmoke(entity);
            const { footprintWidth, footprintHeight } = building;
            const parts = damageEffects(entity.id, building, footprintWidth, footprintHeight, this.tileSize)
                .filter(({ id }) => this.textures?.getSpriteConfig(id))
                .map((part) => {
                    const sprite = this.container.addChild(new PIXI.Sprite());
                    const { anchor: [ax, ay], displayScale = 1 } = this.textures.getSpriteConfig(part.id);
                    sprite.anchor.set(ax, ay);
                    sprite.scale.set(part.scale * displayScale);
                    return { ...part, sprite };
                });
            this.smoke.set(entity, { key, parts });
        }
        const { x, y } = entity.getComponent(TransformComponent);
        this.smoke.get(entity).parts.forEach(({ sprite, id, animation, x: dx, y: dy }, i) => {
            const { frames, fps } = this.textures.getSpriteConfig(id).animations[animation];
            // Each plume is at its own point of the loop, so they don't puff together
            const frame = (Math.floor(this.world.simTimeMs * fps / 1000) + entity.id + i * 3) % frames[0].length;
            sprite.texture = this.textures.getFrameTexture(id, animation, frame);
            sprite.position.set(x + dx, y + dy);
        });
    }

    /** The building's own ruin, or the shared heap when it has none. */
    ruinOf({ buildingType, faction, footprintWidth }) {
        const own = matchSpriteIds(faction, buildingType)
            .find((id) => this.textures?.getSpriteConfig(id)?.animations.destroyed);
        if (own) {
            const ruin = this.textures.createAnimatedSprite(own, "destroyed", { teamColor: this.teamColor(faction) });
            ruin.stop();
            return ruin;
        }
        const texture = this.textures?.getFrameTexture("fx-building-damage", "rubble");
        if (!texture) return null;
        const heap = new PIXI.Sprite(texture);
        heap.anchor.set(...this.textures.getSpriteConfig("fx-building-damage").anchor);
        heap.scale.set(footprintWidth / RUBBLE_ART_WIDTH);
        return heap;
    }

    showRubble(entity, rubble) {
        if (!this.rubble.has(entity)) {
            const ruin = this.ruinOf(rubble);
            if (ruin) {
                ruin.zIndex = RUBBLE_Z;
                ruin.eventMode = "none";
                this.application.addToLayer(ruin, "buildings");
            }
            this.rubble.set(entity, ruin);
        }
        const ruin = this.rubble.get(entity);
        if (!ruin) return;
        const { x, y } = entity.getComponent(TransformComponent);
        ruin.position.set(x, y);
        const left = rubble.createdAtMs + rubble.durationMs - this.world.simTimeMs;
        ruin.alpha = rubble.durationMs > 0 ? Math.min(1, Math.max(0, left / RUBBLE_FADE_MS)) : 1;
    }

    destroy() {
        for (const entity of [...this.entities]) this.onEntityRemoved(entity);
        super.destroy();
        this.container.destroy({ children: true });
    }
}
