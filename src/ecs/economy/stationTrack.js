/**
 * EC70 — Trains drive into the station, along the platform, and never turn
 * round on the spot.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI).
 */

export const DEFAULT_TILE_SIZE = 48;
export const MIN_LEAD_IN_TILES = 3;
export const MIN_CURVE_RADIUS_TILES = 3;
export const MAX_TURN_STEP_DEG = 15;

export const STATION_DRAW_ORDER = Object.freeze([
    "ground",
    "bed-and-rails",
    "platform-edge",
    "train",
    "roof-crane-signs"
]);

export const MSG_NO_ROOM_FOR_CURVE = "No room for a curve. Turn the station or move it.";
export const MSG_BOTH_ENDS_TAKEN = "Both ends of this station are already taken.";

export function getStationLayerOrder() {
    return [...STATION_DRAW_ORDER];
}

function normalizeAxis(axis) {
    return axis === "vertical" ? "vertical" : "horizontal";
}

function flipAxis(axis) {
    return normalizeAxis(axis) === "horizontal" ? "vertical" : "horizontal";
}

/**
 * Straight track bed running along the station's longer side, with two open
 * ends where a railway may join (never a long side).
 */
export function getStationTrackBed(station, tileSize = DEFAULT_TILE_SIZE) {
    const axis = normalizeAxis(station?.axis);
    const cx = Number(station?.x || 0);
    const cy = Number(station?.y || 0);
    const longTiles = Number(station?.longTiles || 3);
    const shortTiles = Number(station?.shortTiles || 2);
    const halfLen = (longTiles / 2) * tileSize;
    const halfWid = (shortTiles / 2) * tileSize;

    if (axis === "vertical") {
        return {
            axis: "vertical",
            center: { x: cx, y: cy },
            halfLength: halfLen,
            halfWidth: halfWid,
            ends: [
                { index: 0, side: "north", x: cx, y: cy - halfLen, nx: 0, ny: -1 },
                { index: 1, side: "south", x: cx, y: cy + halfLen, nx: 0, ny: 1 }
            ],
            platformSpan: {
                from: { x: cx, y: cy - halfLen },
                to: { x: cx, y: cy + halfLen }
            }
        };
    }

    return {
        axis: "horizontal",
        center: { x: cx, y: cy },
        halfLength: halfLen,
        halfWidth: halfWid,
        ends: [
            { index: 0, side: "west", x: cx - halfLen, y: cy, nx: -1, ny: 0 },
            { index: 1, side: "east", x: cx + halfLen, y: cy, nx: 1, ny: 0 }
        ],
        platformSpan: {
            from: { x: cx - halfLen, y: cy },
            to: { x: cx + halfLen, y: cy }
        }
    };
}

/** Pre-placement rotation returning updated preview station with short end-rail stubs. */
export function rotateStationPreview(station, tileSize = DEFAULT_TILE_SIZE) {
    const next = { ...station, axis: flipAxis(station?.axis) };
    const bed = getStationTrackBed(next, tileSize);
    const stubLen = 0.4 * tileSize;
    const endStubs = bed.ends.map((e) => ({
        from: { x: e.x, y: e.y },
        to: { x: e.x + e.nx * stubLen, y: e.y + e.ny * stubLen }
    }));
    return { station: next, bed, endStubs };
}

export function isTrainUnderStationRoof(trainPos, station, tileSize = DEFAULT_TILE_SIZE) {
    const bed = getStationTrackBed(station, tileSize);
    const dx = Math.abs((trainPos?.x || 0) - bed.center.x);
    const dy = Math.abs((trainPos?.y || 0) - bed.center.y);
    if (bed.axis === "vertical") {
        return dx <= bed.halfWidth && dy <= bed.halfLength;
    }
    return dx <= bed.halfLength && dy <= bed.halfWidth;
}

function isLongSideApproach(axis, cx, cy, approachPoint) {
    const dx = Math.abs(approachPoint.x - cx);
    const dy = Math.abs(approachPoint.y - cy);
    return axis === "horizontal" ? dy > dx * 0.9 : dx > dy * 0.9;
}

