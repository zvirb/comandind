/**
 * GV22 — Deterministic 1950s renderer for posters, leaflets, banners, painted slogans,
 * Geneva enamel shop signs, and lit rooftop advertisement under `art/shared/<id>/`.
 *
 * Reads all wording strictly from `public/locales/en/propaganda-signs.json`.
 * Uses `getSheetLayout()` so multi-animation strip columns always match `pack.js`.
 * Leaves a strict 4px transparent margin on all borders (0 clipped pixels at alpha > 2).
 *
 * Usage:
 *   node scripts/art/hd/render-hd-propaganda-signs.mjs [--sheet <path.png>]
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createCanvas } from "canvas";
import { PROPAGANDA_SIGN_SPECS, spriteJsonForPropagandaSign } from "./propaganda-signs-catalog.mjs";
import { getSheetLayout } from "../unitCatalog.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");
const LOCALE_PATH = path.join(ROOT, "public/locales/en/propaganda-signs.json");
const LOCALE = JSON.parse(fs.readFileSync(LOCALE_PATH, "utf8"));

const MARGIN = 4;

const PALETTES = {
    uncc: {
        paper: "#d8e6f2",
        paperAlt: "#c5daec",
        ink: "#1e456e",
        accent: "#5b92c4",
        border: "#2c5d8f",
        bannerBg: "#3d72a4",
        bannerFg: "#f2f7fc",
        slogan: "#2e6da4",
        leaflet: "#cfe2f3",
        overSide: "nalf"
    },
    nalf: {
        paper: "#e4d2b4",
        paperAlt: "#d8c19e",
        ink: "#4a1b14",
        accent: "#8f3122",
        border: "#6e2519",
        bannerBg: "#8c3324",
        bannerFg: "#f5ead6",
        slogan: "#8d2c1d",
        leaflet: "#e8d6b8",
        overSide: "gec"
    },
    gec: {
        paper: "#f4f2ec",
        paperAlt: "#e7e4dc",
        ink: "#1f2937",
        accent: "#c88a12",
        border: "#243040",
        bannerBg: "#263344",
        bannerFg: "#f7c948",
        slogan: "#1f2937",
        leaflet: "#f5f2e8",
        overSide: "uncc"
    }
};

function rng(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function clearOuterMargin(ctx, w, h, m = MARGIN) {
    ctx.clearRect(0, 0, w, m);
    ctx.clearRect(0, h - m, w, m);
    ctx.clearRect(0, 0, m, h);
    ctx.clearRect(w - m, 0, m, h);
}

function drawFittedText(ctx, text, x, y, maxW, fontSize, weight = "bold", color = "#000", align = "center") {
    let size = fontSize;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    while (size >= 4.5) {
        ctx.font = `${weight} ${size}px sans-serif`;
        if (ctx.measureText(text).width <= maxW) break;
        size -= 0.5;
    }
    ctx.fillText(text, x, y, maxW);
}

function drawPosterBase(ctx, x, y, w, h, side, idx, seed) {
    const pal = PALETTES[side];
    const data = LOCALE[side].posters[idx];
    const rand = rng(seed);

    ctx.save();
    // Subtle drop shadow
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(x + 1.5, y + 1.5, w, h);

    // Paper sheet
    ctx.fillStyle = pal.paper;
    ctx.fillRect(x, y, w, h);

    // Grain speckles
    for (let i = 0; i < (side === "nalf" ? 45 : 14); i++) {
        ctx.fillStyle = side === "nalf"
            ? `rgba(74, 27, 20, ${0.06 + rand() * 0.08})`
            : `rgba(0, 0, 0, ${0.02 + rand() * 0.03})`;
        ctx.fillRect(x + rand() * (w - 1), y + rand() * (h - 1), 1.5, 1.5);
    }

    if (side === "uncc") {
        // Plain calm civic 1950s poster: top pale-blue bar, thin border, globe-ring emblem (non-real)
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
        ctx.fillStyle = pal.accent;
        ctx.fillRect(x + 2, y + 2, w - 4, 10);
        // Simple geometric emblem: concentric arc + bar
        ctx.strokeStyle = "#f2f7fc";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x + w / 2, y + 7, 3, 0, Math.PI * 2);
        ctx.stroke();

        // Varied geometric motif per poster index
        ctx.fillStyle = pal.paperAlt;
        ctx.fillRect(x + 5, y + 15, w - 10, 16);
        ctx.fillStyle = pal.accent;
        if (idx % 3 === 0) {
            ctx.beginPath();
            ctx.arc(x + w / 2, y + 23, 5.5, 0, Math.PI * 2);
            ctx.fill();
        } else if (idx % 3 === 1) {
            ctx.fillRect(x + w / 2 - 5, y + 18, 10, 10);
            ctx.fillStyle = "#f2f7fc";
            ctx.fillRect(x + w / 2 - 1.5, y + 19.5, 3, 7);
            ctx.fillRect(x + w / 2 - 3.5, y + 21.5, 7, 3);
        } else {
            ctx.fillRect(x + 8, y + 24, w - 16, 4);
            ctx.fillRect(x + 12, y + 18, w - 24, 5);
        }
        drawFittedText(ctx, data.headline, x + w / 2, y + 38, w - 8, 6.2, "bold", pal.ink);
        drawFittedText(ctx, data.subline, x + w / 2, y + 46, w - 8, 4.6, "normal", pal.border);
    } else if (side === "nalf") {
        // Rough red-brown woodblock/stencil poster with slanted thick rules
        ctx.fillStyle = pal.border;
        ctx.fillRect(x, y, w, 3);
        ctx.fillRect(x, y + h - 3, w, 3);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y + 3, w, h - 6);
        ctx.clip();
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.moveTo(x, y + 14 + (idx % 3) * 2);
        ctx.lineTo(x + w, y + 9 + (idx % 2) * 3);
        ctx.lineTo(x + w, y + 29);
        ctx.lineTo(x, y + 32);
        ctx.closePath();
        ctx.fill();
        // Bold woodcut sunburst / arrow / fist-less geometric star/chevron
        ctx.fillStyle = pal.paper;
        ctx.beginPath();
        if (idx % 2 === 0) {
            ctx.moveTo(x + w / 2, y + 13);
            ctx.lineTo(x + w / 2 + 7, y + 27);
            ctx.lineTo(x + w / 2 - 7, y + 27);
        } else {
            ctx.moveTo(x + 9, y + 26);
            ctx.lineTo(x + w / 2, y + 14);
            ctx.lineTo(x + w - 9, y + 26);
            ctx.lineTo(x + w / 2, y + 22);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        drawFittedText(ctx, data.headline, x + w / 2, y + 38, w - 6, 6.8, "bold", pal.ink);
        ctx.fillStyle = pal.accent;
        ctx.fillRect(x + 4, y + 43, w - 8, 1.5);
        drawFittedText(ctx, data.subline, x + w / 2, y + 48, w - 6, 4.8, "bold", pal.border);
    } else {
        // GEC clean Swiss International Typographic Style grid
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
        // Asymmetric Swiss colour block
        const blockH = 22 + (idx % 2) * 4;
        ctx.fillStyle = idx % 2 === 0 ? pal.accent : "#1f3a52";
        ctx.fillRect(x + 2, y + 2, w - 4, blockH);
        // Crisp bulb / lightning bar / grid motif
        ctx.fillStyle = pal.paper;
        if (idx % 3 === 0) {
            ctx.beginPath();
            ctx.arc(x + 12, y + 13, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = pal.border;
            ctx.fillRect(x + 20, y + 9, w - 25, 2);
            ctx.fillRect(x + 20, y + 14, w - 29, 2);
        } else if (idx % 3 === 1) {
            ctx.fillRect(x + 6, y + 6, 5, blockH - 8);
            ctx.fillRect(x + 14, y + 10, 5, blockH - 12);
            ctx.fillRect(x + 22, y + 14, 5, blockH - 16);
        } else {
            ctx.strokeStyle = pal.paper;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(x + 6, y + 16);
            ctx.lineTo(x + 16, y + 10);
            ctx.lineTo(x + 14, y + 16);
            ctx.lineTo(x + 26, y + 8);
            ctx.stroke();
        }
        // Dark Swiss footer rule
        ctx.fillStyle = pal.border;
        ctx.fillRect(x + 2, y + h - 6, w - 4, 4);
        drawFittedText(ctx, data.headline, x + 4, y + 34, w - 8, 6.2, "bold", pal.ink, "left");
        drawFittedText(ctx, data.subline, x + 4, y + 42, w - 8, 4.8, "bold", pal.accent, "left");
    }

    // Small paste corner tape / brush mark
    ctx.fillStyle = "rgba(255,255,245,0.45)";
    ctx.fillRect(x - 1, y - 1, 5, 2.5);
    ctx.fillRect(x + w - 4, y - 1, 5, 2.5);
    ctx.restore();
}

function renderPosterFrame(ctx, w, h, spec, anim) {
    const px = 7;
    const py = 5;
    const pw = w - 14;
    const ph = h - 10;
    drawPosterBase(ctx, px, py, pw, ph, spec.side, spec.index, spec.seed);

    if (anim === "torn") {
        const rand = rng(spec.seed + 77);
        // Jagged missing tear across bottom-right corner & edge
        ctx.save();
        ctx.globalCompositeOperation = "destination-out";
        ctx.beginPath();
        ctx.moveTo(px + pw * 0.42, py + ph + 2);
        for (let i = 0; i <= 6; i++) {
            const t = i / 6;
            const tx = px + pw * 0.42 + t * (pw * 0.62);
            const ty = py + ph - t * (ph * 0.56) + (rand() - 0.5) * 7;
            ctx.lineTo(tx, ty);
        }
        ctx.lineTo(px + pw + 3, py + ph + 3);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Pale fibrous torn paper rim along tear line
        ctx.save();
        ctx.strokeStyle = "rgba(245, 240, 228, 0.9)";
        ctx.lineWidth = 1.6;
        const r2 = rng(spec.seed + 77);
        ctx.beginPath();
        ctx.moveTo(px + pw * 0.42, py + ph - 0.5);
        for (let i = 0; i <= 6; i++) {
            const t = i / 6;
            const tx = px + pw * 0.42 + t * (pw * 0.62);
            const ty = py + ph - t * (ph * 0.56) + (r2() - 0.5) * 7;
            ctx.lineTo(tx, ty);
        }
        ctx.stroke();
        // Diagonal crease rip at top-left
        ctx.strokeStyle = "rgba(0,0,0,0.28)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px + 2, py + 11);
        ctx.lineTo(px + 13, py + 16);
        ctx.stroke();
        ctx.restore();
    } else if (anim === "pasted-over") {
        // Rival side pastes a slightly tilted poster over lower half
        const overSide = PALETTES[spec.side].overSide;
        ctx.save();
        ctx.translate(w / 2 + 2, h / 2 + 7);
        ctx.rotate(-0.14);
        drawPosterBase(ctx, -14, -18, 28, 36, overSide, (spec.index + 3) % 8, spec.seed + 301);
        ctx.restore();
    }
}

function renderLeafletsFalling(ctx, w, h, spec, frame) {
    const pal = PALETTES[spec.side];
    const rand = rng(spec.seed);
    const count = 9;
    for (let i = 0; i < count; i++) {
        const bx = 9 + rand() * (w - 18);
        const by0 = rand() * (h - 14);
        const speed = 0.5 + rand() * 0.6;
        const y = 7 + ((by0 + frame * 8 * speed) % (h - 14));
        const sway = Math.sin((frame / 4) * Math.PI * 2 + i * 1.3) * 4;
        const x = Math.max(8, Math.min(w - 8, bx + sway));
        const rot = Math.sin((frame / 4) * Math.PI * 2 + i) * 0.8 + (rand() - 0.5) * 0.6;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = "rgba(0,0,0,0.16)";
        ctx.fillRect(-3, -2, 7, 5);
        ctx.fillStyle = pal.leaflet;
        ctx.fillRect(-3.5, -2.5, 7, 5);
        ctx.fillStyle = pal.accent;
        ctx.fillRect(-2.5, -1.5, 5, 1.3);
        ctx.fillStyle = pal.ink;
        ctx.fillRect(-2.5, 0.7, 3.5, 0.9);
        ctx.restore();
    }
}

function renderLeafletsLying(ctx, w, h, spec) {
    const pal = PALETTES[spec.side];
    const rand = rng(spec.seed + 19);
    for (let i = 0; i < 11; i++) {
        const x = 9 + rand() * (w - 18);
        const y = 9 + rand() * (h - 18);
        const rot = rand() * Math.PI;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = "rgba(0,0,0,0.18)";
        ctx.fillRect(-3.2, -2, 7.5, 5.2);
        ctx.fillStyle = i % 3 === 0 ? pal.paperAlt : pal.leaflet;
        ctx.fillRect(-3.8, -2.6, 7.6, 5.2);
        ctx.fillStyle = pal.accent;
        ctx.fillRect(-2.6, -1.5, 5.2, 1.2);
        ctx.fillStyle = pal.ink;
        ctx.fillRect(-2.6, 0.6, 3.8, 0.8);
        ctx.restore();
    }
}

function renderBanner(ctx, w, h, spec, frame) {
    const pal = PALETTES[spec.side];
    const text = LOCALE[spec.side].banner;
    const wave = frame === 0 ? 0 : 1.5;

    // Suspension ropes on left & right (inside 4px margin)
    ctx.strokeStyle = "#3a3630";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(5, 8);
    ctx.lineTo(14, 15 + wave);
    ctx.moveTo(w - 5, 8);
    ctx.lineTo(w - 14, 15 - wave);
    ctx.moveTo(5, 36);
    ctx.lineTo(14, 30 + wave);
    ctx.moveTo(w - 5, 36);
    ctx.lineTo(w - 14, 30 - wave);
    ctx.stroke();

    // Cloth banner body with slight sway
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(13, 13 + wave);
    ctx.quadraticCurveTo(w / 2, 17 - wave, w - 13, 13 - wave);
    ctx.lineTo(w - 13, 33 - wave);
    ctx.quadraticCurveTo(w / 2, 37 + wave, 13, 33 + wave);
    ctx.closePath();
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.save();
    ctx.translate(1, 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = pal.bannerBg;
    ctx.fill();
    ctx.strokeStyle = pal.bannerFg;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // Side accent trim
    ctx.fillStyle = pal.accent;
    ctx.fillRect(15, 16 + wave * 0.5, 4, 15);
    ctx.fillRect(w - 19, 16 - wave * 0.5, 4, 15);

    drawFittedText(ctx, text, w / 2, 24 + (frame === 0 ? 0.5 : -0.5), w - 42, 7.5, "bold", pal.bannerFg);
}

function renderSlogan(ctx, w, h, spec) {
    const pal = PALETTES[spec.side];
    const text = LOCALE[spec.side].slogan;
    const rand = rng(spec.seed + 5);

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(spec.side === "nalf" ? -0.05 : spec.side === "uncc" ? 0 : -0.02);

    // Paint shadow / faint whitewash halo for readability on brick walls
    ctx.globalAlpha = 0.25;
    drawFittedText(ctx, text, 0.8, 0.8, w - 14, 9.5, "bold", "#000000");
    ctx.globalAlpha = 0.92;
    drawFittedText(ctx, text, 0, 0, w - 14, 9.5, "bold", pal.slogan);

    // Rough underline brushstroke + drips (more pronounced for NALF)
    const dripCount = spec.side === "nalf" ? 5 : 2;
    ctx.strokeStyle = pal.slogan;
    ctx.lineWidth = spec.side === "nalf" ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, 8);
    ctx.quadraticCurveTo(0, 9.5, w * 0.34, 7.5);
    ctx.stroke();
    for (let i = 0; i < dripCount; i++) {
        const dx = -w * 0.28 + rand() * (w * 0.56);
        const dl = 2 + rand() * (spec.side === "nalf" ? 5 : 2.5);
        ctx.fillStyle = pal.slogan;
        ctx.fillRect(dx, 8, 1.3, dl);
    }
    ctx.restore();
}

function renderEnamelSign(ctx, w, h, spec) {
    const text = LOCALE.gec.enamelSigns[spec.index];
    const isAlt = spec.index === 1;
    const bg = isAlt ? "#1b3a57" : "#f4f0e4";
    const fg = isAlt ? "#f7c948" : "#1b3a57";
    const rim = isAlt ? "#f7c948" : "#c88a12";

    // Shadow + rounded glossy enamel plate
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.fillRect(8, 10, w - 16, h - 18);

    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(6, 8, w - 12, h - 18, 4);
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner hairline + corner screw rivets
    ctx.strokeStyle = fg;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.roundRect(9, 11, w - 18, h - 24, 2.5);
    ctx.stroke();
    ctx.fillStyle = "#9aa5b1";
    for (const [rx, ry] of [[11, 13], [w - 11, 13], [11, h - 15], [w - 11, h - 15]]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 1.2, 0, Math.PI * 2);
        ctx.fill();
    }

    // Glossy enamel highlight arc
    const grad = ctx.createLinearGradient(6, 8, w - 6, h - 10);
    grad.addColorStop(0, "rgba(255,255,255,0.22)");
    grad.addColorStop(0.5, "rgba(255,255,255,0.03)");
    grad.addColorStop(1, "rgba(0,0,0,0.08)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(6, 8, w - 12, h - 18, 4);
    ctx.fill();

    // Words on two clean lines
    const words = text.split(" ");
    drawFittedText(ctx, words[0], w / 2, 19, w - 24, 8, "bold", fg);
    drawFittedText(ctx, words.slice(1).join(" "), w / 2, 29, w - 24, 7.2, "bold", fg);
}

function renderRoofAdLit(ctx, w, h, spec, frame) {
    const text = LOCALE.gec.roofAd;
    const pulse = frame === 1;

    // Steel truss legs anchored on roof
    ctx.strokeStyle = "#3a4554";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(18, 44);
    ctx.lineTo(18, h - 6);
    ctx.moveTo(w - 18, 44);
    ctx.lineTo(w - 18, h - 6);
    ctx.moveTo(18, h - 7);
    ctx.lineTo(30, 44);
    ctx.moveTo(w - 18, h - 7);
    ctx.lineTo(w - 30, 44);
    ctx.stroke();

    // Warm halo glow (kept strictly inside 4px margin)
    const glow = ctx.createRadialGradient(w / 2, 27, 6, w / 2, 27, pulse ? 39 : 34);
    glow.addColorStop(0, pulse ? "rgba(255, 224, 102, 0.55)" : "rgba(255, 206, 84, 0.35)");
    glow.addColorStop(1, "rgba(255, 206, 84, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(6, 6, w - 12, 46);

    // Sign frame box
    ctx.fillStyle = "#162436";
    ctx.fillRect(10, 12, w - 20, 32);
    ctx.strokeStyle = pulse ? "#ffe066" : "#d9a426";
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 12, w - 20, 32);

    // Perimeter marquee bulbs alternating with frame
    for (let bx = 14; bx <= w - 14; bx += 7) {
        const lit = ((Math.floor(bx / 7) + frame) % 2) === 0;
        ctx.fillStyle = lit ? "#fff3a1" : "#6b5a24";
        ctx.beginPath();
        ctx.arc(bx, 12, 1.5, 0, Math.PI * 2);
        ctx.arc(bx, 44, 1.5, 0, Math.PI * 2);
        ctx.fill();
    }

    // Crisp illuminated wordmark
    drawFittedText(ctx, text, w / 2, 28, w - 30, 11.5, "bold", pulse ? "#fff7c2" : "#f7c948");
}

function renderSpecFrame(ctx, spec, anim, frame) {
    const [w, h] = spec.size;
    if (spec.kind === "poster") {
        renderPosterFrame(ctx, w, h, spec, anim);
    } else if (spec.kind === "leaflets-falling") {
        renderLeafletsFalling(ctx, w, h, spec, frame);
    } else if (spec.kind === "leaflets-lying") {
        renderLeafletsLying(ctx, w, h, spec);
    } else if (spec.kind === "banner") {
        renderBanner(ctx, w, h, spec, frame);
    } else if (spec.kind === "slogan") {
        renderSlogan(ctx, w, h, spec);
    } else if (spec.kind === "enamel-sign") {
        renderEnamelSign(ctx, w, h, spec);
    } else if (spec.kind === "roof-ad-lit") {
        renderRoofAdLit(ctx, w, h, spec, frame);
    }
    clearOuterMargin(ctx, w, h, MARGIN);
}

function generateSprite(spec) {
    const dir = path.join(ROOT, "art/shared", spec.id);
    fs.mkdirSync(dir, { recursive: true });
    const spriteJson = spriteJsonForPropagandaSign(spec);
    const layout = getSheetLayout(spriteJson);
    const [fw, fh] = spec.size;

    const sheet = createCanvas(fw * layout.cols, fh * layout.rows);
    const sctx = sheet.getContext("2d");

    for (const [animName, cfg] of Object.entries(spriteJson.animations)) {
        for (let f = 0; f < cfg.frames; f++) {
            const cell = createCanvas(fw, fh);
            const cctx = cell.getContext("2d");
            renderSpecFrame(cctx, spec, animName, f);
            const slot = layout.slotFor(animName, f, 0);
            sctx.drawImage(cell, slot.col * fw, slot.row * fh);
        }
    }

    fs.writeFileSync(path.join(dir, "sheet.png"), sheet.toBuffer("image/png"));
    fs.writeFileSync(path.join(dir, "sprite.json"), `${JSON.stringify(spriteJson, null, 2)}\n`);
    fs.writeFileSync(
        path.join(dir, "draw.js"),
        `import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createSheetDrawer("${spec.id}", undefined, "shared");\n`
    );
    return { spec, spriteJson, sheet, layout };
}

function renderContactSheet(rendered, outPath) {
    const bg = "#3d3f44";
    const cellW = 104;
    const cellH = 88;
    const pad = 16;

    // Group: 3 rows of 8 posters (whole / torn / pasted-over shown side-by-side for first 4, whole for all 8 -> 12 cols per side!)
    // Compact layout: 10 cols x 9 rows showing every side cleanly
    const cols = 10;
    const width = pad * 2 + cols * cellW;
    const height = 70 + 3 * (cellH * 2 + 34) + 120;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "#f4f2ec";
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("GV22 — Posters (whole / torn / pasted-over), Leaflets, Banners, Slogans & GEC Signs", pad, 34);
    ctx.fillStyle = "#c7cdd6";
    ctx.font = "12px sans-serif";
    ctx.fillText("All wording loaded from public/locales/en/propaganda-signs.json · Zero real parties, emblems or brands", pad, 54);

    const byId = new Map(rendered.map((r) => [r.spec.id, r]));
    const sides = [
        { key: "uncc", prefix: "a", title: "UNCC — Pale blue & plain civic style" },
        { key: "nalf", prefix: "b", title: "NALF — Rough red-brown woodblock print" },
        { key: "gec", prefix: "c", title: "GEC — Clean Swiss layout & power campaign" }
    ];

    let y = 76;
    for (const s of sides) {
        ctx.fillStyle = "#f7c948";
        ctx.font = "bold 14px sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(s.title, pad, y + 14);
        y += 22;

        // Row 1: all 8 whole posters + banner + slogan
        for (let i = 1; i <= 8; i++) {
            const id = `${s.prefix}-prop-poster-${String(i).padStart(2, "0")}`;
            const r = byId.get(id);
            const [fw, fh] = r.spec.size;
            const slot = r.layout.slotFor("whole", 0, 0);
            const x = pad + (i - 1) * cellW;
            ctx.fillStyle = "#4c5058";
            ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);
            ctx.drawImage(r.sheet, slot.col * fw, 0, fw, fh, x + (cellW - fw) / 2, y + 4, fw, fh);
            ctx.fillStyle = "#e5e7eb";
            ctx.font = "10px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(`#${i} whole`, x + cellW / 2, y + cellH - 8);
        }
        // Col 9: banner, Col 10: slogan
        const ban = byId.get(`${s.prefix}-prop-banner`);
        ctx.fillStyle = "#4c5058";
        ctx.fillRect(pad + 8 * cellW + 2, y + 2, cellW - 4, cellH - 4);
        ctx.drawImage(ban.sheet, 0, 0, 96, 48, pad + 8 * cellW + 4, y + 14, 96, 48);
        ctx.fillStyle = "#e5e7eb";
        ctx.textAlign = "center";
        ctx.fillText("banner", pad + 8.5 * cellW, y + cellH - 8);

        const slg = byId.get(`${s.prefix}-prop-slogan`);
        ctx.fillStyle = "#7a5443"; // Brick-ish backdrop so painted slogan reads clearly
        ctx.fillRect(pad + 9 * cellW + 2, y + 2, cellW - 4, cellH - 4);
        ctx.drawImage(slg.sheet, 0, 0, 80, 40, pad + 9 * cellW + 12, y + 18, 80, 40);
        ctx.fillStyle = "#e5e7eb";
        ctx.fillText("slogan", pad + 9.5 * cellW, y + cellH - 8);

        y += cellH;

        // Row 2: torn & pasted-over variants for posters 1..4 + falling/lying leaflets
        for (let i = 1; i <= 4; i++) {
            const id = `${s.prefix}-prop-poster-${String(i).padStart(2, "0")}`;
            const r = byId.get(id);
            const [fw, fh] = r.spec.size;

            const tSlot = r.layout.slotFor("torn", 0, 0);
            const tx = pad + (i - 1) * 2 * cellW;
            ctx.fillStyle = "#4c5058";
            ctx.fillRect(tx + 2, y + 2, cellW - 4, cellH - 4);
            ctx.drawImage(r.sheet, tSlot.col * fw, 0, fw, fh, tx + (cellW - fw) / 2, y + 4, fw, fh);
            ctx.fillStyle = "#e5e7eb";
            ctx.font = "10px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(`#${i} torn`, tx + cellW / 2, y + cellH - 8);

            const pSlot = r.layout.slotFor("pasted-over", 0, 0);
            const px = tx + cellW;
            ctx.fillStyle = "#4c5058";
            ctx.fillRect(px + 2, y + 2, cellW - 4, cellH - 4);
            ctx.drawImage(r.sheet, pSlot.col * fw, 0, fw, fh, px + (cellW - fw) / 2, y + 4, fw, fh);
            ctx.fillStyle = "#e5e7eb";
            ctx.fillText(`#${i} pasted-over`, px + cellW / 2, y + cellH - 8);
        }

        const lf = byId.get(`${s.prefix}-prop-leaflets-falling`);
        ctx.fillStyle = "#4c5058";
        ctx.fillRect(pad + 8 * cellW + 2, y + 2, cellW - 4, cellH - 4);
        ctx.drawImage(lf.sheet, 0, 0, 48, 48, pad + 8 * cellW + 28, y + 14, 48, 48);
        ctx.fillStyle = "#e5e7eb";
        ctx.textAlign = "center";
        ctx.fillText("leaflets fall", pad + 8.5 * cellW, y + cellH - 8);

        const ll = byId.get(`${s.prefix}-prop-leaflets-lying`);
        ctx.fillStyle = "#5c6055";
        ctx.fillRect(pad + 9 * cellW + 2, y + 2, cellW - 4, cellH - 4);
        ctx.drawImage(ll.sheet, 0, 0, 48, 48, pad + 9 * cellW + 28, y + 14, 48, 48);
        ctx.fillStyle = "#e5e7eb";
        ctx.fillText("leaflets lying", pad + 9.5 * cellW, y + cellH - 8);

        y += cellH + 12;
    }

    // Bottom row: Geneva commercial enamel signs + lit roof advertisement (both frames)
    ctx.fillStyle = "#f7c948";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Geneva Enamel Shop Signs & Lit Rooftop Advertisement", pad, y + 14);
    y += 22;

    const e1 = byId.get("c-prop-enamel-sign-1");
    ctx.fillStyle = "#4c5058";
    ctx.fillRect(pad + 2, y + 2, 130, 84);
    ctx.drawImage(e1.sheet, 0, 0, 64, 48, pad + 35, y + 12, 64, 48);
    ctx.fillStyle = "#e5e7eb";
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("enamel-sign-1", pad + 67, y + 76);

    const e2 = byId.get("c-prop-enamel-sign-2");
    ctx.fillStyle = "#4c5058";
    ctx.fillRect(pad + 142, y + 2, 130, 84);
    ctx.drawImage(e2.sheet, 0, 0, 64, 48, pad + 175, y + 12, 64, 48);
    ctx.fillStyle = "#e5e7eb";
    ctx.fillText("enamel-sign-2", pad + 207, y + 76);

    const ra = byId.get("c-prop-roof-ad-lit");
    ctx.fillStyle = "#1d2433";
    ctx.fillRect(pad + 282, y + 2, 220, 84);
    ctx.drawImage(ra.sheet, 0, 0, 96, 64, pad + 292, y + 4, 96, 64);
    ctx.drawImage(ra.sheet, 96, 0, 96, 64, pad + 396, y + 4, 96, 64);
    ctx.fillStyle = "#e5e7eb";
    ctx.fillText("roof-ad-lit (frame 0 & frame 1)", pad + 392, y + 76);

    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, canvas.toBuffer("image/png"));
}

const args = process.argv.slice(2);
const sheetIdx = args.indexOf("--sheet");
const sheetPath = sheetIdx >= 0 ? args[sheetIdx + 1] : null;

const rendered = PROPAGANDA_SIGN_SPECS.map(generateSprite);
console.log(`Generated ${rendered.length} GV22 sprites under art/shared/`);
if (sheetPath) {
    renderContactSheet(rendered, sheetPath);
    console.log(`Wrote contact sheet: ${sheetPath}`);
}
