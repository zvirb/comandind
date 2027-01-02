/**
 * Campaign mission runtime: evaluates goals (`destroy`, `hold`, `capture`,
 * `gather`, `bring`, `evacuate`, `seal`, `keep-out`, `clear-crystal`, convoys) and
 * events (`timer`, `enter-area`, `goal-done`, `evacuees`, `convoy`), plus
 * orchestrates loading a carried-over mission on a growing map (CM03).
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random().
 */

import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    TransformComponent,
    UnitComponent
} from "../ecs/Component.js";
import { ResourceNodeComponent } from "../ecs/ResourceComponents.js";
import { areSidesEnemies } from "../ecs/combat/targeting.js";
import { FuelComponent } from "../ecs/supply/fuel.js";
import { DEFAULT_TILE_SIZE } from "../map/TileMap.js";
import { generateCampaignGround, growMap } from "../map/growMap.js";
import { addCredits, addFactionResource, getFactionResources } from "../game/matchState.js";
import { applyCampaignCarryOver } from "./carryOver.js";
import { normalizeCampaignDifficulty, resolveMissionForDifficulty } from "./campaignDifficulty.js";
import {
    applyMissionBaseDamage,
    buildMissionBriefing,
    loadMissionFile,
    spawnEntitySpec
} from "./missionFile.js";
import {
    armedEnemiesOf,
    createEvacueeGroups,
    membersOf,
    releaseEvacuees,
    shiftEvacuees,
    stepEvacuees
} from "./evacuees.js";
import { breakThroughWalls, haltUnit, nearestEnemyBuilding, orderUnitTo } from "./missionOrders.js";
import { measureGap } from "./sealedGap.js";
import {
    UN_BAND_PAINT_VARIANT,
    applyMissionDiplomacyRules,
    convoyOfGoal,
    createConvoyTracker,
    createPowerRingFinaleState,
    detonateCoolingCharges,
    evaluateConvoyGoal,
    fireRailwayGunOnStationOne,
    overrideRingLoadHold,
    recordConvoyCrateRaided,
    resolveMissionPlayers,
    restoreConvoys,
    restorePowerRingFinale,
    serializeConvoys,
    serializePowerRingFinale,
    shiftConvoys,
    startConvoy,
    stepConvoys,
    describeUnFinale,
    stepPowerRingFinale,
    stripPaintVariantFromSide
} from "./campaignSetpieces.js";

/** Families look around and walls are measured this often, not in every step. */
const LOOK_SECONDS = 0.25;
const RAIDER_SECONDS = 1;
const RAID_THERE_TILES = 6;
/** So long the light over Station One can be seen before the last mission of the UN ends. */
const AFTER_BREACH_SECONDS = 7;
/** How far from there raiders look for a building to break. */
const RAID_LOOK_TILES = 50;
/** So few targets of a "destroy" goal are marked on the map. */
const STRAGGLERS = 3;

function isEntityAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent?.(HealthComponent);
    return !hp || (!hp.isDead && hp.currentHealth > 0);
}

function entityOwner(entity) {
    const b = entity.getComponent?.(BuildingComponent);
    if (b) return b.playerId ?? b.faction ?? null;
    const u = entity.getComponent?.(UnitComponent);
    if (u) return u.playerId ?? u.faction ?? null;
    return null;
}

function entityTag(entity) {
    if (entity.missionTag) return entity.missionTag;
    const b = entity.getComponent?.(BuildingComponent);
    if (b?.missionTag) return b.missionTag;
    const u = entity.getComponent?.(UnitComponent);
    if (u?.missionTag) return u.missionTag;
    return null;
}

function entityType(entity) {
    const b = entity.getComponent?.(BuildingComponent);
    if (b) return b.buildingType;
    const u = entity.getComponent?.(UnitComponent);
    if (u) return u.unitType;
    return null;
}

function entityInArea(entity, area, tileSize = DEFAULT_TILE_SIZE) {
    if (!area) return true;
    const tr = entity.getComponent?.(TransformComponent);
    if (!tr) return false;
    const tx = tr.x / tileSize;
    const ty = tr.y / tileSize;
    return tx >= area.x && tx < area.x + area.width && ty >= area.y && ty < area.y + area.height;
}

function matchesGoalTarget(entity, goal, tileSize) {
    if (goal.targetTag && entityTag(entity) !== goal.targetTag) return false;
    if (goal.targetType && entityType(entity) !== goal.targetType) return false;
    if (goal.targetSide && entityOwner(entity) !== goal.targetSide) return false;
    if (goal.area && !entityInArea(entity, goal.area, tileSize)) return false;
    return true;
}

function resourceAmountOf(match, side, resource) {
    if (!match || !resource) return 0;
    if (resource === "credits") {
        return Number(match.credits?.[side]) || 0;
    }
    try {
        return Number(getFactionResources(match, side)?.[resource]) || 0;
    } catch {
        return Number(match.resources?.[side]?.[resource]) || 0;
    }
}

function cloneArea(area, dx = 0, dy = 0) {
    if (!area) return null;
    return {
        x: area.x + dx,
        y: area.y + dy,
        width: area.width,
        height: area.height
    };
}

/** Can this side build, or will it once its builder unpacks? */
function hasHeadquarters(world, side) {
    return Array.from(world?.entities ?? []).some((entity) => isEntityAlive(entity) && entityOwner(entity) === side
        && (entity.getComponent?.(BuildingComponent)?.isHeadquarters || entity.getComponent?.(UnitComponent)?.isBuilder));
}

/**
 * Spawn an array of mission entity specs (`spawns` from mission JSON).
 */
export function spawnMissionEntities(spawns = [], options = {}) {
    const out = [];
    for (const spec of spawns || []) {
        if (spec.ifNoHeadquarters && hasHeadquarters(options.world, spec.owner ?? options.defaultOwner)) continue;
        out.push(...spawnEntitySpec(spec, options));
    }
    return out;
}

export { spawnEntitySpec as spawnMissionEntity };

/**
 * Stateful deterministic runtime evaluating a mission's goals and events.
 */
