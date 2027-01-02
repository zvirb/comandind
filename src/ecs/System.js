import { log } from "../utils/logger.js";
import { hasTurn, roundOfTurns } from "./takingTurns.js";
import * as PIXI from "pixi.js";
import { toFixed, fromFixed, fpMul } from "../core/fixedPoint.js";
import { 
    TransformComponent, 
    VelocityComponent, 
    SpriteComponent, 
    HealthComponent,
    MovementComponent,
    CombatComponent,
    CommandComponent,
    AIComponent,
    BuildingComponent,
    UnitComponent
} from "./Component.js";
import { AtlasSprite } from "../rendering/AtlasSprite.js";
import { groundLiftAt } from "../map/groundLift.js";
import { setGroundLift } from "./air/flightHeight.js";
import { areHatchesClosed, CLOSED_HATCHES, closeHatches } from "./combat/closedHatches.js";
import { THREAT, areEnemies, canAffect, distanceToEdge, elevationRangeBonus, halfSize, hasDirectLineOfFire, hitOn, isInHangar, isInRange, sideOf, targetCost, teamKeyForSide, threatOf } from "./combat/targeting.js";
import {
    buildWallLookup,
    getWorldObstacleLookup,
    packTileKey,
    traceDirectFireObstacle
} from "./combat/lineOfFire.js";
import { TargetGrid } from "./combat/TargetGrid.js";
import { AnimalComponent } from "./ResourceComponents.js";
import { FuelComponent, REFUEL_COMMAND, hasPower } from "./supply/fuel.js";
import { checkVolatileCookOff, checkVolatileMisfire, detonateVolatile } from "./combat/volatility.js";
import { getUnitCombatModifiers } from "./combat/veterancy.js";
import { canArtillerySpotTarget } from "./combat/artillerySpotting.js";
import {
    canStratosphericEngageTarget,
    canStratosphericSpotPoint,
    effectiveStratosphericMaxRangePx,
    getStratosphericGunSpec,
    isStratosphericSiegeGun
} from "./combat/stratosphericGun.js";
import {
    canLaunchWireMissileNow,
    hasActiveWireMissile,
    isWireGuidedWeapon
} from "./combat/squashHeadAndWireMissile.js";
import {
    getWeaponSalvo,
    hasFriendlyOrNeutralTownInPatch,
    indirectSafetyRadiusPx,
    isIndirectDefenceBuilding,
    meetsSalvoGroupThreshold
} from "./combat/indirectDefences.js";
import {
    STANCES,
    canAutoTargetInStance,
    canChaseInStance,
    isOrderedToAttack,
    markTrail,
    recordIncomingFire,
    stanceAlertRadiusPx,
    stanceChaseLimitPx,
    stanceOf
} from "./combat/stances.js";
import { isInGroupOrder } from "./orders/groupOrders.js";
import { isStepping } from "./teams/teamSteps.js";
import { advancePatrolStep, distanceFromPatrol, updateEscortGuard } from "./orders/unitCommands.js";
import {
    notifyOutOfReachHit,
    stepOutOfReachReaction,
    stepUnarmedOutOfReachReactions
} from "./combat/outOfReachReaction.js";
import { isUnitFleeingInPanic, isUnitPanicking } from "./emotion/panic.js";
import {
    clampAngleToArc,
    directionalArmourMultiplier,
    effectiveCooldownMs,
    isAngleWithinArc,
    isEntityMoving,
    stepAngleTowards,
    turretScreenOffset,
    turretWorldMount,
    turnStationaryHullToward,
    wrapAngleRad
} from "./combat/turretAndFlank.js";
import {
    maxPossibleRangefinderBonusPx,
    rangefinderRangeBonusPx,
    recordAutoloaderShot
} from "./combat/rangefinderFireControl.js";
import {
    getRadioSpotterTightening,
    maxPossibleSoldierRangeBonusPx,
    soldierCooldownMultiplier,
    updateSoldierBraceState
} from "./combat/soldierTactics.js";
import { isInSmoke, smokePatchesOf } from "./combat/smoke.js";
import { stepBraking } from "../pathfinding/Handling.js";
import {
    canAlpineMarksmanTarget,
    getRaidLeaderReloadMultiplier,
    getRaidLeaderSpeedMultiplier,
    isAlpineMarksmanEntity
} from "./combat/specialistsAndHeroes.js";
import { resolveTrackedInfantryCrushes } from "./combat/infantryCrush.js";

/**
 * Base System class
 * Systems contain the logic that operates on entities with specific components
 */
export class System {
    constructor(world) {
        this.world = world;
        this.entities = new Set();
        this.entityReferences = new WeakSet(); // Weak references to prevent memory leaks
        this.requiredComponents = [];
        this.priority = 0;
        this.destroyed = false;
    }
    
    /** The map grew: a system that stores positions of its own moves them here (see MapShift). */
    shiftPosition() {}

    /**
     * Check if entity matches system requirements
     */
    matchesEntity(entity) {
        return this.requiredComponents.every(ComponentType => 
            entity.hasComponent(ComponentType)
        );
    }
    
    /**
     * Add entity to system
     */
    addEntity(entity) {
        if (this.destroyed) return;
        
        if (!entity || !entity.isValid()) {
            log.warn(`Attempting to add invalid entity to system ${this.constructor.name}`);
            return;
        }
        
        if (this.matchesEntity(entity)) {
            this.entities.add(entity);
            this.entityReferences.add(entity);
            this.onEntityAdded(entity);
        }
    }
    
    /**
     * Remove entity from system
     */
    removeEntity(entity) {
        if (this.entities.has(entity)) {
            this.entities.delete(entity);
            this.onEntityRemoved(entity);
        }
    }
    
    /**
     * Called when entity is added
     */
    onEntityAdded() {
        // Override in subclasses
    }
    
    /**
     * Called when entity is removed
     */
    onEntityRemoved() {
        // Override in subclasses
    }
    
    /**
     * Update system logic
     */
    update() {
        if (this.destroyed) return;
        
        // Clean up invalid entities before processing (allocate lazily)
        let invalidEntities = null;
        for (const entity of this.entities) {
            if (!entity || !entity.isValid()) {
                if (!invalidEntities) invalidEntities = [];
                invalidEntities.push(entity);
            }
        }
        
        if (invalidEntities) {
            for (const entity of invalidEntities) {
                this.removeEntity(entity);
            }
        }
        
        // Override in subclasses
    }
    
    /**
     * Render system (if needed)
     */
    render() {
        if (this.destroyed) return;
        
        // Clean up invalid entities before rendering (allocate lazily)
        let invalidEntities = null;
        for (const entity of this.entities) {
            if (!entity || !entity.isValid()) {
                if (!invalidEntities) invalidEntities = [];
                invalidEntities.push(entity);
            }
        }
        
        if (invalidEntities) {
            for (const entity of invalidEntities) {
                this.removeEntity(entity);
            }
        }
        
        // Override in subclasses
    }
    
    /**
     * Destroy system and cleanup all references
     */
    destroy() {
        if (this.destroyed) return;
        
        this.destroyed = true;
        
        // Cleanup all entity references
        for (const entity of this.entities) {
            this.onEntityRemoved(entity);
        }
        
        this.entities.clear();
        this.world = null;
    }
    
    /**
     * Get system memory usage information
     */
    getMemoryInfo() {
        return {
            name: this.constructor.name,
            entityCount: this.entities.size,
            priority: this.priority,
            destroyed: this.destroyed
        };
    }
}

/**
 * Movement System - Handles entity movement and physics
 */
export class MovementSystem extends System {
    constructor(world) {
        super(world);
        this.requiredComponents = [TransformComponent, VelocityComponent];
        this.priority = 1;
    }
    
