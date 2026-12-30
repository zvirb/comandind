/**
 * Deterministic multi-base power, pipeline, and railway AI controller (AI10).
 *
 * Acts exclusively through player-identical `CommandSystem.enqueue()` orders
 * (`BUILD`, `PLACE_BUILDING`, `BUILD_LINE`, `MOVE`, `PATROL`, `GUARD`, `ATTACK`)
 * and respects local base stockpiles (`baseStocks.js`) and fog-of-war honesty:
 * 1. Links each secondary base to a hub in strict order:
 *    power (`power-line` / `sea-cable`) -> diesel (`pipeline` / `sea-pipe`) -> rail (`railway`).
 * 2. Notices cuts from stopped delivery (network drop, flow drop, train stop,
 *    or visible missing post), sends a unit to mend, re-routes with a `via`
 *    detour after a corridor is cut twice at the same cluster, and patrols long lines.
 * 3. Attacks rival line posts ONLY after sighting them in this faction's own
 *    `VisibilityGrid` (ignoring unseen and `buried` lines completely).
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../ecs/Component.js";
import { LinePostComponent, linesOf, standingLinks } from "../../ecs/economy/NetworkLines.js";
import { TrainComponent } from "../../ecs/economy/TransportSystem.js";
import { areSidesEnemies, sideOf } from "../../ecs/combat/targeting.js";
import { VisibilityGrid } from "../../fog/VisibilityGrid.js";
import { sightOf } from "../../fog/RadarContacts.js";
import { BASE_REACH_TILES, DEPOT_TYPES, atBase, baseAt, basesOf } from "../../game/baseStocks.js";
import { lineKey, lineOrder, planFlow } from "../../game/lineOrders.js";
import { canFactionAfford } from "../../game/matchState.js";
import { upgradeEffects } from "../../game/upgrades.js";
import { NodeStatus, TreeNode } from "../behaviorTree/TreeNode.js";

const DEFAULT_TILE_SIZE = 48;
const DEFAULT_LONG_LINE_TILES = 24;
const DEFAULT_CUT_CLUSTER_TILES = 8;
const DEFAULT_MEND_ARRIVAL_TILES = 6;
const DEFAULT_MEND_FALLBACK_MS = 45000;
const DEFAULT_BUILD_COOLDOWN_MS = 1000;
const DEFAULT_PIPELINE_CHECK_MS = 6000;
const DEFAULT_RAILWAY_CHECK_MS = 8000;
const DETOUR_OFFSETS = Object.freeze([10, -10, 14, -14, 18, -18, 22, -22]);

const RIVAL_LINE_PRIORITY = Object.freeze({
    "power-line": 3,
    "sea-cable": 3,
    railway: 2,
    pipeline: 1,
    "sea-pipe": 1
});

function dist(ax, ay, bx, by) {
    return Math.hypot((Number(bx) || 0) - (Number(ax) || 0), (Number(by) || 0) - (Number(ay) || 0));
}

function isAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent(HealthComponent);
    return !hp || !hp.isDead;
}

function baseCenter(base) {
    if (!base || !base.depots || base.depots.length === 0) return { x: 0, y: 0 };
    let sx = 0;
    let sy = 0;
    for (const d of base.depots) {
        sx += d.x;
        sy += d.y;
    }
    return { x: sx / base.depots.length, y: sy / base.depots.length };
}

function lineSpanTiles(world, line, tileSize) {
    const a = world.getEntityById(line.from)?.getComponent(TransformComponent);
    const b = world.getEntityById(line.to)?.getComponent(TransformComponent);
    const pts = [
        a ? { x: a.x / tileSize, y: a.y / tileSize } : null,
        ...line.tiles.map(([tx, ty]) => ({ x: tx + 0.5, y: ty + 0.5 })),
        b ? { x: b.x / tileSize, y: b.y / tileSize } : null
    ].filter(Boolean);
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
        total += dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
    }
    return total;
}

function missingTilesOf(line) {
    const missing = [];
    for (let i = 0; i < line.tiles.length; i++) {
        if (!line.posts.has(i)) missing.push(line.tiles[i]);
    }
    return missing;
}

function averageTile(tiles, fallback = [0, 0]) {
    if (!tiles || tiles.length === 0) return fallback;
    let sx = 0;
    let sy = 0;
    for (const [tx, ty] of tiles) {
        sx += tx;
        sy += ty;
    }
    return [Math.round(sx / tiles.length), Math.round(sy / tiles.length)];
}

/** Tiles around an oil seep that a rig, three tiles wide, needs to get there. */
const RIG_ROOM = 3;

/**
 * Find a valid tile near `targetBase` (or an explicit `anchorPoint` in pixels)
 * where `baseSystem.evaluate(faction, buildingType, tx, ty)` succeeds.
 * Prefers tiles facing `towardPoint` while staying slightly off the direct line
 * axis so pipes and railways have a clear corridor.
 */
