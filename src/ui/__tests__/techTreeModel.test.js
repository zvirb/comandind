/** @jest-environment node */
/** UI101: the technology tree says the same as the build menu, and every link leads somewhere. */

import fs from "node:fs";
import { resolveWeapons } from "../../data/dataValidation.js";
import { normalizeDefinitions } from "../../data/gameData.js";
import { buildTechTree, nameWithoutSide, stepsTo, techTreeStates, tierNodeId } from "../techTreeModel.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const rules = read("rules");
const ROLES = Object.keys(read("buildings"));
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const unitDefs = resolveWeapons(normalizeDefinitions(read("units")), new Map());
const treeOf = (faction, more = {}) => buildTechTree({ faction, buildingDefs, unitDefs, rules, ...more });
const facts = ({ owned = [], counts = owned.map((id) => [id, 1]), researched = [1], upgrades = [], research = null } = {}) =>
    ({ owned: new Set(owned), counts: new Map(counts), researched, upgrades, research });
const FACTIONS = ["factionA", "factionB", "factionC"];

describe.each(FACTIONS)("the tree of %s", (faction) => {
    const tree = treeOf(faction);
    const nodes = [...tree.nodes.values()];

    test("has every group, and every link leads to something in it", () => {
        for (const group of ["buildings", "defences", "infantry", "vehicles", "air", "ships", "abilities"]) {
            expect(nodes.filter((node) => node.group === group).length).toBeGreaterThan(0);
        }
        for (const node of nodes) {
            for (const list of ["needs", "makers", "makes", "opens"]) {
                expect(`${node.id} ${list}: ${node[list].filter((id) => !tree.nodes.has(id))}`).toBe(`${node.id} ${list}: `);
            }
            expect(`${node.id}: ${(node.rule.prerequisites ?? []).filter((id) => !tree.resolve(id))}`).toBe(`${node.id}: `);
            expect([node.id, node.tier]).toEqual([node.id, expect.any(Number)]);
            expect(nameWithoutSide(node.name)).toBe(node.name);
            expect(`${node.id} is made somewhere: ${node.makers.length > 0}`).toBe(`${node.id} is made somewhere: true`);
        }
    });

    test("done step by step, the way to anything opens it", () => {
        for (const node of nodes) {
            const counts = new Map();
            const owned = new Set();
            const researched = [1];
            const states = () => techTreeStates(tree, facts({ owned: [...owned], counts: [...counts], researched }));
            const steps = stepsTo(tree, states(), node.id);
            expect(steps.at(-1).id).toBe(node.id);
            for (const { id } of steps) {
                const step = tree.nodes.get(id);
                expect(`${node.id}: ${id} is ${states().get(id).state}`).toBe(`${node.id}: ${id} is open`);
                if (step.kind === "tier") researched.push(step.tier);
                else counts.set(id, 1);
                if (step.kind === "building") {
                    owned.add(id);
                    for (const role of ROLES) if (tree.resolve(role) === id) owned.add(role);
                }
            }
        }
    });
});

test("says what is there, what can be made now, and what is missing", () => {
    const tree = treeOf("factionA");
    const owned = ["command-post", "hq", "coal-power-station", "power", "ore-works", "refinery"];
    const states = techTreeStates(tree, facts({ owned, counts: [["command-post", 1], ["coal-power-station", 2], ["ore-works", 1]], upgrades: ["transport-speed"] }));
    expect(states.get("coal-power-station")).toMatchObject({ state: "have", count: 2 });
    expect(states.get("tank-works")).toMatchObject({ state: "open", missing: [] });
    expect(states.get("radar-station")).toMatchObject({ state: "locked", missing: ["tank-works"], missingTier: 2 });
    expect(states.get("ability:transport-speed").state).toBe("have");
    expect(states.get("ability:pipeline").state).toBe("open"); // the rule for lines asks for the refinery alone
    expect(states.get(tierNodeId(2))).toMatchObject({ state: "locked", missing: ["tank-works"] });
});

test("the research under way shows, and a lost building closes its tier again", () => {
    const tree = treeOf("factionA");
    const owned = ["command-post", "hq", "ore-works", "refinery", "tank-works", "factory"];
    expect(techTreeStates(tree, facts({ owned, research: { tier: 2 } })).get(tierNodeId(2))).toMatchObject({ state: "open", working: true });
    const lost = techTreeStates(tree, facts({ owned: owned.slice(0, 4), researched: [1, 2] }));
    expect(lost.get(tierNodeId(2)).state).toBe("have");
    expect(lost.get("radar-station")).toMatchObject({ state: "locked", missing: ["tank-works"], missingTier: null });
});

test("without a sea there are no ships, and without superweapons no strike", () => {
    const tree = treeOf("factionB", { sea: false, superweapons: false });
    expect([...tree.nodes.values()].filter(({ group }) => group === "ships")).toEqual([]);
    expect(tree.nodes.has("ability:sea-cable")).toBe(false);
    expect([...tree.nodes.keys()].filter((id) => /gas/.test(id))).toEqual([]);
});
