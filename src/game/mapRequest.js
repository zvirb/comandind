/**
 * What the map generator is asked for, from the settings of a match. The setup screen and the loading
 * screen both ask through here, so that the small map before a match is the map of the match (UI99).
 */
import { FIRST_CAMPAIGN_MAP_SIZE } from "../map/growMap.js";
import { PLAYER_COUNTS, getMapSizeForPlayers, normalizeMapLayout, normalizeSeed, normalizeWaterMode } from "../mapgen/index.js";
import { FALLBACK_ACROSS_WATER_MAP_SIZES, normalizeAcrossWaterKind, normalizeSkirmishMode } from "../ui/skirmishSetupModel.js";

/**
 * @param {object} params - launch params of a match
 * @param {{rules?: object, services?: object}} [context] - `services` hold the last choices, for what the params leave out
 * @returns {{settings: object, playerCount: number, options: object, key: string}} the params as they are used,
 *   what the generator takes, and a `key` that two requests share only if they make the same map
 */
export function mapRequestOf(params, { rules = null, services = {} } = {}) {
    const isFixed = Boolean(params.tutorial || params.campaign);
    const seed = normalizeSeed(params.seed ?? services.mapSeed);
    const playerCount = params.playerCount ?? 2;
    const mapPlayerCount = params.mapPlayerCount ?? (PLAYER_COUNTS.find((n) => playerCount <= n) ?? 8);
    const biome = params.biome ?? "temperate";
    const waterMode = normalizeWaterMode(params.waterMode ?? services.waterMode);
    // Missions and the tutorial are written for the mirrored land
    const mapLayout = isFixed ? "mirrored" : normalizeMapLayout(params.mapLayout ?? services.mapLayout);
    const isAcrossWater = normalizeSkirmishMode(params.skirmishMode) === "across-the-water";
    const acrossWaterKind = isAcrossWater ? normalizeAcrossWaterKind(params.acrossWaterKind) : null;
    const sizeTable = isAcrossWater ? (rules?.acrossTheWater?.mapSizes || FALLBACK_ACROSS_WATER_MAP_SIZES) : rules?.mapSizes;
    const size = params.campaign
        ? { width: FIRST_CAMPAIGN_MAP_SIZE, height: FIRST_CAMPAIGN_MAP_SIZE }
        : getMapSizeForPlayers(mapPlayerCount, sizeTable, params.mapSize?.width);
    const options = { ...size, seed, biome, waterMode, layout: mapLayout };
    if (isAcrossWater) {
        options.acrossWaterKind = acrossWaterKind;
        if (Array.isArray(params.alliances)) options.alliances = params.alliances;
    }
    return {
        settings: {
            seed, biome, waterMode, mapLayout, playerCount, mapPlayerCount, acrossWaterKind,
            skirmishMode: isAcrossWater ? "across-the-water" : "normal"
        },
        playerCount: mapPlayerCount,
        options,
        key: JSON.stringify([mapPlayerCount, options])
    };
}
