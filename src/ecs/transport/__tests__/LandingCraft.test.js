/** @jest-environment node */

import { World } from "../../World.js";
import {
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { NavMap } from "../../../pathfinding/NavMap.js";
import {
    TransportComponent,
    UnitTransportSystem,
    boardPassenger,
    cargoWeightOf,
    unloadPassengers,
    usedCargoCapacity
} from "../UnitTransportSystem.js";

const TILE = 48;

const UNIT_DEFS = new Map([
    ["landing-craft", { id: "landing-craft", class: "vehicle", movementClass: "naval", transport: { capacity: 6, allowedClasses: ["infantry", "vehicle"] } }],
    ["rifle", { id: "rifle", class: "infantry" }],
    ["light-tank", { id: "light-tank", class: "vehicle", armour: "light" }],
    ["heavy-tank", { id: "heavy-tank", class: "vehicle", armour: "heavy", capabilities: ["heavy"], navWidth: 2 }],
    ["builder", { id: "builder", class: "vehicle", deploysTo: "hq", capabilities: ["builder"], navWidth: 2 }]
]);

function makeBeachMap() {
    const map = new TileMap({ width: 24, height: 24, tileSize: TILE, defaultTerrain: TERRAIN.GROUND });
    for (let y = 0; y < 24; y++) {
        for (let x = 0; x < 12; x++) map.setTerrain(x, y, TERRAIN.WATER);
        map.setTerrain(12, y, TERRAIN.SHORE);
    }
    return map;
}

function makeUnit(world, type, tx, ty, faction = "factionA") {
    const def = UNIT_DEFS.get(type);
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(100));
    e.addComponent(new UnitComponent(type, faction, 100));
    const move = new MovementComponent();
    move.movementClass = def?.movementClass ?? (def?.class === "infantry" ? "infantry" : "tracked");
    move.navWidth = def?.navWidth ?? 1;
    move.speed = 90;
    e.addComponent(move);
    e.addComponent(new CommandComponent());
    if (def?.transport) e.addComponent(new TransportComponent(def.transport));
    world.refreshEntity(e);
    return e;
}

describe("Landing craft (NV05)", () => {
    test("enforces exact cargo weights: 6 infantry, 3 light vehicles, 2 heavy vehicles, or 1 builder", () => {
        const world = new World();
        const craftA = makeUnit(world, "landing-craft", 10, 10);
        const soldiers = Array.from({ length: 7 }, () => makeUnit(world, "rifle", 12, 10));
        expect(cargoWeightOf(soldiers[0], UNIT_DEFS)).toBe(1);
        for (let i = 0; i < 6; i++) {
            expect(boardPassenger(world, craftA, soldiers[i], { unitDefs: UNIT_DEFS }).ok).toBe(true);
        }
        expect(usedCargoCapacity(world, craftA.getComponent(TransportComponent), UNIT_DEFS)).toBe(6);
        expect(boardPassenger(world, craftA, soldiers[6], { unitDefs: UNIT_DEFS }).ok).toBe(false);

        const craftB = makeUnit(world, "landing-craft", 10, 12);
        const lights = Array.from({ length: 4 }, () => makeUnit(world, "light-tank", 12, 12));
        expect(cargoWeightOf(lights[0], UNIT_DEFS)).toBe(2);
        for (let i = 0; i < 3; i++) {
            expect(boardPassenger(world, craftB, lights[i], { unitDefs: UNIT_DEFS }).ok).toBe(true);
        }
        expect(boardPassenger(world, craftB, lights[3], { unitDefs: UNIT_DEFS }).ok).toBe(false);

        const craftC = makeUnit(world, "landing-craft", 10, 14);
        const heavies = Array.from({ length: 3 }, () => makeUnit(world, "heavy-tank", 12, 14));
        expect(cargoWeightOf(heavies[0], UNIT_DEFS)).toBe(3);
        expect(boardPassenger(world, craftC, heavies[0], { unitDefs: UNIT_DEFS }).ok).toBe(true);
        expect(boardPassenger(world, craftC, heavies[1], { unitDefs: UNIT_DEFS }).ok).toBe(true);
        expect(boardPassenger(world, craftC, heavies[2], { unitDefs: UNIT_DEFS }).ok).toBe(false);

        const craftD = makeUnit(world, "landing-craft", 10, 16);
        const builder = makeUnit(world, "builder", 12, 16);
        const extraSoldier = makeUnit(world, "rifle", 12, 16);
        expect(cargoWeightOf(builder, UNIT_DEFS)).toBe(6);
        expect(boardPassenger(world, craftD, builder, { unitDefs: UNIT_DEFS }).ok).toBe(true);
        expect(boardPassenger(world, craftD, extraSoldier, { unitDefs: UNIT_DEFS }).ok).toBe(false);
    });

    test("unloads onto a clear beach onto non-overlapping land tiles", () => {
        const world = new World();
        const map = makeBeachMap();
        const nav = new NavMap(map);
        const craft = makeUnit(world, "landing-craft", 11, 10);
        const units = [
            makeUnit(world, "rifle", 12, 10),
            makeUnit(world, "light-tank", 12, 11)
        ];
        for (const u of units) {
            expect(boardPassenger(world, craft, u, { unitDefs: UNIT_DEFS }).ok).toBe(true);
        }

        const res = unloadPassengers(world, craft, { nav, tileSize: TILE });
        expect(res.ok).toBe(true);
        expect(res.unloadedIds).toHaveLength(2);
        expect(craft.getComponent(TransportComponent).passengerIds).toHaveLength(0);

        for (const u of units) {
            expect(u.active).toBe(true);
            const p = u.getComponent(TransformComponent);
            const t = map.getTerrain(Math.floor(p.x / TILE), Math.floor(p.y / TILE));
            expect([TERRAIN.SHORE, TERRAIN.GROUND]).toContain(t);
        }
    });

    test("full or blocked beach keeps cargo aboard and returns beach_full", () => {
        const world = new World();
        const map = new TileMap({ width: 24, height: 24, tileSize: TILE, defaultTerrain: TERRAIN.WATER });
        const nav = new NavMap(map);
        const craft = makeUnit(world, "landing-craft", 10, 10);
        const rifle = makeUnit(world, "rifle", 10, 10);
        expect(boardPassenger(world, craft, rifle, { unitDefs: UNIT_DEFS }).ok).toBe(true);

        const res = unloadPassengers(world, craft, { nav, tileSize: TILE });
        expect(res.ok).toBe(false);
        expect(res.reason).toBe("beach_full");
        expect(res.remainingIds).toEqual([rifle.id]);
        expect(craft.getComponent(TransportComponent).passengerIds).toEqual([rifle.id]);
        expect(rifle.active).toBe(false);
    });

    test("sunk landing craft destroys all embarked vehicles and infantry", () => {
        const world = new World();
        const ts = new UnitTransportSystem(world, { unitDefs: UNIT_DEFS, tileSize: TILE });
        world.addSystem(ts);
        const craft = makeUnit(world, "landing-craft", 8, 8);
        const rifle = makeUnit(world, "rifle", 9, 8);
        const tank = makeUnit(world, "light-tank", 9, 8);
        expect(boardPassenger(world, craft, rifle, { unitDefs: UNIT_DEFS }).ok).toBe(true);
        expect(boardPassenger(world, craft, tank, { unitDefs: UNIT_DEFS }).ok).toBe(true);

        craft.getComponent(HealthComponent).isDead = true;
        world.update(1 / 15);
        expect(rifle.destroyed).toBe(true);
        expect(tank.destroyed).toBe(true);
    });
});
