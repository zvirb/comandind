/**
 * Three-faction campaign set-pieces (CM09):
 * - Story set-piece fallback definitions for GT12 sprites (`station-one`,
 *   `power-tower`, `alpine-cooling-station`, `sealed-crystal-furnace`,
 *   `smokeless-furnace-lowloader`, `truce-medical-tent`)
 * - Pale-blue UN turret-band paint variant for Geneva tanks (`un-band`)
 * - Multi-faction player resolution & scripted diplomacy rules (Panels 2.4-4.1)
 * - Convoy waypoint-route spawning, escort & ambush crate-raid tracking (Panel 2.2)
 * - Unified Act V `04:00:00`..`04:01:05` Power-Tower Ring & Station One
 *   three-witness catastrophe state machine (Panels 4.6-5.2, certification.md)
 *
 * Pure deterministic module: zero DOM, PIXI, Date.now(), or Math.random().
 */

import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../ecs/Component.js";
import { canArtillerySpotTarget, intrinsicSightTiles, observerSightTiles } from "../ecs/combat/artillerySpotting.js";
import { effectiveStratosphericMaxRangeTiles, getStratosphericGunSpec } from "../ecs/combat/stratosphericGun.js";
import { areSidesAllied, areSidesEnemies, sideOf } from "../ecs/combat/targeting.js";
import { ResourceNodeComponent } from "../ecs/ResourceComponents.js";
import { atBase, baseAt } from "../game/baseStocks.js";
import { addCredits, addFactionResource } from "../game/matchState.js";
import { getDiplomacyRelation, normalizeMatchPlayers, setDiplomacyRelation } from "../game/players.js";
import { DEFAULT_TILE_SIZE } from "../map/TileMap.js";
import { haltUnit, orderUnitTo } from "./missionOrders.js";

/** Paint variant worn by Geneva tanks operating under the UN flag (Panels 2.4, 3.2). */
export const UN_BAND_PAINT_VARIANT = "un-band";

/** Story set-piece building IDs whose chimneys/structures never emit smoke (CM09 Do #6). */
export const SMOKELESS_STORY_BUILDINGS = Object.freeze(new Set([
    "sealed-crystal-furnace",
    "smokeless-furnace-pad"
]));

/** Story set-piece buildings backed by packed GT12 sprites (`public/assets/atlases/manifest.json`). */
export const STORY_SETPIECE_BUILDINGS = Object.freeze({
    "station-one": Object.freeze({
        id: "station-one",
        name: "Station One",
        width: 5,
        height: 5,
        tier: 4,
        prerequisites: Object.freeze([]),
        cost: 0,
        costs: Object.freeze({}),
        health: 2600,
        armour: "concrete",
        power: 0,
        powerRequired: 0,
        sight: 10,
        terrain: Object.freeze(["clear"]),
        factions: Object.freeze(["factionC"]),
        spriteId: "n-story-station-one",
        setpieceAnimation: "idle",
        neverSmokes: false,
        storySetpiece: true
    }),
    "power-tower": Object.freeze({
        id: "power-tower",
        name: "Crystal Power Tower",
        width: 3,
        height: 3,
        tier: 4,
        prerequisites: Object.freeze([]),
        cost: 0,
        costs: Object.freeze({}),
        health: 1100,
        armour: "concrete",
        power: 500,
        powerRequired: 0,
        powerRange: 14,
        energyType: "clean",
        sight: 8,
        terrain: Object.freeze(["clear"]),
        factions: Object.freeze(["factionC"]),
        spriteId: "c-1950-crystal-ring-station",
        setpieceAnimation: "idle",
        neverSmokes: true,
        storySetpiece: true
    }),
    "alpine-cooling-station": Object.freeze({
        id: "alpine-cooling-station",
        name: "Alpine Cooling Station",
        width: 3,
        height: 3,
        tier: 3,
        prerequisites: Object.freeze([]),
        cost: 0,
        costs: Object.freeze({}),
        health: 950,
        armour: "concrete",
        power: 0,
        powerRequired: 0,
        sight: 8,
        terrain: Object.freeze(["clear"]),
        factions: Object.freeze(["factionC"]),
        spriteId: "n-story-alpine-cooling-station",
        setpieceAnimation: "active",
        neverSmokes: false,
        storySetpiece: true
    }),
    "sealed-crystal-furnace": Object.freeze({
        id: "sealed-crystal-furnace",
        name: "Geneva Sealed Crystal Furnace",
        width: 3,
        height: 3,
        tier: 2,
        prerequisites: Object.freeze([]),
        cost: 0,
        costs: Object.freeze({}),
        health: 900,
        armour: "concrete",
        power: 0,
        powerRequired: 0,
        sight: 6,
        terrain: Object.freeze(["clear"]),
        factions: Object.freeze(["factionC"]),
        spriteId: "n-story-smokeless-furnace-pad",
        setpieceAnimation: "cold",
        neverSmokes: true,
        storySetpiece: true
    }),
    "smokeless-furnace-pad": Object.freeze({
        id: "smokeless-furnace-pad",
        name: "Geneva Sealed Crystal Furnace",
        width: 3,
        height: 3,
        tier: 2,
        prerequisites: Object.freeze([]),
        cost: 0,
        costs: Object.freeze({}),
        health: 900,
        armour: "concrete",
        power: 0,
        powerRequired: 0,
        sight: 6,
        terrain: Object.freeze(["clear"]),
        factions: Object.freeze(["factionC"]),
        spriteId: "n-story-smokeless-furnace-pad",
        setpieceAnimation: "cold",
        neverSmokes: true,
        storySetpiece: true
    }),
    "truce-medical-tent": Object.freeze({
        id: "truce-medical-tent",
        name: "Truce Medical Tent",
        width: 3,
        height: 3,
        tier: 1,
        prerequisites: Object.freeze([]),
        cost: 0,
        costs: Object.freeze({}),
        health: 400,
        armour: "wood",
        power: 0,
        powerRequired: 0,
        sight: 6,
        terrain: Object.freeze(["clear"]),
        factions: Object.freeze(["factionA"]),
        spriteId: "n-story-truce-medical-tent",
        setpieceAnimation: "open",
        neverSmokes: true,
        storySetpiece: true
    })
});

/** Things of ordinary people that a mission puts on its map: they belong to nobody and nobody builds them. */
export const STORY_PROPS = Object.freeze(Object.fromEntries([
    ["n-1950-fishing-boats", "Fishing boats", 2, 1, 200],
    ["n-1950-family-tent-1", "Family tent", 1, 1, 80],
    ["n-1950-family-tent-2", "Family tent", 1, 1, 80],
    ["n-1950-family-tent-3", "Family tent", 1, 1, 80],
    ["n-1950-camp-kitchen", "Camp kitchen", 2, 2, 160],
    ["n-1950-camp-water-tank", "Water tank", 1, 1, 120]
].map(([id, name, width, height, health]) => [id, Object.freeze({
    id,
    name,
    width,
    height,
    health,
    tier: 1,
    prerequisites: Object.freeze([]),
    cost: 0,
    costs: Object.freeze({}),
    armour: "wood",
    power: 0,
    powerRequired: 0,
    sight: 0,
    factions: Object.freeze([]),
    spriteId: id,
    neverSmokes: true,
    storySetpiece: true
})])));

