import fs from "fs";
import path from "path";
import { canTarget, fireRate, flightTime, isInWeaponRange, weaponFieldErrors } from "../weapons.js";
import { formatDataError, resolveWeapons, validateGameData } from "../../../data/dataValidation.js";
import { DATA_FILES, normalizeDefinitions } from "../../../data/gameData.js";
import { WEAPON_EFFECTS } from "../../../theme/art.js";
import { CombatComponent } from "../../Component.js";

const DATA_DIR = path.resolve(__dirname, "../../../../public/assets/data");
const loadAll = () => Object.fromEntries(DATA_FILES.map((name) =>
    [name, JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"))]));

const weapons = normalizeDefinitions(loadAll().weapons);

describe("weapon schema", () => {
    test.each([
        ["a missing minimum range", (w) => { delete w.minRange; }, "rifle.minRange is missing (required)"],
        ["a negative minimum range", (w) => { w.minRange = -1; }, "rifle.minRange must be at least 0, got -1"],
        ["a minimum range that leaves nothing to hit", (w) => { w.minRange = w.range; }, "rifle.minRange must be less than range (3), got 3"],
        ["an unknown projectile", (w) => { w.projectile.type = "psychic"; }, "rifle.projectile.type must be one of \"instant\", \"ballistic\", \"homing\", got \"psychic\""],
        ["a shell without a speed", (w) => { w.projectile = { type: "ballistic" }; }, "rifle.projectile.speed is missing (required for a ballistic weapon)"],
        ["a missile without a speed", (w) => { w.projectile = { type: "homing" }; }, "rifle.projectile.speed is missing (required for a homing weapon)"],
        ["a shell that never moves", (w) => { w.projectile = { type: "ballistic", speed: 0 }; }, "rifle.projectile.speed must be more than 0, got 0"],
        ["an instant weapon with a speed", (w) => { w.projectile.speed = 5; }, "rifle.projectile.speed must be left out for an instant weapon"],
        ["a missing splash", (w) => { delete w.splash; }, "rifle.splash is missing (required)"],
        ["a splash without a radius", (w) => { w.splash = { edgeDamage: 0.5 }; }, "rifle.splash.radius is missing (required)"],
        ["a splash that grows outwards", (w) => { w.splash = { radius: 1, edgeDamage: 1.5 }; }, "rifle.splash.edgeDamage must be at most 1, got 1.5"]
    ])("reports %s", (_label, mutate, expected) => {
        const raw = loadAll();
        mutate(raw.weapons.rifle);
        expect(validateGameData(raw).map(formatDataError)).toContain(`weapons.json: ${expected}`);
    });

    test("a broken entry is reported by the schema without crashing the field rules", () => {
        expect(weaponFieldErrors(null)).toEqual([]);
        expect(weaponFieldErrors({ projectile: null })).toEqual([]);
    });

    test("shipped projectiles match the approved effects (DS16)", () => {
        const kinds = { tracer: "instant", burst: "instant", arc: "instant", beam: "instant", shell: "ballistic", lob: "ballistic", drop: "ballistic", rocket: "homing" };
        const drawn = [...weapons.values()].filter(({ id }) => WEAPON_EFFECTS[id]);
        expect(drawn.length).toBeGreaterThan(10);
        for (const { id, projectile } of drawn) {
            expect([id, projectile.type]).toEqual([id, kinds[WEAPON_EFFECTS[id].projectile]]);
        }
    });
});

describe("weapon rules", () => {
    const howitzer = {
        range: 8, minRange: 3, reload: 4, targets: ["ground"], projectile: { type: "ballistic", speed: 2 }
    };

    test("fire rate is shots per second", () => {
        expect(fireRate(howitzer)).toBe(0.25);
    });

    test("range includes both limits and excludes targets that are too close", () => {
        expect([2.9, 3, 8, 8.1].map((d) => isInWeaponRange(howitzer, d))).toEqual([false, true, true, false]);
    });

    test("weapons only target their own layers", () => {
        expect([canTarget(howitzer, "ground"), canTarget(howitzer, "air")]).toEqual([true, false]);
    });

    test("flight time follows distance and speed; instant weapons take none", () => {
        expect(flightTime(howitzer, 6)).toBe(3);
        expect(flightTime({ projectile: { type: "instant" } }, 6)).toBe(0);
    });
});

describe("weapons on entities", () => {
    const units = resolveWeapons(normalizeDefinitions(loadAll().units), weapons);
    const combatOf = (id) => new CombatComponent(1, 1, 1, units.get(id).weaponInfo);

    test("resolved definitions carry the whole weapon", () => {
        expect(units.get("artillery").weaponInfo).toBe(weapons.get("artillery-shell"));
        expect(units.get("harvester").weaponInfo).toBeNull();
    });

    test("a tank attacks ground, an anti-air vehicle attacks air, rocket infantry attacks both", () => {
        expect(combatOf("main-tank")).toMatchObject({ canAttackGround: true, canAttackAir: false });
        expect(combatOf("aa")).toMatchObject({ canAttackGround: false, canAttackAir: true });
        expect(combatOf("rocket")).toMatchObject({ canAttackGround: true, canAttackAir: true });
    });
});
