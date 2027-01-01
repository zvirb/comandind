import { BIOME_COLORS, TEAM_COLORS, TILE, cornerTile } from "../../theme/index.js";
import { buildTransitionShowcaseMap, resolveAutotileGrid } from "../../mapgen/AutoTiler.js";
import {
    CHANGED_GROUND_CLIMATES,
    CHANGED_GROUND_LABELS,
    CHANGED_GROUND_OVERLAYS,
    CHANGED_GROUND_OVERLAY_SIZE,
    CHANGED_GROUND_TRACK_SIZE,
    FOOTPRINT_DENSITIES,
    TRACK_SHAPES,
    TRACK_SURFACES,
    TRACK_VEHICLES,
    changedGroundFrame,
    changedGroundSpriteId
} from "../../rendering/changedGroundCatalog.js";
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

function buildGt13Showcase() {
    const wrap = el("div", {
        id: "gt13-changed-ground",
        style: "scroll-margin-top:64px;display:flex;flex-direction:column;gap:14px;padding:14px;background:#15191f;border:1px solid #353e4a;border-radius:4px;"
    });
    const status = el("p", { style: "margin:0;color:#b7c2d0;font-size:12px;" }, "Loading packed GT13 changed-ground overlays and track strips...");
    wrap.append(
        el("h3", { class: "font-heading", style: "margin:0;" }, "Changed ground overlays & tracks (GT13)"),
        status
    );

    (async () => {
        try {
            const manifest = await (await fetch("/assets/atlases/manifest.json", { cache: "no-cache" })).json();
            const wantedIds = [
                ...CHANGED_GROUND_CLIMATES.map((c) => `terrain-${c}`),
                ...CHANGED_GROUND_CLIMATES.map((c) => changedGroundSpriteId(c)),
                "ground-tracks"
            ];
            const usedPages = new Set();
            for (const id of wantedIds) {
                const sprite = manifest.sprites[id];
                if (!sprite) throw new Error(`${id} not found in atlas manifest`);
                for (const anim of Object.values(sprite.animations)) {
                    for (const fi of anim.frames[0]) usedPages.add(manifest.frames[fi][0]);
                }
            }
            const pages = [];
            for (const pi of usedPages) {
                pages[pi] = await loadAtlasImage(`/assets/atlases/${manifest.pages[pi].image}`);
            }

            const drawCentered = (ctx, sprite, animName, frameIdx, cx, cy, scale = 1) => {
                const anim = sprite.animations[animName];
                if (!anim) return;
                const frames = anim.frames[0];
                const idx = ((frameIdx % frames.length) + frames.length) % frames.length;
                const [page, x, y, w, h, ox, oy] = manifest.frames[frames[idx]];
                const [sw, sh] = sprite.size;
                ctx.drawImage(
                    pages[page], x, y, w, h,
                    cx + (ox - sw * 0.5) * scale,
                    cy + (oy - sh * 0.5) * scale,
                    w * scale, h * scale
                );
            };

            const labelStyle = "font:600 11px 'IBM Plex Mono',monospace;color:#b7c2d0;margin:0 0 4px;";
            const subHead = (txt) => el("div", { style: labelStyle }, txt);

            // Row 1: All 15 overlays across 3 strengths for each climate
            const overlayBox = el("div", {});
            overlayBox.append(subHead("15 overlays × 3 strengths (light → medium → heavy) composited over plain 48×48 ground (64×64 feathered, no square edges)"));
            const tileGap = 4;
            const labelW = 128;
            const blockW = 3 * (CHANGED_GROUND_OVERLAY_SIZE + 2) + 14;
            const oc = document.createElement("canvas");
            oc.width = labelW + CHANGED_GROUND_CLIMATES.length * blockW;
            oc.height = 24 + CHANGED_GROUND_OVERLAYS.length * (TILE + tileGap);
            const oCtx = oc.getContext("2d");
            oCtx.font = "600 11px 'IBM Plex Mono',monospace";
            CHANGED_GROUND_CLIMATES.forEach((climate, ci) => {
                oCtx.fillStyle = "#e2e8f0";
                oCtx.fillText(`${climate.toUpperCase()} (S1 / S2 / S3)`, labelW + ci * blockW + 4, 15);
            });
            CHANGED_GROUND_OVERLAYS.forEach((overlay, ri) => {
                const ry = 24 + ri * (TILE + tileGap);
                oCtx.fillStyle = "#b7c2d0";
                oCtx.font = "600 10px 'IBM Plex Mono',monospace";
                oCtx.fillText(CHANGED_GROUND_LABELS[overlay] || overlay, 4, ry + 28);
                CHANGED_GROUND_CLIMATES.forEach((climate, ci) => {
                    const baseSprite = manifest.sprites[`terrain-${climate}`];
                    const ovSprite = manifest.sprites[changedGroundSpriteId(climate)];
                    for (let s = 0; s < 3; s++) {
                        const tx = labelW + ci * blockW + s * (CHANGED_GROUND_OVERLAY_SIZE + 2);
                        const clipW = TILE;
                        oCtx.save();
                        oCtx.beginPath();
                        oCtx.rect(tx, ry, CHANGED_GROUND_OVERLAY_SIZE, TILE);
                        oCtx.clip();
                        drawPackedTile(oCtx, manifest, pages, baseSprite, "ground", (ri + ci + s) & 15, tx, ry);
                        drawPackedTile(oCtx, manifest, pages, baseSprite, "ground", (ri + ci + s + 3) & 15, tx + clipW, ry);
                        drawCentered(oCtx, ovSprite, overlay, changedGroundFrame(s, (ri + s) & 3), tx + CHANGED_GROUND_OVERLAY_SIZE * 0.5, ry + TILE * 0.5, 0.78);
                        oCtx.restore();
                    }
                });
            });
            overlayBox.append(oc);

            // Row 2: Multi-tile blended battlefield patches (zero square seams across neighbouring tiles)
            const blendBox = el("div", {});
            blendBox.append(subHead("Multi-tile blended battlefield sample (wet mud, craters, scorch, ash regrowth & blue crystal blight across borders)"));
            const bc = document.createElement("canvas");
            const bCols = 9;
            const bRows = 3;
            bc.width = CHANGED_GROUND_CLIMATES.length * (bCols * TILE + 12);
            bc.height = bRows * TILE + 18;
            const bCtx = bc.getContext("2d");
            const samplePlacements = [
                [1, 1, "mud", 2], [2, 1, "mud", 1], [1, 2, "wet", 2], [2, 0, "damp", 1],
                [4, 1, "crater-large-wet", 2], [5, 1, "scorched", 2], [4, 2, "churned", 1], [5, 0, "ash-regrowth", 2],
                [7, 1, "crystal-blight", 2], [6, 1, "crystal-blight", 1], [7, 2, "crystal-blight", 0], [3, 2, "bare-trail", 1]
            ];
            CHANGED_GROUND_CLIMATES.forEach((climate, ci) => {
                const ox = ci * (bCols * TILE + 12);
                const baseSprite = manifest.sprites[`terrain-${climate}`];
                const ovSprite = manifest.sprites[changedGroundSpriteId(climate)];
                for (let y = 0; y < bRows; y++) {
                    for (let x = 0; x < bCols; x++) {
                        drawPackedTile(bCtx, manifest, pages, baseSprite, "ground", (x * 5 + y * 3) & 15, ox + x * TILE, y * TILE);
                    }
                }
                samplePlacements.forEach(([tx, ty, anim, s], idx) => {
                    drawCentered(bCtx, ovSprite, anim, changedGroundFrame(s, idx & 3), ox + (tx + 0.5) * TILE, (ty + 0.5) * TILE, 1);
                });
                bCtx.fillStyle = "#d9e1eb";
                bCtx.font = "600 10px 'IBM Plex Mono',monospace";
                bCtx.fillText(`${climate}: mud · crater · scorch · ash · crystal`, ox + 4, bRows * TILE + 13);
            });
            blendBox.append(bc);

            // Row 3: Track & footprint strips across Mud, Snow, and Sand
            const trackBox = el("div", {});
            const tracksSprite = manifest.sprites["ground-tracks"];
            trackBox.append(subHead("Track & footprint strips — tank, truck, light (straight / curved / crossing) & footprints (one / few / many)"));
            const trackCols = [
                ...TRACK_VEHICLES.flatMap((v) => TRACK_SHAPES.map((s) => [`${v}-${s}`, `${v[0].toUpperCase()}:${s[0].toUpperCase()}`])),
                ...FOOTPRINT_DENSITIES.map((d) => [`footprints-${d}`, `FP:${d}`])
            ];
            const tc = document.createElement("canvas");
            tc.width = 72 + trackCols.length * (CHANGED_GROUND_TRACK_SIZE + 4);
            tc.height = 20 + TRACK_SURFACES.length * (CHANGED_GROUND_TRACK_SIZE + 4);
            const tCtx = tc.getContext("2d");
            tCtx.font = "600 10px 'IBM Plex Mono',monospace";
            trackCols.forEach(([, lbl], ci) => {
                tCtx.fillStyle = "#b7c2d0";
                tCtx.fillText(lbl, 72 + ci * (CHANGED_GROUND_TRACK_SIZE + 4) + 2, 13);
            });
            TRACK_SURFACES.forEach((surface, ri) => {
                const ry = 20 + ri * (CHANGED_GROUND_TRACK_SIZE + 4);
                tCtx.fillStyle = "#e2e8f0";
                tCtx.fillText(surface.toUpperCase(), 6, ry + 28);
                const bgClimate = surface === "snow" ? "winter" : surface === "sand" ? "desert" : "temperate";
                const baseSprite = manifest.sprites[`terrain-${bgClimate}`];
                const ovSprite = manifest.sprites[changedGroundSpriteId(bgClimate)];
                trackCols.forEach(([suffix], ci) => {
                    const tx = 72 + ci * (CHANGED_GROUND_TRACK_SIZE + 4);
                    drawPackedTile(tCtx, manifest, pages, baseSprite, "ground", (ri + ci) & 15, tx, ry);
                    if (surface === "mud") {
                        drawCentered(tCtx, ovSprite, "mud", changedGroundFrame(1, ci & 3), tx + 24, ry + 24, 0.75);
                    }
                    drawCentered(tCtx, tracksSprite, `${surface}-${suffix}`, (ri + ci) & 3, tx + 24, ry + 24, 1);
                });
            });
            trackBox.append(tc);

            // Row 4: 50% zoom unit readability across all 8 team colours on heavy overlays
            const legBox = el("div", {});
            legBox.append(subHead("50% zoom legibility — all 8 TEAM_COLORS main-tanks over mud, scorched, crater, crystal blight & snow tracks"));
            const lc = document.createElement("canvas");
            const halfTile = 24;
            const tests = [
                ["temperate", "mud", 2],
                ["temperate", "scorched", 2],
                ["temperate", "crater-large-wet", 2],
                ["temperate", "crystal-blight", 2],
                ["desert", "cracked-dry", 2],
                ["winter", "snow-track", 2]
            ];
            lc.width = tests.length * (TEAM_COLORS.length * halfTile + 10);
            lc.height = halfTile + 18;
            const lCtx = lc.getContext("2d");
            tests.forEach(([climate, overlay, strength], ti) => {
                const ox = ti * (TEAM_COLORS.length * halfTile + 10);
                const baseSprite = manifest.sprites[`terrain-${climate}`];
                const ovSprite = manifest.sprites[changedGroundSpriteId(climate)];
                TEAM_COLORS.forEach((tcItem, idx) => {
                    const x = ox + idx * halfTile;
                    lCtx.save();
                    lCtx.beginPath();
                    lCtx.rect(x, 0, halfTile, halfTile);
                    lCtx.clip();
                    lCtx.drawImage(pages[manifest.frames[baseSprite.animations.ground.frames[0][idx & 15]][0]],
                        manifest.frames[baseSprite.animations.ground.frames[0][idx & 15]][1],
                        manifest.frames[baseSprite.animations.ground.frames[0][idx & 15]][2],
                        48, 48, x, 0, halfTile, halfTile);
                    if (overlay === "snow-track") {
                        drawCentered(lCtx, tracksSprite, "snow-tank-straight", idx & 3, x + 12, 12, 0.5);
                    } else {
                        drawCentered(lCtx, ovSprite, overlay, changedGroundFrame(strength, idx & 3), x + 12, 12, 0.5);
                    }
                    lCtx.restore();
                    drawUnit(lCtx, x + 12, 12, "main-tank", "factionA", { team: idx, scale: 0.5 });
                    void tcItem;
                });
                lCtx.fillStyle = "#d9e1eb";
                lCtx.font = "600 9px 'IBM Plex Mono',monospace";
                lCtx.fillText(`${climate} ${overlay}`, ox + 2, halfTile + 12);
            });
            legBox.append(lc);

            status.textContent = "Live packed GT13 overlays (3 climates × 15 × 12 frames = 540) and ground-tracks (36 × 4 = 144 frames).";
            wrap.append(overlayBox, blendBox, trackBox, legBox);
            wrap.dataset.gt13Ready = "true";
        } catch (err) {
            status.textContent = `GT13 atlas failed to load: ${err.message}`;
            wrap.dataset.gt13Error = String(err);
        }
    })();

    return wrap;
}