/** Story set-piece units backed by packed GT12 sprites (`public/assets/atlases/manifest.json`). */
export const STORY_SETPIECE_UNITS = Object.freeze({
    "sealed-crystal-furnace-lowloader": Object.freeze({
        id: "sealed-crystal-furnace-lowloader",
        name: "Sealed Furnace Low-Loader",
        class: "vehicle",
        tier: 2,
        prerequisites: Object.freeze([]),
        cost: 0,
        costs: Object.freeze({}),
        health: 450,
        speed: 45,
        armour: "heavy",
        weapon: null,
        factions: Object.freeze(["factionC"]),
        spriteId: "n-story-smokeless-furnace-lowloader",
        sight: 5,
        movementClass: "wheeled",
        storySetpiece: true
    }),
    "smokeless-furnace-lowloader": Object.freeze({
        id: "smokeless-furnace-lowloader",
        name: "Sealed Furnace Low-Loader",
        class: "vehicle",
        tier: 2,
        prerequisites: Object.freeze([]),
        cost: 0,
        costs: Object.freeze({}),
        health: 450,
        speed: 45,
        armour: "heavy",
        weapon: null,
        factions: Object.freeze(["factionC"]),
        spriteId: "n-story-smokeless-furnace-lowloader",
        sight: 5,
        movementClass: "wheeled",
        storySetpiece: true
    })
});

/** Look up fallback stats for a story set-piece building when absent from `buildings.json`. */
export function getStorySetpieceBuildingInfo(id) {
    return (typeof id === "string" && (STORY_SETPIECE_BUILDINGS[id] || STORY_PROPS[id])) || null;
}

/** Look up fallback stats for a story set-piece unit when absent from `units.json`. */
export function getStorySetpieceUnitInfo(id) {
    return (typeof id === "string" && STORY_SETPIECE_UNITS[id]) || null;
}

/** True iff `buildingType` is a Geneva sealed crystal furnace that must never smoke. */
export function isSmokelessStoryBuilding(buildingType) {
    return typeof buildingType === "string" && SMOKELESS_STORY_BUILDINGS.has(buildingType);
}

/**
 * Resolve the packed GT12 sprite ID for a unit paint variant (currently the
 * pale-blue UN turret band on Geneva tanks, CM09 Do #6), or null if none matches.
 */
export function resolvePaintVariantSpriteId(unitId, faction, paintVariant) {
    if (paintVariant !== UN_BAND_PAINT_VARIANT || typeof unitId !== "string") return null;
    if (unitId === "precision-tank" || (unitId === "main-tank" && faction === "factionC")) {
        return "n-story-gec-tank-un-band";
    }
    if (unitId === "oscillating-light-tank" || (unitId === "light-tank" && faction === "factionC")) {
        return "n-story-gec-light-tank-un-band";
    }
    return null;
}

/** Apply or clear a unit's `paintVariant` and notify visual listeners. */
export function applyEntityPaintVariant(entity, paintVariant = null, { onVisualChange = null } = {}) {
    if (!entity) return false;
    const unit = entity.getComponent?.(UnitComponent);
    if (!unit) return false;
    const next = paintVariant || null;
    if ((unit.paintVariant || null) === next) return false;
    unit.paintVariant = next;
    onVisualChange?.(entity);
    return true;
}

/** Strip a paint variant from every unit belonging to `side` (e.g. Panel 4.1 "Take the bands off"). */
export function stripPaintVariantFromSide(world, side, paintVariant = UN_BAND_PAINT_VARIANT, { onVisualChange = null } = {}) {
    if (!world?.entities || !side) return 0;
    let stripped = 0;
    for (const entity of Array.from(world.entities)) {
        if (!entity || !entity.active || entity.destroyed) continue;
        const unit = entity.getComponent?.(UnitComponent);
        if (!unit) continue;
        const owner = unit.playerId ?? unit.faction ?? null;
        if (owner !== side) continue;
        if (paintVariant && unit.paintVariant !== paintVariant) continue;
        unit.paintVariant = null;
        onVisualChange?.(entity);
        stripped++;
    }
    return stripped;
}

/** True iff `entity` is alive (active, not destroyed, positive HP). */
function isEntityAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent?.(HealthComponent);
    return !hp || (!hp.isDead && hp.currentHealth > 0);
}

function ownerOfEntity(entity) {
    const b = entity?.getComponent?.(BuildingComponent);
    if (b) return b.playerId ?? b.faction ?? null;
    const u = entity?.getComponent?.(UnitComponent);
    if (u) return u.playerId ?? u.faction ?? null;
    return null;
}

function tagOfEntity(entity) {
    if (!entity) return null;
    if (entity.missionTag) return entity.missionTag;
    const b = entity.getComponent?.(BuildingComponent);
    if (b?.missionTag) return b.missionTag;
    const u = entity.getComponent?.(UnitComponent);
    if (u?.missionTag) return u.missionTag;
    return null;
}

function typeOfEntity(entity) {
    const b = entity?.getComponent?.(BuildingComponent);
    if (b) return b.buildingType;
    const u = entity?.getComponent?.(UnitComponent);
    if (u) return u.unitType;
    return null;
}

/**
 * Resolve 2- or 3-faction player definitions from a mission file so campaign
 * missions can spawn two independent opposing AI factions on one map (CM09 Do #1).
 */
export function resolveMissionPlayers(mission, { playerId = null, difficulty = null } = {}) {
    const rawPlayers = Array.isArray(mission?.players) && mission.players.length > 0
        ? mission.players
        : null;
    const norm = normalizeMatchPlayers(rawPlayers, {
        playerFaction: mission?.faction || "factionA",
        playerId
    });
    if (!difficulty) return norm.players;
    return norm.players.map((p) => (
        p && p.isHuman === false
            ? { ...p, type: difficulty, aiDifficulty: difficulty }
            : p
    ));
}

/**
 * Apply scripted diplomacy entries `[{ sideA, sideB, relation, stripPaintVariant }]`.
 * When a formerly allied pair flips to hostile, automatically strips the UN band
 * paint variant from factionC units on both sides unless `stripPaintVariant === false`.
 */
