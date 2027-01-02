/** Cards for what is not the player's (UI42): each kind once, what the fog hides, and who is sent. */
import fs from "node:fs";
import { beforeEach, describe, expect, test } from "@jest/globals";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, createCommand } from "../../core/CommandSystem.js";
import { normalizeDefinitions } from "../../data/gameData.js";
import { resolveWeapons } from "../../data/dataValidation.js";
import { BuildingComponent, CommandComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { ResourceNodeComponent } from "../../ecs/ResourceComponents.js";
import { ShipWreckComponent } from "../../ecs/combat/shipWrecks.js";
import { spawnWreck } from "../../ecs/combat/UnitDeathSystem.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { hitTestPoint } from "../../ecs/selectionMath.js";
import { World } from "../../ecs/World.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { describeThing, thingAt } from "../foundThings.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const unitDefs = resolveWeapons(normalizeDefinitions(read("units")), normalizeDefinitions(read("weapons")));
const gameData = {
    getBuildingInfo: (id) => buildingDefs.get(id), getUnitInfo: (id) => unitDefs.get(id),
    getPlaceholderTexture: () => PIXI.Texture.EMPTY, getTileSize: () => T, getFactionColor: () => 0xffffff
};

let world;
let factory;
let view;
let hidden; // ids that fog or a net hides
let dark; // tiles out of sight now, as "x,y"
let unknown; // tiles that nobody has ever seen

const SITE = {
    id: "pit-1", resourceType: "copper", centerX: 51, centerY: 11,
    seamTiles: [50, 51, 52].map((x) => ({ x, y: 11, pocketId: "a", resourceType: "copper", amount: 100 })),
    pockets: [{ id: "a", resourceType: "copper" }]
};

beforeEach(() => {
    world = new World();
    factory = new EntityFactory(world, gameData);
    hidden = new Set();
    dark = new Set();
    unknown = new Set();
    const tileMap = new TileMap({ width: 80, height: 40, tileSize: T });
    const isShown = (entity) => !hidden.has(entity.id);
    view = {
        world, tileMap, buildingDefs, unitDefs, playerId: "factionA", faction: "factionA", stripMines: [SITE],
        dieselSeeps: [{ id: "seep-1", x: 60, y: 20 }], isShown,
        entityAt: (x, y) => hitTestPoint(world.entities, x, y, { accept: isShown }),
        isTileSeen: (tx, ty) => !dark.has(`${tx},${ty}`) && !unknown.has(`${tx},${ty}`),
        isExplored: (tx, ty) => !unknown.has(`${tx},${ty}`),
        nameOfSide: (side) => ({ factionB: "the Front", factionC: "Geneva" })[side] ?? side
    };
});

const px = (tile) => (tile + 0.5) * T;
const unit = (type, tx, ty, side = "factionA") => factory.createUnit(type, px(tx), px(ty), side);
const at = (tx, ty) => thingAt(view, px(tx), px(ty));
const card = (tx, ty) => describeThing(view, at(tx, ty));
const crystal = (tx, ty, amount = 200) => {
    const entity = factory.createResource(px(tx), px(ty), "crystal");
    const node = entity.getComponent(ResourceNodeComponent);
    node.maxAmount = Math.max(node.maxAmount, amount);
    node.currentAmount = amount;
    return entity;
};
const wreck = (tx, ty, unitType = "line-tank") => spawnWreck(world, { x: px(tx), y: px(ty), unitType, faction: "factionB", salvageValue: 6 });

describe("each kind once", () => {
    test("an enemy unit: name, side and health, and nothing that it does", () => {
        const tank = unit("light-tank", 10, 10, "factionB");
        const health = tank.getComponent(HealthComponent);
        health.currentHealth = health.maxHealth / 2;
        tank.getComponent(CommandComponent).issueCommand("attack", { x: 1, y: 2 });
        const shown = card(10, 10);
        expect(shown).toEqual({ title: unitDefs.get("light-tank").name, health: 0.5, lines: ["The Front, an enemy."], send: null });
    });

    test("an enemy building: an engineer could take it, and its line and stock stay secret", () => {
        const { width, height } = buildingDefs.get("barracks");
        const barracks = factory.createBuilding("barracks", (20 + width / 2) * T, (10 + height / 2) * T, "factionB");
        Object.assign(barracks.getComponent(BuildingComponent), { productionQueue: [{ itemId: "rifle" }] });
        expect(card(20, 10)).toMatchObject({ health: 1, send: { disabledReason: expect.stringContaining("no engineer") } });
        expect(JSON.stringify(card(20, 10))).not.toMatch(/rifle|queue/);
        const engineer = unit("engineer", 24, 10);
        expect(card(20, 10).send.orders).toEqual([{ type: COMMAND_TYPES.CAPTURE, payload: { entityIds: [engineer.id], targetId: barracks.id } }]);
    });

    test("a canvas copy is called what it looks like until somebody finds it out", () => {
        const { width, height } = buildingDefs.get("decoy-site");
        const site = factory.createBuilding("decoy-site", (20 + width / 2) * T, (10 + height / 2) * T, "factionB");
        expect(card(20, 10).title).toBe(buildingDefs.get("desert-workshop").name);
        site.getComponent(BuildingComponent).decoyRevealed = true;
        expect(card(20, 10).title).toBe(buildingDefs.get("decoy-site").name);
        unit("decoy-truck", 30, 10, "factionB");
        expect(card(30, 10).title).toBe("Truck");
    });

    test("a wreck says what is in it, and only the side that has mechanics can send one", () => {
        const entity = wreck(10, 10);
        expect(card(10, 10)).toMatchObject({ title: `Wreck: ${unitDefs.get("line-tank").name}`, send: null });
        expect(card(10, 10).lines.join(" ")).toMatch(/\d+ steel.*Only the Liberation Front/);
        Object.assign(view, { playerId: "factionB", faction: "factionB" });
        const mechanic = unit("salvage-mechanic", 15, 10, "factionB");
        const { x, y } = entity.getComponent(TransformComponent);
        expect(card(10, 10).send.orders).toEqual([{ type: COMMAND_TYPES.MOVE, payload: { entityIds: [mechanic.id], x, y, queued: false } }]);
    });

    test("a sunken ship says who can pass", () => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(px(10), px(10)));
        entity.addComponent(new ShipWreckComponent({ shipType: "gunboat", blockLevel: 2, tiles: [{ tx: 10, ty: 10 }, { tx: 11, ty: 10 }] }));
        world.refreshEntity(entity);
        expect(card(11, 10).title).toMatch(/^Sunken ship: /);
        expect(card(11, 10).lines[0]).toBe("Large ships have to go round it.");
    });

    test("a crystal field counts what hangs together, and only what is in sight", () => {
        for (const [x, y] of [[10, 10], [11, 10], [12, 11], [20, 10]]) crystal(x, y, 100);
        expect(card(10, 10).lines[0]).toBe("About 300 crystal on 3 tiles that you see.");
        dark.add("12,11");
        expect(card(10, 10).lines[0]).toBe("About 200 crystal on 2 tiles that you see.");
    });

    test("ore and oil say what unpacks there, also when nobody looks there now", () => {
        dark.add("51,11").add("60,20");
        expect(card(51, 11)).toMatchObject({ title: "Copper ore", send: { label: "Send a mobile mine" } });
        expect(card(51, 11).lines.join(" ")).toContain("This patch is free for a mobile mine.");
        expect(card(61, 21)).toMatchObject({ title: "Oil seep", send: { label: "Send an oil rig" } });
    });

    test("a bridge, a wild herd and plain ground", () => {
        view.tileMap.setTerrain(30, 30, TERRAIN.BRIDGE);
        expect(card(30, 30)).toMatchObject({ title: "Bridge", send: null });
        for (const x of [10, 11]) factory.createAnimal("deer", px(x), px(20), { herd: "h1", age: 100 });
        factory.createAnimal("deer", px(40), px(20), { herd: "h2", age: 100 });
        expect(card(10, 20)).toMatchObject({ title: "2 deer" });
        expect(card(10, 20).lines).toContain("Hunting them all brings 8 food.");
        expect(at(70, 30)).toBeNull();
    });

    test("what is the player's own, or a town's, has other cards", () => {
        unit("light-tank", 10, 10);
        expect(card(10, 10)).toBeNull();
        const house = factory.createBuilding("barracks", px(20), px(20), "neutral");
        house.getComponent(BuildingComponent).townId = "town-1";
        expect(card(20, 20)).toBeNull();
    });
});

