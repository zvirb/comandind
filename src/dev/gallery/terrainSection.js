import { BIOME_COLORS, TILE, cornerTile } from "../../theme/index.js";
import { buildTransitionShowcaseMap, resolveAutotileGrid } from "../../mapgen/AutoTiler.js";
import { el } from "../../ui/kit/controls.js";
import { drawUnit } from "./blockouts.js";
import { drawCliff, drawCrystals, drawFog, drawGround, drawTree, drawWater } from "./terrainArt.js";
import { art, figure, row } from "./helpers.js";

const BIOMES = ["temperate", "desert", "winter"];

function biome(name) {
    const [w, h] = [9 * TILE, 7 * TILE];
    return art(w, h, (ctx) => {
        drawGround(ctx, w, h, name, (x, y) => (x >= 5 && y >= 4) || (x === 4 && y >= 5));
        drawCliff(ctx, 0, 20, 4, name);
        drawWater(ctx, 6 * TILE, 14, 2.7 * TILE, 2.3 * TILE, name);
        for (const [x, y] of [[30, 130], [58, 150], [36, 172]]) drawTree(ctx, x, y, name);
        for (const [x, y, s] of [[150, 210, 1], [196, 226, 2], [160, 256, 3], [208, 272, 4]]) drawCrystals(ctx, x, y, false, 1, s);
        for (const [x, y, s] of [[330, 250, 5], [380, 270, 6]]) drawCrystals(ctx, x, y, true, 1, s);
        drawUnit(ctx, 246, 150, "main-tank", "factionA", { team: 0 });
        drawUnit(ctx, 90, 300, "harvester", "factionB", { team: 1 });
        drawUnit(ctx, 320, 180, "scout", "factionC", { team: 2 });
    });
}

function cornerSet() {
    const gap = 8;
    return art(8 * (TILE + gap), 2 * (TILE + gap + 14), (ctx) => {
        for (let i = 0; i < 16; i++) {
            const on = [i & 1, i & 2, i & 4, i & 8];
            const tile = document.createElement("canvas");
            tile.width = tile.height = TILE;
            drawGround(tile.getContext("2d"), TILE, TILE, "temperate", (x, y) => Boolean(on[y ? (x ? 2 : 3) : (x ? 1 : 0)]));
            const [x, y] = [(i % 8) * (TILE + gap), Math.floor(i / 8) * (TILE + gap + 14)];
            ctx.drawImage(tile, x, y);
            ctx.fillStyle = "#EFF3F8";
            ctx.font = "600 11px 'IBM Plex Mono'";
            ctx.fillText(String(cornerTile(...on)), x + 2, y + TILE + 12);
        }
    });
}

function fog() {
    const [w, h] = [10 * TILE, 6 * TILE];
    return art(w, h, (ctx) => {
        drawGround(ctx, w, h, "temperate", (x, y) => x > 6 && y > 2);
        for (const [x, y] of [[60, 80], [210, 60], [400, 210]]) drawTree(ctx, x, y, "temperate");
        drawCrystals(ctx, 300, 90, false, 1, 3);
        drawUnit(ctx, 200, 190, "scout", "factionB", { team: 1 });
        drawFog(ctx, w, h, (x, y) => {
            const d = Math.hypot(x - 4.2, y - 4);
            return d < 2.6 ? 2 : d < 4.4 ? 1 : 0;
        });
    });
}

function loadAtlasImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed to load ${src}`));
        img.src = src;
    });
}

function drawPackedTile(ctx, manifest, pages, sprite, animName, frameIdx, dx, dy) {
    const anim = sprite.animations[animName];
    if (!anim) return;
    const frames = anim.frames[0];
    const idx = ((frameIdx % frames.length) + frames.length) % frames.length;
    const [page, x, y, w, h, ox, oy] = manifest.frames[frames[idx]];
    ctx.drawImage(pages[page], x, y, w, h, dx + ox, dy + oy, w, h);
}

const CLIFF_LABELS = ["S", "N", "E", "W", "NW", "NE", "SW", "SE", "Ramp S", "Ramp N", "Ramp E", "Ramp W"];
const BASE_MATS = ["water", "shore", "ground", "earth", "road"];
const TRANS_SETS = [
    ["water-shore", "Water → Shore"],
    ["shore-ground", "Shore → Ground"],
    ["ground-earth", "Ground → Earth"],
    ["earth-road", "Earth → Road"]
];

function buildGt01Showcase() {
    const wrap = el("div", {
        id: "gt01-temperate-tiles",
        style: "scroll-margin-top:64px;display:flex;flex-direction:column;gap:14px;padding:14px;background:#15191f;border:1px solid #353e4a;border-radius:4px;"
    });
    const status = el("p", { style: "margin:0;color:#b7c2d0;font-size:12px;" }, "Loading packed terrain-temperate atlas...");
    wrap.append(
        el("h3", { class: "font-heading", style: "margin:0;" }, "Temperate terrain tiles (GT01)"),
        status
    );

    (async () => {
        try {
            const manifest = await (await fetch("/assets/atlases/manifest.json", { cache: "no-cache" })).json();
            const sprite = manifest.sprites["terrain-temperate"];
            if (!sprite) throw new Error("terrain-temperate not found in atlas manifest");
            const usedPages = new Set();
            for (const anim of Object.values(sprite.animations)) {
                for (const fi of anim.frames[0]) usedPages.add(manifest.frames[fi][0]);
            }
            const pages = [];
            for (const pi of usedPages) {
                pages[pi] = await loadAtlasImage(`/assets/atlases/${manifest.pages[pi].image}`);
            }

            status.textContent = "Live packed 48×48 tiles from /assets/atlases (96 frames: 4 water, 16 plain variants, 4×16 corner masks, 12 cliffs/ramps).";

            const labelStyle = "font:600 11px 'IBM Plex Mono',monospace;color:#b7c2d0;margin:0 0 4px;";
            const subHead = (txt) => el("div", { style: labelStyle }, txt);

            // Row A: Base materials (4 variants each)
            const baseBox = el("div", {});
            baseBox.append(subHead("Base materials — 4 frames each (water animated, shore/ground/earth/road variants)"));
            const baseCanvas = document.createElement("canvas");
            const bGap = 4;
            const gGap = 14;
            baseCanvas.width = BASE_MATS.length * (4 * TILE + 3 * bGap) + (BASE_MATS.length - 1) * gGap;
            baseCanvas.height = TILE + 18;
            const bCtx = baseCanvas.getContext("2d");
            BASE_MATS.forEach((mat, mi) => {
                const gx = mi * (4 * TILE + 3 * bGap + gGap);
                for (let f = 0; f < 4; f++) {
                    drawPackedTile(bCtx, manifest, pages, sprite, mat, f, gx + f * (TILE + bGap), 0);
                }
                bCtx.fillStyle = "#d9e1eb";
                bCtx.font = "600 11px 'IBM Plex Mono',monospace";
                bCtx.fillText(mat, gx, TILE + 13);
            });
            baseBox.append(baseCanvas);

            // Row B: Cliffs & Ramps (12 pieces)
            const cliffBox = el("div", {});
            cliffBox.append(subHead("Cliffs & passable ramps — 12 pieces (lit upper-left rim, dark rock face, foot shadow)"));
            const cliffCanvas = document.createElement("canvas");
            const cGap = 8;
            cliffCanvas.width = CLIFF_LABELS.length * TILE + (CLIFF_LABELS.length - 1) * cGap;
            cliffCanvas.height = TILE + 18;
            const cCtx = cliffCanvas.getContext("2d");
            CLIFF_LABELS.forEach((lbl, i) => {
                const x = i * (TILE + cGap);
                drawPackedTile(cCtx, manifest, pages, sprite, "cliff", i, x, 0);
                cCtx.fillStyle = "#d9e1eb";
                cCtx.font = "600 10px 'IBM Plex Mono',monospace";
                cCtx.fillText(lbl, x + 2, TILE + 13);
            });
            cliffBox.append(cliffCanvas);

            // Row C: All 4 transition sets (16 masks each) in a crisp 2x2 grid of 2x8 strips
            const transBox = el("div", {});
            transBox.append(subHead("All 4 corner-blended transition sets — masks 0..15 (TL=1, TR=2, BR=4, BL=8)"));
            const transGrid = el("div", { style: "display:grid;grid-template-columns:repeat(2,max-content);gap:12px 20px;" });
            for (const [animName, title] of TRANS_SETS) {
                const cell = el("div", {});
                cell.append(el("div", { style: "font:600 10px 'IBM Plex Mono',monospace;color:#9fb0c4;margin-bottom:3px;" }, title));
                const tc = document.createElement("canvas");
                const tGap = 4;
                tc.width = 8 * TILE + 7 * tGap;
                tc.height = 2 * (TILE + 13) + 6;
                const tCtx = tc.getContext("2d");
                for (let m = 0; m < 16; m++) {
                    const col = m % 8;
                    const rIdx = Math.floor(m / 8);
                    const x = col * (TILE + tGap);
                    const y = rIdx * (TILE + 19);
                    drawPackedTile(tCtx, manifest, pages, sprite, animName, m, x, y);
                    tCtx.fillStyle = "#cfd8e3";
                    tCtx.font = "600 9px 'IBM Plex Mono',monospace";
                    tCtx.fillText(String(m), x + 2, y + TILE + 10);
                }
                cell.append(tc);
                transGrid.append(cell);
            }
            transBox.append(transGrid);

            // Row D: DS15 §7 Check 1 (Random seamless patchwork) + Check 3 (Greyscale side-by-side)
            const cols = 12;
            const rows = 6;
            const patchW = cols * TILE;
            const patchH = rows * TILE;
            const patchCanvas = document.createElement("canvas");
            patchCanvas.width = patchW;
            patchCanvas.height = patchH;
            const pCtx = patchCanvas.getContext("2d");

            // Corner material heights: 0=water, 1=shore, 2=ground, 3=earth, 4=road
            // DS15 §2: only adjacent materials in order meet within any tile.
            const matGrid = [
                [0, 0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2],
                [0, 1, 1, 2, 2, 2, 2, 3, 3, 3, 2, 2, 2],
                [1, 1, 2, 2, 3, 3, 3, 3, 3, 3, 2, 2, 2],
                [1, 2, 2, 3, 3, 4, 4, 4, 3, 3, 2, 2, 2],
                [2, 2, 2, 2, 3, 3, 3, 3, 3, 2, 2, 2, 2],
                [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
                [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2]
            ];
            for (let ty = 0; ty < rows; ty++) {
                for (let tx = 0; tx < cols; tx++) {
                    // South-facing cliff ridge with passable ramp-south gap across row 5
                    if (ty === 5 && tx >= 3 && tx <= 9) {
                        if (tx === 6) drawPackedTile(pCtx, manifest, pages, sprite, "cliff", 8, tx * TILE, ty * TILE);
                        else if (tx === 3) drawPackedTile(pCtx, manifest, pages, sprite, "cliff", 6, tx * TILE, ty * TILE);
                        else if (tx === 9) drawPackedTile(pCtx, manifest, pages, sprite, "cliff", 7, tx * TILE, ty * TILE);
                        else drawPackedTile(pCtx, manifest, pages, sprite, "cliff", 0, tx * TILE, ty * TILE);
                        continue;
                    }
                    const corners = [
                        matGrid[ty][tx],
                        matGrid[ty][tx + 1],
                        matGrid[ty + 1][tx + 1],
                        matGrid[ty + 1][tx]
                    ];
                    const lo = Math.min(...corners);
                    const hi = Math.max(...corners);
                    const variant = ((tx * 7 + ty * 13) ^ (tx * 3)) & 3;
                    if (lo === hi) {
                        drawPackedTile(pCtx, manifest, pages, sprite, BASE_MATS[lo], variant, tx * TILE, ty * TILE);
                    } else {
                        const mask = cornerTile(
                            corners[0] > lo ? 1 : 0,
                            corners[1] > lo ? 1 : 0,
                            corners[2] > lo ? 1 : 0,
                            corners[3] > lo ? 1 : 0
                        );
                        const animName = `${BASE_MATS[lo]}-${BASE_MATS[lo + 1]}`;
                        drawPackedTile(pCtx, manifest, pages, sprite, animName, mask, tx * TILE, ty * TILE);
                    }
                }
            }

            // Greyscale luminance twin (DS15 §7 Check 3)
            const greyCanvas = document.createElement("canvas");
            greyCanvas.width = patchW;
            greyCanvas.height = patchH;
            const gCtx = greyCanvas.getContext("2d");
            gCtx.drawImage(patchCanvas, 0, 0);
            const imgData = gCtx.getImageData(0, 0, patchW, patchH);
            const d = imgData.data;
            for (let i = 0; i < d.length; i += 4) {
                const lum = Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
                d[i] = d[i + 1] = d[i + 2] = lum;
            }
            gCtx.putImageData(imgData, 0, 0);

            const checkBox = el("div", {});
            checkBox.append(subHead("DS15 §7 Check 1 (seamless combined map) & Check 3 (greyscale blocking check: cliffs, ramp, water)"));
            const checkRow = el("div", { style: "display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start;" });
            checkRow.append(figure(patchCanvas, "Colour — pond, shore, meadow, soil, road, cliff + ramp"), figure(greyCanvas, "Greyscale — cliffs & water stay unmistakable"));
            checkBox.append(checkRow);

            // Row E: DS15 §7 Check 2 (Blue, Red, Yellow tanks on every material)
            const legBox = el("div", {});
            legBox.append(subHead("DS15 §7 Check 2 — Blue (P1), Red (P2), and Amber/Yellow (P3) main-tanks on every material"));
            const legCanvas = document.createElement("canvas");
            legCanvas.width = 10 * TILE;
            legCanvas.height = 2 * TILE;
            const lCtx = legCanvas.getContext("2d");
            const stripMats = ["ground", "ground", "earth", "earth", "road", "road", "shore", "shore", "water", "water"];
            for (let x = 0; x < 10; x++) {
                drawPackedTile(lCtx, manifest, pages, sprite, stripMats[x], x & 3, x * TILE, 0);
                drawPackedTile(lCtx, manifest, pages, sprite, stripMats[x], (x + 1) & 3, x * TILE, TILE);
            }
            // Place P1 Blue, P2 Red, P3 Amber/Yellow tanks across ground, earth, road, shore & beside water
            drawUnit(lCtx, 28, 28, "main-tank", "factionA", { team: 0 });
            drawUnit(lCtx, 68, 66, "main-tank", "factionA", { team: 1 });
            drawUnit(lCtx, 124, 30, "main-tank", "factionA", { team: 2 });
            drawUnit(lCtx, 166, 68, "main-tank", "factionA", { team: 0 });
            drawUnit(lCtx, 220, 30, "main-tank", "factionA", { team: 1 });
            drawUnit(lCtx, 260, 68, "main-tank", "factionA", { team: 2 });
            drawUnit(lCtx, 314, 30, "main-tank", "factionA", { team: 0 });
            drawUnit(lCtx, 356, 68, "main-tank", "factionA", { team: 1 });
            drawUnit(lCtx, 376, 26, "main-tank", "factionA", { team: 2 });
            // Labels across bottom edge
            lCtx.font = "600 10px 'IBM Plex Mono',monospace";
            [["ground", 8], ["earth", 104], ["road", 200], ["shore", 296], ["water", 392]].forEach(([lbl, lx]) => {
                lCtx.fillStyle = "rgba(11,13,16,0.72)";
                lCtx.fillRect(lx - 2, 2 * TILE - 15, lbl.length * 6.6 + 6, 13);
                lCtx.fillStyle = "#f2efe6";
                lCtx.fillText(lbl, lx + 1, 2 * TILE - 5);
            });
            legBox.append(legCanvas);

            wrap.append(baseBox, cliffBox, transBox, checkBox, legBox);
            wrap.dataset.gt01Ready = "true";
        } catch (err) {
            status.textContent = `GT01 atlas failed to load: ${err.message}`;
            wrap.dataset.gt01Error = String(err);
        }
    })();

    return wrap;
}

function drawBiomeEdgeOverlay(ctx, edge, dx, dy, size) {
    const color = BIOME_COLORS[edge.overlayBiome]?.ground;
    if (!color) return;
    const tl = (edge.mask & 1) ? 1 : 0;
    const tr = (edge.mask & 2) ? 1 : 0;
    const br = (edge.mask & 4) ? 1 : 0;
    const bl = (edge.mask & 8) ? 1 : 0;
    const hex = color.replace("#", "");
    const cr = parseInt(hex.slice(0, 2), 16);
    const cg = parseInt(hex.slice(2, 4), 16);
    const cb = parseInt(hex.slice(4, 6), 16);
    const step = 2;
    const cells = Math.ceil(size / step);
    for (let cy = 0; cy < cells; cy++) {
        const v = (cy + 0.5) / cells;
        for (let cx = 0; cx < cells; cx++) {
            const u = (cx + 0.5) / cells;
            const b = tl * (1 - u) * (1 - v) + tr * u * (1 - v) + br * u * v + bl * (1 - u) * v;
            const alpha = Math.max(0, Math.min(0.86, (b - 0.34) * 2.2));
            if (alpha <= 0.02) continue;
            ctx.fillStyle = `rgba(${cr},${cg},${cb},${alpha.toFixed(2)})`;
            ctx.fillRect(dx + cx * step, dy + cy * step, step, step);
        }
    }
}

function buildM03Showcase() {
    const wrap = el("div", {
        id: "m03-autotile-map",
        style: "scroll-margin-top:64px;display:flex;flex-direction:column;gap:12px;padding:14px;background:#15191f;border:1px solid #353e4a;border-radius:4px;"
    });
    const status = el("p", { style: "margin:0;color:#b7c2d0;font-size:12px;" }, "Loading M03 autotiling visual test map...");
    wrap.append(
        el("h3", { class: "font-heading", style: "margin:0;" }, "Autotiling & transitions visual test map (M03)"),
        status
    );

    (async () => {
        try {
            const manifest = await (await fetch("/assets/atlases/manifest.json", { cache: "no-cache" })).json();
            const sprite = manifest.sprites["terrain-temperate"];
            if (!sprite) throw new Error("terrain-temperate not found in atlas manifest");
            const usedPages = new Set();
            for (const anim of Object.values(sprite.animations)) {
                for (const fi of anim.frames[0]) usedPages.add(manifest.frames[fi][0]);
            }
            const pages = [];
            for (const pi of usedPages) {
                pages[pi] = await loadAtlasImage(`/assets/atlases/${manifest.pages[pi].image}`);
            }

            const showcase = buildTransitionShowcaseMap();
            const resolved = resolveAutotileGrid(showcase);
            const canvas = document.createElement("canvas");
            canvas.width = showcase.width * TILE;
            canvas.height = showcase.height * TILE;
            canvas.style.maxWidth = "100%";
            canvas.style.height = "auto";
            canvas.style.border = "1px solid #2e3642";
            const ctx = canvas.getContext("2d");

            const cw = showcase.width + 1;
            const biomeNames = ["temperate", "desert", "winter"];
            for (let y = 0; y < showcase.height; y++) {
                for (let x = 0; x < showcase.width; x++) {
                    const desc = resolved.tiles[y * showcase.width + x];
                    drawPackedTile(ctx, manifest, pages, sprite, desc.animation, desc.frame, x * TILE, y * TILE);
                    if (desc.biomeEdge) {
                        drawBiomeEdgeOverlay(ctx, desc.biomeEdge, x * TILE, y * TILE, TILE);
                    } else if (showcase.biomeCornerGrid) {
                        const bIdx = showcase.biomeCornerGrid[y * cw + x];
                        if (bIdx > 0) {
                            drawBiomeEdgeOverlay(ctx, { overlayBiome: biomeNames[bIdx], mask: 15 }, x * TILE, y * TILE, TILE);
                        }
                    }
                }
            }

            // Crisp zone callout pills
            const label = (txt, tx, ty) => {
                ctx.font = "600 11px 'IBM Plex Mono',monospace";
                const padX = 5;
                const tw = ctx.measureText(txt).width + padX * 2;
                ctx.fillStyle = "rgba(11,13,16,0.78)";
                ctx.fillRect(tx * TILE + 4, ty * TILE + 4, tw, 17);
                ctx.fillStyle = "#f2efe6";
                ctx.fillText(txt, tx * TILE + 4 + padX, ty * TILE + 16);
            };
            label("water ↔ shore ↔ ground", 0.1, 0.05);
            label("earth ↔ road", 8.2, 0.2);
            label("cliffs + 4 ramps (12/12)", 10.1, 5.2);
            label("masks 1..12", 1, 6.2);
            label("temperate ↔ winter", 15.2, 0.1);
            label("temperate ↔ desert", 15.2, 13.15);

            const pillStyle = "font:600 11px 'IBM Plex Mono',monospace;background:#1e252f;border:1px solid #394454;border-radius:3px;padding:4px 8px;color:#dbe4ef;";
            const badges = el("div", { style: "display:flex;flex-wrap:wrap;gap:8px;" },
                el("span", { style: pillStyle }, `water-shore: ${resolved.coverage.transitions["water-shore"].length} masks`),
                el("span", { style: pillStyle }, `shore-ground: ${resolved.coverage.transitions["shore-ground"].length} masks`),
                el("span", { style: pillStyle }, `ground-earth: ${resolved.coverage.transitions["ground-earth"].length} masks`),
                el("span", { style: pillStyle }, `earth-road: ${resolved.coverage.transitions["earth-road"].length} masks`),
                el("span", { style: pillStyle }, `cliffs & ramps: ${resolved.coverage.cliffs.length}/12`),
                el("span", { style: pillStyle }, `biome edges: ${resolved.coverage.biomeEdges.join(", ")}`)
            );

            status.textContent = `20×14 showcase resolved via AutoTiler.resolveAutotileGrid() — ${resolved.counts.transitions} transitions, ${resolved.counts.cliffs} cliffs, ${resolved.counts.ramps} ramps, ${resolved.counts.biomeEdges} biome-edge tiles.`;
            wrap.append(canvas, badges);
            wrap.dataset.m03Ready = "true";
        } catch (err) {
            status.textContent = `M03 showcase failed to load: ${err.message}`;
            wrap.dataset.m03Error = String(err);
        }
    })();

    return wrap;
}

function terrain(body) {
    const heading = (text) => el("h3", { class: "font-heading" }, text);
    const field = (rich, label) => figure(art(4 * 84, 92, (ctx) => {
        drawGround(ctx, 4 * 84, 92, "temperate");
        [1, 0.6, 0.3, 0.1].forEach((amount, i) => drawCrystals(ctx, 42 + i * 84, 58, rich, amount, 9));
    }), label);
    body.append(
        el("p", {}, "Block-outs that show the rules. Live packed temperate tiles (GT01) and the M03 autotiling test map are shown below."),
        buildM03Showcase(),
        buildGt01Showcase(),
        heading("Three biomes (DS15 block-outs)"), row(...BIOMES.map((name) => figure(biome(name), name))),
        heading("The 16 corner tiles"), figure(cornerSet(), "Add up the corners that are earth: top left 1, top right 2, bottom right 4, bottom left 8."),
        heading("Crystal fields"), row(field(false, "Regrowing: full, 60%, 30%, nearly empty"), field(true, "Rich: full, 60%, 30%, nearly empty. Does not come back.")),
        heading("Shroud and fog"), figure(fog(), "Black where nobody has been, grey where nobody is looking now, clear in sight."));
}

export const sections = { terrain: { title: "Terrain", row: "DS15", render: terrain } };
