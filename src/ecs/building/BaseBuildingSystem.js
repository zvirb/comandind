/**
 * Building a base in a running match: a headquarters builds one building after
 * another, and a finished one waits until the player puts it down. A second
 * headquarters has its own line and builds at the same time.
 * Where units stand on the ground it waits in `yard.sites` until they have driven off.
 * Lines between two buildings (see NetworkLines) are paid and put up at once.
 *
 * Each headquarters pays from the stock of its own base (see baseStocks.js).
 *
 * Everything comes in as commands, so it replays and saves like other orders.
 * The queue and the finished buildings live in `match.construction`.
 */

import { BuildingComponent, HealthComponent, MovementComponent, TransformComponent } from "../Component.js";
import { FarmComponent } from "../ResourceComponents.js";
import { System } from "../System.js";
import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import {
    FACTION_IDS,
    canEndLine,
    hasBuildingCapability,
    headquartersIdForFaction,
    movementClassOf,
    navWidthOf,
    producerCapabilityForUnit,
    resolveForFaction,
    rosterForFaction
} from "../../data/gameData.js";
import { hasSea, needsSea } from "../../data/matchArt.js";
import { BASE_REACH_TILES, DEPOT_TYPES, atBase, baseAt, baseOfDepot, basesOf, refundAcrossBases, spendAcrossBases } from "../../game/baseStocks.js";
import { tierTimeOf } from "../../game/setEnd.js";
import { workLightSpeedMultiplier } from "../../game/baseLights.js";
import { setLineOrder } from "../../game/lineOrders.js";
import { addFactionResource, getFactionResources, spendFactionResources } from "../../game/matchState.js";
import { sideOf } from "../combat/targeting.js";
import { attachUniqueFactionAliases, factionOfSide, resolveSideId, sidesOfMatch } from "../../game/players.js";
import { RESOURCE_IDS, normalizeCost } from "../../game/resources.js";
import { addUpgrade, hasUpgrade, upgradeEffects, upgradesFor } from "../../game/upgrades.js";
import { MobileMineComponent } from "../economy/MobileMineSystem.js";
import { isSuperweaponBuildingDef } from "../combat/SuperweaponSystem.js";
import { LINE_REASONS, LinePostComponent, crosses, isPumpingRig, linesOf, planLine } from "../economy/NetworkLines.js";
import { advanceStagedBuild, cancelStagedBuild, createStagedBuild, formatPausedBuildReason, getResourceDisplayName } from "../economy/StockpileSpending.js";
import { explainStoppedBuild } from "../../game/supplyReasons.js";
import {
    COAST_REASONS,
    DEFAULT_BUILD_RADIUS_TILES,
    clearCoastalStructure,
    PLACEMENT_REASONS,
    evaluateBuildingPlacement,
    evaluateHeightRules,
    guardsRim,
    evaluateCoastalPlacement,
    extractFriendlyBuildingFootprints,
    isCoastalBuilding,
    isNearFriendlyBuilding,
    markPierDeck
} from "./placementRules.js";
import {
    PART_MESSAGES,
    checkAircraftEligibilityAtAirfield,
    checkShipEligibilityAtYard,
    evaluatePartPlacement,
    findMatchingParents,
    getEffectiveSlipwayLength,
    isPartDefinition,
    recomputeBuildingPartGroups
} from "./BuildingParts.js";
import { ProductionQueue } from "./ProductionQueue.js";
import { buildOptions, currentTier, nextTierResearch, ownedBuildings } from "./techTree.js";
import { SITE_CLEAR_TIME, inTheWayMessage, reserveSites, sendOffSite, unitsOnSite, unitsRefusingSite } from "./siteClearing.js";
import { freeTrappedUnits } from "./trappedUnits.js";
import { waysOutClosedBy } from "./streets.js";
import { wallGridOf, wallPieceOf } from "./wallLinks.js";
import { Gates, gateFacingAt, gateFootprint, isGateDef } from "./gates.js";
import { refundOf } from "./BuildingProgressSystem.js";
import { gateClassFor } from "../../pathfinding/NavMap.js";
import { MAX_WALL_SPAN_TILES, WALL_REASONS, closestPost, planWallSpan } from "./wallSpans.js";
import { findUnitExit } from "./unitExit.js";
import { PLACE_KINDS, freePlaceFor } from "../air/airfieldPlaces.js";
import { overlappingRefineryDock } from "../keepClearZones.js";
import { NavalRepairQueue, findWaterExitSpot } from "./navalYard.js";
import { applyRallyOrderToSpawnedUnit } from "./rallyPoints.js";
import { countLivingHeroesForSide, isHeroUnitId } from "../combat/specialistsAndHeroes.js";

export const BUILDER_TYPE = "hq";
/** DS20: about one second of building for every 80 credits, never under 3 seconds. */
const CREDITS_PER_SECOND = 80;
const MIN_BUILD_SECONDS = 3;
export const MAX_RESEARCH_STEPS = 200;

/** Cap staged research instalments so save files stay compact over 12–20 minute tiers. */
export function researchStepCount(durationMs) {
    return Math.min(MAX_RESEARCH_STEPS, Math.max(1, Math.round(durationMs / 1000)));
}
/** Ticks between two looks for units inside a building: twice a second. */
const TRAPPED_CHECK_TICKS = 7;
/** Computer players leave a site alone for this long after units did not clear it. */
const FAILED_SITE_MS = 60000;
/** How much later each piece of a stretch of wall starts to rise than the one before, in shares of its time to rise. */
const WALL_STAGGER = 0.3;

/** What the player reads when a building or a line can't be made. */
export const BUILD_MESSAGES = Object.freeze({
    "no-headquarters": "Unpack your builder into a headquarters first.",
    "no-producer": "Build a production building for this unit first.",
    ...PART_MESSAGES,
    [PLACEMENT_REASONS.OUT_OF_BOUNDS]: "That is off the map.",
    [PLACEMENT_REASONS.BLOCKED_TERRAIN]: "You can't build on this ground.",
    [PLACEMENT_REASONS.ELEVATION_MISMATCH]: "The ground is not level here.",
    [PLACEMENT_REASONS.OCCUPIED_BUILDING]: "A building is in the way.",
    [PLACEMENT_REASONS.OCCUPIED_DOCK]: "Leave the refinery dock clear for harvesters and trucks.",
    [PLACEMENT_REASONS.OCCUPIED_UNIT]: "A unit is in the way.",
    [PLACEMENT_REASONS.OCCUPIED_SITE]: "Something is about to be built here.",
    [PLACEMENT_REASONS.TOO_FAR_FROM_BASE]: "Too far from your base.",
    [PLACEMENT_REASONS.OTHER_BASE]: "This was built at another base. Place it there, or order one at the headquarters of this base.",
    [PLACEMENT_REASONS.NO_WAY_FROM_BASE]: "No way for a harvester to drive from your base to here.",
    [PLACEMENT_REASONS.PIT_FLOOR]: "Pit floors are for mobile mines; build on flat ground or a plateau.",
    [PLACEMENT_REASONS.CLIFF_RIM]: "Too close to the cliff edge: leave a tile of flat ground before the drop. Walls and defences may stand on the rim.",
    [COAST_REASONS.SHALLOW_WATER]: "Container quays need deep water in front.",
    [COAST_REASONS.NO_SEA_ACCESS]: "This water does not connect to the open sea.",
    [COAST_REASONS.CLOSES_CHANNEL]: "Building here would close a water channel.",
    [COAST_REASONS.BAD_LAND_SIDE]: "The land side must sit on buildable shore.",
    [COAST_REASONS.BAD_WATER_SIDE]: "The water side must sit in open water.",
    [LINE_REASONS.SAME_END]: "Pick two different buildings for the line.",
    [LINE_REASONS.WRONG_END]: "This line can't end at that building.",
    [LINE_REASONS.TWO_RIGS]: "Lead the pipe to a refinery or headquarters.",
    [LINE_REASONS.TOO_LONG]: "Too far apart for one line.",
    [LINE_REASONS.SPAN]: "Two posts are too far apart. Put one in between.",
    [LINE_REASONS.BLOCKED]: "No way through here. Drag the line another way.",
    [LINE_REASONS.STANDS]: "These two are already joined."
});

export function buildTimeMs(def) {
    if (def.buildTime) return def.buildTime * 1000;
    return Math.max(MIN_BUILD_SECONDS, Math.round((def.cost || 0) / CREDITS_PER_SECOND)) * 1000;
}

export class BaseBuildingSystem extends System {
    /**
     * @param {object} options
     * @param {Map<string, object>} options.buildingDefs
     * @param {Map<string, object>} [options.unitDefs]
     * @param {object|null} [options.pathfinding]
     * @param {string|null} [options.playerFaction]
     * @param {(faction: string, message: string) => void} [options.onRefused]
     * @param {(faction: string, itemId: string, category?: string) => void} [options.onReady]
     */
    constructor(world, {
        match, tileMap, entityFactory, buildingDefs, unitDefs = null, rules,
        power = null, progress = null, pathfinding = null, playerId = null, playerFaction = null,
        onRefused = null, onReady = null
    }) {
        super(world);
        this.requiredComponents = [BuildingComponent];
        this.priority = 2.6;
        Object.assign(this, {
            match,
            tileMap,
            entityFactory,
            buildingDefs,
            unitDefs: unitDefs ?? entityFactory?.gameData?.units ?? new Map(),
            rules,
            power,
            progress,
            pathfinding,
            playerId: playerId ?? playerFaction,
            playerFaction,
            onRefused,
            onReady
        });
        if (!match.construction) match.construction = {};
        if (!match.researchedTiers) match.researchedTiers = {};
        if (!match.tierResearch) match.tierResearch = {};
        this.navalRepairs = new NavalRepairQueue();
        this.gates = new Gates(world, { buildingDefs, getMatch: () => this.match, getPathfinding: () => this.pathfinding });
        if (match.players) {
            attachUniqueFactionAliases(match.construction, match.players);
            attachUniqueFactionAliases(match.researchedTiers, match.players);
            attachUniqueFactionAliases(match.tierResearch, match.players);
        }
    }

    /** All active side ids in this match. */
    sidesOfMatch() {
        return sidesOfMatch(this.match, FACTION_IDS);
    }

    resolveSide(sideOrFaction) {
        return resolveSideId(this.match, sideOrFaction);
    }

    factionOf(sideOrFaction) {
        return factionOfSide(this.match, this.resolveSide(sideOrFaction));
    }

    isKnownSide(sideOrFaction) {
        const side = this.resolveSide(sideOrFaction);
        return this.sidesOfMatch().includes(side) || FACTION_IDS.includes(sideOrFaction);
    }

    /**
     * The side's `{ queue, ready, readyEntries, sites?, unitQueues? }`: what is being built, finished building
     * types to put down, and the ones put down whose ground is still being cleared.
     */
    yardOf(sideOrFaction) {
        const side = this.resolveSide(sideOrFaction);
        const all = this.match.construction;
        if (!all[side]) {
            const producerType = headquartersIdForFaction(this.buildingDefs, this.factionOf(side));
            all[side] = { queue: new ProductionQueue({ faction: side, producerType }), ready: [], readyEntries: [] };
        }
        this.syncReadyEntries(side, all[side]);
        return all[side];
    }

