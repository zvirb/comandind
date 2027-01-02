/**
 * Walls in rows (AI62): where a computer player's walls go, so that a row stands in front of a gun on the side
 * the enemy comes from, and closes something off: each end meets a building, rock or water, or the gap that
 * stays open where vehicles drive.
 *
 * `planWallRow` is pure: no DOM, PIXI, wall-clock timers or Math.random. `wallGround` reads the match for it.
 */

import { hasBuildingCapability, roleOf } from "../../data/capabilities.js";
import { extractFriendlyBuildingFootprints } from "../../ecs/building/placementRules.js";
import { EXIT_STREET_TILES, sendsOutVehicles } from "../../ecs/building/streets.js";
import { TERRAIN } from "../../map/TileMap.js";
import { DIR_X, DIR_Y } from "../../pathfinding/NavMap.js";

/** The shortest row worth its concrete, and the longest. */
export const MIN_ROW_TILES = 4;
/** So many of its pieces at least face the enemy; the others are ends that turn back. */
const MIN_FRONT_TILES = 3;
const MAX_ROW_TILES = 10;
/** Free tiles between a gun and its row that are looked at, and the one liked best: room for a crew to get round. */
const MAX_GAP_TILES = 3;
const BEST_GAP_TILES = 1;
/** A row may begin this far to the side of its gun, where the gun itself stands beside a way. */
const SHIFTS = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5];
/** An end on open ground turns back towards the base, at most this many tiles. */
const MAX_TURN_TILES = 4;
/** Vehicles that take the way out of the base are three tiles wide at most. */
const WAY_TILES = 3;
/** A way is kept open this far to each side of its middle: seven tiles are two lanes for trucks three tiles wide. */
const WAY_REACH_TILES = 3;
/** Tiles looked at for one way: enough for anything a base drives to. */
const MAX_WAY_STEPS = 12000;
/** What keeps a row away from a refinery, where trucks dock and wait. */
const REFINERY_ROOM_TILES = 2;

/** Wheat grows this far around a farm: a wall there would stand in the crop. */
const FIELD_TILES = 2;
/** A row with another gun this close in front of it, or buildings in front of half of it, stands in the wrong place. */
const FRONT_TILES = 8;

const keyOf = (tx, ty) => `${tx},${ty}`;

/** Shortest end of a row from `start` in one direction: the tiles after it, and the turn back where it needs one. */
function endsFrom(ground, start, along, back, room) {
    const ends = [];
    const tiles = [];
    let { tx, ty } = start;
    for (let length = 0; length <= room; length++) {
        const [nx, ny] = [tx + along.x, ty + along.y];
        if (ground.isClosed(tx, ty, nx, ny)) {
            ends.push({ tiles: [...tiles], isShut: true, turn: 0 });
            break;
        }
        if (ground.isWay(nx, ny)) {
            ends.push({ tiles: [...tiles], isShut: false, turn: 0 });
            break;
        }
        // On open ground: back beside the gun or whatever else stands behind the row
        const turned = [];
        let [bx, by] = [tx, ty];
        while (length > 0 && turned.length <= MAX_TURN_TILES) {
            if (ground.isClosed(bx, by, bx + back.x, by + back.y) || (turned.length > 0 && ground.isClosed(bx, by, bx - along.x, by - along.y))) {
                ends.push({ tiles: [...tiles, ...turned], isShut: true, turn: turned.length });
                break;
            }
            bx += back.x;
            by += back.y;
            if (!ground.canStand(bx, by)) break;
            turned.push({ tx: bx, ty: by });
        }
        if (!ground.canStand(nx, ny)) break;
        [tx, ty] = [nx, ny];
        tiles.push({ tx, ty });
    }
    return ends;
}

/** How many tiles of a row have one of these footprints straight in front of them, close by on the enemy's side. */
function tilesBehind(tiles, footprints, front) {
    return tiles.filter(({ tx, ty }) => footprints.some((other) => {
        const forward = front.x ? (other.tx - tx) * front.x : (other.ty - ty) * front.y;
        const inLine = front.x ? ty >= other.ty && ty < other.ty + other.height : tx >= other.tx && tx < other.tx + other.width;
        return inLine && forward > 0 && forward <= FRONT_TILES;
    })).length;
}

