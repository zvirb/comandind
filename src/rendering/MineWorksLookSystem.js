/**
 * Draws what a mine gets when it digs deeper (EC46): its machines, and the edge that is being cleared meanwhile. The
 * machines are there as long as the mine stands. Nothing here changes the match or is saved.
 */

import * as PIXI from "pixi.js";
import { SpriteComponent } from "../ecs/Component.js";
import { MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import { System } from "../ecs/System.js";
import { groundLiftAt } from "../map/groundLift.js";
import { STANDING_LAYER } from "./StandingLayerSystem.js";
import { clearingStrips, groundworkSpriteId, mineWorks, worksSpriteId } from "./mineWorks.js";

/** How far under its middle a machine touches the ground, in px. */
const FOOT = 26;
/** The strips lie on the ground, under everything else. */
const STRIP_Z = -0.5;

export class MineWorksLookSystem extends System {
    constructor(world, { application, textures, tileMap, biome = "temperate", getFaction = () => null, reducedMotion = false }) {
        super(world);
        this.priority = 9.63;
        Object.assign(this, { application, textures, tileMap, biome, getFaction, reducedMotion });
        this.looks = new Map(); // mine entity id -> { key, items }
    }

    matchesEntity(entity) {
        return Boolean(entity.hasComponent(MobileMineComponent));
    }

    onEntityRemoved(entity) {
        this.clear(entity.id);
    }

    clear(id) {
        for (const { sprite } of this.looks.get(id)?.items ?? []) sprite.destroy();
        this.looks.delete(id);
    }

    add(spriteId, { name, x, y }, layer) {
        const config = this.textures.getSpriteConfig(spriteId);
        const texture = this.textures.getFrameTexture(spriteId, name, 0, 0);
        if (!texture) return null;
        const sprite = new PIXI.Sprite({ texture, roundPixels: true, eventMode: "none" });
        sprite.anchor.set(config.anchor[0], config.anchor[1]);
        const { tileSize } = this.tileMap;
        const [px, py] = [x * tileSize, y * tileSize];
        sprite.position.set(px, py - groundLiftAt(this.tileMap, px, py));
        sprite.zIndex = layer === STANDING_LAYER ? Math.round(py + FOOT) : STRIP_Z;
        this.application.addToLayer(sprite, layer);
        const animation = config.animations[name];
        return { sprite, spriteId, name, frames: animation.frames[0].length, fps: animation.fps };
    }

    build(entity, mine) {
        const depths = this.world.mineDepthSystem;
        const site = depths?.siteOf(mine);
        if (!site) return [];
        const works = worksSpriteId(this.getFaction(entity));
        const items = mineWorks(site, mine, depths.loadingTileOf(mine)).map((place) => this.add(works, place, STANDING_LAYER));
        if (mine.deeperMs > 0) {
            const ground = groundworkSpriteId(this.biome);
            const { ring } = depths.planRing(site, mine.pocketId);
            for (const strip of clearingStrips(ring, mine)) items.push(this.add(ground, strip, "buildings"));
        }
        return items.filter(Boolean);
    }

    render() {
        if (!this.textures || !this.tileMap) return;
        const seconds = this.reducedMotion ? 0 : (this.world.simTimeMs ?? 0) / 1000;
        for (const entity of this.entities) {
            const mine = entity.getComponent(MobileMineComponent);
            if (!mine.unpacked || (mine.level < 2 && !(mine.deeperMs > 0))) {
                this.clear(entity.id);
                continue;
            }
            const site = this.world.mineDepthSystem?.siteOf(mine);
            // A ring that another patch's mine dug can move the steps, and the edge of the map can move everything
            const key = `${mine.level},${mine.deeperMs > 0},${site?.pitTiles?.length},${site?.x},${site?.y},${mine.seamTileX}`;
            let look = this.looks.get(entity.id);
            if (look?.key !== key) {
                this.clear(entity.id);
                look = { key, items: this.build(entity, mine) };
                this.looks.set(entity.id, look);
            }
            const visible = entity.getComponent(SpriteComponent)?.sprite?.visible !== false;
            for (const item of look.items) {
                item.sprite.visible = visible;
                if (!visible) continue;
                const texture = this.textures.getFrameTexture(item.spriteId, item.name, Math.floor(seconds * item.fps) % item.frames, 0);
                if (texture && texture !== item.sprite.texture) item.sprite.texture = texture;
            }
        }
    }

    destroy() {
        for (const id of [...this.looks.keys()]) this.clear(id);
        super.destroy?.();
    }
}
