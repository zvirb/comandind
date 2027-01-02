/**
 * Gate tests for AI10: Multi-base power, pipeline, and railway AI controller.
 *
 * Verifies:
 * 1. Across 3 distinct seeds ([11, 29, 47]), every computer player with two bases
 *    links them strictly in order (power -> diesel -> rail), posts guards/patrols
 *    on long lines, notices a cut line from stopped delivery, dispatches a mender,
 *    and mends it within 3 simulated minutes (180,000 ms).
 * 2. Cutting the same corridor twice triggers a `via` detour avoiding the
 *    twice-cut ambush cluster while reusing overlapping posts for free and
 *    retiring off-path old posts cleanly.
 * 3. Fog-of-war honesty: unseen rival lines and `buried` lines are never known
 *    or attacked; bringing an unburied rival post into sight triggers an attack.
 */

import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { resolveWeapons } from "../../../data/dataValidation.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { BuildingComponent, HealthComponent, TransformComponent, World } from "../../../ecs/index.js";
import { EntityFactory } from "../../../ecs/EntityFactory.js";
import { BaseBuildingSystem } from "../../../ecs/building/BaseBuildingSystem.js";
import { BuildingDamageSystem } from "../../../ecs/combat/BuildingDamageSystem.js";
import { BaseStockSystem } from "../../../ecs/economy/BaseStockSystem.js";
import { LinePostComponent, linesOf, planLine } from "../../../ecs/economy/NetworkLines.js";
import { PowerSystem } from "../../../ecs/economy/PowerSystem.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { AIOpponent, createLineNetworkNode } from "../../behaviorTree/index.js";
import { runHeadlessLogisticsBatch, runHeadlessLogisticsMatch } from "../HeadlessLogisticsRunner.js";
import { LineNetworkController, findBuildingPlacementNearBase } from "../LineNetworkController.js";

const DATA_DIR = path.resolve(process.cwd(), "public/assets/data");
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8"));

const RULES = readJson("rules.json");
const RAW_BUILDINGS = readJson("buildings.json");
const RAW_UNITS = readJson("units.json");
const WEAPONS = readJson("weapons.json");

const DATA_OPTS = {
    rules: RULES,
    buildingDefs: RAW_BUILDINGS,
    unitDefs: RAW_UNITS,
    weapons: WEAPONS
};

const T = RULES.tileSize || 48;

function setupDirectLineArena({ startingResources = { food: 40, concrete: 120, steel: 150, copper: 150, diesel: 60, "dirty-energy": 60 } } = {}) {
    const weaponMap = new Map(Object.entries(WEAPONS).filter(([k]) => !k.startsWith("_")));
    const buildingDefs = resolveWeapons(normalizeDefinitions(RAW_BUILDINGS), weaponMap);
    const unitDefs = resolveWeapons(normalizeDefinitions(RAW_UNITS), weaponMap);
    const gameData = {
        rules: RULES,
        buildings: buildingDefs,
        units: unitDefs,
        weapons: weaponMap,
        getBuildingInfo: (id) => buildingDefs.get(id),
        getUnitInfo: (id) => unitDefs.get(id),
        getWeaponInfo: (id) => weaponMap.get(id),
        getPlaceholderTexture: () => PIXI.Texture.EMPTY,
        getTileSize: () => T,
        getFactionColor: () => 0xffffff
    };

    const world = new World();
    const tileMap = new TileMap({ width: 100, height: 60, tileSize: T });
    const match = createMatchState({ startingResources });
    const entityFactory = new EntityFactory(world, gameData);
    const power = new PowerSystem(world, { buildingDefs, tileSize: T, match, rules: RULES });
    const base = new BaseBuildingSystem(world, { match, tileMap, entityFactory, buildingDefs, rules: RULES, power });
    world.addSystem(new BaseStockSystem(world, { match, tileSize: T }));
    world.addSystem(power);
    world.addSystem(base);
    world.addSystem(new BuildingDamageSystem(world));
    const commands = new CommandSystem({ defaultPlayerId: "factionA" });

    const put = (faction, type, tx, ty) => {
        const { width, height } = buildingDefs.get(type);
        return base.putUp(type, faction, { tx, ty, width, height });
    };
    const step = (n = 1) => {
        for (let i = 0; i < n; i++) {
            commands.processTick(world.tick + 1, {
                world,
                match,
                onEvent: (event) => base.handleCommand(event)
            });
            world.update(1 / 15);
        }
    };

    return { world, tileMap, match, entityFactory, power, base, commands, put, step };
}

