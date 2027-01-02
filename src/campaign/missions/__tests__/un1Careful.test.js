/** UN 1 on Hard in the real match: careful play wins it (CM20). In a file of its own so both run side by side. */

import { playUn1Through } from "../../../../tests/helpers/playUn1Through.js";

test("hard: a careful player wins it", async () => {
    expect(await playUn1Through({ difficulty: "hard", careful: true })).toEqual({ won: true, lost: null });
}, 240_000);
