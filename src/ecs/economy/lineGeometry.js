/**
 * Pure deterministic geometry for railway curves, station portal entries,
 * pipeline elbow fillets, and overhead power-line wire attachment points
 * (B32, shared with EC70).
 *
 * No DOM, PIXI, wall-clock timers, or Math.random so simulation (TransportSystem)
 * and rendering (lineArt.js / BaseControls.js) agree on the exact same curves.
 */

import { BuildingComponent, TransformComponent } from "../Component.js";
import { coveredIdOf, roleOf } from "../../data/capabilities.js";
import { matchSpriteIds } from "../../data/gameData.js";

const DEFAULT_TILE_SIZE = 48;

/** Default curve fillet radii in tiles. */
export const LINE_FILLET_TILES = Object.freeze({
    railway: 2.15,
    pipeline: 0.5,
    "sea-pipe": 0.65
});

/**
 * The insulators of each side's drawn substation at 48 px tile scale: the outer two
 * hang `halfSpan` left and right of the middle, `yOffset` above the ground point (B49).
 */
export const SUBSTATION_GANTRY_OFFSETS = Object.freeze({
    factionA: Object.freeze({ yOffset: -56, halfSpan: 22 }),
    factionB: Object.freeze({ yOffset: -42, halfSpan: 19 }),
    factionC: Object.freeze({ yOffset: -57, halfSpan: 22 }),
    default: Object.freeze({ yOffset: -56, halfSpan: 22 })
});

/** Where wires hang on a pylon: the tips of its cross-arm at 48 px tile scale (GA-B23 / GB-B23 / GC-B23). */
export const PYLON_WIRE_DEFAULTS = Object.freeze({
    yOffset: -20,
    halfSpan: 11,
    halfDepth: 4
});

function normalizeVec(dx, dy) {
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return { x: 1, y: 0, len: 0 };
    return { x: dx / len, y: dy / len, len };
}

function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

/** True if `entity` represents a railway station (shared `rail-station`, faction variant, or `container-quay`). */
export function isRailStationEntity(entity, buildingDefs = null) {
    const b = entity?.getComponent?.(BuildingComponent);
    if (!b) return false;
    if (b.buildingType === "rail-station" || b.buildingType === "container-quay") return true;
    const role = roleOf(b.buildingType, buildingDefs, b.faction, "buildings");
    if (role === "rail-station" || role === "container-quay") return true;
    const def = buildingDefs instanceof Map ? buildingDefs.get(b.buildingType) : buildingDefs?.[b.buildingType];
    const covered = coveredIdOf(def ?? { id: b.buildingType }, b.faction, "buildings");
    return covered === "rail-station" || covered === "container-quay";
}

/**
 * Compute the station track-bed berth, outer portal, and optional exterior
 * curve-approach waypoint facing `neighborPoint`.
 *
 * For standard horizontal 3x2 stations (`a/b/c-rail-station`), rails lie at
 * `y + 14 px` (scaled by `tileSize / 48`) with open ends on West and East.
 */
