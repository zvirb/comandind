/**
 * Building and object fire propagation, fuel explosions, and extinguishing (C20).
 *
 * Pure deterministic ECS module: no PIXI, DOM, wall-clock timers, or Math.random.
 * Uses a per-step spatial cell hash so 60+ burning buildings update well under
 * 0.3 ms per simulation step.
 */

import { DEFAULT_TILE_SIZE, TERRAIN } from "../../map/TileMap.js";
import { BuildingComponent, Component, HealthComponent, TransformComponent } from "../Component.js";
import { System } from "../System.js";
import { RubbleComponent } from "./BuildingDamageSystem.js";
import { OilFireComponent } from "./OilFireSystem.js";
import { splashShare } from "./splash.js";
import { distanceToEdge, halfSize, isInHangar } from "./targeting.js";
import { applyExplosionGroundMark, applyFireGroundMark } from "../../map/shelledAndBurntGround.js";

export const FLAMMABILITY = Object.freeze({
    NONE: "none",
    LOW: "low",
    HIGH: "high",
    FUEL: "fuel"
});

const VALID_FLAMMABILITY = new Set(Object.values(FLAMMABILITY));

export const DEFAULT_FIRE_RULES = Object.freeze({
    burnDamagePerSecondShare: 0.01,
    surfaceBurnoutSeconds: 12,
    fuelAlarmSeconds: 10,
    fuelExplosionDamage: 180,
    fuelExplosionRadiusTiles: 2.5,
    spreadRadiusTiles: 1.0,
    downwindSpreadRadiusTiles: 2.0,
    gapStopTiles: 3.0,
    roadBlocksSpread: true,
    spreadExposurePerSecond: Object.freeze({
        none: 0,
        low: 0.2,
        high: 0.5,
        fuel: 0.75
    }),
    windSpreadBoost: Object.freeze({
        calm: 0.75,
        breeze: 1.0,
        strong: 1.45
    }),
    extinguishPerSecond: Object.freeze({
        repair: 0.35,
        rain: 0.18,
        foam: 0.9,
        fireBrigade: 0.55
    }),
    objectFlammability: Object.freeze({
        crate: "high",
        haystack: "high",
        "timber-yard": "high",
        "wooden-bridge": "high",
        wreck: "low",
        "parked-vehicle": "low",
        "parked-aircraft": "fuel",
        "fuel-depot": "fuel",
        "petrol-station": "fuel",
        ammunition: "fuel"
    })
});

function mergeRules(overrides = null) {
    if (!overrides) return DEFAULT_FIRE_RULES;
    return {
        ...DEFAULT_FIRE_RULES,
        ...overrides,
        spreadExposurePerSecond: {
            ...DEFAULT_FIRE_RULES.spreadExposurePerSecond,
            ...(overrides.spreadExposurePerSecond || {})
        },
        windSpreadBoost: {
            ...DEFAULT_FIRE_RULES.windSpreadBoost,
            ...(overrides.windSpreadBoost || {})
        },
        extinguishPerSecond: {
            ...DEFAULT_FIRE_RULES.extinguishPerSecond,
            ...(overrides.extinguishPerSecond || {})
        },
        objectFlammability: {
            ...DEFAULT_FIRE_RULES.objectFlammability,
            ...(overrides.objectFlammability || {})
        }
    };
}

/**
 * Plain JSON-serializable fire state component (saved verbatim by SaveLoad.js).
 */
