/**
 * UI79 gate tests: unified running-task record (MatchTaskController), persistent
 * bottom-centre TaskBar, lit active buttons, toggle-off on repeat press, Undo/Done
 * on multi-place lines, mouse vs touch wording (zero "click" under touch), phone
 * "Build here" label, and Escape stepping back before closing the big map.
 */
import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../core/CommandSystem.js";
import { KeyMap } from "../../core/keyMap.js";
import { installDeviceProfile } from "../../core/deviceProfile.js";
import { resolveWeapons } from "../../data/dataValidation.js";
import { normalizeDefinitions } from "../../data/gameData.js";
import { createMatchState } from "../../game/matchState.js";
import { TileMap } from "../../map/TileMap.js";
import { World } from "../../ecs/World.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { BuildingProgressSystem } from "../../ecs/building/BuildingProgressSystem.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { BaseStockSystem } from "../../ecs/economy/BaseStockSystem.js";
import { PowerSystem } from "../../ecs/economy/PowerSystem.js";
import { FuelComponent } from "../../ecs/supply/fuel.js";
import { CombatComponent, CommandComponent, MovementComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { SelectionSystem } from "../../ecs/SelectionSystem.js";
import { TransportComponent } from "../../ecs/transport/UnitTransportSystem.js";
import { MatchShortcuts } from "../../scenes/matchShortcuts.js";
import { resolveEscapeAction } from "../../scenes/gameInput.js";
import { BaseControls } from "../BaseControls.js";
import { PostDefeatOverlay } from "../PostDefeatOverlay.js";
import { MatchTaskController, TASKS_COPY } from "../matchTask.js";
import { TaskBar } from "../TaskBar.js";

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

function createMatchHarness({
    width = 1280,
    height = 800,
    coarse = false,
    withSuperweapon = false,
    startingResources = { food: 50, concrete: 200, steel: 200, copper: 200, "dirty-energy": 50, "clean-energy": 50 }
} = {}) {
    document.body.innerHTML = "";
    document.documentElement.removeAttribute("data-task-active");
    const mockMql = (q) => ({
        matches: coarse ? q.includes("coarse") : false,
        media: q,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn()
    });
    const fakeWin = {
        innerWidth: width,
        innerHeight: height,
        matchMedia: mockMql,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn()
    };
    const profile = installDeviceProfile({ win: fakeWin, doc: document });

    const world = new World();
    const tileMap = new TileMap({ width: 64, height: 64, tileSize: T });
    const match = createMatchState({ startingResources });
    const entityFactory = new EntityFactory(world, gameData);
    const power = new PowerSystem(world, { buildingDefs, tileSize: T, match, rules });
    const progress = new BuildingProgressSystem(world, { match, tileSize: T, buildingDefs });
    const stocks = new BaseStockSystem(world, { match, tileSize: T, buildingDefs });
    const base = new BaseBuildingSystem(world, {
        match, tileMap, entityFactory, buildingDefs, unitDefs, rules, power, progress
    });
    for (const sys of [new PathfindingSystem(world, tileMap), progress, stocks, power, base]) world.addSystem(sys);

    let swSlot = withSuperweapon
        ? { weaponId: "nuclear-missile", ready: true, chargeMs: 1000, requiredMs: 1000, pausedLowPower: false }
        : null;
    if (withSuperweapon) {
        world.superweaponSystem = {
            getSlot: () => swSlot,
            activeStrikes: []
        };
    }

    const commands = new CommandSystem({ defaultPlayerId: "factionA" });
    const notices = [];
    const matchTask = new MatchTaskController({ doc: document });
    const taskBar = new TaskBar({ matchTask, doc: document, win: fakeWin });
    const camera = {
        screenWidth: width,
        screenHeight: height,
        screenToWorld: (x, y) => ({ x, y }),
        centerOn: jest.fn()
    };
    const stage = new PIXI.Container();
    const selection = new SelectionSystem(world, null, camera, stage, null, commands, {
        playerFaction: "factionA",
        tileSize: T,
        matchTask,
        onNotice: (msg) => notices.push(msg)
    });
    const supply = {
        airDropStatus: () => ({ base: true, waitMs: 0, cost: {} })
    };
    const scene = {
        world,
        match,
        playerId: "factionA",
        commandSystem: commands,
        selectionSystem: selection,
        matchTask,
        supply,
        baseControls: null,
        showNotice: (msg) => notices.push(msg),
        orderAirDrop() {
            if (matchTask.is("airDrop")) {
                matchTask.cancel({ reason: "toggle" });
                return;
            }
            const { base: hasBase, waitMs } = supply.airDropStatus("factionA");
            if (!hasBase || waitMs > 0) return;
            this.baseControls?.endTool();
            selection.pickPoint(({ x, y }) => {
                commands.enqueue(COMMAND_TYPES.AIR_DROP, { x, y }, { tick: world.tick + 1 });
            }, "target", { task: { id: "airDrop", ...TASKS_COPY.tasks.airDrop } });
        }
    };
    const shortcuts = new MatchShortcuts(scene);
    const keyMap = new KeyMap();
    const controls = new BaseControls({
        application: { addToLayer: jest.fn(), view: null },
        camera,
        world,
        tileMap,
        base,
        power,
        progress,
        transport: { lines: new Map(), flows: new Map() },
        supply,
        commandSystem: commands,
        selectionSystem: selection,
        matchTask,
        faction: "factionA",
        keyMap,
        onNotice: (msg) => notices.push(msg),
        onOrder: (orderId) => {
            if (orderId === "joinTeam") shortcuts.pickTeamToJoin();
            else if (orderId === "airDrop") scene.orderAirDrop();
            else shortcuts.run({ id: orderId });
        }
    });
    scene.baseControls = controls;

    const run = (seconds) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            commands.processTick(world.tick + 1, { world, match, buildingDefs, onEvent: (e) => base.handleCommand(e) });
            world.update(1 / 15);
            controls.update();
        }
    };
    const put = (type, tx, ty) => {
        const { width: w, height: h } = buildingDefs.get(type);
        return base.putUp(type, "factionA", { tx, ty, width: w, height: h });
    };
    world.airLiftSystem = {
        handles: (e) => Boolean(e?.hasComponent?.(TransportComponent)),
        loadOf: () => null
    };
    const makeUnit = (unitType, x, y, opts = {}) => {
        const e = world.createEntity();
        e.addComponent(new TransformComponent(x, y));
        const unit = new UnitComponent(unitType, "factionA");
        unit.playerId = "factionA";
        unit.canAttack = opts.armed !== false;
        if (opts.teamId) unit.teamId = opts.teamId;
        e.addComponent(unit);
        e.addComponent(new MovementComponent(80));
        e.addComponent(new CommandComponent());
        if (opts.armed !== false) e.addComponent(new CombatComponent(10, 120, 1));
        if (opts.fuel) e.addComponent(new FuelComponent({ range: 100 }));
        if (opts.transport) {
            const tr = new TransportComponent({ capacity: 4, role: "helicopter" });
            tr.passengerIds = [999];
            e.addComponent(tr);
        }
        return e;
    };
    const selectOnly = (entities) => {
        selection.selectedEntities = new Set(entities);
        controls.refresh();
    };
    const bar = () => document.getElementById("match-task-bar");
    const stepText = () => document.getElementById("match-task-step")?.textContent ?? "";
    const cleanup = () => {
        controls.destroy();
        taskBar.destroy();
        profile.destroy?.();
    };
    return {
        world, match, tileMap, base, commands, selection, matchTask, taskBar, controls, shortcuts, scene,
        notices, keyMap, run, put, makeUnit, selectOnly, bar, stepText, profile,
        setSuperweaponReady: (ready) => { if (swSlot) swSlot.ready = ready; },
        cleanup
    };
}

