import fs from "node:fs";
import path from "node:path";
import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../Component.js";
import { BuildingDamageSystem } from "../../combat/BuildingDamageSystem.js";
import { RepairSystem } from "../../combat/RepairSystem.js";
import { serializeMatch, deserializeMatch } from "../../../core/SaveLoad.js";
import { DEFAULT_TILE_SIZE, TileMap } from "../../../map/TileMap.js";
import { EmotionComponent } from "../EmotionComponent.js";
import { EmotionSystem } from "../EmotionSystem.js";
import {
    exportUnitLoyaltyState,
    restoreUnitLoyaltyState,
    validateEmotionData
} from "../emotionRules.js";
import { isUnitPanicking } from "../panic.js";

const TILE = DEFAULT_TILE_SIZE;
const EMOTIONS_JSON = JSON.parse(
    fs.readFileSync(path.resolve("public/assets/data/emotions.json"), "utf8")
);

function makeWorld({ matchState = null } = {}) {
    Entity.nextId = 1;
    const world = new World();
    world.tick = 0;
    world.simTimeMs = 0;
    const tileMap = new TileMap({ width: 24, height: 24, tileSize: TILE });
    world.tileMap = tileMap;
    const emotion = new EmotionSystem(world, { rules: EMOTIONS_JSON, tileSize: TILE, tileMap, matchState });
    world.addSystem(emotion);
    const dmg = new BuildingDamageSystem(world);
    world.addSystem(dmg);
    const repairs = new RepairSystem(world, {
        match: matchState || { resources: { uncc: { steel: 100, concrete: 100, food: 50 } } },
        rules: { bays: ["repair"], engineers: ["engineer"], buildingSeconds: 5, vehicleSeconds: 2, engineerSeconds: 10, bayReach: 3, engineerReach: 2, costShare: 0.25, paidIn: ["steel", "concrete"] },
        tileSize: TILE
    });
    world.addSystem(repairs);
    return { world, emotion, dmg, repairs, tileMap };
}

function addUnit(world, { faction = "uncc", unitType = "light-tank", unitClass = "vehicle", tx = 5, ty = 5, health = 100, loyalty = 600 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new VelocityComponent());
    const move = new MovementComponent(100);
    move.movementClass = unitClass === "infantry" ? "infantry" : "tracked";
    e.addComponent(move);
    e.addComponent(new HealthComponent(health));
    const unit = new UnitComponent(unitType, faction, 0);
    unit.unitClass = unitClass;
    unit.costs = { steel: 4, concrete: 0 };
    e.addComponent(unit);
    const em = new EmotionComponent({ unitId: e.id, simTimeMs: world.simTimeMs, rules: EMOTIONS_JSON });
    em.loyalty = loyalty;
    em.nervePercent = 100;
    e.addComponent(em);
    world.refreshEntity(e);
    return e;
}

function addHq(world, { faction = "uncc", tx = 5, ty = 5, constructing = false } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(500));
    const b = new BuildingComponent("hq", faction, 0);
    b.isHeadquarters = true;
    b.constructing = constructing;
    e.addComponent(b);
    world.refreshEntity(e);
    return e;
}

function stepMs(world, totalMs, dtMs = 500) {
    const steps = Math.ceil(totalMs / dtMs);
    for (let i = 0; i < steps; i++) {
        world.update(dtMs / 1000);
    }
}

