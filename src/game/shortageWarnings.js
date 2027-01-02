/**
 * Unified shortage warning collector, coalescer, and throttler (EC52).
 *
 * One place collects every stop or slowdown caused by lacking a resource,
 * power, fuel, or ammunition; deduplicates per `(base, resource)`; warns on
 * stop and once ~2 minutes before depletion; holds non-defence warnings while
 * a base is under attack; enforces 8s spacing between different warnings, 30s
 * recovery hold before re-warning, and one 5-minute reminder then silence.
 *
 * Pure deterministic simulation module: zero DOM, PIXI, Math.random, or
 * wall-clock dependencies. Serializable state lives under `match.shortages`
 * so SaveLoad preserves active shortages identically across reloads, and local
 * audio/UI preferences never touch simulation state.
 */

import { hasBuildingCapability, roleOf } from "../data/capabilities.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    TransformComponent
} from "../ecs/Component.js";
import { AircraftComponent } from "../ecs/air/AirUnits.js";
import { REPAIR_STATES } from "../ecs/combat/RepairSystem.js";
import { sideOf } from "../ecs/combat/targeting.js";
import { MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import { buildingPowerStatus } from "../ecs/economy/PowerNetwork.js";
import { AnimalComponent, FarmComponent } from "../ecs/ResourceComponents.js";
import { FuelComponent, REFUEL_COMMAND } from "../ecs/supply/fuel.js";
import { isDefence } from "../ui/cardKinds.js";
import { BASE_REACH_TILES, baseAt, basesOf } from "./baseStocks.js";
import { FEED_REACH_TILES } from "./livestock.js";
import { getFactionResources } from "./matchState.js";
import { factionOfSide, sidesOfMatch } from "./players.js";
import { buildingWord, compassOf } from "./placeWords.js";
import { explainResourceSupplyToBase } from "./supplyReasons.js";

export const SHORTAGE_WARNING_IDS = Object.freeze([
    "low-food",
    "low-concrete",
    "low-steel",
    "low-diesel",
    "low-copper",
    "low-crystal",
    "low-plastics",
    "low-helium",
    "low-dirty-energy",
    "low-clean-energy",
    "low-power",
    "low-ammo",
    "vehicles-out-of-fuel",
    "production-stopped",
    "base-without-power",
    "building-out-of-reach",
    "farm-without-animals"
]);

export const DEFAULT_SHORTAGE_RULES = Object.freeze({
    scanIntervalMs: 1000,
    depletionHorizonSec: 120,
    depletionWindowSec: 30,
    minBurnPerMin: 1.5,
    recoveryMargin: Object.freeze({
        default: 12,
        food: 12,
        concrete: 15,
        steel: 15,
        diesel: 12,
        copper: 10,
        crystal: 8,
        plastics: 8,
        helium: 6,
        "dirty-energy": 6,
        "clean-energy": 3,
        power: 15,
        ammo: 1
    }),
    recoveryHoldSec: 30,
    reminderAfterSec: 300,
    minGapBetweenWarningsSec: 8,
    underAttackWindowSec: 12
});

const ENERGY_RESOURCES = new Set(["dirty-energy", "clean-energy"]);
const NO_SUPPLY_MEMORY_MS = 10000;
const FARM_GRACE_MS = 45000;
const MAX_SAMPLES = 36;

const SHORT_NAMES = Object.freeze({
    food: "food",
    concrete: "concrete",
    steel: "steel",
    diesel: "diesel",
    copper: "copper",
    crystal: "crystal",
    plastics: "plastics",
    helium: "helium",
    "dirty-energy": "dirty energy",
    "clean-energy": "clean energy",
    power: "power",
    ammo: "ammunition"
});

const HELP_TEXT = Object.freeze({
    "vehicles-out-of-fuel": "Send a supply truck or call an air drop.",
    diesel: "Build an oil rig or trade for diesel.",
    "clean-energy": "Build an advanced power plant or research clean power.",
    "dirty-energy": "Build a power plant, burn dirty coal, or burn diesel.",
    steel: "Unpack a mobile mine on steel or trade for steel.",
    concrete: "Unpack a mobile mine on concrete or trade for concrete.",
    copper: "Unpack a mobile mine on copper or trade for copper.",
    food: "Build or upgrade a farm, hunt wild herds, or trade for food.",
    crystal: "Build a harvester for Cherenkovite or trade for crystal.",
    plastics: "Build a petrochemical plant with diesel or trade for plastics.",
    helium: "Run an oil rig separator or trade for helium.",
    power: "Build a power plant.",
    "base-without-power": "Build a power plant.",
    ammo: "Return to a powered airfield or supply base to rearm."
});

/** Why buildings have no power, each with its own words and help (UI98). */
const POWER_REASONS = Object.freeze({
    "out-of-reach": Object.freeze({
        title: "Out of reach of the power", help: "There is power elsewhere. Build a power plant or a substation near it."
    }),
    "not-linked": Object.freeze({
        title: "Substation gets no power", help: "Lead a power line from a power plant to it."
    }),
    "network-full": Object.freeze({
        title: "Power network is full", help: "Another network has power to spare. Link the two with a power line, or build a power plant here."
    }),
    "needs-clean": Object.freeze({
        title: "Not enough clean power", help: "Build a plant that makes clean power."
    }),
    "too-little": Object.freeze({ title: "Low on power", help: "Your plants make too little. Build a power plant." })
});

/** The reason that holds for a dark building, when its side makes power at all. */
function darkReasonOf(entity, power, buildingDefs, { totalProduced, totalConsumed }) {
    if (!power?.networkOf) return "too-little";
    const { reason } = buildingPowerStatus(entity, power, buildingDefs);
    if (reason === "out-of-range") return "out-of-reach";
    if (reason === "no-supply") return "not-linked";
    if (reason === "clean-energy-required") return "needs-clean";
    return totalProduced >= totalConsumed ? "network-full" : "too-little";
}

function resolveRules(rawRules) {
    const src = rawRules?.shortageWarnings ?? rawRules ?? {};
    return {
        scanIntervalMs: Math.max(100, Number(src.scanIntervalMs ?? DEFAULT_SHORTAGE_RULES.scanIntervalMs)),
        depletionHorizonMs: Math.max(1, Number(src.depletionHorizonSec ?? DEFAULT_SHORTAGE_RULES.depletionHorizonSec)) * 1000,
        depletionWindowMs: Math.max(1, Number(src.depletionWindowSec ?? DEFAULT_SHORTAGE_RULES.depletionWindowSec)) * 1000,
        minBurnPerMin: Math.max(0, Number(src.minBurnPerMin ?? DEFAULT_SHORTAGE_RULES.minBurnPerMin)),
        recoveryMargin: { ...DEFAULT_SHORTAGE_RULES.recoveryMargin, ...(src.recoveryMargin || {}) },
        recoveryHoldMs: Math.max(0, Number(src.recoveryHoldSec ?? DEFAULT_SHORTAGE_RULES.recoveryHoldSec)) * 1000,
        reminderAfterMs: Math.max(0, Number(src.reminderAfterSec ?? DEFAULT_SHORTAGE_RULES.reminderAfterSec)) * 1000,
        minGapMs: Math.max(0, Number(src.minGapBetweenWarningsSec ?? DEFAULT_SHORTAGE_RULES.minGapBetweenWarningsSec)) * 1000,
        underAttackWindowMs: Math.max(0, Number(src.underAttackWindowSec ?? DEFAULT_SHORTAGE_RULES.underAttackWindowSec)) * 1000
    };
}

function resourceName(resource) {
    return SHORT_NAMES[resource] || resource;
}

export function iconIdForShortage(resource) {
    if (resource === "power") return "power";
    if (resource === "ammo") return "attack";
    return `res-${resource}`;
}

export function warningIdForResource(resource, { totalProduced = null, stockAboveMargin = false, primaryKind = null, powerReason = null } = {}) {
    if (resource === "power") {
        if (totalProduced === 0) return "base-without-power";
        return powerReason && powerReason !== "too-little" ? "building-out-of-reach" : "low-power";
    }
    if (primaryKind === "farm") return "farm-without-animals";
    if (resource === "ammo") return "low-ammo";
    if (primaryKind === "vehicle" && stockAboveMargin) return "vehicles-out-of-fuel";
    const candidate = `low-${resource}`;
    return SHORTAGE_WARNING_IDS.includes(candidate) ? candidate : "production-stopped";
}

export function whatHelpsForShortage(resource, { warningId = null } = {}) {
    if (warningId && HELP_TEXT[warningId]) return HELP_TEXT[warningId];
    return HELP_TEXT[resource] || "Check your supply lines or trade for missing materials.";
}

export function formatShortageCount(counts, { isPowerFuel = false } = {}) {
    const parts = [];
    if (counts.vehicle > 0) {
        const noun = counts.vehicle === 1 ? "vehicle" : "vehicles";
        parts.push(isPowerFuel ? `${counts.vehicle} ${noun} out of power` : `${counts.vehicle} ${noun} stopped`);
    }
    if (counts.gun > 0) {
        parts.push(`${counts.gun} ${counts.gun === 1 ? "unit" : "units"} out of ammo`);
    }
    if (counts.power > 0) {
        parts.push(`${counts.power} ${counts.power === 1 ? "building" : "buildings"} without power`);
    }
    if (counts.production > 0) {
        parts.push(`${counts.production} ${counts.production === 1 ? "build" : "builds"} stopped`);
    }
    if (counts.construction > 0) {
        parts.push(`${counts.construction} ${counts.construction === 1 ? "building" : "buildings"} waiting`);
    }
    if (counts.research > 0) {
        parts.push("research waiting");
    }
    if (counts.repair > 0) {
        parts.push(`${counts.repair} ${counts.repair === 1 ? "repair" : "repairs"} waiting`);
    }
    if (counts.plant > 0) {
        parts.push(`${counts.plant} ${counts.plant === 1 ? "plant" : "plants"} stopped`);
    }
    if (counts.mine > 0) {
        parts.push(`${counts.mine} ${counts.mine === 1 ? "mine" : "mines"} spent`);
    }
    if (counts.farm > 0) {
        parts.push(`${counts.farm} ${counts.farm === 1 ? "farm" : "farms"} without animals`);
    }
    const words = parts.join(", ");
    return words ? `${words[0].toUpperCase()}${words.slice(1)}.` : "";
}

/**
 * Determine which resource fuels a side's ground vehicles.
 * Geneva runs on clean energy / power once upgraded or configured for power fuel.
 */
export function resolveVehicleFuelSpec({ side, match, supplySystem = null, rules = null, baseStock = null, globalStock = null }) {
    const realFaction = match ? factionOfSide(match, side) : side;
    const primary = supplySystem?.resourceFor?.(side) ?? rules?.supply?.fuel?.[realFaction] ?? "diesel";
    const hasCleanFallback = Boolean(supplySystem?.hasCleanFuelFallback?.(side));
    const stockFor = (res) => (ENERGY_RESOURCES.has(res) ? (globalStock?.[res] ?? 0) : (baseStock?.[res] ?? 0));

    if (primary !== "diesel") {
        return {
            resource: primary,
            isPowerFuel: true,
            satisfiedAtBase: stockFor(primary) >= 1
        };
    }
    if (hasCleanFallback) {
        return {
            resource: "clean-energy",
            isPowerFuel: true,
            satisfiedAtBase: stockFor("diesel") >= 1 || stockFor("clean-energy") >= 1
        };
    }
    return {
        resource: "diesel",
        isPowerFuel: false,
        satisfiedAtBase: stockFor("diesel") >= 1
    };
}

function ensureShortageState(match) {
    if (!match.shortages || typeof match.shortages !== "object") {
        match.shortages = { bySide: {} };
    }
    if (!match.shortages.bySide || typeof match.shortages.bySide !== "object") {
        match.shortages.bySide = {};
    }
    return match.shortages;
}

function ensureSideState(match, side) {
    const root = ensureShortageState(match);
    if (!root.bySide[side]) {
        root.bySide[side] = {
            seenResources: [],
            lastScanAtMs: -Infinity,
            lastSpokenAtMs: -Infinity,
            underAttackByBase: {},
            episodes: {},
            stockSamples: {},
            farmSinceMs: {},
            recentNoSupply: {},
            preWarnedUntil: {}
        };
    }
    const s = root.bySide[side];
    if (!Array.isArray(s.seenResources)) s.seenResources = [];
    if (!s.underAttackByBase) s.underAttackByBase = {};
    if (!s.episodes) s.episodes = {};
    if (!s.stockSamples) s.stockSamples = {};
    if (!s.preWarnedUntil) s.preWarnedUntil = {};
    if (!s.farmSinceMs) s.farmSinceMs = {};
    if (!s.recentNoSupply) s.recentNoSupply = {};
    if (!Number.isFinite(s.lastScanAtMs)) s.lastScanAtMs = -Infinity;
    if (!Number.isFinite(s.lastSpokenAtMs)) s.lastSpokenAtMs = -Infinity;
    return s;
}

function resolveBaseForPoint(match, side, x, y, tileSize, bases, baseIndexMap) {
    if (bases.length === 0) return { base: null, baseId: "field", baseLabel: "Base" };
    const reachPx = BASE_REACH_TILES * tileSize;
    const hit = Number.isFinite(x) && Number.isFinite(y)
        ? (baseAt(match, side, x, y, reachPx) ?? baseAt(match, side, x, y, Infinity))
        : bases[0];
    const resolved = hit ?? bases[0];
    const idx = baseIndexMap.get(resolved.id) ?? 1;
    return { base: resolved, baseId: String(resolved.id), baseLabel: `Base ${idx}` };
}

function emptyCounts() {
    return {
        vehicle: 0,
        gun: 0,
        power: 0,
        production: 0,
        construction: 0,
        research: 0,
        repair: 0,
        plant: 0,
        mine: 0,
        farm: 0
    };
}

function makeGroup(baseId, baseLabel, resource, isPowerFuel = false) {
    return {
        key: `${baseId}:${resource}`,
        baseId,
        baseLabel,
        resource,
        isPowerFuel,
        counts: emptyCounts(),
        stoppedCount: 0,
        entityIds: [],
        stopsDefence: false,
        x: null,
        y: null,
        totalProduced: null,
        totalConsumed: null,
        powerReasons: new Map(),
        named: null,
        herd: null
    };
}

function addStop(groups, { baseId, baseLabel, resource, kind, entity, x = null, y = null, stopsDefence = false, isPowerFuel = false }) {
    const key = `${baseId}:${resource}`;
    let group = groups.get(key);
    if (!group) {
        group = makeGroup(baseId, baseLabel, resource, isPowerFuel);
        groups.set(key, group);
    }
    if (isPowerFuel) group.isPowerFuel = true;
    // A dark building whose own queue also waits for power is one building, not two
    if (kind === "power" && entity && group.counts.power > 0 && group.entityIds.includes(entity.id)) return group;
    group.counts[kind] = (group.counts[kind] || 0) + 1;
    group.stoppedCount += 1;
    if (stopsDefence) group.stopsDefence = true;
    if (entity?.id !== undefined && entity?.id !== null && !group.entityIds.includes(entity.id)) {
        group.entityIds.push(entity.id);
    }
    const at = entity?.getComponent?.(TransformComponent);
    const px = Number.isFinite(x) ? x : at?.x;
    const py = Number.isFinite(y) ? y : at?.y;
    if (group.x === null && Number.isFinite(px) && Number.isFinite(py)) {
        group.x = px;
        group.y = py;
    }
    return group;
}

function stockAmountOf(resource, base, globalStock) {
    if (ENERGY_RESOURCES.has(resource)) return Math.max(0, Number(globalStock?.[resource]) || 0);
    if (base?.goods && Object.hasOwn(base.goods, resource)) {
        return Math.max(0, Number(base.goods[resource]) || 0);
    }
    return Math.max(0, Number(globalStock?.[resource]) || 0);
}

function entityIsDefence(entity, buildingDefs) {
    if (!entity) return false;
    if (entity.hasComponent?.(CombatComponent)) return true;
    const building = entity.getComponent?.(BuildingComponent);
    if (!building) return false;
    const def = buildingDefs?.get?.(building.buildingType);
    if (def && isDefence(def, buildingDefs)) return true;
    return /^(turret|aa-site|pillbox|flak-pit|mortar-nest|dug-in-gun|guard-tower|scaffold-guard-tower|alpine-guard-tower)/.test(building.buildingType || "");
}

function isEntityAlive(entity) {
    if (!entity?.active || entity.destroyed) return false;
    return !entity.getComponent?.(HealthComponent)?.isDead;
}

/**
 * Pure snapshot collector across every stop/slow source for `side`.
 */
export function collectShortageStops({
    side,
    world,
    match,
    baseSystem = null,
    powerSystem = null,
    repairSystem = null,
    supplySystem = null,
    buildingDefs = null,
    unitDefs = null,
    rules = null,
    tileSize = 48,
    nowMs = world?.simTimeMs ?? 0,
    recentNoSupply = null
}) {
    const groups = new Map();
    const bases = match ? basesOf(match, side) : [];
    const baseIndexMap = new Map();
    bases.forEach((b, i) => baseIndexMap.set(b.id, i + 1));
    const baseById = new Map(bases.map((b) => [String(b.id), b]));
    const globalStock = match ? (getFactionResources(match, side) || {}) : {};
    const entities = [...(world?.entities || [])].filter(isEntityAlive).sort((a, b) => a.id - b.id);
    const noSupplySet = new Set();
    if (recentNoSupply) {
        for (const [idStr, expiresAt] of Object.entries(recentNoSupply)) {
            if (nowMs < expiresAt) noSupplySet.add(Number(idStr));
        }
    }

    const sideState = match ? ensureSideState(match, side) : null;
    const wildAnimals = [];
    for (const entity of entities) {
        const animal = entity.getComponent?.(AnimalComponent);
        if (animal && animal.farmId === null) wildAnimals.push(entity);
    }

    // Track per-base power readings
    const powerInfo = powerSystem?.powerOf?.(side) ?? null;
    const totalProduced = powerInfo?.total?.totalProduced ?? null;
    const totalConsumed = powerInfo?.total?.totalConsumed ?? null;

    // 1. Entities: vehicles (fuel), guns/aircraft (ammo), buildings (power, petrochem, farm), spent mines
    for (const entity of entities) {
        const owner = sideOf(entity);
        if (owner !== side) continue;
        const at = entity.getComponent?.(TransformComponent);
        const { base, baseId, baseLabel } = resolveBaseForPoint(match, side, at?.x, at?.y, tileSize, bases, baseIndexMap);

        // (a) Ground vehicles lacking fuel / unable to refuel
        const fuel = entity.getComponent?.(FuelComponent);
        const mine = entity.getComponent?.(MobileMineComponent);
        if (fuel && !mine?.unpacked) {
            const spec = resolveVehicleFuelSpec({
                side, match, supplySystem, rules, baseStock: base?.goods ?? globalStock, globalStock
            });
            const cmd = entity.getComponent?.(CommandComponent)?.currentCommand;
            const wantsFuel = cmd === REFUEL_COMMAND || fuel.supplied || noSupplySet.has(entity.id);
            const stalled = Boolean(fuel.stranded || fuel.drifting)
                || (wantsFuel && !spec.satisfiedAtBase && fuel.amount < fuel.capacity * 0.99)
                || (noSupplySet.has(entity.id) && fuel.amount < fuel.capacity * 0.99);
            if (stalled) {
                addStop(groups, {
                    baseId,
                    baseLabel,
                    resource: spec.resource,
                    kind: "vehicle",
                    entity,
                    stopsDefence: Boolean(entity.hasComponent?.(CombatComponent)),
                    isPowerFuel: spec.isPowerFuel
                });
            }
        }

        // (d) Finite-ammo weapons or aircraft out of ammunition
        const combat = entity.getComponent?.(CombatComponent);
        const aircraft = entity.getComponent?.(AircraftComponent);
        const dryGun = Boolean(combat && combat.ammo === 0);
        const dryAir = Boolean(aircraft && aircraft.maxAmmo > 0 && aircraft.ammo <= 0 && aircraft.state !== "rearming");
        if (dryGun || dryAir) {
            addStop(groups, {
                baseId,
                baseLabel,
                resource: "ammo",
                kind: "gun",
                entity,
                stopsDefence: true
            });
        }

        // (e) Spent mobile mine
        if (mine?.unpacked && typeof mine.isSpent === "function" && mine.isSpent()) {
            addStop(groups, {
                baseId,
                baseLabel,
                resource: mine.resourceType || "steel",
                kind: "mine",
                entity,
                stopsDefence: false
            });
        }

        const building = entity.getComponent?.(BuildingComponent);
        if (!building || building.constructing || building.selling) continue;
        const bDef = buildingDefs?.get?.(building.buildingType) ?? null;

        // (c) Completed buildings without power
        if (building.powered === false) {
            const g = addStop(groups, {
                baseId,
                baseLabel,
                resource: "power",
                kind: "power",
                entity,
                stopsDefence: entityIsDefence(entity, buildingDefs)
            });
            g.totalProduced = totalProduced;
            g.totalConsumed = totalConsumed;
            const reason = darkReasonOf(entity, powerInfo, buildingDefs, { totalProduced, totalConsumed });
            g.powerReasons.set(reason, (g.powerReasons.get(reason) ?? 0) + 1);
            g.named ??= buildingWord(entity, buildingDefs);
        }

        // (e) Petrochemical plant without diesel
        if (building.powered !== false && roleOf(bDef ?? building.buildingType, buildingDefs, building.faction, "buildings") === "petrochem") {
            if (stockAmountOf("diesel", base, globalStock) < 1) {
                addStop(groups, {
                    baseId,
                    baseLabel,
                    resource: "diesel",
                    kind: "plant",
                    entity,
                    stopsDefence: false
                });
            }
        }

        // (e) Tier 1 farm with no livestock and no nearby wild herd after grace window
        const farm = entity.getComponent?.(FarmComponent);
        if (farm && building.powered !== false && farm.tier === 1 && sideState) {
            const key = String(entity.id);
            if (!Number.isFinite(sideState.farmSinceMs[key])) sideState.farmSinceMs[key] = nowMs;
            if (nowMs - sideState.farmSinceMs[key] >= FARM_GRACE_MS) {
                const farmAnimals = entities.some((e) => e.getComponent?.(AnimalComponent)?.farmId === entity.id);
                const reachPx = FEED_REACH_TILES * tileSize;
                const nearbyWild = at && wildAnimals.some((a) => {
                    const aa = a.getComponent(TransformComponent);
                    return aa && Math.hypot(aa.x - at.x, aa.y - at.y) <= reachPx;
                });
                if (!farmAnimals && !nearbyWild) {
                    const g = addStop(groups, {
                        baseId,
                        baseLabel,
                        resource: "food",
                        kind: "farm",
                        entity,
                        stopsDefence: false
                    });
                    g.herd ??= herdNear(at, wildAnimals, tileSize);
                }
            }
        }
    }

    // 2. Production, construction & tier research waiting for materials or power
    const yard = match?.construction?.[side];
    if (yard) {
        const inspectQueue = (queue, kind, producers = []) => {
            if (!queue?.items?.length) return;
            const producerIds = producers.map((p) => p.id);
            const lines = producerIds.length > 0
                ? [...queue.linesOf(producerIds).entries()]
                : [[queue.items[0]?.payer ?? null, [queue.items[0]]]];
            for (const [payerId, line] of lines) {
                const entry = line?.[0];
                if (!entry || !entry.paused) continue;
                const producer = payerId !== null ? world?.getEntityById?.(payerId) : null;
                const at = producer?.getComponent?.(TransformComponent);
                const px = at?.x ?? entry.payerX;
                const py = at?.y ?? entry.payerY;
                const { baseId, baseLabel } = resolveBaseForPoint(match, side, px, py, tileSize, bases, baseIndexMap);
                const isPowerPause = Boolean(entry.pausedMessage && /power/i.test(entry.pausedMessage));
                const resource = entry.missingResource || (isPowerPause ? "power" : null);
                if (!resource) continue;
                const itemDef = kind === "construction"
                    ? buildingDefs?.get?.(entry.itemId)
                    : unitDefs?.get?.(entry.itemId);
                const stopsDefence = kind === "construction"
                    ? Boolean(itemDef && isDefence(itemDef, buildingDefs))
                    : Boolean(itemDef && (itemDef.damage > 0 || itemDef.weapon));
                const g = addStop(groups, {
                    baseId,
                    baseLabel,
                    resource,
                    kind: isPowerPause ? "power" : kind,
                    entity: producer,
                    x: px,
                    y: py,
                    stopsDefence
                });
                if (isPowerPause) {
                    g.totalProduced = totalProduced;
                    g.totalConsumed = totalConsumed;
                }
            }
        };

        const yards = baseSystem?.yardsOf?.(side) ?? [];
        inspectQueue(yard.queue, "construction", yards);
        for (const [cap, q] of Object.entries(yard.unitQueues || {})) {
            const producers = baseSystem?.producersOf?.(side, cap) ?? [];
            inspectQueue(q, "production", producers);
        }
    }

    const research = match?.tierResearch?.[side];
    if (research?.paused && research.missingResource) {
        const hq = research.hqId ? world?.getEntityById?.(research.hqId) : null;
        const at = hq?.getComponent?.(TransformComponent);
        const { baseId, baseLabel } = resolveBaseForPoint(match, side, at?.x ?? research.hqX, at?.y ?? research.hqY, tileSize, bases, baseIndexMap);
        addStop(groups, {
            baseId,
            baseLabel,
            resource: research.missingResource,
            kind: "research",
            entity: hq,
            x: at?.x ?? research.hqX,
            y: at?.y ?? research.hqY,
            stopsDefence: false
        });
    }

    // 3. Repairs waiting for materials
    if (repairSystem?.states) {
        for (const [entity, state] of repairSystem.states.entries()) {
            if (state !== REPAIR_STATES.WAITING || !isEntityAlive(entity)) continue;
            if (sideOf(entity) !== side) continue;
            const missing = repairSystem.missingByEntity?.get?.(entity);
            if (!missing) continue;
            const at = entity.getComponent?.(TransformComponent);
            const { baseId, baseLabel } = resolveBaseForPoint(match, side, at?.x, at?.y, tileSize, bases, baseIndexMap);
            addStop(groups, {
                baseId,
                baseLabel,
                resource: missing,
                kind: "repair",
                entity,
                stopsDefence: entityIsDefence(entity, buildingDefs)
            });
        }
    }

    // 4. Low power with no single dark building flagged (slowed production)
    if (totalProduced !== null && totalConsumed !== null && totalConsumed > totalProduced && totalProduced >= 0) {
        const hasPowerGroup = [...groups.values()].some((g) => g.resource === "power");
        if (!hasPowerGroup) {
            const firstBase = bases[0] ?? null;
            const baseId = firstBase ? String(firstBase.id) : "field";
            const baseLabel = firstBase ? "Base 1" : "Base";
            const g = makeGroup(baseId, baseLabel, "power");
            g.totalProduced = totalProduced;
            g.totalConsumed = totalConsumed;
            g.stoppedCount = 1;
            g.counts.power = 1;
            const anyBuilding = entities.find((e) => sideOf(e) === side && e.hasComponent?.(BuildingComponent) && hasBuildingCapability(e.getComponent(BuildingComponent).buildingType, "headquarters", buildingDefs));
            if (anyBuilding) {
                const at = anyBuilding.getComponent(TransformComponent);
                g.entityIds.push(anyBuilding.id);
                g.x = at?.x ?? null;
                g.y = at?.y ?? null;
            }
            groups.set(g.key, g);
        }
    }

    return { groups, bases, baseById, baseIndexMap, globalStock, totalProduced, totalConsumed };
}

/** The nearest wild animals, as distance in tiles and the way there, or null. */
function herdNear(at, wildAnimals, tileSize) {
    let best = null;
    for (const animal of wildAnimals) {
        const { x, y } = animal.getComponent(TransformComponent) ?? {};
        const tiles = Math.hypot(x - at?.x, y - at?.y) / tileSize;
        if (!(tiles >= (best?.tiles ?? Infinity))) best = Number.isFinite(tiles) ? { tiles, way: compassOf(x - at.x, y - at.y) } : best;
    }
    return best;
}

/** The reason that most of the dark buildings share. */
function mainPowerReason(group) {
    return [...group.powerReasons].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** What helps, for the reasons this module finds itself: no power, and farms without animals. Else null. */
function ownHelp(group, warningId) {
    if (group.resource === "power" && warningId !== "base-without-power") return POWER_REASONS[mainPowerReason(group) ?? "too-little"].help;
    if (warningId !== "farm-without-animals") return null;
    // Wild animals come to a farm by themselves when they are near enough; from its next step on it breeds its own
    return group.herd
        ? `The nearest herd is ${Math.round(group.herd.tiles / 5) * 5} tiles to the ${group.herd.way}. Build a farm near it, or upgrade this one: then it has animals of its own.`
        : "There is no herd left on this map. Upgrade the farm: then it has animals of its own.";
}

function primaryKindOf(counts) {
    const order = ["vehicle", "gun", "power", "production", "construction", "research", "repair", "plant", "mine", "farm"];
    let best = null;
    let bestVal = 0;
    for (const k of order) {
        if ((counts[k] || 0) > bestVal) {
            best = k;
            bestVal = counts[k];
        }
    }
    return best;
}

function hasMetResource(sideState, resource, techTier, hasActiveStop, rules, isPowerFuel = false) {
    if (resource === "power" || resource === "ammo") return hasActiveStop;
    if (sideState.seenResources.includes(resource)) return true;
    const resTier = rules?.resources?.[resource]?.tier ?? 1;
    if (resTier <= techTier) return true;
    // Ground vehicles in Tier 1 run on diesel (or Geneva clean-energy fuel once upgraded).
    if (hasActiveStop && (resource === "diesel" || isPowerFuel)) return true;
    return false;
}

function techTierOf(match, side) {
    const tiers = match?.researchedTiers?.[side];
    if (Array.isArray(tiers) && tiers.length > 0) return Math.max(...tiers);
    return 1;
}

function recordSamplesAndEta(sideState, key, stock, nowMs, cfg) {
    const list = sideState.stockSamples[key] ?? (sideState.stockSamples[key] = []);
    const last = list[list.length - 1];
    if (!last || nowMs - last[0] >= Math.min(5000, cfg.scanIntervalMs)) {
        list.push([nowMs, stock]);
    } else {
        last[1] = stock;
    }
    const cutoff = nowMs - cfg.depletionWindowMs * 2;
    while (list.length > 2 && list[0][0] < cutoff) list.shift();
    if (list.length > MAX_SAMPLES) list.splice(0, list.length - MAX_SAMPLES);

    const minSpanMs = Math.min(15000, cfg.depletionWindowMs * 0.5);
    if (list.length < 3) return null;
    const oldest = list.find(([t]) => nowMs - t >= minSpanMs);
    if (!oldest || nowMs - oldest[0] < minSpanMs || stock <= 0) return null;
    // Require sustained depletion (>= 2 downward steps) so a single purchase does not warn.
    let dropSteps = 0;
    for (let i = 1; i < list.length; i++) {
        if (list[i][0] > oldest[0] && list[i][1] < list[i - 1][1]) dropSteps++;
    }
    if (dropSteps < 2) return null;
    const dtSec = (nowMs - oldest[0]) / 1000;
    const dropped = oldest[1] - stock;
    if (dropped <= 0 || dtSec <= 0) return null;
    const burnPerSec = dropped / dtSec;
    if (burnPerSec * 60 < cfg.minBurnPerMin) return null;
    return stock / burnPerSec;
}

function buildTitleAndDetail({ resource, warningId, baseLabel, baseCount, counts, isPowerFuel, etaSec = null, isReminder = false, powerReason = null, named = null }) {
    const resLabel = resourceName(resource);
    const prefix = baseCount > 1 ? `${baseLabel}: ` : "";
    let title = warningId === "base-without-power"
        ? `${prefix}Base without power`
        : warningId === "vehicles-out-of-fuel"
            ? `${prefix}Vehicles out of fuel`
            : warningId === "farm-without-animals"
                ? `${prefix}Farm without animals`
                : resource === "power"
                    ? `${prefix}${POWER_REASONS[powerReason ?? "too-little"].title}`
                    : `${prefix}Low on ${resLabel}`;
    if (isReminder) title = `${title} (reminder)`;

    let detail = "";
    if (etaSec !== null && counts.vehicle === 0 && Object.values(counts).every((v) => v === 0)) {
        const mins = Math.max(1, Math.round(etaSec / 60));
        detail = `At current use, gone in ~${mins} min.`;
    } else {
        detail = formatShortageCount(counts, { isPowerFuel });
        if (named && counts.power === 1) detail = detail.replace("1 building without", `Your ${named} is without`);
    }
    return { title, detail };
}

/**
 * Deterministic tracker storing all shortage episode state on `match.shortages`.
 */
export class ShortageTracker {
    constructor({ rules = null } = {}) {
        this.rules = rules;
        this.cfg = resolveRules(rules);
    }

    /** Record a `SupplySystem` fuel event (`fuel:low` / `fuel:empty` / `fuel:no_supply`). */
    notifySupplyEvent(event, match, nowMs = 0) {
        if (!event || !match || !event.faction) return;
        if (event.type !== "fuel:no_supply" && event.type !== "fuel:empty" && event.type !== "fuel:low") return;
        const sideState = ensureSideState(match, event.faction);
        if (event.type === "fuel:no_supply" && Number.isInteger(event.entityId)) {
            sideState.recentNoSupply[String(event.entityId)] = nowMs + NO_SUPPLY_MEMORY_MS;
        }
    }

    /** Record an enemy hit inside a base so non-defence shortages stay quiet during combat. */
    notifyBaseAttack(side, match, x, y, nowMs = 0, tileSize = 48) {
        if (!side || !match) return;
        const sideState = ensureSideState(match, side);
        const bases = basesOf(match, side);
        const baseIndexMap = new Map();
        bases.forEach((b, i) => baseIndexMap.set(b.id, i + 1));
        const { baseId } = resolveBaseForPoint(match, side, x, y, tileSize, bases, baseIndexMap);
        sideState.underAttackByBase[baseId] = Math.max(
            sideState.underAttackByBase[baseId] ?? -Infinity,
            nowMs + this.cfg.underAttackWindowMs
        );
    }

    /** Advance shortage scanning for all sides in `match`. Returns emitted `shortage:speak` events. */
    step({
        world,
        match,
        baseSystem = null,
        powerSystem = null,
        repairSystem = null,
        supplySystem = null,
        buildingDefs = null,
        unitDefs = null,
        tileSize = 48,
        force = false
    }) {
        if (!world || !match) return [];
        const nowMs = world.simTimeMs ?? 0;
        const sides = sidesOfMatch(match);
        const emitted = [];

        for (const side of sides) {
            const sideState = ensureSideState(match, side);
            if (!force && nowMs - sideState.lastScanAtMs < this.cfg.scanIntervalMs) continue;
            sideState.lastScanAtMs = nowMs;

            // Clean expired no-supply markers
            for (const [idStr, until] of Object.entries(sideState.recentNoSupply)) {
                if (nowMs >= until) delete sideState.recentNoSupply[idStr];
            }

            const { groups, bases, baseById, globalStock, totalProduced, totalConsumed } = collectShortageStops({
                side,
                world,
                match,
                baseSystem,
                powerSystem,
                repairSystem,
                supplySystem,
                buildingDefs,
                unitDefs,
                rules: this.rules,
                tileSize,
                nowMs,
                recentNoSupply: sideState.recentNoSupply
            });

            // Record every resource the player has actually acquired
            const allResKeys = new Set(Object.keys(globalStock));
            for (const b of bases) {
                for (const k of Object.keys(b.goods || {})) allResKeys.add(k);
            }
            for (const res of allResKeys) {
                const have = Math.max(
                    Number(globalStock[res]) || 0,
                    ...bases.map((b) => Number(b.goods?.[res]) || 0)
                );
                if (have > 0 && !sideState.seenResources.includes(res)) {
                    sideState.seenResources.push(res);
                }
            }

            const tier = techTierOf(match, side);
            const marginOf = (res) => Number(this.cfg.recoveryMargin[res] ?? this.cfg.recoveryMargin.default ?? 12);

            // Track predictive depletion samples per base + seen resource
            const candidateKeys = new Set([...groups.keys(), ...Object.keys(sideState.episodes)]);
            const stillDrainingKeys = new Set();
            const trackBases = bases.length > 0 ? bases.map((b, i) => [String(b.id), `Base ${i + 1}`, b]) : [["field", "Base", null]];
            for (const [baseId, baseLabel, baseObj] of trackBases) {
                for (const res of sideState.seenResources) {
                    if (res === "power" || res === "ammo") continue;
                    const resVisibleTier = this.rules?.resources?.[res]?.tradeTier ?? this.rules?.resources?.[res]?.tier ?? 1;
                    if (resVisibleTier > tier && !groups.has(`${baseId}:${res}`)) continue;
                    const key = `${baseId}:${res}`;
                    const stock = stockAmountOf(res, baseObj, globalStock);
                    const etaSec = recordSamplesAndEta(sideState, key, stock, nowMs, this.cfg);
                    if (etaSec !== null && etaSec * 1000 <= this.cfg.depletionHorizonMs * 1.5) {
                        stillDrainingKeys.add(key);
                    }
                    if (
                        etaSec !== null
                        && etaSec * 1000 <= this.cfg.depletionHorizonMs
                        && !groups.has(key)
                    ) {
                        const existing = sideState.episodes[key];
                        if (!existing) {
                            if (nowMs < (sideState.preWarnedUntil[key] ?? -Infinity)) continue;
                            const warningId = warningIdForResource(res);
                            const { title, detail } = buildTitleAndDetail({
                                resource: res,
                                warningId,
                                baseLabel,
                                baseCount: bases.length,
                                counts: emptyCounts(),
                                etaSec
                            });
                            sideState.episodes[key] = {
                                key,
                                baseId,
                                baseLabel,
                                resource: res,
                                warningId,
                                iconId: iconIdForShortage(res),
                                title,
                                detail,
                                help: whatHelpsForShortage(res, { warningId }),
                                x: baseObj?.depots?.[0]?.x ?? null,
                                y: baseObj?.depots?.[0]?.y ?? null,
                                entityIds: baseObj?.depots?.[0]?.id ? [baseObj.depots[0].id] : [],
                                stoppedCount: 0,
                                primaryKind: null,
                                stopsDefence: false,
                                isPowerFuel: false,
                                stopWarned: false,
                                preWarned: false,
                                reminded: false,
                                firstSpokenAtMs: null,
                                recoveredSinceMs: null,
                                pendingKind: "predictive",
                                active: false
                            };
                            candidateKeys.add(key);
                        } else if (existing.preWarned === false && existing.stopWarned === false) {
                            existing.pendingKind = "predictive";
                        }
                    }
                }
            }

            // Update active & existing episodes
            for (const key of candidateKeys) {
                const group = groups.get(key);
                let ep = sideState.episodes[key];
                if (group) {
                    if (!hasMetResource(sideState, group.resource, tier, true, this.rules, group.isPowerFuel)) continue;
                    const baseObj = baseById.get(group.baseId) ?? null;
                    const currentStock = group.resource === "power" || group.resource === "ammo"
                        ? 0
                        : stockAmountOf(group.resource, baseObj, globalStock);
                    const stockAboveMargin = group.resource !== "power"
                        && group.resource !== "ammo"
                        && currentStock >= marginOf(group.resource);
                    const primaryKind = primaryKindOf(group.counts);
                    const warningId = warningIdForResource(group.resource, {
                        totalProduced: group.totalProduced,
                        stockAboveMargin,
                        primaryKind,
                        powerReason: mainPowerReason(group)
                    });
                    const { title, detail } = buildTitleAndDetail({
                        resource: group.resource,
                        warningId,
                        baseLabel: group.baseLabel,
                        baseCount: bases.length,
                        counts: group.counts,
                        isPowerFuel: group.isPowerFuel,
                        powerReason: mainPowerReason(group),
                        named: group.named
                    });
                    const supplyInfo = explainResourceSupplyToBase({
                        world,
                        match,
                        side,
                        targetBase: baseObj,
                        resource: group.resource,
                        rules: this.rules,
                        baseSystem,
                        tileSize
                    });
                    const supplyReason = supplyInfo?.text || null;
                    const help = ownHelp(group, warningId) || supplyReason || whatHelpsForShortage(group.resource, { warningId });
                    if (!ep) {
                        ep = {
                            key,
                            baseId: group.baseId,
                            baseLabel: group.baseLabel,
                            resource: group.resource,
                            warningId,
                            iconId: iconIdForShortage(group.resource),
                            title,
                            detail,
                            help,
                            supplyReason,
                            x: group.x,
                            y: group.y,
                            entityIds: [...group.entityIds],
                            stoppedCount: group.stoppedCount,
                            primaryKind,
                            stopsDefence: group.stopsDefence,
                            isPowerFuel: group.isPowerFuel,
                            stopWarned: false,
                            preWarned: false,
                            reminded: false,
                            firstSpokenAtMs: null,
                            recoveredSinceMs: null,
                            pendingKind: "stop",
                            active: true
                        };
                        sideState.episodes[key] = ep;
                    } else {
                        ep.active = true;
                        ep.recoveredSinceMs = null;
                        ep.warningId = warningId;
                        ep.iconId = iconIdForShortage(group.resource);
                        ep.title = title;
                        ep.detail = detail;
                        ep.help = help;
                        ep.supplyReason = supplyReason;
                        ep.x = group.x ?? ep.x;
                        ep.y = group.y ?? ep.y;
                        ep.entityIds = [...group.entityIds];
                        ep.stoppedCount = group.stoppedCount;
                        ep.primaryKind = primaryKind;
                        ep.stopsDefence = group.stopsDefence;
                        ep.isPowerFuel = group.isPowerFuel;
                        if (!ep.stopWarned) {
                            ep.pendingKind = "stop";
                        } else if (!ep.reminded && ep.firstSpokenAtMs !== null && nowMs - ep.firstSpokenAtMs >= this.cfg.reminderAfterMs) {
                            ep.pendingKind = "reminder";
                        }
                    }
                    continue;
                }

                // No active stop right now — check if shortage is truly over
                if (!ep) continue;
                ep.active = false;
                ep.stoppedCount = 0;
                const baseObj = baseById.get(ep.baseId) ?? null;
                let wellAbove = true;
                if (ep.warningId === "building-out-of-reach" || ep.warningId === "farm-without-animals") {
                    wellAbove = true; // nothing of the kind is left, whatever the stock
                } else if (ep.resource === "power") {
                    wellAbove = totalProduced !== null && totalConsumed !== null
                        ? totalProduced > 0 && (totalProduced - totalConsumed >= marginOf("power") || totalConsumed === 0)
                        : true;
                } else if (ep.resource === "ammo") {
                    wellAbove = true;
                } else if (ep.warningId === "vehicles-out-of-fuel") {
                    wellAbove = true;
                } else {
                    const currentStock = stockAmountOf(ep.resource, baseObj, globalStock);
                    wellAbove = currentStock >= marginOf(ep.resource) && !(ep.preWarned && !ep.stopWarned && stillDrainingKeys.has(ep.key));
                }

                if (wellAbove) {
                    if (ep.recoveredSinceMs === null) ep.recoveredSinceMs = nowMs;
                    if (nowMs - ep.recoveredSinceMs >= this.cfg.recoveryHoldMs) {
                        delete sideState.episodes[key];
                    }
                } else {
                    ep.recoveredSinceMs = null;
                }
            }

            // Pick the single most serious pending warning that passes under-attack & 8s spacing
            const pending = Object.values(sideState.episodes).filter((ep) => {
                if (!ep.pendingKind) return false;
                const underAttackUntil = sideState.underAttackByBase[ep.baseId] ?? -Infinity;
                if (nowMs < underAttackUntil && !ep.stopsDefence) return false;
                return true;
            });
            pending.sort((a, b) => {
                if (a.stopsDefence !== b.stopsDefence) return a.stopsDefence ? -1 : 1;
                const aPow = a.resource === "power" ? 1 : 0;
                const bPow = b.resource === "power" ? 1 : 0;
                if (aPow !== bPow) return bPow - aPow;
                const aVeh = a.primaryKind === "vehicle" ? 1 : 0;
                const bVeh = b.primaryKind === "vehicle" ? 1 : 0;
                if (aVeh !== bVeh) return bVeh - aVeh;
                const aPred = a.pendingKind === "predictive" ? 1 : 0;
                const bPred = b.pendingKind === "predictive" ? 1 : 0;
                if (aPred !== bPred) return aPred - bPred;
                if (a.stoppedCount !== b.stoppedCount) return b.stoppedCount - a.stoppedCount;
                return a.key.localeCompare(b.key);
            });

            if (pending.length > 0 && nowMs - sideState.lastSpokenAtMs >= this.cfg.minGapMs) {
                const chosen = pending[0];
                const kind = chosen.pendingKind;
                chosen.pendingKind = null;
                sideState.lastSpokenAtMs = nowMs;
                if (kind === "stop") {
                    chosen.stopWarned = true;
                    chosen.firstSpokenAtMs = nowMs;
                } else if (kind === "reminder") {
                    chosen.reminded = true;
                } else if (kind === "predictive") {
                    chosen.preWarned = true;
                    sideState.preWarnedUntil[chosen.key] = nowMs + this.cfg.depletionHorizonMs;
                }
                const isReminder = kind === "reminder";
                const isPredictive = kind === "predictive";
                const baseLabelCount = bases.length;
                const title = isReminder && !chosen.title.endsWith("(reminder)")
                    ? `${chosen.title} (reminder)`
                    : chosen.title;
                emitted.push({
                    type: "shortage:speak",
                    side,
                    key: chosen.key,
                    baseId: chosen.baseId,
                    baseLabel: baseLabelCount > 1 ? chosen.baseLabel : null,
                    resource: chosen.resource,
                    warningId: chosen.warningId,
                    iconId: chosen.iconId,
                    title,
                    detail: chosen.detail,
                    help: chosen.help,
                    reason: chosen.supplyReason ?? null,
                    x: chosen.x,
                    y: chosen.y,
                    entityIds: [...chosen.entityIds],
                    stoppedCount: chosen.stoppedCount,
                    stopsDefence: chosen.stopsDefence,
                    isReminder,
                    isPredictive,
                    timeMs: nowMs
                });
            }
        }

        return emitted;
    }

    /** Active (unrecovered & spoken) shortages for UI display in `AlertFeed`. */
    getActiveShortages(match, side) {
        const s = match?.shortages?.bySide?.[side];
        if (!s?.episodes) return [];
        return Object.values(s.episodes)
            .filter((ep) => ep.active || ep.stopWarned || ep.preWarned)
            .map((ep) => ({
                key: ep.key,
                baseId: ep.baseId,
                resource: ep.resource,
                warningId: ep.warningId,
                iconId: ep.iconId,
                title: ep.title,
                detail: ep.detail,
                help: ep.help,
                reason: ep.supplyReason ?? null,
                x: ep.x,
                y: ep.y,
                entityIds: [...ep.entityIds],
                stoppedCount: ep.stoppedCount,
                stopsDefence: ep.stopsDefence,
                active: ep.active
            }));
    }

    /** Set of resources currently in an active shortage (drives pulsing icons in `ResourceBar`). */
    getActiveShortageResources(match, side) {
        const set = new Set();
        for (const ep of this.getActiveShortages(match, side)) {
            if (ep.active) set.add(ep.resource);
        }
        return set;
    }
}

/**
 * Play a shortage warning audio cue: prefers an AU27 voice clip registered on
 * the voice bus, otherwise falls back cleanly to a short synthesized tone.
 */
export function playShortageAudio(audio, event, mode = "voice") {
    if (!audio || !event || mode !== "voice") return { played: null, kind: "none" };
    const candidates = [event.warningId, `announcer-${event.warningId}`].filter(Boolean);
    const hasVoice = typeof audio.hasVoice === "function"
        ? (id) => Boolean(audio.hasVoice(id))
        : (id) => typeof audio.hasSound === "function" && id !== "ui-low-power" && id !== "ui-blocked" && Boolean(audio.hasSound(id));
    for (const id of candidates) {
        if (hasVoice(id)) {
            try {
                audio.play?.(id, { volume: event.isReminder ? 0.7 : 1 });
                return { played: id, kind: "voice" };
            } catch {
                break;
            }
        }
    }
    const toneId = event.resource === "power" ? "ui-low-power" : "ui-blocked";
    try {
        audio.play?.(toneId, { volume: event.isReminder ? 0.45 : 0.9 });
        return { played: toneId, kind: "tone" };
    } catch {
        return { played: null, kind: "none" };
    }
}
