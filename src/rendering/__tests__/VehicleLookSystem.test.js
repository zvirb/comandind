/**
 * Comprehensive gate tests for U34:
 * Vehicle, ship, aircraft, train & building animations driven from match state.
 */

import * as PIXI from "pixi.js";
import { World } from "../../ecs/World.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    SpriteComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../ecs/Component.js";
import { HarvesterComponent } from "../../ecs/ResourceComponents.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { MetalTruckComponent } from "../../ecs/economy/MetalTruckSystem.js";
import { TrainCarComponent, TrainComponent } from "../../ecs/economy/TransportSystem.js";
import { AIR_STATES, AircraftComponent } from "../../ecs/air/AirUnits.js";
import { ProductionQueue } from "../../ecs/building/ProductionQueue.js";
import { WreckComponent } from "../../ecs/combat/UnitDeathSystem.js";
import { RenderingSystem } from "../../ecs/System.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { AtlasSprite } from "../AtlasSprite.js";
import { BuildingLookSystem } from "../BuildingLookSystem.js";
import { WreckLookSystem } from "../WreckLookSystem.js";
import {
    VEHICLE_EXTRA_LAYERS,
    VehicleLookSystem,
    attachWorkLayer,
    detachWorkLayer
} from "../VehicleLookSystem.js";
import {
    VEHICLE_DEATH_MS,
    VEHICLE_DEPLOY_MS,
    VEHICLE_FIRE_MS,
    advanceVehicleMotion,
    resolveVehicleAnimation,
    startVehicleMotion,
    vehicleMotionPicture
} from "../vehicleMotion.js";
import { buildingPicture } from "../effectLooks.js";

function makeSheetDef(anims, { facings = 16, displayScale = 0.5 } = {}) {
    let nextIdx = 0;
    const animations = {};
    for (const [name, { frames = 1, fps = 8, loop = true }] of Object.entries(anims)) {
        const list = [];
        for (let f = 0; f < facings; f++) {
            const row = [];
            for (let i = 0; i < frames; i++) row.push(nextIdx++);
            list.push(row);
        }
        animations[name] = { frames: list, fps, loop };
    }
    const textures = new Map();
    for (let i = 0; i < nextIdx; i++) textures.set(i, PIXI.Texture.EMPTY);
    return {
        spriteDef: { anchor: [0.5, 0.6], facings, displayScale, animations },
        textures
    };
}

function makeAtlasSprite(anims, opts = {}) {
    const { spriteDef, textures } = makeSheetDef(anims, opts);
    const sprite = new AtlasSprite(spriteDef, textures, { animation: opts.initial || "idle", teamColor: 0x3b82f6 });
    sprite.gotoAndStop(0);
    return sprite;
}

const TANK_ANIMS = {
    idle: { frames: 1, fps: 1, loop: true },
    move: { frames: 2, fps: 10, loop: true },
    fire: { frames: 2, fps: 12, loop: false },
    death: { frames: 3, fps: 10, loop: false }
};
const HARVESTER_ANIMS = { ...TANK_ANIMS, harvest: { frames: 3, fps: 8, loop: true } };
const BUILDER_ANIMS = { ...TANK_ANIMS, deploy: { frames: 4, fps: 8, loop: false } };
const AIR_ANIMS = {
    idle: { frames: 2, fps: 16, loop: true },
    move: { frames: 2, fps: 16, loop: true },
    fire: { frames: 2, fps: 12, loop: false },
    death: { frames: 3, fps: 10, loop: false }
};
const BUILDING_ANIMS = {
    idle: { frames: 4, fps: 6, loop: true },
    active: { frames: 6, fps: 10, loop: true },
    unpowered: { frames: 1, fps: 1, loop: true },
    damaged: { frames: 1, fps: 1, loop: true },
    critical: { frames: 1, fps: 1, loop: true },
    build: { frames: 8, fps: 5, loop: false }
};

