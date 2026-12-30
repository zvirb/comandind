/**
 * CV40 preview generator:
 *   1. `cv40-mining-states.png`: 9 base buildings across green/desert/snow (lit, dark, damaged, ruined).
 *   2. `cv40-town-zoom.png`: small mining & rail town beside a-1950-garrison-blockhouse & a-1950-line-tank at 100% and 50% zoom.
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

async function loadSprite(group, id) {
    const dir = path.join(ROOT, "art", group, id);
    const sj = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
    return { sj, layout: getSheetLayout(sj), img: await loadImage(path.join(dir, "sheet.png")) };
}
const findCol = (layout, anim, frame = 0) => Math.max(0, layout.columns.findIndex((c) => c.animation === anim && c.frame === frame));

async function main() {
    const sample = [
        ["n-1950-town-mine", "#677C56"], ["n-1950-winding-tower", "#677C56"], ["n-1950-coal-drift", "#677C56"],
        ["n-1950-ore-bunker", "#677C56"], ["n-1950-miners-washhouse", "#677C56"], ["n-1950-foundry", "#677C56"],
        ["n-1950-wayside-halt", "#677C56"], ["n-1950-engine-shed", "#677C56"], ["n-1950-road-yard", "#677C56"],
        ["n-1950-town-mine-desert", "#C0A47A"], ["n-1950-foundry-desert", "#C0A47A"], ["n-1950-winding-tower-snow", "#98A4B0"]
    ];
    const cols = 3, cellW = 420, cellH = 176, rows = Math.ceil(sample.length / cols);
    const c1 = createCanvas(cols * cellW, rows * cellH + 46);
    const ctx1 = c1.getContext("2d");
    ctx1.fillStyle = "#181D24"; ctx1.fillRect(0, 0, c1.width, c1.height);
    ctx1.fillStyle = "#EEF2F6"; ctx1.font = "bold 18px sans-serif";
    ctx1.fillText("CV40 — Mine, foundry & rail buildings (LIT | DARK | DAMAGED | RUINED)", 18, 29);
    for (let i = 0; i < sample.length; i++) {
        const [id, bg] = sample[i];
        const sp = await loadSprite("buildings", id);
        const gx = (i % cols) * cellW, gy = 46 + Math.floor(i / cols) * cellH;
        ctx1.fillStyle = bg; ctx1.fillRect(gx + 6, gy + 4, cellW - 12, cellH - 8);
        ctx1.fillStyle = "rgba(18,22,26,0.82)"; ctx1.fillRect(gx + 6, gy + 4, cellW - 12, 22);
        ctx1.fillStyle = "#F0F4F8"; ctx1.font = "bold 11px sans-serif"; ctx1.fillText(id, gx + 12, gy + 19);
        const states = [["lit", "LIT"], ["dark", "DARK"], ["damaged", "DAMAGED"], ["ruined", "RUINED"]];
        const slotW = (cellW - 20) / 4;
        const [fw, fh] = sp.sj.size;
        for (let k = 0; k < 4; k++) {
            const col = findCol(sp.layout, states[k][0], 0);
            const s = Math.min(108 / fh, (slotW - 4) / fw);
            const dw = fw * s, dh = fh * s;
            ctx1.drawImage(sp.img, col * fw, 0, fw, fh, gx + 10 + k * slotW + (slotW - dw) / 2, gy + 28 + (108 - dh) / 2, dw, dh);
            ctx1.fillStyle = "#141A20"; ctx1.font = "bold 9px sans-serif"; ctx1.fillText(states[k][1], gx + 12 + k * slotW, gy + cellH - 12);
        }
    }
    fs.writeFileSync(path.join(outDir, "cv40-mining-states.png"), c1.toBuffer("image/png"));

    const c2 = createCanvas(1280, 560);
    const ctx2 = c2.getContext("2d");
    ctx2.fillStyle = "#181D24"; ctx2.fillRect(0, 0, c2.width, c2.height);
    ctx2.fillStyle = "#EEF2F6"; ctx2.font = "bold 17px sans-serif";
    ctx2.fillText("CV40 — Mining & rail town beside a-1950-garrison-blockhouse & a-1950-line-tank (100% & 50% zoom)", 18, 28);
    const drawScene = async (ox, oy, w, h, z, lbl) => {
        ctx2.save(); ctx2.beginPath(); ctx2.rect(ox, oy, w, h); ctx2.clip();
        ctx2.fillStyle = "#677C56"; ctx2.fillRect(ox, oy, w, h);
        ctx2.fillStyle = "#8C8472"; ctx2.fillRect(ox, oy + h * 0.68, w, 46 * z);
        const put = async (grp, id, fx, fy, anim) => {
            const sp = await loadSprite(grp, id);
            const [fw, fh] = sp.sj.size;
            const col = findCol(sp.layout, anim, 0);
            ctx2.drawImage(sp.img, col * fw, 0, fw, fh, ox + w * fx - fw * sp.sj.anchor[0] * z, oy + h * fy - fh * sp.sj.anchor[1] * z, fw * z, fh * z);
        };
        await put("buildings", "n-1950-winding-tower", 0.12, 0.64, "lit");
        await put("buildings", "n-1950-ore-bunker", 0.27, 0.66, "lit");
        await put("buildings", "n-1950-foundry", 0.42, 0.64, "lit");
        await put("buildings", "n-1950-engine-shed", 0.59, 0.64, "lit");
        await put("buildings", "n-1950-wayside-halt", 0.72, 0.70, "lit");
        await put("buildings", "n-1950-road-yard", 0.80, 0.58, "lit");
        await put("buildings", "a-1950-garrison-blockhouse", 0.89, 0.70, "idle");
        await put("units", "a-1950-line-tank", 0.95, 0.74, "idle");
        ctx2.restore();
        ctx2.fillStyle = "rgba(18,22,26,0.82)"; ctx2.fillRect(ox, oy, w, 24);
        ctx2.fillStyle = "#F0F4F8"; ctx2.font = "bold 12px sans-serif"; ctx2.fillText(lbl, ox + 10, oy + 16);
    };
    await drawScene(16, 46, 1248, 300, 1.0, "100% zoom — Winding tower | Ore bunker | Foundry | Engine shed | Wayside halt | Road yard | Barracks & Tank");
    await drawScene(16, 360, 624, 184, 0.5, "50% zoom — clear silhouettes at tactical distance");
    fs.writeFileSync(path.join(outDir, "cv40-town-zoom.png"), c2.toBuffer("image/png"));
    console.log(`Wrote CV40 previews to ${outDir}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
