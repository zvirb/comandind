/**
 * Gate tests for AI08: Headless AI vs AI harness.
 * Runs 3 distinct seeds and asserts decisive completion within 20 game minutes,
 * real economy/production/combat stats, and bit-for-bit determinism.
 */

import fs from "node:fs";
import path from "node:path";
import { runHeadlessBatch, runHeadlessMatch } from "../HeadlessMatchRunner.js";

const DATA_DIR = path.resolve(process.cwd(), "public/assets/data");
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8"));

const DATA_OPTIONS = {
    buildOrders: readJson("buildOrders.json"),
    buildingDefs: readJson("buildings.json"),
    unitDefs: readJson("units.json"),
    rules: readJson("rules.json"),
    maxGameMinutes: 20
};

describe("HeadlessMatchRunner (AI08)", () => {
    test("finishes 3 distinct seeds decisively within 20 game minutes", () => {
        const batch = runHeadlessBatch([101, 202, 303], DATA_OPTIONS);
        expect(batch.matches).toHaveLength(3);
        expect(batch.completedCount).toBe(3);
        expect(batch.allFinishedInTime).toBe(true);
        expect(batch.maxDurationMs).toBeLessThanOrEqual(20 * 60 * 1000);

        for (const match of batch.matches) {
            expect(match.outcome).toBe("victory");
            expect(["factionA", "factionB"]).toContain(match.winner);
            expect(match.durationMs).toBeGreaterThan(0);
            expect(match.durationMs).toBeLessThanOrEqual(20 * 60 * 1000);

            const totalUnitsLost = match.stats.factionA.unitsLost + match.stats.factionB.unitsLost;
            const totalBuildingsLost = match.stats.factionA.buildingsLost + match.stats.factionB.buildingsLost;
            expect(totalUnitsLost).toBeGreaterThan(0);
            expect(totalBuildingsLost).toBeGreaterThan(0);

            for (const f of ["factionA", "factionB"]) {
                expect(match.stats[f].commandsIssued).toBeGreaterThan(0);
                expect(match.stats[f].unitsBuilt).toBeGreaterThan(0);
                expect(match.stats[f].buildingsBuilt).toBeGreaterThan(0);
            }
        }
    });

    test("is strictly deterministic for identical seeds", () => {
        const runA = runHeadlessMatch({ ...DATA_OPTIONS, seed: 101 });
        const runB = runHeadlessMatch({ ...DATA_OPTIONS, seed: 101 });
        expect(runA).toEqual(runB);
    });
});
