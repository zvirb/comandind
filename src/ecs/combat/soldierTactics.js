/**
 * Tactical roles for all 14 new 1950s soldiers across UNCC, NALF and GEC (AB32).
 *
 * Pure deterministic simulation module: zero PIXI, DOM, wall-clock timers,
 * or Math.random(). Zero circular imports (must NOT import `System.js`,
 * `ProjectileSystem.js`, `targeting.js`, `accuracy.js`, `CommandSystem.js`,
 * or `InfantrySuppressionSystem.js`).
 */

import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { DEFAULT_TILE_SIZE, TERRAIN } from "../../map/TileMap.js";
import { NEUTRAL_FACTION } from "../../data/gameData.js";
import { teamOfSide } from "../../game/players.js";
import { hasElevationData, hasSightLineToTile, isAerialSpotter, isAirEntity, tileElevationOf } from "./lineOfFire.js";
import { isOpenCrewDefence } from "./indirectDefences.js";

/** All 14 new 1950s soldier IDs covered by AB32. */
export const NEW_1950_SOLDIER_IDS = Object.freeze([
    "machine-gunner",
    "rifle-grenadier",
    "trench-mortar",
    "radio-spotter",
    "smg-raider",
    "petrol-bomber",
    "wadi-runner",
    "lmg-gunner",
    "wadi-sharpshooter",
    "aa-gunner",
    "automatic-guard",
    "rangefinder-spotter",
    "wire-missile-operator",
    "facility-shock-guard"
]);

/** Hero bounds for GEC's unique Tier 4 Alpine Marksman (Wadi Sharpshooter must stay strictly below). */
export const ALPINE_MARKSMAN_HERO_SPEC = Object.freeze({
    id: "alpine-marksman",
    tier: 4,
    minRangeTiles: 13.6,
    maxReloadSeconds: 1.8,
    minDamage: 52
});

export const RIFLE_GRENADIER_AMMO_MODES = Object.freeze(["frag", "smoke"]);

export const RAIDER_AND_SABOTEUR_IDS = Object.freeze(new Set([
    "saboteur",
    "smg-raider",
    "petrol-bomber",
    "volatile-sapper",
    "wadi-runner"
]));

export const RADIO_SPOTTER_GUIDED_TYPES = Object.freeze(new Set([
    "siege-howitzer",
    "artillery",
    "barrage-battery",
    "rocket-barrage-battery",
    "battleship-turret",
    "railway-siege-gun",
    "trench-mortar"
]));

export const OPEN_GUN_CREW_UNIT_IDS = Object.freeze(new Set([
    "machine-gunner",
    "trench-mortar",
    "mortar-gunner",
    "aa-gunner",
    "wire-missile-operator"
]));

export const OPEN_TOP_VEHICLE_KITS = Object.freeze(new Set([
    "twin-gun-raider-car",
    "heavy-mg-technical",
    "recoilless-at-gun-truck",
    "shoot-and-scoot-mortar-truck"
]));

export const OPEN_TOP_VEHICLE_TYPES = Object.freeze(new Set([
    "gun-jeep",
    "quad-gun-truck"
]));

const SAPPER_UNIT_IDS = new Set([
    "saboteur",
    "volatile-sapper",
    "salvage-mechanic",
    "field-engineer",
    "survey-engineer",
    "engineer"
]);

