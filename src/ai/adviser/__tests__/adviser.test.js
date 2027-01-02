/**
 * @jest-environment jsdom
 */
import { jest } from "@jest/globals";
import copy from "../../../../public/locales/en/adviser.json";
import { AdviserPanel, stepTexts } from "../../../ui/AdviserPanel.js";
import { ModelError } from "../../commander/modelServices.js";
import { Adviser } from "../Adviser.js";
import { adviceQuestion, readAdvice } from "../advice.js";
import { factsText } from "../baseFacts.js";
import { ruleAdvice } from "../rules.js";

const item = (id, category, cost, more = {}) => ({ id, category, name: `The ${id}`, costs: { steel: cost }, fights: category === "unit", unlocked: true, missing: [], missingTier: null, ...more });
const FACTS = {
    faction: "factionA", minutes: 6, size: { width: 96, height: 96 }, stocks: { steel: 300, food: 40 }, power: { made: 200, used: 90 },
    hasYard: true, idleMine: null, buildings: { hq: 1, pw: 1, rf: 1, bk: 1, fc: 1, rd: 1, tt: 1 }, units: { tank: 14 }, fighters: 14, waiting: 0, queued: [], ready: [], minesOnWay: 0,
    options: [item("pw", "building", 50), item("rf", "building", 90), item("bk", "building", 60), item("fc", "building", 120), item("tt", "building", 40), item("rifle", "unit", 10), item("tank", "unit", 200), item("big", "unit", 900), item("dig", "unit", 80, { fights: false }), item("jet", "unit", 20, { unlocked: false, missing: ["airfield"] })],
    pits: {}, digs: ["steel"], roles: { power: "pw", refinery: "rf", barracks: "bk", factory: "fc", radar: "rd", turret: "tt" }, mineUnit: "dig",
    shortages: [], tier: 1, research: null, next: { tier: 2, canStart: false, missing: ["radar"], costs: { steel: 100 } }, knownEnemies: 2, enemiesInSight: 0
};
const facts = (more = {}) => ({ ...JSON.parse(JSON.stringify(FACTS)), ...more });
const says = (more) => ruleAdvice(facts(more)).map(({ say }) => say);
const PIT = { steel: { tiles: 18, direction: "east", x: 900, y: 300 } };

describe("advice by the game's own rules", () => {
    test("the builder first, then power, then what the base lacks", () => {
        expect(ruleAdvice(facts({ hasYard: false }))).toEqual([{ do: "tip", say: "unpack", with: {} }]);
        expect(says({ buildings: { hq: 1 } })).toEqual(["firstPower", "firstRefinery", "firstBarracks"]);
        expect(ruleAdvice(facts({ power: { made: 100, used: 95 } }))[0]).toMatchObject({ do: "make", id: "pw", say: "lowPower" });
    });
    test("nothing twice that is already on its way", () => {
        expect(says({ buildings: { hq: 1 }, queued: ["pw", "rf"] })).not.toContain("firstPower");
    });
    test("a shortage leads to the nearest pit, with a mobile mine when one waits", () => {
        const shortages = [{ resource: "steel", title: "Steel is out", help: "Dig", active: true }];
        expect(ruleAdvice(facts({ shortages, pits: PIT })).slice(0, 2)).toMatchObject([{ do: "look", place: { x: 900 }, say: "dig" }, { do: "make", id: "dig", say: "mineFor" }]);
        expect(ruleAdvice(facts({ shortages, pits: PIT, idleMine: 7 }))[0]).toMatchObject({ do: "dig", id: "steel" });
        expect(says({ shortages, pits: PIT, minesOnWay: 1 })).not.toContain("dig");
        expect(ruleAdvice(facts({ shortages, pits: PIT })).filter(({ id }) => id === "steel")).toHaveLength(1);
        expect(ruleAdvice(facts({ shortages }))[0]).toMatchObject({ do: "tip", say: "shortage" });
    });
    test("a finished building waits for its place", () => {
        expect(ruleAdvice(facts({ ready: ["Barracks"] }))[0]).toMatchObject({ do: "place", with: { name: "Barracks" } });
    });
    test("too few fighters: the strongest that the side can pay", () => {
        expect(ruleAdvice(facts({ fighters: 2 }))[0]).toMatchObject({ do: "make", id: "tank" });
        expect(ruleAdvice(facts({ fighters: 2, stocks: { steel: 15 } }))[0]).toMatchObject({ id: "rifle" });
    });
    test("research only when it can start and be paid", () => {
        const next = { tier: 2, canStart: true, missing: [], costs: { steel: 100 } };
        expect(says({ next })).toContain("research");
        expect(says({ next, research: 2 })).not.toContain("research");
        expect(says({ next, stocks: { steel: 50 } })).not.toContain("research");
    });
    test("at most three steps, never none, and all have words without gaps", () => {
        for (const more of [{}, { buildings: { hq: 1 } }, { knownEnemies: 0 }, { pits: PIT }, { enemiesInSight: 30 }, { buildings: { hq: 1, pw: 1, rf: 1, bk: 1, fc: 1 }, options: [...FACTS.options, item("rd", "building", 1)] }]) {
            const steps = ruleAdvice(facts(more));
            expect(steps.length).toBeGreaterThan(0);
            expect(steps.length).toBeLessThanOrEqual(3);
            for (const step of steps) {
                expect(Object.keys(copy.says)).toContain(step.say);
                expect(stepTexts(step).text).not.toMatch(/[{}]|undefined/);
                expect(stepTexts(step).label ?? "").not.toMatch(/[{}]|undefined/);
            }
        }
    });
});

