/**
 * Unit and simulation tests for U04 / Q43: group movement, oriented formations,
 * right-drag formation lines, anti-crossing slot assignment, passable-tile
 * clamping, lockstep command round-trip, and DS19 zero-orbit settling.
 */

jest.mock("pixi.js", () => {
    class MockContainer {
        constructor() { this.children = []; this.position = { set: jest.fn() }; this.scale = { set: jest.fn() }; this.visible = true; }
        addChild(c) { this.children.push(c); c.parent = this; return c; }
        addChildAt(c, i) { this.children.splice(i, 0, c); c.parent = this; return c; }
        getChildIndex(c) { return this.children.indexOf(c); }
        removeFromParent() { this.parent?.removeChild(this); this.parent = null; }
        removeChild(c) { const i = this.children.indexOf(c); if (i !== -1) this.children.splice(i, 1); return c; }
        destroy() { this.children = []; }
    }
    class MockGraphics extends MockContainer {
        clear() { return this; }
        rect() { return this; }
        circle() { return this; }
        ellipse() { return this; }
        fill() { return this; }
        stroke() { return this; }
        moveTo() { return this; }
        lineTo() { return this; }
    }
    class MockAnimatedSprite extends MockContainer {}
    return { Container: MockContainer, Graphics: MockGraphics, Sprite: MockContainer, AnimatedSprite: MockAnimatedSprite };
});

import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { World } from "../World.js";
import { Entity } from "../Entity.js";
import { BuildingComponent, MovementComponent, SelectableComponent, TransformComponent, UnitComponent, VelocityComponent } from "../Component.js";
import { MovementSystem, UnitMovementSystem } from "../System.js";
import { PathfindingSystem } from "../PathfindingSystem.js";
import { SelectionSystem } from "../SelectionSystem.js";
import {
    COMMAND_TYPES,
    createCommand,
    deserializeCommand,
    executeCommand,
    serializeCommand,
    validateCommand
} from "../../core/CommandSystem.js";
import {
    computeGroupArrivalRadius,
    computeOrientedFormationSlots
} from "../formationMath.js";

function spawnMover(world, x, y, { unitType = "main-tank", speed = 120, navWidth = 1 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new VelocityComponent(0, 0, speed));
    const m = new MovementComponent();
    m.speed = speed;
    m.navWidth = navWidth;
    m.movementClass = "tracked";
    e.addComponent(m);
    e.addComponent(new UnitComponent(unitType, "factionA", 500));
    world.refreshEntity(e);
    return e;
}

describe("U04 formationMath", () => {
    test("DS19 group arrival radius scales with sqrt(groupSize) and stays base for single unit", () => {
        expect(computeGroupArrivalRadius(5, 18, 1)).toBe(5);
        expect(computeGroupArrivalRadius(5, 18, 4)).toBeCloseTo(5 + 0.75 * 18 * 2, 5);
        expect(computeGroupArrivalRadius(5, 18, 9)).toBeCloseTo(5 + 0.75 * 18 * 3, 5);
    });

    test("right-drag line formation stretches front rank along dragged line and wraps extra ranks behind", () => {
        const units = [0, 1, 2, 3, 4, 5].map((i) => ({
            id: i + 1,
            entity: { id: i + 1 },
            x: 100 + i * 20,
            y: 400,
            navWidth: 1,
            movementClass: "tracked"
        }));
        // Horizontal line ~120 px wide at y=150 -> ~3 units per rank, 2 ranks deep
        const layout = computeOrientedFormationSlots({
            units,
            targetX: 200,
            targetY: 150,
            dragEndX: 320,
            dragEndY: 150,
            formation: "line",
            defaultSpacing: 52
        });
        expect(layout.isDrag).toBe(true);
        expect(layout.slots).toHaveLength(6);
        const front = layout.slots.filter((s) => s.rank === 0);
        const back = layout.slots.filter((s) => s.rank === 1);
        expect(front.length).toBe(3);
        expect(back.length).toBe(3);
        // Units approach from y=400 toward y=150 -> forward points north (-y), so front rank has smaller y than back rank
        expect(front[0].y).toBeLessThan(back[0].y);
        // All slots stay distinct (zero overlap)
        for (let i = 0; i < layout.slots.length; i++) {
            for (let j = i + 1; j < layout.slots.length; j++) {
                const d = Math.hypot(layout.slots[i].x - layout.slots[j].x, layout.slots[i].y - layout.slots[j].y);
                expect(d).toBeGreaterThanOrEqual(48);
            }
        }
    });

    test("anti-crossing assigns left-to-right units to left-to-right slots", () => {
        const units = [
            { id: 1, entity: { id: 1 }, x: 300, y: 400, navWidth: 1 },
            { id: 2, entity: { id: 2 }, x: 100, y: 400, navWidth: 1 },
            { id: 3, entity: { id: 3 }, x: 200, y: 400, navWidth: 1 }
        ];
        const layout = computeOrientedFormationSlots({
            units,
            targetX: 100,
            targetY: 100,
            dragEndX: 300,
            dragEndY: 100,
            formation: "line",
            defaultSpacing: 52
        });
        const byId = Object.fromEntries(layout.slots.map((s) => [s.id, s]));
        expect(byId[2].x).toBeLessThan(byId[3].x);
        expect(byId[3].x).toBeLessThan(byId[1].x);
    });

    test("passable-tile clamping nudges slots off water onto distinct passable land tiles", () => {
        const map = new TileMap({ width: 20, height: 20, tileSize: 48 });
        // Water wall right at target row y = 10
        for (let x = 0; x < 20; x++) map.setTerrain(x, 10, TERRAIN.WATER);
        const units = [1, 2, 3, 4].map((id) => ({
            id,
            entity: { id },
            x: 10 * 48,
            y: 16 * 48,
            navWidth: 1,
            movementClass: "tracked"
        }));
        const layout = computeOrientedFormationSlots({
            units,
            targetX: 10 * 48,
            targetY: 10.5 * 48,
            dragEndX: 13 * 48,
            dragEndY: 10.5 * 48,
            formation: "line",
            defaultSpacing: 48,
            tileMap: map
        });
        const tiles = new Set();
        for (const s of layout.slots) {
            const tx = Math.floor(s.x / 48);
            const ty = Math.floor(s.y / 48);
            expect(map.isPassable(tx, ty, "tracked")).toBe(true);
            tiles.add(`${tx},${ty}`);
        }
        expect(tiles.size).toBe(4);
    });
});

