/**
 * The tiles that something stands or lies on: buildings, tracks and pipes with
 * the ground between their posts, and unpacked mines. No field grows there.
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { BuildingComponent, TransformComponent } from "../Component.js";
import { ResourceNodeComponent } from "../ResourceComponents.js";
import { MobileMineComponent } from "./MobileMineSystem.js";
import { LinePostComponent, crosses } from "./NetworkLines.js";
import { getWorldEntityPools } from "../worldPools.js";

/** An unpacked mine is about 2.7 by 1.7 tiles: its own tile and one on every side. */
const MINE_REACH_TILES = 1;

/** Index of the tile under an entity, or -1 off the map. */
export function tileUnder(map, { x, y }) {
    const tx = Math.floor(x / map.tileSize);
    const ty = Math.floor(y / map.tileSize);
    return map.inBounds(tx, ty) ? map.index(tx, ty) : -1;
}

/**
 * @param {object} [options]
 * @param {boolean} [options.crystals] - also the tiles where crystals grow
 * @returns {Set<number>} tile indices
 */
export function builtTiles(world, map, { crystals = false } = {}) {
    const tiles = new Set();
    const lines = new Set();
    const take = (tx, ty) => {
        if (map.inBounds(tx, ty)) tiles.add(map.index(tx, ty));
        return false;
    };
    const takeRect = (x0, y0, x1, y1) => {
        for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) take(tx, ty);
    };
    const { tileSize } = map;
    const pools = getWorldEntityPools(world);
    const entityIter = pools
        ? (crystals ? [...pools.zoneOwners, ...pools.resourceNodes] : pools.zoneOwners)
        : world.entities;
    for (const entity of entityIter) {
        if (!entity.active || entity.destroyed) continue;
        const at = entity.getComponent(TransformComponent);
        if (!at) continue;
        const building = entity.getComponent(BuildingComponent);
        if (building) {
            const halfW = (building.footprintWidth || tileSize) / 2;
            const halfH = (building.footprintHeight || tileSize) / 2;
            // A building that only touches a tile's edge does not take that tile
            takeRect(
                Math.floor((at.x - halfW + 1) / tileSize), Math.floor((at.y - halfH + 1) / tileSize),
                Math.floor((at.x + halfW - 1) / tileSize), Math.floor((at.y + halfH - 1) / tileSize)
            );
            const post = entity.getComponent(LinePostComponent);
            // Wires hang over the ground, tracks and pipes lie on it
            if (!post || building.blocksGround) continue;
            const key = `${post.kind}:${post.from}:${post.to}`;
            if (lines.has(key)) continue;
            lines.add(key);
            const ends = [post.from, post.to].map((id) => {
                const end = world.getEntityById(id)?.getComponent(TransformComponent);
                return end && { x: end.x / tileSize, y: end.y / tileSize };
            });
            const points = [ends[0], ...post.tiles.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 })), ends[1]].filter(Boolean);
            for (let i = 1; i < points.length; i++) crosses(points[i - 1], points[i], take);
        } else if (entity.getComponent(MobileMineComponent)?.unpacked) {
            const tx = Math.floor(at.x / tileSize);
            const ty = Math.floor(at.y / tileSize);
            takeRect(tx - MINE_REACH_TILES, ty - MINE_REACH_TILES, tx + MINE_REACH_TILES, ty + MINE_REACH_TILES);
        } else if (crystals && entity.getComponent(ResourceNodeComponent)?.resourceType === "crystal") {
            take(Math.floor(at.x / tileSize), Math.floor(at.y / tileSize));
        }
    }
    return tiles;
}
