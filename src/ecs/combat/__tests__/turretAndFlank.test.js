/**
 * Gate tests for C15:
 * - Independent turret traverse (DS19 §3 rates) and multi-turret ship mounts
 * - Casemate hull aiming before firing (hasTurret: false, narrow fireArcDeg)
 * - Stationary fire bonus (Line Tank, GEC rangefinder) vs moving cooldown & dispersion
 * - Directional front/side/rear armour multipliers on heavy armoured vehicles
 * - Two-picture 16-facing (<id> + <id>-turret) drawing and single-picture fallback
 * - Deterministic lockstep hashSimState and SaveLoad round-trip mid-slew
 */
import fs from "node:fs";
import * as PIXI from "pixi.js";
import { World } from "../../World.js";
import { CombatSystem, MovementSystem, RenderingSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { EntityFactory } from "../../EntityFactory.js";
import { Entity } from "../../Entity.js";
import {
    CombatComponent,
    HealthComponent,
    MovementComponent,
    SpriteComponent,
    TransformComponent
} from "../../Component.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import { damageAgainst } from "../damage.js";
import { directionalArmourMultiplier, turretScreenOffset, wrapAngleRad } from "../turretAndFlank.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { AtlasSprite } from "../../../rendering/AtlasSprite.js";
import { TileMap } from "../../../map/TileMap.js";
import { fromFixed, hashSimState } from "../../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";

const TILE = 48;
const DT = 1 / 15;
const readData = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});

async function createMatch({ extraUnits = {}, atlas = null, onFire = null, onImpact = null } = {}) {
    Entity.nextId = 1;
    const data = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    data.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    for (const [id, def] of Object.entries(extraUnits)) {
        data.units.set(id, { ...def, id });
    }
    const tileMap = new TileMap({ width: 64, height: 64, tileSize: TILE });
    const world = new World();
    world.addSystem(new MovementSystem(world));
    world.addSystem(new PathfindingSystem(world, tileMap));
    world.addSystem(new UnitMovementSystem(world));
    const combatSystem = new CombatSystem(world, null, {
        tileMap,
        rimRangeBonusTiles: data.rules.bolideAnomaly?.rimRangeBonusTiles ?? 1,
        combatRules: data.rules.combat
    });
    const projectiles = new ProjectileSystem(world, {
        tileSize: TILE,
        friendlyFire: data.rules.friendlyFire,
        tileMap,
        combatRules: data.rules.combat,
        onFire,
        onImpact
    });
    world.addSystem(combatSystem);
    world.addSystem(projectiles);
    const factory = new EntityFactory(world, data, atlas);
    return { world, data, tileMap, combatSystem, projectiles, factory };
}

const at = (tiles) => (32 + tiles) * TILE;
const step = (world, count = 1) => {
    for (let i = 0; i < count; i++) world.update(DT);
};
const angleDiffDeg = (a, b) => Math.abs(wrapAngleRad(a - b)) * (180 / Math.PI);

