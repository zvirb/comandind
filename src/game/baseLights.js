/**
 * Per-base and controlled-town light switching (B12).
 *
 * - Each base has one of three settings: `"on"`, `"off"`, or `"auto"` (switches
 *   off automatically when hostile aircraft are seen coming; working radar
 *   spots them much earlier than visual sight).
 * - Going dark always takes `goingDarkSeconds` (default 5s) of simulation time
 *   so a surprise raid still catches some light.
 * - Unpowered buildings are dark regardless of the switch.
 * - Neutral and captured towns keep their lights on unless their controlling
 *   side switches them off.
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random.
 */

import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../ecs/Component.js";
import { areSidesEnemies, sideOf } from "../ecs/combat/targeting.js";
import {
    AIR_WARNING_RANGE_TILES,
    workingAirWarningRadars,
    workingRadarBuildings
} from "../ecs/building/radar.js";
import { FACTION_IDS, NEUTRAL_FACTION } from "../data/gameData.js";
import { BASE_REACH_TILES, baseAt, basesOf } from "./baseStocks.js";
import { DAY_NIGHT_DEFAULTS, effectiveSightOf, isTownBuildingType } from "./dayNight.js";
import { resolveSideId, sidesOfMatch, teamOfSide } from "./players.js";

export const BASE_LIGHT_MODES = Object.freeze({
    ON: "on",
    OFF: "off",
    AUTO: "auto"
});

export const VALID_BASE_LIGHT_MODES = Object.freeze(["on", "off", "auto"]);

export const BASE_LIGHT_DEFAULTS = Object.freeze({
    goingDarkSeconds: 5,
    darkWorkSpeedShare: 0.75,
    darkPowerShare: 0.85,
    autoThreatTiles: 30,
    autoAllClearSeconds: 3
});

const STANDARD_RADAR_AIR_RANGE_TILES = 22;
const MIN_FADE_INTENSITY = 0.35;

function mergeLightRules(rules) {
    return rules ? { ...DAY_NIGHT_DEFAULTS, ...BASE_LIGHT_DEFAULTS, ...rules } : { ...DAY_NIGHT_DEFAULTS, ...BASE_LIGHT_DEFAULTS };
}

function goingDarkTotalMsOf(cfg) {
    return Math.max(0, Math.round((Number(cfg.goingDarkSeconds) ?? BASE_LIGHT_DEFAULTS.goingDarkSeconds) * 1000));
}

function allClearTotalMsOf(cfg) {
    return Math.max(0, Math.round((Number(cfg.autoAllClearSeconds) ?? BASE_LIGHT_DEFAULTS.autoAllClearSeconds) * 1000));
}

function createEntry(mode = BASE_LIGHT_MODES.ON) {
    const valid = VALID_BASE_LIGHT_MODES.includes(mode) ? mode : BASE_LIGHT_MODES.ON;
    return {
        mode: valid,
        lit: valid !== BASE_LIGHT_MODES.OFF,
        goingDarkMs: 0,
        autoTriggered: false,
        clearMs: 0
    };
}

/** Ensure `match.baseLights[side]` exists and return it. */
export function ensureSideBaseLights(match, sideOrFaction) {
    const side = resolveSideId(match, sideOrFaction);
    if (!match.baseLights || typeof match.baseLights !== "object") {
        match.baseLights = {};
    }
    if (!match.baseLights[side] || typeof match.baseLights[side] !== "object") {
        match.baseLights[side] = {
            defaultMode: BASE_LIGHT_MODES.ON,
            defaultLit: true,
            defaultGoingDarkMs: 0,
            defaultAutoTriggered: false,
            defaultClearMs: 0,
            byBase: {}
        };
    }
    const state = match.baseLights[side];
    if (!VALID_BASE_LIGHT_MODES.includes(state.defaultMode)) state.defaultMode = BASE_LIGHT_MODES.ON;
    if (typeof state.defaultLit !== "boolean") state.defaultLit = state.defaultMode !== BASE_LIGHT_MODES.OFF;
    if (!Number.isFinite(state.defaultGoingDarkMs)) state.defaultGoingDarkMs = 0;
    if (typeof state.defaultAutoTriggered !== "boolean") state.defaultAutoTriggered = false;
    if (!Number.isFinite(state.defaultClearMs)) state.defaultClearMs = 0;
    if (!state.byBase || typeof state.byBase !== "object") state.byBase = {};
    return state;
}

