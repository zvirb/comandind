import fs from "fs";
import path from "path";
import {
    FACTION_IDS,
    RESOURCE_ID,
    DATA_FILES,
    normalizeDefinitions,
    definitionsForFaction,
    parseColor,
    colorToHex,
    spriteIdFor,
    placeholderShape,
    placeholderLayout,
    placeholderKey
} from "../gameData.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { rosterForFaction, coveredIdOf } from "../capabilities.js";

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));

// Roster role ids from docs/work-queue/queue_data.py (UNITS / BUILDINGS).
const UNIT_ROLES = ["builder", "harvester", "food-harvester", "mobile-mine", "mine-truck", "supply-truck", "rifle", "rocket", "engineer", "scout", "apc",
    "light-tank", "main-tank", "artillery", "aa", "special-1", "special-2", "air", "heavy-tank", "bomber",
    "train", "oil-rig", "oil-tanker", "cargo-truck", "gunboat", "landing-craft", "frigate", "cruiser", "aircraft-carrier", "container-ship"];
const NEUTRAL_UNIT_ROLES = ["civilian", "visceroid", "visceroid-large"];
const BUILDING_ROLES = ["hq", "power", "power-adv", "refinery", "barracks", "factory", "radar",
    "repair", "tech", "turret", "aa-site", "wall", "airfield", "superweapon", "farm", "substation", "pylon",
    "rail-station", "rail", "pipe", "sea-cable", "sea-pipe", "naval-yard", "pier", "container-quay", "supply-depot", "petrochem", "trade-depot"];

describe("sizes on the map", () => {
    test("the data and the map agree on the size of a tile", () => {
        expect(readData("rules").tileSize).toBe(DEFAULT_TILE_SIZE);
    });

    test("the HQ and factory are 5x5 tiles and the refinery 4x4 (Q56), drawn at map scale", () => {
        const buildings = readData("buildings");
        for (const [id, tiles] of [["hq", 5], ["factory", 5], ["refinery", 4]]) {
            const shape = placeholderShape("building", buildings[id], 0, readData("rules").tileSize);
            expect([id, shape.width, shape.height]).toEqual([id, tiles * DEFAULT_TILE_SIZE, tiles * DEFAULT_TILE_SIZE]);
        }
    });
});

describe("normalizeDefinitions", () => {
    test("adds ids and skips metadata keys", () => {
        const defs = normalizeDefinitions({ _note: "x", "main-tank": { cost: 1 }, bad: null });
        expect([...defs.keys()]).toEqual(["main-tank"]);
        expect(defs.get("main-tank")).toEqual({ cost: 1, id: "main-tank" });
    });

    test("returns an empty map for non-objects", () => {
        expect(normalizeDefinitions(null).size).toBe(0);
        expect(normalizeDefinitions([1, 2]).size).toBe(0);
    });
});

describe("definitionsForFaction", () => {
    test("filters by factions list; missing list means everyone", () => {
        const defs = normalizeDefinitions({
            a: { factions: ["factionA"] },
            b: { factions: ["factionB"] },
            shared: {}
        });
        expect(definitionsForFaction(defs, "factionA").map(d => d.id)).toEqual(["a", "shared"]);
        expect(definitionsForFaction(defs, "factionB").map(d => d.id)).toEqual(["b", "shared"]);
    });
});

describe("colours and ids", () => {
    test("parseColor handles hex strings, numbers and junk", () => {
        expect(parseColor("#3b82f6")).toBe(0x3b82f6);
        expect(parseColor("ef4444")).toBe(0xef4444);
        expect(parseColor(0x123456)).toBe(0x123456);
        expect(parseColor("red", 7)).toBe(7);
        expect(parseColor(undefined, 7)).toBe(7);
    });

    test("colorToHex round-trips", () => {
        expect(colorToHex(0x00ff0a)).toBe("#00ff0a");
        expect(parseColor(colorToHex(0xabcdef))).toBe(0xabcdef);
    });

    test("spriteIdFor follows the graphics-row convention", () => {
        expect(spriteIdFor("factionA", "main-tank")).toBe("a-main-tank");
        expect(spriteIdFor("factionB", "hq")).toBe("b-hq");
        expect(spriteIdFor("factionC", "harvester")).toBe("c-harvester");
        expect(spriteIdFor("neutral", RESOURCE_ID)).toBe("n-resource");
    });

    test("placeholderKey is unique per kind, id and faction", () => {
        expect(placeholderKey("unit", "apc", "factionA")).not.toBe(placeholderKey("unit", "apc", "factionB"));
        expect(placeholderKey("resource", RESOURCE_ID)).toBe("placeholder:resource:resource:neutral");
    });
});

