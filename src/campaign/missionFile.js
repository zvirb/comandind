/**
 * Campaign mission file schema validation, survivability checks, inter-mission
 * base damage, rubble/C07 damage application, and briefing loss summaries (CM03).
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random().
 */

import missionSchema from "../data/schemas/mission.schema.json";
import { validateSchema } from "../data/schemaValidator.js";
import { RESOURCE_IDS, hasBuildingCapability, hasUnitCapability, roleOf } from "../data/gameData.js";
import { ROSTER_1950 } from "../data/roster1950.js";
import { createRngFn } from "../core/seededRandom.js";
import {
    BuildingComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    SelectableComponent,
    TransformComponent,
    UnitComponent
} from "../ecs/Component.js";
import { LinePostComponent } from "../ecs/economy/NetworkLines.js";
import { RubbleComponent, getBuildingDamageState } from "../ecs/combat/BuildingDamageSystem.js";
import { setEntityVeterancyRank } from "../ecs/combat/veterancy.js";
import { DEFAULT_TILE_SIZE } from "../map/TileMap.js";
import { isSmokelessStoryBuilding } from "./campaignSetpieces.js";

const VALID_RESOURCES = new Set([...RESOURCE_IDS, "credits"]);

/** Map every 1950s faction-specific unit/building id to the shared role it covers. */
const COVERS_MAP_BUILDINGS = new Map();
const COVERS_MAP_UNITS = new Map();
for (const sideData of Object.values(ROSTER_1950 || {})) {
    for (const [id, spec] of Object.entries(sideData?.buildings || {})) {
        if (spec?.covers) COVERS_MAP_BUILDINGS.set(id, spec.covers);
    }
    for (const [id, spec] of Object.entries(sideData?.units || {})) {
        if (spec?.covers) COVERS_MAP_UNITS.set(id, spec.covers);
    }
}

const BUILDING_LABELS = Object.freeze({
    hq: "Headquarters",
    "command-post": "Sector Command Post",
    "assay-institute": "Central Assay Institute",
    power: "Power Plant",
    "power-adv": "Clean Power Plant",
    "coal-power-station": "Coal Power Station",
    "crystal-ring-station": "Crystal Ring Power Station",
    refinery: "Refinery",
    "ore-works": "Cherenkovite Works",
    "assay-smelter": "Mineral Assay & Smelting Works",
    barracks: "Barracks",
    "guard-barracks": "Alpine Guard Barracks",
    factory: "Vehicle Factory",
    "tank-works": "Tank Works",
    "ordnance-hall": "Precision Ordnance Hall",
    radar: "Radar Centre",
    "radar-station": "Radar Station",
    "fire-control-station": "Fire-Control Station",
    airfield: "Airfield",
    repair: "Repair Bay"
});

export class MissionValidationError extends Error {
    constructor(errors, missionId = "unknown") {
        const list = Array.isArray(errors) ? errors : [{ path: "", message: String(errors) }];
        const summary = list.map((e) => (e.path ? `${e.path}: ${e.message}` : e.message)).join("; ");
        super(`Invalid mission "${missionId}": ${summary}`);
        this.name = "MissionValidationError";
        this.missionId = missionId;
        this.errors = list;
    }
}

function getBuildingRole(type, buildingDefs = null, faction = null) {
    if (!type) return null;
    if (COVERS_MAP_BUILDINGS.has(type)) return COVERS_MAP_BUILDINGS.get(type);
    if (buildingDefs) {
        const resolved = roleOf(type, buildingDefs, faction, "buildings");
        if (resolved) return resolved;
    }
    return type;
}

function getUnitRole(type, unitDefs = null, faction = null) {
    if (!type) return null;
    if (COVERS_MAP_UNITS.has(type)) return COVERS_MAP_UNITS.get(type);
    if (unitDefs) {
        const resolved = roleOf(type, unitDefs, faction, "units");
        if (resolved) return resolved;
    }
    return type;
}

export function isHqType(type, buildingDefs = null, faction = null) {
    if (!type) return false;
    if (type === "hq") return true;
    if (getBuildingRole(type, buildingDefs, faction) === "hq") return true;
    return hasBuildingCapability(type, "headquarters", buildingDefs);
}

export function isRefineryType(type, buildingDefs = null, faction = null) {
    if (!type || isHqType(type, buildingDefs, faction)) return false;
    if (type === "refinery") return true;
    if (getBuildingRole(type, buildingDefs, faction) === "refinery") return true;
    return hasBuildingCapability(type, "dropoff", buildingDefs);
}

export function isBuilderType(type, unitDefs = null, faction = null) {
    if (!type) return false;
    if (type === "builder" || type === "mcv" || type === "salvage-crawler") return true;
    if (getUnitRole(type, unitDefs, faction) === "builder") return true;
    return hasUnitCapability(type, "builder", unitDefs);
}

