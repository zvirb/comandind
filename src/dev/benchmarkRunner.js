import { battlefield } from "./testMaps.js";
import { createSeededRng } from "../core/fixedPoint.js";
import { World } from "../ecs/World.js";
import {
    TransformComponent,
    VelocityComponent,
    HealthComponent,
    UnitComponent,
    MovementComponent,
    CombatComponent,
    AIComponent
} from "../ecs/Component.js";
import {
    MovementSystem,
    UnitMovementSystem,
    CombatSystem,
    AISystem
} from "../ecs/System.js";
import {
    PERFORMANCE_BUDGET,
    BENCHMARK_SCENARIOS,
    evaluateBudget
} from "./performanceBudget.js";

const UNIT_ROLES = ["rifle", "rocket", "scout", "light-tank", "main-tank", "heavy-tank"];

function nowMs() {
    if (typeof performance !== "undefined" && typeof performance.now === "function") {
        return performance.now();
    }
    return Number(process.hrtime.bigint()) / 1e6;
}

function round3(value) {
    return Math.round(value * 1000) / 1000;
}

function round2(value) {
    return Math.round(value * 100) / 100;
}

/** Compute distribution stats over an array of timing samples (in ms). */
export function summarizeSamples(samples) {
    if (!Array.isArray(samples) || samples.length === 0) {
        return { count: 0, min: 0, avg: 0, p50: 0, p95: 0, max: 0 };
    }
    const sorted = [...samples].sort((a, b) => a - b);
    const count = sorted.length;
    const sum = sorted.reduce((acc, v) => acc + v, 0);
    const pick = (p) => sorted[Math.min(count - 1, Math.floor((count - 1) * p))];

    return {
        count,
        min: round3(sorted[0]),
        avg: round3(sum / count),
        p50: round3(pick(0.5)),
        p95: round3(pick(0.95)),
        max: round3(sorted[count - 1])
    };
}

/** Read current JS heap / process memory in MB when the runtime exposes it. */
export function readMemoryUsageMb() {
    if (typeof process !== "undefined" && typeof process.memoryUsage === "function") {
        const m = process.memoryUsage();
        return {
            usedMb: round2(m.heapUsed / 1048576),
            totalMb: round2(m.heapTotal / 1048576),
            rssMb: round2(m.rss / 1048576),
            source: "node-process"
        };
    }
    if (typeof performance !== "undefined" && performance.memory) {
        const m = performance.memory;
        return {
            usedMb: round2(m.usedJSHeapSize / 1048576),
            totalMb: round2(m.totalJSHeapSize / 1048576),
            rssMb: null,
            source: "browser-performance"
        };
    }
    return { usedMb: null, totalMb: null, rssMb: null, source: "unavailable" };
}

/**
 * Create a deterministic benchmark world with `unitCount` units fighting in two
 * opposing formations near the centre of a `mapSize x mapSize` battlefield.
 */
