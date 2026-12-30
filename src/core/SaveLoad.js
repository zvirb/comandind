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
import { TrainCarComponent, TrainComponent } from "../ecs/economy/TransportSystem.js";
import { MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import { MetalTruckComponent } from "../ecs/economy/MetalTruckSystem.js";
import { FoodHarvesterComponent } from "../ecs/economy/FoodHarvesterSystem.js";
import { BlossomTreeComponent } from "../ecs/economy/ResourceFieldSystem.js";
import { AnimalComponent, FarmComponent, HarvesterComponent, MineComponent, ResourceNodeComponent } from "../ecs/ResourceComponents.js";
import { RubbleComponent } from "../ecs/combat/BuildingDamageSystem.js";
import { BuildingFireComponent } from "../ecs/combat/BuildingFireSystem.js";
import { PierDockComponent } from "../ecs/building/pier.js";
import { ContainerQuayComponent } from "../ecs/building/containerQuay.js";
import { WreckComponent } from "../ecs/combat/UnitDeathSystem.js";
import { FuelComponent, SupplySourceComponent } from "../ecs/supply/fuel.js";
import { CrystalBatteryComponent } from "../ecs/supply/crystalBattery.js";
import { VolatileComponent } from "../ecs/combat/volatility.js";
import { SatchelChargeComponent } from "../ecs/combat/specialistsAndHeroes.js";
import { MinefieldComponent } from "../ecs/combat/MineSystem.js";
import { AircraftComponent, HelipadComponent } from "../ecs/air/AirUnits.js";
import { CarrierDeckComponent } from "../ecs/air/CarrierSystem.js";
import { OilFireComponent } from "../ecs/combat/OilFireSystem.js";
import { EmotionComponent } from "../ecs/emotion/EmotionComponent.js";
import { TransportComponent } from "../ecs/transport/UnitTransportSystem.js";
import { ShipTurretComponent, SinkingShipComponent } from "../ecs/combat/navalCombat.js";
import { SeaDebrisComponent, ShipWreckComponent, rebuildTileMapShipWrecks } from "../ecs/combat/shipWrecks.js";
import { OffshoreRigComponent, TankerBargeComponent } from "../ecs/economy/OffshoreOilSystem.js";
import { SupplyDumpComponent } from "../ecs/economy/SupplyDumpSystem.js";
import { guardPost } from "../ecs/combat/stances.js";
import { CommandQueue } from "./CommandSystem.js";
import { restoreNeutralTowns, serializeNeutralTowns } from "../game/neutralTowns.js";
import { restoreCivilianSide, serializeCivilianSide } from "../game/civilianSide.js";
import { restoreWaveLandings, serializeWaveLandings } from "../ecs/transport/WaveLandingSystem.js";
import {
    restoreFloatingCrates,
    restoreSeaRoutes,
    serializeFloatingCrates,
    serializeSeaRoutes
} from "../ecs/economy/SeaRouteSystem.js";
import { TileMap, stampStripMineOnTileMap } from "../map/TileMap.js";
import { GroundState } from "../map/GroundState.js";
import {
    DEFAULT_ERA,
    DEFAULT_GAME_VERSION,
    FORMAT_ERROR_CODES,
    FormatDurabilityError,
    buildEnvelope,
    detectEraCrossContamination,
    normalizeCampaignMeta,
    normalizeEra,
    runMigrations,
    safeJsonParse,
    verifyEnvelopeChecksum
} from "./formatEnvelope.js";

export const SAVE_FORMAT_VERSION = 2;

const SAVE_MIGRATIONS = Object.freeze({
    1: (legacy) => {
        const era = normalizeEra(legacy.meta?.era ?? DEFAULT_ERA, { kind: "save" });
        const campaign = normalizeCampaignMeta(legacy.meta?.campaign ?? null);
        const rulesHash = legacy.meta?.rulesHash ?? null;
        const customRulesPatch = legacy.meta?.customRulesPatch ?? null;
        const stateHash = legacy.meta?.stateHash ?? null;
        return {
            ...legacy,
            version: 2,
            envelope: buildEnvelope({
                kind: "save",
                formatVersion: 2,
                gameVersion: legacy.meta?.gameVersion ?? DEFAULT_GAME_VERSION,
                era,
                campaign,
                rulesHash,
                customRulesPatch,
                stateHash,
                payload: undefined
            })
        };
    }
});

function extractSavePayload(data) {
    return {
        seed: data.seed ?? null,
        world: data.world,
        match: data.match ?? null,
        commandQueue: data.commandQueue ?? [],
        tileMap: data.tileMap ?? null,
        groundState: data.groundState ?? null,
        stripMines: data.stripMines ?? [],
        dieselSeeps: data.dieselSeeps ?? [],
        marineOilSeeps: data.marineOilSeeps ?? [],
        bolideCraters: data.bolideCraters ?? [],
        meta: data.meta ?? null,
        ...(data.pathfinding ? { pathfinding: data.pathfinding } : {}),
        ...(data.navalRepairs ? { navalRepairs: data.navalRepairs } : {})
    };
}

function collectSaveUnitIds(data) {
    const ids = [];
    const entities = data?.world?.entities;
    if (!Array.isArray(entities)) return ids;
    for (const ent of entities) {
        const unitType = ent?.components?.UnitComponent?.unitType;
        if (typeof unitType === "string") ids.push(unitType);
        const spriteId = ent?.components?.UnitComponent?.spriteId;
        if (typeof spriteId === "string") ids.push(spriteId);
        const buildingType = ent?.components?.BuildingComponent?.buildingType;
        if (typeof buildingType === "string") ids.push(buildingType);
    }
    return ids;
}

/**
 * Step a parsed save object sequentially from v1..current to SAVE_FORMAT_VERSION.
 * Rejects unknown eras, future versions, or cross-era unit/sprite contamination.
 */
export function migrateSave(rawSave) {
    const parsed = typeof rawSave === "string" ? safeJsonParse(rawSave, { kind: "save" }) : rawSave;
    const migrated = runMigrations(parsed, {
        kind: "save",
        targetVersion: SAVE_FORMAT_VERSION,
        migrations: SAVE_MIGRATIONS
    });
    if (!migrated.world || !Array.isArray(migrated.world.entities)) {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.INVALID_PAYLOAD,
            "Invalid save data: missing world.entities",
            {
                kind: "save",
                version: migrated.version,
                userMessage: "This save file is missing entity data and cannot be loaded."
            }
        );
    }
    const era = normalizeEra(migrated.envelope?.era ?? DEFAULT_ERA, { kind: "save" });
    const badIds = detectEraCrossContamination(era, collectSaveUnitIds(migrated));
    if (badIds.length > 0) {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.ERA_MISMATCH,
            `Invalid save data: ${era} save contains cross-era definitions: ${badIds.join(", ")}`,
            {
                kind: "save",
                version: migrated.version,
                details: { era, badIds },
                userMessage: `This ${era} save contains incompatible units or buildings from another era.`
            }
        );
    }
    return migrated;
}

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
    TrainCarComponent,
    MobileMineComponent,
    MetalTruckComponent,
    FoodHarvesterComponent,
    HarvesterComponent,
    FarmComponent,
    MineComponent,
    AnimalComponent,
    ResourceNodeComponent,
    BlossomTreeComponent,
    RubbleComponent,
    BuildingFireComponent,
    PierDockComponent,
    ContainerQuayComponent,
    WreckComponent,
    FuelComponent,
    CrystalBatteryComponent,
    SupplySourceComponent,
    AircraftComponent,
    HelipadComponent,
    CarrierDeckComponent,
    VolatileComponent,
    SatchelChargeComponent,
    MinefieldComponent,
    OilFireComponent,
    EmotionComponent,
    TransportComponent,
    ShipTurretComponent,
    SinkingShipComponent,
    ShipWreckComponent,
    SeaDebrisComponent,
    OffshoreRigComponent,
    TankerBargeComponent,
    SupplyDumpComponent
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
    meta = null,
    gameVersion = DEFAULT_GAME_VERSION,
    era = DEFAULT_ERA,
    campaign = null,
    rulesHash = null,
    customRulesPatch = null,
    stateHash = null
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
    const pfSystem = Array.isArray(world.systems)
        ? world.systems.find((s) => s && !s.destroyed && s.crowd && typeof s.toJSON === "function")
        : null;
    const repairOwner = Array.isArray(world.systems)
        ? world.systems.find((s) => s && !s.destroyed && s.navalRepairs && typeof s.navalRepairs.toJSON === "function")
        : null;
    const serializedRepairs = repairOwner ? repairOwner.navalRepairs.toJSON() : null;
    const navalRepairs = serializedRepairs && Object.keys(serializedRepairs.queues || {}).length > 0
        ? clonePlain(serializedRepairs)
        : null;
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
            ...(world.chemicalResidueSystem?.hasActiveState?.() ? { chemicalResidue: world.chemicalResidueSystem.toJSON() } : {}),
            ...(world.superweaponSystem?.hasActiveState?.() ? { superweapons: world.superweaponSystem.toJSON() } : {}),
            ...(world.haulageCrateSystem?.hasActiveState?.() ? { haulageCrates: world.haulageCrateSystem.toJSON() } : {}),
            entities
        },
        match: match ? {
            ...clonePlain(match),
            neutralTowns: serializeNeutralTowns(match),
            civilianSide: serializeCivilianSide(match),
            ...(serializeWaveLandings(match) ? { waveLandings: serializeWaveLandings(match) } : {}),
            ...(serializeSeaRoutes(match) ? { seaRoutes: serializeSeaRoutes(match) } : {}),
            ...(serializeFloatingCrates(match) ? { floatingCrates: serializeFloatingCrates(match) } : {})
        } : null,
        commandQueue: queue ? JSON.parse(queue.toJSON()) : [],
        tileMap: tileMap && typeof tileMap.toJSON === "function" ? tileMap.toJSON() : null,
        groundState: resolvedGround && typeof resolvedGround.toJSON === "function" ? resolvedGround.toJSON() : null,
        pathfinding: pfSystem ? clonePlain(pfSystem.toJSON()) : null,
        ...(navalRepairs ? { navalRepairs } : {}),
        stripMines: Array.isArray(stripMines) ? clonePlain(stripMines) : [],
        dieselSeeps: Array.isArray(dieselSeeps) ? clonePlain(dieselSeeps) : [],
        marineOilSeeps: Array.isArray(marineOilSeeps) ? clonePlain(marineOilSeeps) : [],
        bolideCraters: Array.isArray(bolideCraters) ? clonePlain(bolideCraters) : [],
        meta: meta ? clonePlain(meta) : null
    };

    payload.envelope = buildEnvelope({
        kind: "save",
        formatVersion: SAVE_FORMAT_VERSION,
        gameVersion,
        era,
        campaign,
        rulesHash,
        customRulesPatch,
        stateHash,
        payload: extractSavePayload(payload)
    });

    return JSON.stringify(payload);
}