    /** Keep `yard.readyEntries` aligned 1-to-1 with `yard.ready` (including legacy saves/tests). */
    syncReadyEntries(faction, yard = this.match.construction[faction]) {
        if (!yard) return [];
        if (!Array.isArray(yard.ready)) yard.ready = [];
        if (!Array.isArray(yard.readyEntries)) yard.readyEntries = [];
        const aligned = yard.readyEntries.length === yard.ready.length
            && yard.ready.every((itemId, i) => yard.readyEntries[i]?.itemId === itemId);
        if (aligned) return yard.readyEntries;
        const pool = [...yard.readyEntries];
        yard.readyEntries = yard.ready.map((itemId) => {
            const idx = pool.findIndex((entry) => entry?.itemId === itemId);
            if (idx >= 0) return pool.splice(idx, 1)[0];
            return {
                itemId,
                payer: null,
                paid: normalizeCost(this.itemOf(itemId)?.costs)
            };
        });
        return yard.readyEntries;
    }

    /** The faction's unit production queue for a producer capability (e.g. `build-vehicles`). */
    unitQueueOf(faction, capability) {
        const yard = this.yardOf(faction);
        yard.unitQueues ??= {};
        if (!yard.unitQueues[capability]) {
            yard.unitQueues[capability] = new ProductionQueue({ faction, producerType: capability });
        }
        return yard.unitQueues[capability];
    }

    /** Whether a building id or component counts as a headquarters. */
    isYard(buildingOrId) {
        if (typeof buildingOrId === "object" && buildingOrId !== null) {
            if (buildingOrId.isHeadquarters !== undefined) return Boolean(buildingOrId.isHeadquarters);
            return hasBuildingCapability(buildingOrId.buildingType, "headquarters", this.buildingDefs);
        }
        return hasBuildingCapability(buildingOrId, "headquarters", this.buildingDefs);
    }

    /** Active, finished buildings of `side` that provide `capability`, oldest first. */
    producersOf(sideOrFaction, capability) {
        const side = this.resolveSide(sideOrFaction);
        return [...this.entities].filter((entity) => {
            const building = entity.getComponent(BuildingComponent);
            return entity.active && !entity.destroyed && (building.playerId ?? building.faction) === side && !building.constructing && !building.selling
                && !entity.getComponent(HealthComponent)?.isDead
                && hasBuildingCapability(building.buildingType, capability, this.buildingDefs);
        }).sort((a, b) => a.id - b.id);
    }

    /** Completed tier numbers for `side` (tier 1 is always open). */
    researchedTiersOf(sideOrFaction) {
        const side = this.resolveSide(sideOrFaction);
        const list = this.match.researchedTiers?.[side];
        return Array.isArray(list) ? list : [1];
    }

    /** Highest open tech tier for `side`, requiring both prerequisite buildings and completed research. */
    currentTierOf(sideOrFaction) {
        const side = this.resolveSide(sideOrFaction);
        return currentTier(
            this.rules.techTiers,
            ownedBuildings(this.entities, side, this.buildingDefs),
            this.researchedTiersOf(side)
        );
    }

    /** Active tier research state at a headquarters for `side`, or null. */
    researchOf(sideOrFaction) {
        const side = this.resolveSide(sideOrFaction);
        return this.match.tierResearch?.[side] ?? null;
    }

    /** Next unresearched tier spec (`{ tier, buildings, missingBuildings, canStart, seconds, costs }`), or null at Tier 4. */
    nextResearchOf(sideOrFaction) {
        const side = this.resolveSide(sideOrFaction);
        const next = nextTierResearch(
            this.rules.techTiers,
            ownedBuildings(this.entities, side, this.buildingDefs),
            this.researchedTiersOf(side)
        );
        const time = tierTimeOf(this.match); // shorter in a match that ends soon (GM35)
        return next && time !== 1 ? { ...next, seconds: Math.round(next.seconds * time) } : next;
    }

    /** Record `tier` as researched for `side`, clearing active research for that tier or lower. */
    markTierResearched(sideOrFaction, tier) {
        const side = this.resolveSide(sideOrFaction);
        const targetTier = Number(tier);
        if (!Number.isInteger(targetTier) || targetTier < 2 || targetTier > 4) return false;
        this.match.researchedTiers ??= {};
        const prev = this.researchedTiersOf(side);
        if (!prev.includes(targetTier)) {
            this.match.researchedTiers[side] = [...new Set([1, ...prev, targetTier])].sort((a, b) => a - b);
        }
        if (this.match.tierResearch?.[side]?.tier <= targetTier) {
            this.match.tierResearch[side] = null;
        }
        return true;
    }

    /** Whether the match map has a sea large enough for ships and docks (Q75). Defaults to true when no TileMap is attached. */
    hasMapSea() {
        if (!this.tileMap?.terrain || !this.tileMap?.width) return true;
        const acrossWaterKind = this.tileMap.acrossWaterKind ?? this.match?.acrossWaterKind ?? null;
        const version = typeof this.tileMap._terrainVersion === "number" ? this.tileMap._terrainVersion : null;
        if (
            version !== null
            && this._seaCache
            && this._seaCache.terrain === this.tileMap.terrain
            && this._seaCache.width === this.tileMap.width
            && this._seaCache.version === version
            && this._seaCache.acrossWaterKind === acrossWaterKind
        ) {
            return this._seaCache.value;
        }
        const value = hasSea({ tiles: this.tileMap.terrain, width: this.tileMap.width, acrossWaterKind });
        if (version !== null) {
            this._seaCache = { terrain: this.tileMap.terrain, width: this.tileMap.width, version, acrossWaterKind, value };
        }
        return value;
    }

    /** Effective reach from a friendly base for `def`. Coastal docks scale with larger skirmish maps. */
    effectiveBuildDistance(def) {
        if (!def?.buildDistance) return 0;
        if (!isCoastalBuilding(def)) return def.buildDistance;
        const minDim = Math.min(this.tileMap?.width || 128, this.tileMap?.height || 128);
        return Math.max(def.buildDistance, Math.round(minDim * 0.35));
    }

    /** What the side can build, with what is missing for the rest. Parts only appear when a matching parent stands. */
    optionsOf(sideOrFaction) {
        const side = this.resolveSide(sideOrFaction);
        const faction = this.factionOf(side);
        const sea = this.hasMapSea();
        const allowSuperweapons = this.match?.superweapons !== false;
        const defs = rosterForFaction(this.buildingDefs, faction, "buildings")
            .filter((def) => !this.isYard(def.id) && def.buildMenu !== false && (sea || !needsSea(def.id, def))
                && (allowSuperweapons || !isSuperweaponBuildingDef(def, def.id, this.buildingDefs, faction)))
            .filter((def) => !isPartDefinition(def) || findMatchingParents(this.world, side, def.partOf, this.buildingDefs).length > 0);
        return buildOptions(defs, this.rules.techTiers, ownedBuildings(this.entities, side, this.buildingDefs), this.researchedTiersOf(side));
    }

    /** True if `side` already has a living hero on the map or one queued/in training (U17). */
    hasLivingOrQueuedHero(sideOrFaction) {
        const side = this.resolveSide(sideOrFaction);
        if (countLivingHeroesForSide(this.world, side, this.unitDefs) > 0) return true;
        const queues = this.match?.construction?.[side]?.unitQueues ?? {};
        for (const queue of Object.values(queues)) {
            const items = queue?.items;
            if (!Array.isArray(items)) continue;
            if (items.some((entry) => isHeroUnitId(entry?.itemId, this.unitDefs?.get(entry?.itemId)))) {
                return true;
            }
        }
        return false;
    }

    /** Units the side can train from its own roster, with what is missing for the rest. */
    unitOptionsOf(sideOrFaction, producerId = null) {
        const side = this.resolveSide(sideOrFaction);
        const faction = this.factionOf(side);
        const sea = this.hasMapSea();
        const defs = rosterForFaction(this.unitDefs, faction, "units")
            .filter((def) => def.buildMenu !== false && (sea || !needsSea(def.id, def)));
        const hasHero = this.hasLivingOrQueuedHero(side);
        const baseOptions = buildOptions(defs, this.rules.techTiers, ownedBuildings(this.entities, side, this.buildingDefs), this.researchedTiersOf(side));
        const tileSize = this.tileMap?.tileSize || 48;
        return baseOptions.map((opt) => {
            if (hasHero && isHeroUnitId(opt.id, this.unitDefs.get(opt.id))) return { ...opt, unlocked: false, heroLimitReached: true };
            if (!opt.unlocked) return opt;
            const def = this.unitDefs.get(opt.id);
            const cap = producerCapabilityForUnit(def);
            if (cap !== "build-air" && cap !== "build-naval") return opt;
            const producers = producerId !== null && producerId !== undefined
                ? this.producersOf(side, cap).filter((p) => p.id === producerId)
                : this.producersOf(side, cap);
            if (producers.length === 0) return opt;
            const checkFn = cap === "build-air"
                ? (p) => checkAircraftEligibilityAtAirfield(this.world, p, def, faction, this.buildingDefs, tileSize)
                : (p) => checkShipEligibilityAtYard(this.world, p, def, this.buildingDefs, tileSize);
            let bestFail = null;
            for (const p of producers) {
                const res = checkFn(p);
                if (res.ok) return opt;
                if (!bestFail) bestFail = res;
            }
            return { ...opt, unlocked: false, partReason: bestFail?.reason || "" };
        });
    }

    /** The transport upgrades the side can still get, with what is missing. */
    upgradeOptionsOf(sideOrFaction) {
        const side = this.resolveSide(sideOrFaction);
        const faction = this.factionOf(side);
        const open = upgradesFor(this.rules, faction).filter(({ id }) => !hasUpgrade(this.match, side, id));
        return buildOptions(open, this.rules.techTiers, ownedBuildings(this.entities, side, this.buildingDefs), this.researchedTiersOf(side));
    }

    /** Buildings still needed before this kind of line can be laid. */
    missingForLine(sideOrFaction, kind) {
        const side = this.resolveSide(sideOrFaction);
        const owned = ownedBuildings(this.entities, side, this.buildingDefs);
        return this.buildingDefs.get(this.rules.lines[kind].post).prerequisites.filter((id) => !owned.has(id));
    }

    /** What the item in the queue is: a building, a unit, or an upgrade. */
    itemOf(id) {
        return this.buildingDefs.get(id) ?? this.unitDefs?.get(id) ?? this.rules.upgrades?.[id] ?? null;
    }

    unitHealth(unitId) {
        return this.entityFactory.gameData.getUnitInfo(unitId).health;
    }

    // ---- who pays ----------------------------------------------------------

    /** The headquarters that stand, oldest first. */
    yardsOf(sideOrFaction) {
        const side = this.resolveSide(sideOrFaction);
        return [...this.entities].filter((entity) => {
            const building = entity.getComponent(BuildingComponent);
            return entity.active && !entity.destroyed && (building.playerId ?? building.faction) === side
                && this.isYard(building) && !building.constructing && !building.selling
                && !entity.getComponent(HealthComponent)?.isDead;
        }).sort((a, b) => a.id - b.id);
    }

    /** What a headquarters is building, and what waits behind it. */
    lineOf(faction, yardId) {
        const yardIds = this.yardsOf(faction).map(({ id }) => id);
        return this.yardOf(faction).queue.linesOf(yardIds).get(yardId) ?? [];
    }

    /** What a unit producer is training, and what waits behind it. */
    unitLineOf(faction, capability, producerId) {
        const producerIds = this.producersOf(faction, capability).map(({ id }) => id);
        return this.unitQueueOf(faction, capability).linesOf(producerIds).get(producerId) ?? [];
    }

