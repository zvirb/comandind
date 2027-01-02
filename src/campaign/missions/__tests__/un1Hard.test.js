/** UN 1 on Hard in the real match: a beginner's easy play loses it (CM20). */

import { playThrough } from "../../../../tests/helpers/playThrough.js";
import { playSteadily } from "../../../../tests/helpers/playUn1.js";

test("hard: a steady beginner loses it at the boats", async () => {
    const end = await playThrough({ campaignId: "un", missionNumber: 1, difficulty: "hard" }, playSteadily());
    expect(end).toMatchObject({ won: false, lost: { reason: "got-in" } });
}, 240_000);
