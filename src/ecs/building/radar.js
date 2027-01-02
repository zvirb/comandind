/** Which buildings are radars, and whether a side has one that works (B08). */

import { ROSTER_1950 } from "../../data/roster1950.js";
import { BuildingComponent, HealthComponent } from "../Component.js";

/** The shared radar and each side's own one from the 1950s, such as the Radio Listening Post. */
export const RADAR_BUILDINGS = new Set(["radar", ...Object.values(ROSTER_1950).flatMap(({ buildings }) => Object.entries(buildings)
    .filter(([, { covers }]) => covers === "radar")
    .map(([id]) => id))]);

/** Early air-warning radius in tiles for UNCC Radar Stations (B08). */
export const AIR_WARNING_RANGE_TILES = 28;
/** Duration in seconds that an intercepted enemy radio order stays visible (B08). */
export const RADIO_INTERCEPT_SECONDS = 3.5;
/** Local precision rangefinding aura radius in tiles for GEC Fire-Control Stations (B08). */
export const FIRE_CONTROL_AURA_TILES = 14;

function sideSetOf(sideOrSides) {
    if (sideOrSides === null || sideOrSides === undefined) return null;
    if (sideOrSides instanceof Set) return sideOrSides;
    const list = Array.isArray(sideOrSides) ? sideOrSides : [sideOrSides];
    return new Set(list.filter(Boolean));
}

/** True iff `entity` is a finished, un-sold, alive, powered radar building (optionally owned by `sideOrSides`). */
export function isWorkingRadarEntity(entity, sideOrSides = null) {
    if (!entity || !entity.active || entity.destroyed) return false;
    if (entity.getComponent?.(HealthComponent)?.isDead) return false;
    const building = entity.getComponent?.(BuildingComponent);
    if (!building || building.constructing || building.selling || building.powered === false) return false;
    if (!(building.isRadar ?? RADAR_BUILDINGS.has(building.buildingType))) return false;
    const allowed = sideSetOf(sideOrSides);
    if (allowed) {
        const owner = building.playerId ?? building.faction;
        if (!allowed.has(owner)) return false;
    }
    return true;
}

/** Whether the side has a radar that stands finished, isn't being sold and has power. */
export function hasWorkingRadar(entities, faction) {
    for (const entity of entities) {
        if (isWorkingRadarEntity(entity, faction)) return true;
    }
    return false;
}

/** All finished, un-sold, alive, powered radar buildings owned by `sideOrSides`. */
export function workingRadarBuildings(entities, sideOrSides) {
    const out = [];
    for (const entity of entities) {
        if (isWorkingRadarEntity(entity, sideOrSides)) out.push(entity);
    }
    return out;
}

/** Powered UNCC Radar Stations (or factionA shared radar stand-in) providing early air warning (B08). */
export function workingAirWarningRadars(entities, sideOrSides) {
    return workingRadarBuildings(entities, sideOrSides).filter((entity) => {
        const b = entity.getComponent(BuildingComponent);
        return b.buildingType === "radar-station" || b.airWarning === true || (b.buildingType === "radar" && b.faction === "factionA");
    });
}

/** Powered NALF Radio Listening Posts (or factionB shared radar stand-ins). */
export function workingListeningPosts(entities, sideOrSides) {
    return workingRadarBuildings(entities, sideOrSides).filter((entity) => {
        const b = entity.getComponent(BuildingComponent);
        return b.buildingType === "listening-post" || b.radioIntercept === true || (b.buildingType === "radar" && b.faction === "factionB");
    });
}

/** Whether `sideOrSides` has a powered NALF Radio Listening Post (or factionB shared radar stand-in) (B08). */
export function hasWorkingListeningPost(entities, sideOrSides) {
    return workingListeningPosts(entities, sideOrSides).length > 0;
}

/** Powered GEC Fire-Control Stations (or factionC shared radar stand-in) boosting local precision rangefinding (B08). */
export function workingFireControlStations(entities, sideOrSides) {
    return workingRadarBuildings(entities, sideOrSides).filter((entity) => {
        const b = entity.getComponent(BuildingComponent);
        return b.buildingType === "fire-control-station" || b.hasFireControlDirector === true || (b.buildingType === "radar" && b.faction === "factionC");
    });
}
