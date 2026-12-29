/** @jest-environment node */

import { World } from "../../World.js";
import {
    CommandComponent,
    HealthComponent,
    MovementComponent,
    SelectableComponent,
    SpriteComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { TileMap, TERRAIN } from "../../../map/TileMap.js";
import { NavMap } from "../../../pathfinding/NavMap.js";
import {
    TransportComponent,
    UnitTransportSystem,
    canCarryUnit
} from "../UnitTransportSystem.js";

const TILE = 48;

const UNIT_DEFS = new Map([
    ["apc", { id: "apc", class: "vehicle", transport: { capacity: 5, allowedClasses: ["infantry"] } }],
    ["rifle", { id: "rifle", class: "infantry" }],
    ["main-tank", { id: "main-tank", class: "vehicle" }]
]);

function makeMap(width = 24, height = 24) {
    return new TileMap({ width, height, tileSize: TILE, defaultTerrain: TERRAIN.GROUND });
}

function makeUnit(world, type, tx, ty, faction = "factionA", { transport = null, movementClass = null } = {}) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    entity.addComponent(new HealthComponent(100));
    entity.addComponent(new UnitComponent(type, faction, 100));
    const move = new MovementComponent();
    move.movementClass = movementClass ?? (type === "rifle" ? "infantry" : "tracked");
    move.speed = type === "rifle" ? 100 : 120;
    move.navWidth = 1;
    entity.addComponent(move);
    entity.addComponent(new CommandComponent());
    entity.addComponent(new SelectableComponent());
    entity.addComponent(new SpriteComponent(null));
    if (transport) {
        entity.addComponent(new TransportComponent(transport));
    }
    world.refreshEntity(entity);
    return entity;
}

function createHarness() {
    const world = new World();
    const map = makeMap(24, 24);
    const nav = new NavMap(map);
    const commands = new CommandSystem({ defaultPlayerId: "factionA", enforceOwnership: true });
    const transportSystem = new UnitTransportSystem(world, {
        unitDefs: UNIT_DEFS,
        getNav: () => nav,
        tileSize: TILE
    });
    world.addSystem(transportSystem);

    const ctx = () => ({
        world,
        unitDefs: UNIT_DEFS,
        pathfindingSystem: { nav },
        tileSize: TILE
    });

    return { world, map, nav, commands, transportSystem, ctx };
}

