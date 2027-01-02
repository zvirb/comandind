/**
 * Townspeople war & hazard reactions (TW03).
 *
 * Pure deterministic module: no PIXI, DOM, or JSON imports (Node v20 worker safe).
 * No Math.random() or Date.now() — state advances only from inputs, town seed,
 * and simulation time so replays and lockstep peers stay identical.
 */

import {
    advanceAlongWay,
    findBuildingDoors,
    findGroundWay,
    findNearestDoor,
    isPassableGroundTile
} from "./townWays.js";

export const ALL_CLEAR_SEC = 20;
export const FULL_RETURN_SEC = 28;
export const CHEER_DURATION_SEC = 30;
export const CHEER_TRUST_BOOST = 12;
export const CHEER_PRIDE_BOOST = 250;
export const CHEER_FEAR_RELIEF = 150;
export const CHEER_DURATION_MS = 180000;
export const TRUST_DISTRUST_THRESHOLD = 40;
export const COVER_CORNER_OFFSET = 0.45;
export const COVER_SEARCH_RADIUS = 10;
export const HAZARD_FLEE_MARGIN = 4;
export const DEFENDER_RADIUS_EXTRA = 12;

function round2(v) {
    return Math.round(v * 100) / 100;
}

function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

function addUniqueSorted(arr, value) {
    if (!value) return arr;
    if (!arr.includes(value)) {
        arr.push(value);
        arr.sort();
    }
    return arr;
}

function getBuildingBox(b) {
    const x = Number(b?.x) || 0;
    const y = Number(b?.y) || 0;
    const w = Math.max(1, Number(b?.w) || 2);
    const h = Math.max(1, Number(b?.h) || 2);
    return { minX: x, maxX: x + w, minY: y, maxY: y + h, w, h, x, y };
}

/**
 * Liang-Barsky segment-vs-AABB intersection check.
 */
function segmentIntersectsBox(ax, ay, bx, by, box, margin = 0.05) {
    const minX = box.minX - margin;
    const maxX = box.maxX + margin;
    const minY = box.minY - margin;
    const maxY = box.maxY + margin;
    const dx = bx - ax;
    const dy = by - ay;
    let t0 = 0;
    let t1 = 1;

    const clip = (p, q) => {
        if (p === 0) return q >= 0;
        const r = q / p;
        if (p < 0) {
            if (r > t1) return false;
            if (r > t0) t0 = r;
        } else {
            if (r < t0) return false;
            if (r < t1) t1 = r;
        }
        return true;
    };

    return clip(-dx, ax - minX)
        && clip(dx, maxX - ax)
        && clip(-dy, ay - minY)
        && clip(dy, maxY - ay)
        && t1 >= t0;
}

/**
 * Returns true iff the line of sight from `shooter` to `spot` is blocked by at
 * least one building footprint in `buildings`.
 */
export function isCoveredFromShooter(spot, shooter, buildings = []) {
    if (!spot || !shooter || !Array.isArray(buildings) || buildings.length === 0) return false;
    const sx = Number(shooter.x) || 0;
    const sy = Number(shooter.y) || 0;
    const tx = Number(spot.x) || 0;
    const ty = Number(spot.y) || 0;

    for (const b of buildings) {
        if (!b) continue;
        const box = getBuildingBox(b);
        // Spot sitting strictly inside a building is also sheltered
        if (tx >= box.minX && tx <= box.maxX && ty >= box.minY && ty <= box.maxY) {
            return true;
        }
        if (segmentIntersectsBox(sx, sy, tx, ty, box, 0.05)) {
            return true;
        }
    }
    return false;
}

function getDoorSpot(b, tileMap = null) {
    if (tileMap) {
        const doors = findBuildingDoors(tileMap, b, { kind: "foot" });
        if (doors.length > 0) {
            return { x: round2(doors[0].x), y: round2(doors[0].y) };
        }
    }
    const box = getBuildingBox(b);
    return {
        x: round2(box.x + box.w * 0.5),
        y: round2(box.maxY + 0.15)
    };
}

/**
 * Finds the nearest exterior corner (offset `COVER_CORNER_OFFSET` outside a
 * building within `COVER_SEARCH_RADIUS`) that blocks LOS from `shooter`.
 * Falls back to the nearest doorway if no covered corner is in range.
 */
