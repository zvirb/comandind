/** @jest-environment node */

import { World } from "../../World.js";
import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { NavMap } from "../../../pathfinding/NavMap.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { NavalRepairQueue, findWaterExitSpot } from "../navalYard.js";

const TILE = 48;

const UNIT_DEFS = new Map([
    ["gunboat", { id: "gunboat", class: "vehicle", movementClass: "naval", navWidth: 1, costs: { steel: 20 } }]
]);

function makeCoastMap() {
    const map = new TileMap({ width: 32, height: 24, tileSize: TILE, defaultTerrain: TERRAIN.GROUND });
    for (let y = 12; y < 24; y++) {
        for (let x = 0; x < 32; x++) map.setTerrain(x, y, TERRAIN.WATER);
    }
    return map;
}

function makeYard(world, tx, ty, faction = "factionA") {
    const e = world.createEntity();
    const w = 6 * TILE;
    const h = 4 * TILE;
    e.addComponent(new TransformComponent(tx * TILE + w / 2, ty * TILE + h / 2));
    const b = new BuildingComponent("naval-yard", faction, 1400);
    b.footprintWidth = w;
    b.footprintHeight = h;
    e.addComponent(b);
    e.addComponent(new HealthComponent(1150));
    world.refreshEntity(e);
    return e;
}

function makeShip(world, tx, ty, hp = 100, maxHp = 200, faction = "factionA") {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    const h = new HealthComponent(maxHp);
    h.currentHealth = hp;
    e.addComponent(h);
    e.addComponent(new UnitComponent("gunboat", faction, 500));
    const m = new MovementComponent();
    m.movementClass = "naval";
    m.navWidth = 1;
    e.addComponent(m);
    world.refreshEntity(e);
    return e;
}

describe("Naval yard production exits and repair queue (NV04)", () => {
    test("finds open water exit beside yard and returns null when water is completely blocked", () => {
        const map = makeCoastMap();
        const nav = new NavMap(map);
        const yardFp = { tx: 10, ty: 10, width: 6, height: 4 };

        const spot = findWaterExitSpot({
            tileMap: map,
            nav,
            yardFootprint: yardFp,
            movement: { movementClass: "naval", navWidth: 1 }
        });
        expect(spot).not.toBeNull();
        expect(map.getTerrain(Math.floor(spot.x / TILE), Math.floor(spot.y / TILE))).toBe(TERRAIN.WATER);

        // Block all surrounding water tiles with buildings -> exit returns null (build holds without loss).
        for (let y = 12; y <= 17; y++) {
            for (let x = 7; x <= 19; x++) {
                map.buildingGrid[map.index(x, y)] = 77;
            }
        }
        const blocked = findWaterExitSpot({
            tileMap: map,
            nav: new NavMap(map),
            yardFootprint: yardFp,
            movement: { movementClass: "naval", navWidth: 1 },
            maxDistTiles: 2
        });
        expect(blocked).toBeNull();
    });

    test("repairs one damaged friendly ship at a time in FIFO order and charges steel from stockpile", () => {
        const world = new World();
        const map = makeCoastMap();
        const yard = makeYard(world, 10, 10, "factionA");
        const shipA = makeShip(world, 11, 15, 100, 200, "factionA");
        const shipB = makeShip(world, 13, 15, 100, 200, "factionA");
        const enemy = makeShip(world, 12, 15, 100, 200, "factionB");

        const match = createMatchState({ players: [{ id: "factionA", faction: "factionA" }, { id: "factionB", faction: "factionB" }] });
        match.resources.factionA.steel = 100;
        const startSteel = getFactionResources(match, "factionA").steel;
        const repairs = new NavalRepairQueue();

        repairs.step(world, {
            tileMap: map,
            match,
            rules: { repair: { vehicleSeconds: 10, costShare: 0.5, paidIn: ["steel"] } },
            unitDefs: UNIT_DEFS,
            dt: 2
        });

        expect(repairs.activeShipId(yard.id)).toBe(shipA.id);
        expect(shipA.getComponent(HealthComponent).currentHealth).toBeGreaterThan(100);
        expect(shipB.getComponent(HealthComponent).currentHealth).toBe(100);
        expect(enemy.getComponent(HealthComponent).currentHealth).toBe(100);
        expect(getFactionResources(match, "factionA").steel).toBeLessThan(startSteel);

        // Finish repairing shipA -> shipB moves to the front of the queue.
        repairs.step(world, {
            tileMap: map,
            match,
            rules: { repair: { vehicleSeconds: 10, costShare: 0.5, paidIn: ["steel"] } },
            unitDefs: UNIT_DEFS,
            dt: 10
        });
        expect(shipA.getComponent(HealthComponent).currentHealth).toBe(200);
        expect(repairs.activeShipId(yard.id)).toBe(shipB.id);
    });
});