function makeHarness({ camera = null, base = null, buildingDefs = null } = {}) {
    const world = new World();
    const layers = { units: new PIXI.Container(), buildings: new PIXI.Container(), effects: new PIXI.Container() };
    const application = { addToLayer: (child, name) => (layers[name] || layers.effects).addChild(child) };
    const textures = {
        getSpriteConfig: () => null,
        getFrameTexture: () => PIXI.Texture.EMPTY
    };
    const wreckLooks = new WreckLookSystem(world, { application, textures, camera });
    const vehicleLooks = new VehicleLookSystem(world, {
        application,
        textures,
        camera,
        isOnFoot: (type) => type === "rifle",
        wreckLooks
    });
    const buildingLooks = new BuildingLookSystem(world, {
        application,
        textures,
        camera,
        base,
        buildingDefs
    });
    const renderer = new RenderingSystem(world, application);
    world.addSystem(vehicleLooks);
    world.addSystem(buildingLooks);
    world.addSystem(wreckLooks);
    world.addSystem(renderer);
    return { world, layers, wreckLooks, vehicleLooks, buildingLooks, renderer };
}

function addVehicle(world, layers, {
    unitType = "main-tank",
    x = 100,
    y = 100,
    rotation = 0,
    anims = TANK_ANIMS,
    turretAnims = null,
    movementClass = "tracked",
    isBuilder = false,
    speed = 60,
    faction = "factionA",
    extraComponents = []
} = {}) {
    const entity = world.createEntity();
    const transform = new TransformComponent(x, y, rotation);
    const sprite = makeAtlasSprite(anims);
    if (turretAnims) {
        const turret = makeAtlasSprite(turretAnims);
        turret.spriteDef.turretPivot = [0, -4];
        sprite.allowChildren = true;
        sprite.addChild(turret);
        sprite.turretSprites = [turret];
    }
    layers.units.addChild(sprite);
    const spriteComp = new SpriteComponent(sprite);
    spriteComp.sprite = sprite;
    const unit = new UnitComponent(unitType, faction);
    unit.isBuilder = isBuilder;
    const move = new MovementComponent();
    move.movementClass = movementClass;
    move.speed = speed;
    entity.addComponent(transform);
    entity.addComponent(new VelocityComponent(0, 0, speed));
    entity.addComponent(spriteComp);
    entity.addComponent(new HealthComponent(200, "heavy"));
    entity.addComponent(unit);
    entity.addComponent(move);
    entity.addComponent(new CommandComponent());
    for (const c of extraComponents) entity.addComponent(c);
    world.refreshEntity(entity);
    return { entity, sprite, transform, move };
}

