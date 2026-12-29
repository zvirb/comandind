/**
 * @jest-environment node
 */
import { World } from "../../World.js";
import { BuildingComponent, HealthComponent, TransformComponent } from "../../Component.js";
import { TileMap, TERRAIN } from "../../../map/TileMap.js";
import { BuildingDamageSystem, RubbleComponent } from "../BuildingDamageSystem.js";
import {
    BuildingFireComponent,
    BuildingFireSystem,
    FLAMMABILITY,
    extinguishEntity,
    extinguishInRadius,
    flammabilityOf,
    igniteEntity,
    igniteFromGroundFire,
    isSeparatedByRoad
} from "../BuildingFireSystem.js";
import { RepairSystem } from "../RepairSystem.js";
import { createMatchState } from "../../../game/matchState.js";
import { serializeMatch, deserializeMatch } from "../../../core/SaveLoad.js";

const TILE = 48;

function makeBuilding(world, {
    type = "barracks",
    x = TILE * 5.5,
    y = TILE * 5.5,
    wTiles = 1,
    hTiles = 1,
    hp = 1000,
    flammability = null,
    objectKind = null,
    faction = "factionA"
} = {}) {
    const e = world.createEntity();
    const b = new BuildingComponent(type, faction, 100);
    b.footprintWidth = wTiles * TILE;
    b.footprintHeight = hTiles * TILE;
    b.costs = { steel: 50, concrete: 50 };
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(b);
    e.addComponent(new HealthComponent(hp));
    if (flammability || objectKind) {
        e.addComponent(new BuildingFireComponent({ flammability, objectKind }));
    }
    world.refreshEntity(e);
    return e;
}

function stepSeconds(world, fireSys, seconds, { dt = 0.25, repairSys = null, damageSys = null } = {}) {
    const steps = Math.round(seconds / dt);
    for (let i = 0; i < steps; i++) {
        world.tick += 1;
        world.simTimeMs += dt * 1000;
        if (repairSys) repairSys.update(dt);
        fireSys.update(dt);
        if (damageSys) damageSys.update(dt);
    }
}