const DEFAULT_SOLDIER_ABILITIES = Object.freeze({
    "machine-gunner": Object.freeze({ deployableHmg: Object.freeze({ setupSeconds: 1.5, suppression: true }) }),
    "rifle-grenadier": Object.freeze({ smokeGrenade: true, clearsBunkers: true }),
    "trench-mortar": Object.freeze({ spotterRangeBonus: 1.5 }),
    "radio-spotter": Object.freeze({ artillerySpotter: Object.freeze({ radiusTiles: 9, tightensDispersion: 0.55 }) }),
    "smg-raider": Object.freeze({ closeAssaultBonus: true, fastEmbark: true }),
    "petrol-bomber": Object.freeze({ ignitesStructures: true, clearsBunkers: true }),
    "wadi-runner": Object.freeze({ crouchStealth: true, silentToWildlife: true, fastCommandeer: true }),
    "lmg-gunner": Object.freeze({ suppression: true }),
    "wadi-sharpshooter": Object.freeze({ crouchStealth: true, targetsCrew: true }),
    "aa-gunner": Object.freeze({ infantryAntiAir: true }),
    "automatic-guard": Object.freeze({ suppression: true }),
    "rangefinder-spotter": Object.freeze({ rangefinderLink: Object.freeze({ radiusTiles: 10, tightensDispersion: 0.45 }) }),
    "wire-missile-operator": Object.freeze({ wireGuidedStationary: true }),
    "facility-shock-guard": Object.freeze({ flashSmokeCanister: true, antiSaboteur: true })
});

function ownerSideOf(entity) {
    if (!entity) return null;
    const owner = entity.getComponent?.(UnitComponent) ?? entity.getComponent?.(BuildingComponent);
    const side = owner?.playerId ?? owner?.faction ?? null;
    return side && side !== NEUTRAL_FACTION ? side : null;
}

function ownerTeamKeyOf(entity, world = entity?.world) {
    const side = ownerSideOf(entity);
    if (!side) return null;
    const owner = entity.getComponent?.(UnitComponent) ?? entity.getComponent?.(BuildingComponent);
    const team = owner?.team !== undefined && owner?.team !== null && owner?.team !== ""
        ? String(owner.team)
        : teamOfSide(world, side);
    if (team && team !== "none") return `team:${team}`;
    return `side:${side}`;
}

function areAllied(a, b, world = a?.world ?? b?.world) {
    const ka = ownerTeamKeyOf(a, world);
    const kb = ownerTeamKeyOf(b, world);
    return ka !== null && kb !== null && ka === kb;
}

function edgeDistToTarget(fromX, fromY, target) {
    const tPos = target?.getComponent?.(TransformComponent);
    if (!tPos) return Infinity;
    const b = target.getComponent?.(BuildingComponent);
    const halfW = (b?.footprintWidth ?? 0) / 2;
    const halfH = (b?.footprintHeight ?? 0) / 2;
    const dx = Math.max(0, Math.abs(tPos.x - fromX) - halfW);
    const dy = Math.max(0, Math.abs(tPos.y - fromY) - halfH);
    return Math.hypot(dx, dy);
}

/** Resolve structured soldier abilities from `UnitComponent`, falling back to defaults for bare entities. */
export function getSoldierAbilities(entity) {
    const unit = entity?.getComponent?.(UnitComponent);
    if (!unit) return null;
    if (unit.abilities && typeof unit.abilities === "object") return unit.abilities;
    return DEFAULT_SOLDIER_ABILITIES[unit.unitType] ?? null;
}

/**
 * Verify trainable Wadi Sharpshooter stays strictly weaker than GEC's unique Tier 4 Alpine Marksman hero.
 */
export function validateSharpshooterBelowHero(sharpshooterDef, sharpshooterWeapon, heroSpec = ALPINE_MARKSMAN_HERO_SPEC) {
    const tier = Number(sharpshooterDef?.tier) || 0;
    const range = Number(sharpshooterWeapon?.range) || 0;
    const reload = Number(sharpshooterWeapon?.reload) || Infinity;
    const damage = Number(sharpshooterWeapon?.damage) || 0;
    const dps = reload > 0 && Number.isFinite(reload) ? damage / reload : Infinity;
    const heroDps = heroSpec.minDamage / heroSpec.maxReloadSeconds;
    const ok = tier < heroSpec.tier
        && range > 0 && range < heroSpec.minRangeTiles
        && reload > heroSpec.maxReloadSeconds
        && damage > 0 && damage < heroSpec.minDamage
        && dps < heroDps;
    return {
        ok,
        tier,
        range,
        reload,
        damage,
        dps,
        heroDps
    };
}

