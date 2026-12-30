/**
 * Pure deterministic consist kinematics for articulated trains (EC77).
 *
 * Models every train — starting with the baseline 1-engine + 1-carriage consist
 * and scaling to `1..N` freight, passenger, tank, or hitched gun carriages —
 * as an ordered chain of coupled rail cars whose front and rear bogie pivots
 * ride directly on the railway centerline (`buildRailwayCenterline`).
 *
 * Zero DOM, zero PIXI, zero bare `.json` imports, zero wall-clock timers.
 */

export const DEFAULT_TILE_SIZE = 48;

export const DEFAULT_ENGINE_SPEC = Object.freeze({
    lengthTiles: 1.45,
    bogieSpacingTiles: 0.95,
    couplerGapTiles: 0.12
});

export const DEFAULT_CARRIAGE_SPEC = Object.freeze({
    lengthTiles: 1.40,
    bogieSpacingTiles: 0.95,
    couplerGapTiles: 0.12
});

export const DEFAULT_CARRIAGES = Object.freeze(["freight"]);

function positiveFinite(value, fallback) {
    const num = Number(value);
    return Number.isFinite(num) && num > 0 ? num : fallback;
}

function nonNegativeFinite(value, fallback) {
    const num = Number(value);
    return Number.isFinite(num) && num >= 0 ? num : fallback;
}

/** Normalize an angle to `(-PI, PI]`. */
export function normalizeAngle(rad) {
    if (!Number.isFinite(rad)) return 0;
    let a = rad % (Math.PI * 2);
    if (a > Math.PI) a -= Math.PI * 2;
    if (a <= -Math.PI) a += Math.PI * 2;
    return a;
}

/** Smallest absolute angular difference in degrees between two angles (radians). */
export function angleDiffDeg(a, b) {
    return (Math.abs(normalizeAngle(a - b)) * 180) / Math.PI;
}

/** Shortest absolute articulation angle in degrees between two posed cars' chord angles. */
export function articulationAngleDeg(carA, carB) {
    if (!carA || !carB) return 0;
    return angleDiffDeg(carA.chordAngle ?? carA.rotation ?? 0, carB.chordAngle ?? carB.rotation ?? 0);
}

/**
 * Build an ordered array of car specifications starting with car 0 (engine)
 * followed by `1..N` trailing carriages.
 *
 * Accepts:
 * - `null` / `undefined`: default 1 engine + 1 freight carriage
 * - an array of wagon kinds or car spec objects (e.g. `["freight", "passenger"]`)
 * - a `consist` config object `{ engine, carriage, defaultCarriages, carriages }`
 */
export function createConsistSpecs(consistRuleOrCarriages = null, options = {}) {
    const rule = (consistRuleOrCarriages && !Array.isArray(consistRuleOrCarriages) && typeof consistRuleOrCarriages === "object")
        ? consistRuleOrCarriages
        : (options && typeof options === "object" ? options : {});

    const engineBase = {
        lengthTiles: positiveFinite(rule.engine?.lengthTiles ?? options.engine?.lengthTiles, DEFAULT_ENGINE_SPEC.lengthTiles),
        bogieSpacingTiles: positiveFinite(rule.engine?.bogieSpacingTiles ?? options.engine?.bogieSpacingTiles, DEFAULT_ENGINE_SPEC.bogieSpacingTiles),
        couplerGapTiles: nonNegativeFinite(rule.engine?.couplerGapTiles ?? options.engine?.couplerGapTiles, DEFAULT_ENGINE_SPEC.couplerGapTiles)
    };
    const carriageBase = {
        lengthTiles: positiveFinite(rule.carriage?.lengthTiles ?? options.carriage?.lengthTiles, DEFAULT_CARRIAGE_SPEC.lengthTiles),
        bogieSpacingTiles: positiveFinite(rule.carriage?.bogieSpacingTiles ?? options.carriage?.bogieSpacingTiles, DEFAULT_CARRIAGE_SPEC.bogieSpacingTiles),
        couplerGapTiles: nonNegativeFinite(rule.carriage?.couplerGapTiles ?? options.carriage?.couplerGapTiles, DEFAULT_CARRIAGE_SPEC.couplerGapTiles)
    };

    const rawCarriages = Array.isArray(consistRuleOrCarriages)
        ? consistRuleOrCarriages
        : Array.isArray(rule.carriages)
            ? rule.carriages
            : Array.isArray(rule.defaultCarriages)
                ? rule.defaultCarriages
                : Array.isArray(options.defaultCarriages)
                    ? options.defaultCarriages
                    : DEFAULT_CARRIAGES;

    const engine = {
        index: 0,
        role: "engine",
        wagonKind: "engine",
        ...engineBase
    };

    const cars = [engine];
    for (let i = 0; i < rawCarriages.length; i++) {
        const entry = rawCarriages[i];
        if (typeof entry === "string") {
            cars.push({
                index: i + 1,
                role: "carriage",
                wagonKind: entry || "freight",
                ...carriageBase
            });
        } else if (entry && typeof entry === "object") {
            cars.push({
                index: i + 1,
                role: entry.role === "engine" ? "engine" : "carriage",
                wagonKind: entry.wagonKind || entry.kind || "freight",
                lengthTiles: positiveFinite(entry.lengthTiles, carriageBase.lengthTiles),
                bogieSpacingTiles: positiveFinite(entry.bogieSpacingTiles, carriageBase.bogieSpacingTiles),
                couplerGapTiles: nonNegativeFinite(entry.couplerGapTiles, carriageBase.couplerGapTiles)
            });
        }
    }

    return cars;
}

