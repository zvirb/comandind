/**
 * Deterministic day/night cycle, tile lighting, sight scaling, and shaded-lamp
 * vehicle rules (M16).
 *
 * Pure module: no DOM, PIXI, wall-clock timers, or Math.random so matches,
 * saves, replays, and multiplayer stay in exact lockstep.
 *
 * Downstream systems (`B12`, `C12`, `M15`, `U14`) query `getTileLight(lighting, tx, ty)`
 * as the single source of truth for how light a tile is (0..1).
 */

import {
    BuildingComponent,
    CombatComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../ecs/Component.js";
import { distanceToEdge, halfSize } from "../ecs/combat/targeting.js";
import { TrainCarComponent, TrainComponent } from "../ecs/economy/TransportSystem.js";
import { DEFAULT_SIM_TICK_HZ } from "../core/GameLoop.js";
import { FACTION_IDS, NEUTRAL_FACTION } from "../data/gameData.js";
import { intrinsicSightTiles, isAerialObserver, isArtilleryAttacker } from "../ecs/combat/artillerySpotting.js";
import { TERRAIN } from "../map/TileMap.js";

export const TIME_OF_DAY_MODES = Object.freeze(["cycle", "day", "night"]);
export const DEFAULT_TIME_OF_DAY = "cycle";

export const DAY_NIGHT_DEFAULTS = Object.freeze({
    dayMinutes: 14,
    duskMinutes: 2,
    nightMinutes: 6,
    dawnMinutes: 2,
    nightSightShare: 0.6,
    clearMoonSightShare: 0.75,
    litThreshold: 0.5,
    litViewTiles: 16,
    airLitViewTiles: 28,
    shadedLampSpotTiles: 3,
    clearMoonVehicleSpotTiles: 4,
    offRoadNightSpeedShare: 0.85,
    baseLightMarginTiles: 3,
    townLightMarginTiles: 4,
    fireLightTiles: 4,
    searchlightTiles: 9,
    goingDarkSeconds: 5,
    darkWorkSpeedShare: 0.75,
    darkPowerShare: 0.85,
    autoThreatTiles: 30,
    autoAllClearSeconds: 3
});

/** Deterministic lunar illumination per round over 5 rounds (2 hours). */
export const MOON_CYCLE = Object.freeze([0, 1, 0.5, 1, 0]);

/** Structures that emit no light of their own unless burning. */
export const DARK_STRUCTURE_TYPES = Object.freeze(new Set([
    "wall",
    "barbed-wire",
    "sandbag",
    "rail",
    "pipe",
    "sea-pipe",
    "sea-cable",
    "pylon"
]));

/** Milliseconds after firing that a dark vehicle stays revealed by muzzle flash. */
export const MUZZLE_REVEAL_MS = 2000;

const DEFAULT_UNIT_SIGHT = 4;
const DEFAULT_BUILDING_SIGHT = 6;
const DAY_START_MINUTES = 5 * 60; // 05:00 start of 14-minute day -> midpoint is 12:00 Noon
const MINUTES_PER_DAY = 24 * 60;

function clamp01(value) {
    if (!Number.isFinite(value)) return 0;
    return Math.max(0, Math.min(1, value));
}

const mergedRulesCache = new WeakMap();

function mergeRules(rules) {
    if (!rules || rules === DAY_NIGHT_DEFAULTS) return DAY_NIGHT_DEFAULTS;
    let cached = mergedRulesCache.get(rules);
    if (!cached) {
        cached = Object.freeze({ ...DAY_NIGHT_DEFAULTS, ...rules });
        mergedRulesCache.set(rules, cached);
        mergedRulesCache.set(cached, cached);
    }
    return cached;
}

/** Integer RGB channel lerp between two 24-bit hex colours. */
export function lerpColor(a, b, t) {
    const k = clamp01(t);
    const ar = (a >> 16) & 255;
    const ag = (a >> 8) & 255;
    const ab = a & 255;
    const br = (b >> 16) & 255;
    const bg = (b >> 8) & 255;
    const bb = b & 255;
    const r = Math.round(ar + (br - ar) * k);
    const g = Math.round(ag + (bg - ag) * k);
    const bl = Math.round(ab + (bb - ab) * k);
    return (r << 16) | (g << 8) | bl;
}

/** Multiply two 24-bit RGB colours channel-wise. */
export function multiplyTint(a, b) {
    if (a === 0xffffff) return b;
    if (b === 0xffffff) return a;
    const r = Math.round((((a >> 16) & 255) * ((b >> 16) & 255)) / 255);
    const g = Math.round((((a >> 8) & 255) * ((b >> 8) & 255)) / 255);
    const bl = Math.round(((a & 255) * (b & 255)) / 255);
    return (r << 16) | (g << 8) | bl;
}

/** Phase step lengths and key named offsets for one 24-minute round. */
export function getRoundSteps(rules = DAY_NIGHT_DEFAULTS, stepsPerSecond = DEFAULT_SIM_TICK_HZ) {
    const cfg = mergeRules(rules);
    const hz = Number.isFinite(stepsPerSecond) && stepsPerSecond > 0 ? stepsPerSecond : DEFAULT_SIM_TICK_HZ;
    const daySteps = Math.round(cfg.dayMinutes * 60 * hz);
    const duskSteps = Math.round(cfg.duskMinutes * 60 * hz);
    const nightSteps = Math.round(cfg.nightMinutes * 60 * hz);
    const dawnSteps = Math.round(cfg.dawnMinutes * 60 * hz);
    const roundSteps = daySteps + duskSteps + nightSteps + dawnSteps;
    return {
        stepsPerSecond: hz,
        daySteps,
        duskSteps,
        nightSteps,
        dawnSteps,
        roundSteps,
        noonStep: Math.floor(daySteps / 2),
        duskStep: daySteps + Math.floor(duskSteps / 2),
        midnightStep: daySteps + duskSteps + Math.floor(nightSteps / 2),
        dawnStep: daySteps + duskSteps + nightSteps + Math.floor(dawnSteps / 2)
    };
}

/** Format a non-negative second count as `M:SS`. */
export function formatCountdown(secondsLeft) {
    const total = Math.max(0, Math.ceil(Number(secondsLeft) || 0));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatClock(hour, minute) {
    return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function capitalize(word) {
    return word.charAt(0).toUpperCase() + word.slice(1);
}

/** Normalize a requested time-of-day mode string. */
export function normalizeTimeOfDay(mode) {
    return TIME_OF_DAY_MODES.includes(mode) ? mode : DEFAULT_TIME_OF_DAY;
}

/**
 * Compute deterministic clock, phase, sunlight, moonlight, and countdown from
 * the simulation step alone.
 */
export function getDayNightClock(step = 0, {
    mode = DEFAULT_TIME_OF_DAY,
    stepsPerSecond = DEFAULT_SIM_TICK_HZ,
    rules = DAY_NIGHT_DEFAULTS,
    overcast = false,
    moon = null
} = {}) {
    const validMode = normalizeTimeOfDay(mode);
    const timing = getRoundSteps(rules, stepsPerSecond);
    const s = Math.max(0, Math.trunc(Number(step) || 0));
    const round = Math.floor(s / timing.roundSteps);
    const inRound = s % timing.roundSteps;

    const moonPhase = moon === null || moon === undefined
        ? MOON_CYCLE[round % MOON_CYCLE.length]
        : clamp01(moon);
    const clearMoon = overcast ? 0 : moonPhase;
    const nightAmbient = 0.15 + 0.13 * clearMoon;

    if (validMode === "day") {
        return {
            step: s,
            mode: "day",
            round,
            inRound: timing.noonStep,
            roundSteps: timing.roundSteps,
            phase: "day",
            sunlight: 1,
            darkness: 0,
            moonPhase: 0,
            clearMoon: 0,
            overcast: Boolean(overcast),
            ambientLight: 1,
            hour: 12,
            minute: 0,
            clockText: "12:00",
            nextTransition: null,
            hudText: "12:00 · Always day"
        };
    }

    if (validMode === "night") {
        return {
            step: s,
            mode: "night",
            round,
            inRound: timing.midnightStep,
            roundSteps: timing.roundSteps,
            phase: "night",
            sunlight: 0,
            darkness: 1,
            moonPhase,
            clearMoon,
            overcast: Boolean(overcast),
            ambientLight: nightAmbient,
            hour: 0,
            minute: 0,
            clockText: "00:00",
            nextTransition: null,
            hudText: clearMoon >= 0.75 ? "00:00 · Always night (Moon)" : "00:00 · Always night"
        };
    }

    const duskStart = timing.daySteps;
    const nightStart = duskStart + timing.duskSteps;
    const dawnStart = nightStart + timing.nightSteps;

    let phase = "day";
    let sunlight = 1;
    let nextTransition;

    if (inRound < duskStart) {
        phase = "day";
        sunlight = 1;
        const stepsLeft = duskStart - inRound;
        nextTransition = { kind: "dusk", stepsLeft, secondsLeft: Math.ceil(stepsLeft / timing.stepsPerSecond) };
    } else if (inRound < nightStart) {
        phase = "dusk";
        sunlight = 1 - (inRound - duskStart) / timing.duskSteps;
        const stepsLeft = dawnStart - inRound;
        nextTransition = { kind: "dawn", stepsLeft, secondsLeft: Math.ceil(stepsLeft / timing.stepsPerSecond) };
    } else if (inRound < dawnStart) {
        phase = "night";
        sunlight = 0;
        const stepsLeft = dawnStart - inRound;
        nextTransition = { kind: "dawn", stepsLeft, secondsLeft: Math.ceil(stepsLeft / timing.stepsPerSecond) };
    } else {
        phase = "dawn";
        sunlight = (inRound - dawnStart) / timing.dawnSteps;
        const stepsLeft = (timing.roundSteps - inRound) + duskStart;
        nextTransition = { kind: "dusk", stepsLeft, secondsLeft: Math.ceil(stepsLeft / timing.stepsPerSecond) };
    }

    const darkness = 1 - sunlight;
    const ambientLight = nightAmbient + (1 - nightAmbient) * sunlight;
    const totalClockMinutes = (DAY_START_MINUTES + Math.floor((inRound * MINUTES_PER_DAY) / timing.roundSteps)) % MINUTES_PER_DAY;
    const hour = Math.floor(totalClockMinutes / 60);
    const minute = totalClockMinutes % 60;
    const clockText = formatClock(hour, minute);
    const moonTag = phase === "night" && clearMoon >= 0.75 ? " (Moon)" : "";
    const hudText = `${clockText} ${capitalize(phase)}${moonTag} · ${capitalize(nextTransition.kind)} in ${formatCountdown(nextTransition.secondsLeft)}`;

    return {
        step: s,
        mode: "cycle",
        round,
        inRound,
        roundSteps: timing.roundSteps,
        phase,
        sunlight,
        darkness,
        moonPhase,
        clearMoon,
        overcast: Boolean(overcast),
        ambientLight,
        hour,
        minute,
        clockText,
        nextTransition,
        hudText
    };
}

/** Whether a building id represents a civilian or town structure. */
export function isTownBuildingType(buildingType) {
    if (typeof buildingType !== "string") return false;
    return buildingType.startsWith("town-")
        || buildingType.startsWith("civilian-")
        || buildingType.startsWith("village-")
        || buildingType.startsWith("city-");
}

function isSearchlightEntity(entity, building, unit) {
    if (entity.searchlight === true) return true;
    const type = building?.buildingType ?? unit?.unitType ?? "";
    if (type === "guard-tower" || type === "alpine-guard-tower") return true;
    return typeof type === "string" && type.includes("searchlight");
}

/**
 * Collect all public light sources on the battlefield. Vehicle shaded headlamps
 * are intentionally excluded so vehicles in the dark never give themselves away.
 */
export function collectLightSources(entities = [], {
    tileSize = 48,
    rules = DAY_NIGHT_DEFAULTS,
    towns = [],
    extraLights = []
} = {}) {
    const cfg = mergeRules(rules);
    const sources = [];

    for (const entity of entities) {
        if (!entity || !entity.active || entity.destroyed) continue;
        const transform = entity.getComponent(TransformComponent);
        if (!transform) continue;
        const building = entity.getComponent(BuildingComponent);
        const unit = entity.getComponent(UnitComponent);
        const tx = Math.floor(transform.x / tileSize);
        const ty = Math.floor(transform.y / tileSize);

        const side = building?.playerId ?? building?.faction ?? unit?.playerId ?? unit?.faction ?? null;
        // Fire always burns brightly regardless of power or light switch.
        if (building?.burning === true || entity.burning === true) {
            sources.push({
                key: `fire:${entity.id}`,
                entityId: entity.id,
                kind: "fire",
                faction: side,
                x: transform.x,
                y: transform.y,
                tx,
                ty,
                radius: cfg.fireLightTiles,
                intensity: 0.92
            });
        }

        if (building) {
            if (building.constructing || building.selling || building.buried) continue;
            const bType = building.buildingType || "";
            if (DARK_STRUCTURE_TYPES.has(bType)) continue;
            if (building.lightsOn === false) continue;

            const isTown = building.faction === NEUTRAL_FACTION || building.isTown === true || isTownBuildingType(bType);
            if (bType === "scaffold-guard-tower") {
                sources.push({
                    key: `flare:${entity.id}`,
                    entityId: entity.id,
                    kind: "flare",
                    faction: side,
                    x: transform.x,
                    y: transform.y,
                    tx,
                    ty,
                    radius: cfg.searchlightTiles,
                    intensity: 1.0
                });
                continue;
            }
            if (!isTown && building.powered === false) continue;

            const fade = Number.isFinite(building.lightFade) ? clamp01(building.lightFade) : 1;
            if (isSearchlightEntity(entity, building, unit)) {
                sources.push({
                    key: `searchlight:${entity.id}`,
                    entityId: entity.id,
                    kind: "searchlight",
                    faction: side,
                    x: transform.x,
                    y: transform.y,
                    tx,
                    ty,
                    radius: cfg.searchlightTiles,
                    intensity: 1.0 * fade
                });
                continue;
            }

            const wTiles = (building.footprintWidth || tileSize) / tileSize;
            const hTiles = (building.footprintHeight || tileSize) / tileSize;
            const margin = isTown ? cfg.townLightMarginTiles : cfg.baseLightMarginTiles;
            sources.push({
                key: `${isTown ? "town" : "base"}:${entity.id}`,
                entityId: entity.id,
                kind: isTown ? "town" : "base",
                faction: side,
                ...(isTown ? {} : { baseClusterId: building.baseClusterId ?? null }),
                x: transform.x,
                y: transform.y,
                tx,
                ty,
                radius: Math.ceil(Math.max(wTiles, hTiles) / 2) + margin,
                intensity: 0.9 * fade
            });
            continue;
        }

        if (unit) {
            if (unit.lightsOn === false) continue;
            if (isSearchlightEntity(entity, null, unit)) {
                sources.push({
                    key: `searchlight:${entity.id}`,
                    entityId: entity.id,
                    kind: "searchlight",
                    faction: side,
                    x: transform.x,
                    y: transform.y,
                    tx,
                    ty,
                    radius: cfg.searchlightTiles,
                    intensity: 1.0
                });
            } else if (entity.deployed === true) {
                sources.push({
                    key: `base:${entity.id}`,
                    entityId: entity.id,
                    kind: "base",
                    faction: side,
                    x: transform.x,
                    y: transform.y,
                    tx,
                    ty,
                    radius: 3,
                    intensity: 0.8
                });
            }
        }
    }

    for (let i = 0; i < towns.length; i++) {
        const town = towns[i];
        if (!town || town.lightsOn === false) continue;
        const tx = Math.trunc(town.tx ?? town.x ?? 0);
        const ty = Math.trunc(town.ty ?? town.y ?? 0);
        const radius = Math.max(1, Number(town.radius ?? (cfg.townLightMarginTiles + 2)));
        sources.push({
            key: `town-site:${town.id ?? i}`,
            entityId: null,
            kind: "town",
            faction: town.faction ?? NEUTRAL_FACTION,
            x: (tx + 0.5) * tileSize,
            y: (ty + 0.5) * tileSize,
            tx,
            ty,
            radius,
            intensity: Number.isFinite(town.intensity) ? clamp01(town.intensity) : 0.9
        });
    }

    for (let i = 0; i < extraLights.length; i++) {
        const light = extraLights[i];
        if (!light) continue;
        const tx = Math.trunc(light.tx ?? Math.floor((light.x ?? 0) / tileSize));
        const ty = Math.trunc(light.ty ?? Math.floor((light.y ?? 0) / tileSize));
        const radius = Math.max(1, Number(light.radius ?? 4));
        sources.push({
            key: `extra:${light.id ?? i}`,
            entityId: null,
            kind: light.kind || "flare",
            faction: light.faction ?? null,
            x: light.x ?? (tx + 0.5) * tileSize,
            y: light.y ?? (ty + 0.5) * tileSize,
            tx,
            ty,
            radius,
            intensity: Number.isFinite(light.intensity) ? clamp01(light.intensity) : 0.95
        });
    }

    return sources;
}

function sourceLightAt(source, tx, ty) {
    const dx = tx - source.tx;
    const dy = ty - source.ty;
    const r = source.radius;
    const distSq = dx * dx + dy * dy;
    if (distSq > r * r) return 0;
    const d = Math.sqrt(distSq);
    const inner = r * 0.45;
    const falloff = d <= inner ? 1 : 1 - ((d - inner) / (r * 0.55)) * 0.45;
    return source.intensity * falloff;
}

/**
 * Build the lighting snapshot queried by `getTileLight(lighting, tx, ty)`.
 * Reuses `reuseBytes` when dimensions match to keep per-tick allocation at zero.
 */
export function buildLightState({
    step = 0,
    mode = DEFAULT_TIME_OF_DAY,
    stepsPerSecond = DEFAULT_SIM_TICK_HZ,
    width = 0,
    height = 0,
    tileSize = 48,
    entities = [],
    rules = DAY_NIGHT_DEFAULTS,
    overcast = false,
    moon = null,
    towns = [],
    extraLights = [],
    reuseBytes = null
} = {}) {
    const cfg = mergeRules(rules);
    const clock = getDayNightClock(step, { mode, stepsPerSecond, rules: cfg, overcast, moon });

    if (clock.sunlight >= 1) {
        return {
            clock,
            rules: cfg,
            width,
            height,
            tileSize,
            sources: [],
            lightBytes: null
        };
    }

    const sources = collectLightSources(entities, { tileSize, rules: cfg, towns, extraLights });
    let lightBytes = null;

    if (width > 0 && height > 0) {
        const total = width * height;
        lightBytes = reuseBytes && reuseBytes.length === total ? reuseBytes : new Uint8Array(total);
        const ambientByte = Math.round(clock.ambientLight * 255);
        lightBytes.fill(ambientByte);

        for (let i = 0; i < sources.length; i++) {
            const src = sources[i];
            const r = Math.max(0, Math.ceil(src.radius));
            const rSq = src.radius * src.radius;
            const inner = src.radius * 0.45;
            const span = Math.max(1e-6, src.radius * 0.55);
            const minY = Math.max(0, src.ty - r);
            const maxY = Math.min(height - 1, src.ty + r);
            const minX = Math.max(0, src.tx - r);
            const maxX = Math.min(width - 1, src.tx + r);

            for (let ty = minY; ty <= maxY; ty++) {
                const dy = ty - src.ty;
                const dySq = dy * dy;
                const rowBase = ty * width;
                for (let tx = minX; tx <= maxX; tx++) {
                    const dx = tx - src.tx;
                    const distSq = dx * dx + dySq;
                    if (distSq > rSq) continue;
                    const d = Math.sqrt(distSq);
                    const falloff = d <= inner ? 1 : 1 - ((d - inner) / span) * 0.45;
                    const val = Math.min(255, Math.round(src.intensity * falloff * 255));
                    const idx = rowBase + tx;
                    if (val > lightBytes[idx]) lightBytes[idx] = val;
                }
            }
        }
    }

    return {
        clock,
        rules: cfg,
        width,
        height,
        tileSize,
        sources,
        lightBytes
    };
}

/**
 * Single authoritative query for how light a tile is (0..1).
 * Used by M16, B12, C12, M15, and U14.
 */
export function getTileLight(lighting, tx, ty) {
    if (!lighting || !lighting.clock || lighting.clock.sunlight >= 1) return 1;
    const x = Math.trunc(tx);
    const y = Math.trunc(ty);
    if (lighting.lightBytes && lighting.width > 0 && lighting.height > 0) {
        if (x < 0 || x >= lighting.width || y < 0 || y >= lighting.height) {
            return lighting.clock.ambientLight;
        }
        return lighting.lightBytes[y * lighting.width + x] / 255;
    }
    let best = lighting.clock.ambientLight;
    const sources = lighting.sources || [];
    for (let i = 0; i < sources.length; i++) {
        const light = sourceLightAt(sources[i], x, y);
        if (light > best) best = light;
    }
    return Math.min(1, best);
}

/** Whether a tile meets the lit threshold (default `rules.litThreshold`). */
export function isTileLit(lighting, tx, ty, threshold = undefined) {
    const limit = threshold ?? lighting?.rules?.litThreshold ?? DAY_NIGHT_DEFAULTS.litThreshold;
    return getTileLight(lighting, tx, ty) >= limit;
}

/** Fraction of normal sight range units and buildings have right now. */
export function sightMultiplier(clock, rules = DAY_NIGHT_DEFAULTS) {
    if (!clock || clock.sunlight >= 1) return 1;
    const cfg = mergeRules(rules);
    const nightShare = cfg.nightSightShare + (cfg.clearMoonSightShare - cfg.nightSightShare) * clock.clearMoon;
    return nightShare + (1 - nightShare) * clock.sunlight;
}

/** Base daytime sight radius in tiles (matches `RadarContacts.sightOf`; artillery never sees past its own sight). */
export function baseSightOf(entity, tileSize = 48) {
    const base = intrinsicSightTiles(entity, { defaultUnitSight: DEFAULT_UNIT_SIGHT, defaultBuildingSight: DEFAULT_BUILDING_SIGHT });
    if (isArtilleryAttacker(entity, tileSize)) return base;
    const range = (entity.getComponent(CombatComponent)?.range || 0) / tileSize;
    return Math.max(base, Math.ceil(range));
}

const BASE_CLUSTER_TILES = 14;

/** Whether `entity` is standing inside a friendly lit base, lit town, or searchlight pool. */
function isEntityInFriendlyLitPlace(entity, tileSize, lighting, cfg) {
    const sources = lighting?.sources;
    if (!sources || sources.length === 0) return false;
    const transform = entity.getComponent(TransformComponent);
    if (!transform) return false;
    const ownerComp = entity.getComponent(UnitComponent) ?? entity.getComponent(BuildingComponent);
    const owner = ownerComp?.playerId ?? ownerComp?.faction ?? null;
    const tx = Math.floor(transform.x / tileSize);
    const ty = Math.floor(transform.y / tileSize);
    for (let i = 0; i < sources.length; i++) {
        const src = sources[i];
        if (src.kind !== "base" && src.kind !== "town" && src.kind !== "searchlight") continue;
        if (src.kind !== "town" && owner && src.faction !== owner) continue;
        if (sourceLightAt(src, tx, ty) >= cfg.litThreshold) return true;
    }
    return false;
}

/** Effective sight radius in tiles right now, scaled down at night (unless standing in a lit base/town) and eased by moonlight. */
export function effectiveSightOf(entity, tileSize, clock, rules = DAY_NIGHT_DEFAULTS, lighting = null) {
    const daySight = baseSightOf(entity, tileSize);
    if (!clock || clock.sunlight >= 1) return daySight;
    const cfg = mergeRules(rules);
    if (lighting && isEntityInFriendlyLitPlace(entity, tileSize, lighting, cfg)) return daySight;
    return Math.max(1, Math.round(daySight * sightMultiplier(clock, cfg)));
}

/** How far an entity can spot a lit beacon (base, town, fire, searchlight) at night, in tiles. */
export function litViewRangeOf(entity, tileSize = 48, rules = DAY_NIGHT_DEFAULTS) {
    const cfg = mergeRules(rules);
    const daySight = baseSightOf(entity, tileSize);
    const isAir = entity.getComponent(MovementComponent)?.movementClass === "air";
    return isAir
        ? Math.max(cfg.airLitViewTiles, Math.round(daySight * 3.5))
        : Math.max(cfg.litViewTiles, Math.round(daySight * 2.5));
}

/** Whether an entity is a ground vehicle driving with shaded lamps (excludes infantry, air, naval, trains, unpacked mines). */
export function isShadedLampVehicle(entity) {
    if (!entity || entity.deployed) return false;
    if (!entity.hasComponent(UnitComponent)) return false;
    if (entity.hasComponent(TrainComponent) || entity.hasComponent(TrainCarComponent)) return false;
    const mc = entity.getComponent(MovementComponent)?.movementClass;
    return mc === "wheeled" || mc === "tracked";
}

/**
 * Sync unit/building vision and remote lit-place beacons into a `VisibilityGrid`
 * without clobbering virtual `"light:..."` sources unnecessarily.
 */
export function syncNightVisibility(visibilityGrid, entities, lighting, {
    factions = FACTION_IDS,
    tileSize = 48,
    rules = DAY_NIGHT_DEFAULTS
} = {}) {
    if (!visibilityGrid || !lighting) return 0;
    const cfg = mergeRules(rules);
    const { clock, sources } = lighting;
    const needObservers = clock.sunlight < 1 && sources.length > 0;
    const syncGen = ((visibilityGrid._nightSyncGen || 0) + 1) | 0;
    visibilityGrid._nightSyncGen = syncGen;
    const observersByFaction = needObservers ? new Map() : null;
    let updatedCount = 0;

    for (const entity of entities) {
        if (!entity || !entity.active || entity.destroyed) continue;
        const transform = entity.getComponent(TransformComponent);
        if (!transform) continue;
        const unit = entity.getComponent(UnitComponent);
        const building = entity.getComponent(BuildingComponent);
        const owner = unit?.playerId ?? unit?.faction ?? building?.playerId ?? building?.faction ?? null;
        if (!owner || owner === NEUTRAL_FACTION) continue;

        const tx = Math.floor(transform.x / tileSize);
        const ty = Math.floor(transform.y / tileSize);
        const radius = effectiveSightOf(entity, tileSize, clock, cfg, lighting);
        const aerial = isAerialObserver(entity);

        if (observersByFaction) {
            let obsList = observersByFaction.get(owner);
            if (!obsList) {
                obsList = [];
                observersByFaction.set(owner, obsList);
            }
            obsList.push({
                tx,
                ty,
                isAir: aerial,
                litRange: litViewRangeOf(entity, tileSize, cfg)
            });
        }

        let existing = visibilityGrid.sources.get(entity.id);
        if (!existing || existing.playerId !== String(owner)) {
            visibilityGrid.addSource(entity.id, owner, tx, ty, radius, { aerial });
            existing = visibilityGrid.sources.get(entity.id);
            updatedCount++;
        } else if (visibilityGrid.updateSource(entity.id, tx, ty, radius, { aerial })) {
            updatedCount++;
        }
        if (existing) existing._syncGen = syncGen;
    }

    if (needObservers) {
        for (const faction of factions) {
            const observers = observersByFaction.get(faction);
            if (!observers || observers.length === 0) continue;

            // Track lit base sources revealed directly, plus any cluster spotted by aircraft
            const seenIndices = new Set();
            const spottedBaseClusters = [];

            for (let i = 0; i < sources.length; i++) {
                const src = sources[i];
                if (src.faction === faction) continue;

                let seenFromAfar = false;
                let seenByAir = false;
                for (let j = 0; j < observers.length; j++) {
                    const obs = observers[j];
                    const reach = obs.litRange + src.radius;
                    const dx = obs.tx - src.tx;
                    const dy = obs.ty - src.ty;
                    if (dx * dx + dy * dy <= reach * reach) {
                        seenFromAfar = true;
                        if (obs.isAir) {
                            seenByAir = true;
                            break;
                        }
                    }
                }
                if (!seenFromAfar) continue;
                seenIndices.add(i);
                if (seenByAir && src.kind === "base") {
                    spottedBaseClusters.push(src);
                }
            }

            if (spottedBaseClusters.length > 0) {
                for (let i = 0; i < sources.length; i++) {
                    if (seenIndices.has(i)) continue;
                    const src = sources[i];
                    if (src.kind !== "base" || src.faction === faction) continue;
                    const inCluster = spottedBaseClusters.some((lead) => {
                        if (lead.faction !== src.faction) return false;
                        if (lead.baseClusterId !== null && lead.baseClusterId !== undefined && lead.baseClusterId === src.baseClusterId) {
                            return true;
                        }
                        return Math.hypot(lead.tx - src.tx, lead.ty - src.ty) <= BASE_CLUSTER_TILES;
                    });
                    if (inCluster) seenIndices.add(i);
                }
            }

            for (const i of seenIndices) {
                const src = sources[i];
                const virtualId = `light:${faction}:${src.key}`;
                const r = Math.max(1, Math.round(src.radius));
                let existing = visibilityGrid.sources.get(virtualId);
                if (!existing || existing.playerId !== String(faction)) {
                    visibilityGrid.addSource(virtualId, faction, src.tx, src.ty, r, { aerial: true });
                    existing = visibilityGrid.sources.get(virtualId);
                    updatedCount++;
                } else if (visibilityGrid.updateSource(virtualId, src.tx, src.ty, r, { aerial: true })) {
                    updatedCount++;
                }
                if (existing) existing._syncGen = syncGen;
            }
        }
    }

    let staleIds = null;
    for (const [sourceId, srcEntry] of visibilityGrid.sources) {
        if (srcEntry._syncGen !== syncGen) {
            if (!staleIds) staleIds = [];
            staleIds.push(sourceId);
        }
    }
    if (staleIds) {
        for (let i = 0; i < staleIds.length; i++) {
            visibilityGrid.removeSource(staleIds[i]);
            updatedCount++;
        }
    }

    return updatedCount;
}

/**
 * Speed multiplier for a unit right now: vehicles driving on shaded lamps move
 * slightly slower off the road in the dark (`0.85x` at midnight).
 */
export function vehicleSpeedMultiplier({
    entity,
    terrain,
    tileLight = 1,
    clock,
    rules = DAY_NIGHT_DEFAULTS
} = {}) {
    if (!clock || clock.sunlight >= 1) return 1;
    if (!isShadedLampVehicle(entity)) return 1;
    if (terrain === TERRAIN.ROAD || terrain === TERRAIN.BRIDGE) return 1;
    const cfg = mergeRules(rules);
    if (tileLight >= cfg.litThreshold) return 1;
    return 1 - (1 - cfg.offRoadNightSpeedShare) * (1 - clock.sunlight);
}

/**
 * Whether `faction` can spot `target` right now, factoring in night vision,
 * lit places seen from afar, muzzle flashes, and close-by shaded-lamp spotting.
 */
export function canFactionSeeEntity({
    faction,
    target,
    visibilityGrid,
    lighting,
    observers = [],
    tileSize = 48,
    simTimeMs = 0,
    rules = DAY_NIGHT_DEFAULTS
} = {}) {
    if (!target || !target.active || target.destroyed) return false;
    const owner = target.getComponent(UnitComponent) ?? target.getComponent(BuildingComponent);
    if ((owner?.playerId ?? owner?.faction) === faction) return true;
    const building = target.getComponent(BuildingComponent);
    if (building?.buried) return false;

    const transform = target.getComponent(TransformComponent);
    if (!transform || !visibilityGrid) return false;

    const { x, y } = transform;
    const { halfW, halfH } = halfSize(target);
    const tile = (at) => Math.floor(at / tileSize);
    let inGrid = false;
    for (let ty = tile(y - halfH); ty <= tile(y + Math.max(0, halfH - 1)); ty++) {
        for (let tx = tile(x - halfW); tx <= tile(x + Math.max(0, halfW - 1)); tx++) {
            if (visibilityGrid.isTileVisible(faction, tx, ty)) {
                inGrid = true;
                break;
            }
        }
        if (inGrid) break;
    }
    if (!inGrid) return false;

    const cfg = mergeRules(rules);
    if (lighting && lighting.clock.sunlight < 0.5 && isShadedLampVehicle(target)) {
        const tx = Math.floor(x / tileSize);
        const ty = Math.floor(y / tileSize);
        if (getTileLight(lighting, tx, ty) >= cfg.litThreshold) return true;

        const combat = target.getComponent(CombatComponent);
        if (combat && combat.lastAttackTime > 0 && simTimeMs - combat.lastAttackTime <= MUZZLE_REVEAL_MS) {
            return true;
        }

        const closeBase = cfg.shadedLampSpotTiles + (cfg.clearMoonVehicleSpotTiles - cfg.shadedLampSpotTiles) * lighting.clock.clearMoon;
        const duskBlend = lighting.clock.sunlight / 0.5;
        for (let i = 0; i < observers.length; i++) {
            const obs = observers[i];
            if (!obs || !obs.active || obs.destroyed) continue;
            const obsOwner = obs.getComponent(UnitComponent) ?? obs.getComponent(BuildingComponent);
            if ((obsOwner?.playerId ?? obsOwner?.faction) !== faction) continue;
            const obsTr = obs.getComponent(TransformComponent);
            if (!obsTr) continue;
            const obsSight = effectiveSightOf(obs, tileSize, lighting.clock, cfg, lighting);
            const spotTiles = closeBase + (Math.max(closeBase, obsSight) - closeBase) * duskBlend;
            const dist = distanceToEdge(x, y, { x: obsTr.x, y: obsTr.y, ...halfSize(obs) });
            if (dist <= spotTiles * tileSize) return true;
        }
        return false;
    }

    return true;
}

/** Cool blue terrain tint at night, twilight blue-violet at dusk/dawn, white by day. */
export function terrainTintAt(clock) {
    if (!clock || clock.sunlight >= 1) return 0xffffff;
    const nightTint = lerpColor(0x6e86b4, 0x829cc8, clock.clearMoon);
    if (clock.sunlight <= 0) return nightTint;
    const twilightTint = 0xb6a2b8;
    if (clock.sunlight <= 0.5) {
        return lerpColor(nightTint, twilightTint, clock.sunlight / 0.5);
    }
    return lerpColor(twilightTint, 0xffffff, (clock.sunlight - 0.5) / 0.5);
}

/**
 * Gentler tint for units and buildings so silhouettes, team colours, and
 * health bars remain as easy to read at night as by day.
 */
export function entityTintAt(clock, tileLight = 1) {
    if (!clock || clock.sunlight >= 1) return 0xffffff;
    const unlitNightTint = lerpColor(0xb8cce8, 0xc6d8f0, clock.clearMoon);
    const litNightTint = 0xfff4e2;
    const litFactor = clamp01((tileLight - clock.ambientLight) / Math.max(0.05, 0.7 - clock.ambientLight));
    const atDark = lerpColor(unlitNightTint, litNightTint, litFactor);
    return lerpColor(atDark, 0xffffff, clock.sunlight);
}
