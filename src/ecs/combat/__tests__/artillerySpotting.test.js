/**
 * @jest-environment node
 */
import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { World } from "../../World.js";
import { CombatSystem } from "../../System.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { EntityFactory } from "../../EntityFactory.js";
import { TileMap } from "../../../map/TileMap.js";
import { VisibilityGrid } from "../../../fog/VisibilityGrid.js";
import { sightOf } from "../../../fog/RadarContacts.js";
import { DayNightSystem } from "../../DayNightSystem.js";
import { createMatchState } from "../../../game/matchState.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import {
    canArtillerySpotTarget,
    intrinsicSightTiles,
    isAerialObserver,
    isArtilleryAttacker
} from "../artillerySpotting.js";

const TILE = 48;
const DATA_DIR = path.resolve(__dirname, "../../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));

function addArtillery(world, tx, ty, faction = "factionA", sight = 5, rangeTiles = 9) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(160, "light"));
    const u = new UnitComponent("artillery", faction, 400);
    u.sight = sight;
    e.addComponent(u);
    const c = new CombatComponent(40, rangeTiles * TILE, 1000);
    c.weapon = {
        id: "artillery-shell",
        trajectory: "ballistic",
        targets: ["ground"],
        damage: 40,
        versus: { none: 1.3, wood: 1.25, light: 1, heavy: 0.8, concrete: 1.4, aircraft: 0.6, naval: 1 }
    };
    c.hasTurret = true;
    c.turretTraverseRate = 0;
    e.addComponent(c);
    e.addComponent(new CommandComponent());
    world.refreshEntity(e);
    return e;
}

function addEnemy(world, tx, ty, faction = "factionB") {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(120, "none"));
    const u = new UnitComponent("rifle", faction, 100);
    e.addComponent(u);
    world.refreshEntity(e);
    return e;
}

function addSpotter(world, unitType, tx, ty, faction = "factionA", { movementClass = "infantry", isBuilding = false } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(80, "none"));
    if (isBuilding) {
        const b = new BuildingComponent(unitType, faction, 200);
        b.footprintWidth = TILE;
        b.footprintHeight = TILE;
        e.addComponent(b);
    } else {
        const u = new UnitComponent(unitType, faction, 150);
        e.addComponent(u);
        const mv = new MovementComponent();
        mv.movementClass = movementClass;
        e.addComponent(mv);
    }
    world.refreshEntity(e);
    return e;
}

