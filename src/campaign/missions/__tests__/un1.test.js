/**
 * UN 1 played from start to end in the real match, without drawing (CM20).
 * Other levels: `UN1_LEVELS=normal,hard npx jest missions/__tests__/un1.test`;
 * `UN1_CAREFUL=1` lets the careful player play them, `UN1_LOG=<file>` writes what happens.
 */

import { playUn1Through } from "../../../../tests/helpers/playUn1Through.js";

const LEVELS = (process.env.UN1_LEVELS || "easy").split(",");

test.each(LEVELS)("%s: a steady beginner wins it", async (difficulty) => {
    const end = await playUn1Through({ difficulty, careful: Boolean(process.env.UN1_CAREFUL) });
    expect(end).toEqual({ won: true, lost: null });
}, 240_000);