export function createBenchmarkWorld({
    mapSize = 512,
    unitCount = 300,
    seed = 42,
    tileSize = 48
} = {}) {
    const map = battlefield(mapSize, seed);
    const rng = createSeededRng(seed);
    const world = new World();

    world.addSystem(new MovementSystem(world));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(new CombatSystem(world));
    world.addSystem(new AISystem(world));

    const worldWidth = mapSize * tileSize;
    const worldHeight = mapSize * tileSize;
    const centerX = worldWidth * 0.5;
    const centerY = worldHeight * 0.5;

    const perSide = Math.ceil(unitCount / 2);
    const cols = Math.max(1, Math.ceil(Math.sqrt(perSide * 0.6)));
    const spacingX = 44;
    const spacingY = 42;
    const startGap = 110;

    const units = [];
    const spawnRecords = [];
    const stats = { attacks: 0, totalDamage: 0, respawns: 0 };
    const lastAttackTimes = new WeakMap();
    const lastHealths = new WeakMap();

    const spawnOne = (index) => {
        const isA = index < Math.floor(unitCount / 2);
        const sideIndex = isA ? index : index - Math.floor(unitCount / 2);
        const rank = Math.floor(sideIndex / cols);
        const file = sideIndex % cols;
        const rowsOnSide = Math.ceil(perSide / cols);

        const jitterX = (rng() - 0.5) * 14;
        const jitterY = (rng() - 0.5) * 14;
        const offsetX = (isA ? -1 : 1) * (startGap + rank * spacingX) + jitterX;
        const offsetY = (file - (cols - 1) * 0.5) * spacingY + jitterY;
        const spawnX = centerX + offsetX;
        const spawnY = centerY + offsetY;
        const targetX = centerX + (isA ? 1 : -1) * (startGap * 0.4 + Math.max(0, rowsOnSide - rank) * 12);
        const targetY = centerY + offsetY * 0.85;

        const faction = isA ? "factionA" : "factionB";
        const role = UNIT_ROLES[sideIndex % UNIT_ROLES.length];
        const entity = world.createEntity();

        entity.addComponent(new TransformComponent(spawnX, spawnY, isA ? 0 : Math.PI));
        entity.addComponent(new VelocityComponent(0, 0, 120));
        const health = new HealthComponent(1500);
        entity.addComponent(health);
        entity.addComponent(new UnitComponent(role, faction, 100));

        const movement = new MovementComponent(90);
        movement.setTarget(targetX, targetY);
        entity.addComponent(movement);

        const combat = new CombatComponent(14, 190, 1.5);
        entity.addComponent(combat);

        const ai = new AIComponent("attack");
        ai.alertRadius = 320;
        ai.leashRadius = 1400;
        ai.thinkInterval = 150;
        ai.spawnX = spawnX;
        ai.spawnY = spawnY;
        entity.addComponent(ai);

        world.refreshEntity(entity);
        lastAttackTimes.set(entity, combat.lastAttackTime);
        lastHealths.set(entity, health.currentHealth);

        const record = { entity, faction, role, spawnX, spawnY, targetX, targetY };
        units.push(entity);
        spawnRecords.push(record);
    };

    for (let i = 0; i < unitCount; i++) {
        spawnOne(i);
    }

    const step = (dtSeconds = 1 / PERFORMANCE_BUDGET.simTickHz) => {
        world.stepFixedTick(dtSeconds);

        for (let i = 0; i < spawnRecords.length; i++) {
            const rec = spawnRecords[i];
            const ent = rec.entity;
            const combat = ent.getComponent(CombatComponent);
            const health = ent.getComponent(HealthComponent);
            const transform = ent.getComponent(TransformComponent);
            const movement = ent.getComponent(MovementComponent);

            if (combat) {
                const prevAtk = lastAttackTimes.get(ent) || 0;
                if (combat.lastAttackTime > prevAtk) {
                    stats.attacks++;
                    lastAttackTimes.set(ent, combat.lastAttackTime);
                }
            }
            if (health) {
                const prevHp = lastHealths.get(ent);
                if (typeof prevHp === "number" && health.currentHealth < prevHp) {
                    stats.totalDamage += prevHp - health.currentHealth;
                }
                if (health.isDead && transform) {
                    // Keep the benchmark at full fighting unit count
                    health.currentHealth = health.maxHealth;
                    health.isDead = false;
                    transform.x = rec.spawnX;
                    transform.y = rec.spawnY;
                    if (movement) movement.setTarget(rec.targetX, rec.targetY);
                    if (combat) combat.target = null;
                    stats.respawns++;
                }
                lastHealths.set(ent, health.currentHealth);
            }
        }
    };

    return {
        world,
        map,
        units,
        tileSize,
        mapSize,
        seed,
        centerX,
        centerY,
        stats,
        step
    };
}

/**
 * Run one benchmark scenario headlessly and return timing + memory metrics.
 */
