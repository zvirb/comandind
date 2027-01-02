/**
 * Pure state, validation, colour-conflict handling, doctrine cards,
 * clickable start positions, aspect-accurate preview geometry, and
 * launch-parameter logic for the Skirmish Setup screen (UI08, UI32, DS19,
 * DS21, Q14, Q22, Q24, Q25, Q26, Q59, Q71).
 *
 * No DOM, CSS, or PixiJS imports so everything is unit-tested directly in Node.
 */

import { DEFAULT_SPEED_ID, getSpeedPreset, SPEED_PRESETS } from "../core/gameSpeed.js";
import { createSeededRng } from "../core/seededRandom.js";
import { CIVILIAN_FACTION, FACTION_IDS } from "../data/gameData.js";
import { playerIdForSlot } from "../game/players.js";
import {
    DEFAULT_WATER_MODE,
    PLAYER_COUNTS,
    SKIRMISH_BIOMES,
    WATER_MODES,
    getMapSizeForPlayers,
    normalizeMapLayout,
    normalizeSeed,
    normalizeWaterMode,
    randomSeed
} from "../mapgen/index.js";
import { RANDOM_MAP_ID, getMapPoolEntry } from "../map/mapPool.js";
import { buildAlliancesFromPlayers } from "../game/acrossTheWaterMode.js";
import { SET_END_MINUTES, normalizeSetEndMinutes } from "../game/setEnd.js";
import { EXTRA_WIN_CONDITIONS, PLAYABLE_WIN_WAYS, normalizeExtraWinConditions } from "../game/winClocks.js";
import { canTickWinOnMap } from "../game/winScaling.js";

export { EXTRA_WIN_CONDITIONS };

export const DEFAULT_SKIRMISH_MODE = "normal";
export const SKIRMISH_MODES = Object.freeze([
    Object.freeze({
        id: "normal",
        label: "Normal skirmish",
        summary: "Standard skirmish battle across land or coast."
    }),
    Object.freeze({
        id: "across-the-water",
        label: "Across the water",
        summary: "Large seas or rivers separate rivals; ship your army and supplies across."
    })
]);

export const DEFAULT_ACROSS_WATER_KIND = "two-shores";
export const ACROSS_WATER_KIND_OPTIONS = Object.freeze([
    Object.freeze({ id: "two-shores", label: "Two shores" }),
    Object.freeze({ id: "islands", label: "Islands" }),
    Object.freeze({ id: "great-river", label: "Great river" })
]);

export const FALLBACK_ACROSS_WATER_MAP_SIZES = Object.freeze([
    Object.freeze({ maxPlayers: 2, tiles: 384 }),
    Object.freeze({ maxPlayers: 4, tiles: 512 }),
    Object.freeze({ maxPlayers: 8, tiles: 768 })
]);

/** Normalize a skirmish mode id to `"normal"` or `"across-the-water"`. */
export function normalizeSkirmishMode(mode) {
    return mode === "across-the-water" ? "across-the-water" : DEFAULT_SKIRMISH_MODE;
}

/** Normalize an Across the water map kind id. */
export function normalizeAcrossWaterKind(kind) {
    return ACROSS_WATER_KIND_OPTIONS.some((opt) => opt.id === kind)
        ? kind
        : DEFAULT_ACROSS_WATER_KIND;
}

/** Return the descriptor entry for a skirmish mode id. */
export function getSkirmishModeEntry(mode) {
    const id = normalizeSkirmishMode(mode);
    return SKIRMISH_MODES.find((entry) => entry.id === id) || SKIRMISH_MODES[0];
}

/** Return the active map-size table for the selected skirmish mode. */
export function getEffectiveMapSizes(setup, mapSizes = [], acrossTheWaterMapSizes = FALLBACK_ACROSS_WATER_MAP_SIZES) {
    if (normalizeSkirmishMode(setup?.skirmishMode) === "across-the-water") {
        return Array.isArray(acrossTheWaterMapSizes) && acrossTheWaterMapSizes.length > 0
            ? acrossTheWaterMapSizes
            : FALLBACK_ACROSS_WATER_MAP_SIZES;
    }
    return mapSizes;
}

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

