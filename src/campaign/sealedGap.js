/**
 * Whether a gap in the land is closed (CM24): nobody on foot gets from its west
 * side to its east side any more. Cliffs, water and finished buildings count;
 * a wall that is still being built doesn't.
 *
 * Pure deterministic module: no DOM or PixiJS imports.
 */

import { BuildingComponent } from "../ecs/Component.js";

const isInside = (area, tx, ty) => Boolean(area)
    && tx >= area.x && tx < area.x + area.width && ty >= area.y && ty < area.y + area.height;

/**
 * `area` is a rectangle across the gap with land on both sides. `opening`, a
 * part of it that is meant to stay open for now, counts as closed.
 * Returns `{ sealed, closed, total }`: the rows that something blocks, of all rows that were open ground.
 */
export function measureGap({ tileMap, world, area, opening = null }) {
    if (!tileMap || !area) return { sealed: false, closed: 0, total: 0 };
    const finished = new Map();
    const isBuilt = (tx, ty) => {
        const id = tileMap.getBuildingAt(tx, ty);
        if (!id) return false;
        if (!finished.has(id)) {
            finished.set(id, world?.getEntityById?.(id)?.getComponent(BuildingComponent)?.constructing !== true);
        }
        return finished.get(id);
    };
    const isOpenGround = (tx, ty) => tileMap.isPassable(tx, ty, "infantry", { ignoreOccupancy: true });
    const isFree = (tx, ty) => isOpenGround(tx, ty) && !isBuilt(tx, ty) && !isInside(opening, tx, ty);

    let total = 0;
    let closed = 0;
    for (let ty = area.y; ty < area.y + area.height; ty++) {
        if (isInside(opening, area.x, ty)) continue;
        let isOpenRow = true;
        let hasWall = false;
        for (let tx = area.x; tx < area.x + area.width; tx++) {
            if (!isOpenGround(tx, ty) || (tx > area.x && tileMap.isCliffEdge(tx - 1, ty, tx, ty))) isOpenRow = false;
            if (isBuilt(tx, ty)) hasWall = true;
        }
        if (!isOpenRow) continue;
        total++;
        if (hasWall) closed++;
    }

    const seen = new Set();
    const queue = [];
    const visit = (tx, ty) => {
        const key = ty * tileMap.width + tx;
        if (seen.has(key) || !isInside(area, tx, ty) || !isFree(tx, ty)) return;
        seen.add(key);
        queue.push([tx, ty]);
    };
    for (let ty = area.y; ty < area.y + area.height; ty++) visit(area.x, ty);
    for (let next = 0; next < queue.length; next++) {
        const [tx, ty] = queue[next];
        if (tx === area.x + area.width - 1) return { sealed: false, closed: Math.min(closed, Math.max(0, total - 1)), total };
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (!tileMap.isCliffEdge(tx, ty, tx + dx, ty + dy)) visit(tx + dx, ty + dy);
        }
    }
    return { sealed: true, closed: total, total };
}
