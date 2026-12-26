import { FACTION_IDS } from "../data/gameData.js";
import {
    createResourcePool,
    addResource,
    canAfford,
    spendResourcesDetailed,
    tradeResources,
    burnDieselForDirtyEnergy,
    synthesizeCleanEnergy,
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

/** Safe placeholder stats for bootstrap units before EC13/S* definitions land in units.json. */
export const STARTING_UNIT_FALLBACK_SPECS = Object.freeze({
    "mobile-mine": Object.freeze({
        health: 650,
        speed: 14,
        armour: "heavy",
        movementClass: "tracked",
        navWidth: 2
    }),
    "mine-truck": Object.freeze({
        health: 450,
        speed: 22,
        armour: "light",
        movementClass: "wheeled",
        navWidth: 2
    })
});

/**
 * Deterministic spawn specs for a player's starting units (Q71 / GM01):
 * 1 `builder`, 1 free `mobile-mine`, and 1 free `mine-truck`, spaced cleanly
 * around the starting tile so large 2x utility vehicles never overlap.
 */
export function getStartingUnitSpecs({
    startPosition = { x: 0, y: 0 },
    faction = FACTION_IDS[0],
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
    speed = 1,
    paused = false
} = {}) {
    if (!Number.isFinite(speed)) {
        throw new Error(`Invalid match speed: ${String(speed)}`);
    }
    return {
        credits: Object.fromEntries(factions.map((id) => [id, startingCredits])),
        resources: Object.fromEntries(factions.map((id) => [id, createResourcePool(startingResources || {})])),
        pollution: 0,
        emissions: Object.fromEntries(factions.map((id) => [id, 0])),
        startingUnits: Object.fromEntries(factions.map((id) => [id, [...STARTING_UNIT_LOADOUT]])),
        instantBuild: false,
        revealMap: false,
        speed: Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed)),
        paused: Boolean(paused),
        stepCarry: 0
    };
}

function assertFactionPool(match, faction) {
    if (!match?.resources || !(faction in match.resources)) {
        throw new Error(`Unknown faction: ${faction}`);
    }
    return match.resources[faction];
}

/** Add (or with a negative amount, take) credits; never below zero. Returns the new balance. */
export function addCredits(match, faction, amount) {
    if (!(faction in match.credits)) throw new Error(`Unknown faction: ${faction}`);
    match.credits[faction] = Math.max(0, match.credits[faction] + amount);
    return match.credits[faction];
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

/** Adjust global pollution (0..100) and optionally the faction's cumulative emissions (>=0). */
export function addPollution(match, faction, amount) {
    match.pollution = clampPollution((match.pollution || 0) + Number(amount || 0));
    if (faction && match.emissions && faction in match.emissions) {
        match.emissions[faction] = Math.max(0, (match.emissions[faction] || 0) + Number(amount || 0));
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

/** Synthesize clean-energy from copper and crystal, scrubbing global pollution. */
export function synthesizeFactionCleanEnergy(match, faction, options) {
    const result = synthesizeCleanEnergy(assertFactionPool(match, faction), options);
    if (result.ok && result.pollutionDelta !== 0) {
        addPollution(match, faction, result.pollutionDelta);
    }
    return result.ok;
}

/** Gather immediate food from hunting wild game. */
export function huntFactionFood(match, faction, amount = 4) {
    return addResource(assertFactionPool(match, faction), "food", Math.max(0, Math.floor(amount)));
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