/**
 * The best row of walls as tiles in the order to build them, from a shut end on, or null where none makes sense.
 * `ground` answers `canStand(tx, ty)`, `isWay(tx, ty)` and `isClosed(tx, ty, nx, ny)`: whether the step to the
 * tile beside it is shut by a building, rock or water. `guns` are the footprints that want a row, `allGuns` those
 * that must not end up in front of one, `buildings` the whole base, `dir` points at the enemy and `room` is the number of pieces the base may still have.
 */
export function planWallRow({ ground, guns, allGuns = guns, buildings = [], dir, home, room = MAX_ROW_TILES }) {
    const most = Math.min(MAX_ROW_TILES, Math.max(MIN_ROW_TILES, room));
    const facesX = Math.abs(dir.x) > Math.abs(dir.y);
    const front = facesX ? { x: Math.sign(dir.x), y: 0 } : { x: 0, y: Math.sign(dir.y) || 1 };
    const back = { x: -front.x, y: -front.y };
    const side = { x: facesX ? 0 : 1, y: facesX ? 1 : 0 };
    const other = { x: -side.x, y: -side.y };
    let best = null;
    for (const gun of guns) {
        const ahead = (gun.tx + gun.width / 2 - home.tx) * dir.x + (gun.ty + gun.height / 2 - home.ty) * dir.y;
        if (ahead < 0) continue;
        const span = facesX ? gun.height : gun.width;
        for (let gap = 0; gap <= MAX_GAP_TILES; gap++) {
            for (const shift of SHIFTS) {
                const start = {
                    tx: facesX ? (front.x > 0 ? gun.tx + gun.width + gap : gun.tx - 1 - gap) : gun.tx + Math.floor(span / 2) + shift,
                    ty: facesX ? gun.ty + Math.floor(span / 2) + shift : (front.y > 0 ? gun.ty + gun.height + gap : gun.ty - 1 - gap)
                };
                if (!ground.canStand(start.tx, start.ty)) continue;
                const one = endsFrom(ground, start, side, back, most);
                const two = endsFrom(ground, start, other, back, most);
                for (const a of one) {
                    for (const b of two) {
                        const count = a.tiles.length + b.tiles.length + 1;
                        const wide = count - a.turn - b.turn;
                        if (count < MIN_ROW_TILES || count > most || wide < MIN_FRONT_TILES || !(a.isShut || b.isShut)) continue;
                        const score = count * 0.5 + (a.turn + b.turn) + Math.abs(gap - BEST_GAP_TILES) * 1.5 - ahead * 0.2
                            + Math.abs((a.tiles.length - a.turn) - (b.tiles.length - b.turn) + 2 * shift) * 0.5;
                        if (best && score >= best.score - 1e-6) continue;
                        const [from, to] = a.isShut ? [a, b] : [b, a];
                        const tiles = [...from.tiles].reverse().concat(start, to.tiles);
                        if (tilesBehind(tiles, allGuns, front) === 0 && tilesBehind(tiles, buildings, front) < tiles.length / 2) best = { score, tiles };
                    }
                }
            }
        }
    }
    return best?.tiles ?? null;
}

/** Marks every tile that vehicles drive over on their shortest way from a building to one of the goals. */
function markWay(layer, ways, from, goals) {
    if (!layer || !goals.length) return;
    const { mapWidth: width } = layer;
    const middle = Math.floor(WAY_TILES / 2);
    const anchor = ({ tx, ty }) => layer.nearestFit(tx - middle, ty - middle, -1, 8);
    const start = anchor(from);
    const ends = new Set(goals.map(anchor).filter((tile) => tile >= 0));
    if (start < 0 || ends.size === 0) return;
    const cameFrom = new Map([[start, -1]]);
    const line = [start];
    for (let i = 0; i < line.length && i < MAX_WAY_STEPS && ends.size > 0; i++) {
        const tile = line[i];
        const x = tile % width;
        const y = (tile - x) / width;
        if (ends.delete(tile)) {
            for (let at = tile; at >= 0; at = cameFrom.get(at)) {
                const ax = at % width;
                const ay = (at - ax) / width;
                for (let dy = -WAY_REACH_TILES; dy <= WAY_REACH_TILES; dy++) {
                    for (let dx = -WAY_REACH_TILES; dx <= WAY_REACH_TILES; dx++) ways.add(keyOf(ax + middle + dx, ay + middle + dy));
                }
            }
        }
        for (let d = 0; d < 8; d++) {
            const next = (y + DIR_Y[d]) * width + x + DIR_X[d];
            if (cameFrom.has(next) || !layer.canStep(x, y, d)) continue;
            cameFrom.set(next, tile);
            line.push(next);
        }
    }
}