describe("nothing that fog or radar would hide", () => {
    test("a hidden enemy can't be found by clicking, and its card closes when it goes out of sight", () => {
        const tank = unit("light-tank", 10, 10, "factionB");
        const thing = at(10, 10);
        expect(describeThing(view, thing)).not.toBeNull();
        hidden.add(tank.id);
        expect(describeThing(view, thing)).toBeNull();
        expect(at(10, 10)).toBeNull();
    });

    test("wrecks, crystals, animals and ships in the dark give nothing away", () => {
        wreck(10, 10);
        crystal(12, 10);
        factory.createAnimal("deer", px(14), px(10), { herd: "h1", age: 100 });
        const found = [10, 12, 14].map((x) => at(x, 10));
        expect(found.map(({ kind }) => kind)).toEqual(["wreck", "crystal", "herd"]);
        for (const x of [10, 12, 14]) dark.add(`${x},10`);
        expect(found.map((thing) => describeThing(view, thing))).toEqual([null, null, null]);
        expect([10, 12, 14].map((x) => card(x, 10))).toEqual([null, null, null]);
    });

    test("ore, oil and bridges on land that nobody has seen stay unknown", () => {
        view.tileMap.setTerrain(30, 30, TERRAIN.BRIDGE);
        unknown.add("51,11").add("60,20").add("30,30");
        expect([at(51, 11), at(60, 20), at(30, 30)]).toEqual([null, null, null]);
    });

    test("an enemy mine or rig on the spot shows only once it is seen", () => {
        const foe = unit("mobile-mine", 51, 11, "factionB");
        Object.assign(foe.getComponent(MobileMineComponent), { unpacked: true, stripMineId: "pit-1", pocketId: "a" });
        const rig = unit("oil-rig", 60, 20, "factionB");
        Object.assign(rig.getComponent(MobileMineComponent), { unpacked: true, stripMineId: "seep-1" });
        const ore = { kind: "ore", tx: 50, ty: 11 };
        const oil = { kind: "oil", id: "seep-1" };
        expect(describeThing(view, ore).lines.join(" ")).toContain("taken by a mine");
        expect(describeThing(view, oil).lines).toEqual(["An oil rig already pumps here."]);
        hidden.add(foe.id).add(rig.id);
        expect(describeThing(view, ore).lines.join(" ")).toContain("free for a mobile mine");
        expect(describeThing(view, oil).lines[0]).toMatch(/An oil rig unpacks here/);
    });
});

