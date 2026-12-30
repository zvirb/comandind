/**
 * @jest-environment node
 *
 * Tests for C09: Anti-air rules — air units are only hit by AA-capable
 * weapons, AA-only weapons ignore ground targets, weapon.targets overrides
 * stale combat flags, and parked aircraft count as ground targets.
 */

import {
    CombatComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    World
} from "../../index.js";
import { AIR_STATES, AircraftComponent } from "../../air/AirUnits.js";
import { splashHits } from "../splash.js";
import {
    canReach,
    canWeaponHitAir,
    canWeaponHitGround,
    hitOn,
    isAirTarget,
    targetCost
} from "../targeting.js";

function makeWeapon({ targets, damage = 40, splash = null }) {
    return {
        id: `test-${targets.join("-")}`,
        damage,
        warhead: "ap",
        versus: { none: 1, light: 1, heavy: 1 },
        targets,
        splash
    };
}

function makeUnit(world, {
    unitType = "tank",
    faction = "factionA",
    x = 0,
    y = 0,
    movementClass = "tracked",
    weapon = null,
    canAttackGround = true,
    canAttackAir = false,
    aircraftState = null
} = {}) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(x, y));
    entity.addComponent(new UnitComponent(unitType, faction, 0, faction));
    entity.addComponent(new HealthComponent(200));
    const movement = new MovementComponent(60);
    movement.movementClass = movementClass;
    entity.addComponent(movement);
    if (weapon !== null) {
        const combat = new CombatComponent(weapon.damage, 300, 1);
        combat.weapon = weapon;
        combat.canAttackGround = canAttackGround;
        combat.canAttackAir = canAttackAir;
        entity.addComponent(combat);
    }
    if (aircraftState !== null) {
        entity.addComponent(new AircraftComponent(unitType, { state: aircraftState }));
    }
    world.refreshEntity(entity);
    return entity;
}

describe("C09 Anti-air rules", () => {
    test("ground-only weapons cannot hit, auto-target, or splash flying aircraft", () => {
        const world = new World();
        const gun = makeWeapon({ targets: ["ground"], damage: 50, splash: { radius: 2, edgeDamage: 0.5 } });
        const tank = makeUnit(world, { faction: "factionA", weapon: gun, canAttackGround: true, canAttackAir: false });
        const heli = makeUnit(world, {
            unitType: "helicopter",
            faction: "factionB",
            x: 100,
            movementClass: "air",
            aircraftState: AIR_STATES.FLYING
        });
        const airMover = makeUnit(world, {
            unitType: "bomber",
            faction: "factionB",
            x: 110,
            movementClass: "air"
        });

        const combat = tank.getComponent(CombatComponent);
        expect(isAirTarget(heli)).toBe(true);
        expect(isAirTarget(airMover)).toBe(true);
        expect(canWeaponHitAir(combat)).toBe(false);
        expect(canReach(combat, heli)).toBe(false);
        expect(hitOn(combat, heli)).toBe(0);
        expect(hitOn(combat, airMover)).toBe(0);
        expect(targetCost(tank, heli, 100)).toBe(Infinity);

        const fakeGrid = {
            within: () => [
                { entity: heli, x: 100, y: 0, halfW: 0, halfH: 0 },
                { entity: airMover, x: 110, y: 0, halfW: 0, halfH: 0 }
            ]
        };
        const hits = splashHits({
            x: 100, y: 0, weapon: gun, attacker: tank, attackerId: tank.id,
            attackerSide: "factionA", canAttackGround: true, canAttackAir: false
        }, fakeGrid, { tileSize: 48, friendlyFire: true });
        expect(hits).toEqual([]);
    });

    test("weapon.targets without 'air' blocks air damage even if combat.canAttackAir is true", () => {
        const world = new World();
        const groundOnly = makeWeapon({ targets: ["ground"], damage: 45 });
        const shooter = makeUnit(world, { faction: "factionA", weapon: groundOnly, canAttackGround: true, canAttackAir: true });
        const plane = makeUnit(world, { unitType: "fighter", faction: "factionB", x: 100, movementClass: "air", aircraftState: AIR_STATES.FLYING });

        expect(canWeaponHitAir(shooter.getComponent(CombatComponent))).toBe(false);
        expect(hitOn(shooter.getComponent(CombatComponent), plane)).toBe(0);
    });

    test("AA-capable and dual-purpose weapons hit flying aircraft", () => {
        const world = new World();
        const aaOnly = makeWeapon({ targets: ["air"], damage: 60 });
        const dual = makeWeapon({ targets: ["ground", "air"], damage: 30 });
        const sam = makeUnit(world, { unitType: "aa-gun", faction: "factionA", weapon: aaOnly, canAttackGround: false, canAttackAir: true });
        const flak = makeUnit(world, { unitType: "flak", faction: "factionA", weapon: dual, canAttackGround: true, canAttackAir: true });
        const plane = makeUnit(world, { unitType: "fighter", faction: "factionB", x: 100, movementClass: "air", aircraftState: AIR_STATES.FLYING });
        const groundTank = makeUnit(world, { faction: "factionB", x: 100, movementClass: "tracked" });

        expect(canWeaponHitAir(sam.getComponent(CombatComponent))).toBe(true);
        expect(canWeaponHitGround(sam.getComponent(CombatComponent))).toBe(false);
        expect(hitOn(sam.getComponent(CombatComponent), plane)).toBeGreaterThan(0);
        expect(hitOn(sam.getComponent(CombatComponent), groundTank)).toBe(0);
        expect(targetCost(sam, groundTank, 100)).toBe(Infinity);
        expect(Number.isFinite(targetCost(sam, plane, 100))).toBe(true);

        expect(canWeaponHitAir(flak.getComponent(CombatComponent))).toBe(true);
        expect(canWeaponHitGround(flak.getComponent(CombatComponent))).toBe(true);
        expect(hitOn(flak.getComponent(CombatComponent), plane)).toBeGreaterThan(0);
        expect(hitOn(flak.getComponent(CombatComponent), groundTank)).toBeGreaterThan(0);
    });

    test("parked aircraft on a helipad are treated as ground targets", () => {
        const world = new World();
        const groundOnly = makeWeapon({ targets: ["ground"], damage: 40 });
        const aaOnly = makeWeapon({ targets: ["air"], damage: 40 });
        const tank = makeUnit(world, { faction: "factionA", weapon: groundOnly, canAttackGround: true, canAttackAir: false });
        const sam = makeUnit(world, { faction: "factionA", weapon: aaOnly, canAttackGround: false, canAttackAir: true });
        const parked = makeUnit(world, {
            unitType: "helicopter",
            faction: "factionB",
            x: 100,
            movementClass: "air",
            aircraftState: AIR_STATES.PARKED
        });

        expect(isAirTarget(parked)).toBe(false);
        expect(hitOn(tank.getComponent(CombatComponent), parked)).toBeGreaterThan(0);
        expect(hitOn(sam.getComponent(CombatComponent), parked)).toBe(0);
    });
});