function angleDeg(ax, ay, bx, by) {
    const la = Math.hypot(ax, ay);
    const lb = Math.hypot(bx, by);
    if (la < 1e-6 || lb < 1e-6) return 0;
    const dot = Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)));
    return (Math.acos(dot) * 180) / Math.PI;
}

function pathMaxKinkNearPortal(points, portal, tileSize, windowTiles = MIN_LEAD_IN_TILES) {
    const maxDist = windowTiles * tileSize;
    let worst = 0;
    for (let i = 1; i < points.length - 1; i += 1) {
        const p = points[i];
        if (Math.hypot(p.x - portal.x, p.y - portal.y) < maxDist - 1e-3) {
            const a = points[i - 1];
            const b = points[i + 1];
            const deg = angleDeg(p.x - a.x, p.y - a.y, b.x - p.x, b.y - p.y);
            if (deg > worst) worst = deg;
        }
    }
    return worst;
}

function buildApproachPoints(portal, approachPoint, tileSize, minCurveRadiusTiles = MIN_CURVE_RADIUS_TILES) {
    // Always enforce a straight >= 3 tile lead-in along the portal normal (zero kink within 3 tiles!)
    const leadLen = Math.max(MIN_LEAD_IN_TILES, minCurveRadiusTiles) * tileSize;
    const leadIn = {
        x: portal.x + portal.nx * leadLen,
        y: portal.y + portal.ny * leadLen
    };
    const pts = [
        { x: portal.x, y: portal.y },
        { x: portal.x + portal.nx * (leadLen * 0.5), y: portal.y + portal.ny * (leadLen * 0.5) },
        leadIn
    ];

    // Smooth exterior quadratic curve from leadIn to approachPoint
    const dist = Math.hypot(approachPoint.x - leadIn.x, approachPoint.y - leadIn.y);
    if (dist > 1) {
        const ctrl = {
            x: leadIn.x + portal.nx * Math.max(tileSize * 0.8, dist * 0.35),
            y: leadIn.y + portal.ny * Math.max(tileSize * 0.8, dist * 0.35)
        };
        const segs = 10;
        for (let i = 1; i <= segs; i += 1) {
            const t = i / segs;
            const u = 1 - t;
            pts.push({
                x: u * u * leadIn.x + 2 * u * t * ctrl.x + t * t * approachPoint.x,
                y: u * u * leadIn.y + 2 * u * t * ctrl.y + t * t * approachPoint.y
            });
        }
    } else {
        pts.push({ x: approachPoint.x, y: approachPoint.y });
    }
    return { pts, leadIn };
}

function computePathLen(points) {
    let sum = 0;
    for (let i = 1; i < points.length; i += 1) {
        sum += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    }
    return sum;
}

/**
 * Plan a railway join to a station from any direction.
 * Strictly joins at one of the two platform ends, never a long side.
 */
