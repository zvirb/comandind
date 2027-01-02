/**
 * Town fire brigade simulation (TW04).
 *
 * Pure deterministic module: no PIXI, DOM, Math.random, or wall-clock calls.
 * State lives as plain JSON on `match.fireBrigades` so SaveLoad.js preserves
 * it verbatim without extra hooks.
 *
 * Also provides the shared combat-safety, refill, trust-penalty and priority
 * fire-selection rules reused by harbour fireboats (TW46).
 */

import { NEUTRAL_FACTION } from "../data/gameData.js";
import { TERRAIN, DEFAULT_TILE_SIZE } from "../map/TileMap.js";
import { BuildingFireComponent, extinguishEntity } from "../ecs/combat/BuildingFireSystem.js";
import { BuildingComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { TOWN_DEFAULTS } from "./neutralTowns.js";
import {
    advanceAlongWay,
    findGroundWay,
    findNearestDoor,
    isPassableGroundTile
} from "./townWays.js";

export const FIRE_STATION_LAYOUTS = Object.freeze({
    village: Object.freeze({ stations: 1, enginesPerStation: 1, apparatus: "hand-pump", reachTiles: 10, speedTilesPerSec: 1.8, maxHealth: 100 }),
    "small-town": Object.freeze({ stations: 1, enginesPerStation: 1, apparatus: "hand-pump", reachTiles: 14, speedTilesPerSec: 2.0, maxHealth: 120 }),
    "big-town": Object.freeze({ stations: 1, enginesPerStation: 2, apparatus: "fire-engine", reachTiles: 24, speedTilesPerSec: 4.5, maxHealth: 220 }),
    "major-city": Object.freeze({ stations: 2, enginesPerStation: 2, apparatus: "fire-engine", reachTiles: 28, speedTilesPerSec: 4.8, maxHealth: 240 })
});

export const FIGHT_HOLD_RADIUS_TILES = 10;
export const HOLD_BACK_TILES = 6;
export const QUIET_RESUME_SEC = 15;
export const ENGINE_REPLACE_SEC = 300;
export const ENGINE_WATER_CAPACITY = 100;
export const HOSE_RATE_PER_SEC = 20;
export const REFILL_RATE_PER_SEC = 35;
export const BELL_YIELD_RADIUS_TILES = 3.5;
export const MIN_BASE_HELP_TRUST = 10;
export const ENGINE_DESTROY_TRUST_PENALTY = 25;
export const HOSE_REACH_TILES = 2.5;

const KIND_SCORE = Object.freeze({
    building: 40,
    "town-building": 55,
    base: 30,
    vehicle: 28,
    "bush-edge": 22,
    grass: 16
});

function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
}

function layoutForTown(town) {
    const size = String(town?.size || town?.tier || "big-town").toLowerCase();
    if (size in FIRE_STATION_LAYOUTS) return FIRE_STATION_LAYOUTS[size];
    const bCount = town?.layout?.buildings?.length ?? 0;
    if (bCount >= 60) return FIRE_STATION_LAYOUTS["major-city"];
    if (bCount >= 20) return FIRE_STATION_LAYOUTS["big-town"];
    if (bCount >= 12) return FIRE_STATION_LAYOUTS["small-town"];
    return FIRE_STATION_LAYOUTS["big-town"];
}

function stationPositionsFor(town, layout) {
    const baseX = Number(town?.x) || 0;
    const baseY = Number(town?.y) || 0;
    if (Array.isArray(town?.fireStations) && town.fireStations.length > 0) {
        return town.fireStations.slice(0, layout.stations).map((s) => ({
            x: Number(s.x) || baseX,
            y: Number(s.y) || baseY
        }));
    }
    const list = [];
    for (let i = 0; i < layout.stations; i++) {
        list.push({
            x: baseX + (i === 0 ? 0 : 8),
            y: baseY
        });
    }
    return list;
}

/**
 * Determine which player side (if any) a town trusts most above `minTrust`.
 */
