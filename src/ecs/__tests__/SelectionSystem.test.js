/**
 * Gate tests for U01: Selection (click, shift, box, double-click by type)
 * and removal of duplicate OptimizedSelectionSystem.
 */

import fs from "fs";
import path from "path";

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
        bezierCurveTo() { return this; }
        closePath() { return this; }
        roundRect() { return this; }
        lineTo() { return this; }
    }
    class MockAnimatedSprite extends MockContainer {}
    return { Container: MockContainer, Graphics: MockGraphics, Sprite: MockContainer, AnimatedSprite: MockAnimatedSprite };
});
import {
    BuildingComponent,
    Entity,
    HealthComponent,
    SelectableComponent,
    TransformComponent,
    UnitComponent,
    World
} from "../index.js";
import {
    computeDragBox,
    getHealthBarColor,
    getSelectionShapeSpec,
    hitTestBox,
    hitTestPoint,
    isOwnSelectable,
    selectSameTypeInViewport
} from "../selectionMath.js";
import { SelectionSystem } from "../SelectionSystem.js";
import { SIGNAL_COLORS, STATUS_COLORS } from "../../theme/colors.js";

function spawnUnit(world, x, y, { unitType = "main-tank", faction = "factionA", radius = 20, health = 100, priority = 10 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new UnitComponent(unitType, faction, 500));
    e.addComponent(new HealthComponent(health));
    const sel = new SelectableComponent(priority);
    sel.selectableRadius = radius;
    e.addComponent(sel);
    world.refreshEntity(e);
    return e;
}

