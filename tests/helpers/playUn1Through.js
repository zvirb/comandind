/** Plays UN 1 to its end for the tests and says how it ended. */

import fs from "node:fs";
import { MissionPlayer } from "./missionPlayer.js";
import { playSteadily } from "./playUn1.js";

const note = (text) => process.env.UN1_LOG && fs.appendFileSync(process.env.UN1_LOG, `${text}\n`);

/** One line of the log that `UN1_LOG` asks for. */
function tell(p) {
    const goals = p.runtime.getGoals().filter((goal) => !goal.hidden && !goal.done);
    const open = goals.map(({ id, failed, progress }) => `${id}:${failed ? "failed" : progress || "open"}`).join(" ");
    const { concrete, steel, food } = p.stock;
    note(`${p.seconds}s rifles ${p.units("containment-rifleman").length} raiders ${p.units(null, "player2").length} stock ${concrete}/${steel}/${food} ${open}`);
}

/** @returns {Promise<{won: boolean, lost: object|null}>} */
export async function playUn1Through({ difficulty, careful = false }) {
    const player = await MissionPlayer.start({ campaignId: "un", missionNumber: 1, difficulty });
    try {
        const play = playSteadily({ careful });
        player.run(Number(process.env.UN1_SECONDS) || 1500, {
            play: (p) => {
                play(p);
                if (p.seconds % 20 === 0) tell(p);
            },
            until: (p) => p.runtime.awaitingFinishChoice
        });
        for (const { at, speaker, text } of player.said) note(`${at} ${speaker}: ${text.slice(0, 70)}`);
        note(`${difficulty} ${player.seconds}s ${JSON.stringify(player.ended)}`);
        return { won: Boolean(player.runtime.awaitingFinishChoice), lost: player.ended };
    } finally {
        player.leave();
    }
}