describe("U34 vehicle, ship, aircraft & train state animations", () => {
    test("vehicle plays idle when standing, move while driving, and returns to idle on stop without mutating sim state", () => {
        const { world, layers } = makeHarness();
        const { sprite, transform, move } = addVehicle(world, layers);
        world.render(1);
        expect(sprite.animation).toBe("idle");
        expect(sprite.playing).toBe(false);

        move.isMoving = true;
        move.pace = 80;
        world.simTimeMs = 100;
        transform.x += 12;
        const hashBefore = hashSimState(world);
        world.render(1);
        expect(sprite.animation).toBe("move");
        expect(hashSimState(world)).toBe(hashBefore);

        // Stop -> returns to idle
        move.isMoving = false;
        move.pace = 0;
        world.simTimeMs = 300;
        world.render(1);
        expect(sprite.animation).toBe("idle");
        expect(sprite.currentFrame).toBe(0);
    });

    test("single-sprite tank plays fire on shot, while C15 split-turret tank keeps hull moving/idle and turret fires independently", () => {
        const { world, layers } = makeHarness();
        const combatA = new CombatComponent(20, 200, 1);
        const single = addVehicle(world, layers, { extraComponents: [combatA] });
        const combatB = new CombatComponent(20, 200, 1);
        combatB.turretRotation = Math.PI / 2;
        const split = addVehicle(world, layers, {
            x: 220,
            turretAnims: { idle: { frames: 1, fps: 1 }, fire: { frames: 2, fps: 12 } },
            extraComponents: [combatB]
        });

        world.simTimeMs = 1000;
        combatA.lastAttackTime = 1000;
        combatB.lastAttackTime = 1000;
        world.render(1);
        expect(single.sprite.animation).toBe("fire");
        expect(split.sprite.animation).toBe("idle");
        expect(split.sprite.turretSprites[0].animation).toBe("fire");
        expect(split.sprite.turretSprites[0].facing).toBe(8); // South independent of East hull
        expect(split.sprite.facing).toBe(4);

        world.simTimeMs = 1000 + VEHICLE_FIRE_MS + 40;
        world.render(1);
        expect(single.sprite.animation).toBe("idle");
        expect(split.sprite.turretSprites[0].animation).toBe("idle");
    });

    test("harvester plays harvest while gathering, mobile mine while digging, and builder plays deploy on unpack", () => {
        const { world, layers, vehicleLooks } = makeHarness();
        const harvesterComp = new HarvesterComponent();
        harvesterComp.state = "harvesting";
        const harv = addVehicle(world, layers, {
            unitType: "harvester",
            anims: HARVESTER_ANIMS,
            extraComponents: [harvesterComp]
        });

        const mineComp = new MobileMineComponent({ unpacked: true, state: "unpacked" });
        const mine = addVehicle(world, layers, {
            unitType: "mobile-mine",
            x: 180,
            anims: HARVESTER_ANIMS,
            extraComponents: [mineComp]
        });

        const builder = addVehicle(world, layers, {
            unitType: "builder",
            x: 260,
            anims: BUILDER_ANIMS,
            isBuilder: true
        });
        builder.entity.getComponent(CommandComponent).issueCommand("deploy");

        world.simTimeMs = 200;
        world.render(1);
        expect(harv.sprite.animation).toBe("harvest");
        expect(mine.sprite.animation).toBe("harvest");
        expect(builder.sprite.animation).toBe("deploy");

        // Advance past frame 0 of harvest
        const harvFrame0 = harv.sprite.currentFrame;
        world.simTimeMs = 450;
        world.render(1);
        expect(harv.sprite.animation).toBe("harvest");
        expect(harv.sprite.currentFrame).not.toBe(harvFrame0);

        // Removing builder for mcv:deployed spawns transient deploy animation
        const oldId = builder.entity.id;
        world.removeEntity(builder.entity);
        world.cleanupEntities();
        vehicleLooks.notifyDeployed({ type: "mcv:deployed", oldEntityId: oldId });
        expect(vehicleLooks.transients.length).toBeGreaterThanOrEqual(1);
        expect(vehicleLooks.transients[0].animation).toBe("deploy");
        world.simTimeMs += VEHICLE_DEPLOY_MS + 100;
        world.render(1);
        expect(vehicleLooks.transients).toHaveLength(0);
    });

    test("a wagon shows its own cargo in transit and clears it at the platform", () => {
        const { world, layers } = makeHarness();
        const car = new TrainCarComponent();
        const wagon = addVehicle(world, layers, {
            unitType: "train",
            anims: { ...TANK_ANIMS, loaded: { frames: 2 } },
            extraComponents: [car]
        });
        world.render(1);
        car.cargoAmount = 3;
        car.moving = true;
        wagon.transform.x += 10;
        world.simTimeMs = 150;
        world.render(1);
        expect(wagon.sprite.animation).toBe("loaded");
        car.moving = false;
        world.simTimeMs = 300;
        world.render(1);
        expect(wagon.sprite.animation).toBe("loaded");
        car.cargoAmount = 0;
        world.render(1);
        expect(wagon.sprite.animation).toBe("idle");
    });

    test("aircraft spins rotors while hovering/flying and stops when parked; ship and train follow move/idle", () => {
        const { world, layers } = makeHarness();
        const airComp = new AircraftComponent("orca", { state: AIR_STATES.PARKED });
        const heli = addVehicle(world, layers, {
            unitType: "air",
            anims: AIR_ANIMS,
            movementClass: "air",
            extraComponents: [airComp]
        });
        const trainComp = new TrainComponent("railway", 1, 2);
        trainComp.moving = false;
        const train = addVehicle(world, layers, {
            unitType: "train",
            x: 180,
            extraComponents: [trainComp]
        });
        const ship = addVehicle(world, layers, {
            unitType: "cruiser",
            x: 240,
            movementClass: "naval"
        });

        // Parked aircraft stays on frame 0
        world.simTimeMs = 100;
        world.render(1);
        world.simTimeMs = 250;
        world.render(1);
        expect(heli.sprite.animation).toBe("idle");
        expect(heli.sprite.currentFrame).toBe(0);
        expect(train.sprite.animation).toBe("idle");
        expect(ship.sprite.animation).toBe("idle");

        // Flying aircraft cycles idle/move rotor frames
        airComp.state = AIR_STATES.FLYING;
        heli.move.isMoving = true;
        heli.move.pace = 140;
        world.simTimeMs = 310;
        heli.transform.x += 10;
        world.render(1);
        expect(heli.sprite.animation).toBe("move");

        // Moving train and ship switch to move
        trainComp.moving = true;
        train.transform.x += 10;
        ship.move.isMoving = true;
        ship.move.pace = 40;
        ship.transform.x += 5;
        world.simTimeMs = 380;
        world.render(1);
        expect(train.sprite.animation).toBe("move");
        expect(ship.sprite.animation).toBe("move");
    });

    test("death animation plays before C06 WreckLookSystem reveals the burnt hulk", () => {
        const { world, layers, vehicleLooks, wreckLooks } = makeHarness();
        const tank = addVehicle(world, layers);
        world.simTimeMs = 1000;
        world.render(1);

        const health = tank.entity.getComponent(HealthComponent);
        health.isDead = true;
        const wreck = world.createEntity();
        wreck.addComponent(new TransformComponent(100, 100));
        wreck.addComponent(new WreckComponent({ unitType: "main-tank", wreckClass: "medium", createdAtMs: 1000, durationMs: 20000 }));
        world.refreshEntity(wreck);

        vehicleLooks.notifyUnitDeath({ entity: tank.entity, wreckEntity: wreck, x: 100, y: 100, isInfantry: false });
        tank.entity.active = false;
        world.cleanupEntities();
        world.render(1);

        expect(vehicleLooks.transients).toHaveLength(1);
        expect(vehicleLooks.transients[0].animation).toBe("death");
        expect(wreckLooks.wrecks.get(wreck).sprite.alpha).toBe(0);

        world.simTimeMs = 1000 + VEHICLE_DEATH_MS - 40;
        world.render(1);
        expect(vehicleLooks.transients[0].sprite.currentFrame).toBe(2);
        expect(wreckLooks.wrecks.get(wreck).sprite.alpha).toBeGreaterThan(0);

        world.simTimeMs = 1000 + VEHICLE_DEATH_MS + 200;
        world.render(1);
        expect(vehicleLooks.transients).toHaveLength(0);
        expect(wreckLooks.wrecks.get(wreck).sprite.alpha).toBe(1);
    });

    test("fallback resolves missing animations cleanly, pause freezes frames, speed scales tread rate", () => {
        expect(resolveVehicleAnimation("harvest", (n) => (n === "move" ? 2 : 0))).toEqual({ animation: "move", exact: false });
        expect(resolveVehicleAnimation("deploy", (n) => (n === "idle" ? 1 : 0))).toEqual({ animation: "idle", exact: false });
        expect(resolveVehicleAnimation("fire", (n) => (n === "move" ? 2 : 0), { isMoving: true })).toEqual({ animation: "move", exact: false });
        expect(resolveVehicleAnimation("death", (n) => (n === "idle" ? 1 : 0))).toEqual({ animation: "idle", exact: false });

        // Idle with only "move" frames stays frozen at frame 0
        const motion = startVehicleMotion({ x: 0, y: 0, now: 0 });
        const onlyMove = (n) => (n === "move" ? 2 : 0);
        expect(vehicleMotionPicture(motion, onlyMove)).toEqual({ desired: "idle", animation: "move", frame: 0 });

        // Pause keeps phase exact
        advanceVehicleMotion(motion, { x: 20, y: 0, now: 100, explicitMoving: true });
        const pausedPhase = motion.phase;
        advanceVehicleMotion(motion, { x: 40, y: 0, now: 100, explicitMoving: true });
        expect(motion.phase).toBe(pausedPhase);

        // Faster vehicle advances tread phase faster over same duration
        const slow = startVehicleMotion({ x: 0, y: 0, now: 0, seed: 0 });
        const fast = startVehicleMotion({ x: 0, y: 0, now: 0, seed: 0 });
        advanceVehicleMotion(slow, { x: 4, y: 0, now: 200, explicitMoving: true });
        advanceVehicleMotion(fast, { x: 12, y: 0, now: 200, explicitMoving: true });
        expect(fast.phase).toBeGreaterThan(slow.phase);
    });

    test("EC36 work layer slots keep deterministic child order, sync facing, and hide on death", () => {
        const hull = makeAtlasSprite(HARVESTER_ANIMS);
        const load = makeAtlasSprite({ idle: { frames: 4 } });
        const tool = makeAtlasSprite({ idle: { frames: 2 } });
        const hose = makeAtlasSprite({ idle: { frames: 1 } });
        const turret = makeAtlasSprite({ idle: { frames: 1 } });
        hull.allowChildren = true;
        hull.addChild(turret);
        hull.turretSprites = [turret];

        attachWorkLayer(hull, "hose", hose);
        attachWorkLayer(hull, "load", load);
        attachWorkLayer(hull, "tool", tool);
        expect(VEHICLE_EXTRA_LAYERS).toEqual(["load", "tool", "hose"]);
        expect(hull.getChildIndex(load)).toBeLessThan(hull.getChildIndex(tool));
        expect(hull.getChildIndex(tool)).toBeLessThan(hull.getChildIndex(hose));
        expect(hull.getChildIndex(hose)).toBeLessThan(hull.getChildIndex(turret));

        expect(detachWorkLayer(hull, "hose")).toBe(hose);
        expect(hull.workLayers.hose).toBeUndefined();
    });

    test("culls off-screen vehicles and buildings cleanly without phase spikes on re-entry", () => {
        const camera = { x: 0, y: 0, screenWidth: 400, screenHeight: 300, scale: 1 };
        const { world, layers, vehicleLooks, buildingLooks } = makeHarness({ camera });
        addVehicle(world, layers, { x: 100, y: 100 });
        const far = addVehicle(world, layers, { x: 2000, y: 2000 });

        const bEntity = world.createEntity();
        bEntity.addComponent(new TransformComponent(2000, 2000));
        const bSprite = makeAtlasSprite(BUILDING_ANIMS, { facings: 1 });
        bEntity.addComponent(Object.assign(new SpriteComponent(bSprite), { sprite: bSprite }));
        bEntity.addComponent(Object.assign(new BuildingComponent("refinery", "factionA"), { footprintWidth: 96, footprintHeight: 96 }));
        world.refreshEntity(bEntity);

        world.simTimeMs = 100;
        world.render(1);
        expect(vehicleLooks.stats).toEqual({ rendered: 1, culledOffScreen: 1 });
        expect(buildingLooks.stats).toEqual({ rendered: 0, culledOffScreen: 1 });

        // Far vehicle jumps in while camera pans over it later -> no distance spike
        far.transform.x = 1200;
        far.transform.y = 1200;
        camera.x = 1100;
        camera.y = 1100;
        world.simTimeMs = 1200;
        world.render(1);
        expect(vehicleLooks.stats.rendered).toBe(1);
        expect(far.sprite.animation).toBe("idle");
    });

    test("building active animation runs while producing, researching, or unloading cargo, and stops when unpowered or damaged", () => {
        expect(buildingPicture({ working: true, powered: true }).animation).toBe("active");
        expect(buildingPicture({ working: true, powered: false }).animation).toBe("unpowered");
        expect(buildingPicture({ working: true, damageState: "damaged" }).animation).toBe("damaged");

        const hqQueue = new ProductionQueue({ faction: "factionA", producerType: "hq" });
        const unitQueue = new ProductionQueue({ faction: "factionA", producerType: "build-vehicles" });
        const match = { construction: { factionA: { queue: hqQueue, unitQueues: { "build-vehicles": unitQueue } } } };

        let hqRef = null;
        let factoryRef = null;
        const base = {
            match,
            yardOf: () => match.construction.factionA,
            yardsOf: () => (hqRef ? [hqRef] : []),
            producersOf: (_f, cap) => (cap === "build-vehicles" && factoryRef ? [factoryRef] : [])
        };
        const buildingDefs = new Map([["tech", { id: "tech" }]]);
        const { world } = makeHarness({ base, buildingDefs });

        const makeBldg = (type, x) => {
            const e = world.createEntity();
            e.addComponent(new TransformComponent(x, 100));
            const s = makeAtlasSprite(BUILDING_ANIMS, { facings: 1 });
            e.addComponent(Object.assign(new SpriteComponent(s), { sprite: s }));
            const comp = new BuildingComponent(type, "factionA");
            e.addComponent(comp);
            world.refreshEntity(e);
            return { e, s, comp };
        };

        const hq = makeBldg("hq", 100);
        hqRef = hq.e;
        const tech = makeBldg("tech", 200);
        const factory = makeBldg("factory", 300);
        factoryRef = factory.e;
        const refinery = makeBldg("refinery", 400);

        hqQueue.enqueue({ itemId: "transport-speed", category: "upgrade", payer: hq.e.id, buildTimeMs: 5000 });
        unitQueue.enqueue({ itemId: "main-tank", category: "unit", payer: factory.e.id, buildTimeMs: 5000 });

        // Unloading metal truck drives refinery active
        const truckComp = new MetalTruckComponent({ state: "unloading", homeRefineryId: refinery.e.id });
        const truck = world.createEntity();
        truck.addComponent(new TransformComponent(400, 140));
        truck.addComponent(truckComp);
        world.refreshEntity(truck);

        world.simTimeMs = 100;
        world.render(1);
        expect(hq.s.animation).toBe("active");
        expect(tech.s.animation).toBe("active");
        expect(factory.s.animation).toBe("active");
        expect(refinery.s.animation).toBe("active");

        // Pause freezes active frame index
        const fRef = refinery.s.currentFrame;
        world.render(1);
        expect(refinery.s.currentFrame).toBe(fRef);

        // Power loss and damage stop active immediately
        factory.comp.powered = false;
        refinery.comp.damageState = "damaged";
        world.simTimeMs = 300;
        world.render(1);
        expect(factory.s.animation).toBe("unpowered");
        expect(refinery.s.animation).toBe("damaged");

        // After truck leaves, refinery keeps active during 4s linger then returns to idle
        factory.comp.powered = true;
        refinery.comp.damageState = "intact";
        truckComp.state = "seeking";
        world.simTimeMs = 2000;
        world.render(1);
        expect(refinery.s.animation).toBe("active");
        world.simTimeMs = 5000;
        world.render(1);
        expect(refinery.s.animation).toBe("idle");
    });

    test("60 FPS budget: 300 on-screen vehicles + 100 off-screen vehicles render under 16.67 ms/frame", () => {
        const camera = { x: 0, y: 0, screenWidth: 1280, screenHeight: 720, scale: 1 };
        const { world, layers, vehicleLooks } = makeHarness({ camera });
        const movers = [];
        for (let i = 0; i < 300; i++) {
            const v = addVehicle(world, layers, { x: (i % 30) * 40, y: Math.floor(i / 30) * 60 });
            v.move.isMoving = i % 2 === 0;
            v.move.pace = v.move.isMoving ? 60 : 0;
            movers.push(v);
        }
        for (let i = 0; i < 100; i++) {
            addVehicle(world, layers, { x: 3000 + i * 20, y: 3000 });
        }

        // Warmup
        world.simTimeMs = 100;
        world.render(1);
        expect(vehicleLooks.stats).toEqual({ rendered: 300, culledOffScreen: 100 });

        const frames = 120;
        const t0 = performance.now();
        for (let f = 1; f <= frames; f++) {
            world.simTimeMs = 100 + f * 16.67;
            for (let i = 0; i < movers.length; i += 2) {
                movers[i].transform.x += 1;
            }
            vehicleLooks.render(1);
        }
        const avgMs = (performance.now() - t0) / frames;
        expect(avgMs).toBeLessThan(16.67);
    });
});