export function mostTrustedSide(town, { minTrust = MIN_BASE_HELP_TRUST } = {}) {
    const trust = town?.trust;
    if (!trust || typeof trust !== "object") return null;
    let bestSide = null;
    let bestScore = minTrust - 1e-9;
    for (const side of Object.keys(trust).sort()) {
        if (side === NEUTRAL_FACTION) continue;
        const val = Number(trust[side]) || 0;
        if (val > bestScore) {
            bestScore = val;
            bestSide = side;
        }
    }
    return bestSide;
}

/**
 * True if tile position `(x, y)` lies inside any active poison-gas cloud.
 */
export function isTileInGas(x, y, gasZones = []) {
    if (!Array.isArray(gasZones) || gasZones.length === 0) return false;
    for (const z of gasZones) {
        if (!z) continue;
        const r = Math.max(0, Number(z.radius) || 2);
        if (Math.hypot(x - Number(z.x || 0), y - Number(z.y || 0)) <= r) return true;
    }
    return false;
}

/**
 * Returns the most recent shot timestamp (sec) within `radiusTiles` of `(x, y)`,
 * or `-Infinity` if none.
 */
export function lastShotNear(x, y, shots = [], radiusTiles = FIGHT_HOLD_RADIUS_TILES) {
    if (!Array.isArray(shots) || shots.length === 0) return -Infinity;
    let latest = -Infinity;
    for (const s of shots) {
        if (!s) continue;
        const t = Number(s.timeSec ?? s.sec ?? 0);
        if (Math.hypot(x - Number(s.x || 0), y - Number(s.y || 0)) <= radiusTiles) {
            if (t > latest) latest = t;
        }
    }
    return latest;
}

/**
 * True when active gunfire occurred within `FIGHT_HOLD_RADIUS_TILES` of `(x, y)`
 * more recently than `QUIET_RESUME_SEC` ago.
 */
export function hasFightingNear(x, y, shots = [], simSec = 0, {
    radiusTiles = FIGHT_HOLD_RADIUS_TILES,
    quietSec = QUIET_RESUME_SEC
} = {}) {
    if (!Array.isArray(shots) || shots.length === 0) return false;
    let latest = -Infinity;
    for (const s of shots) {
        if (!s) continue;
        const t = Number(s.timeSec ?? s.sec ?? 0);
        if (t > simSec) continue;
        if (Math.hypot(x - Number(s.x || 0), y - Number(s.y || 0)) <= radiusTiles) {
            if (t > latest) latest = t;
        }
    }
    return Number.isFinite(latest) && (simSec - latest) < quietSec;
}

/**
 * Initialize a single town's fire brigade record.
 */
export function initTownFireBrigade(town, { size = null } = {}) {
    const layout = layoutForTown(size ? { ...town, size } : town);
    const stations = stationPositionsFor(town, layout);
    const engines = [];
    let idx = 0;
    for (let si = 0; si < stations.length; si++) {
        const st = stations[si];
        for (let ei = 0; ei < layout.enginesPerStation; ei++) {
            idx += 1;
            engines.push({
                id: `${town.id}-fire-${idx}`,
                townId: town.id,
                stationIndex: si,
                apparatus: layout.apparatus,
                x: st.x,
                y: st.y,
                homeX: st.x,
                homeY: st.y,
                reachTiles: layout.reachTiles,
                speedTilesPerSec: layout.speedTilesPerSec,
                state: "station",
                water: ENGINE_WATER_CAPACITY,
                maxWater: ENGINE_WATER_CAPACITY,
                bellRinging: false,
                targetFireId: null,
                refillTarget: null,
                quietSinceSec: null,
                retreatUntilQuietSec: null,
                destroyedAtSec: null,
                health: layout.maxHealth,
                maxHealth: layout.maxHealth,
                neutral: true,
                autoTargetIgnore: true,
                commandable: false
            });
        }
    }
    return {
        townId: town.id,
        size: size || town?.size || town?.tier || "big-town",
        stations,
        engines
    };
}

/**
 * Initialize `match.fireBrigades` for every neutral town in the match.
 */
