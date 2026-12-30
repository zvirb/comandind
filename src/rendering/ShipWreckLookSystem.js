/**
 * Pure observer rendering sinking ships, settled shallow/middle-depth ship wrecks,
 * and floating sea debris (oil, driftwood, crates) using GV61 `n-sea-sink-*` sprites (NV13).
 *
 * Nothing here mutates the simulation or gets saved.
 */

import * as PIXI from "pixi.js";
import { TransformComponent } from "../ecs/Component.js";
import { SinkingShipComponent } from "../ecs/combat/navalCombat.js";
import { resolveShipRole, SeaDebrisComponent, ShipWreckComponent } from "../ecs/combat/shipWrecks.js";
import { System } from "../ecs/System.js";

const FACTION_LETTER = Object.freeze({
    factionA: "a",
    factionB: "b",
    factionC: "c"
});

const WRECK_Z = -0.38;
const DEBRIS_Z = -0.44;
const SINK_Z = -0.25;

/** Pick the GV61 sprite id for a ship's faction and role. */
export function shipSinkSpriteId(faction, shipType, unitDefs = null) {
    const letter = FACTION_LETTER[faction] || "a";
    const role = resolveShipRole(shipType, unitDefs);
    if (role.startsWith("salvage-")) {
        if (letter === "b") return "n-sea-sink-b-salvage-tug";
        if (letter === "c") return "n-sea-sink-c-salvage-pontoon";
        return "n-sea-sink-a-salvage-barge";
    }
    return `n-sea-sink-${letter}-${role}`;
}

/** Map radians to one of the 4 cardinal GV61 facing rows (0..3). */
function facing4Of(rotation = 0) {
    const twoPi = Math.PI * 2;
    const norm = ((rotation % twoPi) + twoPi) % twoPi;
    return Math.round((norm / twoPi) * 4) % 4;
}

export class ShipWreckLookSystem extends System {
    constructor(world, { application, textures, unitDefs = null } = {}) {
        super(world);
        this.priority = 9.65;
        this.application = application;
        this.textures = textures;
        this.unitDefs = unitDefs;
        this.sprites = new Map(); // entity.id -> { sprite, kind }
    }

    matchesEntity(entity) {
        return Boolean(
            entity.hasComponent(TransformComponent)
            && (
                entity.hasComponent(SinkingShipComponent)
                || entity.hasComponent(ShipWreckComponent)
                || entity.hasComponent(SeaDebrisComponent)
            )
        );
    }

    onEntityRemoved(entity) {
        const entry = this.sprites.get(entity.id);
        if (!entry) return;
        entry.sprite?.destroy?.({ children: true });
        this.sprites.delete(entity.id);
    }

    _ensureSprite(entity, texture, cfg, zIndex) {
        let entry = this.sprites.get(entity.id);
        if (!entry) {
            const sprite = new PIXI.Sprite(texture);
            const [ax, ay] = cfg?.anchor ?? [0.5, 0.56];
            sprite.anchor?.set?.(ax, ay);
            sprite.zIndex = zIndex;
            sprite.eventMode = "none";
            if (cfg?.displayScale && sprite.scale?.set) {
                sprite.scale.set(cfg.displayScale);
            }
            this.application?.addToLayer?.(sprite, "buildings");
            entry = { sprite };
            this.sprites.set(entity.id, entry);
        } else if (texture && entry.sprite.texture !== texture) {
            entry.sprite.texture = texture;
        }
        return entry.sprite;
    }

    render(interpolation = 1) {
        super.render(interpolation);
        if (this.destroyed || !this.textures) return;
        const now = this.world?.simTimeMs ?? 0;

        for (const entity of this.entities) {
            if (!entity || entity.destroyed || !entity.active) {
                this.onEntityRemoved(entity);
                continue;
            }
            const pos = entity.getComponent(TransformComponent);
            if (!pos) continue;

            const sinking = entity.getComponent(SinkingShipComponent);
            if (sinking && !sinking.complete) {
                const spriteId = shipSinkSpriteId(sinking.faction, sinking.shipType, this.unitDefs);
                const cfg = this.textures.getSpriteConfig?.(spriteId);
                const anim = sinking.sinkStyle || "sink-bow";
                const frameCount = cfg?.animations?.[anim]?.frames?.[0]?.length ?? 3;
                const frame = Math.min(frameCount - 1, Math.floor(sinking.progress() * frameCount));
                const facing = facing4Of(Number.isFinite(sinking.initialRotation) ? sinking.initialRotation : pos.rotation);
                const tex = this.textures.getFrameTexture?.(spriteId, anim, frame, facing);
                if (!tex) continue;
                const rc = entity.getComponent?.("RenderComponent");
                if (rc?.sprite) rc.sprite.visible = false;
                const spr = this._ensureSprite(entity, tex, cfg, SINK_Z);
                spr.position?.set?.(pos.x, pos.y);
                spr.alpha = 1;
                continue;
            }

            const wreck = entity.getComponent(ShipWreckComponent);
            if (wreck && !wreck.cleared) {
                const spriteId = shipSinkSpriteId(wreck.faction, wreck.shipType, this.unitDefs);
                const cfg = this.textures.getSpriteConfig?.(spriteId);
                const anim = wreck.wreckState || "wreck-upright";
                const facing = facing4Of(wreck.rotation);
                const tex = this.textures.getFrameTexture?.(spriteId, anim, 0, facing);
                if (!tex) continue;
                const spr = this._ensureSprite(entity, tex, cfg, WRECK_Z);
                spr.position?.set?.(pos.x, pos.y);
                spr.alpha = wreck.blockLevel === 2 ? 0.72 : 1;
                continue;
            }

            const debris = entity.getComponent(SeaDebrisComponent);
            if (debris) {
                const anim = debris.kind === "crate" ? "crates" : debris.kind;
                const cfg = this.textures.getSpriteConfig?.("n-sea-sink-fx");
                const frameCount = cfg?.animations?.[anim]?.frames?.[0]?.length ?? 3;
                const frame = Math.abs(debris.variant || 0) % Math.max(1, frameCount);
                const tex = this.textures.getFrameTexture?.("n-sea-sink-fx", anim, frame, 0);
                if (!tex) continue;
                const spr = this._ensureSprite(entity, tex, cfg, DEBRIS_Z);
                spr.position?.set?.(pos.x, pos.y);
                const age = Math.max(0, now - debris.createdAtMs);
                const left = debris.durationMs > 0 ? debris.durationMs - age : debris.durationMs;
                spr.alpha = debris.durationMs > 0 && left < 8000 ? Math.max(0, left / 8000) : 0.92;
            }
        }
    }

    destroy() {
        for (const entry of this.sprites.values()) {
            entry.sprite?.destroy?.({ children: true });
        }
        this.sprites.clear();
        super.destroy?.();
    }
}