export function findBuildingPlacementNearBase(baseSystem, faction, buildingType, targetBase, {
    towardPoint = null,
    anchorPoint = null,
    maxRadius = 10,
    directFacing = false,
    yardId = null, // the headquarters that built it
    seeps = [] // oil seeps to leave free, so that a rig can still drive onto them
} = {}) {
    if (!baseSystem || !baseSystem.tileMap || !baseSystem.buildingDefs) return null;
    const def = baseSystem.buildingDefs.get(buildingType);
    if (!def) return null;
    const tileSize = baseSystem.tileMap.tileSize || DEFAULT_TILE_SIZE;
    const w = Math.max(1, Math.trunc(Number(def.width) || 1));
    const h = Math.max(1, Math.trunc(Number(def.height) || 1));

    const centers = anchorPoint
        ? [anchorPoint]
        : (targetBase?.depots?.length ? targetBase.depots : [baseCenter(targetBase)]);

    const checked = new Set();
    let best = null;
    let bestScore = Infinity;

    // Keep friendly refinery dock aprons clear, avoid dropping buildings onto living units, and leave space around farms.
    const aprons = [];
    const farmBuffers = [];
    const unitTiles = [];
    for (const entity of baseSystem.world?.entities || []) {
        if (!isAlive(entity)) continue;
        const tr = entity.getComponent(TransformComponent);
        if (!tr) continue;
        if (entity.hasComponent(UnitComponent)) {
            unitTiles.push({ tx: Math.floor(tr.x / tileSize), ty: Math.floor(tr.y / tileSize) });
            continue;
        }
        const b = entity.getComponent(BuildingComponent);
        if (!b || (b.playerId ?? b.faction) !== faction) continue;
        const rw = Math.max(1, Math.round((b.footprintWidth || tileSize) / tileSize));
        const rh = Math.max(1, Math.round((b.footprintHeight || tileSize) / tileSize));
        const rtx = Math.round(tr.x / tileSize - rw / 2);
        const rty = Math.round(tr.y / tileSize - rh / 2);
        if (b.buildingType === "farm") {
            farmBuffers.push({ x0: rtx - 1, y0: rty - 1, x1: rtx + rw + 1, y1: rty + rh + 1 });
            continue;
        }
        if (!(b.buildingType === "refinery" || (b.isDropoff && !b.isHeadquarters))) continue;
        const dir = b.dockApproachDir || "south";
        if (dir === "west") aprons.push({ x0: rtx - 6, y0: rty - 1, x1: rtx, y1: rty + rh + 1 });
        else if (dir === "east") aprons.push({ x0: rtx + rw, y0: rty - 1, x1: rtx + rw + 6, y1: rty + rh + 1 });
        else if (dir === "north") aprons.push({ x0: rtx - 1, y0: rty - 6, x1: rtx + rw + 1, y1: rty });
        else aprons.push({ x0: rtx - 1, y0: rty + rh, x1: rtx + rw + 1, y1: rty + rh + 6 });
    }
    const wells = seeps.map((seep) => seep.seepTile ?? seep);
    const searchRadius = Math.max(maxRadius, (w >= 5 && h >= 5) ? 18 : ((w >= 3 || h >= 3) ? 14 : maxRadius));

    for (const center of centers) {
        const cx = Math.floor(center.x / tileSize);
        const cy = Math.floor(center.y / tileSize);
        for (let r = 1; r <= searchRadius; r++) {
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                    const tx = cx + dx - Math.floor(w / 2);
                    const ty = cy + dy - Math.floor(h / 2);
                    const key = `${tx},${ty}`;
                    if (checked.has(key)) continue;
                    checked.add(key);

                    if (baseSystem.failedLately?.(faction, tx, ty)) continue;
                    const evalRes = baseSystem.evaluate(faction, buildingType, tx, ty, yardId);
                    if (!evalRes || !evalRes.valid) continue;

                    const px = (tx + w / 2) * tileSize;
                    const py = (ty + h / 2) * tileSize;
                    let score = dist(px, py, center.x, center.y) / tileSize;
                    if (aprons.some((a) => tx < a.x1 && tx + w > a.x0 && ty < a.y1 && ty + h > a.y0)) {
                        score += 60;
                    }
                    if (unitTiles.some((u) => u.tx >= tx && u.tx < tx + w && u.ty >= ty && u.ty < ty + h)) {
                        score += 120;
                    }
                    if (farmBuffers.some((fb) => tx < fb.x1 && tx + w > fb.x0 && ty < fb.y1 && ty + h > fb.y0)) {
                        score += 35;
                    }

                    if (towardPoint) {
                        const vx = towardPoint.x - center.x;
                        const vy = towardPoint.y - center.y;
                        const vLen = Math.hypot(vx, vy) || 1;
                        const relX = px - center.x;
                        const relY = py - center.y;
                        const along = (relX * vx + relY * vy) / vLen / tileSize;
                        const perp = Math.abs(relX * (-vy) + relY * vx) / vLen / tileSize;
                        if (directFacing) {
                            // Refineries sit between HQ and field with room for the dock and queue lane.
                            const distToField = dist(px, py, towardPoint.x, towardPoint.y) / tileSize;
                            score = distToField + perp * 0.8;
                            if (along < 4) score += (4 - along) * 4;
                            if (perp > 3.5) score += (perp - 3.5) * 3;
                            if (distToField < 5.5) score += (5.5 - distToField) * 6;
                        } else {
                            // Slightly favour building on the near side facing the target base, off the exact center strip.
                            score -= Math.min(2.5, along * 0.25);
                            if (perp < 2) score += 1.2;
                        }
                    }

                    if (wells.some((s) => tx <= s.x + RIG_ROOM && tx + w > s.x - RIG_ROOM && ty <= s.y + RIG_ROOM && ty + h > s.y - RIG_ROOM)) {
                        score += 60;
                    }
                    if (
                        !best ||
                        score < bestScore - 1e-6 ||
                        (Math.abs(score - bestScore) <= 1e-6 && (ty < best.ty || (ty === best.ty && tx < best.tx)))
                    ) {
                        best = { tx, ty, x: px, y: py };
                        bestScore = score;
                    }
                }
            }
        }
    }

    return best;
}

function canBaseAfford(match, faction, base, costs) {
    if (!costs || Object.values(costs).every((v) => !v || v <= 0)) return true;
    return atBase(match, faction, base, (stock) => canFactionAfford(stock, faction, costs));
}

/** With `onlyThere` no other base will do, since a headquarters builds in its own base. */
function pickPayingYard(world, match, baseSystem, faction, costs, preferredBase = null, onlyThere = false) {
    const yards = baseSystem.yardsOf(faction).filter(isAlive);
    if (yards.length === 0) return null;

    if (preferredBase) {
        const local = yards.find((y) => {
            const p = y.getComponent(TransformComponent);
            return p && baseAt(match, faction, p.x, p.y, BASE_REACH_TILES * baseSystem.tileMap.tileSize) === preferredBase;
        });
        if (local && canBaseAfford(match, faction, preferredBase, costs)) {
            return local;
        }
        if (onlyThere) return null;
    }

    for (const yard of yards) {
        const p = yard.getComponent(TransformComponent);
        const base = p ? baseAt(match, faction, p.x, p.y) : null;
        if (canBaseAfford(match, faction, base, costs)) {
            return yard;
        }
    }
    return null;
}

function pickAffordableEndpointOrder(match, faction, entityA, entityB, costs, via = []) {
    const posA = entityA.getComponent(TransformComponent);
    const posB = entityB.getComponent(TransformComponent);
    const baseA = posA ? baseAt(match, faction, posA.x, posA.y) : null;
    const baseB = posB ? baseAt(match, faction, posB.x, posB.y) : null;
    if (canBaseAfford(match, faction, baseA, costs)) {
        return { fromId: entityA.id, toId: entityB.id, via: via.map(([x, y]) => [x, y]) };
    }
    if (canBaseAfford(match, faction, baseB, costs)) {
        return { fromId: entityB.id, toId: entityA.id, via: [...via].reverse().map(([x, y]) => [x, y]) };
    }
    return null;
}

function buildingsNearBase(world, faction, base, types, tileSize, reachTiles = BASE_REACH_TILES, options = {}) {
    const reachPx = reachTiles * tileSize;
    const typeSet = new Set(types);
    const matched = [];
    for (const entity of world.entities) {
        if (!isAlive(entity)) continue;
        const b = entity.getComponent(BuildingComponent);
        const t = entity.getComponent(TransformComponent);
        if (!b || !t || (b.playerId ?? b.faction) !== faction || (!options.includeConstructing && b.constructing) || !typeSet.has(b.buildingType)) continue;
        const near = base.depots.some((d) => dist(t.x, t.y, d.x, d.y) <= reachPx);
        if (near) matched.push(entity);
    }
    return matched.sort((a, b) => a.id - b.id);
}