export function applyMissionDiplomacyRules(rules = [], worldOrMatch = null, { world = null, onVisualChange = null } = {}) {
    if (!Array.isArray(rules) || rules.length === 0 || !worldOrMatch) return [];
    const targetWorld = world || (worldOrMatch.entities ? worldOrMatch : null);
    const applied = [];
    for (const rule of rules) {
        if (!rule || !rule.sideA || !rule.sideB || !rule.relation) continue;
        const prev = getDiplomacyRelation(worldOrMatch, rule.sideA, rule.sideB);
        const rel = setDiplomacyRelation(worldOrMatch, rule.sideA, rule.sideB, rule.relation);
        if (!rel) continue;
        const shouldStrip = rule.stripPaintVariant === true
            || (rule.stripPaintVariant !== false && prev === "allied" && rel === "hostile");
        let strippedCount = 0;
        if (shouldStrip && targetWorld?.entities) {
            strippedCount += stripPaintVariantFromSide(targetWorld, rule.sideA, UN_BAND_PAINT_VARIANT, { onVisualChange });
            strippedCount += stripPaintVariantFromSide(targetWorld, rule.sideB, UN_BAND_PAINT_VARIANT, { onVisualChange });
        }
        applied.push({
            sideA: rule.sideA,
            sideB: rule.sideB,
            previous: prev,
            relation: rel,
            strippedCount
        });
    }
    return applied;
}

/** Build deterministic convoy tracking state from `mission.convoys` (CM09 Do #2). */
export function createConvoyTracker(convoysSpec = []) {
    const convoys = (Array.isArray(convoysSpec) ? convoysSpec : []).map((spec) => {
        const count = Math.max(1, Math.trunc(Number(spec.count) || 1));
        const waypoints = (Array.isArray(spec.waypoints) ? spec.waypoints : []).map((wp) => ({
            tx: Number(wp.tx) || 0,
            ty: Number(wp.ty) || 0
        }));
        return {
            id: String(spec.id),
            owner: String(spec.owner || "factionA"),
            unitType: String(spec.unitType || "cargo-truck"),
            total: count,
            spawnAtSeconds: Math.max(0, Number(spec.spawnAtSeconds) || 0),
            intervalSeconds: Math.max(0, Number(spec.intervalSeconds) || 0),
            spawn: spec.spawn
                ? { tx: Number(spec.spawn.tx) || 0, ty: Number(spec.spawn.ty) || 0 }
                : (waypoints[0] ? { ...waypoints[0] } : { tx: 4, ty: 4 }),
            waypoints,
            arrivalRadiusTiles: Math.max(0.5, Number(spec.arrivalRadiusTiles) || 2),
            cratesPerTruck: Math.max(0, Math.trunc(Number(spec.cratesPerTruck) || 1)),
            crateResource: spec.crateResource ? String(spec.crateResource) : null,
            paintVariant: spec.paintVariant || null,
            tag: spec.tag ? String(spec.tag) : null,
            despawnOnArrival: spec.despawnOnArrival !== false,
            arrivalResources: spec.arrivalResources ? { ...spec.arrivalResources } : null,
            speedShare: Number(spec.speedShare) > 0 ? Number(spec.speedShare) : 1,
            stopsAtCrystal: Boolean(spec.stopsAtCrystal), // a train: it waits until its track is burnt free
            waitsForEvent: Boolean(spec.waitsForEvent), // drives off when the action "start-convoy" says so
            spawnedCount: 0,
            arrived: 0,
            destroyed: 0,
            cratesDropped: 0,
            raidedCrates: 0,
            trucks: []
        };
    });
    return {
        convoys,
        crates: [],
        nextCrateId: 1
    };
}

/** Shift convoy spawn and waypoint tile coordinates when a campaign map grows. */
export function shiftConvoys(tracker, { dx = 0, dy = 0 } = {}, tileSize = DEFAULT_TILE_SIZE) {
    if (!tracker || (!dx && !dy)) return;
    for (const convoy of tracker.convoys || []) {
        convoy.spawn.tx += dx;
        convoy.spawn.ty += dy;
        for (const wp of convoy.waypoints || []) {
            wp.tx += dx;
            wp.ty += dy;
        }
    }
    for (const crate of tracker.crates || []) {
        crate.x += dx * tileSize;
        crate.y += dy * tileSize;
    }
}

export function serializeConvoys(tracker) {
    if (!tracker) return null;
    return JSON.parse(JSON.stringify(tracker));
}

export function restoreConvoys(tracker, saved) {
    if (!tracker || !saved || !Array.isArray(saved.convoys)) return;
    tracker.convoys = JSON.parse(JSON.stringify(saved.convoys));
    tracker.crates = Array.isArray(saved.crates) ? JSON.parse(JSON.stringify(saved.crates)) : [];
    tracker.nextCrateId = Math.max(1, Math.trunc(Number(saved.nextCrateId) || 1));
}

/** An event sends a waiting convoy on its way. */
export function startConvoy(tracker, convoyId, elapsedSeconds) {
    const convoy = tracker?.convoys.find(({ id }) => id === convoyId);
    if (!convoy?.waitsForEvent) return false;
    convoy.waitsForEvent = false;
    convoy.spawnAtSeconds += elapsedSeconds;
    return true;
}

/** External hook for EC28 salvage pickups to credit a convoy's raided crate total. */
export function recordConvoyCrateRaided(tracker, convoyId, count = 1) {
    if (!tracker || !convoyId) return 0;
    const convoy = tracker.convoys.find((c) => c.id === convoyId);
    if (!convoy) return 0;
    const amt = Math.max(0, Math.trunc(Number(count) || 0));
    convoy.raidedCrates += amt;
    return convoy.raidedCrates;
}

function findEntityById(world, entityId) {
    if (!world?.entities || entityId == null) return null;
    for (const e of world.entities) {
        if (e && e.id === entityId) return e;
    }
    return null;
}

function hasLiveMovementSystem(world) {
    const systems = world?.systems;
    if (!Array.isArray(systems)) return false;
    return systems.some((s) => s && !s.destroyed && s.constructor?.name === "MovementSystem");
}

const TRAIN_LOOK_TILES = 6;

function issueTruckMove(entity, wp, tileSize) {
    const gx = (wp.tx + 0.5) * tileSize;
    const gy = (wp.ty + 0.5) * tileSize;
    orderUnitTo(entity, "move", { x: gx, y: gy });
}

/**
 * Step all active convoys: spawn scheduled haulage trucks, guide them along
 * their tile waypoints, detect arrivals and deaths, drop salvage crates, and
 * handle hostile pickups.
 *
 * @returns {{convoyId: string, stage: "over" | "lost" | "arrived" | "blocked"}[]} what happened in this step: a convoy
 *     whose last truck is in or gone, its first truck lost, one truck in, or a train that stopped at crystals
 */
