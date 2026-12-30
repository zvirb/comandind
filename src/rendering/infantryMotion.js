/**
 * How a person on foot moves on screen: which picture of the sheet shows, and
 * which way they face. Plain logic on match time, no PIXI: a paused match holds
 * still, and nothing here changes the match.
 */

/**
 * Ground covered by one cycle of the running pictures, in px along the screen: `STRIDE` of
 * scripts/art/hd/infantry-rig.mjs at the 8.8 px per unit of the sheets. Steps timed by it don't slide.
 */
export const STRIDE_PX = 29;
/** The camera looks down at an angle, so a step up or down the screen is drawn shorter than one to the side. */
const DEPTH = Math.sin(50 * Math.PI / 180);

/** Slower than this is being nudged by others, not going somewhere. */
const MOVING_PX_S = 8;
/** How long someone keeps running after the last movement, so a short hold-up doesn't make them flicker. */
const STOP_MS = 90;
/** Turning on the spot, in radians per ms: a half turn takes a third of a second. */
const TURN_PER_MS = Math.PI / 330;
/** How long the weapon takes to come up or go down, and how long it stays up after the last target. */
const AIM_MS = 160;
const LOWER_AFTER_MS = 700;
/** The pictures of one shot: the kick, and the weapon coming back. The last picture holds the aim. */
const SHOT_MS = 170;
const BREATH_MS = 2600;
const PRONE_SHIFT_MS = 900;
export const FALL_MS = 620;

const TURN = Math.PI * 2;
/** An angle from -180 to 180 degrees. */
const wrap = (angle) => angle - TURN * Math.round(angle / TURN);
const clamp = (value) => Math.min(1, Math.max(0, value));
const pick = (share, count) => Math.min(count - 1, Math.floor(share * count));

/** Where a soldier is in their movement. `seed` keeps a squad from breathing and stepping as one. */
export function startMotion({ x, y, heading, now, seed = 0 }) {
    const offset = (seed * 0.618034) % 1;
    return { x, y, now, heading, course: heading, wanted: heading, phase: offset, offset, movedAt: -Infinity, seenAt: -Infinity, shotAt: -Infinity, aim: 0, prone: false };
}

/**
 * Take a soldier to the moment `now`.
 *
 * @param {object} motion from `startMotion`, changed in place
 * @param {object} state
 * @param {number} state.now match time in ms
 * @param {number} state.course which way the engine has them going, in radians
 * @param {number|null} state.aimAt the direction of their target, or null
 * @param {number} state.shotAt match time of their last shot
 */
export function advanceMotion(motion, { x, y, now, course, aimAt = null, shotAt = -Infinity, prone = false }) {
    const ms = Math.max(0, now - motion.now);
    const [dx, dy] = [x - motion.x, y - motion.y];
    const running = now - motion.movedAt < STOP_MS;
    Object.assign(motion, { x, y, now, prone: Boolean(prone) });
    if (ms === 0) return motion;

    const speed = Math.hypot(dx, dy) / ms * 1000;
    if (speed >= MOVING_PX_S) {
        motion.movedAt = now;
        motion.phase = (motion.phase + Math.hypot(dx, dy / DEPTH) / STRIDE_PX) % 1;
    } else if (running) {
        // Bring the feet together instead of freezing in mid-step
        motion.phase = (motion.phase + ms / 700) % 1;
    }
    const isMoving = now - motion.movedAt < STOP_MS;

    if (aimAt !== null) motion.seenAt = now;
    if (shotAt > motion.shotAt) motion.shotAt = shotAt;
    const isUp = !isMoving && (now - motion.seenAt < LOWER_AFTER_MS || now - motion.shotAt < LOWER_AFTER_MS);
    motion.aim = isMoving ? 0 : clamp(motion.aim + (isUp ? ms : -ms) / AIM_MS);

    if (isMoving || course !== motion.course) motion.wanted = course;
    if (!isMoving && aimAt !== null) motion.wanted = aimAt;
    motion.course = course;
    const left = wrap(motion.wanted - motion.heading);
    motion.heading = wrap(motion.heading + Math.sign(left) * Math.min(Math.abs(left), TURN_PER_MS * ms));
    return motion;
}

/**
 * The picture for this moment.
 * @param {object} motion
 * @param {(animation: string) => number} count how many pictures the sheet has of an animation, 0 for none
 */
export function motionPicture({ now, movedAt, shotAt, phase, aim, offset, prone = false }, count) {
    if (prone && count("prone") > 0) {
        const shift = ((now / PRONE_SHIFT_MS) + phase + offset) % 1;
        return { animation: "prone", frame: pick(shift, count("prone")) };
    }
    if (now - movedAt < STOP_MS && count("move")) return { animation: "move", frame: pick(phase, count("move")) };
    const shot = now - shotAt;
    if (aim > 0 && count("fire")) {
        const last = count("fire") - 1;
        // A shot shows at once, also when the weapon was still on its way up
        if (shot < SHOT_MS) return { animation: "fire", frame: pick(Math.max(0, shot) / SHOT_MS, Math.max(1, last)) };
        if (aim < 1 && count("aim")) return { animation: "aim", frame: pick(aim, count("aim")) };
        return { animation: "fire", frame: last };
    }
    return { animation: "idle", frame: pick((now / BREATH_MS + offset) % 1, Math.max(1, count("idle"))) };
}
