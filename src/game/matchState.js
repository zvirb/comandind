import { FACTION_IDS } from "../data/gameData.js";
import { attachUniqueFactionAliases, resolveSideId } from "./players.js";
import { createSetEnd } from "./setEnd.js";
import { createWinWays } from "./winWays.js";
import {
    DEFAULT_STARTING_TECH_LEVEL,
    DEFAULT_STARTING_UNIT_PRESET,
    resolveStartingUnitLoadout,
    tiersForStartingTechLevel
} from "./skirmishRules.js";
import {
    createResourcePool,
    addResource,
    canAfford,
    spendResourcesDetailed,
    tradeResources,
    burnDieselForDirtyEnergy,
    clampPollution,
    getSmogTier,
    DEFAULT_TRADE_RATIO
} from "./resources.js";

/**
 * Match-wide state that is not an entity. Pure logic, no PIXI or DOM.
 *
 * Tracks legacy `credits`, the 10-resource dieselpunk + New Energies `resources`
 * pools per faction (`food`, `concrete`, `steel`, `diesel`, `copper`, `crystal`,
 * `plastics`, `helium`, `dirty-energy`, `clean-energy`), global `pollution` (0..100),
 * per-faction `emissions`, `instantBuild`, `revealMap` and simulation speed.
 */

export const MIN_SPEED = 0;
export const MAX_SPEED = 8;

/** Q71 / EC15: free Tier 1 bootstrap units spawned alongside each player's start. */
export const STARTING_UNIT_LOADOUT = Object.freeze(["builder", "mobile-mine", "mine-truck"]);

/**
 * Deterministic spawn specs for a player's starting units (Q71 / GM01):
 * 1 `builder`, 1 free `mobile-mine`, and 1 free `mine-truck`, spaced cleanly
 * around the starting tile so large 2x utility vehicles never overlap.
 */
export function getStartingUnitSpecs({
    startPosition = { x: 0, y: 0 },
    faction = FACTION_IDS[0],
    playerId = faction,
    team = null,
    colorIndex = null,
    tileSize = 48,
    loadout = STARTING_UNIT_LOADOUT
} = {}) {
    const cx = (startPosition.x + 0.5) * tileSize;
    const cy = (startPosition.y + 0.5) * tileSize;
    const offsets = [
        [0, 0],
        [-3.5, 2.0],
        [3.5, 2.0]
    ];
    return loadout.map((unitId, index) => {
        const [ox, oy] = offsets[index] || [((index % 3) - 1) * 3.5, Math.floor(index / 3) * 3];
        return {
            unitId,
            faction,
            playerId,
            team,
            colorIndex,
            x: cx + ox * tileSize,
            y: cy + oy * tileSize,
            free: true
        };
    });
}

export function createMatchState({
    startingCredits = 0,
    startingResources = null,
    factions = FACTION_IDS,
    players = null,
    researchedTiers = null,
    startingTechLevel = DEFAULT_STARTING_TECH_LEVEL,
    startingUnitPreset = DEFAULT_STARTING_UNIT_PRESET,
    speed = 1,
    paused = false,
    timeOfDay = "cycle",
    timeOffsetSteps = 0,
    superweapons = true,
    weather = false,
    setEndMinutes = 0,
    setEndRules = undefined,
    winWays = [],
    rules = null,
    online = false
} = {}) {
    if (!Number.isFinite(speed)) {
        throw new Error(`Invalid match speed: ${String(speed)}`);
    }
    const sideIds = Array.isArray(players) && players.length > 0
        ? players.map((p) => p.id)
        : factions;
    const normalizeTiers = (value) => (
        Array.isArray(value)
            ? [...new Set([1, ...value.filter((t) => Number.isInteger(t) && t >= 1 && t <= 4)])].sort((a, b) => a - b)
            : [1]
    );
    const defaultTiers = tiersForStartingTechLevel(startingTechLevel);
    const startingLoadout = resolveStartingUnitLoadout(startingUnitPreset, STARTING_UNIT_LOADOUT);
    const tiersFor = (id) => {
        if (Array.isArray(researchedTiers)) return normalizeTiers(researchedTiers);
        if (researchedTiers && typeof researchedTiers === "object") {
            const p = Array.isArray(players) ? players.find((entry) => entry.id === id) : null;
            return normalizeTiers(researchedTiers[id] ?? (p ? researchedTiers[p.faction] : null));
        }
        return [...defaultTiers];
    };
    const match = {
        credits: Object.fromEntries(sideIds.map((id) => [id, startingCredits])),
        resources: Object.fromEntries(sideIds.map((id) => [id, createResourcePool(startingResources || {})])),
        researchedTiers: Object.fromEntries(sideIds.map((id) => [id, tiersFor(id)])),
        tierResearch: Object.fromEntries(sideIds.map((id) => [id, null])),
        setEnd: createSetEnd(setEndMinutes, setEndRules),
        winWays: createWinWays({ ways: winWays, players, rules }),
        pollution: 0,
        emissions: Object.fromEntries(sideIds.map((id) => [id, 0])),
        surrendered: Object.fromEntries(sideIds.map((id) => [id, false])),
        eliminations: {},
        lastAttackerBySide: {},
        postDefeatRoles: {},
        mapMarks: [],
        nextMapMarkId: 1,
        neutralTowns: [],
        townCarts: [],
        civilianMode: "rebuild-and-grow",
        civilianSide: null,
        online: Boolean(online),
        superweapons: superweapons !== false,
        startingUnits: Object.fromEntries(sideIds.map((id) => [id, [...startingLoadout]])),
        players: Array.isArray(players) && players.length > 0 ? players.map((p) => ({ ...p })) : null,
        instantBuild: false,
        revealMap: false,
        timeOfDay: timeOfDay === "day" || timeOfDay === "night" ? timeOfDay : "cycle",
        timeOffsetSteps: Math.trunc(Number(timeOffsetSteps) || 0),
        windOffsetSteps: 0,
        windOverride: null,
        weatherOn: Boolean(weather),
        weatherOverride: null,
        speed: Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed)),
        paused: Boolean(paused),
        stepCarry: 0
    };
    if (match.players) {
        for (const key of ["credits", "resources", "researchedTiers", "tierResearch", "emissions", "surrendered", "startingUnits"]) {
            attachUniqueFactionAliases(match[key], match.players);
        }
    }
    return match;
}