export function stationPortalFor(stationEntity, neighborPoint, tileSize = DEFAULT_TILE_SIZE, buildingDefs = null) {
    const tr = stationEntity?.getComponent?.(TransformComponent);
    const b = stationEntity?.getComponent?.(BuildingComponent);
    if (!tr || !b || !isRailStationEntity(stationEntity, buildingDefs)) return null;

    const scale = tileSize / DEFAULT_TILE_SIZE;
    const fw = b.footprintWidth || 3 * tileSize;
    const fh = b.footprintHeight || 2 * tileSize;
    const span = stationEntity._partSpan || null;
    const target = neighborPoint || { x: tr.x + tileSize, y: tr.y };

    // Container quay (NV17): enter cleanly from the landward rail spur.
    if (b.buildingType === "container-quay") {
        const facing = Number.isInteger(b.coastalFacing) ? b.coastalFacing : 2;
        if (facing === 0 || facing === 2) {
            const landDirY = facing === 2 ? -1 : 1;
            const spurY = tr.y + landDirY * (fh / 2 - 0.8 * tileSize);
            const dirX = target.x >= tr.x ? 1 : -1;
            const portal = { x: tr.x + dirX * (fw / 2), y: spurY, tx: dirX, ty: 0 };
            const berth = { x: tr.x, y: spurY };
            return { berth, portal, approach: null, axis: "horizontal" };
        }
        const landDirX = facing === 1 ? -1 : 1;
        const spurX = tr.x + landDirX * (fw / 2 - 0.8 * tileSize);
        const dirY = target.y >= tr.y ? 1 : -1;
        const portal = { x: spurX, y: tr.y + dirY * (fh / 2), tx: 0, ty: dirY };
        const berth = { x: spurX, y: tr.y };
        return { berth, portal, approach: null, axis: "vertical" };
    }

    if ((span?.axis === "vertical") || (!span && fh > fw)) {
        // Vertical 2x3 station (or extended vertical platform chain): track runs N-S along the centerline
        const dirY = target.y >= tr.y ? 1 : -1;
        const bedX = tr.x;
        const minY = span ? span.minY : tr.y - fh / 2;
        const maxY = span ? span.maxY : tr.y + fh / 2;
        const portal = { x: bedX, y: dirY > 0 ? maxY : minY, tx: 0, ty: dirY };
        const berth = { x: bedX, y: (dirY > 0 ? minY : maxY) + dirY * 1.15 * tileSize };
        const offAxis = Math.abs(target.x - bedX) > 0.65 * tileSize;
        const behind = (target.y - portal.y) * dirY < tileSize;
        const approach = offAxis && behind
            ? {
                x: bedX + Math.sign(target.x - bedX || 1) * 0.85 * tileSize,
                y: portal.y + dirY * 1.65 * tileSize
            }
            : null;
        return { berth, portal, approach, axis: "vertical" };
    }

    // Standard horizontal 3x2 station (`trackZ = 0.54` -> +14 px screen Y), extended by `platform-piece`s
    const dirX = target.x >= tr.x ? 1 : -1;
    const bedY = tr.y + 14 * scale;
    const minX = span ? span.minX : tr.x - fw / 2;
    const maxX = span ? span.maxX : tr.x + fw / 2;
    const portal = { x: dirX > 0 ? maxX : minX, y: bedY, tx: dirX, ty: 0 };
    const berth = { x: (dirX > 0 ? minX : maxX) + dirX * 1.15 * tileSize, y: bedY };
    const offAxis = Math.abs(target.y - bedY) > 0.65 * tileSize;
    const behind = (target.x - portal.x) * dirX < tileSize;
    const approach = offAxis && behind
        ? {
            x: portal.x + dirX * 1.65 * tileSize,
            y: bedY + Math.sign(target.y - bedY || 1) * 0.85 * tileSize
        }
        : null;
    return { berth, portal, approach, axis: "horizontal" };
}

/** Drop consecutive points closer than `eps` px. */
function dedupePoints(points, eps = 0.5) {
    const out = [];
    for (const p of points || []) {
        if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
        const prev = out[out.length - 1];
        if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) >= eps) {
            out.push({ x: p.x, y: p.y });
        }
    }
    return out;
}

/**
 * Sample a cubic Bezier segment `p0, p1, p2, p3` (excluding duplicate `p0` if
 * `skipFirst` is true) into evenly spaced `{ x, y }` points.
 */
function sampleCubic(p0, p1, p2, p3, stepPx, skipFirst) {
    const approxLen = (
        Math.hypot(p1.x - p0.x, p1.y - p0.y)
        + Math.hypot(p2.x - p1.x, p2.y - p1.y)
        + Math.hypot(p3.x - p2.x, p3.y - p2.y)
    );
    const steps = Math.max(4, Math.ceil(approxLen / Math.max(2, stepPx)));
    const out = [];
    for (let i = skipFirst ? 1 : 0; i <= steps; i++) {
        const t = i / steps;
        const u = 1 - t;
        const x = u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x;
        const y = u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y;
        out.push({ x, y });
    }
    return out;
}

function sampleSegment(a, b, stepPx, skipFirst) {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(len / Math.max(4, stepPx)));
    const out = [];
    for (let i = skipFirst ? 1 : 0; i <= steps; i++) {
        const t = i / steps;
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
    return out;
}

/** Collapse near-collinear interior vertices along a polyline so corners keep wide curve room. */
function simplifyCollinear(points, tolerancePx = 3) {
    if (points.length <= 2) return points;
    const out = [points[0]];
    for (let i = 1; i < points.length - 1; i++) {
        const prev = out[out.length - 1];
        const cur = points[i];
        const next = points[i + 1];
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        const len = Math.hypot(dx, dy);
        if (len < 1e-3) continue;
        const perp = Math.abs((cur.x - prev.x) * dy - (cur.y - prev.y) * dx) / len;
        if (perp > tolerancePx) out.push(cur);
    }
    out.push(points[points.length - 1]);
    return out;
}

