/**
 * Unified modular building parts engine (B20, shared with U37, B21, B22, NV12, EC42).
 *
 * Handles:
 *  - Universal `partOf` attachment validation (touching parent or within 2 tiles of
 *    an attached same-side part) & dynamic group recalculation on build/loss/sell/capture.
 *  - Expandable airfields & civilian airports + longer-runway eligibility & pad capacity.
 *  - Expandable train stations (lengthwise short-end `platform-piece`, `rail-siding`, `rail-ramp`).
 *  - Expandable naval yards & piers (`slipway-piece`, `dry-dock`, `harbour-crane`,
 *    `torpedo-store`, `pier-berth`) + ship slipway-length gating & below-waterline repair.
 *
 * Pure deterministic module: zero DOM, PIXI, Math.random, or wall-clock timers.
 */

import { TERRAIN, TILE_FLAGS, DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { WET_STEPS, getWetStepAt } from "../../map/wetGround.js";
import { roleOf } from "../../data/capabilities.js";
import { definitionForFaction } from "../../data/gameData.js";
import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { sideOf } from "../combat/targeting.js";
import { isHelipad, wayShown, waysOfPad } from "./helipads.js";
import {
    PLACEMENT_REASONS,
    autoCoastFacing,
    evaluateBuildingPlacement,
    evaluateCoastalPlacement,
    footprintDistanceTiles,
    orientedFootprint
} from "./placementRules.js";

export const PART_CHAIN_RADIUS_TILES = 2;
export const WATERLINE_HEALTH_SHARE = 0.5;
export const DEFAULT_RUNWAY_PIECE_TILES = 3;
export const DEFAULT_SLIPWAY_BASE_TILES = 4;
export const DEFAULT_SLIPWAY_PIECE_TILES = 2;
export const CIVILIAN_GRAVEL_RUNWAY_TILES = 16;
export const CIVILIAN_CONCRETE_RUNWAY_TILES = 24;
/** What a light plane needs, and all that still gets through the mud of an earth strip (U37). */
export const LIGHT_RUNWAY_TILES = 6;
/** At this share of its health or less a piece of runway has a hole in it. Light alloy mats tear early. */
const HOLED_AT = Object.freeze({ "alloy-mat": 0.5 });
/** What a side's strips are made of where its airfield doesn't say so, as the airbases of old saves. */
const FACTION_SURFACES = Object.freeze({ factionB: "earth", factionC: "alloy-mat" });

export const PART_REASONS = Object.freeze({
    NO_PARENT: "no-matching-parent",
    TOO_FAR_FROM_PARENT: "too-far-from-parent",
    MISALIGNED_RUNWAY: "misaligned-runway",
    MISALIGNED_PLATFORM: "misaligned-platform",
    MISALIGNED_SLIPWAY: "misaligned-slipway",
    MISALIGNED_PIER_BERTH: "misaligned-pier-berth",
    TRACK_IN_WAY: "track-in-way",
    BAD_WATER_SIDE: "bad-water-side",
    NO_SEA_ACCESS: "no-sea-access",
    CLOSES_CHANNEL: "closes-channel",
    NO_WAY_IN: "no-way-in",
    NO_WAY_OFF: "no-way-off"
});

export const PART_MESSAGES = Object.freeze({
    [PART_REASONS.NO_PARENT]: "Build the matching main building first.",
    [PART_REASONS.TOO_FAR_FROM_PARENT]: "Must touch the main building or lie within 2 tiles of one of its parts.",
    [PART_REASONS.MISALIGNED_RUNWAY]: "Runway pieces must join the West or East end in one straight line.",
    [PART_REASONS.MISALIGNED_PLATFORM]: "Platform extensions must join a short end of the station lengthwise.",
    [PART_REASONS.MISALIGNED_SLIPWAY]: "Slipway extensions must continue straight into open water from the yard.",
    [PART_REASONS.MISALIGNED_PIER_BERTH]: "Pier berths must attach along the water section of a pier.",
    [PART_REASONS.TRACK_IN_WAY]: "Railway track enters this end — reroute track or extend the other end.",
    [PART_REASONS.BAD_WATER_SIDE]: "Must be placed completely in open water.",
    [PART_REASONS.NO_SEA_ACCESS]: "This water side cannot reach open sea.",
    [PART_REASONS.CLOSES_CHANNEL]: "This would close a navigable water channel.",
    [PART_REASONS.NO_WAY_IN]: "Helicopters find no way in: one side needs 2 tiles without anything taller than a wall.",
    [PART_REASONS.NO_WAY_OFF]: "Nobody could walk off this pad: leave open ground beside it."
});

/** Known 1950s aircraft runway length requirements (tiles). */
export const AIRCRAFT_RUNWAY_LENGTHS = Object.freeze({
    "spotter-plane": 6,
    "armed-trainer": 6,
    "ground-attack-plane": 12,
    "turboprop-strike": 12,
    "cargo-plane": 12,
    "jet-fighter": 18,
    "swept-wing-jet": 18,
    "heavy-bomber": 24,
    "transport-helicopter": 0,
    "light-helicopter": 0,
    "four-rotor-lifter": 0,
    "helium-airship": 0
});

/** Civilian airport base runway lengths (tiles) from docs/gameplay/civil-services-and-flights.md & U37. */
export const CIVILIAN_AIRPORT_RUNWAYS = Object.freeze({
    "n-1950-civil-airfield": CIVILIAN_GRAVEL_RUNWAY_TILES,
    "n-1950-gravel-runway": CIVILIAN_GRAVEL_RUNWAY_TILES,
    "n-1950-airport-terminal": CIVILIAN_CONCRETE_RUNWAY_TILES,
    "n-1950-concrete-runway": CIVILIAN_CONCRETE_RUNWAY_TILES
});

/** Ship class runway-equivalent slipway thresholds (tiles) from ships-and-docks.md & NV12. */
export const SHIP_SLIPWAY_LENGTHS = Object.freeze({
    gunboat: 4,
    "landing-craft": 4,
    frigate: 6,
    cruiser: 8,
    "container-ship": 8,
    "aircraft-carrier": 10
});

/** Places for planes at a town's airport (U29). */
const CIVILIAN_AIRPORT_PADS = Object.freeze({ "n-1950-airport-terminal": 6, "n-1950-concrete-runway": 6 });

/** Whether a building is a town's airport or its runway. */
export const isCivilianAirport = (entity) => Object.hasOwn(CIVILIAN_AIRPORT_RUNWAYS, entity?.getComponent?.(BuildingComponent)?.buildingType ?? "");

const CARDINAL_DIRS = Object.freeze([[0, -1], [1, 0], [0, 1], [-1, 0]]);
const BLOCKING_FLAGS = TILE_FLAGS.UNBUILDABLE | TILE_FLAGS.IMPASSABLE | TILE_FLAGS.RAMP;

function lookupDef(defs, id) {
    if (!defs || !id) return null;
    if (defs instanceof Map) return defs.get(id) || null;
    return defs[id] || null;
}

function effectiveDef(defs, id, faction = null) {
    const raw = lookupDef(defs, id);
    if (!raw) return null;
    return faction ? definitionForFaction(raw, faction) : raw;
}

function activeEntitiesOf(world) {
    if (!world?.entities) return [];
    const out = [];
    for (const e of world.entities) {
        if (!e || !e.active || e.destroyed) continue;
        out.push(e);
    }
    return out;
}

function isLiveBuilding(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const b = entity.getComponent?.(BuildingComponent);
    const h = entity.getComponent?.(HealthComponent);
    if (!b || b.selling || h?.isDead) return false;
    return true;
}

function isFinishedBuilding(entity) {
    if (!isLiveBuilding(entity)) return false;
    const b = entity.getComponent(BuildingComponent);
    return !b.constructing;
}

function isOperationalBuilding(entity, brokenAt = 0.25) {
    if (!isFinishedBuilding(entity)) return false;
    const b = entity.getComponent(BuildingComponent);
    if (b.damageState === "critical" || b.damageState === "destroyed") return false;
    const h = entity.getComponent?.(HealthComponent);
    if (h && h.maxHealth > 0 && h.currentHealth / h.maxHealth <= brokenAt) return false;
    return true;
}

/** True when `def` is a modular building part carrying `partOf`. */
export function isPartDefinition(def) {
    return Array.isArray(def?.partOf) && def.partOf.length > 0;
}

/** Canonical role id for a building entity or type id (`airfield`, `rail-station`, `naval-yard`, `pier`, etc.). */
export function canonicalBuildingRole(entityOrType, buildingDefs = null, faction = null) {
    if (!entityOrType) return null;
    if (typeof entityOrType === "string") {
        return roleOf(entityOrType, buildingDefs, faction, "buildings") || entityOrType;
    }
    const b = entityOrType.getComponent?.(BuildingComponent);
    if (!b) return null;
    const fac = faction ?? b.faction;
    return roleOf(b.buildingType, buildingDefs, fac, "buildings") || b.buildingType;
}

/** True when `entityOrType` matches at least one role id in `parentRoles`. */
export function buildingMatchesParentRole(entityOrType, parentRoles, buildingDefs = null, faction = null) {
    if (!Array.isArray(parentRoles) || parentRoles.length === 0) return false;
    const rawType = typeof entityOrType === "string"
        ? entityOrType
        : entityOrType?.getComponent?.(BuildingComponent)?.buildingType;
    if (rawType && parentRoles.includes(rawType)) return true;
    const role = canonicalBuildingRole(entityOrType, buildingDefs, faction);
    return Boolean(role && parentRoles.includes(role));
}

/** Tile footprint `{ tx, ty, width, height, facing }` for an entity. */
export function footprintOfEntity(entity, buildingDefs = null, tileSize = DEFAULT_TILE_SIZE) {
    const b = entity?.getComponent?.(BuildingComponent);
    const t = entity?.getComponent?.(TransformComponent);
    if (!b || !t) return null;
    const def = lookupDef(buildingDefs, b.buildingType);
    const wPx = b.footprintWidth || (def?.width || 1) * tileSize;
    const hPx = b.footprintHeight || (def?.height || 1) * tileSize;
    const width = Math.max(1, Math.round(wPx / tileSize));
    const height = Math.max(1, Math.round(hPx / tileSize));
    const tx = Math.round(t.x / tileSize - width / 2);
    const ty = Math.round(t.y / tileSize - height / 2);
    const facing = Number.isInteger(b.coastFacing) ? b.coastFacing : 2;
    return { id: entity.id, buildingType: b.buildingType, tx, ty, width, height, facing };
}

/** True if two footprints share at least one unit edge segment (not merely a diagonal corner). */
export function sharesOrthogonalEdge(a, b) {
    const overlapX = Math.min(a.tx + a.width, b.tx + b.width) - Math.max(a.tx, b.tx);
    const overlapY = Math.min(a.ty + a.height, b.ty + b.height) - Math.max(a.ty, b.ty);
    const touchH = (a.tx + a.width === b.tx || b.tx + b.width === a.tx) && overlapY > 0;
    const touchV = (a.ty + a.height === b.ty || b.ty + b.height === a.ty) && overlapX > 0;
    return touchH || touchV;
}

/** Shortest label describing which aircraft classes fit a runway length in tiles. */
export function allowedAircraftLabel(runwayTiles) {
    if (runwayTiles >= 24) return "All aircraft incl. Four-Engine Bomber";
    if (runwayTiles >= 18) return "Light, Attack, Cargo & Jet Fighters";
    if (runwayTiles >= 12) return "Light, Ground Attack, Turboprop & Cargo";
    if (runwayTiles >= 6) return "Light planes (Spotter / Trainer)";
    return "Helicopters & Airships only";
}

/** Shortest label describing which ship classes fit a slipway length in tiles. */
export function allowedShipsLabel(slipwayTiles) {
    if (slipwayTiles >= 10) return "All ships incl. Aircraft Carrier";
    if (slipwayTiles >= 8) return "Gunboat, Landing Craft, Frigate, Cruiser & Container Ship";
    if (slipwayTiles >= 6) return "Gunboat, Landing Craft & Frigate";
    if (slipwayTiles >= 4) return "Gunboat & Landing Craft";
    return "No ships";
}

/** Runway length (tiles) required by an aircraft unit definition for `faction`. */
export function requiredRunwayLengthForUnit(unitDef, faction = null) {
    if (!unitDef) return 0;
    const resolved = faction ? definitionForFaction(unitDef, faction) : unitDef;
    if (Number.isFinite(resolved?.runwayLength)) return Math.max(0, resolved.runwayLength);
    if (unitDef.id && Object.prototype.hasOwnProperty.call(AIRCRAFT_RUNWAY_LENGTHS, unitDef.id)) {
        return AIRCRAFT_RUNWAY_LENGTHS[unitDef.id];
    }
    if (resolved?.flightMode === "hover") return 0;
    if (resolved?.airship?.factions?.includes?.(faction)) return 0;
    if (resolved?.class === "air") return 12;
    return 0;
}

/** Slipway length (tiles) required to construct a naval unit definition. */
export function requiredSlipwayLengthForUnit(unitDef) {
    if (!unitDef) return 0;
    if (Number.isFinite(unitDef.slipwayLength)) return Math.max(0, unitDef.slipwayLength);
    if (unitDef.id && Object.prototype.hasOwnProperty.call(SHIP_SLIPWAY_LENGTHS, unitDef.id)) {
        return SHIP_SLIPWAY_LENGTHS[unitDef.id];
    }
    return 0;
}

/** Base runway tiles provided by a standalone airfield/airport building itself. */
export function baseRunwayTilesForBuilding(buildingEntity, buildingDefs = null) {
    const b = buildingEntity?.getComponent?.(BuildingComponent);
    if (!b) return 0;
    if (Object.prototype.hasOwnProperty.call(CIVILIAN_AIRPORT_RUNWAYS, b.buildingType)) {
        return CIVILIAN_AIRPORT_RUNWAYS[b.buildingType];
    }
    const def = effectiveDef(buildingDefs, b.buildingType, b.faction);
    if (Number.isFinite(def?.baseRunwayTiles)) return Math.max(0, def.baseRunwayTiles);
    return canonicalBuildingRole(buildingEntity, buildingDefs) === "airfield" ? 6 : 0;
}

/** Water-only placement check for `slipway-piece` and `pier-berth`. */
function evaluateWaterOnlyFootprint({ tileMap, tx, ty, width, height, site = null }) {
    const cells = [];
    const blockedTiles = [];
    const waterIdxSet = new Set();
    let firstReason = PLACEMENT_REASONS.OK;

    for (let dy = 0; dy < height; dy++) {
        const row = [];
        for (let dx = 0; dx < width; dx++) {
            const x = tx + dx;
            const y = ty + dy;
            let free = true;
            let reason = PLACEMENT_REASONS.OK;
            if (!tileMap || !tileMap.inBounds(x, y)) {
                free = false;
                reason = PLACEMENT_REASONS.OUT_OF_BOUNDS;
            } else if (tileMap.getBuildingAt(x, y) !== 0) {
                free = false;
                reason = PLACEMENT_REASONS.OCCUPIED_BUILDING;
            } else if (tileMap.isReserved(x, y, site)) {
                free = false;
                reason = PLACEMENT_REASONS.OCCUPIED_SITE;
            } else if (tileMap.hasFlag(x, y, BLOCKING_FLAGS)) {
                free = false;
                reason = PLACEMENT_REASONS.BLOCKED_TERRAIN;
            } else if (tileMap.getTerrain(x, y) !== TERRAIN.WATER) {
                free = false;
                reason = PART_REASONS.BAD_WATER_SIDE;
            } else {
                waterIdxSet.add(y * tileMap.width + x);
            }
            row.push(free);
            if (!free) {
                blockedTiles.push({ tx: x, ty: y, reason });
                if (firstReason === PLACEMENT_REASONS.OK) firstReason = reason;
            }
        }
        cells.push(row);
    }

    if (blockedTiles.length > 0 || !tileMap) {
        return {
            valid: false,
            reason: firstReason,
            cells,
            blockedTiles
        };
    }

    // Ensure the placed water footprint stays connected to open sea and does not seal a channel.
    const isPassable = (x, y, excluded) => {
        if (!tileMap.inBounds(x, y)) return false;
        const idx = y * tileMap.width + x;
        if (excluded && excluded.has(idx)) return false;
        return tileMap.getTerrain(x, y) === TERRAIN.WATER
            && !tileMap.hasFlag(x, y, TILE_FLAGS.IMPASSABLE)
            && tileMap.getBuildingAt(x, y) === 0;
    };
    const adj = [];
    const seenAdj = new Set();
    for (let dy = 0; dy < height; dy++) {
        for (let dx = 0; dx < width; dx++) {
            for (const [ox, oy] of CARDINAL_DIRS) {
                const nx = tx + dx + ox;
                const ny = ty + dy + oy;
                if (!isPassable(nx, ny, waterIdxSet)) continue;
                const idx = ny * tileMap.width + nx;
                if (seenAdj.has(idx)) continue;
                seenAdj.add(idx);
                adj.push([nx, ny]);
            }
        }
    }
    if (adj.length === 0) {
        return {
            valid: false,
            reason: PART_REASONS.NO_SEA_ACCESS,
            cells: cells.map((r) => r.map(() => false)),
            blockedTiles: []
        };
    }
    if (adj.length > 1) {
        const seen = new Set([adj[0][1] * tileMap.width + adj[0][0]]);
        const q = [adj[0]];
        for (let head = 0; head < q.length; head++) {
            const [cx, cy] = q[head];
            for (const [ox, oy] of CARDINAL_DIRS) {
                const nx = cx + ox;
                const ny = cy + oy;
                if (!isPassable(nx, ny, waterIdxSet)) continue;
                const idx = ny * tileMap.width + nx;
                if (seen.has(idx)) continue;
                seen.add(idx);
                q.push([nx, ny]);
            }
        }
        for (let i = 1; i < adj.length; i++) {
            if (!seen.has(adj[i][1] * tileMap.width + adj[i][0])) {
                return {
                    valid: false,
                    reason: PART_REASONS.CLOSES_CHANNEL,
                    cells: cells.map((r) => r.map(() => false)),
                    blockedTiles: []
                };
            }
        }
    }

    return { valid: true, reason: PLACEMENT_REASONS.OK, cells, blockedTiles: [] };
}

/** True when a candidate `platform-piece` sits directly on a friendly railway segment entering that end. */
function isRailwayBlockingPlatform({ world, side, footprint, tileSize }) {
    if (!world?.entities) return false;
    const { tx, ty, width, height } = footprint;
    for (const e of activeEntitiesOf(world)) {
        const b = e.getComponent?.(BuildingComponent);
        if (!b || b.buildingType !== "rail" || sideOf(e) !== side) continue;
        const t = e.getComponent?.(TransformComponent);
        if (!t) continue;
        const rx = Math.floor(t.x / tileSize);
        const ry = Math.floor(t.y / tileSize);
        if (rx >= tx && rx < tx + width && ry >= ty && ry < ty + height) {
            return true;
        }
    }
    return false;
}

/** All friendly buildings matching `parentRoles` (sorted deterministically by id). */
export function findMatchingParents(world, side, parentRoles, buildingDefs = null) {
    const out = [];
    for (const entity of activeEntitiesOf(world)) {
        if (!isFinishedBuilding(entity)) continue;
        if (sideOf(entity) !== side) continue;
        if (buildingMatchesParentRole(entity, parentRoles, buildingDefs)) {
            out.push(entity);
        }
    }
    out.sort((a, b) => a.id - b.id);
    return out;
}

/** Parts currently attached to `parentId` (matching `side`, sorted deterministically by id). */
function partsOfParent(world, side, parentId, buildingDefs = null) {
    const out = [];
    for (const entity of activeEntitiesOf(world)) {
        if (!isLiveBuilding(entity)) continue;
        if (sideOf(entity) !== side) continue;
        const b = entity.getComponent(BuildingComponent);
        if (b.attachedToId !== parentId) continue;
        const def = lookupDef(buildingDefs, b.buildingType);
        if (!isPartDefinition(def)) continue;
        out.push(entity);
    }
    out.sort((a, b) => a.id - b.id);
    return out;
}

/**
 * Recompute part-to-parent group memberships across the world whenever a part or
 * parent is built, destroyed, sold, or captured. Updates `attachedToId`, `partIdle`,
 * and caches `_partSpan` / `_partGroup` directly on parent entities so rendering and
 * `lineGeometry.stationPortalFor` read exact up-to-date bounds without re-scanning.
 */
export function recomputeBuildingPartGroups(world, buildingDefs = null, tileSize = DEFAULT_TILE_SIZE) {
    const groups = new Map(); // parentId -> group object
    if (!world?.entities) return groups;

    const buildings = [];
    for (const entity of activeEntitiesOf(world)) {
        if (!isLiveBuilding(entity)) continue;
        const b = entity.getComponent(BuildingComponent);
        const fp = footprintOfEntity(entity, buildingDefs, tileSize);
        if (!fp) continue;
        buildings.push({ entity, b, fp, side: sideOf(entity), def: lookupDef(buildingDefs, b.buildingType) });
    }
    buildings.sort((a, b) => a.entity.id - b.entity.id);

    const parentMap = new Map();
    const parts = [];
    for (const rec of buildings) {
        if (isPartDefinition(rec.def)) {
            parts.push(rec);
        } else {
            parentMap.set(rec.entity.id, rec);
            groups.set(rec.entity.id, {
                parent: rec.entity,
                parentId: rec.entity.id,
                side: rec.side,
                parts: []
            });
        }
    }

    // Group parts by owner side for clean independent assignment
    const unassigned = new Set(parts.map((p) => p.entity.id));
    const partById = new Map(parts.map((p) => [p.entity.id, p]));
    const assignedTo = new Map(); // partId -> parentId

    // Clear stale attachment pointers on finished/captured parents or wrong sides
    for (const p of parts) {
        const prev = p.b.attachedToId;
        if (prev !== null && prev !== undefined) {
            const parentRec = parentMap.get(prev);
            const matches = parentRec
                && !parentRec.b.constructing
                && parentRec.side === p.side
                && buildingMatchesParentRole(parentRec.entity, p.def.partOf, buildingDefs, p.side);
            if (!matches) {
                p.b.attachedToId = null;
            }
        }
    }

    // Iterative BFS expansion from each live finished parent:
    //  Pass 1: parts touching a parent edge (distance 0)
    //  Pass 2+: parts within PART_CHAIN_RADIUS_TILES of an already-assigned same-group part
    const isCompatibleEdge = (partRec, parentRec) => {
        if (parentRec.b.constructing || parentRec.side !== partRec.side) return false;
        if (!buildingMatchesParentRole(parentRec.entity, partRec.def.partOf, buildingDefs, partRec.side)) return false;
        const kind = partRec.def.partKind || "adjacent";
        if (kind === "runway") {
            return isRunwayAligned(partRec.fp, [parentRec.fp]);
        }
        if (kind === "platform") {
            return isPlatformAligned(partRec.fp, [parentRec.fp]);
        }
        if (kind === "slipway") {
            return isSlipwayAligned(partRec.fp, parentRec.fp, [parentRec.fp]);
        }
        if (kind === "pier-berth") {
            return isPierBerthAligned(partRec.fp, parentRec.fp, [parentRec.fp]);
        }
        return sharesOrthogonalEdge(partRec.fp, parentRec.fp);
    };

    const isCompatibleChain = (partRec, parentRec, groupPartFps) => {
        if (parentRec.b.constructing || parentRec.side !== partRec.side) return false;
        if (!buildingMatchesParentRole(parentRec.entity, partRec.def.partOf, buildingDefs, partRec.side)) return false;
        const kind = partRec.def.partKind || "adjacent";
        if (kind === "runway") {
            return isRunwayAligned(partRec.fp, [parentRec.fp, ...groupPartFps]);
        }
        if (kind === "platform") {
            return isPlatformAligned(partRec.fp, [parentRec.fp, ...groupPartFps]);
        }
        if (kind === "slipway") {
            return isSlipwayAligned(partRec.fp, parentRec.fp, [parentRec.fp, ...groupPartFps]);
        }
        if (kind === "pier-berth") {
            return isPierBerthAligned(partRec.fp, parentRec.fp, [parentRec.fp, ...groupPartFps]);
        }
        return groupPartFps.some((fp) => footprintDistanceTiles(partRec.fp, fp) <= PART_CHAIN_RADIUS_TILES);
    };

    // Pass 1: preserve valid prior parentId if directly touching (or chained later), else pick nearest touching parent
    for (const p of parts) {
        let chosen = null;
        if (p.b.attachedToId && parentMap.has(p.b.attachedToId)) {
            const pref = parentMap.get(p.b.attachedToId);
            if (isCompatibleEdge(p, pref)) chosen = pref;
        }
        if (!chosen) {
            for (const parentRec of parentMap.values()) {
                if (isCompatibleEdge(p, parentRec)) {
                    chosen = parentRec;
                    break;
                }
            }
        }
        if (chosen) {
            assignedTo.set(p.entity.id, chosen.entity.id);
            unassigned.delete(p.entity.id);
            groups.get(chosen.entity.id).parts.push(p.entity);
        }
    }

    // Pass 2: chain expansion until fixed point
    let changed = true;
    while (changed && unassigned.size > 0) {
        changed = false;
        for (const partId of [...unassigned]) {
            const p = partById.get(partId);
            const candidates = [];
            for (const group of groups.values()) {
                const parentRec = parentMap.get(group.parentId);
                if (!parentRec || parentRec.side !== p.side || parentRec.b.constructing) continue;
                const sameKindFps = group.parts
                    .filter((e) => {
                        const pk = lookupDef(buildingDefs, e.getComponent(BuildingComponent).buildingType)?.partKind;
                        return p.def.partKind === "adjacent" || p.def.partKind === "coastal" || pk === p.def.partKind;
                    })
                    .map((e) => footprintOfEntity(e, buildingDefs, tileSize))
                    .filter(Boolean);
                if (sameKindFps.length === 0) continue;
                if (!isCompatibleChain(p, parentRec, sameKindFps)) continue;
                const dist = Math.min(...sameKindFps.map((fp) => footprintDistanceTiles(p.fp, fp)));
                const preferredBoost = p.b.attachedToId === group.parentId ? -1000 : 0;
                candidates.push({ parentId: group.parentId, score: preferredBoost + dist, dist });
            }
            if (candidates.length === 0) continue;
            candidates.sort((a, b) => a.score - b.score || a.parentId - b.parentId);
            const winner = candidates[0].parentId;
            assignedTo.set(partId, winner);
            unassigned.delete(partId);
            groups.get(winner).parts.push(p.entity);
            changed = true;
        }
    }

    // Commit flags back onto part components
    for (const p of parts) {
        const parentId = assignedTo.get(p.entity.id) ?? null;
        p.b.attachedToId = parentId;
        p.b.partIdle = parentId === null;
    }

    // Compute cached summaries & platform spans onto parent entities
    for (const group of groups.values()) {
        group.parts.sort((a, b) => a.id - b.id);
        const role = canonicalBuildingRole(group.parent, buildingDefs, group.side);
        if (role === "rail-station") {
            const summary = computeStationSummary(group.parent, group.parts, buildingDefs, tileSize);
            group.station = summary;
            group.parent._partSpan = {
                minX: summary.minX,
                maxX: summary.maxX,
                minY: summary.minY,
                maxY: summary.maxY,
                axis: summary.axis,
                wagonSlots: summary.wagonSlots
            };
        } else {
            delete group.parent._partSpan;
        }
        if (role === "airfield") {
            group.runway = computeRunwaySummary(group.parent, group.parts, buildingDefs, tileSize);
        }
        if (role === "naval-yard") {
            group.slipway = computeSlipwaySummary(group.parent, group.parts, buildingDefs, tileSize);
        }
        if (role === "pier") {
            group.pier = computePierSummary(group.parent, group.parts, buildingDefs);
        }
    }

    return groups;
}

/** True if `fp` is a collinear 3x3 runway piece abutting an existing airfield/runway chain on West or East. */
function isRunwayAligned(fp, existingFps) {
    for (const ex of existingFps) {
        // Align along the runway band (bottom-aligned or centered vertically within 1 tile)
        const sameRow = (fp.ty === ex.ty) || (fp.ty + fp.height === ex.ty + ex.height) || Math.abs((fp.ty + fp.height / 2) - (ex.ty + ex.height / 2)) <= 0.75;
        if (!sameRow) continue;
        if (fp.tx + fp.width === ex.tx || ex.tx + ex.width === fp.tx) return true;
    }
    return false;
}

/** True if `fp` joins a `rail-station` (or platform chain) lengthwise at its West/East (or N/S if vertical) short end. */
function isPlatformAligned(fp, existingFps) {
    for (const ex of existingFps) {
        const vertical = ex.height > ex.width;
        if (vertical) {
            if (fp.tx !== ex.tx) continue;
            if (fp.ty + fp.height === ex.ty || ex.ty + ex.height === fp.ty) return true;
        } else {
            if (fp.ty !== ex.ty) continue;
            if (fp.tx + fp.width === ex.tx || ex.tx + ex.width === fp.tx) return true;
        }
    }
    return false;
}

/** Seaward unit direction vector for `coastFacing` (`0=N, 1=E, 2=S, 3=W`). */
export function seawardVector(facing = 2) {
    const f = ((Math.trunc(Number(facing) || 0) % 4) + 4) % 4;
    if (f === 0) return { dx: 0, dy: -1 };
    if (f === 1) return { dx: 1, dy: 0 };
    if (f === 2) return { dx: 0, dy: 1 };
    return { dx: -1, dy: 0 };
}

/** True if `fp` extends straight seaward from a naval yard or its outermost slipway piece. */
function isSlipwayAligned(fp, yardFp, existingFps) {
    const { dx, dy } = seawardVector(yardFp.facing);
    for (const ex of existingFps) {
        if (dy !== 0) {
            const alignedX = fp.tx + fp.width > ex.tx && fp.tx < ex.tx + ex.width
                && Math.abs((fp.tx + fp.width / 2) - (yardFp.tx + yardFp.width / 2)) <= 2.1;
            if (!alignedX) continue;
            if (dy > 0 && fp.ty === ex.ty + ex.height) return true;
            if (dy < 0 && fp.ty + fp.height === ex.ty) return true;
        } else {
            const alignedY = fp.ty + fp.height > ex.ty && fp.ty < ex.ty + ex.height
                && Math.abs((fp.ty + fp.height / 2) - (yardFp.ty + yardFp.height / 2)) <= 2.1;
            if (!alignedY) continue;
            if (dx > 0 && fp.tx === ex.tx + ex.width) return true;
            if (dx < 0 && fp.tx + fp.width === ex.tx) return true;
        }
    }
    return false;
}

/** True if `fp` abuts a pier or an existing pier-berth extension along its seaward tip or water flank. */
function isPierBerthAligned(fp, pierFp, existingFps) {
    return existingFps.some((ex) => sharesOrthogonalEdge(fp, ex) && fp.tx !== undefined && pierFp.tx !== undefined);
}

/** What the runway of an airfield is made of: `concrete`, `earth`, `alloy-mat` or a town's `gravel`. */
export function runwaySurfaceOf(airfieldEntity, buildingDefs = null) {
    const b = airfieldEntity?.getComponent?.(BuildingComponent);
    if (!b) return "concrete";
    if (isCivilianAirport(airfieldEntity)) return CIVILIAN_AIRPORT_RUNWAYS[b.buildingType] < CIVILIAN_CONCRETE_RUNWAY_TILES ? "gravel" : "concrete";
    return effectiveDef(buildingDefs, b.buildingType, b.faction)?.runwaySurface ?? FACTION_SURFACES[b.faction] ?? "concrete";
}

/** Whether this is a laid mat of light alloy, which can be rolled up again for all that it cost, as long as it is whole. */
export function isLiftableMat(entity, buildingDefs = null) {
    const b = entity?.getComponent?.(BuildingComponent);
    if (lookupDef(buildingDefs, b?.buildingType)?.partKind !== "runway" || FACTION_SURFACES[b.faction] !== "alloy-mat") return false;
    const health = entity.getComponent(HealthComponent);
    return !health || health.currentHealth / health.maxHealth > HOLED_AT["alloy-mat"];
}

/**
 * Compute longest unbroken contiguous runway length (tiles) for an airfield or
 * civilian airport, breaking the strip wherever a `runway-piece` is destroyed,
 * still constructing, or critically damaged (`<= 25%` HP / cratered; mats at half).
 * A strip of rolled earth is mud while the ground is wet: then `lengthTiles` is
 * what light planes need, and `dryLengthTiles` what it will be again.
 */
function computeRunwaySummary(airfieldEntity, parts = [], buildingDefs = null, tileSize = DEFAULT_TILE_SIZE, tileMap = null) {
    const afp = footprintOfEntity(airfieldEntity, buildingDefs, tileSize);
    const baseTiles = baseRunwayTilesForBuilding(airfieldEntity, buildingDefs);
    const b = airfieldEntity?.getComponent?.(BuildingComponent);
    const baseOp = isOperationalBuilding(airfieldEntity);

    const runwayParts = parts.filter((p) => lookupDef(buildingDefs, p.getComponent(BuildingComponent).buildingType)?.partKind === "runway");
    const totalPieces = runwayParts.length;
    const surface = runwaySurfaceOf(airfieldEntity, buildingDefs);
    const opParts = runwayParts.filter((p) => isOperationalBuilding(p, HOLED_AT[surface]));
    const brokenPieces = totalPieces - opParts.length;

    const segments = [];
    if (baseOp && baseTiles > 0 && afp) {
        segments.push({ start: afp.tx, end: afp.tx + afp.width, tiles: baseTiles, isBase: true, id: airfieldEntity.id });
    }
    for (const rp of opParts) {
        const rfp = footprintOfEntity(rp, buildingDefs, tileSize);
        if (!rfp) continue;
        const rDef = effectiveDef(buildingDefs, rp.getComponent(BuildingComponent).buildingType, b?.faction);
        const tiles = Number(rDef?.partEffects?.runwayTiles) || DEFAULT_RUNWAY_PIECE_TILES;
        segments.push({ start: rfp.tx, end: rfp.tx + rfp.width, tiles, isBase: false, id: rp.id });
    }

    // Merge touching/overlapping operational segments along X and pick the longest unbroken stretch
    segments.sort((a, bSeg) => a.start - bSeg.start || a.end - bSeg.end);
    let bestTiles = 0;
    let bestMinTx = afp ? afp.tx : 0;
    let bestMaxTx = afp ? afp.tx + afp.width : 0;
    if (segments.length > 0) {
        let curStart = segments[0].start;
        let curEnd = segments[0].end;
        let curTiles = segments[0].tiles;
        for (let i = 1; i < segments.length; i++) {
            const s = segments[i];
            if (s.start <= curEnd) {
                curEnd = Math.max(curEnd, s.end);
                curTiles += s.tiles;
            } else {
                if (curTiles > bestTiles) {
                    bestTiles = curTiles;
                    bestMinTx = curStart;
                    bestMaxTx = curEnd;
                }
                curStart = s.start;
                curEnd = s.end;
                curTiles = s.tiles;
            }
        }
        if (curTiles > bestTiles) {
            bestTiles = curTiles;
            bestMinTx = curStart;
            bestMaxTx = curEnd;
        }
    }

    const extraRunways = parts.filter((p) => isFinishedBuilding(p))
        .reduce((sum, p) => sum + (Number(lookupDef(buildingDefs, p.getComponent(BuildingComponent).buildingType)?.partEffects?.extraRunwaySlot) || 0), 0);

    const isMud = surface === "earth" && Boolean(tileMap && afp) && getWetStepAt(
        tileMap, Math.floor((bestMinTx + bestMaxTx) / 2), Math.floor(afp.ty + afp.height / 2)
    ) >= WET_STEPS.WET;
    const usableTiles = isMud ? Math.min(bestTiles, LIGHT_RUNWAY_TILES) : bestTiles;
    return {
        lengthTiles: usableTiles,
        dryLengthTiles: bestTiles,
        surface,
        isMud,
        baseTiles,
        totalPieces,
        operationalPieces: opParts.length,
        brokenPieces,
        westX: bestMinTx * tileSize,
        eastX: bestMaxTx * tileSize,
        centerlineY: afp ? (afp.ty + afp.height * 0.72) * tileSize : 0,
        simultaneousRunways: 1 + extraRunways,
        allowedClassesLabel: allowedAircraftLabel(usableTiles)
    };
}

/** Public query: effective unbroken runway length & endpoints for any military airfield or civilian airport. */
export function getEffectiveRunwayLength(world, airfieldEntity, buildingDefs = null, tileSize = DEFAULT_TILE_SIZE) {
    if (!airfieldEntity) return computeRunwaySummary(null, [], buildingDefs, tileSize);
    const side = sideOf(airfieldEntity);
    const parts = partsOfParent(world, side, airfieldEntity.id, buildingDefs);
    return computeRunwaySummary(airfieldEntity, withoutBlockedRunway(world, parts, buildingDefs, tileSize), buildingDefs, tileSize, world?.tileMap ?? null);
}

/** A runway piece with the wreck of an aircraft on it is shut until the wreck is gone (C27). */
function withoutBlockedRunway(world, parts, buildingDefs, tileSize) {
    const wrecks = activeEntitiesOf(world).filter((entity) => entity.getComponent("WreckComponent")?.isAir);
    if (wrecks.length === 0) return parts;
    return parts.filter((part) => {
        if (lookupDef(buildingDefs, part.getComponent(BuildingComponent).buildingType)?.partKind !== "runway") return true;
        const { tx, ty, width, height } = footprintOfEntity(part, buildingDefs, tileSize);
        return !wrecks.some((wreck) => {
            const at = wreck.getComponent(TransformComponent);
            const [x, y] = [at.x / tileSize, at.y / tileSize];
            return x >= tx && x < tx + width && y >= ty && y < ty + height;
        });
    });
}

const HELICOPTERS = new Set(["transport-helicopter", "light-helicopter", "four-rotor-lifter"]);
export const isHelicopterType = (unitType) => HELICOPTERS.has(unitType);

/** Living aircraft whose place is on this airfield, carrier or pad. */
function tenantsOf(world, field) {
    return activeEntitiesOf(world).filter((entity) => {
        if (entity.getComponent?.(UnitComponent)?.parkedAirfieldId !== field.id || entity.getComponent(HealthComponent)?.isDead) return false;
        return (entity.getComponent(MovementComponent)?.movementClass ?? "air") === "air";
    });
}

/** Public query: parking pad counts, repair bays, rearm multiplier, and current aircraft usage. */
export function getAirfieldPadSummary(world, airfieldEntity, buildingDefs = null) {
    if (!airfieldEntity) {
        return {
            totalPlanePads: 0, shelteredPads: 0, openPads: 0, heliPads: 0,
            usedPlanePads: 0, usedHeliPads: 0, rearmMultiplier: 1, airRepairBays: 0,
            hangarEntities: [], padFootprints: [], ownPads: 0, padParts: []
        };
    }
    const b = airfieldEntity.getComponent?.(BuildingComponent);
    const side = sideOf(airfieldEntity);
    if (isHelipad(airfieldEntity, buildingDefs)) { // a landing place by itself (B22)
        const usedHeliPads = tenantsOf(world, airfieldEntity).length;
        const footprint = footprintOfEntity(airfieldEntity, buildingDefs);
        return {
            totalPlanePads: 0, shelteredPads: 0, openPads: 0, heliPads: 1, usedPlanePads: 0, usedHeliPads, rearmMultiplier: 1, airRepairBays: 0,
            hangarEntities: [], padFootprints: [footprint], ownPads: 0, padParts: [{ entity: airfieldEntity, shelteredPads: 0, openPads: 0, heliPads: 1 }]
        };
    }
    const def = effectiveDef(buildingDefs, b?.buildingType, b?.faction);
    const baseAirPads = Number.isFinite(def?.baseAirPads) ? def.baseAirPads : CIVILIAN_AIRPORT_PADS[b?.buildingType] ?? 2;
    const parts = partsOfParent(world, side, airfieldEntity.id, buildingDefs).filter(isFinishedBuilding);

    let shelteredPads = baseAirPads;
    let openPads = 0;
    let heliPads = 0;
    let rearmMultiplier = 1;
    let airRepairBays = 0;
    const hangarEntities = [];
    const padFootprints = [];
    const padParts = [];

    for (const p of parts) {
        const pb = p.getComponent(BuildingComponent);
        const pDef = effectiveDef(buildingDefs, pb.buildingType, pb.faction);
        const fx = pDef?.partEffects || {};
        if (fx.shelteredPads) {
            shelteredPads += fx.shelteredPads;
            hangarEntities.push(p);
        }
        if (fx.openPads) openPads += fx.openPads;
        if (fx.heliPads) heliPads += fx.heliPads;
        if (fx.rearmMultiplier) rearmMultiplier = Math.max(rearmMultiplier, fx.rearmMultiplier);
        if (fx.airRepairBays) airRepairBays += fx.airRepairBays;
        if (fx.shelteredPads || fx.openPads || fx.heliPads) {
            const fp = footprintOfEntity(p, buildingDefs);
            if (fp) padFootprints.push(fp);
            padParts.push({ entity: p, shelteredPads: fx.shelteredPads ?? 0, openPads: fx.openPads ?? 0, heliPads: fx.heliPads ?? 0 });
        }
    }

    let usedPlanePads = 0;
    let usedHeliPads = 0;
    for (const e of tenantsOf(world, airfieldEntity)) {
        if (isHelicopterType(e.getComponent(UnitComponent).unitType)) {
            usedHeliPads++;
        } else {
            usedPlanePads++;
        }
    }

    return {
        totalPlanePads: shelteredPads + openPads,
        shelteredPads,
        openPads,
        heliPads,
        usedPlanePads,
        usedHeliPads,
        rearmMultiplier,
        airRepairBays,
        hangarEntities,
        padFootprints,
        ownPads: baseAirPads,
        padParts
    };
}

/** Check whether `unitDef` can be built / stationed at `airfieldEntity`. */
export function checkAircraftEligibilityAtAirfield(world, airfieldEntity, unitDef, faction = null, buildingDefs = null, tileSize = DEFAULT_TILE_SIZE) {
    const reqRunway = requiredRunwayLengthForUnit(unitDef, faction);
    const runway = getEffectiveRunwayLength(world, airfieldEntity, buildingDefs, tileSize);
    const pads = getAirfieldPadSummary(world, airfieldEntity, buildingDefs);
    const isHeli = isHelicopterType(unitDef?.id);
    // Helicopters without a helipad stand where planes stand
    const freePads = pads.totalPlanePads - pads.usedPlanePads - Math.max(0, pads.usedHeliPads - pads.heliPads);

    if (runway.isMud && runway.dryLengthTiles >= reqRunway && runway.lengthTiles < reqRunway) {
        return { ok: false, missingRunwayTiles: 0, missingPieces: 0, noFreePad: false, isMud: true, reason: "The strip is mud after the rain: light planes only until it dries" };
    }
    if (runway.lengthTiles < reqRunway) {
        const missingRunwayTiles = reqRunway - runway.lengthTiles;
        const missingPieces = Math.ceil(missingRunwayTiles / DEFAULT_RUNWAY_PIECE_TILES);
        return {
            ok: false,
            missingRunwayTiles,
            missingPieces,
            noFreePad: false,
            reason: `Needs ${missingPieces} more runway ${missingPieces === 1 ? "piece" : "pieces"} (${runway.lengthTiles}/${reqRunway} tiles)`
        };
    }

    if (isHeli) {
        if (pads.usedHeliPads >= pads.heliPads && freePads <= 0) {
            const reason = pads.heliPads > 0 ? `No free helipad (${pads.usedHeliPads}/${pads.heliPads} full)` : "No free place: build a helipad, a stand or a hangar";
            return { ok: false, missingRunwayTiles: 0, missingPieces: 0, noFreePad: true, reason };
        }
    } else if (freePads <= 0) {
        return {
            ok: false,
            missingRunwayTiles: 0,
            missingPieces: 0,
            noFreePad: true,
            reason: `No free stand or hangar (${pads.totalPlanePads - Math.max(0, freePads)}/${pads.totalPlanePads} full)`
        };
    }

    return { ok: true, missingRunwayTiles: 0, missingPieces: 0, noFreePad: false, reason: "" };
}

/** Compute extended slipway length, dry-dock below-waterline repair capability, and build/repair multipliers. */
function computeSlipwaySummary(yardEntity, parts = [], buildingDefs = null, tileSize = DEFAULT_TILE_SIZE) {
    const yfp = footprintOfEntity(yardEntity, buildingDefs, tileSize);
    const b = yardEntity?.getComponent?.(BuildingComponent);
    const yDef = effectiveDef(buildingDefs, b?.buildingType, b?.faction);
    const baseTiles = Number.isFinite(yDef?.baseSlipwayTiles) ? yDef.baseSlipwayTiles : DEFAULT_SLIPWAY_BASE_TILES;
    const finished = parts.filter(isFinishedBuilding);
    const slipwayParts = finished.filter((p) => lookupDef(buildingDefs, p.getComponent(BuildingComponent).buildingType)?.partKind === "slipway");

    // Walk contiguous operational slipway pieces seaward from the yard's outer edge
    const { dx, dy } = seawardVector(yfp?.facing ?? 2);
    let edge = yfp ? (dy > 0 ? yfp.ty + yfp.height : dy < 0 ? yfp.ty : dx > 0 ? yfp.tx + yfp.width : yfp.tx) : 0;
    const remaining = slipwayParts.filter((p) => isOperationalBuilding(p)).map((p) => ({
        p,
        fp: footprintOfEntity(p, buildingDefs, tileSize),
        tiles: Number(lookupDef(buildingDefs, p.getComponent(BuildingComponent).buildingType)?.partEffects?.slipwayTiles) || DEFAULT_SLIPWAY_PIECE_TILES
    })).filter((r) => r.fp);

    let extraSlipwayTiles = 0;
    const contiguousFps = yfp ? [yfp] : [];
    let extended = true;
    while (extended && remaining.length > 0) {
        extended = false;
        for (let i = 0; i < remaining.length; i++) {
            const { fp, tiles } = remaining[i];
            const touches = dy > 0 ? fp.ty === edge
                : dy < 0 ? fp.ty + fp.height === edge
                    : dx > 0 ? fp.tx === edge
                        : fp.tx + fp.width === edge;
            if (!touches) continue;
            extraSlipwayTiles += tiles;
            edge = dy > 0 ? fp.ty + fp.height : dy < 0 ? fp.ty : dx > 0 ? fp.tx + fp.width : fp.tx;
            contiguousFps.push(fp);
            remaining.splice(i, 1);
            extended = true;
            break;
        }
    }

    let hasDryDock = false;
    let extraRepairBerths = 0;
    let buildSpeedMultiplier = 1;
    let repairSpeedMultiplier = 1;
    let rearmMultiplier = 1;
    const extraExitFootprints = [...contiguousFps];

    for (const p of finished) {
        const pb = p.getComponent(BuildingComponent);
        const fx = lookupDef(buildingDefs, pb.buildingType)?.partEffects || {};
        if (fx.dryDock) {
            hasDryDock = true;
            const dfp = footprintOfEntity(p, buildingDefs, tileSize);
            if (dfp) extraExitFootprints.push(dfp);
        }
        if (fx.extraRepairBerths) extraRepairBerths += fx.extraRepairBerths;
        if (fx.buildSpeedMultiplier) buildSpeedMultiplier = Math.max(buildSpeedMultiplier, fx.buildSpeedMultiplier);
        if (fx.repairSpeedMultiplier) repairSpeedMultiplier *= fx.repairSpeedMultiplier;
        if (fx.rearmMultiplier) rearmMultiplier = Math.max(rearmMultiplier, fx.rearmMultiplier);
    }

    const lengthTiles = (isOperationalBuilding(yardEntity) ? baseTiles : 0) + extraSlipwayTiles;
    return {
        lengthTiles,
        baseTiles,
        totalPieces: slipwayParts.length,
        hasDryDock,
        extraRepairBerths,
        buildSpeedMultiplier,
        repairSpeedMultiplier: Math.round(repairSpeedMultiplier * 100) / 100,
        rearmMultiplier,
        extraExitFootprints,
        allowedShipsLabel: allowedShipsLabel(lengthTiles)
    };
}

/** Public query: effective slipway length and naval port bonuses for a naval yard. */
export function getEffectiveSlipwayLength(world, yardEntity, buildingDefs = null, tileSize = DEFAULT_TILE_SIZE) {
    if (!yardEntity) return computeSlipwaySummary(null, [], buildingDefs, tileSize);
    const side = sideOf(yardEntity);
    const parts = partsOfParent(world, side, yardEntity.id, buildingDefs);
    return computeSlipwaySummary(yardEntity, parts, buildingDefs, tileSize);
}

/** Check whether `unitDef` can be built at `yardEntity`. */
export function checkShipEligibilityAtYard(world, yardEntity, unitDef, buildingDefs = null, tileSize = DEFAULT_TILE_SIZE) {
    const req = requiredSlipwayLengthForUnit(unitDef);
    const slip = getEffectiveSlipwayLength(world, yardEntity, buildingDefs, tileSize);
    if (slip.lengthTiles < req) {
        const missingSlipwayTiles = req - slip.lengthTiles;
        const missingPieces = Math.ceil(missingSlipwayTiles / DEFAULT_SLIPWAY_PIECE_TILES);
        return {
            ok: false,
            missingSlipwayTiles,
            missingPieces,
            reason: `Needs ${missingPieces} more slipway ${missingPieces === 1 ? "piece" : "pieces"} (${slip.lengthTiles}/${req} tiles)`
        };
    }
    return { ok: true, missingSlipwayTiles: 0, missingPieces: 0, reason: "" };
}

/** Compute pier mooring berth count and boarding speed multiplier from attached `pier-berth` & `harbour-crane` parts. */
function computePierSummary(pierEntity, parts = [], buildingDefs = null) {
    const b = pierEntity?.getComponent?.(BuildingComponent);
    const pDef = lookupDef(buildingDefs, b?.buildingType);
    let maxBerths = Number.isFinite(pDef?.baseBerths) ? pDef.baseBerths : 2;
    let boardSpeedMultiplier = 1;
    const finished = parts.filter(isFinishedBuilding);
    const berthEntities = [];
    for (const p of finished) {
        const fx = lookupDef(buildingDefs, p.getComponent(BuildingComponent).buildingType)?.partEffects || {};
        if (fx.berths) {
            maxBerths += fx.berths;
            berthEntities.push(p);
        }
        if (fx.boardSpeedMultiplier) boardSpeedMultiplier = Math.max(boardSpeedMultiplier, fx.boardSpeedMultiplier);
    }
    return { maxBerths, boardSpeedMultiplier, berthEntities, parts: finished };
}

/** Public query: pier expansion summary. */
export function getPierExpansionSummary(world, pierEntity, buildingDefs = null) {
    if (!pierEntity) return computePierSummary(null, [], buildingDefs);
    const parts = partsOfParent(world, sideOf(pierEntity), pierEntity.id, buildingDefs);
    return computePierSummary(pierEntity, parts, buildingDefs);
}

/** Compute extended train-station bounds, wagon capacity, siding count, and load/refuel multipliers. */
function computeStationSummary(stationEntity, parts = [], buildingDefs = null, tileSize = DEFAULT_TILE_SIZE) {
    const sfp = footprintOfEntity(stationEntity, buildingDefs, tileSize);
    const b = stationEntity?.getComponent?.(BuildingComponent);
    const sDef = lookupDef(buildingDefs, b?.buildingType);
    let wagonSlots = Number.isFinite(sDef?.baseWagonSlots) ? sDef.baseWagonSlots : 1;
    let platformTiles = sfp ? Math.max(sfp.width, sfp.height) : 3;
    let extraTrains = 0;
    let loadSpeedMultiplier = 1;
    let refuelRateMultiplier = 1;
    let hasHeavyRamp = false;

    const axis = sfp && sfp.height > sfp.width ? "vertical" : "horizontal";
    let minX = sfp ? (sfp.tx * tileSize) : 0;
    let maxX = sfp ? ((sfp.tx + sfp.width) * tileSize) : 0;
    let minY = sfp ? (sfp.ty * tileSize) : 0;
    let maxY = sfp ? ((sfp.ty + sfp.height) * tileSize) : 0;

    for (const p of parts.filter(isFinishedBuilding)) {
        const pb = p.getComponent(BuildingComponent);
        const fx = lookupDef(buildingDefs, pb.buildingType)?.partEffects || {};
        if (fx.wagonSlots) {
            wagonSlots += fx.wagonSlots;
            const pfp = footprintOfEntity(p, buildingDefs, tileSize);
            if (pfp) {
                if (axis === "vertical") {
                    minY = Math.min(minY, pfp.ty * tileSize);
                    maxY = Math.max(maxY, (pfp.ty + pfp.height) * tileSize);
                } else {
                    minX = Math.min(minX, pfp.tx * tileSize);
                    maxX = Math.max(maxX, (pfp.tx + pfp.width) * tileSize);
                }
            }
        }
        if (fx.platformTiles) platformTiles += fx.platformTiles;
        if (fx.extraTrains) extraTrains += fx.extraTrains;
        if (fx.loadSpeedMultiplier) loadSpeedMultiplier = Math.max(loadSpeedMultiplier, fx.loadSpeedMultiplier);
        if (fx.refuelRateMultiplier) refuelRateMultiplier = Math.max(refuelRateMultiplier, fx.refuelRateMultiplier);
        if (fx.heavyRamp) hasHeavyRamp = true;
    }

    return {
        wagonSlots,
        platformTiles,
        extraTrains,
        loadSpeedMultiplier,
        refuelRateMultiplier,
        hasHeavyRamp,
        axis,
        minX,
        maxX,
        minY,
        maxY
    };
}

/** Public query: train station expansion summary. */
export function getStationExpansionSummary(world, stationEntity, buildingDefs = null, tileSize = DEFAULT_TILE_SIZE) {
    if (!stationEntity) return computeStationSummary(null, [], buildingDefs, tileSize);
    const parts = partsOfParent(world, sideOf(stationEntity), stationEntity.id, buildingDefs);
    return computeStationSummary(stationEntity, parts, buildingDefs, tileSize);
}

/** Build a human-readable placement preview string describing what changes when placing a part. */
function buildPartPreviewSummary(world, parentEntity, partDef, buildingDefs, tileSize) {
    const pb = parentEntity.getComponent(BuildingComponent);
    const parentName = effectiveDef(buildingDefs, pb.buildingType, pb.faction)?.name || pb.buildingType;
    const fx = partDef.partEffects || {};
    if (partDef.partKind === "runway") {
        const cur = getEffectiveRunwayLength(world, parentEntity, buildingDefs, tileSize);
        const nextLen = cur.lengthTiles + (Number(fx.runwayTiles) || DEFAULT_RUNWAY_PIECE_TILES);
        return `Joins ${parentName}: runway ${cur.lengthTiles} -> ${nextLen} tiles (${allowedAircraftLabel(nextLen)})`;
    }
    if (partDef.partKind === "slipway") {
        const cur = getEffectiveSlipwayLength(world, parentEntity, buildingDefs, tileSize);
        const nextLen = cur.lengthTiles + (Number(fx.slipwayTiles) || DEFAULT_SLIPWAY_PIECE_TILES);
        return `Joins ${parentName}: slipway ${cur.lengthTiles} -> ${nextLen} tiles (${allowedShipsLabel(nextLen)})`;
    }
    if (partDef.partKind === "platform") {
        const cur = getStationExpansionSummary(world, parentEntity, buildingDefs, tileSize);
        const nextWagons = cur.wagonSlots + (Number(fx.wagonSlots) || 1);
        return `Joins ${parentName}: ${nextWagons} wagons (${nextWagons * 12} cargo capacity)`;
    }
    if (fx.pierBerths || fx.berths) {
        const cur = getPierExpansionSummary(world, parentEntity, buildingDefs);
        return `Joins ${parentName}: ${cur.maxBerths} -> ${cur.maxBerths + (fx.berths || 0)} ship berths`;
    }
    if (fx.dryDock) return `Joins ${parentName}: enables below-waterline repair (<50% HP) & +1 berth`;
    if (fx.shelteredPads) return `Joins ${parentName}: +${fx.shelteredPads} sheltered places & +1 repair bay`;
    if (fx.openPads) return `Joins ${parentName}: +${fx.openPads} open aircraft stand`;
    if (fx.heliPads) return `Joins ${parentName}: +${fx.heliPads} helicopter pad`;
    if (fx.rearmMultiplier) return `Joins ${parentName}: ${fx.rearmMultiplier}x rearm & refuel speed (volatile!)`;
    if (fx.extraRunwaySlot) return `Joins ${parentName}: +1 simultaneous runway operation`;
    if (fx.extraTrains) return `Joins ${parentName}: +1 train on railway & ${fx.loadSpeedMultiplier || 1}x load speed`;
    if (fx.heavyRamp) return `Joins ${parentName}: heavy vehicle ramp & ${fx.refuelRateMultiplier || 1}x fuel fill`;
    if (fx.buildSpeedMultiplier) return `Joins ${parentName}: ${fx.buildSpeedMultiplier}x build, ${fx.repairSpeedMultiplier || 1}x repair`;
    return `Joins ${parentName}`;
}

/**
 * Evaluate placement of a modular building part at `(tx, ty)`.
 * Returns `{ valid, reason, message, cells, footprint, facing, targetParentId, previewSummary }`.
 */
export function evaluatePartPlacement({
    world,
    tileMap,
    side,
    faction = null,
    buildingType,
    def,
    tx,
    ty,
    facing = null,
    buildingDefs = null,
    site = null,
    extraChainFps = [],
    friendlyBuildings = []
}) {
    const tileSize = tileMap?.tileSize || DEFAULT_TILE_SIZE;
    const partDef = faction ? definitionForFaction(def, faction) : def;
    const kind = partDef?.partKind || "adjacent";
    const parents = findMatchingParents(world, side, partDef?.partOf || [], buildingDefs);

    const makeFail = (reason, w, h, f = 2, cells = null) => ({
        valid: false,
        reason,
        message: PART_MESSAGES[reason] || reason,
        nearBase: false,
        cells: cells || Array.from({ length: h }, () => Array(w).fill(false)),
        blockedTiles: [],
        facing: f,
        targetParentId: null,
        previewSummary: "",
        footprint: { tx, ty, width: w, height: h }
    });

    const isPad = partDef?.partEffects?.heliPads > 0;
    if (parents.length === 0 && !(isPad && friendlyBuildings.length > 0)) {
        return makeFail(PART_REASONS.NO_PARENT, partDef?.width || 1, partDef?.height || 1);
    }

    // Coastal `dry-dock` uses full coastal placement rules and attaches to nearby naval-yard
    if (kind === "coastal") {
        const chosenFacing = facing === null || facing === undefined
            ? autoCoastFacing(tileMap, tx, ty, partDef)
            : ((Math.trunc(Number(facing) || 0) % 4) + 4) % 4;
        const coastal = evaluateCoastalPlacement({
            tileMap, tx, ty, def: partDef, facing: chosenFacing, friendlyBuildings: [], allowInitialBase: true, site
        });
        if (!coastal.valid) {
            return { ...coastal, targetParentId: null, previewSummary: "" };
        }
        let targetParent = null;
        let bestDist = Infinity;
        for (const p of parents) {
            const pfp = footprintOfEntity(p, buildingDefs, tileSize);
            const partsFps = partsOfParent(world, side, p.id, buildingDefs)
                .map((e) => footprintOfEntity(e, buildingDefs, tileSize))
                .filter(Boolean);
            const allFps = [pfp, ...partsFps, ...extraChainFps].filter(Boolean);
            const touching = sharesOrthogonalEdge(coastal.footprint, pfp)
                || partsFps.some((fp) => footprintDistanceTiles(coastal.footprint, fp) <= PART_CHAIN_RADIUS_TILES);
            if (!touching) continue;
            const d = Math.min(...allFps.map((fp) => footprintDistanceTiles(coastal.footprint, fp)));
            if (d < bestDist || (d === bestDist && (!targetParent || p.id < targetParent.id))) {
                bestDist = d;
                targetParent = p;
            }
        }
        if (!targetParent) {
            return makeFail(PART_REASONS.TOO_FAR_FROM_PARENT, coastal.footprint.width, coastal.footprint.height, chosenFacing);
        }
        return {
            ...coastal,
            targetParentId: targetParent.id,
            previewSummary: buildPartPreviewSummary(world, targetParent, partDef, buildingDefs, tileSize)
        };
    }

    // Open-water `slipway-piece` or `pier-berth`
    if (kind === "slipway" || kind === "pier-berth") {
        const w0 = partDef?.width || 2;
        const h0 = partDef?.height || (kind === "pier-berth" ? 3 : 2);
        let bestParent = null;
        let bestFacing = 2;
        let bestFp = null;

        for (const p of parents) {
            const pfp = footprintOfEntity(p, buildingDefs, tileSize);
            if (!pfp) continue;
            const f = pfp.facing ?? 2;
            const rot = kind === "pier-berth"
                ? orientedFootprint(w0, h0, f, partDef)
                : { width: w0, height: h0, facing: f };
            const candFp = { tx, ty, width: rot.width, height: rot.height };
            const existingFps = [
                pfp,
                ...partsOfParent(world, side, p.id, buildingDefs)
                    .filter((e) => lookupDef(buildingDefs, e.getComponent(BuildingComponent).buildingType)?.partKind === kind)
                    .map((e) => footprintOfEntity(e, buildingDefs, tileSize)),
                ...extraChainFps
            ].filter(Boolean);

            const aligned = kind === "slipway"
                ? isSlipwayAligned(candFp, pfp, existingFps)
                : isPierBerthAligned(candFp, pfp, existingFps);
            if (aligned) {
                bestParent = p;
                bestFacing = f;
                bestFp = candFp;
                break;
            }
        }

        if (!bestParent) {
            return makeFail(kind === "slipway" ? PART_REASONS.MISALIGNED_SLIPWAY : PART_REASONS.MISALIGNED_PIER_BERTH, w0, h0);
        }

        const water = evaluateWaterOnlyFootprint({ tileMap, tx: bestFp.tx, ty: bestFp.ty, width: bestFp.width, height: bestFp.height, site });
        if (!water.valid) {
            return {
                valid: false,
                reason: water.reason,
                message: PART_MESSAGES[water.reason] || water.reason,
                nearBase: true,
                cells: water.cells,
                blockedTiles: water.blockedTiles,
                facing: bestFacing,
                targetParentId: null,
                previewSummary: "",
                footprint: bestFp
            };
        }
        return {
            valid: true,
            reason: PLACEMENT_REASONS.OK,
            message: "",
            nearBase: true,
            cells: water.cells,
            blockedTiles: [],
            facing: bestFacing,
            targetParentId: bestParent.id,
            previewSummary: buildPartPreviewSummary(world, bestParent, partDef, buildingDefs, tileSize),
            footprint: bestFp
        };
    }

    // Ground parts: `runway`, `platform`, or `adjacent`
    const width = partDef?.width || 1;
    const height = partDef?.height || 1;
    let ground = evaluateBuildingPlacement({
        tileMap, tx, ty, width, height, friendlyBuildings: [], allowInitialBase: true, site
    });
    const fp = { tx, ty, width, height };

    if (kind === "platform" && isRailwayBlockingPlatform({ world, side, footprint: fp, tileSize })) {
        return makeFail(PART_REASONS.TRACK_IN_WAY, width, height);
    }

    let targetParent = null;
    let bestDist = Infinity;
    for (const p of parents) {
        const pfp = footprintOfEntity(p, buildingDefs, tileSize);
        if (!pfp) continue;
        const pParts = partsOfParent(world, side, p.id, buildingDefs)
            .filter((e) => {
                const pk = lookupDef(buildingDefs, e.getComponent(BuildingComponent).buildingType)?.partKind;
                return kind === "adjacent" || pk === kind;
            })
            .map((e) => footprintOfEntity(e, buildingDefs, tileSize))
            .filter(Boolean);
        const chainFps = [pfp, ...pParts, ...extraChainFps];

        let ok = false;
        if (kind === "runway") ok = isRunwayAligned(fp, chainFps);
        else if (kind === "platform") ok = isPlatformAligned(fp, chainFps);
        else ok = sharesOrthogonalEdge(fp, pfp) || [...pParts, ...extraChainFps].some((efp) => footprintDistanceTiles(fp, efp) <= PART_CHAIN_RADIUS_TILES);

        if (!ok) continue;
        const d = Math.min(...chainFps.map((efp) => footprintDistanceTiles(fp, efp)));
        if (d < bestDist || (d === bestDist && (!targetParent || p.id < targetParent.id))) {
            bestDist = d;
            targetParent = p;
        }
    }

    if (!targetParent && isPad && friendlyBuildings.length > 0) { // anywhere in the base it is just a place to land (B22)
        ground = evaluateBuildingPlacement({ tileMap, tx, ty, width, height, friendlyBuildings, site });
    } else if (!targetParent) {
        const failReason = kind === "runway"
            ? PART_REASONS.MISALIGNED_RUNWAY
            : kind === "platform"
                ? PART_REASONS.MISALIGNED_PLATFORM
                : PART_REASONS.TOO_FAR_FROM_PARENT;
        return makeFail(failReason, width, height, 2, ground.cells);
    }

    if (!ground.valid) {
        return {
            ...ground,
            facing: 2,
            targetParentId: null,
            previewSummary: ""
        };
    }

    let previewSummary = targetParent ? buildPartPreviewSummary(world, targetParent, partDef, buildingDefs, tileSize) : "A place to land";
    let wayIn = null;
    if (isPad) {
        const { ways, hasWayOff } = waysOfPad(world, fp, { buildingDefs, tileMap, tileSize });
        const reason = ways.length === 0 ? PART_REASONS.NO_WAY_IN : hasWayOff ? null : PART_REASONS.NO_WAY_OFF;
        if (reason) {
            const cells = ground.cells.map((row) => row.map(() => false));
            return { ...ground, cells, valid: false, reason, message: PART_MESSAGES[reason], facing: 2, targetParentId: null, previewSummary: "" };
        }
        wayIn = wayShown(fp, ways[0]);
        previewSummary += `. Helicopters come in from the ${ways[0].name}`;
    }
    return { ...ground, facing: 2, targetParentId: targetParent?.id ?? null, previewSummary, wayIn };
}

/**
 * Plan a collinear drag-to-lay strip of `runway-piece`, `platform-piece`, or
 * `slipway-piece` footprints from `startTile` toward `endTile`.
 */
export function planLinearPartDrag({
    world,
    tileMap,
    side,
    faction = null,
    buildingType,
    def,
    startTx,
    startTy,
    endTx,
    endTy,
    buildingDefs = null,
    maxCount = 8
}) {
    const first = evaluatePartPlacement({
        world, tileMap, side, faction, buildingType, def, tx: startTx, ty: startTy, buildingDefs
    });
    const out = [first];
    if (!first.valid) return out;

    const kind = def?.partKind || "runway";
    const { width, height } = first.footprint;
    const isVertical = kind === "slipway" && (first.facing === 0 || first.facing === 2);
    const stepX = isVertical ? 0 : (endTx >= startTx ? width : -width);
    const stepY = isVertical ? (endTy >= startTy ? height : -height) : 0;
    const delta = isVertical ? Math.abs(endTy - startTy) : Math.abs(endTx - startTx);
    const stride = isVertical ? height : width;
    const extraSteps = Math.min(maxCount - 1, Math.floor(delta / Math.max(1, stride)));

    const chainFps = [first.footprint];
    for (let i = 1; i <= extraSteps; i++) {
        const tx = startTx + stepX * i;
        const ty = startTy + stepY * i;
        const next = evaluatePartPlacement({
            world, tileMap, side, faction, buildingType, def, tx, ty, buildingDefs, extraChainFps: chainFps
        });
        out.push(next);
        if (!next.valid) break;
        chainFps.push(next.footprint);
    }
    return out;
}
