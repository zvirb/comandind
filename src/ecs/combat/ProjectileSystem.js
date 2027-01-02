import { System } from "../System.js";
import { ObjectPool } from "../ObjectPool.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { createSeededRng } from "../../core/seededRandom.js";
import { NEUTRAL_FACTION } from "../../data/gameData.js";
import {
    TransformComponent,
    HealthComponent,
    CombatComponent,
    UnitComponent,
    BuildingComponent
} from "../Component.js";
import { recordTownAttack } from "../../game/neutralTowns.js";
import { PROJECTILES, TRAJECTORIES, canTarget, LAYERS, weaponTrajectory } from "./weapons.js";
import { areSidesEnemies, canReach, hitOn, halfSize, distanceToEdge, isChemicalSprayerWeapon, isFlameStreamWeapon, sideOf, teamKeyForSide } from "./targeting.js";
import { shieldedShare } from "../teams/ShieldEachOther.js";
import {
    adjustSquashHeadSplashDamage,
    checkWireGuidanceLink,
    hasActiveWireMissile,
    isWireGuidedWeapon
} from "./squashHeadAndWireMissile.js";
import { splashHits } from "./splash.js";
import { TargetGrid } from "./TargetGrid.js";
import { checkVolatileCookOff, detonateVolatile } from "./volatility.js";
import { computeGuidanceScatter } from "../../map/magneticAnomaly.js";
import {
    getWorldObstacleLookup,
    hasElevationData,
    isAirEntity,
    tileElevationOf,
    traceDirectFireObstacle
} from "./lineOfFire.js";
import { closeHatches } from "./closedHatches.js";
import { computeMovementDispersion, directionalArmourMultiplier } from "./turretAndFlank.js";
import {
    effectiveProjectileSpeedTiles,
    rangefinderAccuracyBonus,
    rangefinderDispersionMultiplier
} from "./rangefinderFireControl.js";
import { resolveOpenCrewHit } from "./indirectDefences.js";
import {
    BuildingFireComponent,
    FLAMMABILITY,
    flammabilityOf,
    igniteEntity,
    igniteFromGroundFire
} from "./BuildingFireSystem.js";
import { startOilFire } from "./OilFireSystem.js";
import {
    addTacticalSmokePatch,
    applyFlashSmokeCanister,
    getRadioSpotterTightening,
    getSoldierAbilities,
    isPetrolFireLand,
    supportsSoldierAmmoModes
} from "./soldierTactics.js";
import {
    DEFAULT_ACCURACY_RULES,
    computeHitChance,
    rollShotScatter,
    weaponAccurateRange
} from "./accuracy.js";
import { recordIncomingFire } from "./stances.js";
import { notifyOutOfReachHit } from "./outOfReachReaction.js";
import { getUnitCombatModifiers } from "./veterancy.js";
import { AircraftComponent } from "../air/AirUnits.js";
import { applyExplosionGroundMark, applyFireGroundMark } from "../../map/shelledAndBurntGround.js";

/**
 * Pooled projectile simulation for instant, ballistic, and homing weapons (C04).
 *
 * Pure deterministic ECS logic: no PIXI, DOM, wall-clock timers, or Math.random.
 */

export const DEFAULT_POOL_MAX_SIZE = 1024;
export const BALLISTIC_HIT_RADIUS = 18;
export const HOMING_HIT_RADIUS = 12;
export const BALLISTIC_ARC_FACTOR = 0.25;
export const MAX_BALLISTIC_PEAK_HEIGHT = 120;

const POOL_KEY = "projectile";

export function createProjectileRecord() {
    return {
        id: 0,
        type: PROJECTILES.INSTANT,
        trajectory: TRAJECTORIES.DIRECT,
        startElevation: 0,
        blockedBy: null,
        blocker: null,
        missed: false,
        whistleWarned: false,
        wireGuided: false,
        wireBroken: false,
        wireBreakReason: null,
        smokeRound: false,
        launchAttackerX: 0,
        launchAttackerY: 0,
        active: false,
        weapon: null,
        attacker: null,
        attackerId: null,
        attackerSide: null,
        target: null,
        targetId: null,
        damage: 0,
        damageScale: 1,
        damageType: "normal",
        canAttackGround: true,
        canAttackAir: false,
        x: 0,
        y: 0,
        z: 0,
        startX: 0,
        startY: 0,
        originX: 0,
        originY: 0,
        targetX: 0,
        targetY: 0,
        scatterX: 0,
        scatterY: 0,
        vx: 0,
        vy: 0,
        rotation: 0,
        speedPx: 0,
        totalDistance: 0,
        traveled: 0,
        peakHeight: 0,
        maxFlightSeconds: 0,
        elapsed: 0
    };
}

export function resetProjectileRecord(p) {
    p.id = 0;
    p.type = PROJECTILES.INSTANT;
    p.trajectory = TRAJECTORIES.DIRECT;
    p.startElevation = 0;
    p.blockedBy = null;
    p.blocker = null;
    p.missed = false;
    p.whistleWarned = false;
    p.wireGuided = false;
    p.wireBroken = false;
    p.wireBreakReason = null;
    p.smokeRound = false;
    p.launchAttackerX = 0;
    p.launchAttackerY = 0;
    p.active = false;
    p.weapon = null;
    p.attacker = null;
    p.attackerId = null;
    p.attackerSide = null;
    p.target = null;
    p.targetId = null;
    p.damage = 0;
    p.damageScale = 1;
    p.damageType = "normal";
    p.canAttackGround = true;
    p.canAttackAir = false;
    p.x = 0;
    p.y = 0;
    p.z = 0;
    p.startX = 0;
    p.startY = 0;
    p.originX = 0;
    p.originY = 0;
    p.targetX = 0;
    p.targetY = 0;
    p.scatterX = 0;
    p.scatterY = 0;
    p.vx = 0;
    p.vy = 0;
    p.rotation = 0;
    p.speedPx = 0;
    p.totalDistance = 0;
    p.traveled = 0;
    p.peakHeight = 0;
    p.maxFlightSeconds = 0;
    p.elapsed = 0;
}

