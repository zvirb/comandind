/**
 * Unit tests for UI11 pure MatchStatsTracker and buildChartSeries.
 */

import { UnitComponent } from "../../ecs/Component.js";
import { MatchStatsTracker, STATS_RESOURCE_IDS, buildChartSeries } from "../matchStats.js";

function makeFakeWorld(units) {
    return {
        simTimeMs: 60000,
        entities: new Set(units.map((u) => ({
            active: u.active !== false,
            destroyed: Boolean(u.destroyed),
            getComponent: (Ctor) => (Ctor === UnitComponent ? u : null)
        })))
    };
}

describe("MatchStatsTracker (UI11)", () => {
    test("tracks unit counts, materials by kind, and earliest tech tier timestamps", () => {
        const tracker = new MatchStatsTracker({
            players: [
                { id: "player1", faction: "factionA", team: "1", colorIndex: 0, isHuman: true },
                { id: "player2", faction: "factionB", team: "2", colorIndex: 1, aiDifficulty: "normal" }
            ],
            sampleIntervalMs: 5000
        });

        tracker.recordUnitBuilt("player1", 3);
        tracker.recordUnitLost("player1", 1);
        tracker.recordUnitDestroyed("player1", 2);
        tracker.recordUnitBuilt("player2", 2);
        tracker.recordUnitLost("player2", 2);

        tracker.recordMaterialGathered("player1", "steel", 45);
        tracker.recordMaterialGathered("player1", "concrete", 30);
        tracker.recordMaterialGathered("player1", "crystal", 15);
        tracker.recordMaterialGathered("player1", "unknown-resource", 999);
        tracker.recordMaterialGathered("player1", "steel", -10);

        tracker.recordTierReached("player1", 2, 12000);
        tracker.recordTierReached("player1", 2, 50000); // must not overwrite earlier timestamp
        tracker.recordTierReached("player1", 3, 45000);

        const summary = tracker.summarize({
            durationMs: 60000,
            outcome: "won",
            reason: "destroy-buildings",
            winner: "player1",
            seed: 42,
            mapName: "Four Corners",
            playerId: "player1",
            playerFaction: "factionA",
            world: makeFakeWorld([
                { playerId: "player1", faction: "factionA", cost: 400 },
                { playerId: "player1", faction: "factionA", cost: 600 },
                { playerId: "player2", faction: "factionB", cost: 300, active: false }
            ])
        });

        const p1 = summary.players.find((p) => p.id === "player1");
        const p2 = summary.players.find((p) => p.id === "player2");
        expect(p1.unitsBuilt).toBe(3);
        expect(p1.unitsLost).toBe(1);
        expect(p1.unitsDestroyed).toBe(2);
        expect(p1.materialsGathered.steel).toBe(45);
        expect(p1.materialsGathered.concrete).toBe(30);
        expect(p1.materialsGathered.crystal).toBe(15);
        expect(p1.totalMaterialsGathered).toBe(90);
        expect(p1.tierReachedMs).toEqual({ 1: 0, 2: 12000, 3: 45000, 4: null });
        expect(STATS_RESOURCE_IDS).toHaveLength(10);

        expect(p2.unitsBuilt).toBe(2);
        expect(p2.unitsLost).toBe(2);
        expect(summary.samples[0].armyValue).toEqual({ player1: 1000, player2: 0 });
    });

    test("samples periodically, captures positive resource deltas, and normalizes chart series", () => {
        const tracker = new MatchStatsTracker({
            players: [
                { id: "p1", faction: "factionA", colorIndex: 0, isHuman: true },
                { id: "p2", faction: "factionC", colorIndex: 2, aiDifficulty: "hard" }
            ],
            sampleIntervalMs: 10000
        });

        tracker.sample({
            simTimeMs: 0,
            world: makeFakeWorld([{ playerId: "p1", cost: 200 }]),
            match: { resources: { p1: { steel: 35 }, p2: { steel: 35 } } }
        });
        // Too early — ignored without force
        expect(tracker.sample({ simTimeMs: 5000, match: { resources: { p1: { steel: 50 } } } })).toBeNull();

        tracker.sample({
            simTimeMs: 15000,
            world: makeFakeWorld([{ playerId: "p1", cost: 500 }, { playerId: "p2", cost: 300 }]),
            match: { resources: { p1: { steel: 85 }, p2: { steel: 55 } } }
        });

        const chart = buildChartSeries(tracker.samples, ["p1", "p2"], "armyValue");
        expect(chart.maxTimeMs).toBe(15000);
        expect(chart.maxValue).toBe(500);
        expect(chart.series[0].points).toEqual([
            { x: 0, y: 0.4, timeMs: 0, value: 200 },
            { x: 1, y: 1, timeMs: 15000, value: 500 }
        ]);
        expect(chart.series[1].points[1].y).toBeCloseTo(0.6);

        const p1 = tracker.players.get("p1");
        expect(p1.materialsGathered.steel).toBe(50);
    });
});