export class MissionRuntime {
    constructor(mission, {
        world,
        match = null,
        tileMap = null,
        entityFactory = null,
        visibilityGrid = null,
        playerSide = null,
        rules = null,
        difficulty = null,
        requireFinishChoice = false,
        onMessage = null,
        onIntercept = null,
        onGoalComplete = null,
        onEvent = null,
        onAutosave = null,
        onFinishPrompt = null,
        onVisualChange = null,
        onLeaveMap = null
    } = {}) {
        const cloned = JSON.parse(JSON.stringify(mission));
        const resolvedSide = playerSide ?? cloned.faction;
        this.difficulty = difficulty ? normalizeCampaignDifficulty(difficulty) : (cloned.resolvedDifficulty ?? null);
        this.mission = difficulty && cloned.resolvedDifficulty !== normalizeCampaignDifficulty(difficulty)
            ? resolveMissionForDifficulty(cloned, difficulty, { rules, playerSide: resolvedSide })
            : cloned;
        this.world = world;
        this.match = match;
        this.tileMap = tileMap;
        this.entityFactory = entityFactory;
        this.visibilityGrid = visibilityGrid;
        this.playerSide = resolvedSide;
        this.rules = rules;
        this.requireFinishChoice = Boolean(requireFinishChoice);
        this.onMessage = typeof onMessage === "function" ? onMessage : null;
        this.onIntercept = typeof onIntercept === "function" ? onIntercept : null;
        this.onGoalComplete = typeof onGoalComplete === "function" ? onGoalComplete : null;
        this.onEvent = typeof onEvent === "function" ? onEvent : null;
        this.onAutosave = typeof onAutosave === "function" ? onAutosave : null;
        this.onFinishPrompt = typeof onFinishPrompt === "function" ? onFinishPrompt : null;
        this.onVisualChange = typeof onVisualChange === "function" ? onVisualChange : null;

        this.onLeaveMap = typeof onLeaveMap === "function" ? onLeaveMap : null;

        this.status = "active";
        this.endReason = null;
        this.elapsedSeconds = 0;
        this.messages = [];
        this.intercepts = [];
        this.autosaves = [];
        this.firedEvents = new Set();
        this.warnedEvents = new Set();
        this.pendingDelayedEvents = new Map();
        this.awaitingFinishChoice = false;
        this.lookingAfterBase = false;
        this.finishPromptEmitted = false;

        if (Array.isArray(this.mission.diplomacy) && this.mission.diplomacy.length > 0) {
            const target = this.match || this.world;
            if (target) {
                applyMissionDiplomacyRules(this.mission.diplomacy, target, {
                    world: this.world,
                    onVisualChange: this.onVisualChange
                });
                if (this.match && this.world && this.match.diplomacy) {
                    this.world.diplomacy = this.match.diplomacy;
                }
            }
        }
        this.convoyTracker = Array.isArray(this.mission.convoys) && this.mission.convoys.length > 0
            ? createConvoyTracker(this.mission.convoys)
            : null;
        this.powerRingFinale = this.mission.powerRingFinale
            ? createPowerRingFinaleState(this.mission.powerRingFinale)
            : null;

        this.evacuees = createEvacueeGroups(this.mission.evacuees);
        this.evacueeSeconds = 0;
        this.scriptedSides = new Set((this.mission.players || []).filter(({ type }) => type === "script").map(({ id }) => id));
        /** Where each raider last got on, by entity id. */
        this.raiderStalls = new Map();
        this.raiderSeconds = 0;

        const tileSize = this.tileSize;
        const entities = Array.from(world?.entities || []).filter(isEntityAlive);

        this.goalStates = new Map();
        for (const goal of this.mission.goals || []) {
            const state = {
                goal,
                done: false,
                failed: false,
                hidden: Boolean(goal.hidden),
                holdSeconds: 0,
                entered: 0,
                gap: null,
                gapSeconds: 0,
                initialResource: goal.type === "gather"
                    ? resourceAmountOf(match, this.playerSide, goal.resource)
                    : 0,
                initialTargetCount: goal.type === "destroy"
                    ? entities.filter((e) => matchesGoalTarget(e, goal, tileSize)).length
                    : 0
            };
            this.goalStates.set(goal.id, state);
        }
    }

    get tileSize() {
        return this.tileMap?.tileSize ?? this.entityFactory?.gameData?.getTileSize?.() ?? DEFAULT_TILE_SIZE;
    }

    /** Shift all tile coordinates inside goal/event/convoy specs when the map grows. */
    shiftPosition({ dx = 0, dy = 0 } = {}) {
        if (!dx && !dy) return;
        for (const goal of this.mission.goals || []) {
            if (goal.area) goal.area = cloneArea(goal.area, dx, dy);
            if (goal.opening) goal.opening = cloneArea(goal.opening, dx, dy);
        }
        shiftEvacuees(this.evacuees, { dx, dy });
        for (const spec of this.mission.evacuees || []) {
            for (const key of ["start", "gate", "reliefCamp"]) {
                spec[key].tx += dx;
                spec[key].ty += dy;
            }
        }
        if (this.convoyTracker) {
            shiftConvoys(this.convoyTracker, { dx, dy }, this.tileSize);
        }
        for (const ev of this.mission.events || []) {
            if (ev.trigger?.area) ev.trigger.area = cloneArea(ev.trigger.area, dx, dy);
            for (const action of ev.actions || []) {
                if (action.area) action.area = cloneArea(action.area, dx, dy);
                if (action.target) {
                    action.target = { tx: action.target.tx + dx, ty: action.target.ty + dy };
                }
                if (Array.isArray(action.tiles)) {
                    action.tiles = action.tiles.map(({ tx, ty }) => ({ tx: tx + dx, ty: ty + dy }));
                }
                if (Array.isArray(action.via)) {
                    action.via = action.via.map(({ tx, ty }) => ({ tx: tx + dx, ty: ty + dy }));
                }
                if (Array.isArray(action.spawns)) {
                    for (const sp of action.spawns) {
                        sp.tx += dx;
                        sp.ty += dy;
                        if (sp.to) sp.to = { tx: sp.to.tx + dx, ty: sp.to.ty + dy };
                    }
                }
            }
        }
    }

    getGoalState(goalId) {
        return this.goalStates.get(goalId) ?? null;
    }

    getGoals() {
        return [...this.goalStates.values()].map((s) => ({
            id: s.goal.id,
            type: s.goal.type,
            title: s.goal.title,
            what: s.goal.what ?? "",
            where: s.goal.where ?? "",
            why: s.goal.why ?? "",
            hint: s.goal.hint ?? "",
            optional: Boolean(s.goal.optional),
            hidden: s.hidden,
            done: s.done,
            failed: s.failed,
            progress: this._progressOf(s),
            holdSeconds: s.holdSeconds,
            durationSeconds: s.goal.durationSeconds ?? 0
        }));
    }

    _groupsOf(goal) {
        const ids = goal.groupIds ?? (goal.groupId ? [goal.groupId] : this.evacuees.map(({ id }) => id));
        return this.evacuees.filter(({ id }) => ids.includes(id));
    }

    /** How far an open goal is, in a few words for the goal list. */
    _progressOf(state) {
        const { goal } = state;
        if (state.done || state.failed) return "";
        if (goal.type === "evacuate") {
            const groups = this._groupsOf(goal);
            return `${groups.filter(({ status }) => status === "arrived").length} of ${groups.length} families safe`;
        }
        if (goal.type === "seal") {
            return state.gap ? `${state.gap.closed} of ${state.gap.total} closed` : "";
        }
        if (goal.type === "keep-out") {
            return state.entered > 0 ? `${state.entered} got in, ${(goal.maxEntered ?? 0) + 1} is too many` : "";
        }
        if (goal.type === "hold") {
            return `${Math.floor(state.holdSeconds)} of ${goal.durationSeconds} s`;
        }
        if ((goal.type === "destroy" || goal.type === "clear-crystal") && Number.isInteger(state.remaining)) {
            return `${state.remaining} left`;
        }
        if (goal.type === "bring" && goal.count > 1) {
            return `${state.brought ?? 0} of ${goal.count} there`;
        }
        if (goal.type === "power-ring-finale" && this.powerRingFinale && (goal.perspective ?? this.powerRingFinale.perspective) === "un") {
            return describeUnFinale(this.powerRingFinale);
        }
        if (goal.type === "convoy-escort") {
            const convoy = convoyOfGoal(this.convoyTracker, goal);
            return convoy ? `${convoy.arrived} of ${goal.minArrived} in${convoy.destroyed > 0 ? `, ${convoy.destroyed} lost` : ""}` : "";
        }
        return "";
    }

