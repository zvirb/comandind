/** Plays UN 1 for a `MissionHands`. */

import { UnitComponent } from "../../src/ecs/index.js";

const WALL_X = 62;
const rifle = "containment-rifleman";

/** The pieces of wall that a raid has broken. */
function brokenPieces(p) {
    const rows = [58, 59, 60, 61, 65, 66, 67, 68];
    if (!p.goal("close-gate").hidden) rows.push(62, 63, 64);
    if (!p.goal("wadi").hidden) rows.push(106, 107, 108, 109);
    return rows.filter((ty) => !p.hasOn("blast-wall", WALL_X, ty)).map((ty) => ["blast-wall", WALL_X, ty]);
}

const men = (p) => [...p.units(rifle), ...p.units("patrol-car")];

/** Somebody who did the tutorial: one building after the other, a handful of riflemen at each gap, no economy. `careful`
 * saves for walls and pillboxes, and only calls the last family when both roads are ready. */
export function playSteadily({ careful = false } = {}) {
    const plan = [
        ["coal-power-station", 47, 57],
        ["hut-camp", 47, 60],
        ...[60, 61, 65, 66].map((ty) => ["blast-wall", WALL_X, ty]),
        ...(careful ? [["ore-works", 36, 52]] : []),
        ["pillbox", 60, 61],
        ...(careful ? [["pillbox", 60, 66]] : [])
    ];
    const extraBoxes = [
        [60, 59], [60, 109], [60, 106], [60, 68],
        [54, 54], [56, 54], [55, 56], [58, 57], [57, 59], [57, 67],
        [57, 106], [57, 109]
    ];
    const spare = [...extraBoxes];
    const done = new Set();
    const posted = new Set();
    let visitor = null;
    return (p) => {
        const once = (key, act) => {
            if (!done.has(key) && act() !== false) done.add(key);
        };
        once("deploy", () => {
            const crawler = p.units().find((unit) => unit.getComponent(UnitComponent).isBuilder);
            if (crawler) p.deploy(crawler);
        });
        if (p.seconds < 5) return;
        if (careful && p.seconds % 10 === 5) ["concrete", "steel"].forEach((resource) => once(resource, () => p.mine(resource)));
        while (plan.length > 0 && p.hasOn(...plan[0])) plan.shift(); // a saved match has some of it
        if (!p.goal("wadi").hidden) {
            once("wadi walls", () => plan.unshift(...[107, 108, 109].map((ty) => ["blast-wall", WALL_X, ty]), ...(careful ? [["pillbox", 60, 107]] : [])));
        }
        if (!p.goal("close-gate").hidden) {
            once("gate walls", () => plan.unshift(...[62, 63, 64].map((ty) => ["blast-wall", WALL_X, ty]), ["pillbox", 60, 64]));
        }
        if (careful && plan.length === 0 && p.seconds > 120 && p.seconds % 10 === 0) plan.push(...brokenPieces(p));
        if (careful && plan.length === 0 && spare.length > 0 && p.stock.concrete > 40 && p.stock.steel > 40) plan.push(["pillbox", ...spare.shift()]);
        if (careful && plan.length === 0 && spare.length === 0 && p.seconds % 10 === 0 && p.stock.concrete > 55 && p.stock.steel > 55) {
            const allBoxes = [[60, 61], [60, 66], ...(p.goal("wadi").hidden ? [] : [[60, 107]]), ...(p.goal("close-gate").hidden ? [] : [[60, 64]]), ...extraBoxes];
            const missing = allBoxes.find(([bx, by]) => !p.hasOn("pillbox", bx, by));
            if (missing) plan.push(["pillbox", ...missing]);
        }
        if (p.seconds % 2 === 0 && plan.length > 0) {
            const [type, tx, ty] = plan[0];
            if (p.build(type, tx, ty)) {
                plan.shift();
            } else if (careful && type === "pillbox" && p.lastCheck && p.lastCheck.valid === false) {
                const blockers = men(p).filter((u) => {
                    const at = p.placeOf(u);
                    return Math.abs(at.tx - tx) < 2 && Math.abs(at.ty - ty) < 2;
                });
                if (blockers.length > 0) p.send("attack", blockers, 59, ty);
                plan.shift();
                if (spare.length < 4) spare.push([tx, ty]);
            }
        }
        if (p.seconds % 8 === 0 && p.standing("hut-camp").length > 0 && p.units(rifle).length < (careful && (plan.length > 0 || p.goal("close-gate").hidden) ? 8 : 14)) p.train(rifle);

        if (!p.goal("visit").hidden && !p.goal("visit").done && !visitor && !(careful && (p.goal("wadi").hidden || plan.length > 0))) {
            visitor = p.units(rifle)[0];
            p.send("move", [visitor], 98, 38);
        }
        if (careful && visitor && p.goal("visit").done && p.goal("close-gate").hidden && !done.has("recall-visitor")) {
            done.add("recall-visitor");
            p.send("attack", [visitor], 57, 62);
            visitor = null;
        }
        for (const unit of (careful ? men(p) : p.units(rifle))) {
            if (posted.has(unit.id) || unit === visitor) continue;
            posted.add(unit.id);
            const isCar = unit.getComponent(UnitComponent)?.unitType === "patrol-car";
            if (isCar) {
                p.send("attack", [unit], 56, 56);
                continue;
            }
            const isSouth = p.goal("wadi").hidden === false && posted.size % 2 === 0;
            p.send("attack", [unit], 59, isSouth ? 107 : 61 + (posted.size % 5));
        }
        if (p.seconds % 4 === 0) p.chase(men(p).filter((unit) => unit !== visitor), { accept: ({ tx }) => tx > (careful ? 51 : 40) });
    };
}
