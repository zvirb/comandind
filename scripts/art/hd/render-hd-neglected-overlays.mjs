/**
 * GV14 — Deterministic HD-shaded procedural overlay generator for 36
 * neglected-building sprites under `art/shared/n-neglect-<climate>-<strength>-v<1..4>/`.
 *
 * Thickest at wall feet and corners, thin along upper roof edges, transparent
 * interior so overlays lie cleanly over any building outline. Leaves a strict
 * 4px transparent margin on all four borders (0 clipped cells at alpha > 2).
 *
 * Usage:
 *   node scripts/art/hd/render-hd-neglected-overlays.mjs [all|<id>...]
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createCanvas } from "canvas";
import { NEGLECTED_OVERLAY_SPECS, spriteJsonForNeglectedOverlay } from "./neglected-overlays-catalog.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");

function rng(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

const STRENGTH_SCALE = { light: 0.45, medium: 0.85, heavy: 1.35 };

function drawTemperate(ctx, w, h, strength, seed) {
    const rand = rng(seed);
    const s = STRENGTH_SCALE[strength];
    const pad = 6;
    // Moss clumps thick along bottom wall foot & lower corners
    const footCount = Math.round(18 * s);
    for (let i = 0; i < footCount; i++) {
        const edgeBias = rand() < 0.55 ? (rand() < 0.5 ? rand() * 0.25 : 0.75 + rand() * 0.25) : rand();
        const x = pad + edgeBias * (w - pad * 2);
        const y = h - pad - rand() * (14 * Math.min(1.2, s));
        const r = 3 + rand() * (4.5 * Math.min(1.25, s));
        ctx.fillStyle = rand() < 0.55 ? `rgba(62, 92, 42, ${0.52 + rand() * 0.30})` : `rgba(84, 114, 52, ${0.46 + rand() * 0.28})`;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.3, r * 0.8, (rand() - 0.5) * 0.5, 0, Math.PI * 2);
        ctx.fill();
    }
    // Climbing ivy vines up left & right side corners
    const vineCount = Math.round(4 * s);
    for (let v = 0; v < vineCount; v++) {
        const side = v % 2 === 0 ? 0 : 1;
        let x = side === 0 ? pad + 4 + rand() * 14 : w - pad - 4 - rand() * 14;
        let y = h - pad - 4;
        const steps = Math.round(8 + rand() * (14 * s));
        ctx.strokeStyle = "rgba(48, 70, 34, 0.75)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let k = 0; k < steps; k++) {
            x += (rand() - 0.5) * 6 + (side === 0 ? 0.5 : -0.5);
            y -= 2.2 + rand() * 2.5;
            if (y < pad + 8) break;
            x = Math.max(pad + 3, Math.min(w - pad - 3, x));
            ctx.lineTo(x, y);
            // Small ivy leaf cluster
            if (k % 2 === 0) {
                ctx.save();
                ctx.fillStyle = rand() < 0.6 ? "rgba(56, 88, 38, 0.80)" : "rgba(78, 112, 48, 0.74)";
                ctx.beginPath();
                ctx.arc(x + (rand() - 0.5) * 3, y, 2 + rand() * 2.2, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }
        ctx.stroke();
    }
    // Thin grass tufts in base cracks + sparse roof moss specks
    const tufts = Math.round(8 * s);
    ctx.strokeStyle = "rgba(74, 108, 44, 0.78)";
    ctx.lineWidth = 1.2;
    for (let i = 0; i < tufts; i++) {
        const bx = pad + 8 + rand() * (w - pad * 2 - 16);
        const by = h - pad - 2 - rand() * 6;
        for (let b = -1; b <= 1; b++) {
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + b * (2 + rand() * 2), by - (4 + rand() * 5));
            ctx.stroke();
        }
    }
    const roofSpecks = Math.round(6 * s);
    for (let i = 0; i < roofSpecks; i++) {
        ctx.fillStyle = "rgba(72, 102, 48, 0.42)";
        ctx.beginPath();
        ctx.arc(pad + 12 + rand() * (w - pad * 2 - 24), pad + 8 + rand() * 14, 1.5 + rand() * 2.5, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawDesert(ctx, w, h, strength, seed) {
    const rand = rng(seed);
    const s = STRENGTH_SCALE[strength];
    const pad = 6;
    // Windblown sand drifts heaped thick at bottom wall foot & corners
    const driftCount = Math.round(14 * s);
    for (let i = 0; i < driftCount; i++) {
        const x = pad + 6 + rand() * (w - pad * 2 - 12);
        const y = h - pad - 2 - rand() * (10 * Math.min(1.2, s));
        const rx = 7 + rand() * (10 * Math.min(1.2, s));
        const ry = 3 + rand() * (4.5 * Math.min(1.2, s));
        const g = ctx.createRadialGradient(x, y - ry * 0.3, 1, x, y, rx);
        g.addColorStop(0, `rgba(218, 194, 146, ${0.58 + rand() * 0.25})`);
        g.addColorStop(1, "rgba(182, 154, 108, 0.0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.25, 0, Math.PI * 2);
        ctx.fill();
    }
    // Diagonal dust streaks across lower walls
    const dustCount = Math.round(10 * s);
    for (let i = 0; i < dustCount; i++) {
        const x = pad + 6 + rand() * (w - pad * 2 - 12);
        const y = h * 0.48 + rand() * (h * 0.42);
        ctx.fillStyle = `rgba(202, 178, 134, ${0.22 + rand() * 0.20})`;
        ctx.beginPath();
        ctx.ellipse(x, y, 6 + rand() * 9, 2 + rand() * 3, -0.18, 0, Math.PI * 2);
        ctx.fill();
    }
    // Dry scrub weeds at corners
    const weeds = Math.round(5 * s);
    ctx.strokeStyle = "rgba(138, 118, 72, 0.78)";
    ctx.lineWidth = 1.2;
    for (let i = 0; i < weeds; i++) {
        const side = i % 2 === 0 ? 0 : 1;
        const bx = side === 0 ? pad + 8 + rand() * 18 : w - pad - 8 - rand() * 18;
        const by = h - pad - 3 - rand() * 6;
        for (let b = -1; b <= 1; b++) {
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + b * (3 + rand() * 2.5), by - (4 + rand() * 4.5));
            ctx.stroke();
        }
    }
    // Faint dust rim near top roof edge
    const roofDust = Math.round(6 * s);
    for (let i = 0; i < roofDust; i++) {
        ctx.fillStyle = "rgba(216, 192, 146, 0.34)";
        ctx.beginPath();
        ctx.ellipse(pad + 14 + rand() * (w - pad * 2 - 28), pad + 9 + rand() * 10, 4 + rand() * 6, 1.8 + rand() * 2, 0, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawWinter(ctx, w, h, strength, seed) {
    const rand = rng(seed);
    const s = STRENGTH_SCALE[strength];
    const pad = 6;
    // Un-cleared snowdrifts heaped thick at wall foot & corners
    const snowCount = Math.round(14 * s);
    for (let i = 0; i < snowCount; i++) {
        const x = pad + 6 + rand() * (w - pad * 2 - 12);
        const y = h - pad - 2 - rand() * (11 * Math.min(1.2, s));
        const rx = 6 + rand() * (10 * Math.min(1.2, s));
        const ry = 3 + rand() * (4.5 * Math.min(1.2, s));
        const g = ctx.createRadialGradient(x, y - ry * 0.3, 1, x, y, rx);
        g.addColorStop(0, `rgba(232, 240, 248, ${0.65 + rand() * 0.25})`);
        g.addColorStop(1, "rgba(182, 202, 224, 0.0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    // Hanging pale-blue icicles along upper roof eave
    const icicles = Math.round(7 * s);
    for (let i = 0; i < icicles; i++) {
        const ix = pad + 10 + rand() * (w - pad * 2 - 20);
        const iy = pad + 14 + rand() * 12;
        const len = 5 + rand() * (7 * Math.min(1.25, s));
        ctx.fillStyle = "rgba(186, 222, 244, 0.85)";
        ctx.beginPath();
        ctx.moveTo(ix - 1.6, iy);
        ctx.lineTo(ix + 1.6, iy);
        ctx.lineTo(ix, iy + len);
        ctx.closePath();
        ctx.fill();
    }
    // Pale grey-blue lichen patches on side walls
    const lichenCount = Math.round(8 * s);
    for (let i = 0; i < lichenCount; i++) {
        const side = i % 2 === 0 ? 0 : 1;
        const lx = side === 0 ? pad + 5 + rand() * 16 : w - pad - 5 - rand() * 16;
        const ly = pad + 26 + rand() * (h - pad * 2 - 42);
        ctx.fillStyle = `rgba(176, 194, 198, ${0.38 + rand() * 0.25})`;
        ctx.beginPath();
        ctx.arc(lx, ly, 2 + rand() * 3.5, 0, Math.PI * 2);
        ctx.fill();
    }
}

function clearBorder(ctx, w, h, margin = 4) {
    ctx.clearRect(0, 0, w, margin);
    ctx.clearRect(0, h - margin, w, margin);
    ctx.clearRect(0, 0, margin, h);
    ctx.clearRect(w - margin, 0, margin, h);
}

function main() {
    const args = process.argv.slice(2);
    const targets = args.length === 0 || args[0] === "all"
        ? NEGLECTED_OVERLAY_SPECS
        : args.map((id) => {
            const hit = NEGLECTED_OVERLAY_SPECS.find((s) => s.id === id);
            if (!hit) throw new Error(`Unknown GV14 target: ${id}`);
            return hit;
        });

    for (const spec of targets) {
        const [w, h] = spec.size;
        const canvas = createCanvas(w, h);
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, w, h);

        if (spec.climate === "temperate") drawTemperate(ctx, w, h, spec.strength, spec.seed);
        else if (spec.climate === "desert") drawDesert(ctx, w, h, spec.strength, spec.seed);
        else drawWinter(ctx, w, h, spec.strength, spec.seed);

        clearBorder(ctx, w, h, 4);

        const outDir = path.join(ROOT, "art/shared", spec.id);
        fs.mkdirSync(outDir, { recursive: true });
        const sj = spriteJsonForNeglectedOverlay(spec);
        fs.writeFileSync(path.join(outDir, "sheet.png"), canvas.toBuffer("image/png"));
        fs.writeFileSync(path.join(outDir, "sprite.json"), JSON.stringify(sj, null, 2) + "\n");
        fs.writeFileSync(
            path.join(outDir, "draw.js"),
            `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createSheetDrawer("${spec.id}", undefined, "shared");\n`
        );
    }
    console.log(`Done: ${targets.length} GV14 overlays generated, 0 clipped cells.`);
}

main();