/**
 * Parse, validate, and restore a serialized match into the provided `world`
 * (keeping its registered systems intact) and optional `commandSystem`.
 */
export function deserializeMatch(json, { world, commandSystem = null, verifyChecksum = true } = {}) {
    if (typeof json !== "string") {
        throw new Error("deserializeMatch expects a JSON string");
    }
    if (!world) {
        throw new Error("deserializeMatch requires a target ECS world");
    }

    const data = migrateSave(json);
    verifyEnvelopeChecksum(data.envelope, extractSavePayload(data), { kind: "save", verifyChecksum });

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
        // In matches saved before U07 the player's own units had no post, so they neither guarded nor chased
        if (entity.getComponent(UnitComponent)?.playerControlled && entity.hasComponent(CombatComponent) && !entity.hasComponent(AIComponent)) {
            const { x, y } = entity.getComponent(TransformComponent);
            entity.addComponent(guardPost(x, y));
        }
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
    if (match) {
        restoreNeutralTowns(match, data.match?.neutralTowns);
        restoreCivilianSide(match, data.match?.civilianSide);
        restoreWaveLandings(match, data.match?.waveLandings);
        restoreSeaRoutes(match, data.match?.seaRoutes);
        restoreFloatingCrates(match, data.match?.floatingCrates);
        match.townCarts = Array.isArray(data.match?.townCarts) ? clonePlain(data.match.townCarts) : [];
        if (match.diplomacy && typeof match.diplomacy === "object") {
            world.diplomacy = match.diplomacy;
        }
    }
    const tileMap = data.tileMap ? TileMap.fromJSON(data.tileMap) : null;
    if (tileMap && tileMap._migratedFromLegacyElevation && Array.isArray(data.stripMines) && data.stripMines.length > 0) {
        for (const site of data.stripMines) {
            if (site) stampStripMineOnTileMap(tileMap, site);
        }
    }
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

    // Restore the routes, the crowd and its knots, if they were saved (U64)
    if (Array.isArray(world.systems)) {
        const pfSystem = world.systems.find((s) => s && !s.destroyed && s.crowd && typeof s.restoreFromJSON === "function");
        if (pfSystem) {
            if (tileMap && (tileMap._migratedFromLegacyElevation || !data.pathfinding) && typeof pfSystem.resetMap === "function") {
                pfSystem.resetMap(tileMap);
            }
            if (data.pathfinding) {
                pfSystem.restoreFromJSON(data.pathfinding);
            }
            if (tileMap && typeof pfSystem.evacuateUnitsInWalls === "function") {
                pfSystem.evacuateUnitsInWalls();
            }
        }
    }

    // Restore per-naval-yard docking repair queues (NV04 / NV09)
    if (data.navalRepairs && Array.isArray(world.systems)) {
        const repairOwner = world.systems.find((s) => s && !s.destroyed && s.navalRepairs && typeof s.navalRepairs.restoreFromJSON === "function");
        if (repairOwner) {
            repairOwner.navalRepairs.restoreFromJSON(data.navalRepairs);
        }
    }

    // Restore wet Cherenkovite seed residue, scorch locks and organic bloom queues (AB33)
    if (world.chemicalResidueSystem && typeof world.chemicalResidueSystem.loadFromJSON === "function") {
        world.chemicalResidueSystem.loadFromJSON(data.world?.chemicalResidue ?? null);
    }

    // Restore 1950s superweapon charge slots, flights, darts, and drifting gas clouds (C10)
    if (world.superweaponSystem && typeof world.superweaponSystem.loadFromJSON === "function") {
        world.superweaponSystem.loadFromJSON(data.world?.superweapons ?? null);
    }

    // Restore active convoy-raiding haulage crates (EC28)
    if (world.haulageCrateSystem && typeof world.haulageCrateSystem.loadFromJSON === "function") {
        world.haulageCrateSystem.loadFromJSON(data.world?.haulageCrates ?? null);
    }

    // NV13: rebuild shipWreckMask from restored ShipWreckComponent entities so naval routing matches immediately.
    if (tileMap && typeof tileMap.rebuildShipWreckMask === "function") {
        rebuildTileMapShipWrecks(world, tileMap);
    }

    return {
        version: data.version,
        envelope: data.envelope ? clonePlain(data.envelope) : null,
        era: data.envelope?.era ?? DEFAULT_ERA,
        campaign: data.envelope?.campaign ? clonePlain(data.envelope.campaign) : null,
        rulesHash: data.envelope?.rulesHash ?? null,
        customRulesPatch: data.envelope?.customRulesPatch ? clonePlain(data.envelope.customRulesPatch) : null,
        seed: data.seed ?? null,
        world,
        match,
        commandQueue: restoredQueue,
        tileMap,
        groundState: restoredGround,
        pathfinding: data.pathfinding ? clonePlain(data.pathfinding) : null,
        navalRepairs: data.navalRepairs ? clonePlain(data.navalRepairs) : null,
        stripMines: Array.isArray(data.stripMines) ? clonePlain(data.stripMines) : [],
        dieselSeeps: Array.isArray(data.dieselSeeps) ? clonePlain(data.dieselSeeps) : [],
        marineOilSeeps: Array.isArray(data.marineOilSeeps) ? clonePlain(data.marineOilSeeps) : [],
        bolideCraters: Array.isArray(data.bolideCraters) ? clonePlain(data.bolideCraters) : [],
        meta: data.meta ? clonePlain(data.meta) : null
    };
}

