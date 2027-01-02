/**
 * Isolated `?debug=roster&view=crystals` QA viewer module for GV132.
 *
 * Displays:
 *   1. All 10 common + 10 rich Cherenkovite crystal outlines across 4 steps
 *      (`sprout`, `half`, `full`, `nearly-harvested`) and 3 sizes
 *      (`small`, `medium`, `large`) at 100% game size beside a 1950s tank.
 *   2. Seam pieces (`straight-ew/ns`, `bent-*`, `forked-*`, `cross`, `end-*`)
 *      joined end-to-end at exact 48 px tile pitch, plus loose splinters & pebbles.
 *   3. A field of 30 clumps where no two alike sit next to each other on
 *      temperate grass, desert sand, and winter snow (or selectable biome).
 *   4. Automated outer-border clipped cell audit across all GV132 sheets.
 */

import {
    CRYSTAL_COMMON_VARIANTS,
    CRYSTAL_GROWTH_STEPS,
    CRYSTAL_RICH_VARIANTS,
    CRYSTAL_SEAM_ANIMS,
    CRYSTAL_SHEET_IDS,
    CRYSTAL_SIZE_IDS,
    CRYSTAL_SIZES,
    SEAM_SHEET_ID,
    SEAM_TILE_PX,
    buildNonRepeatingCrystalField
} from "../data/crystalVarietyCatalog.js";

const BIOME_GROUNDS = {
    temperate: { label: "Grass (Temperate)", base: "#5e6a47", blotchA: "#525e3e", blotchB: "#6b7752", speck: "#475235" },
    desert: { label: "Sand (Desert)", base: "#b79e72", blotchA: "#aa9064", blotchB: "#c4ab80", speck: "#937a52" },
    winter: { label: "Snow (Winter)", base: "#94a2b0", blotchA: "#8896a5", blotchB: "#a1aebc", speck: "#758393" }
};

export function hasCrystalVarietySprites(manifest) {
    return CRYSTAL_SHEET_IDS.every((id) => Boolean(manifest?.sprites?.[id]));
}

function drawFrame(ctx, manifest, pages, spriteId, animName, frameIdx, dx, dy, { scale = 1, useAnchor = false } = {}) {
    const sprite = manifest.sprites[spriteId];
    const anim = sprite?.animations?.[animName];
    if (!anim) return false;
    const list = anim.frames?.[0] || [];
    if (!list.length) return false;
    const fIdx = Math.max(0, Math.min(list.length - 1, frameIdx));
    const [bp, bx, by, bw, bh, box, boy] = manifest.frames[list[fIdx]];
    const [sw, sh] = sprite.size;
    const [ax, ay] = sprite.anchor || [0.5, 0.5];
    const ox = useAnchor ? -sw * ax * scale : 0;
    const oy = useAnchor ? -sh * ay * scale : 0;
    ctx.drawImage(
        pages[bp],
        bx, by, bw, bh,
        Math.round(dx + ox + box * scale),
        Math.round(dy + oy + boy * scale),
        Math.round(bw * scale),
        Math.round(bh * scale)
    );
    return true;
}

function drawTankRef(ctx, manifest, pages, cx, cy, teamHex = "#3b82f6") {
    const tankId = manifest.sprites["a-1950-main-tank"] ? "a-1950-main-tank"
        : (manifest.sprites["a-main-tank"] ? "a-main-tank" : null);
    if (!tankId) return;
    const sprite = manifest.sprites[tankId];
    const anim = sprite.animations.idle || Object.values(sprite.animations)[0];
    const facing = Math.min(3, (anim.frames?.length || 1) - 1);
    const list = anim.frames?.[facing] || anim.frames?.[0] || [];
    if (!list.length) return;
    const [bp, bx, by, bw, bh, box, boy] = manifest.frames[list[0]];
    const [sw, sh] = sprite.size;
    const ds = sprite.displayScale || 1;
    const tmp = document.createElement("canvas");
    tmp.width = sw;
    tmp.height = sh;
    const tctx = tmp.getContext("2d");
    tctx.drawImage(pages[bp], bx, by, bw, bh, box, boy, bw, bh);
    if (anim.team?.[facing]?.[0] !== undefined) {
        const [tp, tx, ty, tw, th, tox, toy] = manifest.frames[anim.team[facing][0]];
        const mask = document.createElement("canvas");
        mask.width = sw;
        mask.height = sh;
        const mctx = mask.getContext("2d");
        mctx.drawImage(pages[tp], tx, ty, tw, th, tox, toy, tw, th);
        const tinted = document.createElement("canvas");
        tinted.width = sw;
        tinted.height = sh;
        const xctx = tinted.getContext("2d");
        xctx.drawImage(mask, 0, 0);
        xctx.globalCompositeOperation = "multiply";
        xctx.fillStyle = teamHex;
        xctx.fillRect(0, 0, sw, sh);
        xctx.globalCompositeOperation = "destination-in";
        xctx.drawImage(mask, 0, 0);
        tctx.drawImage(tinted, 0, 0);
    }
    const dw = Math.round(sw * ds);
    const dh = Math.round(sh * ds);
    ctx.drawImage(tmp, Math.round(cx - dw * 0.5), Math.round(cy - dh * 0.60), dw, dh);
}