describe("U04 CommandSystem & PathfindingSystem integration", () => {
    beforeEach(() => {
        Entity.nextId = 1;
    });

    test("MOVE command serializes endX/endY/formation deterministically and rejects half-specified drag", () => {
        const cmd = createCommand(
            COMMAND_TYPES.MOVE,
            { entityIds: [2, 1], x: 100, y: 200, endX: 300, endY: 200, formation: "line", queued: true },
            { tick: 5, playerId: "factionA", seq: 0 }
        );
        const round = deserializeCommand(serializeCommand(cmd));
        expect(round.payload).toEqual({
            entityIds: [1, 2],
            x: 100,
            y: 200,
            endX: 300,
            endY: 200,
            formation: "line",
            queued: true
        });
        expect(validateCommand({
            type: COMMAND_TYPES.MOVE,
            tick: 1,
            playerId: "factionA",
            seq: 0,
            payload: { entityIds: [1], x: 10, y: 20, endX: 50 }
        }).valid).toBe(false);
    });

    test("group of 6 units arrives spread out and settles cleanly with zero perpetual orbiting", () => {
        const map = new TileMap({ width: 32, height: 32, tileSize: 48 });
        const world = new World();
        world.addSystem(new MovementSystem(world));
        const pf = new PathfindingSystem(world, map);
        world.addSystem(pf);
        world.addSystem(new UnitMovementSystem(world));

        const units = [0, 1, 2, 3, 4, 5].map((i) => spawnMover(world, 6 * 48 + (i % 3) * 52, 6 * 48 + Math.floor(i / 3) * 52));
        const res = executeCommand(
            createCommand(
                COMMAND_TYPES.MOVE,
                { entityIds: units.map((u) => u.id), x: 14 * 48, y: 12 * 48, endX: 20 * 48, endY: 12 * 48, formation: "line" },
                { tick: 1, playerId: "factionA", seq: 0 }
            ),
            { world, pathfindingSystem: pf }
        );
        expect(res.ok).toBe(true);

        // Run simulation for 18 seconds at 15 Hz
        for (let i = 0; i < 270; i++) world.update(1 / 15);

        const positions = units.map((u) => {
            const t = u.getComponent(TransformComponent);
            const m = u.getComponent(MovementComponent);
            const unit = u.getComponent(UnitComponent);
            return { id: u.id, startX: 6 * 48 + ((u.id - 1) % 3) * 52, x: t.x, y: t.y, facing: unit.facing, isMoving: m.isMoving };
        });
        expect(positions.every((p) => !p.isMoving)).toBe(true);
        // Confirm all units arrived crisply on or neatly beside the dragged line y = 12 * 48
        for (const p of positions) {
            expect(Math.abs(p.y - 12 * 48)).toBeLessThan(60);
        }
        // Front-rank units settled directly on the dragged line and face perpendicular (+PI/2)
        const frontRow = positions.filter((p) => Math.abs(p.y - 12 * 48) < 12);
        expect(frontRow.length).toBeGreaterThanOrEqual(4);
        for (const p of frontRow) {
            expect(Math.abs(p.facing - Math.PI / 2)).toBeLessThan(0.25);
        }
        // Assigned slot order preserved left-to-right (front rank sorted by startX without crossing)
        const byStartX = [...positions].sort((a, b) => a.startX - b.startX || a.id - b.id);
        for (let i = 1; i < byStartX.length; i++) {
            expect(byStartX[i].x).toBeGreaterThanOrEqual(byStartX[i - 1].x - 1);
        }
        for (let i = 0; i < positions.length; i++) {
            for (let j = i + 1; j < positions.length; j++) {
                expect(Math.hypot(positions[i].x - positions[j].x, positions[i].y - positions[j].y)).toBeGreaterThan(28);
            }
        }
    });

    test("8 units moving to a crowded destination with a blocked middle slot settle cleanly with zero perpetual orbiting", () => {
        const map = new TileMap({ width: 32, height: 32, tileSize: 48 });
        const world = new World();
        world.addSystem(new MovementSystem(world));
        const pf = new PathfindingSystem(world, map);
        world.addSystem(pf);
        world.addSystem(new UnitMovementSystem(world));

        // Immovable friendly obstacle (building) occupying the exact middle destination tile
        const blocker = world.createEntity();
        blocker.addComponent(new TransformComponent(16.5 * 48, 16.5 * 48));
        const b = new BuildingComponent("pillbox", "factionA", 200);
        b.footprintWidth = 48;
        b.footprintHeight = 48;
        blocker.addComponent(b);
        world.refreshEntity(blocker);

        const units = Array.from({ length: 8 }, (_, i) => spawnMover(world, 6 * 48 + (i % 4) * 52, 6 * 48 + Math.floor(i / 4) * 52));
        const res = executeCommand(
            createCommand(
                COMMAND_TYPES.MOVE,
                { entityIds: units.map((u) => u.id), x: 16.5 * 48, y: 16.5 * 48, formation: "box" },
                { tick: 1, playerId: "factionA", seq: 0 }
            ),
            { world, pathfindingSystem: pf }
        );
        expect(res.ok).toBe(true);

        // Run simulation for 25 seconds at 15 Hz
        for (let i = 0; i < 375; i++) world.update(1 / 15);

        const arrivalRadius = computeGroupArrivalRadius(1, 48 * 0.35, units.length);
        const positions = units.map((u) => {
            const t = u.getComponent(TransformComponent);
            const m = u.getComponent(MovementComponent);
            expect(m.isMoving).toBe(false);
            // 3x3 box rotated 45 deg around the blocked center building spans up to ~3 tiles after crowd separation
            expect(Math.hypot(t.x - 16.5 * 48, t.y - 16.5 * 48)).toBeLessThanOrEqual(arrivalRadius + 2.5 * 48);
            return { x: t.x, y: t.y };
        });
        for (let i = 0; i < positions.length; i++) {
            for (let j = i + 1; j < positions.length; j++) {
                expect(Math.hypot(positions[i].x - positions[j].x, positions[i].y - positions[j].y)).toBeGreaterThan(28);
            }
        }
    });
});