export function initMatchFireBrigades(match, { defaultSize = null } = {}) {
    if (!match) return {};
    const towns = Array.isArray(match.neutralTowns) ? match.neutralTowns : [];
    const brigades = {};
    for (const town of towns) {
        if (!town?.id) continue;
        brigades[town.id] = initTownFireBrigade(town, { size: town.size || defaultSize });
    }
    match.fireBrigades = brigades;
    return brigades;
}

function getAllEngines(match) {
    const out = [];
    const map = match?.fireBrigades;
    if (!map || typeof map !== "object") return out;
    for (const townId of Object.keys(map).sort()) {
        const brigade = map[townId];
        if (Array.isArray(brigade?.engines)) {
            for (const eng of brigade.engines) out.push(eng);
        }
    }
    return out;
}

/**
 * Find any vehicle engine record by ID.
 */
export function findFireEngine(match, engineId) {
    return getAllEngines(match).find((e) => e.id === engineId) || null;
}

/**
 * Vehicles within `BELL_YIELD_RADIUS_TILES` of a responding engine whose bell
 * is ringing must give way.
 */
export function shouldYieldToFireEngine(pos, match, { radiusTiles = BELL_YIELD_RADIUS_TILES } = {}) {
    if (!pos || !match) return false;
    const px = Number(pos.x) || 0;
    const py = Number(pos.y) || 0;
    for (const eng of getAllEngines(match)) {
        if (!eng || eng.state === "destroyed" || !eng.bellRinging) continue;
        if (Math.hypot(eng.x - px, eng.y - py) <= radiusTiles) return true;
    }
    return false;
}

/**
 * Apply deliberate damage to a neutral fire engine.
 * - Immediately forces retreat back to station when hit.
 * - If destroyed, lowers attacker's trust in EVERY town in `match.neutralTowns`.
 */
export function reportEngineAttacked(match, engineId, attackerSide, damage = 0, simSec = 0) {
    const eng = findFireEngine(match, engineId);
    if (!eng || eng.state === "destroyed") return { hit: false, destroyed: false };
    const dmg = Math.max(0, Number(damage) || 0);
    eng.health = Math.max(0, eng.health - dmg);
    eng.targetFireId = null;
    eng.refillTarget = null;
    eng.retreatUntilQuietSec = simSec + QUIET_RESUME_SEC;
    if (eng.health <= 0) {
        eng.state = "destroyed";
        eng.bellRinging = false;
        eng.destroyedAtSec = simSec;
        if (attackerSide && attackerSide !== NEUTRAL_FACTION && Array.isArray(match?.neutralTowns)) {
            for (const town of match.neutralTowns) {
                if (!town) continue;
                town.trust ??= {};
                const prev = Number(town.trust[attackerSide] || 0);
                town.trust[attackerSide] = Math.round(clamp(prev - ENGINE_DESTROY_TRUST_PENALTY, TOWN_DEFAULTS.minTrust, TOWN_DEFAULTS.maxTrust) * 100) / 100;
            }
        }
        return { hit: true, destroyed: true, engine: eng };
    }
    eng.state = "retreating";
    eng.bellRinging = false;
    return { hit: true, destroyed: false, engine: eng };
}

/**
 * Collect burning ECS entities (`BuildingFireComponent.onFire`) as normalized
 * tile-coordinate fire targets alongside any explicit `fires` array passed in.
 */
