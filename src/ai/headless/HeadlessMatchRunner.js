/**
 * Deterministic headless AI vs AI match harness (AI08, AI18).
 *
 * Runs full skirmish matches at maximum CPU speed through the REAL `GameScene`
 * headless simulation path (ECS World, CommandSystem, BaseBuildingSystem,
 * MatchEconomy, PowerSystem, SupplySystem, CombatSystem, ProjectileSystem,
 * PathfindingSystem, and SkirmishMatchAI) so headless tests experience the
 * exact same rules as live players.
 *
 * Uses pure simulation time (`SIM_DT_SEC = 1 / DEFAULT_SIM_TICK_HZ`) — zero
 * DOM, PIXI, Date.now(), performance.now(), or Math.random().
 */

import defaultUnitsRaw from "../../../public/assets/data/units.json";
import defaultBuildingsRaw from "../../../public/assets/data/buildings.json";
import defaultWeaponsRaw from "../../../public/assets/data/weapons.json";
import defaultWarheadsRaw from "../../../public/assets/data/warheads.json";
import defaultArmourRaw from "../../../public/assets/data/armour.json";
import defaultFactionsRaw from "../../../public/assets/data/factions.json";
import defaultRulesRaw from "../../../public/assets/data/rules.json";
import defaultEmotionsRaw from "../../../public/assets/data/emotions.json";
import defaultBuildOrdersRaw from "../../../public/assets/data/buildOrders.json";

import { Camera } from "../../core/Camera.js";
import { DEFAULT_SIM_TICK_HZ } from "../../core/GameLoop.js";
import { createSeededRng } from "../../core/seededRandom.js";
import { resolveWeapons } from "../../data/dataValidation.js";
import { normalizeDefinitions, parseColor, roleOf } from "../../data/gameData.js";
import { resolveWarheads } from "../../ecs/combat/damage.js";
import { BuildingComponent, HealthComponent, UnitComponent } from "../../ecs/Component.js";
import { Entity } from "../../ecs/Entity.js";
import { isMcvEntity } from "../../ecs/deploy/McvDeploySystem.js";
import { createStripMineSite } from "../../map/stripMines.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { GameScene } from "../../scenes/GameScene.js";
import { hasReachedTechTier } from "../buildOrders/buildOrders.js";

const SIM_TICK_MS = 1000 / DEFAULT_SIM_TICK_HZ;
const SIM_DT_SEC = 1 / DEFAULT_SIM_TICK_HZ;
const LINE_POST_TYPES = new Set(["pylon", "rail", "pipe", "sea-cable", "sea-pipe"]);

function toDefMap(raw) {
    if (!raw) return new Map();
    if (raw instanceof Map) {
        return new Map([...raw.entries()].map(([id, def]) => [id, { ...def, id: def.id || id }]));
    }
    return normalizeDefinitions(raw);
}

function buildHeadlessGameData({
    buildingDefs = null,
    unitDefs = null,
    weapons = null,
    warheads = null,
    armour = null,
    factions = null,
    rules = null,
    emotions = null,
    buildOrders = null
} = {}) {
    const weaponMap = resolveWarheads(toDefMap(weapons || defaultWeaponsRaw), toDefMap(warheads || defaultWarheadsRaw));

    const rawUnits = toDefMap(unitDefs || defaultUnitsRaw);
    const rawBuildings = toDefMap(buildingDefs || defaultBuildingsRaw);
    const unitsNeedWeapons = [...rawUnits.values()].some((d) => d.weapon && d.weaponInfo === undefined);
    const buildingsNeedWeapons = [...rawBuildings.values()].some((d) => d.weapon && d.weaponInfo === undefined);
    const units = unitsNeedWeapons ? resolveWeapons(rawUnits, weaponMap) : rawUnits;
    const buildings = buildingsNeedWeapons ? resolveWeapons(rawBuildings, weaponMap) : rawBuildings;
    const factionMap = toDefMap(factions || defaultFactionsRaw);
    const mergedRules = rules ? { ...defaultRulesRaw, ...rules } : { ...defaultRulesRaw };
    const tileSize = Number(mergedRules.tileSize) || DEFAULT_TILE_SIZE;

    return {
        units,
        buildings,
        weapons: weaponMap,
        armour: toDefMap(armour || defaultArmourRaw),
        factions: factionMap,
        rules: mergedRules,
        emotions: emotions || defaultEmotionsRaw,
        buildOrders: buildOrders || defaultBuildOrdersRaw,
        getTileSize: () => tileSize,
        getUnitInfo: (id) => units.get(id) || null,
        getBuildingInfo: (id) => buildings.get(id) || null,
        getResourceInfo: (id) => mergedRules.resources?.[id] || null,
        getAvailableUnits: () => [...units.values()],
        getAvailableBuildings: () => [...buildings.values()],
        getFactionColor: (id) => parseColor(factionMap.get(id)?.color),
        getPlaceholderTexture: null
    };
}

