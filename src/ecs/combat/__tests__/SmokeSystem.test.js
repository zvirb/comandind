/**
 * @jest-environment node
 *
 * AB04: smoke that nobody can aim into, out of or through, with the real units and weapons.
 */
import { BuildingComponent, CombatComponent, HealthComponent, UnitComponent } from "../../Component.js";
import { at, field, T } from "../../../dev/teamFight.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { World } from "../../World.js";
import { createMatchState } from "../../../game/matchState.js";
import { DayNightSystem } from "../../DayNightSystem.js";
import { addSmoke, isInSmoke, isSmokeBetween } from "../smoke.js";
import { isAimLostInSmoke } from "../targeting.js";
import { SmokeSystem } from "../SmokeSystem.js";

const [A, B] = ["factionA", "factionB"];
const combatOf = (entity) => entity.getComponent(CombatComponent);
const healthOf = (entity) => entity.getComponent(HealthComponent).currentHealth;
const cloud = (g, tx, ty, tiles = 2, seconds = 10) => addSmoke(g.world, (tx + 0.5) * T, (ty + 0.5) * T, { radiusPx: tiles * T, durationMs: seconds * 1000, thick: true });
const stand = (g, units, side) => g.order("stance", units, { stance: "hold" }, side);

/** A tank of each side, close enough to shoot at each other. */
function duel(types = ["main-tank", "main-tank"]) {
    const g = field({ acts: [] });
    const ours = g.unit(types[0], 10, 10);
    const foe = g.unit(types[1], 14, 10, B);
    stand(g, [ours], A);
    stand(g, [foe], B);
    return { ...g, ours, foe };
}

describe("thick smoke", () => {
    test.each([["through", 12], ["into", 14], ["out of", 10]])("nobody aims %s it, and they fight on when it is gone", (_, tx) => {
        const g = duel();
        cloud(g, tx, 10, 1.4);
        g.run(9.5);
        expect(combatOf(g.ours).target).toBeNull();
        expect(combatOf(g.foe).target).toBeNull();
        expect([healthOf(g.ours), healthOf(g.foe)]).toEqual([g.ours, g.foe].map((tank) => tank.getComponent(HealthComponent).maxHealth));
        g.run(8);
        expect(combatOf(g.ours).target).toBe(g.foe);
        expect(healthOf(g.foe)).toBeLessThan(g.foe.getComponent(HealthComponent).maxHealth);
    });

    test("a shell that is in the air already still lands", () => {
        const g = duel(["artillery", "main-tank"]);
        g.projectiles.fireAtPoint(g.ours, at(g.foe).x, at(g.foe).y);
        cloud(g, 12, 10, 3);
        combatOf(g.ours).lastAttackTime = 1e9; // no second shot
        g.run(6);
        expect(healthOf(g.foe)).toBeLessThan(g.foe.getComponent(HealthComponent).maxHealth);
    });

    test("shells that arc over it can be aimed past it, but not into it", () => {
        const g = duel(["artillery", "main-tank"]);
        cloud(g, 12, 10, 1);
        expect(isAimLostInSmoke(g.ours, g.foe, g.world, T)).toBe(false);
        expect(isAimLostInSmoke(g.foe, g.ours, g.world, T)).toBe(true);
        cloud(g, 14, 10, 1);
        expect(isAimLostInSmoke(g.ours, g.foe, g.world, T)).toBe(true);
    });

    test("a mortar's smoke shells leave it behind and hardly hurt", () => {
        const g = duel(["artillery", "main-tank"]);
        const nest = new BuildingComponent("mortar-nest", A);
        nest.shellMode = "smoke";
        g.ours.addComponent(nest);
        g.projectiles.fireAtPoint(g.ours, at(g.foe).x, at(g.foe).y);
        combatOf(g.ours).lastAttackTime = 1e9;
        g.run(4);
        expect(isInSmoke(g.world, at(g.foe))).toBe(true);
        expect(healthOf(g.foe)).toBeGreaterThan(g.foe.getComponent(HealthComponent).maxHealth * 0.9);
    });

    test("those who stand right beside each other still see each other", () => {
        const g = field({ acts: [] });
        const [ours, foe] = [g.unit("rifle", 10, 10), g.unit("rifle", 11, 10, B)];
        cloud(g, 10, 10, 3);
        expect(isAimLostInSmoke(ours, foe, g.world, T)).toBe(false);
    });

    test("an order to attack drives on until the target can be seen", () => {
        const g = duel();
        g.order("attack", [g.ours], { targetId: g.foe.id });
        cloud(g, 12, 10, 1.4);
        g.run(4);
        expect(at(g.ours).x).toBeGreaterThan(11 * T);
    });

    test("whoever stands in it is hidden from the other side, unless somebody is beside them", () => {
        const g = field({ acts: [] });
        const dayNight = new DayNightSystem(g.world, { tileMap: g.map, match: g.match, tileSize: T });
        g.world.addSystem(dayNight);
        const ours = g.unit("rifle", 10, 10);
        const foe = g.unit("rifle", 14, 10, B);
        stand(g, [ours], A);
        stand(g, [foe], B);
        g.run(1);
        expect(dayNight.canSeeEntity(A, foe)).toBe(true);
        cloud(g, 14, 10, 1);
        expect(dayNight.canSeeEntity(A, foe)).toBe(false);
        expect(dayNight.canSeeEntity(B, foe)).toBe(true);
        g.unit("rifle", 13, 10);
        g.run(1);
        expect(dayNight.canSeeEntity(A, foe)).toBe(true);
    });
});