function buildRa04Showcase() {
    const wrap = el("div", {
        id: "ra04-quarry-cliffs",
        style: "scroll-margin-top:64px;display:flex;flex-direction:column;gap:14px;padding:14px;background:#15191f;border:1px solid #353e4a;border-radius:4px;"
    });
    const status = el("p", { style: "margin:0;color:#b7c2d0;font-size:12px;" }, "Loading packed RA04 3D cliffs, strip mines, mineral seams, and 1950s reference units...");
    wrap.append(
        el("h3", { class: "font-heading", style: "margin:0;" }, "3D strip mines, mineral seams & cliffs (RA04)"),
        status
    );

    (async () => {
        try {
            const manifest = await (await fetch("/assets/atlases/manifest.json", { cache: "no-cache" })).json();
            const tankId = manifest.sprites["a-1950-line-tank"] ? "a-1950-line-tank" : "a-main-tank";
            const bldId = manifest.sprites["a-1950-field-workshop"] ? "a-1950-field-workshop"
                : manifest.sprites["a-1950-radar-station"] ? "a-1950-radar-station"
                    : "a-refinery";
            const wantedIds = [
                ...BIOMES.map((c) => `terrain-${c}`),
                ...BIOMES.map((c) => `n-cliffs-${c}`),
                ...BIOMES.map((c) => `n-quarry-${c}`),
                tankId,
                bldId
            ];
            const usedPages = new Set();
            for (const id of wantedIds) {
                const sprite = manifest.sprites[id];
                if (!sprite) throw new Error(`${id} not found in atlas manifest`);
                for (const anim of Object.values(sprite.animations)) {
                    for (const fList of anim.frames || []) {
                        for (const fi of fList || []) usedPages.add(manifest.frames[fi][0]);
                    }
                }
            }
            const pages = [];
            for (const pi of usedPages) {
                pages[pi] = await loadAtlasImage(`/assets/atlases/${manifest.pages[pi].image}`);
            }

            const drawEntity = (ctx, sprite, animName, facing, dx, dy, scale = 1) => {
                const anim = sprite.animations[animName] || sprite.animations.idle;
                if (!anim) return;
                const list = anim.frames[facing] || anim.frames[0];
                const [page, x, y, w, h, ox, oy] = manifest.frames[list[0]];
                const [sw, sh] = sprite.size;
                const [ax, ay] = sprite.anchor || [0.5, 0.5];
                ctx.drawImage(pages[page], x, y, w, h, dx + (ox - sw * ax) * scale, dy + (oy - sh * ay) * scale, w * scale, h * scale);
            };

            const drawAnchoredSprite = (ctx, sprite, animName, frame, cx, cy, scale = 1) => {
                const anim = sprite.animations[animName];
                if (!anim) return;
                const list = anim.frames[0] || [];
                const fi = list[Math.abs(frame) % list.length];
                const [page, x, y, w, h, ox, oy] = manifest.frames[fi];
                const [sw, sh] = sprite.size;
                const [ax, ay] = sprite.anchor || [0, 0];
                ctx.drawImage(pages[page], x, y, w, h, cx + (ox - sw * ax) * scale, cy + (oy - sh * ay) * scale, w * scale, h * scale);
            };

            const CLASSIC_BY_CODE = {
                59: "south", 206: "north", 157: "east", 103: "west",
                70: "corner-nw", 140: "corner-ne", 35: "corner-sw", 25: "corner-se"
            };
            const cliffAnimAt = (solidSet, x, y) => {
                const has = (nx, ny) => solidSet.has(`${nx},${ny}`);
                const n = has(x, y - 1);
                const e = has(x + 1, y);
                const s = has(x, y + 1);
                const w = has(x - 1, y);
                const cNW = (n === w) && has(x - 1, y - 1) ? 1 : 0;
                const cNE = (n === e) && has(x + 1, y - 1) ? 1 : 0;
                const cSE = (s === e) && has(x + 1, y + 1) ? 1 : 0;
                const cSW = (s === w) && has(x - 1, y + 1) ? 1 : 0;
                const code = (n ? 1 : 0) | (e ? 2 : 0) | (s ? 4 : 0) | (w ? 8 : 0)
                    | (cNW ? 16 : 0) | (cNE ? 32 : 0) | (cSE ? 64 : 0) | (cSW ? 128 : 0);
                return code === 255 ? null : (CLASSIC_BY_CODE[code] || `c${code}`);
            };

            const drawScene = (climate) => {
                const cols = 10;
                const rows = 7;
                const c = document.createElement("canvas");
                c.width = cols * TILE;
                c.height = rows * TILE;
                const ctx = c.getContext("2d");
                const base = manifest.sprites[`terrain-${climate}`];
                const cliffs = manifest.sprites[`n-cliffs-${climate}`];
                const quarry = manifest.sprites[`n-quarry-${climate}`];
                for (let y = 0; y < rows; y++) {
                    for (let x = 0; x < cols; x++) {
                        drawPackedTile(ctx, manifest, pages, base, "ground", (x * 3 + y * 5) & 15, x * TILE, y * TILE);
                    }
                }

                // Closed 5x2 rocky plateau with south ramp + 45° diagonal cliff chain (c64 -> c80 -> c16)
                const solid = new Set();
                for (let x = 0; x <= 4; x++) {
                    solid.add(`${x},0`);
                    solid.add(`${x},1`);
                }
                solid.add("6,0");
                solid.add("7,1");
                solid.add("8,2");
                for (const key of solid) {
                    const [x, y] = key.split(",").map(Number);
                    const anim = (x === 2 && y === 1) ? "ramp-south" : cliffAnimAt(solid, x, y);
                    if (anim) drawAnchoredSprite(ctx, cliffs, anim, (x + y) & 1, (x + 0.5) * TILE, (y + 0.5) * TILE, 1);
                }

                // Organic 16-corner-mask stepped strip mine (rows 2..6, cols 0..6)
                const depth = new Map();
                const setDepth = (x, y, d) => depth.set(`${x},${y}`, d);
                for (let y = 3; y <= 6; y++) {
                    for (let x = 0; x <= 6; x++) {
                        const edgeX = x === 0 || x === 6;
                        const edgeY = y === 3 || y === 6;
                        if (edgeX && edgeY) continue; // chamfered organic corners!
                        setDepth(x, y, (x >= 1 && x <= 5 && y >= 4 && y <= 5) ? 2 : 1);
                    }
                }
                setDepth(1, 3, 1);
                setDepth(5, 3, 1);
                const dAt = (x, y) => depth.get(`${x},${y}`) || 0;
                const cornerOf = (cx, cy, minD) => (
                    dAt(cx - 1, cy - 1) >= minD && dAt(cx, cy - 1) >= minD
                    && dAt(cx - 1, cy) >= minD && dAt(cx, cy) >= minD
                ) ? 1 : 0;
                const maskAt = (x, y, minD) => (
                    cornerOf(x, y, minD) | (cornerOf(x + 1, y, minD) << 1)
                    | (cornerOf(x + 1, y + 1, minD) << 2) | (cornerOf(x, y + 1, minD) << 3)
                );

                for (let y = 2; y <= 6; y++) {
                    for (let x = 0; x <= 6; x++) {
                        const bm = maskAt(x, y, 1);
                        const dm = maskAt(x, y, 2);
                        const v4 = (x * 7 + y * 13) & 3;
                        if (dm === 15) {
                            drawPackedTile(ctx, manifest, pages, quarry, "deep-floor", v4, x * TILE, y * TILE);
                        } else {
                            if (bm === 15) drawPackedTile(ctx, manifest, pages, quarry, "bench-flat", v4, x * TILE, y * TILE);
                            else if (bm > 0) drawPackedTile(ctx, manifest, pages, quarry, `bench-m${bm}`, v4 & 1, x * TILE, y * TILE);
                            if (dm > 0) drawPackedTile(ctx, manifest, pages, quarry, `deep-m${dm}`, v4 & 1, x * TILE, y * TILE);
                        }
                    }
                }
                // Tapered haul-track ruts leading from ramp toe into pit floor
                drawPackedTile(ctx, manifest, pages, quarry, "haul-track", 0, 3 * TILE, 5 * TILE);
                drawPackedTile(ctx, manifest, pages, quarry, "haul-track", 0, 4 * TILE, 5 * TILE);
                // 3-stage x 4-lane feathered ramp north (rows 2..4, cols 2..5)
                for (let lane = 0; lane < 4; lane++) {
                    drawPackedTile(ctx, manifest, pages, quarry, "ramp-north", 0 * 4 + lane, (2 + lane) * TILE, 2 * TILE);
                    drawPackedTile(ctx, manifest, pages, quarry, "ramp-north", 1 * 4 + lane, (2 + lane) * TILE, 3 * TILE);
                    drawPackedTile(ctx, manifest, pages, quarry, "ramp-north", 2 * 4 + lane, (2 + lane) * TILE, 4 * TILE);
                }
                // Wall-aligned steel seam + embedded copper & concrete floor seams
                drawPackedTile(ctx, manifest, pages, quarry, "seam-steel-wall", 0, 1 * TILE + 0.14 * TILE, 3 * TILE + 0.27 * TILE);
                drawPackedTile(ctx, manifest, pages, quarry, "seam-copper-floor", 0, 2 * TILE, 5 * TILE);
                drawPackedTile(ctx, manifest, pages, quarry, "seam-concrete-floor", 2, 5 * TILE, 5 * TILE);

                // Reference 1950s tank & building cleanly framed on open ground
                drawEntity(ctx, manifest.sprites[tankId], "idle", 4, 8.35 * TILE, 2.0 * TILE, 1);
                drawEntity(ctx, manifest.sprites[bldId], "idle", 0, 8.35 * TILE, 5.25 * TILE, 1);
                return c;
            };

            const grid = el("div", { style: "display:flex;flex-direction:column;gap:14px;" });
            for (const climate of BIOMES) {
                const scene1x = drawScene(climate);
                const scene4x = document.createElement("canvas");
                const cropX = 0.5 * TILE;
                const cropY = 2.0 * TILE;
                const cropW = 3.0 * TILE;
                const cropH = 2.6 * TILE;
                scene4x.width = Math.round(cropW * 4);
                scene4x.height = Math.round(cropH * 4);
                const zCtx = scene4x.getContext("2d");
                zCtx.imageSmoothingEnabled = false;
                zCtx.drawImage(scene1x, cropX, cropY, cropW, cropH, 0, 0, scene4x.width, scene4x.height);

                const rowWrap = el("div", { style: "display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;" });
                rowWrap.append(
                    figure(scene1x, `${climate} — 1× game size (5×2 plateau, diagonal cliff ridge, 16-mask quarry, ${tankId}, ${bldId})`),
                    figure(scene4x, `${climate} — 4× close-up of corner-masked bench wall, 3-stage ramp & embedded steel seam`)
                );
                grid.append(rowWrap);
            }

            // Clean non-overlapping seam state strip (92 px per swatch)
            const cellW = 92;
            const seamRow = document.createElement("canvas");
            seamRow.width = 9 * cellW + 24;
            seamRow.height = TILE + 20;
            const sCtx = seamRow.getContext("2d");
            const quarryTemp = manifest.sprites["n-quarry-temperate"];
            let sx = 0;
            for (const res of ["steel", "copper", "concrete"]) {
                for (const [state, lbl] of [[0, "full"], [1, "half"], [2, "empty"]]) {
                    const tx = sx + Math.floor((cellW - TILE) / 2);
                    drawPackedTile(sCtx, manifest, pages, quarryTemp, "deep-floor", 0, tx, 0);
                    drawPackedTile(sCtx, manifest, pages, quarryTemp, `seam-${res}-floor`, state * 2, tx, 0);
                    sCtx.fillStyle = "#d9e1eb";
                    sCtx.font = "600 9px 'IBM Plex Mono',monospace";
                    sCtx.textAlign = "center";
                    sCtx.fillText(`${res} ${lbl}`, sx + cellW / 2, TILE + 13);
                    sx += cellW;
                }
                sx += 8;
            }

            status.textContent = `Live packed RA04 3D cliffs (3 × 102 @ 64×64 skirted) and strip-mine quarries/seams (3 × 152 @ 48×48) beside ${tankId} and ${bldId}.`;
            wrap.append(
                figure(seamRow, "Mineral seam states embedded in pit floor: full / half-dug / empty (steel, copper, concrete)"),
                grid
            );
            wrap.dataset.ra04Ready = "true";
        } catch (err) {
            status.textContent = `RA04 atlas failed to load: ${err.message}`;
            wrap.dataset.ra04Error = String(err);
        }
    })();

    return wrap;
}

