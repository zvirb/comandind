/**
 * Gate tests for EC51 and EC60: an oil rig pumps diesel from a seep, and an oil
 * tanker or a pipeline brings it home, in the real match, on a generated map, with the real data files.
 */

import fs from "fs";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { Camera } from "../../core/Camera.js";
import {
    BuildingComponent, HealthComponent, MetalTruckComponent, MobileMineComponent, SpriteComponent, TransformComponent, UnitComponent
} from "../../ecs/index.js";
import { BaseEconomist } from "../../ai/economy/BaseEconomist.js";
import { OilFireComponent } from "../../ecs/combat/OilFireSystem.js";
import { LinePostComponent } from "../../ecs/economy/NetworkLines.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { getFactionResources } from "../../game/matchState.js";
import { getOilSeepYieldPerMinute } from "../../map/mapFeatures.js";
import { seepsForSelection } from "../../ui/SeepOverlay.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const PLAYERS = [{ faction: "factionA" }, { faction: "factionB" }];

let gameData;
let mapData;
let scene;

beforeAll(async () => {
    const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
    global.ImageData ??= pixels.constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    mapData = await createCompetitiveGenerator(2, { seed: 5 }).generateMap({ seed: 5 });
}, 30000);

beforeEach(() => {
    scene = newScene();
    scene.enter({ mapData, seed: 5, players: PLAYERS, playerFaction: "factionA" });
});

afterEach(() => {
    if (scene?.world) scene.exit();
});

