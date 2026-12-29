/**
 * Gate tests for SA-W25, SA-B18, SA-B19, SA-B22, SA-B23, SA-B24, SA-B26, SA-W01:
 * Faction A (UNCC) building stats and config in buildings.json.
 */

import fs from "node:fs";
import path from "node:path";
import { validateGameData, formatDataError } from "../dataValidation.js";
import { DATA_FILES, definitionForFaction, normalizeDefinitions } from "../gameData.js";
import { rosterForFaction, headquartersIdForFaction } from "../capabilities.js";

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const loadAll = () => Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));

const TIER_1_ONLY_RESOURCES = ["diesel", "copper", "crystal", "plastics", "helium", "clean-energy"];

describe("Stats: Faction A buildings (SA-W25, SA-B18, SA-B19, SA-B22, SA-B23, SA-B24, SA-B26, SA-W01)", () => {
    const raw = loadAll();
    const buildings = normalizeDefinitions(raw.buildings);

    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test("command-post (SA-W01) is UNCC-only, 5x5, covers hq, and uses Tier 1 resources only", () => {
        const cp = buildings.get("command-post");
        expect(cp).toBeDefined();
        expect(cp.factions).toEqual(["factionA"]);
        expect(cp.width).toBe(5);
        expect(cp.height).toBe(5);
        expect(cp.tier).toBe(1);
        expect(cp.covers).toBe("hq");
        expect(cp.armour).toBe("concrete");
        expect(cp.sight).toBeGreaterThan(0);
        for (const r of TIER_1_ONLY_RESOURCES) expect(cp.costs[r] ?? 0).toBe(0);
        expect(headquartersIdForFaction(buildings, "factionA")).toBe("command-post");
        expect(headquartersIdForFaction(buildings, "factionB")).toBe("hq");
        expect(headquartersIdForFaction(buildings, "factionC")).toBe("hq");
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).toContain("command-post");
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).not.toContain("hq");
        expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).not.toContain("command-post");
    });

    test("civil-affairs-office (SA-W25) is UNCC-only, 2x2, Tier 1, trains liaison-officer", () => {
        const cao = buildings.get("civil-affairs-office");
        expect(cao).toBeDefined();
        expect(cao.factions).toEqual(["factionA"]);
        expect(cao.width).toBe(2);
        expect(cao.height).toBe(2);
        expect(cao.tier).toBe(1);
        expect(cao.prerequisites).toEqual(["hq"]);
        expect(cao.trains).toContain("liaison-officer");
        expect(cao.effects?.reliefParcels?.trustBonus).toBeGreaterThan(0);
        for (const r of TIER_1_ONLY_RESOURCES) expect(cao.costs[r] ?? 0).toBe(0);
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).toContain("civil-affairs-office");
        expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).not.toContain("civil-affairs-office");
        expect(rosterForFaction(buildings, "factionC", "buildings").map((b) => b.id)).not.toContain("civil-affairs-office");
    });

    test.each([
        ["farm", "UNCC Ration Farm", 3, 3, 1, ["food-harvester"]],
        ["petrochem", "UNCC Oil Refinery", 3, 3, 3, []],
        ["substation", "UNCC Transformer Yard", 2, 2, 2, []],
        ["pylon", "UNCC Steel Pylon", 1, 1, 2, []],
        ["rail-station", "UNCC Freight Siding", 3, 2, 1, ["train"]],
        ["trade-depot", "UNCC Relief Supply Exchange", 3, 3, 2, ["cargo-truck"]]
    ])("shared building %s exposes Faction A stats override (%s)", (id, expectedName, w, h, tier, trains) => {
        const base = buildings.get(id);
        expect(base).toBeDefined();
        expect(base.width).toBe(w);
        expect(base.height).toBe(h);
        expect(base.tier).toBe(tier);
        expect(base.factions).toEqual(expect.arrayContaining(["factionA", "factionB", "factionC"]));
        const aDef = definitionForFaction(base, "factionA");
        expect(aDef.name).toBe(expectedName);
        expect(aDef.factionOverrides).toBeUndefined();
        expect(aDef.buildTime).toBeGreaterThan(0);
        expect(aDef.sight).toBeGreaterThan(0);
        expect(aDef.tooltip?.role).toBeTruthy();
        for (const u of trains) expect(aDef.trains).toContain(u);
        if (tier === 1) {
            for (const r of TIER_1_ONLY_RESOURCES) expect(aDef.costs[r] ?? 0).toBe(0);
        }
        expect(aDef.costs.plastics ?? 0).toBe(0);
        expect(aDef.costs.helium ?? 0).toBe(0);
    });

    test("petrochem, substation, pylon, and trade-depot preserve contract fields", () => {
        expect(buildings.get("substation").powerRange).toBe(8);
        expect(buildings.get("pylon").buildMenu).toBe(false);
        expect(buildings.get("farm").buildDistance).toBe(40);
        expect(buildings.get("petrochem").unlocks).toHaveLength(6);
        expect(buildings.get("trade-depot").powerRequired).toBeGreaterThan(0);
        expect(buildings.get("trade-depot").costs.food).toBeGreaterThan(0);
        expect(buildings.get("trade-depot").costs.concrete).toBeGreaterThan(0);
        expect(buildings.get("trade-depot").costs.steel).toBeGreaterThan(0);
        expect(buildings.get("trade-depot").effects?.autoTrade).toBe(true);
    });
});