// ---------------------------------------------------------------------------
// 1. Braced automatic fire & C14 suppression
// ---------------------------------------------------------------------------

/** Track continuous stationary time on `UnitComponent.stationarySinceMs`. */
export function updateSoldierBraceState(entity, isMovingNow, nowMs) {
    const unit = entity?.getComponent?.(UnitComponent);
    if (!unit) return;
    if (isMovingNow) {
        unit.stationarySinceMs = null;
    } else if (unit.stationarySinceMs == null) {
        unit.stationarySinceMs = Number.isFinite(nowMs) ? nowMs : 0;
    }
}

/** True iff `entity` is firing from inside a friendly Garrison Blockhouse. */
export function isGarrisonedInBlockhouse(entity, world = entity?.world) {
    const unit = entity?.getComponent?.(UnitComponent);
    if (!unit) return false;
    if (unit.garrisonedInBuildingType === "garrison-blockhouse") return true;
    if (unit.embarkedInId != null) {
        const carrier = world?.getEntityById?.(unit.embarkedInId);
        return carrier?.getComponent?.(BuildingComponent)?.buildingType === "garrison-blockhouse";
    }
    return false;
}

/**
 * True iff a deployable tripod HMG (`machine-gunner`) is braced: either
 * stationary for >= `setupSeconds` (`1.5 s`) or garrisoned inside a
 * `Garrison Blockhouse` (where it fires braced immediately).
 */
export function isHeavyMgBraced(entity, nowMs, { world = entity?.world, isMovingNow = false } = {}) {
    const abilities = getSoldierAbilities(entity);
    const hmg = abilities?.deployableHmg;
    if (!hmg) return false;
    if (isGarrisonedInBlockhouse(entity, world)) return true;
    if (isMovingNow) return false;
    const unit = entity?.getComponent?.(UnitComponent);
    if (!unit || unit.stationarySinceMs == null) return false;
    const setupMs = Math.round((Number(hmg.setupSeconds) || 1.5) * 1000);
    return (nowMs - unit.stationarySinceMs) >= setupMs;
}

/** Fire-rate multiplier for braced vs unbraced deployable HMGs (`1.0` for others). */
export function soldierCooldownMultiplier(attacker, nowMs, { world = attacker?.world, isMovingNow = false } = {}) {
    const abilities = getSoldierAbilities(attacker);
    if (!abilities?.deployableHmg) return 1;
    return isHeavyMgBraced(attacker, nowMs, { world, isMovingNow }) ? 0.78 : 1.2;
}

/** Elevated C14 suppression override for automatic-fire soldiers, or `null` for standard rules. */
export function computeSoldierSuppression(attacker, _weapon, nowMs, { world = attacker?.world, isMovingNow = false } = {}) {
    if (!attacker) return null;
    const abilities = getSoldierAbilities(attacker);
    if (!abilities) return null;
    if (abilities.deployableHmg) {
        return isHeavyMgBraced(attacker, nowMs, { world, isMovingNow })
            ? { hitSuppression: 65, nearSuppression: 46 }
            : { hitSuppression: 44, nearSuppression: 30 };
    }
    if (abilities.suppression === true) {
        return { hitSuppression: 54, nearSuppression: 38 };
    }
    if (abilities.closeAssaultBonus === true) {
        return { hitSuppression: 44, nearSuppression: 28 };
    }
    return null;
}

// ---------------------------------------------------------------------------
// 2. Arcing infantry ordnance: Rifle Grenadier smoke, Petrol Bomb, Mortar, Flash-Smoke
// ---------------------------------------------------------------------------

/** Available toggle ammo modes for a soldier (`["frag", "smoke"]` for Rifle Grenadier). */
export function getSoldierAmmoModes(entity) {
    const abilities = getSoldierAbilities(entity);
    if (abilities?.smokeGrenade === true) return [...RIFLE_GRENADIER_AMMO_MODES];
    return [];
}

/** True iff `entity` supports toggling between frag and smoke rounds. */
export function supportsSoldierAmmoModes(entity) {
    return getSoldierAmmoModes(entity).length > 0;
}

