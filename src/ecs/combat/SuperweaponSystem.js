/**
 * Asymmetric 1950s per-faction superweapons (C10, Q14, Q77).
 *
 * - UNCC (`factionA`) — Atomic Bomber Field (`atomic-bomber`):
 *   One heavy bomber flies across the map in plain sight to drop an atom bomb.
 *   Enemy anti-air batteries and intercepting fighters can shoot it down on the
 *   way; destroying the bomber before drop loses the bomb completely.
 * - NALF (`factionB`) — Crystal Gas Rocket Site (`crystal-gas-rocket`):
 *   Raises a rocket on its pad for all to see (destroying the site while raising
 *   aborts the launch), then fires a rocket that spreads a drifting pale
 *   blue-grey Cherenkovite gas cloud (following `M31` wind, washed out 2x faster
 *   by rain, hurting soldiers/animals/open-top crews of EVERY side including the
 *   launcher, putting masks on after 2 s, leaving buildings mostly standing).
 * - GEC (`factionC`) — Splinter Missile Site (`splinter-missile`):
 *   One un-interceptable missile splits high above the target circle into 24
 *   precision steel darts assigned deterministically among visible enemy
 *   targets in strict order: up to 6 buildings, then vehicles, then soldiers
 *   (including unrevealed canvas decoys; excluding embarked passengers, tunnel
 *   troops, air units, revealed decoys, and friendly entities). Every dart hits
 *   only its assigned target (killing vehicles/soldiers, badly damaging
 *   buildings) and leftover darts fall on empty ground. Each landing marks the
 *   ground via `applySplinterPatchGroundMark` and invokes `onDartImpact` for
 *   `AB22` crystal patch spawning.
 *
 * Pure deterministic simulation module: zero DOM, PIXI, wall-clock timers, or
 * Math.random().
 */

