/**
 * Makes vehicles heavy (U27): they turn their hull at a pace of their own, roll
 * off slowly and brake before a sharp corner and the end of the way.
 *
 * PathfindingSystem asks `steer` how fast and which way a vehicle goes in this
 * step. The crowd may send it another way. Then `turnHull` turns it towards
 * where it is going. A unit with no `turnRate` turns and starts at once, as
 * soldiers do (InfantryLookSystem turns their picture).
 *
 * The heading is a vector, turned with plain arithmetic and square roots, so
 * every computer in a match gets the same answer. The angle in the transform
 * is made from it only to be shown.
 */

/** Tracked vehicles turn on the spot when their way lies further off than 60 degrees (its cosine). */
const PIVOT = 0.5;
/** The slowest a turning vehicle rolls, as a share of its speed. */
const CURVE = 0.4;
/** Wheels with no room for a curve back up at this share of their speed. */
const REVERSE = 0.3;
/** Nearer to its next point than this, in px, a vehicle keeps to its route rather than drive a curve. */
const CLOSE = 24;
/** The last pixels are driven at this share of the speed, so that it arrives. */
const CREEP = 0.15;
/** Cosine between two ways that count as the same. */
const SAME_WAY = 0.98;

export const hasHandling = ({ turnRate }) => turnRate > 0;

/** The way the hull points, read from the transform if something else has turned the unit. */
export function hullOf(movement, transform) {
    if (movement.hullRotation !== transform.fRotation) {
        // Rounded, since the last digit of a sine may differ from one computer to the next
        movement.hullX = Math.round(Math.cos(transform.rotation) * 4096) / 4096;
        movement.hullY = Math.round(Math.sin(transform.rotation) * 4096) / 4096;
        movement.hullRotation = transform.fRotation;
    }
    return movement;
}

/**
 * How a vehicle goes on in this step towards the point at (dx, dy), as its
 * velocity `{ vx, vy }` in px a second.
 *
 * @param {object} way
 * @param {number} way.speed - the most it can do on this ground
 * @param {{x: number, y: number}|null} way.next - from the point to the one after it, null at the end of the way
 * @param {(x: number, y: number) => boolean} way.isClear - can it drive this far (px) from here, and from there to the point?
 */
export function steer(movement, transform, { dx, dy, distance, speed, next, isClear, deltaTime }) {
    const { hullX, hullY } = hullOf(movement, transform);
    const ux = dx / distance;
    const uy = dy / distance;
    // A tank that backs away from a gun (U54) has its tail where others have their nose
    const nose = movement.backShare > 0 ? -1 : 1;
    if (nose < 0) speed *= movement.backShare;
    movement.aimX = ux * nose;
    movement.aimY = uy * nose;
    const ahead = (hullX * ux + hullY * uy) * nose; // cosine between the hull and the way
    const isTracked = movement.movementClass === "tracked"; // wheels and wings go in curves

    let share = 1;
    let [wayX, wayY, back] = [ux, uy, nose];
    if (ahead < SAME_WAY) {
        const reach = Math.max(speed * CURVE * deltaTime, 1);
        if (isTracked && ahead < PIVOT) share = 0;
        else if (distance <= CLOSE) share = ahead < PIVOT ? 0 : CURVE;
        else {
            share = Math.max(CURVE, ahead);
            [wayX, wayY] = [hullX * nose, hullY * nose];
            if (!isClear(wayX * reach * 4, wayY * reach * 4)) {
                // No room for the curve: tracks keep to the route, wheels back up while they turn, or turn where they stand
                [wayX, wayY] = [ux, uy];
                share = CURVE;
                if (ahead < PIVOT) {
                    [wayX, wayY, back] = [-hullX * nose, -hullY * nose, -nose];
                    const canReverse = isClear(wayX * reach * 4, wayY * reach * 4);
                    share = canReverse ? REVERSE : 0;
                }
            }
        }
    }

    const brakeBase = Math.max(movement.speed || 0, speed, Math.abs(movement.pace));
    const braking = brakeBase / Math.max(movement.brakeTime || 0, deltaTime);
    const rolling = (movement.speed || speed) / Math.max(movement.accelTime || 0, deltaTime);
    let wanted = speed * share;
    if (share > 0) {
        const through = next ? speed * cornerShare(ux, uy, next, isTracked) : 0;
        // The most from which it can still brake, counting that it drives a whole step before it does
        const slip = braking * deltaTime;
        const most = Math.sqrt(slip * slip + through * through + 2 * braking * distance) - slip;
        wanted = Math.min(wanted, Math.max(most, speed * CREEP));
    }
    // Changing between forwards and backwards starts from a standstill
    const pace = movement.pace * back > 0 ? Math.abs(movement.pace) : 0;
    const now = wanted > pace ? Math.min(wanted, pace + rolling * deltaTime) : Math.max(wanted, pace - braking * deltaTime);
    movement.pace = now * back;
    // Never past the point: a wall could be there
    const go = Math.min(now, distance / deltaTime);
    return { vx: wayX * go, vy: wayY * go };
}