function paintQuietBiomeGround(ctx, w, h, biomeKey, seed = 41) {
    const pal = BIOME_GROUNDS[biomeKey] || BIOME_GROUNDS.temperate;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.fillStyle = pal.base;
    ctx.fillRect(0, 0, w, h);
    let s = seed >>> 0 || 1;
    const rand = () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
    // Soft quiet patches <= 8% lightness shift (DS15 §1)
    for (let i = 0; i < 42; i++) {
        ctx.fillStyle = i % 2 === 0 ? pal.blotchA : pal.blotchB;
        ctx.globalAlpha = 0.22 + rand() * 0.22;
        ctx.beginPath();
        ctx.ellipse(rand() * w, rand() * h, 24 + rand() * 54, 18 + rand() * 38, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.fillStyle = pal.speck;
    for (let i = 0; i < 160; i++) {
        ctx.globalAlpha = 0.14 + rand() * 0.16;
        ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 2 + (rand() > 0.7 ? 1 : 0), 2);
    }
    ctx.restore();
}

function auditClippedCells(manifest, ids) {
    let totalFrames = 0;
    let clipped = 0;
    const details = [];
    for (const id of ids) {
        const sprite = manifest.sprites[id];
        if (!sprite) continue;
        const [sw, sh] = sprite.size;
        for (const [animName, anim] of Object.entries(sprite.animations)) {
            const list = anim.frames?.[0] || [];
            for (let i = 0; i < list.length; i++) {
                totalFrames++;
                const [, , , bw, bh, box, boy] = manifest.frames[list[i]];
                if (box === 0 || boy === 0 || box + bw === sw || boy + bh === sh) {
                    clipped++;
                    details.push(`${id}:${animName}#${i}`);
                }
            }
        }
    }
    return { totalFrames, clipped, details };
}

function makeSection(title, subtitle) {
    const sec = document.createElement("div");
    sec.style.cssText = "display:flex;flex-direction:column;gap:6px;margin-bottom:14px;";
    const head = document.createElement("div");
    head.style.cssText = "display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #394238;padding-bottom:3px;";
    head.innerHTML = `<span style="font-family:'Barlow Condensed',sans-serif;font-size:17px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:#f5b447;">${title}</span><span style="font-family:'IBM Plex Mono',monospace;font-size:11px;color:#b7b8aa;">${subtitle}</span>`;
    sec.appendChild(head);
    return sec;
}

export function renderCrystalVarietyView({ root, manifest, pages, urlParams }) {
    const subMode = urlParams?.get("sheet") || "all";
    const biomeFilter = urlParams?.get("ground") || "temperate";

    const audit = auditClippedCells(manifest, [...CRYSTAL_SHEET_IDS, "tiberium-field"]);
    const wrap = document.createElement("div");
    wrap.style.cssText = "display:flex;flex-direction:column;gap:10px;max-width:1280px;";

    const badge = document.createElement("div");
    badge.style.cssText = `font-family:'IBM Plex Mono',monospace;font-size:12px;padding:6px 10px;border-radius:2px;border:1px solid ${audit.clipped === 0 ? "#2e7d54" : "#b91c1c"};background:${audit.clipped === 0 ? "#13291f" : "#341414"};color:${audit.clipped === 0 ? "#86efac" : "#fca5a5"};`;
    badge.textContent = `GV132 Cherenkovite QA — 7 new sheets + legacy tiberium-field · ${audit.totalFrames} frames checked · ${audit.clipped} clipped cells${audit.clipped ? ` (${audit.details.slice(0, 6).join(", ")})` : ""}`;
    wrap.appendChild(badge);

    // 1. All 10 common + 10 rich clumps, 4 growth steps, 3 sizes, seams, splinters & pebbles beside a 1950s tank
    if (subMode === "all" || subMode === "lineup") {
        const sec = makeSection(
            "All Clumps & Seam Pieces at Game Size Beside 1950s Tank",
            "10 common cyan-blue + 10 rich violet-blue · 4 steps (sprout, half, full, nearly harvested) · small/medium/large"
        );
        const c = document.createElement("canvas");
        c.width = 1220;
        c.height = 760;
        c.style.cssText = "border:1px solid #3b443c;border-radius:2px;display:block;max-width:100%;height:auto;";
        const ctx = c.getContext("2d");
        paintQuietBiomeGround(ctx, c.width, c.height, biomeFilter === "dark" ? "temperate" : biomeFilter, 77);

        // Dark subtle readability header strip
        ctx.fillStyle = "rgba(14, 18, 22, 0.72)";
        ctx.fillRect(0, 0, c.width, 24);
        ctx.fillStyle = "#e8e6dc";
        ctx.font = "bold 11px monospace";
        ctx.fillText("10 COMMON CHERENKOVITE (MEDIUM, 4 STEPS: SPROUT / HALF / FULL / HARVESTED)", 12, 16);
        ctx.fillText("1950s TANK REF", 1106, 16);

        // Common 10x4 grid (2 columns of 5 variants? Better: 10 variants across horizontally, 4 steps vertically!)
        const colW = 108;
        const stepH = 54;
        for (let vi = 0; vi < CRYSTAL_COMMON_VARIANTS.length; vi++) {
            const v = CRYSTAL_COMMON_VARIANTS[vi];
            const cx = 58 + vi * colW;
            ctx.fillStyle = "rgba(10,14,18,0.68)";
            ctx.fillRect(cx - 50, 28, 100, 14);
            ctx.fillStyle = "#67e8f9";
            ctx.font = "9px monospace";
            ctx.textAlign = "center";
            ctx.fillText(v, cx, 38);
            for (let step = 0; step < 4; step++) {
                const cy = 78 + step * stepH;
                drawFrame(ctx, manifest, pages, "tiberium-field-common-medium", v, step, cx, cy, { useAnchor: true });
            }
        }
        ctx.textAlign = "left";
        // Tank reference beside common row
        drawTankRef(ctx, manifest, pages, 1152, 154, "#3b82f6");
        ctx.fillStyle = "#f2efe6";
        ctx.font = "10px monospace";
        ctx.textAlign = "center";
        ctx.fillText("48 px tile", 1152, 198);
        ctx.textAlign = "left";

        // Rich 10x4 grid
        ctx.fillStyle = "rgba(14, 18, 22, 0.72)";
        ctx.fillRect(0, 272, c.width, 22);
        ctx.fillStyle = "#ddd6fe";
        ctx.font = "bold 11px monospace";
        ctx.fillText("10 RICH CHERENKOVITE (MEDIUM, 4 STEPS: SPROUT / HALF / FULL / HARVESTED)", 12, 287);

        for (let vi = 0; vi < CRYSTAL_RICH_VARIANTS.length; vi++) {
            const v = CRYSTAL_RICH_VARIANTS[vi];
            const cx = 58 + vi * colW;
            ctx.fillStyle = "rgba(10,14,18,0.68)";
            ctx.fillRect(cx - 50, 298, 100, 14);
            ctx.fillStyle = "#c4b5fd";
            ctx.font = "9px monospace";
            ctx.textAlign = "center";
            ctx.fillText(v, cx, 308);
            for (let step = 0; step < 4; step++) {
                const cy = 348 + step * stepH;
                drawFrame(ctx, manifest, pages, "tiberium-field-rich-medium", v, step, cx, cy, { useAnchor: true });
            }
        }
        ctx.textAlign = "left";
        drawTankRef(ctx, manifest, pages, 1152, 424, "#3b82f6");

        // Size tiers strip: small (48), medium (64), large (128) side-by-side with tank
        ctx.fillStyle = "rgba(14, 18, 22, 0.72)";
        ctx.fillRect(0, 540, c.width, 22);
        ctx.fillStyle = "#f5b447";
        ctx.font = "bold 11px monospace";
        ctx.fillText("3 SIZE TIERS (SMALL 0.5T / MEDIUM 1T / LARGE 2T SEAM KNOT) BESIDE TANK", 12, 555);
        ctx.fillText("SEAM PIECES JOINED AT EXACT 48PX PITCH + SPLINTERS & PEBBLES", 560, 555);

        const sizeX = [60, 130, 232, 344, 412, 502];
        const sizeSamples = [
            ["common", "small", "low-cushion"],
            ["common", "medium", "twin-horns"],
            ["common", "large", "ring-hollow"],
            ["rich", "small", "lone-spire"],
            ["rich", "medium", "cathedral-cluster"],
            ["rich", "large", "split-geode"]
        ];
        sizeSamples.forEach(([kind, sz, v], i) => {
            const x = sizeX[i];
            drawFrame(ctx, manifest, pages, `tiberium-field-${kind}-${sz}`, v, 2, x, 656, { useAnchor: true });
            ctx.fillStyle = "#101418";
            ctx.fillRect(x - 28, 706, 56, 14);
            ctx.fillStyle = "#f2efe6";
            ctx.font = "9px monospace";
            ctx.textAlign = "center";
            ctx.fillText(`${kind[0]}:${sz}`, x, 716);
        });
        ctx.textAlign = "left";
        drawTankRef(ctx, manifest, pages, 302, 654, "#ef4444");

        // Seamless connected seam path at EXACT 48px tile pitch!
        const seamOriginX = 602;
        const seamOriginY = 612;
        const seamPlan = [
            [0, 0, "end-e", 0],
            [1, 0, "straight-ew", 0],
            [2, 0, "forked-s", 0],
            [3, 0, "straight-ew", 1],
            [4, 0, "bent-sw", 0],
            [2, 1, "straight-ns", 0],
            [2, 2, "end-s", 0],
            [4, 1, "straight-ns", 1],
            [4, 2, "bent-nw", 0],
            [3, 2, "end-w", 0]
        ];
        for (const [gx, gy, piece, f] of seamPlan) {
            drawFrame(
                ctx, manifest, pages, SEAM_SHEET_ID, piece, f,
                seamOriginX + gx * SEAM_TILE_PX,
                seamOriginY + gy * SEAM_TILE_PX,
                { useAnchor: true }
            );
        }

        // Individual scatter showcase: 8 splinters + 8 pebbles
        for (let i = 0; i < 8; i++) {
            const sx = 890 + (i % 4) * 72;
            const sy = 606 + Math.floor(i / 4) * 42;
            drawFrame(ctx, manifest, pages, SEAM_SHEET_ID, "splinters", i, sx, sy, { useAnchor: true });
            const px = 890 + (i % 4) * 72;
            const py = 688 + Math.floor(i / 4) * 34;
            drawFrame(ctx, manifest, pages, SEAM_SHEET_ID, "pebbles", i, px, py, { useAnchor: true });
        }
        ctx.fillStyle = "rgba(10,14,18,0.72)";
        ctx.fillRect(862, 566, 336, 14);
        ctx.fillStyle = "#67e8f9";
        ctx.font = "9px monospace";
        ctx.fillText("LOOSE SPLINTERS (x8) & PEBBLES (x8) — COMMON + RICH", 870, 576);

        // Step labels along left edge
        CRYSTAL_GROWTH_STEPS.forEach((stepName, s) => {
            ctx.fillStyle = "rgba(10,14,18,0.68)";
            ctx.fillRect(2, 74 + s * stepH, 46, 13);
            ctx.fillRect(2, 344 + s * stepH, 46, 13);
            ctx.fillStyle = "#f5b447";
            ctx.font = "9px monospace";
            ctx.fillText(stepName.slice(0, 7), 4, 83 + s * stepH);
            ctx.fillText(stepName.slice(0, 7), 4, 353 + s * stepH);
        });

        sec.appendChild(c);
        wrap.appendChild(sec);
    }

    // 2. Field of 30 clumps where NO TWO ALIKE sit next to each other (grass, sand, snow)
    if (subMode === "all" || subMode === "field") {
        const biomes = subMode === "field" && BIOME_GROUNDS[biomeFilter]
            ? [biomeFilter]
            : ["temperate", "desert", "winter"];
        const fieldLayout = buildNonRepeatingCrystalField({ cols: 6, rows: 5, seed: 132, richFraction: 0.36 });

        const sec = makeSection(
            "Field of 30 Clumps (Zero Adjacent Repeats)",
            "6x5 organic cluster across grass, sand & snow · mixed sizes, growth steps, seam spine & loose scatter"
        );
        const rowDiv = document.createElement("div");
        rowDiv.style.cssText = "display:flex;flex-wrap:wrap;gap:10px;";

        for (const bKey of biomes) {
            const card = document.createElement("div");
            card.style.cssText = "display:flex;flex-direction:column;gap:4px;";
            const c = document.createElement("canvas");
            c.width = 400;
            c.height = 330;
            c.style.cssText = "border:1px solid #3b443c;border-radius:2px;display:block;";
            const ctx = c.getContext("2d");
            paintQuietBiomeGround(ctx, c.width, c.height, bKey, bKey === "temperate" ? 11 : (bKey === "desert" ? 22 : 33));

            // Lay down a connected crystal seam running organically under the 30-clump field
            const seamCoords = [
                [1, 2, "end-e"], [2, 2, "straight-ew"], [3, 2, "forked-n"],
                [3, 1, "end-n"], [4, 2, "bent-sw"], [4, 3, "end-s"]
            ];
            for (const [tx, ty, piece] of seamCoords) {
                drawFrame(ctx, manifest, pages, SEAM_SHEET_ID, piece, 0, 56 + tx * SEAM_TILE_PX, 62 + ty * SEAM_TILE_PX, { useAnchor: true });
            }

            // Organic PRNG scatter of loose splinters & pebbles (no linear rows!)
            let ss = (bKey === "temperate" ? 911 : (bKey === "desert" ? 922 : 933)) >>> 0;
            const srand = () => { ss = (Math.imul(ss, 1664525) + 1013904223) >>> 0; return ss / 4294967296; };
            for (let i = 0; i < 18; i++) {
                const lx = 34 + srand() * 336;
                const ly = 36 + srand() * 256;
                drawFrame(ctx, manifest, pages, SEAM_SHEET_ID, i % 2 === 0 ? "splinters" : "pebbles", i % 8, lx, ly, { useAnchor: true });
            }

            // Sort back-to-front by Y so tall rich spires overlap naturally
            const positioned = fieldLayout.map((item) => ({
                ...item,
                x: 68 + item.col * 54 + item.jitterX,
                y: 66 + item.row * 50 + item.jitterY
            })).sort((a, b) => a.y - b.y);

            for (const item of positioned) {
                const isKnot = item.sizeId === "large" && item.row >= 1 && item.row <= 3 && item.col >= 1 && item.col <= 4;
                const drawSize = isKnot ? "large" : (item.sizeId === "small" ? "small" : "medium");
                drawFrame(ctx, manifest, pages, `tiberium-field-${item.kind}-${drawSize}`, item.variant, item.step, item.x, item.y, { useAnchor: true, scale: isKnot ? 0.65 : 1.0 });
            }

            // Single 1950s tank parked clear of clumps on right flank for scale check
            drawTankRef(ctx, manifest, pages, 368, 304, "#3b82f6");

            card.appendChild(c);
            const cap = document.createElement("div");
            cap.style.cssText = "font-family:'IBM Plex Mono',monospace;font-size:11px;color:#d8d9ce;";
            cap.textContent = `${BIOME_GROUNDS[bKey].label} · 30 clumps · 0 adjacent repeats`;
            card.appendChild(cap);
            rowDiv.appendChild(card);
        }

        sec.appendChild(rowDiv);
        wrap.appendChild(sec);
    }

    // Unused imports sanity note: reference exported constants cleanly
    void CRYSTAL_SIZES;
    void CRYSTAL_SIZE_IDS;
    void CRYSTAL_SEAM_ANIMS;

    root.appendChild(wrap);
}