/** Validate and set `unit.ammoMode` on a soldier supporting toggle ammo. */
export function setSoldierAmmoMode(entity, mode) {
    const modes = getSoldierAmmoModes(entity);
    if (!modes.includes(mode)) return false;
    const unit = entity?.getComponent?.(UnitComponent);
    if (!unit) return false;
    unit.ammoMode = mode;
    return true;
}

/** Drop a deterministic smoke concealment patch on `world.tacticalSmokePatches`. */
export function addTacticalSmokePatch(world, x, y, {
    radiusTiles = 1.6,
    durationMs = 6000,
    tileSize = DEFAULT_TILE_SIZE,
    nowMs = world?.simTimeMs ?? 0
} = {}) {
    if (!world || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const active = Array.isArray(world.tacticalSmokePatches)
        ? world.tacticalSmokePatches.filter((p) => p.untilMs > nowMs)
        : [];
    const patch = {
        x,
        y,
        radiusPx: Math.max(1, radiusTiles) * tileSize,
        untilMs: nowMs + Math.max(1, durationMs)
    };
    active.push(patch);
    world.tacticalSmokePatches = active;
    return patch;
}

function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq <= 1e-6) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    const projX = ax + dx * t;
    const projY = ay + dy * t;
    return (px - projX) * (px - projX) + (py - projY) * (py - projY);
}

/** Accuracy multiplier (`0.55`) when a direct-fire sightline crosses active smoke. */
export function smokeAccuracyMultiplier(attackerPos, targetPos, world, nowMs = world?.simTimeMs ?? 0) {
    const patches = world?.tacticalSmokePatches;
    if (!Array.isArray(patches) || patches.length === 0 || !attackerPos || !targetPos) return 1;
    for (let i = 0; i < patches.length; i++) {
        const p = patches[i];
        if (!p || nowMs >= p.untilMs) continue;
        const distSq = pointToSegmentDistSq(p.x, p.y, attackerPos.x, attackerPos.y, targetPos.x, targetPos.y);
        if (distSq <= p.radiusPx * p.radiusPx) return 0.55;
    }
    return 1;
}

/**
 * Check whether `(x, y)` is open land (non-water) eligible for a petrol-bomb ground fire.
 */
export function isPetrolFireLand(tileMap, x, y, tileSize = DEFAULT_TILE_SIZE) {
    if (!tileMap || !Number.isFinite(x) || !Number.isFinite(y)) return true;
    const tx = Math.floor(x / tileSize);
    const ty = Math.floor(y / tileSize);
    if (!tileMap.inBounds?.(tx, ty)) return true;
    const terrain = tileMap.getTerrain?.(tx, ty);
    return terrain !== TERRAIN.WATER;
}

/**
 * Facility Shock Guard magnesium flash-smoke canister: reveals nearby hidden
 * infantry via StealthSystem and blinds enemy infantry accuracy for 5 s.
 */
export function applyFlashSmokeCanister({
    world,
    attacker,
    attackerSide,
    x,
    y,
    tileSize = DEFAULT_TILE_SIZE,
    nowMs = world?.simTimeMs ?? 0,
    force = false
} = {}) {
    if (!world || !attackerSide || !Number.isFinite(x) || !Number.isFinite(y)) {
        return { triggered: false, blindedCount: 0 };
    }
    const unit = attacker?.getComponent?.(UnitComponent);
    if (!force && unit && nowMs < (unit.nextFlashCanisterAtMs || 0)) {
        return { triggered: false, blindedCount: 0 };
    }
    if (unit) unit.nextFlashCanisterAtMs = nowMs + 4000;

    world.stealthSystem?.triggerFlashSmokeReveal?.(x, y, attackerSide, {
        radiusTiles: 3.5,
        durationMs: 6000
    });

    const blindRadiusPx = 2.2 * tileSize;
    const blindRadiusSq = blindRadiusPx * blindRadiusPx;
    const attackerTeam = ownerTeamKeyOf(attacker, world) ?? `side:${attackerSide}`;
    let blindedCount = 0;

    const entities = world.entities;
    if (entities) {
        for (const target of entities) {
            if (!target || !target.active || target.destroyed) continue;
            const tu = target.getComponent?.(UnitComponent);
            if (!tu || tu.unitClass !== "infantry" || tu.embarkedInId != null) continue;
            const th = target.getComponent?.(HealthComponent);
            if (!th || th.isDead) continue;
            if (ownerTeamKeyOf(target, world) === attackerTeam) continue;
            const tPos = target.getComponent?.(TransformComponent);
            if (!tPos) continue;
            const dx = tPos.x - x;
            const dy = tPos.y - y;
            if (dx * dx + dy * dy <= blindRadiusSq) {
                tu.flashBlindedUntilMs = Math.max(tu.flashBlindedUntilMs || 0, nowMs + 5000);
                blindedCount++;
            }
        }
    }
    return { triggered: true, blindedCount };
}

