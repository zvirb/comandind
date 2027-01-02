/**
 * The campaign missions that have a map and a script of their own. Every other
 * mission still gets the small starter mission of the catalog.
 *
 * Pure deterministic module: no DOM or PixiJS imports.
 */

import { buildStarterMissionFile, getCampaignById, getCampaignMission } from "../campaignCatalog.js";
import { buildUn1, paintUn1Map } from "./un1.js";
import { buildUn2, paintUn2Map } from "./un2.js";
import { buildUn3, paintUn3Map } from "./un3.js";
import { buildUn4, paintUn4Map } from "./un4.js";

/**
 * By mission id: `build` makes the mission file and `map` paints its ground. Where the map grows,
 * `before` paints the land of the mission before it, for somebody who brings no base along.
 */
const MISSIONS = {
    "un-1": { build: buildUn1, map: paintUn1Map },
    "un-2": { build: buildUn2, map: paintUn2Map, before: paintUn1Map },
    "un-3": { build: buildUn3, map: paintUn3Map, before: paintUn2Map },
    "un-4": { build: buildUn4, map: paintUn4Map, before: paintUn3Map }
};

export function buildMissionFile(campaignId, missionNumber) {
    const campaign = getCampaignById(campaignId);
    const meta = getCampaignMission(campaignId, missionNumber);
    const own = MISSIONS[meta?.id];
    return own ? own.build(campaign, meta) : buildStarterMissionFile(campaignId, missionNumber);
}

/** The whole ground of a mission in the form that a match takes, or null where the game makes one up. */
export function buildMissionMap(mission) {
    return MISSIONS[mission?.id]?.map() ?? null;
}

/** The ground that a match without a carried-over base starts on; it grows from there. */
export function buildStartingMap(mission) {
    const own = MISSIONS[mission?.id];
    return (own?.before ?? own?.map)?.() ?? null;
}
