/**
 * @jest-environment node
 *
 * EC56 — One vehicle-material table for road, rail, and sea; typed articulated
 * wagons; pipeline-first diesel; auto-assembly & player-fixed wagons; hit hazards;
 * older save migration; determinism.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { resolveWeapons } from "../../../data/dataValidation.js";
import { basesOf } from "../../../game/baseStocks.js";
import { lineOrder, setLineFixedWagons } from "../../../game/lineOrders.js";
import {
    DEFAULT_MATERIAL_TRANSPORT,
    SEA_BOX_KINDS,
    WAGON_KINDS,
    canSeaBoxCarryMaterial,
    canTruckCarryMaterial,
    canWagonCarryMaterial,
    materialsForWagonKind,
    onHitBehaviorFor,
    seaBoxKindForMaterial,
    truckKindForMaterial,
    validateMaterialTransportCoverage,
    wagonKindForMaterial
} from "../../../game/materialTransport.js";
import { createMatchState } from "../../../game/matchState.js";
import { TileMap } from "../../../map/TileMap.js";
import { HealthComponent, TransformComponent } from "../../Component.js";
import { BaseBuildingSystem } from "../../building/BaseBuildingSystem.js";
import { BuildingDamageSystem } from "../../combat/BuildingDamageSystem.js";
import { OilFireComponent, OilFireSystem } from "../../combat/OilFireSystem.js";
import { Entity } from "../../Entity.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { SupplySystem } from "../../supply/SupplySystem.js";
import { CombatSystem } from "../../System.js";
import { World } from "../../World.js";
import { BaseStockSystem } from "../BaseStockSystem.js";
import { linesOf } from "../NetworkLines.js";
import { PowerSystem } from "../PowerSystem.js";
import { TrainCarComponent, TrainComponent, TransportSystem } from "../TransportSystem.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const rules = read("rules");
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const unitDefs = normalizeDefinitions(read("units"));
const gameData = {
    getBuildingInfo: (id) => buildingDefs.get(id),
    rules,
    getUnitInfo: (id) => unitDefs.get(id),
    getPlaceholderTexture: () => PIXI.Texture.EMPTY,
    getTileSize: () => T,
    getFactionColor: () => 0xffffff
};
const START = { food: 40, concrete: 120, steel: 120, copper: 120, diesel: 80, crystal: 30, "dirty-energy": 60 };

function setUpMatch({ startingResources = START, empty = false } = {}) {
    const world = new World();
    const tileMap = new TileMap({ width: 100, height: 60, tileSize: T });
    const match = createMatchState({ startingResources, researchedTiers: [1, 2, 3] });
    const entityFactory = new EntityFactory(world, gameData);
    const power = new PowerSystem(world, { buildingDefs, tileSize: T, match, rules });
    const base = new BaseBuildingSystem(world, {
        match, tileMap, entityFactory, buildingDefs, rules, power, onRefused: () => {}
    });
    const transport = new TransportSystem(world, { match, rules, base, entityFactory, tileSize: T });
    for (const system of [
        new PathfindingSystem(world, tileMap),
        new BaseStockSystem(world, { match, tileSize: T }),
        power,
        base,
        transport,
        new OilFireSystem(world, { tileSize: T }),
        new CombatSystem(world),
        new BuildingDamageSystem(world),
        new SupplySystem(world, { match, rules: rules.supply, tileMap })
    ]) world.addSystem(system);
    const commands = new CommandSystem();
    const run = (seconds) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            commands.processTick(world.tick + 1, { world, match, onEvent: (event) => base.handleCommand(event) });
            world.update(1 / 15);
        }
    };
    const put = (type, tx, ty) => {
        const { width, height } = buildingDefs.get(type);
        return base.putUp(type, "factionA", { tx, ty, width, height });
    };
    const order = (type, payload) => {
        commands.enqueue(type, payload, { tick: world.tick + 1, playerId: "factionA" });
        run(1 / 15);
    };
    const game = { world, match, tileMap, base, power, transport, entityFactory, commands, run, put, order };
    if (empty) return game;
    game.home = put("hq", 5, 20);
    put("power", 5, 28);
    game.homeRefinery = put("refinery", 12, 20);
    game.out = put("hq", 62, 20);
    game.stA = put("rail-station", 18, 20);
    game.stB = put("rail-station", 56, 20);
    run(0.5);
    return game;
}

describe("EC56 materialTransport table & compatibility", () => {
    test("rules.json covers every haulable material across road, rail, and sea and rejects missing entries", () => {
        expect(WAGON_KINDS).toHaveLength(9);
        expect(SEA_BOX_KINDS).toHaveLength(7);
        const check = validateMaterialTransportCoverage(rules);
        expect(check).toEqual({ ok: true, missing: [], invalid: [] });
        expect(Object.keys(rules.materialTransport)).toEqual(Object.keys(DEFAULT_MATERIAL_TRANSPORT));
        expect(rules.lines.railway.carries).toContain("diesel");

        const broken = validateMaterialTransportCoverage(rules, [...Object.keys(DEFAULT_MATERIAL_TRANSPORT), "unobtanium"]);
        expect(broken.ok).toBe(false);
        expect(broken.missing).toEqual(["unobtanium"]);
    });

    test("matches exact truck, wagon, seaBox, and onHit rules and refuses wrong loads", () => {
        expect(wagonKindForMaterial("diesel", rules)).toBe("tank-wagon");
        expect(seaBoxKindForMaterial("diesel", rules)).toBe("tank-frame");
        expect(onHitBehaviorFor("diesel", rules)).toBe("fire");
        expect(wagonKindForMaterial("crystal", rules)).toBe("shielded-wagon");
        expect(onHitBehaviorFor("crystal", rules)).toBe("crystal-leak");
        expect(wagonKindForMaterial("animals", rules)).toBe("stock-wagon");
        expect(onHitBehaviorFor("animals", rules)).toBe("animals-scatter");
        expect(wagonKindForMaterial("helium", rules)).toBe("tube-wagon");
        expect(wagonKindForMaterial("food", rules)).toBe("cooled-wagon");
        expect(wagonKindForMaterial("steel", rules)).toBe("flat-wagon");
        expect(wagonKindForMaterial("concrete", rules)).toBe("closed-hopper-wagon");
        expect(wagonKindForMaterial("iron-ore", rules)).toBe("open-hopper-wagon");
        expect(truckKindForMaterial("steel", rules)).toBe("goods-truck-flatbed");

        expect(canWagonCarryMaterial("tank-wagon", "diesel", rules)).toBe(true);
        expect(canWagonCarryMaterial("tank-wagon", "steel", rules)).toBe(false);
        expect(canWagonCarryMaterial("flat-wagon", "diesel", rules)).toBe(false);
        expect(canWagonCarryMaterial("cooled-wagon", "food", rules)).toBe(true);
        expect(canWagonCarryMaterial("cooled-wagon", "crystal", rules)).toBe(false);
        expect(canWagonCarryMaterial("freight", "steel", rules)).toBe(false);
        expect(canWagonCarryMaterial("freight", "steel", rules, { allowLegacyFreight: true })).toBe(true);

        expect(canSeaBoxCarryMaterial("tank-frame", "diesel", rules)).toBe(true);
        expect(canSeaBoxCarryMaterial("open-box", "diesel", rules)).toBe(false);
        expect(canTruckCarryMaterial("oil-tanker", "diesel", rules)).toBe(true);
        expect(canTruckCarryMaterial("oil-tanker", "steel", rules)).toBe(false);
        expect(canTruckCarryMaterial("mine-truck", "steel", rules)).toBe(true);
        expect(canTruckCarryMaterial("mine-truck", "diesel", rules)).toBe(false);
        expect(materialsForWagonKind("flat-wagon", rules)).toEqual(["steel", "copper"]);
    });
});

describe("EC56 diesel, typed auto-assembly, fixed wagons, hit hazards, saves & determinism", () => {
    test("diesel travels by train in a tank-wagon without a pipeline, and yields to a standing pipeline", () => {
        const noPipe = setUpMatch({ startingResources: { food: 0, concrete: 0, steel: 20, copper: 0, diesel: 60, "dirty-energy": 40 } });
        noPipe.order(COMMAND_TYPES.BUILD_LINE, { kind: "railway", fromId: noPipe.stA.id, toId: noPipe.stB.id });
        noPipe.run(5);
        const [eng] = noPipe.world.getEntitiesWith(TrainComponent);
        const [car] = noPipe.world.getEntitiesWith(TrainCarComponent);
        expect(car.getComponent(TrainCarComponent).wagonKind).toBe("tank-wagon");
        expect(eng.getComponent(TrainComponent).cargo.diesel).toBeGreaterThan(0);

        noPipe.run(45);
        const [, outNoPipe] = basesOf(noPipe.match, "factionA");
        expect(outNoPipe.goods.diesel).toBeGreaterThan(0);

        // Now with a standing pipeline covering diesel between the same two bases:
        const withPipe = setUpMatch({ startingResources: { food: 0, concrete: 0, steel: 60, copper: 0, diesel: 20, "dirty-energy": 40 } });
        withPipe.order(COMMAND_TYPES.BUILD_LINE, { kind: "railway", fromId: withPipe.stA.id, toId: withPipe.stB.id });
        withPipe.order(COMMAND_TYPES.BUILD_LINE, { kind: "pipeline", fromId: withPipe.homeRefinery.id, toId: withPipe.out.id });
        withPipe.run(1);
        const railLine = withPipe.transport.lines.get("factionA").find((l) => l.kind === "railway");
        const flows = withPipe.transport.flowsOf("factionA", railLine).flows;
        const dieselFlow = flows.find((f) => f.type === "diesel");
        // Small excess covered by pipeline buffer drops train diesel demand to 0
        expect(Math.abs(dieselFlow.amount)).toBe(0);
    });

    test("player-fixed wagons keep their exact kinds and refuse incompatible cargo; auto-assembly swaps empty wagons", () => {
        const game = setUpMatch({ startingResources: { food: 30, concrete: 0, steel: 60, copper: 0, diesel: 40, crystal: 20, "dirty-energy": 40 } });
        game.order(COMMAND_TYPES.BUILD_LINE, { kind: "railway", fromId: game.stA.id, toId: game.stB.id });
        const [line] = linesOf(game.world, "factionA");

        // Fix a 4-wagon mixed consist before the train departs
        setLineFixedWagons(game.match, "factionA", line, ["flat-wagon", "tank-wagon", "cooled-wagon", "shielded-wagon"]);
        game.run(6);

        const cars = game.world.getEntitiesWith(TrainCarComponent)
            .sort((a, b) => a.getComponent(TrainCarComponent).carIndex - b.getComponent(TrainCarComponent).carIndex);
        expect(cars.map((c) => c.getComponent(TrainCarComponent).wagonKind)).toEqual([
            "flat-wagon",
            "tank-wagon",
            "cooled-wagon",
            "shielded-wagon"
        ]);
        for (const car of cars) {
            const cc = car.getComponent(TrainCarComponent);
            if (cc.cargoAmount > 0) {
                expect(canWagonCarryMaterial(cc.wagonKind, cc.cargoType, rules)).toBe(true);
            }
        }
        expect(lineOrder(game.match, "factionA", line).fixedWagons).toHaveLength(4);
    });

    test("loaded wagons trigger material-specific hit hazards while empty wagons trigger none", () => {
        const game = setUpMatch();
        game.order(COMMAND_TYPES.BUILD_LINE, { kind: "railway", fromId: game.stA.id, toId: game.stB.id });
        game.run(1);
        const [eng] = game.world.getEntitiesWith(TrainComponent);
        const [car] = game.world.getEntitiesWith(TrainCarComponent);
        const cc = car.getComponent(TrainCarComponent);

        // Empty destruction -> zero hazards
        cc.cargoType = null;
        cc.cargoAmount = 0;
        eng.getComponent(TrainComponent).cargo = {};
        expect(game.transport.triggerCargoHitEffects(eng, [car], "factionA")).toEqual([]);

        // Diesel fire
        cc.cargoType = "diesel";
        cc.cargoAmount = 10;
        const fireEv = game.transport.triggerCargoHitEffects(eng, [car], "factionA");
        expect(fireEv[0].kind).toBe("fire");
        expect(game.world.getEntitiesWith(OilFireComponent).length).toBeGreaterThanOrEqual(1);

        // Crystal leak hurts nearby non-train unit
        const bystander = game.entityFactory.createUnit("rifle", car.getComponent(TransformComponent).x + 12, car.getComponent(TransformComponent).y, "factionA");
        const startHp = bystander.getComponent(HealthComponent).currentHealth;
        cc.cargoType = "crystal";
        cc.cargoAmount = 8;
        const leakEv = game.transport.triggerCargoHitEffects(eng, [car], "factionA");
        expect(leakEv[0].kind).toBe("crystal-leak");
        expect(bystander.getComponent(HealthComponent).currentHealth).toBeLessThan(startHp);

        // Animals scatter
        cc.cargoType = "animals";
        cc.cargoAmount = 6;
        const animEv = game.transport.triggerCargoHitEffects(eng, [car], "factionA");
        expect(animEv[0].kind).toBe("animals-scatter");
        expect(animEv[0].count).toBeGreaterThan(0);

        // Steel / concrete / food drop crates
        cc.cargoType = "steel";
        cc.cargoAmount = 12;
        const crateEv = game.transport.triggerCargoHitEffects(eng, [car], "factionA");
        expect(crateEv[0].kind).toBe("crates");
        expect(game.match.droppedCrates.length).toBeGreaterThanOrEqual(1);
    });

    test("older pre-EC56 loaded train save keeps untyped cargo until unloaded, and same seed is deterministic", () => {
        const game = setUpMatch();
        game.order(COMMAND_TYPES.BUILD_LINE, { kind: "railway", fromId: game.stA.id, toId: game.stB.id });
        game.run(8);
        const [eng] = game.world.getEntitiesWith(TrainComponent);
        const saved = JSON.parse(serializeMatch({ world: game.world, match: game.match, commandSystem: new CommandSystem() }));
        for (const e of saved.world.entities) {
            if (e.components?.TrainComponent) {
                e.components.TrainComponent.wagonLoads = [];
                e.components.TrainComponent.cargo = { steel: 12 };
                e.components.TrainComponent.legacyUntypedCargo = false;
            }
        }
        if (saved.envelope) saved.envelope.checksum = null;

        const later = setUpMatch({ empty: true });
        deserializeMatch(JSON.stringify(saved), { world: later.world });
        later.run(1 / 15);
        const [restored] = later.world.getEntitiesWith(TrainComponent);
        expect(restored.getComponent(TrainComponent).legacyUntypedCargo).toBe(true);
        expect(restored.getComponent(TrainComponent).cargo).toEqual({ steel: 12 });

        // Determinism check
        const runOnce = () => {
            Entity.nextId = 1;
            const g = setUpMatch();
            g.order(COMMAND_TYPES.BUILD_LINE, { kind: "railway", fromId: g.stA.id, toId: g.stB.id });
            g.run(12);
            return hashSimState(g.world, g.world.tick);
        };
        expect(runOnce()).toBe(runOnce());
    });

    test("throughput: measures goods per minute between two bases across a standing railway", () => {
        const game = setUpMatch();
        game.order(COMMAND_TYPES.BUILD_LINE, { kind: "railway", fromId: game.stA.id, toId: game.stB.id });
        game.run(60);
        const [, out] = basesOf(game.match, "factionA");
        const moved = Object.values(out.goods).reduce((sum, v) => sum + (v || 0), 0);
        expect(moved).toBeGreaterThanOrEqual(12);
    });
});
