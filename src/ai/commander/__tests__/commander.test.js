import { jest } from "@jest/globals";
import wordings from "../../../../scripts/ai/commander-wordings.json";
import { game, spot, T } from "../../../dev/groupOrderGame.js";
import { COMMAND_TYPES } from "../../../core/CommandSystem.js";
import { TASK_IDS, groupTaskErrors, cleanGroupTask } from "../../../ecs/orders/groupTasks/taskList.js";
import { ANSWER_SCHEMA, SYSTEM_TEXT, questionFor, readAnswer } from "../answer.js";
import { Commander } from "../Commander.js";
import { commandFromWords } from "../keywords.js";
import { keepKey, keyOf } from "../modelKeys.js";
import { MODEL_SERVICES, ModelError, askModel, cleanEndpoint, isReachableEndpoint, listModels } from "../modelServices.js";
import { situationReport } from "../report.js";

const MAP = { size: { width: 80, height: 30 }, tileSize: T };
const answer = (changes) => JSON.stringify({ why: "Because", task: "patrol_base", target: 0, x: -1, y: -1, kind: "any", bold: "normal", ends: "told", minutes: 0, ...changes });
const question = { system: "s", user: "u", schema: ANSWER_SCHEMA };
const replies = (data, { ok = true, status = 200 } = {}) => jest.fn(async () => ({ ok, status, json: async () => data }));

describe("words without a model", () => {
    // Two or three ways to say each of the 24
    const SAID = {
        harass_base: ["harrass the enemy base", "keep their base busy", "raid their base and get out"],
        harass_harvest: ["harass the enemy resource collection", "attack their harvesters", "keep their trucks busy"],
        patrol_base: ["patrol my base", "guard our base", "protect the base"],
        ambush: ["set up an ambush", "hide and wait for them", "lay a trap by the bridge"],
        hold_place: ["hold this place", "defend that hill", "stay here"],
        escort: ["escort the convoy", "go with that truck"],
        scout: ["scout the north", "explore the map", "find the enemy"],
        cut_supply: ["cut their supply lines", "destroy the power lines", "sabotage their railway"],
        hit_and_run: ["hit and run on that tank", "hit them and leave"],
        feint: ["distract them", "draw the defenders away"],
        flank: ["flank them", "attack from behind"],
        siege: ["lay siege to that base", "bombard the fortress"],
        guard_harvest: ["protect my harvesters", "guard our mines"],
        block_way: ["block the bridge", "close off the road"],
        hunt: ["hunt their artillery", "look for enemy tanks"],
        rescue: ["rescue my units", "help them, they are under attack"],
        cover_retreat: ["cover the retreat", "be the rearguard"],
        fall_back: ["fall back", "retreat to base"],
        capture: ["capture that refinery", "seize the factory"],
        clear_way: ["clear the road", "clear the mines on the way"],
        shadow: ["shadow that army", "keep an eye on them"],
        air_cover: ["give air cover", "anti-air over the base"],
        take_ground: ["take that hill", "secure the bridge"],
        probe: ["probe their defences", "find the weak spot"]
    };
    test("the list covers all 24", () => expect(Object.keys(SAID).sort()).toEqual([...TASK_IDS].sort()));
    test.each(Object.entries(SAID).flatMap(([task, all]) => all.map((words) => [words, task])))("%s: %s", (words, task) => {
        const { order } = commandFromWords(words, MAP, { pointed: { x: 100, y: 100, targetId: 5 } });
        expect(order.task).toBe(task);
        expect(groupTaskErrors(cleanGroupTask(order))).toEqual([]);
    });

    test("ten ways to say each, the same as for a real model (scripts/ai/bench-commander.mjs)", () => {
        expect(Object.keys(wordings).sort()).toEqual([...TASK_IDS].sort());
        const all = Object.entries(wordings).flatMap(([task, list]) => list.map((words) => commandFromWords(words, MAP).order?.task === task));
        expect(all).toHaveLength(240);
        expect(all.filter(Boolean).length / all.length).toBeGreaterThanOrEqual(0.9);
    });

    test("how bold, how long and where", () => {
        expect(commandFromWords("patrol my base but don't lose anyone", MAP).order.bold).toBe("careful");
        expect(commandFromWords("harass their base at all costs for 10 minutes", MAP).order).toMatchObject({ bold: "all_in", until: 10 });
        const { order } = commandFromWords("scout the south-east", MAP);
        expect(order.x / T).toBeGreaterThan(55);
        expect(order.y / T).toBeGreaterThan(20);
        expect(commandFromWords("set up an ambush", MAP).problem).toBe("needs_place");
        expect(commandFromWords("what a lovely day", MAP)).toEqual({ order: null, problem: "unclear" });
        expect(commandFromWords("stop", MAP).order).toEqual({ task: "none" });
    });
});