function assertFactionPool(match, faction) {
    const side = resolveSideId(match, faction);
    if (!match?.resources || !(side in match.resources)) {
        throw new Error(`Unknown faction: ${faction}`);
    }
    return match.resources[side];
}

/** Return true iff `faction` has surrendered this match. */
export function hasFactionSurrendered(match, faction) {
    const side = resolveSideId(match, faction);
    return Boolean(match?.surrendered?.[side]);
}

/** Mark `faction` as surrendered in `match`. Returns false if already surrendered. */
export function markFactionSurrendered(match, faction) {
    if (!match || !faction) return false;
    const side = resolveSideId(match, faction);
    if (!match.surrendered || typeof match.surrendered !== "object") {
        match.surrendered = {};
    }
    if (match.surrendered[side]) return false;
    match.surrendered[side] = true;
    return true;
}

/** Add (or with a negative amount, take) credits; never below zero. Returns the new balance. */
export function addCredits(match, faction, amount) {
    const side = resolveSideId(match, faction);
    if (!(side in match.credits)) throw new Error(`Unknown faction: ${faction}`);
    match.credits[side] = Math.max(0, match.credits[side] + amount);
    return match.credits[side];
}

/** Get the resource pool for a faction. */
export function getFactionResources(match, faction) {
    return assertFactionPool(match, faction);
}

/** Add (or subtract) a single resource for a faction; clamped at zero. Returns the new amount. */
export function addFactionResource(match, faction, resourceType, amount) {
    return addResource(assertFactionPool(match, faction), resourceType, amount);
}

/** Return true iff `faction` can afford `cost` (with clean-for-dirty substitution). */
export function canFactionAfford(match, faction, cost) {
    return canAfford(assertFactionPool(match, faction), cost);
}

/**
 * Adjust global pollution (0..100) and optionally the faction's cumulative emissions (>=0).
 * `match.airShare` is how much of it one unit of dirt fills: little on a big map (see PollutionSystem).
 */
export function addPollution(match, faction, amount, airShare = match.airShare ?? 1) {
    match.pollution = clampPollution((match.pollution || 0) + Number(amount || 0) * airShare);
    const side = faction ? resolveSideId(match, faction) : null;
    if (side && match.emissions && side in match.emissions) {
        match.emissions[side] = Math.max(0, (match.emissions[side] || 0) + Number(amount || 0));
    }
    return match.pollution;
}

/** Return the active smog tier for the match's current pollution level. */
export function getMatchSmogTier(match) {
    return getSmogTier(match?.pollution || 0);
}

/**
 * Deduct `cost` from `faction`'s resource pool if affordable.
 * Spending `dirty-energy` increases global pollution and faction emissions.
 * Returns true on success.
 */
export function spendFactionResources(match, faction, cost) {
    const result = spendResourcesDetailed(assertFactionPool(match, faction), cost);
    if (result.ok && result.dirtySpent > 0) {
        addPollution(match, faction, result.dirtySpent);
    }
    return Boolean(result.ok);
}

/** Burn diesel for dirty-energy, increasing global pollution and faction emissions. */
export function burnFactionDiesel(match, faction, options) {
    const result = burnDieselForDirtyEnergy(assertFactionPool(match, faction), options);
    if (result.ok && result.pollutionDelta !== 0) {
        addPollution(match, faction, result.pollutionDelta);
    }
    return result.ok;
}

/** Execute a Catan-style bank trade for `faction` (default 4:1). Returns true on success. */
export function tradeFactionResources(match, faction, giveType, receiveType, ratio = DEFAULT_TRADE_RATIO) {
    return tradeResources(assertFactionPool(match, faction), giveType, receiveType, ratio);
}

/** Set simulation speed multiplier, clamped to [MIN_SPEED, MAX_SPEED]. */
export function setMatchSpeed(match, speed) {
    if (!Number.isFinite(speed)) {
        throw new Error(`Invalid match speed: ${String(speed)}`);
    }
    match.speed = Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
    return match.speed;
}

/** Explicitly pause or resume the match without losing carried fractional steps. */
export function setMatchPaused(match, paused) {
    match.paused = Boolean(paused);
    return match.paused;
}

/** Toggle match pause state. Returns the new paused boolean. */
export function toggleMatchPause(match) {
    return setMatchPaused(match, !match.paused);
}

/**
 * How many world steps to run for one game-loop tick at the current speed.
 * Speed changes the number of steps, never their length, so the simulation
 * behaves the same at every speed. The fraction left over is carried.
 */
export function takeWorldSteps(match) {
    if (match.paused) return 0;
    const total = match.stepCarry + match.speed;
    const steps = Math.floor(total + 1e-9);
    match.stepCarry = Math.max(0, total - steps);
    return steps;
}

/** Render interpolation between the last two world steps at the current speed. */
export function stepInterpolation(match, alpha) {
    if (match.paused) return Math.min(1, match.stepCarry);
    return Math.min(1, match.stepCarry + alpha * match.speed);
}
