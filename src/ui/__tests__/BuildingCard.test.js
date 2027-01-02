/** UI02: the card of the building that was clicked, and the strip that opens it from anywhere. */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../core/CommandSystem.js";
import { resolveWeapons } from "../../data/dataValidation.js";
import { normalizeDefinitions } from "../../data/gameData.js";
import { deliverAt } from "../../game/baseStocks.js";
import { createMatchState } from "../../game/matchState.js";
import { TileMap } from "../../map/TileMap.js";
import { BuildingProgressSystem } from "../../ecs/building/BuildingProgressSystem.js";
import { BUILD_MESSAGES, BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { PadWorkSystem } from "../../ecs/air/PadWorkSystem.js";
import { FuelComponent } from "../../ecs/supply/fuel.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { BaseStockSystem } from "../../ecs/economy/BaseStockSystem.js";
import { PowerSystem } from "../../ecs/economy/PowerSystem.js";
import { World } from "../../ecs/World.js";
import { hudLayout } from "../../theme/layout.js";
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

let game;
const radar = {};
beforeEach(() => {
    radar.on = true;
    const world = new World();
    const tileMap = new TileMap({ width: 120, height: 40, tileSize: T });
    const match = createMatchState({ startingResources: { food: 90, concrete: 90, steel: 90 } });
    const entityFactory = new EntityFactory(world, gameData);
    const power = new PowerSystem(world, { buildingDefs, tileSize: T, match, rules });
    const progress = new BuildingProgressSystem(world, { match, tileSize: T, buildingDefs });
    const base = new BaseBuildingSystem(world, { match, tileMap, entityFactory, buildingDefs, unitDefs, rules, power, progress });
    for (const system of [new PathfindingSystem(world, tileMap), progress, new BaseStockSystem(world, { match, tileSize: T, buildingDefs }), power, base]) world.addSystem(system);
    const commands = new CommandSystem({ defaultPlayerId: "factionA" });
    const enqueue = jest.spyOn(commands, "enqueue");
    const onNotice = jest.fn();
    const camera = { screenWidth: 800, screenHeight: 600, screenToWorld: (x, y) => ({ x, y }), centerOn: jest.fn() };
    const selection = {
        selectedEntities: new Set(), toolActive: false,
        clearSelection() { this.selectedEntities.clear(); },
        selectEntity(entity) { this.selectedEntities.add(entity); }
    };
    const controls = new BaseControls({
        application: { addToLayer: jest.fn(), view: null }, camera, world, tileMap, base, power, progress,
        transport: { lines: new Map(), flows: new Map() }, commandSystem: commands, selectionSystem: selection, faction: "factionA", onNotice, isRadarShown: () => radar.on
    });
    const run = (seconds) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            commands.processTick(world.tick + 1, { world, match, buildingDefs, onEvent: (event) => base.handleCommand(event) });
            world.update(1 / 15);
            controls.update();
        }
    };
    const put = (type, tx, ty) => {
        const { width, height } = buildingDefs.get(type);
        const entity = base.putUp(type, "factionA", { tx, ty, width, height });
        entity.getComponent(BuildingComponent).unitToBring = null;
        return entity;
    };
    const lose = (entity) => {
        entity.getComponent(HealthComponent).takeDamage(Infinity);
        entity.active = false;
        selection.selectedEntities.delete(entity);
        run(0.7);
    };
    const mouse = (tx, ty) => {
        controls.onMouseMove({ clientX: tx * T, clientY: ty * T });
        controls.onMouseDown({ button: 0, clientX: tx * T, clientY: ty * T });
    };
    const key = (letter, more = {}) => controls.onKeyDown({ key: letter, ...more });
    const open = () => [...selection.selectedEntities].map(({ id }) => id);
    game = { world, factory: entityFactory, base, controls, selection, camera, enqueue, onNotice, run, put, lose, mouse, key, open };
});
afterEach(() => game.controls.destroy());

const find = (selector) => document.querySelector(selector);
const title = () => (find("#base-panel").hidden ? null : find("#base-panel h2").textContent);
const strip = (kind) => find(`.card-strip__btn[data-kind=${kind}]`);
const BASE_KEYS = { hq: "q", barracks: "e", factory: "r" };