export class BuildingFireComponent extends Component {
    constructor({
        flammability = null,
        objectKind = null,
        onFire = false,
        fireIntensity = 0,
        burnCause = null,
        ignitedAtMs = null,
        fuelAlarmAtMs = null,
        fuelDetonated = false,
        spreadExposure = 0,
        disabledByFire = false
    } = {}) {
        super();
        this.flammability = VALID_FLAMMABILITY.has(flammability) ? flammability : null;
        this.objectKind = typeof objectKind === "string" && objectKind.length > 0 ? objectKind : null;
        this.onFire = Boolean(onFire);
        this.fireIntensity = Number.isFinite(fireIntensity) ? Math.max(0, Math.min(1, fireIntensity)) : 0;
        this.burnCause = typeof burnCause === "string" ? burnCause : null;
        this.ignitedAtMs = Number.isFinite(ignitedAtMs) ? ignitedAtMs : null;
        this.fuelAlarmAtMs = Number.isFinite(fuelAlarmAtMs) ? fuelAlarmAtMs : null;
        this.fuelDetonated = Boolean(fuelDetonated);
        this.spreadExposure = Number.isFinite(spreadExposure) ? Math.max(0, spreadExposure) : 0;
        this.disabledByFire = Boolean(disabledByFire);
    }
}

const PARKED_AIRCRAFT = "parked-aircraft";
/** A parked plane with less than this share of its health after a hit catches fire, whatever hit it. */
const PLANE_BURNS_BELOW = 0.5;

const flightOf = (entity) => entity?.components?.get?.("FuelComponent")?.flight ?? null;
const isAircraftWithTank = (entity) => flightOf(entity) !== null;
/** In the open on the ground of an airfield, where its tank can burn (B21). Not in the air, and not in a hangar. */
const isExposedAircraft = (entity) => flightOf(entity)?.isDown === true && !isInHangar(entity);

/**
 * Deterministic keyword fallback when neither component nor buildings.json
 * specifies `flammability`.
 */
function inferFlammabilityFromKey(key) {
    if (!key) return FLAMMABILITY.LOW;
    const k = String(key).toLowerCase();
    if (/fuel|petrol|oil|ammo|ammunition|ordnance|arsenal|refinery|petrochem|supply-depot|gas-depot|gasworks/.test(k)) {
        return FLAMMABILITY.FUEL;
    }
    if (/timber|wood|wooden|hay|straw|crate|thatch|tent|hut|farm|barn|print-shop|pavilion/.test(k)) {
        return FLAMMABILITY.HIGH;
    }
    if (/concrete|steel|earth|wall|bunker|pillbox|turret|aa-site|pier|quay|naval|substation|pylon|rail|pipe|sea-cable|sea-pipe|dragons-teeth/.test(k)) {
        return FLAMMABILITY.NONE;
    }
    return FLAMMABILITY.LOW;
}

/**
 * Resolve flammability (`none` | `low` | `high` | `fuel`) for any entity.
 */
export function flammabilityOf(entity, { buildingDefs = null, rules = DEFAULT_FIRE_RULES } = {}) {
    if (!entity) return FLAMMABILITY.NONE;
    const fire = entity.getComponent?.(BuildingFireComponent);
    if (fire && VALID_FLAMMABILITY.has(fire.flammability)) return fire.flammability;

    const merged = rules || DEFAULT_FIRE_RULES;
    const objMap = merged.objectFlammability || DEFAULT_FIRE_RULES.objectFlammability;
    if (fire?.objectKind && VALID_FLAMMABILITY.has(objMap[fire.objectKind])) {
        return objMap[fire.objectKind];
    }

    const building = entity.getComponent?.(BuildingComponent);
    if (building) {
        if (VALID_FLAMMABILITY.has(building.flammability)) return building.flammability;
        const bType = building.buildingType;
        if (bType) {
            const def = typeof buildingDefs?.get === "function"
                ? buildingDefs.get(bType)
                : buildingDefs?.[bType];
            if (def && VALID_FLAMMABILITY.has(def.flammability)) return def.flammability;
            if (VALID_FLAMMABILITY.has(objMap[bType])) return objMap[bType];
            return inferFlammabilityFromKey(bType);
        }
    }

    if (isAircraftWithTank(entity)) return objMap[PARKED_AIRCRAFT] ?? FLAMMABILITY.FUEL;
    if (fire?.objectKind) return inferFlammabilityFromKey(fire.objectKind);
    return FLAMMABILITY.LOW;
}

