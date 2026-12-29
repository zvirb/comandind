/**
 * Unified AI building weight table (AI41; extended by AI45 personalities).
 *
 * Keeps faction tastes, difficulty scaling, and optional style multipliers in
 * one deterministic table so BaseEconomist and future AI45 personality rows
 * combine cleanly without special-case branching.
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random.
 */

export const DEFAULT_STYLE_WEIGHTS = Object.freeze({
    id: "balanced",
    army: 1,
    defence: 1,
    walls: 1,
    economy: 1,
    tech: 1,
    expansion: 1,
    production: 1
});

/**
 * Faction building tastes:
 * - factionA (UNCC): walls and guns
 * - factionB (NALF): many smaller buildings spread out, aggressive expansion
 * - factionC (GEC): few and dear, tech priority
 */
export const FACTION_BUILD_WEIGHTS = Object.freeze({
    factionA: Object.freeze({
        defence: 1.35,
        walls: 1.6,
        economy: 1.0,
        tech: 1.0,
        expansion: 1.0,
        production: 1.0,
        wantedTurrets: 5,
        wantedAa: 2,
        wantedWalls: 8,
        wantedFarms: 3,
        maxFactories: 2,
        maxBarracks: 2,
        maxMines: 4,
        maxBases: 2,
        spreadRadius: 10
    }),
    factionB: Object.freeze({
        defence: 1.1,
        walls: 0.5,
        economy: 1.2,
        tech: 0.9,
        expansion: 1.35,
        production: 1.3,
        wantedTurrets: 4,
        wantedAa: 2,
        wantedWalls: 2,
        wantedFarms: 3,
        maxFactories: 3,
        maxBarracks: 3,
        maxMines: 5,
        maxBases: 3,
        spreadRadius: 13
    }),
    factionC: Object.freeze({
        defence: 1.0,
        walls: 0.75,
        economy: 1.05,
        tech: 1.45,
        expansion: 0.95,
        production: 0.85,
        wantedTurrets: 3,
        wantedAa: 2,
        wantedWalls: 3,
        wantedFarms: 3,
        maxFactories: 2,
        maxBarracks: 2,
        maxMines: 4,
        maxBases: 2,
        spreadRadius: 11
    })
});

export const DIFFICULTY_BUILD_WEIGHTS = Object.freeze({
    easy: Object.freeze({
        buildDelayMs: 240000,
        expansionDelayMs: 720000,
        defenceScale: 0.65,
        wallScale: 0.5,
        economyScale: 0.6,
        techScale: 0.7,
        expansionScale: 0.5,
        productionScale: 0.5,
        maxMinesCap: 2,
        maxTrucksCap: 3,
        maxFactoriesCap: 1,
        maxBarracksCap: 1,
        maxBasesCap: 1,
        surplusScale: 1.35
    }),
    normal: Object.freeze({
        buildDelayMs: 120000,
        expansionDelayMs: 480000,
        defenceScale: 1.0,
        wallScale: 1.0,
        economyScale: 1.0,
        techScale: 1.0,
        expansionScale: 1.0,
        productionScale: 1.0,
        maxMinesCap: 4,
        maxTrucksCap: 7,
        maxFactoriesCap: 2,
        maxBarracksCap: 2,
        maxBasesCap: 2,
        surplusScale: 1.0
    }),
    hard: Object.freeze({
        buildDelayMs: 60000,
        expansionDelayMs: 300000,
        defenceScale: 1.2,
        wallScale: 1.1,
        economyScale: 1.2,
        techScale: 1.2,
        expansionScale: 1.25,
        productionScale: 1.25,
        maxMinesCap: 5,
        maxTrucksCap: 9,
        maxFactoriesCap: 3,
        maxBarracksCap: 3,
        maxBasesCap: 3,
        surplusScale: 0.85
    }),
    brutal: Object.freeze({
        buildDelayMs: 30000,
        expansionDelayMs: 210000,
        defenceScale: 1.35,
        wallScale: 1.2,
        economyScale: 1.35,
        techScale: 1.35,
        expansionScale: 1.5,
        productionScale: 1.4,
        maxMinesCap: 6,
        maxTrucksCap: 10,
        maxFactoriesCap: 3,
        maxBarracksCap: 3,
        maxBasesCap: 3,
        surplusScale: 0.75
    })
});