function isTargetAlive(target, targetId) {
    if (!target || !target.active || target.id !== targetId) return false;
    const health = target.getComponent(HealthComponent);
    return Boolean(health && !health.isDead);
}

/**
 * Simulates in-flight ballistic and homing projectiles and resolves instant
 * hits immediately using weapon definitions from `weapons.json`.
 */
export class ProjectileSystem extends System {
    constructor(world, {
        tileSize = DEFAULT_TILE_SIZE,
        maxPoolSize = DEFAULT_POOL_MAX_SIZE,
        onImpact = null,
        onFire = null,
        onWhistle = null,
        friendlyFire = true,
        tileMap = null,
        getCraters = null,
        anomalyRules = null,
        combatRules = null,
        veterancyRules = null
    } = {}) {
        super(world);
        this.priority = 3.5;
        this.tileSize = tileSize;
        this.friendlyFire = friendlyFire;
        this.tileMap = tileMap;
        this.getCraters = typeof getCraters === "function" ? getCraters : null;
        this.anomalyRules = anomalyRules;
        this.combatRules = combatRules;
        this.veterancyRules = veterancyRules;
        this.targets = null; // TargetGrid of step `targetsTick`
        this.targetsTick = -1;
        this.wallLookup = null;
        this.obstacleLookup = null;
        this._fallbackRng = createSeededRng(1);
        this.onImpact = typeof onImpact === "function" ? onImpact : null;
        this.impactListeners = [];
        this.onFire = typeof onFire === "function" ? onFire : null; // called before the shot flies or hits
        this.onWhistle = typeof onWhistle === "function" ? onWhistle : null;
        this.activeProjectiles = [];
        this.nextProjectileId = 1;

        if (world && world.componentPools) {
            this.pool = world.componentPools.register(POOL_KEY, createProjectileRecord, {
                reset: resetProjectileRecord,
                maxSize: maxPoolSize
            });
        } else {
            this.pool = new ObjectPool(createProjectileRecord, {
                reset: resetProjectileRecord,
                maxSize: maxPoolSize
            });
        }
    }

    _nextRandom() {
        return this.world?.nextRandom ? this.world.nextRandom() : this._fallbackRng.next();
    }

    _obstacleLookup() {
        if (!this.obstacleLookup) {
            this.obstacleLookup = getWorldObstacleLookup(this.world, this.tileMap, this.tileSize);
        }
        return this.obstacleLookup;
    }

    _blockerHitTarget(obs, attackerSide) {
        if (!obs?.blocker || !isTargetAlive(obs.blocker, obs.blocker.id)) return null;
        if (obs.kind === "building") return obs.blocker;
        if (obs.kind === "wall") return areSidesEnemies(sideOf(obs.blocker), attackerSide, this.world) ? obs.blocker : null;
        return null;
    }

    _findStrayTarget(shot, { excludeFriendly = false, excludeTarget = null, excludeTargetId = null, radiusPx = 16 } = {}) {
        if (!this.world?.entities || !(radiusPx > 0)) return null;
        const grid = this._targetGrid();
        const friendlyTeamKey = excludeFriendly ? teamKeyForSide(shot.attackerSide, this.world) : null;
        let best = null;
        let bestDist = Infinity;
        for (const { entity, x, y, halfW, halfH } of grid.within(shot.x, shot.y, radiusPx)) {
            if (!entity.active) continue;
            if (entity === shot.attacker && entity.id === shot.attackerId) continue;
            if (excludeTarget && entity === excludeTarget && entity.id === excludeTargetId) continue;
            if (friendlyTeamKey !== null && teamKeyForSide(sideOf(entity), this.world) === friendlyTeamKey) continue;
            const health = entity.getComponent(HealthComponent);
            if (!health || health.isDead) continue;
            const dist = distanceToEdge(shot.x, shot.y, { x, y, halfW, halfH });
            if (dist > radiusPx) continue;
            if (hitOn(shot, entity) <= 0) continue;
            if (dist < bestDist) {
                bestDist = dist;
                best = entity;
            }
        }
        return best;
    }

    /** Active in-flight ballistic and homing projectiles. */
    getActiveProjectiles() {
        return this.activeProjectiles;
    }

    /** Utilization stats for the backing projectile object pool. */
    getPoolStats() {
        return this.pool.getStats();
    }

    /** Keep in-flight projectile positions aligned when the map grows (LM02). */
    shiftPosition(shift) {
        if (!shift) return;
        const sx = shift.x || 0;
        const sy = shift.y || 0;
        for (let i = 0; i < this.activeProjectiles.length; i++) {
            const p = this.activeProjectiles[i];
            p.x += sx;
            p.y += sy;
            p.startX += sx;
            p.startY += sy;
            p.originX += sx;
            p.originY += sy;
            p.targetX += sx;
            p.targetY += sy;
        }
    }