/**
 * Capture a fast, atomic tick-boundary in-memory checkpoint (E12).
 * Copies TileMap TypedArrays via `.slice()` instead of `Array.from` + JSON
 * serialization so a 1-minute copy on a 512x512 map completes well under one step.
 */
export function captureFastCheckpoint({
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
    meta = null,
    gameVersion = DEFAULT_GAME_VERSION,
    era = DEFAULT_ERA,
    campaign = null,
    rulesHash = null,
    customRulesPatch = null,
    stateHash = null
} = {}) {
    if (!world) {
        throw new Error("captureFastCheckpoint requires an ECS world");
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
    const pfSystem = Array.isArray(world.systems)
        ? world.systems.find((s) => s && !s.destroyed && s.crowd && typeof s.toJSON === "function")
        : null;
    const repairOwner = Array.isArray(world.systems)
        ? world.systems.find((s) => s && !s.destroyed && s.navalRepairs && typeof s.navalRepairs.toJSON === "function")
        : null;
    const serializedRepairs = repairOwner ? repairOwner.navalRepairs.toJSON() : null;
    const navalRepairs = serializedRepairs && Object.keys(serializedRepairs.queues || {}).length > 0
        ? clonePlain(serializedRepairs)
        : null;

    return {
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
            ...(world.chemicalResidueSystem?.hasActiveState?.() ? { chemicalResidue: world.chemicalResidueSystem.toJSON() } : {}),
            ...(world.superweaponSystem?.hasActiveState?.() ? { superweapons: world.superweaponSystem.toJSON() } : {}),
            entities
        },
        match: match ? { ...clonePlain(match), neutralTowns: serializeNeutralTowns(match), civilianSide: serializeCivilianSide(match) } : null,
        commandQueue: queue ? JSON.parse(queue.toJSON()) : [],
        tileMapSnapshot: tileMap && tileMap.terrain && (tileMap.terrainHeight || tileMap.elevation) && tileMap.flags ? {
            version: 1,
            width: tileMap.width,
            height: tileMap.height,
            tileSize: tileMap.tileSize,
            biome: tileMap.biome,
            terrainBytes: tileMap.terrain.slice(),
            terrainHeightBytes: (tileMap.terrainHeight ?? tileMap.elevation).slice(),
            elevationBytes: (tileMap.terrainHeight ?? tileMap.elevation).slice(),
            flagsBytes: tileMap.flags.slice(),
            ...(tileMap.waterDepth ? { waterDepthBytes: tileMap.waterDepth.slice() } : {})
        } : null,
        groundState: resolvedGround && typeof resolvedGround.toJSON === "function" ? resolvedGround.toJSON() : null,
        pathfinding: pfSystem ? clonePlain(pfSystem.toJSON()) : null,
        ...(navalRepairs ? { navalRepairs } : {}),
        stripMines: Array.isArray(stripMines) ? clonePlain(stripMines) : [],
        dieselSeeps: Array.isArray(dieselSeeps) ? clonePlain(dieselSeeps) : [],
        marineOilSeeps: Array.isArray(marineOilSeeps) ? clonePlain(marineOilSeeps) : [],
        bolideCraters: Array.isArray(bolideCraters) ? clonePlain(bolideCraters) : [],
        meta: meta ? clonePlain(meta) : null,
        gameVersion,
        era,
        campaign,
        rulesHash,
        customRulesPatch,
        stateHash
    };
}

