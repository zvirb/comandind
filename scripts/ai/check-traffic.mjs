#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * CLI runner for QA27 real-match traffic checks.
 *
 * Usage:
 *   npm run traffic:check
 *   node scripts/ai/check-traffic.mjs --out /tmp/traffic
 *   node scripts/ai/check-traffic.mjs --seeds 4,11 --players 4 --minutes 10
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createCanvas } from "canvas";
import {
    CANONICAL_TRAFFIC_MATCHES,
    STUCK_LONG_SEC,
    formatTrafficTable,
    renderAsciiTrafficMap,
    runTrafficBatchParallel
} from "../../src/ai/headless/trafficCheck.js";
import { TERRAIN } from "../../src/map/TileMap.js";

function parseArgs(argv) {
    const opts = {
        seeds: null,
        players: null,
        minutes: null,
        out: null,
        concurrency: null,
        biome: "temperate",
        difficulty: "normal"
    };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === "--seeds" && argv[i + 1]) {
            opts.seeds = argv[++i].split(",").map(Number).filter(Number.isFinite);
        } else if (arg === "--players" && argv[i + 1]) {
            opts.players = Number(argv[++i]);
        } else if (arg === "--minutes" && argv[i + 1]) {
            opts.minutes = Number(argv[++i]);
        } else if (arg === "--concurrency" && argv[i + 1]) {
            opts.concurrency = Number(argv[++i]);
        } else if (arg === "--biome" && argv[i + 1]) {
            opts.biome = argv[++i];
        } else if (arg === "--difficulty" && argv[i + 1]) {
            opts.difficulty = argv[++i];
        } else if (arg === "--out" && argv[i + 1]) {
            opts.out = argv[++i];
        }
    }
    return opts;
}

function getCommitSha() {
    try {
        return execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
    } catch {
        return "unknown";
    }
}

const TERRAIN_COLORS = {
    [TERRAIN.WATER]: "#2c5570",
    [TERRAIN.SHORE]: "#c8b382",
    [TERRAIN.GROUND]: "#5a7048",
    [TERRAIN.EARTH]: "#8c744f",
    [TERRAIN.ROAD]: "#63666a",
    [TERRAIN.CLIFF]: "#59483b",
    [TERRAIN.TREES]: "#364f2c",
    [TERRAIN.CRYSTAL]: "#34b87a",
    [TERRAIN.BRIDGE]: "#a68b60"
};