function gatherFires(world, tileSize, explicitFires = []) {
    const list = [];
    const seen = new Set();
    if (Array.isArray(explicitFires)) {
        for (const f of explicitFires) {
            if (!f || Number(f.intensity ?? 1) <= 0 || f.extinguished) continue;
            const id = String(f.id ?? `fire-${list.length}`);
            seen.add(id);
            list.push({
                id,
                x: Number(f.x) || 0,
                y: Number(f.y) || 0,
                kind: String(f.kind || "building"),
                intensity: Math.max(0, Math.min(1, Number(f.intensity ?? 1))),
                threatensHomes: Boolean(f.threatensHomes),
                isFuel: Boolean(f.isFuel),
                side: f.side ?? null,
                entityId: f.entityId ?? null,
                sourceObj: f
            });
        }
    }
    if (world?.entities) {
        for (const entity of world.entities) {
            if (!entity || !entity.active || entity.destroyed) continue;
            const fire = entity.getComponent?.(BuildingFireComponent);
            const tr = entity.getComponent?.(TransformComponent);
            if (!fire || !fire.onFire || !tr) continue;
            const id = `ecs-${entity.id}`;
            if (seen.has(id)) continue;
            seen.add(id);
            const b = entity.getComponent?.(BuildingComponent);
            const u = entity.getComponent?.(UnitComponent);
            const side = b?.playerId ?? b?.faction ?? u?.playerId ?? u?.faction ?? null;
            const isTownSide = !side || side === NEUTRAL_FACTION || side === "civilians";
            list.push({
                id,
                x: tr.x / tileSize,
                y: tr.y / tileSize,
                kind: b ? (isTownSide ? "town-building" : "base") : "building",
                intensity: Math.max(0, Math.min(1, Number(fire.fireIntensity) || 0.5)),
                threatensHomes: Boolean(fire.objectKind === "home"),
                isFuel: fire.flammability === "fuel",
                side,
                entityId: entity.id,
                entityRef: entity,
                sourceObj: null
            });
        }
    }
    return list;
}

/**
 * Pick the worst eligible fire within `reachTiles` of `origin` for `town`.
 * - Home-threatening fires always come first.
 * - Base fires are eligible ONLY for the side the town trusts most.
 */
export function selectWorstFire(town, fires, match, {
    origin = null,
    reachTiles = 24,
    claimedIds = null,
    minBaseHelpTrust = MIN_BASE_HELP_TRUST
} = {}) {
    if (!town || !Array.isArray(fires) || fires.length === 0) return null;
    const ox = Number(origin?.x ?? town.x) || 0;
    const oy = Number(origin?.y ?? town.y) || 0;
    const trusted = mostTrustedSide(town, { minTrust: minBaseHelpTrust });

    let best = null;
    let bestScore = -Infinity;
    let bestDist = Infinity;

    for (const f of fires) {
        if (!f || f.intensity <= 0) continue;
        if (claimedIds && claimedIds.has(f.id)) continue;
        const dist = Math.hypot(f.x - ox, f.y - oy);
        if (dist > reachTiles) continue;
        if (f.kind === "base" && (!f.side || f.side !== trusted)) continue;

        const base = KIND_SCORE[f.kind] ?? 20;
        const homeBonus = f.threatensHomes ? 1000 : 0;
        const fuelBonus = f.isFuel ? 60 : 0;
        const severity = f.intensity * 100;
        const score = homeBonus + fuelBonus + base + severity;

        if (score > bestScore + 1e-6 || (Math.abs(score - bestScore) <= 1e-6 && (dist < bestDist - 1e-6 || (Math.abs(dist - bestDist) <= 1e-6 && f.id < (best?.id ?? ""))))) {
            best = f;
            bestScore = score;
            bestDist = dist;
        }
    }
    return best;
}

function findNearestWaterSource(eng, { hydrants = [], tileMap = null } = {}) {
    let best = { x: eng.homeX, y: eng.homeY, kind: "station", dist: Math.hypot(eng.homeX - eng.x, eng.homeY - eng.y) };
    if (Array.isArray(hydrants)) {
        for (const h of hydrants) {
            if (!h) continue;
            const d = Math.hypot(Number(h.x) - eng.x, Number(h.y) - eng.y);
            if (d < best.dist) best = { x: Number(h.x), y: Number(h.y), kind: "hydrant", dist: d };
        }
    }
    if (tileMap && typeof tileMap.getTerrain === "function") {
        const cx = Math.round(eng.x);
        const cy = Math.round(eng.y);
        const rMax = 10;
        for (let dy = -rMax; dy <= rMax; dy++) {
            for (let dx = -rMax; dx <= rMax; dx++) {
                const tx = cx + dx;
                const ty = cy + dy;
                if (!tileMap.inBounds?.(tx, ty)) continue;
                if (tileMap.getTerrain(tx, ty) === TERRAIN.WATER) {
                    // Pick the nearest dry bank tile adjacent to the water rather than driving into water
                    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                        const bx = tx + ox;
                        const by = ty + oy;
                        if (!isPassableGroundTile(tileMap, bx, by, { kind: "road-vehicle" })) continue;
                        const d = Math.hypot(bx + 0.5 - eng.x, by + 0.5 - eng.y);
                        if (d < best.dist) best = { x: bx + 0.5, y: by + 0.5, kind: "river", dist: d };
                    }
                }
            }
        }
    }
    return best;
}

