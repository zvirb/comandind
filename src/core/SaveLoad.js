/**
 * Versioned deterministic match save/load serialization (E06).
 *
 * Serializes the full simulation state (ECS entities & fixed-point integer
 * components, entity cross-references, `Entity.nextId`, `world.tick` /
 * `simTimeMs`, `matchState` 8-resource pools & pollution, pending
 * `CommandQueue`, optional `TileMap`, and `seed`) to JSON and restores it
 * identically so saving at tick N, loading, and continuing produces the exact
 * same simulation state hash as an uninterrupted run.
 *
 * Pure module: no DOM, PIXI, or wall-clock dependencies.
 */

import { Entity } from "../ecs/Entity.js";
import {
    AIComponent,
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    Component,
    HealthComponent,
    MovementComponent,
    SelectableComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../ecs/Component.js";
import { LinePostComponent } from "../ecs/economy/NetworkLines.js";
import { TrainComponent } from "../ecs/economy/TransportSystem.js";
import { MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import { MetalTruckComponent } from "../ecs/economy/MetalTruckSystem.js";
import { FoodHarvesterComponent } from "../ecs/economy/FoodHarvesterSystem.js";
import { BlossomTreeComponent } from "../ecs/economy/ResourceFieldSystem.js";
import { AnimalComponent, FarmComponent, HarvesterComponent, ResourceNodeComponent } from "../ecs/ResourceComponents.js";
import { RubbleComponent } from "../ecs/combat/BuildingDamageSystem.js";
import { WreckComponent } from "../ecs/combat/UnitDeathSystem.js";
import { FuelComponent, SupplySourceComponent } from "../ecs/supply/fuel.js";
import { VolatileComponent } from "../ecs/combat/volatility.js";
import { AircraftComponent } from "../ecs/air/AirUnits.js";
import { OilFireComponent } from "../ecs/combat/OilFireSystem.js";
import { EmotionComponent } from "../ecs/emotion/EmotionComponent.js";
import { CommandQueue } from "./CommandSystem.js";
import { TileMap } from "../map/TileMap.js";
import { GroundState } from "../map/GroundState.js";

export const SAVE_FORMAT_VERSION = 1;

const COMPONENT_CONSTRUCTORS = Object.freeze({
    TransformComponent,
    VelocityComponent,
    HealthComponent,
    UnitComponent,
    BuildingComponent,
    MovementComponent,
    CombatComponent,
    AIComponent,
    SelectableComponent,
    CommandComponent,
    LinePostComponent,
    TrainComponent,
    MobileMineComponent,
    MetalTruckComponent,
    FoodHarvesterComponent,
    HarvesterComponent,
    FarmComponent,
    AnimalComponent,
    ResourceNodeComponent,
    BlossomTreeComponent,
    RubbleComponent,
    WreckComponent,
    FuelComponent,
    SupplySourceComponent,
    AircraftComponent,
    VolatileComponent,
    OilFireComponent,
    EmotionComponent
});

// Visual/runtime-only fields that must never enter save JSON.
const SKIP_FIELDS = new Set([
    "entity",
    "destroyed",
    "sprite",
    "texture",
    "selectionBox",
    "healthBar"
]);

function clonePlain(value) {
    if (value === null || value === undefined) return value;
    if (typeof value === "number" || typeof value === "string" || typeof value === "boolean") {
        return value;
    }
    if (Array.isArray(value)) {
        return value.map(clonePlain);
    }
    if (typeof value === "object") {
        // Entity cross-reference (e.g. CombatComponent.target)
        if (Number.isInteger(value.id) && value.components instanceof Map) {
            return { __entityRef: value.id };
        }
        // Reference to another entity's component (e.g. HarvesterComponent.targetResourceNode)
        if (value instanceof Component) {
            return value.entity ? { __componentRef: [value.entity.id, value.constructor.name] } : null;
        }
        const out = {};
        for (const key of Object.keys(value).sort()) {
            const v = value[key];
            if (typeof v === "function" || v === undefined) continue;
            out[key] = clonePlain(v);
        }
        return out;
    }
    return undefined;
}

function serializeComponent(component) {
    const out = {};
    for (const key of Object.keys(component).sort()) {
        if (SKIP_FIELDS.has(key)) continue;
        const val = component[key];
        if (typeof val === "function" || val === undefined) continue;
        out[key] = clonePlain(val);
    }
    return out;
}

function resolveRefs(value, entityById) {
    if (value === null || value === undefined) return value;
    if (Array.isArray(value)) {
        return value.map((item) => resolveRefs(item, entityById));
    }
    if (typeof value === "object") {
        if (Object.keys(value).length === 1 && Number.isInteger(value.__entityRef)) {
            return entityById.get(value.__entityRef) || null;
        }
        if (Array.isArray(value.__componentRef)) {
            const [entityId, name] = value.__componentRef;
            return entityById.get(entityId)?.components.get(name) || null;
        }
        const out = {};
        for (const [k, v] of Object.entries(value)) {
            out[k] = resolveRefs(v, entityById);
        }
        return out;
    }
    return value;
}

function serializeEntity(entity) {
    const components = {};
    const names = Array.from(entity.components.keys()).sort();
    for (const name of names) {
        if (!(name in COMPONENT_CONSTRUCTORS)) continue;
        components[name] = serializeComponent(entity.components.get(name));
    }
    return {
        id: entity.id,
        active: Boolean(entity.active),
        creationTime: entity.creationTime ?? 0,
        lastAccessTime: entity.lastAccessTime ?? 0,
        deployed: entity.deployed !== undefined ? Boolean(entity.deployed) : undefined,
        components
    };
}

/**
 * Serialize full simulation state to a versioned JSON string.
 */
export function serializeMatch({
    world,
    match = null,
    commandSystem = null,
    commandQueue = null,
    seed = null,
    tileMap = null,
    groundState = null,
    stripMines = null,
    dieselSeeps = null,
    marineOilSeeps = null,
    bolideCraters = null,
    meta = null
} = {}) {
    if (!world) {
        throw new Error("serializeMatch requires an ECS world");
    }

    const entities = Array.from(world.entities)
        .filter((e) => e && !e.destroyed)
        .sort((a, b) => a.id - b.id)
        .map(serializeEntity);

    const projectileSystem = Array.from(world.systems ?? []).find(
        (s) => s && typeof s.fire === "function" && Number.isInteger(s.nextProjectileId)
    );
    const resolvedGround = groundState ?? tileMap?.ground ?? world?.ground ?? null;
    const queue = commandQueue || commandSystem?.queue || null;
    const payload = {
        version: SAVE_FORMAT_VERSION,
        seed: seed === null || seed === undefined ? null : Math.trunc(Number(seed)),
        world: {
            tick: Math.trunc(world.tick ?? 0),
            simTimeMs: Math.trunc(world.simTimeMs ?? 0),
            creationTime: Math.trunc(world.creationTime ?? 0),
            nextEntityId: Math.trunc(Entity.nextId),
            rngSeed: world.seed ?? null,
            rngState: world.rng ? world.rng.getState() : null,
            nextProjectileId: projectileSystem ? Math.trunc(projectileSystem.nextProjectileId) : null,
            entities
        },
        match: match ? clonePlain(match) : null,
        commandQueue: queue ? JSON.parse(queue.toJSON()) : [],
        tileMap: tileMap && typeof tileMap.toJSON === "function" ? tileMap.toJSON() : null,
        groundState: resolvedGround && typeof resolvedGround.toJSON === "function" ? resolvedGround.toJSON() : null,
        stripMines: Array.isArray(stripMines) ? clonePlain(stripMines) : [],
        dieselSeeps: Array.isArray(dieselSeeps) ? clonePlain(dieselSeeps) : [],
        marineOilSeeps: Array.isArray(marineOilSeeps) ? clonePlain(marineOilSeeps) : [],
        bolideCraters: Array.isArray(bolideCraters) ? clonePlain(bolideCraters) : [],
        meta: meta ? clonePlain(meta) : null
    };

    return JSON.stringify(payload);
}

/**
 * Parse, validate, and restore a serialized match into the provided `world`
 * (keeping its registered systems intact) and optional `commandSystem`.
 */
export function deserializeMatch(json, { world, commandSystem = null } = {}) {
    if (typeof json !== "string") {
        throw new Error("deserializeMatch expects a JSON string");
    }
    if (!world) {
        throw new Error("deserializeMatch requires a target ECS world");
    }

    const data = JSON.parse(json);
    if (!data || typeof data !== "object" || data.version !== SAVE_FORMAT_VERSION) {
        throw new Error(`Unsupported save format version: ${String(data?.version)}`);
    }
    if (!data.world || !Array.isArray(data.world.entities)) {
        throw new Error("Invalid save data: missing world.entities");
    }

    // Clear existing entities from systems & world while preserving systems themselves
    for (const entity of Array.from(world.entities)) {
        for (const system of world.systems) {
            if (!system.destroyed && system.entities.has(entity)) {
                system.removeEntity(entity);
            }
        }
        entity.destroy();
    }
    world.entities.clear();
    world.entitiesToRemove.clear();

    world.tick = Math.trunc(data.world.tick ?? 0);
    world.simTimeMs = Math.trunc(data.world.simTimeMs ?? 0);
    world.creationTime = Math.trunc(data.world.creationTime ?? 0);
    if (data.world.rngSeed !== undefined && data.world.rngSeed !== null) {
        world.seed = data.world.rngSeed;
    } else if (data.seed !== null && data.seed !== undefined) {
        world.seed = data.seed;
    }
    if (Number.isInteger(data.world.rngState) && world.rng) {
        world.rng.setState(data.world.rngState);
    }
    if (Number.isInteger(data.world.nextProjectileId)) {
        for (const system of world.systems) {
            if (system && typeof system.fire === "function" && Number.isInteger(system.nextProjectileId)) {
                system.nextProjectileId = data.world.nextProjectileId;
            }
        }
    }

    // Pass 1: recreate entities with exact original IDs and component values
    const entityById = new Map();
    const pendingRefs = [];
    let maxId = 0;

    for (const rawEntity of data.world.entities) {
        const entity = new Entity();
        entity.id = rawEntity.id;
        entity.world = world;
        entity.active = Boolean(rawEntity.active);
        entity.creationTime = rawEntity.creationTime ?? 0;
        entity.lastAccessTime = rawEntity.lastAccessTime ?? 0;
        if (rawEntity.deployed !== undefined) entity.deployed = Boolean(rawEntity.deployed);
        if (entity.id > maxId) maxId = entity.id;

        const comps = rawEntity.components || {};
        for (const [name, fields] of Object.entries(comps)) {
            const Ctor = COMPONENT_CONSTRUCTORS[name];
            if (!Ctor) continue;
            const instance = new Ctor();
            for (const [k, v] of Object.entries(fields || {})) {
                if (SKIP_FIELDS.has(k)) continue;
                instance[k] = clonePlain(v);
            }
            entity.addComponent(instance);
            pendingRefs.push(instance);
        }

        world.entities.add(entity);
        entityById.set(entity.id, entity);
    }

    // Pass 2: resolve entity cross-references (e.g. CombatComponent.target)
    for (const comp of pendingRefs) {
        for (const key of Object.keys(comp)) {
            if (SKIP_FIELDS.has(key)) continue;
            comp[key] = resolveRefs(comp[key], entityById);
        }
    }

    // Pass 3: attach restored entities to matching systems in deterministic ID order
    const ordered = Array.from(entityById.values()).sort((a, b) => a.id - b.id);
    for (const entity of ordered) {
        world.refreshEntity(entity);
    }

    // Restore Entity.nextId so newly spawned entities never collide
    Entity.nextId = Math.max(Math.trunc(data.world.nextEntityId ?? 1), maxId + 1);

    // Restore pending command queue
    const restoredQueue = CommandQueue.fromJSON(JSON.stringify(data.commandQueue || []));
    if (commandSystem) {
        commandSystem.queue = restoredQueue;
    }

    // Restore optional match state, TileMap, and sparse GroundState (M19)
    const match = data.match ? clonePlain(data.match) : null;
    const tileMap = data.tileMap ? TileMap.fromJSON(data.tileMap) : null;
    let restoredGround = null;
    if (data.groundState) {
        if (tileMap && tileMap.ground) {
            tileMap.ground.loadFromJSON(data.groundState);
            restoredGround = tileMap.ground;
        } else {
            restoredGround = GroundState.fromJSON(data.groundState, null);
        }
        if (world.ground && world.ground !== tileMap?.ground && typeof world.ground.loadFromJSON === "function") {
            world.ground.loadFromJSON(data.groundState);
        }
    } else if (tileMap?.ground) {
        restoredGround = tileMap.ground;
    }

    return {
        version: data.version,
        seed: data.seed ?? null,
        world,
        match,
        commandQueue: restoredQueue,
        tileMap,
        groundState: restoredGround,
        stripMines: Array.isArray(data.stripMines) ? clonePlain(data.stripMines) : [],
        dieselSeeps: Array.isArray(data.dieselSeeps) ? clonePlain(data.dieselSeeps) : [],
        marineOilSeeps: Array.isArray(data.marineOilSeeps) ? clonePlain(data.marineOilSeeps) : [],
        bolideCraters: Array.isArray(data.bolideCraters) ? clonePlain(data.bolideCraters) : [],
        meta: data.meta ? clonePlain(data.meta) : null
    };
}