    /** Where the open goals are on the map, in world pixels: `{ goalId, title, optional, x, y }`. */
    getGoalMarks() {
        const ts = this.tileSize;
        const marks = [];
        const entities = Array.from(this.world?.entities || []).filter(isEntityAlive);
        for (const state of this.goalStates.values()) {
            const { goal } = state;
            if (state.done || state.failed || state.hidden || goal.type === "keep-out") continue;
            const add = (x, y) => marks.push({ goalId: goal.id, title: goal.title, optional: Boolean(goal.optional), x, y });
            if (goal.type === "evacuate") {
                for (const group of this._groupsOf(goal)) {
                    const at = group.status === "walking" && membersOf(group, entities)[0]?.getComponent(TransformComponent);
                    if (at) add(at.x, at.y);
                }
            } else if (goal.type === "convoy-escort") {
                for (const truck of convoyOfGoal(this.convoyTracker, goal)?.trucks ?? []) {
                    if (truck.status === "moving") add(truck.lastX, truck.lastY);
                }
            } else if (goal.area) {
                add((goal.area.x + goal.area.width / 2) * ts, (goal.area.y + goal.area.height / 2) * ts);
            } else if (goal.type === "destroy") {
                // Nobody should have to search the whole map for the last two
                const left = entities.filter((entity) => matchesGoalTarget(entity, goal, ts));
                if (left.length > STRAGGLERS) continue;
                for (const entity of left) {
                    const at = entity.getComponent(TransformComponent);
                    if (at) add(at.x, at.y);
                }
            } else if (goal.targetTag) {
                const at = entities.find((entity) => entityTag(entity) === goal.targetTag)?.getComponent(TransformComponent);
                if (at) add(at.x, at.y);
            }
        }
        return marks;
    }

    _evaluateGoal(state, entities, deltaSeconds) {
        const { goal } = state;
        const ts = this.tileSize;
        if (goal.type === "destroy") {
            const remaining = entities.filter((e) => matchesGoalTarget(e, goal, ts)).length;
            state.remaining = remaining;
            if (goal.count) {
                return (state.initialTargetCount - remaining) >= goal.count;
            }
            return remaining === 0;
        }
        if (goal.type === "capture") {
            const candidates = entities.filter((e) => {
                if (goal.targetTag && entityTag(e) !== goal.targetTag) return false;
                if (goal.targetType && entityType(e) !== goal.targetType) return false;
                if (goal.area && !entityInArea(e, goal.area, ts)) return false;
                return Boolean(e.getComponent?.(BuildingComponent));
            });
            const owned = candidates.filter((e) => entityOwner(e) === this.playerSide).length;
            const needed = goal.count ?? (candidates.length > 0 ? candidates.length : 1);
            return owned >= needed;
        }
        if (goal.type === "clear-crystal") {
            state.remaining = entities.filter((e) => {
                const node = e.getComponent?.(ResourceNodeComponent);
                return node?.resourceType === "crystal" && !node.depleted && node.currentAmount > 0 && entityInArea(e, goal.area, ts);
            }).length;
            return state.remaining === 0;
        }
        if (goal.type === "hold") {
            if (this._hasLostWhatMustStand(state, entities)) return false;
            const playerIn = entities.filter(
                (e) => entityOwner(e) === this.playerSide && matchesGoalTarget(e, { ...goal, targetSide: null }, ts)
            ).length > 0;
            const enemyIn = entities.some(
                (e) => {
                    const o = entityOwner(e);
                    if (!o || o === this.playerSide || o === "neutral" || o === "civilian" || !areSidesEnemies(this.playerSide, o, this.world)) return false;
                    if (goal.area) return entityInArea(e, goal.area, ts);
                    return matchesGoalTarget(e, { ...goal, targetSide: null }, ts);
                }
            );
            const holding = playerIn && (goal.allowContested || !enemyIn);
            if (holding) {
                state.holdSeconds += deltaSeconds;
            } else if (goal.resetOnLoss) {
                state.holdSeconds = 0;
            }
            return state.holdSeconds >= (goal.durationSeconds || 0);
        }
        if (goal.type === "gather") {
            const current = resourceAmountOf(this.match, this.playerSide, goal.resource);
            const progress = goal.gatherMode === "stockpile"
                ? current
                : (current - state.initialResource);
            return progress >= (goal.amount || 1);
        }
        if (goal.type === "bring") {
            if (this._hasLostWhatMustStand(state, entities)) return false;
            const isWanted = (e) => {
                if (!e.getComponent?.(UnitComponent)) return false;
                if (entityOwner(e) !== (goal.targetSide ?? this.playerSide)) return false;
                if (goal.targetTag && entityTag(e) !== goal.targetTag) return false;
                return !goal.targetType || entityType(e) === goal.targetType;
            };
            const wanted = entities.filter(isWanted);
            state.brought = wanted.filter((e) => entityInArea(e, goal.area, ts)).length;
            if (goal.failsWhenTooFew && wanted.length < (goal.count ?? 1)
                && wanted.length + this._passengers().filter(isWanted).length < (goal.count ?? 1)) {
                state.failed = true;
                state.failReason = "too-few-left";
                return false;
            }
            return state.brought >= (goal.count ?? 1);
        }
        if (goal.type === "evacuate") {
            const groups = this._groupsOf(goal);
            const lost = groups.reduce((sum, group) => sum + group.lost, 0);
            if (groups.some(({ status }) => status === "failed") || lost > (goal.maxLost ?? Infinity)) {
                state.failed = true;
                state.failReason = "evacuees-lost";
                return false;
            }
            return groups.length > 0 && groups.every(({ status }) => status === "arrived");
        }
        if (goal.type === "seal") {
            state.gapSeconds -= deltaSeconds;
            if (state.gapSeconds <= 0 || !state.gap) {
                state.gapSeconds = LOOK_SECONDS;
                state.gap = measureGap({ tileMap: this.tileMap, world: this.world, area: goal.area, opening: goal.opening });
            }
            return state.gap.sealed;
        }
        if (goal.type === "keep-out") {
            for (const entity of entities) {
                if (!entity.getComponent?.(UnitComponent) || !entityInArea(entity, goal.area, ts)) continue;
                if (goal.targetTag ? entityTag(entity) !== goal.targetTag : entityOwner(entity) !== goal.targetSide) continue;
                state.entered++;
                const taken = goal.takesTag && entities.find((other) => isEntityAlive(other) && entityTag(other) === goal.takesTag);
                if (taken) this._takeOffMap(taken);
                this._takeOffMap(entity);
            }
            if (state.entered > (goal.maxEntered ?? 0)) {
                state.failed = true;
                state.failReason = "got-in";
                return false;
            }
            return (goal.until || []).length > 0 && goal.until.every((id) => this.goalStates.get(id)?.done);
        }
        if (goal.type === "convoy-escort" || goal.type === "convoy-ambush") {
            const res = evaluateConvoyGoal(this.convoyTracker, goal);
            if (res.failed) {
                state.failed = true;
                state.failReason = res.reason;
                return false;
            }
            return res.done;
        }
        if (goal.type === "power-ring-finale") {
            const finale = this.powerRingFinale;
            if (!finale) return false;
            const view = goal.perspective || finale.perspective;
            if (view === "geneva") {
                if (finale.genevaObjectiveResolved) return true;
                if (finale.failedReason) {
                    state.failed = true;
                    state.failReason = finale.failedReason;
                }
                return false;
            }
            if (view === "front") {
                return Boolean(finale.frontObjectiveResolved);
            }
            if (view === "un") {
                if (finale.failedReason === "dome-closed" || this._hasNoGunLeft(entities)) {
                    state.failed = true;
                    state.failReason = finale.failedReason ?? "guns-lost";
                    return false;
                }
                return finale.unObjectiveResolved && finale.postBreachSeconds >= AFTER_BREACH_SECONDS;
            }
            return false;
        }
        return false;
    }