/** Read (and lazily initialize) the light state entry for a specific base id. */
export function getBaseLightState(match, sideOrFaction, baseId) {
    const sideState = ensureSideBaseLights(match, sideOrFaction);
    if (baseId === null || baseId === undefined || baseId === "all") {
        return {
            mode: sideState.defaultMode,
            lit: sideState.defaultLit,
            goingDarkMs: sideState.defaultGoingDarkMs,
            autoTriggered: sideState.defaultAutoTriggered,
            clearMs: sideState.defaultClearMs
        };
    }
    const key = String(baseId);
    if (!sideState.byBase[key] || typeof sideState.byBase[key] !== "object") {
        sideState.byBase[key] = {
            mode: sideState.defaultMode,
            lit: sideState.defaultLit,
            goingDarkMs: sideState.defaultGoingDarkMs,
            autoTriggered: sideState.defaultAutoTriggered,
            clearMs: sideState.defaultClearMs
        };
    }
    return sideState.byBase[key];
}

function getDefaultEntryView(sideState) {
    return {
        mode: sideState.defaultMode,
        lit: sideState.defaultLit,
        goingDarkMs: sideState.defaultGoingDarkMs,
        autoTriggered: sideState.defaultAutoTriggered,
        clearMs: sideState.defaultClearMs
    };
}

function writeDefaultEntry(sideState, entry) {
    sideState.defaultMode = entry.mode;
    sideState.defaultLit = entry.lit;
    sideState.defaultGoingDarkMs = entry.goingDarkMs;
    sideState.defaultAutoTriggered = entry.autoTriggered;
    sideState.defaultClearMs = entry.clearMs;
}

function transitionEntry(entry, nextMode, goingDarkTotalMs) {
    entry.mode = nextMode;
    entry.clearMs = 0;
    if (nextMode === BASE_LIGHT_MODES.ON) {
        entry.lit = true;
        entry.goingDarkMs = 0;
        entry.autoTriggered = false;
    } else if (nextMode === BASE_LIGHT_MODES.OFF) {
        entry.autoTriggered = false;
        if (entry.lit) {
            if (goingDarkTotalMs <= 0) {
                entry.lit = false;
                entry.goingDarkMs = 0;
            } else {
                entry.goingDarkMs = entry.goingDarkMs > 0 ? entry.goingDarkMs : goingDarkTotalMs;
            }
        } else {
            entry.goingDarkMs = 0;
        }
    } else if (nextMode === BASE_LIGHT_MODES.AUTO) {
        if (!entry.lit && !entry.autoTriggered) {
            entry.lit = true;
            entry.goingDarkMs = 0;
        }
    }
}

/** Cycle mode `"on" -> "auto" -> "off" -> "on"` for one key controlling all bases. */
export function nextAllBasesLightMode(match, sideOrFaction) {
    const side = resolveSideId(match, sideOrFaction);
    const sideState = ensureSideBaseLights(match, side);
    const bases = basesOf(match, side);
    const current = bases.length > 0
        ? getBaseLightState(match, side, bases[0].id).mode
        : sideState.defaultMode;
    const order = [BASE_LIGHT_MODES.ON, BASE_LIGHT_MODES.AUTO, BASE_LIGHT_MODES.OFF];
    const idx = order.indexOf(current);
    return order[(idx + 1) % order.length];
}

function syncBaseReadOnlyFields(match, side) {
    const bases = basesOf(match, side);
    const sideState = ensureSideBaseLights(match, side);
    for (const base of bases) {
        const entry = getBaseLightState(match, side, base.id);
        base.lightMode = entry.mode;
        base.lightsOn = Boolean(entry.lit);
        base.goingDarkMs = Math.max(0, Math.round(entry.goingDarkMs || 0));
    }
    return sideState;
}