describe("U04 SelectionSystem right-click and right-drag formation preview", () => {
    beforeEach(() => {
        Entity.nextId = 1;
    });

    function createSelectionHarness() {
        const { Container } = jest.requireMock("pixi.js");
        const stage = new Container();
        const unitsLayer = stage.addChild(new Container());
        const world = new World();
        const map = new TileMap({ width: 32, height: 32, tileSize: 48 });
        const pf = new PathfindingSystem(world, map);
        world.addSystem(pf);

        const listeners = {};
        const inputHandler = {
            on: (evt, fn) => { listeners[evt] = fn; },
            off: (evt) => { delete listeners[evt]; },
            isAlive: () => true
        };
        const camera = {
            screenToWorld: (x, y) => ({ x, y }),
            scale: 1,
            x: 0,
            y: 0,
            screenWidth: 1280,
            screenHeight: 720
        };
        const commandSystem = { enqueue: jest.fn() };
        const origRaf = global.requestAnimationFrame;
        global.requestAnimationFrame = () => 1;

        const sys = new SelectionSystem(world, inputHandler, camera, stage, null, commandSystem, {
            playerFaction: "factionA",
            unitsLayer
        });

        const addSelectableUnit = (x, y) => {
            const e = spawnMover(world, x, y);
            e.addComponent(new SelectableComponent());
            world.refreshEntity(e);
            sys.addEntity(e);
            return e;
        };

        const cleanup = () => {
            sys.destroy();
            global.requestAnimationFrame = origRaf;
        };

        return { sys, listeners, commandSystem, addSelectableUnit, cleanup };
    }

    test("short right-click enqueues point MOVE without endX/endY and keeps preview detached", () => {
        const { sys, listeners, commandSystem, addSelectableUnit, cleanup } = createSelectionHarness();
        const u1 = addSelectableUnit(100, 100);
        const u2 = addSelectableUnit(150, 100);
        sys.selectEntity(u1);
        sys.selectEntity(u2);

        listeners.mousedown({ button: 2, clientX: 300, clientY: 300, shiftKey: false });
        listeners.mousemove({ clientX: 305, clientY: 303 });
        expect(sys.ringGraphics.children).not.toContain(sys.formationPreviewGraphic);

        listeners.mouseup({ button: 2, clientX: 305, clientY: 303, shiftKey: false });
        expect(commandSystem.enqueue).toHaveBeenCalledTimes(1);
        const [type, payload] = commandSystem.enqueue.mock.calls[0];
        expect(type).toBe(COMMAND_TYPES.MOVE);
        expect(payload.x).toBe(300);
        expect(payload.y).toBe(300);
        expect(payload.endX).toBeUndefined();
        expect(payload.endY).toBeUndefined();
        expect(sys.ringGraphics.children).not.toContain(sys.formationPreviewGraphic);
        cleanup();
    });

    test("right-drag attaches preview graphic during drag, detaches on release, and enqueues line formation MOVE", () => {
        const { sys, listeners, commandSystem, addSelectableUnit, cleanup } = createSelectionHarness();
        const u1 = addSelectableUnit(100, 100);
        const u2 = addSelectableUnit(160, 100);
        sys.selectEntity(u1);
        sys.selectEntity(u2);

        listeners.mousedown({ button: 2, clientX: 200, clientY: 300, shiftKey: false });
        listeners.mousemove({ clientX: 360, clientY: 300 });
        expect(sys.isFormationDragging).toBe(true);
        expect(sys.formationPreviewGraphic.visible).toBe(true);
        expect(sys.ringGraphics.children).toContain(sys.formationPreviewGraphic);

        listeners.mouseup({ button: 2, clientX: 360, clientY: 300, shiftKey: false });
        expect(sys.isFormationDragging).toBe(false);
        expect(sys.formationPreviewGraphic.visible).toBe(false);
        expect(sys.ringGraphics.children).not.toContain(sys.formationPreviewGraphic);
        expect(commandSystem.enqueue).toHaveBeenCalledTimes(1);
        const [type, payload] = commandSystem.enqueue.mock.calls[0];
        expect(type).toBe(COMMAND_TYPES.MOVE);
        expect(payload).toMatchObject({ x: 200, y: 300, endX: 360, endY: 300, formation: "line", queued: false });
        cleanup();
    });

    test("Escape cancels active right-drag without issuing move command or clearing selection", () => {
        const { sys, listeners, commandSystem, addSelectableUnit, cleanup } = createSelectionHarness();
        const u1 = addSelectableUnit(100, 100);
        const u2 = addSelectableUnit(160, 100);
        sys.selectEntity(u1);
        sys.selectEntity(u2);

        listeners.mousedown({ button: 2, clientX: 200, clientY: 300, shiftKey: false });
        listeners.mousemove({ clientX: 360, clientY: 300 });
        expect(sys.ringGraphics.children).toContain(sys.formationPreviewGraphic);

        listeners.keydown({ key: "Escape", ctrlKey: false });
        expect(sys.isFormationDragging).toBe(false);
        expect(sys.formationPreviewGraphic.visible).toBe(false);
        expect(sys.ringGraphics.children).not.toContain(sys.formationPreviewGraphic);
        expect(sys.selectedEntities.size).toBe(2);

        listeners.mouseup({ button: 2, clientX: 360, clientY: 300, shiftKey: false });
        expect(commandSystem.enqueue).not.toHaveBeenCalled();
        cleanup();
    });
});
