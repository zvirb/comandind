/**
 * Townspeople with a day of their own (TW02).
 *
 * Pure deterministic module: no PIXI, DOM, or JSON imports (Node v20 worker safe).
 * Townspeople are ambient residents — NOT selectable, NOT commandable, block no
 * unit, and are ignored by automatic fire. Positions follow deterministically
 * from the match seed and step; off-screen towns track counts only.
 */

import { recordTownAttack } from "./neutralTowns.js";
import { TERRAIN } from "../map/TileMap.js";

export const TOWNSPERSON_SCHEDULES = Object.freeze({
    morning: Object.freeze({ hours: [6, 7, 8], outsideFraction: 0.45, activities: ["bakery", "milk-cart", "commute"] }),
    day: Object.freeze({ hours: [9, 10, 11, 12, 13, 14, 15, 16], outsideFraction: 0.72, activities: ["work", "shop", "school", "market"] }),
    evening: Object.freeze({ hours: [17, 18, 19, 20], outsideFraction: 0.42, activities: ["inn", "square", "walk"] }),
    night: Object.freeze({ hours: [21, 22, 23, 0, 1, 2, 3, 4, 5], outsideFraction: 0.08, activities: ["home"] })
});

export const CHORES_BY_WEATHER = Object.freeze({
    sunny: Object.freeze(["mow-lawn", "hang-washing", "wash-car", "paint-fence", "water-plants"]),
    rain: Object.freeze(["umbrella", "stay-indoors"]),
    snow: Object.freeze(["clear-path", "build-snowman"])
});

export const DENSITY_BY_QUALITY = Object.freeze({
    low: 0.35,
    medium: 0.65,
    high: 1.0
});

const ROLE_POOL = Object.freeze(["home", "work", "shop", "school", "square", "faith"]);