function entitiesArePowerLinked(world, powerSystem, faction, idsA, idsB) {
    if (!idsA.length || !idsB.length) return false;
    const adjacency = new Map();
    const connect = (u, v) => {
        if (!adjacency.has(u)) adjacency.set(u, []);
        if (!adjacency.has(v)) adjacency.set(v, []);
        adjacency.get(u).push(v);
        adjacency.get(v).push(u);
    };

    for (const kind of ["power-line", "sea-cable"]) {
        for (const [u, v] of standingLinks(world, faction, kind)) connect(u, v);
    }
    const power = powerSystem?.powerOf(faction);
    if (power?.airLinks) {
        for (const [u, v] of power.airLinks) connect(u, v);
    }
    // Also treat two buildings inside the same powered network as linked.
    if (power?.networks) {
        for (const net of power.networks) {
            const members = [...(net.sources || [])].map((s) => s.id ?? s);
            const hasA = idsA.some((id) => members.includes(id));
            const hasB = idsB.some((id) => members.includes(id));
            if (hasA && hasB) return true;
        }
    }

    const targets = new Set(idsB);
    const seen = new Set(idsA);
    const queue = [...idsA];
    while (queue.length > 0) {
        const cur = queue.shift();
        if (targets.has(cur)) return true;
        for (const next of adjacency.get(cur) || []) {
            if (!seen.has(next)) {
                seen.add(next);
                queue.push(next);
            }
        }
    }
    return false;
}

function lineConnectsSets(line, kindSet, idsA, idsB) {
    if (!kindSet.has(line.kind)) return false;
    const setA = new Set(idsA);
    const setB = new Set(idsB);
    return (setA.has(line.from) && setB.has(line.to)) || (setA.has(line.to) && setB.has(line.from));
}

function areSubstationPairsConnected(world, powerSystem, faction, fromId, toId) {
    return entitiesArePowerLinked(world, powerSystem, faction, [fromId], [toId]);
}

/**
 * Deterministic multi-base line network controller for one AI faction.
 */
export class LineNetworkController {
    constructor({
        faction = "factionB",
        playerId = faction,
        longLineTiles = DEFAULT_LONG_LINE_TILES,
        maxGuardsPerLine = 2,
        cutClusterTiles = DEFAULT_CUT_CLUSTER_TILES,
        mendArrivalTiles = DEFAULT_MEND_ARRIVAL_TILES,
        mendFallbackMs = DEFAULT_MEND_FALLBACK_MS,
        buildCooldownMs = DEFAULT_BUILD_COOLDOWN_MS,
        pipelineCheckMs = DEFAULT_PIPELINE_CHECK_MS,
        railwayCheckMs = DEFAULT_RAILWAY_CHECK_MS
    } = {}) {
        this.faction = faction;
        this.playerId = playerId;
        this.longLineTiles = Math.max(8, Number(longLineTiles) || DEFAULT_LONG_LINE_TILES);
        this.maxGuardsPerLine = Math.max(0, Math.trunc(Number(maxGuardsPerLine) ?? 2));
        this.cutClusterTiles = Math.max(2, Number(cutClusterTiles) || DEFAULT_CUT_CLUSTER_TILES);
        this.mendArrivalTiles = Math.max(2, Number(mendArrivalTiles) || DEFAULT_MEND_ARRIVAL_TILES);
        this.mendFallbackMs = Math.max(0, Number(mendFallbackMs) || DEFAULT_MEND_FALLBACK_MS);
        this.buildCooldownMs = Math.max(0, Number(buildCooldownMs) || DEFAULT_BUILD_COOLDOWN_MS);
        this.pipelineCheckMs = Math.max(1000, Number(pipelineCheckMs) || DEFAULT_PIPELINE_CHECK_MS);
        this.railwayCheckMs = Math.max(1000, Number(railwayCheckMs) || DEFAULT_RAILWAY_CHECK_MS);

        this.visibilityGrid = null;
        this.corridors = new Map(); // lineKey -> corridor tracking record
        this.seenEnemyPosts = new Map(); // entityId -> { id, kind, faction, x, y, tx, ty, lastSeenMs }
        this.lineGuards = new Map(); // lineKey -> entityId[]
        this.lastActionMs = new Map(); // actionKey -> simTimeMs
        this.stats = {
            powerLinkedAtMs: null,
            pipelineLinkedAtMs: null,
            railwayLinkedAtMs: null,
            cutsNoticed: 0,
            mendsIssued: 0,
            detoursChosen: 0,
            guardOrdersIssued: 0,
            rivalPostsSighted: 0,
            rivalLineAttacksIssued: 0
        };
    }

    _canAct(key, simTimeMs, cooldownMs = this.buildCooldownMs) {
        const prev = this.lastActionMs.get(key);
        return prev === undefined || simTimeMs - prev >= cooldownMs;
    }

    _markAct(key, simTimeMs) {
        this.lastActionMs.set(key, simTimeMs);
    }

    _syncVisibility(world, tileMap) {
        const { width, height, tileSize } = tileMap;
        if (!this.visibilityGrid || this.visibilityGrid.width !== width || this.visibilityGrid.height !== height) {
            this.visibilityGrid = new VisibilityGrid(width, height);
        }
        const ownEntities = [];
        for (const entity of world.entities) {
            if (!isAlive(entity)) continue;
            const owner = sideOf(entity);
            if (owner === this.faction && entity.hasComponent(TransformComponent)) {
                ownEntities.push(entity);
            }
        }
        this.visibilityGrid.syncEntities(ownEntities, {
            tileSize,
            getSightRadius: (entity) => sightOf(entity, tileSize)
        });
    }

    _scanRivalLinePosts(world, tileMap, simTimeMs) {
        const { tileSize } = tileMap;
        const liveById = new Map();

        for (const entity of world.entities) {
            if (!isAlive(entity)) continue;
            const post = entity.getComponent(LinePostComponent);
            if (!post) continue;
            const building = entity.getComponent(BuildingComponent);
            const t = entity.getComponent(TransformComponent);
            if (!building || !t) continue;
            const owner = sideOf(entity);
            if (owner === null || !areSidesEnemies(this.faction, owner, world)) continue;

            const tx = Math.floor(t.x / tileSize);
            const ty = Math.floor(t.y / tileSize);
            if (!this.visibilityGrid.isTileVisible(this.faction, tx, ty)) continue;

            if (building.buried) {
                // Buried lines cannot be seen or targeted.
                this.seenEnemyPosts.delete(entity.id);
                continue;
            }

            liveById.set(entity.id, entity);
            if (!this.seenEnemyPosts.has(entity.id)) {
                this.stats.rivalPostsSighted++;
            }
            this.seenEnemyPosts.set(entity.id, {
                id: entity.id,
                kind: post.kind,
                faction: owner,
                x: t.x,
                y: t.y,
                tx,
                ty,
                lastSeenMs: simTimeMs
            });
        }

        // Forget destroyed/missing posts only once their tile is visible again.
        for (const [id, info] of this.seenEnemyPosts.entries()) {
            if (liveById.has(id)) continue;
            if (this.visibilityGrid.isTileVisible(this.faction, info.tx, info.ty)) {
                this.seenEnemyPosts.delete(id);
            }
        }
    }