export function findCoveringCorner(person, shooter, buildings = [], tileMap = null) {
    const px = Number(person?.x) || 0;
    const py = Number(person?.y) || 0;
    const list = Array.isArray(buildings) ? buildings.filter(Boolean) : [];
    if (list.length === 0) {
        return { x: round2(px), y: round2(py), kind: "open", covered: false };
    }

    let bestCorner = null;
    let bestCornerDist = Infinity;
    let bestDoor = null;
    let bestDoorDist = Infinity;

    for (const b of list) {
        const box = getBuildingBox(b);
        const door = getDoorSpot(b, tileMap);
        if (!tileMap || isPassableGroundTile(tileMap, Math.floor(door.x), Math.floor(door.y), { kind: "foot" })) {
            const dd = Math.hypot(door.x - px, door.y - py);
            if (dd < bestDoorDist) {
                bestDoorDist = dd;
                bestDoor = door;
            }
        }

        const corners = [
            { x: round2(box.minX - COVER_CORNER_OFFSET), y: round2(box.minY - COVER_CORNER_OFFSET) },
            { x: round2(box.maxX + COVER_CORNER_OFFSET), y: round2(box.minY - COVER_CORNER_OFFSET) },
            { x: round2(box.minX - COVER_CORNER_OFFSET), y: round2(box.maxY + COVER_CORNER_OFFSET) },
            { x: round2(box.maxX + COVER_CORNER_OFFSET), y: round2(box.maxY + COVER_CORNER_OFFSET) }
        ];

        for (const c of corners) {
            if (tileMap && !isPassableGroundTile(tileMap, Math.floor(c.x), Math.floor(c.y), { kind: "foot" })) continue;
            const dist = Math.hypot(c.x - px, c.y - py);
            if (dist > COVER_SEARCH_RADIUS || dist >= bestCornerDist) continue;
            if (isCoveredFromShooter(c, shooter, list)) {
                bestCornerDist = dist;
                bestCorner = c;
            }
        }
    }

    if (bestCorner) {
        return { x: bestCorner.x, y: bestCorner.y, kind: "corner", covered: true };
    }
    const fallback = bestDoor || { x: round2(px), y: round2(py) };
    return {
        x: fallback.x,
        y: fallback.y,
        kind: "door",
        covered: isCoveredFromShooter(fallback, shooter, list)
    };
}

function defaultBuildingsForTown(town) {
    if (Array.isArray(town?.layout?.buildings) && town.layout.buildings.length > 0) {
        return town.layout.buildings;
    }
    const cx = Number(town?.x) || 0;
    const cy = Number(town?.y) || 0;
    return [
        { x: cx - 3, y: cy - 3, w: 2, h: 2, category: "homes" },
        { x: cx + 1, y: cy - 3, w: 2, h: 2, category: "homes" },
        { x: cx - 3, y: cy + 1, w: 2, h: 2, category: "civic" },
        { x: cx + 1, y: cy + 1, w: 2, h: 2, category: "shops" }
    ];
}

function ensureChildParents(people) {
    if (!Array.isArray(people) || people.length === 0) return;
    let lastAdultId = null;
    for (let i = 0; i < people.length; i++) {
        const p = people[i];
        const isChild = Boolean(p.isChild || p.role === "school");
        if (!isChild) {
            lastAdultId = p.id;
        } else if (!p.parentId && lastAdultId) {
            p.parentId = lastAdultId;
        }
    }
    // Fallback if first person is a child
    const firstAdult = people.find((p) => !p.isChild && p.role !== "school");
    if (firstAdult) {
        for (const p of people) {
            if ((p.isChild || p.role === "school") && !p.parentId) {
                p.parentId = firstAdult.id;
            }
        }
    }
}

export function initTownReaction(town) {
    const state = {
        mode: "normal",
        shuttersClosed: false,
        windowsDark: false,
        quietSec: FULL_RETURN_SEC,
        cheerRemainingSec: 0,
        flagSide: null,
        bellsRinging: false,
        breadBrought: false,
        activeRaidId: null,
        lastShooter: null,
        raidAttackers: [],
        attackedBySides: [],
        cheeredRaidIds: [],
        passingSide: null,
        simClockSec: 0,
        people: {}
    };
    if (town) town.reactionState = state;
    return state;
}