/** Two bases, each with two barracks and two factories. */
function twoBases() {
    const bases = [0, 60].map((x) => ({
        hq: game.put("hq", 2 + x, 10), power: game.put("power-adv", 8 + x, 10), refinery: game.put("refinery", 11 + x, 10),
        barracks: [game.put("barracks", 16 + x, 10), game.put("barracks", 16 + x, 13)],
        factory: [game.put("factory", 11 + x, 15), game.put("factory", 17 + x, 16)]
    }));
    game.run(0.7);
    return bases;
}

test("nothing stands open without a selection, and each building shows what it makes and no more", () => {
    const [{ hq, power, barracks, factory }] = twoBases();
    expect(title()).toBeNull();
    const shown = () => [...document.querySelectorAll("#build-list [data-unit], #build-list [data-building]")].map(({ dataset }) => dataset.unit ?? dataset.building);

    game.controls.select(barracks[0]);
    expect(title()).toBe("Barracks");
    expect(shown().map((id) => unitDefs.get(id).class)).toEqual(shown().map(() => "infantry"));
    game.controls.select(factory[0]);
    expect(shown()).toEqual(expect.arrayContaining(["patrol-car", "line-tank"]));
    expect(shown()).not.toContain("containment-rifleman");
    game.controls.select(power);
    expect(title()).toBe("Advanced power plant");
    expect(shown()).toEqual([]);

    game.controls.select(hq);
    expect(shown()).toContain("ore-works");
    expect(shown()).not.toContain("pillbox");
    expect(find("#pipeline-btn").closest("[hidden]")).toBeNull();
    [...document.querySelectorAll("#card-pages [role=tab]")][1].click();
    expect(shown()).toEqual(expect.arrayContaining(["pillbox", "blast-wall"]));
    expect(shown()).not.toContain("refinery");
    expect(find("#pipeline-btn").closest("[hidden]")).not.toBeNull();

    find("#card-close").click();
    expect(title()).toBeNull();
});

test("a key opens the building used last, the same key the next one, and an order goes to the one on the card", () => {
    const bases = twoBases();
    const all = bases.flatMap(({ barracks }) => barracks);
    const lines = () => all.map(({ id }) => game.base.unitLineOf("factionA", "build-infantry", id).length);
    // The middle of the screen is in the first base
    game.key("e");
    expect(game.open()).toEqual([all[0].id]);
    game.key("e");
    game.key("e");
    expect(game.open()).toEqual([all[2].id]);
    find("[data-unit=containment-rifleman]").click();
    game.run(0.2);
    expect(lines()).toEqual([0, 0, 1, 0]);

    game.key("r");
    expect(title()).toBe("Vehicle factory");
    game.key("e");
    expect(game.open()).toEqual([all[2].id]);
    expect(game.key("e", { ctrlKey: true })).toBe(false);
    expect(game.key("e", { repeat: true })).toBe(true);
    expect(game.open()).toEqual([all[2].id]);
    expect(game.camera.centerOn).not.toHaveBeenCalled();
    game.key("w");
    expect(find("#card-pages [aria-selected=true]").textContent).toBe("Defences");
    // Opening cards is no order, so replays and saves know nothing of it
    expect(game.enqueue.mock.calls.map(([type]) => type)).toEqual([COMMAND_TYPES.BUILD]);
    for (const [type, letter] of Object.entries(BASE_KEYS)) {
        game.key(letter);
        expect(title()).toBe(buildingDefs.get(type).name);
    }
});

test("the strip counts what works, warns of what stands still, and says which building is missing", () => {
    game.key("q");
    expect(game.onNotice).toHaveBeenLastCalledWith("No builder and no headquarters left");
    game.put("hq", 2, 10);
    const plant = game.put("power-adv", 8, 10);
    const barracks = game.put("barracks", 11, 10);
    game.run(0.7);
    expect(strip("vehicles").getAttribute("aria-disabled")).toBe("true");
    strip("vehicles").click();
    expect(game.onNotice).toHaveBeenLastCalledWith("Needs tank works");
    expect(title()).toBeNull();

    strip("infantry").click();
    expect(game.open()).toEqual([barracks.id]);
    find("[data-unit=containment-rifleman]").click();
    game.run(0.7);
    expect(strip("infantry").textContent).toBe("1");
    expect(strip("infantry").title).toContain("1 working");
    game.lose(plant);
    expect(strip("infantry").textContent).toBe("!");
    expect(strip("infantry").title).toContain("no power");
    expect(find("#card-status").textContent).toContain("Paused: no power");
});