describe("UnitTransportSystem (U09)", () => {
    test("infantry board immediately in range and walk in from a distance", () => {
        const { world, commands, ctx } = createHarness();
        const apc = makeUnit(world, "apc", 10, 10, "factionA", { transport: { capacity: 5, allowedClasses: ["infantry"] } });
        const near = makeUnit(world, "rifle", 10.5, 10, "factionA");
        const far = makeUnit(world, "rifle", 14, 10, "factionA");

        commands.enqueue(COMMAND_TYPES.LOAD_TRANSPORT, { entityIds: [near.id, far.id], targetId: apc.id }, { tick: 1, playerId: "factionA" });
        const [res] = commands.processTick(1, ctx());

        expect(res.ok).toBe(true);
        expect(res.details.boardedIds).toEqual([near.id]);
        expect(apc.getComponent(TransportComponent).passengerIds).toEqual([near.id]);
        expect(near.active).toBe(false);
        expect(near.getComponent(UnitComponent).embarkedInId).toBe(apc.id);
        expect(near.getComponent(SelectableComponent).isSelected).toBe(false);
        expect(near.getComponent(SpriteComponent).visible).toBe(false);

        // Far rifleman received a load_transport command and moves toward the APC.
        expect(far.active).toBe(true);
        expect(far.getComponent(CommandComponent).currentCommand).toBe("load_transport");
        expect(far.getComponent(MovementComponent).isMoving).toBe(true);

        // Bring the far rifleman into boarding range and step the system.
        far.getComponent(TransformComponent).x = (11 + 0.5) * TILE;
        world.update(1 / 15);

        expect(apc.getComponent(TransportComponent).passengerIds).toEqual([near.id, far.id]);
        expect(far.active).toBe(false);
        expect(far.getComponent(UnitComponent).embarkedInId).toBe(apc.id);
    });

    test("enforces capacity limit, allowed unit classes, and faction matching", () => {
        const { world, commands, ctx } = createHarness();
        const apc = makeUnit(world, "apc", 10, 10, "factionA", { transport: { capacity: 5, allowedClasses: ["infantry"] } });
        const soldiers = [];
        for (let i = 0; i < 6; i++) {
            soldiers.push(makeUnit(world, "rifle", 10, 10, "factionA"));
        }
        const tank = makeUnit(world, "main-tank", 10, 10, "factionA");
        const enemy = makeUnit(world, "rifle", 10, 10, "factionB");

        expect(canCarryUnit(apc, tank, UNIT_DEFS)).toBe(false);
        expect(canCarryUnit(apc, enemy, UNIT_DEFS)).toBe(false);

        commands.enqueue(
            COMMAND_TYPES.LOAD_TRANSPORT,
            { entityIds: [...soldiers.map((s) => s.id), tank.id, enemy.id], targetId: apc.id },
            { tick: 1, playerId: "factionA" }
        );
        const [res] = commands.processTick(1, ctx());

        expect(res.ok).toBe(true);
        expect(apc.getComponent(TransportComponent).passengerIds).toHaveLength(5);
        expect(soldiers[5].active).toBe(true);
        expect(soldiers[5].getComponent(UnitComponent).embarkedInId).toBeNull();
        expect(tank.active).toBe(true);
        expect(enemy.active).toBe(true);

        // Next tick sees full transport and cancels the 6th soldier's boarding order.
        world.update(1 / 15);
        expect(soldiers[5].getComponent(CommandComponent).currentCommand).toBeNull();
        expect(soldiers[5].getComponent(MovementComponent).isMoving).toBe(false);
    });

    test("moving a loaded transport keeps embarked passengers synced and inactive", () => {
        const { world, commands, ctx } = createHarness();
        const apc = makeUnit(world, "apc", 5, 5, "factionA", { transport: { capacity: 5, allowedClasses: ["infantry"] } });
        const rifle = makeUnit(world, "rifle", 5, 5, "factionA");
        rifle.getComponent(SelectableComponent).select();

        commands.enqueue(COMMAND_TYPES.LOAD_TRANSPORT, { entityIds: [rifle.id], targetId: apc.id }, { tick: 1, playerId: "factionA" });
        commands.processTick(1, ctx());

        expect(rifle.active).toBe(false);
        expect(rifle.getComponent(SelectableComponent).isSelected).toBe(false);

        const apcPos = apc.getComponent(TransformComponent);
        apcPos.x = 12 * TILE;
        apcPos.y = 8 * TILE;
        world.update(1 / 15);

        const rPos = rifle.getComponent(TransformComponent);
        expect(rPos.x).toBeCloseTo(apcPos.x, 3);
        expect(rPos.y).toBeCloseTo(apcPos.y, 3);
        expect(rifle.active).toBe(false);
    });

    test("unloads passengers in-place and at a destination onto free non-overlapping ground", () => {
        const { world, commands, ctx } = createHarness();
        const apc = makeUnit(world, "apc", 6, 6, "factionA", { transport: { capacity: 5, allowedClasses: ["infantry"] } });
        const rifles = [
            makeUnit(world, "rifle", 6, 6, "factionA"),
            makeUnit(world, "rifle", 6, 6, "factionA"),
            makeUnit(world, "rifle", 6, 6, "factionA")
        ];

        commands.enqueue(COMMAND_TYPES.LOAD_TRANSPORT, { entityIds: rifles.map((r) => r.id), targetId: apc.id }, { tick: 1, playerId: "factionA" });
        commands.processTick(1, ctx());
        expect(apc.getComponent(TransportComponent).passengerIds).toHaveLength(3);

        // Unload at a distant point queues unloadTarget and starts moving.
        const dropX = 14 * TILE;
        const dropY = 14 * TILE;
        commands.enqueue(COMMAND_TYPES.UNLOAD_TRANSPORT, { entityIds: [apc.id], x: dropX, y: dropY }, { tick: 2, playerId: "factionA" });
        commands.processTick(2, ctx());
        expect(apc.getComponent(TransportComponent).unloadTarget).toEqual({ x: dropX, y: dropY });
        expect(apc.getComponent(TransportComponent).passengerIds).toHaveLength(3);

        // Arrive at destination and step the system.
        apc.getComponent(TransformComponent).x = dropX;
        apc.getComponent(TransformComponent).y = dropY;
        world.update(1 / 15);

        expect(apc.getComponent(TransportComponent).passengerIds).toHaveLength(0);
        expect(apc.getComponent(TransportComponent).unloadTarget).toBeNull();
        const positions = rifles.map((r) => {
            expect(r.active).toBe(true);
            expect(r.getComponent(UnitComponent).embarkedInId).toBeNull();
            expect(r.getComponent(SpriteComponent).visible).toBe(true);
            const p = r.getComponent(TransformComponent);
            return { x: p.x, y: p.y };
        });

        // No two unloaded infantry overlap on the same coordinates.
        for (let i = 0; i < positions.length; i++) {
            for (let j = i + 1; j < positions.length; j++) {
                expect(Math.hypot(positions[i].x - positions[j].x, positions[i].y - positions[j].y)).toBeGreaterThan(10);
            }
        }

        // Reload and unload in-place (no x/y).
        commands.enqueue(COMMAND_TYPES.LOAD_TRANSPORT, { entityIds: [rifles[0].id], targetId: apc.id }, { tick: 3, playerId: "factionA" });
        commands.processTick(3, ctx());
        expect(apc.getComponent(TransportComponent).passengerIds).toEqual([rifles[0].id]);

        commands.enqueue(COMMAND_TYPES.UNLOAD_TRANSPORT, { entityIds: [apc.id] }, { tick: 4, playerId: "factionA" });
        const [unloadRes] = commands.processTick(4, ctx());
        expect(unloadRes.ok).toBe(true);
        expect(unloadRes.details.unloadedIds).toEqual([rifles[0].id]);
        expect(rifles[0].active).toBe(true);
    });

    test("transport death kills embarked passengers via update and handleTransportDeath", () => {
        const { world, commands, transportSystem, ctx } = createHarness();
        const apc1 = makeUnit(world, "apc", 5, 5, "factionA", { transport: { capacity: 5, allowedClasses: ["infantry"] } });
        const p1 = makeUnit(world, "rifle", 5, 5, "factionA");
        const apc2 = makeUnit(world, "apc", 10, 10, "factionA", { transport: { capacity: 5, allowedClasses: ["infantry"] } });
        const p2 = makeUnit(world, "rifle", 10, 10, "factionA");

        commands.enqueue(COMMAND_TYPES.LOAD_TRANSPORT, { entityIds: [p1.id], targetId: apc1.id }, { tick: 1, playerId: "factionA" });
        commands.enqueue(COMMAND_TYPES.LOAD_TRANSPORT, { entityIds: [p2.id], targetId: apc2.id }, { tick: 1, playerId: "factionA" });
        commands.processTick(1, ctx());

        // Path 1: killed during normal world update (cleaned up at end of tick).
        apc1.getComponent(HealthComponent).isDead = true;
        world.update(1 / 15);
        expect(p1.active).toBe(false);
        expect(p1.destroyed).toBe(true);
        expect(apc1.getComponent(TransportComponent).passengerIds).toHaveLength(0);

        // Path 2: killed via direct hook call.
        const killRes = transportSystem.handleTransportDeath(apc2);
        expect(killRes.killedIds).toEqual([p2.id]);
        expect(p2.getComponent(HealthComponent).isDead).toBe(true);
        expect(p2.getComponent(UnitComponent).embarkedInId).toBeNull();
        expect(apc2.getComponent(TransportComponent).passengerIds).toHaveLength(0);
    });

    test("save/load round-trip preserves embarked cargo and allows unloading after reload", () => {
        const { world, commands, ctx } = createHarness();
        const apc = makeUnit(world, "apc", 8, 8, "factionA", { transport: { capacity: 5, allowedClasses: ["infantry"] } });
        const r1 = makeUnit(world, "rifle", 8, 8, "factionA");
        const r2 = makeUnit(world, "rifle", 8, 8, "factionA");

        commands.enqueue(COMMAND_TYPES.LOAD_TRANSPORT, { entityIds: [r1.id, r2.id], targetId: apc.id }, { tick: 1, playerId: "factionA" });
        commands.processTick(1, ctx());

        const savedJson = serializeMatch({ world, commandSystem: commands });

        const reloadedWorld = new World();
        const reloadedMap = makeMap(24, 24);
        const reloadedNav = new NavMap(reloadedMap);
        const reloadedCommands = new CommandSystem({ defaultPlayerId: "factionA", enforceOwnership: true });
        reloadedWorld.addSystem(new UnitTransportSystem(reloadedWorld, {
            unitDefs: UNIT_DEFS,
            getNav: () => reloadedNav,
            tileSize: TILE
        }));

        deserializeMatch(savedJson, { world: reloadedWorld, commandSystem: reloadedCommands });

        const reloadedApc = reloadedWorld.getEntityById(apc.id);
        const reloadedR1 = reloadedWorld.getEntityById(r1.id);
        const reloadedR2 = reloadedWorld.getEntityById(r2.id);

        expect(reloadedApc.getComponent(TransportComponent).passengerIds).toEqual([r1.id, r2.id]);
        expect(reloadedR1.active).toBe(false);
        expect(reloadedR1.getComponent(UnitComponent).embarkedInId).toBe(apc.id);
        expect(reloadedR2.active).toBe(false);
        expect(reloadedR2.getComponent(UnitComponent).embarkedInId).toBe(apc.id);

        reloadedCommands.enqueue(COMMAND_TYPES.UNLOAD_TRANSPORT, { entityIds: [apc.id] }, { tick: 2, playerId: "factionA" });
        const [unloadRes] = reloadedCommands.processTick(2, {
            world: reloadedWorld,
            unitDefs: UNIT_DEFS,
            pathfindingSystem: { nav: reloadedNav },
            tileSize: TILE
        });
        expect(unloadRes.ok).toBe(true);
        expect(unloadRes.details.unloadedIds.sort((a, b) => a - b)).toEqual([r1.id, r2.id].sort((a, b) => a - b));
        expect(reloadedR1.active).toBe(true);
        expect(reloadedR2.active).toBe(true);
        expect(reloadedR1.getComponent(UnitComponent).embarkedInId).toBeNull();
    });
});