describe("the Smoke Truck", () => {
    const truckField = () => {
        const g = field({ acts: [] });
        const truck = g.unit("smoke-truck", 10, 10);
        const foe = g.unit("main-tank", 19, 10, B);
        stand(g, [foe], B);
        return { ...g, truck, foe };
    };

    test("lays a wall without gaps towards the nearest enemy, for 10 seconds, and then has to build up pressure", () => {
        const g = truckField();
        g.order("lay_smoke", [g.truck], {});
        g.run(0.2);
        expect(isInSmoke(g.world, at(g.truck))).toBe(false); // it stands behind its wall
        for (let ty = 7; ty <= 13; ty += 0.5) {
            expect(isSmokeBetween(g.world, { x: 9 * T, y: ty * T }, { x: 18 * T, y: ty * T })).toBe(true);
        }
        g.run(9);
        expect(g.world.smokeSystem.patches.length).toBeGreaterThan(0);
        g.run(1.5);
        expect(g.world.smokeSystem.patches).toEqual([]);
        expect(g.commands && g.world.smokeSystem.lay(g.truck)).toBe(false);
        g.run(20);
        expect(g.world.smokeSystem.lay(g.truck)).toBe(true);
    });

    test("lays it by itself when it is hit by an enemy it sees", () => {
        const g = truckField();
        g.run(1);
        expect(g.world.smokeSystem.patches).toEqual([]);
        g.truck.getComponent(HealthComponent).takeDamage(20);
        g.run(0.2);
        expect(g.world.smokeSystem.patches.length).toBeGreaterThan(0);
    });

    test("faces the wall to whoever just hit a friend beside it, also when nobody sees them any more", () => {
        const g = truckField();
        const friend = g.unit("main-tank", 12, 10);
        g.world.canSeeEntity = () => false;
        at(g.truck).rotation = Math.PI; // on its way back
        Object.assign(combatOf(friend), { lastAttackerId: g.foe.id, lastAttackedAtMs: g.world.simTimeMs });
        g.world.smokeSystem.lay(g.truck);
        expect(isSmokeBetween(g.world, at(g.truck), at(g.foe))).toBe(true);
    });

    test("only Smoke Trucks can, and only on an order of their own side", () => {
        const g = truckField();
        g.order("lay_smoke", [g.foe], {}, B);
        g.order("lay_smoke", [g.truck], {}, B);
        g.commands.processTick(g.world.tick + 1, { world: g.world, match: g.match, enforceOwnership: true });
        expect(g.world.smokeSystem.patches).toEqual([]);
    });

    test("more of them get home under fire with a screen than without", () => {
        const lost = (withSmoke) => {
            const g = field({ acts: [], width: 60 });
            const truck = g.unit("smoke-truck", 15, 14);
            const tanks = [11, 13, 15, 17].map((y) => g.unit("light-tank", 17, y));
            const foes = [10, 12, 14, 16, 18].map((y) => g.unit("main-tank", 21, y, B));
            stand(g, foes, B);
            stand(g, tanks, A);
            g.run(1);
            if (withSmoke) g.world.smokeSystem.lay(truck);
            g.order("move", [truck, ...tanks], { x: 3 * T, y: 14 * T });
            g.run(12);
            return [truck, ...tanks].reduce((sum, unit) => sum + (unit.active ? unit.getComponent(HealthComponent).maxHealth - healthOf(unit) : 400), 0);
        };
        const without = lost(false);
        expect(without).toBeGreaterThan(0);
        expect(lost(true)).toBeLessThan(without * 0.3);
    });

    test("is saved with the match, and counts for the state hash", () => {
        const g = truckField();
        g.run(0.2);
        const before = hashSimState(g.world);
        g.world.smokeSystem.lay(g.truck);
        expect(hashSimState(g.world)).not.toBe(before);
        const saved = serializeMatch({ world: g.world, match: g.match, seed: 1 });
        const world = new World({ seed: 1 });
        const match = createMatchState({ factions: [A, B] });
        const smoke = new SmokeSystem(world, { match, tileSize: T });
        world.addSystem(smoke);
        const loaded = deserializeMatch(saved, { world, match });
        expect(loaded.match.smoke.patches).toEqual(g.match.smoke.patches);
    });
});
