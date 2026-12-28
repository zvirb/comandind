/**
 * Pure state, validation, colour-conflict handling, and launch-parameter logic
 * for the Skirmish Setup screen (UI08, DS21, Q14, Q22, Q24, Q25, Q26).
 *
 * No DOM, CSS, or PixiJS imports so everything is unit-tested directly in Node.
 */

import { DEFAULT_SPEED_ID, getSpeedPreset, SPEED_PRESETS } from "../core/gameSpeed.js";
import { createSeededRng } from "../core/seededRandom.js";
import { FACTION_IDS } from "../data/gameData.js";
import { playerIdForSlot } from "../game/players.js";
import {
    PLAYER_COUNTS,
    SKIRMISH_BIOMES,
    getMapSizeForPlayers,
    normalizeSeed,
    randomSeed
} from "../mapgen/index.js";
import { RANDOM_MAP_ID, getMapPoolEntry } from "../map/mapPool.js";

export const MAX_SKIRMISH_PLAYERS = 8;
export const TEAM_COLOR_COUNT = 8;

export const SLOT_TYPES = Object.freeze([
    Object.freeze({ id: "human", label: "You" }),
    Object.freeze({ id: "easy", label: "Easy AI" }),
    Object.freeze({ id: "normal", label: "Normal AI" }),
    Object.freeze({ id: "hard", label: "Hard AI" }),
    Object.freeze({ id: "brutal", label: "Brutal AI" }),
    Object.freeze({ id: "open", label: "Open slot" })
]);

export const AI_SLOT_TYPES = Object.freeze(
    SLOT_TYPES.filter((slot) => slot.id !== "human")
);

export const WIN_CONDITIONS = Object.freeze([
    Object.freeze({ id: "destroy-buildings", label: "Destroy all buildings" }),
    Object.freeze({ id: "destroy-all", label: "Destroy all units & buildings" }),
    Object.freeze({ id: "destroy-hq", label: "HQ elimination" })
]);

export const START_CREDIT_OPTIONS = Object.freeze([2500, 5000, 10000, 20000]);
export const DEFAULT_STARTING_CREDITS = 5000;

export const TIME_OF_DAY_OPTIONS = Object.freeze([
    Object.freeze({ id: "cycle", label: "Day and night" }),
    Object.freeze({ id: "day", label: "Always day" }),
    Object.freeze({ id: "night", label: "Always night" })
]);
export const DEFAULT_TIME_OF_DAY = "cycle";

export const TEAM_OPTIONS = Object.freeze([
    Object.freeze({ id: "1", label: "1" }),
    Object.freeze({ id: "2", label: "2" }),
    Object.freeze({ id: "3", label: "3" }),
    Object.freeze({ id: "4", label: "4" }),
    Object.freeze({ id: "5", label: "5" }),
    Object.freeze({ id: "6", label: "6" }),
    Object.freeze({ id: "7", label: "7" }),
    Object.freeze({ id: "8", label: "8" }),
    Object.freeze({ id: "none", label: "FFA" })
]);

export const RANDOM_FACTION_ID = "random";

const FALLBACK_FACTION_NAMES = Object.freeze({
    factionA: "UN Containment Command",
    factionB: "Non-Aligned Liberation Front",
    factionC: "Geneva Energetics Commission"
});

/**
 * Extract playable factions (`factionA`..`factionC`) from gameData.factions
 * whether passed as a Map, plain object, or omitted.
 */
export function getPlayableFactions(factions) {
    return FACTION_IDS.map((id) => {
        const entry = factions instanceof Map
            ? factions.get(id)
            : (factions && typeof factions === "object" ? factions[id] : null);
        return Object.freeze({
            id,
            label: (entry && entry.name) || FALLBACK_FACTION_NAMES[id] || id
        });
    });
}

/** Build dropdown options for faction selection including Random. */
export function getFactionOptions(factions) {
    return [
        ...getPlayableFactions(factions),
        Object.freeze({ id: RANDOM_FACTION_ID, label: "Random" })
    ];
}

/**
 * Create a fresh 8-slot skirmish setup with defaults following Q14, Q22, Q24,
 * Q25, Q26, and M16.
 */
