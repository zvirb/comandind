/**
 * Skirmish match-start rules (GM01):
 * starting materials preset, starting tech level (1..4), and starting unit
 * loadout presets applied deterministically to `createMatchState`.
 *
 * Pure logic, no DOM or PixiJS imports.
 */

import {
    DEFAULT_BASE_STARTING_RESOURCES,
    DEFAULT_STARTING_MATERIALS,
    STARTING_MATERIALS_OPTIONS,
    getStartingResourcesForMaterials
} from "../ui/skirmishSetupModel.js";

export const DEFAULT_STARTING_TECH_LEVEL = 1;
export const STARTING_TECH_LEVELS = Object.freeze([1, 2, 3, 4]);

export const DEFAULT_STARTING_UNIT_PRESET = "standard";
export const STARTING_UNIT_PRESETS = Object.freeze([
    Object.freeze({
        id: "standard",
        label: "Standard (builder + mines)",
        extraUnits: Object.freeze([])
    }),
    Object.freeze({
        id: "light-force",
        label: "Light force (+2 rifles, +1 scout)",
        extraUnits: Object.freeze(["rifleman", "rifleman", "scout-car"])
    }),
    Object.freeze({
        id: "heavy-force",
        label: "Heavy force (+2 rifles, +2 tanks)",
        extraUnits: Object.freeze(["rifleman", "rifleman", "main-tank", "main-tank"])
    })
]);

/** Clamp/normalize a starting tech level to an integer in `1..4`. */
export function normalizeStartingTechLevel(level) {
    const num = Math.trunc(Number(level));
    if (!Number.isFinite(num) || num < 1) return DEFAULT_STARTING_TECH_LEVEL;
    return Math.min(4, num);
}

/** Return the unlocked tech tiers array `[1..level]` for a starting tech level. */
export function tiersForStartingTechLevel(level) {
    const maxTier = normalizeStartingTechLevel(level);
    return Array.from({ length: maxTier }, (_, i) => i + 1);
}

/** Look up a starting-unit preset descriptor, defaulting to `standard`. */
export function getStartingUnitPreset(presetId) {
    return STARTING_UNIT_PRESETS.find((preset) => preset.id === presetId)
        || STARTING_UNIT_PRESETS[0];
}

/** Return a fresh starting unit loadout array combining `baseLoadout` with the preset's extras. */
export function resolveStartingUnitLoadout(presetId, baseLoadout = []) {
    const preset = getStartingUnitPreset(presetId);
    return [...baseLoadout, ...preset.extraUnits];
}

/**
 * Resolve skirmish setup rules into normalized options ready for `createMatchState`.
 */
export function applySkirmishRules(params = {}, { baseStartingResources = DEFAULT_BASE_STARTING_RESOURCES } = {}) {
    const startingMaterials = STARTING_MATERIALS_OPTIONS.some((m) => m.id === params.startingMaterials)
        ? params.startingMaterials
        : DEFAULT_STARTING_MATERIALS;
    const startingResources = params.startingResources && typeof params.startingResources === "object"
        ? { ...params.startingResources }
        : getStartingResourcesForMaterials(startingMaterials, baseStartingResources);
    const startingTechLevel = normalizeStartingTechLevel(params.startingTechLevel);
    const researchedTiers = tiersForStartingTechLevel(startingTechLevel);
    const startingUnitPreset = getStartingUnitPreset(params.startingUnitPreset).id;

    return {
        startingMaterials,
        startingResources,
        startingTechLevel,
        researchedTiers,
        startingUnitPreset
    };
}