    /** Where Geneva's missiles come from, if the mission has Station One. */
    _stationOne() {
        const tag = this.powerRingFinale?.stationOneTag;
        return tag ? Array.from(this.world?.entities || []).find((entity) => isEntityAlive(entity) && entityTag(entity) === tag)?.getComponent(TransformComponent) ?? null : null;
    }

    /** No railway gun stands, none is on its way, and nothing stands that could order a new one. */
    _hasNoGunLeft(entities) {
        if (!this.convoyTracker || this.convoyTracker.convoys.some(({ arrived, destroyed, total }) => arrived + destroyed < total)) return false;
        return !entities.some((entity) => entityOwner(entity) === this.playerSide && ["railway-siege-gun", "tech", "ordnance-office"].includes(entityType(entity)));
    }

    /** Fails a goal whose `mustStand…` things are gone. */
    _hasLostWhatMustStand(state, entities) {
        const { mustStandTag, mustStandType, mustStandCount = 1 } = state.goal;
        if (!mustStandTag && !mustStandType) return false;
        const standing = entities.filter((e) => (!mustStandTag || entityTag(e) === mustStandTag) && (!mustStandType || entityType(e) === mustStandType)).length;
        if (standing >= mustStandCount) return false;
        state.failed = true;
        state.failReason = "must-stand-destroyed";
        return true;
    }

    /** Units that the script led so far take orders from another side: each is swapped for one like it, as worn as it was. */
    _handOver(tag, owner) {
        const ts = this.tileSize;
        for (const entity of Array.from(this.world?.entities || [])) {
            if (!isEntityAlive(entity) || entityTag(entity) !== tag || !entity.getComponent?.(UnitComponent)) continue;
            const { x, y } = entity.getComponent(TransformComponent);
            const health = entity.getComponent(HealthComponent);
            this._takeOffMap(entity);
            spawnMissionEntities([{
                kind: "unit",
                type: entityType(entity),
                owner,
                tx: Math.floor(x / ts),
                ty: Math.floor(y / ts),
                tag,
                healthShare: Math.min(1, Math.max(0.05, health.currentHealth / health.maxHealth))
            }], { world: this.world, tileMap: this.tileMap, entityFactory: this.entityFactory, playerSide: this.playerSide, rules: this.rules });
        }
    }

    /** A truce (CM24): from here on no side of the mission shoots at another, and nobody goes on with an attack. */
    _holdFire() {
        const target = this.match || this.world;
        const sides = (this.mission.players || []).map(({ id }) => id);
        const pairs = sides.flatMap((sideA, i) => sides.slice(i + 1).map((sideB) => ({ sideA, sideB, relation: "neutral", stripPaintVariant: false })));
        if (!target) return;
        applyMissionDiplomacyRules(pairs, target, { world: this.world, onVisualChange: this.onVisualChange });
        if (this.match?.diplomacy && this.world) this.world.diplomacy = this.match.diplomacy;
        for (const entity of Array.from(this.world?.entities || [])) {
            if (entity.getComponent?.(CommandComponent)?.currentCommand === "attack") haltUnit(entity);
            const combat = entity.getComponent?.(CombatComponent);
            if (combat) combat.target = null;
        }
    }

    /** Gone without a shot: into a tent, or out to sea. */
    _takeOffMap(entity) {
        if (entity.getComponent?.(BuildingComponent)) this.tileMap?.clearBuildingOccupancy?.(entity.id);
        if (this.onLeaveMap) this.onLeaveMap(entity);
        else if (this.world?.removeEntity) this.world.removeEntity(entity); // at the end of the step: others still read it
        else entity.destroy?.();
        entity.active = false;
    }

    /** A side without a computer player has nobody to tell its men to break a wall. */
    _stepRaiders(entities, deltaSeconds) {
        if (this.scriptedSides.size === 0) return;
        this.raiderSeconds += deltaSeconds;
        if (this.raiderSeconds < RAIDER_SECONDS) return;
        const raiders = entities.filter((entity) => this.scriptedSides.has(entityOwner(entity)) && entity.getComponent?.(CommandComponent));
        for (const raider of raiders) {
            const fuel = raider.getComponent(FuelComponent);
            if (fuel) fuel.amount = fuel.capacity; // they bring cans: nobody on their side has a fuel point
        }
        this._remindRaiders(raiders, entities);
        breakThroughWalls(this.raiderStalls, raiders, entities, { deltaSeconds: this.raiderSeconds, tileSize: this.tileSize });
        this.raiderSeconds = 0;
    }

    /** A fright or a lost target can end an order early: whoever has none goes on to where the raid was sent, and breaks what stands there. */
    _remindRaiders(raiders, entities) {
        const ts = this.tileSize;
        for (const raider of raiders) {
            const orders = raider.getComponent(CommandComponent);
            if (orders.currentCommand || orders.commandQueue.length > 0 || raider.getComponent(CombatComponent)?.target?.active) continue;
            const order = this._raidOrderOf(entityTag(raider));
            const at = raider.getComponent(TransformComponent);
            if (!order || !at) continue;
            const place = { x: (order.target.tx + 0.5) * ts, y: (order.target.ty + 0.5) * ts };
            if (Math.hypot(place.x - at.x, place.y - at.y) > RAID_THERE_TILES * ts) orderUnitTo(raider, "attack", place);
            else {
                const building = nearestEnemyBuilding(raider, at, entities, RAID_LOOK_TILES * ts);
                if (building) orders.issueCommand("attack", { targetId: building.id });
            }
        }
    }