import { System } from "../System.js";
import {
    AIComponent,
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    SelectableComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { AnimalComponent } from "../ResourceComponents.js";
import { AIR_STATES, AircraftComponent, FLIGHT_MODES } from "../air/AirUnits.js";
import { roleOf } from "../../data/capabilities.js";
import { NEUTRAL_FACTION } from "../../data/gameData.js";
import { LinePostComponent } from "../economy/NetworkLines.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { applyExplosionGroundMark, applyFireGroundMark } from "../../map/shelledAndBurntGround.js";
import { applyCrystalGasGroundMark, applySplinterPatchGroundMark } from "../../map/crystalGround.js";
import { isOpenCrewDefence } from "./indirectDefences.js";
import {
    CLOSED_VEHICLE_ARMOURS,
    SEALED_HAZMAT_UNIT_IDS,
    areSidesEnemies,
    isAirTarget,
    sideOf,
    teamKeyForSide,
    isInHangar
} from "./targeting.js";

export const SUPERWEAPON_KINDS = Object.freeze({
    ATOMIC_BOMBER: "atomic-bomber",
    CRYSTAL_GAS_ROCKET: "crystal-gas-rocket",
    SPLINTER_MISSILE: "splinter-missile"
});

export const SUPERWEAPON_META = Object.freeze({
    [SUPERWEAPON_KINDS.ATOMIC_BOMBER]: Object.freeze({
        id: SUPERWEAPON_KINDS.ATOMIC_BOMBER,
        name: "Atomic Bomber",
        faction: "factionA",
        buildingId: "atomic-bomber-field",
        radiusKey: "blastRadiusTiles",
        defaultRadiusTiles: 6.5,
        interceptable: true
    }),
    [SUPERWEAPON_KINDS.CRYSTAL_GAS_ROCKET]: Object.freeze({
        id: SUPERWEAPON_KINDS.CRYSTAL_GAS_ROCKET,
        name: "Crystal Gas Rocket",
        faction: "factionB",
        buildingId: "gas-rocket-site",
        radiusKey: "cloudRadiusTiles",
        defaultRadiusTiles: 4.5,
        interceptable: false
    }),
    [SUPERWEAPON_KINDS.SPLINTER_MISSILE]: Object.freeze({
        id: SUPERWEAPON_KINDS.SPLINTER_MISSILE,
        name: "Splinter Missile",
        faction: "factionC",
        buildingId: "splinter-missile-site",
        radiusKey: "circleRadiusTiles",
        defaultRadiusTiles: 6.0,
        interceptable: false
    })
});

export const DEFAULT_SUPERWEAPON_RULES = Object.freeze({
    chargeSeconds: 300,
    warningDurationSeconds: 10,
    atomicBomber: Object.freeze({
        speedPxPerSec: 150,
        bomberHealth: 420,
        blastRadiusTiles: 6.5,
        centerDamage: 1600,
        edgeDamageShare: 0.25,
        burnRadiusTiles: 5.5
    }),
    crystalGasRocket: Object.freeze({
        raiseSeconds: 5,
        flightSeconds: 3,
        impactRadiusTiles: 2.0,
        impactDamage: 110,
        buildingDamageShare: 0.12,
        cloudRadiusTiles: 4.5,
        cloudDurationSeconds: 50,
        baseDamagePerSecond: 14,
        maskDelaySeconds: 2,
        maskedDamageShare: 0.34,
        rainWashMultiplier: 2.0
    }),
    splinterMissile: Object.freeze({
        flightSeconds: 3.5,
        dartFallSeconds: 0.45,
        dartStaggerSeconds: 0.015,
        circleRadiusTiles: 6.0,
        dartCount: 24,
        maxBuildingDarts: 6,
        buildingDamage: 650,
        splitHeightPx: 240
    })
});

const MAX_DART_LOG = 256;
const LETHAL_DART_MIN_DAMAGE = 2500;
const DECOY_UNIT_TYPES = Object.freeze(new Set(["decoy-truck", "canvas-tank"]));
const DECOY_BUILDING_TYPES = Object.freeze(new Set(["decoy-site"]));

function lookupDef(defs, id) {
    if (!defs || !id) return null;
    if (defs instanceof Map) return defs.get(id) ?? null;
    return defs[id] ?? null;
}

function mergeSuperweaponRules(rules = null) {
    const src = rules && typeof rules === "object" ? rules : {};
    return {
        chargeSeconds: positiveOr(src.chargeSeconds, DEFAULT_SUPERWEAPON_RULES.chargeSeconds),
        warningDurationSeconds: nonNegOr(src.warningDurationSeconds, DEFAULT_SUPERWEAPON_RULES.warningDurationSeconds),
        atomicBomber: {
            ...DEFAULT_SUPERWEAPON_RULES.atomicBomber,
            ...(src.atomicBomber && typeof src.atomicBomber === "object" ? src.atomicBomber : {})
        },
        crystalGasRocket: {
            ...DEFAULT_SUPERWEAPON_RULES.crystalGasRocket,
            ...(src.crystalGasRocket && typeof src.crystalGasRocket === "object" ? src.crystalGasRocket : {})
        },
        splinterMissile: {
            ...DEFAULT_SUPERWEAPON_RULES.splinterMissile,
            ...(src.splinterMissile && typeof src.splinterMissile === "object" ? src.splinterMissile : {})
        }
    };
}

function positiveOr(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : fallback;
}

function nonNegOr(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function hash32(a, b, c, d) {
    let h = 0x811c9dc5;
    for (const v of [a, b, c, d]) {
        const n = Math.trunc(Number(v) || 0) | 0;
        h ^= n;
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x7feb352d) >>> 0;
    h ^= h >>> 15;
    h = Math.imul(h, 0x846ca68b) >>> 0;
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
}

function isEntityAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent?.(HealthComponent);
    return !hp || (!hp.isDead && hp.currentHealth > 0);
}

/** Return the 1950s superweapon id for a faction slot. */
export function superweaponKindForFaction(faction) {
    if (faction === "factionB") return SUPERWEAPON_KINDS.CRYSTAL_GAS_ROCKET;
    if (faction === "factionC") return SUPERWEAPON_KINDS.SPLINTER_MISSILE;
    return SUPERWEAPON_KINDS.ATOMIC_BOMBER;
}

/** True iff a building definition/id is a superweapon structure (Q14/Q77). */
export function isSuperweaponBuildingDef(def, buildingId = null, buildingDefs = null, faction = null) {
    const id = buildingId ?? def?.id ?? null;
    const resolved = def ?? lookupDef(buildingDefs, id);
    if (resolved?.effects?.superweapon) return true;
    const role = roleOf(resolved ?? id, buildingDefs, faction, "buildings");
    return role === "superweapon";
}

/** True iff `entity` is a superweapon building (optionally requiring completed/living). */
export function isSuperweaponBuilding(entity, buildingDefs = null, { requireReady = false } = {}) {
    if (!entity || entity.destroyed || !entity.active) return false;
    const b = entity.getComponent?.(BuildingComponent);
    if (!b) return false;
    if (requireReady && (b.constructing || b.selling)) return false;
    const hp = entity.getComponent?.(HealthComponent);
    if (hp && (hp.isDead || hp.currentHealth <= 0)) return false;
    const def = lookupDef(buildingDefs, b.buildingType);
    return isSuperweaponBuildingDef(def, b.buildingType, buildingDefs, b.faction);
}

/** Resolve which superweapon kind a building launches. */
export function resolveSuperweaponKind(entityOrBuilding, buildingDefs = null, fallbackFaction = "factionA") {
    const b = entityOrBuilding?.getComponent?.(BuildingComponent) ?? entityOrBuilding;
    const bType = b?.buildingType ?? null;
    const def = lookupDef(buildingDefs, bType);
    const explicit = def?.effects?.superweapon?.kind;
    if (explicit && SUPERWEAPON_META[explicit]) return explicit;
    if (bType === "atomic-bomber-field") return SUPERWEAPON_KINDS.ATOMIC_BOMBER;
    if (bType === "gas-rocket-site") return SUPERWEAPON_KINDS.CRYSTAL_GAS_ROCKET;
    if (bType === "splinter-missile-site") return SUPERWEAPON_KINDS.SPLINTER_MISSILE;
    return superweaponKindForFaction(b?.faction ?? fallbackFaction);
}

/** Return the target radius (in tiles) for a superweapon kind given optional rules. */
export function getSuperweaponRadiusTiles(weaponId, rules = null) {
    const cfg = mergeSuperweaponRules(rules);
    if (weaponId === SUPERWEAPON_KINDS.CRYSTAL_GAS_ROCKET) return cfg.crystalGasRocket.cloudRadiusTiles;
    if (weaponId === SUPERWEAPON_KINDS.SPLINTER_MISSILE) return cfg.splinterMissile.circleRadiusTiles;
    return cfg.atomicBomber.blastRadiusTiles;
}

/** Predict where a gas cloud's centre drifts over `seconds` under `M31` wind (for target cursor preview). */
export function predictGasDrift(x, y, wind = null, seconds = 20, tileSize = DEFAULT_TILE_SIZE) {
    const dx = Number(wind?.dx) || 0;
    const dy = Number(wind?.dy) || 0;
    const tilesPerSec = Number(wind?.tilesPerSecond) || 0;
    const sec = Math.max(0, Number(seconds) || 0);
    const ts = positiveOr(tileSize, DEFAULT_TILE_SIZE);
    const distPx = tilesPerSec * sec * ts;
    return {
        x: x + dx * distPx,
        y: y + dy * distPx,
        dx: dx * distPx,
        dy: dy * distPx,
        distanceTiles: tilesPerSec * sec,
        seconds: sec
    };
}

function entityRadiusPx(entity, tileSize) {
    const b = entity.getComponent?.(BuildingComponent);
    if (b) {
        const w = Number(b.footprintWidth) || tileSize;
        const h = Number(b.footprintHeight) || tileSize;
        return Math.hypot(w * 0.5, h * 0.5);
    }
    const mv = entity.getComponent?.(MovementComponent);
    return Math.max(tileSize * 0.35, (Number(mv?.navWidth) || 0.75) * tileSize * 0.5);
}

function isDecoyEntity(entity) {
    const u = entity.getComponent?.(UnitComponent);
    if (u) {
        return Boolean(u.isDecoy === true || DECOY_UNIT_TYPES.has(u.unitType));
    }
    const b = entity.getComponent?.(BuildingComponent);
    if (b) {
        return Boolean(b.isDecoy === true || DECOY_BUILDING_TYPES.has(b.buildingType));
    }
    return false;
}

function isDecoyRevealed(entity) {
    const u = entity.getComponent?.(UnitComponent);
    if (u?.decoyRevealed === true) return true;
    const b = entity.getComponent?.(BuildingComponent);
    if (b?.decoyRevealed === true) return true;
    return false;
}

function isInfantryEntity(entity) {
    const u = entity.getComponent?.(UnitComponent);
    if (!u) return false;
    if (u.unitClass === "infantry") return true;
    const mv = entity.getComponent?.(MovementComponent);
    return mv?.movementClass === "infantry";
}

function canSideSeeTargetTile(sideId, entity, pos, { world, visibilityGrid, match, tileSize, isVisibleToSide }) {
    if (typeof isVisibleToSide === "function") {
        return Boolean(isVisibleToSide(sideId, entity, pos));
    }
    if (typeof world?.canSeeEntity === "function" && !world.canSeeEntity(sideId, entity)) {
        return false;
    }
    if (match?.revealMap) return true;
    if (visibilityGrid && typeof visibilityGrid.isTileVisible === "function") {
        const tx = Math.floor(pos.x / tileSize);
        const ty = Math.floor(pos.y / tileSize);
        const playerLayer = visibilityGrid.layers?.get?.(String(sideId));
        if (playerLayer) {
            if (visibilityGrid.isTileVisible(sideId, tx, ty)) return true;
            // Allied sight shares live visibility across teammates
            const sideTeamKey = teamKeyForSide(sideId, world ?? match);
            if (sideTeamKey && visibilityGrid.layers) {
                for (const otherId of visibilityGrid.layers.keys()) {
                    if (otherId === String(sideId)) continue;
                    if (teamKeyForSide(otherId, world ?? match) === sideTeamKey && visibilityGrid.isTileVisible(otherId, tx, ty)) {
                        return true;
                    }
                }
            }
            return false;
        }
    }
    return true;
}

/** Deterministic empty-ground landing point inside the Splinter Missile circle avoiding friends. */
function hashDartGroundPoint(strikeId, dartIndex, targetX, targetY, radiusPx, friendlies, tileSize) {
    const rx = Math.round(targetX);
    const ry = Math.round(targetY);
    const r = Math.max(8, radiusPx);
    const safePad = Math.max(12, tileSize * 0.6);
    for (let attempt = 0; attempt < 24; attempt++) {
        const angle = hash32(strikeId, dartIndex, rx ^ attempt, ry + attempt * 17) * Math.PI * 2;
        const frac = Math.sqrt(hash32(strikeId * 31, dartIndex + 7, ry + attempt * 13, rx - attempt));
        const px = Math.round(targetX + Math.cos(angle) * frac * (r * 0.92));
        const py = Math.round(targetY + Math.sin(angle) * frac * (r * 0.92));
        let hitsFriend = false;
        for (let i = 0; i < friendlies.length; i++) {
            const f = friendlies[i];
            if (Math.hypot(px - f.x, py - f.y) <= f.radius + safePad) {
                hitsFriend = true;
                break;
            }
        }
        if (!hitsFriend) return { x: px, y: py };
    }
    return { x: rx, y: ry };
}

/**
 * Pure deterministic dart target assignment for GEC's Splinter Missile (C10).
 *
 * Priority order inside `circleRadiusTiles`:
 *   1. Up to `maxBuildingDarts` (6) visible enemy buildings (including unrevealed decoy sites)
 *   2. Visible enemy vehicles (including unrevealed decoy trucks / canvas tanks)
 *   3. Visible enemy soldiers (unembarked, not in tunnels/garrisons)
 *   4. Leftover darts fall on deterministic empty-ground points avoiding friends.
 */
export function computeSplinterDartAssignments({
    sideId,
    targetX,
    targetY,
    strikeId = 1,
    world,
    visibilityGrid = null,
    match = null,
    rules = null,
    tileSize = DEFAULT_TILE_SIZE,
    isVisibleToSide = null,
    sees = null
} = {}) {
    const cfg = mergeSuperweaponRules(rules).splinterMissile;
    const ts = positiveOr(tileSize, DEFAULT_TILE_SIZE);
    const radiusPx = cfg.circleRadiusTiles * ts;
    const radiusSq = radiusPx * radiusPx;
    const dartCount = Math.max(1, Math.trunc(cfg.dartCount));
    const maxBuildings = Math.max(0, Math.min(dartCount, Math.trunc(cfg.maxBuildingDarts)));

    const entities = Array.from(world?.entities || []).sort((a, b) => a.id - b.id);
    const buildings = [];
    const vehicles = [];
    const soldiers = [];
    const friendlies = [];

    for (const entity of entities) {
        if (!isEntityAlive(entity)) continue;
        const pos = entity.getComponent?.(TransformComponent);
        if (!pos) continue;
        const owner = sideOf(entity);
        if (!owner) continue;

        const isEnemy = areSidesEnemies(sideId, owner, world ?? match);
        if (!isEnemy) {
            if (!isAirTarget(entity)) {
                friendlies.push({ x: pos.x, y: pos.y, radius: entityRadiusPx(entity, ts) });
            }
            continue;
        }

        // Exclusions: airborne, buried, embarked, in tunnel, garrisoned, or revealed decoy.
        if (isAirTarget(entity)) continue;
        const b = entity.getComponent?.(BuildingComponent);
        const u = entity.getComponent?.(UnitComponent);
        if (b?.buried || entity.getComponent?.(LinePostComponent)) continue; // no dart is wasted on a pole or a sleeper
        if (u) {
            if (u.embarkedInId !== null && u.embarkedInId !== undefined) continue;
            if (isInHangar(entity)) continue;
            if (u.inTunnel === true) continue;
            if (u.tunnelNetworkId !== null && u.tunnelNetworkId !== undefined) continue;
            if (u.garrisonedBuildingId !== null && u.garrisonedBuildingId !== undefined) continue;
        }
        if (isDecoyEntity(entity) && isDecoyRevealed(entity)) continue;

        const dx = pos.x - targetX;
        const dy = pos.y - targetY;
        const distSq = dx * dx + dy * dy;
        if (distSq > radiusSq) continue;

        if (!sees?.includes(owner) && !canSideSeeTargetTile(sideId, entity, pos, { world, visibilityGrid, match, tileSize: ts, isVisibleToSide })) {
            continue;
        }

        const entry = {
            entityId: entity.id,
            x: pos.x,
            y: pos.y,
            distSq: Math.round(distSq)
        };
        if (b) {
            buildings.push({ ...entry, hitKind: "building" });
        } else if (u) {
            if (isInfantryEntity(entity)) {
                soldiers.push({ ...entry, hitKind: "soldier" });
            } else {
                vehicles.push({ ...entry, hitKind: "vehicle" });
            }
        }
    }

    const byDistThenId = (a, b) => (a.distSq - b.distSq) || (a.entityId - b.entityId);
    buildings.sort(byDistThenId);
    vehicles.sort(byDistThenId);
    soldiers.sort(byDistThenId);

    const assigned = [];
    for (const entry of buildings.slice(0, maxBuildings)) {
        assigned.push(entry);
    }
    for (const entry of vehicles) {
        if (assigned.length >= dartCount) break;
        assigned.push(entry);
    }
    for (const entry of soldiers) {
        if (assigned.length >= dartCount) break;
        assigned.push(entry);
    }

    const result = assigned.map((entry, dartIndex) => ({
        dartIndex,
        targetEntityId: entry.entityId,
        targetX: entry.x,
        targetY: entry.y,
        hitKind: entry.hitKind
    }));

    while (result.length < dartCount) {
        const dartIndex = result.length;
        const pt = hashDartGroundPoint(strikeId, dartIndex, targetX, targetY, radiusPx, friendlies, ts);
        result.push({
            dartIndex,
            targetEntityId: null,
            targetX: pt.x,
            targetY: pt.y,
            hitKind: "ground"
        });
    }

    return result;
}

function edgePassPoints(launchX, launchY, targetX, targetY, mapWidthPx, mapHeightPx, padPx = 140) {
    let dx = targetX - launchX;
    let dy = targetY - launchY;
    const len = Math.hypot(dx, dy);
    if (len < 1) {
        dx = 1;
        dy = 0;
    } else {
        dx /= len;
        dy /= len;
    }

    const clampEdge = (ox, oy, vx, vy) => {
        const ts = [];
        if (vx < -1e-6) ts.push((0 - ox) / vx);
        if (vx > 1e-6) ts.push((mapWidthPx - ox) / vx);
        if (vy < -1e-6) ts.push((0 - oy) / vy);
        if (vy > 1e-6) ts.push((mapHeightPx - oy) / vy);
        const positive = ts.filter((t) => t > 0);
        const hit = positive.length > 0 ? Math.min(...positive) : 0;
        return {
            x: ox + vx * (hit + padPx),
            y: oy + vy * (hit + padPx)
        };
    };

    const entry = clampEdge(launchX, launchY, -dx, -dy);
    const exit = clampEdge(targetX, targetY, dx, dy);
    return { entryX: entry.x, entryY: entry.y, exitX: exit.x, exitY: exit.y };
}

function ensureSideFaction(sideId, building, match) {
    if (match?.players) {
        const p = match.players.find((pl) => pl.id === sideId);
        if (p?.faction) return p.faction;
    }
    if (sideId === "factionA" || sideId === "factionB" || sideId === "factionC") return sideId;
    return building?.faction ?? "factionA";
}

function getDefaultChargeSeconds(weaponId, buildingEntity, buildingDefs, rules) {
    const b = buildingEntity?.getComponent?.(BuildingComponent);
    const def = lookupDef(buildingDefs, b?.buildingType);
    const custom = Number(def?.effects?.superweapon?.chargeSeconds);
    if (Number.isFinite(custom) && custom > 0) return custom;
    return rules.chargeSeconds;
}

/**
 * Deterministic ECS system driving all three 1950s superweapons (C10).
 */
/** How long the light over Station One lasts. */
const CORE_BREACH_MS = 9000;

export class SuperweaponSystem extends System {
    constructor(world, {
        match = null,
        tileMap = null,
        buildingDefs = null,
        unitDefs = null,
        powerSystem = null,
        visibilityGrid = null,
        entityFactory = null,
        weather = null,
        rules = null,
        enabled = true,
        isVisibleToSide = null,
        getRainIntensity = null,
        onReady = null,
        onLaunch = null,
        onIntercepted = null,
        onDetonate = null,
        onAborted = null,
        onRefused = null,
        onDartImpact = null
    } = {}) {
        super(world);
        this.priority = 3.55; // After CombatSystem (3) & ProjectileSystem (3.5), before UnitDeathSystem (3.6)
        this.requiredComponents = [];
        this.match = match;
        this.tileMap = tileMap;
        this.buildingDefs = buildingDefs;
        this.unitDefs = unitDefs;
        this.powerSystem = powerSystem;
        this.visibilityGrid = visibilityGrid;
        this.entityFactory = entityFactory;
        this.weather = weather;
        this.rules = mergeSuperweaponRules(rules);
        this.enabled = Boolean(enabled);
        this.isVisibleToSide = typeof isVisibleToSide === "function" ? isVisibleToSide : null;
        this.getRainIntensity = typeof getRainIntensity === "function" ? getRainIntensity : null;

        this.onReady = typeof onReady === "function" ? onReady : null;
        this.onLaunch = typeof onLaunch === "function" ? onLaunch : null;
        this.onIntercepted = typeof onIntercepted === "function" ? onIntercepted : null;
        this.onDetonate = typeof onDetonate === "function" ? onDetonate : null;
        this.onAborted = typeof onAborted === "function" ? onAborted : null;
        this.onRefused = typeof onRefused === "function" ? onRefused : null;
        this.onDartImpact = typeof onDartImpact === "function" ? onDartImpact : null;

        this.nextStrikeId = 1;
        this.nextCloudId = 1;
        this.slots = new Map(); // sideId -> { sideId, faction, weaponId, buildingId, chargeMs, requiredMs, ready, readyNotified, pausedLowPower }
        this.activeStrikes = []; // atomic-bomber / crystal-gas-rocket / splinter-missile in flight or raising
        this.activeDarts = []; // splinter darts descending
        this.activeClouds = []; // drifting crystal gas clouds (shared shape with C18)
        this.gasExposureMs = new Map(); // entityId -> continuous ms in gas (mask puts on after 2 s)
        this.gasDamageCarryMilli = new Map(); // entityId -> fractional damage carry
        this.dartImpactLog = [];
        this.recentBlasts = []; // visual detonations for SuperweaponLookSystem (in simTimeMs)

        if (world) {
            world.superweaponSystem = this;
        }
    }

    matchesEntity() {
        return false;
    }

    destroy() {
        if (this.world?.superweaponSystem === this) {
            delete this.world.superweaponSystem;
        }
        super.destroy();
    }

    get tileSize() {
        return positiveOr(this.tileMap?.tileSize, DEFAULT_TILE_SIZE);
    }

    get isAllowed() {
        return this.enabled && this.match?.superweapons !== false;
    }

    _mapBoundsPx() {
        const ts = this.tileSize;
        const w = positiveOr(this.tileMap?.width, 64) * ts;
        const h = positiveOr(this.tileMap?.height, 64) * ts;
        return { widthPx: w, heightPx: h };
    }

    _isSideLowPower(sideId) {
        const ps = this.powerSystem;
        if (!ps) return false;
        if (typeof ps.isLowPower === "function") return Boolean(ps.isLowPower(sideId));
        if (typeof ps.of === "function") {
            const state = ps.of(sideId);
            if (state && typeof state.lowPower === "boolean") return state.lowPower;
            if (state && Number.isFinite(state.produced) && Number.isFinite(state.required)) {
                return state.produced < state.required;
            }
        }
        return false;
    }

    _rainActive() {
        if (this.getRainIntensity) return (Number(this.getRainIntensity()) || 0) > 0;
        if (this.weather && Number.isFinite(this.weather.rainIntensity)) return this.weather.rainIntensity > 0;
        return false;
    }

    _listSuperweaponBuildingsBySide() {
        const bySide = new Map();
        const entities = Array.from(this.world?.entities || []).sort((a, b) => a.id - b.id);
        for (const entity of entities) {
            if (!isSuperweaponBuilding(entity, this.buildingDefs, { requireReady: true })) continue;
            const b = entity.getComponent(BuildingComponent);
            const sideId = b.playerId ?? b.faction;
            if (!sideId || sideId === NEUTRAL_FACTION) continue;
            if (!bySide.has(sideId)) bySide.set(sideId, []);
            bySide.get(sideId).push(entity);
        }
        return bySide;
    }

    /** Shift active strikes, darts, clouds and recent blasts when campaign maps grow (CM02). */
    shiftPosition(shift) {
        if (!shift) return;
        const dx = Number(shift.x ?? 0);
        const dy = Number(shift.y ?? 0);
        if (!dx && !dy) return;
        for (const s of this.activeStrikes) {
            for (const [kx, ky] of [["launchX", "launchY"], ["targetX", "targetY"], ["entryX", "entryY"], ["exitX", "exitY"], ["x", "y"]]) {
                if (Number.isFinite(s[kx])) s[kx] += dx;
                if (Number.isFinite(s[ky])) s[ky] += dy;
            }
        }
        for (const d of this.activeDarts) {
            if (Number.isFinite(d.originX)) d.originX += dx;
            if (Number.isFinite(d.originY)) d.originY += dy;
            if (Number.isFinite(d.targetX)) d.targetX += dx;
            if (Number.isFinite(d.targetY)) d.targetY += dy;
        }
        for (const c of this.activeClouds) {
            c.x += dx;
            c.y += dy;
        }
        for (const b of this.recentBlasts) {
            b.x += dx;
            b.y += dy;
        }
    }

    getSlot(sideId) {
        return this.slots.get(sideId) ?? null;
    }

    getSlots() {
        return [...this.slots.values()].map((s) => ({ ...s }));
    }

    /** Normalized gas hazard zones in tile coords for `fireBrigade` and `neutralTowns`. */
    getGasZonesInTiles() {
        const ts = this.tileSize;
        const wind = this.world?.getWind?.() ?? null;
        return this.activeClouds.map((c) => ({
            type: "gas",
            cloudId: c.cloudId,
            sideId: c.sideId,
            x: c.x / ts,
            y: c.y / ts,
            radius: c.radiusPx / ts,
            strength: c.strength,
            windX: Number(wind?.dx) || 0,
            windY: Number(wind?.dy) || 0
        }));
    }

    /** Immediately mark a side's superweapon ready (used by dev cheats and tests). */
    setReady(sideId, weaponId = null) {
        if (!this.isAllowed) return null;
        const bySide = this._listSuperweaponBuildingsBySide();
        const building = bySide.get(sideId)?.[0] ?? null;
        const bComp = building?.getComponent?.(BuildingComponent) ?? null;
        const resolvedFaction = ensureSideFaction(sideId, bComp, this.match);
        const resolvedWeapon = weaponId && SUPERWEAPON_META[weaponId]
            ? weaponId
            : (building ? resolveSuperweaponKind(building, this.buildingDefs, resolvedFaction) : superweaponKindForFaction(resolvedFaction));
        const requiredMs = Math.round(
            (building ? getDefaultChargeSeconds(resolvedWeapon, building, this.buildingDefs, this.rules) : this.rules.chargeSeconds) * 1000
        );
        const slot = {
            sideId,
            faction: resolvedFaction,
            weaponId: resolvedWeapon,
            buildingId: building?.id ?? null,
            chargeMs: requiredMs,
            requiredMs,
            ready: true,
            readyNotified: true,
            pausedLowPower: false
        };
        this.slots.set(sideId, slot);
        return { ...slot };
    }

    /** Handle a `COMMAND_TYPES.SUPERWEAPON` event from `CommandSystem`. */
    handleCommand(event) {
        if (!event || !event.playerId) return { ok: false, reason: "invalid_command" };
        return this.fire(event.playerId, {
            weaponId: event.weaponId,
            x: event.x,
            y: event.y
        });
    }

    /**
     * Launch a ready superweapon for `sideId` targeting world coords `(x, y)`.
     * Returns `{ ok: boolean, strikeId?: number, reason?: string }`.
     */
    fire(sideId, { weaponId = null, x = 0, y = 0, force = false, from = null, sees = null } = {}) {
        if (!this.isAllowed) {
            return { ok: false, reason: "superweapons_disabled" };
        }
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            return { ok: false, reason: "invalid_target" };
        }

        const slot = this.slots.get(sideId) ?? null;
        if (!force && (!slot || !slot.ready)) {
            return { ok: false, reason: "superweapon_not_ready" };
        }

        const bySide = this._listSuperweaponBuildingsBySide();
        const building = (slot?.buildingId != null ? this.world?.getEntityById?.(slot.buildingId) : null)
            ?? bySide.get(sideId)?.[0]
            ?? null;
        const aliveBuilding = building && isSuperweaponBuilding(building, this.buildingDefs, { requireReady: true })
            ? building
            : (bySide.get(sideId)?.[0] ?? null);

        if (!force && !aliveBuilding) {
            return { ok: false, reason: "no_superweapon_building" };
        }

        const bComp = aliveBuilding?.getComponent?.(BuildingComponent) ?? null;
        const faction = slot?.faction ?? ensureSideFaction(sideId, bComp, this.match);
        const resolvedWeapon = weaponId && SUPERWEAPON_META[weaponId]
            ? weaponId
            : (slot?.weaponId ?? (aliveBuilding ? resolveSuperweaponKind(aliveBuilding, this.buildingDefs, faction) : superweaponKindForFaction(faction)));

        // The bomber is an aircraft: it waits for the end of a sandstorm and stays ready (M15)
        if (!force && resolvedWeapon === SUPERWEAPON_KINDS.ATOMIC_BOMBER && this.world?.getWeather?.().effects.grounded) {
            this.onRefused?.({ sideId, reason: "sandstorm" });
            return { ok: false, reason: "sandstorm" };
        }

        const { widthPx, heightPx } = this._mapBoundsPx();
        const targetX = Math.max(0, Math.min(widthPx, x));
        const targetY = Math.max(0, Math.min(heightPx, y));

        const bPos = aliveBuilding?.getComponent?.(TransformComponent) ?? null;
        const launchX = bPos?.x ?? from?.x ?? Math.max(0, Math.min(widthPx, widthPx * 0.15));
        const launchY = bPos?.y ?? from?.y ?? Math.max(0, Math.min(heightPx, heightPx * 0.5));

        if (slot && !force) {
            slot.chargeMs = 0;
            slot.ready = false;
            slot.readyNotified = false;
        }

        const strikeId = this.nextStrikeId++;
        const nowMs = Math.trunc(this.world?.simTimeMs ?? 0);
        let strike = null;

        if (resolvedWeapon === SUPERWEAPON_KINDS.ATOMIC_BOMBER) {
            strike = this._launchAtomicBomber({ strikeId, sideId, faction, buildingId: aliveBuilding?.id ?? null, launchX, launchY, targetX, targetY, nowMs });
        } else if (resolvedWeapon === SUPERWEAPON_KINDS.CRYSTAL_GAS_ROCKET) {
            const cfg = this.rules.crystalGasRocket;
            strike = {
                strikeId,
                sideId,
                faction,
                weaponId: resolvedWeapon,
                buildingId: aliveBuilding?.id ?? null,
                phase: cfg.raiseSeconds > 0 ? "raising" : "in-flight",
                launchX,
                launchY,
                targetX,
                targetY,
                x: launchX,
                y: launchY,
                heightPx: 0,
                raiseRemainingMs: Math.round(cfg.raiseSeconds * 1000),
                raiseTotalMs: Math.max(1, Math.round(cfg.raiseSeconds * 1000)),
                flightRemainingMs: Math.round(cfg.flightSeconds * 1000),
                flightTotalMs: Math.max(1, Math.round(cfg.flightSeconds * 1000)),
                startedAtMs: nowMs
            };
        } else {
            const cfg = this.rules.splinterMissile;
            strike = {
                strikeId,
                sideId,
                faction,
                weaponId: SUPERWEAPON_KINDS.SPLINTER_MISSILE,
                ...(sees && { sees }), // the sides that a mission's missile finds without a spotter
                buildingId: aliveBuilding?.id ?? null,
                phase: "in-flight",
                launchX,
                launchY,
                targetX,
                targetY,
                x: launchX,
                y: launchY,
                heightPx: 0,
                flightRemainingMs: Math.round(cfg.flightSeconds * 1000),
                flightTotalMs: Math.max(1, Math.round(cfg.flightSeconds * 1000)),
                startedAtMs: nowMs
            };
        }

        this.activeStrikes.push(strike);
        this.onLaunch?.({
            strikeId,
            sideId,
            faction,
            weaponId: resolvedWeapon,
            weaponName: SUPERWEAPON_META[resolvedWeapon]?.name ?? resolvedWeapon,
            buildingId: aliveBuilding?.id ?? null,
            launchX,
            launchY,
            targetX,
            targetY,
            radiusPx: getSuperweaponRadiusTiles(resolvedWeapon, this.rules) * this.tileSize
        });
        return { ok: true, strikeId, weaponId: resolvedWeapon, targetX, targetY };
    }

    _launchAtomicBomber({ strikeId, sideId, faction, buildingId, launchX, launchY, targetX, targetY, nowMs }) {
        const cfg = this.rules.atomicBomber;
        const { widthPx, heightPx } = this._mapBoundsPx();
        const padPx = Math.max(this.tileSize * 2, 96);
        const { entryX, entryY, exitX, exitY } = edgePassPoints(launchX, launchY, targetX, targetY, widthPx, heightPx, padPx);
        const bomberType = lookupDef(this.unitDefs, "heavy-bomber") ? "heavy-bomber" : "bomber";
        const ef = typeof this.entityFactory === "function" ? this.entityFactory() : this.entityFactory;

        let bomber = null;
        if (ef?.createUnit) {
            try {
                bomber = ef.createUnit(bomberType, entryX, entryY, sideId);
            } catch {
                bomber = null;
            }
        }
        if (bomber) {
            bomber.removeComponent?.(CombatComponent);
            bomber.removeComponent?.(AIComponent);
            bomber.removeComponent?.(CommandComponent);
            const tr = bomber.getComponent?.(TransformComponent);
            if (tr) {
                tr.x = entryX;
                tr.y = entryY;
            } else {
                bomber.addComponent(new TransformComponent(entryX, entryY));
            }
            const unit = bomber.getComponent?.(UnitComponent) ?? new UnitComponent(bomberType, faction, 0, sideId);
            unit.unitClass = "air";
            unit.playerControlled = false;
            unit.isSuperweaponBomber = true;
            unit.superweaponStrikeId = strikeId;
            if (!bomber.hasComponent?.(UnitComponent)) bomber.addComponent(unit);
            const hp = bomber.getComponent?.(HealthComponent) ?? new HealthComponent(cfg.bomberHealth);
            hp.maxHealth = cfg.bomberHealth;
            hp.currentHealth = cfg.bomberHealth;
            hp.armorType = "aircraft";
            hp.isDead = false;
            if (!bomber.hasComponent?.(HealthComponent)) bomber.addComponent(hp);
            const mv = bomber.getComponent?.(MovementComponent) ?? new MovementComponent(cfg.speedPxPerSec);
            mv.movementClass = "air";
            mv.speed = cfg.speedPxPerSec;
            if (!bomber.hasComponent?.(MovementComponent)) bomber.addComponent(mv);
        } else {
            bomber = this.world.createEntity();
            bomber.addComponent(new TransformComponent(entryX, entryY));
            const unit = new UnitComponent(bomberType, faction, 0, sideId);
            unit.unitClass = "air";
            unit.playerControlled = false;
            unit.isSuperweaponBomber = true;
            unit.superweaponStrikeId = strikeId;
            bomber.addComponent(unit);
            const hp = new HealthComponent(cfg.bomberHealth);
            hp.armorType = "aircraft";
            bomber.addComponent(hp);
            const mv = new MovementComponent(cfg.speedPxPerSec);
            mv.movementClass = "air";
            mv.speed = cfg.speedPxPerSec;
            bomber.addComponent(mv);
            bomber.addComponent(new SelectableComponent());
        }

        const ac = new AircraftComponent(bomberType, {
            faction: sideId,
            kind: "support-pass",
            flightMode: FLIGHT_MODES.SUPPORT_PASS,
            state: AIR_STATES.OFF_MAP_PASS,
            speed: cfg.speedPxPerSec,
            targetX,
            targetY,
            exitX,
            exitY,
            payloadType: "atomic",
            payload: {
                superweapon: true,
                strikeId,
                radiusTiles: cfg.blastRadiusTiles
            }
        }, this.unitDefs);
        ac.managedBySuperweapon = true;
        ac.heading = Math.atan2(targetY - entryY, targetX - entryX);
        if (bomber.hasComponent?.(AircraftComponent)) bomber.removeComponent(AircraftComponent);
        bomber.addComponent(ac);
        const tr = bomber.getComponent(TransformComponent);
        tr.rotation = ac.heading;
        this.world.refreshEntity(bomber);

        return {
            strikeId,
            sideId,
            faction,
            weaponId: SUPERWEAPON_KINDS.ATOMIC_BOMBER,
            buildingId,
            bomberEntityId: bomber.id,
            phase: "approaching",
            launchX,
            launchY,
            entryX,
            entryY,
            targetX,
            targetY,
            exitX,
            exitY,
            x: entryX,
            y: entryY,
            dropped: false,
            startedAtMs: nowMs
        };
    }

    _detonateAtomicBomb(strike) {
        const cfg = this.rules.atomicBomber;
        const ts = this.tileSize;
        const radiusPx = cfg.blastRadiusTiles * ts;
        const hits = [];
        const entities = Array.from(this.world?.entities || []).sort((a, b) => a.id - b.id);

        for (const entity of entities) {
            if (!isEntityAlive(entity)) continue;
            if (entity.id === strike.bomberEntityId) continue;
            const hp = entity.getComponent?.(HealthComponent);
            const pos = entity.getComponent?.(TransformComponent);
            if (!hp || !pos) continue;
            if (isAirTarget(entity)) continue;
            const b = entity.getComponent?.(BuildingComponent);
            if (b?.buried) continue;
            const dist = Math.hypot(pos.x - strike.targetX, pos.y - strike.targetY);
            if (dist > radiusPx) continue;
            const t = Math.min(1, dist / Math.max(1, radiusPx));
            const share = 1 - (1 - cfg.edgeDamageShare) * t;
            const damage = Math.max(1, Math.round(cfg.centerDamage * share));
            hp.takeDamage(damage);
            const killed = hp.currentHealth <= 0 || hp.isDead;
            if (killed) {
                hp.isDead = true;
                entity.active = false;
            }
            const targetSide = sideOf(entity);
            if (targetSide && targetSide !== strike.sideId && this.match?.lastAttackerBySide) {
                this.match.lastAttackerBySide[targetSide] = strike.sideId;
            }
            hits.push({ entityId: entity.id, damage, killed });
        }

        if (this.tileMap?.ground) {
            applyExplosionGroundMark(this.tileMap, strike.targetX, strike.targetY, {
                isSuperweapon: true,
                radiusTiles: cfg.blastRadiusTiles,
                tileSize: ts,
                world: this.world
            });
            if (cfg.burnRadiusTiles > 0) {
                applyFireGroundMark(this.tileMap, strike.targetX, strike.targetY, {
                    radiusTiles: cfg.burnRadiusTiles,
                    intensity: 230,
                    tileSize: ts,
                    world: this.world
                });
            }
        }

        this._pushRecentBlast("atomic-bomber", strike.targetX, strike.targetY, radiusPx, 3200);
        this.onDetonate?.({
            strikeId: strike.strikeId,
            sideId: strike.sideId,
            faction: strike.faction,
            weaponId: SUPERWEAPON_KINDS.ATOMIC_BOMBER,
            x: strike.targetX,
            y: strike.targetY,
            radiusPx,
            hits
        });
    }

    _detonateCrystalGasRocket(strike) {
        const cfg = this.rules.crystalGasRocket;
        const ts = this.tileSize;
        const impactRadiusPx = cfg.impactRadiusTiles * ts;
        const hits = [];
        const entities = Array.from(this.world?.entities || []).sort((a, b) => a.id - b.id);

        for (const entity of entities) {
            if (!isEntityAlive(entity)) continue;
            const hp = entity.getComponent?.(HealthComponent);
            const pos = entity.getComponent?.(TransformComponent);
            if (!hp || !pos || isAirTarget(entity)) continue;
            const b = entity.getComponent?.(BuildingComponent);
            if (b?.buried) continue;
            const dist = Math.hypot(pos.x - strike.targetX, pos.y - strike.targetY);
            if (dist > impactRadiusPx) continue;
            const share = b ? cfg.buildingDamageShare : 1.0;
            const falloff = 1 - 0.5 * (dist / Math.max(1, impactRadiusPx));
            const damage = Math.max(1, Math.round(cfg.impactDamage * share * falloff));
            hp.takeDamage(damage);
            const killed = hp.currentHealth <= 0 || hp.isDead;
            if (killed) {
                hp.isDead = true;
                entity.active = false;
            }
            hits.push({ entityId: entity.id, damage, killed });
        }

        if (this.tileMap?.ground) {
            applyCrystalGasGroundMark(this.tileMap, strike.targetX, strike.targetY, {
                radiusTiles: cfg.cloudRadiusTiles,
                intensity: 135,
                tileSize: ts
            });
        }

        const cloudRadiusPx = cfg.cloudRadiusTiles * ts;
        const totalMs = Math.round(cfg.cloudDurationSeconds * 1000);
        this.activeClouds.push({
            cloudId: this.nextCloudId++,
            strikeId: strike.strikeId,
            sideId: strike.sideId,
            faction: strike.faction,
            x: strike.targetX,
            y: strike.targetY,
            initialRadiusPx: cloudRadiusPx,
            radiusPx: cloudRadiusPx,
            remainingMs: totalMs,
            totalMs,
            strength: 1.0
        });

        this._pushRecentBlast("crystal-gas-rocket", strike.targetX, strike.targetY, impactRadiusPx, 1600);
        this.onDetonate?.({
            strikeId: strike.strikeId,
            sideId: strike.sideId,
            faction: strike.faction,
            weaponId: SUPERWEAPON_KINDS.CRYSTAL_GAS_ROCKET,
            x: strike.targetX,
            y: strike.targetY,
            radiusPx: cloudRadiusPx,
            hits
        });
    }

    _splitSplinterMissile(strike) {
        const cfg = this.rules.splinterMissile;
        const ts = this.tileSize;
        const assignments = computeSplinterDartAssignments({
            sideId: strike.sideId,
            targetX: strike.targetX,
            targetY: strike.targetY,
            strikeId: strike.strikeId,
            world: this.world,
            visibilityGrid: this.visibilityGrid,
            match: this.match,
            rules: this.rules,
            tileSize: ts,
            isVisibleToSide: this.isVisibleToSide,
            sees: strike.sees ?? null
        });

        const fallMs = Math.max(100, Math.round(cfg.dartFallSeconds * 1000));
        const staggerMs = Math.max(0, Math.round(cfg.dartStaggerSeconds * 1000));
        for (const a of assignments) {
            this.activeDarts.push({
                strikeId: strike.strikeId,
                sideId: strike.sideId,
                faction: strike.faction,
                dartIndex: a.dartIndex,
                targetEntityId: a.targetEntityId,
                hitKind: a.hitKind,
                originX: strike.targetX,
                originY: strike.targetY,
                targetX: a.targetX,
                targetY: a.targetY,
                splitHeightPx: cfg.splitHeightPx,
                delayMs: a.dartIndex * staggerMs,
                elapsedMs: 0,
                durationMs: fallMs
            });
        }

        this._pushRecentBlast("splinter-split", strike.targetX, strike.targetY, cfg.circleRadiusTiles * ts, 900);
        this.onDetonate?.({
            strikeId: strike.strikeId,
            sideId: strike.sideId,
            faction: strike.faction,
            weaponId: SUPERWEAPON_KINDS.SPLINTER_MISSILE,
            x: strike.targetX,
            y: strike.targetY,
            radiusPx: cfg.circleRadiusTiles * ts,
            dartCount: assignments.length,
            assignments
        });
    }

    _impactDart(dart) {
        const cfg = this.rules.splinterMissile;
        const ts = this.tileSize;
        let impactX = dart.targetX;
        let impactY = dart.targetY;
        let damage = 0;
        let killed = false;

        if (dart.targetEntityId !== null && dart.targetEntityId !== undefined) {
            const target = this.world?.getEntityById?.(dart.targetEntityId);
            if (isEntityAlive(target)) {
                const pos = target.getComponent?.(TransformComponent);
                if (pos) {
                    impactX = pos.x;
                    impactY = pos.y;
                }
                const hp = target.getComponent?.(HealthComponent);
                if (hp) {
                    if (dart.hitKind === "building") {
                        damage = Math.max(1, Math.round(cfg.buildingDamage));
                    } else {
                        // Exact precision kinetic dart kills any assigned soldier or vehicle.
                        damage = Math.max(LETHAL_DART_MIN_DAMAGE, (Number(hp.maxHealth) || 0) + 500);
                    }
                    hp.takeDamage(damage);
                    killed = hp.currentHealth <= 0 || hp.isDead;
                    if (killed) {
                        hp.isDead = true;
                        target.active = false;
                    }
                    const targetSide = sideOf(target);
                    if (targetSide && targetSide !== dart.sideId && this.match?.lastAttackerBySide) {
                        this.match.lastAttackerBySide[targetSide] = dart.sideId;
                    }
                }
            }
        }

        if (this.tileMap?.ground) {
            applySplinterPatchGroundMark(this.tileMap, impactX, impactY, {
                radiusTiles: 1.25,
                intensity: 185,
                tileSize: ts
            });
        }

        this._pushRecentBlast("splinter-dart", impactX, impactY, ts * 0.65, 550);
        const record = {
            strikeId: dart.strikeId,
            dartIndex: dart.dartIndex,
            sideId: dart.sideId,
            faction: dart.faction,
            targetEntityId: dart.targetEntityId,
            hitKind: dart.hitKind,
            damage,
            killed,
            x: impactX,
            y: impactY,
            tx: Math.floor(impactX / ts),
            ty: Math.floor(impactY / ts)
        };
        this.dartImpactLog.push(record);
        if (this.dartImpactLog.length > MAX_DART_LOG) {
            this.dartImpactLog.splice(0, this.dartImpactLog.length - MAX_DART_LOG);
        }
        this.onDartImpact?.(record);
    }

    /** The crystal core of Station One breaks (UN 4): a blue light that rises over the whole valley. */
    showCoreBreach({ x, y }) {
        this._pushRecentBlast("core-breach", x, y, 22 * this.tileSize, CORE_BREACH_MS);
    }

    _pushRecentBlast(kind, x, y, radiusPx, durationMs) {
        const nowMs = Math.trunc(this.world?.simTimeMs ?? 0);
        this.recentBlasts.push({ kind, x, y, radiusPx, startMs: nowMs, durationMs });
        if (this.recentBlasts.length > 64) {
            this.recentBlasts.splice(0, this.recentBlasts.length - 64);
        }
    }

    _updateSlots(dtMs) {
        if (!this.isAllowed) return;
        const bySide = this._listSuperweaponBuildingsBySide();

        // Remove/reset slots for sides that lost all superweapon buildings.
        for (const [sideId, slot] of [...this.slots.entries()]) {
            const list = bySide.get(sideId);
            if (!list || list.length === 0) {
                slot.buildingId = null;
                slot.chargeMs = 0;
                slot.ready = false;
                slot.readyNotified = false;
                slot.pausedLowPower = false;
                this.slots.delete(sideId);
            }
        }

        for (const [sideId, buildings] of bySide.entries()) {
            const primary = buildings[0];
            const bComp = primary.getComponent(BuildingComponent);
            const faction = ensureSideFaction(sideId, bComp, this.match);
            const weaponId = resolveSuperweaponKind(primary, this.buildingDefs, faction);
            const requiredMs = Math.round(getDefaultChargeSeconds(weaponId, primary, this.buildingDefs, this.rules) * 1000);
            let slot = this.slots.get(sideId);
            if (!slot) {
                slot = {
                    sideId,
                    faction,
                    weaponId,
                    buildingId: primary.id,
                    chargeMs: 0,
                    requiredMs,
                    ready: false,
                    readyNotified: false,
                    pausedLowPower: false
                };
                this.slots.set(sideId, slot);
            } else {
                slot.buildingId = primary.id;
                slot.faction = faction;
                slot.weaponId = weaponId;
                slot.requiredMs = requiredMs;
            }

            const lowPower = this._isSideLowPower(sideId);
            slot.pausedLowPower = lowPower;
            if (slot.ready || lowPower) continue;

            slot.chargeMs = Math.min(slot.requiredMs, slot.chargeMs + dtMs);
            if (slot.chargeMs >= slot.requiredMs) {
                slot.ready = true;
                if (!slot.readyNotified) {
                    slot.readyNotified = true;
                    const pos = primary.getComponent(TransformComponent);
                    this.onReady?.({
                        sideId,
                        faction,
                        weaponId,
                        weaponName: SUPERWEAPON_META[weaponId]?.name ?? weaponId,
                        buildingId: primary.id,
                        x: pos?.x ?? 0,
                        y: pos?.y ?? 0
                    });
                }
            }
        }
    }

    _updateStrikes(dtSec, dtMs) {
        const remaining = [];
        for (const strike of this.activeStrikes) {
            if (strike.weaponId === SUPERWEAPON_KINDS.ATOMIC_BOMBER) {
                const bomber = this.world?.getEntityById?.(strike.bomberEntityId);
                const alive = isEntityAlive(bomber);
                if (!alive) {
                    if (!strike.dropped) {
                        this.onIntercepted?.({
                            strikeId: strike.strikeId,
                            sideId: strike.sideId,
                            faction: strike.faction,
                            weaponId: strike.weaponId,
                            x: strike.x,
                            y: strike.y
                        });
                    }
                    continue;
                }
                const tr = bomber.getComponent(TransformComponent);
                const ac = bomber.getComponent(AircraftComponent);
                const speed = ac?.speed ?? this.rules.atomicBomber.speedPxPerSec;
                const stepDist = speed * dtSec;
                const destX = strike.dropped ? strike.exitX : strike.targetX;
                const destY = strike.dropped ? strike.exitY : strike.targetY;
                const dx = destX - tr.x;
                const dy = destY - tr.y;
                const dist = Math.hypot(dx, dy);
                if (dist <= stepDist || dist === 0) {
                    tr.x = destX;
                    tr.y = destY;
                    strike.x = tr.x;
                    strike.y = tr.y;
                    if (!strike.dropped) {
                        strike.dropped = true;
                        strike.phase = "exiting";
                        if (ac) {
                            ac.payloadDropped = true;
                            ac.ammo = 0;
                            ac.heading = Math.atan2(strike.exitY - tr.y, strike.exitX - tr.x);
                            tr.rotation = ac.heading;
                        }
                        this._detonateAtomicBomb(strike);
                        remaining.push(strike);
                    } else {
                        if (ac) ac.state = AIR_STATES.COMPLETE;
                        bomber.active = false;
                        // Done exiting map
                    }
                } else {
                    tr.x += (dx / dist) * stepDist;
                    tr.y += (dy / dist) * stepDist;
                    const heading = Math.atan2(dy, dx);
                    tr.rotation = heading;
                    if (ac) ac.heading = heading;
                    strike.x = tr.x;
                    strike.y = tr.y;
                    remaining.push(strike);
                }
                continue;
            }

            if (strike.weaponId === SUPERWEAPON_KINDS.CRYSTAL_GAS_ROCKET) {
                if (strike.phase === "raising") {
                    const site = strike.buildingId != null ? this.world?.getEntityById?.(strike.buildingId) : null;
                    if (strike.buildingId != null && !isEntityAlive(site)) {
                        this.onAborted?.({
                            strikeId: strike.strikeId,
                            sideId: strike.sideId,
                            weaponId: strike.weaponId,
                            reason: "site-destroyed"
                        });
                        continue;
                    }
                    strike.raiseRemainingMs -= dtMs;
                    if (strike.raiseRemainingMs <= 0) {
                        strike.raiseRemainingMs = 0;
                        strike.phase = "in-flight";
                    }
                    remaining.push(strike);
                    continue;
                }
                strike.flightRemainingMs -= dtMs;
                const progress = 1 - Math.max(0, strike.flightRemainingMs) / strike.flightTotalMs;
                strike.x = strike.launchX + (strike.targetX - strike.launchX) * progress;
                strike.y = strike.launchY + (strike.targetY - strike.launchY) * progress;
                strike.heightPx = Math.sin(progress * Math.PI) * 190;
                if (strike.flightRemainingMs <= 0) {
                    this._detonateCrystalGasRocket(strike);
                } else {
                    remaining.push(strike);
                }
                continue;
            }

            if (strike.weaponId === SUPERWEAPON_KINDS.SPLINTER_MISSILE) {
                strike.flightRemainingMs -= dtMs;
                const progress = 1 - Math.max(0, strike.flightRemainingMs) / strike.flightTotalMs;
                strike.x = strike.launchX + (strike.targetX - strike.launchX) * progress;
                strike.y = strike.launchY + (strike.targetY - strike.launchY) * progress;
                strike.heightPx = progress < 0.85
                    ? Math.sin((progress / 0.85) * Math.PI * 0.5) * this.rules.splinterMissile.splitHeightPx
                    : this.rules.splinterMissile.splitHeightPx;
                if (strike.flightRemainingMs <= 0) {
                    this._splitSplinterMissile(strike);
                } else {
                    remaining.push(strike);
                }
            }
        }
        this.activeStrikes = remaining;
    }

    _updateDarts(dtMs) {
        const remaining = [];
        for (const dart of this.activeDarts) {
            if (dart.delayMs > 0) {
                dart.delayMs = Math.max(0, dart.delayMs - dtMs);
                remaining.push(dart);
                continue;
            }
            dart.elapsedMs += dtMs;
            if (dart.elapsedMs >= dart.durationMs) {
                this._impactDart(dart);
            } else {
                remaining.push(dart);
            }
        }
        this.activeDarts = remaining;
    }

    _updateClouds(dtSec, dtMs) {
        if (this.activeClouds.length === 0) {
            if (this.gasExposureMs.size > 0) {
                for (const id of this.gasExposureMs.keys()) {
                    const e = this.world?.getEntityById?.(id);
                    const u = e?.getComponent?.(UnitComponent);
                    if (u) u.inCrystalGas = false;
                }
                this.gasExposureMs.clear();
                this.gasDamageCarryMilli.clear();
            }
            return;
        }

        const cfg = this.rules.crystalGasRocket;
        const ts = this.tileSize;
        const wind = this.world?.getWind?.() ?? null;
        const wx = Number(wind?.dx) || 0;
        const wy = Number(wind?.dy) || 0;
        const speedTilesPerSec = Number(wind?.tilesPerSecond) || 0;
        const rainMult = this._rainActive() ? cfg.rainWashMultiplier : 1.0;

        const nextClouds = [];
        for (const c of this.activeClouds) {
            c.x += wx * speedTilesPerSec * ts * dtSec;
            c.y += wy * speedTilesPerSec * ts * dtSec;
            const spreadTilesPerSec = speedTilesPerSec > 0 ? 0.02 : 0.04;
            c.radiusPx = Math.min(c.initialRadiusPx * 1.45, c.radiusPx + spreadTilesPerSec * ts * dtSec);
            c.remainingMs -= Math.round(dtMs * rainMult);
            if (c.remainingMs <= 0) continue;
            c.strength = Math.max(0.15, Math.min(1, c.remainingMs / Math.max(1, c.totalMs * 0.45)));
            nextClouds.push(c);
        }
        this.activeClouds = nextClouds;

        const maskDelayMs = Math.round(cfg.maskDelaySeconds * 1000);
        const insideIds = new Set();
        const entities = Array.from(this.world?.entities || []).sort((a, b) => a.id - b.id);

        for (const entity of entities) {
            if (!isEntityAlive(entity)) continue;
            const pos = entity.getComponent?.(TransformComponent);
            const hp = entity.getComponent?.(HealthComponent);
            if (!pos || !hp || isAirTarget(entity)) continue;

            const u = entity.getComponent?.(UnitComponent);
            const b = entity.getComponent?.(BuildingComponent);
            const animal = entity.getComponent?.(AnimalComponent);

            // Immunity: closed vehicles, sealed hazmat, embarked troops, tunnel units, standard buildings.
            if (b) {
                if (!isOpenCrewDefence(lookupDef(this.buildingDefs, b.buildingType), b.buildingType) || b.crewEmpty) continue;
            } else if (u) {
                if (u.embarkedInId !== null && u.embarkedInId !== undefined) continue;
                if (isInHangar(entity)) continue;
                if (u.inTunnel === true) continue;
                if (u.crystalImmune === true || SEALED_HAZMAT_UNIT_IDS.has(u.unitType)) continue;
                if (CLOSED_VEHICLE_ARMOURS.has(hp.armorType) && u.openTop !== true) continue;
            } else if (!animal) {
                continue;
            }

            let maxStrength = 0;
            for (const c of this.activeClouds) {
                if (Math.hypot(pos.x - c.x, pos.y - c.y) <= c.radiusPx) {
                    if (c.strength > maxStrength) maxStrength = c.strength;
                }
            }
            if (maxStrength <= 0) {
                if (u && u.inCrystalGas) u.inCrystalGas = false;
                continue;
            }

            insideIds.add(entity.id);
            const prevExp = this.gasExposureMs.get(entity.id) ?? 0;
            const nextExp = prevExp + dtMs;
            this.gasExposureMs.set(entity.id, nextExp);

            const isInfantry = Boolean(u && isInfantryEntity(entity));
            const masked = isInfantry && nextExp > maskDelayMs;
            if (u) {
                u.inCrystalGas = true;
                u.wearingGasMask = masked;
            }

            const share = masked ? cfg.maskedDamageShare : 1.0;
            const rate = cfg.baseDamagePerSecond * maxStrength * share;
            if (b) {
                // Open-crew defence crew takes gas damage until pit is empty.
                const prevCrew = Number.isFinite(b.crewHealth) ? b.crewHealth : 90;
                const nextCarry = (this.gasDamageCarryMilli.get(entity.id) ?? 0) + Math.round(rate * dtMs);
                const whole = Math.trunc(nextCarry / 1000);
                this.gasDamageCarryMilli.set(entity.id, nextCarry - whole * 1000);
                if (whole > 0) {
                    b.crewHealth = Math.max(0, prevCrew - whole);
                    if (b.crewHealth <= 0) b.crewEmpty = true;
                }
                continue;
            }

            const nextCarry = (this.gasDamageCarryMilli.get(entity.id) ?? 0) + Math.round(rate * dtMs);
            const whole = Math.trunc(nextCarry / 1000);
            this.gasDamageCarryMilli.set(entity.id, nextCarry - whole * 1000);
            if (whole > 0) {
                hp.takeDamage(whole);
                if (isInfantry && typeof hp.addCrystalSickness === "function") {
                    hp.addCrystalSickness(whole);
                }
                if (hp.currentHealth <= 0 || hp.isDead) {
                    hp.isDead = true;
                    entity.active = false;
                }
            }
        }

        // Clear exposure for entities that exited the gas.
        for (const id of [...this.gasExposureMs.keys()]) {
            if (!insideIds.has(id)) {
                this.gasExposureMs.delete(id);
                this.gasDamageCarryMilli.delete(id);
                const e = this.world?.getEntityById?.(id);
                const u = e?.getComponent?.(UnitComponent);
                if (u) {
                    u.inCrystalGas = false;
                    u.wearingGasMask = false;
                }
            }
        }
    }

    update(deltaTime) {
        const dtSec = Math.max(0, Number(deltaTime) || 0);
        if (dtSec <= 0) return;
        const dtMs = Math.round(dtSec * 1000);
        if (dtMs <= 0) return;

        this._updateSlots(dtMs);
        this._updateStrikes(dtSec, dtMs);
        this._updateDarts(dtMs);
        this._updateClouds(dtSec, dtMs);

        const nowMs = Math.trunc(this.world?.simTimeMs ?? 0);
        if (this.recentBlasts.length > 0) {
            this.recentBlasts = this.recentBlasts.filter((b) => nowMs - b.startMs < b.durationMs);
        }
    }

    hasActiveState() {
        return this.nextStrikeId > 1
            || this.slots.size > 0
            || this.activeStrikes.length > 0
            || this.activeDarts.length > 0
            || this.activeClouds.length > 0
            || this.gasExposureMs.size > 0
            || this.dartImpactLog.length > 0;
    }

    toJSON() {
        return {
            nextStrikeId: this.nextStrikeId,
            nextCloudId: this.nextCloudId,
            slots: [...this.slots.values()].map((s) => ({ ...s })),
            activeStrikes: this.activeStrikes.map((s) => ({ ...s })),
            activeDarts: this.activeDarts.map((d) => ({ ...d })),
            activeClouds: this.activeClouds.map((c) => ({ ...c })),
            gasExposureMs: Array.from(this.gasExposureMs.entries()),
            gasDamageCarryMilli: Array.from(this.gasDamageCarryMilli.entries()),
            dartImpactLog: this.dartImpactLog.map((r) => ({ ...r }))
        };
    }

    loadFromJSON(data) {
        this.slots.clear();
        this.activeStrikes = [];
        this.activeDarts = [];
        this.activeClouds = [];
        this.gasExposureMs.clear();
        this.gasDamageCarryMilli.clear();
        this.dartImpactLog = [];
        this.recentBlasts = [];
        if (!data || typeof data !== "object") {
            this.nextStrikeId = 1;
            this.nextCloudId = 1;
            return;
        }
        this.nextStrikeId = Math.max(1, Math.trunc(Number(data.nextStrikeId) || 1));
        this.nextCloudId = Math.max(1, Math.trunc(Number(data.nextCloudId) || 1));
        for (const s of Array.isArray(data.slots) ? data.slots : []) {
            if (s?.sideId) this.slots.set(s.sideId, { ...s });
        }
        this.activeStrikes = Array.isArray(data.activeStrikes) ? data.activeStrikes.map((s) => ({ ...s })) : [];
        this.activeDarts = Array.isArray(data.activeDarts) ? data.activeDarts.map((d) => ({ ...d })) : [];
        this.activeClouds = Array.isArray(data.activeClouds) ? data.activeClouds.map((c) => ({ ...c })) : [];
        for (const [id, ms] of Array.isArray(data.gasExposureMs) ? data.gasExposureMs : []) {
            this.gasExposureMs.set(id, ms);
        }
        for (const [id, carry] of Array.isArray(data.gasDamageCarryMilli) ? data.gasDamageCarryMilli : []) {
            this.gasDamageCarryMilli.set(id, carry);
        }
        this.dartImpactLog = Array.isArray(data.dartImpactLog) ? data.dartImpactLog.map((r) => ({ ...r })) : [];
    }
}
