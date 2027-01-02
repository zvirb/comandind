/**
 * @jest-environment node
 *
 * The three maps of CI show no more faults than scripts/maps/limits.json allows (M73).
 * A row that mends a fault lowers the limits with `npm run maps:check -- --lower-limits`.
 */
import { MAPS, checkOne, nameOf, overLimit, readLimits } from "../scripts/maps/mapCheckRun.js";

test.each(MAPS.slice(0, 3).map((spec) => [nameOf(spec), spec]))("%s is within the limits", async (_, spec) => {
    expect(overLimit(await checkOne(spec), readLimits())).toEqual([]);
}, 60000);
