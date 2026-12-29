/**
 * @jest-environment node
 */
import fs from "node:fs";
import path from "node:path";
import { World } from "../../World.js";
import {
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../Component.js";
import { UnitMovementSystem } from "../../System.js";
import { DayNightSystem } from "../../DayNightSystem.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import { hitOn } from "../targeting.js";
import {
    DEFAULT_SUPPRESSION_RULES,
    InfantrySuppressionSystem,
    applyCrushDamage,
    isSuppressingWeapon,
    resolveProneDamage
} from "../InfantrySuppressionSystem.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { DEFAULT_TILE_SIZE, TileMap } from "../../../map/TileMap.js";
import { createMatchState } from "../../../game/matchState.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { resolveWarheads } from "../damage.js";

const TILE = DEFAULT_TILE_SIZE;
const DATA_DIR = path.resolve(__dirname, "../../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));

const UNITS = normalizeDefinitions(readData("units"));
const WEAPONS = resolveWarheads(normalizeDefinitions(readData("weapons")), normalizeDefinitions(readData("warheads")));

function addUnit(world, unitType, tx, ty, { faction = "factionA", unitClass = "infantry", armour = "none", hp = 100, speed = 50 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new VelocityComponent(0, 0, speed));
    e.addComponent(new HealthComponent(hp, armour));
    const u = new UnitComponent(unitType, faction, 100);
    u.unitClass = unitClass;
    e.addComponent(u);
    const mv = new MovementComponent();
    mv.movementClass = unitClass === "infantry" ? "infantry" : "tracked";
    mv.speed = speed;
    e.addComponent(mv);
    e.addComponent(new CommandComponent());
    world.refreshEntity(e);
    return e;
}

describe("C14: Infantry suppression and going prone under fire", () => {
    test("sustained small-arms hits and near-miss HE splash pin infantry prone; vehicles are never suppressed", () => {
        const world = new World();
        world.simTimeMs = 1000;
        const tileMap = new TileMap({ width: 16, height: 16, tileSize: TILE });
        const proj = new ProjectileSystem(world, { tileMap, tileSize: TILE });
        const supp = new InfantrySuppressionSystem(world, { tileSize: TILE, unitDefs: UNITS, projectileSystem: proj });
        world.addSystem(proj);
        world.addSystem(supp);

        const rifle = addUnit(world, "rifle", 5, 5, { faction: "factionA" });
        const bystander = addUnit(world, "rifle", 6, 5, { faction: "factionA" });
        const tank = addUnit(world, "main-tank", 5, 6, { faction: "factionA", unitClass: "vehicle", armour: "heavy", hp: 450 });

        const saWeapon = { ...WEAPONS.get("rifle"), id: "rifle" };
        const heWeapon = { ...WEAPONS.get("artillery-shell"), id: "artillery-shell" };
        expect(isSuppressingWeapon(saWeapon)).toBe(true);
        expect(isSuppressingWeapon(heWeapon)).toBe(true);
        expect(isSuppressingWeapon({ ...WEAPONS.get("flamethrower"), id: "flamethrower" })).toBe(false);
        expect(isSuppressingWeapon({ ...WEAPONS.get("chem-sprayer-lance"), id: "chem-sprayer-lance" })).toBe(false);

        // Two small-arms hits (80) do not cross threshold (100); third hit pins prone (120).
        const fireSa = () => supp.handleImpact({
            weapon: saWeapon,
            x: 5.5 * TILE,
            y: 5.5 * TILE,
            attackerId: 999,
            attackerSide: "factionB",
            hits: [{ target: rifle, damage: 10 }, { target: tank, damage: 2 }]
        });
        fireSa();
        fireSa();
        expect(rifle.getComponent(UnitComponent).isProne).toBeFalsy();
        fireSa();
        expect(rifle.getComponent(UnitComponent).isProne).toBe(true);
        expect(tank.getComponent(UnitComponent).isProne).toBeFalsy();

        // Near-miss HE splash pins bystander (55 + 55 = 110 >= 100) without direct hit.
        for (let i = 0; i < 2; i++) {
            supp.handleImpact({
                weapon: heWeapon,
                x: 5.5 * TILE,
                y: 5.5 * TILE,
                attackerId: 999,
                attackerSide: "factionB",
                hits: []
            });
        }
        expect(bystander.getComponent(UnitComponent).isProne).toBe(true);
        world.destroy();
    });

    test("prone infantry crawl at 0.45x speed both standalone and with DayNightSystem attached", () => {
        // 1. Standalone UnitMovementSystem + InfantrySuppressionSystem
        const w1 = new World();
        w1.addSystem(new UnitMovementSystem(w1));
        const s1 = new InfantrySuppressionSystem(w1, { tileSize: TILE, unitDefs: UNITS });
        w1.addSystem(s1);

        const standing = addUnit(w1, "rifle", 2, 2, { speed: 100 });
        const prone = addUnit(w1, "rifle", 2, 4, { speed: 100 });
        s1.addSuppression(prone, DEFAULT_SUPPRESSION_RULES.threshold);
        standing.getComponent(MovementComponent).setTarget(10 * TILE, 2.5 * TILE);
        prone.getComponent(MovementComponent).setTarget(10 * TILE, 4.5 * TILE);
        w1.update(1);
        expect(prone.getComponent(VelocityComponent).vx / standing.getComponent(VelocityComponent).vx).toBeCloseTo(
            DEFAULT_SUPPRESSION_RULES.crawlSpeedMultiplier,
            4
        );
        w1.destroy();

        // 2. Integrated with DayNightSystem.getSpeedMultiplier
        const w2 = new World();
        const tileMap = new TileMap({ width: 16, height: 16, tileSize: TILE });
        const match = createMatchState({ timeOfDay: "day" });
        const dayNight = new DayNightSystem(w2, { tileMap, match, tileSize: TILE });
        const s2 = new InfantrySuppressionSystem(w2, { tileSize: TILE, unitDefs: UNITS });
        w2.addSystem(dayNight);
        w2.addSystem(s2);
        dayNight.attachToWorld(w2);

        const soldier = addUnit(w2, "rifle", 2, 2, { speed: 100 });
        expect(w2.getSpeedMultiplier(soldier)).toBe(1);
        s2.addSuppression(soldier, DEFAULT_SUPPRESSION_RULES.threshold);
        expect(w2.getSpeedMultiplier(soldier)).toBeCloseTo(DEFAULT_SUPPRESSION_RULES.crawlSpeedMultiplier, 4);
        w2.destroy();
    });

    test("prone reduces SA/HE damage while flamethrowers, chemical sprayers and vehicle crush bypass prone reduction", () => {
        const world = new World();
        const supp = new InfantrySuppressionSystem(world, { tileSize: TILE, unitDefs: UNITS });
        world.addSystem(supp);

        const stand = addUnit(world, "rifle", 5, 5, { hp: 100 });
        const prone = addUnit(world, "rifle", 5, 5, { hp: 100 });
        supp.addSuppression(prone, DEFAULT_SUPPRESSION_RULES.threshold);

        const sa = { ...WEAPONS.get("rifle"), id: "rifle" };
        const he = { ...WEAPONS.get("artillery-shell"), id: "artillery-shell" };
        const flame = { ...WEAPONS.get("flamethrower"), id: "flamethrower" };
        const chem = { ...WEAPONS.get("chem-sprayer-lance"), id: "chem-sprayer-lance" };
        const makeCombat = (w) => {
            const c = new CombatComponent(w.damage, 200, 1);
            c.weapon = w;
            c.canAttackGround = true;
            return c;
        };

        // SA & HE reduced while prone
        expect(hitOn(makeCombat(sa), prone)).toBeLessThan(hitOn(makeCombat(sa), stand));
        expect(hitOn(makeCombat(he), prone)).toBeLessThan(hitOn(makeCombat(he), stand));
        expect(resolveProneDamage(prone, 40, { weapon: sa })).toBe(Math.round(40 * DEFAULT_SUPPRESSION_RULES.proneDamageMultiplier));

        // Flame, chemical sprayer and vehicle crush deal 100% full damage
        expect(hitOn(makeCombat(flame), prone)).toBe(hitOn(makeCombat(flame), stand));
        expect(hitOn(makeCombat(chem), prone)).toBe(hitOn(makeCombat(chem), stand));
        expect(resolveProneDamage(prone, 40, { weapon: flame })).toBe(40);
        expect(resolveProneDamage(prone, 40, { weapon: chem })).toBe(40);
        expect(resolveProneDamage(prone, 40, { damageType: "crush" })).toBe(40);

        const tank = addUnit(world, "main-tank", 5, 5, { unitClass: "vehicle", armour: "heavy", hp: 450 });
        const crushDealt = applyCrushDamage(tank, prone, 100);
        expect(crushDealt).toBe(100);
        expect(prone.getComponent(HealthComponent).isDead).toBe(true);
        world.destroy();
    });

    test("player Scatter clears prone immediately; sustained calm decays suppression and clears prone", () => {
        const world = new World();
        world.simTimeMs = 1000;
        const tileMap = new TileMap({ width: 16, height: 16, tileSize: TILE });
        const supp = new InfantrySuppressionSystem(world, { tileSize: TILE, unitDefs: UNITS });
        world.addSystem(supp);

        const commands = new CommandSystem({ defaultPlayerId: "factionA" });
        const scattered = addUnit(world, "rifle", 5, 5, { faction: "factionA" });
        const calm = addUnit(world, "rifle", 8, 8, { faction: "factionA" });
        supp.addSuppression(scattered, 120);
        supp.addSuppression(calm, 120);
        expect(scattered.getComponent(UnitComponent).isProne).toBe(true);
        expect(calm.getComponent(UnitComponent).isProne).toBe(true);

        // Player Scatter clears prone immediately on the scattered soldier only.
        commands.enqueue(COMMAND_TYPES.SCATTER, { entityIds: [scattered.id] }, { tick: world.tick + 1, playerId: "factionA" });
        commands.processTick(world.tick + 1, { world, tileMap });
        expect(scattered.getComponent(UnitComponent).isProne).toBe(false);
        expect(scattered.getComponent(UnitComponent).suppression).toBe(0);
        expect(calm.getComponent(UnitComponent).isProne).toBe(true);

        // Before proneDurationMs + calmDelayMs elapses, calm soldier remains prone.
        world.update(2);
        expect(calm.getComponent(UnitComponent).isProne).toBe(true);

        // After sustained calm passes proneUntilMs (4 s) and calmDelayMs (2.5 s), calm soldier recovers.
        world.update(3);
        expect(calm.getComponent(UnitComponent).isProne).toBe(false);
        expect(calm.getComponent(UnitComponent).suppression).toBeLessThan(120);
        world.destroy();
    });

    test("SaveLoad preserves mid-pin suppression and prone timers identically", () => {
        const wA = new World();
        wA.simTimeMs = 1000;
        const sA = new InfantrySuppressionSystem(wA, { tileSize: TILE, unitDefs: UNITS });
        wA.addSystem(sA);
        const soldier = addUnit(wA, "rifle", 5, 5);
        sA.addSuppression(soldier, 110);

        const saved = serializeMatch({ world: wA, era: "classic" });
        const wB = new World();
        const sB = new InfantrySuppressionSystem(wB, { tileSize: TILE, unitDefs: UNITS });
        wB.addSystem(sB);
        deserializeMatch(saved, { world: wB });
        const restored = [...wB.entities].find((e) => e.id === soldier.id);
        expect(restored.getComponent(UnitComponent).isProne).toBe(true);
        expect(restored.getComponent(UnitComponent).suppression).toBe(110);
        expect(restored.getComponent(UnitComponent).proneUntilMs).toBe(5000);
        wA.destroy();
        wB.destroy();
    });
});
