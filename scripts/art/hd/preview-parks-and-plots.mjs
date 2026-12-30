/**
 * CV35 preview & memory-table generator:
 *   1. `cv35-contact-sheet-climates.png`: representative pieces across green, desert,
 *      winter (whole & broken), plus 2050 variants.
 *   2. `cv35-three-parks.png`: 3 distinct composed parks sharing no layout + seamless
 *      1-tile join strip for paths & paddock boundaries.
 *   3. `cv35-playground.gif`: animated 1950s playground loop (swings, seesaw, merry-go-round).
 *   4. Prints a Markdown Memory table for the PR description.
 */
import fs from "fs";
import path from "path";
import os from "os";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { createCanvas, loadImage } from "canvas";
import { PARKS_AND_PLOTS_SPECS } from "./civilian-parks-catalog.mjs";
import { getSheetLayout } from "../unitCatalog.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");
const outDir = path.resolve(process.argv[2] || ".");
fs.mkdirSync(outDir, { recursive: true });

async function loadSprite(id) {
    const dir = path.join(ROOT, "art/buildings", id);
    const sj = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
    const layout = getSheetLayout(sj);
    const img = await loadImage(path.join(dir, "sheet.png"));
    return { id, sj, layout, img };
}

function findCol(layout, anim, frame = 0) {
    const idx = layout.columns.findIndex((c) => c.animation === anim && c.frame === frame);
    return idx >= 0 ? idx : 0;
}

