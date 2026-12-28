import { BuildingComponent, HealthComponent } from "../Component.js";
import { hasBuildingCapability, roleOf } from "../../data/capabilities.js";
import { resolveSideId } from "../../game/players.js";
import { getTradeRatio } from "../../game/resources.js";

/**
 * Determine the active exchange ratio for `faction` from live buildings in `world`:
 * 2:1 with a captured `trade-depot`, 3:1 with a working powered `refinery`,
 * otherwise 4:1.
 *
 * Pure deterministic logic: no DOM, PIXI, timers, or randomness.
 */
export function getFactionTradeRatio(world, faction, { buildingDefs = null } = {}) {
    let hasRefinery = false;
    let hasTradeDepot = false;
    const side = resolveSideId(world, faction);

    if (world?.entities && side) {
        for (const entity of world.entities) {
            if (!entity || !entity.active || entity.destroyed) continue;
            const building = entity.getComponent(BuildingComponent);
            if (!building || (building.playerId ?? building.faction) !== side) continue;
            if (building.constructing) continue;
            const health = entity.getComponent(HealthComponent);
            if (health && health.isDead) continue;

            const def = buildingDefs instanceof Map
                ? buildingDefs.get(building.buildingType)
                : (buildingDefs?.[building.buildingType] ?? null);

            if (
                building.buildingType === "trade-depot"
                || building.isTradeDepot === true
                || (def && hasBuildingCapability(def, "trade-depot"))
            ) {
                hasTradeDepot = true;
                break;
            }

            if (building.powered === false || building.isHeadquarters) continue;
            const role = roleOf(building.buildingType, def, building.faction, "buildings");
            if (
                building.buildingType === "refinery"
                || role === "refinery"
                || (building.isDropoff && !building.isHeadquarters)
            ) {
                hasRefinery = true;
            }
        }
    }

    return getTradeRatio({ hasRefinery, hasTradeDepot });
}
