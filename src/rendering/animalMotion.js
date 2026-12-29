/**
 * Pure simulation-time animation driver for 16-facing 3D animals (RA12).
 * Mirrors `infantryMotion.js`: zero PIXI/DOM, paused matches stand still,
 * distance-paced walk/run cycles prevent sliding hooves, and heading turns
 * smoothly toward the animal's travel direction.
 */

const DEPTH = Math.sin((50 * Math.PI) / 180);
const TURN_PER_MS = Math.PI / 380;
const CYCLE_MS = 11000;
const GRAZE_SHARE = 0.75;
const GRAZE_MS = 1800;
const IDLE_MS = 1250;
export const ANIMAL_FALL_MS = 520;

const TURN = Math.PI * 2;
const wrap = (angle) => angle - TURN * Math.round(angle / TURN);
const pick = (share, count) => Math.min(count - 1, Math.floor(Math.max(0, share % 1) * count));

/** Initial motion state for an animal. `seed` desynchronises herd grazing and steps. */
export function startAnimalMotion({ x, y, heading = 0, now = 0, seed = 0 }) {
    const offset = Math.abs((seed * 0.618034) % 1);
    return { x, y, now, heading, moving: false, fleeing: false, phase: offset, offset };
}

/**
 * Advance an animal's motion state to match time `now`.
 * @param {object} motion mutated in place
 */
export function advanceAnimalMotion(motion, { x, y, now, course = motion.heading, moving = false, fleeing = false, stridePx = 18 }) {
    const ms = Math.max(0, now - motion.now);
    const dx = x - motion.x;
    const dy = y - motion.y;
    Object.assign(motion, { x, y, now, moving: Boolean(moving), fleeing: Boolean(fleeing) });
    if (ms === 0) return motion;

    if (moving) {
        const dist = Math.hypot(dx, dy / DEPTH);
        motion.phase = (motion.phase + dist / Math.max(4, stridePx)) % 1;
        const left = wrap(course - motion.heading);
        motion.heading = wrap(motion.heading + Math.sign(left) * Math.min(Math.abs(left), TURN_PER_MS * ms));
    }
    return motion;
}

/**
 * Select the animation name and frame index for the animal's current state.
 * @param {object} motion
 * @param {(animation: string) => number} count number of frames available for an animation
 */
export function animalMotionPicture(motion, count) {
    if (motion.moving && motion.fleeing && count("run")) {
        return { animation: "run", frame: pick(motion.phase, count("run")) };
    }
    if (motion.moving && count("walk")) {
        return { animation: "walk", frame: pick(motion.phase, count("walk")) };
    }
    const cyclePos = ((motion.now / CYCLE_MS) + motion.offset) % 1;
    const feed = count("graze") ? "graze" : count("eat") ? "eat" : null;
    if (cyclePos < GRAZE_SHARE && feed) {
        return { animation: feed, frame: pick((motion.now / GRAZE_MS) + motion.offset, count(feed)) };
    }
    if (count("idle")) {
        return { animation: "idle", frame: pick((motion.now / IDLE_MS) + motion.offset, count("idle")) };
    }
    const fallback = feed ?? "graze";
    return { animation: fallback, frame: pick((motion.now / GRAZE_MS) + motion.offset, Math.max(1, count(fallback))) };
}

/** Resolve the collapse animation name (`death` on RA12 sheets, `fall` on GV* sheets). */
export function animalFallAnimation(count) {
    return count("death") ? "death" : count("fall") ? "fall" : null;
}