/** Attach cumulative arc length `s`, tangent `angle`, and unit left-hand normal `(nx, ny)`. */
export function annotatePathSamples(rawPoints) {
    const pts = dedupePoints(rawPoints, 0.25);
    if (pts.length === 0) return [];
    if (pts.length === 1) return [{ x: pts[0].x, y: pts[0].y, nx: 0, ny: 1, angle: 0, s: 0 }];

    const samples = [];
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
        if (i > 0) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const v = normalizeVec(next.x - prev.x, next.y - prev.y);
        const angle = Math.atan2(v.y, v.x);
        samples.push({
            x: pts[i].x,
            y: pts[i].y,
            nx: -v.y,
            ny: v.x,
            angle,
            s
        });
    }
    return samples;
}

/** Strip sample metadata down to plain `{ x, y }` points for TransportSystem / hit-testing. */
export function pointsFromSamples(samples) {
    return (samples || []).map(({ x, y }) => ({ x, y }));
}

/**
 * Sample a smooth tangent-continuous curve through world-pixel control points.
 * Uses circular-arc-matched cubic Bezier fillets at every bend so parallel
 * offset rails never split into V-gaps or cross in X-shapes.
 *
 * @returns {{x: number, y: number, nx: number, ny: number, angle: number, s: number}[]}
 */
export function smoothLinePath(controlPoints, {
    kind = "railway",
    tileSize = DEFAULT_TILE_SIZE,
    stepPx = 10,
    radiusPx = null
} = {}) {
    const basePts = dedupePoints(controlPoints, 0.5);
    if (basePts.length === 0) return [];
    if (basePts.length === 1) return annotatePathSamples(basePts);

    const filletTiles = LINE_FILLET_TILES[kind] ?? 0;
    const radius = radiusPx !== null ? radiusPx : filletTiles * tileSize;
    if (radius <= 0 || basePts.length === 2) {
        const straight = [];
        for (let i = 1; i < basePts.length; i++) {
            straight.push(...sampleSegment(basePts[i - 1], basePts[i], stepPx, i > 1));
        }
        return annotatePathSamples(straight);
    }

    const pts = simplifyCollinear(basePts, kind === "railway" ? 4 : 1.5);
    if (pts.length === 2) {
        return annotatePathSamples(sampleSegment(pts[0], pts[1], stepPx, false));
    }

    // Compute per-corner fillet tangent points A_i (incoming) and B_i (outgoing)
    const corners = new Array(pts.length).fill(null);
    for (let i = 1; i < pts.length - 1; i++) {
        const prev = pts[i - 1];
        const cur = pts[i];
        const next = pts[i + 1];
        const vin = normalizeVec(cur.x - prev.x, cur.y - prev.y);
        const vout = normalizeVec(next.x - cur.x, next.y - cur.y);
        const dot = clamp(vin.x * vout.x + vin.y * vout.y, -1, 1);
        const turn = Math.acos(dot);
        if (turn < 0.015 || turn > Math.PI - 0.05) continue;

        const maxT = Math.min(vin.len, vout.len) * 0.48;
        const t = Math.min(maxT, radius * Math.tan(turn / 2));
        if (t < 2) continue;

        // Circular-arc cubic Bezier handle ratio: keeps curvature nearly uniform
        const half = turn / 2;
        const handleScale = clamp((4 / 3) * (Math.tan(half / 2) / Math.max(1e-4, Math.tan(half))), 0.35, 0.75);
        const h = t * handleScale;

        const A = { x: cur.x - vin.x * t, y: cur.y - vin.y * t };
        const B = { x: cur.x + vout.x * t, y: cur.y + vout.y * t };
        const C1 = { x: A.x + vin.x * h, y: A.y + vin.y * h };
        const C2 = { x: B.x - vout.x * h, y: B.y - vout.y * h };
        corners[i] = { A, C1, C2, B };
    }

    const sampled = [];
    let cursor = pts[0];
    let started = false;
    for (let i = 1; i < pts.length - 1; i++) {
        const corner = corners[i];
        if (!corner) {
            sampled.push(...sampleSegment(cursor, pts[i], stepPx, started));
            cursor = pts[i];
            started = true;
            continue;
        }
        if (Math.hypot(corner.A.x - cursor.x, corner.A.y - cursor.y) > 0.5) {
            sampled.push(...sampleSegment(cursor, corner.A, stepPx, started));
            started = true;
        }
        sampled.push(...sampleCubic(corner.A, corner.C1, corner.C2, corner.B, stepPx, started));
        started = true;
        cursor = corner.B;
    }
    sampled.push(...sampleSegment(cursor, pts[pts.length - 1], stepPx, started));

    return annotatePathSamples(sampled);
}