describe("who is sent", () => {
    test("the nearest one that is free, not the one with an order, in a carrier or of another side", () => {
        const [busy, aboard, foe, near, far] = [52, 53, 54, 45, 30].map((x, i) => unit("mobile-mine", x, 14, i === 2 ? "factionB" : "factionA"));
        busy.getComponent(CommandComponent).issueCommand("move", { x: 0, y: 0 });
        aboard.getComponent(UnitComponent).embarkedInId = 999;
        expect(foe.active).toBe(true);
        const orders = () => card(51, 11).send.orders;
        expect(orders().map(({ type, payload }) => [type, payload.entityIds])).toEqual([[COMMAND_TYPES.MOVE, [near.id]], [COMMAND_TYPES.DEPLOY, [near.id]]]);
        expect(orders()[1].payload).toMatchObject({ tx: 51, ty: 11, deployed: true, queued: true });
        near.active = false;
        expect(orders()[0].payload.entityIds).toEqual([far.id]);
        far.active = false;
        expect(card(51, 11).send).toMatchObject({ disabledReason: expect.stringContaining("no mobile mine free"), orders: [] });
    });

    test("a harvester at its usual work is free, one that the player sent is not", () => {
        crystal(10, 10);
        const harvester = unit("harvester", 14, 10);
        expect(card(10, 10).send.orders[0]).toMatchObject({ type: COMMAND_TYPES.HARVEST, payload: { entityIds: [harvester.id] } });
        harvester.getComponent(UnitComponent).workOrder = { mode: "harvest", targetId: 1 };
        expect(card(10, 10).send.orders).toEqual([]);
    });

    test("every order is one that the match takes", () => {
        crystal(10, 10);
        factory.createAnimal("deer", px(14), px(20), { herd: "h1", age: 100 });
        const { width, height } = buildingDefs.get("barracks");
        factory.createBuilding("barracks", (20 + width / 2) * T, (10 + height / 2) * T, "factionB");
        for (const [i, type] of ["mobile-mine", "oil-rig", "harvester", "rifle", "engineer"].entries()) unit(type, 2 + 2 * i, 30);
        for (const [x, y] of [[51, 11], [60, 20], [10, 10], [14, 20], [20, 10]]) {
            const { orders } = card(x, y).send;
            expect([at(x, y).kind, orders.length > 0]).toEqual([at(x, y).kind, true]);
            for (const { type, payload } of orders) expect(() => createCommand(type, payload, { tick: 1, playerId: "factionA" })).not.toThrow();
        }
    });
});
