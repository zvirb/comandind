import { Component } from "../Component.js";
import { System } from "../System.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import {
    BuildingComponent,
    HealthComponent,
    TransformComponent
} from "../Component.js";
import { loseHangar } from "../air/airfieldPlaces.js";
import { BuildingFireComponent } from "./BuildingFireSystem.js";
import { isPierBuilding } from "../building/pier.js";
import { VolatileComponent, detonateVolatile } from "./volatility.js";
import { isContainerQuay } from "../building/containerQuay.js";
import { sideOf } from "./targeting.js";

/**
 * Building damage states, burning/smoking flags, destruction explosions, and
 * rubble cleanup (C07 / DS14 / GV04).
 *
 * Pure deterministic ECS logic: no PIXI, DOM, wall-clock timers, or Math.random.
 */

export const BUILDING_DAMAGE_STATES = Object.freeze({
    INTACT: "intact",
    DAMAGED: "damaged",
    CRITICAL: "critical",
    DESTROYED: "destroyed"
});

export const DEFAULT_RUBBLE_DURATION_MS = 20000;
export const DAMAGED_THRESHOLD = 0.6;
export const CRITICAL_THRESHOLD = 0.25;

/**
 * Map a building's current health fraction (0..1) to its DS14 damage state.
 */
export function getBuildingDamageState(healthRatio) {
    if (healthRatio <= 0) return BUILDING_DAMAGE_STATES.DESTROYED;
    if (healthRatio <= CRITICAL_THRESHOLD) return BUILDING_DAMAGE_STATES.CRITICAL;
    if (healthRatio <= DAMAGED_THRESHOLD) return BUILDING_DAMAGE_STATES.DAMAGED;
    return BUILDING_DAMAGE_STATES.INTACT;
}

/** The explosion of a falling building by its longest side (DS14): `large` up to 2 tiles, `huge` from 3. */
export function getBuildingExplosionSize(footprintWidth = 48, footprintHeight = 48) {
    return Math.max(footprintWidth, footprintHeight) >= 3 * DEFAULT_TILE_SIZE ? "huge" : "large";
}

/**
 * Marker component for rubble left behind when a building is destroyed.
 */
export class RubbleComponent extends Component {
    constructor(
        buildingType = "building",
        faction = null,
        footprintWidth = 48,
        footprintHeight = 48,
        createdAtMs = 0,
        durationMs = DEFAULT_RUBBLE_DURATION_MS,
        playerId = null
    ) {
        super();
        this.buildingType = buildingType;
        this.faction = faction;
        this.playerId = playerId ?? faction;
        this.footprintWidth = footprintWidth;
        this.footprintHeight = footprintHeight;
        this.createdAtMs = createdAtMs;
        this.durationMs = durationMs;
    }
}

/**
 * Tracks building damage states (`intact` -> `damaged` -> `critical` -> `destroyed`),
 * marks burning/smoking loops for the renderer, emits destruction explosions, and
 * spawns timed rubble entities before `World.cleanupEntities()` removes dead buildings.
 */
export class BuildingDamageSystem extends System {
    constructor(
        world,
        {
            rubbleDurationMs = DEFAULT_RUBBLE_DURATION_MS,
            onStateChange = null,
            onDestroy = null
        } = {}
    ) {
        super(world);
        this.requiredComponents = [BuildingComponent, HealthComponent, TransformComponent];
        // Runs after ProjectileSystem (3.5) and before World removes inactive entities.
        this.priority = 3.7;
        this.rubbleDurationMs = rubbleDurationMs;
        this.onStateChange = typeof onStateChange === "function" ? onStateChange : null;
        this.onDestroy = typeof onDestroy === "function" ? onDestroy : null;
    }