/** When the match ends by the clock, and the most points win (GM35). */
export const SET_END_OPTIONS = Object.freeze(SET_END_MINUTES.map((minutes) => Object.freeze({
    id: String(minutes),
    label: minutes === 0 ? "No end" : `${minutes} min, by points`
})));

export const STARTING_MATERIALS_OPTIONS = Object.freeze([
    Object.freeze({ id: "few", label: "Few", multiplier: 0.6 }),
    Object.freeze({ id: "normal", label: "Normal", multiplier: 1 }),
    Object.freeze({ id: "plenty", label: "Plenty", multiplier: 2 })
]);
export const DEFAULT_STARTING_MATERIALS = "normal";

/** Baseline Q71 Tier-1 starting stockpile matching `public/assets/data/rules.json`. */
export const DEFAULT_BASE_STARTING_RESOURCES = Object.freeze({
    food: 35,
    concrete: 65,
    steel: 75,
    diesel: 0,
    copper: 0,
    crystal: 0,
    plastics: 0,
    helium: 0,
    "dirty-energy": 16,
    "clean-energy": 0
});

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
export const CIVILIAN_FACTION_ID = CIVILIAN_FACTION;

const FALLBACK_FACTION_NAMES = Object.freeze({
    factionA: "UN Containment Command",
    factionB: "Non-Aligned Liberation Front",
    factionC: "Geneva Energetics Commission"
});

/** Short faction doctrine cards matching `docs/gameplay/units-1950.md`. */
export const FACTION_CARDS = Object.freeze({
    factionA: Object.freeze({
        id: "factionA",
        name: "UN Containment Command",
        idea: "Heavy armour, walls and artillery built to quarantine Cherenkovite and protect every crew.",
        strengths: Object.freeze([
            "Thick riveted tanks, concrete walls and field recovery.",
            "Heavy artillery guided by spotter aircraft and engineers."
        ]),
        lacks: "No hidden units, fast raiders or crystal weapons."
    }),
    factionB: Object.freeze({
        id: "factionB",
        name: "Non-Aligned Liberation Front",
        idea: "Fast surplus raiders, smoke, mines and decoys: strike convoys, take cargo, vanish.",
        strengths: Object.freeze([
            "Fast, cheap raiders and ambush guns with glare-slat cover.",
            "Saboteurs, mines, smoke trucks and canvas decoy tanks."
        ]),
        lacks: "No heavy tank, heavy bomber, concrete walls or radar."
    }),
    factionC: Object.freeze({
        id: "factionC",
        name: "Geneva Energetics Commission",
        idea: "Early computers, optics and crystal energetics: few, quick, exact machines that strike first.",
        strengths: Object.freeze([
            "Precision rangefinder guns, clean fuel and small batteries.",
            "Wire-guided missiles, helicopters and chemical engineering."
        ]),
        lacks: "No slow heavy tanks, conscript waves, vehicle thieves or coil weapons."
    }),
    [CIVILIAN_FACTION_ID]: Object.freeze({
        id: CIVILIAN_FACTION_ID,
        name: "Civilian (Town Mayor)",
        idea: "Lead a town without an army. You start at a spawn point and may only build near your own buildings.",
        strengths: Object.freeze([
            "Homes, farms, shops and clinics grow your town.",
            "Towns and armies trade with you."
        ]),
        lacks: "No army: you cannot attack, and cannot build on other players' ground."
    }),
    [RANDOM_FACTION_ID]: Object.freeze({
        id: RANDOM_FACTION_ID,
        name: "Random faction",
        idea: "Picks UNCC, NALF or GEC deterministically from the map seed when the match starts.",
        strengths: Object.freeze([
            "Keeps every seeded rematch fair and reproducible.",
            "Adapts the UI skin to your last chosen side."
        ]),
        lacks: "Doctrine stays hidden until loading begins."
    })
});

