import fs from "fs";
import path from "path";
import { damageAgainst, resolveWarheads } from "../damage.js";
import { formatDataError, resolveWeapons, validateGameData } from "../../../data/dataValidation.js";
import { DATA_FILES, normalizeDefinitions } from "../../../data/gameData.js";
import { CombatComponent, HealthComponent } from "../../Component.js";
import { CombatSystem } from "../../System.js";
import { World } from "../../World.js";

const DATA_DIR = path.resolve(__dirname, "../../../../public/assets/data");
const loadAll = () => Object.fromEntries(DATA_FILES.map((name) =>
    [name, JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"))]));

const raw = loadAll();
const weapons = resolveWarheads(normalizeDefinitions(raw.weapons), normalizeDefinitions(raw.warheads));
const units = resolveWeapons(normalizeDefinitions(raw.units), weapons);
const buildings = normalizeDefinitions(raw.buildings);

describe("damage matrix", () => {
    // docs/design-system/unit-roles-balance.md, section 2. null: the weapon cannot hit that layer.
    test.each([
        ["rifle", 1.25, 0.5, 0.2, null, 0.2],
        ["machine-gun", 1.25, 0.5, 0.2, null, 0.2],
        ["light-gun", 1, 1, 0.45, null, 0.5],
        ["rocket", 0.35, 1, 1.3, 0.9, 0.9],
        ["light-cannon", 0.5, 1.15, 0.85, null, 0.8],
        ["main-cannon", 0.45, 1, 1.25, null, 1],
        ["heavy-cannon", 0.7, 1.1, 1.35, null, 1.25],
        ["artillery-shell", 1.3, 1, 0.8, null, 1.25],
        ["flak", null, null, null, 1.35, null],
        ["aa-missile", null, null, null, 1.35, null],
        ["air-missile", 0.9, 1.15, 1.3, null, 1.25],
        ["bomb", 0.9, 1.15, 1.3, null, 1.25],
        ["turret-gun", 0.8, 1.15, 1, null, null]
    ])("%s has the approved DS20 values", (id, none, light, heavy, aircraft, wood) => {
        const expected = Object.entries({ none, light, heavy, aircraft, wood }).filter(([, value]) => value !== null);
        expect(weapons.get(id).versus).toMatchObject(Object.fromEntries(expected));
    });

    test("a weapon's own value replaces only that value of its warhead", () => {
        const resolved = resolveWarheads(
            new Map([["gun", { warhead: "shot", versus: { heavy: 2 } }]]),
            new Map([["shot", { versus: { none: 1, heavy: 0.5 } }]])
        );
        expect(resolved.get("gun").versus).toEqual({ none: 1, heavy: 2 });
    });

    test("damage is the weapon's damage times the armour value, in whole points", () => {
        const gun = { damage: 30, versus: { none: 0.45, heavy: 1.25, concrete: 0.01, aircraft: 0 } };
        expect(["none", "heavy", "concrete", "aircraft"].map((armour) => damageAgainst(gun, armour))).toEqual([14, 38, 1, 0]);
    });

    test("the counters hold: rifles beat infantry, cannons beat tanks, artillery beats walls", () => {
        const hit = (weapon, target) => damageAgainst(weapons.get(weapon), target.armour) / weapons.get(weapon).damage;
        const [infantry, tank, wall, ship] = [units.get("rifle"), units.get("main-tank"), buildings.get("wall"), units.get("gunboat")];
        expect(hit("rifle", infantry)).toBeGreaterThan(hit("main-cannon", infantry));
        expect(hit("main-cannon", tank)).toBeGreaterThan(hit("rifle", tank));
        expect(hit("artillery-shell", wall)).toBeGreaterThan(hit("main-cannon", wall));
        expect(ship.armour).toBe("naval");
        expect(hit("gunboat-gun", ship)).toBeGreaterThan(hit("rifle", ship));
    });

    test("every warhead defines a positive multiplier against naval armour (NV01)", () => {
        for (const [id, wh] of normalizeDefinitions(raw.warheads)) {
            expect(typeof wh.versus.naval).toBe("number");
            expect(wh.versus.naval).toBeGreaterThan(0);
            expect(id).toBeTruthy();
        }
    });
});

describe("damage data", () => {
    test.each([
        ["a warhead without a value for an armour class", (d) => { delete d.warheads.laser.versus.heavy; },
            "warheads.json: laser.versus.heavy is missing (every armour class needs a value)"],
        ["a new armour class that no warhead knows", (d) => { d.armour.ice = { name: "Ice" }; },
            "warheads.json: chem.versus.ice is missing (every armour class needs a value)"],
        ["a weapon without a warhead", (d) => { delete d.weapons.rifle.warhead; },
            "weapons.json: rifle.warhead is missing (required)"]
    ])("reports %s", (_label, mutate, expected) => {
        const data = loadAll();
        mutate(data);
        expect(validateGameData(data).map(formatDataError)).toContain(expected);
    });

    test("an unknown warhead is reported", () => {
        const data = loadAll();
        data.weapons.rifle.warhead = "harsh-words";
        expect(validateGameData(data).map(formatDataError)).toEqual([
            expect.stringMatching(/^weapons\.json: rifle\.warhead refers to unknown warheads id "harsh-words"/)
        ]);
    });
});

describe("damage in a fight", () => {
    test("a tank shell takes more from a tank than from infantry", () => {
        const world = new World();
        const shoot = (targetId) => {
            const { damage, range, attackSpeed, weaponInfo } = units.get("main-tank");
            const attacker = world.createEntity();
            attacker.addComponent(new CombatComponent(damage, range, attackSpeed, weaponInfo));
            const target = world.createEntity();
            const health = new HealthComponent(100, units.get(targetId).armour);
            target.addComponent(health);
            new CombatSystem(world).performAttack(attacker, target);
            return 100 - health.currentHealth;
        };
        expect([shoot("main-tank"), shoot("rifle")]).toEqual([38, 14]);
    });
});
