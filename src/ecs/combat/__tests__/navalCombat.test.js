/**
 * @jest-environment node
 *
 * Tests for NV07: Ship combat roles (gunboat, landing-craft, frigate, cruiser,
 * aircraft-carrier) vs ship/building/tank/aircraft, shore & infantry damage vs
 * naval armour, lone cruiser vs two gunboats duel, independent multi-turret
 * aiming, sinking timer, and SaveLoad round-trip.
 */

import fs from "fs";
import path from "path";
import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    World
} from "../../index.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { damageAgainst } from "../damage.js";
import {
    DEFAULT_SINK_SECONDS,
    NavalCombatSystem,
    ShipTurretComponent,
    SinkingShipComponent,
    aimShipTurrets,
    canShipEngageTarget
} from "../navalCombat.js";

const TILE = 48;
const DATA_DIR = path.resolve(__dirname, "../../../../public/assets/data");
const UNITS = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "units.json"), "utf8"));
const WEAPONS = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "weapons.json"), "utf8"));
const WARHEADS = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "warheads.json"), "utf8"));

function resolveWeapon(weaponId) {
    const raw = WEAPONS[weaponId];
    const wh = WARHEADS[raw.warhead] || { versus: {} };
    return {
        id: weaponId,
        ...raw,
        versus: {
            none: 1,
            light: 1,
            heavy: 1,
            wood: 1,
            concrete: 1,
            aircraft: 1,
            naval: 1,
            ...(wh.versus || {}),
            ...(raw.versus || {})
        }
    };
}

function makeShip(world, unitId, faction, tx, ty) {
    const def = UNITS[unitId];
    const weapon = resolveWeapon(def.weapon);
    const e = world.createEntity();
    e.addComponent(new TransformComponent(tx * TILE, ty * TILE));
    e.addComponent(new UnitComponent(unitId, faction, 0, faction));
    e.addComponent(new HealthComponent(def.health, def.armour));
    const move = new MovementComponent(60);
    move.movementClass = "naval";
    e.addComponent(move);
    const combat = new CombatComponent(weapon.damage, weapon.range * TILE, 1 / weapon.reload);
    combat.weapon = weapon;
    combat.minRange = (weapon.minRange || 0) * TILE;
    combat.canAttackGround = weapon.targets.includes("ground");
    combat.canAttackAir = weapon.targets.includes("air");
    e.addComponent(combat);
    world.refreshEntity(e);
    return { entity: e, def, weapon };
}

function makeTarget(world, { faction = "factionB", tx = 0, ty = 0, armour = "naval", health = 500, isBuilding = false, movementClass = "tracked" } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(tx * TILE, ty * TILE));
    if (isBuilding) {
        e.addComponent(new BuildingComponent("turret", faction, 0, faction));
    } else {
        e.addComponent(new UnitComponent("target", faction, 0, faction));
        const m = new MovementComponent(60);
        m.movementClass = movementClass;
        e.addComponent(m);
    }
    e.addComponent(new HealthComponent(health, armour));
    world.refreshEntity(e);
    return e;
}