    /** The last attack order that events gave to this tag. */
    _raidOrderOf(tag) {
        if (!tag) return null;
        return (this.mission.events || [])
            .filter(({ id }) => this.firedEvents.has(id))
            .flatMap(({ actions }) => actions || [])
            .filter((action) => action.type === "attack-move" && action.target && action.tag === tag)
            .at(-1) ?? null;
    }

    _stepEvacuees(entities, deltaSeconds) {
        if (this.evacuees.length === 0) return;
        this.evacueeSeconds += deltaSeconds;
        if (this.evacueeSeconds < LOOK_SECONDS) return;
        const dt = this.evacueeSeconds;
        this.evacueeSeconds = 0;
        const happened = stepEvacuees(this.evacuees, {
            entities,
            armed: armedEnemiesOf(this.playerSide, entities, this.world),
            tileMap: this.tileMap,
            tileSize: this.tileSize,
            dt,
            spawn: (spec) => spawnMissionEntities([spec], {
                world: this.world,
                tileMap: this.tileMap,
                entityFactory: this.entityFactory,
                rules: this.rules
            }),
            remove: (entity) => this._takeOffMap(entity)
        });
        for (const { type, group } of happened) {
            for (const ev of this.mission.events || []) {
                const { trigger } = ev;
                if (trigger?.type === "evacuees" && trigger.stage === type && (trigger.groupId ?? group.id) === group.id) {
                    this._scheduleOrFireEvent(ev);
                }
            }
        }
    }

    _executeAction(action, event) {
        const ts = this.tileSize;
        if (action.type === "message") {
            const msg = {
                eventId: event.id,
                channel: action.channel ?? "command",
                speaker: action.speaker ?? "",
                text: action.text ?? "",
                timeSeconds: this.elapsedSeconds
            };
            this.messages.push(msg);
            this.onMessage?.(msg);
        } else if (action.type === "spawn") {
            spawnMissionEntities(action.spawns || [], {
                world: this.world,
                tileMap: this.tileMap,
                entityFactory: this.entityFactory,
                defaultOwner: action.side ?? this.playerSide,
                playerSide: this.playerSide,
                rules: this.rules
            });
        } else if (action.type === "reveal-area" && action.area && this.visibilityGrid) {
            const layer = this.visibilityGrid.getPlayerLayer?.(action.side ?? this.playerSide);
            if (layer?.explored && this.visibilityGrid.width) {
                const { x, y, width, height } = action.area;
                for (let ty = Math.max(0, y); ty < Math.min(this.visibilityGrid.height, y + height); ty++) {
                    for (let tx = Math.max(0, x); tx < Math.min(this.visibilityGrid.width, x + width); tx++) {
                        layer.explored[ty * this.visibilityGrid.width + tx] = 1;
                    }
                }
                layer.version = (layer.version || 0) + 1;
            }
        } else if (action.type === "reveal-goal" && action.goalId) {
            const target = this.goalStates.get(action.goalId);
            if (target && target.hidden) {
                target.hidden = false;
                this._emitAutosave("goal-revealed", action.goalId);
            }
        } else if (action.type === "add-resources" && action.resources && this.match) {
            const side = action.side ?? this.playerSide;
            for (const [res, amt] of Object.entries(action.resources)) {
                if (!Number.isFinite(amt) || amt === 0) continue;
                if (res === "credits") addCredits(this.match, side, amt);
                else addFactionResource(this.match, side, res, amt);
            }
        } else if (action.type === "attack-move" && action.target) {
            const places = [...(action.via || []), action.target].map(({ tx, ty }) => ({ x: (tx + 0.5) * ts, y: (ty + 0.5) * ts }));
            for (const entity of Array.from(this.world?.entities || [])) {
                if (!isEntityAlive(entity) || !entity.getComponent?.(UnitComponent)) continue;
                if (action.tag && entityTag(entity) !== action.tag) continue;
                if (action.side && entityOwner(entity) !== action.side) continue;
                places.forEach((place, i) => orderUnitTo(entity, "attack", place, { queued: i > 0 }));
            }
        } else if (action.type === "hand-over" && action.tag) {
            this._handOver(action.tag, action.side ?? this.playerSide);
        } else if (action.type === "truce") {
            this._holdFire();
        } else if (action.type === "leave-map") {
            for (const entity of Array.from(this.world?.entities || [])) {
                if (!isEntityAlive(entity) || !entity.getComponent?.(UnitComponent)) continue;
                if (action.tag ? entityTag(entity) === action.tag : entityOwner(entity) === action.side) this._takeOffMap(entity);
            }
        } else if (action.type === "start-convoy") {
            startConvoy(this.convoyTracker, action.convoyId, this.elapsedSeconds);
        } else if (action.type === "grow-crystal") {
            const residue = this.world?.systems?.find((system) => system.spawnRegrowingCrystal);
            for (const { tx, ty } of action.tiles || []) {
                if (!residue?.canBloomOrganicAt(tx, ty) || this.tileMap?.getBuildingAt?.(tx, ty) > 0) continue;
                const node = residue.spawnRegrowingCrystal(tx, ty)?.getComponent(ResourceNodeComponent);
                if (node) node.ephemeralResidue = true; // burnt off it is gone, and the ground can be built on
            }
        } else if (action.type === "splinter-strike" && action.target) {
            const missiles = this.world?.systems?.find((system) => typeof system.fire === "function" && system.recentBlasts);
            const { tx, ty } = action.target;
            missiles?.fire(action.side, { weaponId: "splinter-missile", x: (tx + 0.5) * ts, y: (ty + 0.5) * ts, force: true, from: this._stationOne(), sees: [this.playerSide] });
        } else if (action.type === "release-evacuees") {
            releaseEvacuees(this.evacuees.find(({ id }) => id === action.groupId));
        } else if (action.type === "intercept") {
            this._emitIntercept({
                eventId: event.id,
                channel: action.channel ?? "radio",
                speaker: action.speaker ?? "Intercept",
                text: action.text ?? "",
                frequency: action.frequency ?? null,
                classification: action.classification ?? null,
                alertSeverity: action.alertSeverity ?? "info",
                timeSeconds: this.elapsedSeconds
            });
        } else if (action.type === "set-diplomacy" && action.sideA && action.sideB && action.relation) {
            const target = this.match || this.world;
            if (target) {
                applyMissionDiplomacyRules([{
                    sideA: action.sideA,
                    sideB: action.sideB,
                    relation: action.relation,
                    stripPaintVariant: action.stripPaintVariant
                }], target, {
                    world: this.world,
                    onVisualChange: this.onVisualChange
                });
                if (this.match && this.world && this.match.diplomacy) {
                    this.world.diplomacy = this.match.diplomacy;
                }
            }
        } else if (action.type === "strip-paint-variant" && action.side) {
            stripPaintVariantFromSide(
                this.world,
                action.side,
                action.paintVariant ?? UN_BAND_PAINT_VARIANT,
                { onVisualChange: this.onVisualChange }
            );
        } else if (action.type === "override-ring-load") {
            this.overrideRingLoadHold();
        } else if (action.type === "detonate-cooling-charges") {
            this.detonateCoolingCharges();
        } else if (action.type === "fire-railway-gun") {
            this.fireRailwayGunOnStationOne();
        } else if (action.type === "win") {
            this.status = "won";
            this.endReason = action.reason ?? event.id;
        } else if (action.type === "lose") {
            this.status = "lost";
            this.endReason = action.reason ?? event.id;
        }
    }

