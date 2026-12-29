/**
 * CV26 preview generator — renders two gate sheets:
 *   1. `cv26-story-places-states.png`: all 3 CV26 buildings in lit, dark, damaged,
 *      ruined, plus `night-crystal` (loading bay) and `going-dark` f0..f3 (Switching Hall).
 *   2. `cv26-story-town-zoom.png`: the 3 buildings arranged beside a 1950s UN main tank
 *      and a 1950s barracks at 100% and 50% zoom.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createCanvas, loadImage } from "canvas";
import { getSheetLayout } from "../unitCatalog.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");

const outDir = path.resolve(process.argv[2] || ".");
fs.mkdirSync(outDir, { recursive: true });

async function loadSprite(kindDir, id) {
    const dir = path.join(ROOT, "art", kindDir, id);
    const sj = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
    const layout = getSheetLayout(sj);
    const img = await loadImage(path.join(dir, "sheet.png"));
    return { sj, layout, img };
}

function findCol(layout, anim, frame = 0) {
    return layout.columns.findIndex((c) => c.animation === anim && c.frame === frame);
}

async function main() {
    const bay = await loadSprite("buildings", "n-1950-harvester-loading-bay");
    const annex = await loadSprite("buildings", "n-1950-annex-entrance");
    const hall = await loadSprite("buildings", "n-1950-switching-hall");

    // 1. States sheet
    const rows = [
        { title: "n-1950-harvester-loading-bay (3x2) — day ash (LIT) | NIGHT-CRYSTAL | DARK | DAMAGED | RUINED", sp: bay, states: [["lit", 0, "LIT (ASH)"], ["night-crystal", 0, "NIGHT-CRYSTAL"], ["dark", 0, "DARK"], ["damaged", 0, "DAMAGED"], ["ruined", 0, "RUINED"]] },
        { title: "n-1950-annex-entrance (2x2) — villa + blast door + test yard", sp: annex, states: [["lit", 0, "LIT"], ["dark", 0, "DARK"], ["damaged", 0, "DAMAGED"], ["ruined", 0, "RUINED"]] },
        { title: "n-1950-switching-hall (4x3) — LIT | GOING-DARK f0..f3 | DARK | DAMAGED | RUINED", sp: hall, states: [["lit", 0, "LIT"], ["going-dark", 0, "GD f0"], ["going-dark", 1, "GD f1"], ["going-dark", 2, "GD f2"], ["going-dark", 3, "GD f3"], ["damaged", 0, "DAMAGED"], ["ruined", 0, "RUINED"]] }
    ];
    const cw = 1360;
    const rowH = 250;
    const c1 = createCanvas(cw, rows.length * rowH + 48);
    const ctx1 = c1.getContext("2d");
    ctx1.fillStyle = "#181D24";
    ctx1.fillRect(0, 0, c1.width, c1.height);
    ctx1.fillStyle = "#ECEFF4";
    ctx1.font = "bold 18px sans-serif";
    ctx1.fillText("CV26 — 1950s Story Places: all narrative & damage states", 18, 30);

    for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        const y0 = 48 + r * rowH;
        ctx1.fillStyle = "#5C6858";
        ctx1.fillRect(14, y0, cw - 28, rowH - 12);
        ctx1.fillStyle = "rgba(18,22,26,0.82)";
        ctx1.fillRect(14, y0, cw - 28, 24);
        ctx1.fillStyle = "#F0F4F8";
        ctx1.font = "bold 12px sans-serif";
        ctx1.fillText(row.title, 22, y0 + 16);

        const [fw, fh] = row.sp.sj.size;
        const slotW = (cw - 48) / row.states.length;
        const scale = Math.min((rowH - 64) / fh, (slotW - 10) / fw, 1.0);
        for (let k = 0; k < row.states.length; k++) {
            const [anim, frame, label] = row.states[k];
            const col = findCol(row.sp.layout, anim, frame);
            if (col < 0) continue;
            const dw = fw * scale, dh = fh * scale;
            const dx = 24 + k * slotW + (slotW - dw) / 2;
            const dy = y0 + 30 + (rowH - 64 - dh) / 2;
            ctx1.drawImage(row.sp.img, col * fw, 0, fw, fh, dx, dy, dw, dh);
            ctx1.fillStyle = "rgba(18,22,26,0.75)";
            ctx1.fillRect(dx, y0 + rowH - 36, Math.max(dw, 68), 18);
            ctx1.fillStyle = "#ECEFF4";
            ctx1.font = "bold 10px sans-serif";
            ctx1.fillText(label, dx + 5, y0 + rowH - 23);
        }
    }
    fs.writeFileSync(path.join(outDir, "cv26-story-places-states.png"), c1.toBuffer("image/png"));

    // 2. Small town beside main tank & barracks at 100% and 50% zoom
    const barracksId = fs.existsSync(path.join(ROOT, "art/buildings/a-1950-garrison-blockhouse/sheet.png"))
        ? "a-1950-garrison-blockhouse"
        : "a-barracks";
    const tankId = fs.existsSync(path.join(ROOT, "art/units/a-1950-patton-tank/sheet.png"))
        ? "a-1950-patton-tank"
        : fs.readdirSync(path.join(ROOT, "art/units")).find((d) => d.startsWith("a-") && d.includes("tank"));
    const barracks = await loadSprite("buildings", barracksId);
    const tank = tankId ? await loadSprite("units", tankId) : null;

    const c2 = createCanvas(1280, 620);
    const ctx2 = c2.getContext("2d");
    ctx2.fillStyle = "#181D24";
    ctx2.fillRect(0, 0, c2.width, c2.height);
    ctx2.fillStyle = "#ECEFF4";
    ctx2.font = "bold 17px sans-serif";
    ctx2.fillText(`CV26 — Small town comparison beside ${barracksId}${tankId ? ` & ${tankId}` : ""} (100% & 50% zoom)`, 18, 28);

    const drawScene = (ox, oy, w, h, zoom, label) => {
        ctx2.save();
        ctx2.beginPath();
        ctx2.rect(ox, oy, w, h);
        ctx2.clip();
        ctx2.fillStyle = "#6B785A";
        ctx2.fillRect(ox, oy, w, h);
        // Simple road strip across foreground
        ctx2.fillStyle = "#8C8472";
        ctx2.fillRect(ox, oy + h * 0.62, w, 58 * zoom);

        const place = (sp, anim, cx, cy, z) => {
            const [fw, fh] = sp.sj.size;
            const col = Math.max(0, findCol(sp.layout, anim, 0));
            ctx2.drawImage(sp.img, col * fw, 0, fw, fh, cx - fw * sp.sj.anchor[0] * z, cy - fh * sp.sj.anchor[1] * z, fw * z, fh * z);
        };
        place(hall, "lit", ox + w * 0.16, oy + h * 0.60, zoom);
        place(annex, "lit", ox + w * 0.40, oy + h * 0.60, zoom);
        place(bay, "night-crystal", ox + w * 0.62, oy + h * 0.60, zoom);
        place(barracks, "idle", ox + w * 0.80, oy + h * 0.68, zoom);
        if (tank) place(tank, "idle", ox + w * 0.92, oy + h * 0.72, zoom);
        ctx2.restore();

        ctx2.fillStyle = "rgba(18,22,26,0.82)";
        ctx2.fillRect(ox, oy, w, 24);
        ctx2.fillStyle = "#F0F4F8";
        ctx2.font = "bold 12px sans-serif";
        ctx2.fillText(label, ox + 10, oy + 16);
    };

    drawScene(16, 46, 1248, 340, 1.0, "100% zoom — Switching Hall | Annex Entrance | Loading Bay (night-crystal) | Barracks & Main Tank");
    drawScene(16, 400, 616, 204, 0.5, "50% zoom — readable silhouettes at tactical distance");
    fs.writeFileSync(path.join(outDir, "cv26-story-town-zoom.png"), c2.toBuffer("image/png"));
    console.log(`Wrote CV26 previews to ${outDir}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