function labelForBuildingType(type) {
    if (!type) return "building";
    if (BUILDING_LABELS[type]) return BUILDING_LABELS[type];
    return type.replace(/-/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function isEntityAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent?.(HealthComponent);
    return !hp || (!hp.isDead && hp.currentHealth > 0);
}

function buildingOwner(entity) {
    const b = entity.getComponent?.(BuildingComponent);
    return b?.playerId ?? b?.faction ?? null;
}

function buildingTileRect(entity, tileSize = DEFAULT_TILE_SIZE) {
    const tr = entity.getComponent?.(TransformComponent);
    const b = entity.getComponent?.(BuildingComponent);
    if (!tr || !b) return { tx: 0, ty: 0, width: 1, height: 1 };
    const width = Math.max(1, Math.round((b.footprintWidth || tileSize) / tileSize));
    const height = Math.max(1, Math.round((b.footprintHeight || tileSize) / tileSize));
    const tx = Math.round(tr.x / tileSize - width / 2);
    const ty = Math.round(tr.y / tileSize - height / 2);
    return { tx, ty, width, height };
}

function rectsOverlap(a, b) {
    return a.tx < b.x + b.width
        && a.tx + a.width > b.x
        && a.ty < b.y + b.height
        && a.ty + a.height > b.y;
}

function ruleTypesList(rule) {
    const out = [];
    if (rule?.buildingType) out.push(rule.buildingType);
    if (Array.isArray(rule?.types)) out.push(...rule.types);
    return out;
}

function typeMatchesRule(type, ruleTypes, buildingDefs = null, faction = null) {
    if (ruleTypes.length === 0) return true;
    const role = getBuildingRole(type, buildingDefs, faction);
    for (const wanted of ruleTypes) {
        if (type === wanted) return true;
        if (role && role === wanted) return true;
        const wantedRole = getBuildingRole(wanted, buildingDefs, faction);
        if (role && wantedRole && role === wantedRole) return true;
    }
    return false;
}

function recordMatchesSelector(rec, rule, { buildingDefs = null, defaultOwner = null } = {}) {
    const wantedOwner = rule?.owner ?? defaultOwner;
    if (wantedOwner && rec.owner && rec.owner !== wantedOwner) return false;

    if (rule?.id !== undefined) {
        const matchesId = rec.id === rule.id
            || (typeof rule.id === "string" && (rec.tag === rule.id || String(rec.id) === rule.id));
        if (!matchesId) return false;
    }

    const wantedTypes = ruleTypesList(rule);
    if (wantedTypes.length > 0 && !typeMatchesRule(rec.type, wantedTypes, buildingDefs, rec.faction)) {
        return false;
    }

    if (rule?.area) {
        if (!rec.tile || !rectsOverlap(rec.tile, rule.area)) return false;
    }

    return true;
}

function deterministicPick(candidates, rule, fallbackSeed = 1) {
    const sorted = [...candidates].sort((a, b) => {
        const na = typeof a.id === "number" ? a.id : 0;
        const nb = typeof b.id === "number" ? b.id : 0;
        if (na !== nb) return na - nb;
        return String(a.id).localeCompare(String(b.id));
    });
    if (!Number.isInteger(rule?.count) || rule.count >= sorted.length) return sorted;
    const rng = createRngFn(rule.seed ?? fallbackSeed ?? 1);
    for (let i = sorted.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = sorted[i];
        sorted[i] = sorted[j];
        sorted[j] = tmp;
    }
    return sorted.slice(0, rule.count);
}

function gatherGrants(mission, { playerSide = null, buildingDefs = null, unitDefs = null } = {}) {
    const faction = mission.faction;
    const acceptedOwners = new Set([playerSide, faction, "player"].filter(Boolean));
    let givesHq = false;
    let givesRefinery = false;
    let givesBuilder = false;

    const inspectSpec = (kind, type, owner) => {
        if (owner && acceptedOwners.size > 0 && !acceptedOwners.has(owner)) return;
        if (kind === "unit") {
            if (isBuilderType(type, unitDefs, faction)) givesBuilder = true;
        } else if (kind === "building") {
            if (isHqType(type, buildingDefs, faction)) givesHq = true;
            if (isRefineryType(type, buildingDefs, faction)) givesRefinery = true;
        }
    };

    for (const rep of mission.baseDamage?.replacements || []) {
        inspectSpec(rep.kind, rep.type, rep.owner ?? playerSide ?? faction);
    }
    for (const u of mission.map?.startingUnits || []) {
        inspectSpec("unit", u.type, playerSide ?? faction);
    }
    for (const b of mission.map?.startingBuildings || []) {
        inspectSpec("building", b.type, playerSide ?? faction);
    }
    for (const s of mission.spawns || []) {
        inspectSpec(s.kind, s.type, s.owner);
    }

    return { givesHq, givesRefinery, givesBuilder };
}

function normalizeStandingRecords(carryOver = null, standingBuildings = null, tileSize = DEFAULT_TILE_SIZE, defaultOwner = null) {
    if (Array.isArray(standingBuildings)) {
        return standingBuildings.map((b, idx) => ({
            id: b.id ?? idx + 1,
            tag: b.tag ?? b.missionTag ?? null,
            type: b.type ?? b.buildingType,
            owner: b.owner ?? b.playerId ?? b.faction ?? defaultOwner,
            faction: b.faction ?? b.owner ?? defaultOwner,
            tile: b.tile
                ? {
                    tx: b.tile.tx ?? b.tile.x ?? 0,
                    ty: b.tile.ty ?? b.tile.y ?? 0,
                    width: b.tile.width ?? 1,
                    height: b.tile.height ?? 1
                }
                : null
        }));
    }
    const raw = carryOver?.payload ?? carryOver;
    if (raw && Array.isArray(raw.buildings)) {
        return raw.buildings.map((b) => {
            const ownerObj = b.owner && typeof b.owner === "object" ? b.owner : null;
            const owner = ownerObj
                ? (ownerObj.playerId ?? ownerObj.faction ?? defaultOwner)
                : (b.owner ?? b.playerId ?? b.faction ?? defaultOwner);
            const faction = ownerObj
                ? (ownerObj.formerFaction ?? ownerObj.faction ?? owner)
                : (b.formerFaction ?? b.faction ?? owner);
            return {
                id: b.id,
                tag: b.missionTag ?? b.tag ?? null,
                type: b.buildingType ?? b.type,
                owner,
                faction,
                tile: b.tile
                    ? {
                        tx: b.tile.tx ?? 0,
                        ty: b.tile.ty ?? 0,
                        width: b.tile.width ?? 1,
                        height: b.tile.height ?? 1
                    }
                    : { tx: 0, ty: 0, width: Math.max(1, Math.round(tileSize / tileSize)), height: 1 }
            };
        });
    }
    return null;
}

const NO_BASE = "leaves the player with no HQ and no builder (or set allowNoBase: true)";

/**
 * A mission can be won with the last headquarters in ruins and no builder left. Then the next one brings a builder, so
 * that the campaign goes on.
 * @returns {object} the mission, or a copy of it with the builder
 */
export function withBuilderIfNoBase(mission, options = {}) {
    if (!checkMissionSurvivability(mission, options).some(({ message }) => message === NO_BASE)) return mission;
    const { baseDamage } = mission;
    return {
        ...mission,
        baseDamage: { ...baseDamage, replacements: [...(baseDamage?.replacements ?? []), { kind: "unit", type: "builder" }] }
    };
}

/**
 * Verify CM03 Do #3: unless `allowNoBase: true`, a mission must never leave
 * the player without a way to build or replace a destroyed HQ or last refinery.
 */
export function checkMissionSurvivability(mission, {
    carryOver = null,
    standingBuildings = null,
    standingBuilders = 0,
    buildingDefs = null,
    unitDefs = null,
    playerSide = null,
    tileSize = DEFAULT_TILE_SIZE
} = {}) {
    const errors = [];
    if (!mission || mission.allowNoBase === true) return errors;

    const owner = playerSide ?? mission.faction;
    const grants = gatherGrants(mission, { playerSide: owner, buildingDefs, unitDefs });
    const records = normalizeStandingRecords(carryOver, standingBuildings, tileSize, owner);
    const destroyedRules = mission.baseDamage?.destroyed || [];

    if (records) {
        const playerBuildings = records.filter((rec) => !owner || !rec.owner || rec.owner === owner);
        const destroyedIds = new Set();
        for (const rule of destroyedRules) {
            const matched = playerBuildings.filter(
                (rec) => !destroyedIds.has(rec.id) && recordMatchesSelector(rec, rule, { buildingDefs, defaultOwner: owner })
            );
            for (const victim of deterministicPick(matched, rule, mission.baseDamage?.seed ?? 1)) {
                destroyedIds.add(victim.id);
            }
        }
        const initialHqs = playerBuildings.filter((b) => isHqType(b.type, buildingDefs, b.faction));
        const survivingHqs = initialHqs.filter((b) => !destroyedIds.has(b.id));
        const initialRefs = playerBuildings.filter((b) => isRefineryType(b.type, buildingDefs, b.faction));
        const survivingRefs = initialRefs.filter((b) => !destroyedIds.has(b.id));

        const hqDestroyed = initialHqs.length > survivingHqs.length;
        const refDestroyed = initialRefs.length > survivingRefs.length;

        if (hqDestroyed && survivingHqs.length === 0 && !grants.givesHq && !grants.givesBuilder) {
            errors.push({
                path: "baseDamage.destroyed",
                message: "destroys the player's HQ without providing a replacement HQ or builder (or set allowNoBase: true)"
            });
        }
        if (refDestroyed && survivingRefs.length === 0 && !grants.givesRefinery && !grants.givesBuilder) {
            errors.push({
                path: "baseDamage.destroyed",
                message: "destroys the player's last refinery without providing a replacement refinery or builder (or set allowNoBase: true)"
            });
        }
        const carried = (carryOver?.payload ?? carryOver)?.veterans ?? [];
        const builders = standingBuilders + carried.filter((v) => isBuilderType(v.unitType, unitDefs, v.faction)).length;
        if (survivingHqs.length === 0 && !grants.givesHq && builders === 0 && !grants.givesBuilder) {
            errors.push({ path: "baseDamage", message: NO_BASE });
        }
        return errors;
    }

    // Static load-time check when no standing base snapshot is attached yet.
    const destroysHqRule = destroyedRules.some((r) => ruleTypesList(r).some((t) => isHqType(t, buildingDefs, mission.faction)));
    const destroysRefRule = destroyedRules.some((r) => ruleTypesList(r).some((t) => isRefineryType(t, buildingDefs, mission.faction)));

    if (destroysHqRule && !grants.givesHq && !grants.givesBuilder) {
        errors.push({
            path: "baseDamage.destroyed",
            message: "destroys an HQ without providing a replacement HQ or builder (or set allowNoBase: true)"
        });
    }
    if (destroysRefRule && !grants.givesRefinery && !grants.givesBuilder) {
        errors.push({
            path: "baseDamage.destroyed",
            message: "destroys a refinery without providing a replacement refinery or builder (or set allowNoBase: true)"
        });
    }
    if (mission.missionNumber === 1 && mission.map
        && (Array.isArray(mission.map.startingUnits) || Array.isArray(mission.map.startingBuildings))
        && !grants.givesHq && !grants.givesBuilder) {
        errors.push({
            path: "map",
            message: "Mission 1 defines starting units/buildings with neither an HQ nor a builder (or set allowNoBase: true)"
        });
    }

    return errors;
}

/**
 * Validate a mission object against `mission.schema.json`, cross-field rules,
 * and CM03 Do #3 survivability checks.
 */
export function validateMissionFile(missionInput, options = {}) {
    let mission = missionInput;
    if (typeof missionInput === "string") {
        try {
            mission = JSON.parse(missionInput);
        } catch (err) {
            return {
                valid: false,
                errors: [{ path: "", message: `invalid JSON: ${err.message}` }],
                mission: null
            };
        }
    }
    const errors = validateSchema(mission, missionSchema);
    if (!mission || typeof mission !== "object" || Array.isArray(mission)) {
        return { valid: false, errors, mission: null };
    }

    const goalIds = new Set();
    for (let i = 0; i < (mission.goals || []).length; i++) {
        const goal = mission.goals[i];
        const basePath = `goals[${i}]`;
        if (!goal || typeof goal !== "object") continue;
        if (goalIds.has(goal.id)) {
            errors.push({ path: `${basePath}.id`, message: `duplicate goal id "${goal.id}"` });
        } else if (goal.id) {
            goalIds.add(goal.id);
        }

        if (goal.type === "destroy" && !goal.targetTag && !goal.targetType && !goal.targetSide && !goal.area) {
            errors.push({ path: basePath, message: "destroy goal must specify targetTag, targetType, targetSide, or area" });
        } else if (goal.type === "hold") {
            if (!(goal.durationSeconds > 0)) {
                errors.push({ path: `${basePath}.durationSeconds`, message: "hold goal requires durationSeconds > 0" });
            }
            if (!goal.area && !goal.targetTag && !goal.targetType) {
                errors.push({ path: basePath, message: "hold goal must specify area, targetTag, or targetType" });
            }
        } else if (goal.type === "capture" && !goal.targetTag && !goal.targetType && !goal.area) {
            errors.push({ path: basePath, message: "capture goal must specify targetTag, targetType, or area" });
        } else if (goal.type === "gather") {
            if (!goal.resource || !VALID_RESOURCES.has(goal.resource)) {
                errors.push({ path: `${basePath}.resource`, message: `unknown resource "${goal.resource}"` });
            }
            if (!Number.isInteger(goal.amount) || goal.amount < 1) {
                errors.push({ path: `${basePath}.amount`, message: "gather goal requires integer amount >= 1" });
            }
        } else if (goal.type === "bring" && !goal.area) {
            errors.push({ path: `${basePath}.area`, message: "bring goal requires area" });
        } else if (goal.type === "convoy-escort" || goal.type === "convoy-ambush") {
            const convoyIds = new Set((mission.convoys || []).map((c) => c?.id).filter(Boolean));
            for (const id of goal.convoyIds ?? [goal.convoyId]) {
                if (!id || !convoyIds.has(id)) errors.push({ path: `${basePath}.convoyId`, message: `references unknown convoy id "${id}"` });
            }
            if (goal.type === "convoy-escort" && !(Number(goal.minArrived) >= 1)) {
                errors.push({ path: `${basePath}.minArrived`, message: "convoy-escort goal requires minArrived >= 1" });
            }
            if (goal.type === "convoy-ambush" && !(Number(goal.minDestroyed) >= 1) && !(Number(goal.minRaidedCrates) >= 1)) {
                errors.push({ path: basePath, message: "convoy-ambush goal requires minDestroyed >= 1 or minRaidedCrates >= 1" });
            }
        } else if (goal.type === "evacuate") {
            const groupIds = new Set((mission.evacuees || []).map(({ id }) => id));
            const asked = goal.groupIds ?? (goal.groupId ? [goal.groupId] : []);
            if (groupIds.size === 0) errors.push({ path: basePath, message: "evacuate goal needs mission.evacuees" });
            for (const id of asked.filter((groupId) => !groupIds.has(groupId))) {
                errors.push({ path: basePath, message: `references unknown evacuee group "${id}"` });
            }
        } else if ((goal.type === "seal" || goal.type === "clear-crystal") && !goal.area) {
            errors.push({ path: `${basePath}.area`, message: `${goal.type} goal requires area` });
        } else if (goal.type === "keep-out") {
            if (!goal.area) errors.push({ path: `${basePath}.area`, message: "keep-out goal requires area" });
            if (!goal.targetTag && !goal.targetSide) {
                errors.push({ path: basePath, message: "keep-out goal must specify targetTag or targetSide" });
            }
            const allGoals = new Set((mission.goals || []).map((other) => other?.id));
            if (!goal.until?.length || goal.until.some((id) => !allGoals.has(id))) {
                errors.push({ path: `${basePath}.until`, message: "keep-out goal must list the goals in until after which it is done" });
            }
        } else if (goal.type === "power-ring-finale" && !mission.powerRingFinale && !goal.perspective) {
            errors.push({ path: basePath, message: "power-ring-finale goal requires mission.powerRingFinale or goal.perspective" });
        }
    }

    for (let i = 0; i < (mission.diplomacy || []).length; i++) {
        const rule = mission.diplomacy[i];
        if (rule && rule.sideA && rule.sideB && rule.sideA === rule.sideB) {
            errors.push({ path: `diplomacy[${i}]`, message: `diplomacy rule cannot target same side "${rule.sideA}"` });
        }
    }

    const evacueeIds = new Set((mission.evacuees || []).map((group) => group?.id));
    const eventIds = new Set();
    for (let i = 0; i < (mission.events || []).length; i++) {
        const ev = mission.events[i];
        const basePath = `events[${i}]`;
        if (!ev || typeof ev !== "object") continue;
        if (eventIds.has(ev.id)) {
            errors.push({ path: `${basePath}.id`, message: `duplicate event id "${ev.id}"` });
        } else if (ev.id) {
            eventIds.add(ev.id);
        }
        const tr = ev.trigger;
        if (tr?.type === "timer" && !(Number.isFinite(tr.atSeconds) && tr.atSeconds >= 0)) {
            errors.push({ path: `${basePath}.trigger.atSeconds`, message: "timer trigger requires atSeconds >= 0" });
        } else if (tr?.type === "enter-area" && !tr.area) {
            errors.push({ path: `${basePath}.trigger.area`, message: "enter-area trigger requires area" });
        } else if (tr?.type === "goal-done" && (!tr.goalId || !goalIds.has(tr.goalId))) {
            errors.push({ path: `${basePath}.trigger.goalId`, message: `references unknown goal id "${tr.goalId}"` });
        } else if (tr?.type === "evacuees" && (!tr.stage || (tr.groupId && !evacueeIds.has(tr.groupId)))) {
            errors.push({ path: `${basePath}.trigger`, message: "evacuees trigger requires a stage and a known groupId" });
        }
        for (const [j, action] of (ev.actions || []).entries()) {
            if (action?.type === "release-evacuees" && !evacueeIds.has(action.groupId)) {
                errors.push({ path: `${basePath}.actions[${j}].groupId`, message: `references unknown evacuee group "${action.groupId}"` });
            }
            if (action?.type === "reveal-goal" && !goalIds.has(action.goalId)) {
                errors.push({ path: `${basePath}.actions[${j}].goalId`, message: `references unknown goal id "${action.goalId}"` });
            }
        }
    }

    errors.push(...checkMissionSurvivability(mission, options));

    return {
        valid: errors.length === 0,
        errors,
        mission: errors.length === 0 ? mission : null
    };
}

/**
 * Parse and validate a mission file object or JSON string, throwing
 * `MissionValidationError` if schema, cross-field, or survivability checks fail.
 */
export function loadMissionFile(missionInput, options = {}) {
    const res = validateMissionFile(missionInput, options);
    if (!res.valid) {
        const id = (missionInput && typeof missionInput === "object" && missionInput.id) || "unknown";
        throw new MissionValidationError(res.errors, id);
    }
    return JSON.parse(JSON.stringify(res.mission));
}

/** A straight railway or pipe of a mission's own, from tile to tile. It joins no two stations, so no goods train runs on it. */
function layMissionLine({ type, tx, ty, to }, { world, entityFactory, tileSize, owner }) {
    const { post: postType, postEvery } = entityFactory?.gameData?.rules?.lines?.[type] ?? { post: "rail", postEvery: 3 };
    const steps = Math.max(1, Math.round(Math.hypot(to.tx - tx, to.ty - ty) / postEvery));
    const tiles = Array.from({ length: steps + 1 }, (_, i) => [
        Math.round(tx + (to.tx - tx) * i / steps), Math.round(ty + (to.ty - ty) * i / steps)
    ]);
    const key = -(ty * 4096 + tx + 1); // no building has such an id, and two lines never share one
    return tiles.map(([x, y], index) => {
        const post = entityFactory?.createBuilding?.(postType, (x + 0.5) * tileSize, (y + 0.5) * tileSize, owner);
        if (!post) return null;
        const building = post.getComponent(BuildingComponent);
        building.constructing = false;
        building.constructionProgress = 1;
        post.addComponent(new LinePostComponent(type, key, key - 1, index, tiles));
        world.refreshEntity(post);
        return post;
    }).filter(Boolean);
}

/**
 * Shared deterministic entity spawner for mission units, buildings, and replacements.
 * Works both with `EntityFactory` (browser/full game) and headless `World` tests.
 */
export function spawnEntitySpec(spec, {
    world,
    tileMap = null,
    entityFactory = null,
    defaultOwner = "factionA",
    fallbackTile = null,
    playerSide = null,
    rules = null
} = {}) {
    if (!world || !spec) return [];
    const tileSize = tileMap?.tileSize ?? entityFactory?.gameData?.getTileSize?.() ?? DEFAULT_TILE_SIZE;
    const owner = spec.owner ?? defaultOwner;
    const tx = Number.isInteger(spec.tx) ? spec.tx : (fallbackTile?.tx ?? 4);
    const ty = Number.isInteger(spec.ty) ? spec.ty : (fallbackTile?.ty ?? 4);
    if (spec.kind === "line") return layMissionLine(spec, { world, entityFactory, tileSize, owner });
    const count = spec.kind === "unit" ? Math.max(1, Math.trunc(spec.count ?? 1)) : 1;
    const created = [];

    for (let i = 0; i < count; i++) {
        // Side by side with room between them: wide vehicles that start on top of each other never get going
        const room = created[0]?.getComponent?.(MovementComponent)?.navWidth || 1;
        const col = count > 1 ? (i % 4) * room : 0;
        const row = count > 1 ? Math.floor(i / 4) * room : 0;
        const spawnTx = tileMap ? Math.min(tileMap.width - 1, Math.max(0, tx + col)) : tx + col;
        const spawnTy = tileMap ? Math.min(tileMap.height - 1, Math.max(0, ty + row)) : ty + row;
        const wx = (spawnTx + 0.5) * tileSize;
        const wy = (spawnTy + 0.5) * tileSize;
        let entity = null;

        if (spec.kind === "building") {
            if (entityFactory?.createBuilding) {
                entity = entityFactory.createBuilding(spec.type, wx, wy, owner);
            }
            if (!entity) {
                entity = world.createEntity();
                entity.addComponent(new TransformComponent(wx, wy));
                entity.addComponent(new HealthComponent(500));
                const b = new BuildingComponent(spec.type, owner, 0, owner);
                b.footprintWidth = tileSize * 2;
                b.footprintHeight = tileSize * 2;
                b.isHeadquarters = isHqType(spec.type);
                b.isDropoff = isRefineryType(spec.type);
                b.isRadar = spec.type === "radar" || getBuildingRole(spec.type) === "radar";
                entity.addComponent(b);
                entity.addComponent(new SelectableComponent(5));
                entity.addComponent(new CommandComponent());
                world.refreshEntity(entity);
            }
            const b = entity.getComponent?.(BuildingComponent);
            if (b) {
                b.constructing = false;
                b.constructionProgress = 1;
                if (spec.facing !== undefined) b.facing = spec.facing;
                if (spec.tag) b.missionTag = spec.tag;
                if (spec.neverSmokes === true || isSmokelessStoryBuilding(spec.type)) b.neverSmokes = true;
                if (spec.setpieceAnimation) b.setpieceAnimation = spec.setpieceAnimation;
                if (tileMap && b.blocksGround !== false) {
                    const fw = Math.max(1, Math.round((b.footprintWidth || tileSize) / tileSize));
                    const fh = Math.max(1, Math.round((b.footprintHeight || tileSize) / tileSize));
                    const left = Math.round(wx / tileSize - fw / 2);
                    const top = Math.round(wy / tileSize - fh / 2);
                    tileMap.setBuildingOccupancy(entity.id, left, top, fw, fh);
                    // Stand on the tiles it takes up: a building two tiles wide has its middle between them
                    const at = entity.getComponent(TransformComponent);
                    at.x = (left + fw / 2) * tileSize;
                    at.y = (top + fh / 2) * tileSize;
                }
            }
        } else {
            if (entityFactory?.createUnit) {
                entity = entityFactory.createUnit(
                    spec.type,
                    wx,
                    wy,
                    owner,
                    spec.paintVariant ? { paintVariant: spec.paintVariant } : undefined
                );
            }
            if (!entity) {
                entity = world.createEntity();
                entity.addComponent(new TransformComponent(wx, wy));
                entity.addComponent(new HealthComponent(100));
                const u = new UnitComponent(spec.type, owner, 0, owner);
                u.isBuilder = isBuilderType(spec.type);
                if (spec.paintVariant) u.paintVariant = spec.paintVariant;
                entity.addComponent(u);
                const mv = new MovementComponent();
                mv.speed = 120;
                entity.addComponent(mv);
                entity.addComponent(new SelectableComponent(1));
                entity.addComponent(new CommandComponent());
                world.refreshEntity(entity);
            }
            const u = entity.getComponent?.(UnitComponent);
            if (u) {
                if (spec.tag) u.missionTag = spec.tag;
                if (playerSide && owner === playerSide) u.playerControlled = true;
                if (spec.paintVariant && !u.paintVariant) u.paintVariant = spec.paintVariant;
            }
            if (Number.isInteger(spec.rank) && spec.rank > 0) {
                setEntityVeterancyRank(entity, spec.rank, { rules: rules?.veterancy, grantThresholdXp: true });
            }
        }

        if (spec.tag) entity.missionTag = spec.tag;
        if (Number.isFinite(spec.healthShare) && spec.healthShare > 0 && spec.healthShare < 1) {
            const hp = entity.getComponent?.(HealthComponent);
            if (hp) {
                hp.currentHealth = Math.max(1, Math.round(hp.maxHealth * spec.healthShare));
                hp.isDead = false;
            }
            const b = entity.getComponent?.(BuildingComponent);
            if (b) {
                const state = getBuildingDamageState((hp?.currentHealth ?? 1) / (hp?.maxHealth || 1));
                b.damageState = state;
                b.smoking = state === "damaged" || state === "critical";
                b.burning = state === "critical";
            }
        }
        created.push(entity);
    }
    return created;
}

/**
 * Apply a mission's inter-mission `baseDamage` rules to live ECS entities,
 * enforcing CM03 Do #3 survivability before mutating the world.
 */
export function applyMissionBaseDamage({
    world,
    tileMap = null,
    mission,
    playerSide = null,
    entityFactory = null,
    buildingDefs = null,
    unitDefs = null,
    rules = null
} = {}) {
    if (!world || !mission) {
        return { destroyed: [], damaged: [], replacements: [] };
    }
    const owner = playerSide ?? mission.faction;
    const tileSize = tileMap?.tileSize ?? entityFactory?.gameData?.getTileSize?.() ?? DEFAULT_TILE_SIZE;
    const baseDamage = mission.baseDamage;
    if (!baseDamage) {
        return { destroyed: [], damaged: [], replacements: [] };
    }

    const liveEntities = Array.from(world.entities || []);
    const liveBuildings = liveEntities.filter((e) => isEntityAlive(e) && e.getComponent?.(BuildingComponent));
    const liveBuilders = liveEntities.filter((e) => {
        if (!isEntityAlive(e)) return false;
        const u = e.getComponent?.(UnitComponent);
        if (!u || (owner && (u.playerId ?? u.faction) !== owner)) return false;
        return Boolean(u.isBuilder) || isBuilderType(u.unitType, unitDefs, u.faction);
    }).length;

    const entityById = new Map();
    const records = liveBuildings.map((entity) => {
        const b = entity.getComponent(BuildingComponent);
        const rec = {
            id: entity.id,
            tag: entity.missionTag ?? b.missionTag ?? null,
            type: b.buildingType,
            owner: b.playerId ?? b.faction,
            faction: b.faction,
            tile: buildingTileRect(entity, tileSize)
        };
        entityById.set(entity.id, entity);
        return rec;
    });

    const survivabilityErrors = checkMissionSurvivability(mission, {
        standingBuildings: records,
        standingBuilders: liveBuilders,
        buildingDefs,
        unitDefs,
        playerSide: owner,
        tileSize
    });
    if (survivabilityErrors.length > 0) {
        throw new MissionValidationError(survivabilityErrors, mission.id);
    }

    const destroyedRecords = [];
    const destroyedIds = new Set();
    for (const rule of baseDamage.destroyed || []) {
        const candidates = records.filter(
            (rec) => !destroyedIds.has(rec.id) && recordMatchesSelector(rec, rule, { buildingDefs, defaultOwner: owner })
        );
        const picked = deterministicPick(candidates, rule, baseDamage.seed ?? 1);
        for (const rec of picked) {
            const entity = entityById.get(rec.id);
            if (!entity) continue;
            destroyedIds.add(rec.id);
            const b = entity.getComponent(BuildingComponent);
            const tr = entity.getComponent(TransformComponent);
            tileMap?.clearBuildingOccupancy?.(entity.id);

            // Clean up any line posts connected to the destroyed building.
            for (const other of Array.from(world.entities || [])) {
                const post = other?.getComponent?.(LinePostComponent);
                if (post && (post.from === entity.id || post.to === entity.id)) {
                    world.removeEntity(other);
                }
            }

            if (tr) {
                const rubble = world.createEntity();
                rubble.addComponent(new TransformComponent(tr.x, tr.y));
                // durationMs = 0 keeps mission-history rubble visible permanently
                rubble.addComponent(new RubbleComponent(
                    b.buildingType,
                    b.faction,
                    b.footprintWidth || tileSize,
                    b.footprintHeight || tileSize,
                    world.simTimeMs || 0,
                    0,
                    buildingOwner(entity) ?? b.faction
                ));
                world.refreshEntity(rubble);
            }

            entity.active = false;
            world.removeEntity(entity);
            destroyedRecords.push({
                id: rec.id,
                buildingType: b.buildingType,
                label: labelForBuildingType(b.buildingType),
                owner: rec.owner,
                reason: rule.reason ?? baseDamage.cause ?? null,
                tile: rec.tile
            });
        }
    }

    const damagedRecords = [];
    const damagedIds = new Set();
    for (const rule of baseDamage.damaged || []) {
        const candidates = records.filter(
            (rec) => !destroyedIds.has(rec.id) && !damagedIds.has(rec.id) && recordMatchesSelector(rec, rule, { buildingDefs, defaultOwner: owner })
        );
        const picked = deterministicPick(candidates, rule, baseDamage.seed ?? 1);
        for (const rec of picked) {
            const entity = entityById.get(rec.id);
            if (!entity) continue;
            damagedIds.add(rec.id);
            const b = entity.getComponent(BuildingComponent);
            const hp = entity.getComponent(HealthComponent);
            if (!hp) continue;
            const targetHp = Math.max(1, Math.min(hp.maxHealth, Math.round(hp.maxHealth * rule.healthShare)));
            hp.currentHealth = targetHp;
            hp.isDead = false;
            const ratio = hp.maxHealth > 0 ? hp.currentHealth / hp.maxHealth : 0;
            const nextState = getBuildingDamageState(ratio);
            b.damageState = nextState;
            b.smoking = nextState === "damaged" || nextState === "critical";
            b.burning = nextState === "critical";
            damagedRecords.push({
                id: rec.id,
                buildingType: b.buildingType,
                label: labelForBuildingType(b.buildingType),
                owner: rec.owner,
                healthShare: ratio,
                damageState: nextState,
                reason: rule.reason ?? baseDamage.cause ?? null,
                tile: rec.tile
            });
        }
    }

    const fallbackTile = destroyedRecords[0]?.tile
        ? { tx: destroyedRecords[0].tile.tx, ty: destroyedRecords[0].tile.ty }
        : (records[0]?.tile ? { tx: records[0].tile.tx + 4, ty: records[0].tile.ty } : { tx: 8, ty: 8 });
    const replacementRecords = [];
    for (const spec of baseDamage.replacements || []) {
        const spawned = spawnEntitySpec(spec, {
            world,
            tileMap,
            entityFactory,
            defaultOwner: owner,
            fallbackTile,
            rules
        });
        for (const e of spawned) {
            replacementRecords.push({
                id: e.id,
                kind: spec.kind,
                type: spec.type,
                owner: spec.owner ?? owner
            });
        }
    }

    world.cleanupEntities?.();
    return {
        destroyed: destroyedRecords,
        damaged: damagedRecords,
        replacements: replacementRecords
    };
}

/**
 * Format a clear human-readable summary of base losses for the mission briefing (CM03 Do #4).
 */
export function formatMissionLossSummary(losses = null, cause = null) {
    const destroyed = losses?.destroyed || [];
    const damaged = losses?.damaged || [];
    const replacements = losses?.replacements || [];
    if (destroyed.length === 0 && damaged.length === 0) return "";

    const parts = [];
    if (destroyed.length > 0) {
        const counts = new Map();
        for (const item of destroyed) {
            const label = item.label || labelForBuildingType(item.buildingType);
            counts.set(label, (counts.get(label) || 0) + 1);
        }
        const list = [...counts.entries()].map(([label, n]) => (n > 1 ? `${n}x ${label}` : label)).join(", ");
        parts.push(`Lost: ${list}`);
    }
    if (damaged.length > 0) {
        const list = damaged.map((item) => {
            const label = item.label || labelForBuildingType(item.buildingType);
            const pct = Math.round((item.healthShare ?? 0) * 100);
            return `${label} (${pct}%)`;
        }).join(", ");
        parts.push(`Damaged: ${list}`);
    }
    if (replacements.length > 0) {
        const list = replacements.map((r) => labelForBuildingType(r.type)).join(", ");
        parts.push(`Replacements sent: ${list}`);
    }
    const prefix = cause ? `Base report (${cause})` : "Base report";
    return `${prefix} — ${parts.join(". ")}.`;
}

/**
 * Combine mission briefing fields with the computed inter-mission loss report (CM03 Do #4).
 */
export function buildMissionBriefing(mission, losses = null) {
    const base = mission?.briefing || { summary: "" };
    const lossSummary = formatMissionLossSummary(losses, mission?.baseDamage?.cause ?? null);
    const paragraphs = [
        base.summary,
        ...(Array.isArray(base.paragraphs) ? base.paragraphs : [])
    ].filter(Boolean);
    if (lossSummary) {
        paragraphs.push(base.lossIntro ? `${base.lossIntro} ${lossSummary}` : lossSummary);
    }
    return {
        title: base.title ?? mission?.title ?? "Mission Briefing",
        location: base.location ?? "",
        date: base.date ?? "",
        speaker: base.speaker ?? "",
        summary: base.summary ?? "",
        lossSummary,
        paragraphs,
        fullText: paragraphs.join("\n\n"),
        storyboardId: base.storyboardId ?? null,
        channels: Array.isArray(base.channels) ? base.channels : []
    };
}

/**
 * Canonical CM03 sample mission: destroys one named building (`radar`) to rubble
 * and damages two power plants (`power-adv` at 50% smoking, `power` at 20% burning).
 */
export const SAMPLE_TEST_MISSION = Object.freeze({
    id: "cm03-sample-sector-watch",
    campaignId: "un-red-ring",
    era: "1950",
    faction: "factionA",
    missionNumber: 2,
    title: "Sector Watch",
    introduces: ["radar-station"],
    autosaveOnGoal: true,
    confirmBeforeFinish: true,
    allowSaveAnytime: true,
    briefing: {
        title: "Operation Sector Watch",
        location: "Marsa Zarqa Perimeter",
        date: "14 March 1954",
        speaker: "Commandant Hollis",
        summary: "An artillery barrage struck the perimeter overnight. Hold the sector and clear the forward spotter post.",
        lossIntro: "Engineering assessment from the overnight shelling:"
    },
    baseDamage: {
        seed: 1954,
        cause: "overnight artillery barrage",
        destroyed: [
            { buildingType: "radar", count: 1, reason: "Direct shell hit destroyed the dish tower." }
        ],
        damaged: [
            { buildingType: "power-adv", count: 1, healthShare: 0.5, reason: "Shrapnel cracked the outer condenser." },
            { buildingType: "power", count: 1, healthShare: 0.2, reason: "Boiler fire still burning in the turbine hall." }
        ]
    },
    goals: [
        {
            id: "clear-spotter",
            type: "destroy",
            title: "Destroy the enemy forward post",
            what: "Eliminate the tagged enemy scout unit on the perimeter.",
            where: "North-east ridge approach.",
            why: "Stop them ranging more shells onto the damaged base.",
            approaches: ["Armor push along the main road", "Flank with infantry across the ridge"],
            hint: "Repair the two damaged power plants first so radar comes back online, then push up the main road with armour or flank along the north-east ridge.",
            targetTag: "enemy-spotter"
        }
    ],
    spawns: [
        { kind: "unit", type: "scout", owner: "player2", tx: 54, ty: 10, tag: "enemy-spotter" }
    ],
    events: [
        {
            id: "barrage-warning",
            trigger: { type: "timer", atSeconds: 0 },
            warningSeconds: 60,
            warningMessage: "Spotter bearing confirmed on the north-east ridge.",
            actions: [
                {
                    type: "message",
                    channel: "command",
                    speaker: "Commandant Hollis",
                    text: "Repair teams are on the power plants. Find and clear that forward spotter."
                }
            ]
        },
        {
            id: "ridge-raider-wave-1",
            trigger: { type: "timer", atSeconds: 120 },
            warningSeconds: 60,
            warningMessage: "Dust cloud on the north-east approach — enemy patrol sixty seconds out.",
            actions: [
                {
                    type: "spawn",
                    side: "player2",
                    spawns: [
                        { kind: "unit", type: "rifle", owner: "player2", tx: 46, ty: 14, count: 4, tag: "raider-wave-1" }
                    ]
                },
                {
                    type: "attack-move",
                    side: "player2",
                    tag: "raider-wave-1",
                    target: { tx: 18, ty: 18 }
                }
            ]
        },
        {
            id: "ridge-raider-wave-2",
            trigger: { type: "timer", atSeconds: 240 },
            warningSeconds: 60,
            warningMessage: "Armoured raiding column spotted moving down the ridge road.",
            actions: [
                {
                    type: "spawn",
                    side: "player2",
                    spawns: [
                        { kind: "unit", type: "rifle", owner: "player2", tx: 46, ty: 14, count: 4, tag: "raider-wave-2" },
                        { kind: "unit", type: "light-tank", owner: "player2", tx: 48, ty: 16, count: 2, tag: "raider-wave-2" }
                    ]
                },
                {
                    type: "attack-move",
                    side: "player2",
                    tag: "raider-wave-2",
                    target: { tx: 18, ty: 18 }
                }
            ]
        }
    ]
});