    /** Public read-only view of enemy line posts honestly seen by this faction. */
    getSeenEnemyPosts() {
        return Array.from(this.seenEnemyPosts.values()).sort((a, b) => a.id - b.id);
    }

    _getOrCreateCorridor(line) {
        const key = lineKey(line);
        let rec = this.corridors.get(key);
        if (!rec) {
            rec = {
                key,
                kind: line.kind,
                from: line.from,
                to: line.to,
                lastTiles: line.tiles.map(([x, y]) => [x, y]),
                lastKnownStands: line.stands,
                lastPressureCheckMs: 0,
                lastDieselAtB: null,
                cutNoticed: false,
                cutEventActive: false,
                cutTile: null,
                lastDetourVia: [],
                cutClusters: [],
                assignedMenderId: null,
                noticedAtMs: null
            };
            this.corridors.set(key, rec);
        }
        return rec;
    }

    _recordCutCluster(rec, cutTx, cutTy) {
        let cluster = null;
        for (const existing of rec.cutClusters) {
            if (dist(existing.tx, existing.ty, cutTx, cutTy) <= this.cutClusterTiles) {
                cluster = existing;
                break;
            }
        }
        if (cluster) {
            cluster.count++;
            cluster.tx = Math.round((cluster.tx + cutTx) / 2);
            cluster.ty = Math.round((cluster.ty + cutTy) / 2);
        } else {
            cluster = { tx: cutTx, ty: cutTy, count: 1 };
            rec.cutClusters.push(cluster);
        }
        return cluster;
    }

    _computeDetourVia({ world, baseSystem, kind, fromId, toId, rec }) {
        const entityA = world.getEntityById(fromId);
        const entityB = world.getEntityById(toId);
        const posA = entityA?.getComponent(TransformComponent);
        const posB = entityB?.getComponent(TransformComponent);
        if (!posA || !posB) return [];

        const { tileSize } = baseSystem.tileMap;
        const ax = posA.x / tileSize;
        const ay = posA.y / tileSize;
        const bx = posB.x / tileSize;
        const by = posB.y / tileSize;
        const dx = bx - ax;
        const dy = by - ay;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;

        const hotClusters = rec.cutClusters.filter((c) => c.count >= 2);
        const anchor = hotClusters[hotClusters.length - 1] || { tx: Math.round((ax + bx) / 2), ty: Math.round((ay + by) / 2) };

        for (const minClearance of [5, 3]) {
            for (const offset of DETOUR_OFFSETS) {
                const wx = Math.round(anchor.tx + nx * offset);
                const wy = Math.round(anchor.ty + ny * offset);
                if (!baseSystem.tileMap.inBounds(wx, wy)) continue;
                const via = [[wx, wy]];
                const plan = baseSystem.planLine(this.faction, { kind, fromId, toId, via });
                if (!plan || !plan.ok) continue;
                const clearsHot = hotClusters.every((c) =>
                    plan.tiles.every(([tx, ty]) => dist(tx, ty, c.tx, c.ty) >= minClearance)
                );
                if (clearsHot) {
                    return via;
                }
            }
        }
        return [];
    }

    _hasVisibleBreak(line, tileMap) {
        const missing = missingTilesOf(line);
        if (missing.length === 0) return true;
        return missing.some(([tx, ty]) => tileMap.inBounds(tx, ty) && this.visibilityGrid.isTileVisible(this.faction, tx, ty));
    }

    _didDeliveryStop({ world, match, line, rec, powerSystem, transportSystem, tileMap, simTimeMs }) {
        if (this._hasVisibleBreak(line, tileMap)) return true;

        if (line.kind === "power-line" || line.kind === "sea-cable") {
            return !areSubstationPairsConnected(world, powerSystem, this.faction, line.from, line.to);
        }

        if (line.kind === "pipeline" || line.kind === "sea-pipe") {
            const flow = transportSystem?.flows?.get(rec.key);
            if (transportSystem && flow === undefined && rec.lastKnownStands) {
                const baseA = transportSystem.baseOf(this.faction, line.from);
                const baseB = transportSystem.baseOf(this.faction, line.to);
                if (baseA && baseB && baseA !== baseB) {
                    const order = lineOrder(match, this.faction, line);
                    const planned = planFlow({ a: baseA.goods.diesel, b: baseB.goods.diesel }, { a: 0, b: 0 }, order.mode);
                    if (Math.abs(planned.amount) >= 0.5) return true;
                }
            }
            if (simTimeMs - rec.lastPressureCheckMs >= this.pipelineCheckMs) {
                rec.lastPressureCheckMs = simTimeMs;
                return true;
            }
            return false;
        }

        if (line.kind === "railway") {
            const trains = world.getEntitiesWith(TrainComponent, UnitComponent, TransformComponent);
            const hasActiveMovingTrain = trains.some((e) => {
                if (!isAlive(e) || (e.getComponent(UnitComponent).playerId ?? e.getComponent(UnitComponent).faction) !== this.faction) return false;
                const tr = e.getComponent(TrainComponent);
                return tr && tr.kind === line.kind && tr.from === line.from && tr.to === line.to && tr.moving;
            });
            if (!hasActiveMovingTrain && simTimeMs - rec.lastPressureCheckMs >= this.railwayCheckMs) {
                rec.lastPressureCheckMs = simTimeMs;
                return true;
            }
            return false;
        }

        return simTimeMs - rec.lastPressureCheckMs >= this.pipelineCheckMs;
    }

    _pickMender(world, cutX, cutY, busyDefenderIds) {
        let best = null;
        let bestScore = Infinity;
        for (const entity of world.entities) {
            if (!isAlive(entity)) continue;
            const unit = entity.getComponent(UnitComponent);
            const move = entity.getComponent(MovementComponent);
            const t = entity.getComponent(TransformComponent);
            if (!unit || !move || !t || (unit.playerId ?? unit.faction) !== this.faction) continue;
            if (busyDefenderIds.has(entity.id)) continue;
            // Skip trains and harvesters/miners.
            if (["harvester", "food-harvester", "mobile-mine", "mine-truck", "oil-rig", "oil-tanker", "train", "builder", "mcv", "salvage-crawler"].includes(unit.unitType)) {
                continue;
            }
            const d = dist(t.x, t.y, cutX, cutY);
            const isEngineer = unit.unitType === "engineer";
            const score = isEngineer ? d * 0.4 : d;
            if (score < bestScore || (Math.abs(score - bestScore) <= 1e-6 && (!best || entity.id < best.id))) {
                bestScore = score;
                best = entity;
            }
        }
        return best;
    }

