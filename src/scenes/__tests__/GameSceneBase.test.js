/** Gate test for EC21: a player builds a power plant in the real match with the mouse, and the base gets power. */

import fs from "fs";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { Camera } from "../../core/Camera.js";
import { BuildingComponent, HealthComponent, SpriteComponent } from "../../ecs/index.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { addFactionResource } from "../../game/matchState.js";
import { GameScene } from "../GameScene.js";

const T = 48;

test("build a power plant with the mouse: the dark barracks lights up and the bars show it", async () => {
    const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
    global.ImageData ??= pixels.constructor;
    const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    const gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const mapData = await createCompetitiveGenerator(2, { seed: 5 }).generateMap({ seed: 5 });
    const listeners = {};
    const canvas = document.createElement("canvas");
    const stage = new PIXI.Container();
    const camera = new Camera(stage, 800, 600);
    const audio = {
        now: () => performance.now(), play: jest.fn(), alarm: jest.fn(), setMood: jest.fn(), leaveMatch: jest.fn(),
        enterMatch(match) { this.view = match.view; }
    };
    const scene = new GameScene({}, {
        audio,
        application: { stage, view: canvas, renderer: { render: jest.fn() }, layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn() },
        camera,
        inputHandler: {
            on: (event, handler) => (listeners[event] ??= []).push(handler),
            off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 })
        },
        gameData,
        textureAtlasManager: null
    });
    scene.enter({ mapData, seed: 5, players: [{ faction: "factionA" }, { faction: "factionB" }], playerFaction: "factionA" });
    const emit = (event, data = {}) => listeners[event].forEach((handler) => handler({ button: 0, ...data }));
    const run = (steps) => { for (let i = 0; i < steps; i++) scene.update(1 / 15); };
    const find = (selector) => document.querySelector(selector);
    const at = (tx, ty) => ({ clientX: (tx * T - camera.x) * camera.scale, clientY: (ty * T - camera.y) * camera.scale });

    // Clear, level ground for the base, near the start
    const start = mapData.startingPositions[0];
    let base = null;
    for (let y = start.y - 14; y < start.y + 14 && !base; y++) {
        for (let x = start.x - 14; x < start.x + 14 && !base; x++) {
            if (scene.tileMap.isBuildable(x, y, 12, 5)) base = { x, y };
        }
    }
    expect(base).not.toBeNull();
    const put = (type, x, y, width, height) => scene.base.putUp(type, "factionA", { tx: base.x + x, ty: base.y + y, width, height });
    put("hq", 0, 0, 5, 5);
    const barracks = put("barracks", 6, 0, 2, 2);
    addFactionResource(scene.match, "factionA", "steel", 50);
    camera.centerOn((base.x + 6) * T, (base.y + 2) * T);
    camera.setPosition(camera.targetX, camera.targetY);
    run(15);
    expect(barracks.getComponent(BuildingComponent).powered).toBe(false);
    expect(barracks.getComponent(SpriteComponent).sprite.tint).not.toBe(0xffffff);
    const localPower = find("#power-bar [data-power-scope='local']");
    expect(localPower.dataset.state).toBe("none");
    expect(localPower.getAttribute("aria-label")).toContain("This base power: none");
    expect(localPower.querySelector(".resource-bar__power-val").textContent).toBe("none");

    // Nothing stands open until a building is clicked, and then only what that one makes
    expect(find("#base-panel").hidden).toBe(true);
    emit("mousedown", at(base.x + 7, base.y + 1));
    emit("mouseup", at(base.x + 7, base.y + 1));
    expect(find("#base-panel h2").textContent).toBe("Barracks");
    expect(find("#card-status").textContent).toBe("No power");
    expect(find("[data-unit=containment-rifleman]")).not.toBeNull();
    expect(find("[data-building=coal-power-station]")).toBeNull();
    emit("mousedown", at(base.x + 2.5, base.y + 2.5));
    emit("mouseup", at(base.x + 2.5, base.y + 2.5));
    expect(find("#base-panel h2").textContent).toBe("Headquarters");
    expect(find("[data-unit]")).toBeNull();

    find("[data-building=coal-power-station]").click();
    run(90);
    find("[data-building=coal-power-station]").click();
    emit("mousemove", at(base.x + 10, base.y + 1));
    expect(scene.baseControls.rangeShown).toBe(true);
    emit("mousedown", at(base.x + 10, base.y + 1));
    emit("mouseup", at(base.x + 10, base.y + 1));
    run(15);
    expect(barracks.getComponent(BuildingComponent).powered).toBe(false); // the plant is still going up
    run(25);
    expect(barracks.getComponent(BuildingComponent).powered).toBe(true);
    expect(barracks.getComponent(SpriteComponent).sprite.tint).toBe(0xffffff);
    expect(localPower.dataset.state).toBe("ok");
    expect(localPower.getAttribute("aria-label")).toContain("This base power: 20/100");
    expect(localPower.querySelector(".resource-bar__power-val").textContent).toBe("20/100");
    expect(scene.baseControls.rangeShown).toBe(false);
    emit("keydown", { key: "o" });
    expect(scene.baseControls.rangeShown).toBe(true);

    // Repair the barracks with the button, for part of its price
    const health = barracks.getComponent(HealthComponent);
    const concrete = scene.match.resources.factionA.concrete;
    health.takeDamage(health.maxHealth * 0.9);
    scene.selectionSystem.clearSelection();
    scene.selectionSystem.selectedEntities.add(barracks);
    run(10);
    find("#repair-btn").click();
    run(10);
    expect(find("#repair-btn").textContent).toBe("Stop repairing");
    expect(health.getHealthPercentage()).toBeGreaterThan(0.1);
    run(30 * 15);
    expect(health.getHealthPercentage()).toBe(1);
    expect(find("#repair-btn")).toBeNull();
    expect(scene.match.resources.factionA.concrete).toBeLessThan(concrete);
    scene.selectionSystem.selectedEntities.clear();
    run(10);

    // Sell the barracks: it takes two clicks, and half of the materials come back once it is down
    expect(find("#building-box").hidden).toBe(true);
    scene.selectionSystem.selectedEntities.add(barracks);
    run(10);
    const before = { ...scene.match.resources.factionA };
    const sell = () => find("#sell-btn");
    expect(sell().textContent).toBe("Sell");
    sell().click();
    run(5);
    expect(barracks.getComponent(BuildingComponent).selling).toBe(false);
    sell().click();
    run(3);
    expect(barracks.getComponent(BuildingComponent)).toMatchObject({ selling: true, constructing: true });
    expect(barracks.active).toBe(true);
    run(25);
    expect(barracks.active).toBe(false);

    // All of it was heard, and a shot is too
    expect(audio.setMood).toHaveBeenCalledWith("calm", { next: ["skirmish"] });
    const shooter = scene.entityFactory.createUnit("main-tank", (base.x + 6) * T, (base.y + 8) * T, "factionA");
    scene.projectileSystem.fire(shooter, barracks, { weapon: gameData.weapons.get("main-cannon"), damage: 1 });
    const heard = audio.play.mock.calls.map(([id]) => id);
    for (const id of ["ui-queued", "ui-ready", "building-placed", "ui-select", "building-sold", "weapon-main-cannon"]) expect(heard).toContain(id);
    const { costs } = scene.base.itemOf("barracks");
    expect(scene.match.resources.factionA.concrete).toBe(before.concrete + Math.floor(costs.concrete / 2));
    expect(find("#building-box").hidden).toBe(true);

    // The stock of the base in view, and of all bases
    const steel = () => [find("[data-local-value=steel]").textContent, find("[data-resource-value=steel]").textContent];
    const total = String(Math.floor(scene.match.resources.factionA.steel));
    expect(steel()).toEqual([total, total]);

    // A pipeline to a second base: click it to change what it does
    const far = scene.entityFactory.createBuilding("hq", (base.x - 50) * T, (base.y + 2) * T, "factionA");
    put("refinery", 6, -6, 4, 4);
    run(10);
    const from = scene.base.yardsOf("factionA")[0].id;
    scene.base.buildLine("factionA", { kind: "pipeline", fromId: from, toId: far.id });
    run(30);
    const [pipe] = scene.transport.lines.get(scene.playerId);
    expect(pipe.stands).toBe(true);
    const middle = pipe.points[1];
    const click = { ...at(middle.x / T, middle.y / T) };
    emit("mousedown", click);
    emit("mouseup", click);
    find("[data-mode=off]").click();
    run(15);
    expect(find("[data-mode=off]").getAttribute("aria-pressed")).toBe("true");
    expect(Object.values(scene.match.lineOrders.factionA)).toEqual([{ mode: "off", stopped: [] }]);
    emit("keydown", { key: "Escape" });
    expect(find("#line-modes").closest("[hidden]")).not.toBeNull();
    camera.centerOn((base.x - 50) * T, (base.y + 2) * T);
    camera.setPosition(camera.targetX, camera.targetY);
    run(15);
    expect(steel()[0]).toBe("0");

    scene.exit();
    expect(find("#base-panel")).toBeNull();
    expect(audio.leaveMatch).toHaveBeenCalled();
}, 30000);
