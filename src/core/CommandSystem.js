/**
 * Deterministic serialisable command system for all player actions (E03).
 *
 * Selection remains purely local UI state. Every simulation-mutating player
 * action (move, attack, stop, guard, patrol, stance, build, cancel build,
 * place building, sell, repair, rally point, harvest, deploy, superweapon)
 * is represented as a plain JSON-serialisable command scheduled for a fixed
 * simulation tick and ordered deterministically by (tick, playerId, seq).
 *
 * Pure module with no DOM, PIXI, or wall-clock dependencies.
 */

import { CARRIER_MODES } from "../ecs/transport/carrierModes.js";
import { ESCORT_PLACES } from "../ecs/orders/escortPlaces.js";
import { PAD_CHOICES, setPadWork } from "../ecs/air/padWorks.js";
import { isHelipad } from "../ecs/building/helipads.js";
import { cleanPlaces, endlessOrderOf, movePlace, patrolOf, placeErrors, stepsOf, takeBackLast } from "../ecs/orders/places.js";
import { orderConvoy } from "../ecs/orders/ConvoySystem.js";
import { orderGroupTask } from "../ecs/orders/GroupTaskSystem.js";
import { cleanGroupTask, groupTaskErrors } from "../ecs/orders/groupTasks/taskList.js";
import { cleanPlan, orderPlan, planErrors } from "../ai/rivals/rivalPlan.js";
import { orderScouting } from "../ecs/orders/ScoutSystem.js";
import { LINE_MODES } from "../game/lineOrders.js";
import { setUpgradeEnabled } from "../game/upgrades.js";
import {
    AIComponent,
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../ecs/Component.js";
import { FuelComponent } from "../ecs/supply/fuel.js";
import { OUT_OF_FUEL_RANGE } from "../ecs/air/AircraftFuel.js";
import { setCrystalBatteryMode } from "../ecs/supply/crystalBattery.js";
import { EmotionComponent } from "../ecs/emotion/EmotionComponent.js";
import { buildSavedUnitOrder, isUnitPanicking } from "../ecs/emotion/panic.js";
import { lookupBuildingDef, runningPowerOf } from "../ecs/economy/PowerGrid.js";
import { getFactionTradeRatio } from "../ecs/economy/trade.js";
import { COMMODITY_IDS } from "../data/gameData.js";
import { atBase, basesOf, STORED_IDS } from "../game/baseStocks.js";
import { VALID_BASE_LIGHT_MODES, setBaseLightMode, setTownLightMode, stepBaseLights } from "../game/baseLights.js";
import {
    addCredits,
    addFactionResource,
    burnFactionDiesel,
    getFactionResources,
    tradeFactionResources
} from "../game/matchState.js";
import {
    getLivingAllies,
    isCapturableBuilding,
    isEngineerEntity,
    isSideOut,
    surrenderSide
} from "../game/winConditions.js";
import { resolveSideId } from "../game/players.js";
import { CIVILIAN_SIDE_ID, applyCivilianOrder } from "../game/civilianSide.js";
import { getOwnerTechState, startOrQueuePlan } from "../game/townTechTree.js";
import { orderTownRun } from "../ecs/supply/TownRunSystem.js";
import { applyTownRequestCommand } from "../game/townRequests.js";
import { applyTeamCommand, shapeOfMove, teamPayload, teamPayloadErrors } from "../ecs/teams/teams.js";
import { canLand } from "../ecs/air/fieldLanding.js";
import { areSidesEnemies, sideOf } from "../ecs/combat/targeting.js";
import { buildPatrolLegs, computeScatterTargets } from "../ecs/orders/unitCommands.js";
import { DEFAULT_TILE_SIZE } from "../map/TileMap.js";
import {
    STANCES,
    STANCE_LIST,
    canAutoTargetInStance,
    canChaseInStance,
    endHold,
    guardPost,
    normalizeStance,
    setStance
} from "../ecs/combat/stances.js";
import { clearOutOfReachReaction } from "../ecs/combat/outOfReachReaction.js";
import { clearInfantryProne } from "../ecs/combat/InfantrySuppressionSystem.js";
import {
    SHELL_MODES,
    isShellModeUnlocked,
    remanCostOf
} from "../ecs/combat/indirectDefences.js";
import { setSoldierAmmoMode, supportsSoldierAmmoModes } from "../ecs/combat/soldierTactics.js";
import { isMineClearerUnit, isMineEntity, isMineLayerSaboteur } from "../ecs/combat/MineSystem.js";
import { resolveNavalMoveGoal } from "../pathfinding/navalRouting.js";
import { SinkingShipComponent } from "../ecs/combat/navalCombat.js";
import { pickSinkingStyle, sinkDurationForShip } from "../ecs/combat/shipWrecks.js";
import {
    clearWorkVehiclePark,
    setKindAutoWork,
    setWorkVehicleParked
} from "../ecs/economy/workVehicleRules.js";
import { HarvesterComponent, ResourceNodeComponent } from "../ecs/ResourceComponents.js";
import { MetalTruckComponent } from "../ecs/economy/MetalTruckSystem.js";
import { MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import {
    DEFAULT_LOAD_RADIUS_TILES,
    DEFAULT_UNLOAD_RADIUS_TILES,
    TransportComponent,
    boardPassenger,
    canCarryUnit,
    unloadPassengers
} from "../ecs/transport/UnitTransportSystem.js";
import {
    UNDER_FIRE_POLICIES,
    WAVE_MODES,
    clampBombardSeconds,
    createWaveLandingOperation,
    cancelWaveLandingOperation
} from "../ecs/transport/WaveLandingSystem.js";

/** All simulation command types. Selection is local and intentionally excluded. */
export const COMMAND_TYPES = Object.freeze({
    MOVE: "move",
    ATTACK: "attack",
    STOP: "stop",
    GUARD: "guard",
    SUPPLY_TOWN: "supply_town", // goods trucks that keep a town fed (GM47, ecs/supply/TownRunSystem.js)
    LAY_SMOKE: "lay_smoke", // a Smoke Truck lays its wall of smoke (AB04)
    CARRIER_MODE: "carrier_mode", // whether a troop carrier lets its soldiers out by itself (U48)
    PAD_WORK: "set_pad_work", // what the helicopters of a helipad do by themselves (U38)
    ESCORT: "escort", // where guards drive, and whether the unit that they guard slows down for them (U47)
    PATROL: "patrol",
    CONVOY: "convoy", // drive in a column along places (U50, ecs/orders/ConvoySystem.js)
    GROUP_TASK: "group_task", // a general command that a group carries out by itself, for the player or an AI model (LC01, ecs/orders/GroupTaskSystem.js)
    AI_PLAN: "ai_plan", // what a computer player is set on, from an AI model (LL06, ai/rivals/rivalPlan.js)
    SCOUT: "scout", // look at all the ground of an area in pairs (U50, ecs/orders/ScoutSystem.js)
    TEAM: "team", // make, join, leave, split, name, number, shape or fill up (U49, ecs/teams/teams.js)
    SCATTER: "scatter",
    STANCE: "stance",
    BUILD: "build",
    CANCEL_BUILD: "cancel_build",
    PLACE_BUILDING: "place_building",
    BUILD_LINE: "build_line",
    PLACE_WALL_SPAN: "place_wall_span",
    SET_LINE: "set_line",
    UPGRADE_BUILDING: "upgrade_building",
    RESEARCH_TIER: "research_tier",
    CANCEL_RESEARCH: "cancel_research",
    SELL: "sell",
    REPAIR: "repair",
    SET_RALLY: "set_rally",
    HARVEST: "harvest",
    DEPLOY: "deploy",
    SUPERWEAPON: "superweapon",
    REFUEL: "refuel",
    AIR_DROP: "air_drop",
    TRADE_RESOURCES: "trade_resources",
    CONVERT_ENERGY: "convert_energy",
    BURN_COAL: "burn_coal",
    DIG_DEEPER: "dig_deeper",
    SURRENDER: "surrender",
    CAPTURE: "capture",
    LAY_MINE: "lay_mine",
    CLEAR_MINE: "clear_mine",
    POST_DEFEAT_CHOICE: "post_defeat_choice",
    SET_MAP_MARK: "set_map_mark",
    HAND_OVER_STORES: "hand_over_stores",
    LOAD_TRANSPORT: "load_transport",
    UNLOAD_TRANSPORT: "unload_transport",
    LAND: "land",
    TAKE_BACK: "take_back", // the last order in line that has not started (U84)
    MOVE_PLACE: "move_place", // one place of a way, dragged (U84)
    WAVE_LANDING: "wave_landing",
    SEA_ROUTE: "sea_route",
    CIVILIAN_ORDER: "civilian_order",
    TOWN_RESEARCH: "town_research",
    TOWN_REQUEST_ACTION: "town_request_action",
    CONVERT_VEHICLE: "convert_vehicle",
    SET_AUTO_WORK: "set_auto_work",
    DEFENCE_ORDER: "defence_order",
    SET_BASE_LIGHTS: "set_base_lights",
    SET_CRYSTAL_BATTERY: "set_crystal_battery",
    SCUTTLE_SHIP: "scuttle_ship",
    SET_UPGRADE_ENABLED: "set_upgrade_enabled"
});

export const VALID_POST_DEFEAT_ROLES = Object.freeze(["watching", "helping", "left"]);
export const MAP_MARK_DURATION_MS = 20000;
export const MAX_MAP_MARKS = 8;

/** Clean energy is never converted: only running clean power plants make it (PowerSystem). */
const VALID_ENERGY_MODES = Object.freeze(["dirty"]);

const VALID_TYPE_SET = new Set(Object.values(COMMAND_TYPES));
export const VALID_STANCES = STANCE_LIST;
/** Orders after which a unit no longer holds its position. */
/** What a unit does after one of these is the player's choice: a carrier no longer calls its soldiers back (U48). */
const NEW_ORDERS = new Set([COMMAND_TYPES.MOVE, COMMAND_TYPES.ATTACK, COMMAND_TYPES.STOP, COMMAND_TYPES.GUARD, COMMAND_TYPES.PATROL, COMMAND_TYPES.CONVOY, COMMAND_TYPES.SCOUT, COMMAND_TYPES.SCATTER, COMMAND_TYPES.LOAD_TRANSPORT, COMMAND_TYPES.UNLOAD_TRANSPORT, COMMAND_TYPES.LAND]);
/** Orders with which the player takes units back from a group that acts by itself (LC01). */
export const ENDS_GROUP_TASK = new Set([...NEW_ORDERS, COMMAND_TYPES.HARVEST, COMMAND_TYPES.CAPTURE, COMMAND_TYPES.LAY_MINE, COMMAND_TYPES.CLEAR_MINE, COMMAND_TYPES.DEPLOY, COMMAND_TYPES.REFUEL]);
/** Nothing can wait behind an order that never ends by itself (U84). */
export const BEHIND_ENDLESS = "behind_endless";
/** Orders that can wait behind others (see ecs/orders/OrderQueueSystem.js). */
const LINED_UP = new Set([
    COMMAND_TYPES.MOVE, COMMAND_TYPES.ATTACK, COMMAND_TYPES.GUARD, COMMAND_TYPES.PATROL, COMMAND_TYPES.HARVEST, COMMAND_TYPES.CAPTURE,
    COMMAND_TYPES.LAY_MINE, COMMAND_TYPES.CLEAR_MINE, COMMAND_TYPES.LOAD_TRANSPORT, COMMAND_TYPES.UNLOAD_TRANSPORT, COMMAND_TYPES.LAND
]);
/** Orders that take several places at once (see ecs/orders/places.js). */
const PLACE_ORDERS = new Set([COMMAND_TYPES.ATTACK, COMMAND_TYPES.GUARD, COMMAND_TYPES.PATROL, COMMAND_TYPES.CONVOY]);
const ENDS_HOLD = new Set([COMMAND_TYPES.MOVE, COMMAND_TYPES.ATTACK, COMMAND_TYPES.STOP, COMMAND_TYPES.GUARD, COMMAND_TYPES.PATROL, COMMAND_TYPES.CONVOY, COMMAND_TYPES.SCOUT, COMMAND_TYPES.SCATTER, COMMAND_TYPES.LOAD_TRANSPORT]);
export const VALID_BUILD_CATEGORIES = Object.freeze(["unit", "building", "upgrade"]);
export const DEFAULT_SELL_REFUND_RATE = 0.5;

function isNonNegInt(value) {
    return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isPosInt(value) {
    return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function isFiniteNum(value) {
    return typeof value === "number" && Number.isFinite(value);
}

function isNonEmptyString(value) {
    return typeof value === "string" && value.length > 0;
}

function normalizeEntityIds(ids) {
    if (!Array.isArray(ids)) return [];
    const unique = new Set();
    for (const id of ids) {
        if (isPosInt(id)) unique.add(id);
    }
    return Array.from(unique).sort((a, b) => a - b);
}

function validateEntityIds(payload, errors) {
    if (!Array.isArray(payload.entityIds) || payload.entityIds.length === 0) {
        errors.push("entityIds must be a non-empty array of positive integers");
        return;
    }
    for (const id of payload.entityIds) {
        if (!isPosInt(id)) {
            errors.push(`Invalid entityId: ${String(id)}`);
            return;
        }
    }
}

function canonicalizeValue(value) {
    if (Array.isArray(value)) {
        return value.map(canonicalizeValue);
    }
    if (value && typeof value === "object") {
        const out = {};
        for (const key of Object.keys(value).sort()) {
            if (value[key] !== undefined) {
                out[key] = canonicalizeValue(value[key]);
            }
        }
        return out;
    }
    return value;
}

function sanitizePayload(type, rawPayload = {}) {
    const p = rawPayload && typeof rawPayload === "object" ? rawPayload : {};

    switch (type) {
    case COMMAND_TYPES.MOVE: {
        const out = {
            entityIds: normalizeEntityIds(p.entityIds),
            x: p.x,
            y: p.y,
            queued: Boolean(p.queued)
        };
        if (isNonEmptyString(p.formation)) out.formation = p.formation;
        if (isFiniteNum(p.endX) && isFiniteNum(p.endY)) {
            out.endX = p.endX;
            out.endY = p.endY;
        }
        if (p.fast === true) out.fast = true;
        return out;
    }
    case COMMAND_TYPES.ATTACK: {
        const out = {
            entityIds: normalizeEntityIds(p.entityIds),
            queued: Boolean(p.queued)
        };
        if (p.targetId !== undefined && p.targetId !== null) out.targetId = p.targetId;
        if (p.x !== undefined) out.x = p.x;
        if (p.y !== undefined) out.y = p.y;
        if (p.hunt) out.hunt = true;
        if (cleanPlaces(p.places)) out.places = cleanPlaces(p.places);
        return out;
    }
    case COMMAND_TYPES.STOP:
    case COMMAND_TYPES.REFUEL:
    case COMMAND_TYPES.SCATTER:
        return { entityIds: normalizeEntityIds(p.entityIds) };
    case COMMAND_TYPES.SET_AUTO_WORK: {
        const out = { enabled: Boolean(p.enabled) };
        if (Array.isArray(p.entityIds) && p.entityIds.length > 0) out.entityIds = normalizeEntityIds(p.entityIds);
        if (isNonEmptyString(p.unitType)) out.unitType = p.unitType;
        if (isNonEmptyString(p.faction)) out.faction = p.faction;
        return out;
    }
    case COMMAND_TYPES.SET_CRYSTAL_BATTERY:
        return {
            entityIds: normalizeEntityIds(p.entityIds),
            enabled: Boolean(p.enabled)
        };
    case COMMAND_TYPES.SCUTTLE_SHIP:
        return {
            entityIds: normalizeEntityIds(p.entityIds),
            confirmed: Boolean(p.confirmed)
        };
    case COMMAND_TYPES.SET_UPGRADE_ENABLED:
        return {
            upgradeId: isNonEmptyString(p.upgradeId) ? p.upgradeId : "",
            enabled: Boolean(p.enabled)
        };
    case COMMAND_TYPES.GUARD: {
        const out = {
            entityIds: normalizeEntityIds(p.entityIds),
            queued: Boolean(p.queued)
        };
        if (p.targetId !== undefined && p.targetId !== null) out.targetId = p.targetId;
        if (p.x !== undefined) out.x = p.x;
        if (p.y !== undefined) out.y = p.y;
        if (cleanPlaces(p.places)) out.places = cleanPlaces(p.places);
        return out;
    }
    case COMMAND_TYPES.PATROL:
        return {
            entityIds: normalizeEntityIds(p.entityIds),
            x: p.x,
            y: p.y,
            queued: Boolean(p.queued),
            ...(cleanPlaces(p.places) ? { places: cleanPlaces(p.places) } : {})
        };
    case COMMAND_TYPES.TAKE_BACK:
        return { entityIds: normalizeEntityIds(p.entityIds) };
    case COMMAND_TYPES.MOVE_PLACE:
        return { entityIds: normalizeEntityIds(p.entityIds), fromEnd: p.fromEnd, dx: p.dx, dy: p.dy };
    case COMMAND_TYPES.GROUP_TASK:
        return { ...cleanGroupTask(p), entityIds: normalizeEntityIds(p.entityIds) };
    case COMMAND_TYPES.AI_PLAN:
        return cleanPlan(p);
    case COMMAND_TYPES.CONVOY:
    case COMMAND_TYPES.SCOUT: {
        const out = { entityIds: normalizeEntityIds(p.entityIds) };
        for (const key of ["x", "y", "endX", "endY", "groupId"]) if (p[key] !== undefined) out[key] = p[key];
        if (type === COMMAND_TYPES.CONVOY) out.queued = Boolean(p.queued);
        if (type === COMMAND_TYPES.CONVOY && cleanPlaces(p.places)) out.places = cleanPlaces(p.places);
        return out;
    }
    case COMMAND_TYPES.TEAM:
        return teamPayload({ ...p, ...(Array.isArray(p.entityIds) ? { entityIds: normalizeEntityIds(p.entityIds) } : {}) });
    case COMMAND_TYPES.SUPPLY_TOWN:
        return { entityIds: normalizeEntityIds(p.entityIds), townId: p.townId };
    case COMMAND_TYPES.LAY_SMOKE:
        return { entityIds: normalizeEntityIds(p.entityIds) };
    case COMMAND_TYPES.CARRIER_MODE:
        return { entityIds: normalizeEntityIds(p.entityIds), mode: p.mode };
    case COMMAND_TYPES.PAD_WORK:
        return { entityIds: normalizeEntityIds(p.entityIds), work: p.work, toId: p.toId ?? null };
    case COMMAND_TYPES.ESCORT:
        return {
            entityIds: normalizeEntityIds(p.entityIds),
            ...(p.place !== undefined ? { place: p.place } : {}),
            ...(p.slows !== undefined ? { slows: p.slows } : {})
        };
    case COMMAND_TYPES.STANCE:
        return {
            entityIds: normalizeEntityIds(p.entityIds),
            stance: normalizeStance(p.stance)
        };
    case COMMAND_TYPES.BUILD: {
        const out = {
            itemId: p.itemId,
            category: p.category
        };
        if (p.count !== undefined) out.count = p.count;
        if (p.buildingId !== undefined && p.buildingId !== null) out.buildingId = p.buildingId;
        if (p.cost !== undefined) out.cost = p.cost;
        return out;
    }
    case COMMAND_TYPES.CANCEL_BUILD: {
        const out = { itemId: p.itemId };
        if (p.buildingId !== undefined && p.buildingId !== null) out.buildingId = p.buildingId;
        if (p.count !== undefined) out.count = p.count;
        return out;
    }
    case COMMAND_TYPES.PLACE_BUILDING: {
        const out = {
            buildingType: p.buildingType,
            x: p.x,
            y: p.y
        };
        if (p.tileX !== undefined) out.tileX = p.tileX;
        if (p.tileY !== undefined) out.tileY = p.tileY;
        if (p.facing !== undefined) out.facing = p.facing;
        if (p.buildingId !== undefined && p.buildingId !== null) out.buildingId = p.buildingId;
        if (p.cost !== undefined) out.cost = p.cost;
        if (Number.isInteger(p.facing)) out.facing = p.facing;
        if (Array.isArray(p.placements) && p.placements.length > 0) {
            out.placements = p.placements.map((item) => ({
                tileX: item.tileX,
                tileY: item.tileY,
                ...(Number.isInteger(item.facing) ? { facing: item.facing } : {})
            }));
        }
        return out;
    }
    case COMMAND_TYPES.PLACE_WALL_SPAN: {
        const out = { buildingType: p.buildingType, tileX: p.tileX, tileY: p.tileY };
        if (Number.isInteger(p.fromX) && Number.isInteger(p.fromY)) Object.assign(out, { fromX: p.fromX, fromY: p.fromY });
        if (p.standalone) out.standalone = true;
        if (p.buildingId !== undefined && p.buildingId !== null) out.buildingId = p.buildingId;
        return out;
    }
    case COMMAND_TYPES.BUILD_LINE:
        return {
            kind: p.kind,
            fromId: p.fromId,
            toId: p.toId,
            via: Array.isArray(p.via) ? p.via : [],
            manual: Boolean(p.manual)
        };
    case COMMAND_TYPES.SET_LINE:
        return {
            kind: p.kind,
            fromId: p.fromId,
            toId: p.toId,
            mode: p.mode,
            stopped: Array.isArray(p.stopped) ? p.stopped : []
        };
    case COMMAND_TYPES.UPGRADE_BUILDING:
    case COMMAND_TYPES.DIG_DEEPER:
    case COMMAND_TYPES.SELL:
        return { entityId: p.entityId };
    case COMMAND_TYPES.RESEARCH_TIER: {
        const out = {};
        if (p.tier !== undefined) out.tier = p.tier;
        if (p.buildingId !== undefined && p.buildingId !== null) out.buildingId = p.buildingId;
        return out;
    }
    case COMMAND_TYPES.CANCEL_RESEARCH: {
        const out = {};
        if (p.buildingId !== undefined && p.buildingId !== null) out.buildingId = p.buildingId;
        return out;
    }
    case COMMAND_TYPES.BURN_COAL:
        return { entityId: p.entityId, enabled: Boolean(p.enabled) };
    case COMMAND_TYPES.REPAIR: {
        const out = { entityId: p.entityId };
        if (p.enabled !== undefined) out.enabled = Boolean(p.enabled);
        return out;
    }
    case COMMAND_TYPES.SET_RALLY:
        return {
            entityIds: normalizeEntityIds(p.entityIds),
            x: p.x,
            y: p.y
        };
    case COMMAND_TYPES.HARVEST: {
        const out = {
            entityIds: normalizeEntityIds(p.entityIds),
            queued: Boolean(p.queued)
        };
        if (p.targetId !== undefined && p.targetId !== null) out.targetId = p.targetId;
        if (p.x !== undefined) out.x = p.x;
        if (p.y !== undefined) out.y = p.y;
        return out;
    }
    case COMMAND_TYPES.DEPLOY: {
        const out = {
            entityIds: normalizeEntityIds(p.entityIds),
            deployed: p.deployed === undefined ? true : Boolean(p.deployed)
        };
        if (p.queued) out.queued = true;
        if (Number.isInteger(p.tx) && Number.isInteger(p.ty)) {
            out.tx = p.tx;
            out.ty = p.ty;
        }
        return out;
    }
    case COMMAND_TYPES.SUPERWEAPON:
        return {
            weaponId: p.weaponId,
            x: p.x,
            y: p.y
        };
    case COMMAND_TYPES.AIR_DROP:
        return { x: p.x, y: p.y };
    case COMMAND_TYPES.TRADE_RESOURCES: {
        const out = {
            giveType: p.giveType,
            receiveType: p.receiveType
        };
        if (p.count !== undefined) out.count = p.count;
        if (p.baseId !== undefined && p.baseId !== null) out.baseId = p.baseId;
        return out;
    }
    case COMMAND_TYPES.CONVERT_ENERGY: {
        const out = { mode: p.mode };
        if (p.baseId !== undefined && p.baseId !== null) out.baseId = p.baseId;
        return out;
    }
    case COMMAND_TYPES.SURRENDER:
        return {};
    case COMMAND_TYPES.CAPTURE:
        return {
            entityIds: normalizeEntityIds(p.entityIds),
            targetId: p.targetId,
            queued: Boolean(p.queued)
        };
    case COMMAND_TYPES.LAY_MINE:
        return {
            entityIds: normalizeEntityIds(p.entityIds),
            x: p.x,
            y: p.y,
            queued: Boolean(p.queued)
        };
    case COMMAND_TYPES.CLEAR_MINE:
        return {
            entityIds: normalizeEntityIds(p.entityIds),
            targetId: p.targetId,
            queued: Boolean(p.queued)
        };
    case COMMAND_TYPES.LOAD_TRANSPORT:
        return {
            entityIds: normalizeEntityIds(p.entityIds),
            targetId: p.targetId,
            queued: Boolean(p.queued)
        };
    case COMMAND_TYPES.LAND:
        return { entityIds: normalizeEntityIds(p.entityIds), x: p.x, y: p.y, queued: Boolean(p.queued) };
    case COMMAND_TYPES.UNLOAD_TRANSPORT: {
        const out = {
            entityIds: normalizeEntityIds(p.entityIds),
            queued: Boolean(p.queued)
        };
        if (p.x !== undefined || p.y !== undefined) {
            out.x = p.x;
            out.y = p.y;
        }
        return out;
    }
    case COMMAND_TYPES.WAVE_LANDING: {
        const mode = Object.values(WAVE_MODES).includes(p.mode) ? p.mode : WAVE_MODES.LAND;
        const out = { mode };
        if (isNonEmptyString(p.operationId)) out.operationId = p.operationId;
        if (mode !== WAVE_MODES.CANCEL) {
            out.unitIds = normalizeEntityIds(p.unitIds);
            out.craftIds = normalizeEntityIds(p.craftIds);
            if (Array.isArray(p.escortIds)) out.escortIds = normalizeEntityIds(p.escortIds);
            if (Array.isArray(p.helicopterIds)) out.helicopterIds = normalizeEntityIds(p.helicopterIds);
            if (p.beach && isFiniteNum(p.beach.x) && isFiniteNum(p.beach.y)) out.beach = { x: p.beach.x, y: p.beach.y };
            if (p.backupBeach && isFiniteNum(p.backupBeach.x) && isFiniteNum(p.backupBeach.y)) out.backupBeach = { x: p.backupBeach.x, y: p.backupBeach.y };
            if (p.homeShore && isFiniteNum(p.homeShore.x) && isFiniteNum(p.homeShore.y)) out.homeShore = { x: p.homeShore.x, y: p.homeShore.y };
            if (p.inlandRally && isFiniteNum(p.inlandRally.x) && isFiniteNum(p.inlandRally.y)) out.inlandRally = { x: p.inlandRally.x, y: p.inlandRally.y };
            if (Array.isArray(p.waves)) out.waves = p.waves;
            if (p.supplies === true) out.supplies = true;
            if (p.keepSupplied === true) out.keepSupplied = true;
            if (p.bombardSeconds !== undefined) out.bombardSeconds = clampBombardSeconds(p.bombardSeconds);
            if (Object.values(UNDER_FIRE_POLICIES).includes(p.underFirePolicy)) out.underFirePolicy = p.underFirePolicy;
        }
        return out;
    }
    case COMMAND_TYPES.SEA_ROUTE:
        return { entityIds: normalizeEntityIds(p.entityIds), depotId: p.depotId };
    case COMMAND_TYPES.POST_DEFEAT_CHOICE:
        return { role: p.role };
    case COMMAND_TYPES.SET_MAP_MARK: {
        const out = { x: p.x, y: p.y };
        if (typeof p.label === "string" && p.label.length > 0) out.label = p.label.slice(0, 32);
        return out;
    }
    case COMMAND_TYPES.CIVILIAN_ORDER: {
        const out = { townId: p.townId, action: p.action };
        if (typeof p.reason === "string" && p.reason.length > 0) out.reason = p.reason.slice(0, 96);
        if (p.simSec !== undefined && p.simSec !== null) out.simSec = Number(p.simSec);
        return out;
    }
    case COMMAND_TYPES.TOWN_RESEARCH: {
        const out = { townId: p.townId, planId: p.planId };
        if (p.queue !== undefined) out.queue = Boolean(p.queue);
        if (p.switchActive !== undefined) out.switchActive = Boolean(p.switchActive);
        return out;
    }
    case COMMAND_TYPES.TOWN_REQUEST_ACTION: {
        return { ...p };
    }
    case COMMAND_TYPES.CONVERT_VEHICLE: {
        const out = { entityIds: normalizeEntityIds(p.entityIds) };
        if (isNonEmptyString(p.kitId)) out.kitId = p.kitId;
        if (isNonEmptyString(p.ammoMode)) out.ammoMode = p.ammoMode;
        return out;
    }
    case COMMAND_TYPES.DEFENCE_ORDER: {
        const out = { entityIds: normalizeEntityIds(p.entityIds) };
        if (isNonEmptyString(p.order)) out.order = p.order;
        if (isFiniteNum(p.x)) out.x = Math.round(p.x);
        if (isFiniteNum(p.y)) out.y = Math.round(p.y);
        if (isNonEmptyString(p.shellMode)) out.shellMode = p.shellMode;
        return out;
    }
    case COMMAND_TYPES.SET_BASE_LIGHTS: {
        const out = { mode: p.mode };
        if (isNonEmptyString(p.townId)) {
            out.townId = p.townId;
        } else if (p.baseId !== undefined && p.baseId !== null) {
            out.baseId = p.baseId === "all" ? "all" : p.baseId;
        } else {
            out.baseId = "all";
        }
        return out;
    }
    case COMMAND_TYPES.HAND_OVER_STORES: {
        const out = {};
        if (typeof p.toSide === "string" && p.toSide.length > 0) out.toSide = p.toSide;
        return out;
    }
    default:
        return { ...p };
    }
}

/**
 * Validate a command object without throwing.
 * Returns `{ valid: boolean, errors: string[] }`.
 */
export function validateCommand(cmd) {
    const errors = [];
    if (!cmd || typeof cmd !== "object" || Array.isArray(cmd)) {
        return { valid: false, errors: ["Command must be a plain object"] };
    }
    if (!VALID_TYPE_SET.has(cmd.type)) {
        errors.push(`Unknown command type: ${String(cmd.type)}`);
    }
    if (!isNonNegInt(cmd.tick)) {
        errors.push("tick must be a non-negative integer");
    }
    if (!isNonEmptyString(cmd.playerId)) {
        errors.push("playerId must be a non-empty string");
    }
    if (!isNonNegInt(cmd.seq)) {
        errors.push("seq must be a non-negative integer");
    }
    const p = cmd.payload;
    if (!p || typeof p !== "object" || Array.isArray(p)) {
        errors.push("payload must be a plain object");
        return { valid: false, errors };
    }

    if (PLACE_ORDERS.has(cmd.type)) errors.push(...placeErrors(p.places));

    switch (cmd.type) {
    case COMMAND_TYPES.TAKE_BACK:
        validateEntityIds(p, errors);
        break;
    case COMMAND_TYPES.MOVE_PLACE:
        validateEntityIds(p, errors);
        if (!Number.isInteger(p.fromEnd) || p.fromEnd < 0) errors.push("fromEnd must be a whole number");
        if (!isFiniteNum(p.dx) || !isFiniteNum(p.dy)) errors.push("move_place requires finite numeric dx and dy");
        break;
    case COMMAND_TYPES.MOVE:
    case COMMAND_TYPES.PATROL:
        validateEntityIds(p, errors);
        if (!isFiniteNum(p.x) || !isFiniteNum(p.y)) {
            errors.push(`${cmd.type} requires finite numeric x and y`);
        }
        if (cmd.type === COMMAND_TYPES.MOVE && (p.endX !== undefined || p.endY !== undefined)) {
            if (!isFiniteNum(p.endX) || !isFiniteNum(p.endY)) {
                errors.push("move endX and endY must both be finite numbers when provided");
            }
        }
        if (cmd.type === COMMAND_TYPES.MOVE && p.fast !== undefined && typeof p.fast !== "boolean") {
            errors.push("move fast must be a boolean");
        }
        break;
    case COMMAND_TYPES.SET_RALLY:
        validateEntityIds(p, errors);
        if (!(p.x === null && p.y === null) && (!isFiniteNum(p.x) || !isFiniteNum(p.y))) {
            errors.push(`${cmd.type} requires finite numeric x and y, or null x and y to clear`);
        }
        break;
    case COMMAND_TYPES.ATTACK:
    case COMMAND_TYPES.HARVEST:
        validateEntityIds(p, errors);
        if (p.targetId !== undefined && p.targetId !== null) {
            if (!isPosInt(p.targetId)) errors.push("targetId must be a positive integer");
        } else if (!isFiniteNum(p.x) || !isFiniteNum(p.y)) {
            errors.push(`${cmd.type} requires either targetId or finite numeric x and y`);
        }
        break;
    case COMMAND_TYPES.STOP:
    case COMMAND_TYPES.REFUEL:
    case COMMAND_TYPES.SCATTER:
        validateEntityIds(p, errors);
        break;
    case COMMAND_TYPES.SET_AUTO_WORK:
        if (typeof p.enabled !== "boolean") errors.push("enabled must be a boolean");
        if ((!Array.isArray(p.entityIds) || p.entityIds.length === 0) && !isNonEmptyString(p.unitType)) {
            errors.push("entityIds or unitType is required");
        }
        break;
    case COMMAND_TYPES.SET_CRYSTAL_BATTERY:
        validateEntityIds(p, errors);
        if (typeof p.enabled !== "boolean") errors.push("enabled must be a boolean");
        break;
    case COMMAND_TYPES.SCUTTLE_SHIP:
        validateEntityIds(p, errors);
        if (p.confirmed !== undefined && typeof p.confirmed !== "boolean") {
            errors.push("confirmed must be a boolean");
        }
        break;
    case COMMAND_TYPES.SET_UPGRADE_ENABLED:
        if (!isNonEmptyString(p.upgradeId)) errors.push("upgradeId must be a non-empty string");
        if (typeof p.enabled !== "boolean") errors.push("enabled must be a boolean");
        break;
    case COMMAND_TYPES.GUARD:
        validateEntityIds(p, errors);
        if (p.targetId !== undefined && p.targetId !== null && !isPosInt(p.targetId)) {
            errors.push("guard targetId must be a positive integer");
        }
        if ((p.x !== undefined || p.y !== undefined) && (!isFiniteNum(p.x) || !isFiniteNum(p.y))) {
            errors.push("guard coordinates must both be finite numbers when provided");
        }
        break;
    case COMMAND_TYPES.GROUP_TASK:
        validateEntityIds(p, errors);
        errors.push(...groupTaskErrors(p));
        break;
    case COMMAND_TYPES.AI_PLAN:
        errors.push(...planErrors(p));
        break;
    case COMMAND_TYPES.CONVOY:
    case COMMAND_TYPES.SCOUT:
        validateEntityIds(p, errors);
        if (p.groupId !== undefined) {
            if (!isPosInt(p.groupId)) errors.push(`${cmd.type} groupId must be a positive integer`);
        } else if (!isFiniteNum(p.x) || !isFiniteNum(p.y)) errors.push(`${cmd.type} requires finite numeric x and y`);
        if ((p.endX !== undefined || p.endY !== undefined) && (!isFiniteNum(p.endX) || !isFiniteNum(p.endY))) errors.push(`${cmd.type} endX and endY must both be finite numbers when provided`);
        break;
    case COMMAND_TYPES.TEAM:
        errors.push(...teamPayloadErrors(p));
        break;
    case COMMAND_TYPES.SUPPLY_TOWN:
        validateEntityIds(p, errors);
        if (!isNonEmptyString(p.townId)) errors.push("townId must be a non-empty string");
        break;
    case COMMAND_TYPES.LAY_SMOKE:
        validateEntityIds(p, errors);
        break;
    case COMMAND_TYPES.CARRIER_MODE:
        validateEntityIds(p, errors);
        if (!CARRIER_MODES.includes(p.mode)) errors.push(`carrier mode must be one of: ${CARRIER_MODES.join(", ")}`);
        break;
    case COMMAND_TYPES.PAD_WORK:
        validateEntityIds(p, errors);
        if (!PAD_CHOICES.includes(p.work)) errors.push(`pad work must be one of: ${PAD_CHOICES.join(", ")}`);
        if ((p.toId ?? null) !== null && !Number.isInteger(p.toId)) errors.push("pad work toId must be the id of a depot or null");
        break;
    case COMMAND_TYPES.ESCORT:
        validateEntityIds(p, errors);
        if (p.place === undefined && p.slows === undefined) errors.push("escort requires place or slows");
        if (p.place !== undefined && !ESCORT_PLACES.includes(p.place)) errors.push(`escort place must be one of: ${ESCORT_PLACES.join(", ")}`);
        if (p.slows !== undefined && typeof p.slows !== "boolean") errors.push("escort slows must be a boolean");
        break;
    case COMMAND_TYPES.STANCE:
        validateEntityIds(p, errors);
        if (!VALID_STANCES.includes(p.stance)) {
            errors.push(`Invalid stance: ${String(p.stance)}`);
        }
        break;
    case COMMAND_TYPES.BUILD:
        if (!isNonEmptyString(p.itemId)) errors.push("build requires non-empty itemId");
        if (!VALID_BUILD_CATEGORIES.includes(p.category)) {
            errors.push(`build category must be one of: ${VALID_BUILD_CATEGORIES.join(", ")}`);
        }
        if (p.count !== undefined && !isPosInt(p.count)) errors.push("build count must be a positive integer");
        if (p.buildingId !== undefined && p.buildingId !== null && !isPosInt(p.buildingId)) {
            errors.push("buildingId must be a positive integer");
        }
        if (p.cost !== undefined && (!isFiniteNum(p.cost) || p.cost < 0)) {
            errors.push("build cost must be a non-negative finite number");
        }
        break;
    case COMMAND_TYPES.CANCEL_BUILD:
        if (!isNonEmptyString(p.itemId)) errors.push("cancel_build requires non-empty itemId");
        if (p.count !== undefined && !isPosInt(p.count)) errors.push("cancel_build count must be a positive integer");
        if (p.buildingId !== undefined && p.buildingId !== null && !isPosInt(p.buildingId)) {
            errors.push("buildingId must be a positive integer");
        }
        break;
    case COMMAND_TYPES.PLACE_BUILDING:
        if (!isNonEmptyString(p.buildingType)) errors.push("place_building requires non-empty buildingType");
        if (!isFiniteNum(p.x) || !isFiniteNum(p.y)) {
            errors.push("place_building requires finite numeric x and y");
        }
        if (p.tileX !== undefined && !Number.isInteger(p.tileX)) errors.push("tileX must be an integer");
        if (p.tileY !== undefined && !Number.isInteger(p.tileY)) errors.push("tileY must be an integer");
        if (p.facing !== undefined && (!Number.isInteger(p.facing) || p.facing < 0 || p.facing > 3)) {
            errors.push("facing must be an integer in 0..3");
        }
        if (p.buildingId !== undefined && p.buildingId !== null && !isPosInt(p.buildingId)) {
            errors.push("buildingId must be a positive integer");
        }
        if (p.cost !== undefined && (!isFiniteNum(p.cost) || p.cost < 0)) {
            errors.push("place_building cost must be a non-negative finite number");
        }
        if (p.facing !== undefined && (!Number.isInteger(p.facing) || p.facing < 0 || p.facing > 3)) {
            errors.push("place_building facing must be an integer 0..3");
        }
        if (p.placements !== undefined && (!Array.isArray(p.placements) || !p.placements.every((item) => (
            item && typeof item === "object"
            && Number.isInteger(item.tileX)
            && Number.isInteger(item.tileY)
            && (item.facing === undefined || (Number.isInteger(item.facing) && item.facing >= 0 && item.facing <= 3))
        )))) {
            errors.push("place_building placements must be a list of { tileX, tileY, facing? }");
        }
        break;
    case COMMAND_TYPES.PLACE_WALL_SPAN:
        if (!isNonEmptyString(p.buildingType)) errors.push("place_wall_span requires non-empty buildingType");
        if (!Number.isInteger(p.tileX) || !Number.isInteger(p.tileY)) errors.push("place_wall_span requires integer tileX and tileY");
        if ((p.fromX !== undefined || p.fromY !== undefined) && !(Number.isInteger(p.fromX) && Number.isInteger(p.fromY))) {
            errors.push("place_wall_span fromX and fromY must both be integers");
        }
        if (p.buildingId !== undefined && p.buildingId !== null && !isPosInt(p.buildingId)) {
            errors.push("buildingId must be a positive integer");
        }
        break;
    case COMMAND_TYPES.BUILD_LINE:
        if (!isNonEmptyString(p.kind)) errors.push("build_line requires non-empty kind");
        if (!isPosInt(p.fromId) || !isPosInt(p.toId)) errors.push("build_line requires fromId and toId");
        if (p.via !== undefined && !(Array.isArray(p.via)
            && p.via.every((tile) => Array.isArray(tile) && tile.length === 2 && tile.every(Number.isInteger)))) {
            errors.push("build_line via must be a list of [x, y] tiles");
        }
        break;
    case COMMAND_TYPES.SET_LINE:
        if (!isNonEmptyString(p.kind)) errors.push("set_line requires non-empty kind");
        if (!isPosInt(p.fromId) || !isPosInt(p.toId)) errors.push("set_line requires fromId and toId");
        if (!LINE_MODES.includes(p.mode)) errors.push(`set_line mode must be one of: ${LINE_MODES.join(", ")}`);
        if (p.stopped !== undefined && !(Array.isArray(p.stopped) && p.stopped.every(isNonEmptyString))) {
            errors.push("set_line stopped must be a list of resource ids");
        }
        break;
    case COMMAND_TYPES.UPGRADE_BUILDING:
    case COMMAND_TYPES.DIG_DEEPER:
    case COMMAND_TYPES.SELL:
    case COMMAND_TYPES.REPAIR:
    case COMMAND_TYPES.BURN_COAL:
        if (!isPosInt(p.entityId)) errors.push(`${cmd.type} requires positive integer entityId`);
        break;
    case COMMAND_TYPES.RESEARCH_TIER:
        if (p.tier !== undefined && (!Number.isInteger(p.tier) || p.tier < 2 || p.tier > 4)) {
            errors.push("research_tier tier must be an integer from 2 to 4");
        }
        if (p.buildingId !== undefined && p.buildingId !== null && !isPosInt(p.buildingId)) {
            errors.push("buildingId must be a positive integer");
        }
        break;
    case COMMAND_TYPES.CANCEL_RESEARCH:
        if (p.buildingId !== undefined && p.buildingId !== null && !isPosInt(p.buildingId)) {
            errors.push("buildingId must be a positive integer");
        }
        break;
    case COMMAND_TYPES.DEPLOY:
        validateEntityIds(p, errors);
        break;
    case COMMAND_TYPES.SURRENDER:
        break;
    case COMMAND_TYPES.CAPTURE:
        validateEntityIds(p, errors);
        if (!isPosInt(p.targetId)) errors.push("capture requires positive integer targetId");
        break;
    case COMMAND_TYPES.LAY_MINE:
        validateEntityIds(p, errors);
        if (!isFiniteNum(p.x) || !isFiniteNum(p.y)) errors.push("lay_mine requires finite x and y");
        break;
    case COMMAND_TYPES.CLEAR_MINE:
        validateEntityIds(p, errors);
        if (!isPosInt(p.targetId)) errors.push("clear_mine requires positive integer targetId");
        break;
    case COMMAND_TYPES.LOAD_TRANSPORT:
        validateEntityIds(p, errors);
        if (!isPosInt(p.targetId)) errors.push("load_transport requires positive integer targetId");
        break;
    case COMMAND_TYPES.LAND:
        validateEntityIds(p, errors);
        if (!isFiniteNum(p.x) || !isFiniteNum(p.y)) errors.push("land requires finite numeric x and y");
        break;
    case COMMAND_TYPES.UNLOAD_TRANSPORT:
        validateEntityIds(p, errors);
        if ((p.x !== undefined || p.y !== undefined) && (!isFiniteNum(p.x) || !isFiniteNum(p.y))) {
            errors.push("unload_transport coordinates must both be finite numbers when provided");
        }
        break;
    case COMMAND_TYPES.WAVE_LANDING:
        if (!Object.values(WAVE_MODES).includes(p.mode)) {
            errors.push(`wave_landing mode must be one of: ${Object.values(WAVE_MODES).join(", ")}`);
        } else if (p.mode === WAVE_MODES.CANCEL) {
            if (!isNonEmptyString(p.operationId)) errors.push("wave_landing cancel requires non-empty operationId");
        } else {
            if (!p.beach || !isFiniteNum(p.beach.x) || !isFiniteNum(p.beach.y)) {
                errors.push("wave_landing requires beach with finite numeric x and y");
            }
            if (!Array.isArray(p.craftIds) || p.craftIds.length === 0) {
                errors.push("wave_landing requires a non-empty craftIds array");
            }
            if (!Array.isArray(p.unitIds) || p.unitIds.length === 0) {
                errors.push("wave_landing requires a non-empty unitIds array");
            }
        }
        break;
    case COMMAND_TYPES.SEA_ROUTE:
        validateEntityIds(p, errors);
        if (!isPosInt(p.depotId)) errors.push("sea_route depotId must be a positive integer");
        break;
    case COMMAND_TYPES.POST_DEFEAT_CHOICE:
        if (!VALID_POST_DEFEAT_ROLES.includes(p.role)) {
            errors.push(`post_defeat_choice role must be one of: ${VALID_POST_DEFEAT_ROLES.join(", ")}`);
        }
        break;
    case COMMAND_TYPES.SET_MAP_MARK:
        if (!isFiniteNum(p.x) || !isFiniteNum(p.y)) {
            errors.push("set_map_mark requires finite numeric x and y");
        }
        break;
    case COMMAND_TYPES.CIVILIAN_ORDER:
        if (typeof p.townId !== "string" || p.townId.length === 0) {
            errors.push("civilian_order requires non-empty townId");
        }
        if (typeof p.action !== "string" || p.action.length === 0) {
            errors.push("civilian_order requires non-empty action");
        }
        break;
    case COMMAND_TYPES.TOWN_RESEARCH:
        if (!isNonEmptyString(p.townId)) errors.push("town_research requires non-empty townId");
        if (!isNonEmptyString(p.planId)) errors.push("town_research requires non-empty planId");
        break;
    case COMMAND_TYPES.TOWN_REQUEST_ACTION:
        if (!isNonEmptyString(p.townId)) errors.push("town_request_action requires non-empty townId");
        if (!isNonEmptyString(p.action)) errors.push("town_request_action requires non-empty action");
        break;
    case COMMAND_TYPES.CONVERT_VEHICLE:
        validateEntityIds(p, errors);
        if (!isNonEmptyString(p.kitId) && !isNonEmptyString(p.ammoMode)) {
            errors.push("convert_vehicle requires kitId or ammoMode");
        }
        break;
    case COMMAND_TYPES.DEFENCE_ORDER:
        validateEntityIds(p, errors);
        if (!["hold_fire", "free_fire", "bombard", "shell_mode", "reman"].includes(p.order)) {
            errors.push("defence_order requires order: hold_fire | free_fire | bombard | shell_mode | reman");
        } else if (p.order === "bombard" && (!isFiniteNum(p.x) || !isFiniteNum(p.y))) {
            errors.push("defence_order bombard requires numeric x and y");
        } else if (p.order === "shell_mode" && !SHELL_MODES.includes(p.shellMode)) {
            errors.push(`defence_order shellMode must be one of: ${SHELL_MODES.join(", ")}`);
        }
        break;
    case COMMAND_TYPES.SET_BASE_LIGHTS:
        if (!VALID_BASE_LIGHT_MODES.includes(p.mode)) {
            errors.push(`set_base_lights mode must be one of: ${VALID_BASE_LIGHT_MODES.join(", ")}`);
        }
        if (p.townId !== undefined) {
            if (!isNonEmptyString(p.townId)) errors.push("set_base_lights townId must be a non-empty string");
        } else if (p.baseId !== undefined && p.baseId !== "all" && !isPosInt(p.baseId)) {
            errors.push("set_base_lights baseId must be a positive integer or \"all\"");
        }
        break;
    case COMMAND_TYPES.HAND_OVER_STORES:
        if (p.toSide !== undefined && p.toSide !== null && !isNonEmptyString(p.toSide)) {
            errors.push("hand_over_stores toSide must be a non-empty string when provided");
        }
        break;
    case COMMAND_TYPES.SUPERWEAPON:
        if (!isNonEmptyString(p.weaponId)) errors.push("superweapon requires non-empty weaponId");
        if (!isFiniteNum(p.x) || !isFiniteNum(p.y)) {
            errors.push("superweapon requires finite numeric x and y");
        }
        break;
    case COMMAND_TYPES.AIR_DROP:
        if (!isFiniteNum(p.x) || !isFiniteNum(p.y)) errors.push("air_drop requires finite numeric x and y");
        break;
    case COMMAND_TYPES.TRADE_RESOURCES:
        if (!COMMODITY_IDS.includes(p.giveType)) {
            errors.push(`trade_resources giveType must be one of: ${COMMODITY_IDS.join(", ")}`);
        }
        if (!COMMODITY_IDS.includes(p.receiveType)) {
            errors.push(`trade_resources receiveType must be one of: ${COMMODITY_IDS.join(", ")}`);
        }
        if (p.giveType && p.receiveType && p.giveType === p.receiveType) {
            errors.push("trade_resources giveType and receiveType must be distinct");
        }
        if (p.count !== undefined && !isPosInt(p.count)) {
            errors.push("trade_resources count must be a positive integer");
        }
        if (p.baseId !== undefined && p.baseId !== null && !isPosInt(p.baseId)) {
            errors.push("trade_resources baseId must be a positive integer");
        }
        break;
    case COMMAND_TYPES.CONVERT_ENERGY:
        if (!VALID_ENERGY_MODES.includes(p.mode)) {
            errors.push(`convert_energy mode must be one of: ${VALID_ENERGY_MODES.join(", ")}`);
        }
        if (p.baseId !== undefined && p.baseId !== null && !isPosInt(p.baseId)) {
            errors.push("convert_energy baseId must be a positive integer");
        }
        break;
    default:
        break;
    }

    return { valid: errors.length === 0, errors };
}

/**
 * Create a validated, canonical, JSON-serialisable command.
 */
export function createCommand(type, payload = {}, meta = {}) {
    const cmd = {
        type,
        tick: meta.tick ?? 0,
        playerId: meta.playerId,
        seq: meta.seq ?? 0,
        payload: sanitizePayload(type, payload)
    };
    const result = validateCommand(cmd);
    if (!result.valid) {
        throw new Error(`Invalid command (${String(type)}): ${result.errors.join("; ")}`);
    }
    return canonicalizeValue(cmd);
}

/** Deterministic lockstep ordering comparator: (tick, playerId, seq). */
export function compareCommands(a, b) {
    if (a.tick !== b.tick) return a.tick - b.tick;
    if (a.playerId !== b.playerId) return a.playerId < b.playerId ? -1 : 1;
    return a.seq - b.seq;
}

/** Serialise one command to canonical JSON. */
export function serializeCommand(cmd) {
    const check = validateCommand(cmd);
    if (!check.valid) {
        throw new Error(`Cannot serialize invalid command: ${check.errors.join("; ")}`);
    }
    const canonical = canonicalizeValue({
        type: cmd.type,
        tick: cmd.tick,
        playerId: cmd.playerId,
        seq: cmd.seq,
        payload: sanitizePayload(cmd.type, cmd.payload)
    });
    return JSON.stringify(canonical);
}

/** Parse and validate one command from JSON. */
export function deserializeCommand(json) {
    if (typeof json !== "string") {
        throw new Error("deserializeCommand expects a JSON string");
    }
    const parsed = JSON.parse(json);
    const check = validateCommand(parsed);
    if (!check.valid) {
        throw new Error(`Invalid serialized command: ${check.errors.join("; ")}`);
    }
    return createCommand(parsed.type, parsed.payload, {
        tick: parsed.tick,
        playerId: parsed.playerId,
        seq: parsed.seq
    });
}

/** Serialise a batch of commands in deterministic (tick, playerId, seq) order. */
export function serializeCommandBatch(commands) {
    if (!Array.isArray(commands)) {
        throw new Error("serializeCommandBatch expects an array");
    }
    const normalized = commands
        .map((cmd) => createCommand(cmd.type, cmd.payload, cmd))
        .sort(compareCommands);
    return JSON.stringify(normalized);
}

/** Parse and validate a batch of commands from JSON. */
export function deserializeCommandBatch(json) {
    if (typeof json !== "string") {
        throw new Error("deserializeCommandBatch expects a JSON string");
    }
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) {
        throw new Error("Serialized command batch must be an array");
    }
    return parsed
        .map((cmd) => createCommand(cmd.type, cmd.payload, cmd))
        .sort(compareCommands);
}

function getEntityOwner(entity) {
    const unit = entity.getComponent(UnitComponent);
    if (unit && (unit.playerId || unit.faction)) return unit.playerId || unit.faction;
    const building = entity.getComponent(BuildingComponent);
    if (building && (building.playerId || building.faction)) return building.playerId || building.faction;
    return null;
}

function checkOwnership(entity, playerId, enforceOwnership) {
    if (!enforceOwnership) return true;
    const owner = getEntityOwner(entity);
    return !owner || owner === playerId;
}

function resolveEntities(world, entityIds, playerId, enforceOwnership) {
    const matched = [];
    for (const id of entityIds) {
        const entity = world.getEntityById(id);
        if (!entity || !entity.active || entity.destroyed) continue;
        if (!checkOwnership(entity, playerId, enforceOwnership)) continue;
        matched.push(entity);
    }
    return matched;
}

/** Orders that send something to a place; those that aircraft take need the fuel for the way back. */
const FLIGHT_ORDERS = new Set([COMMAND_TYPES.MOVE, COMMAND_TYPES.ATTACK, COMMAND_TYPES.PATROL, COMMAND_TYPES.GUARD, COMMAND_TYPES.UNLOAD_TRANSPORT]);

/** The place on the map that an order is about, or null for one that leaves everybody where they are. */
function goalOfOrder(world, { targetId, x, y }) {
    const target = targetId ? world.getEntityById(targetId) : null;
    if (target?.active) return target.getComponent(TransformComponent);
    return isFiniteNum(x) && isFiniteNum(y) ? { x, y } : null;
}

/**
 * Execute a single validated command against the ECS world.
 * Returns `{ ok, type, tick, playerId, seq, affectedIds, reason?, details? }`.
 */
export function executeCommand(command, context = {}) {
    const check = validateCommand(command);
    if (!check.valid) {
        return {
            ok: false,
            type: command?.type,
            tick: command?.tick,
            playerId: command?.playerId,
            seq: command?.seq,
            affectedIds: [],
            reason: `invalid_command: ${check.errors.join("; ")}`
        };
    }

    const {
        world,
        match = null,
        onEvent = null,
        sellRefundRate = DEFAULT_SELL_REFUND_RATE,
        sellBuilding = null,
        enforceOwnership = false,
        pathfindingSystem = null,
        supplySystem = null,
        unitDefs = null
    } = context;

    if (!world) {
        return {
            ok: false,
            type: command.type,
            tick: command.tick,
            playerId: command.playerId,
            seq: command.seq,
            affectedIds: [],
            reason: "missing_world"
        };
    }

    const emit = (event) => {
        if (typeof onEvent === "function") onEvent(event);
    };

    const deferOrderIfPanicking = (entity, cmdType, cmdPayload) => {
        if (!isUnitPanicking(entity, world?.simTimeMs ?? 0)) return false;
        const em = entity.getComponent(EmotionComponent);
        const saved = buildSavedUnitOrder(cmdType, cmdPayload, entity.id);
        if (em && saved) em.savedOrder = saved;
        return true;
    };

    const { type, tick, playerId, seq } = command;
    let { payload } = command;
    const base = { type, tick, playerId, seq };
    const commandSide = match ? resolveSideId(match, playerId) : playerId;

    // Strict command lock for eliminated / surrendered sides (GM28 Do #2 & #3):
    // a beaten player can only choose their post-defeat role, or (while helping
    // living allies) place map marks and hand over remaining stores.
    if (match && isSideOut(match, commandSide)) {
        const role = match.postDefeatRoles?.[commandSide] ?? null;
        const canHelp = role === "helping" && getLivingAllies(match, world, commandSide, { buildingDefs: context.buildingDefs, unitDefs: context.unitDefs }).length > 0;
        const allowed = type === COMMAND_TYPES.POST_DEFEAT_CHOICE
            || type === COMMAND_TYPES.CIVILIAN_ORDER
            || (canHelp && (type === COMMAND_TYPES.SET_MAP_MARK || type === COMMAND_TYPES.HAND_OVER_STORES));
        if (!allowed) {
            return { ...base, ok: false, affectedIds: [], reason: "side_eliminated" };
        }
    }

    // Attack-move and guard at several places are as many orders, one behind the other (U84)
    if (payload.places && (type === COMMAND_TYPES.ATTACK || type === COMMAND_TYPES.GUARD)) {
        const units = resolveEntities(world, payload.entityIds, playerId, enforceOwnership);
        const scared = units.filter((entity) => deferOrderIfPanicking(entity, type, payload)).map(({ id }) => id);
        const entityIds = units.map(({ id }) => id).filter((id) => !scared.includes(id));
        if (entityIds.length === 0) return { ...base, ok: scared.length > 0, affectedIds: scared };
        const results = stepsOf(type, { ...payload, entityIds }).map((step) => executeCommand({ ...command, ...step }, context));
        const told = results.find(({ ok }) => !ok) ?? results[0];
        return { ...told, ...base, ok: results.some(({ ok }) => ok), affectedIds: [...new Set([...scared, ...results.flatMap(({ affectedIds }) => affectedIds)])] };
    }

    // Aircraft don't take an order that they can't come back from (FU02)
    const goal = world.aircraftFuel && FLIGHT_ORDERS.has(type) ? goalOfOrder(world, payload) : null;
    if (goal) {
        const refused = [];
        const risky = [];
        for (const entity of resolveEntities(world, payload.entityIds, playerId, enforceOwnership)) {
            const fuel = world.aircraftFuel.accept(entity, goal.x, goal.y);
            if (fuel && !fuel.ok) refused.push(entity.id);
            else if (fuel?.isRisky) risky.push(entity.id);
        }
        if (refused.length > 0) {
            const entityIds = payload.entityIds.filter((id) => !refused.includes(id));
            if (entityIds.length === 0) return { ...base, ok: false, affectedIds: [], reason: OUT_OF_FUEL_RANGE, refusedIds: refused };
            payload = { ...payload, entityIds };
            base.refusedIds = refused;
        }
        if (risky.length > 0) base.riskyFuelIds = risky;
    }

    // With Shift, whoever is busy does this afterwards (U05)
    // The player's own order takes units back from a group that acts by itself (LC01)
    if (world.groupTaskSystem && !context.isSavedOrder && ENDS_GROUP_TASK.has(type)) {
        for (const entity of resolveEntities(world, payload.entityIds, playerId, enforceOwnership)) world.groupTaskSystem.orderGiven(entity);
    }

    const queue = payload.queued && LINED_UP.has(type) ? world.orderQueueSystem : null;
    if (queue) {
        const all = resolveEntities(world, payload.entityIds, playerId, enforceOwnership);
        // Nothing starts behind an order in line that never ends (U84)
        const shut = type === COMMAND_TYPES.PATROL ? [] : all.filter((entity) => queue.isBusy(entity) && endlessOrderOf(entity));
        const units = all.filter((entity) => !shut.includes(entity));
        if (shut.length > 0 && units.length === 0) return { ...base, ok: false, affectedIds: [], reason: BEHIND_ENDLESS, endless: endlessOrderOf(shut[0]) };
        const busy = units.filter((entity) => queue.isBusy(entity));
        const ended = type === COMMAND_TYPES.PATROL ? null : units.map(endlessOrderOf).find(Boolean);
        if (ended) base.endedEndless = ended;
        if (busy.length > 0) {
            const group = type === COMMAND_TYPES.MOVE && busy.length > 1 ? pathfindingSystem?.layoutGroup?.(busy, payload.x, payload.y, payload).layout : null;
            const places = group && new Map(group.slots.map(({ id, x, y }) => [id, { x, y, heading: group.headingAngle }]));
            queue.lineUp(busy, type, payload, places);
        }
        const ready = units.filter((entity) => !busy.includes(entity)).map(({ id }) => id);
        base.linedUpIds = busy.map(({ id }) => id);
        if (ready.length === 0) return { ...base, ok: busy.length > 0, affectedIds: base.linedUpIds };
        payload = { ...payload, entityIds: ready, queued: type === COMMAND_TYPES.PATROL }; // a patrol gets one more leg
    }

    // A new unit with an order of its own doesn't go to a team by itself any more (U49)
    if (world.teamSystem && type !== COMMAND_TYPES.TEAM && type !== COMMAND_TYPES.STANCE && payload.entityIds) {
        for (const entity of resolveEntities(world, payload.entityIds, playerId, enforceOwnership)) world.teamSystem.orderGiven(entity);
    }

    // The same retreat ordered once more means run: everybody at once, at full speed (U62). The same with a minefield in the way: drive through (U59)
    if (type === COMMAND_TYPES.MOVE && !payload.fast && world.teamworkSystem?.isSameOrderAgain(resolveEntities(world, payload.entityIds, playerId, enforceOwnership), payload)) {
        payload = { ...payload, fast: true };
    }

    // What a team does by itself ends first: the order wins (U51)
    if (NEW_ORDERS.has(type) && world.teamworkSystem) {
        for (const entity of resolveEntities(world, payload.entityIds, playerId, enforceOwnership)) world.teamworkSystem.orderGiven(entity);
    }

    if (NEW_ORDERS.has(type) && world.carrierDismountSystem) {
        for (const entity of resolveEntities(world, payload.entityIds, playerId, enforceOwnership)) world.carrierDismountSystem.orderGiven(entity);
    }

    // A goods truck drives for a town until its next order
    if (NEW_ORDERS.has(type)) {
        for (const entity of resolveEntities(world, payload.entityIds, playerId, enforceOwnership)) {
            const unit = entity.getComponent(UnitComponent);
            if (unit?.townRun) unit.townRun = null;
        }
    }

    // Units that hold their position do so until the next order
    if (ENDS_HOLD.has(type)) {
        for (const entity of resolveEntities(world, payload.entityIds, playerId, enforceOwnership)) {
            endHold(entity.getComponent(CommandComponent));
            clearOutOfReachReaction(entity, { clearHoldSign: true });
        }
    }
    if (type === COMMAND_TYPES.DEPLOY || type === COMMAND_TYPES.REFUEL || type === COMMAND_TYPES.HARVEST) {
        for (const entity of resolveEntities(world, payload.entityIds, playerId, enforceOwnership)) {
            clearOutOfReachReaction(entity, { clearHoldSign: true });
        }
    }

    switch (type) {
    case COMMAND_TYPES.MOVE: {
        const entities = resolveEntities(world, payload.entityIds, playerId, enforceOwnership);
        for (const e of entities) clearWorkVehiclePark(e);
        const steadyEntities = [];
        const affectedIds = [];
        const nav = pathfindingSystem?.nav ?? null;
        const teamShape = payload.formation ? null : shapeOfMove(match, entities);
        if (teamShape) payload = { ...payload, formation: teamShape };
        for (const entity of entities) {
            if (deferOrderIfPanicking(entity, type, payload)) {
                affectedIds.push(entity.id);
                continue;
            }
            const ai = entity.getComponent(AIComponent);
            if (ai) {
                ai.isOnOrders = true;
                ai.escortTargetId = null;
                ai.patrolLegs = null;
            }
            steadyEntities.push(entity);
        }
        let moveX = payload.x;
        let moveY = payload.y;
        const allNaval = nav && steadyEntities.length > 0
            && steadyEntities.every((e) => e.getComponent(MovementComponent)?.movementClass === "naval");
        if (allNaval) {
            const reachable = [];
            let snapped = false;
            let firstBlocked = null;
            for (const entity of steadyEntities) {
                const u = entity.getComponent(UnitComponent);
                const resolved = resolveNavalMoveGoal(
                    nav,
                    entity.getComponent(MovementComponent),
                    entity.getComponent(TransformComponent),
                    payload.x,
                    payload.y,
                    { unitType: u?.unitType ?? "", unitDefs, world }
                );
                if (resolved.ok) {
                    reachable.push({ entity, resolved });
                    if (resolved.snapped) snapped = true;
                } else if (!firstBlocked) {
                    firstBlocked = resolved;
                }
            }
            if (reachable.length === 0) {
                if (firstBlocked?.reason === "channel_blocked_by_wreck") {
                    return {
                        ...base,
                        ok: false,
                        affectedIds: [],
                        reason: "channel_blocked_by_wreck",
                        wreckId: firstBlocked.wreckId,
                        wreckPos: firstBlocked.wreckPos,
                        message: firstBlocked.message
                    };
                }
                return { ...base, ok: false, affectedIds: [], reason: "no_water_route" };
            }
            if (steadyEntities.length === 1) {
                moveX = reachable[0].resolved.x;
                moveY = reachable[0].resolved.y;
            } else if (snapped) {
                moveX = reachable[0].resolved.x;
                moveY = reachable[0].resolved.y;
            }
            steadyEntities.length = 0;
            for (const { entity } of reachable) steadyEntities.push(entity);
        }
        if (pathfindingSystem && typeof pathfindingSystem.calculateGroupMovement === "function" && steadyEntities.length > 1) {
            const layout = pathfindingSystem.calculateGroupMovement(steadyEntities, moveX, moveY, {
                endX: payload.endX,
                endY: payload.endY,
                formation: payload.formation,
                queued: payload.queued,
                fast: Boolean(payload.fast)
            });
            const slotById = new Map((layout?.slots || []).map((s) => [s.id, s]));
            for (const entity of steadyEntities) {
                const cmdComp = entity.getComponent(CommandComponent);
                if (cmdComp) {
                    const slot = slotById.get(entity.id);
                    cmdComp.formation = layout?.formation ?? payload.formation ?? null;
                    cmdComp.issueCommand("move", {
                        x: slot?.x ?? moveX,
                        y: slot?.y ?? moveY,
                        ...(payload.endX !== undefined && { endX: payload.endX, endY: payload.endY }),
                        ...(payload.formation && { formation: payload.formation }),
                        ...(payload.fast && { fast: true })
                    }, payload.queued);
                }
                affectedIds.push(entity.id);
            }
        } else {
            for (const entity of steadyEntities) {
                const movement = entity.getComponent(MovementComponent);
                const cmdComp = entity.getComponent(CommandComponent);
                if (!movement && !cmdComp) continue;
                if (movement && (!payload.queued || !movement.isMoving)) movement.setTarget(moveX, moveY);
                if (cmdComp) cmdComp.issueCommand("move", { x: moveX, y: moveY }, payload.queued);
                affectedIds.push(entity.id);
            }
        }
        affectedIds.sort((a, b) => a - b);
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.ATTACK: {
        const entities = resolveEntities(world, payload.entityIds, playerId, enforceOwnership);
        const targetEntity = payload.targetId ? world.getEntityById(payload.targetId) : null;
        const targetValid = targetEntity && targetEntity.active && !targetEntity.destroyed;
        const affectedIds = [];
        for (const entity of entities) {
            if (!targetValid && !(isFiniteNum(payload.x) && isFiniteNum(payload.y))) {
                continue;
            }
            if (deferOrderIfPanicking(entity, type, payload)) {
                affectedIds.push(entity.id);
                continue;
            }
            const combat = entity.getComponent(CombatComponent);
            const movement = entity.getComponent(MovementComponent);
            const cmdComp = entity.getComponent(CommandComponent);
            const ai = entity.getComponent(AIComponent);
            if (targetValid) {
                if (combat) combat.target = targetEntity;
                if (cmdComp) cmdComp.issueCommand("attack", { targetId: targetEntity.id, ...(payload.hunt && { hunt: true }) }, payload.queued);
                const tPos = targetEntity.getComponent(TransformComponent);
                if (movement && tPos) movement.setTarget(tPos.x, tPos.y);
            } else {
                if (movement) movement.setTarget(payload.x, payload.y);
                if (cmdComp) cmdComp.issueCommand("attack", { x: payload.x, y: payload.y }, payload.queued);
            }
            if (ai) {
                ai.behaviorType = "attack";
                ai.isOnOrders = false;
                ai.escortTargetId = null;
                ai.patrolLegs = null;
                if (!targetValid) ai.setPost(payload);
            }
            affectedIds.push(entity.id);
        }
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.STOP: {
        const entities = resolveEntities(world, payload.entityIds, playerId, enforceOwnership);
        const affectedIds = [];
        for (const entity of entities) {
            if (deferOrderIfPanicking(entity, type, payload)) {
                affectedIds.push(entity.id);
                continue;
            }
            const movement = entity.getComponent(MovementComponent);
            const cmdComp = entity.getComponent(CommandComponent);
            const combat = entity.getComponent(CombatComponent);
            const ai = entity.getComponent(AIComponent);
            if (movement) movement.brake(entity.getComponent(VelocityComponent), entity.getComponent(TransformComponent));
            if (combat) combat.target = null;
            if (cmdComp) cmdComp.clearCommands();
            setWorkVehicleParked(entity, true);
            if (ai) {
                ai.behaviorType = "idle";
                ai.isOnOrders = false;
                ai.escortTargetId = null;
                ai.patrolLegs = null;
                const transform = entity.getComponent(TransformComponent);
                if (transform) ai.setPost(transform);
            }
            affectedIds.push(entity.id);
        }
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.REFUEL: {
        const affectedIds = [];
        for (const entity of resolveEntities(world, payload.entityIds, playerId, enforceOwnership)) {
            const fuel = entity.getComponent(FuelComponent);
            const orders = entity.getComponent(CommandComponent);
            if (!fuel || !orders) continue;
            if (deferOrderIfPanicking(entity, type, payload)) {
                affectedIds.push(entity.id);
                continue;
            }
            entity.getComponent(MovementComponent)?.stop();
            orders.issueCommand("refuel");
            fuel.returnTo = fuel.driveOrder = null; // it stays there: the player says where it goes next
            affectedIds.push(entity.id);
        }
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.SET_CRYSTAL_BATTERY: {
        const affectedIds = [];
        for (const entity of resolveEntities(world, payload.entityIds, playerId, enforceOwnership)) {
            if (setCrystalBatteryMode(entity, payload.enabled)) {
                affectedIds.push(entity.id);
            }
        }
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.SCUTTLE_SHIP: {
        if (payload.confirmed !== true) {
            return { ...base, ok: false, affectedIds: [], reason: "confirmation_required" };
        }
        const affectedIds = [];
        for (const entity of resolveEntities(world, payload.entityIds, playerId, enforceOwnership)) {
            const mov = entity.getComponent(MovementComponent);
            const health = entity.getComponent(HealthComponent);
            const unit = entity.getComponent(UnitComponent);
            const pos = entity.getComponent(TransformComponent);
            if (!mov || mov.movementClass !== "naval" || !health) continue;
            if (entity.getComponent(SinkingShipComponent)) continue;
            const shipType = unit?.unitType || "gunboat";
            health.currentHealth = 0;
            health.isDead = true;
            mov.stop?.();
            if (unit) unit.canMove = false;
            entity.addComponent(new SinkingShipComponent({
                durationSeconds: sinkDurationForShip(shipType, unitDefs),
                sinkStyle: pickSinkingStyle({
                    unitType: shipType,
                    scuttled: true,
                    seed: (Math.abs(entity.id) * 97 + Math.round((world.simTimeMs ?? 0) / 100)) || 1
                }),
                scuttled: true,
                initialRotation: pos?.rotation ?? 0,
                shipType,
                faction: unit?.faction ?? null
            }));
            world.refreshEntity?.(entity);
            affectedIds.push(entity.id);
        }
        return { ...base, ok: affectedIds.length > 0, affectedIds, ...(affectedIds.length === 0 ? { reason: "no_eligible_ship" } : {}) };
    }

    case COMMAND_TYPES.SET_UPGRADE_ENABLED: {
        const ok = Boolean(match && setUpgradeEnabled(match, commandSide, payload.upgradeId, payload.enabled));
        return { ...base, ok, affectedIds: [] };
    }

    case COMMAND_TYPES.AIR_DROP: {
        const { ok, reason } = supplySystem?.requestAirDrop(playerId, payload.x, payload.y) ?? { ok: false, reason: "no_supply_system" };
        return { ...base, ok, affectedIds: [], ...(reason ? { reason } : {}) };
    }

    case COMMAND_TYPES.TAKE_BACK: {
        const affectedIds = takeBackLast(resolveEntities(world, payload.entityIds, playerId, enforceOwnership), world);
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.MOVE_PLACE: {
        const affectedIds = movePlace(resolveEntities(world, payload.entityIds, playerId, enforceOwnership), payload, world, (entity, order) => {
            const waiting = entity.getComponent(CommandComponent).commandQueue;
            const { ok } = executeCommand({ ...command, type: order.type, payload: { ...order.payload, entityIds: [entity.id], queued: false } }, context);
            if (ok) entity.getComponent(CommandComponent).commandQueue = waiting;
        });
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.GUARD: {
        const entities = resolveEntities(world, payload.entityIds, playerId, enforceOwnership);
        const escortEntity = isPosInt(payload.targetId) ? world.getEntityById(payload.targetId) : null;
        const escortHealth = escortEntity?.getComponent?.(HealthComponent);
        const escortValid = Boolean(
            escortEntity
            && escortEntity.active
            && !escortEntity.destroyed
            && !escortHealth?.isDead
            && !areSidesEnemies(commandSide, sideOf(escortEntity), world)
        );
        const escortPos = escortValid ? escortEntity.getComponent(TransformComponent) : null;
        const affectedIds = [];
        for (const entity of entities) {
            if (deferOrderIfPanicking(entity, type, payload)) {
                affectedIds.push(entity.id);
                continue;
            }
            const ai = entity.getComponent(AIComponent);
            const cmdComp = entity.getComponent(CommandComponent);
            const movement = entity.getComponent(MovementComponent);
            const transform = entity.getComponent(TransformComponent);
            const escorting = escortValid && escortEntity.id !== entity.id && escortPos;
            if (escorting && entity.hasComponent("AircraftComponent")) context.airUnitSystem?.orderEscort(entity, escortEntity);
            if (ai) {
                ai.behaviorType = "guard";
                ai.isOnOrders = false;
                ai.patrolLegs = null;
                ai.escortWay = null;
                ai.escortLate = ai.escortContact = 0;
                if (escorting) {
                    ai.escortTargetId = escortEntity.id;
                    ai.setPost(escortPos);
                } else {
                    ai.escortTargetId = null;
                    if (isFiniteNum(payload.x) && isFiniteNum(payload.y)) ai.setPost(payload);
                    else if (transform) ai.setPost(transform);
                }
            }
            if (movement) {
                if (escorting) {
                    movement.setTarget(escortPos.x, escortPos.y);
                } else if (isFiniteNum(payload.x) && isFiniteNum(payload.y)) {
                    movement.setTarget(payload.x, payload.y);
                }
            }
            if (cmdComp) {
                const target = escorting
                    ? { targetId: escortEntity.id }
                    : (isFiniteNum(payload.x) && isFiniteNum(payload.y)
                        ? { x: payload.x, y: payload.y }
                        : null);
                cmdComp.issueCommand("guard", target, payload.queued);
            }
            affectedIds.push(entity.id);
        }
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.PATROL: {
        const entities = resolveEntities(world, payload.entityIds, playerId, enforceOwnership);
        const affectedIds = [];
        for (const entity of entities) {
            if (deferOrderIfPanicking(entity, type, payload)) {
                affectedIds.push(entity.id);
                continue;
            }
            const ai = entity.getComponent(AIComponent);
            const movement = entity.getComponent(MovementComponent);
            const cmdComp = entity.getComponent(CommandComponent);
            const transform = entity.getComponent(TransformComponent);
            const startPos = transform ? { x: transform.x, y: transform.y } : { x: payload.x, y: payload.y };
            const destPos = { x: payload.x, y: payload.y };
            const isAppending = Boolean(payload.queued && !payload.places && ai?.behaviorType === "patrol" && Array.isArray(ai.patrolLegs) && ai.patrolLegs.length > 0);
            const laid = payload.places ? patrolOf(payload.places, world.tileMap?.tileSize ?? 48) : null;
            const legs = laid ? laid.legs.map((leg) => ({ ...leg })) : buildPatrolLegs(startPos, destPos, isAppending ? ai.patrolLegs : null, isAppending);
            if (ai) {
                ai.behaviorType = "patrol";
                ai.isOnOrders = false;
                ai.escortTargetId = null;
                ai.patrolLegs = legs;
                if (!isAppending) {
                    ai.patrolIndex = legs.length > 1 && !laid ? 1 : 0;
                    ai.patrolIsOpen = Boolean(laid?.isOpen);
                    ai.patrolDirection = 1;
                    ai.setPost(startPos);
                }
            }
            if (movement && !isAppending) {
                movement.setTarget(payload.x, payload.y);
            }
            if (cmdComp) {
                if (isAppending) {
                    cmdComp.commandQueue.push({ command: "patrol", target: { x: payload.x, y: payload.y } });
                } else {
                    cmdComp.issueCommand("patrol", { x: payload.x, y: payload.y }, false);
                }
            }
            affectedIds.push(entity.id);
        }
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.SCATTER: {
        const entities = resolveEntities(world, payload.entityIds, playerId, enforceOwnership)
            .filter((e) => e.hasComponent(MovementComponent));
        const tileMap = pathfindingSystem?.nav?.map ?? pathfindingSystem?.tileMap ?? world?.tileMap ?? null;
        const targets = computeScatterTargets(world, entities, tileMap);
        const affectedIds = [];
        for (const entity of entities) {
            if (deferOrderIfPanicking(entity, type, payload)) {
                affectedIds.push(entity.id);
                continue;
            }
            clearInfantryProne(entity);
            const spot = targets.get(entity.id);
            if (!spot) continue;
            const movement = entity.getComponent(MovementComponent);
            const combat = entity.getComponent(CombatComponent);
            const cmdComp = entity.getComponent(CommandComponent);
            const ai = entity.getComponent(AIComponent);
            if (combat) combat.target = null;
            if (ai) {
                ai.isOnOrders = true;
                ai.escortTargetId = null;
                ai.patrolLegs = null;
                ai.trailId = null;
            }
            if (movement) movement.setTarget(spot.x, spot.y);
            if (cmdComp) cmdComp.issueCommand("move", { x: spot.x, y: spot.y }, false);
            affectedIds.push(entity.id);
        }
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.AI_PLAN:
        if (!match) return { ...base, ok: false, affectedIds: [], reason: "missing_match" };
        return { ...base, ...orderPlan(match, commandSide, payload) };

    case COMMAND_TYPES.GROUP_TASK: {
        if (!match) return { ...base, ok: false, affectedIds: [], reason: "missing_match" };
        const { entityIds, ...order } = payload;
        return { ...base, ...orderGroupTask(order, { world, match, side: commandSide, playerId, entities: resolveEntities(world, entityIds, playerId, enforceOwnership) }) };
    }

    case COMMAND_TYPES.CONVOY:
    case COMMAND_TYPES.SCOUT: {
        if (!match) return { ...base, ok: false, affectedIds: [], reason: "missing_match" };
        const entities = resolveEntities(world, payload.entityIds, playerId, enforceOwnership);
        const { entityIds, ...order } = payload;
        const carryOut = type === COMMAND_TYPES.CONVOY ? orderConvoy : orderScouting;
        const result = carryOut(order, { world, match, side: commandSide, entities });
        for (const id of result.affectedIds) {
            const entity = world.getEntityById(id);
            clearWorkVehiclePark(entity);
            // One that runs in panic comes back to the others afterwards
            if (deferOrderIfPanicking(entity, type, { groupId: result.groupId })) entity.getComponent(CommandComponent).clearCommands();
        }
        return { ...base, ...result };
    }

    case COMMAND_TYPES.TEAM: {
        const entities = resolveEntities(world, payload.entityIds ?? [], playerId, enforceOwnership);
        return { ...base, ...applyTeamCommand(payload, { world, match, side: commandSide, entities }) };
    }

    case COMMAND_TYPES.SUPPLY_TOWN:
        return { ...base, ...orderTownRun(resolveEntities(world, payload.entityIds, playerId, enforceOwnership), match, payload.townId) };

    case COMMAND_TYPES.LAY_SMOKE: {
        const affectedIds = resolveEntities(world, payload.entityIds, playerId, enforceOwnership)
            .filter((entity) => world.smokeSystem?.lay(entity)).map(({ id }) => id);
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.CARRIER_MODE: {
        const affectedIds = [];
        for (const entity of resolveEntities(world, payload.entityIds, playerId, enforceOwnership)) {
            const transport = entity.getComponent(TransportComponent);
            if (!transport) continue;
            transport.letOut = payload.mode;
            affectedIds.push(entity.id);
        }
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.PAD_WORK: {
        const pads = resolveEntities(world, payload.entityIds, playerId, enforceOwnership).filter((entity) => isHelipad(entity, context.buildingDefs));
        for (const pad of pads) setPadWork(pad, payload);
        return { ...base, ok: pads.length > 0, affectedIds: pads.map(({ id }) => id) };
    }

    case COMMAND_TYPES.ESCORT: {
        const affectedIds = [];
        for (const entity of resolveEntities(world, payload.entityIds, playerId, enforceOwnership)) {
            const ai = entity.getComponent(AIComponent);
            const movement = entity.getComponent(MovementComponent);
            if (payload.place !== undefined && ai) ai.escortPlace = payload.place;
            if (payload.slows !== undefined && movement) movement.slowsForGuards = payload.slows;
            if (ai || movement) affectedIds.push(entity.id);
        }
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.STANCE: {
        const entities = resolveEntities(world, payload.entityIds, playerId, enforceOwnership);
        const affectedIds = [];
        for (const entity of entities) {
            const cmdComp = entity.getComponent(CommandComponent);
            if (!cmdComp) continue;
            setStance(cmdComp, payload.stance);
            clearOutOfReachReaction(entity, { clearHoldSign: payload.stance !== STANCES.HOLD });
            const combat = entity.getComponent(CombatComponent);
            if ((payload.stance === STANCES.RETURN_FIRE || payload.stance === STANCES.HOLD_FIRE)
                && combat?.target
                && !canAutoTargetInStance(entity, combat.target, world?.simTimeMs ?? 0)) {
                combat.target = null;
            }
            if (!entity.hasComponent(AIComponent)
                && entity.hasComponent(CombatComponent)
                && entity.hasComponent(MovementComponent)
                && !entity.hasComponent(BuildingComponent)) {
                const { x = 0, y = 0 } = entity.getComponent(TransformComponent) ?? {};
                entity.addComponent(guardPost(x, y, world?.tileMap?.tileSize || DEFAULT_TILE_SIZE));
                world.refreshEntity?.(entity);
            }
            const ai = entity.getComponent(AIComponent);
            const hasActiveOrder = Boolean(ai?.isOnOrders) || ["move", "attack", "patrol"].includes(cmdComp.currentCommand);
            if (!hasActiveOrder && (!canChaseInStance(payload.stance) || (payload.stance === STANCES.RETURN_FIRE && !combat?.target))) {
                entity.getComponent(MovementComponent)?.stop();
                const transform = entity.getComponent(TransformComponent);
                if (ai && transform) {
                    ai.setPost(transform);
                    ai.behaviorType = "guard";
                }
            }
            affectedIds.push(entity.id);
        }
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.BUILD: {
        const cost = payload.cost ?? 0;
        const count = payload.count ?? 1;
        if (match && match.credits && playerId in match.credits && cost > 0) {
            const totalCost = cost * count;
            if (match.credits[playerId] < totalCost) {
                return { ...base, ok: false, affectedIds: [], reason: "insufficient_credits" };
            }
            addCredits(match, playerId, -totalCost);
        }
        const event = {
            type: COMMAND_TYPES.BUILD,
            tick,
            playerId,
            itemId: payload.itemId,
            category: payload.category,
            count,
            buildingId: payload.buildingId ?? null,
            cost
        };
        emit(event);
        return {
            ...base,
            ok: true,
            affectedIds: payload.buildingId ? [payload.buildingId] : [],
            details: event
        };
    }

    case COMMAND_TYPES.CANCEL_BUILD: {
        const event = {
            type: COMMAND_TYPES.CANCEL_BUILD,
            tick,
            playerId,
            itemId: payload.itemId,
            count: payload.count ?? 1,
            buildingId: payload.buildingId ?? null
        };
        emit(event);
        return {
            ...base,
            ok: true,
            affectedIds: payload.buildingId ? [payload.buildingId] : [],
            details: event
        };
    }

    case COMMAND_TYPES.PLACE_BUILDING: {
        const event = {
            type: COMMAND_TYPES.PLACE_BUILDING,
            tick,
            playerId,
            buildingType: payload.buildingType,
            x: payload.x,
            y: payload.y,
            tileX: payload.tileX ?? null,
            tileY: payload.tileY ?? null,
            ...(payload.facing !== undefined && { facing: payload.facing }),
            ...(payload.buildingId !== undefined && { buildingId: payload.buildingId }),
            ...(payload.facing !== undefined && { facing: payload.facing }),
            ...(Array.isArray(payload.placements) && payload.placements.length > 0 && { placements: payload.placements }),
            cost: payload.cost ?? 0
        };
        emit(event);
        return { ...base, ok: true, affectedIds: [], details: event };
    }

    case COMMAND_TYPES.UPGRADE_BUILDING:
    case COMMAND_TYPES.DIG_DEEPER:
    case COMMAND_TYPES.BUILD_LINE:
    case COMMAND_TYPES.PLACE_WALL_SPAN:
    case COMMAND_TYPES.SET_LINE:
    case COMMAND_TYPES.RESEARCH_TIER:
    case COMMAND_TYPES.CANCEL_RESEARCH: {
        const event = { type: command.type, tick, playerId, ...payload };
        emit(event);
        return { ...base, ok: true, affectedIds: payload.buildingId ? [payload.buildingId] : [], details: event };
    }

    case COMMAND_TYPES.SELL: {
        const entity = world.getEntityById(payload.entityId);
        if (!entity || !entity.active || entity.destroyed) {
            return { ...base, ok: false, affectedIds: [], reason: "entity_not_found" };
        }
        if (!checkOwnership(entity, playerId, enforceOwnership)) {
            return { ...base, ok: false, affectedIds: [], reason: "not_owner" };
        }
        const building = entity.getComponent(BuildingComponent);
        if (!building || !building.sellable) {
            return { ...base, ok: false, affectedIds: [], reason: "not_sellable" };
        }
        // In a match the building sinks first, and its base gets materials back (BuildingProgressSystem)
        if (sellBuilding) {
            if (!sellBuilding(entity)) return { ...base, ok: false, affectedIds: [], reason: "not_sellable" };
            emit({ type: COMMAND_TYPES.SELL, tick, playerId, entityId: entity.id });
            return { ...base, ok: true, affectedIds: [entity.id], details: {} };
        }
        const owner = getEntityOwner(entity);
        const refund = Math.floor((building.cost || 0) * sellRefundRate);
        if (match && match.credits && owner && owner in match.credits && refund > 0) {
            addCredits(match, owner, refund);
        }
        entity.active = false;
        const event = { type: COMMAND_TYPES.SELL, tick, playerId, entityId: entity.id, refund };
        emit(event);
        return { ...base, ok: true, affectedIds: [entity.id], details: { refund } };
    }

    case COMMAND_TYPES.REPAIR: {
        const entity = world.getEntityById(payload.entityId);
        if (!entity || !entity.active || entity.destroyed) {
            return { ...base, ok: false, affectedIds: [], reason: "entity_not_found" };
        }
        if (!checkOwnership(entity, playerId, enforceOwnership)) {
            return { ...base, ok: false, affectedIds: [], reason: "not_owner" };
        }
        const health = entity.getComponent(HealthComponent);
        if (!health || health.isDead) {
            return { ...base, ok: false, affectedIds: [], reason: "not_repairable" };
        }
        const enabled = payload.enabled === undefined ? true : Boolean(payload.enabled);
        const building = entity.getComponent(BuildingComponent);
        if (building) {
            building.repairing = enabled;
        }
        const event = { type: COMMAND_TYPES.REPAIR, tick, playerId, entityId: entity.id, enabled };
        emit(event);
        return { ...base, ok: true, affectedIds: [entity.id], details: { enabled } };
    }

    case COMMAND_TYPES.BURN_COAL: {
        const entity = world.getEntityById(payload.entityId);
        const building = entity?.getComponent(BuildingComponent);
        if (!building || !entity.active || entity.destroyed) {
            return { ...base, ok: false, affectedIds: [], reason: "entity_not_found" };
        }
        if (!checkOwnership(entity, playerId, enforceOwnership)) {
            return { ...base, ok: false, affectedIds: [], reason: "not_owner" };
        }
        if (!lookupBuildingDef(context.buildingDefs, building.buildingType)?.dirtyCoal) {
            return { ...base, ok: false, affectedIds: [], reason: "no_dirty_coal" };
        }
        building.burnsDirtyCoal = payload.enabled;
        emit({ type: COMMAND_TYPES.BURN_COAL, tick, playerId, entityId: entity.id, enabled: payload.enabled });
        return { ...base, ok: true, affectedIds: [entity.id], details: { enabled: payload.enabled } };
    }

    case COMMAND_TYPES.SET_RALLY: {
        const entities = resolveEntities(world, payload.entityIds, playerId, enforceOwnership);
        const clearing = payload.x === null && payload.y === null;
        const affectedIds = [];
        for (const entity of entities) {
            const cmdComp = entity.getComponent(CommandComponent);
            if (!cmdComp) continue;
            cmdComp.rallyPoint = clearing ? null : { x: payload.x, y: payload.y };
            affectedIds.push(entity.id);
        }
        if (affectedIds.length > 0) {
            emit({ type: COMMAND_TYPES.SET_RALLY, tick, playerId, entityIds: [...affectedIds], x: payload.x, y: payload.y });
        }
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.HARVEST: {
        const entities = resolveEntities(world, payload.entityIds, playerId, enforceOwnership);
        const affectedIds = [];
        const targetEntity = payload.targetId ? world.getEntityById(payload.targetId) : null;
        const hasValidTarget = Boolean((targetEntity && targetEntity.active) || (isFiniteNum(payload.x) && isFiniteNum(payload.y)));
        for (const entity of entities) {
            if (!hasValidTarget) continue;
            if (deferOrderIfPanicking(entity, type, payload)) {
                affectedIds.push(entity.id);
                continue;
            }
            const ai = entity.getComponent(AIComponent);
            const movement = entity.getComponent(MovementComponent);
            const cmdComp = entity.getComponent(CommandComponent);
            clearWorkVehiclePark(entity);
            const unit = entity.getComponent(UnitComponent);
            const harv = entity.getComponent(HarvesterComponent);
            const mt = entity.getComponent(MetalTruckComponent);
            if (world.chemicalResidueSystem?.burnsCrystal(entity)) {
                // To somebody with a flamethrower it means: burn the crystals there
                const at = targetEntity?.active ? targetEntity.getComponent(TransformComponent) : payload;
                cmdComp?.issueCommand("harvest", { x: at.x, y: at.y }, payload.queued);
                if (ai) {
                    Object.assign(ai, { isOnOrders: false, escortTargetId: null, patrolLegs: null });
                    ai.setPost({ x: at.x, y: at.y }); // or it goes back to where it was sent before
                }
                affectedIds.push(entity.id);
                continue;
            }
            if (ai) ai.behaviorType = "harvest";
            if (targetEntity && targetEntity.active) {
                const tPos = targetEntity.getComponent(TransformComponent);
                const tBldg = targetEntity.getComponent(BuildingComponent);
                const tRes = targetEntity.getComponent(ResourceNodeComponent);
                const isRefinery = Boolean(tBldg && !tBldg.constructing && tBldg.isDropoff);
                if (isRefinery) {
                    // Explicit click on a refinery unloads immediately, even if half full!
                    if (harv) {
                        harv.homeRefineryId = targetEntity.id;
                        harv.refineryChosen = true;
                        harv.targetResourceNode = null;
                        harv.state = "returning";
                    }
                    if (mt) {
                        mt.homeRefineryId = targetEntity.id;
                        mt.refineryChosen = true;
                        mt.targetExtractorId = null;
                        mt.state = "returning";
                    }
                    if (unit) unit.workOrder = { mode: "unload", targetId: targetEntity.id };
                } else if (tRes && harv) {
                    harv.targetResourceNode = tRes;
                    harv.state = "moving_to_resource";
                    if (unit) unit.workOrder = { mode: "harvest", targetId: targetEntity.id };
                } else if (targetEntity.hasComponent(MobileMineComponent) && mt) {
                    mt.targetExtractorId = targetEntity.id;
                    mt.state = "moving_to_mine";
                    if (unit) unit.workOrder = { mode: "mine", targetId: targetEntity.id };
                } else if (unit) {
                    unit.workOrder = { mode: "work", targetId: targetEntity.id };
                }
                if (movement && tPos) movement.setTarget(tPos.x, tPos.y);
                if (cmdComp) cmdComp.issueCommand("harvest", { targetId: targetEntity.id }, payload.queued);
            } else {
                if (unit) unit.workOrder = { mode: "area", x: payload.x, y: payload.y };
                if (movement) movement.setTarget(payload.x, payload.y);
                if (cmdComp) cmdComp.issueCommand("harvest", { x: payload.x, y: payload.y }, payload.queued);
            }
            affectedIds.push(entity.id);
        }
        return { ...base, ok: affectedIds.length > 0, affectedIds };
    }

    case COMMAND_TYPES.SET_AUTO_WORK: {
        const affectedIds = [];
        const enabled = Boolean(payload.enabled);
        if (payload.unitType) {
            const side = payload.faction || playerId;
            setKindAutoWork(context?.match, side, payload.unitType, enabled);
        }
        if (Array.isArray(payload.entityIds) && payload.entityIds.length > 0) {
            for (const entity of resolveEntities(world, payload.entityIds, playerId, enforceOwnership)) {
                const u = entity.getComponent(UnitComponent);
                if (u) {
                    u.autoWorkEnabled = enabled;
                    if (!enabled) u.waitReason = "auto-off";
                    else if (u.waitReason === "auto-off") u.waitReason = null;
                }
                affectedIds.push(entity.id);
            }
        }
        return { ...base, ok: affectedIds.length > 0 || Boolean(payload.unitType), affectedIds };
    }

    case COMMAND_TYPES.DEPLOY: {
        const entities = resolveEntities(world, payload.entityIds, playerId, enforceOwnership);
        const affectedIds = [];
        const executedIds = [];
        for (const entity of entities) {
            if (deferOrderIfPanicking(entity, type, payload)) {
                affectedIds.push(entity.id);
                continue;
            }
            const cmdComp = entity.getComponent(CommandComponent);
            const deployTarget = {
                deployed: payload.deployed,
                ...(Number.isInteger(payload.tx) && Number.isInteger(payload.ty) ? { tx: payload.tx, ty: payload.ty } : {})
            };
            if (cmdComp) {
                cmdComp.issueCommand("deploy", deployTarget, Boolean(payload.queued));
            }
            if (!payload.queued) {
                entity.deployed = payload.deployed;
            }
            affectedIds.push(entity.id);
            executedIds.push(entity.id);
        }
        const event = {
            type: COMMAND_TYPES.DEPLOY,
            tick,
            playerId,
            entityIds: executedIds,
            deployed: payload.deployed
        };
        if (executedIds.length > 0) emit(event);
        return { ...base, ok: affectedIds.length > 0, affectedIds, details: event };
    }

    case COMMAND_TYPES.SUPERWEAPON: {
        const sw = world?.superweaponSystem ?? context.superweaponSystem ?? null;
        if (sw && typeof sw.fire === "function") {
            const res = sw.fire(playerId, { weaponId: payload.weaponId, x: payload.x, y: payload.y });
            if (!res?.ok) {
                return { ...base, ok: false, affectedIds: [], reason: res?.reason ?? "superweapon_refused" };
            }
            const event = {
                type: COMMAND_TYPES.SUPERWEAPON,
                tick,
                playerId,
                weaponId: res.weaponId ?? payload.weaponId,
                x: res.targetX ?? payload.x,
                y: res.targetY ?? payload.y,
                strikeId: res.strikeId
            };
            emit(event);
            return { ...base, ok: true, affectedIds: [], details: event };
        }
        const event = {
            type: COMMAND_TYPES.SUPERWEAPON,
            tick,
            playerId,
            weaponId: payload.weaponId,
            x: payload.x,
            y: payload.y
        };
        emit(event);
        return { ...base, ok: true, affectedIds: [], details: event };
    }

    case COMMAND_TYPES.TRADE_RESOURCES: {
        if (!match) {
            return { ...base, ok: false, affectedIds: [], reason: "missing_match" };
        }
        const count = payload.count ?? 1;
        const ratio = getFactionTradeRatio(world, playerId, { buildingDefs: context.buildingDefs });
        const required = ratio * count;
        const bases = basesOf(match, playerId);
        const targetBase = (payload.baseId ? bases.find((b) => b.id === payload.baseId) : null) ?? bases[0] ?? null;
        const ok = atBase(match, playerId, targetBase, (stock) => {
            const pool = getFactionResources(stock, playerId);
            if ((pool[payload.giveType] || 0) < required) return false;
            for (let i = 0; i < count; i++) {
                tradeFactionResources(stock, playerId, payload.giveType, payload.receiveType, ratio);
            }
            return true;
        });
        const details = {
            giveType: payload.giveType,
            receiveType: payload.receiveType,
            count,
            ratio,
            required,
            ...(targetBase ? { baseId: targetBase.id } : {})
        };
        if (!ok) {
            return { ...base, ok: false, affectedIds: [], reason: "insufficient_resources", details };
        }
        emit({ type: COMMAND_TYPES.TRADE_RESOURCES, tick, playerId, ...details });
        return { ...base, ok: true, affectedIds: [], details };
    }

    case COMMAND_TYPES.CONVERT_ENERGY: {
        if (!match) {
            return { ...base, ok: false, affectedIds: [], reason: "missing_match" };
        }
        const bases = basesOf(match, playerId);
        const targetBase = (payload.baseId ? bases.find((b) => b.id === payload.baseId) : null) ?? bases[0] ?? null;
        const details = {
            mode: payload.mode,
            ...(targetBase ? { baseId: targetBase.id } : {})
        };
        // Diesel burns in a power plant, so one has to run
        if (!world || runningPowerOf(world.entities, playerId, context.buildingDefs).dirty <= 0) {
            return { ...base, ok: false, affectedIds: [], reason: "no_dirty_plant", details };
        }
        const ok = atBase(match, playerId, targetBase, (stock) => burnFactionDiesel(stock, playerId));
        if (!ok) {
            return { ...base, ok: false, affectedIds: [], reason: "insufficient_resources", details };
        }
        emit({ type: COMMAND_TYPES.CONVERT_ENERGY, tick, playerId, ...details });
        return { ...base, ok: true, affectedIds: [], details };
    }

    case COMMAND_TYPES.SURRENDER: {
        if (!match && !world) {
            return { ...base, ok: false, affectedIds: [], reason: "missing_match" };
        }
        const res = surrenderSide(commandSide, { match, world, buildingDefs: context.buildingDefs, onVisualChange: context.onVisualChange });
        if (!res.ok) {
            return { ...base, ok: false, affectedIds: [], reason: res.reason };
        }
        const details = { faction: commandSide, destroyedIds: res.destroyedIds, retiredIds: res.retiredIds };
        emit({ type: COMMAND_TYPES.SURRENDER, tick, playerId: commandSide, ...details });
        return { ...base, ok: true, affectedIds: res.retiredIds, details };
    }

    case COMMAND_TYPES.CAPTURE: {
        const target = world.getEntityById(payload.targetId);
        const engineers = resolveEntities(world, payload.entityIds, playerId, enforceOwnership)
            .filter((entity) => isEngineerEntity(entity, context.unitDefs) && (!enforceOwnership || sideOf(entity) === commandSide));
        const captorDesc = engineers[0] ?? { playerId: commandSide, faction: commandSide, team: null };
        if (!isCapturableBuilding(target, captorDesc)) {
            return { ...base, ok: false, affectedIds: [], reason: "target_not_capturable" };
        }
        if (engineers.length === 0) {
            return { ...base, ok: false, affectedIds: [], reason: "no_engineers" };
        }
        const tPos = target.getComponent(TransformComponent);
        const affectedIds = [];
        for (const eng of engineers) {
            const cmdComp = eng.getComponent(CommandComponent);
            const move = eng.getComponent(MovementComponent);
            if (cmdComp) cmdComp.issueCommand(COMMAND_TYPES.CAPTURE, { targetId: target.id, x: tPos?.x ?? 0, y: tPos?.y ?? 0 }, Boolean(payload.queued));
            if (move && tPos) move.setTarget(tPos.x, tPos.y);
            affectedIds.push(eng.id);
        }
        emit({ type: COMMAND_TYPES.CAPTURE, tick, playerId: commandSide, targetId: target.id, affectedIds });
        return { ...base, ok: true, affectedIds, details: { targetId: target.id } };
    }

    case COMMAND_TYPES.LAY_MINE: {
        const layers = resolveEntities(world, payload.entityIds, playerId, enforceOwnership)
            .filter((entity) => isMineLayerSaboteur(entity) && (!enforceOwnership || sideOf(entity) === commandSide));
        if (layers.length === 0) {
            return { ...base, ok: false, affectedIds: [], reason: "no_mine_layers" };
        }
        const affectedIds = [];
        for (const layer of layers) {
            const cmdComp = layer.getComponent(CommandComponent);
            const move = layer.getComponent(MovementComponent);
            if (cmdComp) cmdComp.issueCommand(COMMAND_TYPES.LAY_MINE, { x: payload.x, y: payload.y }, Boolean(payload.queued));
            if (move) move.setTarget(payload.x, payload.y);
            affectedIds.push(layer.id);
        }
        emit({ type: COMMAND_TYPES.LAY_MINE, tick, playerId: commandSide, x: payload.x, y: payload.y, affectedIds });
        return { ...base, ok: true, affectedIds, details: { x: payload.x, y: payload.y } };
    }

    case COMMAND_TYPES.CLEAR_MINE: {
        const target = world.getEntityById(payload.targetId);
        if (!isMineEntity(target)) {
            return { ...base, ok: false, affectedIds: [], reason: "target_not_mine" };
        }
        const clearers = resolveEntities(world, payload.entityIds, playerId, enforceOwnership)
            .filter((entity) => isMineClearerUnit(entity) && (!enforceOwnership || sideOf(entity) === commandSide));
        if (clearers.length === 0) {
            return { ...base, ok: false, affectedIds: [], reason: "no_mine_clearers" };
        }
        const tPos = target.getComponent(TransformComponent);
        const affectedIds = [];
        for (const clearer of clearers) {
            if (!areSidesEnemies(sideOf(target), sideOf(clearer), world)) continue;
            const cmdComp = clearer.getComponent(CommandComponent);
            const move = clearer.getComponent(MovementComponent);
            if (cmdComp) cmdComp.issueCommand(COMMAND_TYPES.CLEAR_MINE, { targetId: target.id, x: tPos?.x ?? 0, y: tPos?.y ?? 0 }, Boolean(payload.queued));
            if (move && tPos) move.setTarget(tPos.x, tPos.y);
            affectedIds.push(clearer.id);
        }
        if (affectedIds.length === 0) {
            return { ...base, ok: false, affectedIds: [], reason: "not_enemy_mine" };
        }
        emit({ type: COMMAND_TYPES.CLEAR_MINE, tick, playerId: commandSide, targetId: target.id, affectedIds });
        return { ...base, ok: true, affectedIds, details: { targetId: target.id } };
    }

    case COMMAND_TYPES.LOAD_TRANSPORT: {
        const target = world.getEntityById(payload.targetId);
        const transport = target?.getComponent?.(TransportComponent);
        const tHealth = target?.getComponent?.(HealthComponent);
        const tPos = target?.getComponent?.(TransformComponent);
        if (!target || !target.active || target.destroyed || !transport || tHealth?.isDead || !tPos) {
            return { ...base, ok: false, affectedIds: [], reason: "target_not_transport" };
        }
        if (enforceOwnership && sideOf(target) !== commandSide) {
            return { ...base, ok: false, affectedIds: [], reason: "not_owner" };
        }
        const candidates = resolveEntities(world, payload.entityIds, playerId, enforceOwnership)
            .filter((entity) => canCarryUnit(target, entity, context.unitDefs, world));
        if (candidates.length === 0) {
            return { ...base, ok: false, affectedIds: [], reason: "no_eligible_passengers" };
        }
        if (world.airLiftSystem?.handles(target)) {
            const calm = candidates.filter((entity) => !deferOrderIfPanicking(entity, type, payload));
            if (calm.length === 0) return { ...base, ok: true, affectedIds: candidates.map(({ id }) => id) };
            const result = world.airLiftSystem.orderFetch(target, calm);
            if (result.ok) emit({ type: COMMAND_TYPES.LOAD_TRANSPORT, tick, playerId: commandSide, targetId: target.id, affectedIds: result.affectedIds, boardedIds: [] });
            return { ...base, ...result, details: { targetId: target.id, boardedIds: [] } };
        }
        const tileSize = context.tileSize ?? DEFAULT_TILE_SIZE;
        const loadRadiusPx = (transport.loadRadiusTiles || DEFAULT_LOAD_RADIUS_TILES) * tileSize;
        const affectedIds = [];
        const boardedIds = [];
        for (const entity of candidates) {
            if (deferOrderIfPanicking(entity, type, payload)) {
                affectedIds.push(entity.id);
                continue;
            }
            const pos = entity.getComponent(TransformComponent);
            const dist = pos ? Math.hypot(pos.x - tPos.x, pos.y - tPos.y) : Infinity;
            if (dist <= loadRadiusPx && transport.hasRoom()) {
                const res = boardPassenger(world, target, entity, { unitDefs: context.unitDefs });
                if (res.ok) {
                    boardedIds.push(entity.id);
                    affectedIds.push(entity.id);
                    continue;
                }
            }
            const cmdComp = entity.getComponent(CommandComponent);
            const move = entity.getComponent(MovementComponent);
            if (cmdComp) cmdComp.issueCommand(COMMAND_TYPES.LOAD_TRANSPORT, { targetId: target.id }, Boolean(payload.queued));
            if (move) move.setTarget(tPos.x, tPos.y);
            affectedIds.push(entity.id);
        }
        const details = { targetId: target.id, boardedIds };
        emit({ type: COMMAND_TYPES.LOAD_TRANSPORT, tick, playerId: commandSide, affectedIds, ...details });
        return { ...base, ok: affectedIds.length > 0, affectedIds, details };
    }

    case COMMAND_TYPES.LAND: { // helicopters only: planes need a runway, and an airship a mast (U83)
        const helicopters = resolveEntities(world, payload.entityIds, playerId, enforceOwnership)
            .filter((entity) => canLand(entity) && world.airLiftSystem?.handles(entity));
        if (helicopters.length === 0) return { ...base, ok: false, affectedIds: [], reason: "no_helicopters" };
        const affectedIds = [];
        let reason = null;
        for (const entity of helicopters) {
            const landing = world.airLiftSystem.orderLand(entity, { x: payload.x, y: payload.y }, Boolean(payload.queued));
            if (landing.ok) affectedIds.push(entity.id);
            else reason = landing.reason;
        }
        if (affectedIds.length === 0) return { ...base, ok: false, affectedIds, reason };
        emit({ type: COMMAND_TYPES.LAND, tick, playerId: commandSide, affectedIds, x: payload.x, y: payload.y });
        return { ...base, ok: true, affectedIds };
    }

    case COMMAND_TYPES.UNLOAD_TRANSPORT: {
        const transports = resolveEntities(world, payload.entityIds, playerId, enforceOwnership)
            .filter((entity) => {
                const t = entity.getComponent?.(TransportComponent);
                return Boolean(t && (t.passengerIds.length > 0 || (payload.queued && t.lift?.job === "fetch")));
            });
        if (transports.length === 0) {
            return { ...base, ok: false, affectedIds: [], reason: "no_loaded_transports" };
        }
        const tileSize = context.tileSize ?? DEFAULT_TILE_SIZE;
        const hasPoint = isFiniteNum(payload.x) && isFiniteNum(payload.y);
        const nav = context.pathfindingSystem?.nav ?? null;
        const affectedIds = [];
        const unloadedIds = [];
        let noPlace = null;
        for (const entity of transports) {
            const transport = entity.getComponent(TransportComponent);
            const tPos = entity.getComponent(TransformComponent);
            if (!transport || !tPos) continue;
            if (world.airLiftSystem?.handles(entity)) {
                const landing = world.airLiftSystem.orderUnload(entity, hasPoint ? { x: payload.x, y: payload.y } : null, Boolean(payload.queued));
                if (landing.ok) affectedIds.push(entity.id);
                else noPlace = landing.reason;
                continue;
            }
            const unloadRadiusPx = (transport.unloadRadiusTiles || DEFAULT_UNLOAD_RADIUS_TILES) * tileSize;
            const dist = hasPoint ? Math.hypot(payload.x - tPos.x, payload.y - tPos.y) : 0;
            if (!hasPoint || dist <= unloadRadiusPx) {
                const res = unloadPassengers(world, entity, {
                    targetX: hasPoint ? payload.x : tPos.x,
                    targetY: hasPoint ? payload.y : tPos.y,
                    nav,
                    tileSize
                });
                unloadedIds.push(...res.unloadedIds);
                affectedIds.push(entity.id);
            } else {
                transport.unloadTarget = { x: payload.x, y: payload.y };
                const cmdComp = entity.getComponent(CommandComponent);
                const move = entity.getComponent(MovementComponent);
                if (cmdComp) cmdComp.issueCommand(COMMAND_TYPES.UNLOAD_TRANSPORT, { x: payload.x, y: payload.y }, Boolean(payload.queued));
                if (move) move.setTarget(payload.x, payload.y);
                affectedIds.push(entity.id);
            }
        }
        if (affectedIds.length === 0 && noPlace) return { ...base, ok: false, affectedIds, reason: noPlace };
        const details = { unloadedIds, ...(hasPoint ? { x: payload.x, y: payload.y } : {}) };
        emit({ type: COMMAND_TYPES.UNLOAD_TRANSPORT, tick, playerId: commandSide, affectedIds, ...details });
        return { ...base, ok: affectedIds.length > 0, affectedIds, details };
    }

    case COMMAND_TYPES.WAVE_LANDING: {
        const waveSystem = context.waveLandingSystem ?? null;
        if (payload.mode === WAVE_MODES.CANCEL) {
            if (waveSystem) {
                const theirs = waveSystem.operations.find(({ id }) => id === payload.operationId);
                if (theirs && theirs.side !== commandSide) return { ...base, ok: false, affectedIds: [], reason: "not_found" };
                const res = waveSystem.cancelOperation(payload.operationId);
                return { ...base, ok: res.ok, affectedIds: [], reason: res.reason };
            }
            const op = Array.isArray(match?.waveLandings)
                ? match.waveLandings.find((o) => o.id === payload.operationId)
                : null;
            const res = cancelWaveLandingOperation(op);
            return { ...base, ok: res.ok, affectedIds: [], reason: res.reason };
        }
        if (enforceOwnership) {
            const mine = (ids) => resolveEntities(world, ids, playerId, true).map(({ id }) => id);
            for (const name of ["craftIds", "escortIds", "helicopterIds"]) if (payload[name]) payload[name] = mine(payload[name]);
            if (payload.craftIds.length === 0) return { ...base, ok: false, affectedIds: [], reason: "no_craft" };
        }
        const op = createWaveLandingOperation(payload, {
            world,
            unitDefs: context.unitDefs ?? null,
            simTimeMs: world?.simTimeMs ?? 0,
            side: commandSide,
            id: payload.operationId || `wave_${commandSide}_${tick}_${seq}`
        });
        if (waveSystem) {
            waveSystem.addOperation(op);
        } else if (match) {
            if (!Array.isArray(match.waveLandings)) match.waveLandings = [];
            match.waveLandings.push(op);
        }
        return { ...base, ok: true, affectedIds: [...op.craftIds, ...op.unitIds], operationId: op.id };
    }

    case COMMAND_TYPES.SEA_ROUTE: {
        if (!context.startSeaRoute) return { ...base, ok: false, affectedIds: [], reason: "missing_context" };
        const craftIds = resolveEntities(world, payload.entityIds, playerId, enforceOwnership).map(({ id }) => id);
        const { ok, reason } = context.startSeaRoute({ side: commandSide, craftIds, depotId: payload.depotId });
        return { ...base, ok, affectedIds: ok ? craftIds : [], ...(reason && { reason }) };
    }

    case COMMAND_TYPES.POST_DEFEAT_CHOICE: {
        if (!match) {
            return { ...base, ok: false, affectedIds: [], reason: "missing_match" };
        }
        if (payload.role === "helping") {
            const allies = getLivingAllies(match, world, commandSide, { buildingDefs: context.buildingDefs, unitDefs: context.unitDefs });
            if (allies.length === 0) {
                return { ...base, ok: false, affectedIds: [], reason: "no_living_allies" };
            }
        }
        if (!match.postDefeatRoles) match.postDefeatRoles = {};
        match.postDefeatRoles[commandSide] = payload.role;
        const details = { side: commandSide, role: payload.role };
        if (typeof context.onPostDefeatChoice === "function") context.onPostDefeatChoice(details);
        emit({ type: COMMAND_TYPES.POST_DEFEAT_CHOICE, tick, playerId: commandSide, ...details });
        return { ...base, ok: true, affectedIds: [], details };
    }

    case COMMAND_TYPES.SET_MAP_MARK: {
        if (!match) {
            return { ...base, ok: false, affectedIds: [], reason: "missing_match" };
        }
        const playerObj = match.players?.find((p) => p && (p.id === commandSide || (!p.id && p.faction === commandSide))) || null;
        const nowMs = Math.trunc(world?.simTimeMs ?? 0);
        if (!Array.isArray(match.mapMarks)) match.mapMarks = [];
        const id = Math.trunc(match.nextMapMarkId || 1);
        match.nextMapMarkId = id + 1;
        const mark = {
            id,
            side: commandSide,
            team: playerObj?.team ?? null,
            x: Math.round(payload.x),
            y: Math.round(payload.y),
            label: payload.label ? String(payload.label).slice(0, 32) : "Mark",
            createdAtSimMs: nowMs,
            expiresAtSimMs: nowMs + MAP_MARK_DURATION_MS
        };
        match.mapMarks.push(mark);
        if (match.mapMarks.length > MAX_MAP_MARKS) {
            match.mapMarks.splice(0, match.mapMarks.length - MAX_MAP_MARKS);
        }
        if (typeof context.onMapMark === "function") context.onMapMark(mark);
        emit({ type: COMMAND_TYPES.SET_MAP_MARK, tick, playerId: commandSide, mark });
        return { ...base, ok: true, affectedIds: [], details: { mark } };
    }
    case COMMAND_TYPES.CIVILIAN_ORDER: {
        if (!match) {
            return { ...base, ok: false, affectedIds: [], reason: "missing_match" };
        }
        const simSec = Number.isFinite(Number(payload.simSec))
            ? Number(payload.simSec)
            : (world?.simTimeMs || 0) / 1000;
        const applied = applyCivilianOrder(match, payload, {
            simSec,
            tileMap: context.tileMap || match?.tileMap || null
        });
        if (!applied.ok) {
            return { ...base, ok: false, affectedIds: [], reason: applied.reason };
        }
        emit({ type: COMMAND_TYPES.CIVILIAN_ORDER, tick, playerId: CIVILIAN_SIDE_ID, ...applied });
        return { ...base, ok: true, affectedIds: [], details: applied };
    }
    case COMMAND_TYPES.TOWN_RESEARCH: {
        const town = (match?.neutralTowns || []).find((t) => t && t.id === payload.townId);
        if (!town) {
            return { ...base, ok: false, affectedIds: [], reason: "town_not_found" };
        }
        const techState = getOwnerTechState(match, town);
        const ownerTowns = town.owner
            ? (match.neutralTowns || []).filter((t) => t && t.owner === town.owner)
            : [town];
        const res = startOrQueuePlan(techState, payload.planId, ownerTowns, {
            queue: Boolean(payload.queue),
            switchActive: Boolean(payload.switchActive)
        });
        if (!res.ok) {
            return { ...base, ok: false, affectedIds: [], reason: res.reason, details: res };
        }
        emit({ type: COMMAND_TYPES.TOWN_RESEARCH, tick, playerId, townId: town.id, planId: payload.planId, ...res });
        return { ...base, ok: true, affectedIds: [], details: res };
    }
    case COMMAND_TYPES.TOWN_REQUEST_ACTION: {
        const simSec = (world?.simTimeMs || 0) / 1000;
        const res = applyTownRequestCommand(match, payload, { playerId, simSec, rules: context.rules });
        if (!res.ok) {
            return { ...base, ok: false, affectedIds: [], reason: res.reason, details: res };
        }
        emit({ type: COMMAND_TYPES.TOWN_REQUEST_ACTION, tick, playerId, townId: payload.townId, ...res });
        return { ...base, ok: true, affectedIds: [], details: res };
    }

    case COMMAND_TYPES.CONVERT_VEHICLE: {
        const conv = world?.vehicleConversionSystem;
        const affectedIds = [];
        const details = [];
        let sawSoldierAmmo = false;
        for (const id of payload.entityIds || []) {
            const entity = world.getEntityById?.(id);
            if (!entity || !entity.active || entity.destroyed) continue;
            if (enforceOwnership && sideOf(entity) !== commandSide) continue;
            if (payload.ammoMode && supportsSoldierAmmoModes(entity)) {
                sawSoldierAmmo = true;
                if (setSoldierAmmoMode(entity, payload.ammoMode)) {
                    affectedIds.push(id);
                    details.push({ id, ammoMode: payload.ammoMode });
                }
                continue;
            }
            if (!conv) continue;
            if (payload.ammoMode) {
                const ok = conv.setMortarAmmoMode(entity, payload.ammoMode);
                if (ok) {
                    affectedIds.push(id);
                    details.push({ id, ammoMode: payload.ammoMode });
                }
            } else if (payload.kitId) {
                const res = conv.startConversion(entity, payload.kitId);
                if (res.ok) {
                    affectedIds.push(id);
                    details.push({ id, ...res });
                }
            }
        }
        if (!conv && !sawSoldierAmmo) {
            return { ...base, ok: false, affectedIds: [], reason: "missing_conversion_system" };
        }
        if (affectedIds.length === 0) {
            return { ...base, ok: false, affectedIds: [], reason: "no_eligible_vehicles" };
        }
        emit({ type: COMMAND_TYPES.CONVERT_VEHICLE, tick, playerId: commandSide, affectedIds, kitId: payload.kitId, ammoMode: payload.ammoMode });
        return { ...base, ok: true, affectedIds, details };
    }

    case COMMAND_TYPES.DEFENCE_ORDER: {
        const affectedIds = [];
        const details = [];
        for (const id of payload.entityIds || []) {
            const entity = world.getEntityById?.(id);
            if (!entity || !entity.active || entity.destroyed) continue;
            if (enforceOwnership && sideOf(entity) !== commandSide) continue;
            const b = entity.getComponent?.(BuildingComponent);
            const combat = entity.getComponent?.(CombatComponent);
            const pos = entity.getComponent?.(TransformComponent);
            if (!b) continue;

            if (payload.order === "hold_fire") {
                b.holdFire = true;
                b.bombardSpot = null;
                b.salvoRemaining = 0;
                if (combat) combat.target = null;
                affectedIds.push(id);
                details.push({ id, order: "hold_fire" });
            } else if (payload.order === "free_fire") {
                b.holdFire = false;
                b.bombardSpot = null;
                affectedIds.push(id);
                details.push({ id, order: "free_fire" });
            } else if (payload.order === "bombard") {
                if (!combat || !pos || b.crewEmpty) continue;
                const halfW = (b.footprintWidth || 0) / 2;
                const halfH = (b.footprintHeight || 0) / 2;
                const dx = Math.max(0, Math.abs(payload.x - pos.x) - halfW);
                const dy = Math.max(0, Math.abs(payload.y - pos.y) - halfH);
                const dist = Math.hypot(dx, dy);
                if (dist > combat.range || dist < (combat.minRange || 0)) continue;
                b.holdFire = false;
                b.bombardSpot = { x: Math.round(payload.x), y: Math.round(payload.y) };
                if (combat) combat.target = null;
                affectedIds.push(id);
                details.push({ id, order: "bombard", x: b.bombardSpot.x, y: b.bombardSpot.y });
            } else if (payload.order === "shell_mode") {
                if (!isShellModeUnlocked(payload.shellMode, b, { ...(context.rules ?? world?.rules), ...(world?.smokeSystem ? { smokeShellsEnabled: true } : {}) })) continue;
                b.shellMode = payload.shellMode;
                affectedIds.push(id);
                details.push({ id, order: "shell_mode", shellMode: b.shellMode });
            } else if (payload.order === "reman") {
                if (!b.crewEmpty || !(b.crewMaxHealth > 0)) continue;
                const def = lookupBuildingDef(context.buildingDefs, b.buildingType);
                const price = remanCostOf(b, def);
                const owner = sideOf(entity) || commandSide;
                if (match) {
                    const useRecipe = Object.keys(price.costs).length > 0 && match.resources?.[owner];
                    if (useRecipe) {
                        const pool = getFactionResources(match, owner);
                        const canAfford = Object.entries(price.costs).every(([res, amt]) => (Number(pool[res]) || 0) >= amt);
                        if (!canAfford) continue;
                        for (const [res, amt] of Object.entries(price.costs)) {
                            addFactionResource(match, owner, res, -amt);
                        }
                    } else if (price.credits > 0 && match.credits) {
                        if ((Number(match.credits[owner]) || 0) < price.credits) continue;
                        addCredits(match, owner, -price.credits);
                    }
                }
                b.crewEmpty = false;
                b.crewHealth = b.crewMaxHealth;
                affectedIds.push(id);
                details.push({ id, order: "reman", price });
            }
        }
        if (affectedIds.length === 0) {
            return { ...base, ok: false, affectedIds: [], reason: "no_eligible_defences" };
        }
        emit({ type: COMMAND_TYPES.DEFENCE_ORDER, tick, playerId: commandSide, affectedIds, order: payload.order, shellMode: payload.shellMode });
        return { ...base, ok: true, affectedIds, details };
    }

    case COMMAND_TYPES.SET_BASE_LIGHTS: {
        if (!match) {
            return { ...base, ok: false, affectedIds: [], reason: "missing_match" };
        }
        const lightRules = context.rules?.dayNight ?? world?.dayNight?.rules ?? null;
        const tileSize = context.tileSize ?? world?.dayNight?.tileSize ?? DEFAULT_TILE_SIZE;
        const res = payload.townId
            ? setTownLightMode(match, commandSide, {
                townId: payload.townId,
                mode: payload.mode,
                rules: lightRules,
                world,
                enforceOwnership
            })
            : setBaseLightMode(match, commandSide, {
                baseId: payload.baseId ?? "all",
                mode: payload.mode,
                rules: lightRules
            });
        if (!res.ok) {
            return { ...base, ok: false, affectedIds: [], reason: res.reason };
        }
        if (world) {
            stepBaseLights(world, match, 0, {
                tileSize,
                rules: lightRules,
                towns: world.dayNight?.towns ?? []
            });
            world.dayNight?.refreshNow?.();
        }
        emit({ type: COMMAND_TYPES.SET_BASE_LIGHTS, tick, playerId: commandSide, ...res });
        return { ...base, ok: true, affectedIds: [], details: res };
    }

    case COMMAND_TYPES.HAND_OVER_STORES: {
        if (!match) {
            return { ...base, ok: false, affectedIds: [], reason: "missing_match" };
        }
        if (match.postDefeatRoles?.[commandSide] !== "helping") {
            return { ...base, ok: false, affectedIds: [], reason: "not_helping" };
        }
        const allies = getLivingAllies(match, world, commandSide, { buildingDefs: context.buildingDefs, unitDefs: context.unitDefs });
        if (allies.length === 0) {
            return { ...base, ok: false, affectedIds: [], reason: "no_living_allies" };
        }
        const targetSide = payload.toSide && allies.includes(payload.toSide) ? payload.toSide : allies[0];
        const fromPool = match.resources?.[commandSide];
        const transferred = {};
        let totalGoods = 0;
        if (fromPool) {
            const targetBase = basesOf(match, targetSide)[0] ?? null;
            for (const resId of STORED_IDS) {
                const amount = Math.max(0, Number(fromPool[resId]) || 0);
                if (amount <= 0) continue;
                atBase(match, targetSide, targetBase, (stock) => addFactionResource(stock, targetSide, resId, amount));
                fromPool[resId] = 0;
                transferred[resId] = amount;
                totalGoods += amount;
            }
            if (Array.isArray(match.bases?.[commandSide])) {
                for (const b of match.bases[commandSide]) {
                    if (b?.goods) {
                        for (const resId of STORED_IDS) b.goods[resId] = 0;
                    }
                }
            }
        }
        const credits = Math.max(0, Number(match.credits?.[commandSide]) || 0);
        if (credits > 0) {
            addCredits(match, targetSide, credits);
            addCredits(match, commandSide, -credits);
        }
        if (totalGoods <= 0 && credits <= 0) {
            return { ...base, ok: false, affectedIds: [], reason: "stores_empty" };
        }
        const details = { fromSide: commandSide, toSide: targetSide, transferred, credits };
        if (typeof context.onStoresHandedOver === "function") context.onStoresHandedOver(details);
        emit({ type: COMMAND_TYPES.HAND_OVER_STORES, tick, playerId: commandSide, ...details });
        return { ...base, ok: true, affectedIds: [], details };
    }

    default:
        return { ...base, ok: false, affectedIds: [], reason: `unhandled_command: ${String(type)}` };
    }
}

/**
 * Deterministic tick-scheduled command queue.
 */
export class CommandQueue {
    constructor() {
        this.pending = [];
        this.seqByPlayerTick = new Map();
    }

    _nextSeq(playerId, tick) {
        const key = `${playerId}@${tick}`;
        const next = this.seqByPlayerTick.get(key) ?? 0;
        this.seqByPlayerTick.set(key, next + 1);
        return next;
    }

    /** Schedule an already-formed command object (e.g. received from network). */
    schedule(command) {
        const canonical = createCommand(command.type, command.payload, command);
        this.pending.push(canonical);
        return canonical;
    }

    /** Create, auto-sequence, validate and schedule a command for a tick. */
    enqueue(type, payload, { tick, playerId, seq } = {}) {
        const resolvedTick = Math.trunc(tick ?? 0);
        const resolvedPlayer = String(playerId ?? "");
        const resolvedSeq = seq === undefined ? this._nextSeq(resolvedPlayer, resolvedTick) : seq;
        return this.schedule({
            type,
            tick: resolvedTick,
            playerId: resolvedPlayer,
            seq: resolvedSeq,
            payload
        });
    }

    /** Return commands due at or before `tick` in deterministic order without removing them. */
    peekForTick(tick) {
        return this.pending
            .filter((cmd) => cmd.tick <= tick)
            .sort(compareCommands);
    }

    /** Remove and return commands due at or before `tick` in deterministic order. */
    drainForTick(tick) {
        const due = [];
        const remaining = [];
        for (const cmd of this.pending) {
            if (cmd.tick <= tick) {
                due.push(cmd);
            } else {
                remaining.push(cmd);
            }
        }
        this.pending = remaining;
        return due.sort(compareCommands);
    }

    /** The map grew: commands still waiting keep pointing at the same ground (see MapShift). */
    shiftPosition(shift) {
        this.pending = this.pending.map((cmd) => {
            const payload = { ...shift.point(cmd.payload) };
            if (payload.tileX !== undefined) payload.tileX += shift.dx;
            if (payload.tileY !== undefined) payload.tileY += shift.dy;
            if (payload.via) payload.via = payload.via.map(([x, y]) => [x + shift.dx, y + shift.dy]);
            return { ...cmd, payload };
        });
    }

    size() {
        return this.pending.length;
    }

    clear() {
        this.pending = [];
        this.seqByPlayerTick.clear();
    }

    /** Canonical JSON string of all pending commands. */
    toJSON() {
        return serializeCommandBatch(this.pending);
    }

    /** Restore a CommandQueue from a JSON string produced by `toJSON()`. */
    static fromJSON(json) {
        const queue = new CommandQueue();
        const commands = deserializeCommandBatch(json);
        for (const cmd of commands) {
            queue.pending.push(cmd);
            const key = `${cmd.playerId}@${cmd.tick}`;
            const current = queue.seqByPlayerTick.get(key) ?? 0;
            if (cmd.seq >= current) {
                queue.seqByPlayerTick.set(key, cmd.seq + 1);
            }
        }
        return queue;
    }

    /** Deterministic 32-bit FNV-1a hex hash of the queued commands. */
    hash() {
        const str = this.toJSON();
        let hash = 0x811c9dc5;
        for (let i = 0; i < str.length; i++) {
            hash ^= str.charCodeAt(i);
            hash = Math.imul(hash, 0x01000193) >>> 0;
        }
        return (hash >>> 0).toString(16).padStart(8, "0");
    }
}

/**
 * Coordinates command scheduling and per-tick execution in the game loop.
 */
export class CommandSystem {
    constructor({ defaultPlayerId = "factionA", enforceOwnership = false, recordHistory = false } = {}) {
        this.defaultPlayerId = defaultPlayerId;
        this.enforceOwnership = enforceOwnership;
        this.recordHistory = recordHistory;
        this.queue = new CommandQueue();
        this.history = [];
        this.onOrder = null; // told of every order given on this computer, for its sound
        this.onDue = null; // told of the orders of a step before they are carried out, for the replay (E15)
        this.onRefused = null; // while a replay plays: told of every order that the one watching tries to give
    }

    enqueue(type, payload, { tick = 0, playerId = this.defaultPlayerId, seq } = {}) {
        if (this.onRefused && playerId === this.defaultPlayerId) {
            this.onRefused();
            return createCommand(type, payload, { tick, playerId, seq });
        }
        const command = this.queue.enqueue(type, payload, { tick, playerId, seq });
        this.onOrder?.(command);
        return command;
    }

    schedule(command) {
        return this.queue.schedule(command);
    }

    shiftPosition(shift) {
        this.queue.shiftPosition(shift);
    }

    processTick(tick, context = {}) {
        const due = this.queue.drainForTick(tick);
        this.onDue?.(tick, due);
        const results = [];
        const execContext = {
            enforceOwnership: this.enforceOwnership,
            ...context
        };
        if (context.world?.orderQueueSystem) context.world.orderQueueSystem.context = execContext;
        for (const cmd of due) {
            const result = executeCommand(cmd, execContext);
            results.push(result);
            if (result?.ok && typeof execContext.onCommandExecuted === "function") {
                execContext.onCommandExecuted(cmd, result);
            }
            if (this.recordHistory) {
                this.history.push(cmd);
            }
        }
        return results;
    }

    clear() {
        this.queue.clear();
        this.history = [];
    }
}