describe("NV07 Ship combat: sea, shore, and air", () => {
    test("each ship role hits its intended targets and respects cruiser min-range & spotter rules", () => {
        const world = new World();
        const gunboat = makeShip(world, "gunboat", "factionA", 0, 0).entity;
        const lct = makeShip(world, "landing-craft", "factionA", 0, 0).entity;
        const frigate = makeShip(world, "frigate", "factionA", 0, 0).entity;
        const cruiser = makeShip(world, "cruiser", "factionA", 0, 0).entity;
        const carrier = makeShip(world, "aircraft-carrier", "factionA", 0, 0).entity;

        const enemyShip = makeTarget(world, { tx: 3, armour: "naval", movementClass: "naval" });
        const shoreBuilding = makeTarget(world, { tx: 3, armour: "concrete", isBuilding: true });
        const farBuilding = makeTarget(world, { tx: 10, armour: "concrete", isBuilding: true });
        const tank = makeTarget(world, { tx: 3, armour: "heavy", movementClass: "tracked" });
        const aircraft = makeTarget(world, { tx: 3, armour: "aircraft", movementClass: "air" });

        // Gunboat & landing craft: surface/shore only
        expect(canShipEngageTarget({ attacker: gunboat, target: enemyShip }).ok).toBe(true);
        expect(canShipEngageTarget({ attacker: gunboat, target: shoreBuilding }).ok).toBe(true);
        expect(canShipEngageTarget({ attacker: gunboat, target: tank }).ok).toBe(true);
        expect(canShipEngageTarget({ attacker: gunboat, target: aircraft }).ok).toBe(false);
        expect(canShipEngageTarget({ attacker: lct, target: aircraft }).ok).toBe(false);

        // Frigate & carrier: surface + air
        expect(canShipEngageTarget({ attacker: frigate, target: enemyShip }).ok).toBe(true);
        expect(canShipEngageTarget({ attacker: frigate, target: aircraft }).ok).toBe(true);
        expect(canShipEngageTarget({ attacker: carrier, target: aircraft }).ok).toBe(true);

        // Cruiser: cannot hit inside minRange (3 tiles), needs spotter beyond own sight
        const closeShip = makeTarget(world, { tx: 2, armour: "naval", movementClass: "naval" });
        expect(canShipEngageTarget({ attacker: cruiser, target: closeShip }).reason).toBe("too_close");
        expect(canShipEngageTarget({ attacker: cruiser, target: farBuilding, ownSightTiles: 8, isSpotted: false }).reason).toBe("needs_spotter");
        expect(canShipEngageTarget({ attacker: cruiser, target: farBuilding, ownSightTiles: 8, isSpotted: true }).ok).toBe(true);
    });

    test("rifle small arms do next to nothing vs naval armour compared to AP/HE", () => {
        const rifle = resolveWeapon("rifle");
        const gunboatGun = resolveWeapon("gunboat-gun");
        const cruiserGun = resolveWeapon("cruiser-gun");

        const rifleDmg = damageAgainst(rifle, "naval");
        const apDmg = damageAgainst(gunboatGun, "naval");
        const heDmg = damageAgainst(cruiserGun, "naval");
        expect(rifleDmg).toBeLessThanOrEqual(2);
        expect(apDmg).toBeGreaterThan(rifleDmg * 8);
        expect(heDmg).toBeGreaterThan(apDmg);
    });

    test("gate duel: a lone cruiser loses to two gunboats closing inside minRange", () => {
        const world = new World();
        const cruiser = makeShip(world, "cruiser", "factionA", 0, 0);
        const gb1 = makeShip(world, "gunboat", "factionB", 2, 0);
        const gb2 = makeShip(world, "gunboat", "factionB", 2, 0.5);

        const cHealth = cruiser.entity.getComponent(HealthComponent);
        const gb1Health = gb1.entity.getComponent(HealthComponent);
        const gb2Health = gb2.entity.getComponent(HealthComponent);

        // Simulate 120s of 1s ticks; gunboats stay inside cruiser minRange (3 tiles).
        for (let t = 0; t < 120 && !cHealth.isDead && (!gb1Health.isDead || !gb2Health.isDead); t++) {
            const cShot = canShipEngageTarget({ attacker: cruiser.entity, target: gb1.entity });
            if (cShot.ok && t % Math.round(cruiser.weapon.reload) === 0) {
                gb1Health.takeDamage(cShot.damage);
            }
            for (const gb of [gb1, gb2]) {
                const h = gb.entity.getComponent(HealthComponent);
                if (h.isDead) continue;
                const gShot = canShipEngageTarget({ attacker: gb.entity, target: cruiser.entity });
                if (gShot.ok) cHealth.takeDamage(gShot.damage / gb.weapon.reload);
            }
        }
        expect(cHealth.isDead).toBe(true);
        expect(!gb1Health.isDead || !gb2Health.isDead).toBe(true);
    });

    test("multi-turret ships aim independently, sink over time, and round-trip through SaveLoad", () => {
        const world = new World();
        const sys = new NavalCombatSystem(world, { sinkSeconds: DEFAULT_SINK_SECONDS });
        world.addSystem(sys);

        const ship = makeShip(world, "frigate", "factionA", 0, 0).entity;
        ship.addComponent(new ShipTurretComponent([
            { id: "deck", weapon: resolveWeapon("gunboat-gun"), canAttackGround: true, canAttackAir: false, range: 6 * TILE },
            { id: "aa", weapon: resolveWeapon("frigate-gun"), canAttackGround: false, canAttackAir: true, range: 8 * TILE }
        ]));
        world.refreshEntity(ship);

        const enemyShip = makeTarget(world, { tx: 4, ty: 0, armour: "naval", movementClass: "naval" });
        const enemyAir = makeTarget(world, { tx: 0, ty: 4, armour: "aircraft", movementClass: "air" });

        const aimed = aimShipTurrets(ship, [enemyShip, enemyAir]);
        expect(aimed.find((a) => a.turretId === "deck").targetId).toBe(enemyShip.id);
        expect(aimed.find((a) => a.turretId === "aa").targetId).toBe(enemyAir.id);
        expect(aimed[0].facing).toBeCloseTo(0, 2);
        expect(aimed[1].facing).toBeCloseTo(Math.PI / 2, 2);

        // Save / load preserves ShipTurretComponent
        const saved = serializeMatch({ world, match: { players: null }, seed: 3 });
        const restored = new World();
        deserializeMatch(saved, { world: restored });
        const rShip = [...restored.entities].find((e) => e.getComponent(ShipTurretComponent));
        expect(rShip.getComponent(ShipTurretComponent).turrets).toHaveLength(2);

        // Destroy ship -> sinks over DEFAULT_SINK_SECONDS then deactivates
        ship.getComponent(HealthComponent).takeDamage(9999);
        world.update(1.0);
        const sinking = ship.getComponent(SinkingShipComponent);
        expect(sinking).toBeDefined();
        expect(sinking.progress()).toBeCloseTo(1.0 / DEFAULT_SINK_SECONDS, 2);
        expect(ship.active).toBe(true);

        world.update(DEFAULT_SINK_SECONDS);
        expect(sinking.complete).toBe(true);
        expect(ship.active).toBe(false);
    });
});
