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
import { CIVILIAN_SIDE_ID } from "./civilianSide.js";

const isNonCombatSide = (side) => !side || side === NEUTRAL_FACTION || side === CIVILIAN_SIDE_ID || side === "civilian";
import {
    AIComponent,
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    UnitComponent,
    VelocityComponent
} from "../ecs/Component.js";
import { AIR_STATES, AircraftComponent } from "../ecs/air/AirUnits.js";
import { sideOf, teamKeyForSide } from "../ecs/combat/targeting.js";
import { isConstructionYardEntity, isMcvEntity } from "../ecs/deploy/McvDeploySystem.js";
import { LinePostComponent } from "../ecs/economy/NetworkLines.js";
import { TrainCarComponent, TrainComponent } from "../ecs/economy/TransportSystem.js";
import { MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import { MetalTruckComponent } from "../ecs/economy/MetalTruckSystem.js";
import { FoodHarvesterComponent } from "../ecs/economy/FoodHarvesterSystem.js";
import { HarvesterComponent } from "../ecs/ResourceComponents.js";
import { SET_END_REASON, finalOrderOf } from "./setEnd.js";
import { winWaysOrder } from "./winWays.js";
import { hasFactionSurrendered, markFactionSurrendered } from "./matchState.js";
import { resolvePlayer } from "./players.js";

export const NEUTRAL_ENTITY_COLOR = 0x8d959e;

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
    "sea-pipe",
    "minefield",
    "fuel-drum-trap",
    "wire-fence",
    "rubble-barricade",
    "dragons-teeth"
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
    if (!b || isNonCombatSide(b.faction)) return false;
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
    if (!u || isNonCombatSide(u.faction)) return false;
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
        if (b && !isNonCombatSide(b.faction)) {
            const side = sideOf(entity);
            if (isNonCombatSide(side)) continue;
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
        if (u && !isNonCombatSide(u.faction)) {
            const side = sideOf(entity);
            if (isNonCombatSide(side)) continue;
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

/** Format a 1-based place rank (`1` -> `"1st"`, `2` -> `"2nd"`, `3` -> `"3rd"`, `4` -> `"4th"`). */
export function ordinalPlace(place) {
    const n = Math.max(1, Math.trunc(Number(place) || 1));
    const mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
    const mod10 = n % 10;
    if (mod10 === 1) return `${n}st`;
    if (mod10 === 2) return `${n}nd`;
    if (mod10 === 3) return `${n}rd`;
    return `${n}th`;
}

/** Human-readable label for a side id (uses player label when available). */
export function labelOfSide(match, side, factions = null) {
    if (!side) return "unknown";
    const player = match?.players ? resolvePlayer(match, side) : null;
    const factionId = player?.faction || side;
    const factionName = factions?.get?.(factionId)?.name || factions?.[factionId]?.name || null;
    if (player?.name) return player.name;
    if (player?.id && /^player(\d+)$/i.test(player.id)) {
        const num = player.id.replace(/^player/i, "");
        return factionName ? `Player ${num} (${factionName})` : `Player ${num}`;
    }
    return factionName || String(side);
}

/** True iff `side` has already been recorded as eliminated or surrendered in `match`. */
export function isSideOut(match, side) {
    if (!match || !side) return false;
    return Boolean(match.eliminations?.[side] || hasFactionSurrendered(match, side));
}

/** Return sorted list of non-eliminated allied side IDs for `side` (excluding `side` itself). */
export function getLivingAllies(match, world, side, { buildingDefs = null, unitDefs = null } = {}) {
    if (!side || !match) return [];
    const players = Array.isArray(match.players) ? match.players : [];
    const selfPlayer = players.find((p) => p && (p.id === side || (!p.id && p.faction === side)));
    if (!selfPlayer || !selfPlayer.team || selfPlayer.team === "none") return [];
    const assetsBySide = world?.entities ? collectSideAssets(world, { buildingDefs, unitDefs }) : null;
    const allies = [];
    for (const p of players) {
        if (!p || p.type === "open" || !p.faction || p.faction === NEUTRAL_FACTION) continue;
        const other = p.id ? String(p.id) : p.faction;
        if (other === side) continue;
        const sameTeam = p.team && p.team !== "none" && String(p.team) === String(selfPlayer.team);
        if (!sameTeam && !(world && teamKeyForSide(side, world) === teamKeyForSide(other, world))) continue;
        if (isSideOut(match, other)) continue;
        if (assetsBySide) {
            const assets = assetsBySide.get(other);
            if (!assets || (assets.vitalBuildings + assets.units + assets.hqs + assets.mcvs === 0)) continue;
        }
        allies.push(other);
    }
    return allies.sort();
}

/** All 1950s engineer unit ids across the three factions plus the generic base id (U12). */
export const ENGINEER_UNIT_TYPES = Object.freeze([
    "engineer",
    "field-engineer",
    "salvage-mechanic",
    "chemical-survey-engineer"
]);

/** True iff `entity` is an alive empty building that an engineer can capture (GM28 Do #4). */
export function isEmptyCapturableBuilding(entity) {
    if (!isEntityAlive(entity)) return false;
    const b = entity.getComponent(BuildingComponent);
    if (!b || !b.empty || b.isWall) return false;
    if (entity.hasComponent(LinePostComponent) || entity.hasComponent(MobileMineComponent)) return false;
    if (NON_VITAL_SET.has(b.buildingType)) return false;
    return true;
}

/**
 * True iff `entity` is an alive building an engineer can capture (U12 / Q47, GM28 Do #4):
 * - Empty buildings (GM28) are always capturable.
 * - Neutral buildings are capturable only when explicitly flagged `capturable: true`.
 * - Live faction buildings are capturable by enemies (never same side or same team).
 */
export function isCapturableBuilding(entity, captor = null) {
    if (!isEntityAlive(entity)) return false;
    const b = entity.getComponent(BuildingComponent);
    if (!b || b.isWall || b.constructing || b.selling) return false;
    if (entity.hasComponent(LinePostComponent) || entity.hasComponent(MobileMineComponent)) return false;
    if (NON_VITAL_SET.has(b.buildingType)) return false;
    if (b.empty) return true;
    if (!b.faction || b.faction === NEUTRAL_FACTION) {
        return Boolean(b.capturable);
    }
    if (!captor) return true;
    const captorUnit = typeof captor.getComponent === "function" ? captor.getComponent(UnitComponent) : null;
    const captorBuilding = typeof captor.getComponent === "function" ? captor.getComponent(BuildingComponent) : null;
    const captorSide = captorUnit
        ? (captorUnit.playerId || captorUnit.faction || null)
        : captorBuilding
            ? (captorBuilding.playerId || captorBuilding.faction || null)
            : (captor.playerId || captor.faction || null);
    const captorTeam = captorUnit
        ? (captorUnit.team ?? null)
        : captorBuilding
            ? (captorBuilding.team ?? null)
            : (captor.team ?? null);
    const targetSide = b.playerId || b.faction || null;
    const targetTeam = b.team ?? null;
    if (captorSide && targetSide && captorSide === targetSide) return false;
    if (captorTeam !== null && targetTeam !== null && captorTeam === targetTeam) return false;
    return true;
}

/** True iff `entity` is an alive engineer unit. */
export function isEngineerEntity(entity, unitDefs = null) {
    if (!isEntityAlive(entity)) return false;
    const u = entity.getComponent(UnitComponent);
    if (!u || !u.faction || u.faction === NEUTRAL_FACTION || u.commanderless) return false;
    if (u.isEngineer) return true;
    if (ENGINEER_UNIT_TYPES.includes(u.unitType)) return true;
    const def = lookupDef(unitDefs, u.unitType);
    if (Array.isArray(def?.capabilities) && def.capabilities.includes("engineer")) return true;
    return false;
}

function buildEliminationMessages(side, place, totalSides, reason, defeatedBy, match, factions = null) {
    const placeText = `${ordinalPlace(place)} of ${totalSides}`;
    const sideLabel = labelOfSide(match, side, factions);
    const killerLabel = defeatedBy ? labelOfSide(match, defeatedBy, factions) : null;
    let wayText;
    if (reason === "surrender") {
        wayText = killerLabel ? `surrendered under attack from ${killerLabel}` : "surrendered";
    } else if (reason === WIN_CONDITION_IDS.DESTROY_HQ) {
        wayText = killerLabel ? `headquarters destroyed by ${killerLabel}` : "headquarters destroyed";
    } else if (reason === WIN_CONDITION_IDS.DESTROY_ALL) {
        wayText = killerLabel ? `all forces wiped out by ${killerLabel}` : "all forces wiped out";
    } else {
        wayText = killerLabel ? `all buildings lost to ${killerLabel}` : "all buildings lost";
    }
    return {
        wayText,
        selfMessage: `You finished ${placeText} — ${wayText}.`,
        publicMessage: `${sideLabel} is out (${placeText}) — ${wayText}.`
    };
}

/**
 * Retire all surviving assets left behind by a beaten side (GM28 Do #4 & #5):
 * - Surviving field units without a commander stop in place (WL11 hook: `commanderless = true`).
 * - Buildings stand empty (`empty = true`) and unpowered, ready for engineer capture.
 * - Unpacked mines, network line posts, and trains go to nobody (`NEUTRAL_FACTION`, not capturable).
 *
 * Idempotent: calling twice on an already-retired side does nothing.
 */
export function retireBeatenSide(side, { match = null, world = null, buildingDefs = null, onVisualChange = null } = {}) {
    if (!side || side === NEUTRAL_FACTION) {
        return { ok: false, reason: "invalid_faction", retiredIds: [], destroyedIds: [] };
    }

    if (match?.construction && side in match.construction) {
        const q = match.construction[side];
        if (q && typeof q === "object") {
            if (Array.isArray(q.buildings)) q.buildings = [];
            if (Array.isArray(q.units)) q.units = [];
            if (Array.isArray(q.queue)) q.queue = [];
            if (Array.isArray(q.sites)) q.sites = [];
        }
    }

    const retiredIds = [];
    if (world?.entities) {
        const targets = Array.from(world.entities)
            .filter((entity) => isEntityAlive(entity) && sideOf(entity) === side)
            .sort((a, b) => a.id - b.id);

        for (const entity of targets) {
            const building = entity.getComponent(BuildingComponent);
            const unit = entity.getComponent(UnitComponent);
            const mine = entity.getComponent(MobileMineComponent);
            const isLineOrTrain = entity.hasComponent(LinePostComponent) || entity.hasComponent(TrainComponent) || entity.hasComponent(TrainCarComponent);
            const isUnpackedMine = Boolean(mine?.unpacked);
            const prevFaction = building?.formerFaction || unit?.formerFaction || building?.faction || unit?.faction || side;

            if (isLineOrTrain || isUnpackedMine) {
                if (building) {
                    building.formerSide = side;
                    building.formerFaction = prevFaction;
                    building.playerId = NEUTRAL_FACTION;
                    building.faction = NEUTRAL_FACTION;
                    building.team = null;
                    building.colorIndex = null;
                    building.empty = false;
                    building.powered = false;
                    building.repairing = false;
                    building.selling = false;
                }
                if (unit) {
                    unit.formerSide = side;
                    unit.formerFaction = prevFaction;
                    unit.playerId = NEUTRAL_FACTION;
                    unit.faction = NEUTRAL_FACTION;
                    unit.team = null;
                    unit.colorIndex = null;
                    unit.commanderless = true;
                    unit.canMove = false;
                    unit.canAttack = false;
                }
                if (isUnpackedMine && mine) {
                    mine.state = "idle";
                }
                const cmd = entity.getComponent(CommandComponent);
                if (cmd) cmd.clearCommands();
                const move = entity.getComponent(MovementComponent);
                if (move) {
                    move.stop();
                    move.pace = 0;
                }
                const vel = entity.getComponent(VelocityComponent);
                if (vel) {
                    vel.vx = 0;
                    vel.vy = 0;
                }
                const combat = entity.getComponent(CombatComponent);
                if (combat) combat.target = null;
                if (typeof world.refreshEntity === "function") world.refreshEntity(entity);
                if (typeof onVisualChange === "function") onVisualChange(entity);
                retiredIds.push(entity.id);
                continue;
            }

            if (building) {
                const def = lookupDef(buildingDefs, building.buildingType);
                const isWall = Boolean(building.isWall || def?.isWall || NON_VITAL_SET.has(building.buildingType));
                building.formerSide = side;
                building.formerFaction = prevFaction;
                building.playerId = NEUTRAL_FACTION;
                building.faction = NEUTRAL_FACTION;
                building.team = null;
                building.colorIndex = null;
                building.empty = !isWall;
                building.powered = false;
                building.repairing = false;
                building.selling = false;
                building.constructing = false;
                building.constructionProgress = 1;
                const cmd = entity.getComponent(CommandComponent);
                if (cmd) cmd.clearCommands();
                const combat = entity.getComponent(CombatComponent);
                if (combat) combat.target = null;
                const ai = entity.getComponent(AIComponent);
                if (ai) ai.target = null;
                if (typeof world.refreshEntity === "function") world.refreshEntity(entity);
                if (typeof onVisualChange === "function") onVisualChange(entity);
                retiredIds.push(entity.id);
                continue;
            }

            if (unit) {
                unit.formerSide = side;
                unit.formerFaction = prevFaction;
                unit.playerId = NEUTRAL_FACTION;
                unit.faction = NEUTRAL_FACTION;
                unit.team = null;
                unit.colorIndex = null;
                unit.commanderless = true;
                unit.canMove = false;
                unit.canAttack = false;
                const cmd = entity.getComponent(CommandComponent);
                if (cmd) cmd.clearCommands();
                const move = entity.getComponent(MovementComponent);
                if (move) {
                    move.stop();
                    move.pace = 0;
                }
                const vel = entity.getComponent(VelocityComponent);
                if (vel) {
                    vel.vx = 0;
                    vel.vy = 0;
                }
                const combat = entity.getComponent(CombatComponent);
                if (combat) combat.target = null;
                const ai = entity.getComponent(AIComponent);
                if (ai) ai.target = null;
                const harvester = entity.getComponent(HarvesterComponent);
                if (harvester) {
                    if (harvester.targetResourceNode?.release) harvester.targetResourceNode.release();
                    harvester.targetResourceNode = null;
                    harvester.state = "idle";
                }
                const truck = entity.getComponent(MetalTruckComponent);
                if (truck) {
                    truck.targetExtractorId = null;
                    truck.driveOrder = null;
                    truck.state = "idle";
                }
                const food = entity.getComponent(FoodHarvesterComponent);
                if (food) {
                    food.targetFarmId = null;
                    food.targetAnimalId = null;
                    food.driveOrder = null;
                    food.state = "idle";
                }
                if (typeof world.refreshEntity === "function") world.refreshEntity(entity);
                if (typeof onVisualChange === "function") onVisualChange(entity);
                retiredIds.push(entity.id);
            }
        }
    }

    return { ok: true, faction: side, retiredIds, destroyedIds: retiredIds };
}

/**
 * Mark `faction` as surrendered in `match` and retire all of its living entities in `world`
 * according to GM28 Do #4 & #5 (units stop, buildings stand empty, mines & lines go to nobody).
 */
export function surrenderSide(faction, { match = null, world = null, buildingDefs = null, onVisualChange = null } = {}) {
    if (!faction || faction === NEUTRAL_FACTION) {
        return { ok: false, reason: "invalid_faction", destroyedIds: [], retiredIds: [] };
    }
    if (match && !markFactionSurrendered(match, faction)) {
        return { ok: false, reason: "already_surrendered", destroyedIds: [], retiredIds: [] };
    }

    const retired = retireBeatenSide(faction, { match, world, buildingDefs, onVisualChange });
    return { ok: true, faction, destroyedIds: retired.retiredIds, retiredIds: retired.retiredIds };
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

function findLastAttacker(side, { match, world, surviving }) {
    const recorded = match?.lastAttackerBySide?.[side];
    if (recorded && recorded !== side && recorded !== NEUTRAL_FACTION) {
        return recorded;
    }
    if (world?.entities) {
        let bestId = -1;
        let killer = null;
        for (const entity of world.entities) {
            const b = entity.getComponent(BuildingComponent);
            const u = entity.getComponent(UnitComponent);
            const ownerSide = b?.formerSide || u?.formerSide || b?.playerId || u?.playerId || b?.faction || u?.faction;
            if (ownerSide !== side) continue;
            const hp = entity.getComponent(HealthComponent);
            if (hp?.isDead && hp.killedBy && hp.killedBy !== side && hp.killedBy !== NEUTRAL_FACTION) {
                if (entity.id > bestId) {
                    bestId = entity.id;
                    killer = hp.killedBy;
                }
            }
        }
        if (killer) return killer;
    }
    if (!hasFactionSurrendered(match, side) && Array.isArray(surviving) && surviving.length === 1) {
        return surviving[0].side;
    }
    return null;
}

function buildStandings(entered, eliminations, winningSides, places = null) {
    const totalSides = entered.length;
    const winnerSet = new Set(winningSides || []);
    return entered.map((p) => {
        const record = eliminations?.[p.side];
        if (record) {
            return {
                side: p.side,
                faction: p.faction,
                place: record.place,
                totalSides: record.totalSides ?? totalSides,
                reason: record.reason,
                defeatedBy: record.defeatedBy ?? null,
                eliminated: true
            };
        }
        return {
            side: p.side,
            faction: p.faction,
            place: places?.get(p.side) ?? (winnerSet.has(p.side) ? 1 : null),
            totalSides,
            reason: winnerSet.has(p.side) ? "winner" : null,
            defeatedBy: null,
            eliminated: false
        };
    }).sort((a, b) => ((a.place ?? 99) - (b.place ?? 99)) || a.side.localeCompare(b.side));
}

/** A win without a last battle: most points when the clock stops (GM35), the towns or the cure (GM47). */
function decidedWin(match) {
    if (match?.setEnd?.winners) return { winners: match.setEnd.winners, reason: SET_END_REASON, order: finalOrderOf(match.setEnd) };
    if (match?.winWays?.winners) {
        return { winners: match.winWays.winners, reason: match.winWays.reason, order: winWaysOrder(match).map((sides) => ({ sides })) };
    }
    return null;
}

/**
 * Evaluate whether the match has ended under `winCondition` (or surrender).
 * Mutates `knownSides` (if supplied as a Set) to record any side that has entered the match.
 * Records every newly eliminated side's place, reason, attacker, and messages in `match.eliminations`
 * and retires its leftover units, buildings, mines, and lines (GM28).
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
    unitDefs = null,
    factions = null,
    onVisualChange = null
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
        if (match?.eliminations) {
            for (const side of Object.keys(match.eliminations)) {
                knownSides.add(side);
            }
        }
    }

    const participants = buildParticipants(players, knownSides, assetsBySide, match);
    const entered = participants.filter((p) => (
        knownSides instanceof Set
            ? knownSides.has(p.side)
            : (assetsBySide.has(p.side) || hasFactionSurrendered(match, p.side) || Boolean(match?.eliminations?.[p.side]))
    ));

    if (match && !match.eliminations) match.eliminations = {};
    const eliminations = match?.eliminations || {};

    const statusBySide = new Map();
    const defeatedSides = [];
    const surviving = [];
    for (const p of entered) {
        const alreadyRecorded = Boolean(eliminations[p.side]);
        const status = alreadyRecorded
            ? { eliminated: true, reason: eliminations[p.side].reason }
            : isSideEliminated(p.side, assetsBySide.get(p.side), { winCondition: mode, match });
        statusBySide.set(p.side, status);
        if (status.eliminated) defeatedSides.push(p.side);
        else surviving.push(p);
    }

    const localSide = playerId
        || (playerFaction && participants.find((p) => p.side === playerFaction)?.side)
        || (playerFaction && participants.filter((p) => p.faction === playerFaction).length === 1
            ? participants.find((p) => p.faction === playerFaction).side
            : null);

    const enteredTeams = new Set(entered.map((p) => p.teamKey));
    if (enteredTeams.size < 2) {
        return {
            over: false,
            outcome: null,
            winner: null,
            winningSides: [],
            winningTeam: null,
            defeatedSides,
            newEliminations: [],
            eliminations,
            standings: buildStandings(entered, eliminations, []),
            reason: null,
            winCondition: mode
        };
    }

    // Record newly eliminated sides and retire their leftovers (GM28 Do #1, #4, #5).
    const enteredIdSet = new Set(entered.map((p) => p.side));
    const newlyEliminated = defeatedSides.filter((side) => !eliminations[side]);
    const newEliminations = [];
    if (newlyEliminated.length > 0) {
        const totalSides = entered.length;
        const alreadyOut = Object.keys(eliminations).filter((s) => enteredIdSet.has(s)).length;
        const place = Math.max(1, totalSides - alreadyOut - newlyEliminated.length + 1);
        for (const side of newlyEliminated) {
            const reason = hasFactionSurrendered(match, side)
                ? "surrender"
                : (statusBySide.get(side)?.reason || mode);
            const defeatedBy = findLastAttacker(side, { match, world, surviving });
            const { wayText, selfMessage, publicMessage } = buildEliminationMessages(
                side, place, totalSides, reason, defeatedBy, match, factions
            );
            retireBeatenSide(side, { match, world, buildingDefs, onVisualChange });
            const entry = {
                side,
                place,
                totalSides,
                reason,
                defeatedBy,
                wayText,
                tick: Math.trunc(world?.tick ?? 0),
                selfMessage,
                publicMessage
            };
            eliminations[side] = entry;
            newEliminations.push(entry);
        }
    }

    const survivingTeams = new Set(surviving.map((p) => p.teamKey));
    const decided = decidedWin(match);
    if (survivingTeams.size > 1 && decided) {
        const places = new Map();
        for (const { sides } of decided.order) {
            const place = places.size + 1;
            for (const side of sides) places.set(side, place);
        }
        const winningSides = [...decided.winners];
        const teams = new Set(surviving.filter((p) => winningSides.includes(p.side)).map((p) => p.teamKey));
        const isWinner = winningSides.includes(localSide)
            || teams.has(participants.find((p) => p.side === localSide)?.teamKey); // a beaten partner wins with its team
        return {
            over: true,
            outcome: !localSide ? "victory" : isWinner && !hasFactionSurrendered(match, localSide) ? "won" : "lost",
            winner: winningSides[0],
            winningSides,
            winningTeam: [...teams][0] ?? null,
            defeatedSides,
            newEliminations,
            eliminations,
            standings: buildStandings(entered, eliminations, winningSides, places),
            reason: decided.reason,
            winCondition: mode
        };
    }
    if (survivingTeams.size > 1) {
        return {
            over: false,
            outcome: null,
            winner: null,
            winningSides: [],
            winningTeam: null,
            defeatedSides,
            newEliminations,
            eliminations,
            standings: buildStandings(entered, eliminations, []),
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
            newEliminations,
            eliminations,
            standings: buildStandings(entered, eliminations, []),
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

    void singlePlayer; // reserved for future netcode parity

    return {
        over: true,
        outcome,
        winner,
        winningSides,
        winningTeam,
        defeatedSides,
        newEliminations,
        eliminations,
        standings: buildStandings(entered, eliminations, winningSides),
        reason,
        winCondition: mode
    };
}
