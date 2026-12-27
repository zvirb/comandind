/**
 * Deterministic headless AI vs AI match harness (AI08).
 *
 * Runs full skirmish matches at maximum CPU speed using the real ECS World,
 * CommandSystem (E03), ProductionQueue (B04), match resource pools (EC04),
 * AIOpponent behaviour trees (AI01), and faction build orders (AI02).
 *
 * Uses pure simulation time (`simTickMs = 1000 / DEFAULT_SIM_TICK_HZ`) — never
 * DOM, PIXI, Date.now(), performance.now(), or Math.random().
 */

import { COMMAND_TYPES, CommandSystem } from "../../core/CommandSystem.js";
import { DEFAULT_SIM_TICK_HZ } from "../../core/GameLoop.js";
import { createSeededRng } from "../../core/seededRandom.js";
import { ProductionQueue } from "../../ecs/building/ProductionQueue.js";
import {
    BuildingComponent,
    HealthComponent,
    TransformComponent,
    UnitComponent,
    World
} from "../../ecs/index.js";
import { hasBuildingCapability, headquartersIdForFaction, resolveForFaction, roleOf } from "../../data/capabilities.js";
import { addFactionResource, createMatchState } from "../../game/matchState.js";
import { getProducerForUnit } from "../army/ArmyComposer.js";
import { applyDifficultyStartingBonus, getDifficultyProfile } from "../difficulty/AIDifficulty.js";
import { createMicroControllerForDifficulty } from "../tactics/UnitMicroController.js";
import {
    AIOpponent,
    BuildOrderExecutor,
    CommandActionNode,
    ConditionNode,
    ContextSelector,
    ContextSequence,
    createBuildOrderNode,
    selectBuildOrder
} from "../behaviorTree/index.js";

const SIM_TICK_MS = 1000 / DEFAULT_SIM_TICK_HZ;
const SIM_DT_SEC = 1 / DEFAULT_SIM_TICK_HZ;

const DEFAULT_STARTING_RESOURCES = Object.freeze({
    food: 25,
    concrete: 40,
    steel: 35,
    diesel: 0,
    copper: 0,
    crystal: 0,
    plastics: 0,
    helium: 0,
    "dirty-energy": 12,
    "clean-energy": 0
});

const DEFAULT_BUILDINGS = Object.freeze({
    hq: { health: 1000, costs: { food: 3, concrete: 10, steel: 9, "dirty-energy": 4 }, buildTimeMs: 16000, prerequisites: [] },
    power: { health: 400, costs: { concrete: 4, steel: 4 }, buildTimeMs: 8000, prerequisites: ["hq"] },
    refinery: { health: 900, costs: { food: 2, concrete: 6, steel: 7, "dirty-energy": 4 }, buildTimeMs: 12000, prerequisites: ["power"] },
    barracks: { health: 500, costs: { food: 2, concrete: 3, steel: 3, "dirty-energy": 1 }, buildTimeMs: 8000, prerequisites: ["power"] },
    factory: { health: 1000, costs: { food: 2, concrete: 6, steel: 8, "dirty-energy": 5 }, buildTimeMs: 14000, prerequisites: ["refinery"] }
});

const DEFAULT_UNITS = Object.freeze({
    rifle: { class: "infantry", health: 80, speed: 48, damage: 14, range: 115, cooldownMs: 650, costs: { food: 2, steel: 1 }, buildTimeMs: 4500, prerequisites: ["barracks"] },
    scout: { class: "vehicle", health: 150, speed: 78, damage: 24, range: 135, cooldownMs: 750, costs: { food: 1, steel: 3, "dirty-energy": 3 }, buildTimeMs: 6000, prerequisites: ["factory"] }
});

const DEFAULT_TECH_TIERS = Object.freeze({
    2: ["refinery", "factory"],
    3: ["radar"],
    4: ["tech", "repair"]
});

