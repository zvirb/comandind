/**
 * Rules of the Aussie Christmas mode. Pure logic, no PIXI or DOM.
 *
 * Santa's kangaroo sleigh crosses the field and drops crates on parachutes.
 * Utes collect landed crates for "cheer" and a surprise until time runs out.
 * stepChristmas() advances the state and returns what happened, so the mode
 * can draw, play and announce it.
 */

export const FIELD = Object.freeze({ width: 1600, height: 900 });
export const ROUND_SECONDS = 180;
export const PICKUP_RADIUS = 52;
export const MAX_UTES = 6;
export const START_UTES = 3;

export const SLEIGH_SPEED = 270;
/** How far past the field edge the sleigh starts and leaves (it is a long team of roos). */
export const SLEIGH_MARGIN = 620;
export const DROP_HEIGHT = 170;
const FALL_SPEED = 70;
const FIRST_SLEIGH = 2.5;
const SLEIGH_GAP = 4;
const EDGE = 130; // keeps crates off the very edge of the field

/** Pixels per second, before icy poles and prawns. */
export const UTE_SPEED = 165;
const BOOST = { factor: 1.6, seconds: 12 };
const SLOW = { factor: 0.5, seconds: 6 };

/** `weight` is the relative chance; `effect` is handled in applySurprise() or by the mode. */
export const SURPRISES = Object.freeze([
    { id: "snag", weight: 5, cheer: 15, label: "Snag in bread", line: "Snag acquired. Onions on top or underneath? Command is divided." },
    { id: "jocks", weight: 4, cheer: 10, label: "Socks and jocks", line: "Socks and jocks. Thanks, Nan." },
    { id: "thong", weight: 3, cheer: 1, label: "One left thong", line: "One thong. Left foot only. Intelligence is searching for the other." },
    { id: "pav", weight: 3, cheer: 30, label: "Pavlova", line: "Pavlova secured. New Zealand has lodged a formal complaint." },
    { id: "icy-pole", weight: 3, cheer: 10, label: "Icy pole", effect: "boost", line: "Icy poles all round. Utes going like the clappers!" },
    { id: "prawns", weight: 2, cheer: 5, label: "Warm prawns", effect: "slow", line: "Warning. Prawns were left in the sun. Windows down, drive slowly." },
    { id: "ute", weight: 2, cheer: 10, label: "Bonus ute", effect: "ute", line: "New ute ready. Your cousin wants it back by Boxing Day." },
    { id: "boomerang", weight: 2, cheer: 10, label: "Boomerang", effect: "boomerang", line: "Boomerang away! Give it a sec." },
    { id: "cricket", weight: 2, cheer: 20, label: "Backyard cricket", line: "Over the fence is six and out. You're fetching it." }
]);

const RANKS = [
    [600, "Legend of the Long Lunch"],
    [400, "Barbecue Commander"],
    [220, "Deputy Tongs Holder"],
    [90, "Esky Carrier"],
    [0, "Brought a Salad"]
];

export function createChristmasState() {
    return {
        timeLeft: ROUND_SECONDS,
        cheer: 0,
        opened: 0,
        crates: [],
        utes: [],
        sleigh: null,
        nextSleighIn: FIRST_SLEIGH,
        passes: 0,
        boostLeft: 0,
        slowLeft: 0,
        nextCrateId: 1,
        over: false
    };
}

export function pickSurprise(random = Math.random) {
    const total = SURPRISES.reduce((sum, s) => sum + s.weight, 0);
    let roll = random() * total;
    for (const surprise of SURPRISES) {
        roll -= surprise.weight;
        if (roll < 0) return surprise;
    }
    return SURPRISES[SURPRISES.length - 1];
}

export function rankFor(cheer) {
    return RANKS.find(([min]) => cheer >= min)[1];
}

export function uteSpeed(state) {
    let speed = UTE_SPEED;
    if (state.boostLeft > 0) speed *= BOOST.factor;
    if (state.slowLeft > 0) speed *= SLOW.factor;
    return speed;
}

export function clampToField(x, y, margin = 30) {
    return {
        x: Math.max(margin, Math.min(FIELD.width - margin, x)),
        y: Math.max(margin, Math.min(FIELD.height - margin, y))
    };
}

export function addCheer(state, amount) {
    state.cheer = Math.max(0, state.cheer + amount);
    return state.cheer;
}

const findCrate = (state, id) => state.crates.find((crate) => crate.id === id);

const uteReaching = (state, crate) =>
    state.utes.find((ute) => Math.hypot(ute.x - crate.x, ute.y - crate.y) <= PICKUP_RADIUS);

/**
 * Pick up a landed crate without opening it. False when it is not there to
 * take, or when a ute has already reached it (the ute wins a tie).
 */