function getOrCreateFireComponent(entity, resolvedFlammability, world = null) {
    let fire = entity.getComponent?.(BuildingFireComponent);
    if (!fire && typeof entity.addComponent === "function") {
        fire = new BuildingFireComponent({ flammability: resolvedFlammability });
        entity.addComponent(fire);
        (world ?? entity.world)?.refreshEntity?.(entity);
    } else if (fire && !VALID_FLAMMABILITY.has(fire.flammability)) {
        fire.flammability = resolvedFlammability;
    }
    return fire;
}

function syncBuildingBurnFlags(entity, onFire, disabledByFire = false) {
    const building = entity?.getComponent?.(BuildingComponent);
    if (!building) return;
    if (onFire) {
        building.burning = true;
        building.smoking = true;
        if (disabledByFire) building.disabledByFire = true;
    } else {
        building.disabledByFire = false;
        if (building.damageState !== "critical") {
            building.burning = false;
        }
    }
}

/**
 * Ignite a building or burnable object.
 * - `none` (concrete/steel/earth) ignores ordinary ignition; with `forceSurfaceFire`
 *   (e.g. napalm/fuel blast) it burns on the surface and stops working without
 *   taking lethal structural burn damage.
 * - `fuel` records `fuelAlarmAtMs` and triggers `onFuelAlarm`.
 * - Evicts any garrisoned soldiers via `onEvictGarrison` / occupant array.
 */
export function igniteEntity(entity, {
    cause = "flame",
    nowMs = null,
    flammability = null,
    buildingDefs = null,
    rules = DEFAULT_FIRE_RULES,
    world = null,
    forceSurfaceFire = false,
    onFuelAlarm = null,
    onIgnite = null,
    onEvictGarrison = null
} = {}) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const effectiveNowMs = Number.isFinite(nowMs) ? nowMs : (world?.simTimeMs ?? 0);
    const resolved = VALID_FLAMMABILITY.has(flammability)
        ? flammability
        : flammabilityOf(entity, { buildingDefs, rules });

    if (resolved === FLAMMABILITY.NONE && !forceSurfaceFire) {
        return false;
    }

    const fire = getOrCreateFireComponent(entity, resolved, world);
    if (!fire) return false;

    const wasOnFire = fire.onFire;
    fire.onFire = true;
    fire.fireIntensity = 1;
    fire.spreadExposure = 0;
    fire.burnCause = cause;
    if (!wasOnFire) {
        fire.ignitedAtMs = effectiveNowMs;
    }
    if (resolved === FLAMMABILITY.NONE) {
        fire.disabledByFire = true;
    }
    if (resolved === FLAMMABILITY.FUEL && fire.fuelAlarmAtMs == null && !fire.fuelDetonated) {
        fire.fuelAlarmAtMs = effectiveNowMs;
        onFuelAlarm?.({ entity, cause, nowMs: effectiveNowMs });
    }

    syncBuildingBurnFlags(entity, true, fire.disabledByFire);

    if (!wasOnFire) {
        const evicted = evictGarrisonIfPresent(entity, onEvictGarrison);
        onIgnite?.({ entity, cause, flammability: resolved, nowMs: effectiveNowMs, evicted });
    }
    return !wasOnFire;
}

function evictGarrisonIfPresent(entity, onEvictGarrison) {
    const garrison = entity.getComponent?.("GarrisonComponent")
        ?? entity.components?.get?.("GarrisonComponent")
        ?? null;
    if (garrison && Array.isArray(garrison.occupants) && garrison.occupants.length > 0) {
        const evicted = [...garrison.occupants];
        if (typeof onEvictGarrison === "function") {
            onEvictGarrison({ entity, occupants: evicted });
        }
        return evicted;
    }
    const building = entity.getComponent?.(BuildingComponent);
    if (building && Array.isArray(building.occupants) && building.occupants.length > 0) {
        const evicted = [...building.occupants];
        if (typeof onEvictGarrison === "function") {
            onEvictGarrison({ entity, occupants: evicted });
        }
        return evicted;
    }
    return [];
}