    update(deltaTime) {
        super.update(deltaTime); // Call base class cleanup
        const pfSystem = this.world?.pathfindingSystem
            ?? (Array.isArray(this.world?.systems)
                ? this.world.systems.find((s) => s && !s.destroyed && s.nav)
                : null);
        const tileMap = this.world?.tileMap ?? pfSystem?.tileMap ?? null;
        const dtFp = toFixed(deltaTime);

        for (const entity of this.entities) {
            if (!entity.isValid()) continue;
            
            const transform = entity.getComponent(TransformComponent);
            const velocity = entity.getComponent(VelocityComponent);
            
            // Validate components exist
            if (!transform || !velocity) continue;
            
            // Store previous position for interpolation
            transform.storePrevious();
            
            // Apply velocity in integer fixed-point math (E01)
            let nextFx = transform.fx + fpMul(velocity.fvx, dtFp);
            let nextFy = transform.fy + fpMul(velocity.fvy, dtFp);

            // Stop vehicles at cliff edges / pit walls — never push them over (M51)
            if (tileMap && (velocity.fvx !== 0 || velocity.fvy !== 0)) {
                const movement = entity.getComponent(MovementComponent);
                if (movement && movement.movementClass !== "air" && typeof tileMap.isCliffEdge === "function") {
                    const ts = tileMap.tileSize || 48;
                    const w = Math.max(1, movement.navWidth || 1);
                    const oldX = transform.x;
                    const oldY = transform.y;
                    const edgeBlocked = (candX, candY) => {
                        const cx0 = Math.floor(oldX / ts);
                        const cy0 = Math.floor(oldY / ts);
                        const cx1 = Math.floor(candX / ts);
                        const cy1 = Math.floor(candY / ts);
                        const ax0 = Math.round(oldX / ts - w / 2);
                        const ay0 = Math.round(oldY / ts - w / 2);
                        const ax1 = Math.round(candX / ts - w / 2);
                        const ay1 = Math.round(candY / ts - w / 2);
                        if (cx0 === cx1 && cy0 === cy1 && ax0 === ax1 && ay0 === ay1) return false;
                        if (cx0 !== cx1 || cy0 !== cy1) {
                            if (Math.abs(cx0 - cx1) + Math.abs(cy0 - cy1) === 1 && tileMap.isCliffEdge(cx0, cy0, cx1, cy1)) {
                                return true;
                            }
                            if (cx0 !== cx1 && cy0 !== cy1 && (
                                tileMap.isCliffEdge(cx0, cy0, cx1, cy0)
                                || tileMap.isCliffEdge(cx1, cy0, cx1, cy1)
                                || tileMap.isCliffEdge(cx0, cy0, cx0, cy1)
                                || tileMap.isCliffEdge(cx0, cy1, cx1, cy1)
                            )) {
                                return true;
                            }
                        }
                        return w > 1 && (ax0 !== ax1 || ay0 !== ay1) && tileMap.straddlesCliff?.(ax1, ay1, w);
                    };
                    const candX = fromFixed(nextFx);
                    const candY = fromFixed(nextFy);
                    if (edgeBlocked(candX, candY)) {
                        const xOk = !edgeBlocked(candX, oldY);
                        const yOk = !edgeBlocked(oldX, candY);
                        if (xOk) {
                            nextFy = transform.fy;
                            velocity.fvy = 0;
                        } else if (yOk) {
                            nextFx = transform.fx;
                            velocity.fvx = 0;
                        } else {
                            nextFx = transform.fx;
                            nextFy = transform.fy;
                            velocity.fvx = 0;
                            velocity.fvy = 0;
                            movement.braking = false;
                        }
                    }
                }
            }

            transform.fx = nextFx;
            transform.fy = nextFy;
            
            // Apply friction (integer milli-unit scaling)
            const frictionFp = toFixed(velocity.friction);
            velocity.fvx = fpMul(velocity.fvx, frictionFp);
            velocity.fvy = fpMul(velocity.fvy, frictionFp);
            
            // Clamp to max speed
            velocity.clampToMaxSpeed();
        }
    }
}

/**
 * Rendering System - Updates sprite positions and visual properties
 */
export class RenderingSystem extends System {
    /** @param {(entity: Entity) => boolean} [isShown] - false for what the fog hides from the player (FW04) */
    constructor(world, application, isShown = () => true) {
        super(world);
        this.isShown = isShown;
        this.requiredComponents = [TransformComponent, SpriteComponent];

        // Instead of adding sprites directly to the root stage, keep a
        // reference to the Application so we can insert display objects into
        // the correct rendering layer. This restores proper z-ordering between
        // terrain, buildings, units, effects and UI elements.
        this.application = application;
        this.priority = 10;
    }
    
    onEntityAdded(entity) {
        const spriteComp = entity.getComponent(SpriteComponent);
        // The `texture` property now holds a pre-created PIXI.Container (Sprite or AnimatedSprite)
        if (spriteComp.texture && !spriteComp.sprite) {
            // The sprite is already created by the factory, just assign and add to stage
            spriteComp.sprite = spriteComp.texture;
            spriteComp.sprite.anchor.set(spriteComp.anchor.x, spriteComp.anchor.y);

            // Add sprite to the appropriate layer managed by the Application.
            const layerName = spriteComp.layer || "units";
            if (this.application && typeof this.application.addToLayer === "function") {
                this.application.addToLayer(spriteComp.sprite, layerName);
            } else if (this.application?.stage) {
                // Fallback: add directly to stage if layer system unavailable
                this.application.stage.addChild(spriteComp.sprite);
            }

            // Animated sprites bring their own speed (fps in the atlas manifest).
            if (spriteComp.sprite instanceof PIXI.AnimatedSprite) {
                spriteComp.sprite.play();
            }
        }
    }
    
    onEntityRemoved(entity) {
        const spriteComp = entity.getComponent(SpriteComponent);
        if (spriteComp?.sprite && !entity.destroyed && (entity.getComponent(UnitComponent)?.embarkedInId ?? null) !== null) {
            // It got into a transport: its picture is needed again when it gets out
            spriteComp.sprite.parent?.removeChild(spriteComp.sprite);
            spriteComp.sprite = null;
            return;
        }
        if (spriteComp && spriteComp.sprite) {
            try {
                // Properly cleanup PIXI sprite
                if (spriteComp.sprite.parent) {
                    spriteComp.sprite.parent.removeChild(spriteComp.sprite);
                }
                
                // Destroy sprite resources
                if (spriteComp.sprite.destroy) {
                    spriteComp.sprite.destroy({
                        children: true,
                        texture: false // Don't destroy shared textures
                    });
                }
            } catch (error) {
                log.error(`Error cleaning up sprite for entity ${entity.id}:`, error);
            }
            
            spriteComp.sprite = null;
        }
    }
    
    render(interpolation) {
        super.render(interpolation); // Call base class cleanup
        
        for (const entity of this.entities) {
            if (!entity.isValid()) continue;
            
            const transform = entity.getComponent(TransformComponent);
            const spriteComp = entity.getComponent(SpriteComponent);
            
            // Validate components exist
            if (!transform || !spriteComp) continue;
            
            if (spriteComp.sprite && spriteComp.visible) {
                try {
                    // Use interpolation for smooth rendering
                    const interpolated = transform.getInterpolated(interpolation);
                    // Shown at the height of the ground under it (M69): the match itself stays flat.
                    // Aircraft keep their own height above level 0 (AircraftLookSystem)
                    const isAir = entity.getComponent(MovementComponent)?.movementClass === "air";
                    const groundLift = isAir ? 0 : groundLiftAt(this.world?.tileMap, interpolated.x, interpolated.y);
                    setGroundLift(entity, groundLift);

                    spriteComp.sprite.x = interpolated.x;
                    spriteComp.sprite.y = interpolated.y - groundLift;
                    if (spriteComp.sprite instanceof AtlasSprite) {
                        // Atlas art is drawn per facing, never rotated. People turn at their own pace (InfantryLookSystem)
                        spriteComp.sprite.setHeading(spriteComp.heading ?? transform.rotation);
                        if (spriteComp.sprite.turretSprites?.length > 0) {
                            this.renderTurretSprites(entity, spriteComp.sprite, transform);
                        }
                    } else {
                        spriteComp.sprite.rotation = interpolated.rotation;
                    }
                    // High-resolution art is packed larger than it is drawn
                    const artScale = spriteComp.sprite.displayScale ?? 1;
                    spriteComp.sprite.scale.set(transform.scaleX * artScale, transform.scaleY * artScale);
                    spriteComp.sprite.alpha = spriteComp.alpha;
                    spriteComp.sprite.tint = spriteComp.tint;
                    spriteComp.sprite.visible = this.isShown(entity);
                    spriteComp.sprite.syncShadowLayer?.();
                } catch (error) {
                    log.error(`Error rendering entity ${entity.id}:`, error);
                    // Remove broken sprite to prevent further errors
                    if (spriteComp.sprite) {
                        this.onEntityRemoved(entity);
                    }
                }
            }
        }
    }

    renderTurretSprites(entity, hullSprite, transform) {
        const combat = entity.getComponent(CombatComponent);
        const isDeadAnim = hullSprite.animation === "death";
        const simNow = hullSprite._lookTimeMs ?? this.world?.simTimeMs ?? 0;
        const tileSize = this.tileSize ?? this.world?.tileMap?.tileSize ?? 48;
        const hullScale = hullSprite.displayScale || 1;
        const hullFacings = hullSprite.spriteDef?.facings ?? 16;

        for (let i = 0; i < hullSprite.turretSprites.length; i++) {
            const turretSprite = hullSprite.turretSprites[i];
            if (isDeadAnim) {
                turretSprite.visible = false;
                continue;
            }
            turretSprite.visible = true;
            const mount = combat?.turrets?.[i] ?? null;
            const mountHeading = mount ? fromFixed(mount.fRotation) : (combat?.turretRotation ?? transform.rotation);
            turretSprite.setHeading(mountHeading);

            const relScale = (turretSprite.displayScale || 1) / hullScale;
            turretSprite.scale.set(relScale, relScale);

            let rightPx = 0;
            let backPx = 0;
            if (turretSprite.turretMountTiles) {
                rightPx = ((turretSprite.turretMountTiles.offsetY || 0) * tileSize) / hullScale;
                backPx = (-(turretSprite.turretMountTiles.offsetX || 0) * tileSize) / hullScale;
            } else if (Array.isArray(turretSprite.spriteDef?.turretPivot)) {
                [rightPx, backPx] = turretSprite.spriteDef.turretPivot;
            }
            const off = turretScreenOffset([rightPx, backPx], hullSprite.facing, hullFacings);
            turretSprite.position.set(off.x, off.y);

            const lastShot = mount ? (mount.lastAttackTime || 0) : (combat?.lastAttackTime || 0);
            const age = lastShot > 0 ? simNow - lastShot : Infinity;
            const fireCount = turretSprite.frameCount("fire");
            if (age >= 0 && age < 180 && fireCount > 0) {
                const frameIdx = Math.min(fireCount - 1, Math.floor((age / 180) * fireCount));
                turretSprite.showFrame("fire", frameIdx);
            } else if (turretSprite.frameCount("idle") > 0) {
                turretSprite.showFrame("idle", 0);
            }
        }
    }
}

/**
 * Unit Movement System - Handles RTS unit movement with pathfinding
 */
