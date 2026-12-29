/** @jest-environment node */

import fs from "fs";
import { World } from "../../World.js";
import { EntityFactory } from "../../EntityFactory.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { TransportComponent } from "../../transport/UnitTransportSystem.js";
import { TERRAIN, TileMap, WATER_DEPTH } from "../../../map/TileMap.js";
import { createMatchState, addFactionResource } from "../../../game/matchState.js";
import { BaseStockSystem } from "../../economy/BaseStockSystem.js";
import { BaseBuildingSystem, BUILD_MESSAGES } from "../BaseBuildingSystem.js";
import {
    COAST_REASONS,
    evaluateCoastalPlacement,
    orientedFootprint
} from "../coastalPlacement.js";
import {
    CONTAINER_QUAY_ID,
    ContainerQuayComponent,
    ContainerQuaySystem,
    QUAY_BOX_UNITS,
    QUAY_MAX_UNITS,
    getQuayCraneStyle,
    quayTotalUnits,
    quayTotalsByMaterial
} from "../containerQuay.js";
import { isPierBuilding } from "../pier.js";
import { OffshoreOilSystem, TankerBargeComponent } from "../../economy/OffshoreOilSystem.js";
import { MetalTruckSystem, getQuayPickupPoint } from "../../economy/MetalTruckSystem.js";
import { TransportSystem } from "../../economy/TransportSystem.js";
import { OilFireComponent } from "../../combat/OilFireSystem.js";
import { RepairSystem } from "../../combat/RepairSystem.js";
import { BuildingDamageSystem } from "../../combat/BuildingDamageSystem.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { hashSimState } from "../../../core/fixedPoint.js";

const T = 48;
const BUILDINGS = JSON.parse(fs.readFileSync("public/assets/data/buildings.json", "utf8"));
const UNITS = JSON.parse(fs.readFileSync("public/assets/data/units.json", "utf8"));
const RULES = JSON.parse(fs.readFileSync("public/assets/data/rules.json", "utf8"));

const WEAPONS = JSON.parse(fs.readFileSync("public/assets/data/weapons.json", "utf8"));
const FACTIONS = JSON.parse(fs.readFileSync("public/assets/data/factions.json", "utf8"));

function makeGameData() {
    const buildings = new Map(Object.entries(BUILDINGS).filter(([k]) => !k.startsWith("_")).map(([id, d]) => [id, { id, ...d }]));
    const units = new Map(Object.entries(UNITS).filter(([k]) => !k.startsWith("_")).map(([id, d]) => [id, { id, ...d }]));
    const weapons = new Map(Object.entries(WEAPONS).filter(([k]) => !k.startsWith("_")).map(([id, d]) => [id, { id, ...d }]));
    return {
        buildings,
        units,
        weapons,
        rules: RULES,
        getTileSize: () => T,
        getFactionColor: (id) => {
            const c = FACTIONS[id]?.color;
            return typeof c === "string" ? parseInt(c.replace("#", ""), 16) : 0x3b82f6;
        },
        getBuildingInfo: (id) => {
            const d = buildings.get(id);
            if (!d) return null;
            return { ...d };
        },
        getUnitInfo: (id) => {
            const d = units.get(id);
            if (!d) return null;
            const w = d.weapon ? weapons.get(d.weapon) : null;
            return { ...d, weaponInfo: w || null, damage: w?.damage ?? 0, range: w?.range ?? 0, fireRate: w?.fireRate ?? 1 };
        }
    };
}

