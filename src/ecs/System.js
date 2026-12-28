import { log } from "../utils/logger.js";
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
    BuildingComponent
} from "./Component.js";
import { AtlasSprite } from "../rendering/AtlasSprite.js";
import { THREAT, areEnemies, distanceToEdge, elevationRangeBonus, halfSize, hasDirectLineOfFire, hitOn, isInRange, sideOf, targetCost, threatOf } from "./combat/targeting.js";
import { AGGRESSIVE_NOTICE, markTrail, mayOpenFire, raiseAlarm } from "./combat/stances.js";
import { buildWallLookup } from "./combat/lineOfFire.js";
import { TargetGrid } from "./combat/TargetGrid.js";
import { AnimalComponent } from "./ResourceComponents.js";
import { FuelComponent, REFUEL_COMMAND, hasPower } from "./supply/fuel.js";
import { checkVolatileCookOff, checkVolatileMisfire, detonateVolatile } from "./combat/volatility.js";
import { isUnitFleeingInPanic, isUnitPanicking } from "./emotion/panic.js";
import {
    clampAngleToArc,
    directionalArmourMultiplier,
    effectiveCooldownMs,
    isAngleWithinArc,
    stationaryRangeBonusPx,
    stepAngleTowards,
    turretScreenOffset,
    turretWorldMount,
    turnStationaryHullToward,
    wrapAngleRad
} from "./combat/turretAndFlank.js";
import { stepBraking } from "../pathfinding/Handling.js";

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
        
        // Clean up invalid entities before processing
        const invalidEntities = [];
        for (const entity of this.entities) {
            if (!entity || !entity.isValid()) {
                invalidEntities.push(entity);
            }
        }
        
        for (const entity of invalidEntities) {
            this.removeEntity(entity);
        }
        
        // Override in subclasses
    }
    
    /**
     * Render system (if needed)
     */
    render() {
        if (this.destroyed) return;
        
        // Clean up invalid entities before rendering
        const invalidEntities = [];
        for (const entity of this.entities) {
            if (!entity || !entity.isValid()) {
                invalidEntities.push(entity);
            }
        }
        
        for (const entity of invalidEntities) {
            this.removeEntity(entity);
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
        
        for (const entity of this.entities) {
            if (!entity.isValid()) continue;
            
            const transform = entity.getComponent(TransformComponent);
            const velocity = entity.getComponent(VelocityComponent);
            
            // Validate components exist
            if (!transform || !velocity) continue;
            
            // Store previous position for interpolation
            transform.storePrevious();
            
            // Apply velocity in integer fixed-point math (E01)
            const dtFp = toFixed(deltaTime);
            transform.fx += fpMul(velocity.fvx, dtFp);
            transform.fy += fpMul(velocity.fvy, dtFp);
            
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
    constructor(world, application) {
        super(world);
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
                    
                    spriteComp.sprite.x = interpolated.x;
                    spriteComp.sprite.y = interpolated.y;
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
                    spriteComp.sprite.visible = true;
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
        for (const entity of this.entities) {
            if (!entity.active) continue;
            
            const transform = entity.getComponent(TransformComponent);
            const movement = entity.getComponent(MovementComponent);
            const velocity = entity.getComponent(VelocityComponent);
            
            if (!movement.isMoving || movement.path.length === 0) {
                if (movement.braking) {
                    if (this.world?.systems?.some((s) => s.constructor?.name === "PathfindingSystem")) continue;
                    stepBraking(movement, transform, velocity, deltaTime);
                    continue;
                }
                velocity.vx = 0;
                velocity.vy = 0;
                continue;
            }
            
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
            const effectiveSpeed = typeof this.world?.getSpeedMultiplier === "function"
                ? movement.speed * this.world.getSpeedMultiplier(entity, movement, transform)
                : movement.speed;
            const speed = effectiveSpeed * deltaTime;
            velocity.vx = (dx / distance) * speed;
            velocity.vy = (dy / distance) * speed;
            
            // Update facing direction
            if (!(movement.turnRate > 0)) transform.rotation = Math.atan2(dy, dx); // else see Handling
        }
    }
}

/** How often a unit with an attack order looks again where its target went. */
const CHASE_INTERVAL_MS = 500;
/** This close to the place of an attack-move, a unit has arrived. */
const ATTACK_MOVE_ARRIVED_PX = 48;
/** And this close when it can get no further, because the others stand there. */
const ATTACK_MOVE_CROWD_PX = 192;
/** After a fight, a guard who is this close to its post stays where it is. */
const AT_POST_PX = 48;

/**
 * Combat System - Handles attacking and damage
 */
export class CombatSystem extends System {
    constructor(world, projectileSystem = null, { tileMap = null, rimRangeBonusTiles = 1, combatRules = null } = {}) {
        super(world);
        this.requiredComponents = [TransformComponent, CombatComponent];
        this.priority = 3;
        this.targets = null;
        this.projectileSystem = projectileSystem;
        this.tileMap = tileMap;
        this.rimRangeBonusTiles = rimRangeBonusTiles;
        this.combatRules = combatRules;
        this.wallLookup = null;
    }

    getWallLookup() {
        if (!this.wallLookup) {
            const tileSize = this.tileMap?.tileSize ?? this.getProjectileSystem()?.tileSize ?? 48;
            this.wallLookup = buildWallLookup(this.world, this.tileMap, tileSize);
        }
        return this.wallLookup;
    }

    canFireAt(attacker, target) {
        const tileSize = this.tileMap?.tileSize ?? this.getProjectileSystem()?.tileSize ?? 48;
        return hasDirectLineOfFire(attacker, target, {
            tileMap: this.tileMap,
            world: this.world,
            wallLookup: this.getWallLookup(),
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
        const speedThresholdPx = this.combatRules?.movingSpeedThresholdPx ?? 2;
        for (const entity of this.entities) {
            if (!entity.active) continue;
            const combat = entity.getComponent(CombatComponent);
            const building = entity.getComponent(BuildingComponent);
            // Out of fuel, or a gun without power (see PowerSystem) or still going up
            if (!hasPower(entity) || building?.powered === false || building?.constructing) {
                combat.target = null; // an attack order stays, for when it has fuel again
                continue;
            }
            // Actively fleeing units stop shooting; cornered panicking units fight back (EM04).
            if (isUnitFleeingInPanic(entity, this.world?.simTimeMs ?? 0)) {
                combat.target = null;
                continue;
            }
            const ordered = this.followAttackOrder(entity, combat, speedThresholdPx);
            if (!ordered) combat.target = mayOpenFire(entity, combat, combat.simNow()) ? this.chooseTarget(entity, combat, speedThresholdPx) : null;

            this.aimAndAttack(entity, combat, ordered, deltaTime);
        }
    }

    /**
     * Slew turret(s) or turn a casemate hull toward `combat.target` (or return to
     * rest heading when idle) and fire only when bearing, range, ammo and cooldown
     * conditions are satisfied.
     */
    aimAndAttack(entity, combat, ordered, deltaTime) {
        const transform = entity.getComponent(TransformComponent);
        if (!transform) return;
        const speedThresholdPx = this.combatRules?.movingSpeedThresholdPx ?? 2;
        const aimToleranceDeg = this.combatRules?.turretFireToleranceDeg ?? 8;
        const inRange = Boolean(combat.target?.active) && (!ordered || (isInRange(entity, combat.target, this.tileMap, this.rimRangeBonusTiles, speedThresholdPx) && this.canFireAt(entity, combat.target)));
        const cooldownMs = effectiveCooldownMs(entity, combat, speedThresholdPx);
        const now = combat.simNow();

        if (Array.isArray(combat.turrets) && combat.turrets.length > 0) {
            const tileSize = this.getProjectileSystem()?.tileSize ?? this.tileMap?.tileSize ?? 48;
            for (let i = 0; i < combat.turrets.length; i++) {
                const mount = combat.turrets[i];
                const mountPos = turretWorldMount(transform, mount, tileSize);
                const restCenter = wrapAngleRad(transform.rotation + (mount.restAngleRad || 0));
                if (combat.target?.active) {
                    const tPos = combat.target.getComponent(TransformComponent);
                    const aimRad = Math.atan2(tPos.y - mountPos.y, tPos.x - mountPos.x);
                    const clamped = clampAngleToArc(aimRad, restCenter, mount.fireArcDeg ?? 360);
                    const nextRad = stepAngleTowards(fromFixed(mount.fRotation), clamped, mount.traverseRate ?? combat.turretTraverseRate, deltaTime);
                    mount.fRotation = toFixed(nextRad);
                    const onBearing = inRange
                        && isAngleWithinArc(aimRad, restCenter, mount.fireArcDeg ?? 360)
                        && isAngleWithinArc(aimRad, nextRad, aimToleranceDeg * 2);
                    if (onBearing && (now - (mount.lastAttackTime || 0)) >= cooldownMs && combat.ammo !== 0) {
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
                if (inRange && onBearing && combat.canAttack(now, cooldownMs) && combat.ammo !== 0) {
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
            if (inRange && onBearing && combat.canAttack(now, cooldownMs) && combat.ammo !== 0) {
                this.performAttack(entity, combat.target);
            }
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
        if (target?.id !== targetId || !target.active || hitOn(combat, target) <= 0) {
            if (!command.nextCommand()) command.clearCommands();
            return false;
        }

        const inClearRange = isInRange(entity, target, this.tileMap, this.rimRangeBonusTiles, speedThresholdPx) && this.canFireAt(entity, target);
        const movement = entity.getComponent(MovementComponent);
        if (!movement) return inClearRange;
        if (inClearRange) {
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
        const canSee = typeof this.world?.canSeeEntity === "function"
            ? this.world.canSeeEntity(sideOf(entity), target)
            : true;
        // Sides first: a dead target's object may already be something else (ObjectPool)
        const keeps = target?.active
            && areEnemies(entity, target)
            && canSee
            && hitOn(combat, target) > 0
            && isInRange(entity, target, this.tileMap, this.rimRangeBonusTiles, speedThresholdPx)
            && this.canFireAt(entity, target);
        if (!keeps) return this.findTarget(entity, speedThresholdPx);
        const threat = threatOf(entity, target);
        if (threat === THREAT.DANGER || !combat.canAttack(combat.simNow(), effectiveCooldownMs(entity, combat, speedThresholdPx))) return target;
        const other = this.findTarget(entity, speedThresholdPx);
        return other && threatOf(entity, other) > threat ? other : target;
    }

    /** The enemy in range that this entity should shoot first, or null (see `targetCost`). */
    findTarget(entity, speedThresholdPx = this.combatRules?.movingSpeedThresholdPx ?? 2) {
        const { x, y } = entity.getComponent(TransformComponent);
        const { range } = entity.getComponent(CombatComponent);
        if (!this.targets) this.targets = new TargetGrid(this.world.entities);
        const side = sideOf(entity);
        const canSee = typeof this.world?.canSeeEntity === "function";
        const tileSize = this.tileMap?.tileSize || 48;
        const statBonus = stationaryRangeBonusPx(entity, tileSize, speedThresholdPx);
        let elevMaxBonus = 0;
        if (this.tileMap && this.rimRangeBonusTiles > 0 && entity.getComponent(MovementComponent)?.movementClass !== "air") {
            const elev = this.tileMap.getElevation(Math.floor(x / tileSize), Math.floor(y / tileSize));
            if (elev > 0) elevMaxBonus = this.rimRangeBonusTiles * tileSize;
        }
        const totalMaxBonus = elevMaxBonus + statBonus;
        return this.targets.bestEnemy(side, x, y, range + totalMaxBonus, (target, distance) => {
            if (canSee && !this.world.canSeeEntity(side, target)) return Infinity;
            if (elevMaxBonus > 0 && distance > range + statBonus + elevationRangeBonus(entity, target, this.tileMap, this.rimRangeBonusTiles)) {
                return Infinity;
            }
            if (!this.canFireAt(entity, target)) return Infinity;
            return targetCost(entity, target, distance);
        });
    }

    performAttack(attacker, target, options = {}) {
        const combat = attacker.getComponent(CombatComponent);
        combat.attack();
        attacker.getComponent(FuelComponent)?.burnShot();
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
        const damage = health.takeDamage(hitOn(combat, target, (options.damageScale ?? 1) * flank.multiplier), combat.damageType);
        log.debug(`Entity ${attacker.id} attacked Entity ${target.id} for ${damage} damage`);

        this.world?.emotionSystem?.recordDamage({
            attackerId: attacker.id,
            attackerSide: sideOf(attacker),
            target,
            damage,
            maxHealth: health.maxHealth,
            killed: health.isDead
        });
        if (damage > 0) raiseAlarm(this.world, target, sideOf(attacker), attacker.id, tileSize);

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
        for (const entity of this.entities) {
            if (!entity.active) continue;
            
            const ai = entity.getComponent(AIComponent);
            
            if (!ai.shouldThink()) continue;
            // Out of fuel, or on the way to get some, or running in panic (EM04)
            if (!hasPower(entity) || entity.getComponent(CommandComponent)?.currentCommand === REFUEL_COMMAND) continue;
            if (isUnitPanicking(entity, this.world?.simTimeMs ?? 0)) continue;
            
            ai.think();
            if (this.followsOrders(entity, ai)) continue;
            if (this.attackMoves(entity, ai)) continue;
            const orders = entity.getComponent(CommandComponent);
            // CombatSystem drives after an ordered target, and shoots at whatever comes into range
            if (orders?.stance === "hold" || (orders?.currentCommand === "attack" && orders.commandTarget?.targetId)) continue;
            this.updateBehavior(entity);
        }
    }
    
    /**
     * Someone who was sent somewhere goes there first, then guards that place. After an ordered
     * attack they stay where it ended. Without this they would walk back to where they were made.
     */
    followsOrders(entity, ai) {
        if (ai.isOnOrders && entity.getComponent(MovementComponent)?.isMoving) return true;
        const orders = entity.getComponent(CommandComponent);
        if (ai.isOnOrders || (orders?.currentCommand === "attack" && orders.commandTarget?.targetId)) {
            ai.setPost(entity.getComponent(TransformComponent));
            ai.trailId = null;
        }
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
            if (!orders.nextCommand()) orders.clearCommands();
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

    /** What a unit without an order does, by its stance (see combat/stances.js). */
    updateBehavior(entity) {
        const ai = entity.getComponent(AIComponent);
        const movement = entity.getComponent(MovementComponent);
        if (!movement || !["idle", "guard", "patrol", "attack"].includes(ai.behaviorType)) return;

        const at = entity.getComponent(TransformComponent);
        const combat = entity.getComponent(CombatComponent);
        const roams = entity.getComponent(CommandComponent)?.stance === "aggressive";
        const isChasing = ai.behaviorType === "attack";
        const toPost = Math.hypot(at.x - ai.spawnX, at.y - ai.spawnY);
        // Pushed or lured far away: first back, then look for enemies again
        if (!roams && !isChasing && toPost > ai.leashRadius) {
            this.goBack(ai, movement);
            return;
        }

        const enemy = this.enemyToChase(entity, ai, combat, roams);
        if (enemy) {
            ai.behaviorType = "attack";
            if (roams) ai.setPost(at); // it stays where the fight takes it
            markTrail(ai, enemy, ai.simNow());
            this.chase(movement, combat, enemy);
        } else if (this.followsTrail(entity, ai, combat, roams)) {
            ai.behaviorType = "attack";
        } else if (isChasing) {
            ai.behaviorType = "guard";
            if (roams) {
                ai.setPost(at);
                movement.stop();
            } else if (toPost > AT_POST_PX) this.goBack(ai, movement);
        }
    }

    /** The nearest enemy worth going after, or null. A guard leaves alone whom it can't reach from near its post. */
    enemyToChase(entity, ai, combat, roams) {
        if (!combat || !mayOpenFire(entity, combat, ai.simNow())) return null;
        if (roams) return this.findNearbyEnemy(entity, ai.alertRadius * AGGRESSIVE_NOTICE, combat);
        const reach = ai.alertRadius + combat.range;
        return this.findNearbyEnemy(entity, ai.alertRadius, combat, (enemy) => {
            const { x, y } = enemy.getComponent(TransformComponent);
            return distanceToEdge(ai.spawnX, ai.spawnY, { x, y, ...halfSize(enemy) }) <= reach;
        });
    }

    /** Go and look where an enemy was last seen, or where a shot came from. False when there is no such place, or nobody there. */
    followsTrail(entity, ai, combat, roams) {
        if (ai.trailId === null) return false;
        const movement = entity.getComponent(MovementComponent);
        const { trailX: x, trailY: y } = ai;
        const at = entity.getComponent(TransformComponent);
        const isOnTheWay = movement.targetX === x && movement.targetY === y;
        if (!combat || !mayOpenFire(entity, combat, ai.simNow())
            || !this.world.getEntityById(ai.trailId)?.active
            || (!isOnTheWay && ai.simNow() > ai.trailUntil)
            || (isOnTheWay && !movement.isMoving)
            || Math.hypot(x - at.x, y - at.y) <= AT_POST_PX
            || (!roams && Math.hypot(x - ai.spawnX, y - ai.spawnY) > ai.alertRadius + combat.range)) {
            ai.trailId = null;
            return false;
        }
        if (!isOnTheWay) movement.setTarget(x, y);
        return true;
    }

    /** Close in until the weapon reaches, then stand and shoot. */
    chase(movement, combat, enemy) {
        if (combat.target?.active) {
            if (movement.isMoving) movement.stop();
            return;
        }
        const { x, y } = enemy.getComponent(TransformComponent);
        if (combat.simNow() < combat.nextChaseTime || (movement.isMoving && movement.targetX === x && movement.targetY === y)) return;
        combat.nextChaseTime = combat.simNow() + CHASE_INTERVAL_MS;
        movement.setTarget(x, y);
    }

    goBack({ spawnX, spawnY }, movement) {
        if (!movement.isMoving || movement.targetX !== spawnX || movement.targetY !== spawnY) movement.setTarget(spawnX, spawnY);
    }

    /** The nearest enemy within `radius` pixels, or null. With `combat`, only one that its weapons can hurt, and no wall. */
    findNearbyEnemy(entity, radius, combat = null, accepts = null) {
        const { x, y } = entity.getComponent(TransformComponent);
        if (!this.targets) this.targets = new TargetGrid(this.world.entities);
        const side = sideOf(entity);
        const canSee = typeof this.world?.canSeeEntity === "function";
        return this.targets.bestEnemy(
            side,
            x,
            y,
            radius,
            (target, distance) => {
                if (canSee && !this.world.canSeeEntity(side, target)) return Infinity;
                // Walls are only shot on orders
                if (combat && (target.getComponent(BuildingComponent)?.isWall || hitOn(combat, target) <= 0)) return Infinity;
                return !accepts || accepts(target) ? distance : Infinity;
            }
        );
    }
}