describe("the model's answer", () => {
    const report = { ...MAP, targets: new Set([7]), wards: new Set([3]), text: "r" };
    test("becomes an order of the list", () => {
        const { order, why, problem } = readAnswer(answer({ task: "flank", target: 7, bold: "careful", minutes: 5 }), report);
        expect({ why, problem }).toEqual({ why: "Because", problem: null });
        expect(order).toEqual({ task: "flank", targetId: 7, bold: "careful", until: 5, by: "model" });
        expect(readAnswer(`\`\`\`json\n${answer({ task: "ambush", x: 10, y: 5 })}\n\`\`\``, report).order).toMatchObject({ x: 10.5 * T, y: 5.5 * T });
    });
    test("can't name what it wasn't shown, or leave the map", () => {
        expect(readAnswer(answer({ task: "flank", target: 99 }), report).problem).toBe("needs_place");
        expect(readAnswer(answer({ task: "capture", target: 3 }), report).problem).toBe("needs_target");
        expect(readAnswer(answer({ task: "ambush", x: 500, y: 5 }), report).problem).toBe("needs_place");
        expect(readAnswer(answer({ task: "ambush" }), report, { pointed: { x: 48, y: 48 } }).order).toMatchObject({ x: 48, y: 48 });
        expect(readAnswer(answer({ task: "self_destruct" }), report).problem).toBe("bad_answer");
        expect(readAnswer("I think you should attack", report).problem).toBe("bad_answer");
        expect(readAnswer("null", report).problem).toBe("bad_answer");
        expect(readAnswer(answer({ task: "hunt" }), report).problem).toBe("needs_kind");
    });
    test("every command is explained to the model, and every one of its words is in the form", () => {
        for (const id of TASK_IDS) {
            expect(SYSTEM_TEXT).toContain(`- ${id}:`);
            expect(ANSWER_SCHEMA.properties.task.enum).toContain(id);
        }
        expect(ANSWER_SCHEMA.required).toEqual(Object.keys(ANSWER_SCHEMA.properties));
    });
});

describe("the report", () => {
    test("names what the side sees and nothing behind the fog, in under 1,500 tokens", () => {
        const g = game({ withSight: true });
        const mine = [g.unit("main-tank", 10, 15), g.unit("rifle-squad", 11, 15, { movementClass: "infantry" })];
        const close = g.unit("scout-car", 13, 15, { side: "b" });
        const far = g.unit("heavy-tank", 70, 15, { side: "b" });
        g.run(1);
        const report = situationReport({ world: g.world, match: g.match, side: "a", units: mine });
        expect(report.targets.has(close.id)).toBe(true);
        expect(report.targets.has(far.id)).toBe(false);
        expect(report.text).not.toContain("heavy-tank");
        expect(report.text).toContain(`#${close.id} scout-car`);
    });
    test("stays short in a big battle", () => {
        const g = game();
        const mine = [g.unit("main-tank", 10, 15)];
        for (let i = 0; i < 120; i++) g.unit("heavy-tank", 20 + i % 40, 2 + i % 25, { side: "b" });
        for (let i = 0; i < 60; i++) g.unit("main-tank", 2 + i % 7, 2 + i % 25);
        g.run(1);
        const { text } = situationReport({ world: g.world, match: g.match, side: "a", units: mine });
        const asked = questionFor("x".repeat(900), { ...MAP, text });
        expect(text.length / 3).toBeLessThan(1500); // a token is three or more letters of such text
        expect(asked.user).not.toContain("x".repeat(301));
    });
});

