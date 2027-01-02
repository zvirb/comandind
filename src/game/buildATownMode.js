/**
 * GM39 — Build a town: a game mode without an army.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * Mirrors `public/assets/data/build-a-town.json` (verified equal in Jest).
 */

import { evaluateCivilianBuildingPlacement, resolveCivilianBuildingSpec } from "./civilianBuildRules.js";

export const BUILD_A_TOWN_DATA = {
    regions: ["temperate", "desert", "winter"],
    mapSizes: {
        small: 64,
        medium: 96,
        large: 128
    },
    starts: {
        "five-carts": {
            label: "Five carts of refugees",
            people: 20,
            buildings: 0,
            resources: { food: 120, water: 100, timber: 80, concrete: 40, steel: 10, goods: 15, money: 150 }
        },
        village: {
            label: "A village",
            people: 34,
            buildings: 8,
            resources: { food: 220, water: 100, timber: 140, concrete: 90, steel: 25, goods: 40, money: 260 }
        },
        ruins: {
            label: "A town in ruins",
            people: 16,
            buildings: 3,
            resources: { food: 90, water: 60, timber: 60, concrete: 110, "steel": 40, goods: 10, money: 100 }
        }
    },
    natureLevels: {
        calm: { label: "Calm", eventChance: 0.15, severity: 0.6 },
        normal: { label: "Normal", eventChance: 0.35, severity: 1.0 },
        harsh: { label: "Harsh", eventChance: 0.65, severity: 1.45 }
    },
    endModes: ["open", "timed", "goal"],
    speeds: [0.5, 1, 2, 4],
    hintSteps: [
        { id: "well", label: "Dig a well", tip: "Every camp needs clean water before families settle." },
        { id: "garden", label: "Plant a town garden", tip: "Start growing food close to home." },
        { id: "woodcutter", label: "Build a woodcutter's hut", tip: "Timber builds your first houses and fires." },
        { id: "first-street", label: "Draw your first street", tip: "Mark its sides for homes and shops; people build along it." },
        { id: "hall", label: "Raise a village hall", tip: "A hall unlocks plans and leads your growing town." }
    ]
};

export const TOWN_RESOURCE_KEYS = Object.freeze([
    "food", "water", "timber", "concrete", "steel", "goods", "money", "people"
]);

const SEASONS = Object.freeze(["spring", "summer", "autumn", "winter"]);

const REGIONAL_EVENTS = Object.freeze({
    temperate: { spring: "flood", summer: "storm", autumn: "harvest", winter: "frost" },
    desert: { spring: "storm", summer: "dry-weeks", autumn: "harvest", winter: "dry-weeks" },
    winter: { spring: "flood", summer: "harvest", autumn: "frost", winter: "frost" }
});