/**
 * Convert an in-memory checkpoint captured by `captureFastCheckpoint` into the
 * standard versioned save JSON string produced by `serializeMatch`.
 */
export function materializeCheckpoint(checkpoint) {
    if (!checkpoint || !checkpoint.world) {
        throw new Error("materializeCheckpoint requires a valid checkpoint");
    }
    const snap = checkpoint.tileMapSnapshot;
    const snapHeights = snap ? Array.from(snap.terrainHeightBytes ?? snap.elevationBytes) : null;
    const payload = {
        version: SAVE_FORMAT_VERSION,
        seed: checkpoint.seed ?? null,
        world: checkpoint.world,
        match: checkpoint.match ?? null,
        commandQueue: checkpoint.commandQueue ?? [],
        tileMap: snap ? {
            version: snap.version ?? 1,
            width: snap.width,
            height: snap.height,
            tileSize: snap.tileSize,
            biome: snap.biome,
            terrain: Array.from(snap.terrainBytes),
            terrainHeight: snapHeights,
            elevation: snapHeights,
            flags: Array.from(snap.flagsBytes),
            ...(snap.waterDepthBytes ? { waterDepth: Array.from(snap.waterDepthBytes) } : {})
        } : null,
        groundState: checkpoint.groundState ?? null,
        pathfinding: checkpoint.pathfinding ?? null,
        ...(checkpoint.navalRepairs ? { navalRepairs: checkpoint.navalRepairs } : {}),
        stripMines: checkpoint.stripMines ?? [],
        dieselSeeps: checkpoint.dieselSeeps ?? [],
        marineOilSeeps: checkpoint.marineOilSeeps ?? [],
        bolideCraters: checkpoint.bolideCraters ?? [],
        meta: checkpoint.meta ?? null
    };
    payload.envelope = buildEnvelope({
        kind: "save",
        formatVersion: SAVE_FORMAT_VERSION,
        gameVersion: checkpoint.gameVersion ?? DEFAULT_GAME_VERSION,
        era: checkpoint.era ?? DEFAULT_ERA,
        campaign: checkpoint.campaign ?? null,
        rulesHash: checkpoint.rulesHash ?? null,
        customRulesPatch: checkpoint.customRulesPatch ?? null,
        stateHash: checkpoint.stateHash ?? null,
        payload: extractSavePayload(payload)
    });
    return JSON.stringify(payload);
}

/**
 * Dry-run migration, envelope checksum, and TileMap checks without mutating a
 * live ECS world (E12). Throws a descriptive error if the save cannot load.
 */
export function validateSavePayload(json, { verifyChecksum = true } = {}) {
    if (typeof json !== "string" || json.length === 0) {
        throw new Error("Save data is empty or unreadable.");
    }
    const data = migrateSave(json);
    verifyEnvelopeChecksum(data.envelope, extractSavePayload(data), { kind: "save", verifyChecksum });
    if (data.tileMap) {
        TileMap.fromJSON(data.tileMap);
    }
    return data;
}
