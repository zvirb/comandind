/** Gate test for UI12 in the real match: home, bases, alerts, saved places, picking units and orders by key. */

import fs from "fs";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { Camera } from "../../core/Camera.js";
import { AIComponent, CommandComponent, MovementComponent, TransformComponent, UnitComponent } from "../../ecs/index.js";
import { HarvesterComponent } from "../../ecs/ResourceComponents.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { saveSettings, loadSettings, rebindHotkey } from "../../ui/settingsStore.js";
import { GameScene } from "../GameScene.js";

const T = 48;
let gameData;
let mapData;
let scene;
let listeners;
let camera;

beforeAll(async () => {
    const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
    global.ImageData ??= pixels.constructor;
    const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    mapData = await createCompetitiveGenerator(2, { seed: 5 }).generateMap({ seed: 5 });
}, 30000);

beforeEach(() => {
    localStorage.clear();
    listeners = {};
    const stage = new PIXI.Container();
    camera = new Camera(stage, 800, 600);
    scene = new GameScene({}, {
        application: { stage, view: document.createElement("canvas"), renderer: { render: jest.fn() }, layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn() },
        camera,
        inputHandler: {
            on: (event, handler) => (listeners[event] ??= []).push(handler),
            off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 })
        },
        gameData,
        textureAtlasManager: null
    });
    scene.enter({ mapData, seed: 5, players: [{ faction: "factionA" }, { faction: "factionB" }], playerFaction: "factionA" });
});
afterEach(() => scene.exit());

const key = (name, more = {}) => {
    const event = { key: name, preventDefault: jest.fn(), ...more };
    listeners.keydown.forEach((handler) => handler(event));
    return event.preventDefault.mock.calls.length > 0;
};
const run = (steps) => { for (let i = 0; i < steps; i++) scene.update(1 / 15); };
const place = (entity) => entity.getComponent(TransformComponent);
const type = (entity) => entity.getComponent(UnitComponent)?.unitType;
const picked = () => [...scene.selectionSystem.selectedEntities];
const notice = () => document.querySelector("#match-notice")?.textContent;
const clearSpot = () => {
    const { width, height } = scene.tileMap;
    for (let y = 8; y < height - 8; y++) {
        for (let x = 10; x < width - 10; x++) if (scene.tileMap.isBuildable(x, y, 5, 5)) return { x, y };
    }
    return null;
};
/** The place is in view (the camera stops at the edge of the map). */
const sees = ({ x, y }) => x >= camera.x && x <= camera.x + 800 / camera.scale && y >= camera.y && y <= camera.y + 600 / camera.scale;
const lookAway = () => {
    const far = { x: scene.tileMap.width * T - 400, y: scene.tileMap.height * T - 300 };
    camera.setPosition(camera.x > far.x / 2 ? 0 : far.x, camera.y > far.y / 2 ? 0 : far.y);
};

test("Home goes to the headquarters and then to the next one; without one it goes to the builder", () => {
    const builder = scene.selectionSystem.ownUnits().find((entity) => canUnpack(entity));
    lookAway();
    expect(key("Home")).toBe(true);
    expect(sees(place(builder))).toBe(true);

    const spot = clearSpot();
    const start = mapData.startingPositions[0];
    const second = findSpotNear(start);
    const one = scene.base.putUp("hq", "factionA", { tx: spot.x, ty: spot.y, width: 5, height: 5 });
    const two = scene.base.putUp("hq", "factionA", { tx: second.x, ty: second.y, width: 5, height: 5 });
    run(2);
    lookAway();
    key("Home");
    expect(sees(place(one))).toBe(true);
    key("Home");
    expect(sees(place(two))).toBe(true);
    key("Home");
    expect(sees(place(one))).toBe(true);
    // After looking elsewhere it starts at home again
    key("Home");
    lookAway();
    key("Home");
    expect(sees(place(one))).toBe(true);
    lookAway();
    expect(key("Backspace")).toBe(true);
    const first = [one, two].find((hq) => sees(place(hq)));
    key("Backspace");
    expect([one, two].find((hq) => sees(place(hq)))).not.toBe(first);
});

const canUnpack = (entity) => /builder|mcv|crawler/.test(type(entity));
function findSpotNear({ x, y }) {
    for (let r = 0; r < 20; r++) {
        for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r]]) {
            if (scene.tileMap.isBuildable(x + dx, y + dy, 5, 5)) return { x: x + dx, y: y + dy };
        }
    }
    return null;
}