describe("AB02: Spotting for artillery", () => {
    test("artillery fires within own sight but cannot target beyond own sight without a spotter", () => {
        const world = new World();
        const combat = new CombatSystem(world, null, { spottingEnabled: true });
        world.addSystem(combat);

        const gun = addArtillery(world, 2, 5, "factionA", 5, 9);
        expect(isArtilleryAttacker(gun, TILE)).toBe(true);
        expect(sightOf(gun, TILE)).toBe(5);

        const near = addEnemy(world, 6, 5, "factionB"); // 4 tiles away (inside own sight 5)
        expect(combat.canFireAt(gun, near)).toBe(true);
        expect(combat.findTarget(gun)).toBe(near);

        // Move enemy out to 8 tiles (inside range 9, outside own sight 5).
        near.getComponent(TransformComponent).x = 10.5 * TILE;
        expect(combat.canFireAt(gun, near)).toBe(false);
        expect(combat.findTarget(gun)).toBeNull();

        // Even an explicit ATTACK order cannot fire blind when holding position.
        const cmd = gun.getComponent(CommandComponent);
        cmd.currentCommand = "attack";
        cmd.commandTarget = { targetId: near.id };
        cmd.stance = "hold";
        world.update(0.1);
        expect(near.getComponent(HealthComponent).currentHealth).toBe(120);
    });

    test.each([
        ["spotter-plane", { movementClass: "air" }],
        ["radio-spotter", { movementClass: "infantry" }],
        ["rangefinder-car", { movementClass: "wheeled" }],
        ["rangefinder-spotter", { movementClass: "infantry" }],
        ["tethered-rangefinder-balloon", { isBuilding: true }],
        ["wadi-runner", { movementClass: "infantry" }]
    ])("spotter %s lengthens artillery reach to targets beyond own sight", (spotterType, opts) => {
        const world = new World();
        const gun = addArtillery(world, 2, 5, "factionA", 5, 9);
        const enemy = addEnemy(world, 10, 5, "factionB"); // 8 tiles from gun
        expect(canArtillerySpotTarget(gun, enemy, { world, tileSize: TILE })).toBe(false);

        const spotter = addSpotter(world, spotterType, 7, 5, "factionA", opts);
        expect(canArtillerySpotTarget(gun, enemy, { world, tileSize: TILE })).toBe(true);
        expect(intrinsicSightTiles(spotter)).toBeGreaterThanOrEqual(8);
    });

    test("aerial observers (spotter-plane, tethered-rangefinder-balloon) see over blocking cliffs; ground spotters do not", () => {
        const world = new World();
        const tileMap = new TileMap({ width: 20, height: 12, tileSize: TILE });
        // Place a high cliff ridge at x=8 blocking low-elevation sight lines.
        for (let y = 0; y < 12; y++) tileMap.setElevation(8, y, 2);

        const gun = addArtillery(world, 2, 5, "factionA", 5, 9);
        const enemy = addEnemy(world, 10, 5, "factionB");

        const groundSpotter = addSpotter(world, "radio-spotter", 6, 5, "factionA");
        expect(canArtillerySpotTarget(gun, enemy, { world, tileMap, tileSize: TILE })).toBe(false);
        groundSpotter.active = false;

        const balloon = addSpotter(world, "tethered-rangefinder-balloon", 6, 5, "factionA", { isBuilding: true });
        expect(isAerialObserver(balloon)).toBe(true);
        expect(canArtillerySpotTarget(gun, enemy, { world, tileMap, tileSize: TILE })).toBe(true);
        balloon.active = false;

        const plane = addSpotter(world, "spotter-plane", 6, 5, "factionA", { movementClass: "air" });
        expect(isAerialObserver(plane)).toBe(true);
        expect(canArtillerySpotTarget(gun, enemy, { world, tileMap, tileSize: TILE })).toBe(true);
    });

    test("losing or moving the spotter blinds artillery immediately (standalone and DayNightSystem + VisibilityGrid)", () => {
        // 1. Standalone World + CombatSystem
        const world = new World();
        const combat = new CombatSystem(world, null, { spottingEnabled: true });
        world.addSystem(combat);

        const gun = addArtillery(world, 2, 5, "factionA", 5, 9);
        const enemy = addEnemy(world, 10, 5, "factionB");
        const spotter = addSpotter(world, "radio-spotter", 7, 5, "factionA");
        world.update(0.1);
        expect(gun.getComponent(CombatComponent).target).toBe(enemy);

        // Move spotter far away -> blinds immediately.
        spotter.getComponent(TransformComponent).x = 30.5 * TILE;
        world.update(0.1);
        expect(gun.getComponent(CombatComponent).target).toBeNull();

        // Bring back then kill spotter -> blinds immediately.
        spotter.getComponent(TransformComponent).x = 7.5 * TILE;
        world.update(0.1);
        expect(gun.getComponent(CombatComponent).target).toBe(enemy);
        spotter.getComponent(HealthComponent).takeDamage(80);
        spotter.active = false;
        world.update(0.1);
        expect(gun.getComponent(CombatComponent).target).toBeNull();

        // 2. DayNightSystem + VisibilityGrid
        const world2 = new World();
        const tileMap = new TileMap({ width: 24, height: 12, tileSize: TILE });
        const visibilityGrid = new VisibilityGrid(24, 12, { tileMap });
        const match = createMatchState({ timeOfDay: "day" });
        const dayNight = new DayNightSystem(world2, { tileMap, match, visibilityGrid, tileSize: TILE });
        const combat2 = new CombatSystem(world2, null, { tileMap });
        world2.addSystem(dayNight);
        world2.addSystem(combat2);
        dayNight.attachToWorld(world2);

        const gun2 = addArtillery(world2, 2, 5, "factionA", 5, 9);
        const enemy2 = addEnemy(world2, 10, 5, "factionB");
        const spotter2 = addSpotter(world2, "wadi-runner", 7, 5, "factionA");

        dayNight.refreshNow();
        expect(combat2.canFireAt(gun2, enemy2)).toBe(true);

        spotter2.active = false;
        dayNight.refreshNow();
        expect(combat2.canFireAt(gun2, enemy2)).toBe(false);
    });

    test("EntityFactory copies explicit sight from units.json while direct-fire units stay unaffected", () => {
        const units = normalizeDefinitions(readData("units"));
        const buildings = normalizeDefinitions(readData("buildings"));
        const world = new World();
        const factory = new EntityFactory(world, {
            units,
            buildings,
            rules: readData("rules"),
            getUnitInfo: (id) => units.get(id) ?? null,
            getBuildingInfo: (id) => buildings.get(id) ?? null,
            getPlaceholderTexture: () => PIXI.Texture.EMPTY,
            getFactionColor: () => 0x3b82f6,
            getTileSize: () => TILE
        });

        expect(factory.createUnit("radio-spotter", 0, 0, "factionA").getComponent(UnitComponent).sight).toBe(12);
        expect(factory.createUnit("wadi-runner", 0, 0, "factionB").getComponent(UnitComponent).sight).toBe(11);
        expect(factory.createUnit("rangefinder-spotter", 0, 0, "factionC").getComponent(UnitComponent).sight).toBe(12);
        expect(factory.createUnit("trench-mortar", 0, 0, "factionA").getComponent(UnitComponent).sight).toBe(7);

        const tank = factory.createUnit("main-tank", 0, 0, "factionA");
        const tc = new CombatComponent(35, 5 * TILE, 1000);
        tc.weapon = { id: "main-cannon", trajectory: "direct", targets: ["ground"], damage: 35, versus: { none: 0.5, light: 1, heavy: 1.2, wood: 0.9, concrete: 0.8, aircraft: 0, naval: 1 } };
        tank.addComponent(tc);
        expect(isArtilleryAttacker(tank, TILE)).toBe(false);
        expect(sightOf(tank, TILE)).toBeGreaterThanOrEqual(5);
    });
});