/**
 * Build the authoritative smooth railway centerline in world pixels between
 * two endpoints and their intermediate post positions. Both `TransportSystem`
 * and `BaseControls` / `lineArt.js` call this helper so trains and rails align.
 */
export function buildRailwayCenterline(startEntity, postPoints, endEntity, tileSize = DEFAULT_TILE_SIZE, buildingDefs = null) {
    const startTr = startEntity?.getComponent?.(TransformComponent);
    const endTr = endEntity?.getComponent?.(TransformComponent);
    const mid = (postPoints || []).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));

    const firstTarget = mid[0] ?? (endTr ? { x: endTr.x, y: endTr.y } : null);
    const lastTarget = mid[mid.length - 1] ?? (startTr ? { x: startTr.x, y: startTr.y } : null);

    const control = [];
    const startPortal = stationPortalFor(startEntity, firstTarget, tileSize, buildingDefs);
    if (startPortal) {
        control.push(startPortal.berth, startPortal.portal);
        if (startPortal.approach) control.push(startPortal.approach);
    } else if (startTr) {
        control.push({ x: startTr.x, y: startTr.y });
    }

    control.push(...mid);

    const endPortal = stationPortalFor(endEntity, lastTarget, tileSize, buildingDefs);
    if (endPortal) {
        if (endPortal.approach) control.push(endPortal.approach);
        control.push(endPortal.portal, endPortal.berth);
    } else if (endTr) {
        control.push({ x: endTr.x, y: endTr.y });
    }

    return smoothLinePath(control, { kind: "railway", tileSize, stepPx: 10 });
}

/** Look up optional `wirePoints` authored in a building sprite's metadata. */
function readSpriteWirePoints(entity, textures, dirAngle) {
    if (!textures?.getSpriteConfig || !entity) return null;
    const b = entity.getComponent?.(BuildingComponent);
    if (!b) return null;
    const ids = matchSpriteIds(b.faction, b.buildingType);
    for (const id of ids) {
        const cfg = textures.getSpriteConfig(id);
        const wp = cfg?.wirePoints;
        if (!wp) continue;
        if (Array.isArray(wp) && wp.length > 0) {
            const norm = ((dirAngle / (Math.PI * 2)) % 1 + 1) % 1;
            const idx = Math.round(norm * wp.length) % wp.length;
            const entry = wp[idx];
            if (entry?.left && entry?.right) return entry;
        } else if (wp.left && wp.right) {
            return wp;
        }
    }
    return null;
}

function isSubstationEntity(entity, buildingDefs = null) {
    const b = entity?.getComponent?.(BuildingComponent);
    if (!b) return false;
    if (b.buildingType === "substation") return true;
    const role = roleOf(b.buildingType, buildingDefs, b.faction, "buildings");
    if (role === "substation") return true;
    const def = buildingDefs instanceof Map ? buildingDefs.get(b.buildingType) : buildingDefs?.[b.buildingType];
    return Boolean(def?.powerRange && !def?.power);
}

/**
 * Resolve world-pixel left/right wire attachment anchors along a standing
 * stretch of a power line, oriented consistently so twin wires never cross
 * across any bend or 16 directions (B32).
 */
