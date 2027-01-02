/** UN 1 on Hard in the real match: a beginner's easy play loses it (CM20). */

import { playUn1Through } from "../../../../tests/helpers/playUn1Through.js";

test("hard: a steady beginner loses it at the boats", async () => {
    const end = await playUn1Through({ difficulty: "hard" });
    expect(end).toMatchObject({ won: false, lost: { reason: "got-in" } });
}, 240_000);