function newScene() {
    const stage = new PIXI.Container();
    return new GameScene({}, {
        application: {
            stage, view: document.createElement("canvas"), renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
}

const run = (seconds) => {
    for (let i = 0; i < seconds * 15; i++) scene.update(1 / 15);
};
const centre = ({ x, y }) => ({ x: (x + 0.5) * 48, y: (y + 0.5) * 48 });
const diesel = (faction = "factionA") => getFactionResources(scene.match, faction).diesel;
const notice = () => document.getElementById("match-notice")?.textContent;
const make = (id, at, faction = "factionA") => scene.entityFactory.createPlayerUnit(id, at.x, at.y, faction);
const mineOf = (entity) => entity.getComponent(MobileMineComponent);
const fires = () => scene.world.getEntitiesWith(OilFireComponent);
const unit = (type) => [...scene.world.entities]
    .find((e) => e.getComponent(UnitComponent)?.unitType === type && e.getComponent(UnitComponent).faction === "factionA");

/** The seep nearest the player's start. */
function seep() {
    const { x, y } = (unit("builder") ?? scene.world.getEntitiesWith(BuildingComponent)[0]).getComponent(TransformComponent);
    const away = (s) => Math.hypot(centre(s.seepTile ?? s).x - x, centre(s.seepTile ?? s).y - y);
    return [...scene.terrainRenderer.grid.dieselSeeps].sort((a, b) => away(a) - away(b))[0];
}
const onSeep = () => centre(seep().seepTile ?? seep());

function order(entity) {
    scene.selectionSystem.clearSelection();
    scene.selectionSystem.selectEntity(entity);
    scene.orderUnpack();
    run(0.2);
}

function pumpingRig() {
    const rig = make("oil-rig", onSeep());
    order(rig);
    expect(mineOf(rig).unpacked).toBe(true);
    return rig;
}

function destroy(entity) {
    entity.getComponent(HealthComponent).takeDamage(1e6);
    entity.active = false;
    run(0.2);
}

test("a rig unpacks only on a seep, a mine never does, and both hear why", () => {
    const rig = make("oil-rig", unit("builder").getComponent(TransformComponent));
    order(rig);
    expect(mineOf(rig).unpacked).toBe(false);
    expect(notice()).toMatch(/seep/);

    const { seamTiles } = scene.terrainRenderer.grid.stripMines[0];
    Object.assign(rig.getComponent(TransformComponent), centre(seamTiles[0]));
    order(rig);
    expect(mineOf(rig).unpacked).toBe(false);

    const mine = make("mobile-mine", onSeep());
    order(mine);
    expect(mineOf(mine).unpacked).toBe(false);
    expect(notice()).toMatch(/oil rig fits here/);
});

test("the rig pumps at the seep's rate until its store is full, without power, and never packs up", () => {
    const rig = pumpingRig();
    const mine = mineOf(rig);
    const { x, y } = rig.getComponent(TransformComponent);
    const before = mine.storedAmount;
    run(30);
    expect(mine.storedAmount - before).toBeCloseTo(getOilSeepYieldPerMinute(seep(), gameData.rules.mining) / 2, -1);
    mine.storedAmount = mine.storeCapacity - 1;
    run(5);
    expect(mine.storedAmount).toBe(mine.storeCapacity);
    expect(mine.state).toBe("full");
    order(rig);
    expect(notice()).toMatch(/stays here/);
    scene.selectionSystem.issueCommandToSelected("move", { x: x + 500, y });
    run(3);
    expect(mine.unpacked).toBe(true);
    expect(rig.getComponent(TransformComponent).x).toBe(x);
});

test("a tanker brings the diesel home by itself, a metal truck leaves it, and a rig brings neither", () => {
    const { x, y } = unit("builder").getComponent(TransformComponent);
    order(unit("builder"));
    const haulers = () => scene.world.getEntitiesWith(MetalTruckComponent).length;
    const before = haulers();
    pumpingRig();
    expect(haulers()).toBe(before);
    run(60);
    expect(diesel()).toBe(0);
    make("oil-tanker", { x, y: y + 6 * 48 });
    run(120);
    expect(diesel()).toBeGreaterThan(20);
    expect(unit("mine-truck").getComponent(MetalTruckComponent).carriedResourceType).not.toBe("diesel");
});

test("only one rig fits on a seep, also between rivals", () => {
    const first = pumpingRig();
    const rival = make("oil-rig", onSeep(), "factionB");
    Object.assign(rival.getComponent(TransformComponent), onSeep());
    const unpack = () => {
        scene.selectionSystem.clearSelection();
        rival.getComponent(UnitComponent).faction = "factionA"; // the test orders for both sides
        rival.getComponent(UnitComponent).playerId = "factionA";
        order(rival);
    };
    unpack();
    expect(mineOf(rival).unpacked).toBe(false);
    destroy(first);
    unpack();
    expect(mineOf(rival).unpacked).toBe(true);
});

test("a destroyed rig burns for some seconds, hurts what stands close, and leaves the seep usable", () => {
    const rig = pumpingRig();
    const { x, y } = onSeep();
    const near = make("mine-truck", { x: x + 70, y });
    const far = make("mine-truck", { x: x + 15 * 48, y });
    for (const entity of [near, far]) entity.getComponent(MetalTruckComponent).state = "parked";
    destroy(rig);
    expect(fires()).toHaveLength(1);
    run(2);
    const health = (entity) => entity.getComponent(HealthComponent);
    expect(health(near).currentHealth).toBeLessThan(health(near).maxHealth);
    expect(health(far).currentHealth).toBe(health(far).maxHealth);
    run(gameData.rules.mining.rigFire.seconds);
    expect(fires()).toHaveLength(0);
    pumpingRig();
});

test("a rig that is still driving leaves no fire", () => {
    destroy(make("oil-rig", onSeep()));
    expect(fires()).toHaveLength(0);
});

test("free seeps light up while a rig that can still drive is selected", () => {
    const seeps = scene.terrainRenderer.grid.dieselSeeps;
    const lit = (...selected) => seepsForSelection({ selected, seeps, entities: scene.world.entities });
    expect(lit(unit("mobile-mine"))).toEqual([]);
    const rig = pumpingRig();
    expect(lit(rig)).toEqual([]);
    const next = make("oil-rig", { x: 500, y: 500 });
    expect(lit(next)).toHaveLength(seeps.length - 1);
    expect(seepsForSelection({ selected: [next], seeps, entities: scene.world.entities, isSeen: () => false })).toHaveLength(seeps.length);
});

test("a saved match goes on exactly the same with a rig that pumps, a tanker on its way and a fire", () => {
    order(unit("builder"));
    const rig = pumpingRig();
    make("oil-tanker", { x: onSeep().x + 200, y: onSeep().y });
    run(20);
    const seeps = [...scene.terrainRenderer.grid.dieselSeeps].filter((s) => s.id !== seep().id);
    const second = make("oil-rig", centre(seeps[0].seepTile ?? seeps[0]));
    order(second);
    destroy(second);
    const savedMatch = scene.saveMatch();
    const state = () => [diesel(), mineOf([...scene.world.entities].find((e) => e.id === rig.id)).storedAmount, fires().length];
    run(5);
    const during = state();
    expect(during[2]).toBe(1);
    run(55);
    const after = state();
    scene.exit();

    scene = newScene();
    scene.enter({ savedMatch });
    run(5);
    expect(state()).toEqual(during);
    run(55);
    expect(state()).toEqual(after);
    expect(after[2]).toBe(0);
});

test("until it has a drawing, the tanker borrows the metal truck's in another tint", () => {
    const tint = (id) => make(id, { x: 500, y: 500 }).getComponent(SpriteComponent)?.baseTint;
    expect([tint("oil-tanker"), tint("mine-truck")].every(Number.isInteger)).toBe(true);
    for (const id of ["oil-rig", "oil-tanker"]) expect(gameData.getUnitInfo(id)).toMatchObject({ tier: 2 });
});

describe("a pipeline from the rig (EC60)", () => {
    const kind = "pipeline";
    const posts = () => scene.world.getEntitiesWith(LinePostComponent);
    const give = (steel) => { getFactionResources(scene.match, "factionA").steel += steel; };
    const pipe = () => scene.transport.lines.get(scene.playerId).find((line) => line.kind === kind);
    const tankerOf = (entity) => entity.getComponent(MetalTruckComponent);
    let hq;
    let rig;

    /** A headquarters with a refinery beside it, and a rig on its seep. */
    function setUp() {
        order(unit("builder"));
        run(1);
        hq = scene.base.yardsOf("factionA")[0];
        const { x, y } = hq.getComponent(TransformComponent);
        scene.entityFactory.createBuilding("refinery", x + 7 * 48, y, "factionA");
        run(1);
        rig = pumpingRig();
        give(100);
        run(1);
    }

    function layPipe() {
        setUp();
        return scene.base.buildLine("factionA", { kind, fromId: rig.id, toId: hq.id });
    }

    test("brings the oil home by itself at the rate the rig pumps, and tankers go elsewhere", () => {
        expect(layPipe()).toBe(true);
        run(2);
        expect(pipe().stands).toBe(true);
        const tanker = make("oil-tanker", { x: onSeep().x + 150, y: onSeep().y });
        const before = diesel();
        run(60);
        const rate = Math.min(getOilSeepYieldPerMinute(seep(), gameData.rules.mining), gameData.rules.lines.pipeline.rigPerSecond * 60);
        expect(diesel() - before).toBeGreaterThan(rate * 0.85);
        expect(tankerOf(tanker).currentLoad).toBe(0);
        expect(tankerOf(tanker).targetExtractorId).toBeNull();
    });

    test("stopped or torn it brings nothing, and tankers come to the rig again", () => {
        layPipe();
        run(2);
        scene.base.setLine("factionA", { kind, fromId: rig.id, toId: hq.id, mode: "off", stopped: [] });
        run(1);
        const before = diesel();
        run(20);
        expect(diesel()).toBe(before);
        expect(mineOf(rig).storedAmount).toBeGreaterThan(10);
        scene.base.setLine("factionA", { kind, fromId: rig.id, toId: hq.id, mode: "auto", stopped: [] });
        run(5);
        expect(diesel()).toBeGreaterThan(before);

        destroy(posts()[0]);
        run(1);
        expect(pipe().stands).toBe(false);
        const torn = diesel();
        const tanker = make("oil-tanker", { x: onSeep().x + 150, y: onSeep().y });
        run(3);
        expect(diesel()).toBe(torn);
        expect(tankerOf(tanker).targetExtractorId).toBe(rig.id);
        // Laid again, it pays for the missing part only
        const steel = getFactionResources(scene.match, "factionA").steel;
        expect(scene.base.buildLine("factionA", { kind, fromId: hq.id, toId: rig.id })).toBe(true);
        expect(getFactionResources(scene.match, "factionA").steel).toBe(steel - 1);
        run(3);
        expect(diesel()).toBeGreaterThan(torn);
    });

    test("comes down with the rig", () => {
        layPipe();
        run(1);
        expect(posts().length).toBeGreaterThan(0);
        destroy(rig);
        run(3);
        expect(posts()).toHaveLength(0);
    });

    test("needs an own rig that is unpacked, and a base at the other end", () => {
        layPipe();
        const other = [...scene.terrainRenderer.grid.dieselSeeps].find((s) => s.id !== seep().id);
        const second = make("oil-rig", centre(other.seepTile ?? other));
        const reason = (toId) => scene.base.planLine("factionA", { kind, fromId: second.id, toId }).reason;
        expect(reason(hq.id)).toBe("wrong-end");
        order(second);
        expect(reason(rig.id)).toBe("two-rigs");
        second.getComponent(UnitComponent).faction = "factionB";
        second.getComponent(UnitComponent).playerId = "factionB";
        expect(reason(hq.id)).toBe("wrong-end");
        expect(scene.base.planLine("factionA", { kind: "railway", fromId: rig.id, toId: hq.id }).reason).toBe("wrong-end");
    });

    test("the player clicks the rig, then the base, and can stop the pump", () => {
        layPipe();
        posts().forEach((post) => destroy(post));
        run(1);
        const controls = scene.baseControls;
        controls.beginLine(kind);
        const status = () => controls.lineBox.querySelector("[role=status]").textContent;
        expect(status()).toMatch(/unpacked .*rig/i);
        for (const end of [rig, hq]) {
            const { x, y } = end.getComponent(TransformComponent);
            controls.lineTool.press(controls.lineEndAt(x, y), { x: x / 48, y: y / 48 });
        }
        controls.updateLineBox();
        expect(status()).toMatch(/pipe sections/);
        controls.confirmLine();
        run(2);
        controls.pickLine(pipe());
        expect([...controls.lineBox.querySelectorAll("[data-mode]")].map((node) => node.dataset.mode)).toEqual(["auto", "off"]);
    });

    test("a computer player lays one from its rig, except on the easy level", () => {
        setUp();
        const ask = (id) => new BaseEconomist({
            world: scene.world, match: scene.match, baseSystem: scene.base, faction: "factionA", playerId: scene.playerId, executor: null, difficulty: { id }
        }).pipeOrder(getFactionResources(scene.match, "factionA"), scene.world.simTimeMs);
        expect(ask("easy")).toBeNull();
        const { type, payload } = ask("normal");
        expect(type).toBe("build_line");
        expect(payload).toMatchObject({ kind, fromId: rig.id });
        expect(scene.base.buildLine("factionA", payload)).toBe(true);
        run(1);
        expect(ask("normal")).toBeNull();
    });

    test("a saved match goes on exactly the same", () => {
        layPipe();
        run(20);
        const savedMatch = scene.saveMatch();
        const id = rig.id;
        const state = () => [diesel(), mineOf(scene.world.getEntityById(id)).storedAmount, posts().length];
        run(30);
        const after = state();
        scene.exit();
        scene = newScene();
        scene.enter({ savedMatch });
        run(30);
        expect(state()).toEqual(after);
    });
});
