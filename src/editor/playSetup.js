/**
 * Who plays on a map started from the editor (M42): the player's faction, and the level of everybody else.
 *
 * No DOM: the editor screen asks, this remembers the answer and makes the same launch parameters as the
 * skirmish setup, with one player for each start on the map.
 */
import { CIVILIAN_FACTION, FACTION_IDS } from "../data/gameData.js";
import {
    AI_SLOT_TYPES,
    MAX_SKIRMISH_PLAYERS,
    TEAM_COLOR_COUNT,
    buildMatchLaunchParams,
    createDefaultSkirmishSetup
} from "../ui/skirmishSetupModel.js";

export const EDITOR_PLAY_STORAGE_KEY = "cit.editor.play";

export const EDITOR_OPPONENTS = Object.freeze([
    ...AI_SLOT_TYPES.filter(({ id }) => id !== "open"),
    Object.freeze({ id: "none", label: "None, just look" })
]);

const FACTIONS = [...FACTION_IDS].filter((id) => id !== CIVILIAN_FACTION);
const browserStorage = () => (typeof localStorage !== "undefined" ? localStorage : null);

/** A choice with everything unknown replaced by the first faction against Normal. */
export function createEditorPlayChoice(raw = {}) {
    return {
        faction: FACTIONS.includes(raw?.faction) ? raw.faction : FACTIONS[0],
        opponents: EDITOR_OPPONENTS.some(({ id }) => id === raw?.opponents) ? raw.opponents : "normal"
    };
}

export function loadEditorPlayChoice(storage = browserStorage()) {
    try {
        return createEditorPlayChoice(JSON.parse(storage?.getItem(EDITOR_PLAY_STORAGE_KEY) || "{}"));
    } catch {
        return createEditorPlayChoice();
    }
}

export function saveEditorPlayChoice(choice, storage = browserStorage()) {
    try {
        storage?.setItem(EDITOR_PLAY_STORAGE_KEY, JSON.stringify(createEditorPlayChoice(choice)));
    } catch {
        // Storage may be disabled
    }
}

/** Launch parameters for `mapData` from the editor. The player has the first start; opponents take the other factions in turn. */
export function buildEditorLaunchParams(mapData, rawChoice, { seed, baseStartingResources } = {}) {
    const choice = createEditorPlayChoice(rawChoice);
    const starts = Math.min(MAX_SKIRMISH_PLAYERS, mapData.startingPositions.length);
    const own = FACTIONS.indexOf(choice.faction);
    const setup = createDefaultSkirmishSetup({ seed, biome: mapData.biome });
    setup.slots = setup.slots.map((slot, i) => ({
        ...slot,
        type: i === 0 ? "human" : (i < starts && choice.opponents !== "none" ? choice.opponents : "open"),
        faction: FACTIONS[(own + i) % FACTIONS.length],
        colorIndex: i % TEAM_COLOR_COUNT,
        startIndex: i < starts ? i : null
    }));
    const params = buildMatchLaunchParams(setup, { baseStartingResources });
    return {
        ...params,
        mapData,
        mapId: null,
        mapName: mapData.metadata?.name || "Custom map",
        mapSize: { width: mapData.width, height: mapData.height },
        biome: mapData.biome,
        fromEditor: true
    };
}