/**
 * Reduce fire intensity on `entity`; when intensity reaches 0, fully extinguish it.
 * Returns `{ extinguished: boolean, remaining: number }`.
 */
export function extinguishEntity(entity, amount, { source = "manual" } = {}) {
    if (!entity || entity.destroyed) return { extinguished: false, remaining: 0 };
    const fire = entity.getComponent?.(BuildingFireComponent);
    if (!fire || !fire.onFire) {
        if (fire && fire.spreadExposure > 0 && amount > 0) {
            fire.spreadExposure = Math.max(0, fire.spreadExposure - amount);
        }
        return { extinguished: false, remaining: 0 };
    }
    const delta = Math.max(0, Number(amount) || 0);
    fire.fireIntensity = Math.max(0, fire.fireIntensity - delta);
    if (fire.fireIntensity <= 1e-6) {
        fire.onFire = false;
        fire.fireIntensity = 0;
        fire.spreadExposure = 0;
        fire.disabledByFire = false;
        fire.fuelAlarmAtMs = null;
        fire.burnCause = null;
        fire.lastExtinguishSource = source;
        syncBuildingBurnFlags(entity, false, false);
        return { extinguished: true, remaining: 0 };
    }
    return { extinguished: false, remaining: fire.fireIntensity };
}

/**
 * Extinguish burning entities within `radiusTiles` of world coordinate `(x, y)`.
 * Used by Foam Tenders (AB14), town fire brigades (TW04), and fireboats (TW46).
 */
export function extinguishInRadius(world, x, y, radiusTiles, amount, {
    tileSize = DEFAULT_TILE_SIZE,
    source = "foam"
} = {}) {
    if (!world?.entities) return [];
    const radiusPx = Math.max(0, radiusTiles) * tileSize;
    const results = [];
    for (const entity of world.entities) {
        if (!entity || !entity.active || entity.destroyed) continue;
        const fire = entity.getComponent?.(BuildingFireComponent);
        if (!fire || !fire.onFire) continue;
        const tr = entity.getComponent?.(TransformComponent);
        if (!tr) continue;
        const dist = distanceToEdge(x, y, { x: tr.x, y: tr.y, ...halfSize(entity) });
        if (dist <= radiusPx) {
            const res = extinguishEntity(entity, amount, { source });
            results.push({ entity, ...res });
        }
    }
    return results;
}

/**
 * Ignite burnable entities within `radiusTiles` of a ground fire (M32 grass fire,
 * M33 bush fire, or C21 burning rubble).
 */
export function igniteFromGroundFire(world, x, y, radiusTiles, {
    tileSize = DEFAULT_TILE_SIZE,
    cause = "ground-fire",
    buildingDefs = null,
    rules = DEFAULT_FIRE_RULES,
    forceSurfaceFire = false,
    onFuelAlarm = null,
    onIgnite = null,
    onEvictGarrison = null
} = {}) {
    if (!world?.entities) return [];
    const nowMs = world.simTimeMs ?? 0;
    const radiusPx = Math.max(0, radiusTiles) * tileSize;
    const ignited = [];
    for (const entity of world.entities) {
        if (!entity || !entity.active || entity.destroyed) continue;
        if (isAircraftWithTank(entity) ? !isExposedAircraft(entity) : !entity.hasComponent?.(BuildingComponent) && !entity.hasComponent?.(BuildingFireComponent)) continue;
        const tr = entity.getComponent?.(TransformComponent);
        if (!tr) continue;
        const dist = distanceToEdge(x, y, { x: tr.x, y: tr.y, ...halfSize(entity) });
        if (dist <= radiusPx) {
            if (igniteEntity(entity, {
                cause, nowMs, buildingDefs, rules, world, forceSurfaceFire, onFuelAlarm, onIgnite, onEvictGarrison
            })) {
                ignited.push(entity);
            }
        }
    }
    return ignited;
}