export class UnitMovementSystem extends System {
    constructor(world) {
        super(world);
        this.requiredComponents = [TransformComponent, MovementComponent, VelocityComponent];
        this.priority = 2;
    }
    
    update(deltaTime) {
        const sysVer = this.world?._systemsVersion ?? -1;
        if (this._cachedSysVer !== sysVer) {
            this._cachedSysVer = sysVer;
            this._hasPathfinder = Boolean(this.world?.systems?.some((s) => s.constructor?.name === "PathfindingSystem"));
        }
        const hasPathfinder = this._hasPathfinder;
        for (const entity of this.entities) {
            if (!entity.active) continue;
            
            const transform = entity.getComponent(TransformComponent);
            const movement = entity.getComponent(MovementComponent);
            const velocity = entity.getComponent(VelocityComponent);
            
            if (!movement.isMoving || movement.path.length === 0) {
                if (movement.braking) {
                    if (hasPathfinder) continue;
                    stepBraking(movement, transform, velocity, deltaTime);
                    continue;
                }
                velocity.vx = 0;
                velocity.vy = 0;
                continue;
            }
            
            // The end of this path is not where its order ends (see Knots)
            if (movement.makingWay) continue;

            // Get current path target
            const target = movement.path[movement.pathIndex];
            if (!target) continue;
            
            // Calculate direction to target
            const dx = target.x - transform.x;
            const dy = target.y - transform.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            // Check if reached target
            if (distance <= movement.arrivalDistance) {
                movement.pathIndex++;
                
                // Check if reached end of path
                if (movement.pathIndex >= movement.path.length) {
                    movement.stop();
                    velocity.vx = 0;
                    velocity.vy = 0;
                }
                continue;
            }
            
            // Move towards target
            const hasSpeedFn = typeof this.world?.getSpeedMultiplier === "function";
            const baseSpeed = (hasSpeedFn
                ? movement.speed * this.world.getSpeedMultiplier(entity, movement, transform)
                : movement.speed)
                * getRaidLeaderSpeedMultiplier(entity, this.world, this.world?.tileSize ?? 48);
            const speed = baseSpeed * deltaTime;
            velocity.vx = (dx / distance) * speed;
            velocity.vy = (dy / distance) * speed;
            
            // Update facing direction
            if (!(movement.turnRate > 0)) transform.rotation = Math.atan2(dy, dx); // else see Handling
        }
        resolveTrackedInfantryCrushes(this.world, this.entities);
    }
}

/** How often a unit with an attack order looks again where its target went. */
/** More than height, rangefinders and spotters add to a weapon's range together. */
const MOST_RANGE_BONUS_TILES = 12;
const CHASE_INTERVAL_MS = 500;
/** Steps between two looks at the target of an order while the gun reloads (see canLookLater). */
const LOOKS_WHILE_RELOADING = 3;
/** How often a blocked unit searches for a nearby firing position. */
const REPOSITION_INTERVAL_MS = 400;

/** Precomputed tile offsets (1..4.5 tiles) sorted nearest-first for stepping around cover. */
const REPOSITION_OFFSETS = (() => {
    const offsets = [];
    for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
            const dist = Math.hypot(dx, dy);
            if (dist >= 1 && dist <= 4.5) offsets.push({ dx, dy, dist });
        }
    }
    offsets.sort((a, b) => (a.dist - b.dist) || (Math.abs(a.dy) - Math.abs(b.dy)) || (a.dx - b.dx) || (a.dy - b.dy));
    return offsets;
})();
const SMOKE_STOP_PX = 96; // how far before a wall of smoke a pursuer stops
const SMOKE_WAIT_MS = 3000; // after the smoke it still goes to where it last saw the enemy
/** This close to the place of an attack-move, a unit has arrived. */
const ATTACK_MOVE_ARRIVED_PX = 48;
/** And this close when it can get no further, because the others stand there. */
const ATTACK_MOVE_CROWD_PX = 192;

/**
 * Combat System - Handles attacking and damage
 */
export class CombatSystem extends System {
    constructor(world, projectileSystem = null, { tileMap = null, rimRangeBonusTiles = 1, combatRules = null, spottingEnabled = null } = {}) {
        super(world);
        this.requiredComponents = [TransformComponent, CombatComponent];
        this.priority = 3;
        this.targets = null;
        this.projectileSystem = projectileSystem;
        this.tileMap = tileMap;
        this.rimRangeBonusTiles = rimRangeBonusTiles;
        this.combatRules = combatRules;
        this.spottingEnabled = spottingEnabled;
        this.wallLookup = null;
        this.obstacleLookup = null;
        this.reachesOrdered = null; // what `followAttackOrder` found out about the unit whose turn it is, or null
        this.reloadMs = null; // the same for `reloadTimeOf`
    }

    getWallLookup() {
        if (!this.wallLookup) {
            const tileSize = this.tileMap?.tileSize ?? this.getProjectileSystem()?.tileSize ?? 48;
            this.wallLookup = buildWallLookup(this.world, this.tileMap, tileSize);
        }
        return this.wallLookup;
    }

    getObstacleLookup() {
        if (!this.obstacleLookup) {
            const tileSize = this.tileMap?.tileSize ?? this.getProjectileSystem()?.tileSize ?? 48;
            this.obstacleLookup = getWorldObstacleLookup(this.world, this.tileMap, tileSize);
        }
        return this.obstacleLookup;
    }

    canFireAt(attacker, target) {
        const tileSize = this.tileMap?.tileSize ?? this.getProjectileSystem()?.tileSize ?? 48;
        if (isStratosphericSiegeGun(attacker) && !canStratosphericEngageTarget(attacker, target, { world: this.world, tileMap: this.tileMap, tileSize })) {
            return false;
        }
        const enforceSpotting = this.spottingEnabled ?? Boolean(this.world?.dayNight || this.world?.spottingEnabled);
        if (enforceSpotting && !canArtillerySpotTarget(attacker, target, { world: this.world, tileMap: this.tileMap, tileSize })) {
            return false;
        }
        return hasDirectLineOfFire(attacker, target, {
            tileMap: this.tileMap,
            world: this.world,
            obstacleLookup: this.getObstacleLookup(),
            tileSize
        });
    }

    getProjectileSystem() {
        if (this.projectileSystem) return this.projectileSystem;
        const systems = this.world?.systems;
        if (!systems) return null;
        for (let i = 0; i < systems.length; i++) {
            const s = systems[i];
            if (typeof s.fire === "function" && typeof s.getActiveProjectiles === "function") {
                return s;
            }
        }
        return null;
    }
    
    update(deltaTime = 0) {
        this.targets = null; // positions changed since the last step
        this.wallLookup = null;
        this.obstacleLookup = null;
        const speedThresholdPx = this.combatRules?.movingSpeedThresholdPx ?? 2;
        const round = roundOfTurns(this.entities.size);
        for (const entity of this.entities) {
            if (!entity.active) continue;
            const combat = entity.getComponent(CombatComponent);
            const building = entity.getComponent(BuildingComponent);
            const stratSpec = building ? getStratosphericGunSpec(entity) : null;
            if (stratSpec) {
                const tileSize = this.tileMap?.tileSize ?? this.getProjectileSystem()?.tileSize ?? 48;
                combat.range = effectiveStratosphericMaxRangePx(entity, this.tileMap, tileSize);
                combat.minRange = stratSpec.minRangeTiles * tileSize;
            }
            if (!building) {
                updateSoldierBraceState(entity, isEntityMoving(entity, speedThresholdPx), combat.simNow());
            }
            // Out of fuel, or a gun without power (see PowerSystem) or still going up, or held/empty pit (C29)
            if (!hasPower(entity) || isInHangar(entity) || building?.powered === false || building?.constructing || building?.holdFire || building?.crewEmpty) {
                combat.target = null; // an attack order stays, for when it has fuel again
                combat.repositioning = false;
                if (building && (building.holdFire || building.crewEmpty)) building.salvoRemaining = 0;
                continue;
            }
            // C29: continue draining an active barrage salvo before picking a new target.
            if (building?.salvoRemaining > 0) {
                this._stepSalvoFire(entity, combat, building);
                continue;
            }
            // Actively fleeing units stop shooting; cornered panicking units fight back (EM04).
            if (isUnitFleeingInPanic(entity, this.world?.simTimeMs ?? 0)) {
                combat.target = null;
                combat.repositioning = false;
                continue;
            }
            // C29: explicit ground-spot bombardment bypasses fog, friendly-fire & group gates
            // (AB12 Stratospheric Railway Gun still requires friendly sight and slow track traverse).
            if (building?.bombardSpot) {
                combat.target = null;
                combat.repositioning = false;
                const tileSize = this.tileMap?.tileSize ?? this.getProjectileSystem()?.tileSize ?? 48;
                const now = combat.simNow();
                const pos = entity.getComponent(TransformComponent);
                const spot = building.bombardSpot;
                const dist = pos ? distanceToEdge(spot.x, spot.y, { x: pos.x, y: pos.y, ...halfSize(entity) }) : Infinity;
                const salvo = getWeaponSalvo(combat.weapon);
                const cooldownMs = salvo ? Math.round(salvo.reloadSeconds * 1000) : effectiveCooldownMs(entity, combat, speedThresholdPx, { world: this.world, tileMap: this.tileMap, tileSize });
                if (stratSpec) {
                    const spotted = !stratSpec.requiresSpotter || canStratosphericSpotPoint(entity, spot.x, spot.y, { world: this.world, tileMap: this.tileMap, tileSize });
                    if (!spotted || !pos || dist < (combat.minRange || 0) || dist > combat.range) {
                        continue;
                    }
                    const aimRad = Math.atan2(spot.y - pos.y, spot.x - pos.x);
                    const restCenter = wrapAngleRad(pos.rotation + (combat.restAngleRad || 0));
                    const clamped = clampAngleToArc(aimRad, restCenter, combat.fireArcDeg ?? 360);
                    combat.turretRotation = stepAngleTowards(combat.turretRotation, clamped, combat.turretTraverseRate, deltaTime);
                    const aimToleranceDeg = this.combatRules?.turretFireToleranceDeg ?? 8;
                    const onBearing = isAngleWithinArc(aimRad, restCenter, combat.fireArcDeg ?? 360)
                        && (combat.turretTraverseRate <= 0 || isAngleWithinArc(aimRad, combat.turretRotation, aimToleranceDeg * 2));
                    if (!onBearing) continue;
                }
                if (dist >= (combat.minRange || 0) && dist <= combat.range && combat.canAttack(now, cooldownMs)) {
                    if (salvo) {
                        this._startSalvo(entity, combat, building, spot.x, spot.y, salvo, now);
                    } else {
                        combat.attack(now);
                        this.world?.stealthSystem?.notifyEntityFired(entity);
                        this.getProjectileSystem()?.fireAtPoint?.(entity, spot.x, spot.y, combat);
                    }
                }
                continue;
            }
            this.reachesOrdered = null;
            this.reloadMs = null;
            const ordered = this.followAttackOrder(entity, combat, speedThresholdPx);
            // In a very large battle it goes on with what it does until its turn comes, unless its target is gone
            const goesOn = !hasTurn(entity, this.world, round) && (!combat.target || (combat.target.active && areEnemies(entity, combat.target)));
            if (!ordered && !goesOn) {
                const before = combat.target;
                combat.target = this.chooseTarget(entity, combat, speedThresholdPx);
                if (combat.target && !before) combat.takeAim(combat.simNow(), entity.getComponent("GuardFatigueComponent")?.firstShotDelayMs);
                if (combat.target) {
                    if (combat.repositioning) {
                        entity.getComponent(MovementComponent)?.stop();
                        combat.repositioning = false;
                    }
                } else {
                    this.repositionForLineOfFire(entity, combat, speedThresholdPx);
                }
            }

            this.aimAndAttack(entity, combat, ordered, deltaTime, this.reachesOrdered);
        }
    }

