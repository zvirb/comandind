/**
 * @jest-environment node
 *
 * Gate tests for AB19: Geneva's small computers and batteries.
 * - `rules.json` `genevaFieldTech` schema validation & data-driven tunables.
 * - Computing Truck (`computing-truck`) bonus inside vs outside 8-tile circle
 *   (range, dispersion, shot scatter, accuracy, reload, velocity) for Geneva
 *   guns/tanks only (not UNCC/NALF).
 * - Two (or three) Computing Trucks do NOT stack.
 * - Destroying the Computing Truck ends the bonus immediately.
 * - Alpine Half-Track Carrier crystal battery: SET_CRYSTAL_BATTERY toggles
 *   silent zero-diesel mode (`engineNoiseLevelOf === 0`, wild herds ignore it),
 *   depletes at 18 s back to diesel, refuses re-activation below 20%, and
 *   recharges to 100% over 24 s while engine has diesel.
 * - Save/Load & deterministic replay parity (`hashSimState`).
 */
import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { World } from "../../World.js";
import { Entity } from "../../Entity.js";
import { CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { EntityFactory } from "../../EntityFactory.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import {
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import {
    effectiveProjectileSpeedTiles,
    hasActiveComputingTruckAura,
    isComputingTruckEntity,
    isGenevaGunOrTank,
    rangefinderAccuracyBonus,
    rangefinderCooldownMultiplier,
    rangefinderDispersionMultiplier,
    rangefinderRangeBonusPx
} from "../rangefinderFireControl.js";
import {
    CrystalBatteryComponent,
    CrystalBatterySystem,
    engineNoiseLevelOf,
    isRunningSilentBattery,
    setCrystalBatteryMode
} from "../../supply/crystalBattery.js";
import { FuelComponent, hasPower } from "../../supply/fuel.js";
import { SupplySystem } from "../../supply/SupplySystem.js";
import { HerdSystem } from "../../economy/HerdSystem.js";
import { validateGameData, formatDataError } from "../../../data/dataValidation.js";
import { DATA_FILES } from "../../../data/gameData.js";
import { COMMAND_TYPES, CommandSystem, createCommand, executeCommand, validateCommand } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { TileMap } from "../../../map/TileMap.js";
import { createMatchState } from "../../../game/matchState.js";

const TILE = 48;
const DATA_DIR = path.resolve(__dirname, "../../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const readDataAsync = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});
const at = (tx, ty = 20) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });

async function createMatch({ seed = 195419 } = {}) {
    Entity.nextId = 1;
    const data = await new GameDataLoader({ fetchFn: readDataAsync }).loadGameData();
    data.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const tileMap = new TileMap({ width: 48, height: 48, tileSize: TILE });
    const world = new World({ seed });
    world.genevaFieldTech = data.rules.genevaFieldTech;
    const match = createMatchState({ startingCredits: 5000 });
    const projectiles = new ProjectileSystem(world, {
        tileMap,
        tileSize: TILE,
        combatRules: data.rules.combat
    });
    const combat = new CombatSystem(world, projectiles, {
        tileMap,
        combatRules: data.rules.combat
    });
    const battery = new CrystalBatterySystem(world);
    const supply = new SupplySystem(world, {
        match,
        rules: data.rules.supply,
        upgrades: data.rules.upgrades,
        tileMap
    });
    const herds = new HerdSystem(world, { tileMap, match, rules: data.rules });
    world.addSystem(new MovementSystem(world));
    world.addSystem(new PathfindingSystem(world, tileMap));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(combat);
    world.addSystem(battery);
    world.addSystem(supply);
    world.addSystem(projectiles);
    const factory = new EntityFactory(world, data, null, { headless: true });

    const stepSeconds = (seconds, dt = 1 / 15) => {
        const ticks = Math.round(seconds / dt);
        for (let i = 0; i < ticks; i++) world.stepFixedTick(dt);
    };

    return { world, data, tileMap, match, projectiles, combat, battery, supply, herds, factory, stepSeconds };
}

function makeComputingTruck(world, tx, ty, faction = "factionC") {
    const pos = at(tx, ty);
    const e = world.createEntity();
    e.addComponent(new TransformComponent(pos.x, pos.y, 0));
    e.addComponent(new HealthComponent(220, "light"));
    const u = new UnitComponent("computing-truck", faction, 900);
    u.unitClass = "vehicle";
    e.addComponent(u);
    e.addComponent(new MovementComponent());
    world.refreshEntity(e);
    return e;
}