    /** The base that pays for a queue entry: the one of the producer it was ordered at, else the oldest with one. */
    payingBase(faction, { payer, payerX = null, payerY = null }) {
        const direct = baseOfDepot(this.match, faction, payer);
        if (direct) return direct;
        const at = payer !== null && payer !== undefined
            ? this.world.getEntityById(payer)?.getComponent(TransformComponent)
            : null;
        const pos = at || (Number.isFinite(payerX) && Number.isFinite(payerY) ? { x: payerX, y: payerY } : null);
        if (pos) {
            const near = baseAt(this.match, faction, pos.x, pos.y, BASE_REACH_TILES * (this.tileMap?.tileSize || 48));
            if (near) return near;
        }
        return baseOfDepot(this.match, faction, this.yardsOf(faction)[0]?.id)
            ?? basesOf(this.match, faction)[0] ?? null;
    }

    /** What the buildings and units being made now and next at a base still cost: `{ resource: amount }` (EC69). */
    needOf(sideOrFaction, base) {
        const side = this.resolveSide(sideOrFaction);
        const need = {};
        const addEntries = (entries) => {
            for (const entry of entries) {
                if (this.payingBase(side, entry) !== base || !entry?.build?.schedule) continue;
                for (const step of entry.build.schedule.slice(entry.build.completedSteps)) {
                    for (const [type, amount] of Object.entries(step)) need[type] = (need[type] || 0) + amount;
                }
            }
        };
        if (this.match.construction[side]) {
            const yard = this.yardOf(side);
            const yardIds = this.yardsOf(side).map(({ id }) => id);
            if (yardIds.length > 0) {
                for (const line of yard.queue.linesOf(yardIds).values()) addEntries(line.slice(0, 2));
            } else {
                addEntries((yard.queue?.items || []).filter((entry) => this.payingBase(side, entry) === base).slice(0, 2));
            }
            for (const [capability, uq] of Object.entries(yard.unitQueues || {})) {
                const producerIds = this.producersOf(side, capability).map(({ id }) => id);
                if (producerIds.length > 0) {
                    for (const line of uq.linesOf(producerIds).values()) addEntries(line.slice(0, 2));
                } else {
                    addEntries((uq?.items || []).filter((entry) => this.payingBase(side, entry) === base).slice(0, 2));
                }
            }
        }
        const research = this.researchOf(side);
        if (research && this.payingBase(side, research) === base) {
            for (const step of research.build.schedule.slice(research.build.completedSteps, research.build.completedSteps + 2)) {
                for (const [type, amount] of Object.entries(step)) need[type] = (need[type] || 0) + amount;
            }
        }
        return need;
    }

    /** Enrich paused builds, units, and research with cross-base supply/ETA reasons (EC69). */
    refreshPausedReasons(sideOrFaction, { force = false } = {}) {
        const side = this.resolveSide(sideOrFaction);
        const research = this.researchOf(side);
        const rawYard = this.match.construction?.[side] ?? null;
        const needsCheck = (e) => Boolean(e && (e.paused || e.supplyReasons));
        const hasQueueWork = Boolean(rawYard?.queue?.items?.some(needsCheck));
        let hasUnitWork = false;
        if (rawYard?.unitQueues) {
            for (const uq of Object.values(rawYard.unitQueues)) {
                if (uq?.items?.some(needsCheck)) {
                    hasUnitWork = true;
                    break;
                }
            }
        }
        if (!needsCheck(research) && !hasQueueWork && !hasUnitWork) return;

        const tileSize = this.tileMap?.tileSize || 48;
        const tick = this.world?.tick ?? 0;
        const updateEntry = (entry, isConnector = false) => {
            if (!entry) return;
            if (!entry.paused) {
                entry.supplyReasons = null;
                entry.inbound = null;
                return;
            }
            if (entry.waitingForExit || /power/i.test(entry.pausedMessage || "") || isConnector) {
                entry.supplyReasons = null;
                entry.inbound = null;
                return;
            }
            if (!force && entry.supplyReasons && tick % 5 !== 0) {
                entry.pausedMessage = entry.supplyReasons.join(" · ");
                return;
            }
            const targetBase = this.payingBase(side, entry);
            const explained = explainStoppedBuild({
                world: this.world,
                match: this.match,
                side,
                entry,
                targetBase,
                rules: this.rules,
                baseSystem: this,
                tileSize
            });
            if (explained) {
                entry.pausedMessage = explained.text;
                entry.supplyReasons = explained.reasons;
                entry.inbound = explained.inbound;
            } else {
                const shortfall = entry.build?.missingResources;
                const missingList = shortfall
                    ? RESOURCE_IDS.filter((id) => shortfall[id] > 0)
                    : (entry.missingResource ? [entry.missingResource] : []);
                if (missingList.length > 0 && entry.supplyReasons) {
                    entry.pausedMessage = formatPausedBuildReason(missingList);
                }
                entry.supplyReasons = null;
                entry.inbound = null;
            }
        };

        if (research) updateEntry(research, false);

        if (!rawYard) return;
        const yard = this.yardOf(side);
        if (hasQueueWork) {
            const yardIds = this.yardsOf(side).map(({ id }) => id);
            if (yardIds.length > 0) {
                for (const line of yard.queue.linesOf(yardIds).values()) {
                    if (line[0]) updateEntry(line[0], line[0].category === "building" && this.joinsBases(line[0].itemId));
                }
            }
        }
        if (hasUnitWork) {
            for (const [capability, uq] of Object.entries(yard.unitQueues || {})) {
                if (!uq?.items?.some(needsCheck)) continue;
                const producerIds = this.producersOf(side, capability).map(({ id }) => id);
                if (producerIds.length > 0) {
                    for (const line of uq.linesOf(producerIds).values()) {
                        if (line[0]) updateEntry(line[0], false);
                    }
                }
            }
        }
    }

    payFrom(faction) {
        return (match, entry, pay) => {
            const primary = this.payingBase(faction, entry);
            const isConnector = entry?.category === "building" && this.joinsBases(entry.itemId);
            if (!isConnector) return atBase(match, faction, primary, pay);
            // Cross-base connector exclusion (B38): staged instalments waterfall across all bases
            const build = entry.build;
            if (!build || build.completed) return pay(match);
            const stepCost = build.schedule?.[build.completedSteps];
            if (!stepCost) return atBase(match, faction, primary, pay);
            const result = spendAcrossBases(match, faction, stepCost, [primary]);
            if (result.ok) {
                entry.paidByBase = [...(entry.paidByBase || []), ...result.byBase];
                for (const { id, amount } of result.byBase) {
                    build.paid[id] = (build.paid[id] || 0) + amount;
                }
                build.paused = false;
                build.missingResource = null;
                build.missingLabel = null;
                build.missingResources = null;
                build.completedSteps += 1;
                build.completed = build.completedSteps >= build.totalSteps;
                return {
                    status: build.completed ? "completed" : "building",
                    progressed: true,
                    stepCost,
                    missingResource: null,
                    missingLabel: null,
                    missingResources: null,
                    pausedMessage: null
                };
            }
            return atBase(match, faction, primary, pay);
        };
    }

    /**
     * Finds the base with a headquarters that a point belongs to: `(x, y) => base`, the nearest one.
     * An outpost with only a refinery belongs to it too.
     */
    homeBaseFinder(faction) {
        const yardIds = new Set(this.yardsOf(faction).map(({ id }) => id));
        const homes = basesOf(this.match, faction).filter(({ depots }) => depots.some(({ id }) => yardIds.has(id)));
        return (x, y) => {
            let best = null;
            let bestDistance = Infinity;
            for (const base of homes) {
                for (const depot of base.depots) {
                    const distance = Math.hypot(depot.x - x, depot.y - y);
                    if (distance < bestDistance) [best, bestDistance] = [base, distance];
                }
            }
            return best;
        };
    }

    /** Substations and stations are the ends of lines that join two bases, so any headquarters may put them at another base. */
    joinsBases(buildingType) {
        return Object.values(this.rules.lines || {}).some(({ ends }) => canEndLine(buildingType, ends, this.buildingDefs)
            && !ends.some((id) => DEPOT_TYPES.includes(id) || hasBuildingCapability(id, "dropoff", this.buildingDefs)));
    }

    /**
     * Where this building type may be put: near any own building; a substation also within a line of another source.
     * A farm (`buildDistance`) goes much further out, and nothing else can be built next to it in turn.
     * With `yardId`, the headquarters that built it, only the buildings of its own base count, except for what joins bases.
     * Rail stations get a 12-tile reach around friendly bases, and base-joining connectors may also sit near unpacked mines/rigs (B38).
     */
    footprintsNear(sideOrFaction, buildingType, yardId = null) {
        const side = this.resolveSide(sideOrFaction);
        const faction = this.factionOf(side);
        const { tileSize } = this.tileMap;
        const own = extractFriendlyBuildingFootprints(this.entities, side, tileSize, this.buildingDefs);
        let bases = own.filter((building) => this.buildingDefs.get(building.buildingType)?.buildMenu !== false
            && !this.buildingDefs.get(building.buildingType)?.buildDistance);
        const isConnector = this.joinsBases(buildingType);
        // A headquarters that is gone leaves what it built to every base
        const home = yardId === null || yardId === undefined || !this.yardsOf(side).some(({ id }) => id === yardId) || isConnector
            ? null : baseOfDepot(this.match, side, yardId);
        if (home) {
            const homeAt = this.homeBaseFinder(side);
            bases = bases.filter(({ tx, ty, width, height }) => homeAt((tx + width / 2) * tileSize, (ty + height / 2) * tileSize) === home);
        }
        const buildDistance = this.effectiveBuildDistance(this.buildingDefs.get(buildingType));
        if (buildDistance) return bases.map((building) => ({ ...building, buildRadiusTiles: buildDistance }));
        const isRailStation = canEndLine(buildingType, this.rules.lines?.railway?.ends || ["rail-station"], this.buildingDefs, faction);
        if (isRailStation) {
            bases = bases.map((building) => ({
                ...building,
                buildRadiusTiles: Math.max(building.buildRadiusTiles || 0, 12)
            }));
        }
        if (isConnector) {
            for (const entity of this.world.entities) {
                if (!entity?.active || entity.destroyed) continue;
                const mine = entity.getComponent(MobileMineComponent);
                const tr = entity.getComponent(TransformComponent);
                const owner = entity.getComponent("UnitComponent");
                if (!mine?.unpacked || !tr || (owner?.playerId ?? owner?.faction) !== side) continue;
                bases.push({
                    id: entity.id,
                    buildingType: mine.unitType,
                    tx: Math.floor(tr.x / tileSize),
                    ty: Math.floor(tr.y / tileSize),
                    width: 1,
                    height: 1,
                    buildRadiusTiles: 8
                });
            }
        }
        const reach = Object.values(this.rules.lines || {})
            .find((line) => !line.carries && canEndLine(buildingType, line.ends, this.buildingDefs, faction))?.maxTiles
            * upgradeEffects(this.match, side, this.rules).length;
        if (!reach) return bases;
        return bases.map((building) => (this.buildingDefs.get(building.buildingType)?.powerRange
            // Edge to edge is a little less than the middle to middle that a line is measured by
            ? { ...building, buildRadiusTiles: reach - 4 }
            : building));
    }

    /** Whether a building type may stand here. `yardId` is the headquarters that built it (see `footprintsNear`). */
    evaluate(faction, buildingType, tx, ty, yardId = null, facing = null) {
        return this.checkUnits(faction, buildingType, this.evaluateGround(faction, buildingType, tx, ty, yardId, null, facing));
    }