async function main() {
    // 1. Contact sheet (whole & broken across green, desert, winter & 2050)
    const sampleIds = [
        "n-1950-playground", "n-1950-playground-swings", "n-1950-playground-seesaw", "n-1950-playground-merry-go-round",
        "n-1950-park-pond-ducks", "n-1950-park-bandstand-octagon", "n-1950-park-tea-kiosk", "n-1950-park-boat-hire-hut",
        "n-1950-park-palm-water-channel", "n-1950-park-shaded-arcade", "n-1950-park-pond-icerink", "n-1950-park-bench-snow",
        "n-1950-street-tree-plane-lg", "n-1950-street-tree-date-palm-md", "n-1950-street-tree-olive-lg", "n-1950-street-tree-spruce-lg",
        "n-1950-paddock-stable", "n-1950-greenhouse", "n-1950-plot-beehives", "n-1950-plot-chicken-run",
        "n-1950-allotments", "n-1950-football-field", "n-1950-tennis-court", "n-1950-war-memorial",
        "n-2050-playground", "n-2050-park-tea-kiosk", "n-2050-greenhouse", "n-2050-bus-stop-shelter"
    ];
    const cols = 4, cellW = 320, cellH = 148;
    const rows = Math.ceil(sampleIds.length / cols);
    const c1 = createCanvas(cols * cellW, rows * cellH + 46);
    const ctx1 = c1.getContext("2d");
    ctx1.fillStyle = "#181D24";
    ctx1.fillRect(0, 0, c1.width, c1.height);
    ctx1.fillStyle = "#EEF2F6";
    ctx1.font = "bold 18px sans-serif";
    ctx1.fillText("CV35 — Parks, playgrounds, street trees, plots & 2050 variants (LIT | DARK | RUINED)", 18, 29);

    for (let i = 0; i < sampleIds.length; i++) {
        const spec = PARKS_AND_PLOTS_SPECS.find((s) => s.id === sampleIds[i]);
        const sp = await loadSprite(sampleIds[i]);
        const gx = (i % cols) * cellW, gy = 46 + Math.floor(i / cols) * cellH;
        const bg = spec.era === "2050" ? "#4F5A64" : spec.climate === "desert" ? "#BFA67E" : spec.climate === "winter" ? "#98A4B0" : "#677C56";
        ctx1.fillStyle = bg;
        ctx1.fillRect(gx + 6, gy + 4, cellW - 12, cellH - 8);
        ctx1.fillStyle = "rgba(18,22,26,0.82)";
        ctx1.fillRect(gx + 6, gy + 4, cellW - 12, 21);
        ctx1.fillStyle = "#F0F4F8";
        ctx1.font = "bold 11px sans-serif";
        ctx1.fillText(spec.id.replace("n-", ""), gx + 12, gy + 18);

        const [fw, fh] = sp.sj.size;
        const states = [["lit", 0, "LIT"], ["dark", 0, "DARK"], ["ruined", 0, "RUINED"]];
        const slotW = (cellW - 24) / states.length;
        for (let k = 0; k < states.length; k++) {
            const [anim, frame, lbl] = states[k];
            const col = findCol(sp.layout, anim, frame);
            const scale = Math.min(84 / fh, (slotW - 4) / fw);
            const dw = fw * scale, dh = fh * scale;
            ctx1.drawImage(sp.img, col * fw, 0, fw, fh, gx + 12 + k * slotW + (slotW - dw) / 2, gy + 28 + (84 - dh) / 2, dw, dh);
            ctx1.fillStyle = "#141A20";
            ctx1.font = "bold 9px sans-serif";
            ctx1.fillText(lbl, gx + 14 + k * slotW, gy + cellH - 12);
        }
    }
    fs.writeFileSync(path.join(outDir, "cv35-contact-sheet-climates.png"), c1.toBuffer("image/png"));

    // 2. Three distinct composed parks sharing no layout + seamless boundary join strip
    const c2 = createCanvas(1280, 620);
    const ctx2 = c2.getContext("2d");
    ctx2.fillStyle = "#181D24";
    ctx2.fillRect(0, 0, c2.width, c2.height);
    ctx2.fillStyle = "#EEF2F6";
    ctx2.font = "bold 17px sans-serif";
    ctx2.fillText("CV35 — Three distinct parks (zero shared layout) + seamless 1-tile join strip", 18, 28);

    const drawTile = async (ctx, id, tx, ty, ox, oy, z = 0.85, anim = "lit", frame = 0) => {
        const sp = await loadSprite(id);
        const [fw, fh] = sp.sj.size;
        const col = findCol(sp.layout, anim, frame);
        const px = ox + tx * 48 * z;
        const py = oy + ty * 48 * z;
        ctx.drawImage(sp.img, col * fw, 0, fw, fh, px - fw * sp.sj.anchor[0] * z, py - fh * sp.sj.anchor[1] * z, fw * z, fh * z);
    };

    // Park A: Temperate pond & bandstand park
    ctx2.fillStyle = "#627A4E"; ctx2.fillRect(16, 46, 404, 340);
    ctx2.fillStyle = "rgba(18,22,26,0.8)"; ctx2.fillRect(16, 46, 404, 22);
    ctx2.fillStyle = "#F0F4F8"; ctx2.font = "bold 11px sans-serif"; ctx2.fillText("A. Temperate Pond, Bandstand & Tea Park", 24, 61);
    for (let x = 1; x <= 6; x++) await drawTile(ctx2, "n-1950-park-path-straight", x, 4.4, 28, 86, 0.9);
    await drawTile(ctx2, "n-1950-park-pond-ducks", 2.2, 3.0, 28, 86, 0.9);
    await drawTile(ctx2, "n-1950-park-bandstand-octagon", 5.8, 3.0, 28, 86, 0.9);
    await drawTile(ctx2, "n-1950-park-tea-kiosk", 4.0, 5.4, 28, 86, 0.9);
    await drawTile(ctx2, "n-1950-street-tree-plane-lg", 1.2, 2.2, 28, 86, 0.9);
    await drawTile(ctx2, "n-1950-park-flower-bed-spring", 2.2, 5.5, 28, 86, 0.9);
    await drawTile(ctx2, "n-1950-park-statue", 5.8, 5.5, 28, 86, 0.9);

    // Park B: Desert palm garden & water channel
    ctx2.fillStyle = "#C0A47A"; ctx2.fillRect(438, 46, 404, 340);
    ctx2.fillStyle = "rgba(18,22,26,0.8)"; ctx2.fillRect(438, 46, 404, 22);
    ctx2.fillStyle = "#F0F4F8"; ctx2.fillText("B. Desert Palm Garden, Water Channel & Shaded Arcade", 446, 61);
    await drawTile(ctx2, "n-1950-park-shaded-arcade", 4.2, 2.2, 450, 86, 0.9);
    await drawTile(ctx2, "n-1950-park-palm-water-channel", 4.2, 4.2, 450, 86, 0.9);
    await drawTile(ctx2, "n-1950-street-tree-date-palm-md", 1.5, 3.5, 450, 86, 0.9);
    await drawTile(ctx2, "n-1950-street-tree-olive-lg", 6.8, 3.5, 450, 86, 0.9);
    await drawTile(ctx2, "n-1950-park-drinking-tap", 2.2, 5.5, 450, 86, 0.9);
    await drawTile(ctx2, "n-1950-park-chess-table", 6.2, 5.5, 450, 86, 0.9);

    // Park C: Winter ice-rink & avenue park
    ctx2.fillStyle = "#9AA8B4"; ctx2.fillRect(860, 46, 404, 340);
    ctx2.fillStyle = "rgba(18,22,26,0.8)"; ctx2.fillRect(860, 46, 404, 22);
    ctx2.fillStyle = "#F0F4F8"; ctx2.fillText("C. Winter Ice-Rink, Spruce Avenue & Snow Benches", 868, 61);
    await drawTile(ctx2, "n-1950-park-pond-icerink", 4.2, 3.8, 872, 86, 0.9);
    await drawTile(ctx2, "n-1950-street-tree-spruce-lg", 1.4, 2.5, 872, 86, 0.9);
    await drawTile(ctx2, "n-1950-street-tree-birch-md", 6.9, 2.5, 872, 86, 0.9);
    await drawTile(ctx2, "n-1950-street-tree-bare-elm-lg", 1.4, 5.4, 872, 86, 0.9);
    await drawTile(ctx2, "n-1950-park-bench-snow", 4.2, 5.8, 872, 86, 0.9);
    await drawTile(ctx2, "n-1950-park-flower-bed-winter", 6.8, 5.4, 872, 86, 0.9);

    // Seamless 1-tile join check strip
    ctx2.fillStyle = "#627A4E"; ctx2.fillRect(16, 406, 1248, 198);
    ctx2.fillStyle = "rgba(18,22,26,0.82)"; ctx2.fillRect(16, 406, 1248, 22);
    ctx2.fillStyle = "#F0F4F8"; ctx2.fillText("Seamless 1-tile join check: park paths | post-rail | wire | hedge | drystone (straight | gate | straight | corner)", 24, 421);
    const joinGroups = [
        ["n-1950-park-path-straight", "n-1950-park-path-straight", "n-1950-park-path-straight"],
        ["n-1950-plot-post-rail-straight", "n-1950-plot-post-rail-gate", "n-1950-plot-post-rail-straight"],
        ["n-1950-plot-wire-straight", "n-1950-plot-wire-gate", "n-1950-plot-wire-straight"],
        ["n-1950-plot-hedge-straight", "n-1950-plot-hedge-gate", "n-1950-plot-hedge-straight"],
        ["n-1950-plot-drystone-straight", "n-1950-plot-drystone-gate", "n-1950-plot-drystone-straight"]
    ];
    for (let g = 0; g < joinGroups.length; g++) {
        for (let k = 0; k < joinGroups[g].length; k++) {
            await drawTile(ctx2, joinGroups[g][k], k, 0, 88 + g * 244, 520, 1.15);
        }
    }
    fs.writeFileSync(path.join(outDir, "cv35-three-parks.png"), c2.toBuffer("image/png"));

    // 3. Animated playground GIF (8 frames cycling `lit` 0..3 twice)
    const tmpFrames = fs.mkdtempSync(path.join(os.tmpdir(), "cv35-gif-"));
    const pgPieces = [
        ["n-1950-playground", 2.0, 2.2],
        ["n-1950-playground-swings", 4.7, 1.9],
        ["n-1950-playground-seesaw", 6.1, 1.9],
        ["n-1950-playground-merry-go-round", 4.7, 3.2],
        ["n-1950-playground-slide", 6.1, 3.2],
        ["n-1950-playground-sandpit", 7.4, 2.1],
        ["n-1950-playground-hopscotch", 7.4, 3.3],
        ["n-1950-street-tree-plane-lg", 0.9, 1.4],
        ["n-1950-street-tree-linden-md", 8.5, 1.5]
    ];
    for (let f = 0; f < 8; f++) {
        const cf = createCanvas(520, 240);
        const cx = cf.getContext("2d");
        cx.fillStyle = "#627A4E"; cx.fillRect(0, 0, cf.width, cf.height);
        cx.fillStyle = "rgba(18,22,26,0.78)"; cx.fillRect(0, 0, cf.width, 24);
        cx.fillStyle = "#F0F4F8"; cx.font = "bold 12px sans-serif"; cx.fillText(`CV35 — 1950s Playground Animation (frame ${(f % 4) + 1}/4)`, 10, 16);
        for (const [id, tx, ty] of pgPieces) {
            await drawTile(cx, id, tx, ty, 24, 36, 1.0, "lit", f % 4);
        }
        fs.writeFileSync(path.join(tmpFrames, `f_${String(f).padStart(2, "0")}.png`), cf.toBuffer("image/png"));
    }
    const gifPath = path.join(outDir, "cv35-playground.gif");
    const pyScript = `import glob, sys\nfrom PIL import Image\nfiles = sorted(glob.glob(sys.argv[1]))\nimgs = [Image.open(f).convert("P", palette=Image.ADAPTIVE) for f in files]\nimgs[0].save(sys.argv[2], save_all=True, append_images=imgs[1:], duration=260, loop=0)\n`;
    spawnSync("python", ["-c", pyScript, path.join(tmpFrames, "f_*.png"), gifPath], { stdio: "inherit" });
    fs.rmSync(tmpFrames, { recursive: true, force: true });

    // 4. Print Memory table grouped by category
    const buckets = new Map();
    for (const spec of PARKS_AND_PLOTS_SPECS) {
        const dir = path.join(ROOT, "art/buildings", spec.id);
        const sj = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const layout = getSheetLayout(sj);
        const bytes = fs.statSync(path.join(dir, "sheet.png")).size;
        const frames = layout.cols * layout.rows;
        const rgba = frames * sj.size[0] * sj.size[1] * 4;
        const b = buckets.get(spec.group) || { count: 0, frames: 0, bytes: 0, rgba: 0 };
        b.count++; b.frames += frames; b.bytes += bytes; b.rgba += rgba;
        buckets.set(spec.group, b);
    }
    console.log("\n| Group | Sprites | Total frames | Sheet PNG (MB) | Unpacked RGBA (MB) |");
    console.log("|---|---:|---:|---:|---:|");
    let tc = 0, tf = 0, tb = 0, tr = 0;
    for (const [grp, b] of buckets) {
        tc += b.count; tf += b.frames; tb += b.bytes; tr += b.rgba;
        console.log(`| ${grp} | ${b.count} | ${b.frames} | ${(b.bytes / 1048576).toFixed(2)} | ${(b.rgba / 1048576).toFixed(1)} |`);
    }
    console.log(`| **Total** | **${tc}** | **${tf}** | **${(tb / 1048576).toFixed(2)}** | **${(tr / 1048576).toFixed(1)}** |`);
    console.log(`\nWrote CV35 previews & GIF to ${outDir}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
