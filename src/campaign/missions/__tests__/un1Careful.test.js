/** UN 1 on Hard in the real match: careful play wins it (CM20). In a file of its own so both run side by side. */

import { playThrough } from "../../../../tests/helpers/playThrough.js";
import { playSteadily } from "../../../../tests/helpers/playUn1.js";

test("hard: a careful player wins it", async () => {
    expect(await playThrough({ campaignId: "un", missionNumber: 1, difficulty: "hard" }, playSteadily({ careful: true }))).toMatchObject({ won: true, lost: null });
}, 240_000);