/**
 * The ground of one side's base as `planWallRow` asks for it. `places` are where its vehicles go: crystal field,
 * mines, oil rigs and the enemy, in world pixels. `isFree(tx, ty)` says whether a piece of wall may stand there.
 */
export function wallGround({ baseSystem, side, nav, places, isFree }) {
    const { tileMap, buildingDefs, world } = baseSystem;
    const { tileSize } = tileMap;
    const buildings = extractFriendlyBuildingFootprints(world, side, tileSize, buildingDefs);
    const ways = new Set();
    const noWall = new Set();
    const fill = (set, x0, y0, x1, y1) => {
        for (let ty = y0; ty < y1; ty++) for (let tx = x0; tx < x1; tx++) set.add(keyOf(tx, ty));
    };
    const goals = places.map(({ x, y }) => ({ tx: Math.floor(x / tileSize), ty: Math.floor(y / tileSize) }));
    const layer = nav?.layer("tracked", WAY_TILES);
    const docks = new Set();
    for (const building of buildings) {
        const { tx, ty, width, height, buildingType } = building;
        const isDock = hasBuildingCapability(buildingType, "dropoff", buildingDefs);
        const isFactory = sendsOutVehicles(buildingType, buildingDefs);
        if (isDock && !hasBuildingCapability(buildingType, "headquarters", buildingDefs)) {
            docks.add(building);
            fill(noWall, tx - REFINERY_ROOM_TILES, ty - REFINERY_ROOM_TILES, tx + width + REFINERY_ROOM_TILES, ty + height + REFINERY_ROOM_TILES);
        }
        if (hasBuildingCapability(buildingType, "farm", buildingDefs)) fill(noWall, tx - FIELD_TILES, ty - FIELD_TILES, tx + width + FIELD_TILES, ty + height + FIELD_TILES);
        if (isFactory) fill(ways, tx, ty + height, tx + width, ty + height + EXIT_STREET_TILES);
        if (isDock || isFactory) markWay(layer, ways, { tx: tx + Math.floor(width / 2), ty: ty + height + 1 }, goals);
    }
    // A road, and a tile to each side of it, is a way too
    const isRoad = (tx, ty) => [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => tileMap.inBounds(tx + dx, ty + dy) && tileMap.getTerrain(tx + dx, ty + dy) === TERRAIN.ROAD));
    const isWay = (tx, ty) => ways.has(keyOf(tx, ty)) || isRoad(tx, ty);
    const isDockTile = (tx, ty) => [...docks].some((d) => tx >= d.tx && tx < d.tx + d.width && ty >= d.ty && ty < d.ty + d.height);
    return {
        buildings,
        isWay,
        isClosed: (tx, ty, nx, ny) => !isDockTile(nx, ny) && !tileMap.canMoveBetween(tx, ty, nx, ny, "tracked"),
        canStand: (tx, ty) => !isWay(tx, ty) && !noWall.has(keyOf(tx, ty)) && isFree(tx, ty)
    };
}

/** The guns among the footprints of a base. */
export function gunsOf(buildings, buildingDefs) {
    return buildings.filter(({ buildingType }) => ["turret", "aa-site"].includes(roleOf(buildingType, buildingDefs, null, "buildings") ?? buildingType));
}

/** Guns without a row of walls in front of them yet. */
export function gunsWithoutRow(guns, rows, reach = MAX_GAP_TILES + 2) {
    const laid = rows.flat();
    return guns.filter(({ tx, ty, width, height }) => !laid.some((wall) => wall.tx >= tx - reach && wall.tx < tx + width + reach
        && wall.ty >= ty - reach && wall.ty < ty + height + reach));
}
