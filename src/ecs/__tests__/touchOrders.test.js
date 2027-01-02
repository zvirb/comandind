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
        poly() { return this; }
        circle() { return this; }
        ellipse() { return this; }
        fill() { return this; }
        stroke() { return this; }
        moveTo() { return this; }
        lineTo() { return this; }
    }
    return { Container: MockContainer, Graphics: MockGraphics, Sprite: MockContainer, AnimatedSprite: MockContainer };
});

import {
    CombatComponent,
    CommandComponent,
    Entity,
    HealthComponent,
    MovementComponent,
    SelectableComponent,
    TransformComponent,
    UnitComponent,
    World
} from "../index.js";
import { HarvesterComponent, ResourceNodeComponent } from "../ResourceComponents.js";
import { CombatSystem, MovementSystem } from "../System.js";
import { TransportComponent } from "../transport/UnitTransportSystem.js";
import { hitTestPoint } from "../selectionMath.js";
import { SelectionSystem } from "../SelectionSystem.js";
import { COMMAND_TYPES, CommandSystem } from "../../core/CommandSystem.js";
import { Minimap } from "../../ui/Minimap.js";
import { BaseControls } from "../../ui/BaseControls.js";

function createFakeCamera(scale = 1) {
    return {
        scale,
        panByScreenDelta: jest.fn(),
        startFlick: jest.fn(),
        pinchPan: jest.fn(),
        screenToWorld: (x, y) => ({ x: x / scale, y: y / scale }),
        getViewportBounds: () => ({ x: 0, y: 0, width: 1000 / scale, height: 600 / scale })
    };
}

function createFakeWorld() {
    Entity.nextId = 1;
    const world = new World();
    world.tick = 10;
    world.systems = [];
    world.getEntityById = (id) => [...world.entities].find((e) => e.id === id) ?? null;
    return world;
}

function spawnUnit(world, x, y, {
    faction = "factionA",
    unitType = "main-tank",
    radius = 12,
    armed = true,
    harvester = false,
    transport = false
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new UnitComponent(unitType, faction, 500));
    e.addComponent(new MovementComponent(100));
    e.addComponent(new CommandComponent());
    e.addComponent(new HealthComponent(100));
    const sel = new SelectableComponent(10);
    sel.selectableRadius = radius;
    e.addComponent(sel);
    if (armed) e.addComponent(new CombatComponent(10, 120));
    if (harvester) e.addComponent(new HarvesterComponent());
    if (transport) {
        const t = new TransportComponent({ capacity: 4, allowedTypes: ["infantry"] });
        e.addComponent(t);
    }
    world.refreshEntity(e);
    return e;
}

function spawnResource(world, x, y) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new ResourceNodeComponent("crystal", 500));
    const sel = new SelectableComponent(4);
    sel.selectableRadius = 16;
    e.addComponent(sel);
    world.refreshEntity(e);
    return e;
}

function createSelectionRig({ scale = 1, visibility = {} } = {}) {
    const world = createFakeWorld();
    const camera = createFakeCamera(scale);
    const commandSystem = new CommandSystem(world);
    const enqueued = [];
    const origEnqueue = commandSystem.enqueue.bind(commandSystem);
    commandSystem.enqueue = (type, payload, meta) => {
        enqueued.push({ type, payload, meta });
        return origEnqueue(type, payload, meta);
    };
    const canvas = { getBoundingClientRect: () => ({ left: 10, top: 20, width: 800, height: 400 }) };
    const selection = new SelectionSystem(world, null, camera, null, canvas, commandSystem, {
        playerFaction: "factionA",
        getOrderVisibility: () => visibility
    });
    world.addSystem(selection);
    selection.showCommandMarker = jest.fn();
    return { world, camera, commandSystem, enqueued, selection };
}