/** Accuracy multiplier for a unit blinded by a Facility Shock Guard canister. */
export function flashBlindAccuracyMultiplier(attacker, nowMs = attacker?.world?.simTimeMs ?? 0) {
    const unit = attacker?.getComponent?.(UnitComponent);
    if (!unit || !(unit.flashBlindedUntilMs > nowMs)) return 1;
    const abilities = getSoldierAbilities(attacker);
    if (
        RAIDER_AND_SABOTEUR_IDS.has(unit.unitType)
        || abilities?.infiltratorStealth === true
        || abilities?.closeAssaultBonus === true
    ) {
        return 0.45;
    }
    return 0.62;
}

// ---------------------------------------------------------------------------
// 3. Foot reconnaissance, spotting bonuses & wildlife stealth
// ---------------------------------------------------------------------------

/** True iff `attacker` benefits from a UNCC Radio Spotter tightening indirect fire. */
export function isRadioSpotterGuidedAttacker(attacker) {
    if (!attacker) return false;
    const unit = attacker.getComponent?.(UnitComponent);
    const building = attacker.getComponent?.(BuildingComponent);
    const combat = attacker.getComponent?.(CombatComponent);
    const typeId = unit?.unitType ?? building?.buildingType ?? null;
    const weaponId = combat?.weapon?.id ?? null;
    if (weaponId === "barrage-rocket" || weaponId === "trench-mortar-shell") return true;
    if (!typeId) return false;
    if (typeId === "artillery") {
        return unit?.faction === "factionA";
    }
    return RADIO_SPOTTER_GUIDED_TYPES.has(typeId);
}

/** True iff `entity` observes from above terrain cliffs (no cycle with `artillerySpotting.js`). */
const AERIAL_OBSERVER_IDS = new Set(["rangefinder-balloon", "tethered-rangefinder-balloon"]);
const SPOTTER_SIGHT_FALLBACK = Object.freeze({
    "spotter-plane": 12,
    "radio-spotter": 9,
    "patrol-car": 7,
    "radar-station": 10,
    "searchlight-tower": 9,
    "guard-tower": 11,
    "scaffold-guard-tower": 10,
    "alpine-guard-tower": 12,
    "rangefinder-car": 10,
    "rangefinder-spotter": 10,
    "rangefinder-balloon": 12,
    "tethered-rangefinder-balloon": 12,
    "observation-post": 10,
    "telephone-observation-post": 10,
    "fire-control-station": 10,
    "turboprop-strike": 10,
    "wadi-runner": 8,
    "courier-motorcycle": 8,
    "listening-post": 9,
    "armed-trainer": 9
});

function isAerialObs(entity) {
    if (!entity) return false;
    if (isAerialSpotter(entity)) return true;
    const u = entity.getComponent?.(UnitComponent);
    if (u && AERIAL_OBSERVER_IDS.has(u.unitType)) return true;
    const b = entity.getComponent?.(BuildingComponent);
    return Boolean(b && AERIAL_OBSERVER_IDS.has(b.buildingType));
}