describe("placeholderShape", () => {
    test("shape depends on unit class", () => {
        expect(placeholderShape("unit", { id: "rifle", class: "infantry" }).shape).toBe("circle");
        expect(placeholderShape("unit", { id: "air", class: "air" }).shape).toBe("triangle");
        expect(placeholderShape("unit", { id: "main-tank", class: "vehicle" }).shape).toBe("rect");
        expect(placeholderShape("resource", { id: RESOURCE_ID }).shape).toBe("diamond");
    });

    test("buildings are sized by footprint and tile size", () => {
        const s = placeholderShape("building", { id: "hq", width: 3, height: 2 }, 0xff0000, 24);
        expect(s).toEqual({ shape: "rect", width: 72, height: 48, color: 0xff0000, label: "hq" });
    });

    test("missing footprint falls back to one tile", () => {
        const s = placeholderShape("building", { id: "x" }, 0, 10);
        expect([s.width, s.height]).toEqual([10, 10]);
    });
});

describe("placeholderLayout", () => {
    test("a label that fits goes in the middle of the shape", () => {
        expect(placeholderLayout({ width: 72, height: 48 }, 20, 8)).toEqual({ width: 72, height: 48, labelX: 36, labelY: 24 });
    });

    test("a label that does not fit goes below, with the shape still centred", () => {
        const layout = placeholderLayout({ width: 22, height: 16 }, 35.5, 8);
        expect(layout.width).toBe(38);
        expect(layout.labelY - 4).toBeGreaterThanOrEqual((layout.height + 16) / 2);
        expect(layout.labelY + 4).toBeLessThanOrEqual(layout.height);
    });
});