function makeDeepCoastMap(facing = 2, width = 48, height = 48, { shallowOnly = false } = {}) {
    const map = new TileMap({ width, height, tileSize: T, defaultTerrain: TERRAIN.GROUND });
    const shore = 22;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const isWater = (facing === 2 && y >= shore)
                || (facing === 0 && y < shore)
                || (facing === 1 && x >= shore)
                || (facing === 3 && x < shore);
            if (!isWater) continue;
            map.setTerrain(x, y, TERRAIN.WATER);
            if (shallowOnly) {
                map.setWaterDepth(x, y, WATER_DEPTH.SHALLOW);
            } else {
                const d = facing === 2 ? y - shore
                    : facing === 0 ? shore - 1 - y
                        : facing === 1 ? x - shore
                            : shore - 1 - x;
                map.setWaterDepth(x, y, d <= 2 ? WATER_DEPTH.SHALLOW : d <= 5 ? WATER_DEPTH.MIDDLE : WATER_DEPTH.DEEP);
            }
        }
    }
    return map;
}

function setupWorld({ facing = 2, era = "1950s", shallowOnly = false, width = 48, height = 48 } = {}) {
    const gameData = makeGameData();
    const tileMap = makeDeepCoastMap(facing, width, height, { shallowOnly });
    const world = new World();
    const match = createMatchState();
    const factory = new EntityFactory(world, gameData, null, { headless: true });
    const stocks = new BaseStockSystem(world, { match, tileSize: T, buildingDefs: gameData.buildings });
    const quaySys = new ContainerQuaySystem(world, { match, buildingDefs: gameData.buildings, rules: RULES, tileSize: T, era });
    const repairs = new RepairSystem(world, { match, rules: RULES.repair, tileSize: T });
    const dmg = new BuildingDamageSystem(world);
    const base = new BaseBuildingSystem(world, {
        match,
        tileMap,
        entityFactory: factory,
        buildingDefs: gameData.buildings,
        unitDefs: gameData.units,
        rules: RULES
    });
    const transport = new TransportSystem(world, { match, rules: RULES, base, entityFactory: factory, tileSize: T });
    const oilSys = new OffshoreOilSystem(world, { match, tileSize: T, rules: RULES });
    const trucks = new MetalTruckSystem(world, { matchState: match, tileSize: T, rules: RULES });
    world.addSystem(stocks);
    world.addSystem(quaySys);
    world.addSystem(repairs);
    world.addSystem(dmg);
    world.addSystem(base);
    world.addSystem(transport);
    world.addSystem(oilSys);
    world.addSystem(trucks);
    return { gameData, tileMap, world, match, factory, stocks, quaySys, repairs, dmg, base, transport, oilSys, trucks };
}

function placeQuay(env, tx, ty, facing, side = "factionA") {
    const fp = orientedFootprint(8, 5, facing, BUILDINGS[CONTAINER_QUAY_ID]);
    const e = env.factory.createBuilding(
        CONTAINER_QUAY_ID,
        (tx + fp.width / 2) * T,
        (ty + fp.height / 2) * T,
        side,
        { facing }
    );
    const b = e.getComponent(BuildingComponent);
    b.constructing = false;
    b.constructionProgress = 1;
    env.tileMap.setBuildingOccupancy(e.id, tx, ty, fp.width, fp.height);
    env.world.refreshEntity(e);
    return e;
}

function makeShip(env, side = "factionA", cargo = {}) {
    const e = env.factory.createUnit("landing-craft", 24 * T, 28 * T, side);
    const tr = e.getComponent(TransportComponent) || new TransportComponent({ capacity: 120 });
    tr.cargo = { ...cargo };
    if (!e.hasComponent(TransportComponent)) e.addComponent(tr);
    env.world.refreshEntity(e);
    return e;
}

function stepSeconds(world, sec, dt = 0.25) {
    const steps = Math.round(sec / dt);
    for (let i = 0; i < steps; i++) world.update(dt);
}

