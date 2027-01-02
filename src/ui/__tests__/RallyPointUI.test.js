/**
 * UI, right-click, and world overlay tests for B05: Rally points.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../core/CommandSystem.js";
import { resolveWeapons } from "../../data/dataValidation.js";
import { normalizeDefinitions } from "../../data/gameData.js";
import { createMatchState } from "../../game/matchState.js";
import { TileMap } from "../../map/TileMap.js";
import { BuildingComponent, CommandComponent, TransformComponent } from "../../ecs/Component.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { SelectionSystem } from "../../ecs/SelectionSystem.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { BuildingProgressSystem } from "../../ecs/building/BuildingProgressSystem.js";
import { World } from "../../ecs/World.js";
import { BaseControls } from "../BaseControls.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const rules = read("rules");
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const unitDefs = resolveWeapons(normalizeDefinitions(read("units")), new Map());
const gameData = {
    getBuildingInfo: (id) => buildingDefs.get(id),
    getUnitInfo: (id) => unitDefs.get(id),
    getPlaceholderTexture: () => PIXI.Texture.EMPTY,
    getTileSize: () => T,
    getFactionColor: () => 0xffffff
};

function makeHarness({ withPickPoint = true } = {}) {
    const world = new World();
    const tileMap = new TileMap({ width: 64, height: 48, tileSize: T });
    const match = createMatchState({ startingResources: { food: 90, concrete: 90, steel: 90 } });
    const entityFactory = new EntityFactory(world, gameData);
    const progress = new BuildingProgressSystem(world, { match, tileSize: T, buildingDefs });
    const pathfinding = new PathfindingSystem(world, tileMap);
    const base = new BaseBuildingSystem(world, { match, tileMap, entityFactory, buildingDefs, unitDefs, rules, progress, pathfinding });
    for (const system of [pathfinding, progress, base]) world.addSystem(system);
    const commands = new CommandSystem({ defaultPlayerId: "factionA" });
    const camera = { screenWidth: 800, screenHeight: 600, screenToWorld: (x, y) => ({ x, y }), centerOn: jest.fn() };
    const stage = new PIXI.Container();
    const selection = withPickPoint
        ? new SelectionSystem(world, null, camera, stage, null, commands, { playerFaction: "factionA", tileSize: T })
        : {
            selectedEntities: new Set(),
            toolActive: false,
            clearSelection() { this.selectedEntities.clear(); },
            selectEntity(e) { this.selectedEntities.add(e); }
        };
    const controls = new BaseControls({
        application: { addToLayer: jest.fn(), view: null },
        camera,
        world,
        tileMap,
        base,
        power: { powerOf: () => ({ sources: [], dark: [], airLinks: [], networkOf: new Map() }) },
        progress,
        transport: { lines: new Map(), flows: new Map() },
        commandSystem: commands,
        selectionSystem: selection,
        faction: "factionA"
    });
    const run = (ticks = 1) => {
        for (let i = 0; i < ticks; i++) {
            commands.processTick(world.tick + 1, { world, match, buildingDefs, onEvent: (e) => base.handleCommand(e) });
            world.stepFixedTick(1 / 15);
            controls.update();
        }
    };
    const put = (type, tx, ty) => {
        const { width, height } = buildingDefs.get(type);
        const entity = base.putUp(type, "factionA", { tx, ty, width, height });
        entity.getComponent(BuildingComponent).unitToBring = null;
        return entity;
    };
    return { world, commands, selection, controls, run, put };
}

describe("B05: Rally point UI, right-click orders, and overlays", () => {
    test("factory card shows Rally point button, picks a point on click, draws rally overlay, and clears it", () => {
        const h = makeHarness({ withPickPoint: true });
        try {
            const factory = h.put("factory", 10, 10);
            h.selection.selectOnly([factory]);
            h.controls.refresh();

            const rallyBtn = document.querySelector("#rally-btn");
            expect(rallyBtn).toBeTruthy();
            expect(document.querySelector("#clear-rally-btn")).toBeNull();

            // Click button -> enters DS07 rally pick mode
            rallyBtn.click();
            expect(h.selection.pointPickMode).toBe("rally");
            expect(document.querySelector("#rally-btn").getAttribute("aria-pressed")).toBe("true");

            // Left-click map sets rally point
            const target = { x: 22 * T, y: 14 * T };
            h.selection.handleLeftMouseDown({ clientX: target.x, clientY: target.y, shiftKey: false, ctrlKey: false });
            h.run(1);

            expect(h.selection.pointPickMode).toBeNull();
            expect(factory.getComponent(CommandComponent).rallyPoint).toEqual(target);
            expect(h.controls._rallyDrawn).toBe(true);
            expect(document.querySelector("#clear-rally-btn")).toBeTruthy();

            // Clear button removes rally point and clears overlay
            document.querySelector("#clear-rally-btn").click();
            h.run(10);
            expect(factory.getComponent(CommandComponent).rallyPoint).toBeNull();
            expect(h.controls._rallyDrawn).toBe(false);
            expect(document.querySelector("#clear-rally-btn")).toBeNull();
        } finally {
            h.controls.destroy();
        }
    });

    test("right-clicking ground sets rally and right-clicking the building clears it; non-producers return null", () => {
        const h = makeHarness({ withPickPoint: true });
        try {
            const power = h.put("power", 4, 4);
            h.selection.selectOnly([power]);
            expect(h.selection.resolveRightClickOrder({ worldPos: { x: 12 * T, y: 12 * T } })).toBeNull();

            const factory = h.put("factory", 10, 10);
            h.selection.selectOnly([factory]);
            const ground = { x: 20 * T, y: 15 * T };
            expect(h.selection.resolveRightClickOrder({ worldPos: ground })).toEqual(
                expect.objectContaining({ kind: "rally", clear: false })
            );

            h.selection.handleRightMouseDown({ clientX: ground.x, clientY: ground.y, shiftKey: false });
            h.run(1);
            expect(factory.getComponent(CommandComponent).rallyPoint).toEqual(ground);

            const fPos = factory.getComponent(TransformComponent);
            expect(h.selection.resolveRightClickOrder({ worldPos: { x: fPos.x, y: fPos.y } })).toEqual(
                expect.objectContaining({ kind: "rally", clear: true })
            );
            h.selection.handleRightMouseDown({ clientX: fPos.x, clientY: fPos.y, shiftKey: false });
            h.run(1);
            expect(factory.getComponent(CommandComponent).rallyPoint).toBeNull();
        } finally {
            h.controls.destroy();
        }
    });

    test("minimal selectionSystem stubs without pickPoint still support Rally point button via BaseControls", () => {
        const h = makeHarness({ withPickPoint: false });
        try {
            const barracks = h.put("barracks", 8, 8);
            const enqueue = jest.spyOn(h.commands, "enqueue");
            h.controls.select(barracks);
            document.querySelector("#rally-btn").click();
            expect(h.controls.matchTask.is("rally")).toBe(true);
            expect(h.controls.matchTask.active.meta.targets).toEqual([barracks]);

            h.controls.onMouseDown({ button: 0, clientX: 16 * T, clientY: 12 * T });
            expect(enqueue).toHaveBeenCalledWith(
                COMMAND_TYPES.SET_RALLY,
                { entityIds: [barracks.id], x: 16 * T, y: 12 * T },
                expect.any(Object)
            );
            h.run(1);
            expect(barracks.getComponent(CommandComponent).rallyPoint).toEqual({ x: 16 * T, y: 12 * T });
        } finally {
            h.controls.destroy();
        }
    });
});
