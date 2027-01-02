/**
 * @jest-environment node
 *
 * Gate tests for C29: Defences that fire over walls and hills.
 * - Inner dead zone (`minRange`) and outer range rings + unseen ground shading.
 * - Fires over concrete walls, buildings, and elevation-2 cliffs when spotted (AB02).
 * - Rocket Barrage Battery salvo (24 rockets in 4 s over 5 tiles, 45 s reload),
 *   waiting for >= 3 enemies or >= 1 vehicle in the patch.
 * - Auto-fire refuses patches containing own/allied units or neutral town buildings;
 *   explicit player ATTACK / bombard orders bypass the safety gate.
 * - Mortar Nest open crew takes extra splash/flame/air damage, leaves an empty pit
 *   that stops firing and can be re-manned for a quarter of the price; shell mode
 *   switch keeps smoke (AB04) and light (AB18) gated until unlocked.
 * - Save/Load and deterministic replay parity for DEFENCE_ORDER commands.
 * - Performance gate: 100 mortar pits cost < 1 ms per simulation step.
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
import { TargetGrid } from "../TargetGrid.js";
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
import {
    DEFAULT_OPEN_CREW_HEALTH,
    computeIndirectAnnulusUnseenTiles,
    getWeaponSalvo,
    hasFriendlyOrNeutralTownInPatch,
    isIndirectDefenceBuilding,
    isOpenCrewDefence,
    meetsSalvoGroupThreshold,
    remanCostOf
} from "../indirectDefences.js";
import { validateGameData, formatDataError } from "../../../data/dataValidation.js";
import { DATA_FILES } from "../../../data/gameData.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { TileMap } from "../../../map/TileMap.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { DEFAULT_SIM_TICK_HZ } from "../../../core/GameLoop.js";
import { ReplayPlayer, ReplayRecorder } from "../../../core/ReplaySystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { createMatchState } from "../../../game/matchState.js";

const TILE = 48;
const DATA_DIR = path.resolve(__dirname, "../../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const readDataAsync = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});

const at = (tx, ty = 20) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });

async function createMatch({ width = 48, height = 48, tileMap = null, seed = 195529 } = {}) {
    Entity.nextId = 1;
    const data = await new GameDataLoader({ fetchFn: readDataAsync }).loadGameData();
    data.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const map = tileMap ?? new TileMap({ width, height, tileSize: TILE });
    const world = new World({ seed });
    const match = createMatchState({ startingCredits: 5000, startingResources: { food: 40, concrete: 40, steel: 40 } });
    const impacts = [];
    const projectiles = new ProjectileSystem(world, {
        tileMap: map,
        tileSize: TILE,
        combatRules: data.rules.combat,
        onImpact: (imp) => impacts.push(imp)
    });
    const combat = new CombatSystem(world, projectiles, {
        tileMap: map,
        combatRules: data.rules.combat,
        spottingEnabled: true
    });
    world.addSystem(new MovementSystem(world));
    world.addSystem(new PathfindingSystem(world, map));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(combat);
    world.addSystem(projectiles);
    const factory = new EntityFactory(world, data, null, { headless: true });
    return { world, data, tileMap: map, match, combat, projectiles, factory, impacts };
}

function makeDefence(world, weapon, {
    x,
    y,
    faction = "factionB",
    buildingType = "mortar-nest",
    cost = 320,
    costs = { concrete: 8, steel: 8 },
    health = 320,
    armorType = "concrete",
    sight = 6,
    openCrewHealth = 0,
    lastAttackTime = -100000
}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y, 0));
    e.addComponent(new HealthComponent(health, armorType));
    const b = new BuildingComponent(buildingType, faction, cost, faction);
    b.costs = { ...costs };
    b.footprintWidth = TILE;
    b.footprintHeight = TILE;
    b.powered = true;
    b.constructing = false;
    b.sight = sight;
    if (openCrewHealth > 0 || isOpenCrewDefence(null, buildingType)) {
        b.crewMaxHealth = openCrewHealth > 0 ? openCrewHealth : DEFAULT_OPEN_CREW_HEALTH;
        b.crewHealth = b.crewMaxHealth;
        b.crewEmpty = false;
    }
    e.addComponent(b);
    const c = new CombatComponent(weapon.damage, weapon.range * TILE, 1 / weapon.reload, weapon, (weapon.minRange || 0) * TILE);
    c.canAttackGround = true;
    c.canAttackAir = false;
    c.hasTurret = true;
    c.turretTraverseRate = 0;
    c.lastAttackTime = lastAttackTime;
    e.addComponent(c);
    e.addComponent(new CommandComponent());
    world.refreshEntity(e);
    return e;
}

function makeUnit(world, { x, y, faction = "factionA", unitType = "rifle", unitClass = "infantry", armorType = "none", health = 100 }) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y, 0));
    e.addComponent(new VelocityComponent(0, 0, 20));
    const m = new MovementComponent();
    m.movementClass = unitClass === "vehicle" ? "tracked" : "infantry";
    e.addComponent(m);
    e.addComponent(new HealthComponent(health, armorType));
    const u = new UnitComponent(unitType, faction, 200);
    u.unitClass = unitClass;
    u.sight = 6;
    e.addComponent(u);
    e.addComponent(new CommandComponent());
    world.refreshEntity(e);
    return e;
}

describe("C29: Defences that fire over walls and hills", () => {
    test("weapon schema validates cleanly with mortar-nest-shell and barrage-rocket salvo data", () => {
        const raw = Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);

        const mortar = raw.weapons["mortar-nest-shell"];
        expect(mortar.trajectory).toBe("ballistic");
        expect(mortar.range).toBe(12);
        expect(mortar.minRange).toBe(3.2);

        const salvo = getWeaponSalvo(raw.weapons["barrage-rocket"]);
        expect(salvo).toEqual({
            shots: 24,
            intervalSeconds: 0.1667,
            spreadTiles: 5,
            reloadSeconds: 45,
            minGroupEnemies: 3,
            orAnyVehicle: true
        });
    });

    test("respects inner minRange circle, clears walls and elevation-2 hills, requires spotter when unseen, and computes unseen annulus", async () => {
        const map = new TileMap({ width: 48, height: 48, tileSize: TILE });
        for (let y = 14; y <= 26; y++) map.setElevation(13, y, 2);
        const { world, data, projectiles, factory } = await createMatch({ tileMap: map });
        const mortarW = data.weapons.get("mortar-nest-shell");

        const pit = makeDefence(world, mortarW, { x: at(10, 20).x, y: at(10, 20).y, faction: "factionB" });
        expect(isIndirectDefenceBuilding(pit)).toBe(true);

        // Concrete blast wall between pit (tx=10) and far enemy (tx=16)
        factory.createBuilding("wall", at(12, 20).x, at(12, 20).y, "factionA");

        // Close enemy inside minRange (1 tile away < minRange 3.2) is never fired upon.
        const tooClose = makeUnit(world, { x: at(11, 20).x, y: at(11, 20).y, faction: "factionA" });
        world.update(0.1);
        expect(projectiles.getActiveProjectiles()).toHaveLength(0);
        tooClose.active = false;
        world.update(0.05);

        // Far enemy behind wall & hill (tx=16) with NO spotter is unseen -> pit holds fire.
        const farEnemy = makeUnit(world, { x: at(16, 20).x, y: at(16, 20).y, faction: "factionA", health: 300 });
        world.update(0.1);
        expect(projectiles.getActiveProjectiles()).toHaveLength(0);

        // Place a friendly aerial spotter seeing the far enemy over the hill -> pit immediately fires over wall & hill!
        const spotter = world.createEntity();
        spotter.addComponent(new TransformComponent(at(14, 20).x, at(14, 20).y, 0));
        spotter.addComponent(new HealthComponent(100, "aircraft"));
        const su = new UnitComponent("spotter-plane", "factionB", 300);
        su.unitClass = "air";
        su.sight = 10;
        spotter.addComponent(su);
        world.refreshEntity(spotter);

        world.update(0.1);
        expect(projectiles.getActiveProjectiles()).toHaveLength(1);
        expect(projectiles.getActiveProjectiles()[0].blockedBy).toBeNull();
        for (let i = 0; i < 40 && projectiles.getActiveProjectiles().length > 0; i++) world.update(0.05);
        expect(farEnemy.getComponent(HealthComponent).currentHealth).toBeLessThan(300);

        // Unseen annulus tiles check: every tile strictly inside [minRange, range] that isn't seen is shaded.
        const unseen = computeIndirectAnnulusUnseenTiles({
            centerX: at(10, 20).x,
            centerY: at(10, 20).y,
            minRangeTiles: 2,
            maxRangeTiles: 7.5,
            tileSize: TILE,
            mapWidth: map.width,
            mapHeight: map.height,
            isTileSeen: (tx) => tx <= 12
        });
        expect(unseen.length).toBeGreaterThan(20);
        expect(unseen.every((t) => t.tx > 12)).toBe(true);
        world.destroy();
    });

    test("Rocket Barrage Battery waits for >=3 enemies or >=1 vehicle, fires 24 rockets over ~4 s in a 5-tile patch, then reloads 45 s", async () => {
        const { world, data, projectiles } = await createMatch();
        const rocketW = data.weapons.get("barrage-rocket");
        const battery = makeDefence(world, rocketW, {
            x: at(10, 20).x,
            y: at(10, 20).y,
            faction: "factionA",
            buildingType: "barrage-battery",
            sight: 10
        });
        const fired = [];
        const origFireAtPoint = projectiles.fireAtPoint.bind(projectiles);
        projectiles.fireAtPoint = (att, tx, ty, c, opt) => {
            fired.push({ t: world.simTimeMs, tx, ty });
            return origFireAtPoint(att, tx, ty, c, opt);
        };

        // 2 infantry only -> waits!
        makeUnit(world, { x: at(16, 20).x, y: at(16, 20).y, faction: "factionB" });
        makeUnit(world, { x: at(16.5, 20).x, y: at(16.5, 20).y, faction: "factionB" });
        world.update(0.1);
        expect(fired).toHaveLength(0);
        expect(meetsSalvoGroupThreshold(battery, at(16, 20).x, at(16, 20).y, getWeaponSalvo(rocketW), new TargetGrid(world.entities), TILE, world)).toBe(false);

        // 3rd infantry arrives -> fires 24 rockets over ~4 seconds inside the 5-tile patch!
        makeUnit(world, { x: at(15.5, 20.4).x, y: at(15.5, 20.4).y, faction: "factionB" });
        for (let i = 0; i < 95; i++) world.update(0.05);
        expect(fired).toHaveLength(24);
        const spanMs = fired[23].t - fired[0].t;
        expect(spanMs).toBeGreaterThanOrEqual(3500);
        expect(spanMs).toBeLessThanOrEqual(4500);
        for (const shot of fired) {
            expect(Math.hypot(shot.tx - at(16, 20).x, shot.ty - at(16, 20).y)).toBeLessThanOrEqual(3.1 * TILE);
        }

        // Reloads for 45 s: after 10 s still silent.
        const beforeReload = fired.length;
        for (let i = 0; i < 100; i++) world.update(0.1);
        expect(fired).toHaveLength(beforeReload);

        // Single enemy vehicle qualifies on its own after the 45 s reload!
        makeUnit(world, { x: at(16, 22).x, y: at(16, 22).y, faction: "factionB", unitType: "main-tank", unitClass: "vehicle", armorType: "heavy", health: 500 });
        for (let i = 0; i < 380; i++) world.update(0.1);
        expect(fired.length).toBeGreaterThan(beforeReload);
        world.destroy();
    });

    test("auto-fire avoids own units and neutral towns in patch, while player bombard/attack orders still fire", async () => {
        const { world, data, match, projectiles } = await createMatch();
        const mortarW = data.weapons.get("mortar-nest-shell");
        const pit = makeDefence(world, mortarW, { x: at(10, 20).x, y: at(10, 20).y, faction: "factionB", sight: 8 });
        const enemy = makeUnit(world, { x: at(15, 20).x, y: at(15, 20).y, faction: "factionA" });
        const friendly = makeUnit(world, { x: at(15.4, 20).x, y: at(15.4, 20).y, faction: "factionB" });

        // Friendly unit inside blast patch blocks auto-fire.
        world.update(0.1);
        expect(projectiles.getActiveProjectiles()).toHaveLength(0);
        expect(hasFriendlyOrNeutralTownInPatch(pit, at(15, 20).x, at(15, 20).y, 1.25 * TILE, new TargetGrid(world.entities), world)).toBe(true);

        // Neutral town building inside blast patch also blocks auto-fire.
        friendly.active = false;
        const townBldg = world.createEntity();
        townBldg.addComponent(new TransformComponent(at(15.5, 20).x, at(15.5, 20).y, 0));
        townBldg.addComponent(new HealthComponent(200, "wood"));
        const tb = new BuildingComponent("house", "neutral", 0, "neutral");
        tb.townId = "town-1";
        tb.footprintWidth = TILE;
        tb.footprintHeight = TILE;
        townBldg.addComponent(tb);
        world.refreshEntity(townBldg);

        world.update(0.1);
        expect(projectiles.getActiveProjectiles()).toHaveLength(0);

        // Explicit player bombard order fires all the same!
        const cmds = new CommandSystem({ defaultPlayerId: "factionB" });
        cmds.enqueue(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: [pit.id], order: "bombard", x: at(15, 20).x, y: at(15, 20).y }, { tick: world.tick + 1, playerId: "factionB" });
        cmds.processTick(world.tick + 1, { world, match, buildingDefs: data.buildings });
        world.update(0.1);
        expect(projectiles.getActiveProjectiles()).toHaveLength(1);
        expect(enemy.active).toBe(true);
        world.destroy();
    });

    test("Mortar Nest open crew loss leaves an empty pit that re-mans for 1/4 cost, shell modes gate AB04/AB18, and save/replay stay deterministic", async () => {
        const SEED = 195599;
        const { world, data, match, projectiles } = await createMatch({ seed: SEED });
        const mortarW = data.weapons.get("mortar-nest-shell");
        const pit = makeDefence(world, mortarW, {
            x: at(10, 20).x,
            y: at(10, 20).y,
            faction: "factionB",
            buildingType: "mortar-nest",
            cost: 320,
            costs: { concrete: 8, steel: 8 },
            sight: 8,
            openCrewHealth: 90
        });
        expect(remanCostOf(pit.getComponent(BuildingComponent))).toEqual({ credits: 80, costs: { concrete: 2, steel: 2 } });

        // Splash shell hits the pit -> crew wiped out, pit survives empty and stops firing!
        const attacker = makeUnit(world, { x: at(15, 20).x, y: at(15, 20).y, faction: "factionA" });
        const splashW = { ...mortarW, damage: 45, splash: { radius: 1.5, edgeDamage: 0.5 } };
        const ac = new CombatComponent(45, 300, 1, splashW, 0);
        attacker.addComponent(ac);
        world.refreshEntity(attacker);
        projectiles.fire(attacker, pit, ac);
        for (let i = 0; i < 40 && projectiles.getActiveProjectiles().length > 0; i++) world.update(0.05);

        const pb = pit.getComponent(BuildingComponent);
        expect(pb.crewEmpty).toBe(true);
        expect(pit.active).toBe(true);
        expect(pit.getComponent(HealthComponent).isDead).toBe(false);

        // Save/load preserves empty pit state accurately.
        const saved = serializeMatch({ world, match, seed: SEED });
        const beforeHash = hashSimState(world);
        world.destroy();

        const restored = new World({ seed: SEED });
        const loaded = deserializeMatch(saved, { world: restored, match: createMatchState({ startingCredits: 5000 }) });
        expect(hashSimState(loaded.world)).toBe(beforeHash);
        const restoredPit = loaded.world.getEntityById(pit.id);
        const rpb = restoredPit.getComponent(BuildingComponent);
        expect(rpb.crewEmpty).toBe(true);

        // Shell mode: smoke locked until AB04 flag set; re-manning charges 1/4 recipe (2 concrete, 2 steel).
        const cmds = new CommandSystem({ defaultPlayerId: "factionB" });
        cmds.enqueue(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: [restoredPit.id], order: "shell_mode", shellMode: "smoke" }, { tick: 1, playerId: "factionB" });
        cmds.enqueue(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: [restoredPit.id], order: "reman" }, { tick: 1, playerId: "factionB" });
        cmds.processTick(1, { world: loaded.world, match: loaded.match, buildingDefs: data.buildings });
        expect(rpb.shellMode).toBe("explosive");
        expect(rpb.crewEmpty).toBe(false);
        expect(loaded.match.resources.factionB.concrete).toBe(38);
        expect(loaded.match.resources.factionB.steel).toBe(38);

        // Unlock AB04 smoke -> shell_mode succeeds.
        rpb.smokeUnlocked = true;
        cmds.enqueue(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: [restoredPit.id], order: "shell_mode", shellMode: "smoke" }, { tick: 2, playerId: "factionB" });
        cmds.processTick(2, { world: loaded.world, match: loaded.match, buildingDefs: data.buildings });
        expect(rpb.shellMode).toBe("smoke");

        // Deterministic replay check for DEFENCE_ORDER (hold_fire -> bombard -> free_fire).
        const setupReplayWorld = async () => {
            const ctx = await createMatch({ seed: SEED });
            const p = makeDefence(ctx.world, ctx.data.weapons.get("mortar-nest-shell"), { x: at(10, 20).x, y: at(10, 20).y, faction: "factionB", sight: 8 });
            return { ...ctx, p };
        };
        const live = await setupReplayWorld();
        const rec = new ReplayRecorder({ seed: SEED, tickHz: DEFAULT_SIM_TICK_HZ, era: "classic" });
        const rCmds = new CommandSystem({ defaultPlayerId: "factionB", recordHistory: true });
        rCmds.enqueue(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: [live.p.id], order: "hold_fire" }, { tick: 1, playerId: "factionB" });
        rCmds.enqueue(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: [live.p.id], order: "bombard", x: at(15, 20).x, y: at(15, 20).y }, { tick: 5, playerId: "factionB" });
        rCmds.enqueue(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: [live.p.id], order: "free_fire" }, { tick: 25, playerId: "factionB" });
        const dt = 1 / DEFAULT_SIM_TICK_HZ;
        for (let t = 1; t <= 30; t++) {
            rCmds.processTick(live.world.tick + 1, { world: live.world, match: live.match });
            live.world.stepFixedTick(dt);
            if (t % 10 === 0) rec.recordCheckpoint(t, hashSimState(live.world));
        }
        rec.recordCommands(rCmds.history);
        const finalHash = hashSimState(live.world);
        rec.finish({ finalTick: 30, finalHash });
        const replayJson = rec.toJSON();
        live.world.destroy();

        const play = await setupReplayWorld();
        const player = new ReplayPlayer(replayJson, { speed: 2 });
        const res = player.runToEnd({ world: play.world, match: play.match });
        expect(res.matchesExpected).toBe(true);
        expect(res.desyncs).toEqual([]);
        expect(res.finalHash).toBe(finalHash);
        play.world.destroy();
        loaded.world.destroy();
    });

    test("performance gate: 100 mortar pits cost less than 1 ms per simulation step", async () => {
        const { world, data } = await createMatch({ width: 72, height: 72 });
        const mortarW = data.weapons.get("mortar-nest-shell");
        for (let i = 0; i < 100; i++) {
            const tx = 4 + (i % 10) * 3;
            const ty = 4 + Math.floor(i / 10) * 3;
            makeDefence(world, mortarW, { x: at(tx, ty).x, y: at(tx, ty).y, faction: "factionB", sight: 6 });
        }
        // Warm up 5 steps then time 50 steps.
        for (let i = 0; i < 5; i++) world.update(0.05);
        const t0 = performance.now();
        for (let i = 0; i < 50; i++) world.update(0.05);
        const avgMs = (performance.now() - t0) / 50;
        expect(avgMs).toBeLessThan(1.0);
        world.destroy();
    });
});
