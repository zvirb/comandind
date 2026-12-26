/**
 * `?debug=bench` — interactive 300-unit combat benchmark scene (P01).
 *
 * URL params:
 *   - `map=512` (default) or `map=1024`
 *   - `autorun=1`: automatically samples rendered frames and writes
 *     `window.__benchmarkResult` once complete for automated capture.
 */

import {
    TransformComponent,
    HealthComponent,
    UnitComponent,
    CombatComponent
} from "../ecs/Component.js";
import { TERRAIN } from "../map/TileMap.js";
import {
    PERFORMANCE_BUDGET,
    BENCHMARK_SCENARIOS,
    evaluateBudget
} from "./performanceBudget.js";
import {
    createBenchmarkWorld,
    summarizeSamples,
    readMemoryUsageMb
} from "./benchmarkRunner.js";

const TERRAIN_COLORS = {
    [TERRAIN.GROUND]: "#283028",
    [TERRAIN.WATER]: "#1e3a52",
    [TERRAIN.CLIFF]: "#47423d",
    [TERRAIN.ROAD]: "#56534b"
};

function injectStyles() {
    if (document.getElementById("bench-styles")) return;
    const style = document.createElement("style");
    style.id = "bench-styles";
    style.textContent = `
        #bench-root {
            position: fixed;
            inset: 0;
            background: #101418;
            color: #e6edf3;
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            overflow: hidden;
            z-index: 5000;
        }
        #bench-canvas {
            display: block;
            width: 100%;
            height: 100%;
        }
        #bench-hud {
            position: fixed;
            top: 14px;
            left: 14px;
            width: 380px;
            padding: 12px 14px;
            background: rgba(16, 20, 26, 0.9);
            border: 1px solid #303a47;
            border-radius: 6px;
            font-size: 12px;
            line-height: 1.5;
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
        }
        #bench-hud h1 {
            margin: 0 0 8px 0;
            font-size: 13px;
            letter-spacing: 0.04em;
            color: #79c0ff;
        }
        .bench-btns {
            display: flex;
            gap: 8px;
            margin-bottom: 10px;
        }
        .bench-btns button {
            flex: 1;
            padding: 5px 8px;
            background: #1d2633;
            color: #d0d7de;
            border: 1px solid #3b4757;
            border-radius: 4px;
            cursor: pointer;
            font: inherit;
        }
        .bench-btns button.active {
            background: #1f6feb;
            border-color: #58a6ff;
            color: #fff;
        }
        .bench-row {
            display: flex;
            justify-content: space-between;
            border-bottom: 1px solid rgba(255, 255, 255, 0.06);
            padding: 2px 0;
        }
        .bench-row:last-child {
            border-bottom: none;
        }
        .bench-pill {
            display: inline-block;
            padding: 0 6px;
            border-radius: 3px;
            font-size: 11px;
            font-weight: 700;
        }
        .bench-pass { background: #1a4d2e; color: #7ee787; }
        .bench-over { background: #5a1e24; color: #ffa198; }
        .bench-na { background: #2c333d; color: #9da7b3; }
    `;
    document.head.appendChild(style);
}

function pillHtml(passed, measured) {
    if (!measured) return "<span class=\"bench-pill bench-na\">N/A</span>";
    return passed
        ? "<span class=\"bench-pill bench-pass\">PASS</span>"
        : "<span class=\"bench-pill bench-over\">OVER</span>";
}