describe("C15 independent turret traverse & multi-turret mounts", () => {
    test("turret slews at DS19 rates independently of hull heading and returns to rest when target dies", async () => {
        const shots = [];
        const { world, factory } = await createMatch({
            onFire: (shot) => shots.push({ tick: world.tick, attackerId: shot.attacker.id })
        });
        const tankA = factory.createPlayerUnit("main-tank", at(0), at(0), "factionA");
        const tankC = factory.createPlayerUnit("main-tank", at(0), at(16), "factionC");
        const targetA = factory.createPlayerUnit("harvester", at(0), at(4), "factionB");
        const targetC = factory.createPlayerUnit("harvester", at(0), at(20), "factionB");

        // Keep both hulls pointed East (0 rad) while driving East past southern targets
        tankA.getComponent(MovementComponent).setTarget(at(2), at(0));
        tankC.getComponent(MovementComponent).setTarget(at(2), at(16));
        tankA.getComponent(CombatComponent).target = targetA;
        tankC.getComponent(CombatComponent).target = targetC;

        const cA = tankA.getComponent(CombatComponent);
        const cC = tankC.getComponent(CombatComponent);
        expect(cA.turretTraverseRate).toBe(200);
        expect(cC.turretTraverseRate).toBe(260);
        expect(cA.turretRotation).toBe(0);

        step(world, 3);
        // After 3 ticks (0.2s), turrets have slewed South without snapping, and C leads A
        expect(cA.turretRotation).toBeGreaterThan(0.5);
        expect(cA.turretRotation).toBeLessThan(Math.PI / 2);
        expect(cC.turretRotation).toBeGreaterThan(cA.turretRotation);
        // Hull remains pointed East while turret swings South
        expect(Math.abs(tankA.getComponent(TransformComponent).rotation)).toBeLessThan(0.05);
        expect(shots).toHaveLength(0);

        step(world, 35);
        expect(shots.some((s) => s.attackerId === tankA.id)).toBe(true);
        expect(shots.some((s) => s.attackerId === tankC.id)).toBe(true);
        const firstA = shots.find((s) => s.attackerId === tankA.id).tick;
        const firstC = shots.find((s) => s.attackerId === tankC.id).tick;
        expect(firstC).toBeLessThanOrEqual(firstA);

        // Destroy target A and stop tank A; turret slews back toward hull heading (0)
        tankA.getComponent(MovementComponent).stop();
        targetA.active = false;
        step(world, 1);
        const beforeReturn = Math.abs(wrapAngleRad(cA.turretRotation - tankA.getComponent(TransformComponent).rotation));
        step(world, 4);
        const midReturn = Math.abs(wrapAngleRad(cA.turretRotation - tankA.getComponent(TransformComponent).rotation));
        expect(midReturn).toBeLessThan(beforeReturn);
        step(world, 10);
        expect(angleDiffDeg(cA.turretRotation, tankA.getComponent(TransformComponent).rotation)).toBeLessThan(1);
        world.destroy();
    });

    test("multi-turret ship engages bow targets with fore mounts only and broadside targets with all three", async () => {
        const firedMounts = [];
        const { world, data, factory } = await createMatch({
            extraUnits: {
                cruiser: {
                    name: "Gun Cruiser",
                    class: "vehicle",
                    movementClass: "naval",
                    tier: 4,
                    prerequisites: [],
                    cost: 1500,
                    costs: { steel: 8 },
                    health: 900,
                    speed: 14,
                    armour: "heavy",
                    weapon: "main-cannon",
                    damage: 90,
                    range: 8,
                    attackSpeed: 1,
                    hasTurret: true,
                    turrets: [
                        { id: "fore-1", traverseRate: 360, fireArcDeg: 270, restAngleDeg: 0, offsetX: 1.0, offsetY: 0 },
                        { id: "fore-2", traverseRate: 360, fireArcDeg: 270, restAngleDeg: 0, offsetX: 0.4, offsetY: 0 },
                        { id: "aft-1", traverseRate: 360, fireArcDeg: 270, restAngleDeg: 180, offsetX: -1.0, offsetY: 0 }
                    ],
                    factions: ["factionA"]
                }
            },
            onFire: (shot) => firedMounts.push({ x: Math.round(shot.x), y: Math.round(shot.y), tick: world.tick })
        });
        // Ensure cruiser carries resolved real weapon stats
        const cruiserDef = data.units.get("cruiser");
        cruiserDef.weaponInfo = data.weapons.get("main-cannon");
        cruiserDef.damage = 90;
        cruiserDef.range = 8;
        cruiserDef.attackSpeed = 1;

        const bowShip = factory.createPlayerUnit("cruiser", at(0), at(0), "factionA");
        const bowTarget = factory.createPlayerUnit("harvester", at(6), at(0), "factionB");
        bowShip.getComponent(TransformComponent).rotation = 0; // East
        bowShip.getComponent(CombatComponent).target = bowTarget;

        const broadShip = factory.createPlayerUnit("cruiser", at(0), at(12), "factionA");
        const broadTarget = factory.createPlayerUnit("harvester", at(0), at(18), "factionB");
        broadShip.getComponent(TransformComponent).rotation = 0; // East, target South broadside
        broadShip.getComponent(CombatComponent).target = broadTarget;

        step(world, 20);
        // Fore ship uses 2 mounts (distinct X offsets ahead of center), aft stays locked outside arc
        const bowShots = firedMounts.filter((s) => s.y === at(0));
        expect(new Set(bowShots.map((s) => s.x)).size).toBe(2);
        expect(bowShip.getComponent(CombatComponent).turrets[2].lastAttackTime).toBe(0);

        // Broadside ship brings all 3 turrets to bear (3 distinct X offsets)
        const broadShots = firedMounts.filter((s) => s.y === at(12));
        expect(new Set(broadShots.map((s) => s.x)).size).toBe(3);
        expect(bowShip.getComponent(CombatComponent).turrets.every((m) => Number.isFinite(fromFixed(m.fRotation)))).toBe(true);
        world.destroy();
    });
});

