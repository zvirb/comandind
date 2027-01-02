/**
 * Places and things in words a player knows (UI98): "near your refinery", not the numbers of a tile.
 * Plain logic, no PIXI or DOM.
 */
import { BuildingComponent, HealthComponent, TransformComponent } from "../ecs/Component.js";
import { sideOf } from "../ecs/combat/targeting.js";

/** So far, in tiles, a building still tells where something is. */
const NEAR_TILES = 16;
const COMPASS = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];

/** Which way (dx, dy) points on the map, where y grows downwards. */
export function compassOf(dx, dy) {
    return COMPASS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
}

/** A name without its faction's title, as it stands in the middle of a sentence. */
export const plainName = (name) => name.replace(/^(UNCC|NALF|GEC)\s+/, "").toLowerCase();

/** What the player calls this building. */
export function buildingWord(entity, buildingDefs, faction = null) {
    const building = entity.getComponent(BuildingComponent);
    const def = buildingDefs?.get?.(building.buildingType);
    return plainName(def?.factionOverrides?.[faction ?? building.faction]?.name ?? def?.name ?? "building");
}

/** Where a point lies, as the end of a sentence: " near your refinery", or "" far from all of the side's buildings. */
export function nearWords(world, side, x, y, { buildingDefs = null, tileSize = 48 } = {}) {
    let best = null;
    let nearest = NEAR_TILES * tileSize;
    for (const entity of world?.entities ?? []) {
        if (!entity.active || sideOf(entity) !== side || !entity.hasComponent?.(BuildingComponent)) continue;
        if (entity.getComponent(HealthComponent)?.isDead) continue;
        const at = entity.getComponent(TransformComponent);
        const far = Math.hypot(at.x - x, at.y - y);
        if (far < nearest || (far === nearest && best && entity.id < best.id)) [best, nearest] = [entity, far];
    }
    return best && buildingDefs ? ` near your ${buildingWord(best, buildingDefs)}` : "";
}