test("a lost building closes its card, and the pin keeps the last one open", () => {
    const [{ hq, barracks }] = twoBases();
    game.controls.select(barracks[0]);
    game.lose(barracks[0]);
    expect(title()).toBeNull();

    game.controls.select(barracks[1]);
    game.key("b");
    game.selection.clearSelection();
    game.run(0.7);
    expect(title()).toBe("Barracks");
    find("[data-unit=containment-rifleman]").click();
    game.run(0.2);
    expect(game.base.unitLineOf("factionA", "build-infantry", barracks[1].id)).toHaveLength(1);
    game.lose(barracks[1]);
    expect(title()).toBeNull();
    game.key("b"); // off
    game.key("b"); // on, with nothing used that still stands
    expect(title()).toBe("Headquarters");
    expect(game.controls.card().entity).toBe(hq);
    find("#card-close").click();
    expect(title()).toBeNull();
});

test("a finished building makes the Base icon blink, a click starts placing, and only its own base takes it", () => {
    const [, second] = twoBases();
    for (const type of ["concrete", "steel"]) deliverAt(game.base.match, "factionA", 64 * T, 12 * T, type, 20);
    game.controls.select(second.hq);
    find("[data-building=coal-power-station]").click();
    game.run(6);
    game.selection.clearSelection();
    game.run(0.7);
    expect(strip("base").classList.contains("is-ready")).toBe(true);
    strip("base").click();
    expect(game.open()).toEqual([second.hq.id]);
    expect(game.controls.tool).toBe("place");

    game.mouse(5, 18); // beside the first headquarters
    expect(game.controls.tool).toBe("place");
    expect(game.onNotice).toHaveBeenLastCalledWith(BUILD_MESSAGES["other-base"]);
    game.mouse(65, 18);
    expect(game.controls.tool).toBeNull();
    game.run(0.2);
    expect(game.base.yardOf("factionA").ready).toEqual([]);
    expect(strip("base").classList.contains("is-ready")).toBe(false);
});

test("several of a kind take one order, and different kinds are picked by picture", () => {
    const [{ hq, barracks }] = twoBases();
    game.controls.select(...barracks);
    expect([...document.querySelectorAll(".base-producer.is-marked")]).toHaveLength(2);
    find(`[data-producer="${barracks[1].id}"]`).click();
    expect(game.open()).toHaveLength(2);
    find("[data-unit=containment-rifleman]").click();
    game.run(0.2);
    expect(barracks.map(({ id }) => game.base.unitLineOf("factionA", "build-infantry", id).length)).toEqual([0, 1]);

    game.controls.select(hq, ...barracks);
    expect(title()).toBe("3 buildings");
    expect(document.querySelectorAll("[data-unit], [data-building]")).toHaveLength(0);
    find("[data-pick=barracks]").click();
    expect(game.open()).toEqual(barracks.map(({ id }) => id));
});

test("with nothing selected the strip, the map and the bar cover at most 12% of a small window", () => {
    const { topBar, minimap, width, height } = hudLayout(1280, 720, 1);
    const stripArea = 200 * 28;
    expect((topBar.width * topBar.height + minimap.width * minimap.height + stripArea) / (width * height)).toBeLessThanOrEqual(0.12);
    game.controls.refresh();
    const top = () => parseFloat(find("#card-dock").style.getPropertyValue("--dock-top"));
    const underMap = top();
    radar.on = false;
    game.controls.refresh();
    expect(top()).toBeLessThan(underMap); // no radar, no map to stay clear of

    game.controls.lock();
    expect(find("#card-dock").hidden).toBe(true);
    expect(game.key("q")).toBe(false);
});

test("after the key of a card, digits pick a tile for three seconds, and V and C press its buttons (UI12)", () => {
    jest.useFakeTimers();
    try {
        const { key, enqueue, onNotice } = game;
        expect(key("v")).toBe(true);
        expect(onNotice).toHaveBeenLastCalledWith("Click the building to sell first.");
        const { barracks } = twoBases()[0];
        game.run(1);
        const list = find("#build-list");
        expect(key("1")).toBe(false); // a group of units
        key("e");
        expect(list.classList.contains("shows-keys")).toBe(true);
        expect(list.querySelector(".ui-cameo__key").textContent).toBe("1");
        enqueue.mockClear();
        expect(key("1")).toBe(true);
        expect(enqueue).toHaveBeenCalledTimes(1);
        expect(list.classList.contains("shows-keys")).toBe(false);
        key("e");
        jest.advanceTimersByTime(3100);
        expect(key("1")).toBe(false);
        expect(barracks.map(({ id }) => id)).toContain(game.open()[0]);
        key("v");
        expect(find("#sell-btn").textContent).toBe("Click again to sell");
    } finally {
        jest.useRealTimers();
    }
});