    /**
     * Slew turret(s) or turn a casemate hull toward `combat.target` (or return to
     * rest heading when idle) and fire only when bearing, range, ammo and cooldown
     * conditions are satisfied. `reaches`: what `followAttackOrder` found out in this step, or null.
     */
    aimAndAttack(entity, combat, ordered, deltaTime, reaches = null) {
        const transform = entity.getComponent(TransformComponent);
        if (!transform) return;
        // Through the slits the crew takes longer to lay the gun (C26)
        if (areHatchesClosed(entity, this.world?.simTimeMs ?? 0)) deltaTime *= CLOSED_HATCHES.traverseShare;
        if (!combat.target?.active) {
            this.restGuns(transform, combat, deltaTime);
            return;
        }
        const speedThresholdPx = this.combatRules?.movingSpeedThresholdPx ?? 2;
        const aimToleranceDeg = this.combatRules?.turretFireToleranceDeg ?? 8;
        const inRange = !ordered || (reaches
            ?? (isInRange(entity, combat.target, this.tileMap, this.rimRangeBonusTiles, speedThresholdPx) && this.canFireAt(entity, combat.target)));
        const tileSize = this.tileMap?.tileSize ?? this.getProjectileSystem()?.tileSize ?? 48;
        const now = combat.simNow();
        const cooldownMs = inRange ? (this.reloadMs ?? this.reloadTimeOf(entity, combat, speedThresholdPx)) : Infinity;
        const projectileSystem = this.getProjectileSystem();
        const isWireGuided = isWireGuidedWeapon(combat.weapon, entity);
        if (isWireGuided && inRange && !hasActiveWireMissile(projectileSystem, entity.id)) {
            const command = entity.getComponent(CommandComponent);
            const movement = entity.getComponent(MovementComponent);
            if (movement?.isMoving && command?.currentCommand !== "move" && command?.currentCommand !== "retreat" && !isInGroupOrder(entity) && !combat.repositioning && !isStepping(entity)) {
                movement.stop();
            }
        }
        const canLaunchWire = canLaunchWireMissileNow(entity, combat, projectileSystem, speedThresholdPx);

        if (Array.isArray(combat.turrets) && combat.turrets.length > 0) {
            for (let i = 0; i < combat.turrets.length; i++) {
                const mount = combat.turrets[i];
                const mountPos = turretWorldMount(transform, mount, tileSize);
                const restCenter = wrapAngleRad(transform.rotation + (mount.restAngleRad || 0));
                if (combat.target?.active) { // the mount before it may have destroyed it
                    const tPos = combat.target.getComponent(TransformComponent);
                    const aimRad = Math.atan2(tPos.y - mountPos.y, tPos.x - mountPos.x);
                    const clamped = clampAngleToArc(aimRad, restCenter, mount.fireArcDeg ?? 360);
                    const nextRad = stepAngleTowards(fromFixed(mount.fRotation), clamped, mount.traverseRate ?? combat.turretTraverseRate, deltaTime);
                    mount.fRotation = toFixed(nextRad);
                    const onBearing = inRange
                        && isAngleWithinArc(aimRad, restCenter, mount.fireArcDeg ?? 360)
                        && isAngleWithinArc(aimRad, nextRad, aimToleranceDeg * 2);
                    if (onBearing && canLaunchWire && now >= combat.holdUntil && (now - (mount.lastAttackTime || 0)) >= cooldownMs && combat.ammo !== 0) {
                        mount.lastAttackTime = now;
                        this.performAttack(entity, combat.target, {
                            mount,
                            originX: mountPos.x,
                            originY: mountPos.y,
                            damageScale: 1 / combat.turrets.length
                        });
                    }
                } else {
                    mount.fRotation = toFixed(stepAngleTowards(fromFixed(mount.fRotation), restCenter, mount.traverseRate ?? combat.turretTraverseRate, deltaTime));
                }
            }
            combat.fTurretRotation = combat.turrets[0].fRotation;
            return;
        }

        if (combat.hasTurret !== false) {
            const restCenter = wrapAngleRad(transform.rotation + (combat.restAngleRad || 0));
            if (combat.target?.active) {
                const tPos = combat.target.getComponent(TransformComponent);
                const aimRad = Math.atan2(tPos.y - transform.y, tPos.x - transform.x);
                const clamped = clampAngleToArc(aimRad, restCenter, combat.fireArcDeg ?? 360);
                combat.turretRotation = stepAngleTowards(combat.turretRotation, clamped, combat.turretTraverseRate, deltaTime);
                const onBearing = isAngleWithinArc(aimRad, restCenter, combat.fireArcDeg ?? 360)
                    && (combat.turretTraverseRate <= 0 || isAngleWithinArc(aimRad, combat.turretRotation, aimToleranceDeg * 2));
                if (inRange && onBearing && canLaunchWire && combat.canAttack(now, cooldownMs) && combat.ammo !== 0) {
                    this.performAttack(entity, combat.target);
                }
            } else {
                combat.turretRotation = stepAngleTowards(combat.turretRotation, restCenter, combat.turretTraverseRate, deltaTime);
            }
            return;
        }

        // Casemate / fixed-gun hull aiming: rotate hull toward target before firing.
        if (combat.target?.active) {
            const tPos = combat.target.getComponent(TransformComponent);
            const aimRad = Math.atan2(tPos.y - transform.y, tPos.x - transform.x);
            const arcDeg = combat.fireArcDeg ?? 360;
            let onBearing = isAngleWithinArc(aimRad, transform.rotation, arcDeg);
            if (!onBearing && inRange) {
                const movement = entity.getComponent(MovementComponent);
                if (movement && !movement.isMoving) {
                    turnStationaryHullToward(movement, transform, aimRad, deltaTime);
                }
                onBearing = isAngleWithinArc(aimRad, transform.rotation, arcDeg);
            }
            combat.fTurretRotation = transform.fRotation;
            if (inRange && onBearing && canLaunchWire && combat.canAttack(now, cooldownMs) && combat.ammo !== 0) {
                this.performAttack(entity, combat.target);
            }
        } else {
            combat.fTurretRotation = transform.fRotation;
        }
    }

    /** Milliseconds from one shot at `combat.target` to the next, as things stand in this step. */
    reloadTimeOf(entity, combat, speedThresholdPx) {
        const tileSize = this.tileMap?.tileSize ?? this.getProjectileSystem()?.tileSize ?? 48;
        const baseCooldownMs = effectiveCooldownMs(entity, combat, speedThresholdPx, {
            world: this.world,
            tileMap: this.tileMap,
            tileSize,
            target: combat.target
        });
        return Math.round(baseCooldownMs
            * soldierCooldownMultiplier(entity, combat.simNow(), {
                world: this.world,
                isMovingNow: isEntityMoving(entity, speedThresholdPx)
            })
            * getRaidLeaderReloadMultiplier(entity, this.world, tileSize));
    }