function resolveBuildingDef(buildingDefs, id) {
    const custom = buildingDefs instanceof Map ? buildingDefs.get(id) : buildingDefs?.[id];
    const fallback = DEFAULT_BUILDINGS[id] || DEFAULT_BUILDINGS.power;
    return {
        health: Number(custom?.health) || fallback.health,
        costs: custom?.costs || fallback.costs,
        buildTimeMs: Number(custom?.buildTimeMs) || fallback.buildTimeMs,
        prerequisites: Array.isArray(custom?.prerequisites) ? custom.prerequisites : fallback.prerequisites
    };
}

function resolveUnitDef(unitDefs, id) {
    const custom = unitDefs instanceof Map ? unitDefs.get(id) : unitDefs?.[id];
    const fallback = DEFAULT_UNITS[id] || DEFAULT_UNITS.rifle;
    const rawSpeed = Number(custom?.speed);
    const speed = Number.isFinite(rawSpeed) && rawSpeed > 0 ? Math.max(36, rawSpeed * 2.2) : fallback.speed;
    return {
        class: custom?.class || fallback.class,
        health: Number(custom?.health) || fallback.health,
        speed,
        damage: fallback.damage,
        range: fallback.range,
        cooldownMs: fallback.cooldownMs,
        costs: custom?.costs || fallback.costs,
        buildTimeMs: Number(custom?.buildTimeMs) || fallback.buildTimeMs,
        prerequisites: Array.isArray(custom?.prerequisites) ? custom.prerequisites : fallback.prerequisites
    };
}

function distance(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
}

/** Build a deterministic AI tree combining defend, build order, steady army, and squad attack. */
function createHeadlessAITree(executor, attackThreshold) {
    return new ContextSelector("HeadlessSkirmishAI", [
        new ContextSequence("DefendBase", [
            new ConditionNode((ctx) => {
                const threat = ctx.blackboard.get("baseThreat");
                const defenders = ctx.blackboard.get("idleCombatIds", []);
                return Boolean(threat && defenders.length > 0);
            }, "HasBaseThreat"),
            new CommandActionNode((ctx) => {
                const threat = ctx.blackboard.get("baseThreat");
                const defenders = ctx.blackboard.get("idleCombatIds", []);
                return {
                    type: COMMAND_TYPES.ATTACK,
                    payload: { entityIds: defenders, targetId: threat.targetId }
                };
            }, "IssueDefend")
        ]),
        createBuildOrderNode(executor),
        new ContextSequence("TrainArmy", [
            new ConditionNode((ctx) => Boolean(ctx.blackboard.get("nextArmyUnit")), "CanTrainArmy"),
            new CommandActionNode((ctx) => {
                const itemId = ctx.blackboard.get("nextArmyUnit");
                ctx.blackboard.set("nextArmyUnit", null);
                return {
                    type: COMMAND_TYPES.BUILD,
                    payload: { itemId, category: "unit" }
                };
            }, "IssueArmyBuild")
        ]),
        new ContextSequence("LaunchAttack", [
            new ConditionNode((ctx) => {
                const squad = ctx.blackboard.get("attackSquadIds", []);
                const target = ctx.blackboard.get("enemyTarget");
                return Boolean(target && squad.length >= ctx.blackboard.get("attackThreshold", attackThreshold));
            }, "SquadReady"),
            new CommandActionNode((ctx) => {
                const squad = ctx.blackboard.get("attackSquadIds", []);
                const target = ctx.blackboard.get("enemyTarget");
                return {
                    type: COMMAND_TYPES.ATTACK,
                    payload: { entityIds: squad, targetId: target.targetId }
                };
            }, "IssueAttack")
        ])
    ]);
}

function createEmptyStats(openingId) {
    return {
        openingId,
        buildingsBuilt: 0,
        buildingsLost: 0,
        unitsBuilt: 0,
        unitsLost: 0,
        damageDealt: 0,
        commandsIssued: 0,
        resourcesGathered: 0,
        tier2ReachedAtMs: null
    };
}

/**
 * Run a single deterministic headless AI vs AI skirmish match at max speed.
 */