    _processBrokenLine({ world, match, baseSystem, powerSystem, transportSystem, line, simTimeMs, busyDefenderIds, busyMenderIds, commands }) {
        const { tileSize } = baseSystem.tileMap;
        const endA = world.getEntityById(line.from);
        const endB = world.getEntityById(line.to);
        if (!isAlive(endA) || !isAlive(endB)) return;

        const rec = this._getOrCreateCorridor(line);
        if (!rec.cutNoticed) {
            if (!this._didDeliveryStop({ world, match, line, rec, powerSystem, transportSystem, tileMap: baseSystem.tileMap, simTimeMs })) {
                return;
            }
            rec.cutNoticed = true;
            rec.noticedAtMs = simTimeMs;
            this.stats.cutsNoticed++;

            const missing = missingTilesOf(line);
            const fallbackMid = rec.lastTiles[Math.floor(rec.lastTiles.length / 2)] || line.tiles[0] || [0, 0];
            const [cutTx, cutTy] = averageTile(missing, fallbackMid);
            rec.cutTile = [cutTx, cutTy];

            if (!rec.cutEventActive) {
                rec.cutEventActive = true;
                const cluster = this._recordCutCluster(rec, cutTx, cutTy);
                if (cluster.count >= 2) {
                    const detour = this._computeDetourVia({
                        world, baseSystem, kind: line.kind, fromId: line.from, toId: line.to, rec
                    });
                    if (detour.length > 0) {
                        rec.lastDetourVia = detour;
                        this.stats.detoursChosen++;
                    }
                } else {
                    rec.lastDetourVia = [];
                }
            }
        }

        const [cutTx, cutTy] = rec.cutTile || averageTile(missingTilesOf(line), line.tiles[0] || [0, 0]);
        const cutX = (cutTx + 0.5) * tileSize;
        const cutY = (cutTy + 0.5) * tileSize;

        // Check if any friendly mobile unit has reached the break area.
        let unitNearBreak = false;
        for (const entity of world.entities) {
            if (!isAlive(entity)) continue;
            const unit = entity.getComponent(UnitComponent);
            const t = entity.getComponent(TransformComponent);
            if (!unit || !t || (unit.playerId ?? unit.faction) !== this.faction) continue;
            if (dist(t.x, t.y, cutX, cutY) <= this.mendArrivalTiles * tileSize) {
                unitNearBreak = true;
                break;
            }
        }

        if (!unitNearBreak) {
            let mender = rec.assignedMenderId ? world.getEntityById(rec.assignedMenderId) : null;
            if (!isAlive(mender) || busyDefenderIds.has(mender.id)) {
                mender = this._pickMender(world, cutX, cutY, busyDefenderIds);
                rec.assignedMenderId = mender ? mender.id : null;
                if (mender && this._canAct(`mender:${rec.key}:${mender.id}`, simTimeMs, 2000)) {
                    this._markAct(`mender:${rec.key}:${mender.id}`, simTimeMs);
                    // Engage a visible enemy raider sitting on the cut if armed.
                    const visibleRaider = this._findVisibleEnemyNear(world, cutX, cutY, 8 * tileSize, tileSize);
                    if (visibleRaider && mender.hasComponent(CombatComponent)) {
                        commands.push({
                            type: COMMAND_TYPES.ATTACK,
                            payload: { entityIds: [mender.id], targetId: visibleRaider.id }
                        });
                    } else {
                        commands.push({
                            type: COMMAND_TYPES.MOVE,
                            payload: { entityIds: [mender.id], x: cutX, y: cutY }
                        });
                    }
                }
            }
            if (mender) busyMenderIds.add(mender.id);
        }

        const fallbackElapsed = rec.noticedAtMs !== null && simTimeMs - rec.noticedAtMs >= this.mendFallbackMs;
        if ((unitNearBreak || fallbackElapsed) && this._canAct(`mend:${rec.key}`, simTimeMs)) {
            const via = rec.lastDetourVia || [];
            const plan = baseSystem.planLine(this.faction, {
                kind: line.kind,
                fromId: line.from,
                toId: line.to,
                via
            });
            if (plan && plan.ok) {
                const ordered = pickAffordableEndpointOrder(match, this.faction, endA, endB, plan.costs, via);
                if (ordered) {
                    this._markAct(`mend:${rec.key}`, simTimeMs);
                    this.stats.mendsIssued++;
                    commands.push({
                        type: COMMAND_TYPES.BUILD_LINE,
                        payload: { kind: line.kind, fromId: ordered.fromId, toId: ordered.toId, via: ordered.via, manual: false }
                    });
                }
            } else if (via.length > 0) {
                // Fall back to direct mend if the detour became blocked.
                rec.lastDetourVia = [];
            }
        }
    }

    _findVisibleEnemyNear(world, x, y, radiusPx, tileSize = DEFAULT_TILE_SIZE) {
        let best = null;
        let bestDist = radiusPx;
        for (const entity of world.entities) {
            if (!isAlive(entity)) continue;
            const owner = sideOf(entity);
            if (owner === null || !areSidesEnemies(this.faction, owner, world)) continue;
            const b = entity.getComponent(BuildingComponent);
            if (b?.buried) continue;
            const t = entity.getComponent(TransformComponent);
            if (!t) continue;
            const d = dist(t.x, t.y, x, y);
            if (d > bestDist) continue;
            const tx = Math.floor(t.x / tileSize);
            const ty = Math.floor(t.y / tileSize);
            if (this.visibilityGrid && !this.visibilityGrid.isTileVisible(this.faction, tx, ty)) continue;
            bestDist = d;
            best = entity;
        }
        return best;
    }