    /**
     * Need this unit not look in this step whether its gun reaches the target of its order? While the gun reloads that
     * only tells whether to drive on, so a look every LOOKS_WHILE_RELOADING steps will do.
     */
    canLookLater(entity, combat, speedThresholdPx) {
        if (hasTurn(entity, this.world, LOOKS_WHILE_RELOADING)) return false;
        // Several guns reload one by one, a fixed gun turns its vehicle, and a wire has to stay whole
        if (combat.hasTurret === false || combat.turrets?.length > 0 || isWireGuidedWeapon(combat.weapon, entity)) return false;
        if (!entity.hasComponent(MovementComponent) || isStepping(entity)) return false;
        this.reloadMs = this.reloadTimeOf(entity, combat, speedThresholdPx);
        return !combat.canAttack(combat.simNow(), this.reloadMs);
    }

    /** Nothing to shoot at: turrets go back to where they point at rest. */
    restGuns(transform, combat, deltaTime) {
        if (Array.isArray(combat.turrets) && combat.turrets.length > 0) {
            for (const mount of combat.turrets) {
                const rest = wrapAngleRad(transform.rotation + (mount.restAngleRad || 0) + (combat.watchRad || 0));
                mount.fRotation = toFixed(stepAngleTowards(fromFixed(mount.fRotation), rest, mount.traverseRate ?? combat.turretTraverseRate, deltaTime));
            }
            combat.fTurretRotation = combat.turrets[0].fRotation;
        } else if (combat.hasTurret !== false) {
            const rest = wrapAngleRad(transform.rotation + (combat.restAngleRad || 0) + (combat.watchRad || 0));
            combat.turretRotation = stepAngleTowards(combat.turretRotation, rest, combat.turretTraverseRate, deltaTime);
        } else {
            combat.fTurretRotation = transform.fRotation;
        }
    }

    /**
     * Carry out an attack order on one target: drive until it is in range, stop
     * and shoot, and follow it when it leaves.
     *
     * @returns {boolean} whether the entity has such an order that still stands
     */
    followAttackOrder(entity, combat, speedThresholdPx = this.combatRules?.movingSpeedThresholdPx ?? 2) {
        const command = entity.getComponent(CommandComponent);
        const targetId = command?.currentCommand === "attack" ? command.commandTarget?.targetId : undefined;
        if (targetId === undefined) return false;
        // A unit that ran out of fuel let go of its target, not of the order
        if (!combat.target) combat.target = this.world.getEntityById(targetId);
        const { target } = combat;
        if (target?.id === targetId && !target.active && target.hasComponent(AnimalComponent)) {
            combat.target = null; // HerdSystem points the hunter at the next animal when this step ends
            return true;
        }
        if (target?.id === targetId && target.active && this.canLookLater(entity, combat, speedThresholdPx)) {
            this.reachesOrdered = false;
            return true;
        }
        const stratSpec = getStratosphericGunSpec(entity);
        if (target?.id !== targetId || !target.active || !canAffect(combat, target, entity)
            || (stratSpec?.buildingsOnly && !target.hasComponent?.(BuildingComponent))
            || (isAlpineMarksmanEntity(entity) && !canAlpineMarksmanTarget(target))) {
            command.finishCommand(this.world);
            return false;
        }

        const inClearRange = isInRange(entity, target, this.tileMap, this.rimRangeBonusTiles, speedThresholdPx) && this.canFireAt(entity, target);
        this.reachesOrdered = inClearRange;
        const movement = entity.getComponent(MovementComponent);
        if (!movement || isStepping(entity)) return inClearRange;
        // A gun can reach further once its vehicle stands still, so only stopping out of reach changes the answer
        if (!inClearRange && movement.isMoving) this.reachesOrdered = null;
        if (movement.isMoving) this.reloadMs = null; // it may stop now, and some guns reload faster then
        if (inClearRange) {
            if (movement.isMoving) movement.stop();
        } else if (hasActiveWireMissile(this.getProjectileSystem(), entity.id)) {
            if (movement.isMoving) movement.stop();
        } else if (command?.stance === "hold") {
            if (movement.isMoving) movement.stop();
        } else if (combat.simNow() >= combat.nextChaseTime) {
            const { x, y } = target.getComponent(TransformComponent);
            if (!movement.isMoving || movement.targetX !== x || movement.targetY !== y) movement.setTarget(x, y);
            combat.nextChaseTime = combat.simNow() + CHASE_INTERVAL_MS;
        }
        return true;
    }

    /**
     * Keep shooting at the current target while it is in range, unless
     * something more dangerous has come up by the time the weapon is ready.
     */
    chooseTarget(entity, combat, speedThresholdPx = this.combatRules?.movingSpeedThresholdPx ?? 2) {
        const { target } = combat;
        if (!target) return this.findTarget(entity, speedThresholdPx);
        const canSee = typeof this.world?.canSeeEntity === "function"
            ? this.world.canSeeEntity(sideOf(entity), target)
            : true;
        // Sides first: a dead target's object may already be something else (ObjectPool)
        const tileSize = this.tileMap?.tileSize ?? this.getProjectileSystem()?.tileSize ?? 48;
        const targetPos = target?.getComponent?.(TransformComponent);
        const autoSafe = !isIndirectDefenceBuilding(entity) || (
            targetPos
            && !target.getComponent?.(BuildingComponent)?.crewEmpty
            && !hasFriendlyOrNeutralTownInPatch(
                entity,
                targetPos.x,
                targetPos.y,
                indirectSafetyRadiusPx(combat.weapon, tileSize),
                this.targets ?? new TargetGrid(this.world.entities),
                this.world
            )
            && meetsSalvoGroupThreshold(
                entity,
                targetPos.x,
                targetPos.y,
                getWeaponSalvo(combat.weapon),
                this.targets ?? new TargetGrid(this.world.entities),
                tileSize,
                this.world
            )
        );
        const keeps = target?.active
            && areEnemies(entity, target)
            && canSee
            && canAutoTargetInStance(entity, target, combat.simNow())
            && canAffect(combat, target, entity)
            && isInRange(entity, target, this.tileMap, this.rimRangeBonusTiles, speedThresholdPx)
            && this.canFireAt(entity, target)
            && autoSafe;
        if (!keeps) return this.findTarget(entity, speedThresholdPx);
        if (hasActiveWireMissile(this.getProjectileSystem(), entity.id)) return target;
        if (hitOn(combat, target, 1, entity) <= 0) return this.findTarget(entity, speedThresholdPx) ?? target; // only blinds it
        const threat = threatOf(entity, target);
        const cooldownCtx = {
            world: this.world,
            tileMap: this.tileMap,
            tileSize: this.tileMap?.tileSize ?? this.getProjectileSystem()?.tileSize ?? 48,
            target
        };
        const effectiveCd = Math.round(
            effectiveCooldownMs(entity, combat, speedThresholdPx, cooldownCtx)
            * getRaidLeaderReloadMultiplier(entity, this.world, cooldownCtx.tileSize)
        );
        if (threat === THREAT.DANGER || !combat.canAttack(combat.simNow(), effectiveCd)) return target;
        const other = this.findTarget(entity, speedThresholdPx);
        return other && threatOf(entity, other) > threat ? other : target;
    }

    /** The enemy in range that this entity should shoot first, or null (see `targetCost`). */
    findTarget(entity, speedThresholdPx = this.combatRules?.movingSpeedThresholdPx ?? 2) {
        const combat = entity.getComponent(CombatComponent);
        const now = combat.simNow();
        if (stanceOf(entity) === STANCES.HOLD_FIRE && !isOrderedToAttack(entity)) {
            return null;
        }
        if (stanceOf(entity) === STANCES.RETURN_FIRE && !isOrderedToAttack(entity) && !(combat.provokedBy?.length > 0 || combat.lastAttackerId)) {
            return null;
        }
        const { x, y } = entity.getComponent(TransformComponent);
        const { range } = combat;
        if (!this.targets) this.targets = new TargetGrid(this.world.entities);
        const side = sideOf(entity);
        const canSee = typeof this.world?.canSeeEntity === "function";
        const tileSize = this.tileMap?.tileSize || 48;
        if (this.targets.isQuiet(side, x, y, range + MOST_RANGE_BONUS_TILES * tileSize)) return null;
        const maxOptBonus = maxPossibleRangefinderBonusPx(entity, { world: this.world, tileSize, speedThresholdPx })
            + maxPossibleSoldierRangeBonusPx(entity, { world: this.world, tileMap: this.tileMap, tileSize });
        let elevMaxBonus = 0;
        if (this.tileMap && this.rimRangeBonusTiles > 0 && entity.getComponent(MovementComponent)?.movementClass !== "air") {
            const elev = this.tileMap.getElevation(Math.floor(x / tileSize), Math.floor(y / tileSize));
            if (elev > 0) elevMaxBonus = this.rimRangeBonusTiles * tileSize;
        }
        const totalMaxBonus = elevMaxBonus + maxOptBonus;
        const isIndirectDef = isIndirectDefenceBuilding(entity);
        const stratSpec = getStratosphericGunSpec(entity);
        const salvo = isIndirectDef ? getWeaponSalvo(combat.weapon) : null;
        const safetyRadiusPx = isIndirectDef ? indirectSafetyRadiusPx(combat.weapon, tileSize) : 0;
        return this.targets.bestEnemy(side, x, y, range + totalMaxBonus, (target, distance, bestCost) => {
            if (target.getComponent?.(BuildingComponent)?.crewEmpty) return Infinity;
            if (stratSpec?.buildingsOnly && !target.hasComponent?.(BuildingComponent)) return Infinity;
            if (isAlpineMarksmanEntity(entity) && !canAlpineMarksmanTarget(target)) return Infinity;
            if (canSee && !this.world.canSeeEntity(side, target)) return Infinity;
            if (!canAutoTargetInStance(entity, target, now)) return Infinity;
            if (distance < (combat.minRange || 0)) return Infinity;
            const exactBonus = (elevMaxBonus > 0 ? elevationRangeBonus(entity, target, this.tileMap, this.rimRangeBonusTiles) : 0)
                + rangefinderRangeBonusPx(entity, target, { world: this.world, tileMap: this.tileMap, tileSize, speedThresholdPx });
            if (distance > range + exactBonus) return Infinity;
            const cost = targetCost(entity, target, distance);
            if (cost === Infinity || cost > bestCost) return Infinity; // before the line of fire, which is slow to follow
            if (!this.canFireAt(entity, target)) return Infinity;
            if (isIndirectDef) {
                const tPos = target.getComponent?.(TransformComponent);
                if (tPos) {
                    if (hasFriendlyOrNeutralTownInPatch(entity, tPos.x, tPos.y, safetyRadiusPx, this.targets, this.world)) {
                        return Infinity;
                    }
                    if (salvo && !meetsSalvoGroupThreshold(entity, tPos.x, tPos.y, salvo, this.targets, tileSize, this.world)) {
                        return Infinity;
                    }
                }
            }
            return cost;
        });
    }