/**
 * Returns true if any `TERRAIN.ROAD` tile lies strictly along the grid ray
 * between the tile containing `(ax, ay)` and the tile containing `(bx, by)`.
 */
export function isSeparatedByRoad(tileMap, ax, ay, bx, by, tileSize = DEFAULT_TILE_SIZE) {
    if (!tileMap) return false;
    const readTerrain = typeof tileMap.getTerrain === "function"
        ? (tx, ty) => tileMap.getTerrain(tx, ty)
        : typeof tileMap.getTile === "function"
            ? (tx, ty) => tileMap.getTile(tx, ty)
            : null;
    if (!readTerrain) return false;
    const x0 = Math.floor(ax / tileSize);
    const y0 = Math.floor(ay / tileSize);
    const x1 = Math.floor(bx / tileSize);
    const y1 = Math.floor(by / tileSize);
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    if (steps <= 1) return false;
    for (let i = 1; i < steps; i++) {
        const tx = Math.round(x0 + ((x1 - x0) * i) / steps);
        const ty = Math.round(y0 + ((y1 - y0) * i) / steps);
        if ((tx === x0 && ty === y0) || (tx === x1 && ty === y1)) continue;
        if (readTerrain(tx, ty) === TERRAIN.ROAD) return true;
    }
    return false;
}

/**
 * Edge-to-edge distance in world pixels between two axis-aligned boxes.
 */
function boxGapPx(a, b) {
    const dx = Math.max(0, Math.abs(a.x - b.x) - (a.halfW + b.halfW));
    const dy = Math.max(0, Math.abs(a.y - b.y) - (a.halfH + b.halfH));
    return Math.hypot(dx, dy);
}

/**
 * Pure deterministic ECS system managing active fires, burning damage, wind-biased
 * neighbour spread, road/gap firebreaks, rain damping, and fuel-depot explosions.
 */
export class BuildingFireSystem extends System {
    constructor(world, {
        tileMap = null,
        buildingDefs = null,
        rules = null,
        tileSize = DEFAULT_TILE_SIZE,
        getWind = () => world?.getWind?.() ?? world?.wind ?? null,
        getRainIntensity = () => 0,
        onIgnite = null,
        onFuelAlarm = null,
        onFuelExplosion = null,
        onEvictGarrison = null
    } = {}) {
        super(world);
        this.requiredComponents = [TransformComponent];
        // After ProjectileSystem (3.5) and RepairSystem (3.6), before BuildingDamageSystem (3.7).
        this.priority = 3.65;
        this.tileMap = tileMap;
        this.buildingDefs = buildingDefs;
        this.rules = mergeRules(rules);
        this.tileSize = tileSize;
        this.getWind = typeof getWind === "function" ? getWind : () => null;
        this.getRainIntensity = typeof getRainIntensity === "function" ? getRainIntensity : () => 0;
        this.onIgnite = typeof onIgnite === "function" ? onIgnite : null;
        this.onFuelAlarm = typeof onFuelAlarm === "function" ? onFuelAlarm : null;
        this.onFuelExplosion = typeof onFuelExplosion === "function" ? onFuelExplosion : null;
        this.onEvictGarrison = typeof onEvictGarrison === "function" ? onEvictGarrison : null;
        if (world) {
            world.buildingFireSystem = this;
        }
    }

    matchesEntity(entity) {
        return super.matchesEntity(entity)
            && (entity.hasComponent(BuildingComponent)
                || entity.hasComponent(BuildingFireComponent)
                || isAircraftWithTank(entity)
                || entity.hasComponent(RubbleComponent)
                || entity.hasComponent(OilFireComponent));
    }