export function planStationJoin(station, approachPoint, options = {}) {
    const tileSize = Number(options.tileSize || DEFAULT_TILE_SIZE);
    const canRotate = options.canRotate !== false;
    const roomForCurve = options.roomForCurve !== false;
    const takenEnds = Array.isArray(options.takenEnds) ? options.takenEnds : [];
    const minCurveRadiusTiles = Math.max(MIN_CURVE_RADIUS_TILES, Number(options.minCurveRadiusTiles || MIN_CURVE_RADIUS_TILES));
    const pricePerTile = Number(options.pricePerTile || 10);

    const originalAxis = normalizeAxis(station?.axis);
    let axis = originalAxis;
    let autoTurned = false;
    const cx = Number(station?.x || 0);
    const cy = Number(station?.y || 0);

    if (takenEnds.length >= 2) {
        return {
            ok: false,
            reason: "both_ends_taken",
            ghostColor: "red",
            message: MSG_BOTH_ENDS_TAKEN
        };
    }

    const fromLongSide = isLongSideApproach(originalAxis, cx, cy, approachPoint);
    if (fromLongSide && takenEnds.length === 0 && canRotate) {
        axis = flipAxis(originalAxis);
        autoTurned = true;
    } else if (fromLongSide && !roomForCurve) {
        return {
            ok: false,
            reason: "no_room_for_curve",
            ghostColor: "red",
            message: MSG_NO_ROOM_FOR_CURVE
        };
    }

    const bed = getStationTrackBed({ ...station, axis }, tileSize);
    const freeEnds = bed.ends.filter((e) => !takenEnds.includes(e.index));
    if (freeEnds.length === 0) {
        return {
            ok: false,
            reason: "both_ends_taken",
            ghostColor: "red",
            message: MSG_BOTH_ENDS_TAKEN
        };
    }

    // Pick nearer free end
    freeEnds.sort((a, b) => (
        Math.hypot(approachPoint.x - a.x, approachPoint.y - a.y)
        - Math.hypot(approachPoint.x - b.x, approachPoint.y - b.y)
    ));
    const portal = freeEnds[0];
    const { pts, leadIn } = buildApproachPoints(portal, approachPoint, tileSize, minCurveRadiusTiles);
    const maxKink = pathMaxKinkNearPortal(pts, portal, tileSize, MIN_LEAD_IN_TILES);
    const lengthTiles = computePathLen(pts) / tileSize;

    return {
        ok: true,
        autoTurned,
        axis,
        endIndex: portal.index,
        portal,
        leadInPoint: leadIn,
        leadInTiles: MIN_LEAD_IN_TILES,
        ghostPoints: pts,
        maxKinkWithin3TilesDeg: Number(maxKink.toFixed(4)),
        price: Math.round(lengthTiles * pricePerTile),
        ghostColor: "valid"
    };
}

/**
 * Place a train with its whole length beside the platform and its lead engine
 * at the far end (never centered on the midpoint of the building).
 */
export function computeTrainBerthPosition(station, entryEndIndex, trainLengthTiles = 2.4, tileSize = DEFAULT_TILE_SIZE) {
    const bed = getStationTrackBed(station, tileSize);
    const entry = bed.ends[entryEndIndex === 1 ? 1 : 0];
    const far = bed.ends[entryEndIndex === 1 ? 0 : 1];
    const lenPx = Math.min(bed.halfLength * 2 - 4, trainLengthTiles * tileSize);
    // Direction from entry toward far end
    const dx = -entry.nx;
    const dy = -entry.ny;
    const leadMargin = 2;
    const lead = { x: far.x - dx * leadMargin, y: far.y - dy * leadMargin };
    const tail = { x: lead.x - dx * lenPx, y: lead.y - dy * lenPx };
    return {
        axis: bed.axis,
        lead,
        tail,
        center: { x: (lead.x + tail.x) / 2, y: (lead.y + tail.y) / 2 },
        withinBed: (
            Math.abs(lead.x - bed.center.x) <= bed.halfLength + 1e-3
            && Math.abs(lead.y - bed.center.y) <= bed.halfLength + 1e-3
            && Math.abs(tail.x - bed.center.x) <= bed.halfLength + 1e-3
            && Math.abs(tail.y - bed.center.y) <= bed.halfLength + 1e-3
        )
    };
}

export function createDoubleEndedTrain(opts = {}) {
    return {
        id: opts.id || "train-1",
        distance: Number(opts.distance || 0),
        speed: Number(opts.speed || 2.5), // tiles/sec (in path units if unit is px)
        heading: opts.heading === -1 ? -1 : 1,
        facingAngle: Number(opts.facingAngle || 0),
        loading: false,
        loadTimerSec: 0,
        loadDurationSec: Number(opts.loadDurationSec || 2),
        hasDualCabArt: Boolean(opts.hasDualCabArt ?? true),
        spriteFlipped: false,
        underRoof: false,
        stoppedForTornTrack: false,
        lights: {
            front: "white", // active lead cab in direction of travel
            rear: "red"
        }
    };
}

function samplePath(points, dist) {
    let left = Math.max(0, dist);
    for (let i = 1; i < points.length; i += 1) {
        const a = points[i - 1];
        const b = points[i];
        const seg = Math.hypot(b.x - a.x, b.y - a.y);
        if (left <= seg || i === points.length - 1) {
            const t = seg > 0 ? Math.min(1, left / seg) : 0;
            return {
                x: a.x + (b.x - a.x) * t,
                y: a.y + (b.y - a.y) * t,
                tangentAngle: Math.atan2(b.y - a.y, b.x - a.x)
            };
        }
        left -= seg;
    }
    return { x: points[0].x, y: points[0].y, tangentAngle: 0 };
}

