/**
 * Drives vehicle, ship, aircraft, and train animations strictly from match state
 * and simulation time (U34), mirroring `InfantryLookSystem`.
 *
 * - Only reads simulation state; never mutates ECS gameplay components.
 * - Culls off-screen units and snaps cleanly on re-entry without jumping phase.
 * - Keeps C15 split-turret hulls on `idle`/`move` while turrets play `fire`.
 * - Plays vehicle `death` animations briefly before `WreckLookSystem` reveals
 *   the C06 burnt hulk, and plays builder `deploy` animations after `mcv:deployed`.
 * - Reserves `load`, `tool`, and `hose` child layer slots for EC36.
 */

import * as PIXI from "pixi.js";
import {
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    SpriteComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../ecs/Component.js";
import { HarvesterComponent } from "../ecs/ResourceComponents.js";
import { MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import { MetalTruckComponent } from "../ecs/economy/MetalTruckSystem.js";
import { TrainCarComponent, TrainComponent } from "../ecs/economy/TransportSystem.js";
import { AIR_STATES, AircraftComponent } from "../ecs/air/AirUnits.js";
import { isOnAirfield, liftOf } from "../ecs/air/flightHeight.js";
import { System } from "../ecs/System.js";
import { AtlasSprite } from "./AtlasSprite.js";
import { STANDING_LAYER, footOf } from "./StandingLayerSystem.js";
import {
    VEHICLE_DEATH_FADE_MS,
    VEHICLE_DEATH_MS,
    VEHICLE_DEPLOY_MS,
    VEHICLE_EXTRA_LAYERS,
    advanceVehicleMotion,
    cameraViewBounds,
    isPointInView,
    startVehicleMotion,
    vehicleMotionPicture
} from "./vehicleMotion.js";

export { VEHICLE_EXTRA_LAYERS };

const MAX_TRANSIENTS = 60;
const MAX_REMOVED_BUILDERS = 8;
const WRECK_REVEAL_DELAY_MS = 320;

/**
 * Maintain deterministic EC36 child layer ordering on a vehicle hull sprite:
 * `teamLayer` (bottom) -> `load` -> `tool` -> `hose` -> `turretSprites` (top).
 */
function reorderVehicleChildren(hullSprite) {
    if (!hullSprite || !Array.isArray(hullSprite.children)) return;
    if (typeof hullSprite.setChildIndex !== "function") return;
    let idx = 0;
    const place = (child) => {
        if (!child || child.parent !== hullSprite) return;
        const maxIdx = Math.max(0, hullSprite.children.length - 1);
        hullSprite.setChildIndex(child, Math.min(idx, maxIdx));
        idx++;
    };
    if (hullSprite.teamLayer) place(hullSprite.teamLayer);
    if (hullSprite.workLayers) {
        for (const slot of VEHICLE_EXTRA_LAYERS) {
            place(hullSprite.workLayers[slot]);
        }
    }
    if (Array.isArray(hullSprite.turretSprites)) {
        for (const turret of hullSprite.turretSprites) place(turret);
    }
}

/** Attach an optional EC36 layer (`load`, `tool`, or `hose`) to a vehicle hull sprite. */
export function attachWorkLayer(hullSprite, slot, layerSprite) {
    if (!hullSprite || !layerSprite || !VEHICLE_EXTRA_LAYERS.includes(slot)) return null;
    hullSprite.workLayers ??= {};
    const prev = hullSprite.workLayers[slot];
    if (prev && prev !== layerSprite) {
        if (prev.parent === hullSprite) hullSprite.removeChild(prev);
        prev.destroy?.({ children: true, texture: false });
    }
    hullSprite.allowChildren = true;
    if (layerSprite.parent !== hullSprite) hullSprite.addChild(layerSprite);
    hullSprite.workLayers[slot] = layerSprite;
    reorderVehicleChildren(hullSprite);
    return layerSprite;
}

/** Detach and optionally destroy an EC36 layer slot from a vehicle hull sprite. */
export function detachWorkLayer(hullSprite, slot, { destroy = false } = {}) {
    const prev = hullSprite?.workLayers?.[slot];
    if (!prev) return null;
    if (prev.parent === hullSprite) hullSprite.removeChild(prev);
    delete hullSprite.workLayers[slot];
    if (destroy) prev.destroy?.({ children: true, texture: false });
    return prev;
}

/** Keep attached EC36 work layers aligned with the hull heading and hidden on death. */
export function syncWorkLayers(hullSprite, motion) {
    if (!hullSprite?.workLayers) return;
    const hideForDeath = hullSprite.animation === "death";
    for (const slot of VEHICLE_EXTRA_LAYERS) {
        const layer = hullSprite.workLayers[slot];
        if (!layer) continue;
        if (hideForDeath) {
            layer.visible = false;
            continue;
        }
        if (layer instanceof AtlasSprite && Number.isFinite(motion?.heading)) {
            layer.setHeading(motion.heading);
        }
        if (typeof layer.onWorkState === "function") {
            layer.onWorkState(motion);
        }
    }
}

function readEntityWorkState(entity, sprite, now, unpackUntilMs, world) {
    const movement = entity.getComponent(MovementComponent);
    const velocity = entity.getComponent(VelocityComponent);
    const combat = entity.getComponent(CombatComponent);
    const cmd = entity.getComponent(CommandComponent);
    const harvester = entity.getComponent(HarvesterComponent);
    const mine = entity.getComponent(MobileMineComponent);
    const truck = entity.getComponent(MetalTruckComponent);
    const air = entity.getComponent(AircraftComponent);
    const train = entity.getComponent(TrainComponent) ?? entity.getComponent(TrainCarComponent);

    const isAir = movement?.movementClass === "air" || Boolean(air) || Boolean(sprite.spriteDef?.isAir);
    const parkedAir = isAir && (
        air
            ? (air.state === AIR_STATES.PARKED || air.state === AIR_STATES.REARMING)
            : isOnAirfield(entity, world, now)
    );

    const pace = movement ? Math.abs(movement.pace || 0) : 0;
    const velSpeed = velocity ? Math.hypot(velocity.vx || 0, velocity.vy || 0) : 0;
    const currentPacePxS = Math.max(pace, velSpeed);
    const explicitStopped = train
        ? !train.moving
        : (parkedAir || Boolean(mine?.unpacked) || (movement ? (!movement.isMoving && currentPacePxS < 2) : true));
    const explicitMoving = train
        ? Boolean(train.moving)
        : Boolean(movement?.isMoving || (air && air.state === AIR_STATES.FLYING));

    const harvesting = harvester?.state === "harvesting"
        || Boolean(mine?.unpacked && mine.state === "unpacked" && !mine.isFull());
    const deploying = cmd?.currentCommand === "deploy" || (unpackUntilMs > now);

    let loadShare = 0;
    let cargoType = null;
    let workStep = "idle";
    if (harvester) {
        loadShare = harvester.maxCapacity > 0 ? harvester.currentLoad / harvester.maxCapacity : 0;
        cargoType = harvester.carriedResourceType || harvester.resourceTypes?.[0] || "crystal";
        workStep = harvester.state || "idle";
    } else if (truck) {
        loadShare = truck.maxCapacity > 0 ? truck.currentLoad / truck.maxCapacity : 0;
        cargoType = truck.carriedResourceType || null;
        workStep = truck.state || "idle";
    } else if (mine) {
        loadShare = mine.storeCapacity > 0 ? mine.storedAmount / mine.storeCapacity : 0;
        cargoType = mine.resourceType || null;
        workStep = mine.state || "mobile";
    } else if (train) {
        workStep = train.moving ? "moving" : "station";
    } else if (deploying) {
        workStep = "deploying";
    } else if (explicitMoving) {
        workStep = "moving";
    }

    return {
        isAir,
        parkedAir,
        explicitStopped,
        explicitMoving,
        currentPacePxS,
        refSpeedPxS: movement?.speed || air?.speed || 150,
        navWidth: movement?.navWidth || 1,
        harvesting,
        deploying,
        shotAt: combat?.lastAttackTime > 0 ? combat.lastAttackTime : -Infinity,
        hasSplitTurret: Boolean(sprite.turretSprites?.length > 0),
        loadShare,
        cargoType,
        workStep
    };
}

export class VehicleLookSystem extends System {
    constructor(world, {
        application,
        textures = null,
        camera = null,
        isOnFoot = () => false,
        unitDefs = null,
        wreckLooks = null
    }) {
        super(world);
        this.priority = 9.5; // alongside InfantryLookSystem and BuildingLookSystem, before RenderingSystem
        Object.assign(this, { application, textures, camera, isOnFoot, unitDefs, wreckLooks });
        this.vehicles = new Map(); // entity -> { sprite, motion, unpackUntilMs }
        this.transients = []; // { sprite, kind, start, durationMs, fadeMs }
        this.recentDeathVisuals = new Map(); // entityId -> startMs
        this.recentRemovedBuilders = new Map(); // entityId -> snapshot
        this.stepMs = 0;
        this.stats = { rendered: 0, culledOffScreen: 0 };
        this.couplerGraphics = typeof PIXI?.Graphics === "function" ? new PIXI.Graphics() : null;
        if (this.couplerGraphics) {
            this.couplerGraphics.label = "train-couplers";
            this.couplerGraphics.eventMode = "none";
            this.application?.addToLayer?.(this.couplerGraphics, STANDING_LAYER);
        }
    }

    matchesEntity(entity) {
        const unit = entity.getComponent(UnitComponent);
        return Boolean(unit)
            && !this.isOnFoot(unit.unitType)
            && entity.hasComponent(TransformComponent)
            && entity.hasComponent(SpriteComponent);
    }

    onEntityRemoved(entity) {
        const entry = this.vehicles.get(entity);
        this.vehicles.delete(entity);
        const now = this.world?.simTimeMs ?? 0;
        const transform = entity.getComponent(TransformComponent);
        const sprite = entry?.sprite ?? entity.getComponent(SpriteComponent)?.sprite;
        if (!(sprite instanceof AtlasSprite) || !transform) return;

        const heading = entry?.motion?.heading ?? transform.rotation;
        const x = entry?.motion?.x ?? transform.x;
        const y = entry?.motion?.y ?? transform.y;
        const health = entity.getComponent(HealthComponent);

        if (health?.isDead) {
            if (sprite.frameCount("death") > 0 && isPointInView(cameraViewBounds(this.camera), x, y)) {
                this._spawnTransient({
                    spriteDef: sprite.spriteDef,
                    frameTextures: sprite.frameTextures,
                    teamColor: sprite.teamColor,
                    animation: "death",
                    heading,
                    x,
                    y: y - liftOf(entity),
                    scaleX: transform.scaleX * sprite.displayScale,
                    scaleY: transform.scaleY * sprite.displayScale,
                    zIndex: Math.round(footOf(entity)),
                    start: now,
                    durationMs: VEHICLE_DEATH_MS,
                    fadeMs: VEHICLE_DEATH_FADE_MS
                });
                this.recentDeathVisuals.set(entity.id, now);
                if (this.recentDeathVisuals.size > MAX_TRANSIENTS) {
                    const oldest = this.recentDeathVisuals.keys().next().value;
                    this.recentDeathVisuals.delete(oldest);
                }
            }
            return;
        }

        const unit = entity.getComponent(UnitComponent);
        if (unit?.isBuilder && sprite.frameCount("deploy") > 0) {
            this.recentRemovedBuilders.set(entity.id, {
                spriteDef: sprite.spriteDef,
                frameTextures: sprite.frameTextures,
                teamColor: sprite.teamColor,
                heading,
                x,
                y,
                scaleX: transform.scaleX * sprite.displayScale,
                scaleY: transform.scaleY * sprite.displayScale,
                zIndex: Math.round(footOf(entity))
            });
            while (this.recentRemovedBuilders.size > MAX_REMOVED_BUILDERS) {
                const oldest = this.recentRemovedBuilders.keys().next().value;
                this.recentRemovedBuilders.delete(oldest);
            }
        }
    }

    _spawnTransient({ spriteDef, frameTextures, teamColor, animation, heading, x, y, scaleX, scaleY, zIndex, start, durationMs, fadeMs }) {
        const transient = new AtlasSprite(spriteDef, frameTextures, { animation, teamColor });
        transient.setHeading(heading);
        transient.showFrame(animation, 0);
        transient.position.set(x, y);
        transient.scale.set(scaleX, scaleY);
        transient.zIndex = zIndex;
        transient.eventMode = "none";
        this.application?.addToLayer?.(transient, STANDING_LAYER);
        this.transients.push({ sprite: transient, animation, start, durationMs, fadeMs });
        while (this.transients.length > MAX_TRANSIENTS) {
            this.transients.shift().sprite.destroy?.({ children: true, texture: false });
        }
        return transient;
    }

    /** Hook for `UnitDeathSystem.onUnitDeath`: delays C06 wreck reveal while the death sheet plays. */
    notifyUnitDeath(death) {
        if (!death || death.isInfantry || !death.entity || !death.wreckEntity) return;
        const sprite = this.vehicles.get(death.entity)?.sprite ?? death.entity.getComponent(SpriteComponent)?.sprite;
        if (sprite instanceof AtlasSprite && sprite.frameCount("death") > 0 && isPointInView(cameraViewBounds(this.camera), death.x, death.y)) {
            this.wreckLooks?.delayWreck?.(death.wreckEntity, WRECK_REVEAL_DELAY_MS);
        }
    }

    /** Hook for `MatchEconomy.onDeployed`: plays deploy animations for MCVs and unpacking mobile mines. */
    notifyDeployed(event) {
        if (!event) return;
        const now = this.world?.simTimeMs ?? 0;
        if (event.type === "mcv:deployed" && event.oldEntityId !== undefined) {
            const snap = this.recentRemovedBuilders.get(event.oldEntityId);
            this.recentRemovedBuilders.delete(event.oldEntityId);
            if (snap && isPointInView(cameraViewBounds(this.camera), snap.x, snap.y)) {
                this._spawnTransient({
                    ...snap,
                    animation: "deploy",
                    start: now,
                    durationMs: VEHICLE_DEPLOY_MS,
                    fadeMs: 0
                });
            }
        } else if (event.type === "mobile-mine:unpacked" && event.entityId !== undefined) {
            for (const [entity, entry] of this.vehicles) {
                if (entity.id === event.entityId) {
                    entry.unpackUntilMs = now + VEHICLE_DEPLOY_MS;
                    break;
                }
            }
        }
    }

    update(deltaTime) {
        this.stepMs = deltaTime * 1000;
    }

    render(interpolation = 1) {
        super.render(interpolation);
        if (this.destroyed) return;
        const now = (this.world?.simTimeMs ?? 0) + (interpolation - 1) * this.stepMs;
        const view = cameraViewBounds(this.camera);
        let rendered = 0;
        let culledOffScreen = 0;

        for (const entity of this.entities) {
            if (!entity.active || entity.destroyed) continue;
            const spriteComp = entity.getComponent(SpriteComponent);
            const { sprite } = spriteComp;
            if (!(sprite instanceof AtlasSprite)) continue;
            const transform = entity.getComponent(TransformComponent);
            const { x, y, rotation } = transform.getInterpolated(interpolation);

            if (!isPointInView(view, transform.x, transform.y)) {
                culledOffScreen++;
                continue;
            }
            rendered++;

            let entry = this.vehicles.get(entity);
            if (!entry || entry.sprite !== sprite) {
                entry = {
                    sprite,
                    motion: startVehicleMotion({ x, y, heading: rotation, now, seed: entity.id }),
                    unpackUntilMs: entry?.unpackUntilMs ?? -Infinity
                };
                this.vehicles.set(entity, entry);
            }

            const workState = readEntityWorkState(entity, sprite, now, entry.unpackUntilMs, this.world);
            advanceVehicleMotion(entry.motion, { x, y, heading: rotation, now, ...workState });

            const { animation, frame } = vehicleMotionPicture(
                entry.motion,
                (name) => sprite.frameCount(name),
                (name) => sprite.spriteDef?.animations?.[name]?.fps ?? 8
            );
            sprite.showFrame(animation, frame);
            sprite._lookTimeMs = now;
            if (sprite.workLayers) {
                syncWorkLayers(sprite, entry.motion);
            }
        }

        this.stats.rendered = rendered;
        this.stats.culledOffScreen = culledOffScreen;
        this.renderCouplers(interpolation, view);
        this.showTransients(now);
    }

    /** Draw articulated steel coupler bars and knuckles between coupled rail cars (EC77). */
    renderCouplers(interpolation, view) {
        const g = this.couplerGraphics;
        if (!g) return;
        g.clear();
        const tileSize = 48;
        let maxZ = 0;
        let drewAny = false;
        for (const entity of this.entities) {
            if (!entity.active || entity.destroyed) continue;
            const train = entity.getComponent(TrainComponent);
            if (!train || !Array.isArray(train.carriageIds) || train.carriageIds.length === 0) continue;

            const engTr = entity.getComponent(TransformComponent);
            if (!engTr || !isPointInView(view, engTr.x, engTr.y, tileSize * 6)) continue;

            const chain = [{ entity, meta: train, lengthTiles: 1.45 }];
            for (const carId of train.carriageIds) {
                const car = this.world?.getEntityById?.(carId);
                const carMeta = car?.active ? car.getComponent(TrainCarComponent) : null;
                if (car && carMeta) {
                    chain.push({ entity: car, meta: carMeta, lengthTiles: carMeta.lengthTiles || 1.4 });
                }
            }
            if (chain.length < 2) continue;

            const anchors = chain.map(({ entity: cEnt, meta, lengthTiles }) => {
                const pos = cEnt.getComponent(TransformComponent).getInterpolated(interpolation);
                const chord = Number.isFinite(pos.rotation) ? pos.rotation : (meta.travelAngle ?? 0);
                const ux = Math.cos(chord);
                const uy = Math.sin(chord);
                const halfLenPx = (lengthTiles * tileSize) / 2;
                const z = footOf(cEnt);
                if (z > maxZ) maxZ = z;
                return {
                    front: { x: pos.x + ux * halfLenPx, y: pos.y + uy * halfLenPx },
                    rear: { x: pos.x - ux * halfLenPx, y: pos.y - uy * halfLenPx }
                };
            });

            for (let i = 1; i < anchors.length; i++) {
                const a = anchors[i - 1].rear;
                const b = anchors[i].front;
                const midX = (a.x + b.x) / 2;
                const midY = (a.y + b.y) / 2;
                g.moveTo(a.x, a.y).lineTo(b.x, b.y)
                    .stroke({ width: 6, color: 0x0f1216, alpha: 0.9, cap: "round" });
                g.moveTo(a.x, a.y).lineTo(b.x, b.y)
                    .stroke({ width: 3, color: 0x5c646d, alpha: 1, cap: "round" });
                g.circle(midX, midY, 2.5).fill({ color: 0x22262b, alpha: 1 });
                drewAny = true;
            }
        }
        g.visible = drewAny;
        if (drewAny) g.zIndex = Math.round(maxZ) + 1;
    }

    showTransients(now) {
        this.transients = this.transients.filter(({ sprite, animation, start, durationMs, fadeMs }) => {
            const age = Math.max(0, now - start);
            const total = durationMs + fadeMs;
            if (age >= total) {
                sprite.destroy?.({ children: true, texture: false });
                return false;
            }
            const count = Math.max(1, sprite.frameCount(animation));
            const share = Math.min(1, age / Math.max(1, durationMs));
            sprite.showFrame(animation, Math.min(count - 1, Math.floor(share * count)));
            sprite.alpha = fadeMs > 0 && age > durationMs
                ? Math.max(0, 1 - (age - durationMs) / fadeMs)
                : 1;
            return true;
        });
    }

    /** Keep tracked positions and active transients aligned when the map grows (LM02). */
    shiftPosition({ x = 0, y = 0 }) {
        for (const entry of this.vehicles.values()) {
            entry.motion.x += x;
            entry.motion.y += y;
        }
        for (const t of this.transients) {
            t.sprite.position.set(t.sprite.x + x, t.sprite.y + y);
        }
        for (const snap of this.recentRemovedBuilders.values()) {
            snap.x += x;
            snap.y += y;
        }
    }

    destroy() {
        for (const t of this.transients) {
            t.sprite.destroy?.({ children: true, texture: false });
        }
        this.transients.length = 0;
        this.vehicles.clear();
        this.recentDeathVisuals.clear();
        this.recentRemovedBuilders.clear();
        if (this.couplerGraphics) {
            if (this.couplerGraphics.parent) this.couplerGraphics.parent.removeChild(this.couplerGraphics);
            this.couplerGraphics.destroy?.();
            this.couplerGraphics = null;
        }
        super.destroy();
    }
}