export function createDefaultSkirmishSetup({
    mapId = RANDOM_MAP_ID,
    seed,
    biome,
    speedId,
    startingCredits,
    winCondition,
    timeOfDay,
    superweapons = true,
    christmas = false
} = {}) {
    const mapEntry = getMapPoolEntry(mapId);
    const validBiome = mapEntry.kind === "handmade"
        ? mapEntry.biome
        : (SKIRMISH_BIOMES.includes(biome) ? biome : SKIRMISH_BIOMES[0]);
    const validSpeedId = SPEED_PRESETS.some((p) => p.id === speedId) ? speedId : DEFAULT_SPEED_ID;
    const validCredits = START_CREDIT_OPTIONS.includes(Number(startingCredits))
        ? Number(startingCredits)
        : DEFAULT_STARTING_CREDITS;
    const validWin = WIN_CONDITIONS.some((w) => w.id === winCondition)
        ? winCondition
        : WIN_CONDITIONS[0].id;
    const validTimeOfDay = TIME_OF_DAY_OPTIONS.some((t) => t.id === timeOfDay)
        ? timeOfDay
        : DEFAULT_TIME_OF_DAY;

    const slots = Array.from({ length: MAX_SKIRMISH_PLAYERS }, (_, i) => {
        let type = "open";
        if (i === 0) type = "human";
        else if (i === 1) type = "normal";
        return {
            index: i,
            type,
            faction: FACTION_IDS[i % FACTION_IDS.length],
            colorIndex: i % TEAM_COLOR_COUNT,
            team: String(i + 1)
        };
    });

    return {
        slots,
        mapId: mapEntry.id,
        seed: seed === undefined || seed === null ? randomSeed() : normalizeSeed(seed),
        biome: validBiome,
        speedId: validSpeedId,
        startingCredits: validCredits,
        winCondition: validWin,
        timeOfDay: validTimeOfDay,
        superweapons: Boolean(superweapons),
        christmas: Boolean(christmas)
    };
}

/** Clone a setup state safely for immutable updates or tests. */
export function cloneSkirmishSetup(setup) {
    return {
        ...setup,
        slots: setup.slots.map((slot) => ({ ...slot }))
    };
}

/** Return active (non-open) player slots in slot order. */
export function getActiveSlots(setup) {
    if (!setup || !Array.isArray(setup.slots)) return [];
    return setup.slots.filter((slot) => slot.type !== "open");
}

/**
 * Assign a colour index to a slot, swapping with any other slot that already
 * owns that colour so active players never collide.
 */
export function setPlayerColor(setup, slotIndex, colorIndex) {
    const target = ((Math.trunc(colorIndex) % TEAM_COLOR_COUNT) + TEAM_COLOR_COUNT) % TEAM_COLOR_COUNT;
    const slot = setup.slots[slotIndex];
    if (!slot || slot.colorIndex === target) return setup;
    const other = setup.slots.find((s, i) => i !== slotIndex && s.colorIndex === target);
    const previous = slot.colorIndex;
    slot.colorIndex = target;
    if (other) {
        other.colorIndex = previous;
    }
    return setup;
}

/** Cycle a slot's colour forward or backward, swapping to avoid duplicates. */
export function cyclePlayerColor(setup, slotIndex, delta = 1) {
    const slot = setup.slots[slotIndex];
    if (!slot) return setup;
    return setPlayerColor(setup, slotIndex, slot.colorIndex + delta);
}

/** Map an active player count (2..8) to a valid competitive generator count. */
export function mapPlayerCountForGenerator(activeCount) {
    const count = Math.max(2, Math.min(MAX_SKIRMISH_PLAYERS, activeCount));
    return PLAYER_COUNTS.find((n) => count <= n) ?? PLAYER_COUNTS[PLAYER_COUNTS.length - 1];
}

/**
 * Validate whether a skirmish setup can start (DS21 section 4).
 * Returns `{ canStart, activePlayers, reason }`.
 */