    /**
     * Launch an arcing ballistic shell or rocket directly at a ground coordinate
     * `(targetX, targetY)` for bombard orders and barrage salvos (`C29`).
     */
    fireAtPoint(attacker, targetX, targetY, combat = attacker?.getComponent(CombatComponent), options = {}) {
        if (!attacker || !combat || !Number.isFinite(targetX) || !Number.isFinite(targetY)) return null;
        const startTransform = attacker.getComponent(TransformComponent);
        if (!startTransform) return null;

        const weapon = combat.weapon || null;
        const sx = options.originX ?? startTransform.x;
        const sy = options.originY ?? startTransform.y;
        const trajectory = weaponTrajectory(weapon, attacker.getComponent(UnitComponent)?.unitType ?? null);
        const speedTiles = weapon?.projectile?.speed ?? 9;
        const speedPx = Math.max(1, speedTiles * this.tileSize);
        const dx = targetX - sx;
        const dy = targetY - sy;
        const dist = Math.hypot(dx, dy);
        const startElevation = hasElevationData(this.tileMap)
            ? tileElevationOf(this.tileMap, Math.floor(sx / this.tileSize), Math.floor(sy / this.tileSize))
            : 0;
        const { damagePermille } = getUnitCombatModifiers(attacker, this.veterancyRules);
        const isSmokeRound = attacker.getComponent(BuildingComponent)?.shellMode === "smoke"
            || (supportsSoldierAmmoModes(attacker) && attacker.getComponent?.(UnitComponent)?.ammoMode === "smoke");
        const damageScale = (options.damageScale ?? 1) * (damagePermille / 1000) * (isSmokeRound ? 0.15 : 1);

        this.onFire?.({ type: PROJECTILES.BALLISTIC, weapon, trajectory, attacker, target: null, x: sx, y: sy, targetX, targetY });
        const p = this.pool.acquire();
        p.id = this.nextProjectileId++;
        p.type = PROJECTILES.BALLISTIC;
        p.trajectory = trajectory;
        p.startElevation = startElevation;
        p.blockedBy = null;
        p.blocker = null;
        p.missed = false;
        p.smokeRound = isSmokeRound;
        p.active = true;
        p.weapon = weapon;
        p.attacker = attacker;
        p.attackerId = attacker.id;
        p.attackerSide = sideOf(attacker);
        p.target = null;
        p.targetId = null;
        p.damage = combat.damage;
        p.damageScale = damageScale;
        p.damageType = combat.damageType;
        p.canAttackGround = weapon ? canTarget(weapon, LAYERS.GROUND) : combat.canAttackGround;
        p.canAttackAir = weapon ? canTarget(weapon, LAYERS.AIR) : combat.canAttackAir;
        p.x = sx;
        p.y = sy;
        p.z = 0;
        p.startX = sx;
        p.startY = sy;
        p.originX = sx;
        p.originY = sy;
        p.targetX = targetX;
        p.targetY = targetY;
        p.scatterX = 0;
        p.scatterY = 0;
        p.speedPx = speedPx;
        p.totalDistance = dist;
        p.traveled = 0;
        p.elapsed = 0;
        p.peakHeight = trajectory === TRAJECTORIES.BALLISTIC
            ? (weapon?.peakHeightPx > 0
                ? Math.min(weapon.peakHeightPx, Math.max(72, dist * BALLISTIC_ARC_FACTOR))
                : Math.min(MAX_BALLISTIC_PEAK_HEIGHT, Math.max(36, dist * BALLISTIC_ARC_FACTOR)))
            : 0;
        p.maxFlightSeconds = Math.max(2, (dist / speedPx) * 4 + 2);
        if (dist > 0) {
            const nx = dx / dist;
            const ny = dy / dist;
            p.rotation = Math.atan2(ny, nx);
            p.vx = nx * speedPx;
            p.vy = ny * speedPx;
            this.activeProjectiles.push(p);
            return p;
        }
        p.x = targetX;
        p.y = targetY;
        this._checkWhistleWarning(p);
        const impact = this._resolveImpact(p, null);
        this._release(p);
        return { type: PROJECTILES.BALLISTIC, trajectory, hit: true, missed: false, impact };
    }