function shortestAngleDiffRad(from, to) {
    let d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
}

/**
 * Step a double-ended train along `centerline`.
 * - Never turns more than MAX_TURN_STEP_DEG (15 deg) in one step.
 * - Reverses direction at station ends by swapping heading and white/red lights,
 *   never spinning 180 degrees on the spot.
 * - For legacy single-ended art, flips sprite ONLY while under the station roof.
 * - Stops cleanly before torn track without derailing.
 */
export function stepDoubleEndedTrain(train, centerline, dtSeconds, options = {}) {
    if (!train || !Array.isArray(centerline) || centerline.length < 2 || dtSeconds <= 0) return null;
    const totalLen = computePathLen(centerline);
    const stations = Array.isArray(options.stations) ? options.stations : [];
    const tileSize = Number(options.tileSize || DEFAULT_TILE_SIZE);
    const brokenAtDistance = Number.isFinite(options.brokenAtDistance) ? Number(options.brokenAtDistance) : null;

    if (train.loading) {
        train.loadTimerSec += dtSeconds;
        if (train.loadTimerSec >= train.loadDurationSec) {
            train.loading = false;
            train.loadTimerSec = 0;
            train.heading *= -1;
            // Lights swap: white in front of travel direction, red behind!
            train.lights = train.heading === 1
                ? { front: "white", rear: "red" }
                : { front: "red", rear: "white" };
            // Legacy single-ended art turns around ONLY while hidden under roof
            if (!train.hasDualCabArt && train.underRoof) {
                train.spriteFlipped = !train.spriteFlipped;
            }
        }
    } else {
        const nextDist = train.distance + train.heading * train.speed * dtSeconds;
        // Stop cleanly before torn track ahead
        if (brokenAtDistance !== null) {
            const crossedForward = train.heading === 1 && train.distance < brokenAtDistance && nextDist >= brokenAtDistance;
            const crossedBack = train.heading === -1 && train.distance > brokenAtDistance && nextDist <= brokenAtDistance;
            if (crossedForward || crossedBack) {
                train.stoppedForTornTrack = true;
                train.distance = brokenAtDistance - train.heading * 2;
            } else {
                train.stoppedForTornTrack = false;
                train.distance = nextDist;
            }
        } else {
            train.stoppedForTornTrack = false;
            train.distance = nextDist;
        }

        if (train.distance >= totalLen) {
            train.distance = totalLen;
            train.loading = true;
            train.loadTimerSec = 0;
        } else if (train.distance <= 0) {
            train.distance = 0;
            train.loading = true;
            train.loadTimerSec = 0;
        }
    }

    const sample = samplePath(centerline, train.distance);
    // Clamp turning angle to <= 15 deg per step (never 180 deg spin on the spot!)
    const maxStepRad = (MAX_TURN_STEP_DEG * Math.PI) / 180;
    const diff = shortestAngleDiffRad(train.facingAngle, sample.tangentAngle);
    const delta = Math.max(-maxStepRad, Math.min(maxStepRad, diff));
    train.facingAngle += delta;

    train.underRoof = stations.some((s) => isTrainUnderStationRoof(sample, s, tileSize));
    return {
        x: sample.x,
        y: sample.y,
        facingAngle: train.facingAngle,
        turnStepDeg: Number(((Math.abs(delta) * 180) / Math.PI).toFixed(3)),
        heading: train.heading,
        underRoof: train.underRoof,
        loading: train.loading,
        stoppedForTornTrack: train.stoppedForTornTrack,
        lights: { ...train.lights }
    };
}

/** Older save migration: keeps station in place and curves any long-side track to an end. */
export function migrateLegacyStationTrack(station, legacyEndPoint, options = {}) {
    return planStationJoin(station, legacyEndPoint, {
        ...options,
        canRotate: false,
        roomForCurve: true
    });
}