function renderContactSheetPng(results, outPath, commitSha) {
    const width = 1500;
    const height = 980;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#161a1d";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "#eef1f4";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(`QA27 Real-Match Traffic Check — commit ${commitSha}`, 32, 42);
    ctx.fillStyle = "#9aa4ad";
    ctx.font = "14px sans-serif";
    ctx.fillText(
        "Stuck: < 0.5 tile in 10 s (excluding firing, loading/unloading, unpacking, out of fuel, waiting at working dock).  Inside bldg: B34.  No way: moving with no route.",
        32,
        66
    );

    const cols = 3;
    const rows = 2;
    const padX = 28;
    const padTop = 90;
    const gap = 22;
    const cellW = Math.floor((width - padX * 2 - gap * (cols - 1)) / cols);
    const cellH = Math.floor((height - padTop - 28 - gap * (rows - 1)) / rows);

    for (let i = 0; i < Math.min(results.length, 5); i++) {
        const res = results[i];
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = padX + col * (cellW + gap);
        const y = padTop + row * (cellH + gap);

        ctx.fillStyle = "#20262b";
        ctx.fillRect(x, y, cellW, cellH);
        ctx.strokeStyle = "#39424a";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, cellW, cellH);

        ctx.fillStyle = "#eef1f4";
        ctx.font = "bold 16px sans-serif";
        ctx.fillText(
            `Seed ${res.seed}  |  ${res.players}p  ${res.minutes}m  (${res.mapTiles}x${res.mapTiles})`,
            x + 14,
            y + 26
        );
        ctx.fillStyle = res.stuck.over30s > 0 || res.insideBuilding.events > 0 ? "#f39c6b" : "#8dd3a5";
        ctx.font = "13px sans-serif";
        ctx.fillText(
            `stuck ${res.stuck.events} (>=30s: ${res.stuck.over30s}, ${res.stuck.lostUnitSec}s)  |  in bldg ${res.insideBuilding.events}  |  no way ${res.movingNoWay.events}`,
            x + 14,
            y + 46
        );

        const snap = res.mapSnapshot;
        if (!snap) continue;
        const mapBoxSize = Math.min(cellW - 28, cellH - 72);
        const mx = x + Math.floor((cellW - mapBoxSize) / 2);
        const my = y + 58;
        const pxW = mapBoxSize / snap.width;
        const pxH = mapBoxSize / snap.height;

        for (let ty = 0; ty < snap.height; ty++) {
            for (let tx = 0; tx < snap.width; tx++) {
                ctx.fillStyle = TERRAIN_COLORS[snap.cells[ty * snap.width + tx]] || "#5a7048";
                ctx.fillRect(mx + tx * pxW, my + ty * pxH, Math.ceil(pxW), Math.ceil(pxH));
            }
        }
        ctx.strokeStyle = "#0e1214";
        ctx.lineWidth = 1;
        ctx.strokeRect(mx, my, mapBoxSize, mapBoxSize);

        const toPx = (tx, ty) => [
            mx + (tx / snap.mapWidth) * mapBoxSize,
            my + (ty / snap.mapHeight) * mapBoxSize
        ];

        // Mines
        for (const m of snap.mines || []) {
            const [px, py] = toPx(m.x, m.y);
            ctx.fillStyle = "#d99b26";
            ctx.fillRect(px - 3, py - 3, 6, 6);
        }
        // Starting bases
        for (const s of snap.starts || []) {
            const [px, py] = toPx(s.x, s.y);
            ctx.fillStyle = "#ffffff";
            ctx.strokeStyle = "#111619";
            ctx.lineWidth = 1.5;
            ctx.fillRect(px - 5, py - 5, 10, 10);
            ctx.strokeRect(px - 5, py - 5, 10, 10);
        }
        // Moving no way (cyan ring)
        for (const e of res.movingNoWay.incidents) {
            const [px, py] = toPx(e.tx, e.ty);
            ctx.beginPath();
            ctx.arc(px, py, 6, 0, Math.PI * 2);
            ctx.strokeStyle = "#22d3ee";
            ctx.lineWidth = 2;
            ctx.stroke();
        }
        // Stuck < 30s (amber)
        for (const e of res.stuck.incidents) {
            if (e.durationSec >= STUCK_LONG_SEC) continue;
            const [px, py] = toPx(e.tx, e.ty);
            ctx.beginPath();
            ctx.arc(px, py, 5, 0, Math.PI * 2);
            ctx.fillStyle = "#f59e0b";
            ctx.fill();
            ctx.strokeStyle = "#111619";
            ctx.lineWidth = 1;
            ctx.stroke();
        }
        // Stuck >= 30s (red with white ring)
        for (const e of res.stuck.incidents) {
            if (e.durationSec < STUCK_LONG_SEC) continue;
            const [px, py] = toPx(e.tx, e.ty);
            ctx.beginPath();
            ctx.arc(px, py, 7, 0, Math.PI * 2);
            ctx.fillStyle = "#ef4444";
            ctx.fill();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1.5;
            ctx.stroke();
        }
        // Inside building (magenta square)
        for (const e of res.insideBuilding.incidents) {
            const [px, py] = toPx(e.tx, e.ty);
            ctx.fillStyle = "#e879f9";
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1.5;
            ctx.fillRect(px - 5, py - 5, 10, 10);
            ctx.strokeRect(px - 5, py - 5, 10, 10);
        }
    }

    // Slot 6: Legend & summary card
    const lx = padX + 2 * (cellW + gap);
    const ly = padTop + 1 * (cellH + gap);
    ctx.fillStyle = "#20262b";
    ctx.fillRect(lx, ly, cellW, cellH);
    ctx.strokeStyle = "#39424a";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(lx, ly, cellW, cellH);

    ctx.fillStyle = "#eef1f4";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText("Legend & Totals", lx + 22, ly + 36);

    const legendItems = [
        { draw: (cx, cy) => { ctx.fillStyle = "#ef4444"; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke(); }, label: "Stuck >= 30 s (target after U64/B34: 0)" },
        { draw: (cx, cy) => { ctx.fillStyle = "#f59e0b"; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill(); }, label: "Stuck 10 s - 29 s" },
        { draw: (cx, cy) => { ctx.fillStyle = "#e879f9"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.fillRect(cx - 5, cy - 5, 10, 10); ctx.strokeRect(cx - 5, cy - 5, 10, 10); }, label: "Inside blocking building (B34)" },
        { draw: (cx, cy) => { ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = 2; ctx.stroke(); }, label: "Moving with no way to go on" },
        { draw: (cx, cy) => { ctx.fillStyle = "#ffffff"; ctx.fillRect(cx - 5, cy - 5, 10, 10); }, label: "Starting base (B)" },
        { draw: (cx, cy) => { ctx.fillStyle = "#d99b26"; ctx.fillRect(cx - 4, cy - 4, 8, 8); }, label: "Strip mine site (M)" }
    ];
    legendItems.forEach((item, idx) => {
        const iy = ly + 66 + idx * 28;
        item.draw(lx + 34, iy - 4);
        ctx.fillStyle = "#d7dde2";
        ctx.font = "14px sans-serif";
        ctx.fillText(item.label, lx + 56, iy);
    });

    const totalStuck = results.reduce((s, r) => s + r.stuck.events, 0);
    const totalOver30 = results.reduce((s, r) => s + r.stuck.over30s, 0);
    const totalLost = results.reduce((s, r) => s + r.stuck.lostUnitSec, 0);
    const totalInside = results.reduce((s, r) => s + r.insideBuilding.events, 0);
    const totalNoWay = results.reduce((s, r) => s + r.movingNoWay.events, 0);

    ctx.strokeStyle = "#39424a";
    ctx.beginPath();
    ctx.moveTo(lx + 22, ly + 246);
    ctx.lineTo(lx + cellW - 22, ly + 246);
    ctx.stroke();

    ctx.fillStyle = "#eef1f4";
    ctx.font = "bold 15px sans-serif";
    ctx.fillText(`Matches: ${results.length}`, lx + 22, ly + 276);
    ctx.font = "14px sans-serif";
    ctx.fillStyle = "#d7dde2";
    ctx.fillText(`Stuck events: ${totalStuck}  (>=30s: ${totalOver30})`, lx + 22, ly + 302);
    ctx.fillText(`Lost unit-seconds: ${totalLost}`, lx + 22, ly + 326);
    ctx.fillText(`Inside building (B34): ${totalInside}`, lx + 22, ly + 350);
    ctx.fillText(`Moving with no way: ${totalNoWay}`, lx + 22, ly + 374);

    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, canvas.toBuffer("image/png"));
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const jobs = args.seeds && args.seeds.length > 0
        ? args.seeds.map((seed) => ({
            seed,
            players: args.players || 4,
            minutes: args.minutes || (args.players === 2 ? 15 : 10),
            biome: args.biome,
            difficulty: args.difficulty
        }))
        : CANONICAL_TRAFFIC_MATCHES.map((spec) => ({
            ...spec,
            biome: args.biome,
            difficulty: args.difficulty
        }));

    const commitSha = getCommitSha();
    const t0 = Date.now();
    const results = await runTrafficBatchParallel(jobs, { concurrency: args.concurrency || undefined });
    const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);

    console.log(`QA27 Traffic Check — commit ${commitSha} (${elapsedSec}s wall time)\n`);
    console.log(formatTrafficTable(results));

    for (const r of results) {
        console.log(`\n### Seed ${r.seed} (${r.players}p, ${r.minutes}m, ${r.mapTiles}x${r.mapTiles})`);
        const topStuck = r.stuck.incidents.slice(0, 8);
        if (topStuck.length > 0) {
            console.log("Top stuck incidents:");
            for (const e of topStuck) {
                console.log(`- ${e.who} at (${e.tx},${e.ty}) ${e.startSec.toFixed(0)}s-${e.endSec.toFixed(0)}s (${e.durationSec}s) against ${e.stoodAgainst}`);
            }
        } else {
            console.log("Top stuck incidents: none");
        }
        const topInside = r.insideBuilding.incidents.slice(0, 5);
        if (topInside.length > 0) {
            console.log("Inside blocking building (B34):");
            for (const e of topInside) {
                console.log(`- ${e.who} at (${e.tx},${e.ty}) ${e.startSec.toFixed(0)}s-${e.endSec.toFixed(0)}s (${e.durationSec}s) inside ${e.stoodAgainst}`);
            }
        }
        const topNoWay = r.movingNoWay.incidents.slice(0, 5);
        if (topNoWay.length > 0) {
            console.log("Moving with no way:");
            for (const e of topNoWay) {
                console.log(`- ${e.who} at (${e.tx},${e.ty}) ${e.startSec.toFixed(0)}s-${e.endSec.toFixed(0)}s (${e.durationSec}s) reason ${e.stoodAgainst}`);
            }
        }
        console.log("\n```");
        console.log(renderAsciiTrafficMap(r));
        console.log("```");
    }

    if (args.out) {
        fs.mkdirSync(args.out, { recursive: true });
        const pngPath = path.join(args.out, "traffic-maps.png");
        const jsonPath = path.join(args.out, "traffic-report.json");
        renderContactSheetPng(results, pngPath, commitSha);
        fs.writeFileSync(jsonPath, JSON.stringify({ commit: commitSha, elapsedSec: Number(elapsedSec), results }, null, 2));
        console.log(`\nWrote ${pngPath} and ${jsonPath}`);
    }
}

main().catch((err) => {
    console.error(err?.stack || err?.message || String(err));
    process.exit(1);
});