function buildGv26Showcase() {
    const wrap = el("div", {
        id: "gv26-wetland-jungle",
        style: "scroll-margin-top:64px;display:flex;flex-direction:column;gap:14px;padding:14px;background:#15191f;border:1px solid #353e4a;border-radius:4px;"
    });
    const status = el("p", { style: "margin:0;color:#b7c2d0;font-size:12px;" }, "Loading packed GV26 wetland & jungle atlas...");
    wrap.append(
        el("h3", { class: "font-heading", style: "margin:0;" }, "Wetland & jungle ground, water and plants (GV26)"),
        status
    );

    (async () => {
        try {
            const manifest = await (await fetch("/assets/atlases/manifest.json", { cache: "no-cache" })).json();
            const wantedIds = ["terrain-wetland", "n-trees-wetland", "n-ground-wetland"];
            const usedPages = new Set();
            for (const id of wantedIds) {
                const sp = manifest.sprites[id];
                if (!sp) throw new Error(`${id} not found in atlas manifest`);
                for (const anim of Object.values(sp.animations)) {
                    for (const fi of anim.frames[0]) usedPages.add(manifest.frames[fi][0]);
                }
            }
            const pages = [];
            for (const p of usedPages) {
                pages[p] = await loadAtlasImage(`/assets/atlases/${manifest.pages[p].image}`);
            }

            const terr = manifest.sprites["terrain-wetland"];
            const trees = manifest.sprites["n-trees-wetland"];
            const ground = manifest.sprites["n-ground-wetland"];
            const drawAt = (ctx, sprite, animName, frame, cx, cy, scale = 1) => {
                const anim = sprite.animations[animName];
                if (!anim) return;
                const list = anim.frames[0] || [];
                const fi = list[Math.abs(frame) % list.length];
                const [page, x, y, w, h, ox, oy] = manifest.frames[fi];
                const [sw, sh] = sprite.size;
                const [ax, ay] = sprite.anchor || [0, 0];
                ctx.drawImage(pages[page], x, y, w, h, cx + (ox - sw * ax) * scale, cy + (oy - sh * ay) * scale, w * scale, h * scale);
            };

            // Composite wetland diorama (12x7 tiles) using dual-grid Wang transition masks
            const cols = 12;
            const rows = 7;
            const scene = document.createElement("canvas");
            scene.width = cols * TILE;
            scene.height = rows * TILE;
            const sCtx = scene.getContext("2d");
            const corners = [
                [0, 0, 0, 0, 0, 0, 1, 2, 2, 2, 2, 2, 2],
                [0, 0, 0, 0, 0, 1, 2, 2, 2, 3, 2, 2, 2],
                [0, 0, 0, 0, 1, 2, 2, 3, 3, 3, 2, 2, 2],
                [0, 0, 0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2],
                [0, 0, 0, 0, 1, 2, 3, 3, 2, 2, 2, 2, 2],
                [0, 0, 0, 0, 0, 1, 2, 2, 2, 3, 2, 2, 2],
                [0, 0, 0, 0, 0, 0, 1, 2, 2, 2, 2, 2, 2],
                [0, 0, 0, 0, 0, 0, 1, 2, 2, 2, 2, 2, 2]
            ];
            const PAIR_BY_LOW = ["water-shore", "shore-ground", "ground-earth"];
            const PLAIN_BY_LVL = ["water-still", "shore", "ground", "earth"];
            for (let y = 0; y < rows; y++) {
                for (let x = 0; x < cols; x++) {
                    const tl = corners[y][x];
                    const tr = corners[y][x + 1];
                    const br = corners[y + 1][x + 1];
                    const bl = corners[y + 1][x];
                    const low = Math.min(tl, tr, br, bl);
                    const high = Math.max(tl, tr, br, bl);
                    const v = (x * 5 + y * 3) & 7;
                    if (low === high) {
                        drawPackedTile(sCtx, manifest, pages, terr, PLAIN_BY_LVL[low], v, x * TILE, y * TILE);
                    } else {
                        const mask = (tl > low ? 1 : 0) | (tr > low ? 2 : 0) | (br > low ? 4 : 0) | (bl > low ? 8 : 0);
                        drawPackedTile(sCtx, manifest, pages, terr, PAIR_BY_LOW[low], mask + ((x + y) & 1) * 16, x * TILE, y * TILE);
                    }
                }
            }
            // Water, ford, wooden walkway planks & ground flora
            [[1, 1, "lilypads", 0], [2.4, 2.3, "lilypads", 2], [1.6, 4.4, "lilypads", 5], [3.6, 5.4, "lilypads", 6],
                [4.6, 1.9, "reeds", 1], [5.4, 0.9, "reeds", 3], [4.7, 5.1, "reeds", 4],
                [3.4, 3.0, "ford", 0], [4.2, 3.0, "ford", 2],
                [5.1, 3.0, "walkway", 0], [6.0, 3.0, "walkway", 1], [6.9, 3.0, "walkway", 2],
                [8.0, 1.8, "moss", 1], [9.2, 4.2, "moss", 3], [7.2, 1.2, "roots", 0], [8.3, 5.2, "roots", 2],
                [10.1, 2.2, "ferns", 1], [11.0, 4.3, "ferns", 4], [9.0, 1.1, "vines", 0], [10.0, 5.0, "deadlog", 0]].forEach(([gx, gy, anim, f]) => {
                drawAt(sCtx, ground, anim, f, (gx + 0.5) * TILE, (gy + 0.5) * TILE, 1);
            });
            // Trees (depth-sorted back to front)
            [[6, 0.8, "mangrove", 0], [10, 1.1, "giant", 1], [8.5, 1.6, "palm", 2], [11.2, 2.2, "dead", 0],
                [5.5, 4.9, "mangrove", 3], [8.4, 5.2, "palm", 5], [10.6, 5.5, "giant", 4], [7.2, 5.8, "dead", 3]].forEach(([tx, ty, anim, f]) => {
                drawAt(sCtx, trees, anim, f, tx * TILE, ty * TILE, 0.65);
            });

            // All 8 versions of each tree family
            const treeKinds = ["mangrove", "palm", "giant", "dead"];
            const treeCell = 88;
            const treeStrip = document.createElement("canvas");
            treeStrip.width = 8 * treeCell + 84;
            treeStrip.height = treeKinds.length * 92;
            const tCtx = treeStrip.getContext("2d");
            tCtx.fillStyle = "#2b3025";
            tCtx.fillRect(0, 0, treeStrip.width, treeStrip.height);
            treeKinds.forEach((kind, ri) => {
                tCtx.fillStyle = "#d9e1eb";
                tCtx.font = "600 11px 'IBM Plex Mono',monospace";
                tCtx.fillText(kind, 8, ri * 92 + 52);
                for (let f = 0; f < 8; f++) {
                    drawAt(tCtx, trees, kind, f, 84 + f * treeCell + treeCell * 0.42, ri * 92 + 58, 0.52);
                }
            });

            // Ground & water detail families (first 6 frames each)
            const gKinds = ["reeds", "moss", "roots", "ferns", "vines", "lilypads", "deadlog", "walkway", "ford"];
            const gCell = 66;
            const gStrip = document.createElement("canvas");
            gStrip.width = 8 * gCell + 84;
            gStrip.height = gKinds.length * 64;
            const gCtx = gStrip.getContext("2d");
            gCtx.fillStyle = "#3a3f2f";
            gCtx.fillRect(0, 0, gStrip.width, gStrip.height);
            gKinds.forEach((kind, ri) => {
                const count = ground.animations[kind]?.frames[0]?.length || 0;
                gCtx.fillStyle = "#d9e1eb";
                gCtx.font = "600 10px 'IBM Plex Mono',monospace";
                gCtx.fillText(kind, 8, ri * 64 + 36);
                for (let f = 0; f < count; f++) {
                    drawAt(gCtx, ground, kind, f, 84 + f * gCell + gCell * 0.46, ri * 64 + 36, 0.9);
                }
            });

            status.textContent = "Live packed GV26 wetland tiles (terrain-wetland), 4 tree families × 8 versions (n-trees-wetland), and 9 ground/water details (n-ground-wetland).";
            wrap.append(
                figure(scene, "Wetland & jungle diorama: still brown water, lily pads, ford, wooden walkway, mud, mossy islands & trees"),
                figure(treeStrip, "All 8 versions of every wetland/jungle tree (mangrove, palm, giant, dead)"),
                figure(gStrip, "Ground & water detail families (reeds, moss, roots, ferns, vines, lily pads, dead log, walkway, ford)")
            );
            wrap.dataset.gv26Ready = "true";
        } catch (err) {
            status.textContent = `GV26 atlas failed to load: ${err.message}`;
            wrap.dataset.gv26Error = String(err);
        }
    })();

    return wrap;
}