    _emitIntercept(entry) {
        const msg = {
            eventId: entry.eventId ?? `intercept:${this.intercepts.length + 1}`,
            channel: entry.channel ?? "radio",
            speaker: entry.speaker ?? "Intercept",
            text: entry.text ?? "",
            frequency: entry.frequency ?? null,
            classification: entry.classification ?? null,
            alertSeverity: entry.alertSeverity ?? "info",
            timeSeconds: entry.timeSeconds ?? this.elapsedSeconds
        };
        this.intercepts.push(msg);
        this.messages.push(msg);
        this.onIntercept?.(msg);
        this.onMessage?.(msg);
    }

    /** Override Geneva's `RING LOAD ABOVE LIMIT` computer hold warning (Panel 5.1). */
    overrideRingLoadHold() {
        return overrideRingLoadHold(this.powerRingFinale);
    }

    /** Attempt to detonate both Valais cooling stations at `04:01:05` (Panel 5.2). */
    detonateCoolingCharges() {
        return detonateCoolingCharges(this.powerRingFinale, {
            world: this.world,
            tileSize: this.tileSize,
            elapsedSeconds: this.elapsedSeconds,
            emitIntercept: (msg) => this._emitIntercept(msg)
        });
    }

    /** Attempt to fire the UNCC Stratospheric Railway Gun at Station One (Panel 5.2). */
    fireRailwayGunOnStationOne() {
        return fireRailwayGunOnStationOne(this.powerRingFinale, {
            world: this.world,
            tileMap: this.tileMap,
            tileSize: this.tileSize,
            elapsedSeconds: this.elapsedSeconds,
            emitIntercept: (msg) => this._emitIntercept(msg)
        });
    }

    /** Record crates recovered from a raided convoy truck (EC28 hook, Panel 2.2). */
    recordConvoyCrateRaided(convoyId, count = 1) {
        return recordConvoyCrateRaided(this.convoyTracker, convoyId, count);
    }

    /** Export deterministic MissionRuntime state for SaveLoad persistence. */
    toJSON() {
        return {
            elapsedSeconds: this.elapsedSeconds,
            status: this.status,
            endReason: this.endReason,
            firedEvents: [...this.firedEvents],
            warnedEvents: [...this.warnedEvents],
            pendingDelayedEvents: [...this.pendingDelayedEvents.entries()],
            awaitingFinishChoice: Boolean(this.awaitingFinishChoice),
            lookingAfterBase: Boolean(this.lookingAfterBase),
            goals: Object.fromEntries(
                [...this.goalStates.entries()].map(([id, st]) => [
                    id,
                    {
                        done: st.done,
                        failed: st.failed,
                        failReason: st.failReason ?? null,
                        hidden: st.hidden,
                        holdSeconds: st.holdSeconds,
                        entered: st.entered,
                        initialResource: st.initialResource,
                        initialTargetCount: st.initialTargetCount
                    }
                ])
            ),
            intercepts: this.intercepts.map((i) => ({ ...i })),
            evacuees: this.evacuees.map((group) => ({ ...group })),
            evacueeSeconds: this.evacueeSeconds,
            raiderStalls: [...this.raiderStalls].map(([id, stall]) => [id, { ...stall }]),
            raiderSeconds: this.raiderSeconds,
            convoys: serializeConvoys(this.convoyTracker),
            powerRingFinale: serializePowerRingFinale(this.powerRingFinale)
        };
    }