function observerSightOf(entity, ts, tileMap) {
    const u = entity.getComponent?.(UnitComponent);
    const b = entity.getComponent?.(BuildingComponent);
    const typeId = u?.unitType ?? b?.buildingType ?? null;
    let sight = u
        ? (u.sight === 4 && SPOTTER_SIGHT_FALLBACK[typeId] ? SPOTTER_SIGHT_FALLBACK[typeId] : (Number.isFinite(u.sight) && u.sight > 0 ? u.sight : 4))
        : (Math.max(Number.isFinite(b?.sight) && b.sight > 0 ? b.sight : 6, SPOTTER_SIGHT_FALLBACK[typeId] ?? 0));
    if (tileMap && !isAerialObs(entity)) {
        const pos = entity.getComponent?.(TransformComponent);
        if (pos && tileElevationOf(tileMap, Math.floor(pos.x / ts), Math.floor(pos.y / ts)) > 0) {
            sight += 1;
        }
    }
    return sight;
}

/** True iff any living friendly observer (other than `attacker`) sees `target`. */
export function hasFriendlyObserverSightOnTarget(attacker, target, {
    world = attacker?.world,
    tileMap = null,
    tileSize = DEFAULT_TILE_SIZE
} = {}) {
    if (!attacker || !target || !world?.entities) return false;
    const tPos = target.getComponent?.(TransformComponent);
    if (!tPos) return false;
    const ts = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
    const checkElev = Boolean(tileMap && hasElevationData(tileMap));
    const tTx = Math.floor(tPos.x / ts);
    const tTy = Math.floor(tPos.y / ts);

    for (const obs of world.entities) {
        if (!obs || obs === attacker || !obs.active || obs.destroyed) continue;
        if (obs.getComponent?.(HealthComponent)?.isDead) continue;
        if (obs.getComponent?.(UnitComponent)?.embarkedInId != null) continue;
        if (obs.getComponent?.(BuildingComponent)?.constructing === true) continue;
        if (!areAllied(attacker, obs, world)) continue;
        const oPos = obs.getComponent?.(TransformComponent);
        if (!oPos) continue;
        const sightTiles = observerSightOf(obs, ts, tileMap);
        if (edgeDistToTarget(oPos.x, oPos.y, target) > sightTiles * ts) continue;
        if (checkElev && !isAerialObs(obs)) {
            const ox = Math.floor(oPos.x / ts);
            const oy = Math.floor(oPos.y / ts);
            const oElev = tileElevationOf(tileMap, ox, oy);
            if (!hasSightLineToTile(tileMap, ox, oy, oElev, tTx, tTy)) continue;
        }
        return true;
    }
    return false;
}

/**
 * Radio Spotter fire-tightening for UNCC indirect weapons (Siege Howitzer,
 * Rocket Barrage Battery, Battleship Turret, Railway Gun, Trench Mortar).
 */
