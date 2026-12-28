/**
 * Deterministic headless multi-base logistics match runner (AI10).
 *
 * Uses the real ECS systems (`World`, `TileMap`, `MovementSystem`,
 * `PathfindingSystem`, `UnitMovementSystem`, `CombatSystem`, `ProjectileSystem`,
 * `BuildingDamageSystem`, `BaseStockSystem`, `PowerSystem`,
 * `BuildingProgressSystem`, `BaseBuildingSystem`, `TransportSystem`,
 * `CommandSystem`, `EntityFactory`) together with `LineNetworkController`
 * and `UnitMicroController` at maximum CPU speed.
 *
 * Pure simulation clock (`1 / 15` s steps): zero DOM, PIXI, Date.now(),
 * performance.now(), or Math.random().
 */

import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../core/CommandSystem.js";
import { DEFAULT_SIM_TICK_HZ } from "../../core/GameLoop.js";
import { createSeededRng } from "../../core/seededRandom.js";
import { resolveWeapons } from "../../data/dataValidation.js";
import { normalizeDefinitions } from "../../data/gameData.js";
import {
    HealthComponent,
    UnitComponent,
    World
} from "../../ecs/index.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { BuildingProgressSystem } from "../../ecs/building/BuildingProgressSystem.js";
import { BuildingDamageSystem } from "../../ecs/combat/BuildingDamageSystem.js";
import { ProjectileSystem } from "../../ecs/combat/ProjectileSystem.js";
import { BaseStockSystem } from "../../ecs/economy/BaseStockSystem.js";
import { linesOf } from "../../ecs/economy/NetworkLines.js";
import { PowerSystem } from "../../ecs/economy/PowerSystem.js";
import { TrainComponent, TransportSystem } from "../../ecs/economy/TransportSystem.js";
import { CombatSystem, MovementSystem, UnitMovementSystem } from "../../ecs/System.js";
import { addFactionResource, createMatchState } from "../../game/matchState.js";
import { TileMap } from "../../map/TileMap.js";
import { UnitMicroController } from "../tactics/UnitMicroController.js";
import { LineNetworkController } from "./LineNetworkController.js";

const SIM_DT_SEC = 1 / DEFAULT_SIM_TICK_HZ;
const SIM_TICK_MS = 1000 / DEFAULT_SIM_TICK_HZ;

const DEFAULT_START_STOCK = Object.freeze({
    food: 60,
    concrete: 160,
    steel: 220,
    copper: 180,
    diesel: 60,
    "dirty-energy": 60,
    "clean-energy": 0,
    crystal: 0,
    plastics: 0,
    helium: 0
});

function buildGameData({ rules, buildingDefs, unitDefs, weapons }) {
    const weaponMap = weapons instanceof Map
        ? weapons
        : new Map(Object.entries(weapons || {}).filter(([k]) => !k.startsWith("_")));
    const rawBuildings = buildingDefs instanceof Map ? buildingDefs : normalizeDefinitions(buildingDefs);
    const resolvedBuildings = resolveWeapons(rawBuildings, weaponMap);
    const rawUnits = unitDefs instanceof Map ? unitDefs : normalizeDefinitions(unitDefs);
    const resolvedUnits = resolveWeapons(rawUnits, weaponMap);
    const tileSize = rules?.tileSize || 48;

    return {
        rules,
        buildings: resolvedBuildings,
        units: resolvedUnits,
        weapons: weaponMap,
        getBuildingInfo: (id) => resolvedBuildings.get(id),
        getUnitInfo: (id) => resolvedUnits.get(id),
        getWeaponInfo: (id) => weaponMap.get(id),
        getPlaceholderTexture: () => PIXI.Texture.EMPTY,
        getTileSize: () => tileSize,
        getFactionColor: () => 0xffffff
    };
}

function summarizeLines(world, faction) {
    return linesOf(world, faction).map((line) => ({
        kind: line.kind,
        from: line.from,
        to: line.to,
        stands: line.stands,
        tileCount: line.tiles.length,
        tiles: line.tiles.map(([x, y]) => [x, y]),
        postCount: line.posts.size
    }));
}

/**
 * Run a deterministic multi-base AI10 logistics simulation across the real ECS
 * power, pipeline, railway, and command systems.
 */
