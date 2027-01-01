import fs from "fs";
import path from "path";
import * as PIXI from "pixi.js";
import { World } from "../World.js";
import { EntityFactory } from "../EntityFactory.js";
import { normalizeDefinitions, otherSideSpriteIds, standInShape, wantsPlainPlaceholders } from "../../data/gameData.js";
import { matchArtIds } from "../../data/matchArt.js";
import { LINE_PIECE_IDS, missingDrawings, missingDrawingsMarkdown, rowsBySprite } from "../../data/missingDrawings.js";

const root = path.resolve(__dirname, "../../..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const units = normalizeDefinitions(read("public/assets/data/units.json"));
const buildings = normalizeDefinitions(read("public/assets/data/buildings.json"));
const drawnNow = () => new Set(["units", "buildings"].flatMap((group) => fs.readdirSync(path.join(root, "art", group))));
const rows = rowsBySprite(read("docs/work-queue/tasks.json").tasks);

function stubGameData() {
    const calls = { plain: [], standIn: [] };
    return {
        calls,
        getUnitInfo: (id) => ({ "tank": { id: "tank", class: "vehicle", size: { length: 1, width: 0.7 } } })[id] || null,
        getBuildingInfo: (id) => ({ depot: { id: "depot", width: 3, height: 2 } })[id] || null,
        getTileSize: () => 24,
        getFactionColor: () => 0x3b82f6,
        getPlaceholderTexture: (...args) => {
            calls.plain.push(args);
            return PIXI.Texture.EMPTY;
        },
        getStandInTexture: (...args) => {
            calls.standIn.push(args);
            return PIXI.Texture.EMPTY;
        }
    };
}

describe("stand-ins instead of plain named squares (B31)", () => {
    test("a match gives everything without a drawing a stand-in, never the plain square", () => {
        const data = stubGameData();
        const factory = new EntityFactory(new World(), data, null, { plainPlaceholders: false });
        factory.createDisplayObject("unit", "tank", "factionA", 0x123456);
        factory.createDisplayObject("building", "depot", "factionB");
        expect(data.calls.plain).toEqual([]);
        expect(data.calls.standIn.map(([kind, id, faction, color]) => [kind, id, faction, color]))
            .toEqual([["unit", "tank", "factionA", 0x123456], ["building", "depot", "factionB", 0x3b82f6]]);
        expect(data.calls.standIn[1][4]).toEqual({ id: "depot", width: 3, height: 2 });
    });

    test("debug pages keep the plain square with the name", () => {
        const data = stubGameData();
        new EntityFactory(new World(), data, null, { plainPlaceholders: true }).createDisplayObject("unit", "tank", "factionA");
        expect(data.calls.plain).toHaveLength(1);
        expect(data.calls.standIn).toHaveLength(0);
        expect(wantsPlainPlaceholders("?debug=sprites")).toBe(true);
        expect(wantsPlainPlaceholders("?debug=ui")).toBe(true);
        expect(wantsPlainPlaceholders("?debug=1")).toBe(false);
        expect(wantsPlainPlaceholders("?seed=4")).toBe(false);
    });

    test("another side's drawing comes before the stand-in, with this side's team colour", () => {
        expect(otherSideSpriteIds("factionA", "light-tank")).toEqual(["b-1950-light-tank", "b-light-tank", "c-1950-light-tank", "c-light-tank"]);
        expect(otherSideSpriteIds("neutral", "light-tank")).toEqual([]);
        const create = jest.fn(() => ({ gotoAndStop: () => {} }));
        const atlas = { getSpriteConfig: (id) => (id === "c-light-tank" ? {} : null), createAnimatedSprite: create };
        const data = stubGameData();
        new EntityFactory(new World(), data, atlas, { plainPlaceholders: false }).createDisplayObject("unit", "light-tank", "factionA", 0xabcdef);
        expect(create).toHaveBeenCalledWith("c-light-tank", "idle", { teamColor: 0xabcdef });
        expect(data.calls.standIn).toHaveLength(0);
        // …and a match loads it
        const def = { id: "light-tank", factions: ["factionA"] };
        expect(matchArtIds(["c-light-tank"], { factions: ["factionA"], defs: [def, { id: "hq", width: 2, factions: ["factionA"] }] }).has("c-light-tank")).toBe(true);
    });

    test("each kind has a stand-in of its own size and shape", () => {
        expect(standInShape("building", { id: "depot", width: 3, height: 2 }, 24)).toEqual({ form: "site", width: 72, height: 48 });
        expect(standInShape("building", { id: "pylon", width: 1, height: 1 }, 24).form).toBe("mast");
        expect(standInShape("building", { id: "searchlight-tower", width: 1, height: 1 }, 24).form).toBe("mast");
        expect(standInShape("building", { id: "pillbox", width: 1, height: 1 }, 24).form).toBe("site");
        expect(standInShape("unit", { class: "vehicle", size: { length: 1.5, width: 1 } }, 24)).toEqual({ form: "vehicle", width: 36, height: 24 });
        expect(standInShape("unit", { class: "vehicle", movementClass: "naval", size: { length: 3, width: 1 } }, 24).form).toBe("boat");
        expect(standInShape("unit", { class: "infantry" }, 24).form).toBe("soldier");
        expect(standInShape("unit", { class: "air" }, 24).form).toBe("aircraft");
    });
});

describe("the list of what has no drawing of its own (B31)", () => {
    test("everything a match can show without its own drawing is on a row that draws it", () => {
        const list = missingDrawings({ units, buildings, drawn: drawnNow(), rows });
        expect(list.filter((item) => !item.row)).toEqual([]);
        expect(list.some((item) => LINE_PIECE_IDS.has(item.id))).toBe(false);
        const page = missingDrawingsMarkdown(list);
        expect(page).toContain(`${list.length} missing`);
    });

    test("a drawing taken away shows up in the list, with the other side's drawing and its row", () => {
        const drawn = drawnNow();
        const before = missingDrawings({ units, buildings, drawn, rows });
        expect(before.some((item) => item.faction === "factionA" && item.id === "light-tank")).toBe(false);
        for (const id of ["a-1950-light-tank", "a-light-tank"]) drawn.delete(id);
        const after = missingDrawings({ units, buildings, drawn, rows });
        const tank = after.find((item) => item.faction === "factionA" && item.id === "light-tank");
        expect(tank).toMatchObject({ kind: "unit", row: expect.stringMatching(/^GA-/) });
        expect(tank.shows).toMatch(/another side's drawing \([bc]-/);
    });

    test("rows are found by the sprite ids they register", () => {
        const found = rowsBySprite([
            { id: "GX-1", prompt: "Register frames under sprite id `a-thing` via npm run atlas; like `a-other`" },
            { id: "GX-2", prompt: "Draws `a-other` and `b-thing`." }
        ]);
        expect(Object.fromEntries(found)).toEqual({ "a-thing": "GX-1", "a-other": "GX-1", "b-thing": "GX-2" });
    });
});
