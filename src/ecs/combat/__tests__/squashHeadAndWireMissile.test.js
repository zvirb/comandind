/**
 * @jest-environment node
 *
 * Gate tests for AB13: Squash-head shells and the wire-guided missile.
 * - Schema & weapon definition validation for `squash-head-shell` and `wire-atgm`.
 * - Squash-head shells: good damage to armour, stronger vs bunkers, walls and
 *   buildings, and very little splash damage to soldiers beside the target.
 * - Wire-guided missiles: slow tracking of moving vehicles, one missile in the
 *   air at a time, cannot target aircraft, and falls short if the shooter moves,
 *   is killed/destroyed, or loses sight.
 * - Deterministic replay parity at 1x and 4x speeds.
 */
import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { World } from "../../World.js";
import { CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { EntityFactory } from "../../EntityFactory.js";
import { Entity } from "../../Entity.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../Component.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import { canReach, hitOn } from "../targeting.js";
import { resolveWarheads } from "../damage.js";
import {
    SQUASH_HEAD_BYSTANDER_SOLDIER_MULT,
    adjustSquashHeadSplashDamage,
    canLaunchWireMissileNow,
    hasActiveWireMissile,
    isSquashHeadWeapon,
    isWireGuidedWeapon
} from "../squashHeadAndWireMissile.js";
import { validateGameData, formatDataError } from "../../../data/dataValidation.js";
import { DATA_FILES, normalizeDefinitions } from "../../../data/gameData.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { TileMap } from "../../../map/TileMap.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { DEFAULT_SIM_TICK_HZ } from "../../../core/GameLoop.js";
import { ReplayPlayer, ReplayRecorder } from "../../../core/ReplaySystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { createMatchState } from "../../../game/matchState.js";

const TILE = 48;
const DATA_DIR = path.resolve(__dirname, "../../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const readDataAsync = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});

function loadRawAndResolved() {
    const raw = Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);
    const warheads = normalizeDefinitions(raw.warheads);
    const weapons = resolveWarheads(normalizeDefinitions(raw.weapons), warheads);
    return { raw, units, buildings, weapons, rules: raw.rules };
}

async function createMatch({ tileMap = new TileMap({ width: 48, height: 48, tileSize: TILE }), seed = 195501 } = {}) {
    Entity.nextId = 1;
    const data = await new GameDataLoader({ fetchFn: readDataAsync }).loadGameData();
    data.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const world = new World({ seed });
    const impacts = [];
    world.addSystem(new MovementSystem(world));
    world.addSystem(new PathfindingSystem(world, tileMap));
    world.addSystem(new UnitMovementSystem(world));
    const projectiles = new ProjectileSystem(world, {
        tileMap,
        tileSize: TILE,
        combatRules: data.rules.combat,
        onImpact: (impact) => impacts.push(impact)
    });
    const combat = new CombatSystem(world, projectiles, {
        tileMap,
        combatRules: data.rules.combat
    });
    world.addSystem(combat);
    world.addSystem(projectiles);
    const factory = new EntityFactory(world, data, null, { headless: true });
    return { world, tileMap, combat, projectiles, factory, weapons: data.weapons, impacts, data };
}

const at = (tx, ty = 20) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });

