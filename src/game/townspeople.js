/**
 * Townspeople with a day of their own (TW02).
 *
 * Pure deterministic module: no PIXI, DOM, or JSON imports (Node v20 worker safe).
 * Townspeople are ambient residents — NOT selectable, NOT commandable, block no
 * unit, and are ignored by automatic fire. Positions follow deterministically
 * from the match seed and step; off-screen towns track counts only.
 */

import { recordTownAttack } from "./neutralTowns.js";
import {
    findNearestDoor,
    getTownDoorWay,
    getTownWayGraph,
    isPassableGroundTile,
    sampleWayAt
} from "./townWays.js";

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

function syncResidentWays(town, rs, tileMap, allTowns) {
    const graph = getTownWayGraph(tileMap, town, allTowns);
    if (!graph) return null;
    if (rs._wayStamp === graph.stamp) return graph;

    const people = Array.isArray(rs.people) ? rs.people : [];
    const footDoors = graph.footDoors;

    for (let i = 0; i < people.length; i++) {
        const p = people[i];
        const homeList = p.homeBuildingId != null ? graph.footDoorsByBuildingId.get(p.homeBuildingId) : null;
        const homeDoor = (homeList && homeList.length > 0)
            ? homeList[i % homeList.length]
            : findNearestDoor(tileMap, p.homeX, p.homeY, town, allTowns, { kind: "foot" });

        if (!homeDoor) {
            p._wayKey = null;
            p.outside = false;
            continue;
        }

        p.homeX = homeDoor.x;
        p.homeY = homeDoor.y;
        if (!isPassableGroundTile(tileMap, Math.floor(p.x), Math.floor(p.y), { kind: "foot" })) {
            p.x = homeDoor.x;
            p.y = homeDoor.y;
        }

        let destDoor = null;
        let explicitMissingCrossTown = false;
        const destList = p.destBuildingId != null ? graph.footDoorsByBuildingId.get(p.destBuildingId) : null;
        if (destList && destList.length > 0) {
            destDoor = destList[i % destList.length];
        } else if (p.destBuildingId != null && Array.isArray(allTowns)) {
            for (let ti = 0; ti < allTowns.length; ti++) {
                const other = allTowns[ti];
                if (!other || other === town || !Array.isArray(other.layout?.buildings)) continue;
                const ob = other.layout.buildings.find((b) => b && b.id === p.destBuildingId);
                if (ob) {
                    const og = getTownWayGraph(tileMap, other, allTowns);
                    const od = og?.footDoorsByBuildingId.get(ob.id);
                    destDoor = (od && od.length > 0) ? od[i % od.length] : null;
                    explicitMissingCrossTown = !destDoor;
                    break;
                }
            }
        }
        if (!destDoor && !explicitMissingCrossTown && p.destBuildingId == null && footDoors.length > 0) {
            destDoor = findNearestDoor(tileMap, p.destX, p.destY, town, allTowns, { kind: "foot" });
        }

        if (destDoor && destDoor.tx === homeDoor.tx && destDoor.ty === homeDoor.ty && p.destBuildingId === p.homeBuildingId && footDoors.length > 1) {
            for (let k = 1; k < footDoors.length; k++) {
                const cand = footDoors[(i + k) % footDoors.length];
                if (cand.tx !== homeDoor.tx || cand.ty !== homeDoor.ty) {
                    const tryWay = getTownDoorWay(tileMap, town, homeDoor, cand, allTowns);
                    if (tryWay && tryWay.length >= 2) {
                        destDoor = cand;
                        break;
                    }
                }
            }
        }

        const way = destDoor ? getTownDoorWay(tileMap, town, homeDoor, destDoor, allTowns) : null;
        if (way && way.length >= 2) {
            p.destX = destDoor.x;
            p.destY = destDoor.y;
            p._wayKey = `${homeDoor.tx},${homeDoor.ty}>${destDoor.tx},${destDoor.ty}`;
        } else {
            p.destX = homeDoor.x;
            p.destY = homeDoor.y;
            p._wayKey = null;
            p.outside = false;
            p.x = homeDoor.x;
            p.y = homeDoor.y;
        }
    }

    rs._wayStamp = graph.stamp;
    return graph;
}

/**
 * Initialize deterministic ambient residents for one town, anchored to real
 * buildings in `town.layout` (and exterior doors when `tileMap` is provided).
 */
