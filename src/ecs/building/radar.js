/** Which buildings are radars, and whether a side has one that works (B08). */

import { ROSTER_1950 } from "../../data/roster1950.js";
import { BuildingComponent } from "../Component.js";

/** The shared radar and each side's own one from the 1950s, such as the Radio Listening Post. */
export const RADAR_BUILDINGS = new Set(["radar", ...Object.values(ROSTER_1950).flatMap(({ buildings }) => Object.entries(buildings)
    .filter(([, { covers }]) => covers === "radar")
    .map(([id]) => id))]);

/** Whether the side has a radar that stands finished, isn't being sold and has power. */
export function hasWorkingRadar(entities, faction) {
    for (const entity of entities) {
        if (!entity.active || entity.destroyed) continue;
        const building = entity.getComponent(BuildingComponent);
        if ((building?.playerId ?? building?.faction) === faction && (building.isRadar ?? RADAR_BUILDINGS.has(building.buildingType)) && !building.constructing && building.powered !== false) return true;
    }
    return false;
}