/** Build a compact symmetric open skirmish map with real starter strip mines for every faction. */
function buildSymmetricHeadlessMap(factions, seed, gridSize = 44) {
    const rng = createSeededRng(seed);
    const terrain = Array.from({ length: gridSize }, () => Array(gridSize).fill("grass-1"));
    const startingPositions = [];
    const stripMines = [];
    const resources = [];
    const center = Math.floor(gridSize / 2);

    if (factions.length === 2) {
        const j0 = rng.nextInt(-2, 2);
        startingPositions.push({ x: 10, y: center + j0 });
        startingPositions.push({ x: gridSize - 11, y: center - j0 });

        stripMines.push(
            createStripMineSite({
                id: "p0-steel", x: 2, y: 2, resourceType: "steel", compact: true,
                size: 12, rampDirection: "south", ownerPlayerId: factions[0], amount: 600
            }),
            createStripMineSite({
                id: "p0-concrete", x: 2, y: gridSize - 14, resourceType: "concrete", compact: true,
                size: 12, rampDirection: "north", ownerPlayerId: factions[0], amount: 600
            }),
            createStripMineSite({
                id: "p1-steel", x: gridSize - 14, y: 2, resourceType: "steel", compact: true,
                size: 12, rampDirection: "south", ownerPlayerId: factions[1], amount: 600
            }),
            createStripMineSite({
                id: "p1-concrete", x: gridSize - 14, y: gridSize - 14, resourceType: "concrete", compact: true,
                size: 12, rampDirection: "north", ownerPlayerId: factions[1], amount: 600
            })
        );
    } else {
        const radius = Math.floor(gridSize * 0.3);
        factions.forEach((faction, idx) => {
            const angle = (idx / factions.length) * Math.PI * 2 - Math.PI * 0.75;
            const sx = Math.max(8, Math.min(gridSize - 9, Math.round(center + Math.cos(angle) * radius)));
            const sy = Math.max(8, Math.min(gridSize - 9, Math.round(center + Math.sin(angle) * radius)));
            startingPositions.push({ x: sx, y: sy });
            const mx = Math.max(1, Math.min(gridSize - 13, sx - 6));
            const my = Math.max(1, Math.min(gridSize - 13, sy < center ? sy + 4 : sy - 16));
            stripMines.push(
                createStripMineSite({
                    id: `p${idx}-steel`, x: mx, y: my, resourceType: "steel", compact: true,
                    size: 12, rampDirection: sy < center ? "north" : "south", ownerPlayerId: faction, amount: 600
                })
            );
        });
    }

    return {
        terrain,
        resources,
        startingPositions,
        stripMines,
        dieselSeeps: [],
        marineOilSeeps: [],
        bolideCraters: [],
        wildHerds: [],
        blossomTrees: [],
        towns: [],
        metadata: { width: gridSize, height: gridSize, seed, climate: "temperate" }
    };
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
        tier2ReachedAtMs: null,
        attacksLaunched: 0
    };
}

/**
 * Run a single deterministic headless AI vs AI skirmish match through the real
 * `GameScene` systems (zero DOM/PIXI rendering).
 */
