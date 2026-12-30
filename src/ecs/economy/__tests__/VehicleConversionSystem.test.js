/**
 * @jest-environment node
 */
import fs from "node:fs";
import path from "node:path";
import { World } from "../../World.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { TransportComponent, boardPassenger, unloadPassengers } from "../../transport/UnitTransportSystem.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { StealthSystem } from "../../StealthSystem.js";
import { WreckSalvageSystem } from "../WreckSalvageSystem.js";
import { DayNightSystem } from "../../DayNightSystem.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { evaluateVehicleKitOptions } from "../../../ui/selectionPanelModel.js";
import { STANCES } from "../../combat/stances.js";
import {
    ATTACK_KITS,
    DEFAULT_CONVERSION_RULES,
    VehicleConversionSystem,
    commandeerTownVehicle,
    countsAsArmyUnit,
    getRoadSpeedBonusMultiplier,
    isUnmodifiedCivilianVehicle
} from "../VehicleConversionSystem.js";

const TILE = 48;
const WEAPONS = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../../../../public/assets/data/weapons.json"), "utf8")
);

function addVehicle(world, unitType, tx, ty, faction = "factionB", capacity = 6) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(240, "light"));
    const u = new UnitComponent(unitType, faction, 300);
    u.unitClass = "vehicle";
    e.addComponent(u);
    const mv = new MovementComponent();
    mv.movementClass = "wheeled";
    e.addComponent(mv);
    e.addComponent(new TransportComponent({ capacity }));
    e.addComponent(new CommandComponent());
    world.refreshEntity(e);
    return e;
}

function addUnit(world, unitType, tx, ty, faction = "factionB", combatOpts = null) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(80, "none"));
    const u = new UnitComponent(unitType, faction, 100);
    u.unitClass = "infantry";
    e.addComponent(u);
    const mv = new MovementComponent();
    mv.movementClass = "infantry";
    e.addComponent(mv);
    if (combatOpts) {
        const c = new CombatComponent(combatOpts.damage ?? 12, (combatOpts.rangeTiles ?? 4) * TILE, combatOpts.cooldownMs ?? 500);
        c.lastAttackTime = -Infinity;
        e.addComponent(c);
    }
    world.refreshEntity(e);
    return e;
}

function addBuilding(world, buildingType, tx, ty, faction = "factionB") {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new BuildingComponent(buildingType, faction, TILE, TILE));
    world.refreshEntity(e);
    return e;
}