describe("public/assets/data placeholder files", () => {
    test("units include all shared roster role ids", () => {
        const units = normalizeDefinitions(readData("units"));
        expect([...units.keys()]).toEqual(expect.arrayContaining([...UNIT_ROLES, ...NEUTRAL_UNIT_ROLES]));
        for (const unit of units.values()) {
            expect(typeof unit.name).toBe("string");
            if (NEUTRAL_UNIT_ROLES.includes(unit.id)) {
                expect(unit.cost).toBe(0);
                expect(unit.factions).toEqual(["neutral"]);
            } else {
                expect(unit.cost).toBeGreaterThan(0);
            }
            expect(unit.health).toBeGreaterThan(0);
            expect(["infantry", "vehicle", "air"]).toContain(unit.class);
        }
    });

    test("buildings include all shared roster role ids with valid footprints", () => {
        const buildings = normalizeDefinitions(readData("buildings"));
        expect([...buildings.keys()]).toEqual(expect.arrayContaining(BUILDING_ROLES));
        for (const b of buildings.values()) {
            expect(b.width).toBeGreaterThanOrEqual(1);
            expect(b.height).toBeGreaterThanOrEqual(1);
        }
    });

    test("shared roles are available to all three factions and faction entries use valid faction ids", () => {
        for (const def of normalizeDefinitions(readData("units")).values()) {
            if (NEUTRAL_UNIT_ROLES.includes(def.id)) {
                expect(def.factions).toEqual(["neutral"]);
            } else if (UNIT_ROLES.includes(def.id)) {
                expect(def.factions).toEqual(expect.arrayContaining(FACTION_IDS));
            } else {
                expect(def.factions.length).toBeGreaterThanOrEqual(1);
                for (const f of def.factions) expect(FACTION_IDS).toContain(f);
            }
        }
        for (const def of normalizeDefinitions(readData("buildings")).values()) {
            if (BUILDING_ROLES.includes(def.id)) {
                expect(def.factions).toEqual(expect.arrayContaining(FACTION_IDS));
            } else {
                expect(def.factions.length).toBeGreaterThanOrEqual(1);
                for (const f of def.factions) expect(FACTION_IDS).toContain(f);
            }
        }
    });

    test("factions use placeholder ids and the resource is `resource`", () => {
        const factions = normalizeDefinitions(readData("factions"));
        expect(FACTION_IDS).toEqual(["factionA", "factionB", "factionC"]);
        for (const id of FACTION_IDS) expect(factions.has(id)).toBe(true);
        expect(readData("rules")[RESOURCE_ID].id).toBe(RESOURCE_ID);
    });

    test("NV01 ships and docks match their real water sizes, tiers and naval armour", () => {
        const units = normalizeDefinitions(readData("units"));
        const buildings = normalizeDefinitions(readData("buildings"));
        const expectedShips = [
            ["gunboat", 1, 3, 1, "gunboat-gun"],
            ["landing-craft", 1, 5, 3, "landing-craft-gun"],
            ["frigate", 3, 5, 2, "frigate-gun"],
            ["cruiser", 4, 8, 3, "cruiser-gun"],
            ["aircraft-carrier", 4, 10, 3, "carrier-defence-gun"],
            ["container-ship", 3, 12, 3, null]
        ];
        for (const [id, tier, length, width, weapon] of expectedShips) {
            const ship = units.get(id);
            expect(ship).toBeDefined();
            expect(ship).toMatchObject({
                tier,
                movementClass: "naval",
                armour: "naval",
                prerequisites: ["naval-yard"],
                size: { length, width },
                weapon
            });
        }
        expect(buildings.get("naval-yard")).toMatchObject({
            tier: 1,
            width: 6,
            height: 4,
            prerequisites: ["hq"]
        });
        expect(buildings.get("pier")).toMatchObject({
            tier: 2,
            width: 2,
            height: 6,
            prerequisites: ["naval-yard"]
        });
    });
});

describe("GameDataLoader", () => {
    const fakeFetch = async (url) => {
        const name = path.basename(url, ".json");
        if (!DATA_FILES.includes(name)) return { ok: false, status: 404 };
        return { ok: true, json: async () => readData(name) };
    };

    test("loads data files and answers lookups", async () => {
        const loader = await new GameDataLoader({ fetchFn: fakeFetch }).loadGameData();
        expect(loader.getUnitInfo("main-tank").id).toBe("main-tank");
        expect(loader.getBuildingInfo("hq").width).toBe(5);
        expect(loader.getUnitInfo("nope")).toBeNull();
        const allUnits = normalizeDefinitions(readData("units"));
        for (const faction of FACTION_IDS) {
            const expected = rosterForFaction(allUnits, faction, "units");
            const loadedIds = loader.getUnitsByFaction(faction).map((u) => u.id);
            const coveredRoles = new Set(expected.map((u) => coveredIdOf(u, faction, "units")).filter(Boolean));
            expect(loadedIds).toHaveLength(expected.length);
            for (const role of UNIT_ROLES) {
                expect(loadedIds.includes(role) || coveredRoles.has(role)).toBe(true);
            }
        }
        const colors = FACTION_IDS.map((faction) => loader.getFactionColor(faction));
        expect(new Set(colors).size).toBe(FACTION_IDS.length);
        expect(colors).not.toContain(loader.getFactionColor("neutral"));
        expect(loader.getResourceInfo().id).toBe(RESOURCE_ID);
    });

    test("reports a failed data file", async () => {
        const failing = async () => ({ ok: false, status: 500 });
        await expect(new GameDataLoader({ fetchFn: failing }).loadGameData()).rejects.toThrow(/HTTP 500/);
    });
});