/** Switch light mode for one base or `"all"` bases of `side`. */
export function setBaseLightMode(match, sideOrFaction, { baseId = "all", mode, rules = null } = {}) {
    if (!match) return { ok: false, reason: "missing_match" };
    if (!VALID_BASE_LIGHT_MODES.includes(mode)) return { ok: false, reason: "invalid_mode" };
    const cfg = mergeLightRules(rules);
    const goingDarkTotalMs = goingDarkTotalMsOf(cfg);
    const side = resolveSideId(match, sideOrFaction);
    const sideState = ensureSideBaseLights(match, side);
    const bases = basesOf(match, side);

    if (baseId === "all" || baseId === null || baseId === undefined) {
        const defEntry = getDefaultEntryView(sideState);
        transitionEntry(defEntry, mode, goingDarkTotalMs);
        writeDefaultEntry(sideState, defEntry);
        for (const base of bases) {
            const entry = getBaseLightState(match, side, base.id);
            transitionEntry(entry, mode, goingDarkTotalMs);
        }
        syncBaseReadOnlyFields(match, side);
        return {
            ok: true,
            side,
            baseId: "all",
            mode,
            goingDarkMs: defEntry.goingDarkMs,
            lit: defEntry.lit
        };
    }

    const matchBase = bases.find((b) => String(b.id) === String(baseId));
    if (!matchBase) {
        return { ok: false, reason: "unknown_base" };
    }
    const entry = getBaseLightState(match, side, matchBase.id);
    transitionEntry(entry, mode, goingDarkTotalMs);
    syncBaseReadOnlyFields(match, side);
    return {
        ok: true,
        side,
        baseId: matchBase.id,
        mode,
        goingDarkMs: entry.goingDarkMs,
        lit: entry.lit
    };
}

/** Whether `side` currently controls (owns or powers) a town's lights. */
export function canSideControlTownLights(town, side) {
    if (!town || !side || side === NEUTRAL_FACTION) return false;
    return town.owner === side || town.faction === side || town.poweredBy === side;
}

function findTownRecords(match, world, townId) {
    const found = [];
    for (const list of [match?.neutralTowns, world?.dayNight?.towns]) {
        if (!Array.isArray(list)) continue;
        for (const town of list) {
            if (town && town.id === townId && !found.includes(town)) found.push(town);
        }
    }
    return found;
}

/** Switch light mode for a town controlled by `side`. */
export function setTownLightMode(match, sideOrFaction, {
    townId,
    mode,
    rules = null,
    world = null,
    enforceOwnership = true
} = {}) {
    if (!townId || typeof townId !== "string") return { ok: false, reason: "invalid_town" };
    if (!VALID_BASE_LIGHT_MODES.includes(mode)) return { ok: false, reason: "invalid_mode" };
    const side = resolveSideId(match, sideOrFaction);
    const records = findTownRecords(match, world, townId);
    if (records.length === 0) return { ok: false, reason: "unknown_town" };
    if (enforceOwnership && !records.some((t) => canSideControlTownLights(t, side))) {
        return { ok: false, reason: "town_not_controlled" };
    }

    const cfg = mergeLightRules(rules);
    const goingDarkTotalMs = goingDarkTotalMsOf(cfg);
    let primary = null;
    for (const town of records) {
        if (!VALID_BASE_LIGHT_MODES.includes(town.lightsMode)) town.lightsMode = BASE_LIGHT_MODES.ON;
        if (typeof town.lightsOn !== "boolean") town.lightsOn = true;
        if (!Number.isFinite(town.goingDarkMs)) town.goingDarkMs = 0;
        if (typeof town.autoTriggered !== "boolean") town.autoTriggered = false;
        if (!Number.isFinite(town.clearMs)) town.clearMs = 0;
        const entry = {
            mode: town.lightsMode,
            lit: town.lightsOn,
            goingDarkMs: town.goingDarkMs,
            autoTriggered: town.autoTriggered,
            clearMs: town.clearMs
        };
        transitionEntry(entry, mode, goingDarkTotalMs);
        town.lightsMode = entry.mode;
        town.lightsOn = entry.lit;
        town.goingDarkMs = entry.goingDarkMs;
        town.autoTriggered = entry.autoTriggered;
        town.clearMs = entry.clearMs;
        town.lightFade = entry.lit
            ? (entry.goingDarkMs > 0 && goingDarkTotalMs > 0
                ? Math.max(MIN_FADE_INTENSITY, entry.goingDarkMs / goingDarkTotalMs)
                : 1)
            : 0;
        if (!primary) primary = town;
    }
    return {
        ok: true,
        side,
        townId,
        mode,
        goingDarkMs: primary.goingDarkMs,
        lit: primary.lightsOn
    };
}

