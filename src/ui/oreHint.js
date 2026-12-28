/**
 * Where to dig what a stopped build waits for: "Copper is dug from a pit. The
 * nearest lies about 40 tiles south-west of your base ...". A pit is dark until
 * someone drives there, so without this a player only finds trading.
 */

import { BuildingComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { MobileMineComponent, SOLID_SEAM_RESOURCES, isSeamPocketOccupied } from "../ecs/economy/MobileMineSystem.js";
import { getResourceDisplayName } from "../ecs/economy/StockpileSpending.js";
import { isFiniteStripMineSite } from "../map/stripMines.js";

const COMPASS = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];

/** Which way (dx, dy) points on the map, where y grows downwards. */
export function compassOf(dx, dy) {
    return COMPASS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
}

/** The nearest pit of `resourceType` with a patch that nobody digs: { site, dx, dy, distance } in tiles, or null. */
export function nearestFreePit(world, stripMines, resourceType, tx, ty) {
    let best = null;
    for (const site of stripMines || []) {
        if (site.resourceType !== resourceType) continue;
        const isFree = site.seamTiles.some((seam) => !(isFiniteStripMineSite(site, seam) && seam.amount <= 0)
            && !isSeamPocketOccupied(world, site.id, seam.pocketId));
        if (!isFree) continue;
        const dx = site.centerX - tx;
        const dy = site.centerY - ty;
        const distance = Math.hypot(dx, dy);
        if (!best || distance < best.distance) best = { site, dx, dy, distance };
    }
    return best;
}

/** The first metal or stone that something in `queues` waits for and that is not in `told`, or null. */
export function oreWaitedFor(queues, told = new Set()) {
    for (const { items } of queues) {
        for (const { paused, missingResource } of items) {
            if (paused && SOLID_SEAM_RESOURCES.includes(missingResource) && !told.has(missingResource)) return missingResource;
        }
    }
    return null;
}

/**
 * What to tell `side`, or null when it digs `resourceType` already, has no
 * headquarters to measure from, or no pit is free.
 */
export function oreHint({ world, stripMines, side, resourceType, tileSize }) {
    let home = null;
    for (const entity of world.entities) {
        if (!entity.active || entity.destroyed) continue;
        const unit = entity.getComponent(UnitComponent);
        const mine = entity.getComponent(MobileMineComponent);
        if (mine?.unpacked && mine.resourceType === resourceType && (unit?.playerId ?? unit?.faction) === side) return null;
        const building = entity.getComponent(BuildingComponent);
        if (!home && building?.isHeadquarters && (building.playerId ?? building.faction) === side) home = entity.getComponent(TransformComponent);
    }
    const pit = home && nearestFreePit(world, stripMines, resourceType, home.x / tileSize, home.y / tileSize);
    if (!pit) return null;
    const tiles = Math.max(5, Math.round(pit.distance / 5) * 5);
    return `${getResourceDisplayName(resourceType)} is dug from a pit. The nearest free one lies about ${tiles} tiles ${compassOf(pit.dx, pit.dy)} of your headquarters: unpack a mobile mine there.`;
}
