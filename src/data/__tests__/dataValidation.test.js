import fs from "fs";
import path from "path";
import { validateSchema, typeOf } from "../schemaValidator.js";
import {
    DATA_SCHEMAS,
    SCHEMA_FILES,
    DataValidationError,
    formatDataError,
    resolveWeapons,
    validateGameData
} from "../dataValidation.js";
import { DATA_FILES, normalizeDefinitions } from "../gameData.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const loadAll = () => Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));

/** Run `mutate` on a fresh copy of the real data and return the formatted errors. */
function errorsAfter(mutate) {
    const raw = loadAll();
    mutate(raw);
    return validateGameData(raw).map(formatDataError);
}

describe("schemaValidator", () => {
    test("typeOf names JSON types", () => {
        expect(typeOf(null)).toBe("null");
        expect(typeOf([])).toBe("array");
        expect(typeOf(3)).toBe("integer");
        expect(typeOf(3.5)).toBe("number");
        expect(typeOf("x")).toBe("string");
        expect(typeOf({})).toBe("object");
    });

    test("checks types, ranges, enums, required and unknown fields", () => {
        const schema = {
            type: "object",
            required: ["a", "b"],
            additionalProperties: false,
            properties: {
                a: { type: "integer", minimum: 1 },
                b: { enum: ["x", "y"] },
                c: { type: "array", minItems: 1, uniqueItems: true, items: { type: "string" } }
            }
        };
        expect(validateSchema({ a: 2, b: "x", _note: "ignored" }, schema)).toEqual([]);
        const errors = validateSchema({ a: 0.5, c: ["p", "p", 3], d: 1 }, schema);
        const text = errors.map((e) => `${e.path} ${e.message}`);
        expect(text).toEqual(expect.arrayContaining([
            "b is missing (required)",
            "a must be a whole number, got number 0.5",
            'c lists "p" more than once',
            "c[2] must be a string, got integer 3",
            expect.stringMatching(/^d is not a known field \(known: a, b, c\)$/)
        ]));
    });

    test("x-ref checks ids against known collections", () => {
        const schema = { type: "string", "x-ref": "weapons" };
        const refs = { weapons: new Set(["gun"]) };
        expect(validateSchema("gun", schema, { refs })).toEqual([]);
        expect(validateSchema("laser", schema, { refs, path: "tank.weapon" })).toEqual([
            { path: "tank.weapon", message: 'refers to unknown weapons id "laser" (known: gun)' }
        ]);
    });
});

describe("schemas", () => {
    test("one schema per data file: unit, building, weapon, warhead, armour, faction, rules", () => {
        expect([...SCHEMA_FILES].sort()).toEqual([...DATA_FILES].sort());
        for (const { schema } of Object.values(DATA_SCHEMAS)) {
            expect(schema.$schema).toMatch(/json-schema\.org/);
            expect(schema.type).toBe("object");
        }
    });
});

