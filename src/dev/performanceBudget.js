/**
 * Performance budget thresholds and benchmark scenario definitions (P01).
 *
 * Downstream optimisation passes validate against these numbers:
 *   - P02 (rendering): >= 60 FPS (<= 16.67 ms/frame)
 *   - P03 (simulation): <= 8 ms average sim tick with 300 fighting units
 */

export const PERFORMANCE_BUDGET = Object.freeze({
    targetFps: 60,
    maxFrameMs: 16.67,
    maxSimTickMs: 8,
    maxMemoryMb: 512,
    simTickHz: 15
});

export const BENCHMARK_SCENARIOS = Object.freeze({
    "skirmish-512": Object.freeze({
        id: "skirmish-512",
        label: "300 units fighting (512x512)",
        mapSize: 512,
        unitCount: 300,
        seed: 42,
        warmupTicks: 15,
        sampleTicks: 90
    }),
    "campaign-1024": Object.freeze({
        id: "campaign-1024",
        label: "300 units fighting (1024x1024 late campaign)",
        mapSize: 1024,
        unitCount: 300,
        seed: 108,
        warmupTicks: 15,
        sampleTicks: 90
    })
});

/**
 * Evaluate recorded metrics against the performance budget.
 * `fps` or `memoryMb.usedMb` may be `null` when unavailable (e.g., headless sim).
 */
export function evaluateBudget(metrics, budget = PERFORMANCE_BUDGET) {
    const fpsVal = metrics && typeof metrics.fps === "number" ? metrics.fps : null;
    const simAvg = metrics && metrics.simMs && typeof metrics.simMs.avg === "number"
        ? metrics.simMs.avg
        : null;
    const memVal = metrics && metrics.memoryMb && typeof metrics.memoryMb.usedMb === "number"
        ? metrics.memoryMb.usedMb
        : null;

    const fpsPass = fpsVal === null || fpsVal >= budget.targetFps;
    const simPass = simAvg !== null && simAvg <= budget.maxSimTickMs;
    const memPass = memVal === null || memVal <= budget.maxMemoryMb;

    return {
        passed: fpsPass && simPass && memPass,
        checks: {
            fps: {
                value: fpsVal,
                target: `>= ${budget.targetFps}`,
                passed: fpsPass,
                measured: fpsVal !== null
            },
            simMs: {
                value: simAvg,
                target: `<= ${budget.maxSimTickMs} ms`,
                passed: simPass,
                measured: simAvg !== null
            },
            memoryMb: {
                value: memVal,
                target: `<= ${budget.maxMemoryMb} MB`,
                passed: memPass,
                measured: memVal !== null
            }
        }
    };
}
