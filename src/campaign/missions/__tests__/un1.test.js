/**
 * UN 1 played from start to end in the real match, without drawing (CM20).
 * `UN1_LEVELS=easy,normal,hard npx jest missions/__tests__/un1` plays more levels.
 */

import fs from "node:fs";
import { CommandComponent, MovementComponent, UnitComponent } from "../../../ecs/index.js";
import { FuelComponent } from "../../../ecs/supply/fuel.js";
import { MissionPlayer } from "../../../../tests/helpers/missionPlayer.js";
import { playSteadily } from "../../../../tests/helpers/playUn1.js";

const LEVELS = (process.env.UN1_LEVELS || "easy").split(",");
const note = (text) => process.env.UN1_LOG && fs.appendFileSync(process.env.UN1_LOG, `${text}\n`);

/** One line of the log that `UN1_LOG` asks for. */
function tell(p) {
    const goals = p.runtime.getGoals().filter((goal) => !goal.hidden && !goal.done);
    if (p.seconds % 200 === 0) note(`  last check ${JSON.stringify(p.lastCheck)?.slice(0, 200)} asked ${JSON.stringify(p.asked)} gate ${[62, 63, 64].map((ty) => { const id = p.scene.tileMap.getBuildingAt(62, ty); return `${id}:${p.buildings("blast-wall").some((wall) => wall.id === id)}`; })} sites ${JSON.stringify(p.base.pendingSites ?? p.base.sites ?? null)?.slice(0, 200)} ready ${p.base.yardOf("player1").ready} queue ${JSON.stringify(p.base.yardOf("player1").queue).slice(0, 300)}`);
    if (p.seconds % 200 === 0) note(`  raiders at ${p.units(null, "player2").map((raider) => [raider.getComponent(UnitComponent).unitType, ...Object.values(p.placeOf(raider)).map(Math.round), raider.getComponent(CommandComponent)?.currentCommand, raider.getComponent(FuelComponent)?.amount, raider.getComponent(MovementComponent)?.isMoving]).join(" ")}`);
    note(`${p.seconds}s rifles ${p.units("containment-rifleman").length} raiders ${p.units(null, "player2").length} stock ${p.stock.concrete}/${p.stock.steel}/${p.stock.food} ${goals.map(({ id, failed, progress }) => `${id}:${failed ? "failed" : progress || "open"}`).join(" ")}`);
}

let player;
afterEach(() => player?.leave());

test.each(LEVELS)("%s: a steady beginner wins it", async (difficulty) => {
    player = await MissionPlayer.start({ campaignId: "un", missionNumber: 1, difficulty });
    const play = playSteadily({ careful: Boolean(process.env.UN1_CAREFUL) });
    const playAndTell = (p) => {
        play(p);
        if (p.seconds % 20 === 0) tell(p);
    };
    player.run(Number(process.env.UN1_SECONDS) || 1500, { play: playAndTell, until: (p) => p.runtime.awaitingFinishChoice });
    for (const { at, speaker, text } of player.said) note(`${at} ${speaker}: ${text.slice(0, 70)}`);
    note(`${difficulty} ${player.seconds}s ${JSON.stringify(player.ended)}`);
    expect(player.ended).toBeNull();
    expect(player.runtime.awaitingFinishChoice).toBe(true);
}, 240_000);
