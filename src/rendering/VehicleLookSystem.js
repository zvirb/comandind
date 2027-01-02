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
import { resolveAnimation } from "./atlasManifest.js";
import { OreHeap } from "./oreHeap.js";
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
/** A puff of dust this often from a mine in the plain rock on top. */
const DUST_EVERY_MS = 450;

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
        if (mine.isInRock(now)) { // plain rock comes up first
            cargoType = "rock";
            loadShare = 0.3;
        }
    } else if (train) {
        workStep = train.cargoAmount > 0 ? "loaded" : train.moving ? "moving" : "station";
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
        this.onRockDug = null; // ({ id, x, y }) => dust
        this.couplerGraphics = typeof PIXI?.Graphics === "function" ? new PIXI.Graphics() : null;
        if (this.couplerGraphics) {
            this.couplerGraphics.label = "train-couplers";
            this.couplerGraphics.eventMode = "none";
            this.application?.addToLayer?.(this.couplerGraphics, STANDING_LAYER);
        }
        this.wagonOverlayGraphics = typeof PIXI?.Graphics === "function" ? new PIXI.Graphics() : null;
        if (this.wagonOverlayGraphics) {
            this.wagonOverlayGraphics.label = "train-wagon-overlays";
            this.wagonOverlayGraphics.eventMode = "none";
            this.application?.addToLayer?.(this.wagonOverlayGraphics, STANDING_LAYER);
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

    /** Mine trucks and mines show what they have on board, in the colour of the ore (M54). */
    addOreHeap(entity, sprite) {
        if (sprite.workLayers?.load) return;
        const mine = entity.getComponent(MobileMineComponent);
        if (mine ? mine.unitType === "mobile-mine" : entity.hasComponent(MetalTruckComponent)) {
            attachWorkLayer(sprite, "load", new OreHeap(mine ? "mine" : "truck"));
        }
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
                this.addOreHeap(entity, sprite);
            }

            if (entity.getComponent(MobileMineComponent)?.isInRock(now) && sprite.visible && !(now < entry.nextDustMs)) {
                entry.nextDustMs = now + DUST_EVERY_MS;
                this.onRockDug?.({ id: entity.id, x, y });
            }
            const workState = readEntityWorkState(entity, sprite, now, entry.unpackUntilMs, this.world);
            advanceVehicleMotion(entry.motion, { x, y, heading: rotation, now, ...workState });

            const { animation, frame } = vehicleMotionPicture(
                entry.motion,
                (name) => sprite.frameCount(name),
                (name) => sprite.spriteDef?.animations?.[name]?.fps ?? 8
            );
            const resolvedAnim = sprite.frameCount(animation) > 0
                ? animation
                : (animation === "move" && sprite.frameCount("moving") > 0
                    ? "moving"
                    : (animation === "idle" && sprite.frameCount("parked") > 0
                        ? "parked"
                        : resolveAnimation(sprite.spriteDef, animation)));
            const safeFrame = sprite.frameCount(resolvedAnim) > 0 ? frame % sprite.frameCount(resolvedAnim) : 0;
            sprite.showFrame(resolvedAnim, safeFrame);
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

    /** Draw articulated steel coupler bars, knuckles, and distinct EC56 typed wagon silhouettes on fallback split-half cars. */
    renderCouplers(interpolation, view) {
        const g = this.couplerGraphics;
        const wg = this.wagonOverlayGraphics;
        if (!g && !wg) return;
        g?.clear();
        wg?.clear();
        const tileSize = 48;
        let maxZ = 0;
        let drewAny = false;
        let drewOverlay = false;

        const drawWagonBody = (pos, chord, wagonKind, lengthTiles) => {
            if (!wg || !wagonKind || wagonKind === "freight" || wagonKind === "engine") return;
            const L = lengthTiles * tileSize * 0.86;
            const W = 22;
            const ux = Math.cos(chord);
            const uy = Math.sin(chord);
            const px = -uy;
            const py = ux;
            const rect = (halfL, halfW, offU = 0, offP = 0) => [
                pos.x + ux * (offU - halfL) + px * (offP - halfW), pos.y + uy * (offU - halfL) + py * (offP - halfW),
                pos.x + ux * (offU + halfL) + px * (offP - halfW), pos.y + uy * (offU + halfL) + py * (offP - halfW),
                pos.x + ux * (offU + halfL) + px * (offP + halfW), pos.y + uy * (offU + halfL) + py * (offP + halfW),
                pos.x + ux * (offU - halfL) + px * (offP + halfW), pos.y + uy * (offU - halfL) + py * (offP + halfW)
            ];
            const hL = L * 0.5;
            const hW = W * 0.5;
            // Subtle dark riveted chassis frame beneath each typed wagon body
            wg.poly(rect(hL, hW)).fill({ color: 0x1c2126, alpha: 0.96 });
            switch (wagonKind) {
                case "tank-wagon":
                case "tank": {
                    // Cylindrical dark steel diesel tank + specular highlight band + brass fill dome
                    wg.poly(rect(hL * 0.92, hW * 0.86)).fill({ color: 0x2b323a, alpha: 1 });
                    wg.poly(rect(hL * 0.88, hW * 0.34, 0, -hW * 0.24)).fill({ color: 0x626e7a, alpha: 0.85 });
                    wg.circle(pos.x + ux * (hL * 0.9), pos.y + uy * (hL * 0.9), hW * 0.72).fill({ color: 0x2b323a, alpha: 1 });
                    wg.circle(pos.x - ux * (hL * 0.9), pos.y - uy * (hL * 0.9), hW * 0.72).fill({ color: 0x2b323a, alpha: 1 });
                    wg.circle(pos.x, pos.y, 4.5).fill({ color: 0xc29e4c, alpha: 1 });
                    wg.circle(pos.x, pos.y, 2.2).fill({ color: 0x3b3526, alpha: 1 });
                    break;
                }
                case "flat-wagon":
                case "flat": {
                    // Timber deck with strapped rolled steel I-beams / copper ingots
                    wg.poly(rect(hL * 0.94, hW * 0.9)).fill({ color: 0x735d42, alpha: 1 });
                    wg.poly(rect(hL * 0.78, hW * 0.22, 0, -hW * 0.42)).fill({ color: 0x8e99a6, alpha: 1 });
                    wg.poly(rect(hL * 0.78, hW * 0.22, 0, 0)).fill({ color: 0xa2adb9, alpha: 1 });
                    wg.poly(rect(hL * 0.78, hW * 0.22, 0, hW * 0.42)).fill({ color: 0x8e99a6, alpha: 1 });
                    // Black tie-down straps
                    wg.poly(rect(1.5, hW * 0.88, -hL * 0.45)).fill({ color: 0x1b1d20, alpha: 0.9 });
                    wg.poly(rect(1.5, hW * 0.88, hL * 0.45)).fill({ color: 0x1b1d20, alpha: 0.9 });
                    break;
                }
                case "cooled-wagon":
                case "cooled": {
                    // Pale insulated ice-reefer car with twin brine hatches
                    wg.poly(rect(hL * 0.94, hW * 0.92)).fill({ color: 0xd4d9dd, alpha: 1 });
                    wg.poly(rect(hL * 0.9, hW * 0.28)).fill({ color: 0xebeff2, alpha: 0.85 });
                    wg.poly(rect(5.5, 4.5, -hL * 0.48)).fill({ color: 0x7c8791, alpha: 1 });
                    wg.poly(rect(5.5, 4.5, hL * 0.48)).fill({ color: 0x7c8791, alpha: 1 });
                    break;
                }
                case "shielded-wagon":
                case "shielded": {
                    // Lead-lined steel containment box with restrained Cherenkovite blue slit
                    wg.poly(rect(hL * 0.94, hW * 0.92)).fill({ color: 0x3b424c, alpha: 1 });
                    wg.poly(rect(hL * 0.74, hW * 0.56)).fill({ color: 0x262c34, alpha: 1 });
                    wg.poly(rect(hL * 0.58, hW * 0.22)).fill({ color: 0x4ca6e0, alpha: 0.95 });
                    wg.poly(rect(2, hW * 0.92, -hL * 0.78)).fill({ color: 0x6f7984, alpha: 0.9 });
                    wg.poly(rect(2, hW * 0.92, hL * 0.78)).fill({ color: 0x6f7984, alpha: 0.9 });
                    break;
                }
                case "tube-wagon": {
                    // Twin pressurized longitudinal steel helium tubes
                    wg.poly(rect(hL * 0.92, hW * 0.34, 0, -hW * 0.42)).fill({ color: 0x8e9aa6, alpha: 1 });
                    wg.poly(rect(hL * 0.92, hW * 0.34, 0, hW * 0.42)).fill({ color: 0x7b8894, alpha: 1 });
                    wg.poly(rect(2, hW * 0.9, -hL * 0.5)).fill({ color: 0x2e343a, alpha: 1 });
                    wg.poly(rect(2, hW * 0.9, hL * 0.5)).fill({ color: 0x2e343a, alpha: 1 });
                    break;
                }
                case "stock-wagon": {
                    // Warm slatted timber livestock wagon
                    wg.poly(rect(hL * 0.94, hW * 0.9)).fill({ color: 0x8a643d, alpha: 1 });
                    for (const off of [-0.5, 0, 0.5]) {
                        wg.poly(rect(hL * 0.88, 1.5, 0, off * hW)).fill({ color: 0x4d361f, alpha: 0.85 });
                    }
                    break;
                }
                case "open-hopper-wagon": {
                    // Dark iron ore hopper filled with ore lumps
                    wg.poly(rect(hL * 0.94, hW * 0.9)).fill({ color: 0x3b3d40, alpha: 1 });
                    wg.poly(rect(hL * 0.78, hW * 0.66)).fill({ color: 0x6e4e3d, alpha: 1 });
                    break;
                }
                case "closed-hopper-wagon": {
                    // Covered grey cement/grain hopper with twin circular roof hatches
                    wg.poly(rect(hL * 0.94, hW * 0.9)).fill({ color: 0x8e8d84, alpha: 1 });
                    wg.circle(pos.x - ux * (hL * 0.38), pos.y - uy * (hL * 0.38), 3.6).fill({ color: 0x5c5c55, alpha: 1 });
                    wg.circle(pos.x + ux * (hL * 0.38), pos.y + uy * (hL * 0.38), 3.6).fill({ color: 0x5c5c55, alpha: 1 });
                    break;
                }
                default: {
                    // Closed boxcar roof
                    wg.poly(rect(hL * 0.94, hW * 0.9)).fill({ color: 0x5d625a, alpha: 1 });
                    wg.poly(rect(hL * 0.9, hW * 0.24)).fill({ color: 0x767c72, alpha: 0.75 });
                    break;
                }
            }
            drewOverlay = true;
        };

        for (const entity of this.entities) {
            if (!entity.active || entity.destroyed) continue;
            const train = entity.getComponent(TrainComponent);
            if (!train || !Array.isArray(train.carriageIds) || train.carriageIds.length === 0) continue;

            const engTr = entity.getComponent(TransformComponent);
            if (!engTr || !isPointInView(view, engTr.x, engTr.y, tileSize * 10)) continue;

            const chain = [{ entity, meta: train, lengthTiles: 1.45, isEngine: true }];
            for (const carId of train.carriageIds) {
                const car = this.world?.getEntityById?.(carId);
                if (car?.getComponent?.(SpriteComponent)?.sprite?.visible === false) continue; // out of the player's sight
                const carMeta = car?.active ? car.getComponent(TrainCarComponent) : null;
                if (car && carMeta) {
                    chain.push({ entity: car, meta: carMeta, lengthTiles: carMeta.lengthTiles || 1.4, isEngine: false });
                }
            }
            if (chain.length < 2) continue;

            const anchors = chain.map(({ entity: cEnt, meta, lengthTiles, isEngine }) => {
                const pos = cEnt.getComponent(TransformComponent).getInterpolated(interpolation);
                const chord = Number.isFinite(pos.rotation) ? pos.rotation : (meta.travelAngle ?? 0);
                const ux = Math.cos(chord);
                const uy = Math.sin(chord);
                const sprite = cEnt.getComponent(SpriteComponent)?.sprite;
                const coupler = sprite?.spriteDef?.couplerPx;
                const halfLenPx = (lengthTiles * tileSize) / 2;
                // Offsets are in game pixels in the north-facing cell, relative to the axle midpoint.
                const anchor = (point, fallback) => {
                    const along = point ? -point.y : fallback;
                    const right = point?.x ?? 0;
                    return { x: pos.x + ux * along - uy * right, y: pos.y + uy * along + ux * right };
                };
                const z = footOf(cEnt);
                if (z > maxZ) maxZ = z;
                if (!isEngine) {
                    const usesFallback = !sprite || Boolean(sprite._trainCarHalf);
                    if (usesFallback) {
                        drawWagonBody(pos, chord, meta.wagonKind, lengthTiles);
                    }
                }
                return {
                    front: anchor(coupler?.front, halfLenPx),
                    rear: anchor(coupler?.rear, -halfLenPx)
                };
            });

            if (g) {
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
        }
        if (g) {
            g.visible = drewAny;
            if (drewAny) g.zIndex = Math.round(maxZ) + 1;
        }
        if (wg) {
            wg.visible = drewOverlay;
            if (drewOverlay) wg.zIndex = Math.round(maxZ) + 2;
        }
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
        if (this.wagonOverlayGraphics) {
            if (this.wagonOverlayGraphics.parent) this.wagonOverlayGraphics.parent.removeChild(this.wagonOverlayGraphics);
            this.wagonOverlayGraphics.destroy?.();
            this.wagonOverlayGraphics = null;
        }
        super.destroy();
    }
}