export function stepConvoys(tracker, {
    world,
    match = null,
    tileMap = null,
    entityFactory = null,
    rules = null,
    elapsedSeconds = 0,
    deltaSeconds = 0,
    spawnFn = null,
    removeFn = null,
    playerSide = null
} = {}) {
    const happened = [];
    if (!tracker || !world || typeof spawnFn !== "function") return happened;
    const tileSize = tileMap?.tileSize ?? entityFactory?.gameData?.getTileSize?.() ?? DEFAULT_TILE_SIZE;
    const useDirectMove = !hasLiveMovementSystem(world);
    const livingEntities = Array.from(world.entities || []).filter(isEntityAlive);

    for (const convoy of tracker.convoys || []) {
        // 1. Spawn scheduled trucks whose launch time has elapsed.
        const wasOver = isConvoyOver(convoy);
        while (!convoy.waitsForEvent && convoy.spawnedCount < convoy.total) {
            const idx = convoy.spawnedCount;
            const dueAt = convoy.spawnAtSeconds + idx * convoy.intervalSeconds;
            if (elapsedSeconds < dueAt) break;
            const created = spawnFn({
                kind: "unit",
                type: convoy.unitType,
                owner: convoy.owner,
                tx: convoy.spawn.tx,
                ty: convoy.spawn.ty,
                count: 1,
                tag: convoy.tag || undefined,
                paintVariant: convoy.paintVariant || undefined
            }, {
                world,
                tileMap,
                entityFactory,
                defaultOwner: convoy.owner,
                rules
            });
            const truck = created[0] ?? null;
            convoy.spawnedCount++;
            if (!truck) {
                convoy.destroyed++;
                continue;
            }
            truck.convoyId = convoy.id;
            const u = truck.getComponent?.(UnitComponent);
            if (u) {
                u.convoyId = convoy.id;
                u.convoyTruckIndex = idx;
            }
            const engine = truck.getComponent?.(MovementComponent);
            if (engine) engine.speed *= convoy.speedShare;
            const firstPos = truck.getComponent?.(TransformComponent);
            const record = {
                entityId: truck.id,
                index: idx,
                waypointIndex: 0,
                status: "moving",
                lastX: firstPos ? firstPos.x : (convoy.spawn.tx + 0.5) * tileSize,
                lastY: firstPos ? firstPos.y : (convoy.spawn.ty + 0.5) * tileSize
            };
            if (convoy.waypoints.length > 0) {
                issueTruckMove(truck, convoy.waypoints[0], tileSize);
            }
            convoy.trucks.push(record);
        }

        // 2. Track moving trucks along waypoints.
        const arrivalPx = convoy.arrivalRadiusTiles * tileSize;
        for (const rec of convoy.trucks) {
            if (rec.status !== "moving") continue;
            const entity = findEntityById(world, rec.entityId);
            if (!isEntityAlive(entity)) {
                rec.status = "destroyed";
                convoy.destroyed++;
                if (convoy.destroyed === 1) happened.push({ convoyId: convoy.id, stage: "lost" });
                if (convoy.cratesPerTruck > 0) {
                    convoy.cratesDropped += convoy.cratesPerTruck;
                    tracker.crates.push({
                        id: tracker.nextCrateId++,
                        convoyId: convoy.id,
                        owner: convoy.owner,
                        x: rec.lastX,
                        y: rec.lastY,
                        amount: convoy.cratesPerTruck,
                        resource: convoy.crateResource,
                        collected: false
                    });
                }
                continue;
            }
            const tr = entity.getComponent?.(TransformComponent);
            if (!tr) continue;
            // Whoever lost its order on the way, such as in a jam, gets it again
            const orders = entity.getComponent?.(CommandComponent);
            rec.idleSeconds = orders && !orders.currentCommand ? (rec.idleSeconds ?? 0) + deltaSeconds : 0;
            if (rec.idleSeconds > 2 && convoy.waypoints.length > 0) {
                rec.idleSeconds = 0;
                issueTruckMove(entity, convoy.waypoints[Math.min(rec.waypointIndex, convoy.waypoints.length - 1)], tileSize);
            }
            rec.lastX = tr.x;
            rec.lastY = tr.y;

            if (convoy.waypoints.length === 0) continue;
            const wp = convoy.waypoints[Math.min(rec.waypointIndex, convoy.waypoints.length - 1)];
            if (convoy.stopsAtCrystal) {
                const isBlocked = isCrystalAhead(livingEntities, tr, wp, tileSize);
                if (isBlocked && !rec.blocked) happened.push({ convoyId: convoy.id, stage: "blocked" });
                if (isBlocked !== Boolean(rec.blocked)) {
                    if (isBlocked) haltUnit(entity);
                    else issueTruckMove(entity, wp, tileSize);
                }
                rec.blocked = isBlocked;
                if (isBlocked) {
                    rec.idleSeconds = 0;
                    continue;
                }
            }
            const wx = (wp.tx + 0.5) * tileSize;
            const wy = (wp.ty + 0.5) * tileSize;
            let dx = wx - tr.x;
            let dy = wy - tr.y;
            let dist = Math.hypot(dx, dy);

            if (useDirectMove && deltaSeconds > 0 && dist > arrivalPx) {
                const mv = entity.getComponent?.(MovementComponent);
                const speed = Number(mv?.speed) > 0 ? Number(mv.speed) : 120;
                const step = Math.min(dist, speed * deltaSeconds);
                tr.x += (dx / dist) * step;
                tr.y += (dy / dist) * step;
                rec.lastX = tr.x;
                rec.lastY = tr.y;
                dx = wx - tr.x;
                dy = wy - tr.y;
                dist = Math.hypot(dx, dy);
            }

            if (dist <= arrivalPx) {
                if (rec.waypointIndex + 1 < convoy.waypoints.length) {
                    rec.waypointIndex++;
                    issueTruckMove(entity, convoy.waypoints[rec.waypointIndex], tileSize);
                } else {
                    rec.status = "arrived";
                    convoy.arrived++;
                    happened.push({ convoyId: convoy.id, stage: "arrived" });
                    if (match && playerSide) {
                        // The goods go to the base that the convoy came to
                        atBase(match, playerSide, baseAt(match, playerSide, tr.x, tr.y), (stock) => {
                            for (const [resource, amount] of Object.entries(convoy.arrivalResources || {})) addFactionResource(stock, playerSide, resource, amount);
                        });
                    }
                    if (convoy.despawnOnArrival) {
                        if (removeFn) removeFn(entity);
                        else {
                            entity.active = false;
                            entity.destroy?.();
                        }
                    }
                }
            }
        }
        if (!wasOver && isConvoyOver(convoy)) happened.push({ convoyId: convoy.id, stage: "over" });
    }

    // 3. Detect hostile unit raids picking up dropped convoy crates.
    const pickupPx = 1.5 * tileSize;
    for (const crate of tracker.crates || []) {
        if (crate.collected) continue;
        const convoy = tracker.convoys.find((c) => c.id === crate.convoyId);
        for (const entity of livingEntities) {
            if (!entity.getComponent?.(UnitComponent)) continue;
            const pickerSide = ownerOfEntity(entity);
            if (!pickerSide || !areSidesEnemies(pickerSide, crate.owner, world)) continue;
            const tr = entity.getComponent?.(TransformComponent);
            if (!tr) continue;
            if (Math.hypot(tr.x - crate.x, tr.y - crate.y) <= pickupPx) {
                crate.collected = true;
                crate.collectedBy = pickerSide;
                if (convoy) convoy.raidedCrates += crate.amount;
                if (match && crate.resource) {
                    const value = crate.amount * 50;
                    if (crate.resource === "credits") addCredits(match, pickerSide, value);
                    else addFactionResource(match, pickerSide, crate.resource, value);
                }
                break;
            }
        }
    }
    return happened;
}

