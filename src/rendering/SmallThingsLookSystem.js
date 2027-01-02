/**
 * Draws fences, lamp posts, stalls and the other small things of a town (M102), whole, bent or flat, with the pieces that
 * fly when one breaks. What changes where the player can't see keeps its last look until they come back. It only reads
 * the match, but for that last look.
 */
import * as PIXI from "pixi.js";
import { System } from "../ecs/System.js";
import { groundTintAt } from "../game/dayNight.js";
import { PANEL } from "../mapgen/smallThingPlaces.js";
import { getSmallThingDef, isFencePiece } from "../map/smallThings.js";
import { STANDING_LAYER } from "./StandingLayerSystem.js";
import { cameraViewBounds } from "./vehicleMotion.js";

const FLAT_LAYER = "buildings";
const DEBRIS_MS = 560;
const DEBRIS_FRAMES = 8;
const MAX_DEBRIS = 24;
/** A broken hydrant or trough runs out after a minute. */
const SPRAY_MS = 60_000;
const FRAME_MS = { spray: 110, whole: 650 };
/** Pictures between two looks at whether the player sees a changed place again. */
const SEEN_FRAMES = 20;

/** How long a piece of fence is in its drawing, in px: `SMALL_THINGS_SPAN` times the scale it is drawn in. */
const DRAWN_PANEL = 2.9 * 11.5;

const climateKey = (raw) => {
    if (raw === "desert" || raw === "australia" || raw === "western-australia") return "desert";
    return raw === "winter" || raw === "arctic" ? "winter" : "temperate";
};

export class SmallThingsLookSystem extends System {
    constructor(world, {
        application, things, textures = null, camera = null, dayNight = null, audio = null, tileSize = 48,
        getClimate = () => "temperate", isTileSeen = () => true, reducedMotion = false
    }) {
        super(world);
        this.priority = 9.55;
        Object.assign(this, { application, things, textures, camera, dayNight, audio, tileSize, getClimate, isTileSeen, reducedMotion });
        this.pools = { [STANDING_LAYER]: [], [FLAT_LAYER]: [] };
        this.used = { [STANDING_LAYER]: 0, [FLAT_LAYER]: 0 };
        this.moving = [];
        this.debris = [];
        this.frames = 0;
        this.drawn = null;
        things.onChange = (place, before, now) => this.changed(place, before, now);
    }

    isSeen(place) {
        const [, x, y] = this.things.state.places[place];
        return this.isTileSeen(Math.floor(x), Math.floor(y));
    }

    changed(place, before, now) {
        const { places, seen } = this.things.state;
        if (!this.isSeen(place)) {
            if (!(place in seen)) seen[place] = before;
            return;
        }
        delete seen[place];
        if (now !== "bent" && now !== "flat") return;
        const [type, x, y] = places[place];
        this.audio?.play("vehicle-wrecked", { at: { x: x * this.tileSize, y: y * this.tileSize }, volume: 0.3 });
        if (!this.reducedMotion && this.debris.length < MAX_DEBRIS) {
            this.debris.push({ id: `n-small-debris-${getSmallThingDef(type).debris}`, x, y, facing: place % 4, startMs: this.world.simTimeMs });
        }
    }

    /** The player came back to where something changed. */
    lookAgain() {
        if (this.frames++ % SEEN_FRAMES !== 0) return;
        const { seen } = this.things.state;
        for (const place of Object.keys(seen)) {
            if (!this.isSeen(place)) continue;
            delete seen[place];
            this.drawn = null;
        }
    }

    sprite(layer) {
        const pool = this.pools[layer];
        let sprite = pool[this.used[layer]];
        if (!sprite) {
            sprite = new PIXI.Sprite({ roundPixels: true });
            sprite.eventMode = "none";
            pool.push(sprite);
            this.application.addToLayer(sprite, layer);
        }
        this.used[layer]++;
        sprite.visible = true;
        return sprite;
    }

    /** As dark as the ground that it stands on (M98). What lies flat is under the night of the ground already. */
    tintOf(x, y, layer) {
        const clock = this.dayNight?.lighting?.clock;
        if (!clock || (layer === FLAT_LAYER && this.dayNight.isGroundLit)) return 0xffffff;
        return groundTintAt(clock, this.dayNight.getTileLight?.(Math.floor(x), Math.floor(y)) ?? 0);
    }