export function runHeadlessBenchmark(
    scenario = BENCHMARK_SCENARIOS["skirmish-512"],
    options = {}
) {
    const mapSize = options.mapSize ?? scenario.mapSize;
    const unitCount = options.unitCount ?? scenario.unitCount;
    const seed = options.seed ?? scenario.seed;
    const warmupTicks = options.warmupTicks ?? scenario.warmupTicks;
    const sampleTicks = options.sampleTicks ?? scenario.sampleTicks;
    const dtSeconds = 1 / PERFORMANCE_BUDGET.simTickHz;

    const startMem = readMemoryUsageMb();
    const tSetup0 = nowMs();
    const env = createBenchmarkWorld({ mapSize, unitCount, seed });
    const setupMs = round3(nowMs() - tSetup0);

    for (let i = 0; i < warmupTicks; i++) {
        env.step(dtSeconds);
    }

    const startAttacks = env.stats.attacks;
    const startDamage = env.stats.totalDamage;
    const simSamplesMs = [];
    let peakMb = startMem.usedMb;

    for (let i = 0; i < sampleTicks; i++) {
        const t0 = nowMs();
        env.step(dtSeconds);
        simSamplesMs.push(nowMs() - t0);

        if (i % 15 === 0) {
            const m = readMemoryUsageMb();
            if (m.usedMb !== null && (peakMb === null || m.usedMb > peakMb)) {
                peakMb = m.usedMb;
            }
        }
    }

    const endMem = readMemoryUsageMb();
    if (endMem.usedMb !== null && (peakMb === null || endMem.usedMb > peakMb)) {
        peakMb = endMem.usedMb;
    }

    const simMs = summarizeSamples(simSamplesMs);
    const simHeadroomFps = simMs.avg > 0 ? round2(Math.min(9999, 1000 / simMs.avg)) : 0;
    const memoryMb = { ...endMem, peakMb };
    const budget = evaluateBudget({ fps: null, simMs, memoryMb });

    return {
        id: scenario.id,
        label: scenario.label,
        mapSize,
        unitCount,
        seed,
        warmupTicks,
        sampleTicks,
        setupMs,
        simMs,
        fps: null,
        simHeadroomFps,
        memoryMb,
        combat: {
            attacks: env.stats.attacks - startAttacks,
            totalDamage: Math.round(env.stats.totalDamage - startDamage),
            respawns: env.stats.respawns
        },
        budget
    };
}

/** Run every standard benchmark scenario and build a serializable report. */
export function runAllBenchmarks(options = {}) {
    const scenarios = Object.values(BENCHMARK_SCENARIOS).map((scenario) =>
        runHeadlessBenchmark(scenario, options[scenario.id] || options)
    );
    const runtime = typeof process !== "undefined" && process.version
        ? `node ${process.version} (${process.platform} ${process.arch})`
        : "browser";

    return {
        schemaVersion: 1,
        recordedAt: new Date().toISOString(),
        runtime,
        budget: PERFORMANCE_BUDGET,
        scenarios
    };
}

/** Format a benchmark report as a Markdown table suitable for PRs and CI summaries. */
export function formatBenchmarkMarkdown(report) {
    const lines = [
        "### Performance Benchmark (P01)",
        "",
        `Runtime: \`${report.runtime}\` | Recorded: \`${report.recordedAt}\``,
        `Budget: >= ${report.budget.targetFps} FPS (<= ${report.budget.maxFrameMs} ms frame), <= ${report.budget.maxSimTickMs} ms sim tick avg, <= ${report.budget.maxMemoryMb} MB heap`,
        "",
        "| Scenario | Map | Units | Setup ms | Sim avg / p95 / max (ms) | Sim headroom FPS | Heap / Peak (MB) | Attacks | Budget |",
        "| --- | --- | ---: | ---: | --- | ---: | --- | ---: | --- |"
    ];

    for (const s of report.scenarios) {
        const simText = `${s.simMs.avg.toFixed(2)} / ${s.simMs.p95.toFixed(2)} / ${s.simMs.max.toFixed(2)}`;
        const memText = s.memoryMb.usedMb !== null
            ? `${s.memoryMb.usedMb.toFixed(1)} / ${(s.memoryMb.peakMb ?? s.memoryMb.usedMb).toFixed(1)}`
            : "n/a";
        const status = s.budget.passed ? "PASS" : "OVER";
        lines.push(
            `| ${s.id} | ${s.mapSize}x${s.mapSize} | ${s.unitCount} | ${s.setupMs.toFixed(1)} | ${simText} | ${s.simHeadroomFps.toFixed(1)} | ${memText} | ${s.combat.attacks} | ${status} |`
        );
    }

    return lines.join("\n");
}