/** Crystals on the next few tiles of the way, no wider than the track. */
function isCrystalAhead(entities, at, wp, tileSize) {
    const [dx, dy] = [(wp.tx + 0.5) * tileSize - at.x, (wp.ty + 0.5) * tileSize - at.y];
    const away = Math.hypot(dx, dy) || 1;
    return entities.some((entity) => {
        const node = entity.getComponent?.(ResourceNodeComponent);
        if (node?.resourceType !== "crystal" || node.depleted || !(node.currentAmount > 0)) return false;
        const { x, y } = entity.getComponent(TransformComponent);
        const along = ((x - at.x) * dx + (y - at.y) * dy) / away;
        const aside = Math.abs((x - at.x) * dy - (y - at.y) * dx) / away;
        return along > -tileSize && along < TRAIN_LOOK_TILES * tileSize && aside < tileSize * 1.2;
    });
}

/** Every truck of it is in or gone. */
const isConvoyOver = (convoy) => convoy.arrived + convoy.destroyed >= convoy.total;

/** What a goal asks about: one convoy, or several counted as one. */
export function convoyOfGoal(tracker, { convoyId, convoyIds }) {
    const convoys = (tracker?.convoys || []).filter(({ id }) => (convoyIds ? convoyIds.includes(id) : id === convoyId));
    if (convoys.length < 2) return convoys[0] ?? null;
    const sum = (key) => convoys.reduce((all, convoy) => all + convoy[key], 0);
    return { total: sum("total"), arrived: sum("arrived"), destroyed: sum("destroyed"), raidedCrates: sum("raidedCrates"), trucks: convoys.flatMap(({ trucks }) => trucks) };
}

/** Evaluate a `convoy-escort` or `convoy-ambush` goal against current tracker state. */
export function evaluateConvoyGoal(tracker, goal) {
    if (!tracker || !goal) return { done: false, failed: false, reason: null };
    const convoy = convoyOfGoal(tracker, goal);
    if (!convoy) return { done: false, failed: false, reason: null };

    if (goal.type === "convoy-escort") {
        const minArrived = Math.max(1, Math.trunc(Number(goal.minArrived ?? goal.count ?? convoy.total)));
        const maxLost = Number.isInteger(goal.maxLost) ? goal.maxLost : null;
        if (maxLost !== null && convoy.destroyed > maxLost) {
            return { done: false, failed: true, reason: "convoy-lost" };
        }
        if (convoy.total - convoy.destroyed < minArrived) {
            return { done: false, failed: true, reason: "convoy-lost" };
        }
        if (convoy.arrived >= minArrived) {
            return { done: true, failed: false, reason: null };
        }
        return { done: false, failed: false, reason: null };
    }

    if (goal.type === "convoy-ambush") {
        const minDestroyed = Number.isInteger(goal.minDestroyed) ? goal.minDestroyed : 0;
        const minRaidedCrates = Number.isInteger(goal.minRaidedCrates) ? goal.minRaidedCrates : 0;
        const needDestroyed = minDestroyed > 0 || minRaidedCrates === 0;
        const targetDestroyed = needDestroyed ? (minDestroyed || 1) : 0;
        const destroyedMet = convoy.destroyed >= targetDestroyed;
        const cratesMet = minRaidedCrates === 0 || convoy.raidedCrates >= minRaidedCrates;
        if (destroyedMet && cratesMet) {
            return { done: true, failed: false, reason: null };
        }
        const resolvedAll = (convoy.arrived + convoy.destroyed) >= convoy.total;
        if (resolvedAll) {
            const uncollectedCrates = tracker.crates
                .filter((c) => c.convoyId === convoy.id && !c.collected)
                .reduce((sum, c) => sum + c.amount, 0);
            const canStillRaid = (convoy.raidedCrates + uncollectedCrates) >= minRaidedCrates;
            if (!destroyedMet || !canStillRaid) {
                return { done: false, failed: true, reason: "convoy-escaped" };
            }
        }
        return { done: false, failed: false, reason: null };
    }

    return { done: false, failed: false, reason: null };
}