export function validateSkirmishSetup(setup) {
    const active = getActiveSlots(setup);
    const activePlayers = active.length;
    if (activePlayers < 2) {
        return {
            canStart: false,
            activePlayers,
            reason: "Add at least one opponent to start."
        };
    }

    const mapEntry = getMapPoolEntry(setup.mapId);
    if (activePlayers > mapEntry.maxPlayers) {
        return {
            canStart: false,
            activePlayers,
            reason: `${mapEntry.name} supports up to ${mapEntry.maxPlayers} players.`
        };
    }

    const usedColors = new Set();
    for (const slot of active) {
        if (usedColors.has(slot.colorIndex)) {
            return {
                canStart: false,
                activePlayers,
                reason: "Each player needs a unique colour."
            };
        }
        usedColors.add(slot.colorIndex);
    }

    const distinctTeams = new Set();
    for (const slot of active) {
        // Free-for-all players each occupy their own unique team key.
        const teamKey = slot.team === "none" ? `ffa:${slot.index}` : `team:${slot.team}`;
        distinctTeams.add(teamKey);
    }
    if (distinctTeams.size < 2) {
        return {
            canStart: false,
            activePlayers,
            reason: "At least two opposing teams are required to start."
        };
    }

    return {
        canStart: true,
        activePlayers,
        reason: ""
    };
}

/**
 * Build deterministic match-launch params for LoadingScene / GameScene.
 * Resolves `"random"` factions from `setup.seed` using `createSeededRng`.
 */
export function buildMatchLaunchParams(setup, { mapSizes } = {}) {
    const seed = normalizeSeed(setup.seed);
    const rng = createSeededRng(seed);
    const speedPreset = getSpeedPreset(setup.speedId);
    const active = getActiveSlots(setup);

    const players = active.map((slot) => {
        const resolvedFaction = slot.faction === RANDOM_FACTION_ID
            ? rng.pick(FACTION_IDS)
            : (FACTION_IDS.includes(slot.faction) ? slot.faction : FACTION_IDS[0]);
        return {
            id: slot.id || playerIdForSlot(slot.index),
            slot: slot.index,
            type: slot.type,
            isHuman: slot.type === "human",
            aiDifficulty: slot.type === "human" ? null : slot.type,
            faction: resolvedFaction,
            colorIndex: slot.colorIndex,
            team: slot.team
        };
    });

    const mapEntry = getMapPoolEntry(setup.mapId);
    const isHandmade = mapEntry.kind === "handmade";
    const mapPlayerCount = mapPlayerCountForGenerator(players.length);
    const mapSize = isHandmade
        ? { width: mapEntry.width, height: mapEntry.height }
        : (Array.isArray(mapSizes) && mapSizes.length > 0
            ? getMapSizeForPlayers(players.length, mapSizes)
            : null);
    const biome = isHandmade
        ? mapEntry.biome
        : (SKIRMISH_BIOMES.includes(setup.biome) ? setup.biome : SKIRMISH_BIOMES[0]);
    const humanPlayer = players.find((p) => p.isHuman) || players[0] || null;
    const playerId = humanPlayer ? humanPlayer.id : playerIdForSlot(0);
    const playerFaction = humanPlayer ? humanPlayer.faction : FACTION_IDS[0];

    return {
        mode: "skirmish",
        christmas: Boolean(setup.christmas),
        mapId: mapEntry.id,
        mapName: mapEntry.name,
        seed,
        biome,
        playerCount: players.length,
        mapPlayerCount,
        mapSize,
        players,
        playerId,
        playerFaction,
        faction: playerFaction,
        speedId: speedPreset.id,
        speed: speedPreset.multiplier,
        startingCredits: Number(setup.startingCredits) || DEFAULT_STARTING_CREDITS,
        winCondition: WIN_CONDITIONS.some((w) => w.id === setup.winCondition)
            ? setup.winCondition
            : WIN_CONDITIONS[0].id,
        timeOfDay: TIME_OF_DAY_OPTIONS.some((t) => t.id === setup.timeOfDay)
            ? setup.timeOfDay
            : DEFAULT_TIME_OF_DAY,
        superweapons: Boolean(setup.superweapons)
    };
}