function hashSeed(input) {
    let h = 2166136261 >>> 0;
    const s = String(input);
    for (let i = 0; i < s.length; i += 1) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function nextRand(state) {
    let t = (state.rngState + 0x6d2b79f5) >>> 0;
    state.rngState = t;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function stepFor(buildings, people) {
    if (buildings >= 60 && people >= 300) return "city";
    if (buildings >= 20 && people >= 100) return "big-town";
    if (buildings >= 12 && people >= 45) return "small-town";
    if (buildings >= 8 && people >= 24) return "village";
    return "camp";
}

export function createBuildATownState({
    seed = 1,
    region = "temperate",
    mapSize = "medium",
    startKind = "five-carts",
    nature = "normal",
    endMode = "open",
    timeLimitMin = 60,
    goalStep = "big-town",
    hintsEnabled = true,
    spawnPoint = { x: 20, y: 20 }
} = {}) {
    const safeRegion = BUILD_A_TOWN_DATA.regions.includes(region) ? region : "temperate";
    const safeStart = BUILD_A_TOWN_DATA.starts[startKind] ? startKind : "five-carts";
    const safeNature = BUILD_A_TOWN_DATA.natureLevels[nature] ? nature : "normal";
    const safeEnd = BUILD_A_TOWN_DATA.endModes.includes(endMode) ? endMode : "open";
    const startSpec = BUILD_A_TOWN_DATA.starts[safeStart];
    const mapTiles = BUILD_A_TOWN_DATA.mapSizes[mapSize] || 96;

    const buildings = [];
    for (let i = 0; i < startSpec.buildings; i += 1) {
        buildings.push({ id: `start-b-${i + 1}`, role: i === 0 ? "well" : "house", x: 20 + i * 3, y: 20 });
    }

    return {
        mode: "build-a-town",
        seed,
        rngState: hashSeed(`gm39:${seed}:${safeRegion}:${safeStart}`),
        region: safeRegion,
        mapSize,
        mapTiles,
        startKind: safeStart,
        nature: safeNature,
        endMode: safeEnd,
        timeLimitMin: Math.max(10, Number(timeLimitMin) || 60),
        goalStep,
        // No headquarters, no army — town only!
        hasArmy: false,
        hasHeadquarters: false,
        spawnPoint: spawnPoint && Number.isFinite(spawnPoint.x) && Number.isFinite(spawnPoint.y)
            ? { x: spawnPoint.x, y: spawnPoint.y }
            : null,
        speed: 1,
        paused: false,
        hintsEnabled: Boolean(hintsEnabled),
        completedHints: [],
        resources: { ...startSpec.resources, people: startSpec.people },
        buildings,
        queuedOrders: [],
        announcements: [],
        natureTimerSec: 180,
        autonomousTentsBuilt: 0,
        cartsArrived: safeStart === "five-carts" ? 0 : 5,
        elapsedSec: 0,
        seasonIndex: 0,
        lost: false,
        won: false,
        step: stepFor(buildings.length, startSpec.people),
        commandLog: []
    };
}

/** Return the town-only resource bar snapshot (no army resources). */
export function getTownResourceBar(state) {
    return {
        food: Math.round(state.resources.food),
        water: Math.round(state.resources.water),
        timber: Math.round(state.resources.timber),
        concrete: Math.round(state.resources.concrete),
        steel: Math.round(state.resources.steel),
        goods: Math.round(state.resources.goods),
        money: Math.round(state.resources.money),
        people: Math.round(state.resources.people)
    };
}

export function getActiveHint(state) {
    if (!state.hintsEnabled) return null;
    const done = new Set(state.completedHints);
    return BUILD_A_TOWN_DATA.hintSteps.find((h) => !done.has(h.id)) || null;
}

export function completeHint(state, hintId) {
    if (!state.completedHints.includes(hintId)) {
        state.completedHints.push(hintId);
    }
    return getActiveHint(state);
}

export function setGameSpeed(state, speed) {
    if (!BUILD_A_TOWN_DATA.speeds.includes(speed)) {
        return { ok: false, reason: `Unsupported speed ${speed}` };
    }
    state.speed = speed;
    return { ok: true, speed };
}

export function setGamePaused(state, paused) {
    state.paused = Boolean(paused);
    return { ok: true, paused: state.paused };
}

/** Issue a town command (works even while paused for pause-build!). */
export function issueTownOrder(state, order) {
    if (state.lost) return { ok: false, reason: "The town is lost" };
    if (order?.type === "attack") return { ok: false, reason: "A town has no army and cannot attack" };
    if (order?.type === "build" && Number.isFinite(order.x) && Number.isFinite(order.y)) {
        const spec = resolveCivilianBuildingSpec(order.role);
        const own = state.buildings.map((b) => {
            const s = resolveCivilianBuildingSpec(b.role);
            return { tx: Math.floor(b.x), ty: Math.floor(b.y), width: s.width, height: s.height };
        });
        const check = evaluateCivilianBuildingPlacement({
            tileMap: state.tileMap || null,
            tx: Math.floor(order.x),
            ty: Math.floor(order.y),
            width: spec.width,
            height: spec.height,
            role: spec.role,
            spawnPoint: state.spawnPoint,
            friendlyBuildings: own
        });
        if (!check.valid) return { ok: false, reason: check.message, code: check.reason };
    }
    const entry = { ...order, issuedAtSec: state.elapsedSec, whilePaused: state.paused };
    state.commandLog.push(entry);
    if (state.paused) {
        state.queuedOrders.push(entry);
        return { ok: true, queuedWhilePaused: true, order: entry };
    }
    applyOrder(state, entry);
    return { ok: true, queuedWhilePaused: false, order: entry };
}

function applyOrder(state, order) {
    if (order.type === "build" && order.role) {
        state.buildings.push({
            id: `b-${state.buildings.length + 1}`,
            role: order.role,
            x: order.x ?? 24,
            y: order.y ?? 24
        });
        if (order.hintId) completeHint(state, order.hintId);
    } else if (order.type === "street") {
        completeHint(state, "first-street");
    }
}

function triggerNatureEvent(state) {
    const season = SEASONS[state.seasonIndex % SEASONS.length];
    const eventId = REGIONAL_EVENTS[state.region][season] || "storm";
    const lvl = BUILD_A_TOWN_DATA.natureLevels[state.nature];
    let message = "";

    if (eventId === "harvest") {
        const gain = Math.round(40 / lvl.severity);
        state.resources.food += gain;
        message = `Autumn harvest brings +${gain} food.`;
    } else if (eventId === "frost") {
        const loss = Math.round(18 * lvl.severity);
        state.resources.timber = Math.max(0, state.resources.timber - loss);
        message = `Frost arrives (-${loss} timber for heating).`;
    } else if (eventId === "dry-weeks") {
        const loss = Math.round(22 * lvl.severity);
        state.resources.food = Math.max(0, state.resources.food - loss);
        message = `Dry weeks reduce crops (-${loss} food).`;
    } else if (eventId === "flood") {
        const loss = Math.round(16 * lvl.severity);
        state.resources.concrete = Math.max(0, state.resources.concrete - loss);
        message = `Seasonal flood damages banks (-${loss} concrete).`;
    } else if (eventId === "storm" || eventId === "fire") {
        const loss = Math.round(14 * lvl.severity);
        state.resources.timber = Math.max(0, state.resources.timber - loss);
        message = `${eventId === "fire" ? "Fire" : "Storm"} strikes the outskirts (-${loss} timber).`;
    }

    // Never kill a town at one blow: cap casualties so at least 1 person survives any single event.
    if (eventId !== "harvest" && state.nature === "harsh" && state.resources.people > 2) {
        const maxLoss = Math.min(2, state.resources.people - 1);
        state.resources.people = Math.max(1, state.resources.people - maxLoss);
    }

    const announcement = {
        atSec: state.elapsedSec,
        season,
        event: eventId,
        message
    };
    state.announcements.push(announcement);
    return announcement;
}

/**
 * Advance Build-a-Town simulation deterministically.
 * First 5 minutes (300s) from `five-carts` run automatically: carts arrive and put up tents.
 */
export function tickBuildATown(state, rawDtSeconds = 0) {
    if (state.paused || state.lost) return { advancedSec: 0 };
    const dt = Math.max(0, Number(rawDtSeconds) || 0) * state.speed;
    if (dt === 0) return { advancedSec: 0 };

    // Flush any orders queued while paused.
    if (state.queuedOrders.length > 0) {
        const pending = state.queuedOrders.splice(0, state.queuedOrders.length);
        for (const ord of pending) applyOrder(state, ord);
    }

    state.elapsedSec += dt;

    // 1. Autonomous first 5 minutes for five-carts start (carts arrive & pitch tents with 0 clicks).
    if (state.startKind === "five-carts" && state.elapsedSec <= 300) {
        const expectedCarts = Math.min(5, Math.max(1, Math.floor(state.elapsedSec / 35) + 1));
        while (state.cartsArrived < expectedCarts) {
            state.cartsArrived += 1;
            state.buildings.push({
                id: `tent-${state.autonomousTentsBuilt + 1}`,
                role: "family-tent",
                x: 20 + state.autonomousTentsBuilt * 3,
                y: 24
            });
            state.autonomousTentsBuilt += 1;
            state.announcements.push({
                atSec: state.elapsedSec,
                season: SEASONS[state.seasonIndex % SEASONS.length],
                event: "cart-arrived",
                message: `Refugee cart ${state.cartsArrived}/5 arrived and pitched a tent.`
            });
        }
    }

    // 2. Mild seasonal nature events (always announced, never one-shot kills).
    state.natureTimerSec -= dt;
    while (state.natureTimerSec <= 0) {
        state.seasonIndex = (state.seasonIndex + 1) % SEASONS.length;
        const lvl = BUILD_A_TOWN_DATA.natureLevels[state.nature];
        if (nextRand(state) <= lvl.eventChance) {
            triggerNatureEvent(state);
        }
        state.natureTimerSec += 180;
    }

    // 3. Step & end conditions.
    state.step = stepFor(state.buildings.length, state.resources.people);
    if (state.resources.people <= 0) {
        state.resources.people = 0;
        state.lost = true;
    } else if (state.endMode === "timed" && state.elapsedSec >= state.timeLimitMin * 60) {
        state.won = true;
    } else if (state.endMode === "goal" && state.step === state.goalStep) {
        state.won = true;
    }

    return { advancedSec: dt };
}

export function serializeBuildATown(state) {
    return JSON.parse(JSON.stringify(state));
}

export function restoreBuildATown(saved) {
    if (!saved || typeof saved !== "object") return createBuildATownState();
    return JSON.parse(JSON.stringify(saved));
}