function formatClockFromOffset(offsetSeconds) {
    const total = Math.max(0, Math.round(offsetSeconds));
    const hrs = 4 + Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

/**
 * Create the unified Act V `04:00:00`..`04:01:05` Power-Tower Ring & Station One
 * three-witness catastrophe clock state (CM09 Do #3, Do #4, certification.md).
 */
export function createPowerRingFinaleState(spec = {}) {
    const fullLoadAtSeconds = Math.max(10, Number(spec.fullLoadAtSeconds) || 180);
    const holdWarningAtSeconds = Number.isFinite(Number(spec.holdWarningAtSeconds))
        ? Math.min(fullLoadAtSeconds, Math.max(0, Number(spec.holdWarningAtSeconds)))
        : Math.max(0, fullLoadAtSeconds - 15);
    const perspective = spec.perspective === "un" || spec.perspective === "front" ? spec.perspective : "geneva";
    const coolingStationTags = Array.isArray(spec.coolingStationTags) && spec.coolingStationTags.length > 0
        ? spec.coolingStationTags.map(String)
        : ["valais-cooling-1", "valais-cooling-2"];
    const towerTags = Array.isArray(spec.towerTags) ? spec.towerTags.map(String) : [];

    return {
        perspective,
        genevaSide: String(spec.genevaSide || "factionC"),
        unSide: String(spec.unSide || "factionA"),
        frontSide: String(spec.frontSide || "factionB"),
        stationOneTag: String(spec.stationOneTag || "station-one"),
        towerTags,
        minOperationalTowers: Math.max(1, Math.trunc(Number(spec.minOperationalTowers) || Math.max(1, towerTags.length || 1))),
        coolingStationTags,
        railwayGunTag: spec.railwayGunTag ? String(spec.railwayGunTag) : null,
        fullLoadAtSeconds,
        holdWarningAtSeconds,
        valleysLightOffsetSeconds: Math.max(1, Number(spec.valleysLightOffsetSeconds) || 12),
        detonationOffsetSeconds: Math.max(2, Number(spec.detonationOffsetSeconds) || 65),
        // The UN's view: the minutes that the story's clock has left at the start, and how long the dome stays open
        clockStartsMinutesBefore: Math.max(1, Number(spec.clockStartsMinutesBefore) || 30),
        domeOpenSeconds: Math.max(10, Number(spec.domeOpenSeconds) || 90),
        domeSeconds: 0,
        gunShots: {},
        domeVentDelaySeconds: Math.max(0.5, Number(spec.domeVentDelaySeconds) || 4),
        shellFlightSeconds: Math.max(0.5, Number(spec.shellFlightSeconds) || 5),
        wreckDelaySeconds: 1.5,
        autoArmFrontCharges: Boolean(spec.autoArmFrontCharges),
        phase: "charging",
        chargeSeconds: 0,
        postFullLoadSeconds: 0,
        postDetonationSeconds: 0,
        postBreachSeconds: 0,
        ringLoadHoldActive: false,
        ringLoadHoldOverridden: false,
        ringLoadWarningShown: false,
        fullLoadReached: false,
        valleysLit: false,
        coolingChargesDetonated: false,
        frontHoldsBothCoolingStations: false,
        domeOpen: false,
        unHasSpotterOnStationOne: false,
        unRailwayGunInRange: false,
        earlyRailwayShotsRejected: 0,
        winningShotInFlight: false,
        shellImpactRemainingSeconds: 0,
        coreFlashCount: 0,
        genevaObjectiveResolved: false,
        frontObjectiveResolved: false,
        unObjectiveResolved: false,
        failedReason: null,
        eventStream: []
    };
}

export function serializePowerRingFinale(state) {
    if (!state) return null;
    return JSON.parse(JSON.stringify(state));
}

export function restorePowerRingFinale(state, saved) {
    if (!state || !saved || typeof saved !== "object") return;
    Object.assign(state, JSON.parse(JSON.stringify(saved)));
}

function appendBeat(state, beat, clock, elapsedSeconds, details = {}) {
    if (state.eventStream.some((e) => e.beat === beat)) return false;
    state.eventStream.push({
        seq: state.eventStream.length + 1,
        clock,
        beat,
        elapsedSeconds,
        details
    });
    return true;
}

function findTaggedEntities(world, tag) {
    if (!world?.entities || !tag) return [];
    const out = [];
    for (const e of world.entities) {
        if (e && isEntityAlive(e) && tagOfEntity(e) === tag) out.push(e);
    }
    return out;
}

function findStationOne(world, state) {
    return findTaggedEntities(world, state.stationOneTag)[0] ?? null;
}

function countOperationalTowers(world, state) {
    if (!world?.entities) return 0;
    let count = 0;
    const tagSet = state.towerTags.length > 0 ? new Set(state.towerTags) : null;
    for (const e of world.entities) {
        if (!isEntityAlive(e)) continue;
        const b = e.getComponent?.(BuildingComponent);
        if (!b) continue;
        if (tagSet) {
            if (tagSet.has(tagOfEntity(e))) count++;
        } else if (b.buildingType === "power-tower" && ownerOfEntity(e) === state.genevaSide) {
            count++;
        }
    }
    return count;
}

function coolingStationStatus(world, state, tileSize = DEFAULT_TILE_SIZE) {
    const stations = [];
    let heldByFront = 0;
    const saboteurPx = 2.5 * tileSize;
    const living = Array.from(world?.entities || []).filter(isEntityAlive);

    for (const tag of state.coolingStationTags) {
        const entity = living.find((e) => tagOfEntity(e) === tag && e.getComponent?.(BuildingComponent)) ?? null;
        if (!entity) {
            stations.push({ tag, entity: null, alive: false, held: false });
            continue;
        }
        const owner = ownerOfEntity(entity);
        let held = owner === state.frontSide || areSidesAllied(owner, state.frontSide, world);
        if (!held) {
            const stPos = entity.getComponent?.(TransformComponent);
            if (stPos) {
                held = living.some((u) => {
                    const unit = u.getComponent?.(UnitComponent);
                    if (!unit) return false;
                    const uOwner = ownerOfEntity(u);
                    if (uOwner !== state.frontSide && !areSidesAllied(uOwner, state.frontSide, world)) return false;
                    const uPos = u.getComponent?.(TransformComponent);
                    return uPos && Math.hypot(uPos.x - stPos.x, uPos.y - stPos.y) <= saboteurPx;
                });
            }
        }
        if (held) heldByFront++;
        stations.push({ tag, entity, alive: true, held });
    }

    return {
        stations,
        heldByFront,
        allHeld: state.coolingStationTags.length > 0 && heldByFront === state.coolingStationTags.length
    };
}

function findUnRailwayGunInRange(world, state, stationOne, tileMap = null, tileSize = DEFAULT_TILE_SIZE) {
    if (!world?.entities || !stationOne) return null;
    const sPos = stationOne.getComponent?.(TransformComponent);
    if (!sPos) return null;
    const mapW = tileMap?.width ?? 128;
    const mapH = tileMap?.height ?? 128;
    for (const e of world.entities) {
        if (!isEntityAlive(e)) continue;
        const b = e.getComponent?.(BuildingComponent);
        if (!b) continue;
        if (state.railwayGunTag && tagOfEntity(e) !== state.railwayGunTag) continue;
        if (!state.railwayGunTag && b.buildingType !== "railway-siege-gun") continue;
        const owner = ownerOfEntity(e);
        if (owner !== state.unSide && !areSidesAllied(owner, state.unSide, world)) continue;
        const pos = e.getComponent?.(TransformComponent);
        if (!pos) continue;
        const spec = getStratosphericGunSpec(e) || { minRangeTiles: 10, maxRangeTiles: 64 };
        const maxRangeTiles = effectiveStratosphericMaxRangeTiles(spec, tileMap ?? { width: mapW, height: mapH });
        const distTiles = Math.hypot(sPos.x - pos.x, sPos.y - pos.y) / tileSize;
        if (distTiles <= maxRangeTiles) {
            return e;
        }
    }
    return null;
}

/** Shots that fall on closed shutters, or from anything smaller than a railway gun, do nothing. */
const SHUTTERS = 1e9;
const AIM_TILES = 4;

/** A railway gun of the UN that has just fired at Station One: how long its shell flies. */
function newShotAtStationOne(world, state, stationOne, tileSize) {
    const at = stationOne?.getComponent(TransformComponent);
    let shot = null;
    for (const entity of at ? world.entities : []) {
        if (!isEntityAlive(entity) || entity.getComponent(BuildingComponent)?.buildingType !== "railway-siege-gun" || ownerOfEntity(entity) !== state.unSide) continue;
        const combat = entity.getComponent(CombatComponent);
        const firedAt = combat?.lastAttackTime ?? 0;
        const isNew = state.gunShots[entity.id] !== undefined && state.gunShots[entity.id] !== firedAt;
        state.gunShots[entity.id] = firedAt;
        const aim = entity.getComponent(BuildingComponent).bombardSpot ?? combat?.target?.getComponent?.(TransformComponent);
        if (!isNew || !aim || Math.hypot(aim.x - at.x, aim.y - at.y) > AIM_TILES * tileSize) continue;
        const from = entity.getComponent(TransformComponent);
        shot ??= { flightSeconds: Math.hypot(from.x - at.x, from.y - at.y) / tileSize / (getStratosphericGunSpec(entity)?.projectileSpeedTiles ?? 9) };
    }
    return shot;
}

/** What the clock of the story shows, such as "03:42" or "04:01:05". */
function storyClock(state) {
    const two = (n) => String(Math.floor(n)).padStart(2, "0");
    if (state.fullLoadReached) return `04:${two(state.postFullLoadSeconds / 60)}:${two(state.postFullLoadSeconds % 60)}`;
    const left = state.clockStartsMinutesBefore * (1 - state.chargeSeconds / state.fullLoadAtSeconds);
    const minutes = Math.min(239, 240 - Math.ceil(left));
    return `${two(minutes / 60)}:${two(minutes % 60)}`;
}

/** The UN's shot in a few words, for the goal list. */
export function describeUnFinale(state) {
    const clock = storyClock(state);
    if (state.unObjectiveResolved) return `${clock}, hit`;
    if (state.winningShotInFlight) return `${clock}, shell in the air`;
    const ready = !state.unRailwayGunInRange ? "no gun in place" : !state.unHasSpotterOnStationOne ? "nobody sees the dome" : null;
    if (state.domeOpen) return `${clock}, dome open ${Math.ceil(state.domeOpenSeconds - state.domeSeconds)} s: ${ready ?? "fire!"}`;
    return `${clock}, ${ready ?? "gun ready, dome shut"}`;
}

function hasUnSpotterOnStationOne(world, state, stationOne, railwayGun = null, tileMap = null, tileSize = DEFAULT_TILE_SIZE) {
    if (!world?.entities || !stationOne) return false;
    if (railwayGun?.hasComponent?.(CombatComponent)) {
        return canArtillerySpotTarget(railwayGun, stationOne, { world, tileMap, tileSize });
    }
    const sPos = stationOne.getComponent?.(TransformComponent);
    if (!sPos) return false;
    for (const obs of world.entities) {
        if (!isEntityAlive(obs)) continue;
        const obsSide = ownerOfEntity(obs);
        if (!obsSide || (obsSide !== state.unSide && !areSidesAllied(obsSide, state.unSide, world))) continue;
        const obsPos = obs.getComponent?.(TransformComponent);
        if (!obsPos) continue;
        const b = obs.getComponent?.(BuildingComponent);
        const sightTiles = b?.buildingType === "railway-siege-gun"
            ? intrinsicSightTiles(obs)
            : observerSightTiles(obs, tileSize, tileMap);
        if (Math.hypot(obsPos.x - sPos.x, obsPos.y - sPos.y) <= sightTiles * tileSize) {
            return true;
        }
    }
    return false;
}

/** Override Geneva's computer `RING LOAD ABOVE LIMIT` hold warning (Panel 5.1). */
export function overrideRingLoadHold(state) {
    if (!state || !state.ringLoadHoldActive || state.ringLoadHoldOverridden) return false;
    state.ringLoadHoldOverridden = true;
    return true;
}

/**
 * Attempt to detonate the Front's charges on both Valais cooling stations at `04:01:05`.
 * Requires BOTH cooling stations held/rigged by the Front (certification.md).
 */
export function detonateCoolingCharges(state, { world = null, tileSize = DEFAULT_TILE_SIZE, elapsedSeconds = 0, emitIntercept = null } = {}) {
    if (!state) return { ok: false, reason: "no-state" };
    if (state.coolingChargesDetonated) return { ok: false, reason: "already-detonated" };
    if (!state.fullLoadReached || state.postFullLoadSeconds < state.detonationOffsetSeconds) {
        return { ok: false, reason: "too-early" };
    }
    const status = coolingStationStatus(world, state, tileSize);
    state.frontHoldsBothCoolingStations = status.allHeld;
    if (!status.allHeld) {
        return { ok: false, reason: "missing-cooling-station", heldByFront: status.heldByFront };
    }
    _applyCoolingDetonation(state, status.stations, elapsedSeconds, emitIntercept);
    return { ok: true, reason: null };
}

function _applyCoolingDetonation(state, stations, elapsedSeconds, emitIntercept) {
    state.coolingChargesDetonated = true;
    state.postDetonationSeconds = 0;
    state.phase = "cooling-detonated";
    for (const st of stations || []) {
        const b = st.entity?.getComponent?.(BuildingComponent);
        if (b) b.setpieceAnimation = "wreck";
    }
    appendBeat(state, "valais-cooling-detonated", "04:01:05", elapsedSeconds, {
        coolingStations: state.coolingStationTags
    });
    if (state.perspective === "front") {
        state.frontObjectiveResolved = true;
    }
    emitIntercept?.({
        channel: "radio",
        speaker: "Front Signals",
        text: "Both Valais cooling stations are down. Watch the crater dome.",
        timeSeconds: elapsedSeconds
    });
}

/**
 * Attempt to fire the UNCC Stratospheric Railway Gun on Station One.
 * Early shots while `domeOpen === false` are rejected and NEVER count as the winning hit!
 */
export function fireRailwayGunOnStationOne(state, {
    world = null,
    tileMap = null,
    tileSize = DEFAULT_TILE_SIZE,
    elapsedSeconds = 0,
    emitIntercept = null
} = {}) {
    if (!state) return { ok: false, reason: "no-state" };
    if (state.unObjectiveResolved) return { ok: false, reason: "already-breached" };
    if (state.winningShotInFlight) return { ok: false, reason: "shot-in-flight" };
    if (!state.domeOpen) {
        state.earlyRailwayShotsRejected++;
        return { ok: false, reason: "dome-closed" };
    }
    const stationOne = findStationOne(world, state);
    if (!stationOne) return { ok: false, reason: "station-one-missing" };
    const gun = findUnRailwayGunInRange(world, state, stationOne, tileMap, tileSize);
    if (!gun) return { ok: false, reason: "no-railway-gun-in-range" };
    if (!hasUnSpotterOnStationOne(world, state, stationOne, gun, tileMap, tileSize)) {
        return { ok: false, reason: "missing-spotter" };
    }
    state.unRailwayGunInRange = true;
    state.unHasSpotterOnStationOne = true;
    state.winningShotInFlight = true;
    state.shellImpactRemainingSeconds = state.shellFlightSeconds;
    state.phase = "shells-inbound";
    emitIntercept?.({
        channel: "radio",
        speaker: "UN Fire Control",
        text: "Dome open and marked. Stratospheric salvo away.",
        timeSeconds: elapsedSeconds
    });
    return { ok: true, reason: null };
}

/**
 * Advance the unified Act V `04:00:00`..`04:01:05` Power-Tower Ring & Station One
 * catastrophe clock across Geneva, Front, and UN perspectives.
 */
export function stepPowerRingFinale(state, {
    world = null,
    tileMap = null,
    tileSize = DEFAULT_TILE_SIZE,
    deltaSeconds = 0,
    elapsedSeconds = 0,
    emitIntercept = null,
    onBreach = null
} = {}) {
    if (!state || !world) return state;
    const dt = Math.max(0, Number(deltaSeconds) || 0);
    const stationOne = findStationOne(world, state);
    const stationOneBldg = stationOne?.getComponent?.(BuildingComponent) ?? null;
    const operationalTowers = countOperationalTowers(world, state);
    const coolStatus = coolingStationStatus(world, state, tileSize);
    state.frontHoldsBothCoolingStations = coolStatus.allHeld;
    const gun = findUnRailwayGunInRange(world, state, stationOne, tileMap, tileSize);
    state.unRailwayGunInRange = Boolean(gun);
    if (state.perspective === "un" && stationOne) stationOne.getComponent(HealthComponent).armor = SHUTTERS; // only the shell through the open dome counts
    state.unHasSpotterOnStationOne = Boolean(stationOne && hasUnSpotterOnStationOne(world, state, stationOne, gun, tileMap, tileSize));

    if (state.perspective === "un" && !state.domeOpen) newShotAtStationOne(world, state, stationOne, tileSize);

    // Before 04:00:00: losing Station One or critical towers fails Geneva's defense.
    if (!state.fullLoadReached) {
        if (!stationOne || (state.perspective !== "un" && operationalTowers < state.minOperationalTowers)) {
            if (!state.failedReason) {
                state.failedReason = !stationOne ? "station-one-destroyed" : "power-towers-lost";
                if (state.perspective === "geneva") {
                    state.phase = "failed";
                }
            }
            return state;
        }
        if (stationOneBldg) {
            stationOneBldg.setpieceAnimation = "charging";
        }
        state.chargeSeconds += dt;
        if (state.chargeSeconds >= state.holdWarningAtSeconds && !state.ringLoadHoldActive) {
            state.ringLoadHoldActive = true;
            state.phase = "hold-warning";
            // Only Geneva's computer receives the printer warning strip (certification.md).
            if (state.perspective === "geneva" && !state.ringLoadWarningShown) {
                state.ringLoadWarningShown = true;
                emitIntercept?.({
                    channel: "printer",
                    speaker: "Geneva Computer",
                    text: "RING LOAD ABOVE LIMIT",
                    classification: "critical",
                    alertSeverity: "critical",
                    timeSeconds: elapsedSeconds
                });
            }
        }
        if (state.ringLoadHoldActive && !state.ringLoadHoldOverridden) {
            if (state.perspective === "geneva") {
                state.chargeSeconds = Math.min(state.chargeSeconds, state.holdWarningAtSeconds);
                return state;
            }
            // Off-screen Geneva overrides the hold warning so 04:00:00 occurs on schedule.
            if (state.chargeSeconds >= state.fullLoadAtSeconds) {
                state.ringLoadHoldOverridden = true;
            }
        }
        if (state.chargeSeconds >= state.fullLoadAtSeconds) {
            state.fullLoadReached = true;
            state.postFullLoadSeconds = 0;
            state.phase = "full-load";
            if (stationOneBldg) stationOneBldg.setpieceAnimation = "full-load";
            appendBeat(state, "geneva-full-load", "04:00:00", elapsedSeconds, {
                operationalTowers
            });
            // Geneva's defence victory is locked in once and never reversed by 04:01:05+.
            if (state.perspective === "geneva") {
                state.genevaObjectiveResolved = true;
            }
        }
        return state;
    }

    // Post-04:00:00 ordered catastrophe stream.
    state.postFullLoadSeconds += dt;
    if (!state.valleysLit && state.postFullLoadSeconds >= state.valleysLightOffsetSeconds) {
        state.valleysLit = true;
        state.phase = "valleys-lit";
        appendBeat(state, "valleys-light-up", "04:00:12", elapsedSeconds, {
            domeOpen: false
        });
    }

    if (!state.coolingChargesDetonated && state.postFullLoadSeconds >= state.detonationOffsetSeconds) {
        if (state.perspective === "front") {
            if (state.autoArmFrontCharges && coolStatus.allHeld) {
                _applyCoolingDetonation(state, coolStatus.stations, elapsedSeconds, emitIntercept);
            }
        } else {
            // Off-screen Front executes from the same ordered stream.
            _applyCoolingDetonation(state, coolStatus.stations, elapsedSeconds, emitIntercept);
        }
    }

    if (state.coolingChargesDetonated && !state.domeOpen) {
        state.postDetonationSeconds += dt;
        if (state.postDetonationSeconds >= state.domeVentDelaySeconds) {
            state.domeOpen = true;
            state.phase = "dome-venting";
            if (stationOneBldg) stationOneBldg.setpieceAnimation = "venting";
            appendBeat(
                state,
                "station-one-dome-open",
                formatClockFromOffset(state.detonationOffsetSeconds + state.domeVentDelaySeconds),
                elapsedSeconds,
                { callout: "The dome is opening. Mark!" }
            );
            emitIntercept?.({
                channel: "radio",
                speaker: "UN Spotter",
                text: "The dome is opening. Mark!",
                timeSeconds: elapsedSeconds
            });
        }
    }

    if (state.domeOpen && !state.unObjectiveResolved) {
        if (!state.winningShotInFlight && state.perspective !== "un") {
            // Off-screen UN fires from the same ordered stream once the dome opens.
            state.winningShotInFlight = true;
            state.shellImpactRemainingSeconds = state.shellFlightSeconds;
            state.phase = "shells-inbound";
        }
        if (state.perspective === "un" && !state.winningShotInFlight) {
            const shot = newShotAtStationOne(world, state, stationOne, tileSize);
            if (shot) {
                state.shellFlightSeconds = shot.flightSeconds;
                fireRailwayGunOnStationOne(state, { world, tileMap, tileSize, elapsedSeconds, emitIntercept });
            }
            state.domeSeconds += dt;
            if (!state.winningShotInFlight && state.domeSeconds >= state.domeOpenSeconds) state.failedReason ??= "dome-closed";
        }
        if (state.winningShotInFlight) {
            state.shellImpactRemainingSeconds -= dt;
            if (state.shellImpactRemainingSeconds <= 0) {
                state.winningShotInFlight = false;
                state.unObjectiveResolved = true;
                state.postBreachSeconds = 0;
                state.phase = "core-breached";
                if (state.coreFlashCount === 0) {
                    state.coreFlashCount = 1;
                }
                if (stationOneBldg) stationOneBldg.setpieceAnimation = "breached";
                onBreach?.(stationOne);
                if (state.perspective === "un") {
                    emitIntercept?.({
                        channel: "radio",
                        speaker: "Forward Spotter",
                        text: "Impact confirmed on Station One! My God, the ground isn't burning, it's ringing! All instruments dead, compasses spinning. Pull back!",
                        timeSeconds: elapsedSeconds
                    });
                }
                appendBeat(
                    state,
                    "station-one-core-breached",
                    formatClockFromOffset(state.detonationOffsetSeconds + state.domeVentDelaySeconds + state.shellFlightSeconds),
                    elapsedSeconds,
                    { coreFlashCount: state.coreFlashCount }
                );
            }
        }
    } else if (state.unObjectiveResolved && stationOneBldg) {
        state.postBreachSeconds += dt;
        if (state.postBreachSeconds >= state.wreckDelaySeconds) {
            stationOneBldg.setpieceAnimation = "wreck";
        }
    }

    return state;
}