describe("C15 casemate hull rotation before firing", () => {
    test("NALF Ambush Gun and GEC Casemate Tank Destroyer rotate hull into fireArcDeg before shooting", async () => {
        const shots = [];
        const { world, factory } = await createMatch({
            onFire: (shot) => shots.push({ id: shot.attacker.id, tick: world.tick, rot: shot.attacker.getComponent(TransformComponent).rotation })
        });
        const ambush = factory.createPlayerUnit("heavy-tank", at(0), at(0), "factionB");
        const casemate = factory.createPlayerUnit("special-1", at(0), at(10), "factionC");
        const targetB = factory.createPlayerUnit("harvester", at(0), at(4), "factionA");
        const targetC = factory.createPlayerUnit("harvester", at(0), at(14), "factionA");

        expect(ambush.getComponent(CombatComponent).hasTurret).toBe(false);
        expect(ambush.getComponent(CombatComponent).fireArcDeg).toBe(26);
        expect(casemate.getComponent(CombatComponent).hasTurret).toBe(false);
        expect(casemate.getComponent(CombatComponent).fireArcDeg).toBe(24);

        ambush.getComponent(CombatComponent).target = targetB;
        casemate.getComponent(CombatComponent).target = targetC;

        // First few ticks: hulls turn South, neither fires yet
        step(world, 5);
        expect(ambush.getComponent(TransformComponent).rotation).toBeGreaterThan(0.2);
        expect(casemate.getComponent(TransformComponent).rotation).toBeGreaterThan(0.2);
        expect(shots).toHaveLength(0);

        step(world, 25);
        const shotB = shots.find((s) => s.id === ambush.id);
        const shotC = shots.find((s) => s.id === casemate.id);
        expect(shotB).toBeDefined();
        expect(shotC).toBeDefined();
        expect(angleDiffDeg(shotB.rot, Math.PI / 2)).toBeLessThanOrEqual(13.5);
        expect(angleDiffDeg(shotC.rot, Math.PI / 2)).toBeLessThanOrEqual(12.5);
        world.destroy();
    });
});

describe("C15 stationary fire bonus vs moving cadence, range & dispersion", () => {
    test("planted Line Tank fires faster with zero dispersion than moving Line Tank", async () => {
        const shots = [];
        const { world, factory } = await createMatch({
            onFire: (shot) => shots.push({ id: shot.attacker.id, tick: world.tick, x: shot.x, y: shot.y })
        });
        const planted = factory.createPlayerUnit("main-tank", at(0), at(0), "factionA");
        const moving = factory.createPlayerUnit("main-tank", at(0), at(10), "factionA");
        const tgtP = factory.createPlayerUnit("harvester", at(4), at(0), "factionB");
        const tgtM = factory.createPlayerUnit("harvester", at(4), at(10), "factionB");
        tgtP.getComponent(HealthComponent).maxHealth = tgtP.getComponent(HealthComponent).currentHealth = 5000;
        tgtM.getComponent(HealthComponent).maxHealth = tgtM.getComponent(HealthComponent).currentHealth = 5000;

        planted.getComponent(CombatComponent).target = tgtP;
        moving.getComponent(CombatComponent).target = tgtM;
        moving.getComponent(MovementComponent).setTarget(at(0), at(25));

        const scatterM = [];
        world.systems.find((s) => s instanceof ProjectileSystem).onImpact = () => {};
        const projSys = world.systems.find((s) => s instanceof ProjectileSystem);
        const origFire = projSys.fire.bind(projSys);
        projSys.fire = (...args) => {
            const p = origFire(...args);
            if (args[0] === planted) {
                expect(p.scatterX).toBe(0);
                expect(p.scatterY).toBe(0);
            } else if (args[0] === moving && p) {
                scatterM.push(Math.hypot(p.scatterX, p.scatterY));
            }
            return p;
        };

        step(world, 95); // ~6.3 seconds
        const plantedCount = shots.filter((s) => s.id === planted.id).length;
        const movingCount = shots.filter((s) => s.id === moving.id).length;
        expect(plantedCount).toBeGreaterThan(movingCount);
        expect(scatterM.length).toBeGreaterThan(0);
        expect(scatterM.every((d) => d > 0)).toBe(true);
        world.destroy();
    });

    test("stationary GEC Precision Rangefinder Tank engages at 8.5 tiles and loses range bonus when moving", async () => {
        const { world, factory } = await createMatch();
        const gec = factory.createPlayerUnit("main-tank", at(0), at(0), "factionC");
        factory.createPlayerUnit("harvester", at(8.5), at(0), "factionA");

        step(world, 2);
        expect(gec.getComponent(CombatComponent).target).not.toBeNull();

        // While moving, the 0.75 tile stationary optical range bonus drops off
        gec.getComponent(CombatComponent).target = null;
        gec.getComponent(MovementComponent).setTarget(at(0), at(10));
        step(world, 2);
        expect(gec.getComponent(CombatComponent).target).toBeNull();
        world.destroy();
    });
});