test("Ctrl+A picks the units on the screen and then all, F8 the army, Tab one kind at a time, groups by digit", () => {
    const near = scene.spawnUnits("rifle", 3, "factionA");
    const tank = scene.spawnUnits("main-tank", 1, "factionA")[0];
    const centre = scene.shortcuts.view();
    camera.setPosition(camera.x < 1000 ? camera.x + 1500 : camera.x - 1500, camera.y);
    const [far] = scene.spawnUnits("rifle", 1, "factionA");
    camera.centerOn(centre.x, centre.y);
    camera.setPosition(camera.targetX, camera.targetY);
    run(1);
    expect(key("a", { ctrlKey: true })).toBe(true);
    expect(picked()).toEqual(expect.arrayContaining([...near, tank]));
    expect(picked()).not.toContain(far);
    key("a", { ctrlKey: true });
    expect(picked()).toHaveLength(scene.selectionSystem.ownUnits().length);
    expect(picked()).toContain(far);

    key("F8");
    expect(new Set(picked())).toEqual(new Set([...near, tank, far]));
    key("Tab");
    expect(new Set(picked().map(type)).size).toBe(1);
    const first = type(picked()[0]);
    key("Tab");
    expect(new Set(picked().map(type)).size).toBe(1);
    expect(type(picked()[0])).not.toBe(first);
    key("Tab");
    expect(picked()).toHaveLength(5);

    scene.selectionSystem.selectOnly([tank]);
    key("4", { ctrlKey: true });
    scene.selectionSystem.selectOnly(near);
    key("4", { shiftKey: true, code: "Digit4" });
    scene.selectionSystem.clearSelection();
    lookAway();
    key("4");
    expect(new Set(picked())).toEqual(new Set([tank, ...near]));
    expect(sees(place(tank))).toBe(false);
    key("4");
    expect(sees(place(tank))).toBe(true);
    // Setting a group anew lets the old members go
    scene.selectionSystem.selectOnly([far]);
    key("4", { ctrlKey: true });
    key("4");
    expect(picked()).toEqual([far]);
    key("Delete");
    run(1);
    expect(far.active).toBe(true);
});

test("saved places, the last alert and the next idle worker", () => {
    const here = { x: camera.x, y: camera.y };
    key("F2");
    expect(notice()).toContain("Nothing is saved here yet");
    key("F2", { shiftKey: true });
    lookAway();
    expect(key("F2")).toBe(true);
    expect(camera.x).toBeCloseTo(here.x);
    expect(camera.y).toBeCloseTo(here.y);

    key(" ");
    expect(notice()).toBe("Nothing has happened yet.");
    const [soldier] = scene.spawnUnits("rifle", 1, "factionA");
    scene.shortcuts.shotLanded({ attackerSide: "factionB", hits: [{ target: soldier }] });
    scene.shortcuts.shotLanded({ attackerSide: "factionA", hits: [{ target: soldier }] });
    scene.shortcuts.shotLanded({ attackerSide: "factionB", hits: [{ target: soldier }] });
    expect(scene.shortcuts.alerts).toHaveLength(1);
    lookAway();
    key(" ");
    expect(sees(place(soldier))).toBe(true);

    key(".");
    expect(picked()).toHaveLength(1);
    expect(picked()[0].getComponent(MovementComponent).isMoving).toBe(false);
    expect(sees(place(picked()[0]))).toBe(true);
});

test("attack-move, guard, stop and hold go to the picked units with guns", () => {
    key("s");
    expect(notice()).toBe("Pick the units to stop first.");
    const [tank] = scene.spawnUnits("main-tank", 1, "factionA");
    const orders = tank.getComponent(CommandComponent);
    scene.selectionSystem.selectOnly(scene.selectionSystem.ownUnits());
    key("a");
    listeners.mousedown.forEach((handler) => handler({ button: 0, clientX: 500, clientY: 300 }));
    listeners.mouseup.forEach((handler) => handler({ button: 0, clientX: 500, clientY: 300 }));
    run(3);
    expect(orders.currentCommand).toBe("attack");
    expect(orders.commandTarget.targetId).toBeUndefined();
    expect(tank.getComponent(MovementComponent).isMoving).toBe(true);
    const unarmed = scene.selectionSystem.ownUnits().find(canUnpack);
    expect(unarmed.getComponent(CommandComponent).currentCommand).not.toBe("attack");
    scene.selectionSystem.selectOnly([tank]);
    key("h");
    run(2);
    expect(orders).toMatchObject({ currentCommand: null, stance: "hold" });
    key("g");
    listeners.mousedown.forEach((handler) => handler({ button: 0, clientX: 500, clientY: 300 }));
    run(2);
    expect(orders).toMatchObject({ currentCommand: "guard", stance: "guard" });
});