export function getRadioSpotterTightening(attacker, targetOrPoint, {
    world = attacker?.world,
    tileMap = null,
    tileSize = DEFAULT_TILE_SIZE
} = {}) {
    const none = { spotted: false, dispersionMultiplier: 1, hitChanceBonus: 0 };
    if (!attacker || !targetOrPoint || !isRadioSpotterGuidedAttacker(attacker)) return none;
    const entities = world?.entities;
    if (!entities) return none;

    const ts = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
    const isEntity = Boolean(targetOrPoint?.getComponent);
    const tPos = isEntity ? targetOrPoint.getComponent(TransformComponent) : targetOrPoint;
    if (!tPos || !Number.isFinite(tPos.x) || !Number.isFinite(tPos.y)) return none;
    const checkElev = Boolean(tileMap && hasElevationData(tileMap));
    const tTx = Math.floor(tPos.x / ts);
    const tTy = Math.floor(tPos.y / ts);

    for (const obs of entities) {
        if (!obs || !obs.active || obs.destroyed) continue;
        if (obs.getComponent?.(HealthComponent)?.isDead) continue;
        const obsUnit = obs.getComponent?.(UnitComponent);
        if (!obsUnit || obsUnit.embarkedInId != null) continue;
        if (!areAllied(attacker, obs, world)) continue;
        const spotCfg = getSoldierAbilities(obs)?.artillerySpotter;
        if (!spotCfg) continue;
        const oPos = obs.getComponent?.(TransformComponent);
        if (!oPos) continue;
        let radiusTiles = Number(spotCfg.radiusTiles) || 9;
        const ox = Math.floor(oPos.x / ts);
        const oy = Math.floor(oPos.y / ts);
        const oElev = checkElev ? tileElevationOf(tileMap, ox, oy) : 0;
        if (checkElev && oElev > 0) radiusTiles += 1;

        const dist = isEntity
            ? edgeDistToTarget(oPos.x, oPos.y, targetOrPoint)
            : Math.hypot(tPos.x - oPos.x, tPos.y - oPos.y);
        if (dist > radiusTiles * ts) continue;
        if (checkElev && !hasSightLineToTile(tileMap, ox, oy, oElev, tTx, tTy)) continue;

        return {
            spotted: true,
            dispersionMultiplier: Number(spotCfg.tightensDispersion) || 0.55,
            hitChanceBonus: 0.2
        };
    }
    return none;
}

/** True iff `entity` disturbs ambient wildlife/birds (Wadi Runner creeps silently unless shooting). */
export function causesBirdFlush(entity, nowMs = entity?.world?.simTimeMs ?? 0) {
    const unit = entity?.getComponent?.(UnitComponent);
    if (!unit) return false;
    const abilities = getSoldierAbilities(entity);
    if (abilities?.silentToWildlife === true || unit.unitType === "wadi-runner") {
        if (Number.isFinite(unit.lastCombatMs) && (nowMs - unit.lastCombatMs) < 1000 && unit.lastCombatMs >= 0) {
            return true;
        }
        return false;
    }
    return true;
}

// ---------------------------------------------------------------------------
// 4. Specialists on foot: Sharpshooter crew bonus, foot AA, range bonuses
// ---------------------------------------------------------------------------

/** Classify exposed crew / light targets for Sharpshooter & SMG Raider bonuses. */
export function isExposedCrewTarget(target) {
    if (!target) return null;
    const building = target.getComponent?.(BuildingComponent);
    if (building) {
        if (isOpenCrewDefence(null, building.buildingType) && !building.crewEmpty) {
            return "gun_crew";
        }
        return null;
    }
    const unit = target.getComponent?.(UnitComponent);
    if (!unit) return null;
    if (OPEN_GUN_CREW_UNIT_IDS.has(unit.unitType)) return "gun_crew";
    if (unit.openTop === true || OPEN_TOP_VEHICLE_TYPES.has(unit.unitType) || OPEN_TOP_VEHICLE_KITS.has(unit.attackKitId)) {
        return "open_top_vehicle";
    }
    if (unit.isEngineer || SAPPER_UNIT_IDS.has(unit.unitType)) return "sapper";
    if (unit.unitClass === "infantry") return "infantry";
    return null;
}

/** Target-class damage multiplier for Wadi Sharpshooter and SMG Raider. */
export function soldierTargetDamageMultiplier(attacker, target) {
    if (!attacker || !target) return 1;
    const abilities = getSoldierAbilities(attacker);
    if (!abilities) return 1;
    const crewKind = isExposedCrewTarget(target);
    if (abilities.targetsCrew === true) {
        if (crewKind === "gun_crew") return 1.6;
        if (crewKind === "open_top_vehicle") return 1.45;
        if (crewKind === "infantry" || crewKind === "sapper") return 1.2;
        return 1;
    }
    if (abilities.closeAssaultBonus === true) {
        if (crewKind === "gun_crew" || crewKind === "sapper") return 1.35;
        if (target.getComponent?.(BuildingComponent)?.buildingType === "garrison-blockhouse") return 1.35;
        return 1;
    }
    return 1;
}