describe("C15 directional flank and rear armour on heavy vehicles", () => {
    test("front glacis 1.0x, side flank 1.25x, rear 1.5x even when turret slews toward attacker", async () => {
        const { world, data, factory, projectiles } = await createMatch();
        const baseDmg = damageAgainst(data.weapons.get("main-cannon"), "heavy"); // 38
        const tank = factory.createPlayerUnit("main-tank", at(0), at(0), "factionA");
        tank.getComponent(TransformComponent).rotation = 0; // Hull faces East
        tank.getComponent(CombatComponent).turretRotation = Math.PI; // Turret faces West!

        const frontAttacker = factory.createPlayerUnit("main-tank", at(4), at(0), "factionB");
        const sideAttacker = factory.createPlayerUnit("main-tank", at(0), at(4), "factionB");
        const rearAttacker = factory.createPlayerUnit("main-tank", at(-4), at(0), "factionB");

        const hp = tank.getComponent(HealthComponent);
        const startHp = hp.maxHealth;

        const stepProj = (n) => {
            for (let i = 0; i < n; i++) projectiles.update(DT);
        };

        const shotFront = projectiles.fire(frontAttacker, tank);
        expect(shotFront.type).toBe("ballistic");
        stepProj(15);
        expect(startHp - hp.currentHealth).toBe(baseDmg);

        const afterFront = hp.currentHealth;
        projectiles.fire(sideAttacker, tank);
        stepProj(15);
        expect(afterFront - hp.currentHealth).toBe(Math.round(30 * 1.25 * 1.25)); // 47

        const afterSide = hp.currentHealth;
        projectiles.fire(rearAttacker, tank);
        stepProj(15);
        expect(afterSide - hp.currentHealth).toBe(Math.round(30 * 1.25 * 1.5)); // 56

        // Direct query confirms turret angle never shields hull rear
        expect(directionalArmourMultiplier({ attacker: rearAttacker }, tank, data.rules.combat))
            .toEqual({ zone: "rear", multiplier: 1.5 });
        world.destroy();
    });

    test("light armour vehicles and indirect splash hits are unmodified by flank armour", async () => {
        const { world, data, factory, projectiles } = await createMatch();
        const light = factory.createPlayerUnit("scout", at(0), at(0), "factionA");
        light.getComponent(TransformComponent).rotation = 0;
        const rear = factory.createPlayerUnit("main-tank", at(-4), at(0), "factionB");
        expect(directionalArmourMultiplier({ attacker: rear }, light, data.rules.combat))
            .toEqual({ zone: "front", multiplier: 1 });

        const heavy = factory.createPlayerUnit("main-tank", at(4), at(4), "factionA");
        heavy.getComponent(TransformComponent).rotation = 0;
        const artillery = factory.createPlayerUnit("artillery", at(-3), at(4), "factionB");
        const startHp = heavy.getComponent(HealthComponent).currentHealth;
        const expectedSplash = damageAgainst(data.weapons.get("artillery-shell"), "heavy");
        projectiles.fire(artillery, heavy);
        step(world, 40);
        expect(startHp - heavy.getComponent(HealthComponent).currentHealth).toBe(expectedSplash);
        world.destroy();
    });
});