/** The share of its speed at which a vehicle takes the corner between two legs. */
function cornerShare(ux, uy, next, isTracked) {
    const length = Math.sqrt(next.x * next.x + next.y * next.y);
    if (length === 0) return 1;
    const turn = (ux * next.x + uy * next.y) / length;
    if (isTracked && turn < PIVOT) return CREEP;
    return Math.max(CURVE, turn);
}

/**
 * The crowd sends the unit another way than it wanted. It turns half way there, so that it need not turn all the way
 * back after it has passed someone. A unit that wanted nothing turns there.
 */
export function lookAlong(movement, dx, dy) {
    const length = Math.sqrt(dx * dx + dy * dy);
    if (length === 0) return;
    const [x, y] = [dx / length, dy / length];
    if (movement.askedX * x + movement.askedY * y >= SAME_WAY) return;
    const [bothX, bothY] = [movement.askedX + x, movement.askedY + y];
    const both = Math.sqrt(bothX * bothX + bothY * bothY);
    if (both < 0.1) return; // straight back: it backs up
    const nose = movement.backShare > 0 ? -1 : 1;
    movement.aimX = bothX / both * nose;
    movement.aimY = bothY / both * nose;
}

/** Turn the hull one step towards where the unit is going, and take away the speed of one that is held up. */
export function turnHull(movement, transform, velocity, deltaTime) {
    if (movement.pace) {
        const real = Math.sqrt(velocity.vx * velocity.vx + velocity.vy * velocity.vy);
        // Blocked, or waiting a moment for its route: it loses speed as fast as it can brake. Who only brushes past
        // someone keeps it: trucks do that all day, and starting anew each time cost them a tenth of their income
        if (real === 0) {
            const pace = Math.max(0, Math.abs(movement.pace) - (movement.speed / Math.max(movement.brakeTime || 0, deltaTime)) * deltaTime);
            movement.pace = movement.pace > 0 ? pace : -pace;
        }
    }
    const { aimX, aimY } = movement;
    if (aimX === 0 && aimY === 0) return;
    const { hullX, hullY } = hullOf(movement, transform);
    const angle = (movement.turnRate * deltaTime * 3.141592653589793) / 180;
    const { cos, sin } = smallAngle(angle);
    const ahead = hullX * aimX + hullY * aimY;
    const side = hullX * aimY - hullY * aimX;
    if (angle >= 3.1 || ahead >= cos) {
        movement.hullX = aimX;
        movement.hullY = aimY;
        movement.aimX = movement.aimY = 0;
    } else {
        const s = side < 0 ? -sin : sin;
        const x = hullX * cos - hullY * s;
        const y = hullY * cos + hullX * s;
        const length = Math.sqrt(x * x + y * y);
        movement.hullX = x / length;
        movement.hullY = y / length;
    }
    transform.rotation = Math.atan2(movement.hullY, movement.hullX);
    movement.hullRotation = transform.fRotation;
}

/**
 * Decelerate a vehicle smoothly to a halt after a Stop order (U36).
 * Returns true while still rolling, false once stopped.
 */
export function stepBraking(movement, transform, velocity, deltaTime, isClear = null) {
    const { hullX, hullY } = hullOf(movement, transform);
    const dt = Math.max(deltaTime, 1e-4);
    const decel = Math.max(movement.speed || 1, Math.abs(movement.pace)) / Math.max(movement.brakeTime || dt, dt);
    const sign = movement.pace < 0 ? -1 : 1;
    const nextPace = Math.max(0, Math.abs(movement.pace) - decel * deltaTime);
    if (
        nextPace <= 0.5
        || (typeof isClear === "function" && !isClear(hullX * sign * nextPace * deltaTime, hullY * sign * nextPace * deltaTime))
    ) {
        movement.pace = 0;
        movement.braking = false;
        if (velocity) {
            velocity.vx = 0;
            velocity.vy = 0;
        }
        return false;
    }
    movement.pace = sign * nextPace;
    if (velocity) {
        velocity.vx = hullX * movement.pace;
        velocity.vy = hullY * movement.pace;
    }
    return true;
}

/** Cosine and sine by plain arithmetic, exact enough below half a turn. */
function smallAngle(a) {
    const q = a * a;
    return {
        cos: 1 - (q / 2) * (1 - (q / 12) * (1 - (q / 30) * (1 - (q / 56) * (1 - q / 90)))),
        sin: a * (1 - (q / 6) * (1 - (q / 20) * (1 - (q / 42) * (1 - (q / 72) * (1 - q / 110)))))
    };
}
