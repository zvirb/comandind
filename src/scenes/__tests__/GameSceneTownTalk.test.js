/** People in towns say what is true in this match (VO12). */

import fs from "fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { STREET_LINES, townFacts, townNeed } from "../../game/townTalk.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { createSettings } from "../../ui/settingsStore.js";
import { GameScene } from "../GameScene.js";

const T = 48;
let gameData;
let mapData;
let scene;

beforeAll(async () => {
    const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
    global.ImageData ??= pixels.constructor;
    const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    mapData = await createCompetitiveGenerator(2, { seed: 7 }).generateMap({ seed: 7 });
}, 30000);

const enter = () => {
    if (scene?.world) scene.exit();
    const stage = new PIXI.Container();
    scene = new GameScene({}, {
        application: {
            stage, view: document.createElement("canvas"), renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container(), effects: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 1600, 1000),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
    scene.enter({ mapData, seed: 7, players: [{ faction: "factionA" }, { faction: "factionB" }], playerFaction: "factionA" });
    scene.match.revealMap = true;
    return scene;
};

afterEach(() => {
    jest.restoreAllMocks();
    if (scene?.world) scene.exit();
});

const step = (seconds) => {
    for (let i = 0; i < seconds * 15; i++) scene.update(1 / 15);
};
const caption = () => {
    const found = document.querySelector(".town-talk");
    return found && !found.hidden ? found : null;
};
/** People of a town that nobody looks at don't walk about, so give them a few seconds. */
const lookAt = (town, scale = 2) => {
    const { camera } = scene.services;
    const centreOn = ({ x, y }) => {
        camera.scale = camera.targetScale = scale;
        camera.x = camera.targetX = (x + 0.5) * T - camera.screenWidth / scale / 2;
        camera.y = camera.targetY = (y + 0.5) * T - camera.screenHeight / scale / 2;
    };
    centreOn(town);
    step(5);
    scene.civilianLooks.render();
    centreOn(scene.civilianLooks.shownPeople.find((person) => person.town === town));
};
/** Draw and listen, without the match going on. */
const listen = (seconds = 0.1) => {
    scene.civilianLooks.render();
    scene.townTalk.update(seconds);
};
/** Everything that is said in this town over some time of looking, as `needs` of the lines. */
const overheard = (town, times = 8) => {
    const said = [];
    for (let i = 0; i < times; i++) {
        listen(7);
        const text = caption()?.textContent;
        const line = STREET_LINES.find((entry) => entry.text === text || (entry.text.includes("{side}") && text?.toLowerCase() === entry.text.replace("{side}", "the UN").toLowerCase()));
        if (line) said.push({ ...line, facts: scene.townTalk.factsOf(town) });
        listen(7);
    }
    return said;
};

test("a hungry and a happy town say different things, and both are true", () => {
    enter();
    step(3);
    const [hungry, happy] = scene.match.neutralTowns;
    lookAt(hungry);
    Object.assign(hungry, { food: 14, power: 0, lit: false });
    const sad = overheard(hungry);
    lookAt(happy);
    Object.assign(happy, { food: 118, power: 90, lit: true });
    happy.trust[scene.playerId] = 40;
    const glad = overheard(happy);
    expect(sad.length).toBeGreaterThan(2);
    expect(glad.length).toBeGreaterThan(2);
    for (const { needs, facts } of [...sad, ...glad]) expect(facts[needs]).toBe(true);
    const words = (said) => new Set(said.map(({ needs }) => needs));
    expect(words(sad)).toContain("isShortOfFood");
    expect(words(sad)).toContain("isDark");
    expect(words(glad)).toContain("trustsSide");
    expect(words(sad)).not.toContain("hasPlentyOfFood");
    expect(words(glad)).not.toContain("isShortOfFood");
    expect(words(glad)).not.toContain("isDark");
    // Nobody repeats themselves
    expect(new Set(sad.map(({ id }) => id)).size).toBe(sad.length);
}, 30000);

test("one caption at close zoom; a click names the speaker and the one thing that the town needs", () => {
    enter();
    step(3);
    const [town] = scene.match.neutralTowns;
    lookAt(town, 1);
    Object.assign(town, { food: 12.5, lit: true });
    listen(10);
    expect(caption()).toBeNull();

    lookAt(town);
    listen(10);
    expect(document.querySelectorAll(".town-talk")).toHaveLength(1);
    const speaker = scene.civilianLooks.shownPeople.find(({ id }) => id === scene.townTalk.current.personId);
    expect(speaker.town).toBe(town);
    caption().click();
    expect(caption().querySelector(".town-talk__who").textContent).toContain(speaker.identity.name);
    expect(caption().querySelector(".town-talk__need").textContent).toBe(`${town.name} needs food: ${Math.floor(town.food)} of ${town.foodCapacity} left. Goods trucks can bring some.`);

    // Never over an alarm
    scene.emitAlert({ kind: "custom", key: "test", title: "Base under attack", severity: "critical", priority: 0, durationMs: 9000 });
    listen();
    expect(caption()).toBeNull();
}, 30000);

test("people fall silent beside soldiers whom they fear", () => {
    enter();
    step(3);
    const [town] = scene.match.neutralTowns;
    lookAt(town);
    listen(0);
    town.trust[scene.playerId] = -80;
    scene.entityFactory.createUnit("rifleman", town.x * T, town.y * T, "factionA", { playerId: scene.playerId });
    jest.spyOn(scene.townTalk, "ownSoldiers").mockImplementation(() => scene.civilianLooks.shownPeople.map(({ x, y }) => ({ x, y })));
    scene.townTalk.hush();
    listen(10);
    expect(caption().textContent).toBe("…");
}, 30000);

test("the match is the same with talk and without it", () => {
    const play = (setting) => {
        enter();
        scene.townTalk.setSetting(setting);
        lookAt(scene.match.neutralTowns[0]);
        let heard = 0;
        for (let i = 0; i < 30; i++) {
            step(1);
            listen(1);
            if (caption()) {
                heard++;
                caption().click();
            }
        }
        return { heard, hash: hashSimState(scene.world), towns: JSON.stringify(scene.match.neutralTowns) };
    };
    play("off"); // entity ids count on from one match to the next, so the first one is no measure
    const off = play("off");
    const often = play("often");
    expect(off.heard).toBe(0);
    expect(often.heard).toBeGreaterThan(5);
    expect(often.hash).toBe(off.hash);
}, 60000);

test("the setting is kept, and a town without worries needs nothing", () => {
    expect(createSettings({}).sound.talk).toBe("often");
    expect(createSettings({ sound: { talk: "seldom" } }).sound.talk).toBe("seldom");
    expect(createSettings({ sound: { talk: "loud" } }).sound.talk).toBe("often");
    const facts = townFacts({}, { id: "t", food: 100, foodCapacity: 120, lit: true }, { side: "a" });
    expect(townNeed(facts).need).toBeNull();
    expect(townNeed({ ...facts, isDark: true }).need).toBe("light");
});