function makeRng(seed) {
    let s = (Math.trunc(Number(seed)) >>> 0) || 1;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

export function scheduleForHour(hourOfDay = 12) {
    const h = ((Math.floor(Number(hourOfDay) || 0) % 24) + 24) % 24;
    if (h >= 6 && h < 9) return { phase: "morning", ...TOWNSPERSON_SCHEDULES.morning };
    if (h >= 9 && h < 17) return { phase: "day", ...TOWNSPERSON_SCHEDULES.day };
    if (h >= 17 && h < 21) return { phase: "evening", ...TOWNSPERSON_SCHEDULES.evening };
    return { phase: "night", ...TOWNSPERSON_SCHEDULES.night };
}

/**
 * Initialize deterministic ambient residents for one town, anchored to real
 * buildings in `town.layout` when available.
 */
export function initTownResidents(town, { seed = 1 } = {}) {
    const homes = Array.isArray(town?.layout?.buildings)
        ? town.layout.buildings.filter((b) => b.category === "homes").length
        : 6;
    const maxResidents = Math.max(12, homes * 4);
    const rng = makeRng((Math.trunc(Number(seed)) >>> 0) ^ (town?.x || 1) * 2654435761 ^ (town?.y || 1) * 97463477);
    const buildings = Array.isArray(town?.layout?.buildings) && town.layout.buildings.length > 0
        ? town.layout.buildings
        : [{ x: town?.x ?? 64, y: town?.y ?? 64, role: "home" }];

    const residents = [];
    for (let i = 0; i < maxResidents; i++) {
        const homeB = buildings[Math.floor(rng() * buildings.length)];
        const destB = buildings[Math.floor(rng() * buildings.length)];
        residents.push({
            id: `${town?.id || "town"}-p-${i + 1}`,
            role: ROLE_POOL[i % ROLE_POOL.length],
            homeX: (homeB.x ?? 64) + 0.5,
            homeY: (homeB.y ?? 64) + 0.5,
            destX: (destB.x ?? 64) + 0.5,
            destY: (destB.y ?? 64) + 0.5,
            x: (homeB.x ?? 64) + 0.5,
            y: (homeB.y ?? 64) + 0.5,
            phaseOffset: Math.round(rng() * 1000) / 1000,
            activity: "home",
            chore: null,
            outside: false
        });
    }

    const state = {
        residentCount: maxResidents,
        maxResidents,
        carriedAway: 0,
        outsideCount: 0,
        simClockSec: 0,
        weather: "sunny",
        phase: "day",
        people: residents
    };
    if (town) town.residents = state;
    return state;
}

function townInView(town, viewBounds) {
    if (!viewBounds) return true;
    const pad = (town?.radius || 6) + 8;
    const tx = town?.x ?? 0;
    const ty = town?.y ?? 0;
    return tx + pad >= viewBounds.minX
        && tx - pad <= viewBounds.maxX
        && ty + pad >= viewBounds.minY
        && ty - pad <= viewBounds.maxY;
}

/**
 * Step every town's daily routine. Towns outside `viewBounds` update counts
 * only for 60 FPS performance with 7 towns + 1 city.
 */
export function stepTownspeople(match, dtSec, {
    hourOfDay = 12,
    weather = "sunny",
    viewBounds = null,
    vehiclePositions = [],
    tileMap = null
} = {}) {
    if (!match || !Array.isArray(match.neutralTowns)) return;
    const dt = Math.max(0, Number(dtSec) || 0);
    const w = CHORES_BY_WEATHER[weather] ? weather : "sunny";
    const sched = scheduleForHour(hourOfDay);
    const chores = CHORES_BY_WEATHER[w];

    const isBlockedTile = (wx, wy) => {
        if (!tileMap) return false;
        const tx = Math.floor(wx);
        const ty = Math.floor(wy);
        if (!tileMap.inBounds(tx, ty)) return true;
        const t = tileMap.getTerrain(tx, ty);
        return t === TERRAIN.WATER || t === TERRAIN.CLIFF;
    };

    for (const town of match.neutralTowns) {
        if (!town) continue;
        if (!town.residents) initTownResidents(town, { seed: 1 });
        const rs = town.residents;
        rs.simClockSec = Math.round((rs.simClockSec + dt) * 100) / 100;
        rs.weather = w;
        rs.phase = sched.phase;

        // Safe, fed and lit towns slowly recover residents (never above max)
        if (rs.residentCount < rs.maxResidents && (town.food ?? 0) > 20 && town.lit !== false && dt > 0) {
            rs._recoverAccum = (rs._recoverAccum || 0) + dt * 0.04;
            if (rs._recoverAccum >= 1) {
                const add = Math.floor(rs._recoverAccum);
                rs.residentCount = Math.min(rs.maxResidents, rs.residentCount + add);
                rs._recoverAccum -= add;
            }
        }

        // Weather suppresses outdoor crowds in rain/snow
        const weatherScale = w === "rain" ? 0.35 : w === "snow" ? 0.5 : 1.0;
        const targetOutside = Math.round(rs.residentCount * sched.outsideFraction * weatherScale);
        rs.outsideCount = targetOutside;

        // Off-screen towns keep counts only
        if (!townInView(town, viewBounds)) continue;

        const sqX = (town.squarePos?.x ?? town.x ?? 64) + 0.5;
        const sqY = (town.squarePos?.y ?? town.y ?? 64) + 0.5;

        for (let i = 0; i < rs.people.length; i++) {
            const p = rs.people[i];
            const alive = i < rs.residentCount;
            const out = alive && i < targetOutside;
            p.outside = out;
            if (!out) {
                p.x = p.homeX;
                p.y = p.homeY;
                p.activity = w === "rain" ? "stay-indoors" : "home";
                p.chore = null;
                continue;
            }
            p.activity = sched.activities[i % sched.activities.length];
            p.chore = (sched.phase === "day" || sched.phase === "morning")
                ? chores[i % chores.length]
                : null;

            const t = (Math.sin((rs.simClockSec * 0.15) + p.phaseOffset * Math.PI * 2) + 1) * 0.5;
            let nx = p.homeX + (p.destX - p.homeX) * t;
            let ny = p.homeY + (p.destY - p.homeY) * t;

            if (tileMap && isBlockedTile(nx, ny)) {
                // Route via town square instead of walking over water or cliff
                const mx = t < 0.5
                    ? p.homeX + (sqX - p.homeX) * (t * 2)
                    : sqX + (p.destX - sqX) * ((t - 0.5) * 2);
                const my = t < 0.5
                    ? p.homeY + (sqY - p.homeY) * (t * 2)
                    : sqY + (p.destY - sqY) * ((t - 0.5) * 2);
                if (!isBlockedTile(mx, my)) {
                    nx = mx;
                    ny = my;
                } else if (!isBlockedTile(p.homeX, p.homeY)) {
                    nx = p.homeX;
                    ny = p.homeY;
                } else if (!isBlockedTile(sqX, sqY)) {
                    nx = sqX;
                    ny = sqY;
                }
            }

            // Step aside politely for any nearby vehicle
            for (const v of vehiclePositions) {
                const dx = nx - v.x;
                const dy = ny - v.y;
                const dist = Math.hypot(dx, dy);
                if (dist > 0.001 && dist < 1.8) {
                    const push = 1.8 - dist;
                    const px = nx + (dx / dist) * push;
                    const py = ny + (dy / dist) * push;
                    if (!tileMap || !isBlockedTile(px, py)) {
                        nx = px;
                        ny = py;
                    }
                }
            }
            p.x = Math.round(nx * 100) / 100;
            p.y = Math.round(ny * 100) / 100;
        }
    }
}

/**
 * Pure visual projection filtered by graphics quality (`low`/`medium`/`high`).
 * Never mutates the match simulation or `residentCount`.
 */
export function visibleTownspeople(town, { graphicsQuality = "high" } = {}) {
    const rs = town?.residents;
    if (!rs || !Array.isArray(rs.people)) return [];
    const density = DENSITY_BY_QUALITY[graphicsQuality] ?? DENSITY_BY_QUALITY.high;
    const activeOutside = rs.people.filter((p) => p.outside);
    const keep = Math.max(activeOutside.length > 0 ? 1 : 0, Math.round(activeOutside.length * density));
    return activeOutside.slice(0, keep);
}

/**
 * Shelling a town street costs residents (carried away, no blood) and lowers
 * attacker trust in every town globally (GM05).
 */
export function recordStreetShelling(match, townId, attackerSide, severity = 1) {
    const town = Array.isArray(match?.neutralTowns)
        ? match.neutralTowns.find((t) => t && t.id === townId)
        : null;
    if (!town) return { lost: 0, remaining: 0 };
    if (!town.residents) initTownResidents(town, { seed: 1 });
    const loss = Math.max(1, Math.round(severity * 2));
    const actualLoss = Math.min(town.residents.residentCount, loss);
    town.residents.residentCount -= actualLoss;
    town.residents.carriedAway += actualLoss;
    recordTownAttack(match, townId, attackerSide, severity * 15);
    return { lost: actualLoss, remaining: town.residents.residentCount, carriedAway: town.residents.carriedAway };
}

export function serializeTownResidents(town) {
    if (!town?.residents) return null;
    return JSON.parse(JSON.stringify(town.residents));
}

export function restoreTownResidents(town, saved) {
    if (!town) return null;
    town.residents = saved ? JSON.parse(JSON.stringify(saved)) : null;
    return town.residents;
}