describe("BuildingFireSystem (C20)", () => {
    test("resolves flammability for none, low, high, fuel buildings and burnable objects", () => {
        const world = new World();
        const defs = new Map([
            ["wall", { flammability: "none" }],
            ["barracks", { flammability: "low" }],
            ["farm", { flammability: "high" }],
            ["refinery", { flammability: "fuel" }]
        ]);

        expect(flammabilityOf(makeBuilding(world, { type: "wall" }), { buildingDefs: defs })).toBe(FLAMMABILITY.NONE);
        expect(flammabilityOf(makeBuilding(world, { type: "barracks" }), { buildingDefs: defs })).toBe(FLAMMABILITY.LOW);
        expect(flammabilityOf(makeBuilding(world, { type: "farm" }), { buildingDefs: defs })).toBe(FLAMMABILITY.HIGH);
        expect(flammabilityOf(makeBuilding(world, { type: "refinery" }), { buildingDefs: defs })).toBe(FLAMMABILITY.FUEL);

        for (const kind of ["crate", "haystack", "timber-yard", "wooden-bridge"]) {
            expect(flammabilityOf(makeBuilding(world, { type: "prop", objectKind: kind }))).toBe(FLAMMABILITY.HIGH);
        }
        for (const kind of ["wreck", "parked-vehicle"]) {
            expect(flammabilityOf(makeBuilding(world, { type: "prop", objectKind: kind }))).toBe(FLAMMABILITY.LOW);
        }
        for (const kind of ["fuel-depot", "petrol-station", "ammunition"]) {
            expect(flammabilityOf(makeBuilding(world, { type: "prop", objectKind: kind }))).toBe(FLAMMABILITY.FUEL);
        }
    });

    test("flame weapon ignites flammable buildings; concrete/steel resist normal flame but disable under napalm without dying", () => {
        const world = new World();
        const defs = new Map([["wall", { flammability: "none" }], ["farm", { flammability: "high" }]]);
        const evicted = [];
        const fireSys = new BuildingFireSystem(world, {
            buildingDefs: defs,
            onEvictGarrison: (ev) => evicted.push(ev)
        });
        world.addSystem(fireSys);

        const wall = makeBuilding(world, { type: "wall", hp: 500 });
        const farm = makeBuilding(world, { type: "farm", hp: 500 });
        farm.getComponent(BuildingComponent).occupants = [101, 102];

        expect(fireSys.handleWeaponHit(wall, { damageType: "fire" })).toBe(false);
        expect(wall.getComponent(BuildingFireComponent)).toBeNull();

        expect(fireSys.handleWeaponHit(farm, { damageType: "fire" })).toBe(true);
        expect(farm.getComponent(BuildingFireComponent).onFire).toBe(true);
        expect(farm.getComponent(BuildingComponent).burning).toBe(true);
        expect(evicted).toHaveLength(1);
        expect(evicted[0].occupants).toEqual([101, 102]);

        // Napalm creates a surface fire on concrete/steel that disables it but does not burn HP away
        expect(fireSys.handleWeaponHit(wall, { damageType: "fire", weapon: { napalm: true } })).toBe(true);
        expect(wall.getComponent(BuildingFireComponent).disabledByFire).toBe(true);
        stepSeconds(world, fireSys, 5);
        expect(wall.getComponent(HealthComponent).currentHealth).toBe(500);
        expect(farm.getComponent(HealthComponent).currentHealth).toBeLessThan(500);

        // Surface fire eventually burns out cleanly
        stepSeconds(world, fireSys, 10);
        expect(wall.getComponent(BuildingFireComponent).onFire).toBe(false);
        expect(wall.getComponent(BuildingFireComponent).disabledByFire).toBe(false);
    });

    test("spreads 2 tiles downwind but NOT 2 tiles upwind; 3-tile gap and roads stop spread", () => {
        const tileMap = new TileMap({ width: 24, height: 24, defaultTerrain: TERRAIN.GROUND });
        // Place a road column between x=10 and x=12 at tile x=11
        for (let y = 0; y < 24; y++) tileMap.setTerrain(11, y, TERRAIN.ROAD);

        const world = new World();
        const wind = { dx: 1, dy: 0, strength: "strong" }; // blowing East (+X)
        const fireSys = new BuildingFireSystem(world, { tileMap, getWind: () => wind });
        world.addSystem(fireSys);

        // Source at tile 5 row 5; gap = (dstX - srcX) - 1
        const source = makeBuilding(world, { type: "timber-yard", objectKind: "timber-yard", x: TILE * 5.5, y: TILE * 5.5 });
        const downwind2 = makeBuilding(world, { type: "farm", x: TILE * 8.5, y: TILE * 5.5 }); // gap = 2 tiles E
        const upwind2 = makeBuilding(world, { type: "farm", x: TILE * 2.5, y: TILE * 5.5 }); // gap = 2 tiles W

        // Isolated 3-tile gap check on row 10 (so downwind2 cannot chain-ignite gap3)
        const srcGap = makeBuilding(world, { type: "timber-yard", objectKind: "timber-yard", x: TILE * 5.5, y: TILE * 10.5 });
        const gap3 = makeBuilding(world, { type: "farm", x: TILE * 9.5, y: TILE * 10.5 }); // gap = 3 tiles E

        // Road-separated pair (src2 at tile 10, acrossRoad at tile 12, gap = 1 tile E with road at tile 11)
        const srcRoad = makeBuilding(world, { type: "timber-yard", objectKind: "timber-yard", x: TILE * 10.5, y: TILE * 14.5 });
        const acrossRoad = makeBuilding(world, { type: "farm", x: TILE * 12.5, y: TILE * 14.5 });

        expect(isSeparatedByRoad(tileMap, srcRoad.getComponent(TransformComponent).x, srcRoad.getComponent(TransformComponent).y, acrossRoad.getComponent(TransformComponent).x, acrossRoad.getComponent(TransformComponent).y, TILE)).toBe(true);

        igniteEntity(source, { cause: "flame", world });
        igniteEntity(srcGap, { cause: "flame", world });
        igniteEntity(srcRoad, { cause: "flame", world });
        stepSeconds(world, fireSys, 6);

        expect(downwind2.getComponent(BuildingFireComponent)?.onFire).toBe(true);
        expect(upwind2.getComponent(BuildingFireComponent)?.onFire ?? false).toBe(false);
        expect(gap3.getComponent(BuildingFireComponent)?.onFire ?? false).toBe(false);
        expect(acrossRoad.getComponent(BuildingFireComponent)?.onFire ?? false).toBe(false);
    });

    test("burns brick/wood down at ~1% HP/s and ignites neighbours from burning rubble and ground fires", () => {
        const world = new World();
        const fireSys = new BuildingFireSystem(world, { getWind: () => ({ dx: 1, dy: 0, strength: "calm" }) });
        const damageSys = new BuildingDamageSystem(world);
        world.addSystem(fireSys);
        world.addSystem(damageSys);

        const hut = makeBuilding(world, { type: "farm", hp: 1000, x: TILE * 4.5, y: TILE * 4.5 });
        igniteEntity(hut, { cause: "flame", world });
        stepSeconds(world, fireSys, 10, { damageSys });
        expect(hut.getComponent(HealthComponent).currentHealth).toBeCloseTo(900, 0);

        // Ground fire ignites nearby building
        const barn = makeBuilding(world, { type: "farm", hp: 500, x: TILE * 12.5, y: TILE * 12.5 });
        const lit = igniteFromGroundFire(world, TILE * 13.0, TILE * 12.5, 1.5, { cause: "ground-fire" });
        expect(lit).toContain(barn);
        expect(barn.getComponent(BuildingFireComponent).burnCause).toBe("ground-fire");

        // Burning rubble spreads to adjacent burnable
        const rubble = world.createEntity();
        rubble.addComponent(new TransformComponent(TILE * 18.5, TILE * 18.5));
        const rc = new RubbleComponent("farm", "factionA", TILE, TILE, world.simTimeMs, 20000);
        rc.burning = true;
        rubble.addComponent(rc);
        world.refreshEntity(rubble);

        const neighbor = makeBuilding(world, { type: "farm", hp: 500, x: TILE * 19.5, y: TILE * 18.5 });
        stepSeconds(world, fireSys, 4);
        expect(neighbor.getComponent(BuildingFireComponent)?.onFire).toBe(true);
        expect(neighbor.getComponent(BuildingFireComponent).burnCause).toBe("rubble");
    });

    test("fuel building sounds alarm and explodes after 10 seconds unless extinguished first", () => {
        const alarms = [];
        const explosions = [];
        const world = new World();
        const fireSys = new BuildingFireSystem(world, {
            onFuelAlarm: (e) => alarms.push(e),
            onFuelExplosion: (e) => explosions.push(e)
        });
        world.addSystem(fireSys);

        const depot = makeBuilding(world, { type: "refinery", flammability: "fuel", hp: 1000, x: TILE * 5.5, y: TILE * 5.5 });
        const bystander = makeBuilding(world, { type: "barracks", hp: 1000, x: TILE * 7.0, y: TILE * 5.5 });

        igniteEntity(depot, { cause: "flame", world, onFuelAlarm: (e) => alarms.push(e) });
        expect(alarms).toHaveLength(1);
        expect(depot.getComponent(BuildingFireComponent).fuelAlarmAtMs).toBe(0);

        stepSeconds(world, fireSys, 9);
        expect(explosions).toHaveLength(0);
        expect(depot.getComponent(HealthComponent).isDead).toBe(false);

        stepSeconds(world, fireSys, 2);
        expect(explosions).toHaveLength(1);
        expect(depot.getComponent(HealthComponent).isDead).toBe(true);
        expect(bystander.getComponent(HealthComponent).currentHealth).toBeLessThan(1000);

        // Extinguishing before 10 s prevents the explosion
        const safeDepot = makeBuilding(world, { type: "petrochem", flammability: "fuel", hp: 1000, x: TILE * 16.5, y: TILE * 16.5 });
        igniteEntity(safeDepot, { cause: "flame", world });
        stepSeconds(world, fireSys, 5);
        extinguishEntity(safeDepot, 2.0, { source: "foam" });
        stepSeconds(world, fireSys, 8);
        expect(explosions).toHaveLength(1);
        expect(safeDepot.getComponent(HealthComponent).isDead).toBe(false);
    });

    test("extinguishing works via repair button (fire first, then HP), rain, Foam Tender, and fire brigade", () => {
        const match = createMatchState();
        Object.assign(match.resources.factionA, { steel: 500, concrete: 500 });
        let rain = 0;
        const world = new World();
        const fireSys = new BuildingFireSystem(world, { getRainIntensity: () => rain });
        const repairSys = new RepairSystem(world, {
            match,
            rules: { costShare: 0.5, paidIn: ["steel", "concrete"], buildingSeconds: 20, vehicleSeconds: 10, engineerSeconds: 30, bayReach: 2, engineerReach: 2, bays: [], engineers: [] },
            tileSize: TILE
        });
        world.addSystem(repairSys);
        world.addSystem(fireSys);

        const b = makeBuilding(world, { type: "barracks", hp: 1000 });
        b.getComponent(HealthComponent).takeDamage(200, "normal"); // 800 HP
        igniteEntity(b, { cause: "flame", world });
        b.getComponent(BuildingComponent).repairing = true;

        // First second puts out fire before healing HP
        repairSys.update(1);
        expect(b.getComponent(BuildingFireComponent).onFire).toBe(true);
        expect(b.getComponent(HealthComponent).currentHealth).toBe(800);

        // Next 2 seconds finish putting out fire (0.35/s * 3 = 1.05 >= 1)
        repairSys.update(2);
        expect(b.getComponent(BuildingFireComponent).onFire).toBe(false);

        // Now repair starts restoring HP
        repairSys.update(1);
        expect(b.getComponent(HealthComponent).currentHealth).toBeGreaterThan(800);

        // Foam Tender & fire brigade radius extinguish
        const f1 = makeBuilding(world, { type: "farm", x: TILE * 10.5, y: TILE * 10.5 });
        igniteEntity(f1, { cause: "flame", world });
        extinguishInRadius(world, TILE * 11, TILE * 10.5, 2, 1.5, { tileSize: TILE, source: "foam" });
        expect(f1.getComponent(BuildingFireComponent).onFire).toBe(false);

        const f2 = makeBuilding(world, { type: "farm", x: TILE * 12.5, y: TILE * 10.5 });
        igniteEntity(f2, { cause: "flame", world });
        extinguishInRadius(world, TILE * 13, TILE * 10.5, 2, 1.5, { tileSize: TILE, source: "fireBrigade" });
        expect(f2.getComponent(BuildingFireComponent).onFire).toBe(false);

        // Rain puts out fire over time
        const f3 = makeBuilding(world, { type: "farm", x: TILE * 14.5, y: TILE * 10.5 });
        igniteEntity(f3, { cause: "flame", world });
        rain = 1;
        stepSeconds(world, fireSys, 7);
        expect(f3.getComponent(BuildingFireComponent).onFire).toBe(false);
    });

    test("save/load round-trip preserves BuildingFireComponent state verbatim", () => {
        const world = new World();
        const fireSys = new BuildingFireSystem(world);
        world.addSystem(fireSys);
        const b = makeBuilding(world, { type: "farm", hp: 1000 });
        igniteEntity(b, { cause: "napalm", nowMs: 1250, world });
        b.getComponent(BuildingFireComponent).fireIntensity = 0.65;

        const saved = serializeMatch({ world, match: { factions: {} }, map: null });
        const loadedWorld = new World();
        deserializeMatch(saved, { world: loadedWorld });
        const loadedBuilding = [...loadedWorld.entities].find((e) => e.getComponent(BuildingComponent)?.buildingType === "farm");
        const loadedFire = loadedBuilding.getComponent(BuildingFireComponent);
        expect(loadedFire).not.toBeNull();
        expect(loadedFire.onFire).toBe(true);
        expect(loadedFire.burnCause).toBe("napalm");
        expect(loadedFire.ignitedAtMs).toBe(1250);
        expect(loadedFire.fireIntensity).toBeCloseTo(0.65, 5);
    });

    test("60 burning buildings update under 0.3 ms per simulation step", () => {
        const world = new World();
        const fireSys = new BuildingFireSystem(world, { getWind: () => ({ dx: 1, dy: 0, strength: "breeze" }) });
        world.addSystem(fireSys);

        for (let i = 0; i < 60; i++) {
            const col = i % 10;
            const row = Math.floor(i / 10);
            const b = makeBuilding(world, {
                type: "barracks",
                hp: 10000,
                x: TILE * (col * 4 + 2),
                y: TILE * (row * 4 + 2)
            });
            igniteEntity(b, { cause: "flame", world });
        }

        // Warm-up
        for (let i = 0; i < 10; i++) fireSys.update(0.066);

        const runs = 100;
        const t0 = performance.now();
        for (let i = 0; i < runs; i++) {
            world.tick += 1;
            world.simTimeMs += 66;
            fireSys.update(0.066);
        }
        const avgMs = (performance.now() - t0) / runs;
        expect(avgMs).toBeLessThan(0.3);
    });
});