function isAirborneAircraft(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    if (entity.getComponent?.(HealthComponent)?.isDead) return false;
    const u = entity.getComponent?.(UnitComponent);
    const m = entity.getComponent?.(MovementComponent);
    if (u?.unitClass !== "air" && m?.movementClass !== "air") return false;
    if (u?.parkedAirfieldId) return false;
    return true;
}

function activeViewerSides(world, match, side) {
    const team = teamOfSide(match ?? world, side);
    if (!team || team === "none") return [side];
    const sides = sidesOfMatch(match ?? world, FACTION_IDS);
    const allied = sides.filter((s) => teamOfSide(match ?? world, s) === team);
    return allied.includes(side) ? allied : [side, ...allied];
}

function collectSeenHostileAircraft(world, match, side, entities, { tileSize, cfg, clock, lighting }) {
    const viewers = activeViewerSides(world, match, side);
    const airWarningRadars = workingAirWarningRadars(entities, viewers);
    const standardRadars = workingRadarBuildings(entities, viewers);
    const airWarningPositions = airWarningRadars
        .map((r) => r.getComponent?.(TransformComponent))
        .filter(Boolean);
    const standardRadarPositions = standardRadars
        .map((r) => r.getComponent?.(TransformComponent))
        .filter(Boolean);
    const airWarningRangePx = AIR_WARNING_RANGE_TILES * tileSize;
    const standardRadarRangePx = STANDARD_RADAR_AIR_RANGE_TILES * tileSize;

    const observers = [];
    for (const ent of entities) {
        if (!ent || !ent.active || ent.destroyed) continue;
        if (ent.getComponent?.(HealthComponent)?.isDead) continue;
        const owner = ent.getComponent?.(UnitComponent) ?? ent.getComponent?.(BuildingComponent);
        const ownerSide = owner?.playerId ?? owner?.faction;
        if (!ownerSide || !viewers.includes(ownerSide)) continue;
        const tr = ent.getComponent?.(TransformComponent);
        if (!tr) continue;
        observers.push({
            ent,
            x: tr.x,
            y: tr.y,
            sightPx: effectiveSightOf(ent, tileSize, clock, cfg, lighting) * tileSize
        });
    }

    const seen = [];
    for (const air of entities) {
        if (!isAirborneAircraft(air)) continue;
        const airSide = sideOf(air);
        if (!airSide || !areSidesEnemies(side, airSide, match ?? world)) continue;
        if (world?.stealthSystem && !viewers.some((v) => world.stealthSystem.canSideSeeTarget(v, air))) continue;
        const tr = air.getComponent?.(TransformComponent);
        if (!tr) continue;

        let detected = false;
        if (airWarningPositions.some((rp) => Math.hypot(tr.x - rp.x, tr.y - rp.y) <= airWarningRangePx)) {
            detected = true;
        } else if (standardRadarPositions.some((rp) => Math.hypot(tr.x - rp.x, tr.y - rp.y) <= standardRadarRangePx)) {
            detected = true;
        } else if (typeof world?.dayNight?.canSeeEntity === "function" && viewers.some((v) => world.dayNight.canSeeEntity(v, air))) {
            detected = true;
        } else if (observers.some((obs) => Math.hypot(tr.x - obs.x, tr.y - obs.y) <= obs.sightPx)) {
            detected = true;
        }
        if (detected) {
            seen.push({ entity: air, x: tr.x, y: tr.y });
        }
    }
    return seen;
}

