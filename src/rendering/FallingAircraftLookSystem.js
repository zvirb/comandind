/**
 * Draws aircraft that fall from the sky (C27): the aircraft sinking and
 * turning, a trail of smoke behind it, its shadow, and a dark patch on the
 * ground that grows where it is going to land. It only reads the match, and
 * every picture follows from the fall and the time, so it is right again after
 * loading and holds still in a paused match.
 */

import * as PIXI from "pixi.js";
import { System } from "../ecs/System.js";
import { FALL_CAUSES, FallingAircraftComponent } from "../ecs/air/FallingAircraft.js";
import { FLIGHT_HEIGHTS, shadowPlace } from "../ecs/air/flightHeight.js";
import { groundLiftAt } from "../map/groundLift.js";
import { AtlasSprite } from "./AtlasSprite.js";
import { puffPicture } from "./effectLooks.js";
import { FLYING, STANDING_LAYER } from "./StandingLayerSystem.js";

const PUFF_EVERY_MS = 70;
const PUFF_MS = 1500;
const MAX_PUFFS = Math.ceil(PUFF_MS / PUFF_EVERY_MS);
const SMOKE = 0x3a3633;
const THIN_SMOKE = 0xb9b6b0; // engines that stopped for lack of fuel
const PATCH_ALPHA = 0.6;
const PATCH_ART_RADIUS = 64;
const TURNS_PER_SECOND = 1.1;
const SPINS = new Set(["helicopter"]);

export class FallingAircraftLookSystem extends System {
    /**
     * @param {(fall: FallingAircraftComponent) => PIXI.Sprite} options.makeSprite
     * @param {TextureAtlasManager} options.textures
     * @param {() => number} [options.getSunlight] - 1 by day, 0 at night
     */
    constructor(world, { application, textures, makeSprite, getSunlight = () => 1, reducedMotion = false }) {
        super(world);
        this.priority = 10.3;
        this.requiredComponents = [FallingAircraftComponent];
        Object.assign(this, { application, textures, makeSprite, getSunlight, reducedMotion });
        this.pictures = new Map(); // entity -> { sprite, shadow, patch, puffs }
        this.stepSeconds = 0;
    }

    onEntityRemoved(entity) {
        const picture = this.pictures.get(entity);
        if (!picture) return;
        for (const part of [picture.sprite, picture.shadow, picture.patch, ...picture.puffs]) part.destroy();
        this.pictures.delete(entity);
    }

    update(deltaTime) {
        this.stepSeconds = deltaTime;
    }

    add(entity, fall) {
        const sprite = this.makeSprite(fall);
        sprite.zIndex = FLYING + fall.y1;
        sprite.eventMode = "none";
        const shadow = new PIXI.Sprite({ eventMode: "none", tint: 0x000000, zIndex: FLYING - 1 });
        const patch = new PIXI.Sprite({ texture: this.textures?.getFrameTexture?.("fx-explosions", "glow") ?? PIXI.Texture.EMPTY, eventMode: "none", tint: 0x000000, zIndex: FLYING - 2 });
        patch.anchor.set(0.5);
        patch.position.set(fall.x1, fall.y1);
        this.application.addToLayer(patch, STANDING_LAYER);
        this.application.addToLayer(shadow, STANDING_LAYER);
        this.application.addToLayer(sprite, STANDING_LAYER);
        const puffs = this.pictureOf(0) ? Array.from({ length: MAX_PUFFS }, (_, i) => {
            const puff = new PIXI.Sprite({ texture: this.pictureOf(i + fall.seed), eventMode: "none", visible: false, zIndex: FLYING + fall.y1 - 1 });
            puff.anchor.set(0.5);
            this.application.addToLayer(puff, STANDING_LAYER);
            return puff;
        }) : [];
        const picture = { sprite, shadow, patch, puffs };
        this.pictures.set(entity, picture);
        return picture;
    }

    /** One of the puffs that rockets leave behind, drawn larger. */
    pictureOf(pick) {
        const { id, animation } = puffPicture(pick);
        return this.textures?.getFrameTexture?.(id, animation) ?? null;
    }