export function initTownResidents(town, { seed = 1, tileMap = null, allTowns = null } = {}) {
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
            homeBuildingId: homeB.id ?? null,
            destBuildingId: destB.id ?? null,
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
    if (tileMap) {
        syncResidentWays(town, state, tileMap, allTowns);
    }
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

    for (const town of match.neutralTowns) {
        if (!town) continue;
        if (!town.residents) initTownResidents(town, { seed: 1, tileMap, allTowns: match.neutralTowns });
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

        const graph = tileMap ? syncResidentWays(town, rs, tileMap, match.neutralTowns) : null;
        let actualOutside = 0;

        for (let i = 0; i < rs.people.length; i++) {
            const p = rs.people[i];
            const alive = i < rs.residentCount;
            let out = alive && i < targetOutside;
            let way = null;

            if (tileMap && graph) {
                if (p._wayKey) {
                    way = graph.doorWays.get(p._wayKey) || null;
                    if (!way) {
                        const [fromPart, toPart] = p._wayKey.split(">");
                        if (fromPart && toPart) {
                            const [fx, fy] = fromPart.split(",").map(Number);
                            const [tx, ty] = toPart.split(",").map(Number);
                            way = getTownDoorWay(
                                tileMap,
                                town,
                                { tx: fx, ty: fy, x: fx + 0.5, y: fy + 0.5 },
                                { tx, ty, x: tx + 0.5, y: ty + 0.5 },
                                match.neutralTowns
                            );
                        }
                    }
                }
                if (!way || way.length < 2) {
                    out = false;
                }
            }

            p.outside = out;
            if (!out) {
                p.x = Math.round(p.homeX * 100) / 100;
                p.y = Math.round(p.homeY * 100) / 100;
                if (tileMap && !isPassableGroundTile(tileMap, Math.floor(p.x), Math.floor(p.y), { kind: "foot" })) {
                    const door = findNearestDoor(tileMap, p.x, p.y, town, match.neutralTowns, { kind: "foot" });
                    if (door) {
                        p.homeX = door.x;
                        p.homeY = door.y;
                        p.x = door.x;
                        p.y = door.y;
                    }
                }
                p.activity = w === "rain" ? "stay-indoors" : "home";
                p.chore = null;
                continue;
            }
            actualOutside++;
            p.activity = sched.activities[i % sched.activities.length];
            p.chore = (sched.phase === "day" || sched.phase === "morning")
                ? chores[i % chores.length]
                : null;

            const t = (Math.sin((rs.simClockSec * 0.15) + p.phaseOffset * Math.PI * 2) + 1) * 0.5;
            let nx;
            let ny;
            if (way && way.length >= 2) {
                const pos = sampleWayAt(way, t);
                nx = pos.x;
                ny = pos.y;
            } else {
                nx = p.homeX + (p.destX - p.homeX) * t;
                ny = p.homeY + (p.destY - p.homeY) * t;
            }

            // Step aside politely for any nearby vehicle
            for (const v of vehiclePositions) {
                const dx = nx - v.x;
                const dy = ny - v.y;
                const dist = Math.hypot(dx, dy);
                if (dist > 0.001 && dist < 1.8) {
                    const push = 1.8 - dist;
                    const px = Math.round((nx + (dx / dist) * push) * 100) / 100;
                    const py = Math.round((ny + (dy / dist) * push) * 100) / 100;
                    if (!tileMap) {
                        nx = px;
                        ny = py;
                    } else {
                        const ax = Math.floor(nx);
                        const ay = Math.floor(ny);
                        const bx = Math.floor(px);
                        const by = Math.floor(py);
                        const sameTile = ax === bx && ay === by;
                        const okTile = isPassableGroundTile(tileMap, bx, by, { kind: "foot" });
                        const cardStep = sameTile || Math.abs(ax - bx) + Math.abs(ay - by) === 1;
                        if (okTile && cardStep && (sameTile || !tileMap.isCliffEdge?.(ax, ay, bx, by))) {
                            nx = px;
                            ny = py;
                        }
                    }
                }
            }
            const rx = Math.round(nx * 100) / 100;
            const ry = Math.round(ny * 100) / 100;
            if (tileMap && !isPassableGroundTile(tileMap, Math.floor(rx), Math.floor(ry), { kind: "foot" })) {
                p.x = Math.round(p.homeX * 100) / 100;
                p.y = Math.round(p.homeY * 100) / 100;
            } else {
                p.x = rx;
                p.y = ry;
            }
        }
        if (tileMap) rs.outsideCount = actualOutside;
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
