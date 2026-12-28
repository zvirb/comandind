/**
 * Pure deterministic match win/lose conditions and surrender logic (GM02, Q24).
 *
 * Evaluates defeat per selected skirmish/multiplayer mode:
 * - `destroy-buildings`: side loses all vital buildings AND MCVs/builders.
 * - `destroy-hq`: side loses all headquarters AND MCVs/builders.
 * - `destroy-all`: side loses all vital buildings AND field units.
 *
 * Zero DOM, PIXI, wall-clock timers, or Math.random().
 */

import { roleOf } from "../data/capabilities.js";
import { NEUTRAL_FACTION } from "../data/gameData.js";
import { BuildingComponent, HealthComponent, UnitComponent } from "../ecs/Component.js";
import { AIR_STATES, AircraftComponent } from "../ecs/air/AirUnits.js";
import { sideOf } from "../ecs/combat/targeting.js";
import { isConstructionYardEntity, isMcvEntity } from "../ecs/deploy/McvDeploySystem.js";
import { hasFactionSurrendered, markFactionSurrendered } from "./matchState.js";

export const WIN_CONDITION_IDS = Object.freeze({
    DESTROY_BUILDINGS: "destroy-buildings",
    DESTROY_ALL: "destroy-all",
    DESTROY_HQ: "destroy-hq"
});

export const VALID_WIN_CONDITIONS = Object.freeze([
    WIN_CONDITION_IDS.DESTROY_BUILDINGS,
    WIN_CONDITION_IDS.DESTROY_ALL,
    WIN_CONDITION_IDS.DESTROY_HQ
]);

export const DEFAULT_WIN_CONDITION = WIN_CONDITION_IDS.DESTROY_BUILDINGS;

/** Passive walls, line posts and farms far out in the fields never keep a defeated side alive. */
export const NON_VITAL_BUILDING_IDS = Object.freeze([
    "wall",
    "gate",
    "farm",
    "pylon",
    "rail",
    "pipe",
    "sea-cable",
    "sea-pipe"
]);

const NON_VITAL_SET = new Set(NON_VITAL_BUILDING_IDS);

function lookupDef(defs, id) {
    if (!defs || !id) return null;
    if (defs instanceof Map) return defs.get(id) || null;
    return defs[id] || null;
}

/** Normalize a win-condition id, defaulting safely to `destroy-buildings`. */
export function normalizeWinCondition(winCondition) {
    return VALID_WIN_CONDITIONS.includes(winCondition)
        ? winCondition
        : DEFAULT_WIN_CONDITION;
}

/** True if `entity` is active, not destroyed, and still has positive HP (when it has HealthComponent). */
export function isEntityAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent(HealthComponent);
    return !hp || (!hp.isDead && hp.currentHealth > 0);
}

/**
 * True if `entity` is an active, non-neutral, non-selling, non-buried vital building
 * (excludes passive walls, farms and surface/undersea line posts).
 */
export function isVitalBuildingEntity(entity, buildingDefs = null) {
    if (!isEntityAlive(entity)) return false;
    const b = entity.getComponent(BuildingComponent);
    if (!b || !b.faction || b.faction === NEUTRAL_FACTION) return false;
    if (b.selling || b.buried || b.destructionHandled) return false;
    if (NON_VITAL_SET.has(b.buildingType)) return false;
    const def = lookupDef(buildingDefs, b.buildingType);
    if (def?.isWall || def?.linePost) return false;
    if (buildingDefs) {
        const role = roleOf(b.buildingType, buildingDefs, b.faction, "buildings");
        if (NON_VITAL_SET.has(role)) return false;
    }
    return true;
}

/** True if `entity` is an active non-neutral field unit (excludes off-map support passes and animals). */
export function isFieldUnitEntity(entity) {
    if (!isEntityAlive(entity)) return false;
    const u = entity.getComponent(UnitComponent);
    if (!u || !u.faction || u.faction === NEUTRAL_FACTION) return false;
    const air = entity.getComponent(AircraftComponent);
    if (air && (air.state === AIR_STATES.OFF_MAP_PASS || air.state === AIR_STATES.COMPLETE)) {
        return false;
    }
    return true;
}

function getOrCreateAssets(map, faction) {
    let entry = map.get(faction);
    if (!entry) {
        entry = { vitalBuildings: 0, hqs: 0, mcvs: 0, units: 0 };
        map.set(faction, entry);
    }
    return entry;
}

