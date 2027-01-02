/** Plays UN 4 for a `MissionHands`. */

import { COMMAND_TYPES } from "../../src/core/CommandSystem.js";

const rifle = "containment-rifleman";
const SOLDIERS = [rifle, "line-tank", "heavy-gun-tank", "breaching-tank", "patrol-car", "siege-howitzer", "heavy-rifleman"];
const WEST_POST = [464, 464];
const NORTH_POST = [482, 450];
/** Where a careful player puts new guns, as far as the stock lasts. */
const MORE_GUNS = [["twin-gun-battery", 484, 455], ["twin-gun-battery", 466, 460], ["pillbox", 488, 455], ["pillbox", 466, 466], ["twin-gun-battery", 476, 455], ["pillbox", 464, 468], ["pillbox", 484, 452]];
const DOME = [540, 392];
const LOOKOUT = [530, 401];
const PATCHES = [[480, 522], [480, 596]];
const OFF_THE_CAUSEWAY = [482, 496];
const BY_THE_TRACK = [477, 500];
/** The old base lies behind the strait; what stands there is too far off to help. */
const isNorth = ({ ty }) => ty < 560;

/** Somebody who did the tutorial: keeps burners by the track, tanks at both roads, and shells the dome when it opens.
 * Does what the radio says: out of the camp before the third missile, and the guns are mended after it.
 * `careful` also deploys the builder for more guns on both roads, brings the old base's soldiers and new tanks over the
 * causeway, and keeps the second plane back until it is needed. */
export function playHour({ careful = false } = {}) {
    const done = new Set();
    const once = (key, act) => {
        if (!done.has(key) && act() !== false) done.add(key);
    };
    let missileAt = 0;
    return (p) => {
        if (p.seconds < 4) return;
        const ids = (entities) => entities.map(({ id }) => id);
        const order = (gun, payload) => p.order(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: [gun.id], ...payload });
        const finale = p.runtime.powerRingFinale;
        const guns = p.standing("railway-siege-gun");

        for (const gun of guns) once(`hold-${gun.id}`, () => order(gun, { order: "hold_fire" }));
        if (finale.domeOpen) for (const gun of guns) once(`fire-${gun.id}`, () => order(gun, { order: "bombard", x: (DOME[0] + 0.5) * 48, y: (DOME[1] + 0.5) * 48 }));

        // One plane goes up two minutes before four, the other when the first is gone
        const planes = p.units("spotter-plane");
        const isTime = finale.chargeSeconds > finale.fullLoadAtSeconds - 120;
        if (isTime && planes.length > 0) once(`look-${planes[0].id}`, () => p.send("move", careful ? planes.slice(0, 1) : planes, ...LOOKOUT));

        const burners = p.units("crystal-burner");
        const crystals = p.runtime.getGoals().find(({ id }) => id === "track");
        if (p.seconds % 15 === 0 && burners.length > 0) {
            const patch = PATCHES.find(([tx, ty]) => p.crystalsNear(tx, ty, 4) > 0);
            if (patch) p.order(COMMAND_TYPES.HARVEST, { entityIds: ids(burners), x: (patch[0] + 0.5) * 48, y: (patch[1] + 0.5) * 48 });
            else if (crystals) p.send("move", burners.filter((unit) => Math.hypot(p.placeOf(unit).tx - BY_THE_TRACK[0], p.placeOf(unit).ty - BY_THE_TRACK[1]) > 8), ...BY_THE_TRACK);
        }

        if (p.said.some(({ text }) => text.startsWith("They've found the battery"))) once("missile", () => { missileAt = p.seconds + 95; });
        const isMissileDue = p.seconds < missileAt;
        if (careful) {
            const crawler = p.units().find((unit) => unit.getComponent("UnitComponent").isBuilder && isNorth(p.placeOf(unit)));
            if (crawler) once("deploy", () => p.deploy(crawler));
            if (p.seconds % 15 === 5) {
                const inTheSouth = SOLDIERS.flatMap((type) => p.units(type)).filter((unit) => !isNorth(p.placeOf(unit)));
                if (inTheSouth.length > 0) p.send("attack", inTheSouth, ...OFF_THE_CAUSEWAY);
                p.train("line-tank");
            }
            if (p.seconds % 5 === 0) {
                const next = MORE_GUNS.find((spot) => !p.hasOn(...spot));
                const camp = p.standing("command-post").find((post) => isNorth(p.placeOf(post)));
                if (next && camp) p.build(...next, camp.id);
            }
        }

        const men = SOLDIERS.flatMap((type) => p.units(type)).filter((unit) => isNorth(p.placeOf(unit)));
        if (p.seconds % 4 === 0) p.chase(men, { sides: ["player2", "player3"], accept: ({ ty }) => ty > 436 && ty < 560 });
        if (p.seconds % 10 === 2) {
            const raiders = ["player2", "player3"].flatMap((side) => p.units(null, side)).map((unit) => p.placeOf(unit)).filter(({ ty }) => ty > 430);
            men.forEach((unit, i) => {
                const at = p.placeOf(unit);
                const [tx, ty] = i % 2 === 0 && !isMissileDue ? WEST_POST : NORTH_POST;
                const isBusy = !isMissileDue && raiders.some((place) => Math.hypot(place.tx - at.tx, place.ty - at.ty) < 22);
                if (!isBusy && Math.hypot(at.tx - tx, at.ty - ty) > 7) p.send("attack", [unit], tx, ty);
            });
        }
        if (p.seconds % 20 === 0) for (const gun of guns) once(`mend-${gun.id}`, () => p.isWorn(gun) && p.order(COMMAND_TYPES.REPAIR, { entityId: gun.id, enabled: true }));
    };
}

/** The name that check-mission.mjs looks for. */
export const playSteadily = playHour;