test("the strip says what comes first: unpack the builder, then the building each kind needs (UI94)", () => {
    const note = () => find(".card-strip__note");
    const start = () => find("#strip-start-btn");
    game.run(0.7);
    // No builder and no headquarters: nothing to press, only the reason
    expect(start().hidden).toBe(true);
    expect(note().textContent).toBe("No builder and no headquarters left");

    const builder = game.factory.createUnit("builder", 5 * T, 5 * T, "factionA");
    game.run(0.7);
    expect(start().hidden).toBe(false);
    expect(note().hidden).toBe(true);
    expect(start().textContent).toBe("Unpack your builder to start");
    start().click();
    expect(game.open()).toEqual([builder.id]);

    builder.active = false;
    game.selection.selectedEntities.clear();
    game.put("hq", 2, 10);
    game.run(0.7);
    expect(start().hidden).toBe(true);
    expect(note().hidden).toBe(true);
    for (const kind of ["infantry", "vehicles"]) {
        expect(strip(kind).getAttribute("aria-disabled")).toBe("true");
        expect(strip(kind).textContent).toMatch(/^Needs /);
        expect(strip(kind).querySelector(".card-strip__lock svg")).not.toBeNull();
    }
    game.put("power-adv", 8, 10);
    game.put("barracks", 11, 10);
    game.run(0.7);
    expect(strip("infantry").getAttribute("aria-disabled")).toBe("false");
    expect(strip("infantry").textContent).toBe("");
});

test("power through the air shows only when the player asks for it (B49)", () => {
    const [a, b] = [game.put("substation", 20, 10), game.put("substation", 40, 10)];
    game.run(0.2);
    const real = game.controls.power.powerOf.bind(game.controls.power);
    jest.spyOn(game.controls.power, "powerOf").mockImplementation((side) => ({ ...real(side), airLinks: [[a.id, b.id]] }));
    expect(game.controls.shownAirLinks()).toEqual([]);
    game.controls.toggleRange();
    expect(game.controls.shownAirLinks()).toHaveLength(1);
    game.controls.toggleRange();
    expect(game.controls.shownAirLinks()).toEqual([]);
    game.controls.select(b);
    expect(game.controls.shownAirLinks()).toHaveLength(1);
    game.controls.select(game.put("hq", 2, 10));
    expect(game.controls.shownAirLinks()).toEqual([]);
    game.controls.tool = "line";
    expect(game.controls.shownAirLinks()).toHaveLength(1);
    game.controls.tool = null;
});

test("the card of a hangar lists the planes in it, and a button selects them", () => {
    game.put("airfield", 20, 23);
    const hangar = game.put("airfield-hangar", 20, 20);
    game.run(0.7);
    game.controls.select(hangar);
    expect(find("#base-panel").textContent).toContain("Room for 2 aircraft.");
    expect(find("#select-aircraft-btn")).toBeNull();
    const jets = [100, 40].map((health, index) => {
        const jet = game.base.entityFactory.createUnit("jet-fighter", 22 * T, 21 * T, "factionA");
        jet.getComponent(UnitComponent).airPlace = { partId: hangar.id, index };
        jet.getComponent(FuelComponent).flight.isDown = true;
        jet.getComponent(HealthComponent).currentHealth = (jet.getComponent(HealthComponent).maxHealth * health) / 100;
        return jet;
    });
    game.controls.refresh();
    expect(find("#base-panel").textContent).toContain("2 of 2 places under the roof taken.");
    expect(find("#base-panel").textContent).toContain("40% health");
    find("#select-aircraft-btn").click();
    expect(game.open()).toEqual(jets.map(({ id }) => id));
});

