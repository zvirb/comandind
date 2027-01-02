/**
 * The 24 commands for a group (LC02, docs/gameplay/ai-commands.md): what the player and a model can choose from.
 *
 * `needs` is what a command works with: a `place`, a `target` (an enemy), a `ward` (something of one's own) or a
 * `kind` of unit. With `must` it can't begin without it; else the game picks the best that the side knows of.
 * `means` is for a model to read. The player's texts are in `public/locales/<lang>/groupTasks.json`.
 */

const task = (id, means, needs = [], more = {}) => Object.freeze({ id, means, needs: Object.freeze(needs), must: false, fights: true, ...more });

export const GROUP_TASKS = Object.freeze([
    task("harass_base", "Raid the edge of the enemy base again and again: strike weakly guarded buildings, leave before defenders gather, rest, return elsewhere", ["place"]),
    task("harass_harvest", "Hunt enemy harvesters, trucks and mines to hurt their income, avoiding guns", ["place"]),
    task("patrol_base", "Drive round the own base and meet every intruder"),
    task("ambush", "Hide beside a place with guns silent, then all fire at once when several enemies are close", ["place"], { must: true }),
    task("hold_place", "Defend one place and never chase far", ["place"], { must: true }),
    task("escort", "Travel with an own unit and protect it", ["ward"]),
    task("scout", "Explore an area, avoid fights, report what is there", ["place"], { fights: false }),
    task("cut_supply", "Destroy power lines, substations, rails, pipelines and supply trucks outside the enemy base", ["place"]),
    task("hit_and_run", "Strike a target for a few seconds, drive out of reach, come back", ["target", "place"]),
    task("feint", "Show up and shoot from far to draw defenders away, give ground, don't really fight", ["target", "place"]),
    task("flank", "Go round and attack a target from the side or behind", ["target", "place"], { must: true }),
    task("siege", "Shell a strong position from as far as possible, other units stand in front of the long guns", ["target", "place"], { must: true }),
    task("guard_harvest", "Protect the own harvesters, trucks and mines"),
    task("block_way", "Close the narrowest passage near a place, such as a bridge or a road between rocks", ["place"], { must: true }),
    task("hunt", "Look for one kind of enemy unit and go past all others", ["kind"], { must: true }),
    task("rescue", "Rush to own units or buildings that are under fire, the worst place first"),
    task("cover_retreat", "Stand between the enemy and own units that are leaving, leave last"),
    task("fall_back", "Retreat in steps: one half shoots while the other drives", ["place"], { fights: false }),
    task("capture", "Fighters clear the way, then engineers take an enemy or neutral building", ["target"], { must: true }),
    task("clear_way", "Go to a place slowly and destroy every enemy and mine beside the way", ["place"], { must: true }),
    task("shadow", "Follow an enemy army at the edge of sight without fighting and report where it goes", ["target"], { fights: false }),
    task("air_cover", "Spread anti-aircraft guns over a place or unit, ignore ground enemies further away", ["ward", "place"]),
    task("take_ground", "Attack a place together, clear it, then dig in and hold it", ["place"], { must: true }),
    task("probe", "Test the defences of the enemy base from several sides, leave at the first hit, report the weakest side", ["place"], { fights: false })
]);

export const TASK_BY_ID = new Map(GROUP_TASKS.map((entry) => [entry.id, entry]));
export const TASK_IDS = Object.freeze(GROUP_TASKS.map(({ id }) => id));

/** How many losses they take. Pulling back for good begins when less than `stayShare` of their health is left. */
export const BOLDNESS = Object.freeze({
    careful: Object.freeze({ stayShare: 0.75, strikeLoss: 0.08, odds: 1.8 }),
    normal: Object.freeze({ stayShare: 0.5, strikeLoss: 0.18, odds: 0.9 }),
    all_in: Object.freeze({ stayShare: 0, strikeLoss: 0.5, odds: 0 })
});

/** Kinds of unit that `hunt` looks for. */
export const HUNT_KINDS = Object.freeze(["artillery", "tank", "infantry", "air", "ship", "truck"]);
/** When a task ends by itself: never, after one go, or after some minutes (a number). */
export const ENDS = Object.freeze(["told", "once"]);
export const MOST_MINUTES = 60;

const isNumber = (value) => typeof value === "number" && Number.isFinite(value);
const isId = (value) => Number.isInteger(value) && value > 0;

/** The order without anything that doesn't belong to it. `task: "none"` gives the units back to the player. */
export function cleanGroupTask(p) {
    const out = { task: p.task };
    if (p.task === "none") return out;
    out.bold = p.bold ?? "normal";
    out.until = p.until ?? "told";
    if (isNumber(p.x) || isNumber(p.y)) Object.assign(out, { x: p.x, y: p.y });
    if (p.targetId !== undefined && p.targetId !== null) out.targetId = p.targetId;
    if (p.kind !== undefined && p.kind !== null) out.kind = p.kind;
    if (p.by === "model") out.by = "model";
    return out;
}

export function groupTaskErrors(p) {
    if (p.task === "none") return [];
    const entry = TASK_BY_ID.get(p.task);
    if (!entry) return [`unknown group task: ${String(p.task)}`];
    const errors = [];
    if (!(p.bold in BOLDNESS)) errors.push("bold must be careful, normal or all_in");
    if (!ENDS.includes(p.until) && !(isNumber(p.until) && p.until > 0 && p.until <= MOST_MINUTES)) errors.push("until must be told, once or a number of minutes");
    if ((p.x !== undefined || p.y !== undefined) && (!isNumber(p.x) || !isNumber(p.y))) errors.push("x and y must both be finite numbers");
    if (p.targetId !== undefined && !isId(p.targetId)) errors.push("targetId must be a positive integer");
    if (p.kind !== undefined && !HUNT_KINDS.includes(p.kind)) errors.push(`unknown kind: ${String(p.kind)}`);
    const has = { place: isNumber(p.x), target: p.targetId !== undefined, ward: p.targetId !== undefined, kind: p.kind !== undefined };
    if (entry.must && !entry.needs.some((need) => has[need])) errors.push(`${p.task} needs a ${entry.needs.join(" or ")}`);
    return errors;
}