function moveTowardsSafe(eng, targetX, targetY, maxDist, gasZones, tileMap, town = null, allTowns = null) {
    if (tileMap && !isPassableGroundTile(tileMap, Math.floor(eng.x), Math.floor(eng.y), { kind: "road-vehicle" })) {
        const safe = findNearestDoor(tileMap, eng.x, eng.y, town, allTowns, { kind: "road-vehicle" });
        if (safe) {
            eng.x = safe.x;
            eng.y = safe.y;
        }
    }
    if (tileMap) {
        const dest = isPassableGroundTile(tileMap, Math.floor(targetX), Math.floor(targetY), { kind: "road-vehicle" })
            ? { x: targetX, y: targetY }
            : findNearestDoor(tileMap, targetX, targetY, town, allTowns, { kind: "road-vehicle" });
        const way = dest ? findGroundWay(tileMap, eng, dest, { kind: "road-vehicle" }) : null;
        if (!way || way.length === 0) return { arrived: false, blockedByGas: false, noWay: true };
        const step = tileMap.getTerrain?.(Math.floor(eng.x), Math.floor(eng.y)) === TERRAIN.ROAD ? maxDist * 1.15 : maxDist;
        const moved = advanceAlongWay(way, eng.x, eng.y, step);
        if (isTileInGas(moved.x, moved.y, gasZones)) {
            return { arrived: false, blockedByGas: true };
        }
        if (isPassableGroundTile(tileMap, Math.floor(moved.x), Math.floor(moved.y), { kind: "road-vehicle" })) {
            eng.x = moved.x;
            eng.y = moved.y;
        }
        return { arrived: moved.arrived || Math.hypot(targetX - eng.x, targetY - eng.y) <= 0.15, blockedByGas: false };
    }

    const dx = targetX - eng.x;
    const dy = targetY - eng.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 1e-6) return { arrived: true, blockedByGas: false };

    let step = Math.min(dist, maxDist);
    // Slight road bonus when currently on a road tile
    if (tileMap && typeof tileMap.getTerrain === "function") {
        const tx = Math.round(eng.x);
        const ty = Math.round(eng.y);
        if (tileMap.inBounds?.(tx, ty) && tileMap.getTerrain(tx, ty) === TERRAIN.ROAD) {
            step = Math.min(dist, maxDist * 1.15);
        }
    }
    const nx = eng.x + (dx / dist) * step;
    const ny = eng.y + (dy / dist) * step;
    if (isTileInGas(nx, ny, gasZones)) {
        // Attempt orthogonal sidestep around the gas edge
        const px = eng.x + (-dy / dist) * step;
        const py = eng.y + (dx / dist) * step;
        if (!isTileInGas(px, py, gasZones)) {
            eng.x = px;
            eng.y = py;
            return { arrived: false, blockedByGas: false };
        }
        const qx = eng.x + (dy / dist) * step;
        const qy = eng.y + (-dx / dist) * step;
        if (!isTileInGas(qx, qy, gasZones)) {
            eng.x = qx;
            eng.y = qy;
            return { arrived: false, blockedByGas: false };
        }
        return { arrived: false, blockedByGas: true };
    }
    eng.x = nx;
    eng.y = ny;
    return { arrived: Math.hypot(targetX - eng.x, targetY - eng.y) <= 0.15, blockedByGas: false };
}