    /**
     * Launch a weapon attack from `attacker` toward `target`.
     * Instant weapons deal damage immediately; ballistic and homing weapons
     * acquire a pooled projectile that travels and detonates on arrival.
     */
    fire(attacker, target, combat = attacker?.getComponent(CombatComponent), options = {}) {
        if (!attacker || !target || !combat) return null;
        const startTransform = attacker.getComponent(TransformComponent);
        const targetTransform = target.getComponent(TransformComponent);
        if (!startTransform || !targetTransform) return null;

        const weapon = combat.weapon || null;
        const wireGuided = isWireGuidedWeapon(weapon, attacker);
        if (wireGuided) {
            if (!canReach(combat, target)) return null;
            if (hasActiveWireMissile(this, attacker.id)) return null;
        }
        const type = weapon?.projectile?.type ?? PROJECTILES.INSTANT;
        const unitType = attacker.getComponent(UnitComponent)?.unitType ?? null;
        const trajectory = weaponTrajectory(weapon, unitType);
        const sx = options.originX ?? startTransform.x;
        const sy = options.originY ?? startTransform.y;
        const attackerUnit = attacker.getComponent(UnitComponent);
        if (attackerUnit) {
            attackerUnit.lastCombatMs = this.world?.simTimeMs ?? 0;
        }
        const { damagePermille } = getUnitCombatModifiers(attacker, this.veterancyRules);
        const damageScale = (options.damageScale ?? 1) * (damagePermille / 1000);
        const tx = targetTransform.x;
        const ty = targetTransform.y;
        const startElevation = hasElevationData(this.tileMap)
            ? tileElevationOf(this.tileMap, Math.floor(sx / this.tileSize), Math.floor(sy / this.tileSize))
            : 0;

        const projectileId = this.nextProjectileId++;
        const moveScatter = computeMovementDispersion({
            attacker,
            target,
            targetX: tx,
            targetY: ty,
            combat,
            tileMap: this.tileMap,
            tileSize: this.tileSize,
            shotSeq: projectileId,
            speedThresholdPx: this.combatRules?.movingSpeedThresholdPx ?? 2
        });
        const distancePx = distanceToEdge(sx, sy, { x: tx, y: ty, ...halfSize(target) });
        const hitChance = Math.min(1, computeHitChance({
            attacker,
            target,
            combat,
            weapon,
            distancePx,
            tileSize: this.tileSize,
            combatRules: this.combatRules
        }) + rangefinderAccuracyBonus(attacker, target, {
            world: this.world,
            tileMap: this.tileMap,
            tileSize: this.tileSize
        }));
        const radioSpot = getRadioSpotterTightening(attacker, target, {
            world: this.world,
            tileMap: this.tileMap,
            tileSize: this.tileSize
        });
        const rfDispersion = rangefinderDispersionMultiplier(attacker, target, {
            world: this.world,
            tileMap: this.tileMap,
            tileSize: this.tileSize
        });
        const isSmokeRound = supportsSoldierAmmoModes(attacker)
            && attacker.getComponent?.(UnitComponent)?.ammoMode === "smoke";
        const effectiveDamageScale = isSmokeRound ? damageScale * 0.15 : damageScale;
        const accTiles = weaponAccurateRange(weapon, combat, this.tileSize);
        const missScatter = rollShotScatter({
            hitChance,
            rng: () => this._nextRandom(),
            target,
            projectileType: type,
            distancePx,
            accurateRangeTiles: accTiles,
            tileSize: this.tileSize,
            scatterScale: radioSpot.dispersionMultiplier * rfDispersion
        });
        const treeBlockChance = this.combatRules?.treeBlockChance ?? DEFAULT_ACCURACY_RULES.treeBlockChance;
        const strayRadiusPx = this.combatRules?.strayBulletHitRadiusPx ?? DEFAULT_ACCURACY_RULES.strayBulletHitRadiusPx;

        if (type === PROJECTILES.INSTANT) {
            const scatterX = missScatter.missed ? missScatter.dx : moveScatter.dx;
            const scatterY = missScatter.missed ? missScatter.dy : moveScatter.dy;
            const aimX = tx + scatterX;
            const aimY = ty + scatterY;
            const obs = trajectory === TRAJECTORIES.DIRECT
                ? traceDirectFireObstacle({
                    startX: sx,
                    startY: sy,
                    endX: aimX,
                    endY: aimY,
                    startElevation,
                    attacker,
                    target,
                    tileMap: this.tileMap,
                    world: this.world,
                    obstacleLookup: this._obstacleLookup(),
                    checkWoods: true,
                    rng: () => this._nextRandom(),
                    treeBlockChance,
                    originX: sx,
                    originY: sy,
                    tileSize: this.tileSize
                })
                : null;
            if (obs) {
                this.onFire?.({ type, weapon, trajectory, attacker, target, x: sx, y: sy, targetX: obs.x, targetY: obs.y });
                const attackerSide = sideOf(attacker);
                const snapshot = {
                    id: projectileId,
                    type: PROJECTILES.INSTANT,
                    trajectory,
                    blockedBy: obs.kind,
                    blocker: obs.blocker ?? null,
                    missed: missScatter.missed,
                    smokeRound: isSmokeRound,
                    weapon,
                    attacker,
                    attackerId: attacker.id,
                    attackerSide,
                    damage: combat.damage,
                    damageScale: effectiveDamageScale,
                    damageType: combat.damageType,
                    canAttackGround: weapon ? canTarget(weapon, LAYERS.GROUND) : combat.canAttackGround,
                    canAttackAir: weapon ? canTarget(weapon, LAYERS.AIR) : combat.canAttackAir,
                    startX: sx,
                    startY: sy,
                    x: obs.x,
                    y: obs.y
                };
                const blockerHit = this._blockerHitTarget(obs, attackerSide);
                const impact = this._resolveImpact(snapshot, blockerHit);
                return {
                    type: PROJECTILES.INSTANT,
                    trajectory,
                    hit: blockerHit !== null,
                    blocked: true,
                    blockedBy: obs.kind,
                    missed: missScatter.missed,
                    hitChance,
                    impact
                };
            }

            this.onFire?.({ type, weapon, trajectory, attacker, target, x: sx, y: sy, targetX: aimX, targetY: aimY });
            const snapshot = {
                id: projectileId,
                type: PROJECTILES.INSTANT,
                trajectory,
                blockedBy: null,
                blocker: null,
                missed: missScatter.missed,
                smokeRound: isSmokeRound,
                weapon,
                attacker,
                attackerId: attacker.id,
                attackerSide: sideOf(attacker),
                damage: combat.damage,
                damageScale: effectiveDamageScale,
                damageType: combat.damageType,
                canAttackGround: weapon ? canTarget(weapon, LAYERS.GROUND) : combat.canAttackGround,
                canAttackAir: weapon ? canTarget(weapon, LAYERS.AIR) : combat.canAttackAir,
                startX: sx,
                startY: sy,
                x: aimX,
                y: aimY
            };
            let hitEntity = null;
            if (!missScatter.missed) {
                hitEntity = isTargetAlive(target, target.id) ? target : null;
                if (hitEntity && moveScatter.dispersed) {
                    const edgeDist = distanceToEdge(aimX, aimY, {
                        x: tx,
                        y: ty,
                        ...halfSize(target)
                    });
                    if (edgeDist > BALLISTIC_HIT_RADIUS) hitEntity = null;
                }
            }
            if (missScatter.missed || (moveScatter.dispersed && hitEntity === null)) {
                hitEntity = this._findStrayTarget(snapshot, {
                    excludeFriendly: true,
                    excludeTarget: missScatter.missed ? target : null,
                    excludeTargetId: missScatter.missed ? target.id : null,
                    radiusPx: strayRadiusPx
                });
            }
            const impact = this._resolveImpact(snapshot, hitEntity);
            return { type: PROJECTILES.INSTANT, trajectory, hit: hitEntity !== null, missed: missScatter.missed, hitChance, impact };
        }

        this.onFire?.({ type, weapon, trajectory, attacker, target, x: sx, y: sy, targetX: tx, targetY: ty });
        const craters = this.getCraters ? this.getCraters() : (this.tileMap?.bolideCraters || []);
        const scatter = wireGuided
            ? { dx: 0, dy: 0 }
            : computeGuidanceScatter({
                attacker,
                targetX: tx,
                targetY: ty,
                weapon,
                projectileType: type,
                craters,
                tileSize: this.tileSize,
                shotSeq: projectileId,
                rules: this.anomalyRules
            });
        const scatterX = wireGuided ? 0 : (scatter.dx + (missScatter.missed ? missScatter.dx : moveScatter.dx));
        const scatterY = wireGuided ? 0 : (scatter.dy + (missScatter.missed ? missScatter.dy : moveScatter.dy));
        const aimX = tx + scatterX;
        const aimY = ty + scatterY;

        const speedTiles = effectiveProjectileSpeedTiles(attacker, target, weapon, {
            world: this.world,
            tileMap: this.tileMap,
            tileSize: this.tileSize,
            speedThresholdPx: this.combatRules?.movingSpeedThresholdPx ?? 2
        });
        const speedPx = Math.max(1, speedTiles * this.tileSize);
        const dx = aimX - sx;
        const dy = aimY - sy;
        const dist = Math.hypot(dx, dy);

        const p = this.pool.acquire();
        p.id = projectileId;
        p.type = type;
        p.trajectory = trajectory;
        p.startElevation = startElevation;
        p.blockedBy = null;
        p.blocker = null;
        p.missed = wireGuided ? false : missScatter.missed;
        p.wireGuided = wireGuided;
        p.wireBroken = false;
        p.wireBreakReason = null;
        p.smokeRound = isSmokeRound;
        p.launchAttackerX = startTransform.x;
        p.launchAttackerY = startTransform.y;
        p.active = true;
        p.weapon = weapon;
        p.attacker = attacker;
        p.attackerId = attacker.id;
        p.attackerSide = sideOf(attacker);
        p.target = target;
        p.targetId = target.id;
        p.damage = combat.damage;
        p.damageScale = effectiveDamageScale;
        p.damageType = combat.damageType;
        p.canAttackGround = weapon ? canTarget(weapon, LAYERS.GROUND) : combat.canAttackGround;
        p.canAttackAir = weapon ? canTarget(weapon, LAYERS.AIR) : combat.canAttackAir;
        p.x = sx;
        p.y = sy;
        p.z = 0;
        p.startX = sx;
        p.startY = sy;
        p.originX = sx;
        p.originY = sy;
        p.targetX = aimX;
        p.targetY = aimY;
        p.scatterX = scatterX;
        p.scatterY = scatterY;
        p.speedPx = speedPx;
        p.totalDistance = dist;
        p.traveled = 0;
        p.elapsed = 0;
        p.peakHeight = trajectory === TRAJECTORIES.BALLISTIC
            ? (weapon?.peakHeightPx > 0
                ? Math.min(weapon.peakHeightPx, Math.max(72, dist * BALLISTIC_ARC_FACTOR))
                : Math.min(MAX_BALLISTIC_PEAK_HEIGHT, Math.max(36, dist * BALLISTIC_ARC_FACTOR)))
            : 0;
        p.maxFlightSeconds = Math.max(2, (dist / speedPx) * 4 + 2);

        if (dist > 0) {
            const nx = dx / dist;
            const ny = dy / dist;
            p.rotation = Math.atan2(ny, nx);
            p.vx = nx * speedPx;
            p.vy = ny * speedPx;
            this.activeProjectiles.push(p);
            return p;
        }

        // Zero-distance launch: detonate immediately and recycle cleanly.
        p.x = aimX;
        p.y = aimY;
        this._checkWhistleWarning(p);
        const hitEntity = !p.missed && isTargetAlive(target, target.id) ? target : null;
        const impact = this._resolveImpact(p, hitEntity);
        this._release(p);
        return { type, trajectory, hit: hitEntity !== null, missed: p.missed, hitChance, impact };
    }