describe("Container quay (NV17)", () => {
    test.each([
        [0, 18, 20], // water north (rows 20-21 water, 22-24 land)
        [1, 19, 18], // water east  (cols 19-21 land, 22-23 water)
        [2, 18, 19], // water south (rows 19-21 land, 22-23 water)
        [3, 20, 18]  // water west  (cols 20-21 water, 22-24 land)
    ])("accepts deep-water placement with 3 land / 2 water rows for facing %i", (facing, tx, ty) => {
        const env = setupWorld({ facing });
        const def = BUILDINGS[CONTAINER_QUAY_ID];
        const fp = orientedFootprint(def.width, def.height, facing, def);
        expect(fp.landOffsets).toHaveLength(24);
        expect(fp.waterOffsets).toHaveLength(16);

        const res = evaluateCoastalPlacement({
            tileMap: env.tileMap,
            tx,
            ty,
            def,
            facing,
            allowInitialBase: true
        });
        expect(res.valid).toBe(true);
        expect(res.facing).toBe(facing);

        const quay = placeQuay(env, tx, ty, facing);
        expect(quay.getComponent(BuildingComponent).coastalFacing).toBe(facing);
        expect(isPierBuilding(quay)).toBe(false);
    });

    test("refuses shallow water and narrow channels with SHALLOW_WATER", () => {
        const env = setupWorld({ facing: 2, shallowOnly: true });
        const res = evaluateCoastalPlacement({
            tileMap: env.tileMap,
            tx: 18,
            ty: 19,
            def: BUILDINGS[CONTAINER_QUAY_ID],
            facing: 2,
            allowInitialBase: true
        });
        expect(res.valid).toBe(false);
        expect(res.reason).toBe(COAST_REASONS.SHALLOW_WATER);
        expect(BUILD_MESSAGES[COAST_REASONS.SHALLOW_WATER]).toMatch(/deep water/i);

        // Also reject when a narrow island sits right across the berth strip.
        const deepEnv = setupWorld({ facing: 2 });
        deepEnv.tileMap.setTerrain(20, 25, TERRAIN.GROUND);
        const blocked = evaluateCoastalPlacement({
            tileMap: deepEnv.tileMap,
            tx: 18,
            ty: 19,
            def: BUILDINGS[CONTAINER_QUAY_ID],
            facing: 2,
            allowInitialBase: true
        });
        expect(blocked.valid).toBe(false);
        expect(blocked.reason).toBe(COAST_REASONS.SHALLOW_WATER);
    });

    test("allows only one ship at a time and queues others FIFO", () => {
        const env = setupWorld({ facing: 2 });
        const quay = placeQuay(env, 18, 19, 2);
        const s1 = makeShip(env, "factionA", { steel: 10 });
        const s2 = makeShip(env, "factionA", { steel: 10 });
        const s3 = makeShip(env, "factionA", { steel: 10 });

        expect(env.quaySys.requestBerth(quay, s1)).toEqual({ status: "berthed", berthed: true });
        expect(env.quaySys.requestBerth(quay, s2).status).toBe("queued");
        expect(env.quaySys.requestBerth(quay, s3).status).toBe("queued");

        const comp = quay.getComponent(ContainerQuayComponent);
        expect(comp.berthShipId).toBe(s1.id);
        expect(comp.queue).toEqual([s2.id, s3.id]);

        env.quaySys.releaseBerth(quay, s1);
        expect(comp.berthShipId).toBe(s2.id);
        expect(comp.queue).toEqual([s3.id]);
    });

    test("two cranes unload 1 box/3s each when powered, 1/3 speed unpowered, and respect era style", () => {
        expect(getQuayCraneStyle("1950s")).toBe("turning-rail-crane");
        expect(getQuayCraneStyle("2050")).toBe("tall-gantry");

        const powered = setupWorld({ facing: 2, era: "1950s" });
        const pq = placeQuay(powered, 18, 19, 2);
        const ps = makeShip(powered, "factionA", { steel: 40 });
        powered.quaySys.requestBerth(pq, ps);
        stepSeconds(powered.world, 3.0);
        // 2 cranes * 1 box (2 units) each in 3s = 4 units unloaded
        expect(quayTotalUnits(pq.getComponent(ContainerQuayComponent))).toBe(2 * QUAY_BOX_UNITS);
        expect(pq.getComponent(ContainerQuayComponent).craneStyle).toBe("turning-rail-crane");

        const unpowered = setupWorld({ facing: 2, era: "2050" });
        const uq = placeQuay(unpowered, 18, 19, 2);
        uq.getComponent(BuildingComponent).powered = false;
        const us = makeShip(unpowered, "factionA", { steel: 40 });
        unpowered.quaySys.requestBerth(uq, us);
        stepSeconds(unpowered.world, 3.0);
        expect(quayTotalUnits(uq.getComponent(ContainerQuayComponent))).toBe(0);
        stepSeconds(unpowered.world, 6.25); // total ~9.25s >= 3s / (1/3) = 9s
        expect(quayTotalUnits(uq.getComponent(ContainerQuayComponent))).toBe(2 * QUAY_BOX_UNITS);
        expect(uq.getComponent(ContainerQuayComponent).craneStyle).toBe("tall-gantry");
    });

    test("stops unloading when quay is full without losing cargo on ship, resumes when freed", () => {
        const env = setupWorld({ facing: 2 });
        const quay = placeQuay(env, 18, 19, 2);
        const ship = makeShip(env, "factionA", { steel: QUAY_MAX_UNITS + 20 });
        env.quaySys.depositToStacks(quay, "steel", QUAY_MAX_UNITS - 2);
        env.quaySys.requestBerth(quay, ship);

        stepSeconds(env.world, 10.0);
        const comp = quay.getComponent(ContainerQuayComponent);
        expect(quayTotalUnits(comp)).toBe(QUAY_MAX_UNITS);
        expect(ship.getComponent(TransportComponent).cargo.steel).toBe(QUAY_MAX_UNITS + 18);

        expect(env.quaySys.takeFromStacks(quay, "steel", 6)).toBe(6);
        stepSeconds(env.world, 4.0);
        expect(quayTotalUnits(comp)).toBe(QUAY_MAX_UNITS - 2);
        expect(ship.getComponent(TransportComponent).cargo.steel).toBe(QUAY_MAX_UNITS + 14);
    });

    test("inside base reach credits base stock at once with zero double-counting; outside stays on quay", () => {
        const inBase = setupWorld({ facing: 2 });
        const hq = inBase.factory.createBuilding("hq", 22 * T, 14 * T, "factionA");
        hq.getComponent(BuildingComponent).constructing = false;
        inBase.stocks.refresh();
        const beforeSteel = inBase.match.bases.factionA[0].goods.steel;

        const qIn = placeQuay(inBase, 18, 19, 2);
        inBase.quaySys.depositToStacks(qIn, "steel", 24);
        expect(inBase.match.bases.factionA[0].goods.steel).toBe(beforeSteel + 24);
        expect(qIn.getComponent(ContainerQuayComponent).inBaseReach).toBe(true);
        // Updating again must never double-count.
        inBase.world.update(0.5);
        expect(inBase.match.bases.factionA[0].goods.steel).toBe(beforeSteel + 24);

        const outBase = setupWorld({ facing: 2, width: 72, height: 72 });
        const farHq = outBase.factory.createBuilding("hq", 8 * T, 8 * T, "factionA");
        farHq.getComponent(BuildingComponent).constructing = false;
        outBase.stocks.refresh();
        const farBefore = outBase.match.bases.factionA[0].goods.steel;

        const qOut = placeQuay(outBase, 34, 19, 2);
        outBase.quaySys.depositToStacks(qOut, "steel", 24);
        outBase.world.update(0.5);
        expect(qOut.getComponent(ContainerQuayComponent).inBaseReach).toBe(false);
        expect(quayTotalsByMaterial(qOut.getComponent(ContainerQuayComponent)).steel).toBe(24);
        expect(outBase.match.bases.factionA[0].goods.steel).toBe(farBefore);
    });

    test("mine-truck hauls stacks from out-of-base quay to inland refinery using edge pickup", () => {
        const env = setupWorld({ facing: 2, width: 72, height: 72 });
        const ref = env.factory.createBuilding("refinery", 8 * T, 10 * T, "factionA");
        ref.getComponent(BuildingComponent).constructing = false;
        env.stocks.refresh();
        const beforeSteel = env.match.bases.factionA[0].goods.steel;

        const quay = placeQuay(env, 34, 19, 2);
        env.quaySys.depositToStacks(quay, "steel", 20);
        const approach = getQuayPickupPoint(quay, T);
        const truck = env.factory.createUnit("mine-truck", approach.x, approach.y, "factionA");
        env.world.update(0.1);
        expect(env.trucks.findBestExtractor(truck)?.id).toBe(quay.id);
        stepSeconds(env.world, 2.5);
        expect(quayTotalsByMaterial(quay.getComponent(ContainerQuayComponent)).steel || 0).toBeLessThan(20);
        expect(env.match.bases.factionA[0].goods.steel).toBe(beforeSteel);
    });

    test("railway may end at container-quay and trains haul stacked goods to an inland base", () => {
        expect(RULES.lines.railway.ends).toContain(CONTAINER_QUAY_ID);
        const env = setupWorld({ facing: 2, width: 72, height: 72 });
        const hq = env.factory.createBuilding("hq", 8 * T, 10 * T, "factionA");
        hq.getComponent(BuildingComponent).constructing = false;
        const station = env.factory.createBuilding("rail-station", 12 * T, 10 * T, "factionA");
        station.getComponent(BuildingComponent).constructing = false;
        env.tileMap.setBuildingOccupancy(station.id, 10, 9, 3, 2);
        env.stocks.refresh();
        addFactionResource(env.match, "factionA", "steel", 100);

        const quay = placeQuay(env, 36, 19, 2);
        env.quaySys.depositToStacks(quay, "steel", 18);
        env.world.update(0.1);

        const plan = env.base.planLine("factionA", { kind: "railway", fromId: station.id, toId: quay.id });
        expect({ ok: plan.ok, reason: plan.reason }).toEqual({ ok: true, reason: "ok" });
        expect(env.base.buildLine("factionA", { kind: "railway", fromId: station.id, toId: quay.id })).toBe(true);

        const line = env.transport.readLines("factionA").find((l) => l.kind === "railway");
        expect(line).toBeDefined();
        const { flows } = env.transport.flowsOf("factionA", line);
        const steelFlow = flows.find((f) => f.type === "steel");
        expect(steelFlow.amount).toBe(-18);
    });

    test("amphibious tanker-barge unloads diesel at container-quay", () => {
        const env = setupWorld({ facing: 2, width: 72, height: 72 });
        const quay = placeQuay(env, 34, 19, 2);
        const qPos = quay.getComponent(TransformComponent);
        const barge = env.factory.createUnit("tanker-barge", qPos.x, qPos.y + 2 * T, "factionA");
        const tb = barge.getComponent(TankerBargeComponent) || new TankerBargeComponent();
        tb.cargoType = "diesel";
        tb.cargoAmount = 16;
        if (!barge.hasComponent(TankerBargeComponent)) barge.addComponent(tb);
        env.world.refreshEntity(barge);

        env.oilSys.update(0.5);
        expect(barge.getComponent(TankerBargeComponent).cargoAmount).toBe(0);
        expect(quayTotalsByMaterial(quay.getComponent(ContainerQuayComponent)).diesel).toBe(16);
    });

    test("engineer capture transfers quay and all stacks without duplicating credited goods", () => {
        const env = setupWorld({ facing: 2 });
        const hqA = env.factory.createBuilding("hq", 22 * T, 14 * T, "factionA");
        hqA.getComponent(BuildingComponent).constructing = false;
        env.stocks.refresh();
        const beforeA = env.match.bases.factionA[0].goods.steel;

        const quay = placeQuay(env, 18, 19, 2, "factionA");
        env.quaySys.depositToStacks(quay, "steel", 16);
        expect(env.match.bases.factionA[0].goods.steel).toBe(beforeA + 16);
        const sA = makeShip(env, "factionA", { steel: 10 });
        env.quaySys.requestBerth(quay, sA);

        const cmds = new CommandSystem(env.world);
        const eng = env.factory.createUnit("engineer", 22 * T, 18 * T, "factionB");
        cmds.enqueue(COMMAND_TYPES.CAPTURE, { entityIds: [eng.id], targetId: quay.id }, { tick: 1, playerId: "factionB" });
        cmds.processTick(1, { world: env.world, match: env.match });
        stepSeconds(env.world, 2.0);

        expect(quay.getComponent(BuildingComponent).playerId).toBe("factionB");
        const qComp = quay.getComponent(ContainerQuayComponent);
        expect(qComp.berthShipId).toBeNull();
        expect(quayTotalsByMaterial(qComp).steel).toBe(16);
        expect(env.match.bases.factionA[0].goods.steel).toBe(beforeA);
    });

    test("weapon hits knock down stacks and burn/leak/drop by EC56 material", () => {
        const env = setupWorld({ facing: 2 });
        const quay = placeQuay(env, 18, 19, 2);
        const qPos = quay.getComponent(TransformComponent);
        const nearby = env.factory.createUnit("rifle", qPos.x, qPos.y - 2 * T, "factionB");
        const startHp = nearby.getComponent(HealthComponent).currentHealth;

        env.quaySys.depositToStacks(quay, "diesel", 2);
        env.quaySys.depositToStacks(quay, "steel", 2);
        env.quaySys.depositToStacks(quay, "crystal", 2);

        // Top of stack is crystal -> damages nearby unit
        const ev1 = env.quaySys.handleQuayHit(env.world, quay, 60);
        expect(ev1[0].kind).toBe("crystal-leak");
        expect(nearby.getComponent(HealthComponent).currentHealth).toBeLessThan(startHp);

        // Next is steel -> drops crate
        const ev2 = env.quaySys.handleQuayHit(env.world, quay, 60);
        expect(ev2[0].kind).toBe("crates");
        expect(env.match.droppedCrates.length).toBeGreaterThanOrEqual(1);

        // Next is diesel -> starts oil fire
        const ev3 = env.quaySys.handleQuayHit(env.world, quay, 60);
        expect(ev3[0].kind).toBe("fire");
        const fires = env.world.getEntitiesWith(OilFireComponent);
        expect(fires.length).toBeGreaterThanOrEqual(1);
    });

    test("save/load round-trip preserves ContainerQuayComponent, coastalFacing, and hashSimState", () => {
        const env = setupWorld({ facing: 1 });
        const quay = placeQuay(env, 19, 18, 1);
        const ship = makeShip(env, "factionA", { steel: 20 });
        env.quaySys.requestBerth(quay, ship);
        env.quaySys.depositToStacks(quay, "diesel", 6);
        stepSeconds(env.world, 1.5);

        const hashBefore = hashSimState(env.world);
        const saved = serializeMatch({
            world: env.world,
            matchState: env.match,
            tileMap: env.tileMap,
            seed: 12345
        });

        const w2 = new World();
        const m2 = createMatchState();
        const t2 = new TileMap({ width: 48, height: 48, tileSize: T });
        deserializeMatch(saved, { world: w2, matchState: m2, tileMap: t2 });
        expect(hashSimState(w2)).toBe(hashBefore);

        const loadedQuay = w2.getEntitiesWith(ContainerQuayComponent)[0];
        expect(loadedQuay).toBeDefined();
        expect(loadedQuay.getComponent(BuildingComponent).coastalFacing).toBe(1);
        expect(loadedQuay.getComponent(ContainerQuayComponent).berthShipId).toBe(ship.id);
        expect(quayTotalsByMaterial(loadedQuay.getComponent(ContainerQuayComponent)).diesel).toBe(6);
    });
});