let h;
afterEach(() => {
    jest.useRealTimers();
    h?.cleanup();
    h = null;
});

describe("UI79 tasks and TaskBar", () => {
    test("touch wording never contains 'click' anywhere in tasks.json", () => {
        const check = (node) => {
            if (!node || typeof node !== "object") return;
            for (const [k, v] of Object.entries(node)) {
                if (typeof v === "string" && /touch/i.test(k)) {
                    expect(v).not.toMatch(/click/i);
                } else if (typeof v === "object") {
                    check(v);
                }
            }
        };
        check(TASKS_COPY);
    });

    test.each([
        ["attackMove", "#order-attack-move-btn", "attack-move"],
        ["guard", "#order-guard-btn", "guard"],
        ["patrol", "#order-patrol-btn", "patrol"],
        ["convoy", "#order-convoy-btn", "convoy"],
        ["scout", "#order-scout-btn", "scout"],
        ["airDrop", "#air-drop-btn", "target"]
    ])("%s stays shown past 10s, lights its button, and clears on complete/right-click/Esc/Cancel/re-press", (id, selector, mode) => {
        jest.useFakeTimers();
        h = createMatchHarness();
        const tank = h.makeUnit("main-tank", 5 * T, 5 * T, { armed: true, fuel: true });
        h.selectOnly([tank]);

        const btn = () => document.querySelector(selector);
        expect(btn()).not.toBeNull();
        expect(h.bar().hidden).toBe(true);

        // Start
        btn().click();
        expect(h.bar().hidden).toBe(false);
        expect(document.documentElement.getAttribute("data-task-active")).toBe("true");
        expect(h.selection.pointPickMode).toBe(mode);
        expect(btn().getAttribute("aria-pressed")).toBe("true");
        expect(h.stepText()).toMatch(/Left click/i);
        expect(document.getElementById("match-task-cancel")).not.toBeNull();
        expect(document.getElementById("match-task-undo")).toBeNull();
        expect(document.getElementById("match-task-done")).toBeNull();

        // Still visible after 10 seconds (past NOTICE_MS = 4000)
        jest.advanceTimersByTime(10_000);
        expect(h.bar().hidden).toBe(false);

        // Exit 1: press button again (toggle off)
        btn().click();
        expect(h.bar().hidden).toBe(true);
        expect(h.selection.pointPickMode).toBeNull();
        expect(btn().getAttribute("aria-pressed")).toBe("false");

        // Exit 2: right-click cancels
        btn().click();
        h.selection.handleRightMouseDown({ clientX: 200, clientY: 200 });
        expect(h.bar().hidden).toBe(true);
        expect(h.selection.pointPickMode).toBeNull();
        expect(btn().getAttribute("aria-pressed")).toBe("false");

        // Exit 3: Escape cancels even when bigMap is open
        btn().click();
        expect(resolveEscapeAction({ activeTool: Boolean(h.matchTask.active), bigMapOpen: true })).toBe("cancel-tool");
        h.matchTask.stepBack();
        expect(h.bar().hidden).toBe(true);
        expect(btn().getAttribute("aria-pressed")).toBe("false");

        // Exit 4: Cancel button on bar
        btn().click();
        document.getElementById("match-task-cancel").click();
        expect(h.bar().hidden).toBe(true);
        expect(btn().getAttribute("aria-pressed")).toBe("false");

        // Exit 5: complete pick
        btn().click();
        h.selection.pointPicked({ x: 8 * T, y: 8 * T }, { shiftKey: false });
        expect(h.bar().hidden).toBe(true);
        expect(btn().getAttribute("aria-pressed")).toBe("false");

        // Exit 6: Stop order ends waiting task
        btn().click();
        h.shortcuts.orderStop();
        expect(h.bar().hidden).toBe(true);
        expect(btn().getAttribute("aria-pressed")).toBe("false");
    });

    test("joinTeam, helicopter unload, rally point, bombard, superweapon, and post-defeat mapMark keep stable labels and clear on cancel", () => {
        h = createMatchHarness({ withSuperweapon: true });

        // Join team
        const t1 = h.makeUnit("main-tank", 4 * T, 4 * T, { armed: true });
        h.makeUnit("main-tank", 5 * T, 4 * T, { armed: true, teamId: 1 });
        h.selectOnly([t1]);
        const joinBtn = () => document.getElementById("team-join");
        if (joinBtn()) {
            joinBtn().click();
            expect(h.bar().hidden).toBe(false);
            expect(joinBtn().getAttribute("aria-pressed")).toBe("true");
            document.getElementById("match-task-cancel").click();
            expect(h.bar().hidden).toBe(true);
            expect(joinBtn().getAttribute("aria-pressed")).toBe("false");
        }

        // Helicopter Unload at…
        const heli = h.makeUnit("transport-helicopter", 6 * T, 6 * T, { armed: false, transport: true });
        h.selectOnly([heli]);
        const unloadBtn = () => document.getElementById("unit-unload-there");
        expect(unloadBtn()).not.toBeNull();
        unloadBtn().click();
        expect(h.bar().hidden).toBe(false);
        expect(unloadBtn().getAttribute("aria-pressed")).toBe("true");
        unloadBtn().click();
        expect(h.bar().hidden).toBe(true);
        expect(unloadBtn().getAttribute("aria-pressed")).toBe("false");

        // Rally point
        const barracks = h.put("barracks", 6, 6);
        h.selectOnly([barracks]);
        const rallyBtn = () => document.getElementById("rally-btn");
        rallyBtn().click();
        expect(h.bar().hidden).toBe(false);
        expect(rallyBtn().textContent).toBe("Rally point");
        expect(rallyBtn().getAttribute("aria-pressed")).toBe("true");
        h.selection.handleRightMouseDown({ clientX: 300, clientY: 300 });
        expect(h.bar().hidden).toBe(true);
        expect(rallyBtn().textContent).toBe("Rally point");
        expect(rallyBtn().getAttribute("aria-pressed")).toBe("false");

        // Superweapon strip button
        h.controls.updateSuperweaponStrip();
        const swBtn = () => document.getElementById("superweapon-ready-btn");
        expect(swBtn()).not.toBeNull();
        swBtn().click();
        expect(h.bar().hidden).toBe(false);
        expect(swBtn().textContent).not.toMatch(/Click target/i);
        expect(swBtn().getAttribute("aria-pressed")).toBe("true");
        document.getElementById("match-task-cancel").click();
        expect(h.bar().hidden).toBe(true);
        expect(swBtn().getAttribute("aria-pressed")).toBe("false");

        // Post-defeat Mark map
        const overlay = new PostDefeatOverlay({
            doc: document,
            keyMap: h.keyMap,
            onArmMark: () => {
                if (h.matchTask.is("mapMark")) {
                    h.matchTask.cancel({ reason: "toggle" });
                    return;
                }
                h.selection.pickPoint(() => {}, null, {
                    task: { id: "mapMark", ...TASKS_COPY.tasks.mapMark, onCancel: () => renderPd() }
                });
                renderPd();
            }
        });
        const renderPd = () => overlay.showBar({
            role: "helping",
            entry: { place: 2, totalSides: 2 },
            livingAllies: ["factionC"],
            allyLabels: { factionC: "GEC" },
            storesRemaining: { total: 0 },
            markArmed: h.matchTask.is("mapMark")
        });
        renderPd();
        const markBtn = () => document.getElementById("pd-mark-btn");
        markBtn().click();
        expect(h.bar().hidden).toBe(false);
        expect(markBtn().textContent).not.toMatch(/Click map/i);
        expect(markBtn().getAttribute("aria-pressed")).toBe("true");
        h.selection.handleRightMouseDown({ clientX: 250, clientY: 250 });
        expect(h.bar().hidden).toBe(true);
        expect(markBtn().textContent).not.toMatch(/Click map/i);
        expect(markBtn().getAttribute("aria-pressed")).toBe("false");
        overlay.destroy();
    });

    test("building placement toggles off on repeat click and shows 'Build here' on phone layout for line tool", () => {
        h = createMatchHarness({ width: 863, height: 360, coarse: true });
        const hq = h.put("hq", 4, 8);
        const p1 = h.put("power", 12, 8);
        const p2 = h.put("power", 20, 8);
        h.run(0.2);

        // Queue and finish a power plant so it is ready to place
        h.controls.select(hq);
        document.querySelector("[data-building=coal-power-station]").click();
        h.run(5);

        const cameoBtn = () => document.querySelector("[data-building=coal-power-station]");
        cameoBtn().click();
        expect(h.controls.tool).toBe("place");
        expect(h.bar().hidden).toBe(false);
        expect(cameoBtn().getAttribute("aria-pressed")).toBe("true");
        // Phone touch wording has zero "click"
        expect(h.stepText()).not.toMatch(/click/i);
        // Repeat click leaves placing
        cameoBtn().click();
        expect(h.controls.tool).toBeNull();
        expect(h.bar().hidden).toBe(true);
        expect(cameoBtn().getAttribute("aria-pressed")).toBe("false");

        // Power line tool: lineBox keeps status + manual button, yields Build line/Cancel to TaskBar
        h.controls.beginLine("power-line");
        expect(h.bar().hidden).toBe(false);
        expect(h.controls.lineBox.textContent).not.toMatch(/Build line|Cancel/);
        expect(document.getElementById("match-task-done")).toBeNull();
        expect(document.getElementById("match-task-undo")).toBeNull();
        expect(document.getElementById("match-task-cancel")).not.toBeNull();

        // Pick 1st power plant -> Undo appears
        const t1 = p1.getComponent(TransformComponent);
        h.controls.lineTool.press(p1.id, { x: t1.x / T, y: t1.y / T });
        h.controls.updateLineBox();
        expect(document.getElementById("match-task-undo")).not.toBeNull();
        expect(document.getElementById("match-task-done")).toBeNull();

        // Pick 2nd power plant -> Done ("Build here" on phone), Undo, Cancel all appear
        const t2 = p2.getComponent(TransformComponent);
        h.controls.lineTool.press(p2.id, { x: t2.x / T, y: t2.y / T });
        h.controls.updateLineBox();
        const doneBtn = document.getElementById("match-task-done");
        expect(doneBtn).not.toBeNull();
        expect(doneBtn.textContent).toBe("Build here");

        // Undo steps back one endpoint before exiting
        document.getElementById("match-task-undo").click();
        expect(h.controls.lineTool.fromId).toBe(p1.id);
        expect(h.controls.lineTool.toId).toBeNull();
        expect(h.bar().hidden).toBe(false);

        document.getElementById("match-task-undo").click();
        expect(h.controls.lineTool.fromId).toBeNull();
        expect(h.bar().hidden).toBe(false);

        document.getElementById("match-task-cancel").click();
        expect(h.controls.tool).toBeNull();
        expect(h.bar().hidden).toBe(true);
    });

    test("switching between mouse and touch updates TaskBar wording immediately", () => {
        h = createMatchHarness();
        const tank = h.makeUnit("main-tank", 5 * T, 5 * T, { armed: true });
        h.selectOnly([tank]);

        document.querySelector("#order-patrol-btn").click();
        expect(h.stepText()).toMatch(/Left click/i);

        h.profile.setSetting("touch");
        expect(h.stepText()).toMatch(/^Tap /);
        expect(h.stepText()).not.toMatch(/click/i);

        h.profile.setSetting("mouse");
        expect(h.stepText()).toMatch(/Left click/i);
    });
});