describe("advice of a model", () => {
    const answer = (steps, say = "Dig more steel.") => JSON.stringify({ say, steps });
    test("it reads stocks, power, pits and what can be made, in little room", () => {
        const text = factsText(facts({ pits: PIT }));
        expect(text).toContain("steel 300");
        expect(text).toContain("90 used of 200 made");
        expect(text).toContain("steel 18 tiles east");
        expect(text).toContain("rifle: 10 steel");
        expect(text).toContain("jet (airfield)");
        expect(text.length).toBeLessThan(4000);
        expect(adviceQuestion("why?", facts()).schema.properties.steps.items.properties.id.enum).not.toContain("jet");
    });
    test("only what can be done now becomes a step", () => {
        const read = readAdvice(answer([{ do: "make", id: "tank", count: 99, why: "More tanks" }, { do: "make", id: "jet", count: 1, why: "no" }, { do: "make", id: "__proto__", count: 1, why: "no" }, { do: "tip", id: "", count: 1, why: "fourth" }]), facts());
        expect(read.steps).toEqual([{ do: "make", id: "tank", count: 5, why: "More tanks", with: { name: "The tank" } }]);
        expect(readAdvice(answer([{ do: "research", id: "", count: 1, why: "x" }, { do: "dig", id: "toString", count: 1, why: "x" }, { do: "make", id: "pw", count: 4, why: "x" }]), facts()).steps).toMatchObject([{ id: "pw", count: 1 }]);
        expect(readAdvice(answer([{ do: "dig", id: "steel", count: 1, why: "x" }]), facts({ pits: PIT, idleMine: 3 })).steps).toMatchObject([{ do: "dig", id: "steel", place: { x: 900 } }]);
        expect(readAdvice("I think", facts())).toBeNull();
        expect(readAdvice("{\"steps\": 4}", facts())).toBeNull();
    });
    const models = (why = null) => ({ used: 0, whyNoModel: () => why, choice: () => ({ service: "ollama" }) });
    test("off, over the limit, failed or senseless: the rules answer, and say why", async () => {
        const ask = jest.fn();
        expect(await new Adviser({ facts, models: models("off"), ask }).answer("?")).toMatchObject({ by: "rules", trouble: null });
        expect(await new Adviser({ facts, models: models("limit"), ask }).answer("?")).toMatchObject({ by: "rules", trouble: "limit" });
        expect(ask).not.toHaveBeenCalled();
        expect(await new Adviser({ facts, models: models(), ask: async () => { throw new ModelError("busy"); } }).answer("?")).toMatchObject({ by: "rules", trouble: "busy" });
        expect(await new Adviser({ facts, models: models(), ask: async () => "no" }).answer("?")).toMatchObject({ by: "rules", trouble: "bad_answer" });
    });
    test("each answer counts toward the limit, and only the newest question is answered", async () => {
        const count = models();
        const waits = [];
        const adviser = new Adviser({ facts, models: count, ask: () => new Promise((resolve) => waits.push(resolve)) });
        const [first, second] = [adviser.answer("one"), adviser.answer("two")];
        waits[0](answer([], "one"));
        waits[1](answer([], "two"));
        expect(await first).toBeNull();
        expect(await second).toMatchObject({ by: "model", say: "two" });
        expect(count.used).toBe(2);
    });
});

describe("the window", () => {
    test("a step has one button, and one press is one order; markup of a model stays text", () => {
        const onStep = jest.fn();
        const panel = new AdviserPanel({ faction: "factionA", onAsk: jest.fn(), onStep, onSettings: jest.fn() });
        panel.open({ focus: false });
        panel.show({ note: "", say: "<img src=x>", model: "", steps: [{ do: "make", id: "tank", count: 2, why: "Strong", with: { name: "Tank" } }, { do: "tip", why: "Wait", with: {} }] });
        expect(panel.root.querySelector("img")).toBeNull();
        const buttons = panel.root.querySelectorAll(".adviser__step button");
        expect([...buttons].map(({ textContent }) => textContent)).toEqual(["Build 2 Tank"]);
        buttons[0].click();
        buttons[0].click();
        expect(onStep).toHaveBeenCalledTimes(1);
        panel.destroy();
    });
});