    _ensureBuildingForBase({ baseSystem, match, itemId, targetBase, towardPoint, anchorPoint, simTimeMs, commands }) {
        const yard = baseSystem.yardOf(this.faction);
        const tileSize = baseSystem.tileMap?.tileSize || DEFAULT_TILE_SIZE;
        // Never queue a duplicate hub while one is already constructing at the target base.
        if (!anchorPoint && targetBase) {
            const existingHere = buildingsNearBase(
                baseSystem.world,
                this.faction,
                targetBase,
                [itemId],
                tileSize,
                BASE_REACH_TILES,
                { includeConstructing: true }
            );
            if (existingHere.length > 0) return false;
        }
        // What joins bases may come from any headquarters, the rest only from the one of the target base
        const anywhere = !baseSystem.joinsBases || baseSystem.joinsBases(itemId);
        const madeThere = ({ payer = null }) => anywhere || payer === null || (targetBase?.depots ?? []).some(({ id }) => id === payer);
        const findSpot = (payer = null) => {
            let spot = findBuildingPlacementNearBase(baseSystem, this.faction, itemId, targetBase, {
                towardPoint,
                anchorPoint,
                yardId: payer,
                maxRadius: 16
            });
            if (!spot && targetBase) {
                const reachPx = BASE_REACH_TILES * tileSize;
                const centers = targetBase.depots?.length ? targetBase.depots : [baseCenter(targetBase)];
                for (const anchor of baseSystem.world?.entities || []) {
                    if (!isAlive(anchor)) continue;
                    const b = anchor.getComponent(BuildingComponent);
                    const t = anchor.getComponent(TransformComponent);
                    if (!b || b.constructing || !t || (b.playerId ?? b.faction) !== this.faction) continue;
                    if (!centers.some((c) => dist(t.x, t.y, c.x, c.y) <= reachPx)) continue;
                    spot = findBuildingPlacementNearBase(baseSystem, this.faction, itemId, targetBase, {
                        anchorPoint: { x: t.x, y: t.y },
                        yardId: payer,
                        maxRadius: 16
                    });
                    if (spot) break;
                }
            }
            return spot;
        };
        const readyIdx = yard.ready.findIndex((id, index) => id === itemId && madeThere(yard.readyEntries?.[index] ?? {}));
        if (readyIdx >= 0) {
            const payer = yard.readyEntries?.[readyIdx]?.payer ?? null;
            const placeKey = `place:${itemId}`;
            if (!this._canAct(placeKey, simTimeMs)) return false;
            const spot = findSpot(payer);
            if (spot) {
                this._markAct(placeKey, simTimeMs);
                commands.push({
                    type: COMMAND_TYPES.PLACE_BUILDING,
                    payload: { buildingType: itemId, x: spot.x, y: spot.y, tileX: spot.tx, tileY: spot.ty, ...(payer !== null && { buildingId: payer }) }
                });
                return true;
            }
            return false;
        }

        const alreadyQueued = [...yard.queue.items, ...(yard.sites ?? [])].some((item) => item.itemId === itemId && madeThere(item));
        if (alreadyQueued) return false;

        const option = baseSystem.optionsOf(this.faction).find((opt) => opt.id === itemId);
        if (!option || !option.unlocked) return false;

        const def = baseSystem.buildingDefs.get(itemId);
        if (!def) return false;
        const payingYard = pickPayingYard(baseSystem.world, match, baseSystem, this.faction, def.costs, targetBase, !anywhere);
        if (!payingYard) return false;

        const noBuildKey = `nobuild:${itemId}:${targetBase?.id ?? "relay"}`;
        if (!this._canAct(noBuildKey, simTimeMs)) return false;
        if (!findSpot(payingYard.id)) {
            this._markAct(noBuildKey, simTimeMs);
            return false;
        }

        const buildKey = `build:${itemId}:${targetBase?.id ?? "any"}`;
        if (!this._canAct(buildKey, simTimeMs)) return false;
        this._markAct(buildKey, simTimeMs);
        commands.push({
            type: COMMAND_TYPES.BUILD,
            payload: { itemId, category: "building", buildingId: payingYard.id }
        });
        return true;
    }

    _tryBuildLineBetween({ match, baseSystem, primaryKind, fallbackKind, entityA, entityB, simTimeMs, commands }) {
        const candidates = [primaryKind, fallbackKind].filter(Boolean);
        for (const kind of candidates) {
            const missing = baseSystem.rules.lines?.[kind] ? baseSystem.missingForLine(this.faction, kind) : ["missing"];
            if (missing.length > 0) continue;
            const plan = baseSystem.planLine(this.faction, { kind, fromId: entityA.id, toId: entityB.id, via: [] });
            if (!plan || !plan.ok) continue;

            const key = `lay:${kind}:${Math.min(entityA.id, entityB.id)}:${Math.max(entityA.id, entityB.id)}`;
            if (!this._canAct(key, simTimeMs)) return true;

            const ordered = pickAffordableEndpointOrder(match, this.faction, entityA, entityB, plan.costs, []);
            if (!ordered) return false;

            this._markAct(key, simTimeMs);
            commands.push({
                type: COMMAND_TYPES.BUILD_LINE,
                payload: { kind, fromId: ordered.fromId, toId: ordered.toId, via: [], manual: false }
            });
            return true;
        }
        return false;
    }