    /** Everything a mission remembers, for the state hash of the match. */
    hash() {
        return JSON.stringify(this.toJSON(), (key, value) => {
            if (typeof value === "number") return Math.round(value * 1000);
            if (!value || typeof value !== "object" || Array.isArray(value)) return value;
            return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))); // a loaded match has its keys in another order
        });
    }

    /** Restore deterministic MissionRuntime state from SaveLoad persistence. */
    loadFromJSON(savedRt) {
        if (!savedRt || typeof savedRt !== "object") return;
        this.elapsedSeconds = Number(savedRt.elapsedSeconds) || 0;
        if (savedRt.status === "active" || savedRt.status === "won" || savedRt.status === "lost") {
            this.status = savedRt.status;
        }
        this.endReason = savedRt.endReason ?? null;
        if (Array.isArray(savedRt.firedEvents)) {
            for (const evId of savedRt.firedEvents) this.firedEvents.add(evId);
        }
        if (Array.isArray(savedRt.warnedEvents)) {
            for (const evId of savedRt.warnedEvents) this.warnedEvents.add(evId);
        }
        if (Array.isArray(savedRt.pendingDelayedEvents)) {
            for (const entry of savedRt.pendingDelayedEvents) {
                if (Array.isArray(entry) && typeof entry[0] === "string" && Number.isFinite(Number(entry[1]))) {
                    this.pendingDelayedEvents.set(entry[0], Number(entry[1]));
                }
            }
        }
        this.awaitingFinishChoice = Boolean(savedRt.awaitingFinishChoice);
        this.lookingAfterBase = Boolean(savedRt.lookingAfterBase);
        if (savedRt.goals && typeof savedRt.goals === "object") {
            for (const [goalId, gState] of Object.entries(savedRt.goals)) {
                const target = this.goalStates.get(goalId);
                if (!target || !gState) continue;
                target.done = Boolean(gState.done);
                target.failed = Boolean(gState.failed);
                target.failReason = gState.failReason ?? null;
                target.hidden = Boolean(gState.hidden);
                target.holdSeconds = Number(gState.holdSeconds) || 0;
                target.entered = Number(gState.entered) || 0;
                if (Number.isFinite(Number(gState.initialResource))) target.initialResource = Number(gState.initialResource);
                if (Number.isFinite(Number(gState.initialTargetCount))) target.initialTargetCount = Number(gState.initialTargetCount);
            }
        }
        if (Array.isArray(savedRt.intercepts)) {
            this.intercepts = savedRt.intercepts.map((i) => ({ ...i }));
        }
        if (Array.isArray(savedRt.evacuees)) {
            this.evacuees = JSON.parse(JSON.stringify(savedRt.evacuees));
            this.evacueeSeconds = Number(savedRt.evacueeSeconds) || 0;
        }
        if (Array.isArray(savedRt.raiderStalls)) {
            this.raiderStalls = new Map(savedRt.raiderStalls.map(([id, stall]) => [id, { ...stall }]));
            this.raiderSeconds = Number(savedRt.raiderSeconds) || 0;
        }
        if (savedRt.convoys) {
            if (!this.convoyTracker) this.convoyTracker = createConvoyTracker([]);
            restoreConvoys(this.convoyTracker, savedRt.convoys);
        }
        if (savedRt.powerRingFinale) {
            if (!this.powerRingFinale) this.powerRingFinale = createPowerRingFinaleState({});
            restorePowerRingFinale(this.powerRingFinale, savedRt.powerRingFinale);
        }
    }

    _emitAutosave(kind, goalId) {
        if (!this.mission.autosaveOnGoal) return;
        const entry = { kind, goalId, timeSeconds: this.elapsedSeconds };
        this.autosaves.push(entry);
        this.onAutosave?.(entry);
    }

    _emitEventWarning(ev) {
        if (!ev || this.warnedEvents.has(ev.id) || !ev.warningMessage) return;
        this.warnedEvents.add(ev.id);
        const warnMsg = {
            eventId: `${ev.id}:warning`,
            channel: "command",
            speaker: ev.warningSpeaker ?? "Warning",
            text: ev.warningMessage,
            warning: (ev.actions || []).some(({ type }) => type === "attack-move" || type === "splinter-strike"),
            timeSeconds: this.elapsedSeconds
        };
        this.messages.push(warnMsg);
        this.onMessage?.(warnMsg);
    }

    /** Units that ride in another one: they are not active, and still alive. */
    _passengers() {
        return [...(this.world?.entities ?? [])].filter((entity) => !entity.active && !entity.destroyed
            && (entity.getComponent?.(UnitComponent)?.embarkedInId ?? null) !== null);
    }

    /** The goal that would have made this event needless is done. */
    _isPointless(ev) {
        return Boolean(ev.unlessGoalDone && this.goalStates.get(ev.unlessGoalDone)?.done);
    }

    _scheduleOrFireEvent(ev) {
        if (ev.once !== false && this.firedEvents.has(ev.id)) return false;
        if (this._isPointless(ev)) return false;
        if (ev.delayAfterWarning && Number(ev.warningSeconds) > 0) {
            if (this.pendingDelayedEvents.has(ev.id)) return false;
            this._emitEventWarning(ev);
            this.pendingDelayedEvents.set(ev.id, this.elapsedSeconds + Number(ev.warningSeconds));
            return true;
        }
        return this._fireEvent(ev);
    }

    _fireEvent(ev) {
        if (ev.once !== false && this.firedEvents.has(ev.id)) return false;
        this.pendingDelayedEvents.delete(ev.id);
        this.firedEvents.add(ev.id);
        for (const action of ev.actions || []) {
            this._executeAction(action, ev);
        }
        this.onEvent?.(ev);
        return true;
    }

    _checkGoalDoneEvents(goalId) {
        for (const ev of this.mission.events || []) {
            if (ev.trigger?.type === "goal-done" && ev.trigger.goalId === goalId) {
                this._scheduleOrFireEvent(ev);
            }
        }
    }

    finishNow() {
        if (this.status !== "active") {
            return { status: this.status, reason: this.endReason, goals: this.getGoals() };
        }
        this.awaitingFinishChoice = false;
        this.lookingAfterBase = false;
        this.status = "won";
        this.endReason = "goals-complete";
        return { status: this.status, reason: this.endReason, goals: this.getGoals() };
    }

    lookAfterBaseFirst() {
        if (this.awaitingFinishChoice) {
            this.lookingAfterBase = true;
        }
    }

    /**
     * Advance mission timers, evaluate goals, fire matching events (including
     * immediate `goal-done` triggers before checking victory), and return status.
     */
    update(deltaSeconds = 0) {
        if (this.status !== "active") {
            return { status: this.status, reason: this.endReason, goals: this.getGoals() };
        }
        const dt = Math.max(0, Number(deltaSeconds) || 0);
        this.elapsedSeconds += dt;
        const ts = this.tileSize;
        const entities = Array.from(this.world?.entities || []).filter(isEntityAlive);

        if (this.awaitingFinishChoice) {
            if (this.powerRingFinale) {
                stepPowerRingFinale(this.powerRingFinale, {
                    world: this.world,
                    tileMap: this.tileMap,
                    tileSize: ts,
                    deltaSeconds: dt,
                    elapsedSeconds: this.elapsedSeconds,
                    emitIntercept: (msg) => this._emitIntercept(msg)
                });
            }
            return {
                status: "awaiting-finish",
                awaitingFinishChoice: true,
                lookingAfterBase: this.lookingAfterBase,
                reason: "goals-complete",
                goals: this.getGoals()
            };
        }

        // 0. Fire any delayed warning events whose warning window has elapsed.
        for (const [evId, fireAt] of [...this.pendingDelayedEvents.entries()]) {
            if (this.elapsedSeconds >= fireAt) {
                const ev = (this.mission.events || []).find((item) => item.id === evId);
                if (ev) this._fireEvent(ev);
                else this.pendingDelayedEvents.delete(evId);
            }
        }

        // 1. Timer warnings, timer events, and enter-area events
        for (const ev of this.mission.events || []) {
            if (ev.once !== false && this.firedEvents.has(ev.id)) continue;
            if (this._isPointless(ev)) continue;
            const tr = ev.trigger;
            if (!tr) continue;
            if (tr.type === "timer") {
                if (
                    ev.warningSeconds > 0
                    && ev.warningMessage
                    && !this.warnedEvents.has(ev.id)
                    && this.elapsedSeconds >= Math.max(0, tr.atSeconds - ev.warningSeconds)
                    && this.elapsedSeconds < tr.atSeconds
                ) {
                    this._emitEventWarning(ev);
                }
                if (this.elapsedSeconds >= tr.atSeconds) this._fireEvent(ev);
            } else if (tr.type === "enter-area" && tr.area) {
                const hit = entities.some((e) => {
                    if (tr.side && entityOwner(e) !== tr.side) return false;
                    if (tr.unitType && entityType(e) !== tr.unitType) return false;
                    if (tr.tag && entityTag(e) !== tr.tag) return false;
                    if (!tr.side && !tr.tag && !e.getComponent?.(UnitComponent)) return false;
                    return entityInArea(e, tr.area, ts);
                });
                if (hit) this._scheduleOrFireEvent(ev);
            }
        }
        if (this.status !== "active") {
            return { status: this.status, reason: this.endReason, goals: this.getGoals() };
        }
        this._stepRaiders(entities, dt);
        this._stepEvacuees(entities, dt);
        if (this.convoyTracker) {
            const happened = stepConvoys(this.convoyTracker, {
                world: this.world,
                match: this.match,
                tileMap: this.tileMap,
                entityFactory: this.entityFactory,
                rules: this.rules,
                elapsedSeconds: this.elapsedSeconds,
                deltaSeconds: dt,
                spawnFn: spawnEntitySpec,
                removeFn: (entity) => this._takeOffMap(entity),
                playerSide: this.playerSide
            });
            for (const { convoyId, stage } of happened) {
                for (const ev of this.mission.events || []) {
                    const { trigger } = ev;
                    if (trigger?.type === "convoy" && trigger.stage === stage && (trigger.convoyId ?? convoyId) === convoyId) this._scheduleOrFireEvent(ev);
                }
            }
        }
        if (this.powerRingFinale) {
            stepPowerRingFinale(this.powerRingFinale, {
                world: this.world,
                tileMap: this.tileMap,
                tileSize: ts,
                deltaSeconds: dt,
                elapsedSeconds: this.elapsedSeconds,
                emitIntercept: (msg) => this._emitIntercept(msg),
                onBreach: (station) => this.world.systems?.find((system) => system.showCoreBreach)?.showCoreBreach?.(station.getComponent(TransformComponent))
            });
        }
        if (
            !this.awaitingFinishChoice
            && Number.isFinite(this.mission.timeLimitSeconds)
            && this.elapsedSeconds >= this.mission.timeLimitSeconds
        ) {
            this.status = "lost";
            this.endReason = "time-limit";
            return { status: this.status, reason: this.endReason, goals: this.getGoals() };
        }

        // 2. Refresh living list after any event spawns, then evaluate visible active goals.
        let freshEntities = Array.from(this.world?.entities || []).filter(isEntityAlive);
        for (const state of this.goalStates.values()) {
            if (state.done || state.failed || state.hidden) continue;
            const completed = this._evaluateGoal(state, freshEntities, dt);
            if (state.failed && !state.goal.optional) {
                this.status = "lost";
                this.endReason = state.failReason ?? "goal-failed";
                return { status: this.status, reason: this.endReason, goals: this.getGoals() };
            }
            if (completed) {
                state.done = true;
                this.onGoalComplete?.(state.goal);
                // Process goal-done events before checking whether all goals are complete
                // so a follow-up reveal-goal action keeps the mission active.
                this._checkGoalDoneEvents(state.goal.id);
                freshEntities = Array.from(this.world?.entities || []).filter(isEntityAlive);
                const remainingRequired = [...this.goalStates.values()].some((s) => !s.goal.optional && !s.done);
                if (remainingRequired || (this.requireFinishChoice && this.mission.confirmBeforeFinish)) {
                    this._emitAutosave("goal-complete", state.goal.id);
                }
            }
        }

        if (this.status === "active") {
            const required = [...this.goalStates.values()].filter((s) => !s.goal.optional);
            if (required.length > 0 && required.every((s) => s.done && !s.hidden)) {
                if (this.requireFinishChoice && this.mission.confirmBeforeFinish) {
                    this.awaitingFinishChoice = true;
                    if (!this.finishPromptEmitted) {
                        this.finishPromptEmitted = true;
                        this.onFinishPrompt?.();
                    }
                    return {
                        status: "awaiting-finish",
                        awaitingFinishChoice: true,
                        lookingAfterBase: this.lookingAfterBase,
                        reason: "goals-complete",
                        goals: this.getGoals()
                    };
                }
                this.status = "won";
                this.endReason = "goals-complete";
            }
        }

        return { status: this.status, reason: this.endReason, goals: this.getGoals() };
    }
}