/** Return the short doctrine card for a faction id (or Random). */
export function getFactionCard(factionId) {
    return FACTION_CARDS[factionId] || FACTION_CARDS[RANDOM_FACTION_ID];
}

/** Resolve the starting materials preset object, defaulting to Normal. */
export function getStartingMaterialsPreset(materialsId) {
    return STARTING_MATERIALS_OPTIONS.find((opt) => opt.id === materialsId)
        || STARTING_MATERIALS_OPTIONS.find((opt) => opt.id === DEFAULT_STARTING_MATERIALS);
}

/**
 * Scale the base Tier-1 starting stockpile for `Few`, `Normal` or `Plenty`.
 * Zero entries stay `0` so Q59 Tier 2-4 resources remain locked at match start.
 */
export function getStartingResourcesForMaterials(materialsId, baseResources = DEFAULT_BASE_STARTING_RESOURCES) {
    const preset = getStartingMaterialsPreset(materialsId);
    const source = baseResources && typeof baseResources === "object"
        ? baseResources
        : DEFAULT_BASE_STARTING_RESOURCES;
    const out = {};
    for (const [key, rawValue] of Object.entries(source)) {
        const value = Number(rawValue);
        out[key] = Number.isFinite(value) && value > 0
            ? Math.round(value * preset.multiplier)
            : 0;
    }
    return out;
}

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
        Object.freeze({ id: CIVILIAN_FACTION_ID, label: "Civilian (Town Mayor)" }),
        Object.freeze({ id: RANDOM_FACTION_ID, label: "Random" })
    ];
}

/**
 * Create a fresh 8-slot skirmish setup with defaults following Q14, Q22, Q24,
 * Q25, Q26, Q59, Q71, DS19, and M16.
 */
export function createDefaultSkirmishSetup({
    skirmishMode = DEFAULT_SKIRMISH_MODE,
    acrossWaterKind = DEFAULT_ACROSS_WATER_KIND,
    mapId = RANDOM_MAP_ID,
    mapTiles = null,
    seed,
    biome,
    waterMode = DEFAULT_WATER_MODE,
    mapLayout,
    speedId,
    startingMaterials,
    predators = "normal",
    winCondition,
    extraWinConditions = [],
    setEndMinutes = 0,
    timeOfDay,
    superweapons = true,
    weather = true,
    learns = true,
    modelOpponent = false,
    christmas = false
} = {}) {
    const validSkirmishMode = normalizeSkirmishMode(skirmishMode);
    const validAcrossWaterKind = normalizeAcrossWaterKind(acrossWaterKind);
    const mapEntry = getMapPoolEntry(mapId);
    const validBiome = mapEntry.kind === "handmade"
        ? mapEntry.biome
        : (SKIRMISH_BIOMES.includes(biome) ? biome : SKIRMISH_BIOMES[0]);
    const validWaterMode = mapEntry.kind === "handmade"
        ? DEFAULT_WATER_MODE
        : normalizeWaterMode(waterMode);
    const validSpeedId = SPEED_PRESETS.some((p) => p.id === speedId) ? speedId : DEFAULT_SPEED_ID;
    const validMaterials = STARTING_MATERIALS_OPTIONS.some((m) => m.id === startingMaterials)
        ? startingMaterials
        : DEFAULT_STARTING_MATERIALS;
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
            team: String(i + 1),
            startIndex: null
        };
    });

    return {
        slots,
        skirmishMode: validSkirmishMode,
        acrossWaterKind: validAcrossWaterKind,
        mapId: mapEntry.id,
        mapTiles,
        seed: seed === undefined || seed === null ? randomSeed() : normalizeSeed(seed),
        biome: validBiome,
        waterMode: validWaterMode,
        mapLayout: normalizeMapLayout(mapLayout),
        speedId: validSpeedId,
        startingMaterials: validMaterials,
        predators: ["few", "off"].includes(predators) ? predators : "normal",
        winCondition: validWin,
        extraWinConditions: normalizeExtraWinConditions(extraWinConditions),
        setEndMinutes: normalizeSetEndMinutes(setEndMinutes),
        timeOfDay: validTimeOfDay,
        superweapons: Boolean(superweapons),
        weather: Boolean(weather),
        learns: Boolean(learns),
        modelOpponent: Boolean(modelOpponent),
        christmas: Boolean(christmas)
    };
}