function advanceEntry(entry, { dtMs, goingDarkTotalMs, allClearTotalMs, threatActive }) {
    if (entry.mode === BASE_LIGHT_MODES.ON) {
        entry.lit = true;
        entry.goingDarkMs = 0;
        entry.autoTriggered = false;
        entry.clearMs = 0;
        return;
    }

    if (entry.mode === BASE_LIGHT_MODES.AUTO) {
        if (threatActive) {
            entry.autoTriggered = true;
            entry.clearMs = 0;
            if (entry.lit && entry.goingDarkMs <= 0) {
                if (goingDarkTotalMs <= 0) {
                    entry.lit = false;
                } else {
                    entry.goingDarkMs = goingDarkTotalMs;
                }
            }
        } else if (entry.autoTriggered || !entry.lit || entry.goingDarkMs > 0) {
            entry.clearMs = (entry.clearMs || 0) + dtMs;
            if (entry.clearMs >= allClearTotalMs) {
                entry.lit = true;
                entry.goingDarkMs = 0;
                entry.autoTriggered = false;
                entry.clearMs = 0;
            }
        }
    }

    const wantsDark = entry.mode === BASE_LIGHT_MODES.OFF
        || (entry.mode === BASE_LIGHT_MODES.AUTO && entry.autoTriggered);
    if (wantsDark && entry.lit && entry.goingDarkMs > 0 && dtMs > 0) {
        entry.goingDarkMs = Math.max(0, entry.goingDarkMs - dtMs);
        if (entry.goingDarkMs === 0) {
            entry.lit = false;
        }
    } else if (wantsDark && entry.lit && goingDarkTotalMs <= 0) {
        entry.lit = false;
        entry.goingDarkMs = 0;
    }
}

function fadeOf(entry, goingDarkTotalMs) {
    if (!entry.lit) return 0;
    if (entry.goingDarkMs > 0 && goingDarkTotalMs > 0) {
        return Math.max(MIN_FADE_INTENSITY, entry.goingDarkMs / goingDarkTotalMs);
    }
    return 1;
}

/**
 * Advance per-base and town light timers, run automatic aircraft blackout
 * detection, and sync `building.lightsOn`, `building.lightFade`, and
 * `building.baseClusterId` onto all active buildings.
 */
