/**
 * Gate tests for B16: Barracks train infantry, vehicle factories build vehicles,
 * and airfields park newly built aircraft in a match.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { ReplayPlayer, ReplayRecorder } from "../../../core/ReplaySystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { resolveWeapons } from "../../../data/dataValidation.js";
import { resolveForFaction } from "../../../data/capabilities.js";
import { FACTION_IDS, normalizeDefinitions } from "../../../data/gameData.js";
import { basesOf } from "../../../game/baseStocks.js";
import { addFactionResource, createMatchState, getFactionResources } from "../../../game/matchState.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { HarvesterComponent } from "../../ResourceComponents.js";
import { Entity } from "../../Entity.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { BaseStockSystem } from "../../economy/BaseStockSystem.js";
import { MetalTruckComponent } from "../../economy/MetalTruckSystem.js";
import { MobileMineComponent } from "../../economy/MobileMineSystem.js";
import { PowerSystem } from "../../economy/PowerSystem.js";
import { World } from "../../World.js";
import { BaseControls } from "../../../ui/BaseControls.js";
import { BaseBuildingSystem, buildTimeMs } from "../BaseBuildingSystem.js";
import { BuildingProgressSystem } from "../BuildingProgressSystem.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const rules = read("rules");
const weapons = resolveWeapons(normalizeDefinitions(read("weapons")), new Map());
const baseBuildings = resolveWeapons(normalizeDefinitions(read("buildings")), weapons);
const baseUnits = resolveWeapons(normalizeDefinitions(read("units")), weapons);

function makeGameData(buildingDefs = baseBuildings, unitDefs = baseUnits) {
    return {
        rules,
        buildings: buildingDefs,
        units: unitDefs,
        weapons,
        getBuildingInfo: (id) => buildingDefs.get(id),
        getUnitInfo: (id) => unitDefs.get(id),
        getWeaponInfo: (id) => weapons.get(id),
        getPlaceholderTexture: () => PIXI.Texture.EMPTY,
        getTileSize: () => T,
        getFactionColor: () => 0xffffff
    };
}

const RICH_STOCK = {
    food: 500,
    concrete: 500,
    steel: 500,
    diesel: 500,
    copper: 500,
    crystal: 500,
    plastics: 500,
    helium: 500,
    "dirty-energy": 500,
    "clean-energy": 500
};

function createGame({
    faction = "factionA",
    startingResources = RICH_STOCK,
    researchedTiers = [1],
    mapWidth = 90,
    mapHeight = 40,
    buildingDefs = baseBuildings,
    unitDefs = baseUnits,
    withControls = false
} = {}) {
    const match = createMatchState({ startingResources, researchedTiers });
    const world = new World();
    const tileMap = new TileMap({ width: mapWidth, height: mapHeight, tileSize: T });
    const gameData = makeGameData(buildingDefs, unitDefs);
    const entityFactory = new EntityFactory(world, gameData);
    const pathfinding = new PathfindingSystem(world, tileMap);
    const progress = new BuildingProgressSystem(world, { match, tileSize: T, buildingDefs });
    const stocks = new BaseStockSystem(world, { match, tileSize: T, buildingDefs });
    const power = new PowerSystem(world, { buildingDefs, tileSize: T, match, rules });
    const refused = [];
    const ready = [];
    const base = new BaseBuildingSystem(world, {
        match,
        tileMap,
        entityFactory,
        buildingDefs,
        unitDefs,
        rules,
        power,
        progress,
        pathfinding,
        playerFaction: faction,
        onRefused: (side, msg) => refused.push({ side, msg }),
        onReady: (side, itemId, category) => ready.push({ side, itemId, category })
    });
    for (const system of [pathfinding, progress, stocks, power, base]) world.addSystem(system);
    const commands = new CommandSystem({ defaultPlayerId: faction });

    let viewCenter = { x: 10 * T, y: 12 * T };
    let controls = null;
    if (withControls) {
        controls = new BaseControls({
            application: { addToLayer: jest.fn(), view: null },
            camera: { screenWidth: 800, screenHeight: 600, screenToWorld: () => ({ ...viewCenter }), centerOn: (x, y) => { viewCenter = { x, y }; } },
            world,
            tileMap,
            base,
            power,
            progress,
            transport: { lines: new Map(), flows: new Map() },
            commandSystem: commands,
            selectionSystem: {
                selectedEntities: new Set(),
                toolActive: false,
                clearSelection() { this.selectedEntities.clear(); },
                selectEntity(entity) { this.selectedEntities.add(entity); }
            },
            faction
        });
    }

    const run = (seconds) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            commands.processTick(world.tick + 1, { world, match, onEvent: (event) => base.handleCommand(event) });
            world.stepFixedTick(1 / 15);
            controls?.update();
        }
    };
    const put = (type, tx, ty, side = faction) => {
        const { width, height } = buildingDefs.get(type);
        const entity = base.putUp(type, side, { tx, ty, width, height });
        tileMap.setBuildingOccupancy(entity.id, tx, ty, width, height);
        return entity;
    };
    const order = (type, payload, side = faction) => {
        const cmd = commands.enqueue(type, payload, { tick: world.tick + 1, playerId: side });
        run(1 / 15);
        return cmd;
    };
    const unitsOf = (side = faction, unitType = null) => [...world.entities].filter((e) => {
        if (!e.active || e.destroyed) return false;
        const u = e.getComponent(UnitComponent);
        return u && u.faction === side && (!unitType || u.unitType === unitType);
    });
    const setView = (tx, ty) => {
        viewCenter = { x: tx * T, y: ty * T };
        controls?.refresh();
    };
    const cleanup = () => controls?.destroy();
    return { world, match, tileMap, pathfinding, progress, stocks, power, base, commands, refused, ready, controls, run, put, order, unitsOf, setView, cleanup };
}

let game;
afterEach(() => {
    game?.cleanup();
    game = null;
});

describe("EC31: a new refinery comes with a harvester", () => {
    const refineryAt = [20, 10]; // 4 x 4 tiles
    const ring = (ground) => {
        for (let i = 19; i <= 24; i++) {
            for (const [x, y] of [[i, 9], [i, 14], [19, i - 10], [24, i - 10]]) game.tileMap.setTerrain(x, y, ground);
        }
        game.pathfinding.nav.refresh(19, 9, 24, 14);
    };

    test.each(FACTION_IDS)("one per refinery, once it stands complete, for nothing: %s", (faction) => {
        game = createGame({ faction });
        game.put("hq", 2, 10);
        game.put("power", 8, 10);
        const before = { ...getFactionResources(game.match, faction) };
        const refinery = game.put("refinery", ...refineryAt);
        game.progress.start(refinery);
        game.run(0.2);
        expect(refinery.getComponent(BuildingComponent).constructing).toBe(true);
        expect(game.unitsOf(faction, "harvester")).toHaveLength(0);
        game.run(10);
        const [harvester, ...more] = game.unitsOf(faction, "harvester");
        expect(more).toHaveLength(0);
        expect(harvester.hasComponent(HarvesterComponent)).toBe(true);
        expect(harvester.getComponent(TransformComponent).y).toBeGreaterThan(14 * T); // at the dock, on the south side
        for (const type of ["food", "steel", "crystal"]) expect(getFactionResources(game.match, faction)[type]).toBe(before[type]);

        harvester.active = false;
        const building = refinery.getComponent(BuildingComponent);
        building.powered = false;
        game.run(3);
        building.powered = true;
        game.run(3);
        expect(game.unitsOf(faction, "harvester")).toHaveLength(0);
        game.put("refinery", 30, 10);
        game.run(3);
        expect(game.unitsOf(faction, "harvester")).toHaveLength(1);
    });

    test("a mine that is built comes alone", () => {
        game = createGame();
        game.put("hq", 2, 10);
        game.put("power", 8, 10);
        game.put("refinery", 11, 10);
        game.put("factory", 11, 15);
        game.run(0.5);
        game.order(COMMAND_TYPES.BUILD, { itemId: "mobile-mine", category: "unit" });
        game.run(30);
        expect(game.unitsOf("factionA", "mobile-mine")).toHaveLength(1);
        expect(game.unitsOf("factionA", "mine-truck")).toHaveLength(0);
    });

    test("a refinery that is lost or sold while it goes up brings none", () => {
        game = createGame();
        const refineries = [game.put("refinery", 20, 10), game.put("refinery", 30, 10)];
        refineries.forEach((refinery) => game.progress.start(refinery));
        game.run(0.2);
        refineries[0].getComponent(HealthComponent).takeDamage(1e6);
        expect(game.progress.sell(refineries[1])).toBe(true);
        game.run(10);
        expect(game.unitsOf("factionA", "harvester")).toHaveLength(0);
    });

    test("without room it waits, also in a saved match, and then comes once for whoever owns the refinery", () => {
        game = createGame();
        ring(TERRAIN.CLIFF);
        game.put("refinery", ...refineryAt);
        game.run(5);
        expect(game.unitsOf("factionA", "harvester")).toHaveLength(0);

        const load = (from) => {
            const saved = serializeMatch({ world: from.world, match: from.match, commandSystem: from.commands });
            game = createGame();
            ring(TERRAIN.CLIFF);
            Object.assign(game.match, deserializeMatch(saved, { world: game.world, commandSystem: game.commands }).match);
        };
        load(game);
        game.run(3);
        expect(game.unitsOf("factionA", "harvester")).toHaveLength(0);
        const building = [...game.world.entities][0].getComponent(BuildingComponent);
        building.faction = building.playerId = "factionB";
        ring(TERRAIN.GROUND);
        game.run(3);
        expect(game.unitsOf("factionA", "harvester")).toHaveLength(0);
        expect(game.unitsOf("factionB", "harvester")).toHaveLength(1);

        load(game);
        ring(TERRAIN.GROUND);
        game.run(3);
        expect(game.unitsOf("factionB", "harvester")).toHaveLength(1);
    });
});

describe("B16: unit production in a match", () => {
    test.each(FACTION_IDS)("trains infantry, builds vehicles (including economy units), and parks aircraft on airfield for %s", (faction) => {
        game = createGame({ faction, researchedTiers: [1, 2, 3, 4] });
        game.put("hq", 2, 10);
        game.put("power", 8, 8);
        game.put("power-adv", 12, 8);
        game.put("power-adv", 20, 8);
        game.put("power", 8, 21);
        game.put("refinery", 8, 12);
        game.put("barracks", 8, 18);
        game.put("factory", 16, 14);
        game.put("radar", 25, 8);
        game.put("tech", 25, 11);
        game.put("repair", 25, 15);
        const airfield = game.put("airfield", 2, 24);
        // Leave a clear strip long enough for the largest bomber, even with no built-in runway.
        for (let x = 5; x < 29; x += 3) game.put("runway-piece", x, 24);
        game.run(0.5);

        const unitFor = (role) => resolveForFaction(role, "units", faction, baseUnits);
        const infantry = ["rifle", "rocket", "engineer"].map(unitFor);
        const vehicles = ["scout", "mine-truck", "mobile-mine", "harvester", "main-tank"].map(unitFor);
        for (const id of infantry) {
            game.order(COMMAND_TYPES.BUILD, { itemId: id, category: "unit" });
        }
        for (const id of vehicles) {
            game.order(COMMAND_TYPES.BUILD, { itemId: id, category: "unit" });
        }
        const airId = unitFor("air");
        const bomberId = unitFor("bomber");
        game.order(COMMAND_TYPES.BUILD, { itemId: airId, category: "unit" });
        game.order(COMMAND_TYPES.BUILD, { itemId: bomberId, category: "unit" });

        game.run(70);

        expect(game.unitsOf(faction, "harvester")).toHaveLength(2); // one came with the refinery
        for (const id of [...infantry, ...vehicles.filter((u) => u !== "harvester")]) {
            expect(game.unitsOf(faction, id)).toHaveLength(1);
        }
        expect(game.unitsOf(faction, "harvester")[0].hasComponent(HarvesterComponent)).toBe(true);
        expect(game.unitsOf(faction, "mine-truck")[0].hasComponent(MetalTruckComponent)).toBe(true);
        expect(game.unitsOf(faction, "mobile-mine")[0].hasComponent(MobileMineComponent)).toBe(true);

        const planes = [...game.unitsOf(faction, airId), ...game.unitsOf(faction, bomberId)];
        expect(planes).toHaveLength(2);
        const positions = planes.map((p) => p.getComponent(TransformComponent));
        for (const plane of planes) {
            const at = plane.getComponent(TransformComponent);
            expect(plane.getComponent(UnitComponent).parkedAirfieldId).toBe(airfield.id);
            expect(at.x).toBeGreaterThanOrEqual(2 * T);
            expect(at.x).toBeLessThanOrEqual(5 * T);
            expect(at.y).toBeGreaterThanOrEqual(24 * T);
            expect(at.y).toBeLessThanOrEqual(26 * T);
        }
        expect(Math.hypot(positions[0].x - positions[1].x, positions[0].y - positions[1].y)).toBeGreaterThan(T * 0.45);
    });

    test("two factories run independent queues of any length at normal speed, pay and pay from their own bases", () => {
        game = createGame({ faction: "factionA", withControls: true });
        game.put("hq", 2, 10);
        game.put("power", 8, 10);
        game.put("refinery", 11, 10);
        const fac1 = game.put("factory", 11, 15);

        game.put("hq", 62, 10);
        game.put("power", 68, 10);
        game.put("refinery", 71, 10);
        const fac2 = game.put("factory", 71, 15);
        game.run(0.5);

        // Give base 2 enough steel/food/concrete for one scout
        const [, base2] = basesOf(game.match, "factionA");
        base2.goods.food = 10;
        base2.goods.concrete = 10;
        base2.goods.steel = 20;
        game.match.resources.factionA.food += 10;
        game.match.resources.factionA.concrete += 10;
        game.match.resources.factionA.steel += 20;

        // Ten in the line of fac1: there is no longest line
        for (let i = 0; i < 10; i++) {
            game.order(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: fac1.id });
        }
        expect(game.refused).toHaveLength(0);

        // Order one patrol-car on the card of fac2, while the map shows the other base
        game.setView(13, 17);
        game.controls.select(fac2);
        document.querySelector("[data-unit=patrol-car]").click();
        game.run(0.2);
        expect(game.base.unitLineOf("factionA", "build-vehicles", fac1.id)).toHaveLength(10);
        expect(game.base.unitLineOf("factionA", "build-vehicles", fac2.id)).toHaveLength(1);

        // After one patrol-car build time, both factories finish exactly 1 patrol-car each (parallel, normal speed)
        const scoutSec = buildTimeMs(baseUnits.get("patrol-car")) / 1000;
        game.run(scoutSec + 0.5);
        expect(game.unitsOf("factionA", "patrol-car")).toHaveLength(2);
        expect(basesOf(game.match, "factionA")[1].goods.steel).toBe(8); // base 2 paid its own 12 steel
        expect(game.base.unitLineOf("factionA", "build-vehicles", fac1.id)).toHaveLength(9);
        expect(game.base.unitLineOf("factionA", "build-vehicles", fac2.id)).toHaveLength(0);

        // Cancel on the card of fac1 via the visible × button
        game.controls.select(fac1);
        expect(document.querySelector("[data-cancel=patrol-car]")).not.toBeNull();
        document.querySelector("[data-cancel=patrol-car]").click();
        game.run(0.2);
        expect(game.base.unitLineOf("factionA", "build-vehicles", fac1.id)).toHaveLength(8);
    });

    test("one press makes one thing, in the building on the card, and every building works at once", () => {
        game = createGame({ faction: "factionA", withControls: true });
        const bases = [0, 60].map((x) => ({
            hq: game.put("hq", 2 + x, 10), power: game.put("power-adv", 8 + x, 10), refinery: game.put("refinery", 11 + x, 10),
            barracks: game.put("barracks", 16 + x, 10), factory: game.put("factory", 11 + x, 15)
        }));
        game.run(0.5);
        const [first, second] = basesOf(game.match, "factionA");
        for (const type of ["food", "concrete", "steel"]) [first.goods[type], second.goods[type]] = [50, 50];
        const linesIn = ({ hq, barracks, factory }) => [
            game.base.lineOf("factionA", hq.id),
            game.base.unitLineOf("factionA", "build-infantry", barracks.id),
            game.base.unitLineOf("factionA", "build-vehicles", factory.id)
        ];
        const press = ({ hq, barracks, factory }) => {
            for (const [building, tile] of [[barracks, "[data-unit=containment-rifleman]"], [factory, "[data-unit=patrol-car]"], [hq, "[data-building=coal-power-station]"]]) {
                game.controls.select(building);
                document.querySelector(tile).click();
            }
            game.run(0.5);
        };

        // The map shows the first base all the time: where the player looks changes nothing
        game.setView(13, 12);
        press(bases[1]);
        expect(bases.map((base) => linesIn(base).map((line) => line.length))).toEqual([[0, 0, 0], [1, 1, 1]]);
        press(bases[0]);
        for (const base of bases) {
            expect(linesIn(base).map((line) => line.map(({ itemId }) => itemId))).toEqual([["coal-power-station"], ["containment-rifleman"], ["patrol-car"]]);
            for (const [entry] of linesIn(base)) expect(entry.progressMs).toBeGreaterThan(0);
        }
        expect(document.querySelector("[data-unit]")).toBeNull(); // the headquarters makes no units

        game.controls.select(bases[1].barracks);
        document.querySelector("[data-unit=bazooka-soldier]").dispatchEvent(new MouseEvent("click", { shiftKey: true }));
        game.run(0.2);
        expect(bases.map(({ barracks }) => game.base.unitLineOf("factionA", "build-infantry", barracks.id).length)).toEqual([1, 6]);
    });

    test("numbers on the card change to another building of the kind, and a double click goes there", () => {
        game = createGame({ faction: "factionA", withControls: true });
        // Both headquarters belong to one base
        const hqs = [game.put("hq", 2, 10), game.put("hq", 2, 20)];
        game.put("power-adv", 8, 10);
        game.put("refinery", 11, 10);
        const near = game.put("factory", 11, 15);
        const far = game.put("factory", 60, 15);
        game.run(0.5);
        const numbers = () => [...document.querySelectorAll("[data-producer]")]
            .map((node) => `${node.getAttribute("aria-pressed") === "true" ? "> " : ""}${[...node.children].map(({ textContent }) => textContent.replace(/\d+%/, "%")).filter(Boolean).join(" ")}`);
        const status = () => document.querySelector("#card-status").textContent;
        const number = (entity) => document.querySelector(`[data-producer="${entity.id}"]`);

        game.controls.select(hqs[1]);
        document.querySelector("[data-building=coal-power-station]").click();
        game.run(0.5);
        expect(hqs.map(({ id }) => game.base.lineOf("factionA", id).length)).toEqual([0, 1]);
        expect(numbers()).toEqual(["1", "> 2 %"]);

        game.controls.select(near);
        expect(numbers()).toEqual(["> 1", "2 !"]);
        expect(number(far).title).toContain("No power");
        number(far).click();
        expect(numbers()).toEqual(["1", "> 2 !"]);
        expect(game.controls.centre().x).toBe(10 * T); // the map stays
        document.querySelector("[data-unit=patrol-car]").click();
        game.run(0.2);
        expect(game.base.unitLineOf("factionA", "build-vehicles", far.id)).toHaveLength(1);
        expect(status()).toBe(`${baseUnits.get("patrol-car").name}: Paused: no power`);
        number(far).click();
        number(far).click();
        expect(game.controls.centre().x).toBe(62.5 * T);
    });

    test("a building that waits to be placed doesn't stop the next one of its kind", () => {
        game = createGame({ faction: "factionA", withControls: true });
        const hq = game.put("hq", 2, 10);
        game.run(0.5);
        game.controls.select(hq);
        document.querySelector("[data-building=coal-power-station]").click();
        game.run(6);
        expect(game.base.yardOf("factionA").ready).toEqual(["coal-power-station"]);
        document.querySelector("[data-another=coal-power-station]").click();
        game.run(0.2);
        expect(game.base.lineOf("factionA", hq.id).map(({ itemId }) => itemId)).toEqual(["coal-power-station"]);
        expect(game.base.yardOf("factionA").ready).toEqual(["coal-power-station"]);
    });

    test("unpowered factory pauses mid-build without losing progress or spending, and resumes when power returns", () => {
        game = createGame({ faction: "factionA", withControls: true });
        game.put("hq", 2, 10);
        const plant = game.put("power", 8, 10);
        game.put("refinery", 11, 10);
        const fac = game.put("factory", 11, 15);
        game.run(0.5);

        game.controls.select(fac);
        game.order(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: fac.id });
        game.run(2);
        const [entry] = game.base.unitLineOf("factionA", "build-vehicles", fac.id);
        expect(entry.progressMs).toBeGreaterThan(0);

        // Cut power
        plant.getComponent(HealthComponent).takeDamage(Infinity);
        plant.active = false;
        game.power.dirty = true;
        game.run(0.3);
        const pausedProgress = entry.progressMs;
        const steelWhileDark = getFactionResources(game.match, "factionA").steel;
        expect(entry.paused).toBe(true);
        expect(entry.pausedMessage).toBe("Paused: no power");
        expect(document.querySelector("[data-unit=patrol-car]").textContent).toContain("Paused: no power");

        game.run(5);
        expect(entry.progressMs).toBe(pausedProgress);
        expect(getFactionResources(game.match, "factionA").steel).toBe(steelWhileDark);
        expect(game.unitsOf("factionA", "patrol-car")).toHaveLength(0);

        // Restore power -> finishes from saved progress
        game.put("power", 8, 10);
        game.power.dirty = true;
        game.run(5);
        expect(game.unitsOf("factionA", "patrol-car")).toHaveLength(1);
    });

    test("missing materials pause only the short factory until resupplied", () => {
        game = createGame({
            faction: "factionA",
            startingResources: { food: 10, concrete: 10, steel: 2, "dirty-energy": 10 }
        });
        game.put("hq", 2, 10);
        game.put("power", 8, 10);
        game.put("refinery", 11, 10);
        const fac = game.put("factory", 11, 15);
        game.run(0.5);

        game.order(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: fac.id });
        game.run(3);
        const [entry] = game.base.unitLineOf("factionA", "build-vehicles", fac.id);
        expect(entry.paused).toBe(true);
        expect(entry.pausedMessage).toContain("Paused: waiting for Steel");

        addFactionResource(game.match, "factionA", "steel", 12);
        game.run(6);
        expect(game.unitsOf("factionA", "patrol-car")).toHaveLength(1);
    });

    test("blocked factory exit holds finished unit at 100% until freed, then spawns it", () => {
        game = createGame({ faction: "factionA" });
        game.put("hq", 2, 10);
        game.put("power", 25, 10);
        game.put("refinery", 11, 10);
        const fac = game.put("factory", 25, 15);
        // Box the 5x5 factory (25..29, 15..19) tightly with cliffs leaving zero adjacent exits
        for (let x = 24; x <= 30; x++) {
            game.tileMap.setTerrain(x, 14, TERRAIN.CLIFF);
            game.tileMap.setTerrain(x, 20, TERRAIN.CLIFF);
        }
        for (let y = 14; y <= 20; y++) {
            game.tileMap.setTerrain(24, y, TERRAIN.CLIFF);
            game.tileMap.setTerrain(30, y, TERRAIN.CLIFF);
        }
        game.pathfinding.nav.refresh(24, 14, 30, 20);
        game.run(0.5);

        game.order(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: fac.id });
        game.run(8);
        const [entry] = game.base.unitLineOf("factionA", "build-vehicles", fac.id);
        expect(entry.waitingForExit).toBe(true);
        expect(entry.pausedMessage).toBe("Exit blocked");
        expect(entry.progressMs).toBe(entry.buildTimeMs);
        expect(game.unitsOf("factionA", "patrol-car")).toHaveLength(0);

        // Save and restore while blocked at 100%
        const saved = serializeMatch({ world: game.world, match: game.match, commandSystem: game.commands });
        const restored = createGame({ faction: "factionA" });
        for (let x = 24; x <= 30; x++) {
            restored.tileMap.setTerrain(x, 14, TERRAIN.CLIFF);
            restored.tileMap.setTerrain(x, 20, TERRAIN.CLIFF);
        }
        for (let y = 14; y <= 20; y++) {
            restored.tileMap.setTerrain(24, y, TERRAIN.CLIFF);
            restored.tileMap.setTerrain(30, y, TERRAIN.CLIFF);
        }
        restored.pathfinding.nav.refresh(24, 14, 30, 20);
        Object.assign(restored.match, deserializeMatch(saved, { world: restored.world, commandSystem: restored.commands }).match);
        expect(restored.base.unitQueueOf("factionA", "build-vehicles").items[0].waitingForExit).toBe(true);
        restored.run(0.5);
        expect(restored.base.unitQueueOf("factionA", "build-vehicles").items[0].waitingForExit).toBe(true);
        expect(restored.unitsOf("factionA", "patrol-car")).toHaveLength(0);
        restored.cleanup();

        // Open the south exit -> unit spawns right away on the next tick
        for (let x = 25; x <= 29; x++) game.tileMap.setTerrain(x, 20, TERRAIN.GROUND);
        game.pathfinding.nav.refresh(25, 20, 29, 20);
        game.run(0.5);
        expect(game.unitsOf("factionA", "patrol-car")).toHaveLength(1);
        expect(game.base.unitLineOf("factionA", "build-vehicles", fac.id)).toHaveLength(0);
    });

    test("destroyed or sold factory cancels and refunds its own orders without touching a second factory", () => {
        game = createGame({ faction: "factionA" });
        game.put("hq", 2, 10);
        game.put("power-adv", 8, 10);
        game.put("refinery", 11, 10);
        const fac1 = game.put("factory", 11, 15);
        const fac2 = game.put("factory", 17, 15);
        game.run(0.5);

        const startSteel = getFactionResources(game.match, "factionA").steel;
        game.order(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: fac1.id });
        game.order(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: fac1.id });
        game.order(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: fac2.id });
        game.run(2);

        // Destroy fac1
        fac1.getComponent(HealthComponent).takeDamage(Infinity);
        fac1.active = false;
        game.run(0.5);
        expect(game.base.unitQueueOf("factionA", "build-vehicles").items.every((e) => e.payer === fac2.id)).toBe(true);

        // fac2 still finishes its own patrol-car
        game.run(5);
        expect(game.unitsOf("factionA", "patrol-car")).toHaveLength(1);
        expect(getFactionResources(game.match, "factionA").steel).toBe(startSteel - 12);

        // Now sell fac3 while it is training -> refund cancels immediately
        const fac3 = game.put("factory", 11, 22);
        game.run(0.5);
        const steelBeforeFac3 = getFactionResources(game.match, "factionA").steel;
        game.order(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: fac3.id });
        game.run(2);
        game.progress.sell(fac3);
        game.run(0.5);
        expect(game.base.unitQueueOf("factionA", "build-vehicles").items).toHaveLength(0);
        expect(getFactionResources(game.match, "factionA").steel).toBe(steelBeforeFac3);
    });

    test("a card lists only what its building makes, with faction names and locked reasons", () => {
        const buildings = new Map(baseBuildings);
        const units = new Map(baseUnits);
        buildings.set("hut-camp", { ...buildings.get("barracks"), id: "hut-camp", name: "Hut camp", factions: ["factionA"], covers: "barracks" });
        buildings.set("tank-works", { ...buildings.get("factory"), id: "tank-works", name: "Tank works", factions: ["factionA"], covers: "factory" });
        units.set("containment-rifleman", { ...units.get("rifle"), id: "containment-rifleman", name: "Containment rifleman", factions: ["factionA"], covers: "rifle" });
        units.set("line-tank", { ...units.get("main-tank"), id: "line-tank", name: "Line tank", factions: ["factionA"], covers: "main-tank" });

        game = createGame({ faction: "factionA", buildingDefs: buildings, unitDefs: units, withControls: true });
        game.put("hq", 2, 10);
        game.put("power", 8, 10);
        game.put("refinery", 11, 10);
        const camp = game.put("hut-camp", 16, 10);
        const works = game.put("tank-works", 20, 10);
        game.run(0.4);

        const listed = () => [...document.querySelectorAll("[data-unit]")].map((node) => node.dataset.unit);
        game.controls.select(camp);
        expect(document.querySelector("#base-panel h2").textContent).toBe("Hut camp");
        expect(listed()).toContain("containment-rifleman");
        expect(listed()).not.toContain("line-tank");
        game.controls.select(works);
        expect(listed()).toContain("patrol-car");
        expect(listed()).not.toContain("containment-rifleman");
        const locked = document.querySelector("[data-unit=heavy-gun-tank]");
        expect(locked.disabled).toBe(true);
        expect(locked.textContent).toContain("Needs");
    });

    test("training, cancelling, and ordering units replays deterministically", () => {
        Entity.nextId = 1;
        const live = createGame({ faction: "factionA" });
        live.put("hq", 2, 10);
        live.put("power", 8, 10);
        live.put("refinery", 11, 10);
        const barracks = live.put("barracks", 16, 10);
        const factory = live.put("factory", 11, 15);
        live.run(0.5);

        const recorder = new ReplayRecorder({ seed: 16 });
        const send = (type, payload) => {
            const cmd = live.commands.enqueue(type, payload, { tick: live.world.tick + 1, playerId: "factionA" });
            recorder.recordCommand(cmd);
            live.run(1 / 15);
        };

        send(COMMAND_TYPES.BUILD, { itemId: "containment-rifleman", category: "unit", buildingId: barracks.id });
        send(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: factory.id });
        send(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: factory.id });
        live.run(2);
        send(COMMAND_TYPES.CANCEL_BUILD, { itemId: "patrol-car", buildingId: factory.id });
        live.run(6);
        const [rifle] = live.unitsOf("factionA", "containment-rifleman");
        expect(rifle).toBeDefined();
        send(COMMAND_TYPES.MOVE, { entityIds: [rifle.id], x: 25 * T, y: 12 * T });
        live.run(2);
        recorder.finish({ finalTick: live.world.tick, finalHash: hashSimState(live.world) });

        Entity.nextId = 1;
        const playback = createGame({ faction: "factionA" });
        playback.put("hq", 2, 10);
        playback.put("power", 8, 10);
        playback.put("refinery", 11, 10);
        playback.put("barracks", 16, 10);
        playback.put("factory", 11, 15);
        playback.run(0.5);

        const player = new ReplayPlayer(recorder.toJSON());
        player.currentTick = playback.world.tick;
        const result = player.runToEnd({
            world: playback.world,
            match: playback.match,
            pathfindingSystem: playback.pathfinding,
            onEvent: (event) => playback.base.handleCommand(event)
        });
        expect(result.matchesExpected).toBe(true);
        expect(playback.unitsOf("factionA", "containment-rifleman")).toHaveLength(1);
        expect(playback.unitsOf("factionA", "patrol-car")).toHaveLength(1);
        expect(getFactionResources(playback.match, "factionA")).toEqual(getFactionResources(live.match, "factionA"));
    });
});
