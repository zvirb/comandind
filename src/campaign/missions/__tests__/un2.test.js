/**
 * UN 2 played from start to end in the real match, without drawing (CM21).
 * `UN2_LEVELS`, `UN2_CAREFUL` and `MISSION_LOG` work like those of un1.test.js.
 */

import { baseAfterUn1 } from "../../../../tests/helpers/baseAfterUn1.js";
import { playThrough } from "../../../../tests/helpers/playThrough.js";
import { playBelt } from "../../../../tests/helpers/playUn2.js";

const LEVELS = (process.env.UN2_LEVELS || "easy").split(",");

test.each(LEVELS)("%s: a steady beginner wins it", async (difficulty) => {
    const mission = { campaignId: "un", missionNumber: 2, difficulty, carryOver: await baseAfterUn1() };
    const end = await playThrough(mission, playBelt({ careful: Boolean(process.env.UN2_CAREFUL) }), 2100);
    expect(end).toMatchObject({ won: true, lost: null });
}, 300_000);
