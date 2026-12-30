/**
 * @jest-environment node
 */
import { World } from "../World.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { targetCost } from "../combat/targeting.js";
import { StealthSystem, DEFAULT_STEALTH_RULES, getStealthKind, STEALTH_KINDS } from "../StealthSystem.js";

const TILE = 48;

function addUnit(world, unitType, tx, ty, faction, { unitClass = "infantry", weapon = null, attackKitId = null } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(100, unitClass === "infantry" ? "none" : "light"));
    const u = new UnitComponent(unitType, faction, 100);
    u.unitClass = unitClass;
    if (attackKitId) u.attackKitId = attackKitId;
    e.addComponent(u);
    const mv = new MovementComponent();
    mv.movementClass = unitClass === "infantry" ? "infantry" : "wheeled";
    e.addComponent(mv);
    if (weapon) {
        e.addComponent(new CombatComponent(weapon.damage, weapon.range * TILE, 1000));
    }
    world.refreshEntity(e);
    return e;
}

function addBuilding(world, buildingType, tx, ty, faction, { isWall = false } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(300, isWall ? "concrete" : "wood"));
    const b = new BuildingComponent(buildingType, faction, TILE, TILE);
    b.isWall = isWall;
    e.addComponent(b);
    world.refreshEntity(e);
    return e;
}