/** Extract the serializable wagon-kind list (excluding car 0 engine) from car specs or rule config. */
export function extractWagonKinds(consistRuleOrCars) {
    if (Array.isArray(consistRuleOrCars) && consistRuleOrCars.length > 0 && typeof consistRuleOrCars[0] === "object") {
        return consistRuleOrCars.slice(1).map((c) => c.wagonKind || "freight");
    }
    return createConsistSpecs(consistRuleOrCars).slice(1).map((c) => c.wagonKind || "freight");
}

/** Total coupled length of a consist in tiles (sum of body lengths + inter-car coupler gaps). */
export function consistLengthTiles(cars) {
    if (!Array.isArray(cars) || cars.length === 0) return 0;
    let total = 0;
    for (let i = 0; i < cars.length; i++) {
        total += positiveFinite(cars[i].lengthTiles, DEFAULT_CARRIAGE_SPEC.lengthTiles);
        if (i > 0) {
            total += nonNegativeFinite(cars[i].couplerGapTiles, DEFAULT_CARRIAGE_SPEC.couplerGapTiles);
        }
    }
    return total;
}

/**
 * Distance in tiles from the leading nose of car 0 (engine) back to the
 * geometric center of each car `i`.
 */
export function carCenterOffsetsTiles(cars) {
    if (!Array.isArray(cars) || cars.length === 0) return [];
    const offsets = [];
    let cursor = 0;
    for (let i = 0; i < cars.length; i++) {
        if (i > 0) {
            cursor += nonNegativeFinite(cars[i].couplerGapTiles, DEFAULT_CARRIAGE_SPEC.couplerGapTiles);
        }
        const len = positiveFinite(cars[i].lengthTiles, DEFAULT_CARRIAGE_SPEC.lengthTiles);
        offsets.push(cursor + len / 2);
        cursor += len;
    }
    return offsets;
}

/** Precompute cumulative arc-length table for a polyline of `{ x, y }` points (in px). */
export function buildArcLengthTable(points) {
    if (!Array.isArray(points) || points.length === 0) {
        return { points: [], lengths: [], totalLength: 0 };
    }
    const lengths = [0];
    let total = 0;
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        total += Math.hypot(b.x - a.x, b.y - a.y);
        lengths.push(total);
    }
    return { points, lengths, totalLength: total };
}

/**
 * Sample a point and tangent angle at pixel arc-length `distPx` along `points`.
 * Linearly extrapolates along the start/end segment tangent when `distPx` lies
 * outside `[0, totalLength]` so bogies never collapse on short tracks.
 */