function spawnBuilding(world, x, y, { buildingType = "hq", faction = "factionA", width = 144, height = 144, priority = 5 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    const b = new BuildingComponent(buildingType, faction, 1000);
    b.footprintWidth = width;
    b.footprintHeight = height;
    e.addComponent(b);
    e.addComponent(new HealthComponent(1000));
    e.addComponent(new SelectableComponent(priority));
    world.refreshEntity(e);
    return e;
}

describe("U01 selection hit-testing and DS11 geometry", () => {
    beforeEach(() => {
        Entity.nextId = 1;
    });

    test("duplicate OptimizedSelectionSystem.js is deleted", () => {
        expect(fs.existsSync(path.resolve(__dirname, "../OptimizedSelectionSystem.js"))).toBe(false);
    });

    test("isOwnSelectable filters out enemy, dead, inactive, and destroyed entities", () => {
        const world = new World();
        const own = spawnUnit(world, 50, 50, { faction: "factionA" });
        const enemy = spawnUnit(world, 50, 50, { faction: "factionB" });
        const dead = spawnUnit(world, 50, 50, { faction: "factionA", health: 100 });
        dead.getComponent(HealthComponent).currentHealth = 0;
        dead.getComponent(HealthComponent).isDead = true;
        const inactive = spawnUnit(world, 50, 50, { faction: "factionA" });
        inactive.active = false;

        expect(isOwnSelectable(own, "factionA")).toBe(true);
        expect(isOwnSelectable(enemy, "factionA")).toBe(false);
        expect(isOwnSelectable(dead, "factionA")).toBe(false);
        expect(isOwnSelectable(inactive, "factionA")).toBe(false);
    });

    test("hitTestPoint prefers higher priority units over buildings and enforces requireOwn", () => {
        const world = new World();
        const hq = spawnBuilding(world, 100, 100, { width: 144, height: 144, priority: 5 });
        const tank = spawnUnit(world, 105, 100, { faction: "factionA", radius: 22, priority: 10 });
        const enemy = spawnUnit(world, 300, 300, { faction: "factionB", radius: 22, priority: 10 });

        expect(hitTestPoint(world.entities, 105, 100, { playerFaction: "factionA", requireOwn: true })).toBe(tank);
        expect(hitTestPoint(world.entities, 150, 150, { playerFaction: "factionA", requireOwn: true })).toBe(hq);
        expect(hitTestPoint(world.entities, 300, 300, { playerFaction: "factionA", requireOwn: true })).toBeNull();
        expect(hitTestPoint(world.entities, 300, 300, { playerFaction: "factionA", requireOwn: false })).toBe(enemy);
        expect(hitTestPoint(world.entities, 600, 600, { playerFaction: "factionA", requireOwn: true })).toBeNull();
    });

    test("computeDragBox distinguishes click vs drag and normalizes reversed corners", () => {
        expect(computeDragBox({ x: 10, y: 10 }, { x: 14, y: 13 }).isDrag).toBe(false);
        expect(computeDragBox({ x: 100, y: 90 }, { x: 20, y: 10 })).toEqual({
            minX: 20,
            minY: 10,
            maxX: 100,
            maxY: 90,
            width: 80,
            height: 80,
            isDrag: true
        });
    });

    test("hitTestBox selects only own units when mixed with enemies and buildings", () => {
        const world = new World();
        const t1 = spawnUnit(world, 100, 100, { unitType: "main-tank", faction: "factionA" });
        const t2 = spawnUnit(world, 140, 120, { unitType: "scout", faction: "factionA" });
        spawnUnit(world, 120, 110, { unitType: "main-tank", faction: "factionB" });
        const b1 = spawnBuilding(world, 110, 110, { faction: "factionA" });
        spawnUnit(world, 400, 400, { unitType: "main-tank", faction: "factionA" });

        const mixed = hitTestBox(world.entities, 50, 50, 200, 200, { playerFaction: "factionA" });
        expect(mixed.map((e) => e.id)).toEqual([t1.id, t2.id]);

        const buildingOnly = hitTestBox(world.entities, 108, 108, 112, 112, { playerFaction: "factionA" });
        expect(buildingOnly.map((e) => e.id)).toEqual([b1.id]);
    });

    test("selectSameTypeInViewport selects only same-type own units inside the viewport", () => {
        const world = new World();
        const t1 = spawnUnit(world, 100, 100, { unitType: "main-tank", faction: "factionA" });
        const t2 = spawnUnit(world, 220, 180, { unitType: "main-tank", faction: "factionA" });
        spawnUnit(world, 150, 150, { unitType: "scout", faction: "factionA" });
        spawnUnit(world, 180, 180, { unitType: "main-tank", faction: "factionB" });
        spawnUnit(world, 950, 150, { unitType: "main-tank", faction: "factionA" }); // off-screen

        const viewport = { x: 0, y: 0, width: 640, height: 480 };
        const picked = selectSameTypeInViewport(world.entities, t1, viewport, { playerFaction: "factionA" });
        expect(picked.map((e) => e.id)).toEqual([t1.id, t2.id]);
    });

    test("DS11 selection specs and health bar color stops match approved tokens", () => {
        const world = new World();
        const inf = spawnUnit(world, 0, 0, { unitType: "rifle" });
        const hvy = spawnUnit(world, 0, 0, { unitType: "builder" });
        const air = spawnUnit(world, 0, 0, { unitType: "air" });
        const bld = spawnBuilding(world, 0, 0, { width: 144, height: 144 });

        expect(getSelectionShapeSpec(inf)).toMatchObject({ kind: "ellipse", rx: 12, ry: 7, color: SIGNAL_COLORS["signal-select"] });
        expect(getSelectionShapeSpec(hvy)).toMatchObject({ kind: "ellipse", rx: 44, ry: 27 });
        expect(getSelectionShapeSpec(air)).toMatchObject({ kind: "ellipse", dashed: true });
        expect(getSelectionShapeSpec(bld)).toMatchObject({ kind: "brackets", width: 144, height: 144, arm: 10 });

        expect(getHealthBarColor(0.8)).toBe(STATUS_COLORS["status-hp-high"]);
        expect(getHealthBarColor(0.5)).toBe(STATUS_COLORS["status-hp-mid"]);
        expect(getHealthBarColor(0.2)).toBe(STATUS_COLORS["status-hp-low"]);
    });

    test("SelectionSystem handles click, Shift+click, box drag, Shift+box, and double-click end-to-end", () => {
        const world = new World();
        const stage = { addChild: jest.fn(), removeChild: jest.fn(), children: [] };
        const camera = {
            x: 0,
            y: 0,
            scale: 1,
            screenWidth: 800,
            screenHeight: 600,
            screenToWorld: (x, y) => ({ x, y })
        };
        const listeners = {};
        const input = {
            on: (type, fn) => { listeners[type] = fn; },
            off: jest.fn(),
            isAlive: () => true
        };
        let clock = 1000;
        const sys = new SelectionSystem(world, input, camera, stage, null, null, {
            playerFaction: "factionA",
            nowFn: () => clock
        });
        world.addSystem(sys);

        const t1 = spawnUnit(world, 100, 100, { unitType: "main-tank", faction: "factionA" });
        const t2 = spawnUnit(world, 200, 100, { unitType: "main-tank", faction: "factionA" });
        const s1 = spawnUnit(world, 300, 100, { unitType: "scout", faction: "factionA" });
        spawnUnit(world, 400, 100, { unitType: "main-tank", faction: "factionB" });

        // 1. Single click selects t1
        listeners.mousedown({ button: 0, clientX: 100, clientY: 100, shiftKey: false, ctrlKey: false });
        listeners.mouseup({ button: 0, clientX: 100, clientY: 100, shiftKey: false });
        expect([...sys.selectedEntities].map((e) => e.id)).toEqual([t1.id]);

        // 2. Shift+click adds s1
        clock += 500;
        listeners.mousedown({ button: 0, clientX: 300, clientY: 100, shiftKey: true, ctrlKey: false });
        listeners.mouseup({ button: 0, clientX: 300, clientY: 100, shiftKey: true });
        expect([...sys.selectedEntities].map((e) => e.id).sort()).toEqual([t1.id, s1.id]);

        // 3. Shift+click toggles t1 off
        clock += 500;
        listeners.mousedown({ button: 0, clientX: 100, clientY: 100, shiftKey: true, ctrlKey: false });
        listeners.mouseup({ button: 0, clientX: 100, clientY: 100, shiftKey: true });
        expect([...sys.selectedEntities].map((e) => e.id)).toEqual([s1.id]);

        // 4. Double-click on t1 selects all own main-tanks in viewport (t1, t2; excludes s1 & enemy)
        clock += 500;
        listeners.mousedown({ button: 0, clientX: 100, clientY: 100, shiftKey: false, ctrlKey: false });
        listeners.mouseup({ button: 0, clientX: 100, clientY: 100, shiftKey: false });
        clock += 120;
        listeners.mousedown({ button: 0, clientX: 102, clientY: 101, shiftKey: false, ctrlKey: false });
        listeners.mouseup({ button: 0, clientX: 102, clientY: 101, shiftKey: false });
        expect([...sys.selectedEntities].map((e) => e.id).sort()).toEqual([t1.id, t2.id]);

        // 5. Box drag across all 4 units selects only own (t1, t2, s1)
        listeners.mousedown({ button: 0, clientX: 50, clientY: 50, shiftKey: false, ctrlKey: false });
        listeners.mousemove({ clientX: 450, clientY: 150 });
        listeners.mouseup({ button: 0, clientX: 450, clientY: 150, shiftKey: false });
        expect([...sys.selectedEntities].map((e) => e.id).sort()).toEqual([t1.id, t2.id, s1.id]);

        // 6. Click on enemy clears selection
        clock += 500;
        listeners.mousedown({ button: 0, clientX: 400, clientY: 100, shiftKey: false, ctrlKey: false });
        listeners.mouseup({ button: 0, clientX: 400, clientY: 100, shiftKey: false });
        expect(sys.selectedEntities.size).toBe(0);

        // 7. Performance stats API still present (replaces OptimizedSelectionSystem)
        expect(sys.getPerformanceStats()).toMatchObject({ selectedEntities: 0 });
        expect(sys.getPerformanceStats().spatialQueries).toBeGreaterThan(0);

        sys.destroy();
    });
});

describe("rings and bars stay out of the way", () => {
    const setup = () => {
        const { Container } = jest.requireMock("pixi.js");
        const stage = new Container();
        const [buildings, units] = [stage.addChild(new Container()), stage.addChild(new Container())];
        const world = new World();
        const sys = new SelectionSystem(world, null, null, stage, null, null, { playerFaction: "factionA", unitsLayer: units });
        return { stage, buildings, units, world, sys };
    };

    test("a unit's ring lies above the buildings and below every unit, its bar on top", () => {
        const { stage, buildings, units, world, sys } = setup();
        const tank = spawnUnit(world, 10, 10);
        sys.selectEntity(tank);
        const { selectionBox, healthBar } = tank.getComponent(SelectableComponent);
        expect(stage.children).toEqual([buildings, sys.ringGraphics, units, sys.selectionGraphics]);
        expect(selectionBox.parent).toBe(sys.ringGraphics);
        expect(healthBar.parent).toBe(sys.selectionGraphics);

        sys.clearSelection();
        expect(sys.ringGraphics.children).toEqual([]);
        sys.destroy();
    });

    test("the bar of a ship lies just above its picture, and follows as it turns (UI90)", () => {
        const { world, sys } = setup();
        const ship = spawnUnit(world, 400, 400);
        ship.getComponent(SelectableComponent).setSize(240, 144);
        sys.selectEntity(ship);
        const { offsetY } = getSelectionShapeSpec(ship).hp;
        const top = () => ship.getComponent(SelectableComponent).healthBar.shownBelow + offsetY;
        // Across the screen it is as high as it is wide; upright the bar clears its bow
        expect(top()).toBe(-72 - 3 - 7);
        ship.getComponent(TransformComponent).rotation = Math.PI / 2;
        sys.update(16);
        expect(top()).toBe(-72 - 3 - 7 - 2);
        for (let i = 0; i < 40; i++) sys.update(16);
        expect(top()).toBe(-120 - 3 - 7);
        sys.destroy();
    });

    test("a building's brackets stay on top of the building", () => {
        const { world, sys } = setup();
        const hq = spawnBuilding(world, 200, 200);
        sys.selectEntity(hq);
        expect(hq.getComponent(SelectableComponent).selectionBox.parent).toBe(sys.selectionGraphics);
    });

    test("a full bar is fainter than a damaged one", () => {
        const { world, sys } = setup();
        const tank = spawnUnit(world, 10, 10);
        sys.selectEntity(tank);
        const { healthBar } = tank.getComponent(SelectableComponent);
        expect(healthBar.alpha).toBeLessThan(1);
        tank.getComponent(HealthComponent).currentHealth = 50;
        sys.update(16);
        expect(healthBar.alpha).toBe(1);
    });

    test("no health bar above something the fog hides (FW02)", () => {
        const { world, sys } = setup();
        const hidden = new Set();
        sys.isShown = (entity) => !hidden.has(entity);
        const enemy = spawnUnit(world, 10, 10, { faction: "factionB" });
        enemy.getComponent(HealthComponent).currentHealth = 50;
        sys.update(16);
        expect(enemy.getComponent(SelectableComponent).healthBar).toBeTruthy();
        hidden.add(enemy);
        sys.update(16);
        expect(enemy.getComponent(SelectableComponent).healthBar).toBeFalsy();
    });

    test("FW06: the dead have no bar, and hidden enemies no Hold sign", () => {
        const { world, sys } = setup();
        const own = spawnUnit(world, 10, 10);
        own.getComponent(HealthComponent).currentHealth = 50;
        own.getComponent(UnitComponent).holdSignUntilMs = 1e9;
        sys.update(16);
        expect([own.getComponent(SelectableComponent).healthBar !== null, sys.holdSigns.size]).toEqual([true, 1]);
        sys.isShown = () => false;
        sys.update(16);
        expect(sys.holdSigns.size).toBe(0);
        sys.isShown = () => true;
        Object.assign(own.getComponent(HealthComponent), { currentHealth: 0, isDead: true });
        sys.update(16);
        expect(own.getComponent(SelectableComponent).healthBar).toBeFalsy();
    });

    test("FW06: a wild animal carries no side's mark", () => {
        const { world, sys } = setup();
        const marks = jest.spyOn(sys, "_drawShapeBadge");
        const deer = spawnUnit(world, 10, 10);
        deer.removeComponent(UnitComponent);
        deer.getComponent(HealthComponent).currentHealth = 50;
        sys.update(16);
        expect(deer.getComponent(SelectableComponent).healthBar).toBeTruthy();
        expect(marks).not.toHaveBeenCalled();
    });

    test("UI97: a sick soldier in sight has a sign, and from far away a squad shares the sign of its sickest", () => {
        const { world, sys } = setup();
        const soldiers = [0, 20, 40, 400].map((x) => spawnUnit(world, x, 0, { unitType: "infantry" }));
        soldiers.forEach((soldier, i) => { soldier.getComponent(HealthComponent).crystalSickHp = 10 + i; });
        sys.camera = { scale: 1 };
        sys.update(16);
        expect(sys.sickSigns.size).toBe(4);
        sys.camera.scale = 0.5;
        sys.update(16);
        expect([...sys.sickSigns.keys()]).toEqual([soldiers[2], soldiers[3]]);
        sys.isShown = (entity) => entity !== soldiers[3];
        sys.update(16);
        expect([...sys.sickSigns.keys()]).toEqual([soldiers[2]]);
        soldiers[2].getComponent(HealthComponent).isDead = true;
        sys.update(16);
        expect([...sys.sickSigns.keys()]).toEqual([soldiers[1]]);
        soldiers.forEach((soldier) => { soldier.getComponent(HealthComponent).crystalSickHp = 0; });
        sys.update(16);
        expect(sys.sickSigns.size).toBe(0);
    });
});