export function runHeadlessMatch({
    seed = 1,
    factions = ["factionA", "factionB"],
    maxGameMinutes = 20,
    gridSize = 44,
    attackThreshold = null,
    openingIds = null,
    buildOrders = null,
    buildingDefs = null,
    unitDefs = null,
    weapons = null,
    warheads = null,
    armour = null,
    rules = null,
    difficulties = null,
    mapData = null
} = {}) {
    const maxMs = Math.max(1, Number(maxGameMinutes) || 20) * 60 * 1000;
    const gameData = buildHeadlessGameData({
        buildingDefs,
        unitDefs,
        weapons,
        warheads,
        armour,
        rules,
        buildOrders
    });
    const matchMap = mapData || buildSymmetricHeadlessMap(factions, seed, gridSize);
    const players = factions.map((faction) => ({
        faction,
        isHuman: false,
        aiDifficulty: difficulties?.[faction] || "normal"
    }));

    const stageStub = { position: { set() {} }, scale: { set() {} } };
    const scene = new GameScene({}, {
        camera: new Camera(stageStub, 800, 600),
        gameData
    });

    const stats = {};
    const tracked = new Map(); // entityId -> { kind, faction, lastHp }
    const initialUnitIds = new Set();
    const lastResourceTotals = new Map();

    let elapsedMs = 0;
    let tick = 0;
    let outcome = "timeout";
    let reason = "max-game-time";
    let winner = null;

    try {
        // Reset global entity counter so repeated headless runs with the same seed match bit-for-bit.
        Entity.nextId = 1;
        scene.enter({
            headless: true,
            mapData: matchMap,
            seed,
            players,
            playerFaction: null,
            openingIds,
            attackThreshold
        });

        const ctrlByFaction = new Map(
            (scene.skirmishAI?.controllers || []).map((c) => [c.faction, c])
        );
        for (const f of factions) {
            stats[f] = createEmptyStats(ctrlByFaction.get(f)?.executor?.opening?.id || "default");
            const pool = scene.match?.resources?.[f] || {};
            lastResourceTotals.set(f, { ...pool });
        }

        // Snapshot starting units so unitsBuilt counts only produced units.
        for (const entity of scene.world.entities) {
            if (entity.getComponent(UnitComponent)) {
                initialUnitIds.add(entity.id);
                const u = entity.getComponent(UnitComponent);
                const hp = entity.getComponent(HealthComponent);
                tracked.set(entity.id, { kind: "unit", faction: u.faction, lastHp: hp?.currentHealth ?? 0, dead: false });
            }
        }

        const techTiers = gameData.rules?.techTiers;
        while (elapsedMs < maxMs) {
            scene.update(SIM_DT_SEC);
            elapsedMs += SIM_TICK_MS;
            tick += 1;

            const standingCounts = new Map(factions.map((f) => [f, 0]));
            const completedByFaction = new Map(factions.map((f) => [f, new Set()]));

            for (const entity of scene.world.entities) {
                const hp = entity.getComponent(HealthComponent);
                const b = entity.getComponent(BuildingComponent);
                const u = entity.getComponent(UnitComponent);
                const isDead = !entity.active || entity.destroyed || Boolean(hp?.isDead);

                if (b && stats[b.faction]) {
                    const prev = tracked.get(entity.id);
                    if (!prev && !LINE_POST_TYPES.has(b.buildingType)) {
                        tracked.set(entity.id, { kind: "building", faction: b.faction, lastHp: hp?.currentHealth ?? 0, dead: false });
                        stats[b.faction].buildingsBuilt += 1;
                    }
                    if (!isDead) {
                        if (!LINE_POST_TYPES.has(b.buildingType) && !b.selling) {
                            standingCounts.set(b.faction, standingCounts.get(b.faction) + 1);
                        }
                        if (!b.constructing) {
                            const set = completedByFaction.get(b.faction);
                            set.add(b.buildingType);
                            set.add(roleOf(b.buildingType, gameData.buildings, b.faction, "buildings"));
                        }
                    }
                } else if (u && stats[u.faction]) {
                    const prev = tracked.get(entity.id);
                    if (!prev) {
                        tracked.set(entity.id, { kind: "unit", faction: u.faction, lastHp: hp?.currentHealth ?? 0, dead: false });
                        if (!initialUnitIds.has(entity.id)) {
                            stats[u.faction].unitsBuilt += 1;
                        }
                    }
                    if (!isDead && isMcvEntity(entity)) {
                        standingCounts.set(u.faction, standingCounts.get(u.faction) + 1);
                    }
                }
            }

            // Track losses and damage deltas across live and recently destroyed entities.
            for (const [id, info] of tracked.entries()) {
                if (info.dead) continue;
                const entity = scene.world.getEntityById(id);
                const hp = entity?.getComponent(HealthComponent);
                const currHp = (!entity || !entity.active || entity.destroyed || hp?.isDead)
                    ? 0
                    : Math.max(0, hp?.currentHealth ?? info.lastHp);
                if (currHp < info.lastHp) {
                    const loss = info.lastHp - currHp;
                    for (const f of factions) {
                        if (f !== info.faction) stats[f].damageDealt += loss;
                    }
                    info.lastHp = currHp;
                }
                if (!entity || !entity.active || entity.destroyed || hp?.isDead) {
                    info.dead = true;
                    if (info.kind === "building") stats[info.faction].buildingsLost += 1;
                    else stats[info.faction].unitsLost += 1;
                }
            }

            // Record positive resource deltas (deliveries & trades) and Tier 2 milestones.
            for (const f of factions) {
                const prev = lastResourceTotals.get(f);
                const curr = scene.match?.resources?.[f] || {};
                for (const [res, val] of Object.entries(curr)) {
                    const delta = (Number(val) || 0) - (Number(prev[res]) || 0);
                    if (delta > 0) stats[f].resourcesGathered += delta;
                    prev[res] = Number(val) || 0;
                }
                if (stats[f].tier2ReachedAtMs === null && hasReachedTechTier(completedByFaction.get(f), 2, techTiers, gameData.buildings, f)) {
                    stats[f].tier2ReachedAtMs = Math.round(elapsedMs);
                }
            }

            // Check victory condition after initial MCV unpack grace period.
            if (elapsedMs >= 5000) {
                const surviving = factions.filter((f) => (standingCounts.get(f) || 0) > 0);
                if (surviving.length === 1) {
                    winner = surviving[0];
                    outcome = "victory";
                    reason = "buildings-destroyed";
                    break;
                }
                if (surviving.length === 0) {
                    outcome = "draw";
                    reason = "mutual-destruction";
                    break;
                }
            }
        }

        for (const f of factions) {
            const ctrl = ctrlByFaction.get(f);
            stats[f].commandsIssued = ctrl?.commandsIssued || 0;
            stats[f].attacksLaunched = ctrl?.attacksLaunched || 0;
            stats[f].damageDealt = Math.round(stats[f].damageDealt);
            stats[f].resourcesGathered = Math.round(stats[f].resourcesGathered);
        }
    } finally {
        scene.exit();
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
            completedCount += 1;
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
