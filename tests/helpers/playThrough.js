/** Plays a campaign mission to its end for the tests and says how it ended. */

import fs from "node:fs";
import { MissionPlayer } from "./missionPlayer.js";

const note = (text) => process.env.MISSION_LOG && fs.appendFileSync(process.env.MISSION_LOG, `${text}\n`);

/** One line of the log that `MISSION_LOG` asks for. */
function tell(p) {
    const goals = p.runtime.getGoals().filter((goal) => !goal.hidden && !goal.done);
    const open = goals.map(({ id, failed, progress }) => `${id}:${failed ? "failed" : progress || "open"}`).join(" ");
    const count = {};
    const built = {};
    for (const unit of p.units()) {
        const { unitType } = unit.getComponent("UnitComponent");
        count[unitType] = (count[unitType] ?? 0) + 1;
    }
    const own = Object.entries(count).map(([type, n]) => `${n} ${type}`).join(", ");
    for (const building of p.buildings()) {
        const { buildingType } = building.getComponent("BuildingComponent");
        built[buildingType] = (built[buildingType] ?? 0) + 1;
    }
    const base = Object.entries(built).map(([type, n]) => `${n} ${type}`).join(", ");
    const { concrete, steel, food, diesel, copper } = p.stock;
    const raiders = p.units(null, "player2").concat(p.units(null, "player3")).map((unit) => Object.values(p.placeOf(unit)).map(Math.round).join());
    note(`${p.seconds}s ${own} | raiders ${raiders.length} ${raiders.slice(0, 6).join(" ")} | stock ${concrete}/${steel}/${food}/${diesel}/${copper} | ${base} | ${open}`);
}

/**
 * @param {object} mission what `MissionPlayer.start` takes
 * @param {(p: MissionPlayer) => void} play called once a second
 * @returns {Promise<{won: boolean, lost: object|null, seconds: number}>}
 */
export async function playThrough(mission, play, seconds = 1500) {
    const player = await MissionPlayer.start(mission);
    try {
        player.run(Number(process.env.MISSION_SECONDS) || seconds, {
            play: (p) => {
                play(p);
                if (p.seconds % 20 === 0) tell(p);
            },
            until: (p) => p.runtime.awaitingFinishChoice
        });
        for (const { at, speaker, text } of player.said) note(`${at} ${speaker}: ${text.slice(0, 70)}`);
        note(`${mission.difficulty} ${player.seconds}s ${JSON.stringify(player.ended)}`);
        // With every optional goal met the match is over; otherwise the player may still play on
        const won = Boolean(player.runtime.awaitingFinishChoice) || player.ended?.outcome === "won";
        return { won, lost: won ? null : player.ended, seconds: player.seconds };
    } finally {
        player.leave();
    }
}