describe("services", () => {
    test("each gets its own form of the question, and its key only in the header", async () => {
        const read = { ollama: { message: { content: "{}" } }, anthropic: { stop_reason: "end_turn", content: [{ type: "thinking" }, { type: "text", text: "{}" }] }, openai: { choices: [{ finish_reason: "stop", message: { content: "{}" } }] } };
        for (const service of Object.keys(MODEL_SERVICES)) {
            const fetch = replies(read[service] ?? read.openai);
            await expect(askModel({ service, endpoint: "http://localhost:11434/", model: "m", key: "secret" }, question, { fetch })).resolves.toBe("{}");
            const [url, options] = fetch.mock.calls[0];
            expect(url + options.body).not.toContain("secret");
            expect(JSON.stringify(options.headers).includes("secret")).toBe(service !== "ollama");
            expect(options.body).toContain("additionalProperties");
            expect(options.credentials).toBe("omit");
        }
    });
    test("says what went wrong, without the key", async () => {
        const choice = { service: "anthropic", model: "m", key: "secret" };
        const reasonFor = (fetch, more = {}) => askModel({ ...choice, ...more }, question, { fetch }).then(() => null, (error) => {
            expect(error).toBeInstanceOf(ModelError);
            expect(error.message).not.toContain("secret");
            return error.reason;
        });
        expect(await reasonFor(replies({}, { ok: false, status: 401 }))).toBe("key");
        expect(await reasonFor(replies({}, { ok: false, status: 429 }))).toBe("limit");
        expect(await reasonFor(replies({}, { ok: false, status: 404 }))).toBe("no_model");
        expect(await reasonFor(replies({}, { ok: false, status: 529 }))).toBe("busy");
        expect(await reasonFor(replies({ stop_reason: "refusal", content: [] }))).toBe("refused");
        expect(await reasonFor(replies({ stop_reason: "schema_enforcement_failed", content: [{ type: "text", text: "{" }] }))).toBe("bad_answer");
        expect(await reasonFor(jest.fn(async () => { throw new TypeError("Failed to fetch"); }))).toBe("no_answer");
        expect(await reasonFor(replies({}), { key: "" })).toBe("key");
        expect(await reasonFor(replies({}), { service: "off" })).toBe("off");
        expect(await reasonFor(replies({}), { service: "ollama", endpoint: "http://elsewhere.example:80" })).toBe("address");
    });
    test("lists models", async () => {
        await expect(listModels({ service: "ollama" }, { fetch: replies({ models: [{ name: "b" }, { name: "a" }] }) })).resolves.toEqual(["a", "b"]);
    });
    test("addresses", () => {
        expect(cleanEndpoint(" http://localhost:11434/ ")).toBe("http://localhost:11434");
        expect(cleanEndpoint("javascript:alert(1)")).toBeNull();
        expect(cleanEndpoint("http://me:pw@host:11434")).toBeNull();
        expect(isReachableEndpoint("http://192.168.1.20:11434")).toBe(true);
        expect(isReachableEndpoint("http://192.168.1.20:8080")).toBe(false);
    });
    test("a key is kept apart and can be forgotten", () => {
        const kept = new Map();
        const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
        keepKey("openai", " abc ", storage);
        expect(keyOf("openai", storage)).toBe("abc");
        expect(keyOf("anthropic", storage)).toBe("");
        keepKey("openai", "", storage);
        expect(keyOf("openai", storage)).toBe("");
        expect([...kept.keys()]).toEqual(["cit.modelKeys.v1"]);
    });
});

