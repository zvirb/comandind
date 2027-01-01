/**
 * Draws the buildings that the player still believes in although they no longer stand (FW03, see BuildingMemory). These
 * are pictures only. They are no entities, because every computer in a match has to number its entities alike.
 */

import { BuildingComponent, SpriteComponent, TransformComponent } from "../ecs/Component.js";
import { AtlasSprite } from "../rendering/AtlasSprite.js";
import { STANDING_LAYER, footOf } from "../rendering/StandingLayerSystem.js";

const STILL = { working: false, now: 0 };

export class GoneBuildings {
    /**
     * @param {object} options
     * @param {World} options.world
     * @param {Application} options.application
     * @param {() => BuildingMemory|null} options.getMemory
     * @param {(seen: object) => SpriteComponent} options.makeSprite - the picture of a remembered building
     * @param {(seen: object, baseTint: number) => number} [options.tintOf] - its colour at this time of day
     */
    constructor({ world, application, getMemory, makeSprite, tintOf = (_, baseTint) => baseTint }) {
        Object.assign(this, { world, application, getMemory, makeSprite, tintOf });
        this.shown = new Map(); // what was seen -> stand-in with the components that the drawing reads
    }

    /** @param {BuildingLookSystem} looks - draws the stages and damage of every building */
    render(looks) {
        const gone = new Set(this.getMemory()?.gone(this.world) ?? []);
        for (const seen of this.shown.keys()) if (!gone.has(seen)) this.drop(seen, looks);
        for (const seen of gone) {
            if (!this.shown.has(seen)) this.shown.set(seen, this.standIn(seen));
            const entity = this.shown.get(seen);
            const transform = entity.getComponent(TransformComponent);
            transform.x = seen.x;
            transform.y = seen.y;
            const component = entity.getComponent(SpriteComponent);
            const { sprite, layer } = component;
            if (!sprite) continue;
            component.tint = this.tintOf(seen, component.baseTint ?? 0xffffff);
            sprite.position.set(seen.x, seen.y);
            if (sprite instanceof AtlasSprite) sprite.setHeading(seen.heading);
            sprite.scale.set(sprite.displayScale ?? 1);
            if (layer === STANDING_LAYER) sprite.zIndex = Math.round(footOf(entity));
            looks.showStage(entity, seen.look, 1, STILL);
            sprite.alpha = component.alpha;
            sprite.tint = component.tint;
        }
    }

    standIn(seen) {
        const component = this.makeSprite(seen);
        component.sprite = component.texture;
        component.sprite?.anchor?.set(component.anchor.x, component.anchor.y);
        if (component.sprite) {
            component.sprite.eventMode = "none";
            this.application.addToLayer(component.sprite, component.layer);
        }
        const parts = new Map([[TransformComponent, new TransformComponent(seen.x, seen.y)], [SpriteComponent, component], [BuildingComponent, seen.look]]);
        return { id: seen.id, active: true, getComponent: (type) => parts.get(type) ?? null, hasComponent: (type) => parts.has(type) };
    }

    drop(seen, looks) {
        const entity = this.shown.get(seen);
        looks?.clearRising(entity);
        const { sprite } = entity.getComponent(SpriteComponent);
        if (sprite && !sprite.destroyed) sprite.destroy({ children: true, texture: false });
        this.shown.delete(seen);
    }

    destroy(looks) {
        for (const seen of [...this.shown.keys()]) this.drop(seen, looks);
    }
}