describe("UI16 touch targeting, orders, minimap and parity", () => {
    test("44 px touch target padding scales with zoom and nearest enemy wins", () => {
        for (const scale of [0.5, 1, 2]) {
            const world = createFakeWorld();
            const minWorldRadius = 22 / scale;
            const farOwn = spawnUnit(world, 100, 100, { faction: "factionA", radius: 10 });
            const nearEnemy = spawnUnit(world, 100 + 10 + minWorldRadius - 2, 100, { faction: "factionB", radius: 10 });
            const tapX = 100 + 10 + minWorldRadius - 2;
            const hit = hitTestPoint(world.entities, tapX + minWorldRadius - 3, 100, {
                playerFaction: "factionA",
                minWorldRadius,
                nearestWins: true
            });
            expect(hit).toBe(nearEnemy);
            expect(hit).not.toBe(farOwn);

            const tooFar = hitTestPoint(world.entities, tapX + 10 + minWorldRadius + 5, 100, {
                playerFaction: "factionA",
                minWorldRadius,
                nearestWins: true
            });
            expect(tooFar).toBeNull();
        }
    });

    test("empty ground and blocked taps never deselect; own tank tap picks it unless direct order", () => {
        let blocked = false;
        const { world, selection, enqueued } = createSelectionRig({
            visibility: { isPassable: () => !blocked }
        });
        const tankA = spawnUnit(world, 100, 100, { faction: "factionA" });
        const tankB = spawnUnit(world, 250, 100, { faction: "factionA" });
        const enemy = spawnUnit(world, 400, 100, { faction: "factionB" });

        // Tap near tankA (within 22 px padding) selects it
        selection.handleTouchGesture({ type: "tap", x: 120, y: 100 });
        expect([...selection.selectedEntities]).toEqual([tankA]);

        // Tap empty ground moves and keeps selection
        selection.handleTouchGesture({ type: "tap", x: 500, y: 300 });
        expect([...selection.selectedEntities]).toEqual([tankA]);
        expect(enqueued[enqueued.length - 1].type).toBe(COMMAND_TYPES.MOVE);

        // Tap blocked ground issues no command and keeps selection
        const beforeCount = enqueued.length;
        blocked = true;
        selection.handleTouchGesture({ type: "tap", x: 520, y: 320 });
        expect(enqueued).toHaveLength(beforeCount);
        expect([...selection.selectedEntities]).toEqual([tankA]);
        blocked = false;

        // Tap near enemy issues attack even if off-center by 20 px
        selection.handleTouchGesture({ type: "tap", x: 420, y: 100 });
        expect(enqueued[enqueued.length - 1].type).toBe(COMMAND_TYPES.ATTACK);
        expect(enqueued[enqueued.length - 1].payload.targetId).toBe(enemy.id);

        // Tap own non-transport tankB picks tankB
        selection.handleTouchGesture({ type: "tap", x: 250, y: 100 });
        expect([...selection.selectedEntities]).toEqual([tankB]);
    });

    test("point-pick (Attack button) and line formation drag work with touch and keep selection", () => {
        const { world, selection, enqueued } = createSelectionRig();
        const tankA = spawnUnit(world, 100, 100);
        const tankB = spawnUnit(world, 140, 100);
        selection.selectOnly([tankA, tankB]);

        const picked = jest.fn();
        selection.pickPoint(picked, "attack-move");
        selection.handleTouchGesture({ type: "tap", x: 320, y: 220 });
        expect(picked).toHaveBeenCalledWith({ x: 320, y: 220 }, { shiftKey: false });
        expect([...selection.selectedEntities]).toEqual([tankA, tankB]);

        // Line formation drag via pointPickIsArea
        const formed = jest.fn();
        selection.pickPoint(formed, "formation", { isArea: true });
        selection.handleTouchGesture({ type: "boxStart", x: 200, y: 200 });
        selection.handleTouchGesture({ type: "boxUpdate", startX: 200, startY: 200, endX: 350, endY: 210 });
        selection.handleTouchGesture({ type: "boxEnd", startX: 200, startY: 200, endX: 350, endY: 210 });
        expect(formed).toHaveBeenCalledWith({ x: 200, y: 200, endX: 350, endY: 210 }, { shiftKey: false });
        expect(enqueued).toHaveLength(0);
    });

    test("mouse right-click and touch tap enqueue identical orders for move, attack, harvest, attack-move, and stop", () => {
        const runSequence = (mode) => {
            const visibility = {
                isExplored: () => true,
                isPassable: () => true,
                canHarvestAt: (_pos, target) => Boolean(target?.hasComponent?.(ResourceNodeComponent))
            };
            const { world, selection, enqueued } = createSelectionRig({ visibility });
            const tank = spawnUnit(world, 100, 100, { faction: "factionA" });
            const harv = spawnUnit(world, 140, 140, { faction: "factionA", unitType: "harvester", armed: false, harvester: true });
            const enemy = spawnUnit(world, 300, 100, { faction: "factionB" });
            const ore = spawnResource(world, 300, 220);
            const act = (x, y) => {
                if (mode === "mouse") {
                    selection.handleRightMouseDown({ clientX: x, clientY: y, shiftKey: false, altKey: false }, selection.camera, selection.canvasElement, visibility);
                } else {
                    selection.handleTouchGesture({ type: "tap", x, y });
                }
            };

            selection.selectOnly([tank]);
            act(450, 150); // move
            act(300, 100); // attack
            selection.selectOnly([harv]);
            act(300, 220); // harvest
            selection.selectOnly([tank]);
            selection.pickPoint(({ x, y }) => {
                selection.issueCommandToSelected("attack", { x, y, attackMove: true });
            }, "attack-move");
            if (mode === "mouse") {
                selection.handleLeftMouseDown({ clientX: 500, clientY: 100, shiftKey: false });
            } else {
                selection.handleTouchGesture({ type: "tap", x: 500, y: 100 });
            }
            selection.issueCommandToSelected("stop");
            void world;
            void enemy;
            void ore;
            return enqueued.map(({ type, payload }) => ({ type, payload }));
        };

        const mouseOrders = runSequence("mouse");
        const touchOrders = runSequence("touch");
        expect(touchOrders).toEqual(mouseOrders);
        expect(touchOrders.map((o) => o.type)).toEqual([
            COMMAND_TYPES.MOVE,
            COMMAND_TYPES.ATTACK,
            COMMAND_TYPES.HARVEST,
            COMMAND_TYPES.ATTACK,
            COMMAND_TYPES.STOP
        ]);
    });

    test("harvest tap on crystal tile next to selected harvester never targets the harvester itself", () => {
        const { selection, enqueued } = createSelectionRig({
            visibility: {
                isExplored: () => true,
                isPassable: () => true,
                canHarvestAt: () => true
            }
        });
        const harv = spawnUnit(selection.world, 100, 100, { faction: "factionA", unitType: "harvester", armed: false, harvester: true });
        selection.selectOnly([harv]);
        // Tap 20 px right of harvester (within 44 px padded target, on a crystal tile)
        selection.handleTouchGesture({ type: "tap", x: 120, y: 100 });
        expect(enqueued).toHaveLength(1);
        expect(enqueued[0].type).toBe(COMMAND_TYPES.HARVEST);
        expect(enqueued[0].payload.targetId).toBeUndefined();
        expect(enqueued[0].payload.x).toBe(120);
        expect(enqueued[0].payload.y).toBe(100);
    });

    test("same orders by mouse and by touch produce identical simulated match state over 40 ticks", () => {
        const simulateMatch = (mode) => {
            const visibility = {
                isExplored: () => true,
                isPassable: () => true,
                canHarvestAt: (_pos, target) => Boolean(target?.hasComponent?.(ResourceNodeComponent))
            };
            const { world, selection, commandSystem } = createSelectionRig({ visibility });
            const movement = new MovementSystem(world);
            const combat = new CombatSystem(world);
            world.addSystem(movement);
            world.addSystem(combat);

            const tank = spawnUnit(world, 100, 100, { faction: "factionA" });
            const harv = spawnUnit(world, 140, 140, { faction: "factionA", unitType: "harvester", armed: false, harvester: true });
            const enemy = spawnUnit(world, 210, 100, { faction: "factionB", armed: false });
            const ore = spawnResource(world, 300, 220);

            const orderAt = (x, y) => {
                if (mode === "mouse") {
                    selection.handleRightMouseDown({ clientX: x, clientY: y, shiftKey: false, altKey: false }, selection.camera, selection.canvasElement, visibility);
                } else {
                    selection.handleTouchGesture({ type: "tap", x, y });
                }
            };
            const dt = 1 / 30;
            const step = (ticks) => {
                for (let i = 0; i < ticks; i++) {
                    world.tick += 1;
                    commandSystem.processTick(world.tick, { world });
                    world.update(dt);
                }
            };

            selection.selectOnly([tank]);
            orderAt(180, 100); // move
            step(10);
            orderAt(210, 100); // attack
            step(10);
            selection.selectOnly([harv]);
            orderAt(300, 220); // harvest
            step(10);
            selection.selectOnly([tank]);
            selection.pickPoint(({ x, y }) => {
                selection.issueCommandToSelected("attack", { x, y, attackMove: true });
            }, "attack-move");
            if (mode === "mouse") {
                selection.handleLeftMouseDown({ clientX: 260, clientY: 100, shiftKey: false });
            } else {
                selection.handleTouchGesture({ type: "tap", x: 260, y: 100 });
            }
            step(5);
            selection.issueCommandToSelected("stop");
            step(5);

            void ore;
            return [tank, harv, enemy].map((entity) => {
                const pos = entity.getComponent(TransformComponent);
                const hp = entity.getComponent(HealthComponent);
                const cmd = entity.getComponent(CommandComponent);
                const harvComp = entity.getComponent(HarvesterComponent);
                return {
                    id: entity.id,
                    x: pos.x,
                    y: pos.y,
                    hp: hp.currentHealth,
                    dead: hp.isDead,
                    command: cmd?.currentCommand ?? null,
                    harvesterState: harvComp?.state ?? null,
                    harvesterTarget: harvComp?.targetResourceNode?.entity?.id ?? (harvComp?.targetResourceNode ? "node" : null)
                };
            });
        };

        const mouseState = simulateMatch("mouse");
        const touchState = simulateMatch("touch");
        expect(touchState).toEqual(mouseState);
        expect(touchState[1].harvesterState).toBe("moving_to_resource");
    });

    test("pinchPan converts client anchor to canvas-local coordinates and cancels active box", () => {
        const { selection, camera } = createSelectionRig();
        selection.touchBoxArmed = true;
        selection.onBoxArmedChange = jest.fn();
        selection.handleTouchGesture({ type: "pinchPan", scaleFactor: 1.25, cx: 110, cy: 120, panDx: 5, panDy: -3 });
        expect(camera.pinchPan).toHaveBeenCalledWith(1.25, 100, 100, 5, -3);
        expect(selection.touchBoxArmed).toBe(false);
        expect(selection.onBoxArmedChange).toHaveBeenCalledWith(false);
    });

    test("Minimap touch listeners prevent default scrolling and pan camera", () => {
        const listeners = new Map();
        const canvas = {
            width: 120,
            height: 120,
            addEventListener: (name, fn) => listeners.set(name, fn),
            removeEventListener: (name) => listeners.delete(name),
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 120, height: 120 })
        };
        const fakeMap = {
            canvas,
            dragging: false,
            _localPoint: (pt) => ({ x: pt.clientX, y: pt.clientY }),
            _moveCameraToPoint: jest.fn()
        };
        const preventDefault = jest.fn();
        const stopPropagation = jest.fn();
        Minimap.prototype._handleTouchStart.call(fakeMap, {
            touches: [{ clientX: 60, clientY: 30 }],
            preventDefault,
            stopPropagation
        });
        expect(preventDefault).toHaveBeenCalled();
        expect(stopPropagation).toHaveBeenCalled();
        expect(fakeMap.dragging).toBe(true);
        expect(fakeMap._moveCameraToPoint).toHaveBeenCalledWith({ x: 60, y: 30 });

        Minimap.prototype._handleTouchMove.call(fakeMap, {
            touches: [{ clientX: 80, clientY: 40 }],
            preventDefault,
            stopPropagation
        });
        expect(fakeMap._moveCameraToPoint).toHaveBeenLastCalledWith({ x: 80, y: 40 });
        Minimap.prototype._handleTouchEnd.call(fakeMap, { touches: [], stopPropagation });
        expect(fakeMap.dragging).toBe(false);
    });

    test("BaseControls _isDockPressed blocks card rebuild mid-press", () => {
        const now = typeof performance !== "undefined" ? performance.now() : Date.now();
        const ctrl = { _dockPointerDownUntil: now + 500 };
        expect(BaseControls.prototype._isDockPressed.call(ctrl)).toBe(true);
        ctrl._dockPointerDownUntil = now - 10;
        expect(BaseControls.prototype._isDockPressed.call(ctrl)).toBe(false);
    });
});