    /** The same without a look at the units there. `site` is the key of the waiting site that asks. */
    evaluateGround(faction, buildingType, tx, ty, yardId = null, site = null, facing = null, alsoNear = []) {
        const def = this.buildingDefs.get(buildingType);
        const side = this.resolveSide(faction);
        const ownerFaction = this.factionOf(side);
        if (isPartDefinition(def)) {
            return evaluatePartPlacement({
                world: this.world,
                tileMap: this.tileMap,
                side,
                faction: ownerFaction,
                buildingType,
                def,
                tx,
                ty,
                facing,
                buildingDefs: this.buildingDefs,
                site,
                friendlyBuildings: def.partEffects?.heliPads ? this.footprintsNear(faction, buildingType, yardId) : []
            });
        }
        const isGate = isGateDef(def);
        const turned = isGate ? Number(facing ?? 0) % 2 : null;
        const { width, height } = isGate ? gateFootprint(def, turned) : def;
        // A gate takes the place of the wall that stands there, and goes wherever that wall leads
        const wall = isGate ? this.wallUnder(side, buildingType, { tx, ty, width, height }) : null;
        const friendlyBuildings = [...this.footprintsNear(faction, buildingType, yardId), ...alsoNear, ...(wall?.near ?? [])];
        const ground = isCoastalBuilding(def)
            ? evaluateCoastalPlacement({
                tileMap: this.tileMap,
                tx,
                ty,
                def,
                facing,
                friendlyBuildings,
                buildRadiusTiles: this.effectiveBuildDistance(def) || DEFAULT_BUILD_RADIUS_TILES,
                site
            })
            : evaluateBuildingPlacement({
                tileMap: this.tileMap, tx, ty, width, height, friendlyBuildings, site, replaces: wall?.ids ?? null
            });
        if (isGate) ground.facing = turned;
        const check = this.refine(buildingType, friendlyBuildings, ground, side);
        return this.explainOtherBase(faction, buildingType, check, yardId);
    }

    /** Which way a gate fits the wall on or beside this tile (see `gateFacingAt`). */
    gateFacing(sideOrFaction, buildingType, tx, ty) {
        const side = this.resolveSide(sideOrFaction);
        const { family } = wallPieceOf(buildingType, this.factionOf(side), this.buildingDefs) ?? {};
        return gateFacingAt(this.wallGrid(side), family, tx, ty);
    }

    /** The own wall that a gate would replace: `ids` of its pieces on the footprint, and `near`, those on it and beside it. */
    wallUnder(side, buildingType, { tx, ty, width, height }) {
        const { family } = wallPieceOf(buildingType, this.factionOf(side), this.buildingDefs) ?? {};
        const ids = new Set();
        const near = [];
        for (const piece of this.wallGrid(side).pieces()) {
            if (piece.kind !== "wall" || piece.family !== family || piece.id === null) continue;
            const dx = Math.max(tx - piece.tx, piece.tx - (tx + width - 1), 0);
            const dy = Math.max(ty - piece.ty, piece.ty - (ty + height - 1), 0);
            if (Math.max(dx, dy) > 1) continue;
            near.push({ tx: piece.tx, ty: piece.ty, width: 1, height: 1, buildRadiusTiles: 1 });
            if (dx + dy === 0) ids.add(piece.id);
        }
        return { ids, near };
    }

    /** Take away the wall where a gate goes up. What it cost goes back to its base, less for a piece that was shot at. */
    replaceWall(side, buildingType, footprint) {
        for (const id of this.wallUnder(side, buildingType, footprint).ids) {
            const entity = this.world.getEntityById(id);
            const building = entity.getComponent(BuildingComponent);
            const { currentHealth, maxHealth } = entity.getComponent(HealthComponent) ?? { currentHealth: 1, maxHealth: 1 };
            const { x, y } = entity.getComponent(TransformComponent);
            atBase(this.match, side, baseAt(this.match, side, x, y), (stock) => {
                for (const [type, amount] of Object.entries(refundOf(building.costs, currentHealth / maxHealth))) addFactionResource(stock, side, type, amount);
            });
            entity.active = false;
        }
    }

    /** The ground units on a site. Tracks and pipes go under them, so there nobody is in the way. */
    unitsAt(buildingType, site) {
        if (this.buildingDefs.get(buildingType)?.blocksGround === false) return [];
        return unitsOnSite(this.pathfinding?.entities ?? this.world.entities, null, site, this.tileMap.tileSize);
    }

    /** Units that won't leave refuse the site, and `message` names the first. Those that can drive off don't. */
    checkUnits(sideOrFaction, buildingType, check) {
        if (!check.valid) return check;
        const side = this.resolveSide(sideOrFaction);
        const { tileSize } = this.tileMap;
        const refusing = unitsRefusingSite(this.unitsAt(buildingType, check.footprint), side, this);
        if (refusing.length === 0) return check;
        const { tx, ty } = check.footprint;
        return {
            ...check,
            valid: false,
            reason: PLACEMENT_REASONS.OCCUPIED_UNIT,
            message: inTheWayMessage(refusing[0], side, this),
            cells: check.cells.map((row, y) => row.map((free, x) => free
                && unitsOnSite(refusing, null, { tx: tx + x, ty: ty + y, width: 1, height: 1 }, tileSize).length === 0))
        };
    }

    /** Too far from its own base, but right at another one of the player: say that, or the refusal makes no sense. */
    explainOtherBase(faction, buildingType, check, yardId) {
        if (check.reason !== PLACEMENT_REASONS.TOO_FAR_FROM_BASE || yardId === null || yardId === undefined) return check;
        const friendlyBuildings = this.footprintsNear(faction, buildingType);
        return isNearFriendlyBuilding({ ...check.footprint, friendlyBuildings }) ? { ...check, reason: PLACEMENT_REASONS.OTHER_BASE } : check;
    }

    /** What the ground itself doesn't tell: tracks and pipes in the way, a refinery dock, or a far farm that no harvester can reach. */
    refine(buildingType, friendlyBuildings, check, side = null) {
        if (!check.valid) return check;
        const refused = (reason) => ({ ...check, valid: false, reason, cells: check.cells.map((row) => row.map(() => false)) });
        // Level 0 or a plateau, never a pit floor; back from a sheer drop unless it guards the rim (B39, Q90)
        const def = this.buildingDefs.get(buildingType);
        if (!isCoastalBuilding(def)) {
            const height = evaluateHeightRules({ tileMap: this.tileMap, footprint: check.footprint, guardsRim: guardsRim(buildingType, def) });
            if (height.reason !== PLACEMENT_REASONS.OK) {
                return { ...check, valid: false, reason: height.reason, cells: check.cells.map((row, y) => row.map((free, x) => free && height.cells[y][x])) };
            }
        }
        if (this.isOnLine(check.footprint)) return refused(PLACEMENT_REASONS.OCCUPIED_BUILDING);
        if (this.buildingDefs.get(buildingType)?.blocksGround !== false) {
            const dock = overlappingRefineryDock(check.footprint, this.entities, this.tileMap.tileSize);
            if (dock) {
                const { tx, ty } = check.footprint;
                const cells = check.cells.map((row, dy) => row.map((free, dx) => {
                    const gx = tx + dx;
                    const gy = ty + dy;
                    return free && !(gx >= dock.tx && gx < dock.tx + dock.width && gy >= dock.ty && gy < dock.ty + dock.height);
                }));
                return { ...check, valid: false, reason: PLACEMENT_REASONS.OCCUPIED_DOCK, cells };
            }
        }
        if (this.buildingDefs.get(buildingType).buildDistance) {
            const driveTarget = check.landTiles?.length ? this.landBoundsOf(check.landTiles) : check.footprint;
            if (!this.canDriveTo(driveTarget, friendlyBuildings, side)) {
                return refused(PLACEMENT_REASONS.NO_WAY_FROM_BASE);
            }
        }
        return check;
    }

    landBoundsOf(tiles) {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const { tx, ty } of tiles) {
            if (tx < minX) minX = tx;
            if (ty < minY) minY = ty;
            if (tx > maxX) maxX = tx;
            if (ty > maxY) maxY = ty;
        }
        return { tx: minX, ty: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
    }

    /** Whether a harvester gets from a depot to this spot. Right beside the base nobody asks. */
    canDriveTo(spot, friendlyBuildings, side = null) {
        const beside = friendlyBuildings.map(({ buildRadiusTiles, ...building }) => building);
        const depots = friendlyBuildings.filter(({ buildingType }) => DEPOT_TYPES.includes(buildingType) || hasBuildingCapability(buildingType, "dropoff", this.buildingDefs));
        if (!this.pathfinding?.nav || depots.length === 0 || isNearFriendlyBuilding({ ...spot, friendlyBuildings: beside })) return true;
        const { nav } = this.pathfinding;
        const roads = nav.layer(side && nav.hasGatesFor(side) ? gateClassFor("wheeled", side) : "wheeled", 1);
        const areasRound = ({ tx, ty, width, height }) => {
            const areas = new Set();
            for (let y = ty - 1; y <= ty + height; y++) {
                for (let x = tx - 1; x <= tx + width; x++) {
                    const inside = x >= tx && x < tx + width && y >= ty && y < ty + height;
                    if (!inside && this.tileMap.inBounds(x, y)) areas.add(roads.componentOf(this.tileMap.index(x, y)));
                }
            }
            areas.delete(-1);
            return areas;
        };
        const here = areasRound(spot);
        return depots.some((depot) => [...areasRound(depot)].some((area) => here.has(area)));
    }