function isTargetAirborne(target) {
    const ac = target?.components?.get?.("AircraftComponent");
    if (ac) return ac.state !== "parked";
    return isAirEntity(target);
}

/**
 * Extra range in pixels for Trench Mortar spotting (`+1.5` tiles -> `9.0`)
 * and AA Gunner ridge/roof firing (`+0.75` tiles against aircraft).
 */
export function soldierRangeBonusPx(attacker, target, {
    world = attacker?.world,
    tileMap = null,
    tileSize = DEFAULT_TILE_SIZE
} = {}) {
    if (!attacker || !target) return 0;
    const abilities = getSoldierAbilities(attacker);
    if (!abilities) return 0;
    const ts = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;

    const spotBonus = Number(abilities.spotterRangeBonus) || 0;
    if (spotBonus > 0 && hasFriendlyObserverSightOnTarget(attacker, target, { world, tileMap, tileSize: ts })) {
        return spotBonus * ts;
    }

    if (abilities.infantryAntiAir === true && isTargetAirborne(target)) {
        const unit = attacker.getComponent?.(UnitComponent);
        const pos = attacker.getComponent?.(TransformComponent);
        const onRidge = Boolean(tileMap && pos && tileElevationOf(tileMap, Math.floor(pos.x / ts), Math.floor(pos.y / ts)) > 0);
        if (unit?.onRoof === true || onRidge) {
            return 0.75 * ts;
        }
    }
    return 0;
}

/** Upper-bound soldier range bonus in pixels used to size `TargetGrid` queries. */
export function maxPossibleSoldierRangeBonusPx(attacker, {
    world = attacker?.world,
    tileMap = null,
    tileSize = DEFAULT_TILE_SIZE
} = {}) {
    if (!attacker) return 0;
    const abilities = getSoldierAbilities(attacker);
    if (!abilities) return 0;
    const ts = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;

    const spotBonus = Number(abilities.spotterRangeBonus) || 0;
    if (spotBonus > 0 && world?.entities) {
        for (const obs of world.entities) {
            if (!obs || obs === attacker || !obs.active || obs.destroyed) continue;
            if (areAllied(attacker, obs, world)) {
                return spotBonus * ts;
            }
        }
    }

    if (abilities.infantryAntiAir === true) {
        const unit = attacker.getComponent?.(UnitComponent);
        const pos = attacker.getComponent?.(TransformComponent);
        const onRidge = Boolean(tileMap && pos && tileElevationOf(tileMap, Math.floor(pos.x / ts), Math.floor(pos.y / ts)) > 0);
        if (unit?.onRoof === true || onRidge) {
            return 0.75 * ts;
        }
    }
    return 0;
}

/** Additive hit-chance bonus for braced HMG, ridge/roof AA gunner, and Radio Spotter fire. */
export function soldierAccuracyBonus(attacker, target, {
    world = attacker?.world,
    tileMap = null,
    tileSize = DEFAULT_TILE_SIZE,
    nowMs = world?.simTimeMs ?? 0,
    isMovingNow = false
} = {}) {
    if (!attacker) return 0;
    let bonus = 0;
    const abilities = getSoldierAbilities(attacker);
    if (abilities?.deployableHmg && isHeavyMgBraced(attacker, nowMs, { world, isMovingNow })) {
        bonus += 0.12;
    }
    if (abilities?.infantryAntiAir === true && target && isTargetAirborne(target)) {
        const unit = attacker.getComponent?.(UnitComponent);
        const pos = attacker.getComponent?.(TransformComponent);
        const ts = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
        const onRidge = Boolean(tileMap && pos && tileElevationOf(tileMap, Math.floor(pos.x / ts), Math.floor(pos.y / ts)) > 0);
        if (unit?.onRoof === true || onRidge) {
            bonus += 0.15;
        }
    }
    if (target) {
        bonus += getRadioSpotterTightening(attacker, target, { world, tileMap, tileSize }).hitChanceBonus;
    }
    return bonus;
}