export function takeCrate(state, id) {
    const crate = findCrate(state, id);
    if (!crate || crate.status !== "landed" || uteReaching(state, crate)) return false;
    crate.status = "carried";
    return true;
}

/** Put a carried crate back on the ground, inside the field. */
export function dropCrate(state, id, x, y) {
    const crate = findCrate(state, id);
    if (!crate || crate.status !== "carried") return false;
    Object.assign(crate, clampToField(x, y), { status: "landed", height: 0 });
    return true;
}

/** Remove a crate from play for good. */
export function loseCrate(state, id) {
    const index = state.crates.findIndex((crate) => crate.id === id);
    if (index < 0) return false;
    state.crates.splice(index, 1);
    return true;
}

/** Where along the field each crate of a pass is dropped, spread out with some wobble. */
export function planDrops(count, random) {
    const span = (FIELD.width - 2 * EDGE) / count;
    return Array.from({ length: count }, (_, i) => EDGE + (i + 0.15 + 0.7 * random()) * span);
}

function launchSleigh(state, random) {
    const dir = state.passes % 2 === 0 ? 1 : -1;
    const count = Math.min(6, 3 + Math.floor(state.passes / 2));
    const drops = planDrops(count, random);
    if (dir < 0) drops.reverse();
    state.passes++;
    state.sleigh = {
        dir,
        x: dir > 0 ? -SLEIGH_MARGIN : FIELD.width + SLEIGH_MARGIN,
        y: 280 + random() * (FIELD.height - 280 - EDGE), // point on the ground below the sleigh
        drops
    };
}

function stepSleigh(state, dt, random, events) {
    const sleigh = state.sleigh;
    if (!sleigh) {
        state.nextSleighIn -= dt;
        if (state.nextSleighIn <= 0) {
            launchSleigh(state, random);
            events.push({ type: "sleigh" });
        }
        return;
    }
    sleigh.x += sleigh.dir * SLEIGH_SPEED * dt;
    while (sleigh.drops.length && (sleigh.x - sleigh.drops[0]) * sleigh.dir >= 0) {
        const wobble = (random() - 0.5) * 260;
        const crate = {
            id: state.nextCrateId++,
            ...clampToField(sleigh.drops.shift(), sleigh.y + wobble, EDGE),
            height: DROP_HEIGHT,
            status: "falling"
        };
        state.crates.push(crate);
        events.push({ type: "drop", crate });
    }
    const gone = sleigh.dir > 0 ? sleigh.x > FIELD.width + SLEIGH_MARGIN : sleigh.x < -SLEIGH_MARGIN;
    if (gone) {
        state.sleigh = null;
        state.nextSleighIn = SLEIGH_GAP;
    }
}

function applySurprise(state, surprise) {
    addCheer(state, surprise.cheer);
    state.opened++;
    if (surprise.effect === "boost") state.boostLeft = BOOST.seconds;
    if (surprise.effect === "slow") state.slowLeft = SLOW.seconds;
}

/**
 * Advance the round. `state.utes` ([{ id, x, y }]) must be up to date.
 * @returns {Array<{type: "sleigh"|"drop"|"landed"|"surprise"|"over"}>}
 */
export function stepChristmas(state, dt, random = Math.random) {
    const events = [];
    if (state.over) return events;

    state.timeLeft = Math.max(0, state.timeLeft - dt);
    state.boostLeft = Math.max(0, state.boostLeft - dt);
    state.slowLeft = Math.max(0, state.slowLeft - dt);

    stepSleigh(state, dt, random, events);

    for (const crate of [...state.crates]) {
        if (crate.status === "falling") {
            crate.height -= FALL_SPEED * dt;
            if (crate.height <= 0) {
                crate.height = 0;
                crate.status = "landed";
                events.push({ type: "landed", crate });
            }
        }
        if (crate.status !== "landed") continue;
        const ute = uteReaching(state, crate);
        if (!ute) continue;
        const surprise = pickSurprise(random);
        loseCrate(state, crate.id);
        applySurprise(state, surprise);
        events.push({ type: "surprise", surprise, x: crate.x, y: crate.y, uteId: ute.id });
    }

    if (state.timeLeft <= 0) {
        state.over = true;
        events.push({ type: "over" });
    }
    return events;
}

/** Zoom at which the whole field just fits the window. */
export function fitZoom(screenWidth, screenHeight) {
    return Math.min(screenWidth / FIELD.width, screenHeight / FIELD.height);
}

/** Camera bounds that keep the field on screen, centred on any axis where it is smaller than the view. */
export function cameraBounds(screenWidth, screenHeight, scale) {
    const width = Math.max(FIELD.width, screenWidth / scale);
    const height = Math.max(FIELD.height, screenHeight / scale);
    return { x: (FIELD.width - width) / 2, y: (FIELD.height - height) / 2, width, height };
}
