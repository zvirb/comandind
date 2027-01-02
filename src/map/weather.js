/**
 * The weather of a match and its forecast (M15).
 *
 * The match is cut into slots of equal length. Each slot holds at most one
 * spell of weather, with clear sky before and after it. Which spell, when it
 * starts and how long it lasts follow from the map's seed, the slot and the
 * biome alone, so nothing needs saving and a forecast can never be wrong.
 *
 * What a spell does is a handful of numbers (`effects`) that movement, sight,
 * fuel and growth ask for; no system has weather rules of its own.
 *
 * Pure simulation module: no DOM, PIXI, wall-clock timers or Math.random.
 */

import { DEFAULT_SIM_TICK_HZ } from "../core/GameLoop.js";

export const WEATHER_KINDS = Object.freeze(["clear", "overcast", "rain", "snow", "sandstorm"]);

export const WEATHER_LABELS = Object.freeze({
    clear: "Clear",
    overcast: "Overcast",
    rain: "Rain",
    snow: "Snow",
    sandstorm: "Sandstorm"
});

/** What the people of a town call it (townLeisure.js, townTraffic.js). */
export const TOWN_WEATHER = Object.freeze({ clear: "sunny", overcast: "cloudy", rain: "rain", snow: "snow", sandstorm: "storm" });

/** What no weather does: nothing. Every kind's numbers are laid over these. */
export const NO_EFFECTS = Object.freeze({
    speed: Object.freeze({}),
    burn: Object.freeze({}),
    sight: 1,
    rain: 0,
    snow: 0,
    overcast: false,
    grounded: false,
    crystalGrowth: 1,
    windMin: null
});

export const DEFAULT_WEATHER_RULES = Object.freeze({
    slotMinutes: 8,
    calmStartMinutes: 3,
    spellStartShare: Object.freeze([0.25, 0.5]),
    spellMinutes: Object.freeze([2, 4]),
    forecastMinutes: 3,
    chances: Object.freeze({
        temperate: Object.freeze({ clear: 3, overcast: 2, rain: 3 }),
        desert: Object.freeze({ clear: 4, overcast: 1, sandstorm: 3 }),
        winter: Object.freeze({ clear: 2, overcast: 2, snow: 4 }),
        wetland: Object.freeze({ clear: 2, overcast: 2, rain: 4 })
    }),
    effects: Object.freeze({
        overcast: Object.freeze({ overcast: true }),
        rain: Object.freeze({ overcast: true, rain: 1, crystalGrowth: 1.5 }),
        snow: Object.freeze({
            overcast: true,
            snow: 1,
            speed: Object.freeze({ wheeled: 0.8, tracked: 0.92 }),
            burn: Object.freeze({ wheeled: 1.25, tracked: 1.1 })
        }),
        sandstorm: Object.freeze({ overcast: true, sight: 0.5, grounded: true, windMin: "strong" })
    })
});

function hashOf(seed, slot, salt) {
    let h = Math.imul((seed | 0) ^ 0x51ed270b, 0x85ebca6b);
    h = Math.imul(h ^ (slot | 0), 0xc2b2ae35);
    h ^= h >>> 13;
    h = Math.imul(h ^ Math.imul(salt | 0, 0x27d4eb2d), 0x165667b1);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d);
    h ^= h >>> 12;
    return h >>> 0;
}

const shareOf = (seed, slot, salt) => hashOf(seed, slot, salt) / 4294967296;

function pickKind(chances, share) {
    const kinds = WEATHER_KINDS.filter((kind) => chances[kind] > 0);
    let left = share * kinds.reduce((sum, kind) => sum + chances[kind], 0);
    for (const kind of kinds) {
        left -= chances[kind];
        if (left < 0) return kind;
    }
    return "clear";
}

/** The spell of one slot as { kind, from, to } in steps, or null when the sky stays clear. */
export function spellOfSlot(seed, slot, biome = "temperate", rules = DEFAULT_WEATHER_RULES, stepsPerSecond = DEFAULT_SIM_TICK_HZ) {
    const kind = pickKind(rules.chances[biome] ?? rules.chances.temperate, shareOf(seed, slot, 1));
    if (kind === "clear") return null;
    const perMinute = 60 * stepsPerSecond;
    const slotSteps = Math.round(rules.slotMinutes * perMinute);
    const between = ([low, high], salt) => low + (high - low) * shareOf(seed, slot, salt);
    const start = slot * slotSteps + Math.round(between(rules.spellStartShare, 2) * slotSteps);
    const from = Math.max(start, Math.round(rules.calmStartMinutes * perMinute));
    const to = Math.min(from + Math.round(between(rules.spellMinutes, 3) * perMinute), (slot + 1) * slotSteps);
    return to > from ? { kind, from, to } : null;
}

/** The numbers of one kind of weather. */
export function weatherEffects(kind, rules = DEFAULT_WEATHER_RULES) {
    return { ...NO_EFFECTS, ...(rules.effects[kind] ?? {}) };
}

/** Seconds as "2:05". */
export function formatWeatherTime(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * The weather at a step: its kind, its numbers, and what comes next.
 * `next` is { kind, label, secondsLeft } while a change is at most
 * `forecastMinutes` away, otherwise null. `override` names a kind that
 * replaces the seed's weather for good.
 */
export function getWeather(seed = 0, step = 0, {
    biome = "temperate",
    rules = null,
    stepsPerSecond = DEFAULT_SIM_TICK_HZ,
    override = null
} = {}) {
    const cfg = rules ?? DEFAULT_WEATHER_RULES;
    const at = Math.max(0, Math.trunc(Number(step) || 0));
    const mapSeed = Math.trunc(Number(seed) || 0);
    let kind = "clear";
    let next = null;
    if (WEATHER_KINDS.includes(override)) {
        kind = override;
    } else {
        const slot = Math.floor(at / Math.round(cfg.slotMinutes * 60 * stepsPerSecond));
        const spells = [slot, slot + 1].map((n) => spellOfSlot(mapSeed, n, biome, cfg, stepsPerSecond)).filter(Boolean);
        const spell = spells.find(({ to }) => at < to);
        if (spell) {
            const isOn = at >= spell.from;
            if (isOn) kind = spell.kind;
            // Two spells can touch: then the next one follows without a clear sky between them
            const follows = isOn ? spells.find(({ from }) => from === spell.to)?.kind ?? "clear" : spell.kind;
            const secondsLeft = ((isOn ? spell.to : spell.from) - at) / stepsPerSecond;
            if (follows !== kind && (isOn || secondsLeft <= cfg.forecastMinutes * 60)) {
                next = { kind: follows, label: WEATHER_LABELS[follows], secondsLeft: Math.ceil(secondsLeft) };
            }
        }
    }
    const label = WEATHER_LABELS[kind];
    return {
        kind,
        label,
        next,
        effects: weatherEffects(kind, cfg),
        hudText: next ? `${label}, ${next.label.toLowerCase()} in ${formatWeatherTime(next.secondsLeft)}` : label
    };
}
