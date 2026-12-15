import { FACTION_IDS } from "../data/gameData.js";

/**
 * Match-wide state that is not an entity. Pure logic, no PIXI or DOM.
 *
 * `credits`, `instantBuild` and `revealMap` are only stored for now: economy
 * (EC04), building production and fog of war read them when those jobs land.
 */

export const MIN_SPEED = 0;
export const MAX_SPEED = 8;

export function createMatchState({ startingCredits = 0, factions = FACTION_IDS } = {}) {
    return {
        credits: Object.fromEntries(factions.map((id) => [id, startingCredits])),
        instantBuild: false,
        revealMap: false,
        speed: 1,
        stepCarry: 0
    };
}

/** Add (or with a negative amount, take) credits; never below zero. Returns the new balance. */
export function addCredits(match, faction, amount) {
    if (!(faction in match.credits)) throw new Error(`Unknown faction: ${faction}`);
    match.credits[faction] = Math.max(0, match.credits[faction] + amount);
    return match.credits[faction];
}

/**
 * How many world steps to run for one game-loop tick at the current speed.
 * Speed changes the number of steps, never their length, so the simulation
 * behaves the same at every speed. The fraction left over is carried.
 */
export function takeWorldSteps(match) {
    const total = match.stepCarry + match.speed;
    const steps = Math.floor(total + 1e-9);
    match.stepCarry = Math.max(0, total - steps);
    return steps;
}

/** Render interpolation between the last two world steps at the current speed. */
export function stepInterpolation(match, alpha) {
    return Math.min(1, match.stepCarry + alpha * match.speed);
}