    /** Tracks and pipes don't block vehicles, but nothing can be built on them. */
    isOnLine({ tx, ty, width, height }) {
        const inside = (x, y) => x >= tx && y >= ty && x < tx + width && y < ty + height;
        const { tileSize } = this.tileMap;
        return this.sidesOfMatch().some((faction) => linesOf(this.world, faction).some((line) => {
            if (!this.rules.lines[line.kind]?.carries) return false;
            const ends = [line.from, line.to].map((id) => this.world.getEntityById(id)?.getComponent(TransformComponent));
            const points = [ends[0] && { x: ends[0].x / tileSize, y: ends[0].y / tileSize }, ...line.tiles.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 })),
                ends[1] && { x: ends[1].x / tileSize, y: ends[1].y / tileSize }].filter(Boolean);
            return points.some((point, i) => i > 0 && crosses(points[i - 1], point, inside));
        }));
    }

    /** Did units not clear this very site a short while ago? Computer players then look for another. */
    failedLately(sideOrFaction, tx, ty) {
        const failed = this.match.construction[this.resolveSide(sideOrFaction)]?.failedSites ?? [];
        return failed.some((site) => site.tx === tx && site.ty === ty && this.world.simTimeMs - site.at < FAILED_SITE_MS);
    }

    planLine(sideOrFaction, { kind, fromId, toId, via, manual }) {
        const faction = this.resolveSide(sideOrFaction);
        const rule = this.rules.lines?.[kind];
        if (!rule) return { ok: false, reason: LINE_REASONS.WRONG_END, points: [] };
        const [a, b] = [fromId, toId].map((id) => this.world.getEntityById(id));
        return planLine({
            world: this.world, tileMap: this.tileMap, kind, rule, a, b, faction, via, manual,
            length: upgradeEffects(this.match, faction, this.rules).length,
            buildingDefs: this.buildingDefs,
            isHeld: this.heldTiles(faction, rule)
        });
    }

    /** `(tx, ty) => boolean`: does a unit that won't leave stand where a post of this kind of line would go? */
    heldTiles(side, rule) {
        if (this.buildingDefs.get(rule.post)?.blocksGround === false) return () => false;
        const units = [...(this.pathfinding?.entities ?? this.world.entities)].filter((entity) => entity.hasComponent(MovementComponent));
        const refusing = unitsRefusingSite(units, side, this);
        const { tileSize } = this.tileMap;
        return (tx, ty) => unitsOnSite(refusing, null, { tx, ty, width: 1, height: 1 }, tileSize).length > 0;
    }

    refuse(faction, reason) {
        this.onRefused?.(faction, BUILD_MESSAGES[reason] || reason);
        return false;
    }

    /** Take a command's event (see executeCommand). Returns whether it was carried out. */
    handleCommand({ type, playerId: rawSide, ...order }) {
        if (!this.isKnownSide(rawSide)) return false;
        const faction = this.resolveSide(rawSide);
        if (type === COMMAND_TYPES.BUILD) {
            return order.category === "unit"
                ? this.startUnit(faction, order.itemId, order.buildingId)
                : this.startBuilding(faction, order.itemId, order.category, order.buildingId);
        }
        if (type === COMMAND_TYPES.CANCEL_BUILD) return this.cancelBuilding(faction, order.itemId, order.buildingId);
        if (type === COMMAND_TYPES.PLACE_BUILDING) {
            if (Array.isArray(order.placements) && order.placements.length > 0) {
                let placedCount = 0;
                let extraNeeded = 0;
                const yard = this.yardOf(faction);
                this.syncReadyEntries(faction, yard);
                for (const p of order.placements) {
                    const hasReady = yard.readyEntries.some((entry) => entry.itemId === order.buildingType && (order.buildingId === undefined || order.buildingId === null || entry.payer === order.buildingId));
                    if (hasReady) {
                        if (this.placeBuilding(faction, order.buildingType, p.tileX, p.tileY, order.buildingId, p.facing ?? order.facing ?? null)) {
                            placedCount++;
                        }
                    } else {
                        const check = this.evaluate(faction, order.buildingType, p.tileX, p.tileY, order.buildingId, p.facing ?? order.facing ?? null);
                        if (check.valid) extraNeeded++;
                    }
                }
                if (placedCount > 0 && extraNeeded > 0) {
                    for (let i = 0; i < extraNeeded; i++) {
                        this.startBuilding(faction, order.buildingType, "building", order.buildingId ?? null);
                    }
                }
                return placedCount > 0;
            }
            return this.placeBuilding(faction, order.buildingType, order.tileX, order.tileY, order.buildingId, order.facing ?? null);
        }
        if (type === COMMAND_TYPES.PLACE_WALL_SPAN) return this.placeWallSpan(faction, order);
        if (type === COMMAND_TYPES.BUILD_LINE) return this.buildLine(faction, order);
        if (type === COMMAND_TYPES.UPGRADE_BUILDING) return this.upgradeFarm(faction, order.entityId);
        if (type === COMMAND_TYPES.DIG_DEEPER) return this.digDeeper(faction, order.entityId);
        if (type === COMMAND_TYPES.CLOSE_MINE) return this.closeMine(faction, order.entityId);
        if (type === COMMAND_TYPES.SET_LINE) return this.setLine(faction, order);
        if (type === COMMAND_TYPES.RESEARCH_TIER) return this.startTierResearch(faction, order.tier ?? null, order.buildingId ?? null);
        if (type === COMMAND_TYPES.CANCEL_RESEARCH) return this.cancelTierResearch(faction, order.buildingId ?? null);
        return false;
    }

    /** `yardId` is the headquarters that builds it and whose base pays; without it the oldest one does. */
    startBuilding(faction, itemId, category = "building", yardId = null) {
        const yards = this.yardsOf(faction);
        if (yards.length === 0) return this.refuse(faction, "no-headquarters");
        const isUpgrade = category === "upgrade";
        const option = (isUpgrade ? this.upgradeOptionsOf(faction) : this.optionsOf(faction)).find(({ id }) => id === itemId);
        if (!option) return false;
        if (option.heroLimitReached) {
            return this.refuse(faction, "Only one hero can be fielded at a time.");
        }
        if (!option.unlocked) {
            if (option.missing.length > 0) {
                const ownerFaction = this.factionOf(faction);
                const names = option.missing.map((id) => {
                    const resolved = resolveForFaction(id, "buildings", ownerFaction, this.buildingDefs) || id;
                    return this.buildingDefs.get(resolved)?.name || id;
                });
                return this.refuse(faction, `Build first: ${names.join(", ")}.`);
            }
            return this.refuse(faction, `Research Tier ${option.missingTier} first.`);
        }
        const { queue } = this.yardOf(faction);
        const { id: payer } = yards.find(({ id }) => id === yardId) ?? yards[0];
        if (isUpgrade && queue.items.some((entry) => entry.itemId === itemId)) return false;
        const def = this.itemOf(itemId);
        return queue.enqueue({
            itemId,
            category,
            payer,
            costs: def.costs,
            buildTimeMs: this.match.instantBuild ? 1 : buildTimeMs(def)
        }).ok;
    }

    /** Queue a unit from `faction`'s own roster at a matching producer building. */
    startUnit(faction, itemId, producerId = null) {
        const option = this.unitOptionsOf(faction, producerId).find(({ id }) => id === itemId);
        if (!option) return false;
        if (option.heroLimitReached) {
            return this.refuse(faction, "Only one hero can be fielded at a time.");
        }
        if (!option.unlocked) {
            if (option.partReason) return this.refuse(faction, option.partReason);
            if (option.missing.length > 0) {
                const ownerFaction = this.factionOf(faction);
                const names = option.missing.map((id) => {
                    const resolved = resolveForFaction(id, "buildings", ownerFaction, this.buildingDefs) || id;
                    return this.buildingDefs.get(resolved)?.name || id;
                });
                return this.refuse(faction, `Build first: ${names.join(", ")}.`);
            }
            return this.refuse(faction, `Research Tier ${option.missingTier} first.`);
        }
        const def = this.unitDefs.get(itemId);
        const capability = producerCapabilityForUnit(def);
        const producers = this.producersOf(faction, capability);
        if (producers.length === 0) return this.refuse(faction, "no-producer");
        const queue = this.unitQueueOf(faction, capability);
        const producerIds = producers.map(({ id }) => id);
        const payer = producerId !== null && producerId !== undefined && producerIds.includes(producerId)
            ? producerId
            : queue.freeProducer(producerIds);
        const producerEntity = producers.find(({ id }) => id === payer) ?? producers[0];
        const at = producerEntity?.getComponent(TransformComponent);
        return queue.enqueue({
            itemId,
            category: "unit",
            payer,
            payerX: at?.x ?? null,
            payerY: at?.y ?? null,
            costs: def.costs,
            buildTimeMs: this.match.instantBuild ? 1 : buildTimeMs(def)
        }).ok;
    }

    /** With `buildingId` cancels from that headquarters or unit producer first, then falls back to ready buildings. */
    cancelBuilding(faction, itemId, buildingId = null) {
        const yard = this.yardOf(faction);
        const yardLine = buildingId === null || buildingId === undefined ? undefined : this.lineOf(faction, buildingId);
        const cancelFromQueue = (entry) => {
            if (!entry?.paidByBase?.length) return false;
            refundAcrossBases(this.match, faction, entry.paidByBase, this.payingBase(faction, entry));
            for (const id of RESOURCE_IDS) entry.build.paid[id] = 0;
            entry.paidByBase = [];
            return true;
        };
        if (yardLine !== undefined || yard.queue.items.length > 0) {
            const search = yardLine ?? yard.queue.items;
            const queuedIdx = yard.queue.items.findLastIndex((e) => e.itemId === itemId && search.includes(e));
            if (queuedIdx >= 0) {
                const [entry] = yard.queue.items.splice(queuedIdx, 1);
                if (!cancelFromQueue(entry)) {
                    const refundFrom = entry.category === "building" && this.joinsBases(entry.itemId)
                        ? (match, item, pay) => atBase(match, faction, this.payingBase(faction, item), pay)
                        : this.payFrom(faction);
                    refundFrom(this.match, entry, (stock) => cancelStagedBuild(stock, entry.build));
                }
                return true;
            }
        }
        const unitDef = this.unitDefs?.get(itemId);
        if (unitDef) {
            const capability = producerCapabilityForUnit(unitDef);
            const unitLine = buildingId === null || buildingId === undefined ? undefined : this.unitLineOf(faction, capability, buildingId);
            return this.unitQueueOf(faction, capability)
                .cancel(this.match, itemId, this.payFrom(faction), unitLine).ok;
        }
        this.syncReadyEntries(faction, yard);
        let readyIndex = -1;
        if (buildingId !== null && buildingId !== undefined) {
            for (let i = yard.readyEntries.length - 1; i >= 0; i--) {
                if (yard.readyEntries[i].itemId === itemId && yard.readyEntries[i].payer === buildingId) {
                    readyIndex = i;
                    break;
                }
            }
        }
        if (readyIndex < 0) {
            for (let i = yard.readyEntries.length - 1; i >= 0; i--) {
                if (yard.readyEntries[i].itemId === itemId) {
                    readyIndex = i;
                    break;
                }
            }
        }
        let entry;
        if (readyIndex >= 0) {
            yard.ready.splice(readyIndex, 1);
            [entry] = yard.readyEntries.splice(readyIndex, 1);
        } else {
            const siteIndex = (yard.sites ?? []).findLastIndex((site) => site.itemId === itemId);
            if (siteIndex < 0) return false;
            [entry] = yard.sites.splice(siteIndex, 1);
            this.reserveSites();
        }
        if (entry.paidByBase?.length) {
            refundAcrossBases(this.match, faction, entry.paidByBase, this.payingBase(faction, entry));
        } else {
            const paid = normalizeCost(entry.paid);
            const refundFrom = this.joinsBases(entry.itemId)
                ? (match, item, pay) => atBase(match, faction, this.payingBase(faction, item), pay)
                : this.payFrom(faction);
            refundFrom(this.match, entry, (stock) => cancelStagedBuild(stock, { faction, paid }));
        }
        return true;
    }

    /** Put down a finished building: the one that headquarters `yardId` made, else the first one that may stand here. */
    placeBuilding(faction, buildingType, tx, ty, yardId = null, facing = null) {
        const yard = this.yardOf(faction);
        this.syncReadyEntries(faction, yard);
        const { ready, readyEntries } = yard;
        if (!Number.isInteger(tx) || !Number.isInteger(ty)) return false;
        const named = yardId !== null && yardId !== undefined;
        let refusal = null;
        for (const [index, { itemId, payer, paid, paidByBase }] of readyEntries.entries()) {
            if (itemId !== buildingType || (named && payer !== yardId)) continue;
            const check = this.evaluate(faction, buildingType, tx, ty, payer, facing);
            if (!check.valid) {
                refusal ??= check.message ?? check.reason;
                continue;
            }
            ready.splice(index, 1);
            readyEntries.splice(index, 1);
            const meta = {
                ...check.footprint,
                ...(Number.isInteger(check.facing) ? { facing: check.facing } : {}),
                ...(check.targetParentId ? { targetParentId: check.targetParentId } : {})
            };
            if (this.unitsAt(buildingType, check.footprint).length === 0) {
                const entity = this.putUp(buildingType, faction, meta);
                this.progress?.start(entity);
            } else {
                (yard.sites ??= []).push({
                    itemId,
                    payer,
                    paid,
                    ...(paidByBase?.length ? { paidByBase } : {}),
                    ...meta,
                    since: this.world.simTimeMs
                });
                this.reserveSites();
            }
            return true;
        }
        return refusal ? this.refuse(faction, refusal) : false;
    }

    // ---- walls ----------------------------------------------------------------

    /** What `side` has that a wall can join, the pieces that still wait for units to leave included. */
    wallGrid(sideOrFaction) {
        const side = this.resolveSide(sideOrFaction);
        const faction = this.factionOf(side);
        const grid = wallGridOf(this.entities, { side, faction, buildingDefs: this.buildingDefs, tileSize: this.tileMap.tileSize });
        for (const { itemId, tx, ty, width = 1, height = 1 } of this.match.construction[side]?.sites ?? []) {
            const piece = wallPieceOf(itemId, faction, this.buildingDefs);
            if (piece) grid.add({ ...piece, id: null, tx, ty, width, height });
        }
        return grid;
    }

    /**
     * What a stretch of wall to `tx, ty` would be: its pieces, its price, and whether it may be built (B06, B35).
     * It starts at the own wall, gate or gun on `from`. Without one the new piece joins the one post that is closest,
     * unless it is to stand alone. The preview and the order both ask here.
     */
    planWall(sideOrFaction, buildingType, tx, ty, { from = null, standalone = false, yardId = null, assumed = [] } = {}) {
        const side = this.resolveSide(sideOrFaction);
        const def = this.buildingDefs.get(buildingType);
        const { kind, family } = wallPieceOf(buildingType, this.factionOf(side), this.buildingDefs) ?? {};
        if (kind !== "wall") return null;
        const grid = this.wallGrid(side);
        for (const piece of assumed) if (!grid.at(piece.tx, piece.ty)) grid.add(piece); // ordered, and about to stand
        const maxTiles = def.effects?.maxWallSpanTiles ?? MAX_WALL_SPAN_TILES;
        const target = { tx, ty };
        const ready = this.readyWallIndex(side, buildingType, yardId) >= 0;
        // Each piece stands next to the one before, so a wall may lead out of the area around the base
        const check = (x, y, index) => {
            const near = index > 0 || from ? [{ tx: x, ty: y, width: 1, height: 1, buildRadiusTiles: 1 }] : [];
            return this.checkUnits(side, buildingType, this.evaluateGround(side, buildingType, x, y, yardId, null, null, near));
        };
        let start = from ? grid.at(from.tx, from.ty) : null;
        if (from && !start) return { valid: false, reason: WALL_REASONS.NO_START, pieces: [], costs: {}, length: 0, maxTiles, from: null, closes: [] };
        const neighbours = extractFriendlyBuildingFootprints(this.entities, side, this.tileMap.tileSize, this.buildingDefs);
        const closedBy = (tiles) => waysOutClosedBy(this.pathfinding?.nav, tiles.map((tile) => ({ width: 1, height: 1, ...tile })), neighbours, this.buildingDefs, side);
        if (!from && !standalone) {
            start = closestPost(grid, family, target, {
                maxTiles,
                isClear: (way) => way.length > 0 && way.every((tile) => !grid.at(tile.tx, tile.ty) && check(tile.tx, tile.ty, 1).valid)
            });
            // It never shuts a factory in by itself
            if (start && closedBy([...planWallSpan({ grid, family, target, from: start, check, maxTiles }).pieces]).length > 0) start = null;
        }
        const plan = planWallSpan({ grid, family, target, from: start, check, maxTiles });
        const { sectionCosts, cornerPostCosts } = def.effects ?? {};
        const costs = {};
        for (const piece of plan.pieces) {
            if (!piece.isNew) continue;
            piece.fromQueue = piece.role === "post" && ready;
            piece.costs = normalizeCost((piece.role === "section" ? sectionCosts : cornerPostCosts) ?? def.costs);
            if (piece.fromQueue) continue;
            for (const [id, amount] of Object.entries(piece.costs)) if (amount > 0) costs[id] = (costs[id] ?? 0) + amount;
        }
        const closes = plan.valid ? closedBy(plan.pieces.filter(({ isNew }) => isNew)) : [];
        return { ...plan, reason: BUILD_MESSAGES[plan.reason] ?? plan.reason, costs, maxTiles, from: start, closes, missing: this.missingAt(side, yardId, costs) };
    }

    /** The place in `readyEntries` of a finished piece of wall, or -1. */
    readyWallIndex(side, buildingType, yardId = null) {
        const yard = this.match.construction[side] && this.yardOf(side);
        if (!yard) return -1;
        this.syncReadyEntries(side, yard);
        return yard.readyEntries.findIndex(({ itemId, payer }) => itemId === buildingType && (yardId === null || yardId === undefined || payer === yardId));
    }

    /** What the base of headquarters `yardId` lacks to pay `costs`: `{ resource: amount }`, or null if it can. */
    missingAt(side, yardId, costs) {
        const base = this.payingBase(side, { payer: yardId });
        const goods = base ? { ...getFactionResources(this.match, side), ...Object.fromEntries(Object.entries(base.goods).filter(([id]) => !id.endsWith("-energy"))) }
            : getFactionResources(this.match, side);
        const short = Object.entries(costs).map(([id, amount]) => [id, amount - (goods[id] ?? 0)]).filter(([, amount]) => amount > 0);
        return short.length > 0 ? Object.fromEntries(short) : null;
    }

    /** Build a stretch of wall (`planWall`). The pieces rise one after the other, away from where it started. */
    placeWallSpan(sideOrFaction, { buildingType, tileX, tileY, fromX = null, fromY = null, standalone = false, buildingId = null }) {
        const side = this.resolveSide(sideOrFaction);
        if (this.yardsOf(side).length === 0) return this.refuse(side, "no-headquarters");
        const from = Number.isInteger(fromX) && Number.isInteger(fromY) ? { tx: fromX, ty: fromY } : null;
        const plan = this.planWall(side, buildingType, tileX, tileY, { from, standalone, yardId: buildingId });
        if (!plan) return false;
        if (!plan.valid) return this.refuse(side, plan.reason);
        const readyIndex = this.readyWallIndex(side, buildingType, buildingId);
        if (readyIndex < 0 && !(from && this.optionsOf(side).some(({ id, unlocked }) => id === buildingType && unlocked))) return false;
        if (plan.missing) {
            const short = Object.entries(plan.missing).map(([id, amount]) => `${Math.ceil(amount)} ${getResourceDisplayName(id).toLowerCase()}`);
            return this.refuse(side, `This wall needs ${short.join(" and ")} more at this base.`);
        }
        const base = this.payingBase(side, { payer: buildingId });
        if (Object.keys(plan.costs).length > 0 && !atBase(this.match, side, base, (stock) => spendFactionResources(stock, side, plan.costs))) return false;
        const yard = this.yardOf(side);
        const fresh = plan.pieces.filter(({ isNew }) => isNew);
        for (const [i, { tx, ty, fromQueue, costs }] of fresh.entries()) {
            let entry = { itemId: buildingType, payer: buildingId ?? this.yardsOf(side)[0].id, paid: costs, section: true };
            if (fromQueue) {
                yard.ready.splice(readyIndex, 1);
                [entry] = yard.readyEntries.splice(readyIndex, 1);
            }
            const place = { tx, ty, width: 1, height: 1 };
            if (this.unitsAt(buildingType, place).length > 0) {
                (yard.sites ??= []).push({ ...entry, ...place, since: this.world.simTimeMs });
                continue;
            }
            const building = this.putUp(buildingType, side, place).getComponent(BuildingComponent);
            building.costs = { ...costs }; // selling gives back a share of what it cost
            if (!this.progress) continue;
            building.constructing = true;
            building.constructionProgress = -i * WALL_STAGGER; // below 0 it waits for its turn
        }
        this.reserveSites();
        return true;
    }

    refundWallPiece(side, { paid, payer }) {
        atBase(this.match, side, this.payingBase(side, { payer }), (stock) => {
            for (const [id, amount] of Object.entries(paid)) if (amount > 0) addFactionResource(stock, side, id, amount);
        });
    }

    // ---- sites that wait for units to leave ---------------------------------

    siteKey(side, { tx, ty }) {
        return `${side}:${tx},${ty}`;
    }

    /** Nobody plans a way across a waiting site. */
    reserveSites() {
        const sites = new Map();
        for (const side of this.sidesOfMatch()) {
            for (const site of this.match.construction[side]?.sites ?? []) sites.set(this.siteKey(side, site), site);
        }
        reserveSites(this.tileMap, this.pathfinding, "building", sites);
    }

    /** Start on the sites that are free now, and send away who still stands on the others. After a while the building goes back in the list. */
    clearSites(side) {
        const yard = this.yardOf(side);
        const now = this.world.simTimeMs;
        for (const site of [...yard.sites]) {
            const { itemId, payer, paid, paidByBase, tx, ty, since, facing = null } = site;
            const units = this.unitsAt(itemId, site);
            // A piece of wall was checked with the stretch it belongs to, which may lead out of the base
            const near = wallPieceOf(itemId, this.factionOf(side), this.buildingDefs)?.kind === "wall" ? [{ tx, ty, width: 1, height: 1, buildRadiusTiles: 1 }] : [];
            const ground = this.evaluateGround(side, itemId, tx, ty, payer, this.siteKey(side, site), facing, near);
            const waiting = ground.valid && units.length > 0;
            if (waiting && now - since <= SITE_CLEAR_TIME * 1000) {
                sendOffSite(units, side, this);
                continue;
            }
            yard.sites.splice(yard.sites.indexOf(site), 1);
            if (ground.valid && !waiting) {
                const entity = this.putUp(itemId, side, site);
                if (site.section) entity.getComponent(BuildingComponent).costs = { ...paid };
                this.progress?.start(entity);
                continue;
            }
            if (site.section) this.refundWallPiece(side, site);
            else {
                yard.ready.push(itemId);
                yard.readyEntries.push({
                    itemId,
                    payer,
                    paid,
                    ...(paidByBase?.length ? { paidByBase } : {})
                });
            }
            if (waiting) {
                yard.failedSites = [...(yard.failedSites ?? []).filter(({ at }) => now - at < FAILED_SITE_MS), { tx, ty, at: now }];
            }
            // Enemies first: they are what the builder found there
            const [unit] = [...unitsRefusingSite(units, side, this), ...units];
            this.refuse(side, waiting ? inTheWayMessage(unit, side, this) : ground.reason);
        }
        this.reserveSites();
    }

    /** The map grew: the waiting sites lie `shift` further. */
    shiftPosition({ dx, dy }) {
        for (const side of this.sidesOfMatch()) {
            const { sites = [], failedSites = [] } = this.match.construction[side] ?? {};
            for (const site of [...sites, ...failedSites]) {
                site.tx += dx;
                site.ty += dy;
            }
        }
    }

    putUp(buildingType, faction, { tx, ty, width, height, facing = null, targetParentId = null }) {
        const { tileSize } = this.tileMap;
        this.tileMap?.ground?.clearRect(tx, ty, width, height);
        const isGate = isGateDef(this.buildingDefs.get(buildingType));
        if (isGate) {
            this.replaceWall(this.resolveSide(faction), buildingType, { tx, ty, width, height });
            facing = Number(height > width);
        }
        const options = Number.isInteger(facing) ? { facing } : undefined;
        const entity = this.entityFactory.createBuilding(
            buildingType, (tx + width / 2) * tileSize, (ty + height / 2) * tileSize, faction, options
        );
        const def = this.buildingDefs.get(buildingType) ?? {};
        const comp = entity?.getComponent?.(BuildingComponent);
        if (comp) {
            comp.footprintWidth = width * tileSize;
            comp.footprintHeight = height * tileSize;
            if (Number.isInteger(facing) && !isGate) { // the footprint of a gate says which way it stands
                comp.coastFacing = facing;
                comp.facing = facing;
            }
            if (targetParentId !== null && targetParentId !== undefined) comp.attachedToId = targetParentId;
            if (def.bringsUnit) comp.unitToBring = def.bringsUnit;
            const isDeck = def.deck || hasBuildingCapability(buildingType, "pier", this.buildingDefs) || buildingType === "pier-berth" || buildingType === "container-quay";
            if (isDeck) {
                markPierDeck(this.tileMap, entity.id, { tx, ty, width, height });
            } else if (isCoastalBuilding(def) || buildingType === "slipway-piece") {
                this.tileMap?.setBuildingOccupancy?.(entity.id, tx, ty, width, height);
            }
            if (this.tileMap && (isCoastalBuilding(def) || buildingType === "slipway-piece" || isDeck)) {
                const rect = { x0: tx, y0: ty, x1: tx + width - 1, y1: ty + height - 1 };
                this.pathfinding?.footprints?.set?.(entity.id, rect);
                this.pathfinding?.groundChanged?.(rect);
            }
            recomputeBuildingPartGroups(this.world, this.buildingDefs, tileSize);
        }
        return entity;
    }

    /** Re-open coastal or deck tiles when a building is removed, sold, or destroyed. */
    clearPartFootprint(entity) {
        if (!entity || !this.tileMap) return;
        const b = entity.getComponent?.(BuildingComponent);
        const t = entity.getComponent?.(TransformComponent);
        if (!b || !t) return;
        const def = this.buildingDefs.get(b.buildingType) ?? {};
        const { tileSize } = this.tileMap;
        const width = Math.max(1, Math.round((b.footprintWidth || tileSize) / tileSize));
        const height = Math.max(1, Math.round((b.footprintHeight || tileSize) / tileSize));
        const tx = Math.round(t.x / tileSize - width / 2);
        const ty = Math.round(t.y / tileSize - height / 2);
        if (def.deck || hasBuildingCapability(b.buildingType, "pier", this.buildingDefs) || b.buildingType === "pier-berth" || b.buildingType === "container-quay" || isCoastalBuilding(def) || b.buildingType === "slipway-piece") {
            clearCoastalStructure(this.tileMap, entity.id, { tx, ty, width, height });
        }
        recomputeBuildingPartGroups(this.world, this.buildingDefs, tileSize);
    }

    /** The free unit of each new building that stands complete, such as a refinery's harvester. Without room to come out it waits. */
    bringUnits() {
        for (const entity of this.entities) {
            const building = entity.getComponent(BuildingComponent);
            if (!building.unitToBring || building.constructing || !entity.active || entity.getComponent(HealthComponent)?.isDead) continue;
            if (this.trySpawnProducedUnit(building.playerId ?? building.faction, building.unitToBring, entity, { applyRally: false })) building.unitToBring = null;
        }
    }

    /** Power state for a unit producer building (stops at 0 speed when unpowered). */
    producerPowerStatus(entity) {
        const building = entity?.getComponent(BuildingComponent);
        if (!entity || !building) return { online: false, speed: 0, message: "Paused: no power" };
        if (this.power) {
            const status = this.power.statusOf(entity);
            if (!status.online || building.powered === false) {
                return { online: false, speed: 0, message: "Paused: no power" };
            }
            return { online: true, speed: Math.max(0, Number(status.speed) || 1), message: "" };
        }
        if (building.powered === false) return { online: false, speed: 0, message: "Paused: no power" };
        return { online: true, speed: 1, message: "" };
    }

    /** Cancel and fully refund queued units belonging to destroyed or selling producers. */
    refundLostUnitProducers(faction) {
        const queues = this.match.construction[faction]?.unitQueues;
        if (!queues) return;
        for (const capability of Object.keys(queues)) {
            const unitQueue = this.unitQueueOf(faction, capability);
            if (unitQueue.length === 0) continue;
            if (!unitQueue.items.some((entry) => entry.payer !== null && entry.payer !== undefined)) continue;
            const standingIds = new Set(this.producersOf(faction, capability).map(({ id }) => id));
            const kept = [];
            for (const entry of unitQueue.items) {
                if (entry.payer !== null && entry.payer !== undefined && !standingIds.has(entry.payer)) {
                    this.payFrom(faction)(this.match, entry, (stock) => cancelStagedBuild(stock, entry.build));
                } else {
                    kept.push(entry);
                }
            }
            unitQueue.items = kept;
        }
    }

    /** Try to spawn a finished unit beside its producer (or parked on its airfield). Returns null when blocked. */
    trySpawnProducedUnit(faction, itemId, producer, { applyRally = true } = {}) {
        const def = this.unitDefs.get(itemId);
        const tileSize = this.tileMap?.tileSize || 48;
        let spot = null;
        let place = null;
        const at = producer?.getComponent(TransformComponent);
        const building = producer?.getComponent(BuildingComponent);
        const isAir = def && movementClassOf(def) === "air";
        const isNaval = def && movementClassOf(def) === "naval";
        if (at && building) {
            const width = Math.max(1, Math.round((building.footprintWidth || tileSize) / tileSize));
            const height = Math.max(1, Math.round((building.footprintHeight || tileSize) / tileSize));
            const tx = Math.round(at.x / tileSize - width / 2);
            const ty = Math.round(at.y / tileSize - height / 2);
            if (isAir) {
                place = freePlaceFor(this.world, producer, itemId, { buildingDefs: this.buildingDefs, tileSize });
                // Out of the door of the airfield: to a hangar it taxies (B21)
                if (place) spot = place.kind === PLACE_KINDS.HANGAR ? { x: at.x, y: at.y } : { x: place.x, y: place.y };
                if (!spot) return null;
            } else if (isNaval && this.tileMap && def) {
                const slip = producer ? getEffectiveSlipwayLength(this.world, producer, this.buildingDefs, tileSize) : null;
                spot = findWaterExitSpot({
                    tileMap: this.tileMap,
                    nav: this.pathfinding?.nav ?? null,
                    yardFootprint: { tx, ty, width, height },
                    extraFootprints: slip?.extraExitFootprints ?? [],
                    movement: { movementClass: "naval", navWidth: navWidthOf(def) },
                    entities: this.world.entities
                });
                if (!spot) return null;
            } else if (this.pathfinding?.nav && def) {
                spot = findUnitExit({
                    nav: this.pathfinding.nav,
                    building: { tx, ty, width, height },
                    movement: { movementClass: movementClassOf(def), navWidth: navWidthOf(def) },
                    entities: this.world.entities,
                    avoidZones: this.pathfinding.getActiveKnotZones?.(faction) ?? []
                });
                if (!spot) return null;
            } else {
                spot = { x: at.x, y: at.y + (building.footprintHeight || tileSize) / 2 + tileSize * 0.75 };
            }
        } else {
            spot = { x: tileSize, y: tileSize };
        }
        const localSide = this.playerId ?? this.playerFaction;
        const unit = localSide === faction && this.entityFactory.createPlayerUnit
            ? this.entityFactory.createPlayerUnit(itemId, spot.x, spot.y, faction)
            : this.entityFactory.createUnit(itemId, spot.x, spot.y, faction);
        if (unit && producer) {
            const unitComp = unit.getComponent("UnitComponent");
            if (unitComp) unitComp.newSinceMs = this.world?.simTimeMs ?? 0;
            if (isAir && unitComp) {
                unitComp.parkedAirfieldId = producer.id;
                if (place) unitComp.airPlace = { partId: place.partId, index: place.index };
            } else if (!isAir && !isNaval && unitComp) {
                unitComp.justBuiltAtMs = this.world?.simTimeMs ?? 0;
            }
        }
        if (unit && applyRally && producer) {
            applyRallyOrderToSpawnedUnit(unit, producer, {
                nav: this.pathfinding?.nav ?? null,
                entities: this.world.entities,
                tileSize
            });
        }
        return unit;
    }

    spawnProducedUnit(faction, itemId, producer, options) {
        return this.trySpawnProducedUnit(faction, itemId, producer, options);
    }

    buildLine(sideOrFaction, order) {
        const faction = this.resolveSide(sideOrFaction);
        const { kind } = order;
        const missing = this.rules.lines?.[kind] ? this.missingForLine(faction, kind) : [];
        if (missing.length > 0) {
            return this.refuse(faction, `Build first: ${missing.map((id) => this.buildingDefs.get(id)?.name || id).join(", ")}.`);
        }
        const plan = this.planLine(faction, order);
        if (!plan.ok) return this.refuse(faction, plan.reason);
        // Prefer the paying endpoint base (for a rig, the receiving base), then the other endpoint, then remaining bases (B38)
        const [first, second] = [order.fromId, order.toId].map((id) => this.world.getEntityById(id));
        const firstIsRig = isPumpingRig(first, this.rules.lines[kind]);
        const primaryPos = (firstIsRig ? second : first).getComponent(TransformComponent);
        const secondaryPos = (firstIsRig ? first : second).getComponent(TransformComponent);
        const primaryBase = baseAt(this.match, faction, primaryPos.x, primaryPos.y);
        const secondaryBase = secondaryPos ? baseAt(this.match, faction, secondaryPos.x, secondaryPos.y) : null;
        const paid = spendAcrossBases(this.match, faction, plan.costs, [primaryBase, secondaryBase]);
        if (!paid.ok) {
            const short = Object.entries(paid.missing || {}).filter(([, amount]) => amount > 0)
                .map(([id, amount]) => `${Math.ceil(amount)} ${getResourceDisplayName(id).toLowerCase()}`);
            return this.refuse(faction, `This line needs ${short.join(" and ")} more at this base.`);
        }
        for (const oldPost of plan.retiredPosts || []) {
            if (oldPost.getComponent(BuildingComponent)?.blocksGround) {
                this.tileMap.clearBuildingOccupancy(oldPost.id);
            }
            oldPost.active = false;
        }
        for (const { entity, index } of plan.reusedPosts || []) {
            const postComp = entity.getComponent(LinePostComponent);
            if (postComp) {
                postComp.index = index;
                postComp.tiles = plan.tiles;
            }
        }
        for (const { index, tx, ty } of plan.posts) {
            const post = this.putUp(this.rules.lines[kind].post, faction, { tx, ty, width: 1, height: 1 });
            post.addComponent(new LinePostComponent(kind, plan.from, plan.to, index, plan.tiles));
            this.world.refreshEntity(post);
        }
        // Posts that stood already learn where the new ones went
        const line = linesOf(this.world, faction).find(({ from, to, kind: k }) => k === kind && from === plan.from && to === plan.to);
        if (line) {
            for (const post of line.posts.values()) post.getComponent(LinePostComponent).tiles = plan.tiles;
        }
        if (this.power) this.power.dirty = true;
        return true;
    }

    setLine(sideOrFaction, { kind, fromId, toId, mode, stopped }) {
        const faction = this.resolveSide(sideOrFaction);
        const [from, to] = [Math.min(fromId, toId), Math.max(fromId, toId)];
        if (!linesOf(this.world, faction).some((line) => line.kind === kind && line.from === from && line.to === to)) return false;
        setLineOrder(this.match, faction, { kind, from, to }, { mode, stopped });
        return true;
    }

    /** A farm's next tier, paid by the base it stands in. */
    upgradeFarm(sideOrFaction, entityId) {
        const faction = this.resolveSide(sideOrFaction);
        const entity = this.world.getEntityById(entityId);
        const farm = entity?.getComponent(FarmComponent);
        const building = entity?.getComponent(BuildingComponent);
        if (!farm || (building?.playerId ?? building?.faction) !== faction || building.constructing) return false;
        const { x, y } = entity.getComponent(TransformComponent);
        const { ok, reason } = atBase(this.match, faction, baseAt(this.match, faction, x, y), (stock) => farm.upgrade(getFactionResources(stock, faction)));
        if (!ok) return reason === "insufficient-resources" && this.refuse(faction, "This base doesn't have the materials for that yet.");
        this.onFarmUpgraded?.(entity);
        return true;
    }

    /** A mine starts on its next level (EC46). The base beside it pays, or all of them where none is near. */
    digDeeper(sideOrFaction, entityId) {
        const side = this.resolveSide(sideOrFaction);
        const entity = this.world.getEntityById(entityId);
        const depths = this.world.mineDepthSystem;
        if (!entity?.active || sideOf(entity) !== side || !depths) return false;
        const next = depths.nextOf(entity);
        if (!next) return false;
        if (!this.researchedTiersOf(side).includes(next.tier)) return this.refuse(side, `Research Tier ${next.tier} first.`);
        const { x, y } = entity.getComponent(TransformComponent);
        const paid = atBase(this.match, side, baseAt(this.match, side, x, y), (stock) => spendFactionResources(stock, side, next.costs));
        if (!paid) return this.refuse(side, "There is not enough in stock to dig deeper yet.");
        return depths.start(entity);
    }

    /** Take an own mine down for good (EC91). */
    closeMine(sideOrFaction, entityId) {
        const side = this.resolveSide(sideOrFaction);
        const entity = this.world.getEntityById(entityId);
        if (!entity?.active || sideOf(entity) !== side) return false;
        return this.world.mineRecoverySystem?.close(entity) ?? false;
    }

    /** Posts whose line lost an end for good come down with it. */
    dropLooseLines(faction) {
        for (const line of linesOf(this.world, faction)) {
            if (line.from < 0) continue; // a mission's own track joins no stations
            if ([line.from, line.to].every((id) => this.world.getEntityById(id)?.active)) continue;
            for (const post of line.posts.values()) post.getComponent(HealthComponent).takeDamage(Infinity);
        }
    }

    /** Start researching the next tech tier at a standing headquarters (B10 / Q74). */
    startTierResearch(sideOrFaction, requestedTier = null, yardId = null) {
        const side = this.resolveSide(sideOrFaction);
        const yards = this.yardsOf(side);
        if (yards.length === 0) return this.refuse(side, "no-headquarters");
        if (this.researchOf(side)) return this.refuse(side, "Tier research is already running.");
        const next = this.nextResearchOf(side);
        if (!next) return false;
        if (requestedTier !== null && requestedTier !== undefined && requestedTier !== next.tier) {
            return this.refuse(side, `Research Tier ${next.tier} first.`);
        }
        if (!next.canStart) {
            const ownerFaction = this.factionOf(side);
            const names = next.missingBuildings.map((id) => {
                const resolved = resolveForFaction(id, "buildings", ownerFaction, this.buildingDefs) || id;
                return this.buildingDefs.get(resolved)?.name || id;
            });
            return this.refuse(side, `Build first: ${names.join(", ")}.`);
        }
        const hq = yards.find(({ id }) => id === yardId) ?? yards[0];
        const at = hq.getComponent(TransformComponent);
        const durationMs = this.match.instantBuild ? 1 : Math.max(1000, Math.round((next.seconds || 1) * 1000));
        const totalSteps = this.match.instantBuild ? 1 : researchStepCount(durationMs);
        const build = createStagedBuild({
            id: `${side}:tier:${next.tier}`,
            faction: side,
            cost: next.costs,
            totalSteps
        });
        this.match.tierResearch ??= {};
        this.match.tierResearch[side] = {
            id: `${side}:tier:${next.tier}`,
            tier: next.tier,
            hqId: hq.id,
            payer: hq.id,
            hqX: at?.x ?? null,
            hqY: at?.y ?? null,
            payerX: at?.x ?? null,
            payerY: at?.y ?? null,
            buildTimeMs: durationMs,
            progressMs: 0,
            build,
            paused: false,
            missingResource: null,
            missingLabel: null,
            pausedMessage: null
        };
        return true;
    }

    /** Stop active tier research; materials already paid stay paid so losing or cancelling an HQ never refunds consumed instalments. */
    cancelTierResearch(sideOrFaction, yardId = null) {
        const side = this.resolveSide(sideOrFaction);
        const research = this.researchOf(side);
        if (!research) return false;
        if (yardId !== null && yardId !== undefined && research.hqId !== yardId) return false;
        this.match.tierResearch[side] = null;
        return true;
    }

    /** Advance active tier research at its headquarters, paying bit by bit and stopping without refund if the headquarters falls. */
    updateTierResearch(sideOrFaction, dtMs) {
        const side = this.resolveSide(sideOrFaction);
        const research = this.researchOf(side);
        if (!research || dtMs <= 0) return;
        const hq = this.yardsOf(side).find(({ id }) => id === research.hqId);
        if (!hq) {
            this.match.tierResearch[side] = null;
            return;
        }
        const stepDurationMs = research.buildTimeMs / research.build.totalSteps;
        let remainingMs = dtMs;
        while (!research.build.completed) {
            const nextThresholdMs = research.build.completedSteps * stepDurationMs;
            if (research.progressMs + remainingMs + 1e-6 < nextThresholdMs) {
                research.progressMs += remainingMs;
                remainingMs = 0;
                break;
            }
            const stepResult = this.payFrom(side)(this.match, research, (stock) => advanceStagedBuild(stock, research.build));
            if (stepResult.status === "paused") {
                research.paused = true;
                research.missingResource = stepResult.missingResource;
                research.missingLabel = stepResult.missingLabel;
                research.pausedMessage = stepResult.pausedMessage;
                research.progressMs = Math.max(research.progressMs, nextThresholdMs);
                return;
            }
            research.paused = false;
            research.missingResource = null;
            research.missingLabel = null;
            research.pausedMessage = null;
        }
        if (research.build.completed) {
            const finishRemain = Math.max(0, research.buildTimeMs - research.progressMs);
            if (remainingMs + 1e-6 >= finishRemain) {
                this.markTierResearched(side, research.tier);
                this.onReady?.(side, `tier-${research.tier}`, "research");
            } else {
                research.progressMs += remainingMs;
            }
        }
    }

    /** Work speed factor for a building under current day/night lighting (1.0 when lit or daytime). */
    workLightSpeedOf(entity) {
        return workLightSpeedMultiplier(this.world, this.match, entity, {
            rules: this.rules?.dayNight,
            tileSize: this.tileMap?.tileSize || 48
        });
    }

    update(deltaTime) {
        if (this.world.tick % 15 === 0) {
            this.bringUnits();
            recomputeBuildingPartGroups(this.world, this.buildingDefs, this.tileMap?.tileSize || 48);
        }
        this.gates.update(this.entities, deltaTime);
        if (this.pathfinding?.nav && this.world.tick % TRAPPED_CHECK_TICKS === 0) freeTrappedUnits(this.tileMap, this.pathfinding);
        if (this.navalRepairs) {
            let hasNavalYard = this.navalRepairs.queues.size > 0;
            if (!hasNavalYard) {
                for (const e of this.entities) {
                    if (e.active && !e.destroyed && e.getComponent(BuildingComponent)?.buildingType === "naval-yard") {
                        hasNavalYard = true;
                        break;
                    }
                }
            }
            if (hasNavalYard) {
                this.navalRepairs.step(this.world, {
                    tileMap: this.tileMap,
                    match: this.match,
                    rules: this.rules,
                    unitDefs: this.unitDefs,
                    dt: deltaTime
                });
            }
        }
        for (const faction of this.sidesOfMatch()) {
            if (this.world.tick % 15 === 0) this.dropLooseLines(faction);
            const research = this.researchOf(faction);
            const researchHq = research?.hqId ? this.world.getEntityById(research.hqId) : null;
            this.updateTierResearch(faction, deltaTime * 1000 * (researchHq ? this.workLightSpeedOf(researchHq) : 1));
            if (!this.match.construction[faction]) continue;
            const yard = this.yardOf(faction);
            const { queue, ready } = yard;
            if (yard.sites?.length > 0) this.clearSites(faction);
            if (queue.length > 0) {
                const yardIds = this.yardsOf(faction).map(({ id }) => id);
                const { completed } = queue.update(deltaTime * 1000, this.match, yardIds, this.payFrom(faction), {
                    speedOf: (yardId) => this.workLightSpeedOf(this.world.getEntityById(yardId))
                });
                for (const { itemId, category, payer, build, paidByBase } of completed) {
                    if (category === "upgrade") {
                        addUpgrade(this.match, faction, itemId);
                        if (this.power) this.power.dirty = true;
                    } else {
                        this.syncReadyEntries(faction, yard);
                        ready.push(itemId);
                        yard.readyEntries.push({
                            itemId,
                            payer,
                            paid: normalizeCost(build?.paid || this.itemOf(itemId)?.costs),
                            ...(paidByBase?.length ? { paidByBase } : {})
                        });
                    }
                    this.onReady?.(faction, itemId, category);
                }
            }
            this.refundLostUnitProducers(faction);
            for (const capability of Object.keys(yard.unitQueues || {})) {
                const unitQueue = this.unitQueueOf(faction, capability);
                if (unitQueue.length === 0) continue;
                const producers = this.producersOf(faction, capability);
                const producerById = new Map(producers.map((p) => [p.id, p]));
                const producerIds = producers.map(({ id }) => id);
                if (producerIds.length === 0) continue;
                unitQueue.update(deltaTime * 1000, this.match, producerIds, this.payFrom(faction), {
                    speedOf: (producerId, line) => {
                        const producer = producerById.get(producerId);
                        const status = this.producerPowerStatus(producer);
                        if (!status.online) {
                            if (line[0]) {
                                line[0].paused = true;
                                line[0].pausedMessage = status.message;
                            }
                            return 0;
                        }
                        if (line[0]?.pausedMessage === "Paused: no power") {
                            line[0].paused = false;
                            line[0].pausedMessage = null;
                        }
                        let speed = status.speed;
                        if (capability === "build-naval") {
                            const prod = producerById.get(producerId);
                            const slip = prod ? getEffectiveSlipwayLength(this.world, prod, this.buildingDefs, this.tileMap?.tileSize || 48) : null;
                            if (slip?.buildSpeedMultiplier > 1) speed *= slip.buildSpeedMultiplier;
                        }
                        return speed * this.workLightSpeedOf(producer);
                    },
                    canComplete: (entry, producerId) => {
                        const producer = producerById.get(producerId) ?? producers[0] ?? null;
                        const unit = this.trySpawnProducedUnit(faction, entry.itemId, producer);
                        if (!unit) return false;
                        this.onReady?.(faction, entry.itemId, "unit");
                        return true;
                    }
                });
            }
            this.refreshPausedReasons(faction);
        }
    }
}