    /** Hook invoked by ProjectileSystem when a fire/napalm shot damages a target. */
    handleWeaponHit(target, shot) {
        if (!target || !target.active || target.destroyed) return false;
        const isFire = shot?.damageType === "fire"
            || shot?.weapon?.warhead === "fire"
            || Boolean(shot?.weapon?.napalm);
        const isPlane = isAircraftWithTank(target);
        if (isPlane && !isExposedAircraft(target)) return false;
        const isHitHard = isPlane && target.getComponent(HealthComponent)?.getHealthPercentage() < PLANE_BURNS_BELOW;
        if (!isFire && !isHitHard) return false;
        const isNapalm = Boolean(shot?.weapon?.napalm);
        if (!isPlane && !target.hasComponent?.(BuildingComponent) && !target.hasComponent?.(BuildingFireComponent)) {
            return false;
        }
        return igniteEntity(target, {
            cause: isNapalm ? "napalm" : "flame",
            nowMs: this.world?.simTimeMs ?? 0,
            buildingDefs: this.buildingDefs,
            rules: this.rules,
            world: this.world,
            forceSurfaceFire: isNapalm,
            onFuelAlarm: this.onFuelAlarm,
            onIgnite: this.onIgnite,
            onEvictGarrison: this.onEvictGarrison
        });
    }