export function stepBaseLights(world, match, dtSeconds = 0, {
    tileSize = 48,
    rules = null,
    towns = []
} = {}) {
    if (!world || !match) return { changed: false };
    const cfg = mergeLightRules(rules ?? world.dayNight?.rules);
    const dtMs = Math.max(0, Math.round((Number(dtSeconds) || 0) * 1000));
    const goingDarkTotalMs = goingDarkTotalMsOf(cfg);
    const allClearTotalMs = allClearTotalMsOf(cfg);
    const threatRangePx = Math.max(1, Number(cfg.autoThreatTiles) || BASE_LIGHT_DEFAULTS.autoThreatTiles) * tileSize;
    const baseReachPx = BASE_REACH_TILES * tileSize;
    const lighting = world.dayNight?.lighting ?? null;
    const clock = lighting?.clock ?? null;
    const entities = Array.from(world.entities ?? []);
    let changed = false;

    for (const side of sidesOfMatch(match, FACTION_IDS)) {
        const sideState = ensureSideBaseLights(match, side);
        const bases = basesOf(match, side);
        const sideBuildings = [];
        const buildingsByBase = new Map();

        for (const ent of entities) {
            if (!ent || !ent.active || ent.destroyed) continue;
            const b = ent.getComponent?.(BuildingComponent);
            const tr = ent.getComponent?.(TransformComponent);
            if (!b || !tr) continue;
            if ((b.playerId ?? b.faction) !== side) continue;
            const isTown = b.faction === NEUTRAL_FACTION || b.isTown === true || isTownBuildingType(b.buildingType);
            if (isTown) continue;
            const base = baseAt(match, side, tr.x, tr.y, baseReachPx);
            sideBuildings.push({ entity: ent, building: b, tr, base });
            if (base) {
                const key = String(base.id);
                if (!buildingsByBase.has(key)) buildingsByBase.set(key, []);
                buildingsByBase.get(key).push(tr);
            }
        }

        const needsAuto = sideState.defaultMode === BASE_LIGHT_MODES.AUTO
            || bases.some((b) => getBaseLightState(match, side, b.id).mode === BASE_LIGHT_MODES.AUTO);
        const seenAir = needsAuto
            ? collectSeenHostileAircraft(world, match, side, entities, { tileSize, cfg, clock, lighting })
            : [];

        // Step default state (covers buildings outside any depot radius)
        const defEntry = getDefaultEntryView(sideState);
        const defThreat = defEntry.mode === BASE_LIGHT_MODES.AUTO && seenAir.length > 0 && sideBuildings.some(
            ({ base, tr }) => !base && seenAir.some((a) => Math.hypot(a.x - tr.x, a.y - tr.y) <= threatRangePx)
        );
        const prevDefLit = defEntry.lit;
        advanceEntry(defEntry, { dtMs, goingDarkTotalMs, allClearTotalMs, threatActive: defThreat });
        writeDefaultEntry(sideState, defEntry);
        if (prevDefLit !== defEntry.lit) changed = true;

        // Step each base state independently
        for (const base of bases) {
            const entry = getBaseLightState(match, side, base.id);
            const anchors = [...(base.depots || []), ...(buildingsByBase.get(String(base.id)) || [])];
            const threatActive = entry.mode === BASE_LIGHT_MODES.AUTO && seenAir.length > 0 && anchors.some(
                (pt) => seenAir.some((a) => Math.hypot(a.x - pt.x, a.y - pt.y) <= threatRangePx)
            );
            const prevLit = entry.lit;
            advanceEntry(entry, { dtMs, goingDarkTotalMs, allClearTotalMs, threatActive });
            if (prevLit !== entry.lit) changed = true;
            base.lightMode = entry.mode;
            base.lightsOn = Boolean(entry.lit);
            base.goingDarkMs = Math.max(0, Math.round(entry.goingDarkMs || 0));
        }

        // Sync building flags
        for (const { building, base } of sideBuildings) {
            const entry = base ? getBaseLightState(match, side, base.id) : getDefaultEntryView(sideState);
            const nextLit = Boolean(entry.lit);
            const nextFade = fadeOf(entry, goingDarkTotalMs);
            if (building.lightsOn !== nextLit) {
                building.lightsOn = nextLit;
                changed = true;
            }
            building.lightFade = nextFade;
            building.baseClusterId = base?.id ?? null;
        }
    }

    // Step towns (neutral and captured towns stay lit by default unless switched off)
    const seenTowns = new Set();
    const townLists = [match?.neutralTowns, towns];
    const townAirCache = new Map();
    for (const list of townLists) {
        if (!Array.isArray(list)) continue;
        for (const town of list) {
            if (!town || seenTowns.has(town)) continue;
            seenTowns.add(town);
            if (!VALID_BASE_LIGHT_MODES.includes(town.lightsMode)) town.lightsMode = BASE_LIGHT_MODES.ON;
            if (typeof town.lightsOn !== "boolean") town.lightsOn = true;
            if (!Number.isFinite(town.goingDarkMs)) town.goingDarkMs = 0;
            if (typeof town.autoTriggered !== "boolean") town.autoTriggered = false;
            if (!Number.isFinite(town.clearMs)) town.clearMs = 0;

            const controller = town.owner || town.faction || town.poweredBy || null;
            let threatActive = false;
            if (town.lightsMode === BASE_LIGHT_MODES.AUTO && controller && controller !== NEUTRAL_FACTION) {
                if (!townAirCache.has(controller)) {
                    townAirCache.set(controller, collectSeenHostileAircraft(world, match, controller, entities, { tileSize, cfg, clock, lighting }));
                }
                const txPx = (town.tx ?? town.x ?? 0) * tileSize;
                const tyPx = (town.ty ?? town.y ?? 0) * tileSize;
                threatActive = townAirCache.get(controller).some((a) => Math.hypot(a.x - txPx, a.y - tyPx) <= threatRangePx);
            }

            const entry = {
                mode: town.lightsMode,
                lit: town.lightsOn,
                goingDarkMs: town.goingDarkMs,
                autoTriggered: town.autoTriggered,
                clearMs: town.clearMs
            };
            const prevLit = entry.lit;
            advanceEntry(entry, { dtMs, goingDarkTotalMs, allClearTotalMs, threatActive });
            town.lightsMode = entry.mode;
            town.lightsOn = entry.lit;
            town.goingDarkMs = entry.goingDarkMs;
            town.autoTriggered = entry.autoTriggered;
            town.clearMs = entry.clearMs;
            town.lightFade = fadeOf(entry, goingDarkTotalMs);
            if (prevLit !== entry.lit) changed = true;

            if (Array.isArray(town.buildingIds) && town.buildingIds.length > 0) {
                const effectiveLit = town.lit !== false && town.lightsOn !== false;
                for (const bId of town.buildingIds) {
                    const ent = world.getEntityById?.(bId);
                    const b = ent?.getComponent?.(BuildingComponent);
                    if (!b) continue;
                    if (b.lightsOn !== effectiveLit) {
                        b.lightsOn = effectiveLit;
                        changed = true;
                    }
                    b.lightFade = effectiveLit ? town.lightFade : 0;
                }
            }
        }
    }

    if (changed) {
        if (world.dayNight) world.dayNight.lastLightSig = null;
        for (const sys of world.systems || []) {
            if (sys && "byFaction" in sys && "dirty" in sys) sys.dirty = true;
        }
    }

    return { changed };
}