export function runHeadlessLogisticsMatch({
    seed = 11,
    factions = ["factionA", "factionB"],
    mapWidth = 140,
    mapHeight = 96,
    tileSize = 48,
    durationSeconds = 420,
    startingResources = DEFAULT_START_STOCK,
    researchedTiers = [1, 2],
    cutAtSeconds = null,
    cutFaction = factions[0],
    cutKind = "pipeline",
    secondCutAtSeconds = null,
    rules,
    buildingDefs,
    unitDefs,
    weapons = {}
} = {}) {
    const rng = createSeededRng(seed);
    const gameData = buildGameData({ rules, buildingDefs, unitDefs, weapons });
    const world = new World();
    const tileMap = new TileMap({ width: mapWidth, height: mapHeight, tileSize });
    const match = createMatchState({
        startingResources,
        factions,
        researchedTiers
    });
    const entityFactory = new EntityFactory(world, gameData);
    const commandSystem = new CommandSystem({ defaultPlayerId: factions[0] });

    const powerSystem = new PowerSystem(world, {
        buildingDefs: gameData.buildings,
        tileSize,
        factions,
        match,
        rules
    });
    const progressSystem = new BuildingProgressSystem(world, {
        match,
        tileSize,
        buildingDefs: gameData.buildings
    });
    const baseSystem = new BaseBuildingSystem(world, {
        match,
        tileMap,
        entityFactory,
        buildingDefs: gameData.buildings,
        rules,
        power: powerSystem,
        progress: progressSystem
    });
    const transportSystem = new TransportSystem(world, {
        match,
        rules,
        base: baseSystem,
        entityFactory,
        tileSize
    });
    const projectiles = new ProjectileSystem(world, { tileSize, friendlyFire: false });

    for (const system of [
        new MovementSystem(world),
        new PathfindingSystem(world, tileMap),
        new UnitMovementSystem(world),
        new BaseStockSystem(world, { match, tileSize }),
        powerSystem,
        progressSystem,
        baseSystem,
        transportSystem,
        new CombatSystem(world, projectiles),
        projectiles,
        new BuildingDamageSystem(world)
    ]) {
        world.addSystem(system);
    }

    const put = (faction, type, tx, ty) => {
        const def = gameData.buildings.get(type);
        return baseSystem.putUp(type, faction, { tx, ty, width: def.width, height: def.height });
    };

    const states = new Map();
    factions.forEach((faction, idx) => {
        const jitterY = rng.nextInt(-6, 7);
        const span = rng.nextInt(38, 46);
        const baseY = Math.max(16, Math.min(mapHeight - 24, (idx === 0 ? 24 : mapHeight - 32) + jitterY));
        const westX = Math.max(10, 14 + rng.nextInt(0, 6));
        const eastX = Math.min(mapWidth - 14, westX + span);

        const homeHq = put(faction, "hq", westX, baseY);
        put(faction, "power", westX, baseY + 7);
        put(faction, "refinery", westX + 7, baseY);
        put(faction, "factory", westX + 7, baseY + 6);
        put(faction, "hq", eastX, baseY);

        // Mobile engineer mender + guards/scouts for patrolling and raiding.
        entityFactory.createUnit("engineer", (westX + 14) * tileSize, (baseY + 2) * tileSize, faction);
        entityFactory.createUnit("main-tank", (westX + 15) * tileSize, (baseY + 4) * tileSize, faction);
        entityFactory.createUnit("main-tank", (westX + 17) * tileSize, (baseY + 4) * tileSize, faction);
        entityFactory.createUnit("scout", (westX + 16) * tileSize, (baseY + 1) * tileSize, faction);

        states.set(faction, {
            faction,
            homeHq,
            baseY,
            controller: new LineNetworkController({ faction, playerId: faction, longLineTiles: 20 }),
            micro: new UnitMicroController({ enableKiting: false }),
            commandsIssued: 0,
            guardCommands: 0,
            cutRecords: {
                firstCutAtMs: null,
                firstCutTile: null,
                firstMendedAtMs: null,
                firstMendDurationMs: null,
                firstTilesSnapshot: null,
                secondCutAtMs: null,
                secondMendedAtMs: null,
                secondTilesSnapshot: null
            }
        });
    });

    const totalSteps = Math.max(1, Math.round(durationSeconds / SIM_DT_SEC));
    let firstCutDone = false;
    let secondCutDone = false;
    let cutTargetLineKey = null;

    const cutOnePost = (faction, kind, preferredTile = null) => {
        const line = linesOf(world, faction).find((l) => l.kind === kind && l.stands && l.posts.size > 0);
        if (!line) return null;
        let chosenIdx = Math.floor(line.tiles.length / 2);
        if (preferredTile) {
            let bestDist = Infinity;
            for (const idx of line.posts.keys()) {
                const [tx, ty] = line.tiles[idx];
                const d = Math.hypot(tx - preferredTile[0], ty - preferredTile[1]);
                if (d < bestDist) {
                    bestDist = d;
                    chosenIdx = idx;
                }
            }
        }
        const post = line.posts.get(chosenIdx);
        if (!post) return null;
        const hp = post.getComponent(HealthComponent);
        if (hp) hp.takeDamage(Infinity);
        else post.active = false;
        cutTargetLineKey = `${line.kind}:${line.from}:${line.to}`;
        return {
            tile: line.tiles[chosenIdx].slice(),
            tilesSnapshot: line.tiles.map(([x, y]) => [x, y])
        };
    };

    for (let step = 0; step < totalSteps; step++) {
        const simTimeMs = world.simTimeMs;

        // Modest steady resource drip so bases can afford substations, rails, and repairs.
        if (step > 0 && step % DEFAULT_SIM_TICK_HZ === 0) {
            for (const faction of factions) {
                addFactionResource(match, faction, "steel", 0.5);
                addFactionResource(match, faction, "copper", 0.3);
            }
        }

        // Scheduled cuts for gate/detour testing.
        if (cutAtSeconds !== null && !firstCutDone && simTimeMs >= cutAtSeconds * 1000) {
            const cut = cutOnePost(cutFaction, cutKind);
            if (cut) {
                firstCutDone = true;
                const rec = states.get(cutFaction).cutRecords;
                rec.firstCutAtMs = Math.round(simTimeMs);
                rec.firstCutTile = cut.tile;
                rec.firstTilesSnapshot = cut.tilesSnapshot;
            }
        }

        if (
            secondCutAtSeconds !== null
            && firstCutDone
            && !secondCutDone
            && states.get(cutFaction).cutRecords.firstMendedAtMs !== null
            && simTimeMs >= Math.max(secondCutAtSeconds * 1000, states.get(cutFaction).cutRecords.firstMendedAtMs + 4000)
        ) {
            const rec = states.get(cutFaction).cutRecords;
            const cut = cutOnePost(cutFaction, cutKind, rec.firstCutTile);
            if (cut) {
                secondCutDone = true;
                rec.secondCutAtMs = Math.round(simTimeMs);
            }
        }

        // Run AI controllers every 5 ticks (~3 Hz decision cadence).
        if (step % 5 === 0) {
            for (const faction of factions) {
                const st = states.get(faction);
                const result = st.controller.update({
                    world,
                    match,
                    baseSystem,
                    powerSystem,
                    transportSystem,
                    simTimeMs
                });
                for (const cmd of result.commands) {
                    commandSystem.enqueue(cmd.type, cmd.payload, { tick: world.tick + 1, playerId: faction });
                    st.commandsIssued++;
                    if (cmd.type === COMMAND_TYPES.PATROL || cmd.type === COMMAND_TYPES.GUARD) {
                        st.guardCommands++;
                    }
                }
            }
        }

        commandSystem.processTick(world.tick + 1, {
            world,
            match,
            onEvent: (event) => baseSystem.handleCommand(event)
        });
        world.update(SIM_DT_SEC);

        // Observe mend completion timestamps.
        if (firstCutDone) {
            const rec = states.get(cutFaction).cutRecords;
            const line = linesOf(world, cutFaction).find((l) => `${l.kind}:${l.from}:${l.to}` === cutTargetLineKey);
            if (line?.stands) {
                if (rec.firstMendedAtMs === null) {
                    rec.firstMendedAtMs = Math.round(world.simTimeMs);
                    rec.firstMendDurationMs = rec.firstMendedAtMs - rec.firstCutAtMs;
                } else if (secondCutDone && rec.secondMendedAtMs === null) {
                    rec.secondMendedAtMs = Math.round(world.simTimeMs);
                    rec.secondTilesSnapshot = line.tiles.map(([x, y]) => [x, y]);
                }
            }
        }
    }

    const report = {};
    for (const faction of factions) {
        const st = states.get(faction);
        const lines = summarizeLines(world, faction);
        const trains = world.getEntitiesWith(TrainComponent).filter((e) => {
            const u = e.getComponent(UnitComponent);
            return e.active && u?.faction === faction;
        }).length;
        report[faction] = {
            stats: { ...st.controller.stats },
            commandsIssued: st.commandsIssued,
            guardCommands: st.guardCommands,
            lines,
            activeTrains: trains,
            seenEnemyPosts: st.controller.getSeenEnemyPosts(),
            cutRecords: st.cutRecords
        };
    }

    world.destroy();
    return {
        seed,
        durationMs: Math.round(totalSteps * SIM_TICK_MS),
        factions: report
    };
}

/** Run multiple deterministic headless logistics matches across `seeds`. */
export function runHeadlessLogisticsBatch(seeds, options = {}) {
    const matches = seeds.map((seed) => runHeadlessLogisticsMatch({ ...options, seed }));
    return {
        seeds: [...seeds],
        matches,
        allLinkedAllThree: matches.every((m) =>
            Object.values(m.factions).every((f) =>
                f.stats.powerLinkedAtMs !== null
                && f.stats.pipelineLinkedAtMs !== null
                && f.stats.railwayLinkedAtMs !== null
                && f.stats.powerLinkedAtMs <= f.stats.pipelineLinkedAtMs
                && f.stats.pipelineLinkedAtMs <= f.stats.railwayLinkedAtMs
            )
        )
    };
}