    /** Advance every active projectile deterministically in firing order. */
    update(deltaTime = 0) {
        if (this.destroyed) return;
        this.wallLookup = null;
        this.obstacleLookup = null;
        this._advance(deltaTime);
        this.targets = null; // things move before the next shot
    }

    _advance(deltaTime) {
        let writeIdx = 0;
        const count = this.activeProjectiles.length;
        const treeBlockChance = this.combatRules?.treeBlockChance ?? DEFAULT_ACCURACY_RULES.treeBlockChance;
        const strayRadiusPx = this.combatRules?.strayBulletHitRadiusPx ?? DEFAULT_ACCURACY_RULES.strayBulletHitRadiusPx;

        for (let i = 0; i < count; i++) {
            const p = this.activeProjectiles[i];
            if (!p.active) {
                this._release(p);
                continue;
            }

            p.elapsed += deltaTime;
            const step = p.speedPx * deltaTime;
            let impacted = false;
            let hitEntity = null;
            const checkDirectObstacle = p.trajectory === TRAJECTORIES.DIRECT
                && !isAirEntity(p.attacker)
                && !isAirEntity(p.target);

            if (p.type === PROJECTILES.HOMING) {
                if (p.wireGuided) {
                    const speedThresholdPx = this.combatRules?.movingSpeedThresholdPx ?? 2;
                    const link = checkWireGuidanceLink(p, {
                        world: this.world,
                        tileMap: this.tileMap,
                        tileSize: this.tileSize,
                        obstacleLookup: this._obstacleLookup(),
                        speedThresholdPx
                    });
                    if (!link.intact) {
                        p.wireBroken = true;
                        p.wireBreakReason = link.reason;
                        p.missed = true;
                        p.z = 0;
                        hitEntity = null;
                        impacted = true;
                    }
                }
                const targetAlive = !impacted && isTargetAlive(p.target, p.targetId);
                let edgeDist = Infinity;

                if (!impacted && targetAlive) {
                    const tr = p.target.getComponent(TransformComponent);
                    if (tr) {
                        p.targetX = tr.x + p.scatterX;
                        p.targetY = tr.y + p.scatterY;
                        edgeDist = distanceToEdge(p.x, p.y, {
                            x: p.targetX,
                            y: p.targetY,
                            ...halfSize(p.target)
                        });
                    }
                }

                const dx = p.targetX - p.x;
                const dy = p.targetY - p.y;
                const dist = Math.hypot(dx, dy);

                if (impacted) {
                    // Wire broke mid-flight: missile falls short at its current position.
                } else if (
                    (!p.missed && targetAlive && edgeDist <= step + HOMING_HIT_RADIUS) ||
                    dist <= step ||
                    p.elapsed >= p.maxFlightSeconds
                ) {
                    const obs = checkDirectObstacle
                        ? traceDirectFireObstacle({
                            startX: p.x,
                            startY: p.y,
                            endX: p.targetX,
                            endY: p.targetY,
                            startElevation: p.startElevation,
                            attacker: p.attacker,
                            target: p.target,
                            tileMap: this.tileMap,
                            world: this.world,
                            obstacleLookup: this._obstacleLookup(),
                            checkWoods: true,
                            rng: () => this._nextRandom(),
                            treeBlockChance,
                            originX: p.originX,
                            originY: p.originY,
                            tileSize: this.tileSize
                        })
                        : null;
                    if (obs) {
                        p.x = obs.x;
                        p.y = obs.y;
                        p.z = 0;
                        p.blockedBy = obs.kind;
                        p.blocker = obs.blocker ?? null;
                        hitEntity = this._blockerHitTarget(obs, p.attackerSide);
                        impacted = true;
                    } else {
                        p.x = p.targetX;
                        p.y = p.targetY;
                        p.z = 0;
                        hitEntity = p.missed
                            ? this._findStrayTarget(p, {
                                excludeFriendly: false,
                                excludeTarget: p.target,
                                excludeTargetId: p.targetId,
                                radiusPx: strayRadiusPx
                            })
                            : (targetAlive ? p.target : null);
                        impacted = true;
                    }
                } else if (dist > 0) {
                    const nx = dx / dist;
                    const ny = dy / dist;
                    const nextX = p.x + nx * step;
                    const nextY = p.y + ny * step;
                    const obs = checkDirectObstacle
                        ? traceDirectFireObstacle({
                            startX: p.x,
                            startY: p.y,
                            endX: nextX,
                            endY: nextY,
                            startElevation: p.startElevation,
                            attacker: p.attacker,
                            target: p.target,
                            tileMap: this.tileMap,
                            world: this.world,
                            obstacleLookup: this._obstacleLookup(),
                            checkWoods: true,
                            rng: () => this._nextRandom(),
                            treeBlockChance,
                            originX: p.originX,
                            originY: p.originY,
                            tileSize: this.tileSize
                        })
                        : null;
                    if (obs) {
                        p.x = obs.x;
                        p.y = obs.y;
                        p.z = 0;
                        p.blockedBy = obs.kind;
                        p.blocker = obs.blocker ?? null;
                        hitEntity = this._blockerHitTarget(obs, p.attackerSide);
                        impacted = true;
                    } else {
                        p.x = nextX;
                        p.y = nextY;
                        p.vx = nx * p.speedPx;
                        p.vy = ny * p.speedPx;
                        p.rotation = Math.atan2(ny, nx);
                        p.traveled += step;
                    }
                }
            } else {
                // Ballistic projectile: direct flat shells check cliffs/walls/buildings/woods; indirect arcing shells clear them.
                const dx = p.targetX - p.x;
                const dy = p.targetY - p.y;
                const dist = Math.hypot(dx, dy);

                if (dist <= step || p.elapsed >= p.maxFlightSeconds) {
                    const obs = checkDirectObstacle
                        ? traceDirectFireObstacle({
                            startX: p.x,
                            startY: p.y,
                            endX: p.targetX,
                            endY: p.targetY,
                            startElevation: p.startElevation,
                            attacker: p.attacker,
                            target: p.target,
                            tileMap: this.tileMap,
                            world: this.world,
                            obstacleLookup: this._obstacleLookup(),
                            checkWoods: true,
                            rng: () => this._nextRandom(),
                            treeBlockChance,
                            originX: p.originX,
                            originY: p.originY,
                            tileSize: this.tileSize
                        })
                        : null;
                    if (obs) {
                        p.x = obs.x;
                        p.y = obs.y;
                        p.z = 0;
                        p.blockedBy = obs.kind;
                        p.blocker = obs.blocker ?? null;
                        hitEntity = this._blockerHitTarget(obs, p.attackerSide);
                        impacted = true;
                    } else {
                        p.x = p.targetX;
                        p.y = p.targetY;
                        p.z = 0;
                        p.traveled = p.totalDistance;
                        impacted = true;

                        if (isTargetAlive(p.target, p.targetId)) {
                            const tr = p.target.getComponent(TransformComponent);
                            if (tr) {
                                const edgeDist = distanceToEdge(p.targetX, p.targetY, {
                                    x: tr.x,
                                    y: tr.y,
                                    ...halfSize(p.target)
                                });
                                if (edgeDist <= BALLISTIC_HIT_RADIUS) {
                                    hitEntity = p.target;
                                }
                            }
                        }
                    }
                } else if (dist > 0) {
                    const nx = dx / dist;
                    const ny = dy / dist;
                    const nextX = p.x + nx * step;
                    const nextY = p.y + ny * step;
                    const obs = checkDirectObstacle
                        ? traceDirectFireObstacle({
                            startX: p.x,
                            startY: p.y,
                            endX: nextX,
                            endY: nextY,
                            startElevation: p.startElevation,
                            attacker: p.attacker,
                            target: p.target,
                            tileMap: this.tileMap,
                            world: this.world,
                            obstacleLookup: this._obstacleLookup(),
                            checkWoods: true,
                            rng: () => this._nextRandom(),
                            treeBlockChance,
                            originX: p.originX,
                            originY: p.originY,
                            tileSize: this.tileSize
                        })
                        : null;
                    if (obs) {
                        p.x = obs.x;
                        p.y = obs.y;
                        p.z = 0;
                        p.blockedBy = obs.kind;
                        p.blocker = obs.blocker ?? null;
                        hitEntity = this._blockerHitTarget(obs, p.attackerSide);
                        impacted = true;
                    } else {
                        p.x = nextX;
                        p.y = nextY;
                        p.vx = nx * p.speedPx;
                        p.vy = ny * p.speedPx;
                        p.rotation = Math.atan2(ny, nx);
                        p.traveled += step;
                        const progress = p.totalDistance > 0
                            ? Math.min(1, p.traveled / p.totalDistance)
                            : 1;
                        p.z = 4 * progress * (1 - progress) * p.peakHeight;
                    }
                }
            }

            if (impacted) {
                this._checkWhistleWarning(p);
                this._resolveImpact(p, hitEntity);
                this._release(p);
            } else {
                this._checkWhistleWarning(p);
                this.activeProjectiles[writeIdx++] = p;
            }
        }

        this.activeProjectiles.length = writeIdx;
    }

