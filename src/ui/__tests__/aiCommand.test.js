/**
 * @jest-environment jsdom
 */
import { jest } from "@jest/globals";
import { readFileSync, readdirSync } from "node:fs";
import { AiCommandPanel } from "../AiCommandPanel.js";
import { GROUP_COPY, resultOf, sayOf } from "../groupTaskWords.js";
import { modelSettingsNodes } from "../modelSettingsTab.js";
import { ModelError, SERVICE_IDS } from "../../ai/commander/modelServices.js";
import { TASK_IDS } from "../../ecs/orders/groupTasks/taskList.js";
import { createSettings } from "../settingsStore.js";

const IDLE = { lines: ["4 units picked"], canOrder: true, canGiveBack: false, pointed: null, model: "", active: null };
const buttonOf = (root, label) => [...root.querySelectorAll("button")].find(({ textContent }) => textContent === label);

afterEach(() => document.body.replaceChildren());

describe("texts for commands to a group", () => {
    test("every command, every step of it and every end has words", () => {
        expect(Object.keys(GROUP_COPY.tasks).sort()).toEqual([...TASK_IDS].sort());
        const folder = "src/ecs/orders/groupTasks/";
        const code = [...readdirSync(folder).filter((name) => name.endsWith(".js")).map((name) => folder + name), "src/ecs/orders/GroupTaskSystem.js"].map((path) => readFileSync(path, "utf8")).join("\n");
        const said = [...code.matchAll(/say\(([^;]*)\)/g)].flatMap(([, inside]) => [...inside.split(", {")[0].matchAll(/"([a-z_]+)"/g)].map(([, key]) => key));
        const ends = [...code.matchAll(/\bend\((?:task, )?([^;]*)\)/g)].flatMap(([, inside]) => [...inside.split(", {")[0].matchAll(/"([a-z_]+)"/g)].map(([, key]) => key)).filter((key) => key !== "no_way_there");
        expect(said.length).toBeGreaterThan(30);
        expect(said.filter((key) => !GROUP_COPY.says[key])).toEqual([]);
        expect(ends.filter((key) => !GROUP_COPY.results[key])).toEqual([]);
    });
    test("gaps are filled with names", () => {
        const nameOf = (type) => ({ "line-tank": "Line Tank" })[type];
        expect(sayOf({ task: "harass_base", say: "strike", sayWith: { type: "line-tank" } }, nameOf)).toBe("Harass their base: striking Line Tank");
        expect(resultOf({ task: "probe", result: "probed", with: { weakest: "north_east" } })).toBe("Test their defences: tested their defences, their weakest side is the north-east.");
        expect(resultOf({ task: "scout", result: "seen_all", with: { kinds: { "line-tank": 2 } } }, nameOf)).toContain("2 Line Tank");
    });
});

describe("the window", () => {
    function open() {
        const on = { onWords: jest.fn(), onCommand: jest.fn(), onPoint: jest.fn(), onGiveBack: jest.fn(), onSettings: jest.fn() };
        const panel = new AiCommandPanel({ faction: "factionA", ...on });
        panel.open();
        panel.update(IDLE);
        return { panel, ...on };
    }
    test("has all 24 commands, and gives one with how bold and how long", () => {
        const { panel, onCommand } = open();
        for (const id of TASK_IDS) expect(buttonOf(panel.root, GROUP_COPY.tasks[id].name)).toBeTruthy();
        buttonOf(panel.root, "Careful").click();
        buttonOf(panel.root, "Harass their base").click();
        expect(onCommand).toHaveBeenCalledWith({ task: "harass_base", bold: "careful", until: "told" });
        buttonOf(panel.root, "Hunt a kind of unit").click();
        expect(onCommand).toHaveBeenCalledTimes(1);
        buttonOf(panel.root, "Artillery").click();
        expect(onCommand).toHaveBeenLastCalledWith({ task: "hunt", kind: "artillery", bold: "careful", until: "told" });
    });
    test("Enter sends the words, keys typed there are no orders, and a redraw keeps them", () => {
        const { panel, onWords } = open();
        const heard = jest.fn();
        document.addEventListener("keydown", heard);
        panel.words.value = "patrol my base";
        panel.update({ ...IDLE, lines: ["new"] });
        expect(panel.words.value).toBe("patrol my base");
        panel.words.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
        panel.words.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        document.removeEventListener("keydown", heard);
        expect(heard).not.toHaveBeenCalled();
        expect(onWords).toHaveBeenCalledWith("patrol my base");
        expect(panel.words.value).toBe("");
    });
    test("what a model writes is shown as text, never as markup", () => {
        const { panel } = open();
        panel.update({ ...IDLE, lines: ["<img src=x onerror=alert(1)>"] });
        expect(panel.root.querySelector("img")).toBeNull();
        expect(panel.status.textContent).toContain("<img");
    });
    test("without units nothing can be ordered", () => {
        const { panel, onCommand, onWords } = open();
        panel.update({ ...IDLE, canOrder: false });
        buttonOf(panel.root, "Harass their base").click();
        panel.words.value = "go";
        panel.sendWords();
        expect(onCommand).not.toHaveBeenCalled();
        expect(onWords).not.toHaveBeenCalled();
    });
});

describe("settings for AI models", () => {
    const kept = new Map();
    const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
    function show(service, more = {}) {
        const { advisor } = createSettings({ advisor: { service } });
        const change = jest.fn((changes) => Object.assign(advisor, changes));
        document.body.replaceChildren(el(modelSettingsNodes({ advisor, change, redraw: () => {}, storage, ...more })));
        return { advisor, change };
    }
    const el = (nodes) => {
        const root = document.createElement("div");
        root.append(...nodes);
        return root;
    };
    beforeEach(() => kept.clear());

    test("off to begin with, and nothing odd gets in", () => {
        expect(createSettings().advisor).toEqual({ service: "off", endpoint: "http://localhost:11434", model: "", limit: 200 });
        expect(createSettings({ advisor: { enabled: true, endpoint: "javascript:1", service: "evil", limit: 1e9, key: "secret" } }).advisor).toEqual({ service: "off", endpoint: "http://localhost:11434", model: "", limit: 200 });
        for (const service of ["off", ...SERVICE_IDS]) {
            expect(GROUP_COPY.settings.services[service]).toBeTruthy();
            expect(GROUP_COPY.settings.about[service]).toBeTruthy();
        }
    });
    test("a key never reaches the settings", () => {
        const { change } = show("anthropic");
        const field = document.querySelector("#model-key");
        expect(field.type).toBe("password");
        field.value = "secret";
        field.dispatchEvent(new Event("change"));
        expect(change).not.toHaveBeenCalled();
        expect([...kept]).toEqual([["cit.modelKeys.v1", "{\"anthropic\":\"secret\"}"]]);
        expect(field.value).toBe("");
    });
    test("the test says that it works, or what to do", async () => {
        const wait = () => new Promise((resolve) => setTimeout(resolve, 0));
        show("ollama", { list: async () => ["a:1b"], ask: async () => "{}" });
        document.querySelector("#model-test").click();
        await wait();
        expect(document.querySelector("#model-test-result").textContent).toMatch(/^It works: qwen3\.5:9b answered in 0\.\d seconds\.$/);
        expect(document.querySelectorAll("#model-names option")).toHaveLength(1);
        show("ollama", { list: async () => { throw new ModelError("no_answer"); } });
        document.querySelector("#model-test").click();
        await wait();
        expect(document.querySelector("#model-test-result").textContent).toContain("OLLAMA_ORIGINS");
    });
});