/** Count living vital buildings, HQs, MCVs/builders, and field units per non-neutral side. */
export function collectSideAssets(world, { buildingDefs = null, unitDefs = null } = {}) {
    const assetsBySide = new Map();
    if (!world?.entities) return assetsBySide;

    for (const entity of world.entities) {
        if (!isEntityAlive(entity)) continue;
        const b = entity.getComponent(BuildingComponent);
        if (b && b.faction && b.faction !== NEUTRAL_FACTION) {
            const side = sideOf(entity);
            if (!side) continue;
            if (!b.selling && !b.destructionHandled) {
                if (isVitalBuildingEntity(entity, buildingDefs)) {
                    getOrCreateAssets(assetsBySide, side).vitalBuildings += 1;
                }
                if (isConstructionYardEntity(entity, buildingDefs)) {
                    getOrCreateAssets(assetsBySide, side).hqs += 1;
                }
            }
            continue;
        }
        const u = entity.getComponent(UnitComponent);
        if (u && u.faction && u.faction !== NEUTRAL_FACTION) {
            const side = sideOf(entity);
            if (!side) continue;
            if (isFieldUnitEntity(entity)) {
                getOrCreateAssets(assetsBySide, side).units += 1;
            }
            if (isMcvEntity(entity, unitDefs)) {
                getOrCreateAssets(assetsBySide, side).mcvs += 1;
            }
        }
    }
    return assetsBySide;
}

/** Check whether a single side has been eliminated under `winCondition` (or by surrender). */
export function isSideEliminated(faction, assets = null, {
    winCondition = DEFAULT_WIN_CONDITION,
    match = null
} = {}) {
    if (hasFactionSurrendered(match, faction)) {
        return { eliminated: true, reason: "surrender" };
    }
    const mode = normalizeWinCondition(winCondition);
    const vitalBuildings = assets?.vitalBuildings || 0;
    const hqs = assets?.hqs || 0;
    const mcvs = assets?.mcvs || 0;
    const units = assets?.units || 0;

    if (mode === WIN_CONDITION_IDS.DESTROY_HQ) {
        return { eliminated: hqs + mcvs === 0, reason: WIN_CONDITION_IDS.DESTROY_HQ };
    }
    if (mode === WIN_CONDITION_IDS.DESTROY_ALL) {
        return { eliminated: vitalBuildings + units === 0, reason: WIN_CONDITION_IDS.DESTROY_ALL };
    }
    return { eliminated: vitalBuildings + mcvs === 0, reason: WIN_CONDITION_IDS.DESTROY_BUILDINGS };
}

/**
 * Mark `faction` as surrendered in `match` and destroy all of its living entities in `world`.
 * Leaves buildings active until `BuildingDamageSystem` handles their explosion/rubble when present.
 */
export function surrenderSide(faction, { match = null, world = null } = {}) {
    if (!faction || faction === NEUTRAL_FACTION) {
        return { ok: false, reason: "invalid_faction", destroyedIds: [] };
    }
    if (match && !markFactionSurrendered(match, faction)) {
        return { ok: false, reason: "already_surrendered", destroyedIds: [] };
    }

    const destroyedIds = [];
    if (world?.entities) {
        const hasBuildingDamageSystem = Array.isArray(world.systems)
            && world.systems.some((sys) => sys?.constructor?.name === "BuildingDamageSystem");
        const targets = Array.from(world.entities)
            .filter((entity) => isEntityAlive(entity) && sideOf(entity) === faction)
            .sort((a, b) => a.id - b.id);

        for (const entity of targets) {
            const hp = entity.getComponent(HealthComponent);
            if (hp) {
                hp.currentHealth = 0;
                hp.isDead = true;
            }
            if (!entity.hasComponent(BuildingComponent) || !hasBuildingDamageSystem) {
                entity.active = false;
            }
            destroyedIds.push(entity.id);
        }
    }

    return { ok: true, faction, destroyedIds };
}

function buildParticipants(players, knownSides, assetsBySide, match) {
    const bySide = new Map();
    if (Array.isArray(players) && players.length > 0) {
        for (const p of players) {
            if (!p || p.type === "open" || !p.faction || p.faction === NEUTRAL_FACTION) continue;
            const side = p.id ? String(p.id) : p.faction;
            const teamKey = p.team && p.team !== "none" ? `team:${p.team}` : `ffa:${side}`;
            const existing = bySide.get(side);
            if (existing) {
                existing.isHuman = existing.isHuman || Boolean(p.isHuman);
            } else {
                bySide.set(side, {
                    side,
                    faction: p.faction,
                    teamKey,
                    isHuman: Boolean(p.isHuman)
                });
            }
        }
    } else {
        const sides = new Set();
        if (knownSides) {
            for (const f of knownSides) sides.add(f);
        }
        for (const f of assetsBySide.keys()) sides.add(f);
        if (match?.surrendered) {
            for (const [f, did] of Object.entries(match.surrendered)) {
                if (did) sides.add(f);
            }
        }
        for (const side of sides) {
            if (!side || side === NEUTRAL_FACTION) continue;
            bySide.set(side, {
                side,
                faction: side,
                teamKey: `ffa:${side}`,
                isHuman: false
            });
        }
    }
    return [...bySide.values()];
}