    _stepBaseLinkOrder({ world, match, baseSystem, powerSystem, existingLines, simTimeMs, commands }) {
        const bases = basesOf(match, this.faction);
        if (bases.length < 2) return;
        const { tileSize } = baseSystem.tileMap;
        const rules = baseSystem.rules;
        const lenMult = upgradeEffects(match, this.faction, rules).length || 1;
        const maxPowerTiles = (rules.lines?.["power-line"]?.maxTiles || 60) * lenMult;

        const hubBase = bases[0];
        const hubPos = baseCenter(hubBase);

        for (let i = 1; i < bases.length; i++) {
            const targetBase = bases[i];
            const targetPos = baseCenter(targetBase);

            // Stage 1: Power (`power-line` / `sea-cable`)
            const hubSubs = buildingsNearBase(world, this.faction, hubBase, ["substation"], tileSize);
            const targetSubs = buildingsNearBase(world, this.faction, targetBase, ["substation"], tileSize);
            const powerLinked = entitiesArePowerLinked(
                world,
                powerSystem,
                this.faction,
                hubSubs.map((e) => e.id),
                targetSubs.map((e) => e.id)
            );
            if (powerLinked && this.stats.powerLinkedAtMs === null) {
                this.stats.powerLinkedAtMs = Math.round(simTimeMs);
            }

            if (!powerLinked) {
                const powerLineExists = existingLines.some((l) =>
                    lineConnectsSets(l, new Set(["power-line", "sea-cable"]), hubSubs.map((e) => e.id), targetSubs.map((e) => e.id))
                );
                if (powerLineExists) continue;

                if (hubSubs.length === 0) {
                    this._ensureBuildingForBase({ baseSystem, match, itemId: "substation", targetBase: hubBase, towardPoint: targetPos, simTimeMs, commands });
                    continue;
                }
                if (targetSubs.length === 0) {
                    this._ensureBuildingForBase({ baseSystem, match, itemId: "substation", targetBase, towardPoint: hubPos, simTimeMs, commands });
                    continue;
                }

                const subA = hubSubs[0];
                const subB = targetSubs[0];
                const posA = subA.getComponent(TransformComponent);
                const posB = subB.getComponent(TransformComponent);
                const spanTiles = dist(posA.x, posA.y, posB.x, posB.y) / tileSize;
                if (spanTiles > maxPowerTiles - 2) {
                    // Place an intermediate relay substation within line reach of hubSub.
                    const stepTiles = Math.min(maxPowerTiles - 8, spanTiles / 2);
                    const ux = (posB.x - posA.x) / (spanTiles * tileSize || 1);
                    const uy = (posB.y - posA.y) / (spanTiles * tileSize || 1);
                    const relayAnchor = { x: posA.x + ux * stepTiles * tileSize, y: posA.y + uy * stepTiles * tileSize };
                    const existingRelays = [...world.entities].filter((e) => {
                        if (!isAlive(e)) return false;
                        const b = e.getComponent(BuildingComponent);
                        if (!b || (b.playerId ?? b.faction) !== this.faction || b.constructing || b.buildingType !== "substation") return false;
                        if (e.id === subA.id || e.id === subB.id) return false;
                        const p = e.getComponent(TransformComponent);
                        return p && dist(p.x, p.y, posA.x, posA.y) / tileSize <= maxPowerTiles - 2;
                    }).sort((a, b) => a.id - b.id);
                    if (existingRelays.length === 0) {
                        this._ensureBuildingForBase({ baseSystem, match, itemId: "substation", targetBase: hubBase, anchorPoint: relayAnchor, towardPoint: posB, simTimeMs, commands });
                    } else {
                        const relay = existingRelays[0];
                        if (!entitiesArePowerLinked(world, powerSystem, this.faction, [subA.id], [relay.id])) {
                            this._tryBuildLineBetween({ world, match, baseSystem, primaryKind: "power-line", fallbackKind: "sea-cable", entityA: subA, entityB: relay, simTimeMs, commands });
                        } else if (!entitiesArePowerLinked(world, powerSystem, this.faction, [relay.id], [subB.id])) {
                            this._tryBuildLineBetween({ world, match, baseSystem, primaryKind: "power-line", fallbackKind: "sea-cable", entityA: relay, entityB: subB, simTimeMs, commands });
                        }
                    }
                } else {
                    this._tryBuildLineBetween({
                        world, match, baseSystem, primaryKind: "power-line", fallbackKind: "sea-cable",
                        entityA: subA, entityB: subB, simTimeMs, commands
                    });
                }
                continue;
            }

            // Stage 2: Diesel (`pipeline` / `sea-pipe`) — only after power stands
            const hubDepots = buildingsNearBase(world, this.faction, hubBase, DEPOT_TYPES, tileSize);
            const targetDepots = buildingsNearBase(world, this.faction, targetBase, DEPOT_TYPES, tileSize);
            const pipeKinds = new Set(["pipeline", "sea-pipe"]);
            const pipeLine = existingLines.find((l) =>
                lineConnectsSets(l, pipeKinds, hubDepots.map((e) => e.id), targetDepots.map((e) => e.id))
            );
            const dieselLinked = Boolean(pipeLine && pipeLine.stands);
            if (dieselLinked && this.stats.pipelineLinkedAtMs === null) {
                this.stats.pipelineLinkedAtMs = Math.round(simTimeMs);
            }

            if (!dieselLinked) {
                if (pipeLine) continue; // Handled by cut/mend loop
                if (baseSystem.missingForLine(this.faction, "pipeline").includes("refinery")) {
                    this._ensureBuildingForBase({ baseSystem, match, itemId: "refinery", targetBase: hubBase, towardPoint: targetPos, simTimeMs, commands });
                    continue;
                }
                const depotA = hubDepots.find((e) => e.getComponent(BuildingComponent).buildingType === "refinery") || hubDepots[0];
                const depotB = targetDepots.find((e) => e.getComponent(BuildingComponent).buildingType === "refinery") || targetDepots[0];
                if (depotA && depotB) {
                    this._tryBuildLineBetween({
                        world, match, baseSystem, primaryKind: "pipeline", fallbackKind: "sea-pipe",
                        entityA: depotA, entityB: depotB, simTimeMs, commands
                    });
                }
                continue;
            }

            // Stage 3: Rail (`railway`) — only after power AND diesel stand
            const hubStations = buildingsNearBase(world, this.faction, hubBase, ["rail-station"], tileSize);
            const targetStations = buildingsNearBase(world, this.faction, targetBase, ["rail-station"], tileSize);
            const railLine = existingLines.find((l) =>
                lineConnectsSets(l, new Set(["railway"]), hubStations.map((e) => e.id), targetStations.map((e) => e.id))
            );
            const railLinked = Boolean(railLine && railLine.stands);
            if (railLinked && this.stats.railwayLinkedAtMs === null) {
                this.stats.railwayLinkedAtMs = Math.round(simTimeMs);
            }

            if (!railLinked) {
                if (railLine) continue; // Handled by cut/mend loop
                if (hubStations.length === 0) {
                    this._ensureBuildingForBase({ baseSystem, match, itemId: "rail-station", targetBase: hubBase, towardPoint: targetPos, simTimeMs, commands });
                    continue;
                }
                if (targetStations.length === 0) {
                    this._ensureBuildingForBase({ baseSystem, match, itemId: "rail-station", targetBase, towardPoint: hubPos, simTimeMs, commands });
                    continue;
                }
                this._tryBuildLineBetween({
                    world, match, baseSystem, primaryKind: "railway", fallbackKind: null,
                    entityA: hubStations[0], entityB: targetStations[0], simTimeMs, commands
                });
            }
        }
    }

    _assignLineGuards({ world, existingLines, tileSize, busyDefenderIds, busyMenderIds, simTimeMs, commands }) {
        if (this.maxGuardsPerLine <= 0 || !existingLines || existingLines.length === 0) return;
        const standingKeys = new Set(existingLines.filter((l) => l.stands).map((l) => lineKey(l)));
        for (const key of this.lineGuards.keys()) {
            if (!standingKeys.has(key)) this.lineGuards.delete(key);
        }

        const alreadyAssigned = new Set();
        for (const [key, ids] of this.lineGuards.entries()) {
            const kept = ids.filter((id) => {
                const e = world.getEntityById(id);
                return isAlive(e) && !busyDefenderIds.has(id) && !busyMenderIds.has(id);
            });
            this.lineGuards.set(key, kept);
            for (const id of kept) alreadyAssigned.add(id);
        }

        const freeCombat = [...world.entities].filter((e) => {
            if (!isAlive(e)) return false;
            const unit = e.getComponent(UnitComponent);
            const combat = e.getComponent(CombatComponent);
            const move = e.getComponent(MovementComponent);
            if (!unit || !combat || !move || (unit.playerId ?? unit.faction) !== this.faction) return false;
            if (busyDefenderIds.has(e.id) || busyMenderIds.has(e.id) || alreadyAssigned.has(e.id)) return false;
            const cmd = e.getComponent(CommandComponent)?.currentCommand;
            return !cmd || cmd === "guard" || cmd === "stop";
        }).sort((a, b) => a.id - b.id);

        for (const line of existingLines) {
            if (!line.stands || line.tiles.length === 0) continue;
            const span = lineSpanTiles(world, line, tileSize);
            if (span < this.longLineTiles) continue;
            const key = lineKey(line);
            const desired = Math.min(this.maxGuardsPerLine, span >= 60 ? 2 : 1);
            const current = this.lineGuards.get(key) || [];
            if (current.length >= desired) continue;

            for (let slot = current.length; slot < desired; slot++) {
                if (freeCombat.length === 0) break;
                const tileIndex = Math.min(line.tiles.length - 1, Math.floor(((slot + 1) / (desired + 1)) * line.tiles.length));
                const [tx, ty] = line.tiles[tileIndex];
                const gx = (tx + 0.5) * tileSize;
                const gy = (ty + 0.5) * tileSize;

                // Pick closest free combat unit.
                freeCombat.sort((a, b) => {
                    const ta = a.getComponent(TransformComponent);
                    const tb = b.getComponent(TransformComponent);
                    const d = dist(ta.x, ta.y, gx, gy) - dist(tb.x, tb.y, gx, gy);
                    return Math.abs(d) > 1e-6 ? d : a.id - b.id;
                });
                const guard = freeCombat.shift();
                current.push(guard.id);
                alreadyAssigned.add(guard.id);
                this.lineGuards.set(key, current);
                if (this._canAct(`guard:${key}:${guard.id}`, simTimeMs, 4000)) {
                    this._markAct(`guard:${key}:${guard.id}`, simTimeMs);
                    this.stats.guardOrdersIssued++;
                    commands.push({
                        type: COMMAND_TYPES.PATROL,
                        payload: { entityIds: [guard.id], x: gx, y: gy }
                    });
                }
            }
        }
    }