    update() {
        if (this.destroyed) return;
        const nowMs = this.world ? this.world.simTimeMs : 0;

        for (const entity of this.entities) {
            if (!entity || entity.destroyed) continue;
            const building = entity.getComponent(BuildingComponent);
            const health = entity.getComponent(HealthComponent);
            const transform = entity.getComponent(TransformComponent);
            if (!building || !health || !transform) continue;

            const ratio = health.maxHealth > 0
                ? Math.max(0, health.currentHealth / health.maxHealth)
                : 0;
            const prevState = building.damageState || BUILDING_DAMAGE_STATES.INTACT;
            const nextState = health.isDead
                ? BUILDING_DAMAGE_STATES.DESTROYED
                : getBuildingDamageState(ratio);

            building.damageState = nextState;
            const activeFire = Boolean(entity.getComponent(BuildingFireComponent)?.onFire);
            building.smoking = activeFire
                || nextState === BUILDING_DAMAGE_STATES.DAMAGED
                || nextState === BUILDING_DAMAGE_STATES.CRITICAL;
            building.burning = activeFire || nextState === BUILDING_DAMAGE_STATES.CRITICAL;

            if (nextState !== prevState && this.onStateChange) {
                this.onStateChange({
                    entity,
                    previousState: prevState,
                    nextState,
                    x: transform.x,
                    y: transform.y,
                    buildingType: building.buildingType
                });
            }

            if (health.isDead && !building.destructionHandled) {
                const wasPier = isPierBuilding(entity) || building.buildingType === "pier-berth";
                const wasQuay = isContainerQuay(entity);
                building.destructionHandled = true;
                building.smoking = false;
                building.burning = false;
                entity.active = false;
                if (!building.constructing && !building.selling && (building.isHeadquarters || building.buildingType === "hq")) {
                    this.world?.emotionSystem?.recordHeadquartersLost?.(sideOf(entity) ?? building.faction);
                }
                loseHangar(this.world, entity);
                if (entity.hasComponent?.(VolatileComponent)) {
                    detonateVolatile(this.world, entity);
                }

                const footprintW = building.footprintWidth || 48;
                const footprintH = building.footprintHeight || 48;
                const explosionSize = getBuildingExplosionSize(footprintW, footprintH);

                let rubbleEntity = null;
                if (this.world) {
                    const wasBurning = Boolean(building.burning || entity.getComponent(BuildingFireComponent)?.onFire);
                    rubbleEntity = this.world.createEntity();
                    rubbleEntity.addComponent(new TransformComponent(transform.x, transform.y));
                    const rubbleComp = new RubbleComponent(
                        building.buildingType,
                        building.faction,
                        footprintW,
                        footprintH,
                        nowMs,
                        this.rubbleDurationMs,
                        sideOf(entity) ?? building.faction
                    );
                    if (wasBurning) rubbleComp.burning = true;
                    rubbleEntity.addComponent(rubbleComp);
                    this.world.refreshEntity(rubbleEntity);
                }

                if (wasPier) {
                    this.world?.pierSystem?.handlePierDestroyed?.(this.world, entity);
                }
                if (wasQuay) {
                    this.world?.containerQuaySystem?.handleQuayDestroyed?.(this.world, entity);
                }

                if (this.onDestroy) {
                    this.onDestroy({
                        entity,
                        rubbleEntity,
                        x: transform.x,
                        y: transform.y,
                        buildingType: building.buildingType,
                        faction: building.faction,
                        playerId: sideOf(entity) ?? building.faction,
                        explosionSize,
                        footprintWidth: footprintW,
                        footprintHeight: footprintH
                    });
                }
            }
        }

        // Expire timed rubble entities cleanly.
        if (this.world) {
            for (const entity of this.world.entities) {
                if (!entity || !entity.active) continue;
                const rubble = entity.getComponent(RubbleComponent);
                if (!rubble || rubble.durationMs <= 0) continue;
                if (nowMs - rubble.createdAtMs >= rubble.durationMs) {
                    entity.active = false;
                }
            }
        }
    }
}