function moveToward(p, tx, ty, speedTilesPerSec, dt, tileMap = null) {
    if (dt <= 0) return;
    if (!tileMap) {
        const dx = tx - p.x;
        const dy = ty - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 0.05) {
            p.x = round2(tx);
            p.y = round2(ty);
            return;
        }
        const step = Math.min(dist, speedTilesPerSec * dt);
        p.x = round2(p.x + (dx / dist) * step);
        p.y = round2(p.y + (dy / dist) * step);
        return;
    }
    const way = findGroundWay(tileMap, p, { x: tx, y: ty }, { kind: "foot" });
    if (!way || way.length === 0) return;
    const res = advanceAlongWay(way, p.x, p.y, speedTilesPerSec * dt);
    const rx = round2(res.x);
    const ry = round2(res.y);
    if (isPassableGroundTile(tileMap, Math.floor(rx), Math.floor(ry), { kind: "foot" })) {
        p.x = rx;
        p.y = ry;
    }
}

function getTownTrust(town, side) {
    if (!side || !town?.trust) return 50;
    const val = town.trust[side];
    return typeof val === "number" ? val : 50;
}

function adjustTownTrust(town, side, delta) {
    if (!town || !side) return;
    if (!town.trust) town.trust = {};
    const cur = typeof town.trust[side] === "number" ? town.trust[side] : 50;
    town.trust[side] = clamp(Math.round(cur + delta), 0, 100);
}

function findRescuer(town, rs, defenders) {
    if (!Array.isArray(defenders) || defenders.length === 0) return null;
    const tx = Number(town?.x) || 0;
    const ty = Number(town?.y) || 0;
    const range = (Number(town?.radius) || 8) + DEFENDER_RADIUS_EXTRA;

    const counts = new Map();
    for (const d of defenders) {
        if (!d || !d.side) continue;
        if (rs.raidAttackers.includes(d.side)) continue;
        if (rs.attackedBySides.includes(d.side)) continue;
        const dist = Math.hypot((Number(d.x) || 0) - tx, (Number(d.y) || 0) - ty);
        if (dist <= range) {
            counts.set(d.side, (counts.get(d.side) || 0) + 1);
        }
    }
    if (counts.size === 0) return null;
    // Deterministic tie-break: higher count, then alphabetical side id
    const ranked = [...counts.entries()].sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]));
    return ranked[0][0];
}

function applyCheerEmotionBoost(town, rescuerSide, defenders, simTimeMs) {
    const tx = Number(town?.x) || 0;
    const ty = Number(town?.y) || 0;
    const range = (Number(town?.radius) || 8) + DEFENDER_RADIUS_EXTRA;
    const boosted = [];
    const seen = new Set();

    for (const d of defenders) {
        if (!d || d.side !== rescuerSide || !d.emotion) continue;
        const key = d.id ?? d;
        if (seen.has(key)) continue;
        const dist = Math.hypot((Number(d.x) || 0) - tx, (Number(d.y) || 0) - ty);
        if (dist > range) continue;
        seen.add(key);

        const em = d.emotion;
        em.pride = clamp(Math.round((Number(em.pride) || 0) + CHEER_PRIDE_BOOST), 0, 1000);
        em.fear = clamp(Math.round((Number(em.fear) || 0) - CHEER_FEAR_RELIEF), 0, 1000);
        em.cheeredUntilMs = Math.max(Number(em.cheeredUntilMs) || 0, Math.trunc(Number(simTimeMs) || 0) + CHEER_DURATION_MS);
        boosted.push(d.id ?? key);
    }
    return boosted;
}

/**
 * Step war, hazard, passing-unit, and rescue reactions for every town in `match`.
 */