export function resolvePowerWireAnchors(entities, {
    textures = null,
    buildingDefs = null,
    tileSize = DEFAULT_TILE_SIZE
} = {}) {
    if (!Array.isArray(entities) || entities.length === 0) return [];
    const scale = tileSize / DEFAULT_TILE_SIZE;
    const positions = entities.map((e) => e?.getComponent?.(TransformComponent) ?? e);
    const anchors = [];
    let prevLeftDir = null;

    for (let i = 0; i < entities.length; i++) {
        const entity = entities[i];
        const pos = positions[i];
        if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) continue;

        const prev = i > 0 ? positions[i - 1] : null;
        const next = i < entities.length - 1 ? positions[i + 1] : null;

        const vIn = prev ? normalizeVec(pos.x - prev.x, pos.y - prev.y) : null;
        const vOut = next ? normalizeVec(next.x - pos.x, next.y - pos.y) : null;
        const fwd = (vIn && vOut)
            ? normalizeVec(vIn.x + vOut.x, vIn.y + vOut.y)
            : (vOut || vIn || { x: 1, y: 0 });
        const dirAngle = Math.atan2(fwd.y, fwd.x);

        // Unit normal pointing left of forward travel direction
        let nx = -fwd.y;
        let ny = fwd.x;
        // Guard against 180-degree hairpins swapping left/right wires
        if (prevLeftDir && nx * prevLeftDir.x + ny * prevLeftDir.y < 0) {
            nx = -nx;
            ny = -ny;
        }
        prevLeftDir = { x: nx, y: ny };

        const authored = readSpriteWirePoints(entity, textures, dirAngle);
        if (authored) {
            const left = { x: pos.x + authored.left[0] * scale, y: pos.y + authored.left[1] * scale };
            const right = { x: pos.x + authored.right[0] * scale, y: pos.y + authored.right[1] * scale };
            const cx = (left.x + right.x) / 2;
            const cy = (left.y + right.y) / 2;
            anchors.push({
                entityId: entity?.id ?? null,
                kind: isSubstationEntity(entity, buildingDefs) ? "substation" : "pylon",
                groundX: pos.x,
                groundY: pos.y,
                x: cx,
                y: cy,
                left,
                right
            });
            continue;
        }

        const isSub = isSubstationEntity(entity, buildingDefs);
        if (isSub) {
            const b = entity?.getComponent?.(BuildingComponent);
            const spec = SUBSTATION_GANTRY_OFFSETS[b?.faction] || SUBSTATION_GANTRY_OFFSETS.default;
            const cx = pos.x;
            const cy = pos.y + spec.yOffset * scale;
            const half = spec.halfSpan * scale;
            // The gantry never turns, so a wire ends at the insulator on its own side of the line
            const other = next ?? prev;
            const otherUp = other && !isSubstationEntity(entities[next ? i + 1 : i - 1], buildingDefs)
                ? PYLON_WIRE_DEFAULTS.yOffset * scale : 0;
            const away = other ? normalizeVec(other.x - cx, other.y + otherUp - cy) : fwd;
            const lean = -away.y * (nx * -away.y + ny * away.x < 0 ? -1 : 1);
            const armX = lean < 0 ? -half : half;
            anchors.push({
                entityId: entity?.id ?? null,
                kind: "substation",
                groundX: pos.x,
                groundY: pos.y,
                x: cx,
                y: cy,
                left: { x: cx + armX, y: cy },
                right: { x: cx - armX, y: cy }
            });
        } else {
            const cx = pos.x;
            const cy = pos.y + PYLON_WIRE_DEFAULTS.yOffset * scale;
            // The cross-arm turns with the line and is seen from above at a slant, so it is short in depth
            const armX = nx * PYLON_WIRE_DEFAULTS.halfSpan * scale;
            const armY = ny * PYLON_WIRE_DEFAULTS.halfDepth * scale;
            anchors.push({
                entityId: entity?.id ?? null,
                kind: "pylon",
                groundX: pos.x,
                groundY: pos.y,
                x: cx,
                y: cy,
                left: { x: cx + armX, y: cy + armY },
                right: { x: cx - armX, y: cy - armY }
            });
        }
    }

    return anchors;
}

/**
 * Split a full line entity chain (`[endA, post0, ..., postN, endB]`, with
 * inactive/missing entries as gaps) into standing stretches flagged with
 * `tornBefore` / `tornAfter` so severed wires droop from surviving pylons.
 */
export function resolvePowerWireStretches(chain, options = {}) {
    const stretches = [];
    let current = [];
    let tornBefore = false;

    for (let i = 0; i <= chain.length; i++) {
        const part = i < chain.length ? chain[i] : null;
        if (part?.active) {
            current.push(part);
            continue;
        }
        if (current.length > 0) {
            const tornAfter = i < chain.length;
            stretches.push({
                anchors: resolvePowerWireAnchors(current, options),
                tornBefore,
                tornAfter
            });
            current = [];
        }
        tornBefore = i < chain.length;
    }

    return stretches;
}
