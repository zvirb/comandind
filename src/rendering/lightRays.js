/**
 * Where the light of a lamp falls on the land (M99): a fan of rays, each cut where something taller than the beam
 * stands, with a dark stretch behind what is lower. Only looks; who sees what stays with the rules (M16, M72).
 */

import { ROSTER_1950 } from "../data/roster1950.js";
import { BuildingComponent, SpriteComponent, TransformComponent } from "../ecs/Component.js";
import { TOWER_LAMP_OFFSETS_TILES, isBlockingLightCliffStep, terrainHeightLevelAt } from "../game/dayNight.js";

/** How far each building's picture reaches over its ground, in tiles, by its own id and the shared one that it stands in for. */
const HEADROOM = new Map(Object.values(ROSTER_1950).flatMap(({ buildings }) => Object.entries(buildings)
    .flatMap(([id, { covers, headroomTiles }]) => [covers, id].filter(Boolean).map((key) => [key, headroomTiles]))));

/** One step in height of the land, as a height in tiles. */
const LEVEL_TILES = 0.5;
/** How far along a ray is looked at once, in tiles. */
const STEP = 0.25;
/** So much of a wall is lit that stops the light, in tiles. */
const FACE = 0.35;

/**
 * The lit stretches of one ray, as distances in tiles.
 * @param {object} options
 * @param {{width: number, height: number}|null} options.tileMap
 * @param {(tx: number, ty: number) => number} options.heightAt - height of what stands on a tile, in tiles
 * @param {number} options.x - of the lamp's foot, in tiles
 * @param {number} options.y
 * @param {number} options.lamp - height of the lamp over its foot, in tiles
 * @param {number} options.reach - in tiles
 * @returns {{lit: number[][], isStopped: boolean}}
 */
export function castRay({ tileMap, heightAt, x, y, lamp, reach }, angle) {
    const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
    const lit = [];
    let from = 0;
    let darkUntil = 0;
    let [px, py] = [Math.floor(x), Math.floor(y)];
    const foot = tileMap ? terrainHeightLevelAt(tileMap, px, py) : 0;
    let level = foot;
    const close = (to) => {
        if (from !== null && to - from > 0.05) lit.push([from, to]);
        from = null;
    };
    for (let far = STEP; far < reach; far += STEP) {
        const [tx, ty] = [Math.floor(x + dx * far), Math.floor(y + dy * far)];
        if (tx !== px || ty !== py) {
            if (tileMap) {
                if (tx < 0 || ty < 0 || tx >= tileMap.width || ty >= tileMap.height) break;
                const next = terrainHeightLevelAt(tileMap, tx, ty);
                const over = lamp + (foot - next) * LEVEL_TILES; // height of the lamp over the land there
                if (next > level && (over <= 0.2 || (next > foot && isBlockingLightCliffStep(tileMap, px, py, tx, ty)))) {
                    close(far + FACE);
                    return { lit, isStopped: true };
                }
                // Below an edge it is dark until the ray that grazes the edge comes down
                if (next < level) darkUntil = Math.max(darkUntil, far * (1 + ((level - next) * LEVEL_TILES) / Math.max(0.3, lamp + (foot - level) * LEVEL_TILES)));
                level = next;
            }
            [px, py] = [tx, ty];
        }
        const stands = heightAt(tx, ty);
        if (stands > 0) {
            const over = lamp + (foot - level) * LEVEL_TILES;
            if (stands >= over - 0.1) {
                if (far >= darkUntil) close(far + FACE);
                return { lit, isStopped: true };
            }
            darkUntil = Math.max(darkUntil, (far + STEP) * (over / (over - stands)));
        }
        if (far < darkUntil && stands === 0) close(far);
        else if (from === null && far >= darkUntil) from = far;
    }
    close(reach);
    return { lit, isStopped: false };
}

/** Height of a building for its shadow, in tiles: most of it is lower than the top of its picture. */
export function buildingHeightTiles(id, info) {
    if (!info || info.flat || info.blocksGround === false) return 0;
    return 0.75 * (HEADROOM.get(id) ?? Math.max(info.width ?? 1, info.height ?? 1) * 0.5 + 0.5);
}

/**
 * What stands in the way of light: tile -> height and owner. Nothing that the fog hides, as a shadow would give it away.
 * @param {Iterable<object>} entities
 * @param {(building: object) => number} heightOf
 * @param {Map<number, {height: number, id: number}>} [into] - is emptied first
 */
export function standingOnTiles(entities, tileSize, heightOf, into = new Map()) {
    into.clear();
    for (const entity of entities) {
        const building = entity.active && entity.getComponent(BuildingComponent);
        if (!building || building.buried || entity.getComponent(SpriteComponent)?.sprite?.visible === false) continue;
        const height = heightOf(building);
        if (!(height > 0)) continue;
        const { x, y } = entity.getComponent(TransformComponent);
        const [w, h] = [building.footprintWidth || tileSize, building.footprintHeight || tileSize];
        for (let ty = Math.floor((y - h / 2 + 1) / tileSize); ty * tileSize < y + h / 2 - 1; ty++) {
            for (let tx = Math.floor((x - w / 2 + 1) / tileSize); tx * tileSize < x + w / 2 - 1; tx++) {
                into.set(ty * 65536 + tx, { height, id: entity.id });
            }
        }
    }
    return into;
}

/** How high over the ground a searchlight shines from and how far its beam reaches, in tiles. */
export function searchLamp(radius, type = null, drop = -(TOWER_LAMP_OFFSETS_TILES[type]?.dy ?? -1)) {
    return { lamp: Math.max(1.2, drop), reach: radius * 1.15 };
}

/** The ground that a searchlight at a place will reach as it turns, for the preview while it is placed. */
export function searchCircle({ tileMap, standing, x, y, lamp, reach }, rays = 120) {
    const heightAt = (tx, ty) => standing.get(ty * 65536 + tx)?.height ?? 0;
    return castFan({ tileMap, heightAt, x, y, lamp, reach }, 0, Math.PI * 2, rays);
}

/** The same for a fan of rays around `angle`. Each ray lights its own slice of the fan. */
export function castFan(lamp, angle, spread, rays) {
    const slice = spread / rays;
    return Array.from({ length: rays }, (_, i) => {
        const start = angle - spread / 2 + slice * i;
        return { start, end: start + slice, ...castRay(lamp, start + slice / 2) };
    });
}