describe("LineNetworkController (AI10)", () => {
    test("keeps a two-tile truck lane open in front of a mine ramp", () => {
        const tileMap = TileMap.fromTileGrid({
            width: 48, height: 48, tileSize: T,
            tiles: new Uint8Array(48 * 48).fill(TERRAIN.GROUND),
            stripMines: [{
                rampDirection: "north",
                rampTiles: [20, 21, 22].flatMap(y => [20, 21, 22, 23].map(x => ({ x, y })))
            }]
        });
        const base = {
            tileMap,
            buildingDefs: new Map([["power", { width: 2, height: 2 }]]),
            evaluate: (side, type, tx, ty) => ({ valid: tx === 21 && (ty === 17 || ty === 16) })
        };
        // At y=17 only one row remains free before the mouth at y=20.
        const spot = findBuildingPlacementNearBase(base, "factionA", "power", null, {
            anchorPoint: { x: 22 * T, y: 19 * T }
        });
        expect(spot).toMatchObject({ tx: 21, ty: 16 });
    });

    test("a new building goes to the network that can carry it, not to a nearer one that is full", () => {
        const { power, base, put, step } = setupDirectLineArena();
        for (const tx of [20, 45]) put("factionA", "power", tx, 30);
        for (const ty of [24, 27, 33, 36]) put("factionA", "barracks", 46, ty);
        step(10);
        expect(power.powerOf("factionA").networks.map(({ grid }) => grid.netPower)).toEqual([100, 20]);

        const anywhere = Object.create(base, { evaluate: { value: () => ({ valid: true }) } });
        const options = { anchorPoint: { x: 34 * T, y: 31 * T } }; // the eastern network is nearer
        expect(findBuildingPlacementNearBase(anywhere, "factionA", "barracks", null, options).tx).toBeGreaterThan(33);
        put("factionA", "barracks", 49, 30);
        step(10);
        expect(findBuildingPlacementNearBase(anywhere, "factionA", "barracks", null, options).tx).toBeLessThan(33);
    });

    test("3-seed headless matches: every AI links power -> diesel -> rail, guards long lines, and mends cuts within 3 minutes", () => {
        const batch = runHeadlessLogisticsBatch([11, 29, 47], {
            ...DATA_OPTS,
            durationSeconds: 360,
            cutAtSeconds: 110,
            cutFaction: "factionA",
            cutKind: "pipeline"
        });

        expect(batch.matches).toHaveLength(3);
        expect(batch.allLinkedAllThree).toBe(true);

        for (const match of batch.matches) {
            for (const f of ["factionA", "factionB"]) {
                const info = match.factions[f];
                expect(info.stats.powerLinkedAtMs).not.toBeNull();
                expect(info.stats.pipelineLinkedAtMs).not.toBeNull();
                expect(info.stats.railwayLinkedAtMs).not.toBeNull();
                expect(info.stats.powerLinkedAtMs).toBeLessThan(info.stats.pipelineLinkedAtMs);
                expect(info.stats.pipelineLinkedAtMs).toBeLessThan(info.stats.railwayLinkedAtMs);

                expect(info.lines.some((l) => l.kind === "power-line" && l.stands)).toBe(true);
                expect(info.lines.some((l) => l.kind === "pipeline" && l.stands)).toBe(true);
                expect(info.lines.some((l) => l.kind === "railway" && l.stands)).toBe(true);
                expect(info.activeTrains).toBeGreaterThanOrEqual(1);
                expect(info.guardCommands).toBeGreaterThanOrEqual(1);
            }

            // Cut pipeline noticed, mender sent, and mended well within 3 minutes (180,000 ms).
            const cuts = match.factions.factionA.cutRecords;
            expect(cuts.firstCutAtMs).not.toBeNull();
            expect(cuts.firstMendedAtMs).not.toBeNull();
            expect(cuts.firstMendDurationMs).toBeLessThanOrEqual(180000);
            expect(match.factions.factionA.stats.cutsNoticed).toBeGreaterThanOrEqual(1);
            expect(match.factions.factionA.stats.mendsIssued).toBeGreaterThanOrEqual(1);
        }
    });

    test("re-routes a broken line along a via detour after being cut twice at the same cluster", () => {
        const res = runHeadlessLogisticsMatch({
            ...DATA_OPTS,
            seed: 19,
            factions: ["factionA"],
            durationSeconds: 360,
            cutAtSeconds: 100,
            secondCutAtSeconds: 190,
            cutFaction: "factionA",
            cutKind: "power-line"
        });

        const info = res.factions.factionA;
        const cuts = info.cutRecords;
        expect(cuts.firstCutAtMs).not.toBeNull();
        expect(cuts.firstMendedAtMs).not.toBeNull();
        expect(cuts.secondCutAtMs).not.toBeNull();
        expect(cuts.secondMendedAtMs).not.toBeNull();
        expect(info.stats.detoursChosen).toBeGreaterThanOrEqual(1);

        // Detoured power line must stand and stay clear of the twice-cut ambush tile.
        const [cutTx, cutTy] = cuts.firstCutTile;
        const minDistAfterDetour = Math.min(
            ...cuts.secondTilesSnapshot.map(([tx, ty]) => Math.hypot(tx - cutTx, ty - cutTy))
        );
        expect(minDistAfterDetour).toBeGreaterThanOrEqual(3);
    });

    test("NetworkLines.planLine re-routes a broken line reusing overlapping posts and retiring off-path posts", () => {
        const arena = setupDirectLineArena();
        const { world, tileMap, match, base, put, step } = arena;
        const subA = put("factionA", "substation", 10, 20);
        const subB = put("factionA", "substation", 40, 20);
        put("factionA", "hq", 6, 20);
        put("factionA", "power", 6, 26);
        step(2);

        expect(base.buildLine("factionA", { kind: "power-line", fromId: subA.id, toId: subB.id })).toBe(true);
        step(2);
        const [originalLine] = linesOf(world, "factionA");
        expect(originalLine.stands).toBe(true);
        const midIdx = Math.floor(originalLine.tiles.length / 2);
        const brokenPost = originalLine.posts.get(midIdx);
        const oldPostIds = new Set(Array.from(originalLine.posts.values(), (e) => e.id));
        brokenPost.getComponent(HealthComponent).takeDamage(Infinity);
        step(2);

        const steelBefore = getFactionResources(match, "factionA").steel;
        const reroute = planLine({
            world,
            tileMap,
            kind: "power-line",
            rule: RULES.lines["power-line"],
            a: subA,
            b: subB,
            faction: "factionA",
            via: [[25, 8]]
        });
        expect(reroute.ok).toBe(true);
        expect(reroute.retiredPosts.length).toBeGreaterThan(0);

        expect(base.buildLine("factionA", { kind: "power-line", fromId: subA.id, toId: subB.id, via: [[25, 8]] })).toBe(true);
        step(2);

        const [afterLine] = linesOf(world, "factionA");
        expect(afterLine.stands).toBe(true);
        expect(afterLine.tiles.some(([, ty]) => ty <= 10)).toBe(true);
        const steelSpent = steelBefore - getFactionResources(match, "factionA").steel;
        expect(steelSpent).toBe(reroute.posts.length);
        // Retired off-path posts must no longer be active.
        for (const oldId of oldPostIds) {
            if (!reroute.reusedPosts.some((r) => r.entity.id === oldId)) {
                expect(world.getEntityById(oldId)?.active).toBeFalsy();
            }
        }
        world.destroy();
    });

    test("never knows or attacks unseen or buried enemy line posts, then raids once sighted via AI01", () => {
        const arena = setupDirectLineArena();
        const { world, match, entityFactory, power, base, commands, put, step } = arena;

        // Friendly unit far to the west; enemy line far to the east.
        put("factionA", "hq", 6, 20);
        const scout = entityFactory.createUnit("scout", 12 * T, 20 * T, "factionA");

        const enemySubA = put("factionB", "substation", 60, 20);
        const enemySubB = put("factionB", "substation", 86, 20);
        put("factionB", "hq", 56, 20);
        put("factionB", "power", 56, 26);
        step(2);
        expect(base.buildLine("factionB", { kind: "power-line", fromId: enemySubA.id, toId: enemySubB.id })).toBe(true);
        step(2);

        const controller = new LineNetworkController({ faction: "factionA", playerId: "factionA", maxGuardsPerLine: 0 });
        const ai = new AIOpponent({
            playerId: "factionA",
            faction: "factionA",
            root: createLineNetworkNode(controller),
            decisionIntervalMs: 100
        });
        ai.blackboard.set("baseSystem", base);
        ai.blackboard.set("powerSystem", power);
        ai.blackboard.set("simTimeMs", 1000);

        // 1. Out of sight: zero seen posts, zero attack orders.
        ai.update(100, { world, match, commandSystem: commands, tick: 1 });
        expect(controller.getSeenEnemyPosts()).toEqual([]);
        expect(commands.queue.drainForTick(1)).toEqual([]);

        // 2. Move scout next to a buried enemy line: all posts stay invisible and untargeted.
        const [enemyLine] = linesOf(world, "factionB");
        for (const post of enemyLine.posts.values()) {
            post.getComponent(BuildingComponent).buried = true;
        }
        const targetPost = enemyLine.posts.get(0);
        const postPos = targetPost.getComponent(TransformComponent);
        scout.getComponent(TransformComponent).x = postPos.x - 2 * T;
        scout.getComponent(TransformComponent).y = postPos.y;

        ai.blackboard.set("simTimeMs", 2000);
        ai.update(100, { world, match, commandSystem: commands, tick: 2 });
        expect(controller.getSeenEnemyPosts()).toEqual([]);
        expect(commands.queue.drainForTick(2)).toEqual([]);

        // 3. Unbury the post while inside scout sight -> immediately sighted and attacked!
        targetPost.getComponent(BuildingComponent).buried = false;
        expect(targetPost.hasComponent(LinePostComponent)).toBe(true);

        ai.blackboard.set("simTimeMs", 3000);
        ai.update(100, { world, match, commandSystem: commands, tick: 3 });
        const seen = controller.getSeenEnemyPosts();
        expect(seen.some((p) => p.id === targetPost.id)).toBe(true);

        const due = commands.queue.drainForTick(3);
        expect(due).toHaveLength(1);
        expect(due[0].type).toBe(COMMAND_TYPES.ATTACK);
        expect(due[0].payload.entityIds).toEqual([scout.id]);
        expect(seen.some((p) => p.id === due[0].payload.targetId)).toBe(true);
        world.destroy();
    });
});