describe("the commander", () => {
    function setUp(ask, { service = "ollama", limit = 200 } = {}) {
        const g = game();
        g.building("hq", 6, 14, { side: "a" });
        const units = [g.unit("main-tank", 10, 15), g.unit("main-tank", 11, 15)];
        const sent = [];
        const events = [];
        const commander = new Commander({
            world: g.world, match: g.match, side: "a", ask, choice: () => ({ service, model: "m", key: "", limit }),
            send: (payload) => {
                sent.push(payload);
                g.commands.enqueue(COMMAND_TYPES.GROUP_TASK, payload, { tick: g.world.tick + 1, playerId: "a" });
            },
            tell: (plan, event) => events.push(event)
        });
        const wait = async (seconds) => {
            for (let i = 0; i < seconds; i++) {
                g.run(1);
                commander.update();
                await Promise.resolve();
                await new Promise((resolve) => setTimeout(resolve, 0));
            }
        };
        return { ...g, units, ids: units.map(({ id }) => id), sent, events, commander, wait };
    }
    const taskOf = (g) => g.world.groupTaskSystem.taskOf(g.units[0]);

    test("words go to the model, and its answer to the group", async () => {
        const ask = jest.fn(async () => answer({ task: "patrol_base" }));
        const g = setUp(ask);
        await g.commander.say(g.ids, "keep my home safe");
        await g.wait(2);
        expect(ask.mock.calls[0][1].user).toContain("keep my home safe");
        expect(taskOf(g)).toMatchObject({ task: "patrol_base", by: "model" });
        expect(g.events).toEqual(["ordered"]);
    });
    test("known words do it when the model fails", async () => {
        const g = setUp(async () => { throw new ModelError("no_answer"); });
        const plan = await g.commander.say(g.ids, "patrol my base");
        await g.wait(2);
        expect(plan.trouble).toBe("no_answer");
        expect(taskOf(g)).toMatchObject({ task: "patrol_base", by: "player" });
    });
    test("an answer that comes after the player's own order is thrown away", async () => {
        let give;
        const g = setUp(() => new Promise((resolve) => { give = resolve; }));
        const said = g.commander.say(g.ids, "do something clever");
        g.commander.forget(g.ids);
        give(answer({ task: "harass_base" }));
        await said;
        expect(g.sent).toEqual([]);
    });
    test("it looks again when something changed, at most every 20 seconds, and may change the command", async () => {
        const answers = [answer({ task: "patrol_base" }), answer({ task: "hold_place", x: 12, y: 15 })];
        const ask = jest.fn(async () => answers.shift() ?? answer({ task: "keep" }));
        const g = setUp(ask);
        await g.commander.say(g.ids, "keep my home safe");
        await g.wait(30);
        expect(ask).toHaveBeenCalledTimes(1);
        g.unit("heavy-tank", 20, 15, { side: "b", armed: false });
        await g.wait(3);
        expect(ask).toHaveBeenCalledTimes(2);
        expect(taskOf(g)).toMatchObject({ task: "hold_place" });
        await g.wait(15);
        expect(ask).toHaveBeenCalledTimes(2);
        expect(g.events).toEqual(["ordered", "changed"]);
    });
    test("the limit of answers holds, and words go on without the model", async () => {
        const ask = jest.fn(async () => answer({ task: "patrol_base" }));
        const g = setUp(ask, { limit: 1 });
        await g.commander.say(g.ids, "patrol my base");
        await g.commander.say(g.ids, "scout the east");
        await g.wait(2);
        expect(ask).toHaveBeenCalledTimes(1);
        expect(taskOf(g).task).toBe("scout");
    });
    test("it asks for a place that is missing, and goes on with it", async () => {
        const g = setUp(async () => answer({ task: "ambush" }));
        const plan = await g.commander.say(g.ids, "ambush them");
        expect(plan).toMatchObject({ state: "needs", problem: "needs_place" });
        g.commander.complete(plan, spot(20, 15));
        await g.wait(2);
        expect(taskOf(g).task).toBe("ambush");
    });
    test("nothing that a model writes can break the match", async () => {
        for (const text of ["", "{}", "[1]", "{\"task\":{}}", "{\"task\":\"keep\"}", answer({ task: "constructor" }), answer({ task: "flank", target: "7", bold: "__proto__", why: { a: 1 } })]) {
            const g = setUp(async () => text);
            await g.commander.say(g.ids, "hm");
            expect(g.sent).toEqual([]);
        }
    });
});