function renderBattlefield(ctx, width, height, env) {
    ctx.fillStyle = "#14191f";
    ctx.fillRect(0, 0, width, height);

    const viewWorldSpan = 1650;
    const scale = Math.min(width, height) / viewWorldSpan;
    const originX = env.centerX - (width * 0.54) / scale;
    const originY = env.centerY - (height * 0.58) / scale;
    const ts = env.tileSize;

    const minTx = Math.max(0, Math.floor(originX / ts));
    const maxTx = Math.min(env.mapSize - 1, Math.ceil((originX + width / scale) / ts));
    const minTy = Math.max(0, Math.floor(originY / ts));
    const maxTy = Math.min(env.mapSize - 1, Math.ceil((originY + height / scale) / ts));

    for (let ty = minTy; ty <= maxTy; ty++) {
        const sy = (ty * ts - originY) * scale;
        const sh = ts * scale + 0.6;
        for (let tx = minTx; tx <= maxTx; tx++) {
            const terrain = env.map.getTerrain(tx, ty);
            ctx.fillStyle = TERRAIN_COLORS[terrain] || TERRAIN_COLORS[TERRAIN.GROUND];
            ctx.fillRect((tx * ts - originX) * scale, sy, ts * scale + 0.6, sh);
        }
    }

    // Subtle tile grid lines
    ctx.strokeStyle = "rgba(255,255,255,0.035)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let tx = minTx; tx <= maxTx + 1; tx++) {
        const sx = (tx * ts - originX) * scale;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, height);
    }
    for (let ty = minTy; ty <= maxTy + 1; ty++) {
        const sy = (ty * ts - originY) * scale;
        ctx.moveTo(0, sy);
        ctx.lineTo(width, sy);
    }
    ctx.stroke();

    // Firing tracer lines
    ctx.lineWidth = 1.25;
    for (let i = 0; i < env.units.length; i++) {
        const u = env.units[i];
        const combat = u.getComponent(CombatComponent);
        if (!combat || !combat.target || !combat.target.active) continue;
        const t1 = u.getComponent(TransformComponent);
        const t2 = combat.target.getComponent(TransformComponent);
        const unit = u.getComponent(UnitComponent);
        if (!t1 || !t2) continue;
        ctx.strokeStyle = unit && unit.faction === "factionA"
            ? "rgba(121, 192, 255, 0.5)"
            : "rgba(255, 166, 87, 0.5)";
        ctx.beginPath();
        ctx.moveTo((t1.x - originX) * scale, (t1.y - originY) * scale);
        ctx.lineTo((t2.x - originX) * scale, (t2.y - originY) * scale);
        ctx.stroke();
    }

    // Units
    for (let i = 0; i < env.units.length; i++) {
        const u = env.units[i];
        const tr = u.getComponent(TransformComponent);
        const unit = u.getComponent(UnitComponent);
        const hp = u.getComponent(HealthComponent);
        if (!tr || !unit) continue;

        const sx = (tr.x - originX) * scale;
        const sy = (tr.y - originY) * scale;
        const r = Math.max(4, 9 * scale);

        ctx.fillStyle = unit.faction === "factionA" ? "#3b82f6" : "#f97316";
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "#0b0f14";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Facing tick
        ctx.strokeStyle = "#f0f6fc";
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(tr.rotation) * (r + 4), sy + Math.sin(tr.rotation) * (r + 4));
        ctx.stroke();

        if (hp && hp.maxHealth > 0) {
            const pct = Math.max(0, Math.min(1, hp.currentHealth / hp.maxHealth));
            const bw = r * 2.2;
            ctx.fillStyle = "rgba(0,0,0,0.65)";
            ctx.fillRect(sx - bw * 0.5, sy - r - 5, bw, 3);
            ctx.fillStyle = pct > 0.5 ? "#3fb950" : pct > 0.25 ? "#d29922" : "#f85149";
            ctx.fillRect(sx - bw * 0.5, sy - r - 5, bw * pct, 3);
        }
    }
}

