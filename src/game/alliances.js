/**
 * Free-for-all, teams, in-game alliances, team colours, and shared vision
 * helpers (GM03, Q22, Q23).
 *
 * Pure logic: no DOM or PixiJS imports.
 */

import { VISIBILITY_STATE } from "../fog/VisibilityGrid.js";
import { resolveSideId } from "./players.js";

function findPlayer(match, side) {
    const id = resolveSideId(match, side);
    if (!Array.isArray(match?.players)) return null;
    return match.players.find((p) => p.id === id) || null;
}

function listSides(match) {
    if (Array.isArray(match?.players) && match.players.length > 0) {
        return match.players.map((p) => p.id);
    }
    if (match?.resources && typeof match.resources === "object") {
        return Object.keys(match.resources);
    }
    return [];
}

function hasExplicitAlliances(match) {
    return Boolean(match?.alliances && typeof match.alliances === "object");
}

function initExplicitAlliances(match) {
    if (hasExplicitAlliances(match)) return;
    const sides = listSides(match);
    const map = {};
    for (const side of sides) {
        const allies = [];
        const selfPlayer = findPlayer(match, side);
        if (selfPlayer && selfPlayer.team && selfPlayer.team !== "none") {
            for (const other of sides) {
                if (other === side) continue;
                const otherPlayer = findPlayer(match, other);
                if (otherPlayer && otherPlayer.team && otherPlayer.team !== "none"
                    && String(otherPlayer.team) === String(selfPlayer.team)) {
                    allies.push(other);
                }
            }
        }
        map[side] = allies.sort();
    }
    match.alliances = map;
}

/**
 * True iff `sideA` and `sideB` are currently allied (same side, matching setup
 * team, or explicit mutual in-game alliance override).
 */
export function areSidesAllied(match, sideA, sideB) {
    if (!sideA || !sideB) return false;
    const a = resolveSideId(match, sideA);
    const b = resolveSideId(match, sideB);
    if (a === b) return true;

    if (hasExplicitAlliances(match)) {
        const listA = match.alliances[a];
        const listB = match.alliances[b];
        const aHasB = listA instanceof Set ? listA.has(b) : (Array.isArray(listA) && listA.includes(b));
        const bHasA = listB instanceof Set ? listB.has(a) : (Array.isArray(listB) && listB.includes(a));
        return Boolean(aHasB && bHasA);
    }

    const pA = findPlayer(match, a);
    const pB = findPlayer(match, b);
    if (!pA || !pB) return false;
    return Boolean(
        pA.team && pA.team !== "none"
        && pB.team && pB.team !== "none"
        && String(pA.team) === String(pB.team)
    );
}

/** Return sorted array of other side IDs currently allied with `side`. */
export function getAlliedSides(match, side) {
    if (!match || !side) return [];
    const self = resolveSideId(match, side);
    const allies = [];
    for (const other of listSides(match)) {
        if (other !== self && areSidesAllied(match, self, other)) {
            allies.push(other);
        }
    }
    return allies.sort();
}

/**
 * Form or break a mutual in-game alliance between `sideA` and `sideB` (Q23).
 * Initializes `match.alliances` from setup teams on first mutation so existing
 * teammates remain allied unless explicitly broken.
 */
export function setInGameAlliance(match, sideA, sideB, allied) {
    if (!match || !sideA || !sideB) return false;
    const a = resolveSideId(match, sideA);
    const b = resolveSideId(match, sideB);
    if (a === b) return false;

    initExplicitAlliances(match);
    const toArray = (entry) => (entry instanceof Set ? [...entry] : (Array.isArray(entry) ? [...entry] : []));
    const setA = new Set(toArray(match.alliances[a]));
    const setB = new Set(toArray(match.alliances[b]));

    if (allied) {
        setA.add(b);
        setB.add(a);
    } else {
        setA.delete(b);
        setB.delete(a);
    }
    match.alliances[a] = [...setA].sort();
    match.alliances[b] = [...setB].sort();
    return true;
}

/** Return the assigned team colour index for `side`, falling back to slot index. */
export function getSideColorIndex(match, side) {
    const player = findPlayer(match, side);
    if (player && Number.isInteger(player.colorIndex)) return player.colorIndex;
    if (player && Number.isInteger(player.slot)) return player.slot;
    const idx = listSides(match).indexOf(resolveSideId(match, side));
    return idx >= 0 ? idx : 0;
}

/**
 * Return the highest `VISIBILITY_STATE` (`VISIBLE > EXPLORED > UNEXPLORED`)
 * at tile `(tx, ty)` across `side` and all currently allied sides.
 */
export function getSharedVisibilityState(visibilityGrid, match, side, tx, ty) {
    if (!visibilityGrid || !side) return VISIBILITY_STATE.UNEXPLORED;
    const self = resolveSideId(match, side);
    let best = visibilityGrid.getTileState(self, tx, ty);
    if (best === VISIBILITY_STATE.VISIBLE) return best;

    for (const ally of getAlliedSides(match, self)) {
        const state = visibilityGrid.getTileState(ally, tx, ty);
        if (state > best) {
            best = state;
            if (best === VISIBILITY_STATE.VISIBLE) return best;
        }
    }
    return best;
}