test("the card of a helipad says where helicopters come in, and what the building beside it does (B22)", () => {
    const text = () => find("#base-panel").textContent;
    game.put("repair", 20, 20);
    const pad = game.put("helipad", 25, 20);
    game.run(0.7);
    game.controls.select(pad);
    expect(text()).toContain("Helicopters come in from the south. Fills them slowly, without a fuel store. The repair building mends them here. Room for 1 aircraft.");
    for (const [x, y] of [[30, 32], [32, 30], [28, 30], [30, 28]]) game.put("radar", x, y);
    const shut = game.put("helipad", 30, 30);
    game.run(0.7);
    game.controls.select(shut);
    expect(text()).toContain("Tall buildings on all sides: helicopters can't come in any more.");
});

test("the card of a helipad says what its helicopters do by themselves, and changes it (U38)", () => {
    game.put("hq", 10, 10);
    const pad = game.put("helipad", 15, 10);
    new PadWorkSystem(game.world, { match: game.match, buildingDefs, unitDefs });
    game.run(0.7);
    game.controls.select(pad);
    const words = () => find("#pad-work-status").textContent;
    const pressed = () => [...document.querySelectorAll("#pad-work [aria-pressed=true]")].map(({ dataset }) => dataset.padWork);
    expect(words()).toContain("Brings other bases the crates that they lack");
    expect(pressed()).toEqual(["auto"]);
    find("#pad-work [data-pad-work=wounded]").click();
    game.run(0.7);
    expect([words(), pressed()]).toEqual(["Fetches badly wounded soldiers out of the fight. Without a hospital, medics treat them beside the pad.", ["wounded"]]);
    find("#pad-work [data-pad-work=none]").click();
    game.run(0.7);
    expect([words(), pad.getComponent(BuildingComponent).padWork]).toEqual(["Its helicopters wait for your orders.", { work: "none", toId: null }]);
});

describe("the card of what is not the player's (UI42)", () => {
    let seen;
    beforeEach(() => {
        seen = true;
        const inReach = (entity, x, y) => {
            const at = entity.getComponent(TransformComponent);
            return entity.hasComponent(UnitComponent) && Math.hypot(at.x - x, at.y - y) < T / 2;
        };
        const isShown = (entity) => seen || entity.getComponent(UnitComponent)?.faction === "factionA";
        game.controls.foundThings = {
            entityAt: (x, y) => [...game.world.entities].find((entity) => inReach(entity, x, y) && isShown(entity)) ?? null,
            isShown, isTileSeen: () => seen, isExplored: () => true, nameOfSide: () => "the Front"
        };
        game.controls.getDieselSeeps = () => [{ id: "seep-1", x: 50, y: 20 }];
    });
    const unit = (type, tx, ty, side) => game.base.entityFactory.createUnit(type, tx * T, ty * T, side);

    test("a click opens it, and it closes when the thing goes out of sight or with Escape", () => {
        const tank = unit("light-tank", 40, 10, "factionB");
        game.mouse(40, 10);
        expect(title()).toBe(unitDefs.get("light-tank").name);
        expect(find("#thing-box").textContent).toBe("The Front, an enemy.");
        expect([find("#base-panel").classList.contains("is-found"), find(".base-card__health").hidden, find("#build-list").hidden]).toEqual([true, false, true]);
        seen = false;
        game.run(0.7);
        expect(title()).toBeNull();
        seen = true;
        game.mouse(40, 10);
        game.key("Escape");
        expect(title()).toBeNull();
        expect(tank.active).toBe(true);
    });

    test("the button sends the nearest free vehicle, and choosing something of one's own takes the card's place", () => {
        const barracks = game.put("barracks", 16, 10);
        const [near] = [unit("oil-rig", 45, 30, "factionA"), unit("oil-rig", 5, 30, "factionA")];
        game.mouse(50.5, 20.5);
        expect(title()).toBe("Oil seep");
        find("#thing-send-btn").click();
        expect(game.enqueue.mock.calls.map(([type, payload]) => [type, payload.entityIds])).toEqual([[COMMAND_TYPES.MOVE, [near.id]], [COMMAND_TYPES.DEPLOY, [near.id]]]);
        expect(game.onNotice).toHaveBeenLastCalledWith(`${unitDefs.get("oil-rig").name} is on its way.`);
        game.run(0.2);
        const mine = near.getComponent(MobileMineComponent);
        expect(mine.unpacked).toBe(false);
        game.selection.selectEntity(barracks);
        game.run(0.1);
        expect(title()).toBe(buildingDefs.get("barracks").name);
        expect(find("#base-panel").classList.contains("is-found")).toBe(false);
    });
});