function holdBackPoint(eng, fire, holdBackTiles = HOLD_BACK_TILES) {
    const dx = eng.x - fire.x;
    const dy = eng.y - fire.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) {
        const hx = eng.homeX - fire.x;
        const hy = eng.homeY - fire.y;
        const hd = Math.hypot(hx, hy) || 1;
        return { x: fire.x + (hx / hd) * holdBackTiles, y: fire.y + (hy / hd) * holdBackTiles };
    }
    return { x: fire.x + (dx / d) * holdBackTiles, y: fire.y + (dy / d) * holdBackTiles };
}

/**
 * Step every town's fire brigade deterministically.
 */
export function stepFireBrigades(match, dtSec, {
    world = null,
    tileMap = null,
    tileSize = DEFAULT_TILE_SIZE,
    fires = [],
    shots = [],
    gasZones = [],
    hydrants = [],
    simSec = 0
} = {}) {
    if (!match?.fireBrigades || dtSec <= 0) return [];
    const townsById = new Map((match.neutralTowns || []).map((t) => [t.id, t]));
    const allFires = gatherFires(world, tileSize, fires);
    const events = [];

    for (const townId of Object.keys(match.fireBrigades).sort()) {
        const brigade = match.fireBrigades[townId];
        const town = townsById.get(townId);
        if (!brigade || !town) continue;

        const claimedIds = new Set();
        for (const eng of brigade.engines) {
            if (eng.state === "destroyed") {
                const fed = Number(town.food ?? 0) > 0;
                if (fed && eng.destroyedAtSec !== null && (simSec - eng.destroyedAtSec) >= ENGINE_REPLACE_SEC) {
                    eng.state = "station";
                    eng.x = eng.homeX;
                    eng.y = eng.homeY;
                    eng.health = eng.maxHealth;
                    eng.water = eng.maxWater;
                    eng.destroyedAtSec = null;
                    eng.bellRinging = false;
                    events.push({ type: "replaced", townId, engineId: eng.id });
                }
                continue;
            }

            if (tileMap && !isPassableGroundTile(tileMap, Math.floor(eng.x), Math.floor(eng.y), { kind: "road-vehicle" })) {
                const door = findNearestDoor(tileMap, eng.x, eng.y, town, match.neutralTowns, { kind: "road-vehicle" });
                if (door) {
                    eng.x = door.x;
                    eng.y = door.y;
                }
            }
            if (tileMap && !isPassableGroundTile(tileMap, Math.floor(eng.homeX), Math.floor(eng.homeY), { kind: "road-vehicle" })) {
                const door = findNearestDoor(tileMap, eng.homeX, eng.homeY, town, match.neutralTowns, { kind: "road-vehicle" });
                if (door) {
                    eng.homeX = door.x;
                    eng.homeY = door.y;
                }
            }

            const moveDist = eng.speedTilesPerSec * dtSec;

            if (eng.state === "retreating") {
                eng.bellRinging = false;
                const res = moveTowardsSafe(eng, eng.homeX, eng.homeY, moveDist, gasZones, tileMap, town, match.neutralTowns);
                if (res.arrived && simSec >= (eng.retreatUntilQuietSec ?? 0)) {
                    eng.state = "station";
                    eng.retreatUntilQuietSec = null;
                    events.push({ type: "returned", townId, engineId: eng.id });
                }
                continue;
            }

            if (eng.state === "refilling") {
                eng.bellRinging = false;
                const src = eng.refillTarget || findNearestWaterSource(eng, { hydrants, tileMap });
                eng.refillTarget = src;
                const dist = Math.hypot(src.x - eng.x, src.y - eng.y);
                if (dist > 1.2) {
                    moveTowardsSafe(eng, src.x, src.y, moveDist, gasZones, tileMap, town, match.neutralTowns);
                } else {
                    eng.water = Math.min(eng.maxWater, eng.water + REFILL_RATE_PER_SEC * dtSec);
                    if (eng.water >= eng.maxWater - 1e-6) {
                        eng.water = eng.maxWater;
                        eng.refillTarget = null;
                        eng.state = "station";
                        events.push({ type: "refilled", townId, engineId: eng.id, source: src.kind });
                    }
                }
                continue;
            }

            if (eng.water <= 1e-6) {
                eng.refillTarget = findNearestWaterSource(eng, { hydrants, tileMap });
                eng.targetFireId = null;
                eng.state = "refilling";
                eng.bellRinging = false;
                continue;
            }

            let fire = eng.targetFireId ? allFires.find((f) => f.id === eng.targetFireId && f.intensity > 0) : null;
            if (!fire) {
                fire = selectWorstFire(town, allFires, match, {
                    origin: { x: eng.x, y: eng.y },
                    reachTiles: eng.reachTiles,
                    claimedIds
                }) || selectWorstFire(town, allFires, match, {
                    origin: { x: eng.x, y: eng.y },
                    reachTiles: eng.reachTiles
                });
                eng.targetFireId = fire ? fire.id : null;
            }

            if (!fire) {
                eng.bellRinging = false;
                if (Math.hypot(eng.homeX - eng.x, eng.homeY - eng.y) > 0.25) {
                    eng.state = "returning";
                    moveTowardsSafe(eng, eng.homeX, eng.homeY, moveDist, gasZones, tileMap, town, match.neutralTowns);
                } else {
                    eng.state = "station";
                }
                continue;
            }
            claimedIds.add(fire.id);

            // Check combat safety: wait 3 streets away while shots fall within 10 tiles.
            const fighting = hasFightingNear(fire.x, fire.y, shots, simSec);
            if (fighting) {
                eng.state = "waiting-fight";
                eng.bellRinging = false;
                const waitPt = holdBackPoint(eng, fire, HOLD_BACK_TILES);
                if (Math.hypot(eng.x - fire.x, eng.y - fire.y) < HOLD_BACK_TILES - 0.5) {
                    moveTowardsSafe(eng, waitPt.x, waitPt.y, moveDist, gasZones, tileMap, town, match.neutralTowns);
                }
                events.push({ type: "waiting-fight", townId, engineId: eng.id, fireId: fire.id });
                continue;
            }

            const distToFire = Math.hypot(fire.x - eng.x, fire.y - eng.y);
            if (distToFire > HOSE_REACH_TILES) {
                eng.state = "driving";
                eng.bellRinging = true;
                moveTowardsSafe(eng, fire.x, fire.y, moveDist, gasZones, tileMap, town, match.neutralTowns);
                continue;
            }

            // At the fire: run out hoses and extinguish!
            eng.state = "extinguishing";
            eng.bellRinging = false;
            const waterUsed = Math.min(eng.water, HOSE_RATE_PER_SEC * dtSec);
            const extinguishAmt = waterUsed / 55; // ~3s per full fire, ~1.8 fires per 100-unit tank
            eng.water = Math.max(0, eng.water - waterUsed);

            if (fire.entityRef) {
                const res = extinguishEntity(fire.entityRef, extinguishAmt, { source: "fire-brigade" });
                fire.intensity = res.remaining;
                if (res.extinguished) {
                    events.push({ type: "extinguished", townId, engineId: eng.id, fireId: fire.id });
                    eng.targetFireId = null;
                }
            } else if (fire.sourceObj) {
                fire.sourceObj.intensity = Math.max(0, Number(fire.sourceObj.intensity ?? 1) - extinguishAmt);
                fire.intensity = fire.sourceObj.intensity;
                if (fire.sourceObj.intensity <= 1e-6) {
                    fire.sourceObj.intensity = 0;
                    fire.sourceObj.extinguished = true;
                    events.push({ type: "extinguished", townId, engineId: eng.id, fireId: fire.id });
                    eng.targetFireId = null;
                }
            }
            if (eng.water <= 1e-6) {
                eng.refillTarget = findNearestWaterSource(eng, { hydrants, tileMap });
                eng.state = "refilling";
            }
        }
    }

    return events;
}

export function serializeFireBrigades(match) {
    if (!match?.fireBrigades) return null;
    return JSON.parse(JSON.stringify(match.fireBrigades));
}

export function restoreFireBrigades(match, saved) {
    if (!match) return;
    match.fireBrigades = saved && typeof saved === "object"
        ? JSON.parse(JSON.stringify(saved))
        : {};
}
