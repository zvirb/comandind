import {
    PERFORMANCE_BUDGET,
    BENCHMARK_SCENARIOS,
    evaluateBudget
} from "../performanceBudget.js";
import {
    summarizeSamples,
    createBenchmarkWorld,
    runHeadlessBenchmark,
    formatBenchmarkMarkdown
} from "../benchmarkRunner.js";

describe("P01 performance budget & benchmark runner", () => {
    test("defines the P02/P03 target thresholds and 512/1024 300-unit scenarios", () => {
        expect(PERFORMANCE_BUDGET.targetFps).toBe(60);
        expect(PERFORMANCE_BUDGET.maxSimTickMs).toBe(8);
        expect(BENCHMARK_SCENARIOS["skirmish-512"].mapSize).toBe(512);
        expect(BENCHMARK_SCENARIOS["skirmish-512"].unitCount).toBe(300);
        expect(BENCHMARK_SCENARIOS["campaign-1024"].mapSize).toBe(1024);
        expect(BENCHMARK_SCENARIOS["campaign-1024"].unitCount).toBe(300);
    });

    test("summarizeSamples computes min, avg, p50, p95, max", () => {
        expect(summarizeSamples([])).toEqual({
            count: 0,
            min: 0,
            avg: 0,
            p50: 0,
            p95: 0,
            max: 0
        });
        const stats = summarizeSamples([1, 2, 3, 4, 5]);
        expect(stats.count).toBe(5);
        expect(stats.min).toBe(1);
        expect(stats.max).toBe(5);
        expect(stats.avg).toBe(3);
        expect(stats.p50).toBe(3);
        expect(stats.p95).toBeGreaterThanOrEqual(4);
    });

    test("evaluateBudget flags over-budget FPS, sim ms, and memory", () => {
        const passing = evaluateBudget({
            fps: 60,
            simMs: { avg: 4.5 },
            memoryMb: { usedMb: 120 }
        });
        expect(passing.passed).toBe(true);

        const slowSim = evaluateBudget({
            fps: 60,
            simMs: { avg: 12.1 },
            memoryMb: { usedMb: 120 }
        });
        expect(slowSim.passed).toBe(false);
        expect(slowSim.checks.simMs.passed).toBe(false);

        const lowFps = evaluateBudget({
            fps: 42,
            simMs: { avg: 4.5 },
            memoryMb: { usedMb: 120 }
        });
        expect(lowFps.passed).toBe(false);
        expect(lowFps.checks.fps.passed).toBe(false);

        const highMem = evaluateBudget({
            fps: null,
            simMs: { avg: 3.0 },
            memoryMb: { usedMb: 700 }
        });
        expect(highMem.passed).toBe(false);
        expect(highMem.checks.memoryMb.passed).toBe(false);
        expect(highMem.checks.fps.measured).toBe(false);
    });

    test("createBenchmarkWorld spawns 300 units deterministically across two factions", () => {
        const a = createBenchmarkWorld({ mapSize: 64, unitCount: 300, seed: 7 });
        const b = createBenchmarkWorld({ mapSize: 64, unitCount: 300, seed: 7 });
        expect(a.units).toHaveLength(300);
        expect(b.units).toHaveLength(300);
        expect(a.units[0].getComponent("TransformComponent").x)
            .toBe(b.units[0].getComponent("TransformComponent").x);
        expect(a.units[299].getComponent("TransformComponent").y)
            .toBe(b.units[299].getComponent("TransformComponent").y);
    });

    test("runHeadlessBenchmark records positive sim time and active combat", () => {
        const result = runHeadlessBenchmark(BENCHMARK_SCENARIOS["skirmish-512"], {
            mapSize: 64,
            unitCount: 40,
            warmupTicks: 5,
            sampleTicks: 10
        });
        expect(result.simMs.count).toBe(10);
        expect(Number.isFinite(result.simMs.avg)).toBe(true);
        expect(result.simMs.avg).toBeGreaterThanOrEqual(0);
        expect(result.combat.attacks).toBeGreaterThan(0);
        expect(result.combat.totalDamage).toBeGreaterThan(0);

        const md = formatBenchmarkMarkdown({
            runtime: "test-runtime",
            recordedAt: "2026-12-26T00:00:00.000Z",
            budget: PERFORMANCE_BUDGET,
            scenarios: [result]
        });
        expect(md).toContain("skirmish-512");
        expect(md).toContain("64x64");
    });
});