    _checkWhistleWarning(p) {
        if (!p?.weapon?.stratosphericWhistle || p.whistleWarned) return;
        const remainingSeconds = p.speedPx > 0 ? Math.max(0, p.totalDistance - p.traveled) / p.speedPx : 0;
        const leadSeconds = Number.isFinite(p.weapon.whistleLeadSeconds) ? p.weapon.whistleLeadSeconds : 1.35;
        if (remainingSeconds <= leadSeconds) {
            p.whistleWarned = true;
            const ev = {
                projectileId: p.id,
                weapon: p.weapon,
                attacker: p.attacker,
                attackerId: p.attackerId,
                attackerSide: p.attackerSide,
                target: p.target,
                targetId: p.targetId,
                x: p.targetX,
                y: p.targetY,
                remainingSeconds
            };
            this.onWhistle?.(ev);
            this.world?.onShellWhistle?.(ev);
        }
    }

    /**
     * Damage what a shot hits: everything around it for a weapon with area
     * damage (or a missed ballistic shell), else only the target. Blocked
     * direct shots never splash across the obstacle. `hits` lists all of them.
     */
    _resolveImpact(shot, hitEntity) {
        const damageScale = shot.damageScale ?? 1;
        let found;
        let flankZone = "front";
        let flankMultiplier = 1;
        const bypassWall = shot.blockedBy === "wall" && isFlameStreamWeapon(shot.weapon);
        if (shot.weapon?.splash && (!shot.blockedBy || bypassWall)) {
            found = splashHits(shot, this._targetGrid(), { tileSize: this.tileSize, friendlyFire: this.friendlyFire, directTarget: hitEntity });
            if (damageScale !== 1) {
                found = found.map(({ target, damage }) => ({ target, damage: damage > 0 ? Math.max(1, Math.round(damage * damageScale)) : 0 }));
            }
        } else if (hitEntity) {
            const flank = directionalArmourMultiplier(shot, hitEntity, this.combatRules);
            flankZone = flank.zone;
            flankMultiplier = flank.multiplier;
            const rawDamage = hitOn(shot, hitEntity, damageScale * flankMultiplier, shot.attacker);
            found = [{ target: hitEntity, damage: adjustSquashHeadSplashDamage(shot, hitEntity, rawDamage, hitEntity) }];
        } else if (shot.missed && !shot.blockedBy && shot.type === PROJECTILES.BALLISTIC) {
            const blastTiles = this.combatRules?.missedShellBlastRadiusTiles ?? DEFAULT_ACCURACY_RULES.missedShellBlastRadiusTiles;
            const syntheticShot = {
                ...shot,
                weapon: { ...(shot.weapon || {}), splash: { radius: blastTiles, edgeDamage: 0.35 } }
            };
            found = splashHits(syntheticShot, this._targetGrid(), { tileSize: this.tileSize, friendlyFire: this.friendlyFire });
            if (damageScale !== 1) {
                found = found.map(({ target, damage }) => ({ target, damage: damage > 0 ? Math.max(1, Math.round(damage * damageScale)) : 0 }));
            }
        } else {
            found = [];
        }
        if (hitEntity?.active && closeHatches(hitEntity, shot.weapon, this.world?.simTimeMs ?? 0)) {
            recordIncomingFire(hitEntity, shot.attackerId, shot.attackerSide, this.world?.simTimeMs ?? 0);
        }
        const hits = [];
        for (const { target, damage: full } of found) {
            if (!target.active || full <= 0) continue;
            const covered = shieldedShare(this.world, shot, target, this.tileSize); // behind a vehicle of its team (U53)
            const damage = covered === 1 ? full : Math.max(1, Math.round(full * covered));
            const health = target.getComponent(HealthComponent);
            const targetBuilding = target.getComponent?.(BuildingComponent);
            const crewHit = resolveOpenCrewHit(shot, target, damage);
            if (crewHit.crewDamage > 0 && targetBuilding) {
                targetBuilding.crewHealth = Math.max(0, (targetBuilding.crewHealth || 0) - crewHit.crewDamage);
                if (targetBuilding.crewHealth <= 0 && !targetBuilding.crewEmpty) {
                    targetBuilding.crewEmpty = true;
                    targetBuilding.salvoRemaining = 0;
                    targetBuilding.bombardSpot = null;
                }
            }
            const applied = health.takeDamage(crewHit.pitDamage, shot.damageType) ?? 0;
            if (applied > 0) {
                if (isChemicalSprayerWeapon(shot.weapon)) {
                    health.chemSprayCoatedUntilMs = (this.world?.simTimeMs ?? 0) + 6000;
                }
                this.world?.buildingFireSystem?.handleWeaponHit?.(target, shot);
                if (targetBuilding?.buildingType === "container-quay") {
                    this.world?.containerQuaySystem?.handleQuayHit?.(this.world, target, applied, { rules: this.rules, tileSize: this.tileSize });
                }
                recordIncomingFire(target, shot.attackerId, shot.attackerSide, this.world?.simTimeMs ?? 0);
                notifyOutOfReachHit({
                    world: this.world,
                    tileMap: this.tileMap,
                    target,
                    attacker: shot.attacker,
                    attackerId: shot.attackerId,
                    attackerSide: shot.attackerSide,
                    hitX: shot.x,
                    hitY: shot.y,
                    shotVx: Number.isFinite(shot.vx) ? shot.vx : (shot.x - (shot.startX ?? shot.x)),
                    shotVy: Number.isFinite(shot.vy) ? shot.vy : (shot.y - (shot.startY ?? shot.y)),
                    simTimeMs: this.world?.simTimeMs ?? 0
                });
            }
            const targetSide = sideOf(target);
            if (
                applied > 0
                && shot.attackerSide
                && targetSide
                && shot.attackerSide !== targetSide
                && shot.attackerSide !== NEUTRAL_FACTION
                && this.world?.match?.lastAttackerBySide
            ) {
                this.world.match.lastAttackerBySide[targetSide] = shot.attackerSide;
            }
            if (applied > 0 && shot.attackerSide && shot.attackerSide !== NEUTRAL_FACTION) {
                const targetBuilding = target.getComponent?.(BuildingComponent);
                if (targetBuilding?.townId && this.world?.match) {
                    recordTownAttack(this.world.match, targetBuilding.townId, shot.attackerSide, applied);
                }
            }
            this.world?.emotionSystem?.recordDamage({
                attackerId: shot.attackerId,
                attackerSide: shot.attackerSide,
                target,
                damage: applied,
                maxHealth: health.maxHealth,
                killed: health.isDead
            });
            this.world?.veterancySystem?.recordDamage({
                attackerId: shot.attackerId,
                attackerSide: shot.attackerSide,
                target,
                damage: applied,
                maxHealth: health.maxHealth,
                killed: health.isDead
            });
            if (health.isDead) {
                health.killedBy = shot.attackerSide;
                target.active = false; // the World removes it at the end of this step
                detonateVolatile(this.world, target, this.tileSize);
            } else {
                checkVolatileCookOff(this.world, target, this.tileSize);
            }
            hits.push({ target, damage: applied, killed: health.isDead });
        }
        const direct = hits.find(({ target }) => target === hitEntity);
        const nowMs = this.world?.simTimeMs ?? 0;
        const attackerAbilities = getSoldierAbilities(shot.attacker);
        if (shot.smokeRound) {
            const isMortar = Boolean(shot.attacker?.getComponent?.(BuildingComponent)); // thick smoke, as from a Smoke Truck (AB04)
            addTacticalSmokePatch(this.world, shot.x, shot.y, {
                ...(isMortar ? { thick: true, durationMs: 10000 } : {}),
                tileSize: this.tileSize,
                nowMs
            });
        }
        if (shot.weapon?.id === "petrol-bomb" || attackerAbilities?.ignitesStructures === true) {
            for (let i = 0; i < hits.length; i++) {
                const target = hits[i]?.target;
                if (!target || !target.active || !target.hasComponent?.(BuildingComponent)) continue;
                let fire = target.getComponent?.(BuildingFireComponent);
                if (!fire) {
                    const flam = flammabilityOf(target);
                    fire = new BuildingFireComponent({
                        flammability: flam === FLAMMABILITY.NONE ? FLAMMABILITY.LOW : flam
                    });
                    target.addComponent?.(fire);
                    this.world?.refreshEntity?.(target);
                } else if (fire.flammability === FLAMMABILITY.NONE || fire.flammability == null) {
                    fire.flammability = FLAMMABILITY.LOW;
                }
                igniteEntity(target, { nowMs, initialIntensity: 0.55, cause: "petrol-bomb" });
            }
            if (isPetrolFireLand(this.tileMap, shot.x, shot.y, this.tileSize)) {
                startOilFire(this.world, { x: shot.x, y: shot.y }, { seconds: 6, radius: 1.2, damagePerSecond: 18, edgeDamage: 0.35 });
                igniteFromGroundFire(this.world, shot.x, shot.y, 1.2, { tileMap: this.tileMap, tileSize: this.tileSize, nowMs, cause: "petrol-bomb" });
            }
        }
        if (shot.weapon?.id === "shock-smg" || attackerAbilities?.flashSmokeCanister === true) {
            applyFlashSmokeCanister({
                world: this.world,
                attacker: shot.attacker,
                attackerSide: shot.attackerSide,
                x: shot.x,
                y: shot.y,
                tileSize: this.tileSize,
                nowMs
            });
        }

        const map = this.tileMap ?? this.world?.tileMap ?? null;
        if (map?.ground && shot.canAttackGround && !(hitEntity && (isAirEntity(hitEntity) || Boolean(hitEntity.getComponent?.(AircraftComponent))))) {
            const isNapalm = Boolean(shot.weapon?.napalm);
            const isFire = shot.damageType === "fire" || shot.weapon?.warhead === "fire" || isNapalm;
            if (isFire) {
                applyFireGroundMark(map, shot.x, shot.y, {
                    radiusTiles: isNapalm
                        ? Math.max(2.2, shot.weapon?.splash?.radius ?? 2.4)
                        : Math.max(0.95, shot.weapon?.splash?.radius ?? 1.0),
                    intensity: isNapalm ? 205 : ((shot.damage ?? 0) >= 28 ? 145 : 115),
                    tileSize: this.tileSize,
                    world: this.world
                });
            }
            applyExplosionGroundMark(map, shot.x, shot.y, {
                weapon: shot.weapon,
                damage: (shot.damage ?? shot.weapon?.damage ?? 0) * damageScale,
                isSuperweapon: Boolean(shot.weapon?.superweapon),
                tileSize: this.tileSize,
                world: this.world
            });
        }

        const impact = {
            projectileId: shot.id ?? null,
            type: shot.type,
            trajectory: shot.trajectory ?? TRAJECTORIES.DIRECT,
            blocked: Boolean(shot.blockedBy),
            blockedBy: shot.blockedBy ?? null,
            blocker: shot.blocker ?? null,
            wireGuided: Boolean(shot.wireGuided),
            wireBroken: Boolean(shot.wireBroken),
            wireBreakReason: shot.wireBreakReason ?? null,
            smokeRound: Boolean(shot.smokeRound),
            x: shot.x,
            y: shot.y,
            attacker: shot.attacker,
            attackerId: shot.attackerId,
            attackerSide: shot.attackerSide,
            target: hitEntity,
            weapon: shot.weapon,
            damage: direct?.damage ?? 0,
            killed: direct?.killed ?? false,
            flankZone,
            flankMultiplier,
            hits
        };

        if (this.onImpact) {
            this.onImpact(impact);
        }
        if (this.impactListeners.length > 0) {
            for (const listener of [...this.impactListeners]) {
                listener(impact);
            }
        }

        return impact;
    }

    /** Register a non-destructive listener called after every resolved impact. */
    addImpactListener(listener) {
        if (typeof listener !== "function") return;
        if (!this.impactListeners.includes(listener)) {
            this.impactListeners.push(listener);
        }
    }

    /** Remove a previously registered impact listener. */
    removeImpactListener(listener) {
        const idx = this.impactListeners.indexOf(listener);
        if (idx !== -1) this.impactListeners.splice(idx, 1);
    }

    /** What an explosion can hit. Built at most once a step: nothing moves while shots are fired and land. */
    _targetGrid() {
        if (!this.targets || this.targetsTick !== this.world.tick) {
            this.targets = new TargetGrid(this.world.entities);
            this.targetsTick = this.world.tick;
        }
        return this.targets;
    }

    _release(p) {
        resetProjectileRecord(p);
        this.pool.release(p);
    }

    /** Recycle all active projectiles back into the pool. */
    clear() {
        for (let i = 0; i < this.activeProjectiles.length; i++) {
            this._release(this.activeProjectiles[i]);
        }
        this.activeProjectiles.length = 0;
    }

    destroy() {
        this.clear();
        this.targets = null;
        this.destroyed = true;
    }
}