    /**
     * Step a few tiles laterally when the only nearby enemy is blocked by a
     * building, wall, or cliff, unless the unit's stance is `hold` (C22).
     */
    repositionForLineOfFire(entity, combat, speedThresholdPx = this.combatRules?.movingSpeedThresholdPx ?? 2) {
        if (hasActiveWireMissile(this.getProjectileSystem(), entity.id)) return false;
        const movement = entity.getComponent(MovementComponent);
        if (!movement || movement.movementClass === "air") return false;
        const command = entity.getComponent(CommandComponent);
        if (!canChaseInStance(stanceOf(entity))) return false;
        if (command?.currentCommand && command.currentCommand !== "guard") return false;
        if (movement.isMoving) return false;
        combat.repositioning = false;

        const now = combat.simNow();
        if (now < (combat.nextRepositionTime || 0)) return false;

        const obsLookup = this.getObstacleLookup();
        const tileMap = this.tileMap;
        const tileSize = tileMap?.tileSize ?? this.getProjectileSystem()?.tileSize ?? 48;
        const transform = entity.getComponent(TransformComponent);
        if (!transform) return false;

        if (!this.targets) this.targets = new TargetGrid(this.world.entities);
        const side = sideOf(entity);
        const myTeamKey = teamKeyForSide(side, this.world);
        const canSee = typeof this.world?.canSeeEntity === "function";
        const statBonus = maxPossibleRangefinderBonusPx(entity, { world: this.world, tileSize, speedThresholdPx })
            + maxPossibleSoldierRangeBonusPx(entity, { world: this.world, tileMap: this.tileMap, tileSize });
        const searchRadius = combat.range + statBonus + tileSize * 1.5;

        const blockedEnemy = this.targets.bestEnemy(side, transform.x, transform.y, searchRadius, (target, distance) => {
            if (canSee && !this.world.canSeeEntity(side, target)) return Infinity;
            if (!canAutoTargetInStance(entity, target, now)) return Infinity;
            const cost = targetCost(entity, target, Math.min(distance, combat.range));
            if (!Number.isFinite(cost)) return Infinity;
            const tPos = target.getComponent(TransformComponent);
            if (!tPos) return Infinity;
            const obs = traceDirectFireObstacle({
                startX: transform.x,
                startY: transform.y,
                endX: tPos.x,
                endY: tPos.y,
                attacker: entity,
                target,
                tileMap,
                world: this.world,
                obstacleLookup: obsLookup,
                checkWoods: false,
                tileSize
            });
            if (!obs) return Infinity;
            if (obs.kind === "wall" && obs.blocker && myTeamKey !== null && teamKeyForSide(sideOf(obs.blocker), this.world) === myTeamKey) return Infinity;
            return cost;
        });

        combat.nextRepositionTime = now + REPOSITION_INTERVAL_MS;
        if (!blockedEnemy) return false;

        const tPos = blockedEnemy.getComponent(TransformComponent);
        if (!tPos) return false;
        const targetBounds = { x: tPos.x, y: tPos.y, ...halfSize(blockedEnemy) };
        const startTx = Math.floor(transform.x / tileSize);
        const startTy = Math.floor(transform.y / tileSize);
        const sysVer = this.world?._systemsVersion ?? -1;
        if (this._cachedSysVer !== sysVer) {
            this._cachedSysVer = sysVer;
            this._hasPathfinder = Boolean(this.world?.systems?.some((s) => s && (s.planner || s.constructor?.name === "PathfindingSystem")));
        }
        const hasPathfinder = this._hasPathfinder;

        const isInsideObstacle = (tx, ty, x, y) => {
            const entries = obsLookup?.byTile?.get(packTileKey(tx, ty));
            if (!entries) return false;
            for (let i = 0; i < entries.length; i++) {
                const e = entries[i];
                if (x >= e.minX && x <= e.maxX && y >= e.minY && y <= e.maxY) return true;
            }
            return false;
        };

        const passes = hasPathfinder ? [true, false] : [true];
        for (const requireClearLeg of passes) {
            for (let i = 0; i < REPOSITION_OFFSETS.length; i++) {
                const { dx, dy } = REPOSITION_OFFSETS[i];
                const candTx = startTx + dx;
                const candTy = startTy + dy;
                if (tileMap) {
                    if (!tileMap.inBounds(candTx, candTy)) continue;
                    if (!tileMap.isPassable(candTx, candTy, movement.movementClass)) continue;
                    if (typeof tileMap.getBuildingAt === "function" && tileMap.getBuildingAt(candTx, candTy)) continue;
                }
                const candX = (candTx + 0.5) * tileSize;
                const candY = (candTy + 0.5) * tileSize;
                if (isInsideObstacle(candTx, candTy, candX, candY)) continue;

                const dist = distanceToEdge(candX, candY, targetBounds);
                if (dist > combat.range || dist < combat.minRange) continue;

                const blocked = traceDirectFireObstacle({
                    startX: candX,
                    startY: candY,
                    endX: tPos.x,
                    endY: tPos.y,
                    attacker: entity,
                    target: blockedEnemy,
                    tileMap,
                    world: this.world,
                    obstacleLookup: obsLookup,
                    checkWoods: false,
                    tileSize
                });
                if (blocked !== null) continue;

                if (requireClearLeg) {
                    const legBlocked = traceDirectFireObstacle({
                        startX: transform.x,
                        startY: transform.y,
                        endX: candX,
                        endY: candY,
                        attacker: entity,
                        target: blockedEnemy,
                        tileMap,
                        world: this.world,
                        obstacleLookup: obsLookup,
                        checkWoods: false,
                        tileSize
                    });
                    if (legBlocked !== null) continue;
                }

                movement.setTarget(candX, candY);
                combat.repositioning = true;
                const ai = entity.getComponent(AIComponent);
                if (ai && (ai.behaviorType === "guard" || ai.behaviorType === "idle")) {
                    ai.setPost({ x: candX, y: candY });
                }
                return true;
            }
        }
        return false;
    }

    _startSalvo(entity, combat, building, centerX, centerY, salvo, now) {
        building.salvoRemaining = salvo.shots;
        building.salvoCenterX = centerX;
        building.salvoCenterY = centerY;
        building.salvoNextShotMs = now;
        combat.lastAttackTime = now;
        this.world?.stealthSystem?.notifyEntityFired(entity);
        this._stepSalvoFire(entity, combat, building, salvo, now);
    }

    _stepSalvoFire(entity, combat, building, salvoOverride = null, nowOverride = null) {
        const salvo = salvoOverride ?? getWeaponSalvo(combat.weapon);
        if (!salvo) {
            building.salvoRemaining = 0;
            return;
        }
        const projectiles = this.getProjectileSystem();
        const tileSize = projectiles?.tileSize ?? this.tileMap?.tileSize ?? 48;
        const radioSpot = getRadioSpotterTightening(
            entity,
            { x: building.salvoCenterX, y: building.salvoCenterY },
            { world: this.world, tileMap: this.tileMap, tileSize }
        );
        const spreadR = ((salvo.spreadTiles * tileSize) / 2) * radioSpot.dispersionMultiplier;
        const intervalMs = Math.max(0, Math.round(salvo.intervalSeconds * 1000));
        const now = nowOverride ?? combat.simNow();
        let fired = 0;
        while (building.salvoRemaining > 0 && now >= building.salvoNextShotMs && fired < 8) {
            const angle = (this.world?.nextRandom ? this.world.nextRandom() : 0) * Math.PI * 2;
            const rad = Math.sqrt(this.world?.nextRandom ? this.world.nextRandom() : 0) * spreadR;
            const tx = building.salvoCenterX + Math.cos(angle) * rad;
            const ty = building.salvoCenterY + Math.sin(angle) * rad;
            projectiles?.fireAtPoint?.(entity, tx, ty, combat);
            building.salvoRemaining--;
            building.salvoNextShotMs += Math.max(1, intervalMs);
            fired++;
        }
    }

