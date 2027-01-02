/**
 * A mine that digs through all four levels in a real match without drawing (EC46): the pit grows, and the trucks still
 * get in, load and get out. `SEEDS=1,2,3,4,5 npx jest GameSceneMineDepth` writes the income of each level.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { CommandComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { MetalTruckComponent } from "../../ecs/economy/MetalTruckSystem.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { basesOf } from "../../game/baseStocks.js";
import { FuelComponent } from "../../ecs/supply/fuel.js";
import { getFactionResources } from "../../game/matchState.js";
import { groundBesidePit } from "../../map/pitGrowth.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const T = 48;
const SEEDS = (process.env.SEEDS ?? "1").split(",").map(Number);
let gameData;
let scene;

beforeAll(async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

async function start(seed) {
    const mapData = await createCompetitiveGenerator(2, { seed }).generateMap({ seed });
    const stage = new PIXI.Container();
    scene = new GameScene({}, {
        application: {
            stage, view: document.createElement("canvas"), renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
    scene.enter({ mapData, seed, playerFaction: "factionA", players: [{ faction: "factionA", isHuman: true }] });
}
const run = (seconds) => {
    for (let i = 0; i < seconds * 15; i++) {
        if (i % 450 === 0) for (const entity of scene.world.getEntitiesWith(FuelComponent)) entity.getComponent(FuelComponent).amount = entity.getComponent(FuelComponent).capacity;
        scene.world.stepFixedTick(1 / 15);
    }
};
const at = (entity) => entity.getComponent(TransformComponent);
const make = (id, x, y, side = "factionA") => scene.entityFactory.createPlayerUnit(id, (x + 0.5) * T, (y + 0.5) * T, side);
const send = (type, payload) => scene.base.handleCommand({ type, playerId: "factionA", ...payload });
const mineOf = (entity) => entity.getComponent(MobileMineComponent);

test.each(SEEDS)("four levels, seed %i: more ore each time, and the trucks always get through", async (seed) => {
    await start(seed);
    const { tileMap, world } = scene;
    const stock = getFactionResources(scene.match, "factionA");
    for (const key of Object.keys(stock)) stock[key] = 5000;
    scene.base.markTierResearched("factionA", 2);
    const sites = scene.terrainRenderer.grid.stripMines;
    const site = sites.find(({ id }) => id === "copper-near-0") ?? sites[0];
    const patch = site.seamPockets[0];
    const ground = groundBesidePit(tileMap, site, patch.tiles[0].x, patch.tiles[0].y, { gap: 5, reach: 30 });
    scene.entityFactory.createBuilding("refinery", (ground.x + 0.5) * T, (ground.y + 0.5) * T, "factionA");
    const entity = make("mobile-mine", patch.tiles[0].x, patch.tiles[0].y);
    entity.getComponent(CommandComponent).issueCommand("deploy", { deployed: true });
    const trucks = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => make("mine-truck", ground.x + (i % 5) * 2 - 4, ground.y + 4 + Math.floor(i / 5) * 2));
    run(25);
    const mine = mineOf(entity);
    expect(mine.unpacked).toBe(true);
    const rows = [];
    const measure = (minutes = process.env.SEEDS ? 2 : 1) => {
        run(40);
        const delivered = () => scene.economy.truckSystem.stats.deliveredByType[mine.resourceType] ?? 0;
        const before = delivered();
        run(minutes * 60);
        if (process.env.SEEDS) fs.appendFileSync("/tmp/mine-depth.txt", JSON.stringify([patch.rim, [mine.seamTileX, mine.seamTileY], mine.storedAmount, trucks.map((t) => [t.getComponent(MetalTruckComponent).state, t.getComponent(MetalTruckComponent).currentLoad, Math.round(at(t).x / T), Math.round(at(t).y / T), Math.round(t.getComponent(FuelComponent)?.amount ?? -1)].join(":"))]) + "\n");
        rows.push({ level: mine.level, yield: mine.yieldPerMinute, perMinute: (delivered() - before) / minutes, pit: site.pitTiles.length, cramped: patch.cramped ?? [] });
    };
    measure();
    const fill = (amount) => { for (const { goods } of basesOf(scene.match, "factionA")) for (const key of Object.keys(goods)) goods[key] = amount; };
    const order = () => send(COMMAND_TYPES.DIG_DEEPER, { entityId: entity.id });
    for (let level = 2; level <= 4; level++) {
        fill(1000);
        if (level > 2) expect(order()).toBe(false); // without the tier
        scene.base.markTierResearched("factionA", level);
        fill(5);
        expect(order()).toBe(false); // without the goods
        expect(mine.deeperMs).toBe(0);
        fill(1000);
        expect(send(COMMAND_TYPES.DIG_DEEPER, { entityId: entity.id, playerId: "factionB" })).toBe(false); // not theirs
        expect(order()).toBe(true);
        expect(basesOf(scene.match, "factionA").some(({ goods }) => goods.steel === 1000 - gameData.rules.mining.levels[level - 1].costs.steel)).toBe(true);
        run(1);
        expect(mine.deeperMs).toBeGreaterThan(0);
        run(gameData.rules.mining.levels[level - 1].seconds);
        expect(mine.level).toBe(level);
        measure();
    }
    if (process.env.SEEDS) fs.appendFileSync("/tmp/mine-depth.txt", `seed ${seed} ${mine.resourceType}\n${rows.map((row) => JSON.stringify(row)).join("\n")}\n`);
    expect(patch.level).toBe(4);
    for (let i = 1; i < rows.length; i++) expect(rows[i].yield).toBeGreaterThan(rows[i - 1].yield * 1.2);
    expect(rows[3].perMinute).toBeGreaterThan(rows[0].perMinute * 2);
    for (const truck of trucks) expect(truck.active && !truck.getComponent(HealthComponent).isDead && truck.hasComponent(MetalTruckComponent) && truck.hasComponent(UnitComponent)).toBe(true);
    expect(at(entity).x).toBe((mine.seamTileX + 0.5) * T);
    expect(world.entities).toBeDefined();
}, 240000);