export function sampleCenterlineAt(pointsOrTable, distPx) {
    const table = Array.isArray(pointsOrTable) ? buildArcLengthTable(pointsOrTable) : pointsOrTable;
    const { points, lengths, totalLength } = table || {};
    if (!points || points.length === 0) {
        return { x: 0, y: 0, tangentAngle: 0 };
    }
    if (points.length === 1 || totalLength <= 1e-6) {
        return { x: points[0].x, y: points[0].y, tangentAngle: 0 };
    }

    if (distPx <= 0) {
        const a = points[0];
        const b = points[1];
        const seg = Math.hypot(b.x - a.x, b.y - a.y);
        const tangentAngle = Math.atan2(b.y - a.y, b.x - a.x);
        if (seg <= 1e-6 || distPx === 0) {
            return { x: a.x, y: a.y, tangentAngle };
        }
        return {
            x: a.x + Math.cos(tangentAngle) * distPx,
            y: a.y + Math.sin(tangentAngle) * distPx,
            tangentAngle
        };
    }

    if (distPx >= totalLength) {
        const a = points[points.length - 2];
        const b = points[points.length - 1];
        const seg = Math.hypot(b.x - a.x, b.y - a.y);
        const tangentAngle = Math.atan2(b.y - a.y, b.x - a.x);
        const extra = distPx - totalLength;
        if (seg <= 1e-6 || extra === 0) {
            return { x: b.x, y: b.y, tangentAngle };
        }
        return {
            x: b.x + Math.cos(tangentAngle) * extra,
            y: b.y + Math.sin(tangentAngle) * extra,
            tangentAngle
        };
    }

    // Binary search for segment containing distPx
    let lo = 1;
    let hi = lengths.length - 1;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (lengths[mid] < distPx) lo = mid + 1;
        else hi = mid;
    }
    const i = lo;
    const a = points[i - 1];
    const b = points[i];
    const segStart = lengths[i - 1];
    const segLen = Math.max(1e-6, lengths[i] - segStart);
    const t = Math.max(0, Math.min(1, (distPx - segStart) / segLen));
    return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        tangentAngle: Math.atan2(b.y - a.y, b.x - a.x)
    };
}

/**
 * Valid center-distance bounds (in tiles) keeping the entire consist berthed
 * inside `[0, trackLengthTiles]` (or centered when track < consist length).
 */
export function consistTravelBounds(trackLengthTiles, cars) {
    const total = Math.max(0, Number(trackLengthTiles) || 0);
    const len = consistLengthTiles(cars);
    const halfC = len / 2;
    if (total <= len) {
        const mid = total / 2;
        return { minCenter: mid, maxCenter: mid, halfLengthTiles: halfC, consistLengthTiles: len };
    }
    return {
        minCenter: halfC,
        maxCenter: total - halfC,
        halfLengthTiles: halfC,
        consistLengthTiles: len
    };
}

/**
 * Advance a consist center distance by `deltaTiles` in `heading` (`+1` or `-1`),
 * clamping cleanly at track bounds and stopping before a torn-track break so
 * the active leading car never crosses the gap.
 */
export function stepConsistDistance(
    currentCenterTiles,
    heading,
    deltaTiles,
    bounds,
    brokenAtTiles = null,
    safetyMarginTiles = 0.25
) {
    const dir = heading >= 0 ? 1 : -1;
    const minC = bounds.minCenter;
    const maxC = bounds.maxCenter;
    const halfC = bounds.halfLengthTiles;
    const rawNext = currentCenterTiles + dir * Math.max(0, deltaTiles);

    let nextCenter = Math.min(maxC, Math.max(minC, rawNext));
    let stoppedForTornTrack = false;

    if (Number.isFinite(brokenAtTiles)) {
        const margin = Math.max(0, safetyMarginTiles);
        if (dir > 0) {
            const leadBefore = currentCenterTiles + halfC;
            const leadAfter = nextCenter + halfC;
            const stopCenter = brokenAtTiles - margin - halfC;
            if (leadBefore <= brokenAtTiles + 1e-6 && leadAfter >= brokenAtTiles - margin) {
                nextCenter = Math.max(minC, Math.min(nextCenter, Math.max(currentCenterTiles, stopCenter)));
                stoppedForTornTrack = true;
            }
        } else {
            const leadBefore = currentCenterTiles - halfC;
            const leadAfter = nextCenter - halfC;
            const stopCenter = brokenAtTiles + margin + halfC;
            if (leadBefore >= brokenAtTiles - 1e-6 && leadAfter <= brokenAtTiles + margin) {
                nextCenter = Math.min(maxC, Math.max(nextCenter, Math.min(currentCenterTiles, stopCenter)));
                stoppedForTornTrack = true;
            }
        }
    }

    const reachedEnd = !stoppedForTornTrack && (dir > 0 ? nextCenter >= maxC - 1e-9 : nextCenter <= minC + 1e-9);
    return { distance: nextCenter, stoppedForTornTrack, reachedEnd };
}