function buildGv69Showcase() {
    const wrap = el("div", {
        id: "gv69-ore-signs",
        style: "scroll-margin-top:64px;display:flex;flex-direction:column;gap:14px;padding:14px;background:#15191f;border:1px solid #353e4a;border-radius:4px;"
    });
    const status = el("p", { style: "margin:0;color:#b7c2d0;font-size:12px;" }, "Loading packed GV69 signs of ore, survey gear, plain rock patches, wall bands & country rocks/soil...");
    wrap.append(
        el("h3", { class: "font-heading", style: "margin:0;" }, "Signs of ore below the ground (GV69 — M53/M54)"),
        status
    );

    (async () => {
        try {
            const manifest = await (await fetch("/assets/atlases/manifest.json", { cache: "no-cache" })).json();
            const tankId = manifest.sprites["a-1950-line-tank"] ? "a-1950-line-tank" : "a-main-tank";
            const wantedIds = [
                ...BIOMES.map((c) => `terrain-${c}`),
                ...BIOMES.map((c) => `n-quarry-${c}`),
                ...BIOMES.map((c) => `n-ore-signs-${c}`),
                tankId
            ];
            const usedPages = new Set();
            for (const id of wantedIds) {
                const sp = manifest.sprites[id];
                if (!sp) throw new Error(`${id} not found in atlas manifest`);
                for (const anim of Object.values(sp.animations)) {
                    for (const fList of anim.frames || []) {
                        for (const fi of fList || []) usedPages.add(manifest.frames[fi][0]);
                    }
                }
            }
            const pages = [];
            for (const p of usedPages) {
                pages[p] = await loadAtlasImage(`/assets/atlases/${manifest.pages[p].image}`);
            }

            const drawCentered = (ctx, sprite, animName, frame, cx, cy, scale = 1) => {
                const anim = sprite.animations[animName];
                if (!anim) return;
                const list = anim.frames[0] || [];
                const fi = list[Math.abs(frame) % list.length];
                const [page, x, y, w, h, ox, oy] = manifest.frames[fi];
                const [sw, sh] = sprite.size;
                const [ax, ay] = sprite.anchor || [0.5, 0.5];
                ctx.drawImage(pages[page], x, y, w, h, cx + (ox - sw * ax) * scale, cy + (oy - sh * ay) * scale, w * scale, h * scale);
            };

            const drawEntity = (ctx, sprite, animName, facing, dx, dy, scale = 1) => {
                const anim = sprite.animations[animName] || sprite.animations.idle;
                if (!anim) return;
                const list = anim.frames[facing] || anim.frames[0];
                const [page, x, y, w, h, ox, oy] = manifest.frames[list[0]];
                const [sw, sh] = sprite.size;
                const [ax, ay] = sprite.anchor || [0.5, 0.5];
                ctx.drawImage(pages[page], x, y, w, h, dx + (ox - sw * ax) * scale, dy + (oy - sh * ay) * scale, w * scale, h * scale);
            };

            // 1. Country dioramas per climate (Ironstone country | Copper mountain | Oil basin)
            const drawClimateDiorama = (climate) => {
                const cols = 15;
                const rows = 5;
                const c = document.createElement("canvas");
                c.width = cols * TILE;
                c.height = rows * TILE;
                const ctx = c.getContext("2d");
                const base = manifest.sprites[`terrain-${climate}`];
                const quarry = manifest.sprites[`n-quarry-${climate}`];
                const signs = manifest.sprites[`n-ore-signs-${climate}`];

                for (let y = 0; y < rows; y++) {
                    for (let x = 0; x < cols; x++) {
                        drawPackedTile(ctx, manifest, pages, base, "ground", (x * 3 + y * 7) & 15, x * TILE, y * TILE);
                    }
                }
                // Subtle dividing rules between the 3 country columns
                ctx.fillStyle = "rgba(18,22,26,0.45)";
                ctx.fillRect(5 * TILE - 1, 0, 2, rows * TILE);
                ctx.fillRect(10 * TILE - 1, 0, 2, rows * TILE);

                // --- Ironstone country (cols 0..4) ---
                drawCentered(ctx, signs, "soil-ironstone", 0, 1.4 * TILE, 1.5 * TILE);
                drawCentered(ctx, signs, "soil-ironstone", 2, 3.6 * TILE, 3.8 * TILE);
                drawCentered(ctx, signs, "rocks-ironstone", 0, 0.8 * TILE, 1.1 * TILE);
                drawCentered(ctx, signs, "rocks-ironstone", 2, 4.1 * TILE, 1.2 * TILE);
                for (let py = 2; py <= 3; py++) {
                    for (let px = 1; px <= 3; px++) {
                        drawPackedTile(ctx, manifest, pages, quarry, "deep-floor", (px + py) & 3, px * TILE, py * TILE);
                        drawCentered(ctx, signs, "patch-rock-floor", (px * 3 + py) & 3, (px + 0.5) * TILE, (py + 0.5) * TILE);
                    }
                }
                drawCentered(ctx, signs, "stain-iron", 0, 1.5 * TILE, 2.5 * TILE);
                drawCentered(ctx, signs, "stain-iron", 2, 2.5 * TILE, 3.5 * TILE);
                drawCentered(ctx, signs, "band-iron-wall", 0, 1.5 * TILE, 2.0 * TILE);
                drawCentered(ctx, signs, "band-coal-wall", 1, 2.5 * TILE, 2.0 * TILE);
                drawCentered(ctx, signs, "survey-stakes", 0, 1.3 * TILE, 2.5 * TILE);
                drawCentered(ctx, signs, "core-box-iron", 0, 2.5 * TILE, 2.6 * TILE);
                drawCentered(ctx, signs, "test-shaft", 0, 3.6 * TILE, 2.6 * TILE);
                drawCentered(ctx, signs, "overburden-clearing", 2, 2.5 * TILE, 3.5 * TILE);

                // --- Copper mountain (cols 5..9) ---
                drawCentered(ctx, signs, "soil-copper-mountain", 0, 6.2 * TILE, 1.4 * TILE);
                drawCentered(ctx, signs, "soil-copper-mountain", 3, 8.8 * TILE, 3.9 * TILE);
                drawCentered(ctx, signs, "rocks-copper-mountain", 1, 5.8 * TILE, 1.2 * TILE);
                drawCentered(ctx, signs, "rocks-copper-mountain", 3, 9.1 * TILE, 1.3 * TILE);
                for (let py = 2; py <= 3; py++) {
                    for (let px = 6; px <= 8; px++) {
                        drawPackedTile(ctx, manifest, pages, quarry, "deep-floor", (px + py) & 3, px * TILE, py * TILE);
                        drawCentered(ctx, signs, "patch-rock-floor", (px + py * 2) & 3, (px + 0.5) * TILE, (py + 0.5) * TILE);
                    }
                }
                drawCentered(ctx, signs, "stain-copper", 1, 6.5 * TILE, 2.5 * TILE);
                drawCentered(ctx, signs, "stain-copper", 3, 7.5 * TILE, 3.5 * TILE);
                drawCentered(ctx, signs, "band-copper-wall", 0, 6.5 * TILE, 2.0 * TILE);
                drawCentered(ctx, signs, "band-limestone-wall", 2, 8.5 * TILE, 2.0 * TILE);
                drawCentered(ctx, signs, "survey-stakes", 1, 6.3 * TILE, 2.6 * TILE);
                drawCentered(ctx, signs, "core-box-copper", 0, 7.5 * TILE, 2.6 * TILE);
                drawCentered(ctx, signs, "drill-rig", 0, 8.5 * TILE, 2.6 * TILE);
                drawEntity(ctx, manifest.sprites[tankId], "idle", 4, 7.5 * TILE, 4.15 * TILE, 0.92);

                // --- Oil basin (cols 10..14) ---
                drawCentered(ctx, signs, "soil-oil-basin", 0, 11.4 * TILE, 1.6 * TILE);
                drawCentered(ctx, signs, "soil-oil-basin", 1, 12.6 * TILE, 2.9 * TILE);
                drawCentered(ctx, signs, "soil-oil-basin", 3, 13.7 * TILE, 2.0 * TILE);
                drawCentered(ctx, signs, "rocks-oil-basin", 0, 10.9 * TILE, 1.3 * TILE);
                drawCentered(ctx, signs, "rocks-oil-basin", 2, 14.0 * TILE, 3.5 * TILE);
                drawCentered(ctx, signs, "stain-limestone", 0, 11.4 * TILE, 3.4 * TILE);
                drawCentered(ctx, signs, "survey-stakes", 2, 11.4 * TILE, 3.3 * TILE);
                drawCentered(ctx, signs, "core-box-limestone", 0, 12.5 * TILE, 3.5 * TILE);
                drawCentered(ctx, signs, "core-box-rock", 1, 13.6 * TILE, 3.5 * TILE);

                // Column labels
                ctx.font = "700 10px 'IBM Plex Mono',monospace";
                ctx.fillStyle = "rgba(18,22,26,0.72)";
                ctx.fillRect(6, 5, 138, 16);
                ctx.fillRect(5 * TILE + 6, 5, 138, 16);
                ctx.fillRect(10 * TILE + 6, 5, 118, 16);
                ctx.fillStyle = "#f2efe6";
                ctx.fillText("IRONSTONE COUNTRY", 12, 16);
                ctx.fillText("COPPER MOUNTAIN", 5 * TILE + 12, 16);
                ctx.fillText("OIL BASIN", 10 * TILE + 12, 16);
                return c;
            };

            const climateWrap = el("div", { style: "display:flex;flex-direction:column;gap:12px;" });
            for (const climate of BIOMES) {
                climateWrap.append(figure(
                    drawClimateDiorama(climate),
                    `${climate} — Ironstone (rust stain, coal/iron bands, stakes, core box, shaft), Copper mountain (ochre gossan, drill rig, copper cores, ${tankId}), Oil basin (salt patches, seep, shale slabs, limestone cores)`
                ));
            }

            // 2. Contact sheet of all 22 GV69 animations (temperate) on neutral ground backing
            const tempSigns = manifest.sprites["n-ore-signs-temperate"];
            const animNames = Object.keys(tempSigns.animations);
            const cell = 68;
            const labelW = 168;
            const cols = 4;
            const sheet = document.createElement("canvas");
            sheet.width = labelW + cols * cell + 8;
            sheet.height = animNames.length * cell;
            const sCtx = sheet.getContext("2d");
            sCtx.fillStyle = "#2b302a";
            sCtx.fillRect(0, 0, sheet.width, sheet.height);
            animNames.forEach((name, ri) => {
                const count = tempSigns.animations[name].frames[0]?.length || 0;
                sCtx.fillStyle = "#e8e4da";
                sCtx.font = "600 10px 'IBM Plex Mono',monospace";
                sCtx.fillText(name, 8, ri * cell + 38);
                for (let f = 0; f < count; f++) {
                    const cx = labelW + f * cell + cell / 2;
                    const cy = ri * cell + cell / 2;
                    sCtx.fillStyle = "#3a4035";
                    sCtx.fillRect(cx - 28, cy - 28, 56, 56);
                    drawCentered(sCtx, tempSigns, name, f, cx, cy, 1);
                }
            });

            // 3. 4x close-up comparing copper ground stain (no green) vs copper core box (trace green inside cores only)
            const zoom = document.createElement("canvas");
            zoom.width = 4 * 128;
            zoom.height = 148;
            const zCtx = zoom.getContext("2d");
            zCtx.fillStyle = "#2f332c";
            zCtx.fillRect(0, 0, zoom.width, zoom.height);
            const closeItems = [
                ["stain-copper", 0, "Copper stain (NO green)"],
                ["core-box-copper", 0, "Copper cores (trace green)"],
                ["drill-rig", 0, "1950s drill rig"],
                ["test-shaft", 0, "Old test shaft"]
            ];
            closeItems.forEach(([animName, f, lbl], i) => {
                const cx = i * 128 + 64;
                drawCentered(zCtx, tempSigns, animName, f, cx, 66, 2);
                zCtx.fillStyle = "#e8e4da";
                zCtx.font = "600 9px 'IBM Plex Mono',monospace";
                zCtx.textAlign = "center";
                zCtx.fillText(lbl, cx, 138);
            });

            status.textContent = "Live packed GV69 n-ore-signs-<climate> (3 climates × 22 animations @ 64×64, anchor [0.5, 0.5]). Old n-quarry-* files remain intact.";
            wrap.append(
                figure(zoom, "2× detail check: rust/ochre copper ground stain (no green), trace malachite inside core box only, 1950s drill rig & test shaft"),
                climateWrap,
                figure(sheet, "All 22 GV69 animations (temperate, 1× 64×64 cells)")
            );
            wrap.dataset.gv69Ready = "true";
        } catch (err) {
            status.textContent = `GV69 atlas failed to load: ${err.message}`;
            wrap.dataset.gv69Error = String(err);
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
        el("p", {}, "Block-outs that show the rules. Live packed temperate tiles (GT01), changed ground (GT13), 3D cliffs/quarries (RA04), and the M03 autotiling test map are shown below."),
        buildGv69Showcase(),
        buildRa04Showcase(),
        buildGv26Showcase(),
        buildGt13Showcase(),
        buildM03Showcase(),
        buildGt01Showcase(),
        heading("Three biomes (DS15 block-outs)"), row(...BIOMES.map((name) => figure(biome(name), name))),
        heading("The 16 corner tiles"), figure(cornerSet(), "Add up the corners that are earth: top left 1, top right 2, bottom right 4, bottom left 8."),
        heading("Crystal fields"), row(field(false, "Regrowing: full, 60%, 30%, nearly empty"), field(true, "Rich: full, 60%, 30%, nearly empty. Does not come back.")),
        heading("Shroud and fog"), figure(fog(), "Black where nobody has been, grey where nobody is looking now, clear in sight."));
}

export const sections = {
    terrain: { title: "Terrain", row: "DS15", render: terrain },
    "changed-ground": { title: "Changed ground & tracks", row: "GT13", render: (body) => body.append(buildGt13Showcase()) },
    "quarry-cliffs": { title: "3D strip mines, seams & cliffs", row: "RA04", render: (body) => body.append(buildRa04Showcase()) },
    "ore-signs": { title: "Signs of ore below the ground", row: "GV69", render: (body) => body.append(buildGv69Showcase()) },
    "wetland-jungle": { title: "Wetland & jungle", row: "GV26", render: (body) => body.append(buildGv26Showcase()) }
};
