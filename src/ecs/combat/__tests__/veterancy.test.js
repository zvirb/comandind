/**
 * @jest-environment node
 */
/**
 * Gate tests for U15 / Q27: Five-rank unit veterancy.
 * - Threshold ladder [1.0, 2.5, 4.5, 7.0, 10.0] x ownCost capped at Rank 5 (elite)
 * - XP from both damage dealt and killing blows (ceiling integer share prevents shortfall)
 * - Zero XP from friendly fire, self-damage, wild animals, and zero-cost neutral civilians
 * - Stat boosts across Ranks 1..5: damage (+6..+30%), reload (+4..+20%), max HP (+6..+30% non-compounding)
 * - Out-of-combat self-repair (0 at 0..2; 1, 2, 4 HP/s at 3, 4, 5) paused during combat
 * - EmotionSystem rank_gained (+20 loyalty, +40 resting pride per rank) and campaign export/restore
 * - Deterministic hashSimState equality across identical battles and mid-battle SaveLoad
 */

import fs from "fs";
import path from "path";
import {
    BuildingComponent,
    CombatComponent,
    CombatSystem,
    EmotionComponent,
    EmotionSystem,
    Entity,
    HealthComponent,
    ProjectileSystem,
    TransformComponent,
    UnitComponent,
    World,
    exportUnitLoyaltyState,
    restoreUnitLoyaltyState
} from "../../index.js";
import { AnimalComponent } from "../../ResourceComponents.js";
import { effectiveCooldownMs } from "../turretAndFlank.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import {
    DEFAULT_VETERANCY_RULES,
    VeterancySystem,
    awardEntityMilliXp,
    computeCombatAwardMilliXp,
    computeRankForMilliXp,
    entityVeterancyValue,
    formatRankGlyphs,
    getEntityVeterancyRank,
    getRankModifiers,
    rankThresholdMilliXp,
    setEntityVeterancyRank,
    veterancyTierLabel
} from "../veterancy.js";

const RULES_JSON = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../../../../public/assets/data/rules.json"), "utf8")
);

function makeWorld({ useProjectiles = false, useEmotion = true, seed = 42 } = {}) {
    const world = new World();
    world.seed = seed;
    const projectiles = useProjectiles ? new ProjectileSystem(world, {
        tileSize: 48,
        friendlyFire: true,
        veterancyRules: RULES_JSON.veterancy
    }) : null;
    const combat = new CombatSystem(world, projectiles, { combatRules: { veterancy: RULES_JSON.veterancy } });
    const veterancy = new VeterancySystem(world, { rules: RULES_JSON.veterancy });
    const emotion = useEmotion ? new EmotionSystem(world, { tileSize: 48 }) : null;
    world.addSystem(combat);
    if (projectiles) world.addSystem(projectiles);
    world.addSystem(veterancy);
    if (emotion) world.addSystem(emotion);
    return { world, combat, projectiles, veterancy, emotion };
}