test("the card of units with guns shows their stance, and its buttons and keys change it", () => {
    const [tank, other] = scene.spawnUnits("main-tank", 2, "factionA");
    const stanceOf = (entity) => entity.getComponent(CommandComponent).stance;
    const pressed = () => {
        scene.baseControls.refresh();
        return [...document.querySelectorAll("#unit-stances [aria-pressed=true]")].map((node) => node.dataset.stance);
    };
    const title = () => document.querySelector("#base-panel h2").textContent;
    scene.selectionSystem.selectOnly([tank]);
    expect(pressed()).toEqual(["guard"]);
    document.querySelector("#unit-stances [data-stance=aggressive]").click();
    run(2);
    expect([stanceOf(tank), stanceOf(other), pressed()]).toEqual(["aggressive", "guard", ["aggressive"]]);
    expect(picked()).toEqual([tank]);

    scene.selectionSystem.selectOnly([tank, other]);
    expect(pressed()).toEqual([]); // they differ
    expect(title()).toMatch(/ × 2$/);
    key("R", { code: "KeyR", shiftKey: true });
    run(2);
    expect([stanceOf(tank), stanceOf(other), pressed()]).toEqual(["return_fire", "return_fire", ["return_fire"]]);
    expect(notice()).toMatch(/^Return fire/);

    document.querySelector("#unit-stances [data-stance=hold]").click();
    run(2);
    expect(pressed()).toEqual(["hold"]);
    key("s");
    run(2);
    expect(pressed()).toEqual(["return_fire"]);

    // Work vehicles have no stance controls (their UI03 unit card still opens with their orders)
    scene.selectionSystem.selectOnly([scene.selectionSystem.ownUnits().find(canUnpack)]);
    expect(pressed()).toEqual([]);
    expect(document.querySelector("#unit-stances")).toBeNull();
    key("G", { code: "KeyG", shiftKey: true });
    expect(notice()).toBe("Pick units with guns first.");
});

test("? lists the player's own keys, and a key changed in the settings works at once", () => {
    const settings = loadSettings();
    rebindHotkey(settings, "home", "KeyN");
    saveSettings(settings);
    key("?", { code: "Slash", shiftKey: true });
    const row = (id) => document.querySelector(`#key-list [data-action=${id}] kbd`).textContent;
    expect(row("home")).toBe("N");
    expect(document.querySelector("#key-list [data-action=talks]")).toBeNull(); // not built yet
    const { x } = camera;
    lookAway();
    key("Home"); // the list is open
    expect(camera.x).not.toBeCloseTo(x);

    document.querySelector("#key-list-change").click();
    expect(document.querySelector("#key-list")).toBeNull();
    document.querySelector("[data-action=home] button").click();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", code: "ShiftLeft", shiftKey: true }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "w", code: "KeyW", ctrlKey: true, cancelable: true }));
    expect(document.querySelector(".settings-conflict-bar").textContent).toContain("The browser keeps Ctrl+W");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "V", code: "KeyV", shiftKey: true, cancelable: true }));
    expect(loadSettings().hotkeys.home).toBe("Shift+KeyV");
    scene.closeSettingsOverlay();
    key("Home");
    expect(camera.x).not.toBeCloseTo(x);
    key("V", { shiftKey: true });
    expect(camera.x).toBeCloseTo(x, -2);
});

test("P pauses, arrows scroll until they are let go, and the browser asks before the page closes", () => {
    key("p");
    expect(scene.match.paused).toBe(true);
    key("Pause");
    expect(scene.match.paused).toBe(false);
    expect(key("ArrowRight")).toBe(true);
    expect(camera.velocity.x).toBeGreaterThan(0);
    listeners.keyup.forEach((handler) => handler({ key: "ArrowRight" }));
    expect(camera.velocity.x).toBe(0);
    key("d");
    expect(camera.velocity.x).toBe(0);
    const leave = () => {
        const event = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
    };
    expect(leave()).toBe(true);
    scene.ending = true;
    expect(leave()).toBe(false);
});

