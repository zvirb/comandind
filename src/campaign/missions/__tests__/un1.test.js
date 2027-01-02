/**
 * UN 1 played from start to end in the real match, without drawing (CM20).
 * Other levels: `UN1_LEVELS=normal,hard npx jest missions/__tests__/un1.test`;
 * `UN1_CAREFUL=1` lets the careful player play them, `MISSION_LOG=<file>` writes what happens.
 */

import { playThrough } from "../../../../tests/helpers/playThrough.js";
import { playSteadily } from "../../../../tests/helpers/playUn1.js";

const LEVELS = (process.env.UN1_LEVELS || "easy").split(",");

test.each(LEVELS)("%s: a steady beginner wins it", async (difficulty) => {
    const end = await playThrough({ campaignId: "un", missionNumber: 1, difficulty }, playSteadily({ careful: Boolean(process.env.UN1_CAREFUL) }));
    expect(end).toMatchObject({ won: true, lost: null });
}, 240_000);