    render(interpolation = 1) {
        super.render(interpolation);
        if (this.destroyed) return;
        const now = this.world.simTimeMs + (interpolation - 1) * this.stepSeconds * 1000;
        for (const entity of this.entities) {
            if (!entity.active || entity.destroyed) continue;
            const fall = entity.getComponent(FallingAircraftComponent);
            const picture = this.pictures.get(entity) ?? this.add(entity, fall);
            this.drawAircraft(fall, picture, now);
            this.drawSmoke(fall, picture.puffs, now);
            const part = fall.progress(now);
            const size = (fall.radius / PATCH_ART_RADIUS) * (1.1 - 0.3 * part);
            picture.patch.alpha = PATCH_ALPHA * part;
            picture.patch.scale.set(size, size * 0.72);
        }
    }

    liftAt(fall, now) {
        // It comes down onto the ground where it falls, also on a plateau or in a pit (U67)
        const { x, y } = fall.placeAt(now);
        return groundLiftAt(this.world?.tileMap, x, y) + (FLIGHT_HEIGHTS[fall.kind] ?? FLIGHT_HEIGHTS.air).flying * fall.height(now);
    }

    drawAircraft(fall, { sprite, shadow }, now) {
        const { x, y } = fall.placeAt(now);
        const lift = this.liftAt(fall, now);
        const part = fall.progress(now);
        const isSpinning = SPINS.has(fall.family) && !this.reducedMotion;
        const heading = fall.heading + (isSpinning ? ((now - fall.startMs) / 1000) * TURNS_PER_SECOND * Math.PI * 2 : 0);
        const side = fall.seed % 2 ? 1 : -1;
        const bank = this.reducedMotion || isSpinning ? 0 : side * part * part * 0.5;
        if (sprite instanceof AtlasSprite) {
            sprite.setHeading(heading);
            sprite.rotation = bank;
        } else {
            sprite.rotation = heading + bank;
        }
        sprite.position.set(x, y - lift);
        const place = shadowPlace(this.world?.tileMap, x, y, lift);
        shadow.texture = sprite.texture;
        shadow.anchor.copyFrom(sprite.anchor);
        shadow.scale.copyFrom(sprite.scale);
        shadow.rotation = sprite.rotation;
        shadow.position.set(place.x, place.y);
        shadow.alpha = 0.36 * (0.4 + 0.6 * this.getSunlight());
    }

    /** One puff every few moments, left behind where the aircraft was then. It spreads, rises a little and fades. */
    drawSmoke(fall, puffs, now) {
        const isDry = fall.cause === FALL_CAUSES.NO_FUEL;
        const newest = Math.floor((now - fall.startMs) / PUFF_EVERY_MS);
        for (let i = 0; i < puffs.length; i++) {
            const puff = puffs[i];
            const index = newest - i;
            const bornMs = fall.startMs + index * PUFF_EVERY_MS;
            const age = (now - bornMs) / PUFF_MS;
            puff.visible = index >= 0 && age < 1;
            if (!puff.visible) continue;
            const { x, y } = fall.placeAt(bornMs);
            const wobble = ((Math.imul(fall.seed + index, 2654435761) >>> 20) / 4096 - 0.5) * 10;
            puff.position.set(x + wobble, y - this.liftAt(fall, bornMs) - age * 14 + wobble * 0.5);
            const isHot = !isDry && age < 0.12 && !this.reducedMotion;
            puff.tint = isDry ? THIN_SMOKE : isHot ? 0xff9a3c : SMOKE;
            const size = (fall.kind === "air" ? 1 : 1.5) * (isDry ? 0.6 : 1) * (0.5 + 1.3 * age);
            puff.scale.set(size);
            puff.alpha = (isDry ? 0.35 : 0.75) * (1 - age);
        }
    }

    destroy() {
        for (const entity of [...this.pictures.keys()]) this.onEntityRemoved(entity);
        super.destroy();
    }
}