describe("teams (U49)", () => {
    const teams = () => scene.match.teams?.list ?? [];
    const pick = (units) => {
        scene.selectionSystem.clearSelection();
        for (const unit of units) scene.selectionSystem.selectEntity(unit);
    };
    const ctrl = (code, more) => key(code.replace(/^Key|^Digit/, "").toLowerCase(), { code, ctrlKey: true, ...more });

    test("Ctrl+G makes one with the lowest free number, its number picks it, and Ctrl+Shift+G ends it", () => {
        const rifles = scene.spawnUnits("rifle", 4, "factionA");
        const truck = scene.spawnUnits("supply-truck", 1, "factionA")[0];
        pick([truck]);
        ctrl("Digit1");
        pick([rifles[0], truck]);
        expect(ctrl("KeyG")).toBe(true);
        expect(notice()).toMatch(/at least two units with guns/);
        pick([...rifles.slice(0, 3), truck]);
        ctrl("KeyG");
        run(2);
        expect(teams()).toMatchObject([{ number: 2, name: "1st Rifles" }]); // 1 is a group of the player's
        scene.selectionSystem.clearSelection();
        key("2", { code: "Digit2" });
        expect(picked().map(({ id }) => id).sort()).toEqual(rifles.slice(0, 3).map(({ id }) => id).sort());

        // Shift and the number: who is picked joins
        pick([rifles[3]]);
        key("@", { code: "Digit2", shiftKey: true });
        run(2);
        key("2", { code: "Digit2" });
        expect(picked()).toHaveLength(4);

        // Ctrl and the number: the player wants it for a group; the team stays
        pick([rifles[0]]);
        ctrl("Digit2");
        run(2);
        expect(teams()).toMatchObject([{ number: null }]);
        scene.selectionSystem.clearSelection();
        key("2", { code: "Digit2" });
        expect(picked()).toEqual([rifles[0]]);

        expect(ctrl("KeyG", { shiftKey: true })).toBe(true);
        run(2);
        expect(teams()).toEqual([]);
        ctrl("KeyG", { shiftKey: true });
        expect(notice()).toBe("Pick a team first.");
    });

    test("a double-click on a member picks its whole team, and on another unit all of its kind", () => {
        const rifles = scene.spawnUnits("rifle", 3, "factionA");
        const tank = scene.spawnUnits("main-tank", 1, "factionA")[0];
        pick([rifles[0], tank]);
        ctrl("KeyG");
        run(2);
        const { selectionSystem } = scene;
        expect(selectionSystem.selectTeamOf(rifles[0])).toHaveLength(2);
        expect(picked()).toContain(tank);
        expect(selectionSystem.selectTeamOf(rifles[1])).toBeNull();
    });

    test("join by a click on a member", () => {
        const rifles = scene.spawnUnits("rifle", 4, "factionA");
        pick(rifles.slice(0, 2));
        ctrl("KeyG");
        run(2);
        pick([rifles[2]]);
        scene.shortcuts.pickTeamToJoin();
        const hit = jest.spyOn(scene.selectionSystem, "getEntityAtPosition").mockReturnValue(rifles[3]);
        scene.selectionSystem.onPointPicked({ x: 0, y: 0 });
        expect(notice()).toBe("That unit has no team.");
        scene.shortcuts.pickTeamToJoin();
        hit.mockReturnValue(rifles[0]);
        scene.selectionSystem.onPointPicked({ x: 0, y: 0 });
        run(2);
        expect(rifles[2].getComponent(UnitComponent).teamId).toBe(teams()[0].id);
        hit.mockRestore();
    });
});

