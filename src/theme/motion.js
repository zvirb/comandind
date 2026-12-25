/** DS17 motion tokens: interface times in real milliseconds, world times in Medium-speed milliseconds. */
export const DURATION = Object.freeze({
    press: 60,
    fast: 120,
    base: 180,
    slow: 260,
    screen: 320
});

export const EASING = Object.freeze({
    out: "cubic-bezier(0.2, 0.8, 0.2, 1)",
    in: "cubic-bezier(0.6, 0, 0.9, 0.4)",
    "in-out": "cubic-bezier(0.6, 0, 0.3, 1)",
    lever: "cubic-bezier(0.3, 1.25, 0.5, 1)"
});

/** Looping interface signals. `null` means it holds still when motion is reduced. */
export const PULSE = Object.freeze({ ready: 1200, warning: 800, learned: 2400 });

/** World feedback after an order (DS12). */
export const MARKER = Object.freeze({ move: 450, attack: 600, rally: 450, denied: 300 });

/** Seconds a building takes to rise after it is placed, by its longest side in tiles (DS14). */
const RAISE_SECONDS = Object.freeze([1.2, 1.8, 2.4]);
const SELL_FACTOR = 0.6;

/** Build-up and sell animation length in ms at Medium speed; `speed` is the DS19 multiplier. */
export function buildingMotion(width, height, speed = 1) {
    const longest = Math.min(Math.max(width, height, 1), RAISE_SECONDS.length);
    const raise = RAISE_SECONDS[longest - 1] * 1000;
    return { raise: Math.round(raise / speed), sell: Math.round((raise * SELL_FACTOR) / speed) };
}

/** An interface duration, or 0 when the player has reduced motion on (DS22). */
export function duration(name, reducedMotion = false) {
    if (!(name in DURATION)) throw new Error(`Unknown duration: ${name}`);
    return reducedMotion ? 0 : DURATION[name];
}
