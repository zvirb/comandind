/**
 * UN 3 played from start to end in the real match, without drawing (CM22).
 * `UN3_LEVELS`, `UN3_CAREFUL` and `MISSION_LOG` work like those of un1.test.js.
 */

import { baseAfterUn2 } from "../../../../tests/helpers/baseAfterUn2.js";
import { playThrough } from "../../../../tests/helpers/playThrough.js";
import { playFlag } from "../../../../tests/helpers/playUn3.js";

const LEVELS = (process.env.UN3_LEVELS || "easy").split(",");

test.each(LEVELS)("%s: a steady beginner wins it", async (difficulty) => {
    const mission = { campaignId: "un", missionNumber: 3, difficulty, carryOver: await baseAfterUn2() };
    const end = await playThrough(mission, playFlag({ careful: Boolean(process.env.UN3_CAREFUL) }), 2100);
    expect(end).toMatchObject({ won: true, lost: null });
}, 400_000);