describe("convoy and scout (U50)", () => {
    const mouse = (kind, x, y, more = {}) => listeners[kind].forEach((handler) => handler({ button: 0, clientX: x, clientY: y, ...more }));
    const click = (x, y, more) => {
        mouse("mousedown", x, y, more);
        mouse("mouseup", x, y, more);
    };
    const shiftKey = true;
    const orderOf = (entity) => entity.getComponent(CommandComponent).currentCommand;

    test("Shift+L and clicks: a convoy along places; Shift and a right-click adds one more; Stop ends it", () => {
        key("L", { code: "KeyL", shiftKey });
        expect(notice()).toBe("Pick the vehicles for the convoy first.");
        const units = [...scene.spawnUnits("supply-truck", 2, "factionA"), ...scene.spawnUnits("main-tank", 2, "factionA")];
        scene.selectionSystem.selectOnly(units);
        key("L", { code: "KeyL", shiftKey });
        expect(scene.selectionSystem.pointPickMode).toBe("convoy");
        click(600, 200, { shiftKey });
        run(2);
        // Nothing is ordered before the last place (U84)
        expect(scene.match.convoys?.list ?? []).toHaveLength(0);
        click(600, 450);
        run(2);
        const [convoy] = scene.match.convoys.list;
        expect(scene.match.convoys.list).toHaveLength(1);
        expect(convoy.places).toHaveLength(3);
        expect(scene.selectionSystem.onPointPicked).toBeNull();
        const rightClick = { button: 2, shiftKey };
        mouse("mousedown", 200, 450, rightClick);
        mouse("mouseup", 200, 450, rightClick);
        run(2);
        expect(convoy.places).toHaveLength(4);
        expect(units.every((entity) => orderOf(entity) === "convoy")).toBe(true);
        scene.groupOrders.render(1, 1);
        scene.render?.(1);
        key("s");
        run(3);
        expect(units.every((entity) => orderOf(entity) === null)).toBe(true);
        expect(scene.match.convoys.list).toEqual([]);
    });

    describe("several places for one order (U84)", () => {
        const spots = [[500, 200], [800, 200], [800, 450], [500, 450]];
        const task = () => scene.matchTask.active;
        let tank;
        const ai = () => tank.getComponent(AIComponent);
        const flags = () => {
            scene.groupOrders.render(1, 1);
            return scene.shortcuts.placeTool.flags;
        };
        beforeEach(() => {
            [tank] = scene.spawnUnits("main-tank", 1, "factionA");
            scene.selectionSystem.selectOnly([tank]);
        });
        afterEach(() => {
            scene.matchTask.cancel();
            scene.world.removeEntity(tank);
        });

        test("a patrol with four places: Shift adds, the click without it is the last", () => {
            key("l");
            for (const [i, [x, y]] of spots.slice(0, 3).entries()) {
                click(x, y, { shiftKey });
                expect(task()).toMatchObject({ id: "patrol", placesCount: i + 1, showDone: true, showUndo: true });
            }
            run(2);
            expect(orderOf(tank)).toBeNull();
            scene.groupOrders.render(1, 1);
            click(...spots[3]);
            run(2);
            expect(task()).toBeNull();
            expect(ai()).toMatchObject({ behaviorType: "patrol", patrolIsOpen: true });
            expect(ai().patrolLegs).toHaveLength(4);
            expect(flags()).toHaveLength(4);
        });

        test("Done finishes, and the first place again closes the round", () => {
            key("l");
            for (const [x, y] of spots.slice(0, 2)) click(x, y, { shiftKey });
            scene.matchTask.done();
            run(2);
            expect(ai().patrolLegs).toHaveLength(2);
            key("l");
            for (const [x, y] of [...spots.slice(0, 3), spots[0]]) click(x, y, { shiftKey });
            expect(task()).toBeNull();
            run(2);
            expect(ai()).toMatchObject({ patrolIsOpen: false });
            expect(ai().patrolLegs).toHaveLength(3);
        });

        test("undo goes back place by place, then ends the task, and the old order stays", () => {
            key("l");
            click(...spots[0]);
            run(2);
            const legs = JSON.stringify(ai().patrolLegs);
            key("a", { code: "KeyA" });
            click(...spots[1], { shiftKey });
            click(...spots[2], { shiftKey });
            mouse("mousedown", 300, 300, { button: 2 });
            expect(task()).toMatchObject({ id: "attackMove", placesCount: 1 });
            key("Escape");
            expect(task()).toMatchObject({ id: "attackMove", placesCount: 0, showDone: false, showUndo: false });
            key("Escape");
            expect(task()).toBeNull();
            expect(scene.shortcuts.placeTool.laying).toBeNull();
            run(2);
            expect(orderOf(tank)).toBe("patrol");
            expect(JSON.stringify(ai().patrolLegs)).toBe(legs);
        });

        test("units that are gone when it is finished: no order, no error", () => {
            key("l");
            click(...spots[0], { shiftKey });
            scene.world.removeEntity(tank);
            click(...spots[1]);
            run(2);
            expect(task()).toBeNull();
        });

        test("a flag can be dragged, and a click on one is a click", () => {
            key("a", { code: "KeyA" });
            click(...spots[0], { shiftKey });
            click(...spots[1]);
            run(2);
            expect(flags().map(({ fromEnd }) => fromEnd)).toEqual([1, 0]);
            const before = flags()[1];
            click(spots[1][0], spots[1][1] - 14);
            expect(scene.shortcuts.placeTool.held).toBeNull();
            scene.selectionSystem.selectOnly([tank]);
            flags();
            mouse("mousedown", spots[1][0], spots[1][1] - 14);
            mouse("mousemove", spots[1][0] + 60, spots[1][1] + 46);
            scene.groupOrders.render(1, 1);
            mouse("mouseup", spots[1][0] + 60, spots[1][1] + 46);
            run(2);
            expect(flags()[1].x - before.x).toBeCloseTo(60);
            expect(flags()[1].y - before.y).toBeCloseTo(60);
            expect(scene.selectionSystem.selectedEntities.has(tank)).toBe(true);
        });

        test("Shift+Esc takes back the last order in line; behind a patrol the player is told", () => {
            const queue = () => tank.getComponent(CommandComponent).commandQueue;
            key("a", { code: "KeyA" });
            click(...spots[0], { shiftKey });
            click(...spots[1]);
            run(2);
            expect(queue()).toHaveLength(1);
            key("Escape", { shiftKey });
            run(2);
            expect(queue()).toHaveLength(0);
            expect(scene.selectionSystem.selectedEntities.has(tank)).toBe(true);
            key("l");
            click(...spots[0]);
            run(2);
            const right = { button: 2, shiftKey };
            mouse("mousedown", ...spots[2], right);
            mouse("mouseup", ...spots[2], right);
            run(2);
            expect(notice()).toBe("Patrol goes on until you stop it, so the new order starts now.");
            expect(orderOf(tank)).toBe("move");
        });
    });

    test("Shift+J and a drag: scouts for that area; a click scouts round it; trucks can't", () => {
        const [truck] = scene.spawnUnits("supply-truck", 1, "factionA");
        scene.selectionSystem.selectOnly([truck]);
        key("J", { code: "KeyJ", shiftKey });
        expect(notice()).toContain("Pick units that can scout first");
        const tanks = scene.spawnUnits("main-tank", 2, "factionA");
        run(20);
        scene.selectionSystem.selectOnly([truck, ...tanks]);
        key("J", { code: "KeyJ", shiftKey });
        // What is in sight now doesn't have to be scouted
        mouse("mousedown", 380, 290);
        mouse("mousemove", 460, 360);
        mouse("mouseup", 460, 360);
        run(1);
        expect(notice()).toBe("You can see all of that already.");
        lookAway();
        key("J", { code: "KeyJ", shiftKey });
        mouse("mousedown", 200, 100);
        mouse("mousemove", 600, 400);
        expect(scene.selectionSystem.isPickingArea).toBe(true);
        mouse("mouseup", 600, 400);
        run(2);
        expect(picked()).toEqual([truck, ...tanks]);
        const [party] = scene.match.scouting.list;
        expect(party.round).toBeNull();
        expect(tanks.map(orderOf)).toEqual(["scout", "scout"]);
        expect(orderOf(truck)).not.toBe("scout");
        scene.groupOrders.render(1, 1);
        key("J", { code: "KeyJ", shiftKey });
        click(400, 300);
        run(3);
        expect(scene.match.scouting.list).toHaveLength(1);
        expect(scene.match.scouting.list[0].round).toMatchObject({ r: 16 });
        // Right click while an area is dragged: changed their mind
        key("J", { code: "KeyJ", shiftKey });
        mouse("mousedown", 200, 100);
        mouse("mousedown", 250, 150, { button: 2 });
        mouse("mouseup", 300, 200);
        expect(scene.selectionSystem).toMatchObject({ isPickingArea: false, isBoxSelecting: false, onPointPicked: null });
    });

    test("a harvester leaves its work for the convoy and takes it up again afterwards", () => {
        const [harvester] = scene.spawnUnits("harvester", 1, "factionA");
        const [tank] = scene.spawnUnits("main-tank", 1, "factionA");
        const work = harvester.getComponent(HarvesterComponent);
        run(45);
        const before = work.state;
        const { x, y } = place(tank);
        scene.selectionSystem.selectOnly([harvester, tank]);
        scene.shortcuts.send("convoy", { entityIds: [harvester.id, tank.id], x: x + 4 * T, y });
        run(30);
        expect(orderOf(harvester)).toBe("convoy");
        for (let i = 0; i < 40 && scene.match.convoys.list.length > 0; i++) run(15);
        expect(scene.match.convoys.list).toEqual([]);
        expect(orderOf(harvester)).toBeNull();
        run(45);
        expect(before).not.toBe("idle");
        expect(work.state).not.toBe("idle");
        expect(harvester.getComponent(MovementComponent).isMoving || work.state === "harvesting").toBe(true);
    });
});