    _raidSeenRivalLines({ world, busyDefenderIds, busyMenderIds, simTimeMs, commands }) {
        const seenPosts = this.getSeenEnemyPosts();
        if (seenPosts.length === 0) return;

        const guardIds = new Set();
        for (const ids of this.lineGuards.values()) {
            for (const id of ids) guardIds.add(id);
        }

        const raiders = [...world.entities].filter((e) => {
            if (!isAlive(e)) return false;
            const unit = e.getComponent(UnitComponent);
            const combat = e.getComponent(CombatComponent);
            const move = e.getComponent(MovementComponent);
            if (!unit || !combat || !move || (unit.playerId ?? unit.faction) !== this.faction) return false;
            if (busyDefenderIds.has(e.id) || busyMenderIds.has(e.id) || guardIds.has(e.id)) return false;
            const cmd = e.getComponent(CommandComponent);
            // Don't pull units already attacking an enemy line post.
            if (cmd?.currentCommand === "attack" && this.seenEnemyPosts.has(cmd.commandTarget?.targetId)) {
                return false;
            }
            return true;
        }).sort((a, b) => a.id - b.id);

        if (raiders.length === 0) return;

        const raiderPos = raiders[0].getComponent(TransformComponent);
        const sortedTargets = [...seenPosts].sort((a, b) => {
            const pDiff = (RIVAL_LINE_PRIORITY[b.kind] || 0) - (RIVAL_LINE_PRIORITY[a.kind] || 0);
            if (pDiff !== 0) return pDiff;
            const dDiff = dist(raiderPos.x, raiderPos.y, a.x, a.y) - dist(raiderPos.x, raiderPos.y, b.x, b.y);
            if (Math.abs(dDiff) > 1e-6) return dDiff;
            return a.id - b.id;
        });
        const target = sortedTargets[0];
        if (!this._canAct(`raid:${target.id}`, simTimeMs, 3000)) return;

        this._markAct(`raid:${target.id}`, simTimeMs);
        this.stats.rivalLineAttacksIssued++;
        commands.push({
            type: COMMAND_TYPES.ATTACK,
            payload: { entityIds: raiders.map((r) => r.id), targetId: target.id }
        });
    }

    /**
     * Advance multi-base logistics, mending, guarding, and fog-honest rival
     * line raiding for one simulation decision pass.
     */
    update({
        world,
        match,
        baseSystem,
        powerSystem = null,
        transportSystem = null,
        visibilityGrid = null,
        simTimeMs = Number(world?.simTimeMs) || 0,
        busyDefenderIds = new Set()
    } = {}) {
        const commands = [];
        if (!world || !match || !baseSystem || !baseSystem.tileMap) {
            return { commands, seenEnemyPosts: [] };
        }
        const { tileMap } = baseSystem;
        const { tileSize } = tileMap;
        const defenders = busyDefenderIds instanceof Set ? busyDefenderIds : new Set(busyDefenderIds || []);
        const busyMenderIds = new Set();

        // 1. Update fog-of-war honestly from our own active entities (reusing caller grid when provided).
        if (visibilityGrid) this.visibilityGrid = visibilityGrid;
        else this._syncVisibility(world, tileMap);
        this._scanRivalLinePosts(world, tileMap, simTimeMs);

        // 2. Track existing lines (healthy vs broken).
        const existingLines = linesOf(world, this.faction);
        for (const line of existingLines) {
            const rec = this._getOrCreateCorridor(line);
            if (line.stands) {
                rec.lastTiles = line.tiles.map(([x, y]) => [x, y]);
                rec.lastKnownStands = true;
                rec.cutNoticed = false;
                rec.cutEventActive = false;
                rec.cutTile = null;
                rec.assignedMenderId = null;
                rec.noticedAtMs = null;
                rec.lastPressureCheckMs = simTimeMs;
            } else {
                this._processBrokenLine({
                    world, match, baseSystem, powerSystem, transportSystem, line,
                    simTimeMs, busyDefenderIds: defenders, busyMenderIds, commands
                });
            }
        }

        // 3. Link secondary bases strictly: power -> diesel -> rail.
        this._stepBaseLinkOrder({ world, match, baseSystem, powerSystem, existingLines, simTimeMs, commands });

        // 4. Guard/patrol long standing lines.
        this._assignLineGuards({ world, existingLines, tileSize, busyDefenderIds: defenders, busyMenderIds, simTimeMs, commands });

        // 5. Raid rival line posts that have honestly been seen.
        this._raidSeenRivalLines({ world, busyDefenderIds: defenders, busyMenderIds, simTimeMs, commands });

        return {
            commands,
            seenEnemyPosts: this.getSeenEnemyPosts(),
            stats: { ...this.stats }
        };
    }

    reset() {
        this.visibilityGrid = null;
        this.corridors.clear();
        this.seenEnemyPosts.clear();
        this.lineGuards.clear();
        this.lastActionMs.clear();
    }
}

/**
 * Behaviour-tree leaf node connecting `LineNetworkController` to AI01's
 * Blackboard and player-identical `CommandSystem.enqueue()`.
 */
export class LineNetworkActionNode extends TreeNode {
    constructor(controller, name = "LineNetworkAction") {
        super(name);
        this.controller = controller;
    }

    tick(_dtMs, context) {
        if (!context || !context.commandSystem || !context.blackboard || !this.controller) {
            return NodeStatus.FAILURE;
        }
        const bb = context.blackboard;
        const result = this.controller.update({
            world: context.world,
            match: context.match,
            baseSystem: bb.get("baseSystem", null),
            powerSystem: bb.get("powerSystem", null),
            transportSystem: bb.get("transportSystem", null),
            simTimeMs: bb.get("simTimeMs", Number(context.world?.simTimeMs) || 0),
            busyDefenderIds: bb.get("recalledDefenderIds", [])
        });
        bb.set("seenEnemyLinePosts", result.seenEnemyPosts);
        if (result.commands.length === 0) return NodeStatus.FAILURE;

        let issuedAny = false;
        for (const cmd of result.commands) {
            if (context.issueCommand(cmd.type, cmd.payload)) issuedAny = true;
        }
        return issuedAny ? NodeStatus.SUCCESS : NodeStatus.FAILURE;
    }
}

/** Convenience factory matching AI01/AI02/AI04/AI05/AI06/AI09 style. */
export function createLineNetworkNode(controller) {
    return new LineNetworkActionNode(controller);
}