describe("U14 hidden units, civilian traffic disguise and detection", () => {
    test("mirage-raider stays hidden while moving, reveals on firing/hit, and re-conceals", () => {
        const world = new World();
        world.simTimeMs = 0;
        const stealth = new StealthSystem(world, { tileSize: TILE });
        world.addSystem(stealth);

        const mirage = addUnit(world, "mirage-raider", 5, 5, "factionB", { unitClass: "vehicle" });
        mirage.getComponent(MovementComponent).isMoving = true;
        expect(getStealthKind(mirage)).toBe(STEALTH_KINDS.MIRAGE);
        expect(stealth.canSideSeeTarget("factionA", mirage)).toBe(false);
        expect(stealth.canSideSeeTarget("factionB", mirage)).toBe(true);

        stealth.notifyEntityFired(mirage);
        expect(stealth.canSideSeeTarget("factionA", mirage)).toBe(true);

        world.simTimeMs = DEFAULT_STEALTH_RULES.mirageRevealMs + 10;
        expect(stealth.canSideSeeTarget("factionA", mirage)).toBe(false);

        stealth.notifyEntityDamaged(mirage);
        expect(stealth.canSideSeeTarget("factionA", mirage)).toBe(true);
    });

    test("infiltrators, mines and hidden buildings reveal to adjacent infantry, field engineers (mines), detectors and flash-smoke", () => {
        const world = new World();
        world.simTimeMs = 0;
        const stealth = new StealthSystem(world, { tileSize: TILE });
        world.addSystem(stealth);

        const saboteur = addUnit(world, "saboteur", 10, 10, "factionB");
        const mine = addBuilding(world, "minefield", 20, 10, "factionB");
        const dugIn = addBuilding(world, "dug-in-gun", 30, 10, "factionB");

        expect(stealth.canSideSeeTarget("factionA", saboteur)).toBe(false);
        expect(stealth.canSideSeeTarget("factionA", mine)).toBe(false);
        expect(stealth.canSideSeeTarget("factionA", dugIn)).toBe(false);

        // Field engineer detects mines at 3 tiles, not saboteurs.
        const eng = addUnit(world, "field-engineer", 22, 10, "factionA");
        stealth.invalidateCache();
        expect(stealth.canSideSeeTarget("factionA", mine)).toBe(true);
        expect(stealth.canSideSeeTarget("factionA", saboteur)).toBe(false);
        eng.active = false;

        // Adjacent enemy infantry reveals saboteur at <= 1.5 tiles.
        const rifle = addUnit(world, "rifle", 11, 10, "factionA");
        stealth.invalidateCache();
        expect(stealth.canSideSeeTarget("factionA", saboteur)).toBe(true);
        rifle.active = false;

        // Searchlight tower reveals dug-in gun at <= 7 tiles.
        addBuilding(world, "searchlight-tower", 35, 10, "factionA");
        stealth.invalidateCache();
        expect(stealth.canSideSeeTarget("factionA", dugIn)).toBe(true);

        // Flash-smoke reveal exposes hidden saboteur temporarily.
        stealth.invalidateCache();
        expect(stealth.canSideSeeTarget("factionA", saboteur)).toBe(false);
        stealth.triggerFlashSmokeReveal(10.5 * TILE, 10.5 * TILE, "factionA");
        expect(stealth.canSideSeeTarget("factionA", saboteur)).toBe(true);
        world.simTimeMs = DEFAULT_STEALTH_RULES.flashSmokeDurationMs + 1;
        expect(stealth.canSideSeeTarget("factionA", saboteur)).toBe(false);
    });

    test("wadi-runner crouch stealth hides while still, breaks when moving", () => {
        const world = new World();
        world.simTimeMs = 0;
        const stealth = new StealthSystem(world, { tileSize: TILE });
        world.addSystem(stealth);

        const runner = addUnit(world, "wadi-runner", 5, 5, "factionB");
        expect(stealth.canSideSeeTarget("factionA", runner)).toBe(false);

        runner.getComponent(MovementComponent).isMoving = true;
        expect(stealth.canSideSeeTarget("factionA", runner)).toBe(true);

        runner.getComponent(MovementComponent).isMoving = false;
        expect(stealth.canSideSeeTarget("factionA", runner)).toBe(false);
    });

    test("civilian traffic disguise skips auto-targeting, yields to explicit attack, and breaks on passenger fire, patrol, or base perimeter", () => {
        const world = new World();
        world.simTimeMs = 0;
        const stealth = new StealthSystem(world, { tileSize: TILE });
        world.addSystem(stealth);

        const car = addUnit(world, "road-car", 10, 10, "factionB", { unitClass: "vehicle" });
        const guard = addUnit(world, "rifle", 15, 10, "factionA", { weapon: { damage: 10, range: 8 } });
        const passenger = addUnit(world, "smg-raider", 10, 10, "factionB");
        passenger.getComponent(UnitComponent).embarkedInId = car.id;
        stealth.invalidateCache();

        // Visible as civilian traffic, ignored by auto-targeting.
        expect(stealth.canSideSeeTarget("factionA", car)).toBe(true);
        expect(stealth.isDisguisedToSide(car, "factionA")).toBe(true);
        expect(targetCost(guard, car, 5 * TILE)).toBe(Infinity);

        // Explicit ATTACK order targets the disguised car.
        const cmd = new CommandComponent();
        cmd.currentCommand = "attack";
        cmd.commandTarget = { targetId: car.id };
        guard.addComponent(cmd);
        expect(Number.isFinite(targetCost(guard, car, 5 * TILE))).toBe(true);
        cmd.clearCommands();

        // Embarked passenger firing breaks disguise.
        stealth.notifyEntityFired(passenger);
        expect(stealth.isDisguisedToSide(car, "factionA")).toBe(false);
        expect(Number.isFinite(targetCost(guard, car, 5 * TILE))).toBe(true);

        // After cooldown, disguise returns unless near patrol or base building.
        world.simTimeMs = DEFAULT_STEALTH_RULES.civilianDisguiseBreakMs + 10;
        expect(stealth.isDisguisedToSide(car, "factionA")).toBe(true);

        const patrol = addUnit(world, "patrol-car", 12, 10, "factionA", { unitClass: "vehicle" });
        stealth.invalidateCache();
        expect(stealth.isDisguisedToSide(car, "factionA")).toBe(false);
        patrol.active = false;

        addBuilding(world, "hq", 13, 10, "factionA");
        stealth.invalidateCache();
        expect(stealth.isDisguisedToSide(car, "factionA")).toBe(false);

        // Shutter-Gun Ambush Van uses 15 s re-disguise timer.
        const van = addUnit(world, "panel-van", 40, 40, "factionB", { unitClass: "vehicle", attackKitId: "shutter-gun-ambush-van" });
        stealth.invalidateCache();
        expect(stealth.isDisguisedToSide(van, "factionA")).toBe(true);
        stealth.notifyEntityFired(van);
        expect(stealth.isDisguisedToSide(van, "factionA")).toBe(false);
        world.simTimeMs += 14000;
        expect(stealth.isDisguisedToSide(van, "factionA")).toBe(false);
        world.simTimeMs += 2000;
        expect(stealth.isDisguisedToSide(van, "factionA")).toBe(true);
    });
});