    performAttack(attacker, target, options = {}) {
        const combat = attacker.getComponent(CombatComponent);
        const building = attacker.getComponent(BuildingComponent);
        const salvo = building ? getWeaponSalvo(combat.weapon) : null;
        if (salvo && target) {
            const tPos = target.getComponent(TransformComponent);
            if (tPos) {
                this._startSalvo(attacker, combat, building, tPos.x, tPos.y, salvo, combat.simNow());
                return;
            }
        }
        combat.attack();
        recordAutoloaderShot(attacker, combat);
        attacker.getComponent(FuelComponent)?.burnShot();
        this.world?.stealthSystem?.notifyEntityFired(attacker);
        const attackerUnit = attacker.getComponent(UnitComponent);
        if (attackerUnit) {
            attackerUnit.lastCombatMs = this.world?.simTimeMs ?? combat.simNow();
        }
        const projectiles = this.getProjectileSystem();
        const tileSize = projectiles?.tileSize ?? 48;
        checkVolatileMisfire(this.world, attacker, tileSize);
        if (!attacker.active) return;
        if (projectiles) {
            projectiles.fire(attacker, target, combat, options);
            return;
        }
        const health = target.getComponent(HealthComponent);
        const flank = directionalArmourMultiplier({ attacker }, target, this.combatRules);
        const { damagePermille } = getUnitCombatModifiers(attacker, this.combatRules?.veterancy);
        const damage = health.takeDamage(
            hitOn(combat, target, (options.damageScale ?? 1) * flank.multiplier * (damagePermille / 1000), attacker),
            combat.damageType
        );
        closeHatches(target, combat.weapon, this.world?.simTimeMs ?? combat.simNow());
        if (damage > 0) {
            this.world?.stealthSystem?.notifyEntityDamaged(target);
            const nowMs = this.world?.simTimeMs ?? combat.simNow();
            const aPos = attacker.getComponent(TransformComponent);
            const tPos = target.getComponent(TransformComponent);
            recordIncomingFire(target, attacker.id, sideOf(attacker), nowMs);
            notifyOutOfReachHit({
                world: this.world,
                tileMap: this.tileMap,
                target,
                attacker,
                attackerId: attacker.id,
                attackerSide: sideOf(attacker),
                hitX: tPos?.x ?? null,
                hitY: tPos?.y ?? null,
                shotVx: aPos && tPos ? tPos.x - aPos.x : null,
                shotVy: aPos && tPos ? tPos.y - aPos.y : null,
                simTimeMs: nowMs
            });
        }
        log.debug(`Entity ${attacker.id} attacked Entity ${target.id} for ${damage} damage`);

        this.world?.emotionSystem?.recordDamage({
            attackerId: attacker.id,
            attackerSide: sideOf(attacker),
            target,
            damage,
            maxHealth: health.maxHealth,
            killed: health.isDead
        });
        this.world?.veterancySystem?.recordDamage({
            attackerId: attacker.id,
            attackerSide: sideOf(attacker),
            target,
            damage,
            maxHealth: health.maxHealth,
            killed: health.isDead
        });

        if (health.isDead) {
            log.debug(`Entity ${target.id} was destroyed`);
            target.active = false; // the World removes it at the end of this step
            detonateVolatile(this.world, target, tileSize);
        } else {
            checkVolatileCookOff(this.world, target, tileSize);
        }
    }
}

/**
 * AI System - Handles artificial intelligence behaviors
 */
export class AISystem extends System {
    constructor(world) {
        super(world);
        this.requiredComponents = [TransformComponent, AIComponent];
        this.priority = 4;
        this.targets = null;
    }
    
    update() {
        this.targets = null; // positions changed since the last step
        stepUnarmedOutOfReachReactions(this.world);
        for (const entity of this.entities) {
            if (!entity.active) continue;
            
            const ai = entity.getComponent(AIComponent);
            
            if (!ai.shouldThink()) continue;
            // Out of fuel, or on the way to get some, or running in panic (EM04)
            if (!hasPower(entity) || entity.getComponent(CommandComponent)?.currentCommand === REFUEL_COMMAND) continue;
            if (isUnitPanicking(entity, this.world?.simTimeMs ?? 0)) continue;
            if (entity.getComponent("TransportComponent")?.sortie) continue; // its soldiers are out (U48)
            if (isStepping(entity)) continue; // a few steps for its team (U53)
            
            ai.think();
            if (this.followsOrders(entity, ai)) continue;
            if (this.attackMoves(entity, ai)) continue;
            if (stepOutOfReachReaction(entity, this.world)) continue;
            this.updateBehavior(entity);
        }
    }
    
    /**
     * Someone who was sent somewhere goes there first, then guards that place. After an ordered
     * attack they stay where it ended. Without this they would walk back to where they were made.
     */
    followsOrders(entity, ai) {
        if (ai.isOnOrders && entity.getComponent(MovementComponent)?.isMoving) return true;
        if (isInGroupOrder(entity)) { // a convoy or scouts (U50): who leads them says where they go, and they never walk back
            ai.setPost(entity.getComponent(TransformComponent));
            ai.trailId = null;
            return true;
        }
        const orders = entity.getComponent(CommandComponent);
        if (orders?.currentCommand === "attack" && orders.commandTarget?.targetId) {
            ai.setPost(entity.getComponent(TransformComponent));
            ai.isOnOrders = false;
            ai.trailId = null;
            return true;
        }
        if (orders?.currentCommand === "patrol" && entity.getComponent(MovementComponent)?.isMoving && !Array.isArray(ai.patrolLegs)) return true;
        if (ai.isOnOrders) ai.setPost(entity.getComponent(TransformComponent));
        if (ai.isOnOrders) ai.trailId = null;
        ai.isOnOrders = false;
        return false;
    }

    /**
     * An attack order on a place: fight whatever shows up on the way, then go on.
     * On arrival the unit guards that place.
     */
    attackMoves(entity, ai) {
        const orders = entity.getComponent(CommandComponent);
        const place = orders?.currentCommand === "attack" ? orders.commandTarget : null;
        const movement = entity.getComponent(MovementComponent);
        if (!movement || !place || place.targetId !== undefined || !Number.isFinite(place.x)) return false;

        const { x, y } = entity.getComponent(TransformComponent);
        const combat = entity.getComponent(CombatComponent);
        const enemy = combat && (combat.target?.active ? combat.target : this.findNearbyEnemy(entity, ai.alertRadius, combat));
        const distance = Math.hypot(place.x - x, place.y - y);
        if (!enemy && (distance <= ATTACK_MOVE_ARRIVED_PX || (!movement.isMoving && distance <= ATTACK_MOVE_CROWD_PX))) {
            ai.behaviorType = "guard";
            ai.setPost(place);
            orders.finishCommand(this.world);
            return false;
        }
        if (combat?.target?.active) {
            if (movement.isMoving) movement.stop();
            return true;
        }
        const goal = enemy ? enemy.getComponent(TransformComponent) : place;
        if (movement.isMoving && movement.targetX === goal.x && movement.targetY === goal.y) return true;
        const now = ai.simNow();
        if (combat && now < combat.nextChaseTime) return true;
        if (combat) combat.nextChaseTime = now + CHASE_INTERVAL_MS;
        movement.setTarget(goal.x, goal.y);
        return true;
    }

    updateBehavior(entity) {
        const ai = entity.getComponent(AIComponent);
        const stance = stanceOf(entity);

        if (!canChaseInStance(stance)) {
            if (ai.behaviorType === "attack") {
                entity.getComponent(MovementComponent)?.stop();
                ai.behaviorType = "guard";
            }
            const transform = entity.getComponent(TransformComponent);
            if (transform) ai.setPost(transform);
            return;
        }

        if (ai.escortTargetId) {
            updateEscortGuard(this.world, entity, ai, entity.getComponent(CommandComponent), entity.getComponent(MovementComponent));
        }

        if (ai.behaviorType === "patrol") {
            this.handlePatrolBehavior(entity, stance);
            return;
        }
        if (!entity.hasComponent(CombatComponent)) return; // a truck for soldiers chases nobody

        if (this.waitsForSmoke(entity, ai)) return;

        if (stance === STANCES.AGGRESSIVE && !(ai.escortTargetId && this.world.escortSystem)) {
            this.handleAggressiveBehavior(entity);
            return;
        }

        this.handleLeashedBehavior(entity, stance);
    }

    /** Whoever runs after an enemy by itself stops before a wall of smoke, and goes on once it is gone (U62). */
    waitsForSmoke(entity, ai) {
        if (ai.trailId === null || entity.getComponent(CombatComponent).target?.active || smokePatchesOf(this.world).length === 0) return false;
        const at = entity.getComponent(TransformComponent);
        const movement = entity.getComponent(MovementComponent);
        const far = Math.sqrt((ai.trailX - at.x) ** 2 + (ai.trailY - at.y) ** 2);
        const step = Math.min(far, SMOKE_STOP_PX);
        if (!movement || far < 1 || isInSmoke(this.world, at)
            || !isInSmoke(this.world, { x: at.x + (ai.trailX - at.x) / far * step, y: at.y + (ai.trailY - at.y) / far * step })) return false;
        if (movement.isMoving) movement.stop();
        ai.trailUntil = Math.max(ai.trailUntil, ai.simNow() + SMOKE_WAIT_MS);
        return true;
    }

