/** @jest-environment node */

import { World } from "../../ecs/World.js";
import {
    CommandComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../ecs/Component.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { MovementSystem } from "../../ecs/System.js";
import { COMMAND_TYPES, CommandSystem } from "../../core/CommandSystem.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { NavMap } from "../NavMap.js";
import { canNavalReach, resolveNavalMoveGoal } from "../navalRouting.js";

const TILE = 48;

function makeChannelMap(width, height, channelWidth) {
    const map = new TileMap({ width, height, tileSize: TILE, defaultTerrain: TERRAIN.GROUND });
    // West sea and east sea separated by land barrier with one horizontal channel of `channelWidth`.
    for (let y = 4; y < height - 4; y++) {
        for (let x = 2; x < 12; x++) map.setTerrain(x, y, TERRAIN.WATER);
        for (let x = 20; x < width - 2; x++) map.setTerrain(x, y, TERRAIN.WATER);
    }
    const y0 = Math.floor((height - channelWidth) / 2);
    for (let y = y0; y < y0 + channelWidth; y++) {
        for (let x = 12; x < 20; x++) map.setTerrain(x, y, TERRAIN.WATER);
    }
    return map;
}

function makeShip(world, x, y, navWidth = 1, type = "gunboat") {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(x, y));
    entity.addComponent(new VelocityComponent(0, 0, 120));
    entity.addComponent(new UnitComponent(type, "factionA", 500));
    const move = new MovementComponent();
    move.movementClass = "naval";
    move.navWidth = navWidth;
    move.speed = 110;
    move.turnRate = 90;
    move.accelTime = 0.8;
    move.brakeTime = 1.0;
    entity.addComponent(move);
    entity.addComponent(new CommandComponent());
    world.refreshEntity(entity);
    return entity;
}

describe("Naval movement and routing (NV02)", () => {
    test.each([1, 2, 3, 4])("ship width %i enters a matching channel and refuses a narrower one", (shipWidth) => {
        const fitting = makeChannelMap(32, 24, shipWidth);
        const navFit = new NavMap(fitting);
        expect(canNavalReach(navFit, shipWidth, 7 * TILE, 12 * TILE, 25 * TILE, 12 * TILE)).toBe(true);

        if (shipWidth > 1) {
            const narrow = makeChannelMap(32, 24, shipWidth - 1);
            const navNarrow = new NavMap(narrow);
            expect(canNavalReach(navNarrow, shipWidth, 7 * TILE, 12 * TILE, 25 * TILE, 12 * TILE)).toBe(false);
        }
    });

    test("order onto land snaps to nearest reachable water; order to disconnected sea is refused", () => {
        const map = new TileMap({ width: 32, height: 24, tileSize: TILE, defaultTerrain: TERRAIN.GROUND });
        // Two disconnected seas (west and east).
        for (let y = 4; y < 20; y++) {
            for (let x = 2; x < 12; x++) map.setTerrain(x, y, TERRAIN.WATER);
            for (let x = 20; x < 30; x++) map.setTerrain(x, y, TERRAIN.WATER);
        }
        const world = new World();
        const pf = new PathfindingSystem(world, map);
        world.addSystem(pf);
        const commands = new CommandSystem({ defaultPlayerId: "factionA", enforceOwnership: true });
        const ship = makeShip(world, 6.5 * TILE, 12.5 * TILE, 2, "frigate");

        // Order onto land near west sea snaps to west sea water.
        const landOrder = resolveNavalMoveGoal(
            pf.nav,
            ship.getComponent(MovementComponent),
            ship.getComponent(TransformComponent),
            14 * TILE,
            12 * TILE
        );
        expect(landOrder.ok).toBe(true);
        expect(landOrder.snapped).toBe(true);
        const snappedTx = Math.floor(landOrder.x / TILE);
        const snappedTy = Math.floor(landOrder.y / TILE);
        expect(map.getTerrain(snappedTx, snappedTy)).toBe(TERRAIN.WATER);
        expect(snappedTx).toBeLessThan(12);

        // Order onto disconnected east sea is refused via CommandSystem.
        commands.enqueue(COMMAND_TYPES.MOVE, { entityIds: [ship.id], x: 25 * TILE, y: 12 * TILE }, { tick: 1, playerId: "factionA" });
        const [res] = commands.processTick(1, { world, pathfindingSystem: pf });
        expect(res.ok).toBe(false);
        expect(res.reason).toBe("no_water_route");
    });

    test("bridges and buildings on water block naval routes", () => {
        const map = makeChannelMap(32, 24, 4);
        // Place a bridge cutting the channel vertically.
        for (let y = 9; y < 15; y++) {
            map.setTerrain(16, y, TERRAIN.BRIDGE);
        }
        expect(canNavalReach(new NavMap(map), 1, 7 * TILE, 12 * TILE, 25 * TILE, 12 * TILE)).toBe(false);

        // Replace bridge with water and block with building footprint instead.
        for (let y = 9; y < 15; y++) {
            map.setTerrain(16, y, TERRAIN.WATER);
            map.buildingGrid[map.index(16, y)] = 99;
        }
        expect(canNavalReach(new NavMap(map), 1, 7 * TILE, 12 * TILE, 25 * TILE, 12 * TILE)).toBe(false);
    });

    test("30 ships cross an open sea without stepping onto shore tiles", () => {
        const size = 64;
        const map = new TileMap({ width: size, height: size, tileSize: TILE, defaultTerrain: TERRAIN.GROUND });
        for (let y = 6; y < size - 6; y++) {
            for (let x = 6; x < size - 6; x++) {
                map.setTerrain(x, y, TERRAIN.WATER);
            }
        }
        const world = new World();
        world.addSystem(new MovementSystem(world));
        const pf = new PathfindingSystem(world, map);
        world.addSystem(pf);

        const ships = [];
        for (let i = 0; i < 30; i++) {
            const col = i % 6;
            const row = Math.floor(i / 6);
            ships.push(makeShip(world, (10 + col * 2) * TILE, (16 + row * 2) * TILE, 1, "gunboat"));
        }

        // Send all 30 ships across the sea toward the east side.
        pf.calculateGroupMovement(ships, 48 * TILE, 32 * TILE);
        for (let step = 0; step < 90; step++) {
            world.update(1 / 15);
        }

        // Every ship made progress eastward and stayed strictly on water tiles.
        let movedCount = 0;
        for (const ship of ships) {
            const pos = ship.getComponent(TransformComponent);
            const tx = Math.floor(pos.x / TILE);
            const ty = Math.floor(pos.y / TILE);
            expect(map.getTerrain(tx, ty)).toBe(TERRAIN.WATER);
            if (pos.x > 22 * TILE) movedCount++;
        }
        expect(movedCount).toBeGreaterThanOrEqual(25);
    });
});