function makeUnit(world, {
    unitType = "main-tank",
    faction = "factionA",
    cost = 500,
    maxHealth = 300,
    damage = 100,
    range = 200,
    attackSpeed = 1,
    weapon = null,
    x = 0,
    y = 0,
    withEmotion = true
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    const u = new UnitComponent(unitType, faction, cost);
    u.unitClass = "vehicle";
    e.addComponent(u);
    e.addComponent(new HealthComponent(maxHealth, "heavy"));
    if (damage > 0) {
        e.addComponent(new CombatComponent(damage, range, attackSpeed, weapon));
    }
    if (withEmotion) {
        e.addComponent(new EmotionComponent({ unitId: e.id, simTimeMs: world.simTimeMs }));
    }
    world.refreshEntity(e);
    return e;
}

describe("U15 Five-rank veterancy (Q27 / DS20)", () => {
    beforeEach(() => {
        Entity.nextId = 1;
    });

    test("rules.json matches five-rank threshold ladder and caps at Rank 5 (elite)", () => {
        expect(RULES_JSON.veterancy).toMatchObject({
            maxRank: 5,
            damageSharePermille: 500,
            killSharePermille: 500,
            outOfCombatDelayMs: 5000
        });
        const ownCost = 500;
        const expected = [
            [1, 500_000, "veteran", "›"],
            [2, 1_250_000, "veteran", "››"],
            [3, 2_250_000, "veteran", "›››"],
            [4, 3_500_000, "veteran", "★›"],
            [5, 5_000_000, "elite", "★"]
        ];
        expect(computeRankForMilliXp(0, ownCost, RULES_JSON.veterancy)).toBe(0);
        expect(veterancyTierLabel(0)).toBe("rookie");
        expect(formatRankGlyphs(0)).toBe("");

        for (const [rank, threshold, label, glyphs] of expected) {
            expect(rankThresholdMilliXp(ownCost, rank, RULES_JSON.veterancy)).toBe(threshold);
            expect(computeRankForMilliXp(threshold - 1, ownCost, RULES_JSON.veterancy)).toBe(rank - 1);
            expect(computeRankForMilliXp(threshold, ownCost, RULES_JSON.veterancy)).toBe(rank);
            expect(veterancyTierLabel(rank)).toBe(label);
            expect(formatRankGlyphs(rank)).toBe(glyphs);
        }

        // Caps at Rank 5 even with huge XP.
        expect(computeRankForMilliXp(99_999_999, ownCost, RULES_JSON.veterancy)).toBe(5);
    });

    test("awards proportional XP from damage alone and exact 1.0x solo kill across multi-hit prime HP", () => {
        const { world, combat, veterancy } = makeWorld();
        const shooter = makeUnit(world, { faction: "factionA", cost: 500, damage: 100, x: 0, y: 0 });
        const victim = makeUnit(world, { faction: "factionB", cost: 500, maxHealth: 300, damage: 0, x: 80, y: 0 });
        victim.getComponent(TransformComponent).rotation = Math.PI;

        // First two hits: damage XP only (no kill).
        combat.performAttack(shooter, victim);
        veterancy.flushAwards();
        expect(shooter.getComponent(UnitComponent).xpMilli).toBe(Math.trunc((500 * 500 * 100 + 299) / 300));
        expect(getEntityVeterancyRank(shooter)).toBe(0);

        combat.performAttack(shooter, victim);
        veterancy.flushAwards();
        expect(getEntityVeterancyRank(shooter)).toBe(0);

        // Killing blow completes 50% damage + 50% kill => >= 500,000 milli-XP => Rank 1!
        combat.performAttack(shooter, victim);
        world.update(0.05);
        expect(victim.active).toBe(false);
        expect(shooter.getComponent(UnitComponent).xpMilli).toBeGreaterThanOrEqual(500_000);
        expect(getEntityVeterancyRank(shooter)).toBe(1);
        expect(shooter.getComponent(UnitComponent).veterancy).toBe("veteran");

        // Promote strictly from partial damage across multiple enemies (no kills).
        const dmgOnly = makeUnit(world, { faction: "factionA", cost: 200, damage: 50, x: 0, y: 0 });
        for (let i = 0; i < 4; i++) {
            const target = makeUnit(world, { faction: "factionB", cost: 200, maxHealth: 100, damage: 0, x: 50, y: 0 });
            // Deal 50% HP (50 * 500 / 100 => 50,000 milli-XP each => 200,000 total = Rank 1 for 200-cost unit)
            veterancy.recordDamage({ attackerId: dmgOnly.id, attackerSide: "factionA", target, damage: 50, maxHealth: 100, killed: false });
        }
        veterancy.flushAwards();
        expect(dmgOnly.getComponent(UnitComponent).xpMilli).toBe(200_000);
        expect(getEntityVeterancyRank(dmgOnly)).toBe(1);

        // Ensure ceiling division works cleanly on odd ratios.
        expect(computeCombatAwardMilliXp({ targetValue: 100, damage: 1, maxHealth: 3, killed: false })).toBe(16_667);
    });

    test("ignores friendly fire, self-damage, wild animals, and zero-cost neutral civilians", () => {
        const { world, veterancy } = makeWorld();
        const shooter = makeUnit(world, { faction: "factionA", cost: 500, damage: 100 });
        const ally = makeUnit(world, { faction: "factionA", cost: 500, maxHealth: 100, damage: 0 });
        const animal = world.createEntity();
        animal.addComponent(new TransformComponent(20, 0));
        animal.addComponent(new AnimalComponent("cow"));
        animal.addComponent(new HealthComponent(50));
        world.refreshEntity(animal);

        const civilian = world.createEntity();
        civilian.addComponent(new TransformComponent(20, 0));
        const civUnit = new UnitComponent("civilian", "neutral", 0);
        civilian.addComponent(civUnit);
        civilian.addComponent(new HealthComponent(40));
        world.refreshEntity(civilian);

        expect(entityVeterancyValue(animal)).toBe(0);
        expect(entityVeterancyValue(civilian)).toBe(0);

        veterancy.recordDamage({ attackerId: shooter.id, attackerSide: "factionA", target: ally, damage: 100, maxHealth: 100, killed: true });
        veterancy.recordDamage({ attackerId: shooter.id, attackerSide: "factionA", target: shooter, damage: 50, maxHealth: 300, killed: false });
        veterancy.recordDamage({ attackerId: shooter.id, attackerSide: "factionA", target: animal, damage: 50, maxHealth: 50, killed: true });
        veterancy.recordDamage({ attackerId: shooter.id, attackerSide: "factionA", target: civilian, damage: 40, maxHealth: 40, killed: true });
        veterancy.flushAwards();

        expect(shooter.getComponent(UnitComponent).xpMilli).toBe(0);
        expect(getEntityVeterancyRank(shooter)).toBe(0);
    });

    test("boosts damage via both ProjectileSystem and direct CombatSystem, reload speed, and non-compounding max HP", () => {
        const weapon = {
            id: "test-cannon",
            damage: 100,
            range: 6,
            warhead: "ap",
            targets: ["ground"],
            projectile: { type: "instant", speed: 10 },
            versus: { heavy: 1 }
        };
        const expectedDmgPct = [0, 6, 12, 18, 24, 30];
        const expectedReloadPct = [0, 4, 8, 12, 16, 20];
        const expectedHpPct = [0, 6, 12, 18, 24, 30];

        // Direct CombatSystem path
        const direct = makeWorld({ useProjectiles: false });
        const directAttacker = makeUnit(direct.world, { faction: "factionA", cost: 500, maxHealth: 200, damage: 100, attackSpeed: 1 });
        let prevCooldown = Infinity;

        for (let rank = 0; rank <= 5; rank++) {
            setEntityVeterancyRank(directAttacker, rank, { rules: RULES_JSON.veterancy, emotionSystem: direct.emotion });
            const mod = getRankModifiers(rank, RULES_JSON.veterancy);
            expect(mod.damageBonusPercent).toBe(expectedDmgPct[rank]);
            expect(mod.reloadSpeedupPercent).toBe(expectedReloadPct[rank]);
            expect(mod.maxHpBonusPercent).toBe(expectedHpPct[rank]);

            // Max HP scales strictly from baseMaxHealth = 200 (never compounds!).
            expect(directAttacker.getComponent(UnitComponent).baseMaxHealth).toBe(200);
            expect(directAttacker.getComponent(HealthComponent).maxHealth).toBe(Math.round(200 * (1 + expectedHpPct[rank] / 100)));

            const cd = effectiveCooldownMs(directAttacker, directAttacker.getComponent(CombatComponent));
            expect(cd).toBeLessThan(prevCooldown);
            prevCooldown = cd;

            const dummy = makeUnit(direct.world, { faction: "factionB", cost: 100, maxHealth: 1000, damage: 0 });
            direct.combat.performAttack(directAttacker, dummy);
            expect(1000 - dummy.getComponent(HealthComponent).currentHealth).toBe(Math.round(100 * (1 + expectedDmgPct[rank] / 100)));
        }

        // ProjectileSystem instant path (weapon damage)
        const proj = makeWorld({ useProjectiles: true });
        const projAttacker = makeUnit(proj.world, { faction: "factionA", cost: 500, maxHealth: 200, damage: 100, weapon });
        setEntityVeterancyRank(projAttacker, 5, { rules: RULES_JSON.veterancy, emotionSystem: proj.emotion });
        const dummy = makeUnit(proj.world, { faction: "factionB", cost: 100, maxHealth: 1000, damage: 0, x: 100 });
        dummy.getComponent(TransformComponent).rotation = Math.PI;
        proj.combat.performAttack(projAttacker, dummy);
        expect(1000 - dummy.getComponent(HealthComponent).currentHealth).toBe(130);

        // Building target remains neutral in modifiers.
        const bld = proj.world.createEntity();
        bld.addComponent(new BuildingComponent("turret", "factionA", 500));
        expect(getEntityVeterancyRank(bld)).toBe(0);
    });

    test("applies out-of-combat self-repair only at Ranks 3-5 after delay", () => {
        const { world, veterancy } = makeWorld();
        const units = [0, 1, 2, 3, 4, 5].map((rank) => {
            const u = makeUnit(world, { faction: "factionA", cost: 500, maxHealth: 1000, damage: 0 });
            setEntityVeterancyRank(u, rank, { rules: RULES_JSON.veterancy });
            const hp = u.getComponent(HealthComponent);
            hp.currentHealth = 500;
            u.getComponent(UnitComponent).lastCombatMs = world.simTimeMs;
            return { rank, u, hp };
        });

        // Within 5s combat delay: no unit heals.
        world.simTimeMs = 4000;
        veterancy.update(4);
        for (const { hp } of units) expect(hp.currentHealth).toBe(500);

        // Advance past delay and heal for 2 full seconds out of combat.
        world.simTimeMs = 6000;
        veterancy.update(1);
        world.simTimeMs = 7000;
        veterancy.update(1);

        expect(units[0].hp.currentHealth).toBe(500);
        expect(units[1].hp.currentHealth).toBe(500);
        expect(units[2].hp.currentHealth).toBe(500);
        expect(units[3].hp.currentHealth).toBe(502); // 1 HP/s * 2s
        expect(units[4].hp.currentHealth).toBe(504); // 2 HP/s * 2s
        expect(units[5].hp.currentHealth).toBe(508); // 4 HP/s * 2s

        // Taking damage resets lastCombatMs and pauses self-repair.
        veterancy.recordDamage({ attackerId: null, target: units[5].u, damage: 10, maxHealth: units[5].hp.maxHealth, killed: false });
        units[5].hp.currentHealth = 498;
        world.simTimeMs = 9000;
        veterancy.update(2);
        expect(units[5].hp.currentHealth).toBe(498);
    });

    test("triggers EmotionSystem rank_gained and round-trips through loyalty export/restore", () => {
        const { world, emotion } = makeWorld({ useEmotion: true });
        const tank = makeUnit(world, { faction: "factionA", cost: 100, damage: 50, withEmotion: true });
        const em = tank.getComponent(EmotionComponent);
        const initialLoyalty = em.loyalty;
        const initialPride = em.pride;

        // Grant enough XP for Rank 2 (2.5 x 100 = 250,000 milli-XP)
        const res = awardEntityMilliXp(tank, 250_000, { rules: RULES_JSON.veterancy, emotionSystem: emotion });
        expect(res).toEqual({ rankBefore: 0, rankAfter: 2, promoted: true });

        // EmotionSystem flushes rank_gained (+20 loyalty and +40 pride per rank).
        world.simTimeMs = 500;
        emotion.update(0.5);
        expect(em.rank).toBe(2);
        expect(em.loyalty).toBe(initialLoyalty + 40);
        expect(em.pride).toBeGreaterThanOrEqual(initialPride + 74); // +80 pride minus at most 6 step-to-rest

        const exported = exportUnitLoyaltyState(tank);
        expect(exported).toEqual({ unitType: "main-tank", rank: 2, loyalty: em.loyalty });

        const fresh = makeUnit(world, { faction: "factionA", cost: 100, damage: 50, withEmotion: true });
        expect(restoreUnitLoyaltyState(fresh, exported)).toBe(true);
        expect(fresh.getComponent(UnitComponent).rank).toBe(2);
        expect(fresh.getComponent(UnitComponent).veterancy).toBe("veteran");
        expect(fresh.getComponent(EmotionComponent).rank).toBe(2);
        expect(fresh.getComponent(EmotionComponent).loyalty).toBe(em.loyalty);
    });

    test("is deterministic across duplicate runs and mid-battle SaveLoad", () => {
        function setupBattle() {
            Entity.nextId = 1;
            const sim = makeWorld({ useProjectiles: false, useEmotion: true, seed: 777 });
            const a = makeUnit(sim.world, { faction: "factionA", cost: 100, maxHealth: 200, damage: 50, x: 0, y: 0 });
            const b = makeUnit(sim.world, { faction: "factionB", cost: 100, maxHealth: 200, damage: 40, x: 60, y: 0 });
            const c = makeUnit(sim.world, { faction: "factionB", cost: 100, maxHealth: 200, damage: 20, x: 80, y: 0 });
            return { ...sim, a, b, c };
        }

        function stepBattle(sim, steps) {
            for (let i = 0; i < steps; i++) {
                if (sim.a?.active && sim.b?.active) sim.combat.performAttack(sim.a, sim.b);
                else if (sim.a?.active && sim.c?.active) sim.combat.performAttack(sim.a, sim.c);
                if (sim.b?.active && sim.a?.active && i % 2 === 0) sim.combat.performAttack(sim.b, sim.a);
                sim.world.stepFixedTick(0.5);
            }
        }

        const run1 = setupBattle();
        stepBattle(run1, 10);
        const hash1 = hashSimState(run1.world);

        const run2 = setupBattle();
        stepBattle(run2, 5);
        const saved = serializeMatch({ world: run2.world, seed: 777 });
        const loaded = makeWorld({ useProjectiles: false, useEmotion: true, seed: 777 });
        deserializeMatch(saved, { world: loaded.world });
        loaded.a = loaded.world.getEntityById(1);
        loaded.b = loaded.world.getEntityById(2);
        loaded.c = loaded.world.getEntityById(3);
        stepBattle(loaded, 5);
        const hash2 = hashSimState(loaded.world);

        expect(hash2).toBe(hash1);
        expect(loaded.a.getComponent(UnitComponent).rank).toBe(run1.a.getComponent(UnitComponent).rank);
        expect(loaded.a.getComponent(UnitComponent).xpMilli).toBe(run1.a.getComponent(UnitComponent).xpMilli);
        expect(loaded.a.getComponent(HealthComponent).currentHealth).toBe(run1.a.getComponent(HealthComponent).currentHealth);
        expect(DEFAULT_VETERANCY_RULES.maxRank).toBe(5);
    });
});
