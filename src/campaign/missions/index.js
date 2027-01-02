/**
 * The campaign missions that have a map and a script of their own. Every other
 * mission still gets the small starter mission of the catalog.
 *
 * Pure deterministic module: no DOM or PixiJS imports.
 */

import { buildStarterMissionFile, getCampaignById, getCampaignMission } from "../campaignCatalog.js";
import { buildUn1, paintUn1Map } from "./un1.js";

/** By mission id: `build` makes the mission file, `map` paints the ground that it starts on. */
const MISSIONS = {
    "un-1": { build: buildUn1, map: paintUn1Map }
};

export function buildMissionFile(campaignId, missionNumber) {
    const campaign = getCampaignById(campaignId);
    const meta = getCampaignMission(campaignId, missionNumber);
    const own = MISSIONS[meta?.id];
    return own ? own.build(campaign, meta) : buildStarterMissionFile(campaignId, missionNumber);
}

/** The ground of a mission in the form that a match starts on, or null where the game makes one up. */
export function buildMissionMap(mission) {
    return MISSIONS[mission?.id]?.map() ?? null;
}