    handleAggressiveBehavior(entity) {
        const ai = entity.getComponent(AIComponent);
        const alertRadius = stanceAlertRadiusPx(ai, STANCES.AGGRESSIVE);
        const nearbyEnemy = this.findStanceEnemy(entity, alertRadius, Infinity, STANCES.AGGRESSIVE);
        const movement = entity.getComponent(MovementComponent);
        const combat = entity.getComponent(CombatComponent);

        if (nearbyEnemy) {
            ai.behaviorType = "attack";
            markTrail(ai, nearbyEnemy, ai.simNow());
            if (movement) {
                if (combat?.target && isInRange(entity, combat.target, this.world?.tileMap)) {
                    if (movement.isMoving) movement.stop();
                } else if (!combat?.target && !combat?.repositioning) {
                    const enemyTransform = nearbyEnemy.getComponent(TransformComponent);
                    movement.setTarget(enemyTransform.x, enemyTransform.y);
                }
            }
        } else if (this.followsTrail(entity, Infinity)) {
            ai.behaviorType = "attack";
        } else if (ai.behaviorType === "attack") {
            const transform = entity.getComponent(TransformComponent);
            if (transform) ai.setPost(transform);
            ai.behaviorType = "idle";
        }
    }

    handleLeashedBehavior(entity, stance = stanceOf(entity)) {
        const ai = entity.getComponent(AIComponent);
        const transform = entity.getComponent(TransformComponent);
        const movement = entity.getComponent(MovementComponent);
        const combat = entity.getComponent(CombatComponent);
        const alertRadius = stanceAlertRadiusPx(ai, stance);
        const escorts = Boolean(ai.escortTargetId) && this.world.escortSystem; // which then sends it to its place
        const leash = Math.min(stanceChaseLimitPx(ai, stance), escorts ? escorts.leashPx : Infinity);
        const hasPostLeash = stance === STANCES.RETURN_FIRE
            || ai.behaviorType !== "idle"
            || entity.hasComponent(CommandComponent);

        const dx = transform.x - ai.spawnX;
        const dy = transform.y - ai.spawnY;
        const distanceFromPost = Math.sqrt(dx * dx + dy * dy);

        if (hasPostLeash && distanceFromPost > leash && !(escorts && ai.behaviorType === "guard")) {
            ai.behaviorType = "guard";
            if (movement && (!movement.isMoving || movement.targetX !== ai.spawnX || movement.targetY !== ai.spawnY)) {
                movement.setTarget(ai.spawnX, ai.spawnY);
            }
            return;
        }

        const nearbyEnemy = this.findStanceEnemy(entity, alertRadius, hasPostLeash ? leash : Infinity, stance);
        if (nearbyEnemy) {
            ai.behaviorType = "attack";
            markTrail(ai, nearbyEnemy, ai.simNow());
            if (movement && !(combat?.target) && !combat?.repositioning) {
                const enemyTransform = nearbyEnemy.getComponent(TransformComponent);
                let tx = enemyTransform.x;
                let ty = enemyTransform.y;
                if (hasPostLeash && Number.isFinite(leash)) {
                    const ex = tx - ai.spawnX;
                    const ey = ty - ai.spawnY;
                    const eDist = Math.sqrt(ex * ex + ey * ey);
                    if (eDist > leash && eDist > 0) {
                        tx = ai.spawnX + (ex / eDist) * leash;
                        ty = ai.spawnY + (ey / eDist) * leash;
                    }
                }
                movement.setTarget(tx, ty);
            }
        } else if (this.followsTrail(entity, hasPostLeash ? leash : Infinity)) {
            ai.behaviorType = "attack";
        } else {
            if (ai.behaviorType === "attack") {
                ai.behaviorType = "guard";
            }
            const strictPost = stance === STANCES.RETURN_FIRE
                || entity.getComponent(CommandComponent)?.currentCommand === "guard";
            if (!escorts && strictPost && hasPostLeash && ai.behaviorType === "guard" && movement) {
                const arrival = movement.arrivalDistance ?? 5;
                if (distanceFromPost > arrival && (!movement.isMoving || movement.targetX !== ai.spawnX || movement.targetY !== ai.spawnY)) {
                    movement.setTarget(ai.spawnX, ai.spawnY);
                }
            }
        }
    }

    /** Go on to where the enemy was last seen, up to `leash` from the post. False when there is no such place, or it has been there. */
    followsTrail(entity, leash) {
        const ai = entity.getComponent(AIComponent);
        const movement = entity.getComponent(MovementComponent);
        if (ai.trailId === null || !movement) return false;
        const { trailX: x, trailY: y } = ai;
        const at = entity.getComponent(TransformComponent);
        if (entity.getComponent(CombatComponent)?.repositioning) return true; // it is moving to a clear line of fire
        const isOnTheWay = movement.isMoving && movement.targetX === x && movement.targetY === y;
        if (!this.world.getEntityById(ai.trailId)?.active
            || (!isOnTheWay && ai.simNow() > ai.trailUntil)
            || Math.hypot(x - at.x, y - at.y) <= ATTACK_MOVE_ARRIVED_PX
            || Math.hypot(x - ai.spawnX, y - ai.spawnY) > leash) {
            ai.trailId = null;
            return false;
        }
        if (!isOnTheWay) movement.setTarget(x, y);
        return true;
    }

    handleIdleBehavior(entity) {
        this.handleLeashedBehavior(entity, stanceOf(entity));
    }

    handleGuardBehavior(entity) {
        this.handleLeashedBehavior(entity, stanceOf(entity));
    }

    handlePatrolBehavior(entity, stance = stanceOf(entity)) {
        const ai = entity.getComponent(AIComponent);
        const orders = entity.getComponent(CommandComponent);
        const movement = entity.getComponent(MovementComponent);
        const combat = entity.getComponent(CombatComponent);
        if (Array.isArray(ai?.patrolLegs) && ai.patrolLegs.length >= 2) {
            // Look for enemies within stance alert range while patrolling.
            const alertRadius = stanceAlertRadiusPx(ai, stance);
            const nearbyEnemy = alertRadius > 0 && combat
                ? this.findStanceEnemy(entity, alertRadius, Infinity, stance)
                : null;
            if (nearbyEnemy && distanceFromPatrol(ai, nearbyEnemy.getComponent(TransformComponent)) <= stanceChaseLimitPx(ai, stance)) {
                markTrail(ai, nearbyEnemy, ai.simNow());
                if (movement && !combat?.target && !combat?.repositioning) {
                    const ePos = nearbyEnemy.getComponent(TransformComponent);
                    if (ePos) movement.setTarget(ePos.x, ePos.y);
                }
                return;
            }
            if (ai.patrolWaitUntil > ai.simNow()) { // for a carrier of this patrol that has its soldiers out (U48)
                if (movement?.isMoving) movement.stop();
                return;
            }
            advancePatrolStep(entity, ai, orders, movement, combat);
            return;
        }
        if (stance === STANCES.AGGRESSIVE) {
            this.handleAggressiveBehavior(entity);
            return;
        }
        this.handleLeashedBehavior(entity, stance);
    }

    handleAttackBehavior(entity) {
        const stance = stanceOf(entity);
        if (stance === STANCES.AGGRESSIVE) {
            this.handleAggressiveBehavior(entity);
            return;
        }
        this.handleLeashedBehavior(entity, stance);
    }

    /** The nearest eligible enemy within `radius` pixels honoring visibility, stance, walls, and leash. */
    findStanceEnemy(entity, radius, maxLeash = Infinity, stance = stanceOf(entity)) {
        if (radius <= 0) return null;
        const ai = entity.getComponent(AIComponent);
        const combat = entity.getComponent(CombatComponent);
        const now = this.world?.simTimeMs ?? combat?.simNow?.() ?? 0;
        if (stance === STANCES.RETURN_FIRE && !(combat?.provokedBy?.length > 0 || combat?.lastAttackerId)) {
            return null;
        }
        const { x, y } = entity.getComponent(TransformComponent);
        if (!this.targets) this.targets = new TargetGrid(this.world.entities);
        const side = sideOf(entity);
        const canSee = typeof this.world?.canSeeEntity === "function";
        const weaponRange = combat?.range ?? 0;
        return this.targets.bestEnemy(side, x, y, radius, (target, distance) => {
            if (canSee && !this.world.canSeeEntity(side, target)) return Infinity;
            if (!canAutoTargetInStance(entity, target, now)) return Infinity;
            if (combat) {
                const targetBuilding = target.getComponent(BuildingComponent);
                if (targetBuilding && (targetBuilding.isWall ?? (targetBuilding.buildingType === "wall"))) return Infinity;
                if (hitOn(combat, target) <= 0) return Infinity;
            }
            if (Number.isFinite(maxLeash) && ai) {
                const tPos = target.getComponent(TransformComponent);
                if (!tPos) return Infinity;
                const postDist = distanceToEdge(ai.spawnX, ai.spawnY, { x: tPos.x, y: tPos.y, ...halfSize(target) });
                if (postDist > maxLeash + weaponRange) return Infinity;
            }
            return distance;
        });
    }
    
    /** The nearest enemy within `radius` pixels, or null. With `combat`, only one that its weapons can hurt. */
    findNearbyEnemy(entity, radius, combat = null) {
        const { x, y } = entity.getComponent(TransformComponent);
        if (!this.targets) this.targets = new TargetGrid(this.world.entities);
        const side = sideOf(entity);
        const canSee = typeof this.world?.canSeeEntity === "function";
        return this.targets.bestEnemy(
            side,
            x,
            y,
            radius,
            canSee || combat
                ? (target, distance) => {
                    if (canSee && !this.world.canSeeEntity(side, target)) return Infinity;
                    if (combat) {
                        const targetBuilding = target.getComponent(BuildingComponent);
                        if (targetBuilding && (targetBuilding.isWall ?? (targetBuilding.buildingType === "wall"))) return Infinity;
                        if (hitOn(combat, target) <= 0) return Infinity;
                    }
                    return distance;
                }
                : undefined
        );
    }
}