    put(id, animation, frame, facing, x, y, layer, size = 1) {
        const facings = this.textures?.getSpriteConfig(id)?.facings ?? 1;
        const texture = this.textures?.getFrameTexture(id, animation, frame, facing % facings);
        if (!texture) return null; // the art is not loaded
        const { anchor = [0.5, 0.5], displayScale = 1 } = this.textures.getSpriteConfig(id);
        const sprite = this.sprite(layer);
        sprite.texture = texture;
        sprite.anchor.set(anchor[0], anchor[1]);
        sprite.scale.set(displayScale * size);
        sprite.position.set(x * this.tileSize, y * this.tileSize);
        sprite.zIndex = Math.round(y * this.tileSize);
        sprite.tint = this.tintOf(x, y, layer);
        return sprite;
    }

    drawThing(place, climate) {
        const { places, changed, seen } = this.things.state;
        const [type, x, y, facing, , look] = places[place];
        const change = place in seen ? seen[place] : changed[place];
        if (change?.to === "gone") return;
        const ids = getSmallThingDef(type)?.sprites[climate];
        if (!ids) return;
        const fences = getSmallThingDef("fence").sprites[climate];
        const own = `${fences[look % fences.length]}-${type === "gate" ? "gate" : "corner"}`; // drawn for just this fence
        const isOwn = (type === "gate" || type === "fence-corner") && this.textures?.getSpriteConfig(own);
        const id = isOwn ? own : ids[look % ids.length];
        let animation = change?.to ?? "whole";
        const animations = this.textures?.getSpriteConfig(id)?.animations;
        if (change && animations?.spray && this.world.simTimeMs - change.atMs < SPRAY_MS) animation = "spray";
        const count = animations?.[animation]?.frames[0].length ?? 1;
        const layer = animation === "flat" ? FLAT_LAYER : STANDING_LAYER;
        const sprite = this.put(id, animation, 0, change?.facing ?? facing, x, y, layer, isFencePiece(type) ? PANEL * this.tileSize / DRAWN_PANEL : 1);
        if (sprite && count > 1 && !this.reducedMotion) this.moving.push({ sprite, id, animation, facing: change?.facing ?? facing, count, offset: place });
        if (animation === "spray") this.untilMs = Math.min(this.untilMs, change.atMs + SPRAY_MS);
    }

    render() {
        super.render();
        const { state } = this.things;
        if (this.destroyed || !state?.places.length) return;
        this.lookAgain();
        const { tileSize } = this;
        const nowMs = this.world.simTimeMs;
        const view = cameraViewBounds(this.camera, tileSize * 2);
        const box = view
            ? [view.left, view.top, view.right, view.bottom].map((edge) => Math.floor(edge / tileSize))
            : [0, 0, 4095, 4095];
        const clock = this.dayNight?.lighting?.clock ?? null;
        const tint = `${clock ? groundTintAt(clock) : 0xffffff}:${this.dayNight?.lastLightSig ?? ""}`;
        const isFlying = this.debris.length > 0;
        this.things.index();
        const key = `${box}:${this.things.version}:${tint}`;
        if (key !== this.drawn || nowMs >= this.untilMs || isFlying) {
            Object.assign(this, { drawn: key, moving: [], untilMs: Infinity });
            this.used[STANDING_LAYER] = this.used[FLAT_LAYER] = 0;
            const climate = climateKey(this.getClimate());
            this.things.placesIn(...box, (place) => this.drawThing(place, climate));
            this.drawDebris(nowMs);
            for (const [layer, pool] of Object.entries(this.pools)) {
                for (let i = this.used[layer]; i < pool.length; i++) pool[i].visible = false;
            }
            if (isFlying && this.debris.length === 0) this.drawn = null;
        }
        for (const { sprite, id, animation, facing, count, offset } of this.moving) {
            const frame = (Math.floor(nowMs / (FRAME_MS[animation] ?? 150)) + offset) % count;
            const texture = this.textures.getFrameTexture(id, animation, frame, facing % (this.textures.getSpriteConfig(id).facings ?? 1));
            if (texture) sprite.texture = texture;
        }
    }

    drawDebris(nowMs) {
        this.debris = this.debris.filter(({ startMs }) => nowMs - startMs < DEBRIS_MS);
        for (const { id, x, y, facing, startMs } of this.debris) {
            const frame = Math.floor((nowMs - startMs) / DEBRIS_MS * DEBRIS_FRAMES);
            const sprite = this.put(id, "fly", frame, facing, x, y, STANDING_LAYER);
            if (sprite) sprite.zIndex += this.tileSize;
        }
    }

    destroy() {
        this.things.onChange = null;
        for (const sprite of Object.values(this.pools).flat()) sprite.destroy();
        this.pools = { [STANDING_LAYER]: [], [FLAT_LAYER]: [] };
        super.destroy?.();
    }
}
