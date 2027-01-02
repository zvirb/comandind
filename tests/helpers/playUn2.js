/** Plays UN 2 for a `MissionHands`. */

import { COMMAND_TYPES } from "../../src/core/CommandSystem.js";

const WALL_X = 190;
const rifle = "containment-rifleman";
const PASS = [92, 143];
const NORTH_OF_PASS = [101, 124];
const CAMP = [103, 88];
const WALL = [186, 63];

/** Every piece of the belt that is missing. */
function holesInBelt(p) {
    const holes = [];
    for (let ty = 58; ty <= 68; ty++) {
        if (!p.hasOn("blast-wall", WALL_X, ty) && !(p.scene.tileMap.getBuildingAt(WALL_X, ty) > 0)) holes.push(["blast-wall", WALL_X, ty]);
    }
    return holes;
}

/** Somebody who did the tutorial: burns the crystals, mends the wall and goes where the radio says.
 * `careful` also makes more tanks, and mends the wall again when it breaks. */
export function playBelt({ careful = false } = {}) {
    const done = new Set();
    const posts = new Map();
    // Guns round the base first, then a works for more tanks, then the radar
    const works = careful ? [
        ["pillbox", 180, 66], ["pillbox", 174, 66], ["ore-works", 160, 52], ["tank-works", 160, 62], ["pillbox", 180, 68],
        ["pillbox", 188, 67], ["pillbox", 188, 58], ["radar-station", 164, 70]
    ] : [];
    const once = (key, act) => {
        if (!done.has(key) && act() !== false) done.add(key);
    };
    return (p) => {
        if (p.seconds < 4) return;
        once("burn", () => p.order(COMMAND_TYPES.HARVEST, { entityIds: p.units("crystal-burner").map(({ id }) => id), x: 190.5 * 48, y: 66.5 * 48 }));
        ["concrete", "steel"].forEach((resource) => p.seconds % 10 === 5 && once(resource, () => p.mine(resource)));

        const plan = p.goal("crystals").done && (careful || !p.goal("belt").done) ? holesInBelt(p) : [];
        if (plan.length === 0 && p.goal("belt").done) {
            while (works.length > 0 && p.hasOn(...works[0])) works.shift();
            if (works.length > 0) plan.push(works[0]);
        }
        if (p.seconds % 2 === 0 && plan.length > 0) p.build(...plan[0]);

        const column = !p.goal("furnace-column").hidden;
        const isThird = p.runtime.convoyTracker.convoys[2].trucks.length > 0;
        const front = column ? CAMP : isThird ? NORTH_OF_PASS : PASS;
        const men = p.units(rifle);
        if (p.seconds % 8 === 0 && p.standing("hut-camp").length > 0 && men.length < (careful ? 18 : 12) && (men.length < 12 || p.units("line-tank").length > 4)) p.train(rifle);
        if (careful && p.seconds % 20 === 0 && p.standing("tank-works").length > 0 && p.units("line-tank").length < 6) p.train("line-tank");

        // The first few stay at the wall, everybody else goes along with the tanks
        for (const man of men) if (!posts.has(man.id)) posts.set(man.id, [...posts.values()].filter((post) => post === WALL).length < (careful ? 7 : 5) ? WALL : null);
        const tanks = [...p.units("line-tank"), ...p.units("patrol-car")];
        const fighters = [...men, ...tanks];
        if (p.seconds % 4 === 0) p.chase(fighters);
        if (p.seconds % 10 === 2) {
            const raiders = p.units(null, "player2").map((unit) => p.placeOf(unit));
            // At the end somebody has to go and look for the last of them
            const isHunt = p.goal("furnaces-burn").done && raiders.length > 0;
            for (const unit of [...fighters, ...p.units("supply-truck")]) {
                const at = p.placeOf(unit);
                const [tx, ty] = posts.get(unit.id) ?? (isHunt ? [Math.round(raiders[0].tx), Math.round(raiders[0].ty)] : front);
                const isBusy = raiders.some((place) => Math.hypot(place.tx - at.tx, place.ty - at.ty) < 22);
                if (!isBusy && Math.hypot(at.tx - tx, at.ty - ty) > 6) p.send(tanks.includes(unit) || men.includes(unit) ? "attack" : "move", [unit], tx, ty);
            }
        }
    };
}

/** The name that check-mission.mjs looks for. */
export const playSteadily = playBelt;