/**
 * Work speed multiplier for factories, building construction, and cargo loading.
 * Lit bases/places and daytime run at `1.0x`; dark places at night run slower
 * (`darkWorkSpeedShare`, default `0.75x`, blended smoothly across dusk/dawn).
 */
export function workLightSpeedMultiplier(world, _match, targetOrCoords, {
    rules = null,
    tileSize = 48
} = {}) {
    const dayNight = world?.dayNight;
    const clock = dayNight?.getClock?.();
    if (!dayNight || !clock || clock.sunlight >= 1) return 1;

    const cfg = mergeLightRules(rules ?? dayNight.rules);
    let isLit = true;
    if (targetOrCoords) {
        const building = typeof targetOrCoords.getComponent === "function"
            ? targetOrCoords.getComponent(BuildingComponent)
            : targetOrCoords.building ?? null;
        const tr = typeof targetOrCoords.getComponent === "function"
            ? targetOrCoords.getComponent(TransformComponent)
            : null;
        const x = tr?.x ?? targetOrCoords.x;
        const y = tr?.y ?? targetOrCoords.y;

        if (building) {
            isLit = building.powered !== false && building.lightsOn !== false;
            if (!isLit && Number.isFinite(x) && Number.isFinite(y)) {
                isLit = Boolean(dayNight.isTileLit?.(Math.floor(x / tileSize), Math.floor(y / tileSize)));
            }
        } else if (Number.isFinite(x) && Number.isFinite(y)) {
            isLit = Boolean(dayNight.isTileLit?.(Math.floor(x / tileSize), Math.floor(y / tileSize)));
        }
    }

    if (isLit) return 1;
    const darkShare = Math.max(0.1, Math.min(1, Number(cfg.darkWorkSpeedShare) || BASE_LIGHT_DEFAULTS.darkWorkSpeedShare));
    return 1 - (1 - darkShare) * (1 - clock.sunlight);
}

export { createEntry as createBaseLightEntry };
