/** Plays UN 3 for a `MissionHands`. */

import { COMMAND_TYPES } from "../../src/core/CommandSystem.js";

const rifle = "containment-rifleman";
const WEST_OF_SADDLE = [284, 200];
const SADDLE = [306, 212];
const AID_POST = [350, 256];
const INSIDE = [176, 190];
const TAGGED = (unit) => unit.getComponent("UnitComponent").missionTag;

/** Somebody who did the tutorial: waits for the first raid, goes east with everything, fetches the column and goes home.
 * `careful` also makes more tanks and sets guns behind the hole in the wall. */
export function playFlag({ careful = false } = {}) {
    const done = new Set();
    const once = (key, act) => {
        if (!done.has(key) && act() !== false) done.add(key);
    };
    const works = careful ? [["pillbox", 180, 186], ["pillbox", 180, 194], ["pillbox", 178, 190]] : [["pillbox", 180, 192]];
    return (p) => {
        if (p.seconds < 4) return;
        // Whoever lost the headquarters in the last mission starts with a builder
        const [builder] = p.units("builder");
        if (builder) {
            once("unpack", () => {
                p.deploy(builder);
                works.unshift(["coal-power-station", 173, 184], ["hut-camp", 173, 188], ["ore-works", 161, 181], ["tank-works", 165, 189]);
            });
        }
        if (works.length > 0 && p.seconds % 2 === 0) {
            if (p.hasOn(...works[0])) works.shift();
            else p.build(...works[0]);
        }
        const men = p.units(rifle).filter((unit) => TAGGED(unit) !== "stranded");
        if (p.seconds % 8 === 0 && p.standing("hut-camp").length > 0 && men.length < (careful ? 18 : 12)) p.train(rifle);
        if (p.seconds % 15 === 0 && p.standing("tank-works").length > 0 && p.units("line-tank").length < (careful ? 9 : 6)) p.train("line-tank");

        const isReached = p.goal("reach").done;
        const isHome = p.goal("home").done;
        const tanks = ["line-tank", "breaching-tank", "patrol-car"].flatMap((type) => p.units(type)).filter((unit) => TAGGED(unit) !== "column");
        const guards = men.slice(0, careful ? 8 : 4);
        const fighters = [...tanks, ...men.slice(guards.length)];
        // An empty supply truck drives home to fill up by itself, and is left alone until it is full
        const loaded = p.units("supply-truck").filter((truck) => {
            const { stock, capacity } = truck.getComponent("SupplySourceComponent");
            return stock >= (p.placeOf(truck).tx < 200 ? capacity * 0.8 : 1);
        });
        const behind = [...["siege-howitzer", "recovery-tank"].flatMap((type) => p.units(type)), ...loaded];
        const column = p.units().filter((unit) => TAGGED(unit) === "column");
        const columnEast = column.some((unit) => p.placeOf(unit).tx > 300);

        let front = INSIDE;
        // Nobody leaves while raiders are on their way to the gate
        const isQuiet = ["player2", "player3"].every((side) => p.units(null, side).every((unit) => p.placeOf(unit).tx > 262));
        if (p.seconds > (careful ? 420 : 340) && isQuiet) once("leave", () => {});
        if (!isReached && done.has("leave")) {
            const near = [...tanks].filter((unit) => p.placeOf(unit).tx > 270).length;
            if (near >= Math.min(4, tanks.length)) once("gathered", () => p.gatheredAt = p.seconds);
            const garrison = p.units(null, "player3").filter((unit) => TAGGED(unit) === "saddle").length;
            front = !done.has("gathered") || p.seconds - p.gatheredAt < 40 ? WEST_OF_SADDLE : garrison > 0 ? SADDLE : AID_POST;
        } else if (isReached && !isHome && columnEast) front = SADDLE;

        if (isReached && !isHome && p.seconds % 10 === 1) {
            for (const unit of column) if (p.placeOf(unit).tx > 180) p.send("move", [unit], INSIDE[0] - 8, INSIDE[1]);
        }
        if (p.seconds % 4 === 0) p.chase([...tanks, ...men], { sides: ["player2", "player3"] });
        if (p.seconds % 10 === 2) {
            const raiders = ["player2", "player3"].flatMap((side) => p.units(null, side)).map((unit) => p.placeOf(unit));
            for (const unit of [...fighters, ...behind, ...guards]) {
                const at = p.placeOf(unit);
                const [fx, ty] = guards.includes(unit) ? INSIDE : front;
                const tx = behind.includes(unit) && front !== INSIDE ? fx - 6 : fx;
                const isBusy = raiders.some((place) => Math.hypot(place.tx - at.tx, place.ty - at.ty) < 12);
                if ((!isBusy || (isReached && !isHome)) && Math.hypot(at.tx - tx, at.ty - ty) > 7) {
                    p.send(behind.includes(unit) && unit.getComponent("UnitComponent").unitType !== "siege-howitzer" ? "move" : "attack", [unit], tx, ty);
                }
            }
        }
        if (careful && p.isOpen("airlift") && p.seconds % 5 === 0) {
            const [helicopter] = p.units("transport-helicopter");
            const waiting = p.units(rifle).filter((unit) => TAGGED(unit) === "stranded");
            const aboard = helicopter?.getComponent("TransportComponent").passengerIds.length ?? 0;
            if (aboard === 4) once("fly home", () => p.order(COMMAND_TYPES.UNLOAD_TRANSPORT, { entityIds: [helicopter.id], x: 160.5 * 48, y: 200.5 * 48 }));
            else if (helicopter && waiting.length > 0) once("fetch", () => p.order(COMMAND_TYPES.LOAD_TRANSPORT, { entityIds: waiting.map(({ id }) => id), targetId: helicopter.id }));
        }
        if (!p.goal("one-day").hidden) once("doctor", () => p.send("move", p.units("un-doctor"), 212, 193));
    };
}

/** The name that check-mission.mjs looks for. */
export const playSteadily = playFlag;