export const BUILD_WEIGHTS = Object.freeze({
    factions: FACTION_BUILD_WEIGHTS,
    difficulties: DIFFICULTY_BUILD_WEIGHTS,
    defaultStyle: DEFAULT_STYLE_WEIGHTS
});

function numOr(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/**
 * Resolve concrete building targets and priority weights by combining faction
 * taste, Q25 difficulty scaling, and an optional AI45 style weight object.
 */
export function resolveBuildWeights(faction, difficultyId = "normal", styleWeights = null) {
    const f = FACTION_BUILD_WEIGHTS[faction] || FACTION_BUILD_WEIGHTS.factionA;
    const dKey = typeof difficultyId === "string" ? difficultyId.trim().toLowerCase() : "normal";
    const d = DIFFICULTY_BUILD_WEIGHTS[dKey] || DIFFICULTY_BUILD_WEIGHTS.normal;
    const s = {
        id: styleWeights?.id || DEFAULT_STYLE_WEIGHTS.id,
        army: numOr(styleWeights?.army, DEFAULT_STYLE_WEIGHTS.army),
        defence: numOr(styleWeights?.defence, DEFAULT_STYLE_WEIGHTS.defence),
        walls: numOr(styleWeights?.walls, DEFAULT_STYLE_WEIGHTS.walls),
        economy: numOr(styleWeights?.economy, DEFAULT_STYLE_WEIGHTS.economy),
        tech: numOr(styleWeights?.tech, DEFAULT_STYLE_WEIGHTS.tech),
        expansion: numOr(styleWeights?.expansion, DEFAULT_STYLE_WEIGHTS.expansion),
        production: numOr(styleWeights?.production, DEFAULT_STYLE_WEIGHTS.production)
    };

    const defenceWeight = Number((f.defence * d.defenceScale * s.defence).toFixed(4));
    const wallWeight = Number((f.walls * d.wallScale * s.walls).toFixed(4));
    const economyWeight = Number((f.economy * d.economyScale * s.economy).toFixed(4));
    const techWeight = Number((f.tech * d.techScale * s.tech).toFixed(4));
    const expansionWeight = Number((f.expansion * s.expansion).toFixed(4));
    const productionWeight = Number((f.production * d.productionScale * s.production).toFixed(4));
    const armyWeight = Number(s.army.toFixed(4));

    const minTurrets = dKey === "easy" ? 2 : 3;
    const wantedTurrets = s.defence <= 0
        ? 0
        : Math.max(minTurrets, Math.round(f.wantedTurrets * d.defenceScale * s.defence));
    const wantedAa = s.defence <= 0
        ? 0
        : Math.max(1, Math.round(f.wantedAa * Math.min(1.5, d.defenceScale) * s.defence));
    const wantedWalls = s.walls <= 0
        ? 0
        : Math.max(1, Math.round(f.wantedWalls * d.wallScale * s.walls));

    const maxFarms = Math.max(1, Math.min(4, Math.round(f.wantedFarms * Math.max(0.7, d.economyScale) * Math.max(0.5, s.economy))));
    const maxFactories = Math.max(1, Math.min(d.maxFactoriesCap, Math.round(f.maxFactories * d.productionScale * Math.max(0.5, s.production))));
    const maxBarracks = Math.max(1, Math.min(d.maxBarracksCap, Math.round(f.maxBarracks * d.productionScale * Math.max(0.5, s.production))));
    const maxMines = Math.max(dKey === "easy" ? 1 : 4, Math.min(d.maxMinesCap, Math.round(f.maxMines * d.economyScale * Math.max(0.5, s.economy))));
    const maxTrucks = Math.max(dKey === "easy" ? 2 : 4, Math.min(d.maxTrucksCap, Math.round(maxMines * 1.6)));
    const maxBases = Math.max(dKey === "easy" ? 1 : 2, Math.min(d.maxBasesCap, Math.round(f.maxBases * d.expansionScale * Math.max(0.5, s.expansion))));

    return Object.freeze({
        styleId: s.id,
        wantedTurrets,
        wantedAa,
        wantedWalls,
        maxFarms,
        maxFactories,
        maxBarracks,
        maxMines,
        maxTrucks,
        maxBases,
        spreadRadius: f.spreadRadius,
        buildDelayMs: d.buildDelayMs,
        expansionDelayMs: d.expansionDelayMs,
        surplusScale: d.surplusScale,
        armyWeight,
        defenceWeight,
        wallWeight,
        economyWeight,
        techWeight,
        expansionWeight,
        productionWeight
    });
}