describe("AB31 Front civilian-bodied cars, vans, pickups and 9 Attack Kits", () => {
    test("road speed bonus gives +35% on roads/bridges once (no double multiply with DayNightSystem); F8 skips empty unmodified vehicles", () => {
        const world = new World();
        const tileMap = new TileMap({ width: 12, height: 12, tileSize: TILE });
        tileMap.setTerrain(2, 2, TERRAIN.ROAD);
        tileMap.setTerrain(3, 2, TERRAIN.BRIDGE);

        const conv = new VehicleConversionSystem(world, { tileMap, tileSize: TILE, weapons: WEAPONS });
        world.addSystem(conv);
        const car = addVehicle(world, "road-car", 2, 2, "factionB", 4);

        expect(getRoadSpeedBonusMultiplier(car, tileMap)).toBeCloseTo(1.35);
        expect(world.getSpeedMultiplier(car, car.getComponent(MovementComponent), car.getComponent(TransformComponent))).toBeCloseTo(1.35);

        // Composing with DayNightSystem at noon must remain exactly 1.35x (no double multiply).
        const match = createMatchState({ timeOfDay: "day" });
        const dayNight = new DayNightSystem(world, { tileMap, match, tileSize: TILE });
        world.addSystem(dayNight);
        dayNight.attachToWorld(world);
        expect(world.getSpeedMultiplier(car, car.getComponent(MovementComponent), car.getComponent(TransformComponent))).toBeCloseTo(1.35);

        car.getComponent(TransformComponent).x = 3.5 * TILE;
        expect(getRoadSpeedBonusMultiplier(car, tileMap)).toBeCloseTo(1.35);
        car.getComponent(TransformComponent).x = 5.5 * TILE;
        expect(getRoadSpeedBonusMultiplier(car, tileMap)).toBe(1);

        expect(isUnmodifiedCivilianVehicle(car)).toBe(true);
        expect(countsAsArmyUnit(car)).toBe(false);
        car.getComponent(TransportComponent).passengerIds.push(999);
        expect(countsAsArmyUnit(car)).toBe(true);
    });

    test("embarked passengers fire from windows/beds unless on hold_fire, breaking U14 disguise when they shoot", () => {
        const world = new World();
        world.simTimeMs = 0;
        const stealth = new StealthSystem(world, { tileSize: TILE });
        const conv = new VehicleConversionSystem(world, { tileSize: TILE, weapons: WEAPONS });
        world.addSystem(stealth);
        world.addSystem(conv);

        const van = addVehicle(world, "panel-van", 20, 20, "factionB", 6);
        const raider = addUnit(world, "smg-raider", 20, 20, "factionB", { damage: 15, rangeTiles: 5, cooldownMs: 500 });
        expect(boardPassenger(world, van, raider).ok).toBe(true);

        const enemy = addUnit(world, "rifle", 23, 20, "factionA");
        const enemyHp = enemy.getComponent(HealthComponent);
        const initialHp = enemyHp.currentHealth;

        // hold_fire keeps passengers quiet and disguise intact.
        van.getComponent(CommandComponent).stance = STANCES.HOLD_FIRE;
        stealth.invalidateCache();
        expect(stealth.isDisguisedToSide(van, "factionA")).toBe(true);
        expect(conv.stepEmbarkedPassengerFire()).toBe(0);
        expect(enemyHp.currentHealth).toBe(initialHp);
        expect(stealth.isDisguisedToSide(van, "factionA")).toBe(true);

        // Switching off hold_fire lets the passenger shoot and breaks disguise.
        van.getComponent(CommandComponent).stance = STANCES.AGGRESSIVE;
        expect(conv.stepEmbarkedPassengerFire()).toBe(1);
        expect(enemyHp.currentHealth).toBe(initialHp - 15);
        expect(stealth.isDisguisedToSide(van, "factionA")).toBe(false);
    });

    test("town commandeering honours abandoned/friendly vs neutral trust rules, refuses emergency vehicles, and unloads cleanly", () => {
        const world = new World();
        const soldier = addUnit(world, "wadi-runner", 4, 4, "factionB");
        const onSpawnVehicle = ({ unitType, x, y, faction }) => addVehicle(world, unitType, Math.floor(x / TILE), Math.floor(y / TILE), faction, 4);

        // Emergency vehicles are protected.
        expect(commandeerTownVehicle({
            soldier,
            parkedVehicle: { kind: "ambulance", emergency: true },
            town: { abandoned: true },
            world,
            onSpawnVehicle
        })).toEqual({ ok: false, reason: "emergency_vehicle_protected" });

        // Abandoned town: free, zero trust loss, soldier embarks and can disembark cleanly.
        const abandonedTown = { abandoned: true, trust: { factionB: 0 } };
        const r1 = commandeerTownVehicle({
            soldier,
            parkedVehicle: { kind: "taxi", x: 5 * TILE, y: 5 * TILE },
            town: abandonedTown,
            world,
            onSpawnVehicle
        });
        expect(r1.ok).toBe(true);
        expect(r1.unitType).toBe("road-car");
        expect(r1.trustDelta).toBe(0);
        expect(soldier.active).toBe(false);
        expect(soldier.getComponent(UnitComponent).embarkedInId).toBe(r1.vehicle.id);
        const unloaded = unloadPassengers(world, r1.vehicle, { tileSize: TILE });
        expect(unloaded.ok).toBe(true);
        expect(unloaded.unloadedIds).toEqual([soldier.id]);
        expect(soldier.active).toBe(true);

        // Neutral town: -10 trust.
        const soldier2 = addUnit(world, "militia-fighter", 4, 4, "factionB");
        const neutralTown = { abandoned: false, trust: { factionB: 20 } };
        const r2 = commandeerTownVehicle({
            soldier: soldier2,
            parkedVehicle: { kind: "van", x: 6 * TILE, y: 5 * TILE },
            town: neutralTown,
            world,
            onSpawnVehicle
        });
        expect(r2.ok).toBe(true);
        expect(r2.unitType).toBe("panel-van");
        expect(r2.trustDelta).toBe(-DEFAULT_CONVERSION_RULES.commandeerTrustPenalty);
        expect(neutralTown.trust.factionB).toBe(10);
    });

    test("workshop (8 s) vs Salvage Mechanic (12 s) refit via CONVERT_VEHICLE command with 50% EC10 wreck-scrap discount", () => {
        const match = createMatchState({ startingResources: { food: 50, concrete: 50, steel: 20, copper: 20, diesel: 20, "dirty-energy": 10 } });
        const world = new World();
        const salvage = new WreckSalvageSystem(world, { match, tileSize: TILE });
        salvage.scrapCreditsBySide.set("factionB", 10);
        const conv = new VehicleConversionSystem(world, { match, tileSize: TILE, weapons: WEAPONS, wreckSalvage: salvage });
        world.addSystem(conv);

        const car = addVehicle(world, "road-car", 5, 5, "factionB", 4);
        addBuilding(world, "desert-workshop", 6, 5, "factionB");

        const uiModel = evaluateVehicleKitOptions([car], { converterAvailable: true, scrapCredits: 10 });
        expect(uiModel.mode).toBe("options");
        expect(uiModel.kits.map((k) => k.id)).toEqual([
            "twin-gun-raider-car",
            "recoilless-ambush-car",
            "clockwork-charge-car"
        ]);
        expect(uiModel.kits[0].cost.steel).toBe(3);

        const cmdSys = new CommandSystem({ defaultPlayerId: "factionB", enforceOwnership: true });
        cmdSys.enqueue(COMMAND_TYPES.CONVERT_VEHICLE, { entityIds: [car.id], kitId: "twin-gun-raider-car" }, { tick: 0, playerId: "factionB" });
        const [result] = cmdSys.processTick(0, { world, match });
        expect(result.ok).toBe(true);
        expect(result.details[0].durationSec).toBe(8);
        expect(result.details[0].cost.steel).toBe(3); // 50% off 6
        expect(result.details[0].scrapUsed).toBe(3);
        expect(getFactionResources(match, "factionB").steel).toBe(17);

        expect(evaluateVehicleKitOptions([car]).mode).toBe("converting");

        world.update(8);
        expect(car.getComponent(UnitComponent).attackKitId).toBe("twin-gun-raider-car");
        expect(car.getComponent(TransportComponent).capacity).toBe(2);
        expect(car.getComponent(CombatComponent)).not.toBeNull();
        expect(countsAsArmyUnit(car)).toBe(true);

        const truck = addVehicle(world, "pickup-truck", 10, 10, "factionB", 6);
        addUnit(world, "salvage-mechanic", 10, 11, "factionB");
        const res2 = conv.startConversion(truck, "heavy-mg-technical");
        expect(res2.ok).toBe(true);
        expect(res2.durationSec).toBe(12);
        world.update(11.9);
        expect(truck.getComponent(UnitComponent).attackKitId).toBeUndefined();
        world.update(0.2);
        expect(truck.getComponent(UnitComponent).attackKitId).toBe("heavy-mg-technical");
        expect(truck.getComponent(CombatComponent).weapon.targets).toContain("air");
    });

    test("all 9 Attack Kits exist, Shutter-Gun Van re-disguises after 15 s, Rocket Van reloads, Mortar switches ammo, Clockwork Car bails out driver, Raid Leader buffs modified vehicles", () => {
        expect(Object.keys(ATTACK_KITS)).toHaveLength(9);
        const world = new World();
        world.simTimeMs = 0;
        const stealth = new StealthSystem(world, { tileSize: TILE });
        const bailed = [];
        const blasts = [];
        const conv = new VehicleConversionSystem(world, {
            tileSize: TILE,
            weapons: WEAPONS,
            onSpawnBailout: (info) => { bailed.push(info); return info; },
            onDetonate: (info) => blasts.push(info)
        });
        world.addSystem(stealth);
        world.addSystem(conv);

        // Shutter-Gun Ambush Van retains disguise and re-hides after 15 s.
        const shutter = addVehicle(world, "panel-van", 20, 20, "factionB", 6);
        conv.applyKit(shutter, "shutter-gun-ambush-van");
        stealth.invalidateCache();
        expect(stealth.isDisguisedToSide(shutter, "factionA")).toBe(true);
        stealth.notifyEntityFired(shutter);
        expect(stealth.isDisguisedToSide(shutter, "factionA")).toBe(false);
        world.simTimeMs = 15001;
        expect(stealth.isDisguisedToSide(shutter, "factionA")).toBe(true);

        // Mine & Drum-Trap Van drops traps.
        const mineVan = addVehicle(world, "panel-van", 25, 25, "factionB", 6);
        conv.applyKit(mineVan, "mine-drum-trap-van");
        expect(conv.dropTrap(mineVan, "fuel-drum")).not.toBeNull();
        expect(mineVan.getComponent(UnitComponent).trapsRemaining).toBe(5);

        // Concealed Crate-Rocket Van reloads 4 rockets beside workshop.
        const rocketVan = addVehicle(world, "panel-van", 30, 30, "factionB", 6);
        conv.applyKit(rocketVan, "concealed-crate-rocket-van");
        rocketVan.getComponent(UnitComponent).rocketSalvoRemaining = 0;
        const shop = addBuilding(world, "desert-workshop", 31, 30, "factionB");
        expect(conv.reloadRocketSalvo(rocketVan, shop)).toBe(true);
        expect(rocketVan.getComponent(UnitComponent).rocketSalvoRemaining).toBe(4);

        // Shoot-and-Scoot Mortar Truck supports HE / smoke / flare ammo switching.
        const mortar = addVehicle(world, "pickup-truck", 35, 35, "factionB", 6);
        conv.applyKit(mortar, "shoot-and-scoot-mortar-truck");
        expect(mortar.getComponent(UnitComponent).ammoMode).toBe("he");
        expect(conv.setMortarAmmoMode(mortar, "smoke")).toBe(true);
        expect(mortar.getComponent(UnitComponent).ammoMode).toBe("smoke");
        expect(conv.setMortarAmmoMode(mortar, "invalid")).toBe(false);
        const mortarUi = evaluateVehicleKitOptions([mortar]);
        expect(mortarUi.mode).toBe("converted");
        expect(mortarUi.ammoModes).toEqual(["he", "smoke", "flare"]);
        expect(mortarUi.activeAmmoMode).toBe("smoke");

        // Clockwork Charge Car ejects live militia-fighter 2 tiles before impact (zero suicide crews).
        const bombCar = addVehicle(world, "road-car", 10, 10, "factionB", 4);
        conv.applyKit(bombCar, "clockwork-charge-car");
        const charge = conv.triggerClockworkCharge(bombCar, 12 * TILE, 10.5 * TILE);
        expect(charge).not.toBeNull();
        expect(bailed).toHaveLength(1);
        expect(bailed[0].unitType).toBe("militia-fighter");
        expect(blasts).toHaveLength(1);
        expect(bombCar.active).toBe(false);

        // Raid Leader aura boosts modified Attack Kit vehicles (speed + reload).
        const tech = addVehicle(world, "pickup-truck", 40, 40, "factionB", 6);
        expect(conv.getRaidLeaderAuraMultipliers(tech)).toEqual({ speed: 1, reload: 1 });
        conv.applyKit(tech, "recoilless-at-gun-truck");
        addUnit(world, "raid-leader", 42, 40, "factionB");
        expect(conv.getRaidLeaderAuraMultipliers(tech)).toEqual({
            speed: DEFAULT_CONVERSION_RULES.raidLeaderSpeedMultiplier,
            reload: DEFAULT_CONVERSION_RULES.raidLeaderReloadMultiplier
        });
    });

    test("SaveLoad round-trip preserves both mid-refit timers and completed Attack Kits", () => {
        const match = createMatchState({ startingResources: { food: 50, concrete: 50, steel: 50, copper: 50, diesel: 50, "dirty-energy": 20 } });
        const world = new World();
        const conv = new VehicleConversionSystem(world, { match, tileSize: TILE, weapons: WEAPONS });
        world.addSystem(conv);

        const car = addVehicle(world, "road-car", 5, 5, "factionB", 4);
        addBuilding(world, "desert-workshop", 6, 5, "factionB");
        expect(conv.startConversion(car, "twin-gun-raider-car").ok).toBe(true);

        const mortar = addVehicle(world, "pickup-truck", 8, 8, "factionB", 6);
        conv.applyKit(mortar, "shoot-and-scoot-mortar-truck");
        conv.setMortarAmmoMode(mortar, "flare");

        // Advance halfway (4 s of 8 s).
        world.update(4);
        expect(car.getComponent(UnitComponent).attackKitId).toBeUndefined();
        expect(car.getComponent(UnitComponent).conversionJob.remainingMs).toBe(4000);

        const json = serializeMatch({ world, match, seed: 42, era: "classic" });

        const world2 = new World();
        const conv2 = new VehicleConversionSystem(world2, { match, tileSize: TILE, weapons: WEAPONS });
        world2.addSystem(conv2);
        deserializeMatch(json, { world: world2 });

        const car2 = world2.getEntityById(car.id);
        const mortar2 = world2.getEntityById(mortar.id);
        expect(car2.getComponent(UnitComponent).conversionJob.kitId).toBe("twin-gun-raider-car");
        expect(car2.getComponent(UnitComponent).conversionJob.remainingMs).toBe(4000);
        expect(mortar2.getComponent(UnitComponent).attackKitId).toBe("shoot-and-scoot-mortar-truck");
        expect(mortar2.getComponent(UnitComponent).ammoMode).toBe("flare");

        // Finish remaining 4 s after load.
        world2.update(4);
        expect(car2.getComponent(UnitComponent).attackKitId).toBe("twin-gun-raider-car");
        expect(car2.getComponent(UnitComponent).conversionJob).toBeNull();
        expect(car2.getComponent(CombatComponent)).not.toBeNull();
    });
});