function makeWeaponEntity(world, {
    x,
    y,
    faction = "factionC",
    weapon,
    unitType = "squash-head-tank",
    unitClass = "vehicle",
    movementClass = "tracked",
    armorType = "heavy",
    health = 350,
    speed = 24,
    isBuilding = false,
    buildingType = null,
    footprint = TILE,
    isWall = false,
    abilities = null,
    sight = 9
}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y, 0));
    e.addComponent(new HealthComponent(health, armorType));
    if (isBuilding) {
        const b = new BuildingComponent(buildingType || "bunker", faction, 300, footprint, footprint);
        b.powered = true;
        b.constructing = false;
        b.isWall = isWall;
        b.sight = sight;
        e.addComponent(b);
    } else {
        e.addComponent(new VelocityComponent(0, 0, speed));
        const m = new MovementComponent();
        m.movementClass = movementClass;
        m.speed = speed;
        e.addComponent(m);
        const u = new UnitComponent(unitType, faction, 400);
        u.unitClass = unitClass;
        u.sight = sight;
        u.abilities = abilities;
        e.addComponent(u);
    }
    e.addComponent(new CommandComponent());
    if (weapon) {
        const c = new CombatComponent(
            weapon.damage,
            weapon.range * TILE,
            1 / weapon.reload,
            weapon,
            (weapon.minRange || 0) * TILE
        );
        c.canAttackGround = weapon.targets.includes("ground");
        c.canAttackAir = weapon.targets.includes("air");
        c.hasTurret = !isBuilding;
        c.turretTraverseRate = 0;
        e.addComponent(c);
    }
    world.refreshEntity(e);
    return e;
}