/**
 * End-to-end deterministic mission launcher chaining CM01 carry-over, CM03
 * validation/base damage/briefing, CM02 map growth, spawns, and MissionRuntime.
 */
export function startCampaignMission({
    mission: rawMission,
    carryOver = null,
    world,
    match = null,
    tileMap = null,
    entityFactory = null,
    commandSystem = null,
    visibilityGrid = null,
    buildingDefs = null,
    unitDefs = null,
    rules = null,
    playerSide = null,
    difficulty = null,
    requireFinishChoice = false,
    ground = null,
    onMessage = null,
    onIntercept = null,
    onGoalComplete = null,
    onEvent = null,
    onAutosave = null,
    onFinishPrompt = null,
    onVisualChange = null
} = {}) {
    const loadedMission = loadMissionFile(rawMission, {
        carryOver,
        buildingDefs,
        unitDefs,
        playerSide
    });
    const resolvedSide = playerSide ?? loadedMission.faction;
    const mission = difficulty
        ? resolveMissionForDifficulty(loadedMission, difficulty, { rules, playerSide: resolvedSide })
        : loadedMission;
    let activeTileMap = tileMap;
    let activeVis = visibilityGrid;

    if (carryOver) {
        const applied = applyCampaignCarryOver({
            carryOver,
            world,
            match,
            entityFactory,
            commandSystem,
            visibilityGrid,
            rules,
            playerSide: resolvedSide
        });
        activeTileMap = applied.tileMap ?? activeTileMap;
        activeVis = applied.visibilityGrid ?? activeVis;
    }

    const losses = applyMissionBaseDamage({
        world,
        tileMap: activeTileMap,
        mission,
        playerSide: resolvedSide,
        entityFactory,
        buildingDefs,
        unitDefs,
        rules
    });

    const briefing = buildMissionBriefing(mission, losses);

    let shift = null;
    if (mission.grow && activeTileMap) {
        const nextGround = ground ?? mission.grow.ground ?? (
            mission.grow.mapFile
                ? mission.grow.mapFile
                : generateCampaignGround({
                    width: activeTileMap.width * 2,
                    height: activeTileMap.height * 2,
                    seed: mission.grow.seed ?? 1,
                    biome: mission.grow.biome ?? activeTileMap.biome ?? "temperate",
                    tileSize: activeTileMap.tileSize
                })
        );
        const features = mission.grow.openSeam === false || mission.grow.join === "water"
            ? { openSeam: false }
            : null;
        shift = growMap(activeTileMap, mission.grow.direction, nextGround, features);
        world.shiftPosition(shift);
        commandSystem?.shiftPosition?.(shift);
        if (activeVis && (activeVis.width !== activeTileMap.width || activeVis.height !== activeTileMap.height)) {
            activeVis.resize(activeTileMap.width, activeTileMap.height, shift.dx, shift.dy);
        }
    }

    const spawned = spawnMissionEntities(mission.spawns || [], {
        world,
        tileMap: activeTileMap,
        entityFactory,
        defaultOwner: resolvedSide,
        rules
    });

    const runtime = new MissionRuntime(mission, {
        world,
        match,
        tileMap: activeTileMap,
        entityFactory,
        visibilityGrid: activeVis,
        playerSide: resolvedSide,
        rules,
        requireFinishChoice,
        onMessage,
        onIntercept,
        onGoalComplete,
        onEvent,
        onAutosave,
        onFinishPrompt,
        onVisualChange
    });

    return {
        mission,
        players: resolveMissionPlayers(mission, { playerId: resolvedSide, difficulty }),
        tileMap: activeTileMap,
        visibilityGrid: activeVis,
        shift,
        losses,
        briefing,
        spawned,
        runtime
    };
}
