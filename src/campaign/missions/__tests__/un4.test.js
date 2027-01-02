/**
 * UN 4 played from start to end in the real match, without drawing (CM23), by somebody who
 * brought no base along. `UN4_LEVELS`, `UN4_CAREFUL` and `MISSION_LOG` work like those of un1.test.js.
 */

import { playThrough } from "../../../../tests/helpers/playThrough.js";
import { playHour } from "../../../../tests/helpers/playUn4.js";

const LEVELS = (process.env.UN4_LEVELS || "easy").split(",");

test.each(LEVELS)("%s: a steady beginner wins it", async (difficulty) => {
    const end = await playThrough({ campaignId: "un", missionNumber: 4, difficulty }, playHour({ careful: Boolean(process.env.UN4_CAREFUL) }), 1500);
    expect(end).toMatchObject({ won: true, lost: null });
}, 400_000);