/**
 * Evaluate whether the match has ended under `winCondition` (or surrender).
 * Mutates `knownSides` (if supplied as a Set) to record any side that has entered the match.
 */
export function evaluateMatchOutcome({
    world,
    match = null,
    winCondition = DEFAULT_WIN_CONDITION,
    players = null,
    playerId = null,
    playerFaction = null,
    knownSides = null,
    singlePlayer = true,
    buildingDefs = null,
    unitDefs = null
} = {}) {
    const mode = normalizeWinCondition(winCondition);
    const assetsBySide = collectSideAssets(world, { buildingDefs, unitDefs });

    if (knownSides instanceof Set) {
        for (const [side, assets] of assetsBySide.entries()) {
            if (assets.vitalBuildings + assets.units + assets.hqs + assets.mcvs > 0) {
                knownSides.add(side);
            }
        }
        if (match?.surrendered) {
            for (const [side, did] of Object.entries(match.surrendered)) {
                if (did) knownSides.add(side);
            }
        }
    }

    const participants = buildParticipants(players, knownSides, assetsBySide, match);
    const entered = participants.filter((p) => (
        knownSides instanceof Set
            ? knownSides.has(p.side)
            : (assetsBySide.has(p.side) || hasFactionSurrendered(match, p.side))
    ));

    const statusBySide = new Map();
    const defeatedSides = [];
    const surviving = [];
    for (const p of entered) {
        const status = isSideEliminated(p.side, assetsBySide.get(p.side), { winCondition: mode, match });
        statusBySide.set(p.side, status);
        if (status.eliminated) defeatedSides.push(p.side);
        else surviving.push(p);
    }

    const localSide = playerId
        || (playerFaction && participants.find((p) => p.side === playerFaction)?.side)
        || (playerFaction && participants.filter((p) => p.faction === playerFaction).length === 1
            ? participants.find((p) => p.faction === playerFaction).side
            : null);

    // Immediate defeat in single-player when the local player surrenders.
    if (singlePlayer && localSide && hasFactionSurrendered(match, localSide)) {
        const opponents = surviving.filter((p) => p.side !== localSide);
        const winningTeam = opponents[0]?.teamKey ?? null;
        const winningSides = winningTeam
            ? opponents.filter((p) => p.teamKey === winningTeam).map((p) => p.side)
            : [];
        return {
            over: true,
            outcome: "lost",
            winner: winningSides[0] ?? null,
            winningSides,
            winningTeam,
            defeatedSides,
            reason: "surrender",
            winCondition: mode
        };
    }

    const enteredTeams = new Set(entered.map((p) => p.teamKey));
    if (enteredTeams.size < 2) {
        return {
            over: false,
            outcome: null,
            winner: null,
            winningSides: [],
            winningTeam: null,
            defeatedSides,
            reason: null,
            winCondition: mode
        };
    }

    const survivingTeams = new Set(surviving.map((p) => p.teamKey));
    if (survivingTeams.size > 1) {
        return {
            over: false,
            outcome: null,
            winner: null,
            winningSides: [],
            winningTeam: null,
            defeatedSides,
            reason: null,
            winCondition: mode
        };
    }

    if (survivingTeams.size === 0) {
        return {
            over: true,
            outcome: "draw",
            winner: null,
            winningSides: [],
            winningTeam: null,
            defeatedSides,
            reason: "mutual-destruction",
            winCondition: mode
        };
    }

    const winningTeam = [...survivingTeams][0];
    const winningSides = surviving.map((p) => p.side);
    const winner = winningSides[0];
    const defeatedEntries = entered.filter((p) => p.teamKey !== winningTeam);
    const reason = (
        defeatedEntries.length > 0
        && defeatedEntries.every((p) => statusBySide.get(p.side)?.reason === "surrender")
    ) ? "surrender" : mode;

    let outcome = "victory";
    if (localSide) {
        const localEntry = participants.find((p) => p.side === localSide);
        const localWon = !hasFactionSurrendered(match, localSide)
            && (winningSides.includes(localSide) || Boolean(localEntry && localEntry.teamKey === winningTeam));
        outcome = localWon ? "won" : "lost";
    }

    return {
        over: true,
        outcome,
        winner,
        winningSides,
        winningTeam,
        defeatedSides,
        reason,
        winCondition: mode
    };
}
