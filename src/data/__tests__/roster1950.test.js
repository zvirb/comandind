import fs from "fs";
import path from "path";
import { UNIT_SPECS } from "../../../scripts/art/unitCatalog.js";
import { BUILDING_SPECS, spriteJsonForBuilding } from "../../../scripts/art/buildingCatalog.js";
import { ROSTER_1950 } from "../roster1950.js";
import { matchSpriteIds } from "../gameData.js";

const read = (name) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../../../public/assets/data/${name}.json`), "utf8"));

test.each(Object.keys(ROSTER_1950))("faction %s: every 1950s unit and building can be drawn and stands in for at most one shared one", (prefix) => {
    const { units, buildings } = ROSTER_1950[prefix];
    for (const { like } of Object.values(units)) expect(UNIT_SPECS[like]).toBeDefined();
    for (const id of Object.keys(buildings)) expect(spriteJsonForBuilding(`${prefix}-1950-${id}`).size[0]).toBeGreaterThan(0);
    for (const [entries, known] of [[units, read("units")], [buildings, read("buildings")]]) {
        const covers = Object.values(entries).map((entry) => entry.covers).filter(Boolean);
        expect(new Set(covers).size).toBe(covers.length);
        for (const role of covers) expect(known[role]).toBeDefined();
    }
    for (const { covers, width, height } of Object.values(buildings)) {
        if (covers) expect(read("buildings")[covers]).toMatchObject({ width, height });
    }
});

test("headquarters and factory keep the 5x5 tiles Markus chose", () => {
    for (const { buildings } of Object.values(ROSTER_1950)) {
        const covered = Object.values(buildings).map(({ covers }) => covers);
        expect(covered).toEqual(expect.arrayContaining(["hq", "factory", "refinery", "repair"]));
    }
    expect(BUILDING_SPECS.hq).toMatchObject({ width: 5, height: 5 });
});

test("a match looks for the faction's own 1950s drawing first and for the 2050 one last", () => {
    expect(matchSpriteIds("factionB", "main-tank")).toEqual(["b-1950-salvaged-tank", "b-1950-main-tank", "b-main-tank"]);
    expect(matchSpriteIds("factionA", "light-tank")).toEqual(["a-1950-light-tank", "a-light-tank"]);
    expect(matchSpriteIds("factionC", "builder")).toEqual(["c-1950-builder", "c-builder"]);
    expect(matchSpriteIds("factionA", "hq")[0]).toBe("a-1950-command-post");
    expect(matchSpriteIds("neutral", "visceroid")).toEqual(["n-1950-visceroid", "n-visceroid"]);
});
