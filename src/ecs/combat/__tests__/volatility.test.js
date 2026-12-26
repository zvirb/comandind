/** @jest-environment node */
/**
 * Deterministic tests for Geneva's (factionC) unstable chemical compound
 * volatility: Tier 1 safe, Tier 2 death blast only, Tier 3–4 cook-off,
 * breech misfire, chain-detonation safety, and save/load determinism.
 */
import fs from "fs";
import * as PIXI from "pixi.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { Entity } from "../../Entity.js";
import { EntityFactory, HealthComponent, TransformComponent, World } from "../../index.js";
import {
    VolatileComponent,
    checkVolatileCookOff,
    checkVolatileMisfire,
    detonateVolatile
} from "../volatility.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const T = 48;

let gameData;

beforeAll(async () => {
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

function newWorld(seed = 42) {
    const world = new World();
    world.seed = seed;
    const factory = new EntityFactory(world, gameData);
    return { world, factory };
}

describe("Geneva volatile chemical compound rules", () => {
    test("Tier 1 units and UNCC/NALF tanks have zero volatility", () => {
        const { factory } = newWorld();
        expect(factory.createUnit("scout", 0, 0, "factionC").hasComponent(VolatileComponent)).toBe(false);
        expect(factory.createUnit("supply-truck", 0, 0, "factionC").hasComponent(VolatileComponent)).toBe(false);
        expect(factory.createUnit("main-tank", 0, 0, "factionA").hasComponent(VolatileComponent)).toBe(false);
        expect(factory.createUnit("heavy-tank", 0, 0, "factionB").hasComponent(VolatileComponent)).toBe(false);
    });

    test("Tier 2 Geneva tanks detonate on death (friend and foe) with zero misfire or cook-off", () => {
        const { world, factory } = newWorld();
        const tank = factory.createUnit("main-tank", 10 * T, 10 * T, "factionC");
        const vol = tank.getComponent(VolatileComponent);
        expect(vol).toBeDefined();
        expect(vol.cookOffChance).toBe(0);
        expect(vol.misfireChance).toBe(0);

        const friend = factory.createUnit("rifle", 10.8 * T, 10 * T, "factionC");
        const foe = factory.createUnit("rifle", 10 * T, 10.8 * T, "factionA");
        const far = factory.createUnit("rifle", 16 * T, 10 * T, "factionA");

        tank.active = false;
        detonateVolatile(world, tank, T);

        expect(friend.getComponent(HealthComponent).currentHealth).toBeLessThan(friend.getComponent(HealthComponent).maxHealth);
        expect(foe.getComponent(HealthComponent).currentHealth).toBeLessThan(foe.getComponent(HealthComponent).maxHealth);
        expect(far.getComponent(HealthComponent).currentHealth).toBe(far.getComponent(HealthComponent).maxHealth);
        // Calling twice never double-detonates
        const hitsAgain = detonateVolatile(world, tank, T);
        expect(hitsAgain).toEqual([]);
    });

    test("Tier 3–4 Geneva units carry full instability and resolve chain detonations safely", () => {
        const { world, factory } = newWorld(7);
        const a = factory.createUnit("heavy-tank", 10 * T, 10 * T, "factionC");
        const b = factory.createUnit("special-2", 11 * T, 10 * T, "factionC");
        const volA = a.getComponent(VolatileComponent);
        const volB = b.getComponent(VolatileComponent);

        expect(volA.cookOffChance).toBeGreaterThan(0);
        expect(volA.misfireChance).toBeGreaterThan(0);
        // Force B near death so A's volatile blast kills and chains B
        b.getComponent(HealthComponent).currentHealth = 10;
        a.active = false;
        detonateVolatile(world, a, T);

        expect(volA.detonated).toBe(true);
        expect(b.active).toBe(false);
        expect(volB.detonated).toBe(true);
    });

    test("critical-damage cook-off and breech misfire are deterministic by seed and tick", () => {
        const runScenario = (seed) => {
            Entity.nextId = 1;
            const { world, factory } = newWorld(seed);
            const tank = factory.createUnit("heavy-tank", 10 * T, 10 * T, "factionC");
            const vol = tank.getComponent(VolatileComponent);
            vol.cookOffChance = 0.5;
            vol.misfireChance = 0.5;
            const hp = tank.getComponent(HealthComponent);
            hp.currentHealth = Math.floor(hp.maxHealth * 0.25);

            const misfires = [];
            const cookOffs = [];
            for (let t = 1; t <= 20; t++) {
                world.tick = t;
                if (tank.active) misfires.push(checkVolatileMisfire(world, tank, T));
                if (tank.active) cookOffs.push(checkVolatileCookOff(world, tank, T));
            }
            return { misfires, cookOffs, shotsFired: vol.shotsFired, hitsTaken: vol.hitsTaken };
        };

        expect(runScenario(12345)).toEqual(runScenario(12345));
    });

    test("misfire splash chains detonation into killed neighboring volatile vehicles", () => {
        const { world, factory } = newWorld(42);
        const shooter = factory.createUnit("heavy-tank", 10 * T, 10 * T, "factionC");
        const neighbor = factory.createUnit("special-2", 10.6 * T, 10 * T, "factionC");
        const shooterVol = shooter.getComponent(VolatileComponent);
        shooterVol.misfireChance = 1;
        shooterVol.misfireDamage = 30;
        neighbor.getComponent(HealthComponent).currentHealth = 5;

        expect(checkVolatileMisfire(world, shooter, T)).toBe(true);
        expect(shooter.active).toBe(true);
        expect(neighbor.active).toBe(false);
        expect(neighbor.getComponent(VolatileComponent).detonated).toBe(true);
    });

    test("VolatileComponent survives deterministic save/load intact", () => {
        const { world, factory } = newWorld(99);
        const tank = factory.createUnit("special-1", 5 * T, 5 * T, "factionC");
        tank.getComponent(VolatileComponent).shotsFired = 4;
        tank.getComponent(VolatileComponent).hitsTaken = 2;

        const saved = serializeMatch({ world });
        const restoredWorld = new World();
        deserializeMatch(saved, { world: restoredWorld });
        const restoredTank = [...restoredWorld.entities].find((e) => e.id === tank.id);
        expect(restoredTank.getComponent(VolatileComponent)).toMatchObject({
            deathDamage: 70,
            deathRadius: 2.5,
            cookOffThreshold: 0.35,
            cookOffChance: 0.18,
            misfireChance: 0.06,
            misfireDamage: 22,
            shotsFired: 4,
            hitsTaken: 2,
            detonated: false
        });
        expect(restoredTank.getComponent(TransformComponent).x).toBe(5 * T);
    });
});
