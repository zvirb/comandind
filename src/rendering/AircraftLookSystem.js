/**
 * Shows aircraft high above the ground: their picture is moved up, and a shadow
 * of the same picture lies on the ground below. They climb when they leave their
 * airfield and sink when they are back on it. It only reads the match.
 */

import * as PIXI from "pixi.js";
import { MovementComponent, SpriteComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { System } from "../ecs/System.js";
import { airLiftOf, flightKindOf, isOnAirfield, setLift, shadowOffset, stepLift, wantedLift } from "../ecs/air/flightHeight.js";
import { liftJobHeight } from "../ecs/air/fieldLanding.js";
import { TransportComponent, isSlungLoad } from "../ecs/transport/UnitTransportSystem.js";
import { FLYING, STANDING_LAYER } from "./StandingLayerSystem.js";
import { groundLiftAt } from "../map/groundLift.js";

const SHADOW_ALPHA = 0.36;
/** At night the moon still throws a faint one. */
const NIGHT_SHARE = 0.4;
/** From high up a shadow is a little smaller than the aircraft (docs/design-system/unit-art-spec.md). */
const SHADOW_SCALE = 0.94;
/** A vehicle hangs this many px under the helicopter, on four ropes. */
const ROPE = 46;
const ROPE_ENDS = [[-11, -7], [11, -7], [-11, 7], [11, 7]];

export class AircraftLookSystem extends System {
    /** @param {() => number} options.getSunlight - 1 by day, 0 at night */
    constructor(world, { application, getSunlight = () => 1 }) {
        super(world);
        this.priority = 10.2; // after RenderingSystem, which puts sprites on their place on the ground
        Object.assign(this, { application, getSunlight });
        this.shadows = new Map(); // entity -> sprite
        this.loads = new Map(); // entity -> { look, picture, rope } of the vehicle on its hook (U23)
        this.shownAt = null;
        this.stepSeconds = 0;
    }

    matchesEntity(entity) {
        return entity.getComponent(MovementComponent)?.movementClass === "air"
            && entity.hasComponent(UnitComponent)
            && entity.hasComponent(TransformComponent)
            && entity.hasComponent(SpriteComponent);
    }

    onEntityAdded(entity) {
        this.shadows.set(entity, null);
    }

    onEntityRemoved(entity) {
        this.shadows.get(entity)?.destroy();
        this.shadows.delete(entity);
        this.changeLoad(entity, null);
    }

    update(deltaTime) {
        this.stepSeconds = deltaTime;
    }

    render(interpolation = 1) {
        super.render(interpolation);
        if (this.destroyed) return;
        const now = this.world.simTimeMs + (interpolation - 1) * this.stepSeconds * 1000;
        const seconds = this.shownAt === null ? 0 : Math.max(0, now - this.shownAt) / 1000;
        this.shownAt = now;
        const alpha = SHADOW_ALPHA * (NIGHT_SHARE + (1 - NIGHT_SHARE) * this.getSunlight());
        for (const entity of this.entities) {
            if (!entity.active || entity.destroyed) continue;
            const wanted = liftJobHeight(entity) ?? wantedLift(flightKindOf(entity.getComponent(UnitComponent)), isOnAirfield(entity, this.world));
            const isNew = this.shadows.get(entity) === null;
            const lift = isNew ? wanted : stepLift(airLiftOf(entity), wanted, seconds);
            setLift(entity, lift);
            const { sprite, visible } = entity.getComponent(SpriteComponent);
            if (!sprite || sprite.destroyed) continue;
            const shadow = this.shadows.get(entity) ?? this.addShadow(entity);
            shadow.visible = visible && sprite.visible;
            const load = shadow.visible ? this.loadUnder(entity) : null;
            if ((this.loads.get(entity)?.look ?? null) !== load) this.changeLoad(entity, load);
            if (!shadow.visible) continue;
            const { x, y } = entity.getComponent(TransformComponent).getInterpolated(interpolation);
            const offset = shadowOffset(lift);
            shadow.texture = sprite.texture;
            shadow.anchor.copyFrom(sprite.anchor);
            // The shadow lies on the ground under it, high on a plateau or down in a pit (M69)
            shadow.position.set(x + offset.x, y + offset.y - groundLiftAt(this.world?.tileMap, x, y));
            shadow.scale.set(sprite.scale.x * SHADOW_SCALE, sprite.scale.y * SHADOW_SCALE);
            shadow.rotation = sprite.rotation;
            shadow.alpha = alpha * sprite.alpha;
            sprite.y = y - lift;
            if (load) this.showLoad(entity, x, y, lift);
        }
    }

    /** The SpriteComponent of the vehicle on its hook, or null. */
    loadUnder(entity) {
        const transport = entity.getComponent(TransportComponent);
        if (!transport?.sling || transport.passengerIds.length !== 1) return null;
        const load = this.world.getEntityById(transport.passengerIds[0]);
        const look = isSlungLoad(transport, load) ? load.getComponent(SpriteComponent) : null;
        return look?.texture && !look.texture.destroyed ? look : null;
    }

    /** RenderingSystem takes the picture of a vehicle away when it is lifted, and shows it again when it is put down. */
    changeLoad(entity, look) {
        const before = this.loads.get(entity);
        if (before && !before.look.sprite && !before.picture.destroyed) before.picture.parent?.removeChild(before.picture);
        before?.rope.destroy();
        if (!look) {
            this.loads.delete(entity);
            return;
        }
        const rope = new PIXI.Graphics({ eventMode: "none" });
        this.application.addToLayer(look.texture, STANDING_LAYER);
        this.application.addToLayer(rope, STANDING_LAYER);
        this.loads.set(entity, { look, picture: look.texture, rope });
    }

    showLoad(entity, x, y, lift) {
        const { picture, rope } = this.loads.get(entity);
        const loadY = y - Math.max(0, lift - ROPE);
        picture.visible = true;
        picture.position.set(x, loadY);
        picture.zIndex = FLYING - 0.5;
        rope.zIndex = FLYING - 0.4;
        rope.clear();
        for (const [dx, dy] of ROPE_ENDS) rope.moveTo(x, y - lift).lineTo(x + dx, loadY + dy);
        rope.stroke({ width: 1.5, color: 0x1c1917, alpha: 0.85 });
    }

    /** It falls on everything that stands, and lies under every aircraft. */
    addShadow(entity) {
        const shadow = new PIXI.Sprite({ eventMode: "none", tint: 0x000000, zIndex: FLYING - 1, roundPixels: true });
        this.application.addToLayer(shadow, STANDING_LAYER);
        this.shadows.set(entity, shadow);
        return shadow;
    }

    destroy() {
        for (const shadow of this.shadows.values()) shadow?.destroy();
        this.shadows.clear();
        for (const { rope } of this.loads.values()) rope.destroy();
        this.loads.clear();
        super.destroy();
    }
}
