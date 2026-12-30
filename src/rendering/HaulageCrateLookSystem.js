/**
 * Observer rendering system for EC28 convoy-raiding haulage crates.
 *
 * Draws distinct sprites for:
 * - Commodity crates (`kind === "commodity"`): biome-matched
 *   `n-small-crate-green` / `n-small-crate-desert` / `n-small-crate-winter`
 *   with a crisp resource-colored corner stripe/glint.
 * - Fuel crates (`kind === "fuel"`): `fuel-crate` (`"landed"` / `"low"` when
 *   < 25% lifetime remains) with an amber drum badge.
 *
 * Pure observer over `world.haulageCrateSystem.crates`; never mutates sim state.
 */

import * as PIXI from "pixi.js";
import { System } from "../ecs/System.js";
import { cameraViewBounds, isPointInView } from "./vehicleMotion.js";

const CRATE_Z = -0.35;
const FADE_MS = 3000;

const RESOURCE_BADGE_COLORS = Object.freeze({
    crystal: 0x38bdf8,
    steel: 0x94a3b8,
    copper: 0xd97706,
    concrete: 0xd6d3d1,
    food: 0xeab308,
    helium: 0xa78bfa,
    diesel: 0xf97316
});

function commoditySpriteIdForBiome(biome = "temperate") {
    if (biome === "desert" || biome === "australia") return "n-small-crate-desert";
    if (biome === "winter") return "n-small-crate-winter";
    return "n-small-crate-green";
}

export class HaulageCrateLookSystem extends System {
    constructor(world, {
        application,
        textures = null,
        camera = null,
        biome = "temperate"
    } = {}) {
        super(world);
        this.priority = 9.62;
        this.application = application;
        this.textures = textures;
        this.camera = camera;
        this.biome = biome;
        this.sprites = new Map(); // crateId -> { root, sprite, badge, kind }
        this.container = new PIXI.Container();
        this.container.eventMode = "none";
        this.container.sortableChildren = true;
        application?.addToLayer?.(this.container, "buildings");
    }

    _removeCrateSprite(id) {
        const entry = this.sprites.get(id);
        if (!entry) return;
        entry.root?.destroy?.({ children: true });
        this.sprites.delete(id);
    }

    _createCrateEntry(crate) {
        const root = new PIXI.Container();
        root.eventMode = "none";
        root.zIndex = CRATE_Z;

        const isFuel = crate.kind === "fuel";
        const spriteId = isFuel ? "fuel-crate" : commoditySpriteIdForBiome(this.biome);
        const cfg = this.textures?.getSpriteConfig?.(spriteId);
        const anim = isFuel ? "landed" : "whole";
        const facing = isFuel ? 0 : (Math.abs(Math.trunc(crate.variant || 0)) % Math.max(1, cfg?.facings || 1));
        const texture = this.textures?.getFrameTexture?.(spriteId, anim, 0, facing);

        let sprite = null;
        if (texture) {
            sprite = new PIXI.Sprite(texture);
            const [ax, ay] = cfg?.anchor ?? [0.5, 0.7];
            sprite.anchor?.set?.(ax, ay);
            sprite.scale?.set?.(isFuel ? 0.68 : 0.78);
            root.addChild(sprite);
        } else {
            const box = new PIXI.Graphics();
            const color = isFuel ? 0xb45309 : (RESOURCE_BADGE_COLORS[crate.resourceType] ?? 0x8d959e);
            box.rect(-10, -8, 20, 16).fill({ color }).stroke({ color: 0x111827, width: 2 });
            root.addChild(box);
        }

        const badge = new PIXI.Graphics();
        const badgeColor = RESOURCE_BADGE_COLORS[crate.resourceType] ?? (isFuel ? 0xf97316 : 0xe5e7eb);
        if (isFuel) {
            badge.circle(10, -14, 4.5).fill({ color: badgeColor }).stroke({ color: 0x111827, width: 1.5 });
        } else {
            badge.rect(6, -16, 7, 7).fill({ color: badgeColor }).stroke({ color: 0x111827, width: 1.5 });
        }
        root.addChild(badge);
        this.container.addChild(root);

        return { root, sprite, badge, isFuel, spriteId, facing };
    }

    render() {
        if (this.destroyed) return;
        const sys = this.world?.haulageCrateSystem;
        const crates = sys?.crates || [];
        const nowMs = this.world?.simTimeMs ?? 0;
        const view = cameraViewBounds(this.camera);
        const liveIds = new Set();

        for (const crate of crates) {
            liveIds.add(crate.id);
            let entry = this.sprites.get(crate.id);
            if (!entry) {
                entry = this._createCrateEntry(crate);
                this.sprites.set(crate.id, entry);
            }
            const visible = !this.camera || isPointInView(view, crate.x, crate.y, 48);
            entry.root.visible = visible;
            if (!visible) continue;
            entry.root.position?.set?.(crate.x, crate.y);
            const lifeTotal = Math.max(1, (crate.expiresAtMs || 0) - (crate.createdAtMs || 0));
            const remaining = Math.max(0, (crate.expiresAtMs || 0) - nowMs);
            entry.root.alpha = remaining < FADE_MS ? Math.max(0.2, remaining / FADE_MS) : 1;

            if (entry.isFuel && entry.sprite) {
                const anim = remaining < lifeTotal * 0.25 ? "low" : "landed";
                const tex = this.textures?.getFrameTexture?.("fuel-crate", anim, 0, 0);
                if (tex && entry.sprite.texture !== tex) entry.sprite.texture = tex;
            }
        }

        for (const id of [...this.sprites.keys()]) {
            if (!liveIds.has(id)) this._removeCrateSprite(id);
        }
    }

    destroy() {
        for (const id of [...this.sprites.keys()]) {
            this._removeCrateSprite(id);
        }
        this.container?.destroy?.({ children: true });
        super.destroy();
    }
}