describe("AB19: Geneva's small computers and batteries", () => {
    test("rules.json genevaFieldTech validates cleanly against rules.schema.json", () => {
        const raw = Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
        expect(raw.rules.genevaFieldTech).toEqual({
            computingTruck: {
                radiusTiles: 8,
                rangeBonusTiles: 1.0,
                dispersionMultiplier: 0.45,
                accuracyBonus: 0.16,
                reloadMultiplier: 0.88,
                velocityMultiplier: 1.2
            },
            crystalBattery: {
                durationSeconds: 18,
                rechargeSeconds: 24,
                minActivateShare: 0.2
            }
        });
    });

    test("Computing Truck boosts Geneva guns/tanks inside 8 tiles only, never stacks, and ends on loss", async () => {
        const m = await createMatch();
        const tankIn = m.factory.createUnit("main-tank", at(10, 20).x, at(10, 20).y, "factionC");
        const tankOut = m.factory.createUnit("main-tank", at(20, 20).x, at(20, 20).y, "factionC");
        const unccTank = m.factory.createUnit("main-tank", at(11, 20).x, at(11, 20).y, "factionA");
        const target = m.factory.createUnit("harvester", at(16, 20).x, at(16, 20).y, "factionA");

        expect(isGenevaGunOrTank(tankIn)).toBe(true);
        expect(isGenevaGunOrTank(unccTank)).toBe(false);

        const baseRangeIn = rangefinderRangeBonusPx(tankIn, target, { world: m.world, tileSize: TILE });
        const baseDispIn = rangefinderDispersionMultiplier(tankIn, target, { world: m.world, tileSize: TILE });
        const baseAccIn = rangefinderAccuracyBonus(tankIn, target, { world: m.world, tileSize: TILE });

        // One Computing Truck at (14, 20): 4 tiles from tankIn (inside), 6 tiles from tankOut (inside if 14, so place at 8,20 -> 2 inside, 12 outside).
        const truck1 = makeComputingTruck(m.world, 8, 20, "factionC");
        expect(isComputingTruckEntity(truck1)).toBe(true);
        expect(hasActiveComputingTruckAura(tankIn, { world: m.world, tileSize: TILE })).toBe(true);
        expect(hasActiveComputingTruckAura(tankOut, { world: m.world, tileSize: TILE })).toBe(false);
        expect(hasActiveComputingTruckAura(unccTank, { world: m.world, tileSize: TILE })).toBe(false);

        const r1 = rangefinderRangeBonusPx(tankIn, target, { world: m.world, tileSize: TILE });
        const d1 = rangefinderDispersionMultiplier(tankIn, target, { world: m.world, tileSize: TILE });
        const a1 = rangefinderAccuracyBonus(tankIn, target, { world: m.world, tileSize: TILE });
        const c1 = rangefinderCooldownMultiplier(tankIn, tankIn.getComponent("CombatComponent"), target, { world: m.world, tileSize: TILE });
        const v1 = effectiveProjectileSpeedTiles(tankIn, target, tankIn.getComponent("CombatComponent").weapon, { world: m.world, tileSize: TILE });

        expect(r1).toBeGreaterThan(baseRangeIn);
        expect(d1).toBe(0.45);
        expect(a1).toBe(0.16);
        expect(c1).toBe(0.88);
        expect(rangefinderRangeBonusPx(tankOut, target, { world: m.world, tileSize: TILE })).toBe(baseRangeIn);
        expect(rangefinderDispersionMultiplier(tankOut, target, { world: m.world, tileSize: TILE })).toBe(baseDispIn);
        expect(rangefinderAccuracyBonus(tankOut, target, { world: m.world, tileSize: TILE })).toBe(baseAccIn);

        // Second and third Computing Trucks do NOT stack.
        const truck2 = makeComputingTruck(m.world, 9, 20, "factionC");
        const truck3 = makeComputingTruck(m.world, 10, 21, "factionC");
        expect(rangefinderRangeBonusPx(tankIn, target, { world: m.world, tileSize: TILE })).toBe(r1);
        expect(rangefinderDispersionMultiplier(tankIn, target, { world: m.world, tileSize: TILE })).toBe(d1);
        expect(rangefinderAccuracyBonus(tankIn, target, { world: m.world, tileSize: TILE })).toBe(a1);
        expect(rangefinderCooldownMultiplier(tankIn, tankIn.getComponent("CombatComponent"), target, { world: m.world, tileSize: TILE })).toBe(c1);
        expect(effectiveProjectileSpeedTiles(tankIn, target, tankIn.getComponent("CombatComponent").weapon, { world: m.world, tileSize: TILE })).toBe(v1);

        // Destroying all nearby Computing Trucks ends the bonus immediately.
        for (const t of [truck1, truck2, truck3]) {
            t.getComponent(HealthComponent).takeDamage(Infinity);
            t.active = false;
        }
        expect(hasActiveComputingTruckAura(tankIn, { world: m.world, tileSize: TILE })).toBe(false);
        expect(rangefinderRangeBonusPx(tankIn, target, { world: m.world, tileSize: TILE })).toBe(baseRangeIn);
        expect(rangefinderDispersionMultiplier(tankIn, target, { world: m.world, tileSize: TILE })).toBe(baseDispIn);
        expect(rangefinderAccuracyBonus(tankIn, target, { world: m.world, tileSize: TILE })).toBe(baseAccIn);
    });

    test("Alpine Half-Track Carrier switches to silent zero-diesel crystal battery, depletes, and recharges", async () => {
        const m = await createMatch();
        const carrier = m.factory.createUnit("apc", at(10, 20).x, at(10, 20).y, "factionC");
        const unccApc = m.factory.createUnit("apc", at(12, 20).x, at(12, 20).y, "factionA");

        expect(carrier.hasComponent(CrystalBatteryComponent)).toBe(true);
        expect(unccApc.hasComponent(CrystalBatteryComponent)).toBe(false);

        const bat = carrier.getComponent(CrystalBatteryComponent);
        const fuel = carrier.getComponent(FuelComponent);
        expect(bat.capacityMs).toBe(18000);
        expect(bat.rechargeMs).toBe(24000);
        expect(bat.level()).toBe(1);
        expect(engineNoiseLevelOf(carrier)).toBeGreaterThan(0);
        expect(m.herds.dangers()).toHaveLength(2);

        // Validate and execute SET_CRYSTAL_BATTERY command.
        const cmd = createCommand(COMMAND_TYPES.SET_CRYSTAL_BATTERY, { entityIds: [carrier.id], enabled: true }, { tick: 1, playerId: "factionC", seq: 0 });
        expect(validateCommand(cmd).valid).toBe(true);
        const res = executeCommand(cmd, { world: m.world, match: m.match });
        expect(res.ok).toBe(true);
        expect(isRunningSilentBattery(carrier)).toBe(true);
        expect(engineNoiseLevelOf(carrier)).toBe(0);
        expect(hasPower(carrier)).toBe(true);
        // Wild animals ignore the silent battery carrier.
        expect(m.herds.dangers()).toHaveLength(1);

        // Move for 6 s: zero diesel burned even if tank is empty.
        const startFuel = fuel.amount;
        fuel.burn(10); // manual burn ignored on crystal battery
        expect(fuel.amount).toBe(startFuel);
        carrier.getComponent(TransformComponent).x += TILE * 3;
        m.stepSeconds(6);
        expect(fuel.amount).toBe(startFuel);
        expect(bat.chargeMs).toBeLessThan(13000);
        expect(bat.chargeMs).toBeGreaterThan(11000);

        // Drain the rest (12 s, rounded dt = 67 ms/tick) -> battery hits 0 and switches back to diesel automatically.
        for (let i = 0; i < 185 && bat.active; i++) m.world.stepFixedTick(1 / 15);
        expect(bat.active).toBe(false);
        expect(bat.chargeMs).toBe(0);
        expect(fuel.onCrystalBattery).toBe(false);
        expect(isRunningSilentBattery(carrier)).toBe(false);
        expect(engineNoiseLevelOf(carrier)).toBeGreaterThan(0);
        // Cannot reactivate below 20% minimum share.
        expect(setCrystalBatteryMode(carrier, true)).toBe(false);

        // Engine recharges back above 20% within ~5 s and to 100% over 24 s.
        m.stepSeconds(6);
        expect(bat.canActivate()).toBe(true);
        m.stepSeconds(19);
        expect(bat.chargeMs).toBe(bat.capacityMs);
        expect(bat.level()).toBe(1);
    });

    test("Save/Load and command replay preserve CrystalBatteryComponent deterministically", async () => {
        const setup = async () => {
            const m = await createMatch();
            const carrier = m.factory.createUnit("apc", at(10, 20).x, at(10, 20).y, "factionC");
            const cmds = new CommandSystem({ defaultPlayerId: "factionC" });
            cmds.enqueue(COMMAND_TYPES.SET_CRYSTAL_BATTERY, { entityIds: [carrier.id], enabled: true }, { tick: 1, playerId: "factionC" });
            cmds.processTick(1, { world: m.world, match: m.match });
            m.stepSeconds(5);
            return { m, carrier };
        };

        const runA = await setup();
        const saved = serializeMatch({ world: runA.m.world, match: runA.m.match });
        runA.m.stepSeconds(6);
        const expectedHash = hashSimState(runA.m.world, runA.m.match);

        const restoredWorld = new World({ seed: 195419 });
        deserializeMatch(saved, { world: restoredWorld });
        const restoredCarrier = [...restoredWorld.entities].find((e) => e.id === runA.carrier.id);
        expect(restoredCarrier.getComponent(CrystalBatteryComponent)).toMatchObject({
            active: true,
            capacityMs: 18000,
            rechargeMs: 24000
        });
        expect(restoredCarrier.getComponent(CrystalBatteryComponent).chargeMs).toBeLessThan(18000);

        const runB = await setup();
        runB.m.stepSeconds(6);
        expect(hashSimState(runB.m.world, runB.m.match)).toBe(expectedHash);
    });
});
