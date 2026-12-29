/**
 * Expansion base site selection for AI41.
 *
 * Ensures secondary HQs unpack at least `minFromBaseTiles` (default 26 >
 * `BASE_REACH_TILES` = 20) from every existing friendly depot so
 * `BaseStockSystem` registers a distinct second base that `LineNetworkController`
 * (AI10) links via power, pipeline, and rail.
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random.
 */

import { MovementComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { ResourceNodeComponent } from "../../ecs/ResourceComponents.js";
import { isSeamPocketOccupied } from "../../ecs/economy/MobileMineSystem.js";
import { isFiniteStripMineSite } from "../../map/stripMines.js";

const DEFAULT_NEAR_RADIUS_TILES = 36;
const DEFAULT_MIN_FROM_BASE_TILES = 26;
const DEFAULT_MAX_FROM_BASE_TILES = 95;
const ENEMY_DANGER_TILES = 28;
const CRYSTAL_CLUSTER_TILES = 8;

function depotPoints(bases) {
    const pts = [];
    for (const base of bases || []) {
        for (const d of base?.depots || []) {
            if (Number.isFinite(d?.x) && Number.isFinite(d?.y)) pts.push({ x: d.x, y: d.y });
        }
    }
    return pts;
}

function minDistTiles(x, y, points, tileSize) {
    if (points.length === 0) return Infinity;
    let best = Infinity;
    for (const p of points) {
        const d = Math.hypot(x - p.x, y - p.y) / tileSize;
        if (d < best) best = d;
    }
    return best;
}

function freePocketsOf(world, site) {
    const seen = new Set();
    let count = 0;
    for (const seam of site?.seamTiles || []) {
        if (isFiniteStripMineSite(site, seam) && (seam.depleted || seam.amount <= 0)) continue;
        const pocketId = seam.pocketId ?? site.pocketId ?? `${site.id}:${seam.x},${seam.y}`;
        if (seen.has(pocketId)) continue;
        seen.add(pocketId);
        if (!isSeamPocketOccupied(world, site.id, pocketId)) count++;
    }
    return count;
}

function pitCenterTile(site) {
    const seams = site?.seamTiles || [];
    if (seams.length === 0) return null;
    let sx = 0;
    let sy = 0;
    for (const seam of seams) {
        sx += seam.x;
        sy += seam.y;
    }
    return { tx: Math.round(sx / seams.length), ty: Math.round(sy / seams.length) };
}

/**
 * True iff any non-depleted, unoccupied strip-mine pocket lies within
 * `nearRadiusTiles` of any depot in `bases`.
 */
export function hasNearFreeSeam(world, stripMines, bases, tileSize, nearRadiusTiles = DEFAULT_NEAR_RADIUS_TILES) {
    const depots = depotPoints(bases);
    if (depots.length === 0) return false;
    for (const site of stripMines || []) {
        for (const seam of site?.seamTiles || []) {
            if (isFiniteStripMineSite(site, seam) && (seam.depleted || seam.amount <= 0)) continue;
            const pocketId = seam.pocketId ?? site.pocketId ?? `${site.id}:${seam.x},${seam.y}`;
            if (isSeamPocketOccupied(world, site.id, pocketId)) continue;
            const x = (seam.x + 0.5) * tileSize;
            const y = (seam.y + 0.5) * tileSize;
            if (minDistTiles(x, y, depots, tileSize) <= nearRadiusTiles) return true;
        }
    }
    return false;
}

function collectCrystalClusters(world, tileSize) {
    const nodes = [];
    for (const entity of world?.entities || []) {
        if (!entity?.active || entity.destroyed) continue;
        const node = entity.getComponent(ResourceNodeComponent);
        if (!node || node.resourceType !== "crystal" || node.depleted) continue;
        const tr = entity.getComponent(TransformComponent);
        if (!tr) continue;
        nodes.push({ x: tr.x, y: tr.y, amount: Number(node.amount) || 100 });
    }
    const clusters = [];
    const used = new Uint8Array(nodes.length);
    for (let i = 0; i < nodes.length; i++) {
        if (used[i]) continue;
        used[i] = 1;
        let sx = nodes[i].x;
        let sy = nodes[i].y;
        let count = 1;
        let total = nodes[i].amount;
        for (let j = i + 1; j < nodes.length; j++) {
            if (used[j]) continue;
            if (Math.hypot(nodes[j].x - nodes[i].x, nodes[j].y - nodes[i].y) <= CRYSTAL_CLUSTER_TILES * tileSize) {
                used[j] = 1;
                sx += nodes[j].x;
                sy += nodes[j].y;
                count++;
                total += nodes[j].amount;
            }
        }
        const x = sx / count;
        const y = sy / count;
        clusters.push({
            kind: "crystal",
            tx: Math.round(x / tileSize),
            ty: Math.round(y / tileSize),
            x,
            y,
            richness: count * 2 + total / 400
        });
    }
    return clusters;
}

/**
 * Find the best expansion HQ spot near an unclaimed strip-mine pit or crystal
 * cluster at least `minFromBaseTiles` away from all existing friendly depots.
 * If `builderEntity` is omitted, probes reachability from `bases[0].depots[0]`.
 */
export function findExpansionTarget({
    world,
    tileMap,
    stripMines = [],
    bases = [],
    enemyStart = null,
    side,
    nav = null,
    builderEntity = null,
    minFromBaseTiles = DEFAULT_MIN_FROM_BASE_TILES,
    maxFromBaseTiles = DEFAULT_MAX_FROM_BASE_TILES,
    excludedSites = null,
    findUnpackSpot
}) {
    if (!world || !tileMap || typeof findUnpackSpot !== "function") return null;
    const tileSize = tileMap.tileSize || 48;
    const depots = depotPoints(bases);
    const probeEntity = builderEntity || (depots.length > 0 ? {
        id: -1,
        destroyed: false,
        getComponent: (Comp) => {
            if (Comp === TransformComponent) return { x: depots[0].x, y: depots[0].y };
            if (Comp === MovementComponent) return { movementClass: "tracked", navWidth: 3 };
            if (Comp === UnitComponent) return { unitType: "builder", isBuilder: true, playerId: side, faction: side };
            return null;
        }
    } : null);
    if (!probeEntity) return null;
    const minDistPx = minFromBaseTiles * tileSize;
    const candidates = [];

    const crystals = collectCrystalClusters(world, tileSize);
    const mineHubs = [];

    for (const site of stripMines || []) {
        const freePockets = freePocketsOf(world, site);
        if (freePockets <= 0) continue;
        const center = pitCenterTile(site);
        if (!center) continue;
        const x = (center.tx + 0.5) * tileSize;
        const y = (center.ty + 0.5) * tileSize;
        const dOwn = minDistTiles(x, y, depots, tileSize);
        if (dOwn < minFromBaseTiles || dOwn > maxFromBaseTiles) continue;
        mineHubs.push({ x, y, tx: center.tx, ty: center.ty });
        candidates.push({
            kind: "seam",
            tx: center.tx,
            ty: center.ty,
            x,
            y,
            dOwn,
            richness: freePockets * 8
        });
    }

    for (const cluster of crystals) {
        const dOwn = minDistTiles(cluster.x, cluster.y, depots, tileSize);
        if (dOwn < minFromBaseTiles || dOwn > maxFromBaseTiles) continue;
        candidates.push({
            kind: "crystal",
            tx: cluster.tx,
            ty: cluster.ty,
            x: cluster.x,
            y: cluster.y,
            dOwn,
            richness: cluster.richness
        });
    }

    if (candidates.length === 0) return null;

    const scored = candidates.map((c) => {
        let score = c.richness - 0.6 * c.dOwn;
        // Bonus for complementary nearby resource hub.
        if (c.kind === "seam" && crystals.some((cr) => Math.hypot(cr.x - c.x, cr.y - c.y) <= 22 * tileSize)) {
            score += 10;
        } else if (c.kind === "crystal" && mineHubs.some((mh) => Math.hypot(mh.x - c.x, mh.y - c.y) <= 22 * tileSize)) {
            score += 10;
        }
        if (enemyStart && Number.isFinite(enemyStart.x) && Number.isFinite(enemyStart.y)) {
            const dEnemy = Math.hypot(c.x - enemyStart.x, c.y - enemyStart.y) / tileSize;
            if (dEnemy < ENEMY_DANGER_TILES) score -= 50;
            else if (dEnemy > c.dOwn) score += 8;
        }
        return { ...c, score };
    }).sort((a, b) => (
        Math.abs(b.score - a.score) > 1e-6
            ? b.score - a.score
            : (a.ty - b.ty || a.tx - b.tx)
    ));

    const minDistFromPoints = depots.map((p) => ({ x: p.x, y: p.y, minTiles: minFromBaseTiles }));
    for (const cand of scored.slice(0, 6)) {
        const spot = findUnpackSpot(probeEntity, tileMap, {
            world,
            playerId: side,
            nav,
            excludedSites,
            anchorTx: cand.tx,
            anchorTy: cand.ty,
            maxRadius: 18,
            minDistFromPoints
        });
        if (!spot) continue;
        // Double-check chosen spot stays strictly beyond base merging distance.
        if (minDistPx > 0 && depots.some((d) => Math.hypot(spot.x - d.x, spot.y - d.y) < minDistPx)) continue;
        return {
            cx: spot.cx,
            cy: spot.cy,
            x: spot.x,
            y: spot.y,
            resourceX: cand.x,
            resourceY: cand.y,
            kind: cand.kind
        };
    }
    return null;
}
