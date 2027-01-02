/**
 * Roads end at a building (B51): under each building on or beside a road lies a patch of worn ground that covers the
 * wheel tracks along its slab. Only a picture that comes and goes with the building. The road tiles stay, so finding a
 * way and building don't change, and nothing of the cached ground has to be painted again.
 */

import * as PIXI from "pixi.js";
import { System } from "../ecs/System.js";
import { BuildingComponent, TransformComponent } from "../ecs/Component.js";
import { paintSlabEdge, SLAB_MARGIN } from "./roadGround.js";
import { ROAD_CLIMATE_PALETTES } from "./roadSurface.js";
import { cameraViewBounds, isPointInView } from "./vehicleMotion.js";

const LEAST_TILES = 2; // walls, pylons and pipes are smaller

export class SlabEdgeLookSystem extends System {
    /**
     * @param {object} options
     * @param {() => object | null} options.getTerrain the `ChunkedTerrainRenderer`
     * @param {(entity: object) => object | null} options.lookOf the building as the player knows it
     * @param {(tx: number, ty: number) => boolean} options.isTileSeen
     */
    constructor(world, { layer, camera = null, getTerrain, lookOf = (entity) => entity.getComponent(BuildingComponent), isTileSeen = () => true }) {
        super(world);
        this.priority = 9.4;
        Object.assign(this, { camera, getTerrain, lookOf, isTileSeen });
        this.edges = new Map(); // entity to its sprite, or null where no road comes near
        this.left = new Set(); // { sprite, tx, ty } of buildings that went while nobody looked
        this.container = new PIXI.Container();
        this.container.eventMode = "none";
        layer.addChild(this.container);
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent) && entity.hasComponent(BuildingComponent);
    }

    onEntityRemoved(entity) {
        const sprite = this.edges.get(entity);
        this.edges.delete(entity);
        if (!sprite) return;
        const size = this.getTerrain()?.grid?.tileSize ?? 48;
        const tx = Math.floor((sprite.x + sprite.width / 2) / size), ty = Math.floor((sprite.y + sprite.height / 2) / size);
        // A player who can't see the place must not learn that the building is gone
        if (sprite.visible && !this.destroyed && !this.isTileSeen(tx, ty)) this.left.add({ sprite, tx, ty });
        else sprite.destroy({ texture: true, textureSource: true });
    }

    render() {
        const terrain = this.getTerrain();
        if (!terrain?.grid || this.destroyed) return;
        const view = cameraViewBounds(this.camera);
        const size = terrain.grid.tileSize;
        this.container.tint = terrain.tint;
        for (const entity of this.entities) {
            const building = entity.getComponent(BuildingComponent);
            const width = Math.round((building.footprintWidth || 0) / size), height = Math.round((building.footprintHeight || 0) / size);
            if (width < LEAST_TILES || height < LEAST_TILES) continue;
            const { x, y } = entity.getComponent(TransformComponent);
            const known = this.edges.get(entity);
            const shown = isPointInView(view, x, y, (Math.max(width, height) + SLAB_MARGIN * 2) * size) && this.lookOf(entity) !== null;
            if (known === undefined && shown) this.edges.set(entity, this.paint(terrain, x / size - width / 2, y / size - height / 2, width, height));
            const sprite = this.edges.get(entity);
            if (!sprite) continue;
            sprite.visible = shown;
            sprite.position.set(x - sprite.width / 2, y - sprite.height / 2);
        }
        for (const gone of this.left) {
            if (!this.isTileSeen(gone.tx, gone.ty)) continue;
            gone.sprite.destroy({ texture: true, textureSource: true });
            this.left.delete(gone);
        }
    }

    paint(terrain, x, y, width, height) {
        const { grid, biome } = terrain;
        const art = paintSlabEdge(grid, { x: Math.round(x), y: Math.round(y), width, height }, {
            palette: ROAD_CLIMATE_PALETTES[biome] || ROAD_CLIMATE_PALETTES.temperate,
            tileSize: grid.tileSize
        });
        if (!art) return null;
        const texture = terrain._pixelsToTexture(art.pixels, art.width, art.height, "linear");
        return texture ? this.container.addChild(new PIXI.Sprite(texture)) : null;
    }

    destroy() {
        for (const { sprite } of this.left) sprite.destroy({ texture: true, textureSource: true });
        this.left.clear();
        for (const entity of [...this.edges.keys()]) this.onEntityRemoved(entity);
        super.destroy();
        if (!this.container.destroyed) this.container.destroy({ children: true });
    }
}