export async function openBenchmarkScene() {
    injectStyles();
    const loadingScreen = document.getElementById("loading-screen");
    if (loadingScreen) loadingScreen.classList.add("hidden");

    const params = new URLSearchParams(window.location.search);
    const initialMap = Number(params.get("map")) === 1024 ? 1024 : 512;
    const autorun = params.get("autorun") === "1";

    const root = document.createElement("div");
    root.id = "bench-root";
    const canvas = document.createElement("canvas");
    canvas.id = "bench-canvas";
    const hud = document.createElement("div");
    hud.id = "bench-hud";
    root.appendChild(canvas);
    root.appendChild(hud);
    document.body.appendChild(root);

    const ctx = canvas.getContext("2d");
    const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(window.innerWidth * dpr);
        canvas.height = Math.floor(window.innerHeight * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    let env = null;
    let currentMapSize = initialMap;
    let accumulator = 0;
    let lastFrameTime = performance.now();
    let frameSamples = [];
    let simSamples = [];
    let activeFrames = 0;
    let autorunDone = false;
    const fixedDt = 1 / PERFORMANCE_BUDGET.simTickHz;

    const loadScenario = (mapSize) => {
        currentMapSize = mapSize;
        const scenario = mapSize === 1024
            ? BENCHMARK_SCENARIOS["campaign-1024"]
            : BENCHMARK_SCENARIOS["skirmish-512"];
        env = createBenchmarkWorld({
            mapSize: scenario.mapSize,
            unitCount: scenario.unitCount,
            seed: scenario.seed
        });
        accumulator = 0;
        frameSamples = [];
        simSamples = [];
        activeFrames = 0;
        autorunDone = false;
        lastFrameTime = performance.now();
    };

    loadScenario(initialMap);

    const updateHud = (fps, frameStats, simStats, mem, budget) => {
        const memText = mem.usedMb !== null ? `${mem.usedMb.toFixed(1)} MB` : "unavailable";
        hud.innerHTML = `
            <h1>PERFORMANCE BENCHMARK (P01)</h1>
            <div class="bench-btns">
                <button data-map="512" class="${currentMapSize === 512 ? "active" : ""}">512x512 (300u)</button>
                <button data-map="1024" class="${currentMapSize === 1024 ? "active" : ""}">1024x1024 (300u)</button>
            </div>
            <div class="bench-row"><span>FPS</span><span>${fps.toFixed(1)} ${pillHtml(budget.checks.fps.passed, budget.checks.fps.measured)}</span></div>
            <div class="bench-row"><span>Frame ms (avg/p95)</span><span>${frameStats.avg.toFixed(2)} / ${frameStats.p95.toFixed(2)}</span></div>
            <div class="bench-row"><span>Sim ms (avg/p95/max)</span><span>${simStats.avg.toFixed(2)} / ${simStats.p95.toFixed(2)} / ${simStats.max.toFixed(2)} ${pillHtml(budget.checks.simMs.passed, budget.checks.simMs.measured)}</span></div>
            <div class="bench-row"><span>Memory (JS Heap)</span><span>${memText} ${pillHtml(budget.checks.memoryMb.passed, budget.checks.memoryMb.measured)}</span></div>
            <div class="bench-row"><span>Active units</span><span>${env.units.length}</span></div>
            <div class="bench-row"><span>Combat attacks</span><span>${env.stats.attacks}</span></div>
            <div class="bench-row"><span>Budget (&ge;${PERFORMANCE_BUDGET.targetFps} FPS, &le;${PERFORMANCE_BUDGET.maxSimTickMs} ms)</span><span>${pillHtml(budget.passed, true)}</span></div>
        `;
        hud.querySelectorAll("button[data-map]").forEach((btn) => {
            btn.addEventListener("click", () => loadScenario(Number(btn.dataset.map)));
        });
    };

    const tick = (now) => {
        const dtMs = Math.max(0.1, Math.min(250, now - lastFrameTime));
        lastFrameTime = now;
        accumulator += dtMs / 1000;

        while (accumulator >= fixedDt) {
            const t0 = performance.now();
            env.step(fixedDt);
            simSamples.push(performance.now() - t0);
            if (simSamples.length > 180) simSamples.shift();
            accumulator -= fixedDt;
        }

        renderBattlefield(ctx, window.innerWidth, window.innerHeight, env);

        activeFrames++;
        // Skip first 5 frames so initial map setup does not skew steady-state FPS
        if (activeFrames > 5) {
            frameSamples.push(dtMs);
            if (frameSamples.length > 120) frameSamples.shift();
        }

        if (activeFrames % 10 === 0 || (autorun && !autorunDone && activeFrames >= 80)) {
            const frameStats = summarizeSamples(frameSamples);
            const simStats = summarizeSamples(simSamples);
            const fps = frameStats.avg > 0 ? Math.min(240, 1000 / frameStats.avg) : 0;
            const mem = readMemoryUsageMb();
            const budget = evaluateBudget({ fps, simMs: simStats, memoryMb: mem });
            updateHud(fps, frameStats, simStats, mem, budget);

            if (autorun && !autorunDone && activeFrames >= 80 && simStats.count > 0 && frameStats.count >= 60) {
                autorunDone = true;
                window.__benchmarkResult = {
                    done: true,
                    mapSize: currentMapSize,
                    activeUnits: env.units.length,
                    fps: Math.round(fps * 10) / 10,
                    frameMs: frameStats,
                    simMs: simStats,
                    memoryMb: mem,
                    attacks: env.stats.attacks,
                    totalDamage: Math.round(env.stats.totalDamage),
                    budget
                };
            }
        }

        requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
}