    update(deltaTime) {
        if (this.destroyed || !this.world) return;
        const dt = Math.max(0, Number(deltaTime) || 0);
        if (dt <= 0) return;

        const nowMs = this.world.simTimeMs ?? 0;
        const rules = this.rules;
        const tileSize = this.tileSize;
        const cellSize = Math.max(tileSize * 4, 1);
        const invCell = 1 / cellSize;

        // Collect burnable records & build spatial hash once per step.
        const burnables = [];
        const burning = [];
        const heatSources = [];
        const cells = new Map();

        for (const entity of this.entities) {
            if (!entity || !entity.active || entity.destroyed) continue;
            const tr = entity.getComponent(TransformComponent);
            if (!tr) continue;

            const isPlane = isAircraftWithTank(entity);
            if (isPlane && !isExposedAircraft(entity)) continue;
            const isBurnable = isPlane || entity.hasComponent(BuildingComponent) || entity.hasComponent(BuildingFireComponent);
            if (isBurnable) {
                const hs = halfSize(entity);
                const fire = entity.getComponent(BuildingFireComponent);
                const rec = {
                    entity,
                    x: tr.x,
                    y: tr.y,
                    halfW: hs.halfW,
                    halfH: hs.halfH,
                    fire
                };
                burnables.push(rec);

                const minCx = Math.floor((tr.x - hs.halfW) * invCell);
                const maxCx = Math.floor((tr.x + hs.halfW) * invCell);
                const minCy = Math.floor((tr.y - hs.halfH) * invCell);
                const maxCy = Math.floor((tr.y + hs.halfH) * invCell);
                for (let cy = minCy; cy <= maxCy; cy++) {
                    for (let cx = minCx; cx <= maxCx; cx++) {
                        const key = (cx + 32768) * 65536 + (cy + 32768);
                        let bucket = cells.get(key);
                        if (!bucket) {
                            bucket = [];
                            cells.set(key, bucket);
                        }
                        bucket.push(rec);
                    }
                }

                if (fire?.onFire) {
                    burning.push(rec);
                    heatSources.push({ ...rec, cause: "neighbor" });
                }
                continue;
            }

            const rubble = entity.getComponent(RubbleComponent);
            if (rubble?.burning) {
                heatSources.push({
                    entity,
                    x: tr.x,
                    y: tr.y,
                    halfW: (rubble.footprintWidth || tileSize) * 0.5,
                    halfH: (rubble.footprintHeight || tileSize) * 0.5,
                    cause: "rubble"
                });
                continue;
            }

            const oil = entity.getComponent(OilFireComponent);
            if (oil) {
                const r = (oil.radius || 1) * tileSize * 0.5;
                heatSources.push({ entity, x: tr.x, y: tr.y, halfW: r, halfH: r, cause: "rubble" });
            }
        }

        if (burning.length === 0 && heatSources.length === 0) return;

        const wind = this.getWind() || { dx: 1, dy: 0, strength: "calm" };
        const windActive = wind.strength && wind.strength !== "calm" && (wind.dx !== 0 || wind.dy !== 0);
        const windBoost = rules.windSpreadBoost[wind.strength] ?? 1.0;
        const rain = Math.max(0, Math.min(1, Number(this.getRainIntensity()) || 0));
        const maxReachTiles = Math.min(
            rules.gapStopTiles,
            Math.max(rules.spreadRadiusTiles, windActive ? rules.downwindSpreadRadiusTiles : rules.spreadRadiusTiles)
        );
        const maxReachPx = maxReachTiles * tileSize;

        // 1. Update active burning structures (rain damping, HP burn, fuel explosion).
        const fuelDetonations = [];
        for (const rec of burning) {
            const { entity, fire } = rec;
            if (!fire || !fire.onFire) continue;
            const flam = flammabilityOf(entity, { buildingDefs: this.buildingDefs, rules });

            if (rain > 0) {
                extinguishEntity(entity, rules.extinguishPerSecond.rain * rain * dt, { source: "rain" });
                if (!fire.onFire) continue;
            }

            if (flam === FLAMMABILITY.NONE) {
                // Concrete/steel/earth stop working while surface fire burns, then burn out safely.
                fire.disabledByFire = true;
                syncBuildingBurnFlags(entity, true, true);
                extinguishEntity(entity, dt / Math.max(1, rules.surfaceBurnoutSeconds), { source: "burnout" });
                continue;
            }

            const health = entity.getComponent(HealthComponent);
            if (health && !health.isDead && health.maxHealth > 0) {
                const dmg = health.maxHealth * rules.burnDamagePerSecondShare * dt;
                health.takeDamage(dmg, "fire");
            }
            if (this.tileMap?.ground && (fire.nextGroundBurnMs === undefined || nowMs >= fire.nextGroundBurnMs)) {
                fire.nextGroundBurnMs = nowMs + 1000;
                const burnR = Math.max(0.75, Math.max(rec.halfW, rec.halfH) / Math.max(1, tileSize) + 0.25);
                applyFireGroundMark(this.tileMap, rec.x, rec.y, {
                    radiusTiles: burnR,
                    intensity: 22,
                    tileSize,
                    world: this.world
                });
            }

            if (flam === FLAMMABILITY.FUEL && !fire.fuelDetonated) {
                if (fire.fuelAlarmAtMs == null) {
                    fire.fuelAlarmAtMs = nowMs;
                    this.onFuelAlarm?.({ entity, cause: fire.burnCause, nowMs });
                }
                const elapsedMs = nowMs - (fire.ignitedAtMs ?? nowMs);
                if (elapsedMs >= rules.fuelAlarmSeconds * 1000) {
                    fire.fuelDetonated = true;
                    fuelDetonations.push(rec);
                }
            }
        }

        // 2. Process fuel explosions (10 s countdown finished without extinguishing).
        for (const rec of fuelDetonations) {
            const { entity, x, y } = rec;
            const blastPx = rules.fuelExplosionRadiusTiles * tileSize;
            if (this.tileMap?.ground) {
                applyExplosionGroundMark(this.tileMap, x, y, {
                    damage: rules.fuelExplosionDamage,
                    radiusTiles: rules.fuelExplosionRadiusTiles,
                    tileSize,
                    world: this.world
                });
                applyFireGroundMark(this.tileMap, x, y, {
                    radiusTiles: rules.fuelExplosionRadiusTiles * 1.15,
                    intensity: 225,
                    tileSize,
                    world: this.world
                });
            }
            const area = { radius: blastPx, edgeDamage: 0.25 };
            for (const targetRec of burnables) {
                if (targetRec.entity === entity || !targetRec.entity.active) continue;
                const dist = distanceToEdge(x, y, targetRec);
                if (dist > blastPx) continue;
                const th = targetRec.entity.getComponent(HealthComponent);
                if (th && !th.isDead) {
                    const share = splashShare(area, dist);
                    if (share > 0) th.takeDamage(rules.fuelExplosionDamage * share, "high-explosive");
                }
                igniteEntity(targetRec.entity, {
                    cause: "rubble",
                    nowMs,
                    buildingDefs: this.buildingDefs,
                    rules,
                    forceSurfaceFire: false,
                    onFuelAlarm: this.onFuelAlarm,
                    onIgnite: this.onIgnite,
                    onEvictGarrison: this.onEvictGarrison
                });
            }
            const selfHealth = entity.getComponent(HealthComponent);
            if (selfHealth && !selfHealth.isDead) {
                selfHealth.takeDamage(selfHealth.maxHealth + 1, "high-explosive");
            }
            this.onFuelExplosion?.({ entity, x, y, radiusTiles: rules.fuelExplosionRadiusTiles, damage: rules.fuelExplosionDamage });
        }

        // 3. Propagate fire to neighbours via spatial hash (skip if raining heavily or gap >= 3).
        if (rain >= 0.99 || maxReachPx <= 0) return;
        const rainSpreadScale = 1 - rain * 0.7;
        const seenPairs = new Set();

        for (const src of heatSources) {
            if (!src.entity.active) continue;
            const pad = maxReachPx;
            const minCx = Math.floor((src.x - src.halfW - pad) * invCell);
            const maxCx = Math.floor((src.x + src.halfW + pad) * invCell);
            const minCy = Math.floor((src.y - src.halfH - pad) * invCell);
            const maxCy = Math.floor((src.y + src.halfH + pad) * invCell);

            for (let cy = minCy; cy <= maxCy; cy++) {
                for (let cx = minCx; cx <= maxCx; cx++) {
                    const bucket = cells.get((cx + 32768) * 65536 + (cy + 32768));
                    if (!bucket) continue;
                    for (const dst of bucket) {
                        if (dst.entity === src.entity || !dst.entity.active) continue;
                        if (dst.fire?.onFire) continue;
                        const pairKey = src.entity.id * 1048576 + dst.entity.id;
                        if (seenPairs.has(pairKey)) continue;
                        seenPairs.add(pairKey);

                        const gapPx = boxGapPx(src, dst);
                        const gapTiles = gapPx / tileSize;
                        if (gapTiles >= rules.gapStopTiles) continue;

                        let reachTiles = rules.spreadRadiusTiles;
                        if (windActive) {
                            const dx = dst.x - src.x;
                            const dy = dst.y - src.y;
                            const len = Math.hypot(dx, dy);
                            if (len > 1e-6) {
                                const dot = (dx / len) * (wind.dx || 0) + (dy / len) * (wind.dy || 0);
                                if (dot >= 0.5) {
                                    reachTiles = rules.downwindSpreadRadiusTiles;
                                }
                            }
                        }
                        if (gapTiles > reachTiles) continue;
                        if (rules.roadBlocksSpread && this.tileMap && isSeparatedByRoad(this.tileMap, src.x, src.y, dst.x, dst.y, tileSize)) {
                            continue;
                        }

                        const dstFlam = flammabilityOf(dst.entity, { buildingDefs: this.buildingDefs, rules });
                        const baseRate = rules.spreadExposurePerSecond[dstFlam] ?? 0;
                        if (baseRate <= 0) continue;

                        const dstFire = dst.fire ?? getOrCreateFireComponent(dst.entity, dstFlam, this.world);
                        dst.fire = dstFire;
                        dstFire.spreadExposure += baseRate * windBoost * rainSpreadScale * dt;
                        if (dstFire.spreadExposure >= 1) {
                            igniteEntity(dst.entity, {
                                cause: src.cause,
                                nowMs,
                                flammability: dstFlam,
                                buildingDefs: this.buildingDefs,
                                rules,
                                world: this.world,
                                onFuelAlarm: this.onFuelAlarm,
                                onIgnite: this.onIgnite,
                                onEvictGarrison: this.onEvictGarrison
                            });
                        }
                    }
                }
            }
        }
    }

    destroy() {
        if (this.world?.buildingFireSystem === this) {
            delete this.world.buildingFireSystem;
        }
        super.destroy();
    }
}