export function runHeadlessMatch({
    seed = 1,
    factions = ["factionA", "factionB"],
    maxGameMinutes = 20,
    mapSize = 900,
    attackThreshold = 3,
    openingIds = null,
    buildOrders = null,
    buildingDefs = null,
    unitDefs = null,
    rules = null,
    difficulties = null,
    enableMicro = true
} = {}) {
    const rng = createSeededRng(seed);
    const maxMs = Math.max(1, Number(maxGameMinutes) || 20) * 60 * 1000;
    const startingResources = rules?.startingResources || DEFAULT_STARTING_RESOURCES;
    const techTiers = rules?.techTiers || DEFAULT_TECH_TIERS;

    const world = new World();
    const match = createMatchState({
        startingCredits: rules?.startingCredits ?? 5000,
        startingResources,
        factions
    });
    const commandSystem = new CommandSystem({ defaultPlayerId: factions[0] });

    const states = new Map();
    const entityById = new Map();
    const orders = new Map(); // entityId -> { targetId, moveTarget, cooldownMs, damage, range, speed, fireCooldownMs }

    const spawnBuilding = (faction, buildingType, x, y) => {
        const def = resolveBuildingDef(buildingDefs, buildingType);
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(x, y));
        entity.addComponent(new HealthComponent(def.health));
        entity.addComponent(new BuildingComponent(buildingType, faction));
        entityById.set(entity.id, entity);
        return entity;
    };

    const spawnUnit = (faction, unitType, x, y) => {
        const def = resolveUnitDef(unitDefs, unitType);
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(x, y));
        entity.addComponent(new HealthComponent(def.health));
        entity.addComponent(new UnitComponent(unitType, faction));
        entityById.set(entity.id, entity);
        orders.set(entity.id, {
            targetId: null,
            moveTarget: null,
            damage: def.damage,
            range: def.range,
            speed: def.speed,
            fireCooldownMs: def.cooldownMs,
            cooldownMs: 0
        });
        return entity;
    };

    const center = mapSize / 2;
    const radius = mapSize * 0.36;

    factions.forEach((faction, idx) => {
        const angle = (idx / factions.length) * Math.PI * 2 - Math.PI * 0.75;
        const jitterX = rng.nextFloat(-28, 28);
        const jitterY = rng.nextFloat(-28, 28);
        const baseX = Math.max(80, Math.min(mapSize - 80, center + Math.cos(angle) * radius + jitterX));
        const baseY = Math.max(80, Math.min(mapSize - 80, center + Math.sin(angle) * radius + jitterY));

        const openingOpts = { seed: Math.trunc(seed) + idx * 31 };
        if (buildOrders) openingOpts.buildOrders = buildOrders;
        if (openingIds?.[faction]) openingOpts.openingId = openingIds[faction];
        const opening = selectBuildOrder(faction, openingOpts);

        const executor = new BuildOrderExecutor({
            faction,
            opening,
            buildingDefs,
            unitDefs,
            techTiers
        });

        // Apply AI difficulty profile when provided (AI07 / Q25)
        const difficulty = difficulties ? getDifficultyProfile(difficulties[faction]) : null;
        if (difficulty) applyDifficultyStartingBonus(match, faction, difficulty.id);

        // Deterministic slight tempo variation per faction/seed keeps matches lively and decisive.
        const baseIncomeMult = rng.nextFloat(0.92, 1.18);
        const incomeMultiplier = difficulty
            ? baseIncomeMult * difficulty.incomeMultiplier
            : baseIncomeMult;
        const effectiveAttackThreshold = difficulty ? difficulty.attackThreshold : attackThreshold;
        const decisionIntervalMs = difficulty ? difficulty.decisionIntervalMs : 300;
        const productionSpeedMultiplier = difficulty ? difficulty.productionSpeedMultiplier : 1.0;

        const ai = new AIOpponent({
            playerId: faction,
            faction,
            root: createHeadlessAITree(executor, effectiveAttackThreshold),
            decisionIntervalMs,
            seed: Math.trunc(seed) + idx * 97
        });
        ai.blackboard.set("attackThreshold", effectiveAttackThreshold);

        const hqId = buildingDefs ? headquartersIdForFaction(buildingDefs, faction) : "hq";
        spawnBuilding(faction, hqId, baseX, baseY);

        const queues = {
            hq: new ProductionQueue({ faction, producerType: hqId }),
            barracks: new ProductionQueue({ faction, producerType: buildingDefs ? (resolveForFaction("barracks", "buildings", faction, buildingDefs) || "barracks") : "barracks" }),
            factory: new ProductionQueue({ faction, producerType: buildingDefs ? (resolveForFaction("factory", "buildings", faction, buildingDefs) || "factory") : "factory" })
        };
        if (hqId !== "hq") queues[hqId] = queues.hq;
        if (queues.barracks.producerType !== "barracks") queues[queues.barracks.producerType] = queues.barracks;
        if (queues.factory.producerType !== "factory") queues[queues.factory.producerType] = queues.factory;

        states.set(faction, {
            faction,
            hqId,
            baseX,
            baseY,
            opening,
            executor,
            ai,
            micro: enableMicro
                ? createMicroControllerForDifficulty(difficulty?.id || "normal", { enableKiting: false })
                : null,
            difficulty,
            productionSpeedMultiplier,
            incomeMultiplier,
            queues,
            queuedCounts: {},
            stats: createEmptyStats(opening?.id || "default")
        });
    });

    const getQueue = (st, faction, producerId) => {
        if (!st.queues[producerId]) {
            st.queues[producerId] = new ProductionQueue({ faction, producerType: producerId });
        }
        return st.queues[producerId];
    };

    const producerIdsOf = (list, faction, producerType) => {
        if (!producerType) return [];
        const targetRole = buildingDefs ? roleOf(producerType, buildingDefs, faction, "buildings") : producerType;
        return list
            .filter((e) => {
                if (!e || !e.active || e.destroyed) return false;
                const b = e.getComponent(BuildingComponent);
                if (!b || b.faction !== faction || b.constructing) return false;
                if (b.buildingType === producerType) return true;
                if (!buildingDefs) return false;
                return roleOf(b.buildingType, buildingDefs, faction, "buildings") === targetRole;
            })
            .map((e) => e.id)
            .sort((a, b) => a - b);
    };

    const getActiveEntitiesByFaction = () => {
        const buildings = new Map(factions.map((f) => [f, []]));
        const units = new Map(factions.map((f) => [f, []]));
        for (const entity of world.entities.values()) {
            if (!entity.active || entity.destroyed) continue;
            const health = entity.getComponent(HealthComponent);
            if (!health || health.isDead) continue;
            const b = entity.getComponent(BuildingComponent);
            if (b && buildings.has(b.faction)) {
                buildings.get(b.faction).push(entity);
                continue;
            }
            const u = entity.getComponent(UnitComponent);
            if (u && units.has(u.faction)) {
                units.get(u.faction).push(entity);
            }
        }
        return { buildings, units };
    };

    const pickNearestEntity = (fromX, fromY, candidates) => {
        let best = null;
        let bestDist = Infinity;
        for (const c of candidates) {
            const t = c.getComponent(TransformComponent);
            const d = distance(fromX, fromY, t.x, t.y);
            if (d < bestDist || (d === bestDist && (!best || c.id < best.id))) {
                bestDist = d;
                best = c;
            }
        }
        return { entity: best, dist: bestDist };
    };

    let elapsedMs = 0;
    let tick = 0;
    let incomeAccumMs = 0;
    let outcome = "timeout";
    let reason = "max-game-time";
    let winner = null;

    while (elapsedMs < maxMs) {
        elapsedMs += SIM_TICK_MS;
        incomeAccumMs += SIM_TICK_MS;
        tick++;

        const { buildings, units } = getActiveEntitiesByFaction();

        // Check victory condition (destroy all enemy buildings)
        const survivingFactions = factions.filter((f) => (buildings.get(f)?.length || 0) > 0);
        if (survivingFactions.length === 1) {
            winner = survivingFactions[0];
            outcome = "victory";
            reason = "buildings-destroyed";
            break;
        }
        if (survivingFactions.length === 0) {
            outcome = "draw";
            reason = "mutual-destruction";
            break;
        }

        // Economy drip once per simulated second (base harvester + refinery bonus)
        if (incomeAccumMs >= 1000) {
            incomeAccumMs -= 1000;
            for (const f of survivingFactions) {
                const st = states.get(f);
                const refCount = buildings.get(f).filter((e) => {
                    const bt = e.getComponent(BuildingComponent).buildingType;
                    return buildingDefs
                        ? (hasBuildingCapability(bt, "dropoff", buildingDefs) && !hasBuildingCapability(bt, "headquarters", buildingDefs))
                        : bt === "refinery";
                }).length;
                const m = st.incomeMultiplier;
                const cheatBonus = st.difficulty?.cheats ? (st.difficulty.bonusResourcesPerSecond || 0) : 0;
                const foodGain = (1.2 + refCount * 1.4) * m + cheatBonus;
                const concreteGain = (1.2 + refCount * 1.4) * m + cheatBonus;
                const steelGain = (1.4 + refCount * 2.1) * m + cheatBonus;
                const energyGain = (0.7 + refCount * 1.2) * m + cheatBonus * 0.5;
                addFactionResource(match, f, "food", foodGain);
                addFactionResource(match, f, "concrete", concreteGain);
                addFactionResource(match, f, "steel", steelGain);
                addFactionResource(match, f, "dirty-energy", energyGain);
                st.stats.resourcesGathered += foodGain + concreteGain + steelGain + energyGain;
            }
        }

        // Update AI blackboards & run deterministic decision trees
        for (const f of survivingFactions) {
            const st = states.get(f);
            const myBuildings = buildings.get(f);
            const myUnits = units.get(f);
            const completedBuildings = new Set();
            const ownedCounts = {};
            for (const e of myBuildings) {
                const bt = e.getComponent(BuildingComponent).buildingType;
                completedBuildings.add(bt);
                if (buildingDefs) completedBuildings.add(roleOf(bt, buildingDefs, f, "buildings"));
                ownedCounts[bt] = (ownedCounts[bt] || 0) + 1;
            }
            for (const e of myUnits) {
                const ut = e.getComponent(UnitComponent).unitType;
                ownedCounts[ut] = (ownedCounts[ut] || 0) + 1;
            }

            const enemyBuildings = [];
            const enemyUnits = [];
            for (const other of factions) {
                if (other === f) continue;
                enemyBuildings.push(...(buildings.get(other) || []));
                enemyUnits.push(...(units.get(other) || []));
            }

            // Detect base threat within 220px of own HQ/base
            const { entity: threatEntity, dist: threatDist } = pickNearestEntity(st.baseX, st.baseY, enemyUnits);
            st.ai.blackboard.set("baseThreat", threatEntity && threatDist <= 220 ? { targetId: threatEntity.id } : null);

            const idleCombatIds = myUnits
                .filter((u) => {
                    const ord = orders.get(u.id);
                    return !ord?.targetId;
                })
                .map((u) => u.id);
            st.ai.blackboard.set("idleCombatIds", idleCombatIds);
            st.ai.blackboard.set("attackSquadIds", idleCombatIds);

            const { entity: targetBuilding } = pickNearestEntity(st.baseX, st.baseY, enemyBuildings);
            st.ai.blackboard.set("enemyTarget", targetBuilding ? { targetId: targetBuilding.id } : null);

            const hasRoom = (producer) => {
                const q = getQueue(st, f, producer);
                return Boolean(q && q.freeProducer(producerIdsOf(myBuildings, f, producer)) !== null);
            };
            st.ai.blackboard.set("ownedCounts", ownedCounts);
            st.ai.blackboard.set("queuedCounts", { ...st.queuedCounts });
            st.ai.blackboard.set("completedBuildings", completedBuildings);
            st.ai.blackboard.set("canEnqueue", hasRoom);

            // Continuous post-opening army training
            const scoutId = unitDefs ? resolveForFaction("scout", "units", f, unitDefs) : "scout";
            const rifleId = unitDefs ? resolveForFaction("rifle", "units", f, unitDefs) : "rifle";
            const factoryProd = buildingDefs ? (resolveForFaction("factory", "buildings", f, buildingDefs) || "factory") : "factory";
            const barracksProd = buildingDefs ? (resolveForFaction("barracks", "buildings", f, buildingDefs) || "barracks") : "barracks";
            let nextArmyUnit = null;
            if (scoutId && hasRoom(factoryProd)) {
                nextArmyUnit = scoutId;
            } else if (rifleId && hasRoom(barracksProd)) {
                nextArmyUnit = rifleId;
            }
            st.ai.blackboard.set("nextArmyUnit", nextArmyUnit);

            const res = st.ai.update(SIM_TICK_MS, { world, match, commandSystem, tick });
            if (res?.commands?.length) {
                st.stats.commandsIssued += res.commands.length;
            }

            if (st.micro && myUnits.length > 0 && (enemyUnits.length > 0 || enemyBuildings.length > 0)) {
                const toSnap = (e, isBuilding) => {
                    const tr = e.getComponent(TransformComponent);
                    const hp = e.getComponent(HealthComponent);
                    const ord = !isBuilding ? orders.get(e.id) : null;
                    return {
                        id: e.id,
                        itemId: isBuilding
                            ? e.getComponent(BuildingComponent).buildingType
                            : e.getComponent(UnitComponent).unitType,
                        isBuilding,
                        x: tr.x,
                        y: tr.y,
                        health: hp.currentHealth,
                        maxHealth: hp.maxHealth,
                        speed: ord?.speed || 0,
                        range: ord?.range || 0,
                        minRange: 0,
                        damage: ord?.damage || 0,
                        canAttack: !isBuilding,
                        weaponReady: (ord?.cooldownMs || 0) <= 0,
                        cooldownRemainingMs: ord?.cooldownMs || 0,
                        currentTargetId: ord?.targetId ?? null,
                        currentCommand: ord?.moveTarget ? "move" : (ord?.targetId ? "attack" : null)
                    };
                };
                const microRes = st.micro.update({
                    simTimeMs: elapsedMs,
                    friendlyUnits: myUnits.map((e) => toSnap(e, false)),
                    enemyUnits: enemyUnits.map((e) => toSnap(e, false)),
                    enemyTargets: [
                        ...enemyUnits.map((e) => toSnap(e, false)),
                        ...enemyBuildings.map((e) => toSnap(e, true))
                    ],
                    retreatPoint: { x: st.baseX, y: st.baseY },
                    mapBounds: { minX: 16, minY: 16, maxX: mapSize - 16, maxY: mapSize - 16 }
                });
                for (const cmd of microRes.commands) {
                    commandSystem.enqueue(cmd.type, cmd.payload, { tick, playerId: f });
                    st.stats.commandsIssued++;
                }
            }
        }

        // Execute drained player-identical commands
        const due = commandSystem.queue.drainForTick(tick);
        for (const cmd of due) {
            const st = states.get(cmd.playerId);
            if (!st) continue;
            if (cmd.type === COMMAND_TYPES.BUILD) {
                const { itemId, category } = cmd.payload;
                const isBuilding = category === "building";
                const def = isBuilding ? resolveBuildingDef(buildingDefs, itemId) : resolveUnitDef(unitDefs, itemId);
                const producer = isBuilding
                    ? st.hqId
                    : getProducerForUnit(itemId, unitDefs || DEFAULT_UNITS, buildingDefs, cmd.playerId);
                const queue = getQueue(st, cmd.playerId, producer);
                const payer = queue?.freeProducer(producerIdsOf(buildings.get(cmd.playerId) || [], cmd.playerId, producer)) ?? null;
                if (payer !== null) {
                    const enq = queue.enqueue({
                        payer,
                        itemId,
                        category,
                        costs: def.costs,
                        buildTimeMs: def.buildTimeMs
                    });
                    if (enq.ok) {
                        st.queuedCounts[itemId] = (st.queuedCounts[itemId] || 0) + 1;
                    }
                }
            } else if (cmd.type === COMMAND_TYPES.ATTACK) {
                for (const entityId of cmd.payload.entityIds || []) {
                    const ord = orders.get(entityId);
                    if (ord && cmd.payload.targetId) {
                        ord.targetId = cmd.payload.targetId;
                        ord.moveTarget = null;
                    }
                }
            } else if (cmd.type === COMMAND_TYPES.MOVE) {
                for (const entityId of cmd.payload.entityIds || []) {
                    const ord = orders.get(entityId);
                    if (ord && Number.isFinite(cmd.payload.x) && Number.isFinite(cmd.payload.y)) {
                        ord.moveTarget = { x: cmd.payload.x, y: cmd.payload.y };
                        ord.targetId = null;
                    }
                }
            }
        }

        // Advance production queues and spawn completed buildings/units (dedupe aliases)
        for (const f of survivingFactions) {
            const st = states.get(f);
            const myBuildings = buildings.get(f);
            const completedTypes = new Set();
            for (const e of myBuildings) {
                const bt = e.getComponent(BuildingComponent).buildingType;
                completedTypes.add(bt);
                if (buildingDefs) completedTypes.add(roleOf(bt, buildingDefs, f, "buildings"));
            }

            const seenQueues = new Set();
            for (const [producer, queue] of Object.entries(st.queues)) {
                if (seenQueues.has(queue)) continue;
                seenQueues.add(queue);
                const producerType = queue.producerType || producer;
                const ids = producerIdsOf(myBuildings, f, producerType);
                if (ids.length === 0) continue;
                const update = queue.update(SIM_TICK_MS * (st.productionSpeedMultiplier || 1), match, ids);
                for (const done of update.completed) {
                    st.queuedCounts[done.itemId] = Math.max(0, (st.queuedCounts[done.itemId] || 1) - 1);
                    const ox = rng.nextFloat(-65, 65);
                    const oy = rng.nextFloat(-65, 65);
                    const sx = Math.max(30, Math.min(mapSize - 30, st.baseX + ox));
                    const sy = Math.max(30, Math.min(mapSize - 30, st.baseY + oy));
                    if (done.category === "building") {
                        spawnBuilding(f, done.itemId, sx, sy);
                        completedTypes.add(done.itemId);
                        if (buildingDefs) completedTypes.add(roleOf(done.itemId, buildingDefs, f, "buildings"));
                        st.stats.buildingsBuilt++;
                        if (st.stats.tier2ReachedAtMs === null && st.executor.hasReachedTier2(completedTypes)) {
                            st.stats.tier2ReachedAtMs = Math.round(elapsedMs);
                        }
                    } else {
                        spawnUnit(f, done.itemId, sx, sy);
                        st.stats.unitsBuilt++;
                    }
                }
            }
        }

        // Advance unit movement and simulation-clock combat
        const deadEntities = [];
        for (const entity of world.entities.values()) {
            if (!entity.active || entity.destroyed) continue;
            const unit = entity.getComponent(UnitComponent);
            const health = entity.getComponent(HealthComponent);
            if (!unit || !health || health.isDead) continue;

            const ord = orders.get(entity.id);
            if (!ord) continue;
            ord.cooldownMs = Math.max(0, ord.cooldownMs - SIM_TICK_MS);

            const transform = entity.getComponent(TransformComponent);
            if (ord.moveTarget) {
                const md = distance(transform.x, transform.y, ord.moveTarget.x, ord.moveTarget.y);
                if (md <= 12) {
                    ord.moveTarget = null;
                } else {
                    const step = Math.min(md, ord.speed * SIM_DT_SEC);
                    transform.x += ((ord.moveTarget.x - transform.x) / md) * step;
                    transform.y += ((ord.moveTarget.y - transform.y) / md) * step;
                    continue;
                }
            }

            let target = ord.targetId ? (entityById.get(ord.targetId) || null) : null;
            if (!target || !target.active || target.destroyed || target.getComponent(HealthComponent)?.isDead) {
                ord.targetId = null;
                target = null;
            }

            // Opportunistic target acquisition against nearest live enemy
            if (!target) {
                const enemies = [];
                for (const other of factions) {
                    if (other === unit.faction) continue;
                    enemies.push(...(units.get(other) || []), ...(buildings.get(other) || []));
                }
                const nearest = pickNearestEntity(transform.x, transform.y, enemies);
                if (nearest.entity && nearest.dist <= ord.range * 1.6) {
                    target = nearest.entity;
                    ord.targetId = target.id;
                }
            }
            if (!target) continue;

            const targetTransform = target.getComponent(TransformComponent);
            const dist = distance(transform.x, transform.y, targetTransform.x, targetTransform.y);
            if (dist > ord.range) {
                const step = Math.min(dist - ord.range * 0.85, ord.speed * SIM_DT_SEC);
                if (step > 0 && dist > 0) {
                    transform.x += ((targetTransform.x - transform.x) / dist) * step;
                    transform.y += ((targetTransform.y - transform.y) / dist) * step;
                }
            } else if (ord.cooldownMs <= 0) {
                ord.cooldownMs = ord.fireCooldownMs;
                const tHealth = target.getComponent(HealthComponent);
                if (tHealth && !tHealth.isDead) {
                    const dmg = tHealth.takeDamage(ord.damage);
                    states.get(unit.faction).stats.damageDealt += dmg;
                    if (tHealth.isDead) {
                        deadEntities.push(target);
                        ord.targetId = null;
                    }
                }
            }
        }

        // Destroy dead entities and record losses
        for (const dead of deadEntities) {
            if (!dead.active || dead.destroyed) continue;
            const b = dead.getComponent(BuildingComponent);
            const u = dead.getComponent(UnitComponent);
            if (b && states.has(b.faction)) {
                states.get(b.faction).stats.buildingsLost++;
            } else if (u && states.has(u.faction)) {
                states.get(u.faction).stats.unitsLost++;
                orders.delete(dead.id);
            }
            entityById.delete(dead.id);
            world.removeEntity(dead);
        }
        world.cleanupEntities();
    }

    const stats = {};
    for (const f of factions) {
        const s = states.get(f).stats;
        stats[f] = {
            ...s,
            damageDealt: Math.round(s.damageDealt),
            resourcesGathered: Math.round(s.resourcesGathered)
        };
    }

    const durationMs = Math.round(elapsedMs);
    return {
        seed,
        winner,
        outcome,
        reason,
        durationMs,
        durationSeconds: Number((durationMs / 1000).toFixed(1)),
        ticks: tick,
        factions: [...factions],
        stats
    };
}

/** Run a batch of headless matches across multiple seeds and summarize outcomes. */
export function runHeadlessBatch(seeds, options = {}) {
    const matches = seeds.map((seed) => runHeadlessMatch({ ...options, seed }));
    const winsByFaction = {};
    let completedCount = 0;
    let totalDurationMs = 0;
    let maxDurationMs = 0;

    for (const m of matches) {
        if (m.outcome === "victory" && m.winner) {
            completedCount++;
            winsByFaction[m.winner] = (winsByFaction[m.winner] || 0) + 1;
        }
        totalDurationMs += m.durationMs;
        if (m.durationMs > maxDurationMs) maxDurationMs = m.durationMs;
    }

    return {
        matches,
        completedCount,
        allFinishedInTime: matches.every((m) => m.outcome === "victory"),
        winsByFaction,
        averageDurationMs: matches.length ? Math.round(totalDurationMs / matches.length) : 0,
        maxDurationMs
    };
}