describe("validateGameData", () => {
    test("the shipped data files are valid", () => {
        expect(validateGameData(loadAll()).map(formatDataError)).toEqual([]);
    });

    test.each([
        ["a missing required field", (d) => { delete d.units["main-tank"].health; },
            "units.json: main-tank.health is missing (required)"],
        ["a wrong type", (d) => { d.units.rifle.cost = "cheap"; },
            'units.json: rifle.cost must be a whole number, got string "cheap"'],
        ["a negative number", (d) => { d.units.rifle.speed = -1; },
            "units.json: rifle.speed must be at least 0, got -1"],
        ["an unknown unit class", (d) => { d.units.rifle.class = "robot"; },
            'units.json: rifle.class must be one of "infantry", "vehicle", "air", got "robot"'],
        ["a misspelt field", (d) => { d.units.rifle.helth = 5; },
            /^units\.json: rifle\.helth is not a known field \(known: name, class, /],
        ["an unknown weapon id", (d) => { d.units["main-tank"].weapon = "laser"; },
            /^units\.json: main-tank\.weapon refers to unknown weapons id "laser" \(known: /],
        ["an unknown armour id", (d) => { d.buildings.hq.armour = "paper"; },
            /^buildings\.json: hq\.armour refers to unknown armour id "paper"/],
        ["an unknown faction id", (d) => { d.units.rifle.factions = ["factionZ"]; },
            /^units\.json: rifle\.factions\[0\] refers to unknown factions id "factionZ"/],
        ["an empty factions list", (d) => { d.units.rifle.factions = []; },
            "units.json: rifle.factions must have at least 1 item, got 0"],
        ["a building footprint of 0", (d) => { d.buildings.hq.width = 0; },
            "buildings.json: hq.width must be at least 1, got 0"],
        ["a weapon with zero reload", (d) => { d.weapons.rifle.reload = 0; },
            "weapons.json: rifle.reload must be more than 0, got 0"],
        ["a weapon target that does not exist", (d) => { d.weapons.rifle.targets = ["space"]; },
            'weapons.json: rifle.targets[0] must be one of "ground", "air", got "space"'],
        ["a versus entry for an unknown armour", (d) => { d.weapons.rocket.versus.paper = 2; },
            /^weapons\.json: rocket\.versus\.paper key refers to unknown armour id "paper"/],
        ["a negative versus multiplier", (d) => { d.weapons.rocket.versus.heavy = -1; },
            "weapons.json: rocket.versus.heavy must be at least 0, got -1"],
        ["a bad faction colour", (d) => { d.factions.factionA.color = "blue"; },
            'factions.json: factionA.color must match ^#[0-9a-fA-F]{6}$, got "blue"'],
        ["a missing armour name", (d) => { delete d.armour.light.name; },
            "armour.json: light.name is missing (required)"],
        ["a tile size out of range", (d) => { d.rules.tileSize = 2; },
            "rules.json: tileSize must be at least 8, got 2"],
        ["a wrong resource id", (d) => { d.rules.resource.id = "gold"; },
            'rules.json: resource.id must be "resource", got "gold"'],
        ["an unknown resource in unit costs", (d) => { d.units.rifle.costs.wood = 2; },
            /^units\.json: rifle\.costs\.wood is not a known field \(known: food, concrete, steel, diesel, copper, crystal, plastics, helium, dirty-energy, clean-energy\)$/],
        ["a negative resource cost on a building", (d) => { d.buildings.hq.costs.concrete = -1; },
            "buildings.json: hq.costs.concrete must be at least 0, got -1"],
        ["missing startingResources entry", (d) => { delete d.rules.startingResources.food; },
            "rules.json: startingResources.food is missing (required)"],
        ["a wrong id in rules.resources", (d) => { d.rules.resources.crystal.id = "tiberium"; },
            'rules.json: resources.crystal.id must be "crystal", got "tiberium"'],
        ["a bad definition id", (d) => { d.units["Main Tank"] = d.units["main-tank"]; },
            /^units\.json: Main Tank is not a valid id/],
        ["an unknown prerequisite", (d) => { d.units.rifle.prerequisites = ["castle"]; },
            /^units\.json: rifle\.prerequisites\[0\] refers to unknown buildings id "castle"/],
        ["a missing file", (d) => { delete d.weapons; },
            "weapons.json: file is missing"],
        ["a file that is a list", (d) => { d.armour = []; },
            "armour.json: must be a JSON object, got array"],
        ["an empty collection", (d) => { d.factions = { _note: "x" }; },
            "factions.json: has no entries"]
    ])("reports %s clearly", (_label, mutate, expected) => {
        const errors = errorsAfter(mutate);
        expect(errors).toEqual(expect.arrayContaining([
            typeof expected === "string" ? expected : expect.stringMatching(expected)
        ]));
    });

    test("DataValidationError lists every problem", () => {
        const errors = validateGameData({ ...loadAll(), weapons: undefined });
        const error = new DataValidationError(errors);
        expect(error.name).toBe("DataValidationError");
        expect(error.message).toMatch(/^Game data has \d+ problems?:\n/);
        expect(error.message).toContain("weapons.json: file is missing");
    });
});

describe("resolveWeapons", () => {
    test("copies weapon stats onto armed definitions and zeroes unarmed ones", () => {
        const weapons = normalizeDefinitions({ gun: { damage: 10, range: 4, reload: 0.5 } });
        const defs = normalizeDefinitions({ tank: { weapon: "gun" }, truck: { weapon: null } });
        const out = resolveWeapons(defs, weapons);
        expect(out.get("tank")).toMatchObject({ damage: 10, range: 4, attackSpeed: 2 });
        expect(out.get("truck")).toMatchObject({ damage: 0, range: 0, attackSpeed: 0 });
        expect(defs.get("tank").damage).toBeUndefined();
    });
});

describe("GameDataLoader validation and reload", () => {
    const fetchFrom = (getRaw) => async (url) => {
        const name = path.basename(url, ".json");
        const raw = getRaw();
        if (!(name in raw)) return { ok: false, status: 404 };
        return { ok: true, json: async () => JSON.parse(JSON.stringify(raw[name])) };
    };

    test("valid data loads with weapon stats resolved", async () => {
        const loader = await new GameDataLoader({ fetchFn: fetchFrom(loadAll) }).loadGameData();
        expect(loader.getUnitInfo("main-tank")).toMatchObject({ weapon: "main-cannon", damage: 30, range: 5 });
        expect(loader.getUnitInfo("harvester").damage).toBe(0);
        expect(loader.getBuildingInfo("turret").damage).toBeGreaterThan(0);
        expect(loader.getWeaponInfo("main-cannon").reload).toBeGreaterThan(0);
        expect(loader.getArmourInfo("heavy").name).toBeTruthy();
    });

    test("broken data fails startup with a DataValidationError", async () => {
        const raw = loadAll();
        raw.units.rifle.cost = -5;
        const loader = new GameDataLoader({ fetchFn: fetchFrom(() => raw) });
        await expect(loader.loadGameData()).rejects.toMatchObject({
            name: "DataValidationError",
            message: expect.stringContaining("units.json: rifle.cost must be at least 0, got -5")
        });
        expect(loader.loaded).toBe(false);
    });

    test("invalid JSON names the file", async () => {
        const fetchFn = async (url) => ({
            ok: true,
            json: async () => {
                if (url.endsWith("/units.json")) throw new SyntaxError("Unexpected token }");
                return readData(path.basename(url, ".json"));
            }
        });
        await expect(new GameDataLoader({ fetchFn }).loadGameData()).rejects.toThrow(/units\.json is not valid JSON/);
    });

    test("reload swaps in valid data and keeps old data when the new data is broken", async () => {
        let raw = loadAll();
        const loader = await new GameDataLoader({ fetchFn: fetchFrom(() => raw) }).loadGameData();
        const listener = jest.fn();
        loader.onReload(listener);

        raw = loadAll();
        raw.units.rifle.cost = 150;
        await expect(loader.reload()).resolves.toEqual({ ok: true });
        expect(loader.getUnitInfo("rifle").cost).toBe(150);
        expect(listener).toHaveBeenCalledTimes(1);

        raw = loadAll();
        raw.units.rifle.cost = "free";
        const result = await loader.reload();
        expect(result.ok).toBe(false);
        expect(result.error.message).toContain('units.json: rifle.cost must be a whole number, got string "free"');
        expect(loader.getUnitInfo("rifle").cost).toBe(150);
        expect(listener).toHaveBeenCalledTimes(1);
    });
});
