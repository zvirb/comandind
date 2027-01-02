/** @jest-environment node */

import { BaseDefenceResponder } from "../../../ai/tactics/BaseDefenceResponder.js";
import { selectWeakPointTarget } from "../../../ai/tactics/AttackWavePlanner.js";
import { createCompetitiveGenerator } from "../../../mapgen/index.js";
import { mapDataToTileGrid } from "../../../rendering/terrainChunkMath.js";
import { surveyHomeShores } from "../../../mapgen/shoreSurvey.js";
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

test.each(["two-shores", "islands", "great-river"])("raid and intercept along unmarked %s banks", async acrossWaterKind => {
    const data = await createCompetitiveGenerator(2, {
        seed: 1, width: 384, height: 384, acrossWaterKind, enableValidation: false
    }).generateMap();
    const map = TileMap.fromTileGrid(mapDataToTileGrid(data, TILE));
    const nav = new NavMap(map);
    for (const [side, home] of surveyHomeShores(data).entries()) {
        const sites = home.sites.filter(s => data.beaches.every(b => Math.hypot(b.tx - s.x, b.ty - s.y) > b.width + 1));
        const first = sites[0];
        expect(first).toBeDefined();
        const second = sites.find(s => Math.hypot(first.x - s.x, first.y - s.y) >= 10);
        expect(second).toBeDefined();
        const targets = [first, second].map(({ x, y, dx, dy }, id) => ({
            id, type: "pier", x: (x + 3 * Math.abs(dy) + 0.5) * TILE, y: (y + 3 * Math.abs(dx) + 0.5) * TILE
        }));
        const guard = { ...targets[0], id: 500, strength: 4 };
        const { target } = selectWeakPointTarget(targets, { enemyDefenders: [guard], defenseRadius: 5 * TILE });
        expect(target).toBe(targets[1]);

        const world = new World();
        const tx = Math.floor(target.x / TILE), ty = Math.floor(target.y / TILE);
        const craft = makeUnit(world, "landing-craft", tx + second.dx, ty + second.dy);
        const rifle = makeUnit(world, "rifle", tx, ty);
        expect(boardPassenger(world, craft, rifle, { unitDefs: UNIT_DEFS }).ok).toBe(true);
        expect(unloadPassengers(world, craft, { nav, tileSize: TILE }).ok).toBe(true);
        const { x, y } = rifle.getComponent(TransformComponent);
        const land = nav.layer("infantry", 1);
        const start = data.startingPositions[side];
        const component = land.componentOf(map.index(Math.floor(x / TILE), Math.floor(y / TILE)));
        expect(component).toBeGreaterThanOrEqual(0);
        expect(component).toBe(land.componentOf(map.index(start.x, start.y)));
        const defence = new BaseDefenceResponder().update({
            friendlyBuildings: targets, friendlyUnits: [guard], enemyUnits: [{ id: rifle.id, x, y }]
        });
        expect(defence.command.payload).toEqual({ entityIds: [guard.id], targetId: rifle.id });
    }
});