describe("EM05 loyalty causes, panic threshold, no desertion, and save/load", () => {
    test("emotions.json keeps every single loyalty event delta within +-100", () => {
        expect(validateEmotionData(EMOTIONS_JSON)).toEqual([]);
        const deltas = [
            EMOTIONS_JSON.loyalty.repairedDelta,
            EMOTIONS_JSON.loyalty.nearHqDelta,
            EMOTIONS_JSON.loyalty.missionWonDelta,
            EMOTIONS_JSON.loyalty.friendlyFireDelta,
            EMOTIONS_JSON.loyalty.hqLostDelta,
            EMOTIONS_JSON.loyalty.zeroFoodDelta
        ];
        for (const d of deltas) {
            expect(Math.abs(d)).toBeLessThanOrEqual(100);
        }
        const invalid = JSON.parse(JSON.stringify(EMOTIONS_JSON));
        invalid.loyalty.hqLostDelta = -120;
        expect(validateEmotionData(invalid).length).toBeGreaterThan(0);
    });

    test("repaired loyalty increases once per damage/repair episode", () => {
        const matchState = { resources: { uncc: { steel: 50, concrete: 50, food: 50 } } };
        const { world, emotion, repairs } = makeWorld({ matchState });
        const tank = addUnit(world, { faction: "uncc", tx: 5, ty: 5, health: 100, loyalty: 500 });
        const bay = world.createEntity();
        bay.addComponent(new TransformComponent(5.5 * TILE, 5.5 * TILE));
        bay.addComponent(new HealthComponent(500));
        const b = new BuildingComponent("repair", "uncc", 0);
        b.isRepairBay = true;
        b.powered = true;
        bay.addComponent(b);
        world.refreshEntity(bay);

        tank.getComponent(HealthComponent).takeDamage(50);
        emotion.recordDamage({ attackerId: 999, attackerSide: "nalf", target: tank, damage: 50, maxHealth: 100, killed: false });
        stepMs(world, 500);
        expect(tank.getComponent(EmotionComponent).loyalty).toBe(500 + EMOTIONS_JSON.loyalty.repairedDelta);
        // Continuing to repair / stay full does not re-award.
        stepMs(world, 2000);
        expect(tank.getComponent(EmotionComponent).loyalty).toBe(500 + EMOTIONS_JSON.loyalty.repairedDelta);
        expect(repairs.states.size).toBe(0);
    });

    test("standing near own HQ raises loyalty every 10 s; far units do not gain it", () => {
        const { world } = makeWorld();
        addHq(world, { faction: "uncc", tx: 5, ty: 5 });
        const nearUnit = addUnit(world, { faction: "uncc", tx: 8, ty: 5, loyalty: 500 });
        const farUnit = addUnit(world, { faction: "uncc", tx: 20, ty: 20, loyalty: 500 });

        stepMs(world, 10000);
        expect(nearUnit.getComponent(EmotionComponent).loyalty).toBe(500 + EMOTIONS_JSON.loyalty.nearHqDelta);
        expect(farUnit.getComponent(EmotionComponent).loyalty).toBe(500);
    });

    test("mission won boosts only winning faction units once", () => {
        const { world, emotion } = makeWorld();
        const ally = addUnit(world, { faction: "uncc", loyalty: 500 });
        const foe = addUnit(world, { faction: "nalf", loyalty: 500 });

        expect(emotion.recordMissionWon("uncc")).toBe(1);
        expect(emotion.recordMissionWon("uncc")).toBe(0);
        stepMs(world, 500);
        expect(ally.getComponent(EmotionComponent).loyalty).toBe(500 + EMOTIONS_JSON.loyalty.missionWonDelta);
        expect(foe.getComponent(EmotionComponent).loyalty).toBe(500);
    });

    test("friendly fire lowers loyalty without changing faction or deserting", () => {
        const { world, emotion } = makeWorld();
        const ally = addUnit(world, { faction: "uncc", loyalty: 20 });
        const shooter = addUnit(world, { faction: "uncc", tx: 6, ty: 5, loyalty: 600 });

        emotion.recordDamage({
            attackerId: shooter.id,
            attackerSide: "uncc",
            target: ally,
            damage: 10,
            maxHealth: 100,
            killed: false
        });
        stepMs(world, 500);
        // Clamps to 0 and NEVER deserts or changes sides.
        expect(ally.getComponent(EmotionComponent).loyalty).toBe(0);
        expect(ally.getComponent(UnitComponent).faction).toBe("uncc");
        expect(ally.active).toBe(true);
    });

    test("destroying a faction HQ lowers loyalty for its units only", () => {
        const { world } = makeWorld();
        const hq = addHq(world, { faction: "uncc", tx: 5, ty: 5 });
        const ally = addUnit(world, { faction: "uncc", tx: 18, ty: 18, loyalty: 500 });
        const foe = addUnit(world, { faction: "nalf", tx: 20, ty: 18, loyalty: 500 });

        hq.getComponent(HealthComponent).takeDamage(9999);
        stepMs(world, 500);
        expect(ally.getComponent(EmotionComponent).loyalty).toBe(500 + EMOTIONS_JSON.loyalty.hqLostDelta);
        expect(foe.getComponent(EmotionComponent).loyalty).toBe(500);
    });

    test("zero food lowers loyalty every 10 s for the starving faction only", () => {
        const matchState = { resources: { uncc: { food: 0 }, nalf: { food: 20 } } };
        const { world } = makeWorld({ matchState });
        const starving = addUnit(world, { faction: "uncc", tx: 15, ty: 15, loyalty: 500 });
        const fed = addUnit(world, { faction: "nalf", tx: 18, ty: 18, loyalty: 500 });

        stepMs(world, 10000);
        expect(starving.getComponent(EmotionComponent).loyalty).toBe(500 + EMOTIONS_JSON.loyalty.zeroFoodDelta);
        expect(fed.getComponent(EmotionComponent).loyalty).toBe(500);
    });

    test("full-loyalty unit (1000) panics later than zero-loyalty unit (0) under identical fire", () => {
        const { world, emotion } = makeWorld();
        const loyal = addUnit(world, { faction: "uncc", tx: 5, ty: 5, health: 1000, loyalty: 1000 });
        const shaky = addUnit(world, { faction: "uncc", tx: 5, ty: 7, health: 1000, loyalty: 0 });
        addUnit(world, { faction: "nalf", tx: 15, ty: 6, health: 1000, loyalty: 600 });

        let shakyPanicStep = -1;
        let loyalPanicStep = -1;
        for (let step = 1; step <= 20; step++) {
            emotion.recordDamage({ attackerId: 999, attackerSide: "nalf", target: shaky, damage: 150, maxHealth: 1000, killed: false });
            emotion.recordDamage({ attackerId: 999, attackerSide: "nalf", target: loyal, damage: 150, maxHealth: 1000, killed: false });
            stepMs(world, 100, 100);
            if (shakyPanicStep < 0 && isUnitPanicking(shaky, world.simTimeMs)) shakyPanicStep = step;
            if (loyalPanicStep < 0 && isUnitPanicking(loyal, world.simTimeMs)) loyalPanicStep = step;
        }
        expect(shakyPanicStep).toBeGreaterThan(0);
        expect(loyalPanicStep).toBeGreaterThan(shakyPanicStep);
    });

    test("loyalty survives SaveLoad round-trip and veteran campaign export/restore", () => {
        const { world } = makeWorld();
        const unit = addUnit(world, { faction: "uncc", unitType: "main-tank", loyalty: 845 });
        unit.getComponent(EmotionComponent).rank = 3;

        const savedJson = serializeMatch({ world });
        const targetWorld = new World();
        deserializeMatch(savedJson, { world: targetWorld });
        const restoredUnit = targetWorld.getEntityById(unit.id);
        expect(restoredUnit.getComponent(EmotionComponent).loyalty).toBe(845);

        const exported = exportUnitLoyaltyState(unit);
        expect(exported).toEqual({ unitType: "main-tank", rank: 3, loyalty: 845 });

        const fresh = addUnit(world, { faction: "uncc", unitType: "main-tank", loyalty: 600 });
        expect(restoreUnitLoyaltyState(fresh, exported, EMOTIONS_JSON)).toBe(true);
        expect(fresh.getComponent(EmotionComponent).loyalty).toBe(845);
        expect(fresh.getComponent(EmotionComponent).rank).toBe(3);
    });
});