describe("AB13: Squash-head shells and the wire-guided missile", () => {
    test("data files validate cleanly and expose squash-head-shell and slow wire-atgm", () => {
        const { raw, units, weapons } = loadRawAndResolved();
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);

        const hesh = weapons.get("squash-head-shell");
        expect(hesh).toBeDefined();
        expect(isSquashHeadWeapon(hesh)).toBe(true);
        expect(hesh.versus.concrete).toBeGreaterThan(hesh.versus.heavy);
        expect(hesh.versus.wood).toBeGreaterThan(hesh.versus.heavy);
        expect(hesh.versus.none).toBeLessThan(0.35);

        const atgm = weapons.get("wire-atgm");
        expect(atgm).toBeDefined();
        expect(isWireGuidedWeapon(atgm)).toBe(true);
        expect(atgm.projectile.type).toBe("homing");
        expect(atgm.projectile.speed).toBeLessThanOrEqual(6);
        expect(atgm.targets).toEqual(["ground"]);
        expect(atgm.versus.aircraft).toBe(0);
        expect(atgm.damage).toBeGreaterThanOrEqual(70);

        expect(units.get("wire-missile-operator").sight).toBeGreaterThanOrEqual(8);
    });

    test("squash-head shell deals good damage to armour, more to bunkers/walls/buildings, and little to soldiers beside the target", async () => {
        const { world, projectiles, weapons, impacts } = await createMatch();
        const hesh = weapons.get("squash-head-shell");
        const tankPos = at(10, 20);
        const shooter = makeWeaponEntity(world, {
            x: tankPos.x,
            y: tankPos.y,
            faction: "factionC",
            weapon: hesh,
            unitType: "squash-head-tank",
            armorType: "light"
        });

        const enemyHeavy = makeWeaponEntity(world, {
            x: at(14, 20).x,
            y: at(14, 20).y,
            faction: "factionA",
            weapon: null,
            unitType: "heavy-tank",
            armorType: "heavy",
            health: 400
        });
        const bystanderSoldier = makeWeaponEntity(world, {
            x: at(14.35, 20).x,
            y: at(14.35, 20).y,
            faction: "factionA",
            weapon: null,
            unitType: "rifle",
            unitClass: "infantry",
            movementClass: "infantry",
            armorType: "none",
            health: 100
        });
        const woodBunker = makeWeaponEntity(world, {
            x: at(14, 23).x,
            y: at(14, 23).y,
            faction: "factionA",
            weapon: null,
            isBuilding: true,
            buildingType: "bunker",
            armorType: "wood",
            health: 400
        });
        const concreteWall = makeWeaponEntity(world, {
            x: at(14, 26).x,
            y: at(14, 26).y,
            faction: "factionA",
            weapon: null,
            isBuilding: true,
            buildingType: "wall",
            armorType: "concrete",
            health: 400,
            isWall: true
        });
        const armouredBunker = makeWeaponEntity(world, {
            x: at(14, 29).x,
            y: at(14, 29).y,
            faction: "factionA",
            weapon: null,
            isBuilding: true,
            buildingType: "pillbox",
            armorType: "heavy",
            health: 400
        });

        const heavyDmg = hitOn(shooter.getComponent(CombatComponent), enemyHeavy);
        const woodDmg = hitOn(shooter.getComponent(CombatComponent), woodBunker);
        const wallDmg = hitOn(shooter.getComponent(CombatComponent), concreteWall);
        const armouredBunkerDmg = adjustSquashHeadSplashDamage(
            { weapon: hesh },
            armouredBunker,
            hitOn(shooter.getComponent(CombatComponent), armouredBunker),
            armouredBunker
        );

        expect(heavyDmg).toBeGreaterThanOrEqual(60);
        expect(woodDmg).toBeGreaterThan(heavyDmg);
        expect(wallDmg).toBeGreaterThan(heavyDmg);
        expect(armouredBunkerDmg).toBeGreaterThan(heavyDmg);

        // Live projectile impact against tank with bystander soldier standing right beside it.
        const shot = projectiles.fire(shooter, enemyHeavy);
        expect(shot).not.toBeNull();
        for (let i = 0; i < 40 && projectiles.getActiveProjectiles().length > 0; i++) {
            world.update(0.05);
        }
        const impact = impacts[0];
        expect(impact).toBeDefined();
        const tankHit = impact.hits.find((h) => h.target === enemyHeavy);
        const soldierHit = impact.hits.find((h) => h.target === bystanderSoldier);
        expect(tankHit.damage).toBeGreaterThanOrEqual(60);
        expect(soldierHit).toBeDefined();
        expect(soldierHit.damage).toBeLessThanOrEqual(8);
        expect(SQUASH_HEAD_BYSTANDER_SOLDIER_MULT).toBeLessThan(0.5);

        // Fire directly into the concrete wall: blocked wall still takes full demolition damage.
        const wallBefore = concreteWall.getComponent(HealthComponent).currentHealth;
        shooter.getComponent(TransformComponent).y = at(10, 26).y;
        projectiles.fire(shooter, concreteWall);
        for (let i = 0; i < 40 && projectiles.getActiveProjectiles().length > 0; i++) {
            world.update(0.05);
        }
        const wallLost = wallBefore - concreteWall.getComponent(HealthComponent).currentHealth;
        expect(wallLost).toBeGreaterThan(tankHit.damage);

        world.destroy();
    });

    test("wire-guided missile tracks a moving tank, fires one at a time, and cannot target aircraft", async () => {
        const { world, projectiles, weapons, impacts, factory } = await createMatch();
        const atgm = weapons.get("wire-atgm");
        const operator = factory.createPlayerUnit("wire-missile-operator", at(10, 20).x, at(10, 20).y, "factionC");
        const carrier = makeWeaponEntity(world, {
            x: at(10, 24).x,
            y: at(10, 24).y,
            faction: "factionC",
            weapon: atgm,
            unitType: "missile-carrier",
            armorType: "light"
        });
        const post = makeWeaponEntity(world, {
            x: at(10, 28).x,
            y: at(10, 28).y,
            faction: "factionC",
            weapon: atgm,
            isBuilding: true,
            buildingType: "wire-guided-post",
            armorType: "concrete"
        });
        const airborne = makeWeaponEntity(world, {
            x: at(14, 20).x,
            y: at(14, 20).y,
            faction: "factionA",
            weapon: null,
            unitType: "fighter",
            unitClass: "air",
            movementClass: "air",
            armorType: "aircraft",
            health: 150
        });

        for (const shooter of [operator, carrier, post]) {
            const c = shooter.getComponent(CombatComponent);
            expect(isWireGuidedWeapon(c.weapon, shooter)).toBe(true);
            expect(canReach(c, airborne)).toBe(false);
            expect(hitOn(c, airborne)).toBe(0);
            expect(projectiles.fire(shooter, airborne, c)).toBeNull();
        }

        // Moving enemy tank drives north while the slow missile tracks it continuously.
        const target = makeWeaponEntity(world, {
            x: at(16, 20).x,
            y: at(16, 20).y,
            faction: "factionA",
            weapon: null,
            unitType: "heavy-tank",
            armorType: "heavy",
            health: 500,
            speed: 50
        });
        target.getComponent(TransformComponent).rotation = -Math.PI / 2;
        const tMove = target.getComponent(MovementComponent);
        tMove.turnRate = 0;
        tMove.setTarget(at(16, 15).x, at(16, 15).y);
        const startY = target.getComponent(TransformComponent).y;

        const first = projectiles.fire(operator, target);
        expect(first).not.toBeNull();
        expect(first.wireGuided).toBe(true);
        expect(hasActiveWireMissile(projectiles, operator.id)).toBe(true);
        expect(canLaunchWireMissileNow(operator, operator.getComponent(CombatComponent), projectiles)).toBe(false);

        // Second missile cannot be launched while the first is still in the air.
        operator.getComponent(CombatComponent).lastAttackTime = -9999;
        expect(projectiles.fire(operator, target)).toBeNull();
        expect(projectiles.getActiveProjectiles()).toHaveLength(1);

        // Advance simulation: target moves noticeably, missile still tracks and hits hard.
        for (let i = 0; i < 60 && projectiles.getActiveProjectiles().length > 0; i++) {
            world.update(0.05);
        }
        expect(impacts).toHaveLength(1);
        expect(impacts[0].wireBroken).toBe(false);
        expect(impacts[0].target).toBe(target);
        expect(impacts[0].damage).toBeGreaterThanOrEqual(110);
        expect(Math.abs(target.getComponent(TransformComponent).y - startY)).toBeGreaterThan(20);

        // Once the first missile lands, the operator can fire a second missile.
        expect(hasActiveWireMissile(projectiles, operator.id)).toBe(false);
        expect(canLaunchWireMissileNow(operator, operator.getComponent(CombatComponent), projectiles)).toBe(true);
        const second = projectiles.fire(operator, target);
        expect(second).not.toBeNull();
        expect(projectiles.getActiveProjectiles()).toHaveLength(1);

        world.destroy();
    });

    test("wire-guided missile falls short when shooter moves, dies, or loses sight", async () => {
        // 1. Shooter moves mid-flight.
        {
            const { world, projectiles, impacts, factory } = await createMatch();
            const operator = factory.createPlayerUnit("wire-missile-operator", at(10, 20).x, at(10, 20).y, "factionC");
            const tank = makeWeaponEntity(world, {
                x: at(16, 20).x,
                y: at(16, 20).y,
                faction: "factionA",
                weapon: null,
                unitType: "heavy-tank",
                armorType: "heavy",
                health: 400
            });
            projectiles.fire(operator, tank);
            world.update(0.15);
            expect(projectiles.getActiveProjectiles()).toHaveLength(1);

            operator.getComponent(MovementComponent).setTarget(at(8, 20).x, at(8, 20).y);
            world.update(0.05);

            expect(projectiles.getActiveProjectiles()).toHaveLength(0);
            expect(impacts).toHaveLength(1);
            expect(impacts[0].wireBroken).toBe(true);
            expect(impacts[0].wireBreakReason).toBe("shooter-moved");
            expect(impacts[0].damage).toBe(0);
            expect(impacts[0].x).toBeLessThan(tank.getComponent(TransformComponent).x - TILE);
            expect(tank.getComponent(HealthComponent).currentHealth).toBe(400);
            world.destroy();
        }

        // 2. Shooter killed / destroyed mid-flight.
        {
            const { world, projectiles, impacts, factory } = await createMatch();
            const operator = factory.createPlayerUnit("wire-missile-operator", at(10, 20).x, at(10, 20).y, "factionC");
            const tank = makeWeaponEntity(world, {
                x: at(16, 20).x,
                y: at(16, 20).y,
                faction: "factionA",
                weapon: null,
                unitType: "heavy-tank",
                armorType: "heavy",
                health: 400
            });
            projectiles.fire(operator, tank);
            world.update(0.15);
            operator.getComponent(HealthComponent).takeDamage(999);
            operator.active = false;
            world.update(0.05);

            expect(projectiles.getActiveProjectiles()).toHaveLength(0);
            expect(impacts).toHaveLength(1);
            expect(impacts[0].wireBroken).toBe(true);
            expect(impacts[0].wireBreakReason).toBe("shooter-dead");
            expect(impacts[0].damage).toBe(0);
            expect(tank.getComponent(HealthComponent).currentHealth).toBe(400);
            world.destroy();
        }

        // 3a. Shooter loses sight (fog/visibility grid).
        {
            const { world, projectiles, impacts, factory } = await createMatch();
            let visible = true;
            world.canSeeEntity = () => visible;
            const operator = factory.createPlayerUnit("wire-missile-operator", at(10, 20).x, at(10, 20).y, "factionC");
            const tank = makeWeaponEntity(world, {
                x: at(16, 20).x,
                y: at(16, 20).y,
                faction: "factionA",
                weapon: null,
                unitType: "heavy-tank",
                armorType: "heavy",
                health: 400
            });
            projectiles.fire(operator, tank);
            world.update(0.15);
            visible = false;
            world.update(0.05);

            expect(projectiles.getActiveProjectiles()).toHaveLength(0);
            expect(impacts).toHaveLength(1);
            expect(impacts[0].wireBroken).toBe(true);
            expect(impacts[0].wireBreakReason).toBe("lost-sight");
            expect(impacts[0].damage).toBe(0);
            expect(tank.getComponent(HealthComponent).currentHealth).toBe(400);
            world.destroy();
        }

        // 3b. Target slips behind a concrete blast wall blocking optical sight.
        {
            const { world, projectiles, impacts, factory } = await createMatch();
            const operator = factory.createPlayerUnit("wire-missile-operator", at(10, 20).x, at(10, 20).y, "factionC");
            const tank = makeWeaponEntity(world, {
                x: at(16, 20).x,
                y: at(16, 20).y,
                faction: "factionA",
                weapon: null,
                unitType: "heavy-tank",
                armorType: "heavy",
                health: 400
            });
            projectiles.fire(operator, tank);
            world.update(0.15);
            makeWeaponEntity(world, {
                x: at(13, 20).x,
                y: at(13, 20).y,
                faction: "factionA",
                weapon: null,
                isBuilding: true,
                buildingType: "wall",
                armorType: "concrete",
                health: 400,
                isWall: true
            });
            world.update(0.05);

            expect(projectiles.getActiveProjectiles()).toHaveLength(0);
            expect(impacts).toHaveLength(1);
            expect(impacts[0].wireBroken).toBe(true);
            expect(impacts[0].wireBreakReason).toBe("lost-sight");
            expect(impacts[0].damage).toBe(0);
            expect(tank.getComponent(HealthComponent).currentHealth).toBe(400);
            world.destroy();
        }
    });

    test("deterministic replay parity at 1x and 4x for squash-head and wire-guided engagements", async () => {
        const SEED = 195513;
        const TOTAL_TICKS = 140;

        async function setupScenario() {
            const ctx = await createMatch({ seed: SEED });
            const { world, weapons } = ctx;
            const match = createMatchState({ startingCredits: 2500 });
            const hesh = weapons.get("squash-head-shell");
            const atgm = weapons.get("wire-atgm");

            const squashTank = makeWeaponEntity(world, {
                x: at(8, 16).x,
                y: at(8, 16).y,
                faction: "factionC",
                weapon: hesh,
                unitType: "squash-head-tank",
                armorType: "light"
            });
            squashTank.getComponent(CombatComponent).lastAttackTime = -10000;
            const bunker = makeWeaponEntity(world, {
                x: at(12, 16).x,
                y: at(12, 16).y,
                faction: "factionA",
                weapon: null,
                isBuilding: true,
                buildingType: "bunker",
                armorType: "concrete",
                health: 400
            });
            makeWeaponEntity(world, {
                x: at(12.4, 16).x,
                y: at(12.4, 16).y,
                faction: "factionA",
                weapon: null,
                unitType: "rifle",
                unitClass: "infantry",
                movementClass: "infantry",
                armorType: "none",
                health: 100
            });
            const wireOp = makeWeaponEntity(world, {
                x: at(8, 24).x,
                y: at(8, 24).y,
                faction: "factionC",
                weapon: atgm,
                unitType: "wire-missile-operator",
                unitClass: "infantry",
                movementClass: "infantry",
                armorType: "none",
                health: 85,
                speed: 22
            });
            wireOp.getComponent(CombatComponent).lastAttackTime = -10000;
            const enemyTank = makeWeaponEntity(world, {
                x: at(14, 24).x,
                y: at(14, 24).y,
                faction: "factionA",
                weapon: null,
                unitType: "heavy-tank",
                armorType: "heavy",
                health: 450,
                speed: 20
            });

            return { ...ctx, match, squashTank, bunker, wireOp, enemyTank };
        }

        // Record live match with a broken-wire move order on shot 1 and a stationary guided kill shot afterwards.
        const live = await setupScenario();
        const cmdSystem = new CommandSystem({ defaultPlayerId: "factionC", recordHistory: true });
        const recorder = new ReplayRecorder({
            seed: SEED,
            tickHz: DEFAULT_SIM_TICK_HZ,
            biome: "desert",
            playerCount: 2,
            era: "classic",
            meta: { mode: "ab13-replay" }
        });

        cmdSystem.enqueue(COMMAND_TYPES.ATTACK, { entityIds: [live.squashTank.id], targetId: live.bunker.id }, { tick: 1, playerId: "factionC" });
        cmdSystem.enqueue(COMMAND_TYPES.ATTACK, { entityIds: [live.wireOp.id], targetId: live.enemyTank.id }, { tick: 1, playerId: "factionC" });
        cmdSystem.enqueue(COMMAND_TYPES.MOVE, { entityIds: [live.wireOp.id], x: at(7, 24).x, y: at(7, 24).y }, { tick: 6, playerId: "factionC" });
        cmdSystem.enqueue(COMMAND_TYPES.STOP, { entityIds: [live.wireOp.id] }, { tick: 18, playerId: "factionC" });
        cmdSystem.enqueue(COMMAND_TYPES.ATTACK, { entityIds: [live.wireOp.id], targetId: live.enemyTank.id }, { tick: 20, playerId: "factionC" });

        const dt = 1 / DEFAULT_SIM_TICK_HZ;
        for (let t = 1; t <= TOTAL_TICKS; t++) {
            cmdSystem.processTick(live.world.tick + 1, { world: live.world, match: live.match });
            live.world.stepFixedTick(dt);
            if (t % 10 === 0) {
                recorder.recordCheckpoint(t, hashSimState(live.world));
            }
        }
        recorder.recordCommands(cmdSystem.history);
        const finalHash = hashSimState(live.world);
        recorder.finish({ finalTick: TOTAL_TICKS, finalHash });
        expect(live.impacts.some((imp) => imp.wireBroken === true)).toBe(true);
        expect(live.impacts.some((imp) => imp.wireGuided === true && imp.wireBroken === false && imp.damage > 0)).toBe(true);
        expect(live.bunker.getComponent(HealthComponent).currentHealth).toBeLessThan(400);
        const replayJson = recorder.toJSON();
        live.world.destroy();

        // Replay at 1x via runToEnd.
        {
            const r1 = await setupScenario();
            const player = new ReplayPlayer(replayJson, { speed: 1 });
            const res = player.runToEnd({ world: r1.world, match: r1.match });
            expect(res.matchesExpected).toBe(true);
            expect(res.desyncs).toEqual([]);
            expect(res.finalHash).toBe(finalHash);
            r1.world.destroy();
        }

        // Replay at 4x via stepFrame.
        {
            const r4 = await setupScenario();
            const player = new ReplayPlayer(replayJson, { speed: 4 });
            while (!player.finished) {
                player.stepFrame({ world: r4.world, match: r4.match });
            }
            expect(player.desyncs).toEqual([]);
            expect(hashSimState(r4.world)).toBe(finalHash);
            r4.world.destroy();
        }
    });
});