/**
 * The ways to win that can be ticked (GM47), with the reason why not on a map without enough towns.
 * @returns {{id: string, label: string, hint: string, on: boolean, reason: string}[]}
 */
export function getWinWayOptions(setup) {
    const mapMeta = setup.skirmishMode === "across-the-water" ? null : getMapPoolEntry(setup.mapId);
    const ticked = normalizeExtraWinConditions(setup.extraWinConditions);
    return PLAYABLE_WIN_WAYS.map((id) => {
        const { label, stopHint } = EXTRA_WIN_CONDITIONS.find((way) => way.id === id);
        const { allowed, reason } = canTickWinOnMap({ conditionId: id, mapMeta });
        return { id, label, hint: `To stop somebody: ${stopHint}`, on: allowed && ticked.includes(id), reason };
    });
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

/**
 * Assign a numbered start position (`0..N-1`) to a slot, or `null` for Random.
 * Clicking the slot's current start toggles it back to Random; if another slot
 * holds the requested start, their start picks swap cleanly.
 */
export function assignStartPosition(setup, slotIndex, startIndex) {
    const slot = setup?.slots?.[slotIndex];
    if (!slot) return setup;
    if (startIndex === null || startIndex === undefined) {
        slot.startIndex = null;
        return setup;
    }
    const target = Math.trunc(Number(startIndex));
    if (!Number.isFinite(target) || target < 0) return setup;
    if (slot.startIndex === target) {
        slot.startIndex = null;
        return setup;
    }
    const other = setup.slots.find((s, i) => i !== slotIndex && s.startIndex === target);
    const previous = slot.startIndex ?? null;
    slot.startIndex = target;
    if (other) {
        other.startIndex = previous;
    }
    return setup;
}

/** Clear any start index picks that fall outside `totalStarts`. */
export function clampStartPositions(setup, totalStarts) {
    if (!setup || !Array.isArray(setup.slots)) return setup;
    for (const slot of setup.slots) {
        if (slot.startIndex !== null && slot.startIndex !== undefined) {
            if (!Number.isInteger(slot.startIndex) || slot.startIndex < 0 || slot.startIndex >= totalStarts) {
                slot.startIndex = null;
            }
        }
    }
    return setup;
}

/**
 * Deterministically assign every active slot a unique start index in
 * `0..totalStarts-1`. Preserves valid manual picks first, then shuffles the
 * remaining free starts using the match seed for Random (`null`) slots.
 */
export function resolvePlayerStartIndices(activeSlots, totalStarts, seed = 1) {
    const count = Math.max(0, Math.trunc(Number(totalStarts) || 0));
    const slots = Array.isArray(activeSlots) ? activeSlots : [];
    const assigned = new Array(slots.length).fill(null);
    const used = new Set();

    slots.forEach((slot, i) => {
        const pick = slot?.startIndex;
        if (Number.isInteger(pick) && pick >= 0 && pick < count && !used.has(pick)) {
            assigned[i] = pick;
            used.add(pick);
        }
    });

    const free = [];
    for (let s = 0; s < count; s++) {
        if (!used.has(s)) free.push(s);
    }

    const rng = createSeededRng(normalizeSeed(seed));
    for (let i = free.length - 1; i > 0; i--) {
        const j = rng.nextInt(0, i);
        const tmp = free[i];
        free[i] = free[j];
        free[j] = tmp;
    }

    let freeCursor = 0;
    for (let i = 0; i < slots.length; i++) {
        if (assigned[i] === null) {
            assigned[i] = freeCursor < free.length ? free[freeCursor++] : i;
        }
    }
    return assigned;
}

/** Map an active player count (2..8) to a valid competitive generator count. */
export function mapPlayerCountForGenerator(activeCount) {
    const count = Math.max(2, Math.min(MAX_SKIRMISH_PLAYERS, activeCount));
    return PLAYER_COUNTS.find((n) => count <= n) ?? PLAYER_COUNTS[PLAYER_COUNTS.length - 1];
}

/**
 * Compute an aspect-accurate preview canvas size fitted inside
 * `maxWidth x maxHeight` (minimum 64px per side).
 */
export function computePreviewSize(mapWidth, mapHeight, maxWidth = 260, maxHeight = 148) {
    const w = Number(mapWidth) > 0 ? Number(mapWidth) : 1;
    const h = Number(mapHeight) > 0 ? Number(mapHeight) : 1;
    const scale = Math.min(maxWidth / w, maxHeight / h);
    return {
        width: Math.max(64, Math.round(w * scale)),
        height: Math.max(64, Math.round(h * scale))
    };
}

/** Return the logical map dimensions for preview aspect ratio calculation. */
export function getPreviewMapDimensions(setup, mapSizes = [], acrossTheWaterMapSizes = FALLBACK_ACROSS_WATER_MAP_SIZES) {
    const isAcrossWater = normalizeSkirmishMode(setup?.skirmishMode) === "across-the-water";
    if (!isAcrossWater) {
        const mapEntry = getMapPoolEntry(setup?.mapId);
        if (mapEntry.kind === "handmade" && mapEntry.width > 0 && mapEntry.height > 0) {
            return { width: mapEntry.width, height: mapEntry.height };
        }
    }
    const activeCount = Math.max(2, getActiveSlots(setup).length);
    const effectiveSizes = getEffectiveMapSizes(setup, mapSizes, acrossTheWaterMapSizes);
    if (Array.isArray(effectiveSizes) && effectiveSizes.length > 0) {
        const size = getMapSizeForPlayers(activeCount, effectiveSizes, setup?.mapTiles);
        if (size?.width > 0 && size?.height > 0) {
            return { width: size.width, height: size.height };
        }
    }
    return isAcrossWater ? { width: 384, height: 384 } : { width: 256, height: 256 };
}

/**
 * Return clickable start marker positions in preview canvas pixels.
 * Handmade maps use their authored `startingPositions`; random maps have
 * starts once their `picture` is there (see `paintMapPicture`).
 */
export function getPreviewStartPoints(setup, previewWidth, previewHeight, picture = null) {
    const isAcrossWater = normalizeSkirmishMode(setup?.skirmishMode) === "across-the-water";
    const mapEntry = getMapPoolEntry(setup?.mapId);
    if (!isAcrossWater && mapEntry.kind === "handmade" && Array.isArray(mapEntry.startingPositions)) {
        return mapEntry.startingPositions.map((p, startIndex) => ({
            startIndex,
            x: p.x * previewWidth,
            y: p.y * previewHeight
        }));
    }
    // A map can have more starts than the match has players: those stay free
    return (picture?.starts ?? []).slice(0, Math.max(2, getActiveSlots(setup).length)).map(({ x, y }, startIndex) => ({
        startIndex,
        x: ((x + 0.5) / picture.mapWidth) * previewWidth,
        y: ((y + 0.5) / picture.mapHeight) * previewHeight
    }));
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
    const maxPlayers = Number.isInteger(setup.customMapMaxPlayers) && setup.customMapMaxPlayers > 0
        ? setup.customMapMaxPlayers
        : mapEntry.maxPlayers;
    if (activePlayers > maxPlayers) {
        return {
            canStart: false,
            activePlayers,
            reason: `${mapEntry.name} supports up to ${maxPlayers} players.`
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
 * Resolves `"random"` factions and unset start positions from `setup.seed`
 * using `createSeededRng`.
 */
export function buildMatchLaunchParams(setup, {
    mapSizes,
    acrossTheWaterMapSizes = FALLBACK_ACROSS_WATER_MAP_SIZES,
    baseStartingResources
} = {}) {
    const seed = normalizeSeed(setup.seed);
    const rng = createSeededRng(seed);
    const speedPreset = getSpeedPreset(setup.speedId);
    const active = getActiveSlots(setup);
    const materialsPreset = getStartingMaterialsPreset(setup.startingMaterials);
    const startingResources = getStartingResourcesForMaterials(
        materialsPreset.id,
        baseStartingResources
    );

    const skirmishMode = normalizeSkirmishMode(setup.skirmishMode);
    const isAcrossWater = skirmishMode === "across-the-water";
    const acrossWaterKind = isAcrossWater ? normalizeAcrossWaterKind(setup.acrossWaterKind) : null;
    const kindEntry = isAcrossWater
        ? ACROSS_WATER_KIND_OPTIONS.find((opt) => opt.id === acrossWaterKind) || ACROSS_WATER_KIND_OPTIONS[0]
        : null;

    const mapEntry = isAcrossWater ? getMapPoolEntry(RANDOM_MAP_ID) : getMapPoolEntry(setup.mapId);
    const isHandmade = !isAcrossWater && mapEntry.kind === "handmade";
    const totalStarts = isHandmade && Array.isArray(mapEntry.startingPositions)
        ? mapEntry.startingPositions.length
        : Math.max(2, active.length);
    const resolvedStarts = resolvePlayerStartIndices(active, totalStarts, seed);

    const players = active.map((slot, i) => {
        const resolvedFaction = slot.faction === RANDOM_FACTION_ID
            ? rng.pick(FACTION_IDS)
            : ((FACTION_IDS.includes(slot.faction) || slot.faction === CIVILIAN_FACTION_ID) ? slot.faction : FACTION_IDS[0]);
        return {
            id: slot.id || playerIdForSlot(slot.index),
            slot: slot.index,
            type: slot.type,
            isHuman: slot.type === "human",
            aiDifficulty: slot.type === "human" ? null : slot.type,
            faction: resolvedFaction,
            colorIndex: slot.colorIndex,
            team: slot.team,
            startIndex: resolvedStarts[i]
        };
    });

    const effectiveMapSizes = getEffectiveMapSizes(setup, mapSizes, acrossTheWaterMapSizes);
    const mapSize = isHandmade
        ? { width: mapEntry.width, height: mapEntry.height }
        : (Array.isArray(effectiveMapSizes) && effectiveMapSizes.length > 0
            ? getPreviewMapDimensions(setup, mapSizes, acrossTheWaterMapSizes)
            : null);
    const biome = isHandmade
        ? mapEntry.biome
        : (SKIRMISH_BIOMES.includes(setup.biome) ? setup.biome : SKIRMISH_BIOMES[0]);
    const waterMode = isAcrossWater
        ? "islands"
        : (isHandmade
            ? DEFAULT_WATER_MODE
            : (WATER_MODES.includes(setup.waterMode) ? setup.waterMode : DEFAULT_WATER_MODE));
    const mapLayout = normalizeMapLayout(setup.mapLayout);
    // Land without a mirror has as many starts as players; a mirrored map only 2, 4, 6 or 8
    const mapPlayerCount = mapLayout === "natural" && waterMode === "land" && !isAcrossWater && !isHandmade
        ? Math.max(2, players.length)
        : mapPlayerCountForGenerator(players.length);
    const humanPlayer = players.find((p) => p.isHuman) || players[0] || null;
    const playerId = humanPlayer ? humanPlayer.id : playerIdForSlot(0);
    const playerFaction = humanPlayer ? humanPlayer.faction : FACTION_IDS[0];

    const params = {
        mode: "skirmish",
        skirmishMode,
        acrossWaterKind,
        christmas: Boolean(setup.christmas),
        mapId: mapEntry.id,
        mapName: isAcrossWater ? `Across the water — ${kindEntry.label}` : mapEntry.name,
        seed,
        biome,
        waterMode,
        mapLayout,
        playerCount: players.length,
        mapPlayerCount,
        mapSize,
        players,
        playerId,
        playerFaction,
        faction: playerFaction,
        speedId: speedPreset.id,
        speed: speedPreset.multiplier,
        startingMaterials: materialsPreset.id,
        predators: setup.predators ?? "normal",
        startingResources,
        winCondition: WIN_CONDITIONS.some((w) => w.id === setup.winCondition)
            ? setup.winCondition
            : WIN_CONDITIONS[0].id,
        extraWinConditions: getWinWayOptions(setup).filter(({ on }) => on).map(({ id }) => id),
        setEndMinutes: normalizeSetEndMinutes(setup.setEndMinutes),
        timeOfDay: TIME_OF_DAY_OPTIONS.some((t) => t.id === setup.timeOfDay)
            ? setup.timeOfDay
            : DEFAULT_TIME_OF_DAY,
        superweapons: Boolean(setup.superweapons),
        weather: setup.weather !== false,
        learns: setup.learns !== false,
        modelOpponent: Boolean(setup.modelOpponent)
    };
    if (isAcrossWater) {
        params.alliances = buildAlliancesFromPlayers(players);
    }
    return params;
}

/** Quick presets shown on the phone Skirmish Setup bar so a match needs two taps from Main Menu. */
export const SKIRMISH_PRESETS = Object.freeze([
    Object.freeze({ id: "1v1", label: "1 vs 1", skirmishMode: "normal", slots: [{ type: "human", team: "1" }, { type: "normal", team: "2" }] }),
    Object.freeze({ id: "2v2", label: "2 vs 2 teams", skirmishMode: "normal", slots: [{ type: "human", team: "1" }, { type: "normal", team: "1" }, { type: "normal", team: "2" }, { type: "normal", team: "2" }] }),
    Object.freeze({ id: "ffa4", label: "4-way free-for-all", skirmishMode: "normal", slots: [{ type: "human", team: "1" }, { type: "normal", team: "2" }, { type: "normal", team: "3" }, { type: "normal", team: "4" }] }),
    Object.freeze({ id: "sea", label: "Across the water (1 vs 1)", skirmishMode: "across-the-water", slots: [{ type: "human", team: "1" }, { type: "normal", team: "2" }] })
]);

/** Return the matching preset id for the current setup, or `"custom"`. */
export function detectSkirmishPreset(setup) {
    if (!setup || !Array.isArray(setup.slots)) return "custom";
    const mode = normalizeSkirmishMode(setup.skirmishMode);
    for (const preset of SKIRMISH_PRESETS) {
        if (preset.skirmishMode !== mode) continue;
        let matches = true;
        for (let i = 0; i < MAX_SKIRMISH_PLAYERS; i++) {
            const slot = setup.slots[i];
            const wanted = preset.slots[i];
            if (!wanted) {
                if (slot && slot.type !== "open") {
                    matches = false;
                    break;
                }
            } else if (!slot || slot.type !== wanted.type || String(slot.team) !== wanted.team) {
                matches = false;
                break;
            }
        }
        if (matches) return preset.id;
    }
    return "custom";
}

/** Apply a skirmish preset while preserving player faction and colour choices. */
export function applySkirmishPreset(setup, presetId) {
    const preset = SKIRMISH_PRESETS.find((p) => p.id === presetId);
    if (!preset || !setup || !Array.isArray(setup.slots)) return setup;
    setup.skirmishMode = preset.skirmishMode;
    setup.mapTiles = null;
    if (preset.skirmishMode === "across-the-water") {
        setup.acrossWaterKind = normalizeAcrossWaterKind(setup.acrossWaterKind);
    }
    for (let i = 0; i < MAX_SKIRMISH_PLAYERS; i++) {
        const slot = setup.slots[i];
        if (!slot) continue;
        const wanted = preset.slots[i];
        if (!wanted) {
            slot.type = "open";
            slot.startIndex = null;
        } else {
            slot.type = wanted.type;
            slot.team = wanted.team;
        }
    }
    clampStartPositions(setup, preset.slots.length);
    return setup;
}