export function stepTownReactions(match, dtSec, {
    dangerEvents = [],
    passingUnits = [],
    hazards = [],
    defenders = [],
    simTimeMs = 0,
    tileMap = null
} = {}) {
    if (!match || !Array.isArray(match.neutralTowns)) return;
    const dt = Math.max(0, Number(dtSec) || 0);

    for (const town of match.neutralTowns) {
        if (!town) continue;
        if (!town.reactionState) initTownReaction(town);
        const rs = town.reactionState;
        rs.simClockSec = round2(rs.simClockSec + dt);

        const buildings = defaultBuildingsForTown(town);
        const people = Array.isArray(town.residents?.people) ? town.residents.people : [];
        ensureChildParents(people);

        if (tileMap) {
            for (const p of people) {
                if (!p) continue;
                if (!isPassableGroundTile(tileMap, Math.floor(p.x), Math.floor(p.y), { kind: "foot" })) {
                    const door = findNearestDoor(tileMap, p.x, p.y, town, match.neutralTowns, { kind: "foot" });
                    if (door) {
                        p.x = round2(door.x);
                        p.y = round2(door.y);
                    }
                }
            }
        }

        const townDangers = dangerEvents.filter((e) => e && e.townId === town.id);
        const tx = Number(town.x) || 0;
        const ty = Number(town.y) || 0;
        const townRadius = Number(town.radius) || 8;

        const townHazards = hazards.filter((h) => {
            if (!h) return false;
            const r = (Number(h.radius) || 3) + HAZARD_FLEE_MARGIN + townRadius;
            return Math.hypot((Number(h.x) || 0) - tx, (Number(h.y) || 0) - ty) <= r;
        });

        const nearbyPassing = passingUnits.filter((u) => {
            if (!u || u.firing) return false;
            return Math.hypot((Number(u.x) || 0) - tx, (Number(u.y) || 0) - ty) <= townRadius + 10;
        });

        if (townDangers.length > 0) {
            const ev = townDangers[0];
            rs.mode = "danger";
            rs.shuttersClosed = true;
            rs.windowsDark = true;
            rs.quietSec = 0;
            rs.cheerRemainingSec = 0;
            rs.bellsRinging = false;
            rs.breadBrought = false;
            rs.flagSide = null;
            rs.passingSide = null;
            rs.lastShooter = { x: Number(ev.shooterX) || 0, y: Number(ev.shooterY) || 0 };

            const raidId = ev.raidId || `raid-${Math.floor(rs.simClockSec)}`;
            if (rs.activeRaidId !== raidId) {
                rs.activeRaidId = raidId;
                rs.raidAttackers = [];
            }
            for (const de of townDangers) {
                if (de.attackerSide) {
                    addUniqueSorted(rs.raidAttackers, de.attackerSide);
                    addUniqueSorted(rs.attackedBySides, de.attackerSide);
                }
            }

            const parentTargets = new Map();
            for (let i = 0; i < people.length; i++) {
                const p = people[i];
                const isChild = Boolean(p.isChild || p.role === "school");
                if (isChild) continue;
                p.droppedItem = true;
                p.chore = null;

                let rec = rs.people[p.id];
                const useDoor = (i % 3 === 0);
                if (!rec || rec.shooterX !== rs.lastShooter.x || rec.shooterY !== rs.lastShooter.y) {
                    if (useDoor) {
                        let nearestDoor = getDoorSpot(buildings[0], tileMap);
                        let bestDist = Infinity;
                        for (const b of buildings) {
                            const d = getDoorSpot(b, tileMap);
                            if (tileMap && !isPassableGroundTile(tileMap, Math.floor(d.x), Math.floor(d.y), { kind: "foot" })) continue;
                            const dist = Math.hypot(d.x - p.x, d.y - p.y);
                            if (dist < bestDist) {
                                bestDist = dist;
                                nearestDoor = d;
                            }
                        }
                        if (tileMap && !isPassableGroundTile(tileMap, Math.floor(nearestDoor.x), Math.floor(nearestDoor.y), { kind: "foot" })) {
                            const safe = findNearestDoor(tileMap, p.x, p.y, town, match.neutralTowns, { kind: "foot" });
                            if (safe) nearestDoor = { x: round2(safe.x), y: round2(safe.y) };
                        }
                        rec = {
                            targetX: nearestDoor.x,
                            targetY: nearestDoor.y,
                            shelterKind: "door",
                            covered: isCoveredFromShooter(nearestDoor, rs.lastShooter, buildings),
                            shooterX: rs.lastShooter.x,
                            shooterY: rs.lastShooter.y
                        };
                    } else {
                        const spot = findCoveringCorner(p, rs.lastShooter, buildings, tileMap);
                        rec = {
                            targetX: spot.x,
                            targetY: spot.y,
                            shelterKind: spot.kind,
                            covered: spot.covered,
                            shooterX: rs.lastShooter.x,
                            shooterY: rs.lastShooter.y
                        };
                    }
                    rs.people[p.id] = rec;
                }
                parentTargets.set(p.id, rec);

                moveToward(p, rec.targetX, rec.targetY, 3.8, dt, tileMap);
                const arrived = Math.hypot(rec.targetX - p.x, rec.targetY - p.y) <= 0.15;
                if (arrived && rec.shelterKind === "corner" && (i % 4 === 1)) {
                    // Deterministic peek-and-pull-back cycle every ~4 seconds
                    const cycle = Math.floor((rs.simClockSec + i) * 0.5) % 2;
                    p.state = cycle === 0 ? "peeking" : "hiding";
                } else {
                    p.state = rec.shelterKind === "door" ? "door-shelter" : "hiding";
                }
                p.covered = rec.covered;
            }

            // Children always run along with their paired parent
            for (const p of people) {
                const isChild = Boolean(p.isChild || p.role === "school");
                if (!isChild) continue;
                p.droppedItem = true;
                p.chore = null;
                const parentRec = parentTargets.get(p.parentId);
                const target = parentRec
                    ? { x: parentRec.targetX, y: parentRec.targetY, shelterKind: parentRec.shelterKind, covered: parentRec.covered }
                    : findCoveringCorner(p, rs.lastShooter, buildings, tileMap);
                rs.people[p.id] = {
                    targetX: target.x,
                    targetY: target.y,
                    shelterKind: target.shelterKind,
                    covered: target.covered,
                    shooterX: rs.lastShooter.x,
                    shooterY: rs.lastShooter.y
                };
                moveToward(p, target.x, target.y, 4.1, dt, tileMap);
                p.state = target.shelterKind === "door" ? "door-shelter" : "hiding";
                p.covered = target.covered;
            }
            continue;
        }

        if (townHazards.length > 0) {
            rs.mode = "hazard";
            rs.shuttersClosed = true;
            rs.windowsDark = true;
            rs.quietSec = 0;

            for (const p of people) {
                let bestHazard = null;
                let bestDist = Infinity;
                for (const h of townHazards) {
                    const dist = Math.hypot((Number(h.x) || 0) - p.x, (Number(h.y) || 0) - p.y);
                    const limit = (Number(h.radius) || 3) + HAZARD_FLEE_MARGIN;
                    if (dist <= limit && dist < bestDist) {
                        bestDist = dist;
                        bestHazard = h;
                    }
                }
                if (!bestHazard) continue;

                p.droppedItem = true;
                p.chore = null;
                const hx = Number(bestHazard.x) || 0;
                const hy = Number(bestHazard.y) || 0;

                const pickSafeFleeTarget = (fx, fy) => {
                    if (!tileMap) return { x: round2(p.x + fx * 6), y: round2(p.y + fy * 6) };
                    for (const d of [6, 4, 2, 1]) {
                        const cand = { x: round2(p.x + fx * d), y: round2(p.y + fy * d) };
                        if (isPassableGroundTile(tileMap, Math.floor(cand.x), Math.floor(cand.y), { kind: "foot" })
                            && findGroundWay(tileMap, p, cand, { kind: "foot" })) {
                            return cand;
                        }
                    }
                    return { x: p.x, y: p.y };
                };

                if (bestHazard.type === "gas") {
                    // Cross-wind unit vector perpendicular to (windX, windY)
                    const wx = Number(bestHazard.windX) || 1;
                    const wy = Number(bestHazard.windY) || 0;
                    const wLen = Math.hypot(wx, wy) || 1;
                    const perp1x = -wy / wLen;
                    const perp1y = wx / wLen;
                    const rx = p.x - hx;
                    const ry = p.y - hy;
                    // Pick perpendicular direction that increases distance from the gas source
                    const dot = rx * perp1x + ry * perp1y;
                    const sign = dot >= 0 ? 1 : -1;
                    const fx = perp1x * sign;
                    const fy = perp1y * sign;
                    const fleeTarget = pickSafeFleeTarget(fx, fy);
                    p.fleeDirX = round2(fx);
                    p.fleeDirY = round2(fy);
                    moveToward(p, fleeTarget.x, fleeTarget.y, 3.6, dt, tileMap);
                    p.state = "fleeing-gas";
                } else {
                    // Fire: run directly away from the flames
                    const rx = p.x - hx;
                    const ry = p.y - hy;
                    const len = Math.hypot(rx, ry) || 1;
                    const fx = rx / len;
                    const fy = ry / len;
                    const fleeTarget = pickSafeFleeTarget(fx, fy);
                    p.fleeDirX = round2(fx);
                    p.fleeDirY = round2(fy);
                    moveToward(p, fleeTarget.x, fleeTarget.y, 3.6, dt, tileMap);
                    p.state = "fleeing-fire";
                }
            }
            continue;
        }

        // Quiet period advancing
        rs.quietSec = round2(rs.quietSec + dt);

        if (rs.cheerRemainingSec > 0) {
            rs.cheerRemainingSec = round2(Math.max(0, rs.cheerRemainingSec - dt));
            rs.mode = "cheering";
            rs.shuttersClosed = false;
            rs.windowsDark = false;
            for (const p of people) {
                p.state = "cheering";
                p.throwing = "flowers";
            }
            if (rs.cheerRemainingSec <= 0) {
                rs.mode = "normal";
                rs.flagSide = null;
                rs.bellsRinging = false;
                rs.breadBrought = false;
                for (const p of people) {
                    p.state = "normal";
                    p.throwing = null;
                }
            }
            continue;
        }

        // Check for all-clear cheering trigger after a raid
        if (
            rs.activeRaidId
            && !rs.cheeredRaidIds.includes(rs.activeRaidId)
            && rs.quietSec >= ALL_CLEAR_SEC
        ) {
            const rescuerSide = findRescuer(town, rs, defenders);
            if (rescuerSide) {
                rs.cheeredRaidIds.push(rs.activeRaidId);
                rs.mode = "cheering";
                rs.cheerRemainingSec = CHEER_DURATION_SEC;
                rs.shuttersClosed = false;
                rs.windowsDark = false;
                rs.flagSide = rescuerSide;
                rs.bellsRinging = true;
                rs.breadBrought = true;
                adjustTownTrust(town, rescuerSide, CHEER_TRUST_BOOST);
                applyCheerEmotionBoost(town, rescuerSide, defenders, simTimeMs);
                for (const p of people) {
                    p.state = "cheering";
                    p.throwing = "flowers";
                    p.droppedItem = false;
                }
                continue;
            }
        }

        // Gradual emergence after danger
        if (rs.mode === "danger" || rs.mode === "hazard" || rs.mode === "cautious") {
            if (rs.quietSec < ALL_CLEAR_SEC) {
                // Still hunkering down
                continue;
            }
            if (rs.quietSec < FULL_RETURN_SEC) {
                rs.mode = "cautious";
                const peekCount = Math.max(1, Math.round(people.length * 0.2));
                for (let i = 0; i < people.length; i++) {
                    const p = people[i];
                    if (i < peekCount) {
                        p.state = "cautious-peek";
                    }
                }
                continue;
            }
            // Full return to normal
            rs.mode = "normal";
            rs.shuttersClosed = false;
            rs.windowsDark = false;
            rs.lastShooter = null;
            for (const p of people) {
                p.state = "normal";
                p.covered = false;
                p.droppedItem = false;
            }
        }

        // Passing tanks / troops in peace
        if (nearbyPassing.length > 0 && rs.mode === "normal") {
            const unit = nearbyPassing[0];
            const trust = getTownTrust(town, unit.side);
            rs.passingSide = unit.side;
            if (trust < TRUST_DISTRUST_THRESHOLD) {
                rs.shuttersClosed = true;
                for (const p of people) {
                    p.state = "turning-away";
                }
            } else {
                rs.shuttersClosed = false;
                for (const p of people) {
                    const isChild = Boolean(p.isChild || p.role === "school");
                    p.state = isChild ? "running-along" : "staring";
                }
            }
        } else if (rs.passingSide) {
            rs.passingSide = null;
            rs.shuttersClosed = false;
            for (const p of people) {
                p.state = "normal";
            }
        }
    }
}

export function serializeTownReaction(town) {
    if (!town?.reactionState) return null;
    return JSON.parse(JSON.stringify(town.reactionState));
}

export function restoreTownReaction(town, saved) {
    if (!town) return null;
    town.reactionState = saved ? JSON.parse(JSON.stringify(saved)) : null;
    return town.reactionState;
}