describe("C15 2-part 16-facing sprite composition & single-picture fallback", () => {
    function makeMockManifestEntry(extra = {}) {
        const frames16 = Array.from({ length: 16 }, (_, f) => [f]);
        return {
            size: [168, 168],
            anchor: [0.5, 0.58],
            facings: 16,
            density: 2,
            displayScale: 0.5,
            animations: {
                idle: { fps: 1, loop: true, frames: frames16 },
                move: { fps: 10, loop: true, frames: frames16 },
                fire: { fps: 12, loop: false, frames: Array.from({ length: 16 }, (_, f) => [f, f]) }
            },
            ...extra
        };
    }

    function makeAtlas(ids) {
        const configs = new Map(ids.map(([id, cfg]) => [id, cfg]));
        return {
            getSpriteConfig: (id) => configs.get(id) ?? null,
            createAnimatedSprite: (id, anim, opts) => {
                const cfg = configs.get(id);
                if (!cfg) return null;
                const tex = new Map(Array.from({ length: 16 }, (_, i) => [i, PIXI.Texture.EMPTY]));
                return new AtlasSprite(cfg, tex, { animation: anim, teamColor: opts?.teamColor });
            }
        };
    }

    test("attaches <id>-turret child sprite and updates hull/turret facings independently", async () => {
        const atlas = makeAtlas([
            ["a-1950-line-tank", makeMockManifestEntry()],
            ["a-1950-line-tank-turret", makeMockManifestEntry({ turretPivot: [0, -6] })]
        ]);
        const { world, factory } = await createMatch({ atlas });
        const renderer = world.addSystem(new RenderingSystem(world, { addToLayer: () => {} }));
        const tank = factory.createPlayerUnit("main-tank", at(0), at(0), "factionA");
        const sprite = tank.getComponent(SpriteComponent).sprite;

        expect(sprite).toBeInstanceOf(AtlasSprite);
        expect(sprite.turretSprites).toHaveLength(1);
        const turret = sprite.turretSprites[0];
        expect(turret).toBeInstanceOf(AtlasSprite);

        tank.getComponent(TransformComponent).rotation = 0; // East = facing 4
        tank.getComponent(CombatComponent).turretRotation = Math.PI / 2; // South = facing 8
        renderer.render(1);
        expect(sprite.facing).toBe(4);
        expect(turret.facing).toBe(8);
        expect(turret.scale.x).toBeCloseTo(1);
        // Pivot offset at facing 4 (East): right=0, back=-6 -> rx=6, rz=0
        expect(turretScreenOffset([0, -6], 4, 16).x).toBeCloseTo(6, 4);
        expect(turret.x).toBeCloseTo(6, 4);
        world.destroy();
    });

    test("without <id>-turret sprite, unit renders single picture rotating by hull heading as before", async () => {
        const atlas = makeAtlas([["a-main-tank", makeMockManifestEntry()]]);
        const { world, factory } = await createMatch({ atlas });
        const renderer = world.addSystem(new RenderingSystem(world, { addToLayer: () => {} }));
        const tank = factory.createPlayerUnit("main-tank", at(0), at(0), "factionA");
        const sprite = tank.getComponent(SpriteComponent).sprite;
        expect(sprite.turretSprites).toBeUndefined();
        tank.getComponent(TransformComponent).rotation = 0;
        tank.getComponent(CombatComponent).turretRotation = Math.PI / 2;
        renderer.render(1);
        expect(sprite.facing).toBe(4);
        world.destroy();
    });
});

describe("C15 determinism and SaveLoad round-trip", () => {
    test("skirmish with slewing turrets, casemate turns, moving dispersion and flank hits hashes identically across runs and save/load", async () => {
        const setup = async () => {
            const m = await createMatch();
            const line = m.factory.createPlayerUnit("main-tank", at(0), at(0), "factionA");
            const ambush = m.factory.createPlayerUnit("heavy-tank", at(3), at(4), "factionB");
            const gec = m.factory.createPlayerUnit("main-tank", at(-3), at(0), "factionC");
            line.getComponent(TransformComponent).rotation = 0;
            ambush.getComponent(TransformComponent).rotation = -Math.PI / 2;
            gec.getComponent(MovementComponent).setTarget(at(-3), at(3));
            return m;
        };

        const runA = await setup();
        step(runA.world, 45);
        const hashA = hashSimState(runA.world);

        // Second independent uninterrupted run matches bit-for-bit
        const runCheck = await setup();
        step(runCheck.world, 45);
        expect(hashSimState(runCheck.world)).toBe(hashA);

        // Save mid-slew (tick 12: turrets & casemate hull actively turning, zero in-flight shells)
        const runB = await setup();
        step(runB.world, 12);
        expect(runB.projectiles.getActiveProjectiles()).toHaveLength(0);
        const saved = serializeMatch({ world: runB.world, tileMap: runB.tileMap });
        const loaded = await createMatch();
        deserializeMatch(saved, { world: loaded.world });
        step(loaded.world, 33);
        expect(hashSimState(loaded.world)).toBe(hashA);

        runA.world.destroy();
        runCheck.world.destroy();
        runB.world.destroy();
        loaded.world.destroy();
    });
});