/**
 * Compute two-bogie chord positions, orientations, coupler knuckles, and
 * active leading/trailing flags for every car in a consist along `points`.
 *
 * Orientation convention (EC70 double-ended, zero 180-degree spin on reversal):
 * - Car 0 (engine) sits toward higher arc-length `s`; carriages trail toward lower `s`.
 * - Each car's `chordAngle` points from its rear bogie (`-s`) to its front bogie (`+s`),
 *   so reversing `heading` from `+1` to `-1` leaves every car's body orientation
 *   unchanged and swaps `travelAngle`, `isLeading`, and `isTrailing` cleanly.
 */
export function computeConsistPoses(pointsOrTable, centerDistTiles, carsInput, options = {}) {
    const tileSize = positiveFinite(options.tileSize, DEFAULT_TILE_SIZE);
    const heading = (options.heading ?? 1) >= 0 ? 1 : -1;
    const cars = Array.isArray(carsInput) && carsInput.length > 0 && typeof carsInput[0] === "object"
        ? carsInput
        : createConsistSpecs(carsInput);

    const table = Array.isArray(pointsOrTable) ? buildArcLengthTable(pointsOrTable) : pointsOrTable;
    const totalLenTiles = consistLengthTiles(cars);
    const halfC = totalLenTiles / 2;
    const offsets = carCenterOffsetsTiles(cars);
    const poses = [];

    for (let i = 0; i < cars.length; i++) {
        const car = cars[i];
        const centerArcTiles = centerDistTiles + (halfC - offsets[i]);
        const halfWheelbasePx = (car.bogieSpacingTiles * tileSize) / 2;
        const centerArcPx = centerArcTiles * tileSize;

        const frontBogie = sampleCenterlineAt(table, centerArcPx + halfWheelbasePx);
        const rearBogie = sampleCenterlineAt(table, centerArcPx - halfWheelbasePx);

        const x = (frontBogie.x + rearBogie.x) / 2;
        const y = (frontBogie.y + rearBogie.y) / 2;
        const chordAngle = Math.atan2(frontBogie.y - rearBogie.y, frontBogie.x - rearBogie.x);
        const travelAngle = heading >= 0 ? chordAngle : normalizeAngle(chordAngle + Math.PI);

        const ux = Math.cos(chordAngle);
        const uy = Math.sin(chordAngle);
        const halfLenPx = (car.lengthTiles * tileSize) / 2;

        const frontCoupler = { x: x + ux * halfLenPx, y: y + uy * halfLenPx };
        const rearCoupler = { x: x - ux * halfLenPx, y: y - uy * halfLenPx };

        poses.push({
            index: car.index ?? i,
            role: car.role ?? (i === 0 ? "engine" : "carriage"),
            wagonKind: car.wagonKind ?? (i === 0 ? "engine" : "freight"),
            lengthTiles: car.lengthTiles,
            bogieSpacingTiles: car.bogieSpacingTiles,
            couplerGapTiles: car.couplerGapTiles,
            arcTiles: centerArcTiles,
            x,
            y,
            chordAngle,
            travelAngle,
            frontBogie: { x: frontBogie.x, y: frontBogie.y },
            rearBogie: { x: rearBogie.x, y: rearBogie.y },
            frontCoupler,
            rearCoupler,
            isLeading: heading >= 0 ? i === 0 : i === cars.length - 1,
            isTrailing: heading >= 0 ? i === cars.length - 1 : i === 0
        });
    }

    const couplers = [];
    for (let i = 1; i < poses.length; i++) {
        const prev = poses[i - 1];
        const cur = poses[i];
        const gapPx = Math.hypot(prev.rearCoupler.x - cur.frontCoupler.x, prev.rearCoupler.y - cur.frontCoupler.y);
        couplers.push({
            fromCarIndex: prev.index,
            toCarIndex: cur.index,
            a: prev.rearCoupler,
            b: cur.frontCoupler,
            gapTiles: gapPx / tileSize
        });
    }

    return {
        cars: poses,
        couplers,
        totalLengthTiles: totalLenTiles
    };
}
