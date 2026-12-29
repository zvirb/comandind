/**
 * GV54 — Deterministic Node `canvas` renderer for 23 1950s open gates, windows
 * and work-place layers (`day`, `lamp`, `dark`), strict >=4px border margin
 * (0 clipped cells at `alpha > 2`), `team: false` (0 `sheet.team.png`).
 *
 * Usage:
 *   node scripts/art/hd/render-hd-open-workplaces.mjs [all|<id>...]
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createCanvas } from "canvas";
import { OPEN_WORKPLACES_SPECS, spriteJsonForWorkplace } from "./open-workplaces-catalog.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");

function rect(ctx, x, y, w, h, fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawScene(ctx, spec, state, fw, fh) {
    const pad = 6;
    const x0 = pad, y0 = pad, w = fw - pad * 2, h = fh - pad * 2;
    const dark = state === "dark";
    const lamp = state === "lamp";

    const wall = dark ? "#3A3C40" : "#8A8272";
    const wood = dark ? "#3E3024" : "#7B5939";
    const woodDk = dark ? "#2A2018" : "#4E3822";
    const steel = dark ? "#353B42" : "#626C76";
    const brick = dark ? "#4A2E2A" : "#964E3E";
    const glass = dark ? "#1C2430" : (lamp ? "#F7C96A" : "#6E8EA2");
    const interior = dark ? "#14161A" : (lamp ? "#6A4B24" : "#2D2924");

    switch (spec.kind) {
        case "shop-front":
            rect(ctx, x0, y0 + 2, w, h - 4, woodDk);
            rect(ctx, x0 + 3, y0 + 14, w - 6, h - 18, interior);
            rect(ctx, x0, y0 + 2, w, 12, dark ? "#483232" : "#9C3E38");
            for (let i = 0; i < w; i += 8) rect(ctx, x0 + i, y0 + 2, 4, 12, dark ? "#686258" : "#E8E0CE");
            rect(ctx, x0 + 5, y0 + 28, w - 10, 8, wood);
            rect(ctx, x0 + 8, y0 + 22, 10, 6, dark ? "#5A4A36" : "#C49A5C");
            rect(ctx, x0 + 24, y0 + 23, 8, 5, dark ? "#425244" : "#6E9A6A");
            rect(ctx, x0 + 38, y0 + 21, 6, 7, dark ? "#604438" : "#D47A4C");
            break;
        case "bakers-oven":
            rect(ctx, x0 + 2, y0 + 4, w - 4, h - 8, brick);
            rect(ctx, x0 + 12, y0 + 16, w - 24, h - 24, dark ? "#1D1614" : "#2E201C");
            rect(ctx, x0 + 16, y0 + 22, w - 32, 14, dark ? "#4A2210" : "#E86A22");
            rect(ctx, x0 + 20, y0 + 26, w - 40, 8, dark ? "#6E3818" : "#FFC848");
            rect(ctx, x0 + 8, y0 + 38, w - 16, 6, wood);
            for (let i = 0; i < 3; i++) rect(ctx, x0 + 11 + i * 11, y0 + 34, 8, 4, dark ? "#58422C" : "#C88E4A");
            break;
        case "barbers-chair":
            rect(ctx, x0 + 2, y0 + 2, w - 4, h - 4, interior);
            rect(ctx, x0 + 6, y0 + 4, w - 12, 14, glass);
            rect(ctx, x0 + 18, y0 + 24, 16, 16, dark ? "#422424" : "#A23A36");
            rect(ctx, x0 + 16, y0 + 36, 20, 6, steel);
            rect(ctx, x0 + 24, y0 + 42, 4, 8, steel);
            // Generic barber pole (red/white stripes, no cross/text)
            rect(ctx, x0 + 4, y0 + 14, 5, 22, dark ? "#5A5A5A" : "#ECE8DE");
            for (let y = 0; y < 22; y += 6) rect(ctx, x0 + 4, y0 + 14 + y, 5, 3, dark ? "#4A2424" : "#A83A36");
            break;
        case "anvil-smithy":
            rect(ctx, x0, y0 + 6, w, h - 10, interior);
            rect(ctx, x0 + 4, y0 + 8, 22, 22, brick);
            rect(ctx, x0 + 8, y0 + 16, 14, 10, dark ? "#4E2010" : "#FF6E1A");
            rect(ctx, x0 + 30, y0 + 28, 16, 8, steel);
            rect(ctx, x0 + 34, y0 + 36, 8, 10, woodDk);
            rect(ctx, x0 + 28, y0 + 25, 20, 4, dark ? "#4A4E54" : "#2D3136");
            break;
        case "tailor-machine":
            rect(ctx, x0 + 2, y0 + 4, w - 4, h - 8, interior);
            rect(ctx, x0 + 6, y0 + 26, w - 12, 8, wood);
            rect(ctx, x0 + 14, y0 + 14, 22, 12, dark ? "#2A2A2C" : "#24262A");
            rect(ctx, x0 + 32, y0 + 16, 6, 8, steel);
            rect(ctx, x0 + 8, y0 + 34, 4, 12, woodDk);
            rect(ctx, x0 + w - 12, y0 + 34, 4, 12, woodDk);
            rect(ctx, x0 + 10, y0 + 24, 12, 4, dark ? "#3E4A56" : "#6C92B2");
            break;
        case "market-scales":
            rect(ctx, x0 + 4, y0 + 26, w - 8, 8, wood);
            rect(ctx, x0 + 24, y0 + 10, 4, 18, steel);
            rect(ctx, x0 + 12, y0 + 14, 28, 3, steel);
            rect(ctx, x0 + 10, y0 + 20, 9, 4, dark ? "#5C4E32" : "#D2A84E");
            rect(ctx, x0 + 33, y0 + 20, 9, 4, dark ? "#5C4E32" : "#D2A84E");
            rect(ctx, x0 + 8, y0 + 36, 14, 10, woodDk);
            rect(ctx, x0 + 26, y0 + 36, 18, 10, dark ? "#5C3A28" : "#B86C3C");
            break;
        case "shutters":
            rect(ctx, x0 + 10, y0 + 6, w - 20, h - 12, glass);
            rect(ctx, x0 + 10, y0 + 6, w - 20, 14, wood);
            for (let y = y0 + 8; y < y0 + 20; y += 3) rect(ctx, x0 + 12, y, w - 24, 1, woodDk);
            rect(ctx, x0 + 2, y0 + 6, 8, h - 12, woodDk);
            rect(ctx, x0 + w - 10, y0 + 6, 8, h - 12, woodDk);
            break;
        case "ticket-window":
            rect(ctx, x0, y0 + 2, w, h - 4, wall);
            rect(ctx, x0 + 12, y0 + 10, w - 24, 24, interior);
            rect(ctx, x0 + 14, y0 + 12, w - 28, 16, glass);
            for (let x = x0 + 18; x < x0 + w - 16; x += 6) rect(ctx, x, y0 + 12, 2, 16, steel);
            rect(ctx, x0 + 10, y0 + 34, w - 20, 5, wood);
            break;
        case "teachers-yard":
            rect(ctx, x0, y0 + 4, w, h - 8, dark ? "#384034" : "#6E7E5A");
            rect(ctx, x0 + 6, y0 + 8, w - 12, 18, dark ? "#242828" : "#2D3832");
            rect(ctx, x0 + 4, y0 + 6, w - 8, 2, wood);
            rect(ctx, x0 + 4, y0 + 26, w - 8, 2, wood);
            rect(ctx, x0 + 10, y0 + 14, 18, 2, dark ? "#7A7E78" : "#ECEAE2");
            rect(ctx, x0 + 10, y0 + 19, 24, 2, dark ? "#7A7E78" : "#ECEAE2");
            rect(ctx, x0 + 8, y0 + 36, 14, 8, wood);
            rect(ctx, x0 + 28, y0 + 36, 14, 8, wood);
            break;
        case "factory-gate-crane":
            rect(ctx, x0, y0, w, h, wall);
            rect(ctx, x0 + 10, y0 + 8, w - 20, h - 10, interior);
            rect(ctx, x0 + 10, y0 + 4, w - 20, 6, dark ? "#4A3F20" : "#C89A34");
            rect(ctx, x0 + 38, y0 + 10, 4, 18, steel);
            rect(ctx, x0 + 24, y0 + 26, 32, 16, dark ? "#384034" : "#56684C");
            rect(ctx, x0 + 20, y0 + 38, 40, 8, steel);
            break;
        case "repair-pit":
            rect(ctx, x0, y0 + 4, w, h - 8, dark ? "#383A3E" : "#787A7C");
            rect(ctx, x0 + 14, y0 + 12, w - 28, h - 24, dark ? "#121316" : "#222428");
            rect(ctx, x0 + 12, y0 + 10, w - 24, 4, dark ? "#544A24" : "#C8A43C");
            rect(ctx, x0 + 12, y0 + h - 14, w - 24, 4, dark ? "#544A24" : "#C8A43C");
            rect(ctx, x0 + 18, y0 + 18, 6, h - 36, steel);
            break;
        case "map-table-awning":
            rect(ctx, x0, y0 + 2, w, 14, dark ? "#3B4236" : "#647256");
            rect(ctx, x0 + 6, y0 + 20, w - 12, h - 26, wood);
            rect(ctx, x0 + 10, y0 + 24, w - 20, h - 34, dark ? "#6E6A58" : "#DFD6BC");
            rect(ctx, x0 + 18, y0 + 29, 12, 6, dark ? "#384A56" : "#5C84A2");
            rect(ctx, x0 + 30, y0 + 35, 10, 5, dark ? "#563834" : "#B25848");
            break;
        case "plotting-table":
            rect(ctx, x0 + 4, y0 + 6, w - 8, h - 12, steel);
            rect(ctx, x0 + 8, y0 + 10, w - 16, h - 20, dark ? "#1C2E2A" : "#3E6E64");
            for (let g = 14; g < w - 10; g += 8) rect(ctx, x0 + g, y0 + 10, 1, h - 20, dark ? "#2C4842" : "#78AE9E");
            for (let g = 16; g < h - 12; g += 8) rect(ctx, x0 + 8, y0 + g, w - 16, 1, dark ? "#2C4842" : "#78AE9E");
            rect(ctx, x0 + 20, y0 + 24, 5, 5, dark ? "#8A3A28" : "#F26444");
            break;
        case "dock-hose-flap":
            rect(ctx, x0, y0 + 2, w, h - 6, dark ? "#383C42" : "#6C7278");
            rect(ctx, x0 + 8, y0 + h - 14, w - 16, 10, woodDk);
            rect(ctx, x0 + 18, y0 + 12, 10, h - 24, steel);
            rect(ctx, x0 + 28, y0 + 18, 36, 8, dark ? "#2A2A2A" : "#222428");
            rect(ctx, x0 + 62, y0 + 20, 14, 18, dark ? "#4A4624" : "#C4A43C");
            break;
        case "workbench":
            rect(ctx, x0 + 4, y0 + 14, w - 8, 20, wood);
            rect(ctx, x0 + 6, y0 + 34, 6, 14, woodDk);
            rect(ctx, x0 + w - 12, y0 + 34, 6, 14, woodDk);
            rect(ctx, x0 + 10, y0 + 18, 12, 5, steel);
            rect(ctx, x0 + 28, y0 + 16, 10, 10, dark ? "#5A3828" : "#9E4836");
            break;
        case "tool-chest":
            rect(ctx, x0 + 6, y0 + 8, w - 12, h - 16, dark ? "#4C2420" : "#9E362E");
            for (let y = y0 + 14; y < y0 + h - 12; y += 7) {
                rect(ctx, x0 + 9, y, w - 18, 4, dark ? "#381816" : "#782620");
                rect(ctx, x0 + 15, y + 1, w - 30, 2, steel);
            }
            break;
        case "blackboard":
            rect(ctx, x0 + 4, y0 + 6, w - 8, h - 16, wood);
            rect(ctx, x0 + 8, y0 + 10, w - 16, h - 24, dark ? "#1C221E" : "#28382E");
            rect(ctx, x0 + 12, y0 + 16, 22, 2, dark ? "#7A7E78" : "#ECEAE2");
            rect(ctx, x0 + 12, y0 + 24, 16, 2, dark ? "#7A7E78" : "#ECEAE2");
            rect(ctx, x0 + 12, y0 + 32, 26, 2, dark ? "#7A7E78" : "#ECEAE2");
            break;
        case "field-kitchen":
            rect(ctx, x0 + 6, y0 + 10, w - 12, h - 16, dark ? "#384032" : "#566446");
            rect(ctx, x0 + 12, y0 + 16, 16, 16, steel);
            rect(ctx, x0 + 32, y0 + 16, 14, 16, steel);
            rect(ctx, x0 + 14, y0 + 18, 12, 12, dark ? "#5A3C1E" : "#C88C38");
            rect(ctx, x0 + 22, y0 + 6, 6, 10, dark ? "#242426" : "#303236");
            break;
        case "bomb-trolley":
            rect(ctx, x0 + 8, y0 + 14, w - 16, 14, steel);
            rect(ctx, x0 + 12, y0 + 10, w - 28, 12, dark ? "#384232" : "#5A6648");
            rect(ctx, x0 + 14, y0 + 28, 8, 8, "#222428");
            rect(ctx, x0 + w - 22, y0 + 28, 8, 8, "#222428");
            rect(ctx, x0 + 16, y0 + 12, 5, 8, dark ? "#685C24" : "#D4B63A");
            break;
        case "ladder-scaffold":
            for (const lx of [x0 + 10, x0 + w - 14]) rect(ctx, lx, y0 + 2, 4, h - 4, woodDk);
            rect(ctx, x0 + 8, y0 + 16, w - 16, 5, wood);
            rect(ctx, x0 + 8, y0 + 34, w - 16, 5, wood);
            for (let ry = y0 + 8; ry < y0 + h - 4; ry += 7) rect(ctx, x0 + 14, ry, 10, 2, wood);
            break;
        case "sentry-box":
            rect(ctx, x0 + 6, y0 + 4, w - 12, h - 8, wood);
            rect(ctx, x0 + 10, y0 + 14, w - 20, h - 18, interior);
            rect(ctx, x0 + 4, y0 + 2, w - 8, 8, woodDk);
            for (let i = 0; i < w - 12; i += 8) rect(ctx, x0 + 6 + i, y0 + 4, 4, 8, dark ? "#384838" : "#ECE8DE");
            break;
        case "trench-opening":
            rect(ctx, x0 + 4, y0 + 6, w - 8, h - 12, dark ? "#382E22" : "#7A6244");
            rect(ctx, x0 + 10, y0 + 12, w - 20, h - 24, dark ? "#14100C" : "#2E241A");
            for (let sx = x0 + 10; sx < x0 + w - 12; sx += 9) rect(ctx, sx, y0 + 8, 7, 5, dark ? "#4A4434" : "#9E9272");
            break;
        case "cellar-door":
            rect(ctx, x0 + 6, y0 + 6, w - 12, h - 12, wall);
            rect(ctx, x0 + 12, y0 + 10, w - 24, h - 18, wood);
            rect(ctx, x0 + Math.round(w / 2) - 1, y0 + 10, 2, h - 18, woodDk);
            rect(ctx, x0 + 16, y0 + 16, 8, 3, steel);
            rect(ctx, x0 + w - 24, y0 + 16, 8, 3, steel);
            break;
        default:
            throw new Error(`Unknown workplace kind: ${spec.kind}`);
    }

    // Warm tungsten lamp pool in `lamp` state
    if (lamp) {
        const cx = fw / 2, cy = fh / 2;
        const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, Math.min(w, h) * 0.45);
        grad.addColorStop(0, "rgba(255, 210, 105, 0.50)");
        grad.addColorStop(0.55, "rgba(255, 175, 65, 0.22)");
        grad.addColorStop(1, "rgba(255, 160, 50, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(pad, pad, w, h);
    }

    // Enforce strict 4px transparent margin on all 4 borders
    ctx.clearRect(0, 0, fw, 4);
    ctx.clearRect(0, fh - 4, fw, 4);
    ctx.clearRect(0, 0, 4, fh);
    ctx.clearRect(fw - 4, 0, 4, fh);
}

function main() {
    const args = process.argv.slice(2);
    const targets = args.length === 0 || args[0] === "all"
        ? OPEN_WORKPLACES_SPECS
        : args.map((id) => {
            const hit = OPEN_WORKPLACES_SPECS.find((s) => s.id === id);
            if (!hit) throw new Error(`Unknown GV54 target: ${id}`);
            return hit;
        });

    let clippedTotal = 0;
    for (const spec of targets) {
        const [fw, fh] = spec.size;
        const states = ["dark", "day", "lamp"];
        const canvas = createCanvas(fw * states.length, fh);
        const ctx = canvas.getContext("2d");

        for (let i = 0; i < states.length; i++) {
            const cell = createCanvas(fw, fh);
            drawScene(cell.getContext("2d"), spec, states[i], fw, fh);
            const data = cell.getContext("2d").getImageData(0, 0, fw, fh).data;
            let hit = false;
            for (let y = 0; y < fh && !hit; y++) {
                for (let x = 0; x < fw; x++) {
                    if ((x === 0 || y === 0 || x === fw - 1 || y === fh - 1) && data[(y * fw + x) * 4 + 3] > 2) {
                        hit = true;
                        break;
                    }
                }
            }
            if (hit) clippedTotal++;
            ctx.drawImage(cell, i * fw, 0);
        }

        const outDir = path.join(ROOT, "art/shared", spec.id);
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(path.join(outDir, "sheet.png"), canvas.toBuffer("image/png"));
        fs.writeFileSync(path.join(outDir, "sprite.json"), JSON.stringify(spriteJsonForWorkplace(spec), null, 2) + "\n");
        fs.writeFileSync(
            path.join(outDir, "draw.js"),
            `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createSheetDrawer("${spec.id}", undefined, "shared");\n`
        );
        const teamFile = path.join(outDir, "sheet.team.png");
        if (fs.existsSync(teamFile)) fs.unlinkSync(teamFile);
    }
    console.log(`Done: ${targets.length} GV54 workplace overlays generated, ${clippedTotal} clipped cells.`);
}

main();
