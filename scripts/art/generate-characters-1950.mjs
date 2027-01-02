/**
 * GV31 — 1950s Kodachrome / halftone dossier portrait & 4-state radio callsign
 * badge compositor for all 34 First Cherenkovite War characters.
 *
 * Loads **painted portrait plates** from:
 *   art/story/characters/painted/<key>.jpg   (39 unique keys)
 *     - 32 single-portrait characters: <slug>.jpg
 *     - 4 age variants of child: child-age9, child-age12, child-age16, child-age18
 *       (default child.png uses child-age18.jpg)
 *     - 3 title stages of senn: senn-chemist, senn-commissioner, senn-chairman
 *       (default senn.png uses senn-chairman.jpg)
 *
 * Uses `.jpg` so node-canvas / Cairo decodes natively on Windows without WebP errors.
 * Performs ZERO procedural head/body/prop drawing.
 *
 * Outputs (mirrored byte-identically into public/assets/story/characters/,
 * WITHOUT copying painted/ into public/):
 *   art/story/characters/manifest.json
 *   art/story/characters/portraits/<file>.png   (41 dossier cards, 512x640)
 *   art/story/characters/badges/<slug>-<state>.png (136 badges, 256x256, DS22 safe)
 *
 * Usage:
 *   node scripts/art/generate-characters-1950.mjs
 *   node scripts/art/generate-characters-1950.mjs --allow-missing
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import {
    CHARACTERS_1950,
    FACTIONS_META,
    ON_MAP_CHARACTER_SPRITE_SPECS,
    RADIO_STATES
} from "./characters-1950-data.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const require = createRequire(path.join(ROOT, "package.json"));
const { createCanvas, loadImage } = require("canvas");

const OUT_ART = path.join(ROOT, "art/story/characters");
const PAINTED_DIR = path.join(OUT_ART, "painted");
const OUT_PUB = path.join(ROOT, "public/assets/story/characters");

const DEFAULT_PLATE_KEY = Object.freeze({
    child: "child-age18",
    senn: "senn-chairman"
});

export function listRequiredPaintedKeys() {
    const keys = [];
    for (const char of CHARACTERS_1950) {
        if (Array.isArray(char.variants) && char.variants.length > 0) {
            for (const v of char.variants) keys.push(`${char.slug}-${v.id}`);
        } else {
            keys.push(char.slug);
        }
    }
    return keys;
}

function defaultKeyForChar(char) {
    return DEFAULT_PLATE_KEY[char.slug] || char.slug;
}

function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function hashStr(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(hex, a = 1) {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
}

function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
}

/**
 * Draw an image using CSS `object-fit: cover` semantics into (dx, dy, dw, dh).
 * `focusY` in [0..1] biases vertical framing (e.g. 0.20 for head-and-shoulders badge crop).
 * `zoom` >= 1 zooms into the focused region for tighter radio-badge framing.
 */
function drawCover(ctx, img, dx, dy, dw, dh, { focusX = 0.5, focusY = 0.25, zoom = 1.0 } = {}) {
    const iw = img.width;
    const ih = img.height;
    const baseScale = Math.max(dw / iw, dh / ih) * zoom;
    const sw = dw / baseScale;
    const sh = dh / baseScale;
    const maxSx = Math.max(0, iw - sw);
    const maxSy = Math.max(0, ih - sh);
    const sx = maxSx * focusX;
    const sy = maxSy * focusY;
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function applyKodachromeFinish(ctx, x, y, w, h, seed, { halftone = 0.75, grain = 0.032, vignette = 0.44 } = {}) {
    const rand = rng(seed + 99);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    // Subtle warm-highlight / cool-shadow Kodachrome vignette
    const vig = ctx.createRadialGradient(x + w * 0.48, y + h * 0.40, w * 0.16, x + w * 0.50, y + h * 0.50, w * 0.76);
    vig.addColorStop(0, "rgba(255,232,196,0.04)");
    vig.addColorStop(0.68, "rgba(0,0,0,0)");
    vig.addColorStop(1, `rgba(8,12,16,${vignette})`);
    ctx.fillStyle = vig;
    ctx.fillRect(x, y, w, h);

    // Subtle edge halftone dot screen (preserves painted brushwork in center)
    if (halftone > 0) {
        const step = Math.max(6, Math.round(w / 62));
        ctx.fillStyle = `rgba(10,12,16,${0.12 * halftone})`;
        for (let py = y + step / 2; py < y + h; py += step) {
            for (let px = x + step / 2; px < x + w; px += step) {
                const dx = (px - (x + w * 0.5)) / (w * 0.5);
                const dy = (py - (y + h * 0.44)) / (h * 0.56);
                const d = Math.sqrt(dx * dx + dy * dy);
                if (d < 0.70) continue;
                const rad = Math.min(step * 0.22, (d - 0.66) * step * 0.26);
                if (rad > 0.45) {
                    ctx.beginPath();
                    ctx.arc(px + ((Math.round((py - y) / step) % 2) * step) / 2, py, rad, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
    }

    // Fine archival film grain
    if (grain > 0) {
        const count = Math.round(w * h * 0.0022);
        ctx.fillStyle = `rgba(255,248,232,${grain})`;
        for (let i = 0; i < count; i++) {
            ctx.fillRect(x + rand() * w, y + rand() * h, 1.3, 1.3);
        }
    }
    ctx.restore();
}

function applyStaticCutOverlay(ctx, x, y, w, h, seed) {
    const rand = rng(seed + 777);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    // Desaturating slate wash
    ctx.fillStyle = "rgba(18,22,28,0.52)";
    ctx.fillRect(x, y, w, h);

    // Horizontal shortwave static interference bands
    for (let i = 0; i < 18; i++) {
        const by = y + rand() * h;
        const bh = 1.5 + rand() * 7.5;
        ctx.fillStyle = rand() > 0.3
            ? `rgba(220,230,240,${0.18 + rand() * 0.28})`
            : `rgba(8,10,14,${0.46 + rand() * 0.30})`;
        ctx.fillRect(x, by, w, bh);
    }

    // Fine CRT scanlines
    ctx.fillStyle = "rgba(8,10,14,0.34)";
    for (let sy = y; sy < y + h; sy += 4) {
        ctx.fillRect(x, sy, w, 1.5);
    }
    ctx.restore();
}

function drawMissingPlate(ctx, x, y, w, h, plateKey, meta) {
    ctx.fillStyle = meta.backdropBot;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = rgba(meta.frameAccent, 0.35);
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 12, y + 12, w - 24, h - 24);
    ctx.fillStyle = "rgba(240,238,230,0.72)";
    ctx.font = "bold 14px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("PAINTED PLATE PENDING", x + w / 2, y + h / 2 - 12);
    ctx.fillStyle = meta.frameAccent;
    ctx.font = "12px monospace";
    ctx.fillText(`painted/${plateKey}.jpg`, x + w / 2, y + h / 2 + 12);
    ctx.textAlign = "left";
}

function composeDossierPortrait(char, img, plateKey, variant = null) {
    const W = 512;
    const H = 640;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext("2d");
    const meta = FACTIONS_META[char.faction];
    const seed = hashStr(char.id + (variant ? variant.id : ""));

    // Outer dossier card stock
    ctx.fillStyle = meta.frameBg;
    ctx.fillRect(0, 0, W, H);

    const pad = 16;
    const imgX = pad;
    const imgY = 48;
    const imgW = W - pad * 2;
    const imgH = 472;

    // Clipped painted portrait window
    ctx.save();
    roundRectPath(ctx, imgX, imgY, imgW, imgH, 4);
    ctx.clip();

    if (img) {
        drawCover(ctx, img, imgX, imgY, imgW, imgH, { focusX: 0.5, focusY: 0.22, zoom: 1.0 });
        applyKodachromeFinish(ctx, imgX, imgY, imgW, imgH, seed, { halftone: 0.72, grain: 0.028, vignette: 0.42 });
    } else {
        drawMissingPlate(ctx, imgX, imgY, imgW, imgH, plateKey, meta);
    }

    // Subtle film corner notches
    ctx.fillStyle = "#101318";
    ctx.fillRect(imgX, imgY, 10, 10);
    ctx.fillRect(imgX + imgW - 10, imgY, 10, 10);
    ctx.restore();

    // Enamel frame bezel
    ctx.strokeStyle = meta.frameAccent;
    ctx.lineWidth = 3;
    roundRectPath(ctx, imgX, imgY, imgW, imgH, 4);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    ctx.strokeRect(4, 4, W - 8, H - 8);

    // Top classification bar
    ctx.fillStyle = meta.frameAccent;
    ctx.fillRect(pad, 14, 72, 24);
    ctx.fillStyle = "#101318";
    ctx.font = "bold 13px monospace";
    ctx.textBaseline = "middle";
    ctx.fillText(char.id, pad + 10, 26);

    ctx.fillStyle = meta.ink;
    ctx.font = "bold 13px sans-serif";
    ctx.fillText(`${meta.short} · ${char.callsign}`, pad + 84, 26);

    ctx.fillStyle = "rgba(220,224,218,0.68)";
    ctx.font = "bold 11px monospace";
    ctx.textAlign = "right";
    ctx.fillText("1947–1956", W - pad - 22, 26);
    ctx.textAlign = "left";

    ctx.fillStyle = "#58B87E";
    ctx.beginPath();
    ctx.arc(W - pad - 10, 26, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Bottom dossier metadata plate
    const plateY = imgY + imgH + 10;
    ctx.fillStyle = "#12161B";
    ctx.fillRect(pad, plateY, imgW, H - plateY - 12);
    ctx.strokeStyle = rgba(meta.frameAccent, 0.55);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pad, plateY, imgW, H - plateY - 12);

    ctx.fillStyle = meta.ink;
    ctx.font = "bold 24px sans-serif";
    ctx.textBaseline = "top";
    ctx.fillText(char.name, pad + 14, plateY + 12);

    ctx.fillStyle = meta.frameAccent;
    ctx.font = "bold 13px monospace";
    const subLine = variant ? `${variant.label} — ${variant.subtitle}` : char.role.toUpperCase();
    ctx.fillText(subLine, pad + 14, plateY + 44);

    ctx.fillStyle = "rgba(230,232,224,0.78)";
    ctx.font = "12px monospace";
    ctx.fillText(char.missions, pad + 14, plateY + 68);

    // Pale-blue non-cross medical badge where applicable
    if (char.medicalPaleBlue) {
        ctx.fillStyle = "#7EB8E2";
        ctx.fillRect(W - pad - 142, plateY + 64, 128, 22);
        ctx.fillStyle = "#101318";
        ctx.font = "bold 11px monospace";
        ctx.fillText("PALE-BLUE MED", W - pad - 130, plateY + 69);
    }

    return canvas;
}

function composeRadioBadge(char, img, plateKey, stateObj) {
    const S = 256;
    const canvas = createCanvas(S, S);
    const ctx = canvas.getContext("2d");
    const meta = FACTIONS_META[char.faction];
    const seed = hashStr(`${char.id}-${stateObj.id}`);

    // Outer metallic badge casing
    ctx.fillStyle = "#111519";
    ctx.fillRect(0, 0, S, S);

    const vx = 10;
    const vy = 10;
    const vw = S - 20;
    const vh = S - 58;

    ctx.save();
    roundRectPath(ctx, vx, vy, vw, vh, 6);
    ctx.clip();

    if (img) {
        // Head-and-shoulders crop from 3:4 painted plate with headroom for helmets/hats/veils
        const zoom = stateObj.id === "urgent" ? 1.08 : stateObj.id === "shaken" ? 1.02 : 1.04;
        const focusX = stateObj.id === "shaken" ? 0.52 : 0.50;
        const focusY = stateObj.id === "urgent" ? 0.04 : 0.06;
        drawCover(ctx, img, vx, vy, vw, vh, { focusX, focusY, zoom });
    } else {
        drawMissingPlate(ctx, vx, vy, vw, vh, plateKey, meta);
    }

    // State-specific period lighting & halftone/scanline treatments (DS22 Reduced Motion safe)
    if (stateObj.id === "urgent") {
        // Subtle warm on-air glow rim + fine scanline accent
        const ug = ctx.createRadialGradient(vx + vw / 2, vy + vh / 2, vw * 0.25, vx + vw / 2, vy + vh / 2, vw * 0.65);
        ug.addColorStop(0, "rgba(232,157,36,0)");
        ug.addColorStop(1, "rgba(232,157,36,0.22)");
        ctx.fillStyle = ug;
        ctx.fillRect(vx, vy, vw, vh);
        ctx.strokeStyle = rgba(stateObj.ring, 0.78);
        ctx.lineWidth = 6;
        ctx.strokeRect(vx + 3, vy + 3, vw - 6, vh - 6);
    } else if (stateObj.id === "shaken") {
        // Cooler desaturated distress wash + subtle horizontal CRT bands
        ctx.fillStyle = "rgba(32,48,64,0.34)";
        ctx.fillRect(vx, vy, vw, vh);
        ctx.fillStyle = "rgba(18,16,20,0.18)";
        for (let sy = vy; sy < vy + vh; sy += 6) ctx.fillRect(vx, sy, vw, 1.5);
    } else if (stateObj.id === "static-cut") {
        applyStaticCutOverlay(ctx, vx, vy, vw, vh, seed);
    }

    applyKodachromeFinish(ctx, vx, vy, vw, vh, seed, {
        halftone: stateObj.id === "static-cut" ? 1.2 : 0.7,
        grain: 0.032,
        vignette: stateObj.id === "shaken" ? 0.56 : 0.42
    });
    ctx.restore();

    // State bevel border
    ctx.strokeStyle = stateObj.ring;
    ctx.lineWidth = 3;
    roundRectPath(ctx, vx, vy, vw, vh, 6);
    ctx.stroke();

    // Top-right signal strength bars (static — DS22 Reduced Motion safe)
    const barsLit = stateObj.id === "calm" ? 4 : stateObj.id === "urgent" ? 4 : stateObj.id === "shaken" ? 2 : 0;
    for (let i = 0; i < 4; i++) {
        const bh = 6 + i * 4;
        ctx.fillStyle = i < barsLit ? stateObj.ring : "rgba(180,190,200,0.28)";
        ctx.fillRect(S - 44 + i * 7, 30 - bh, 5, bh);
    }

    // Bottom DS22 callsign strip (symbol + text + colour)
    ctx.fillStyle = "#161B20";
    ctx.fillRect(10, S - 44, S - 20, 34);
    ctx.fillStyle = stateObj.ring;
    ctx.fillRect(10, S - 44, 80, 34);

    ctx.fillStyle = "#101318";
    ctx.font = "bold 12px monospace";
    ctx.textBaseline = "middle";
    ctx.fillText(`${stateObj.symbol} ${stateObj.code}`, 16, S - 27);

    ctx.fillStyle = meta.ink;
    ctx.font = "bold 12px monospace";
    ctx.fillText(char.callsign, 98, S - 27);

    ctx.strokeStyle = meta.frameAccent;
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, S - 4, S - 4);

    return canvas;
}

function writeBoth(relPath, buf) {
    const p1 = path.join(OUT_ART, relPath);
    const p2 = path.join(OUT_PUB, relPath);
    fs.mkdirSync(path.dirname(p1), { recursive: true });
    fs.mkdirSync(path.dirname(p2), { recursive: true });
    fs.writeFileSync(p1, buf);
    fs.writeFileSync(p2, buf);
}

function cleanOutputDirs() {
    for (const base of [OUT_ART, OUT_PUB]) {
        for (const sub of ["portraits", "badges"]) {
            fs.rmSync(path.join(base, sub), { recursive: true, force: true });
        }
        const mPath = path.join(base, "manifest.json");
        if (fs.existsSync(mPath)) fs.unlinkSync(mPath);
    }
}

async function main() {
    const allowMissing = process.argv.includes("--allow-missing");
    const requiredKeys = listRequiredPaintedKeys();
    const missingKeys = [];
    const loadedPlates = new Map();

    for (const key of requiredKeys) {
        const platePath = path.join(PAINTED_DIR, `${key}.jpg`);
        if (!fs.existsSync(platePath)) {
            missingKeys.push(key);
            continue;
        }
        const img = await loadImage(platePath);
        loadedPlates.set(key, img);
    }

    if (missingKeys.length > 0 && !allowMissing) {
        console.error(
            `ERROR: Missing ${missingKeys.length}/${requiredKeys.length} painted portrait plates in `
            + `${path.relative(ROOT, PAINTED_DIR)}/:\n  - ${missingKeys.join("\n  - ")}\n`
            + `Place all ${requiredKeys.length} .jpg files (or pass --allow-missing for placeholder proofing).`
        );
        process.exit(1);
    }

    cleanOutputDirs();

    const manifestChars = [];
    let portraitCount = 0;
    let badgeCount = 0;

    for (const char of CHARACTERS_1950) {
        const defKey = defaultKeyForChar(char);
        const defImg = loadedPlates.get(defKey) || null;

        const portraitRel = `portraits/${char.slug}.png`;
        writeBoth(portraitRel, composeDossierPortrait(char, defImg, defKey).toBuffer("image/png"));
        portraitCount++;

        const variantFiles = [];
        if (Array.isArray(char.variants)) {
            for (const v of char.variants) {
                const vKey = `${char.slug}-${v.id}`;
                const vImg = loadedPlates.get(vKey) || null;
                const vRel = `portraits/${vKey}.png`;
                writeBoth(vRel, composeDossierPortrait(char, vImg, vKey, v).toBuffer("image/png"));
                variantFiles.push({
                    id: v.id,
                    label: v.label,
                    subtitle: v.subtitle,
                    file: vRel,
                    sprite: v.sprite
                });
                portraitCount++;
            }
        }

        const badges = {};
        for (const st of RADIO_STATES) {
            const bRel = `badges/${char.slug}-${st.id}.png`;
            writeBoth(bRel, composeRadioBadge(char, defImg, defKey, st).toBuffer("image/png"));
            badges[st.id] = bRel;
            badgeCount++;
        }

        manifestChars.push({
            id: char.id,
            slug: char.slug,
            name: char.name,
            shortName: char.shortName,
            role: char.role,
            faction: char.faction,
            callsign: char.callsign,
            missions: char.missions,
            landmark: char.landmark,
            propSummary: char.propSummary,
            voiceNote: char.voiceNote,
            unnamed: char.unnamed,
            onMap: char.onMap,
            medicalPaleBlue: char.medicalPaleBlue,
            quote: char.portrait.quote,
            portrait: portraitRel,
            variants: variantFiles,
            badges,
            sprites: char.sprites
        });
    }

    const countsByFaction = { UNCC: 0, NALF: 0, GEC: 0, CIVIC: 0 };
    for (const c of manifestChars) countsByFaction[c.faction]++;

    const manifest = {
        id: "characters-1950",
        row: "GV31",
        era: "1947-1956",
        portraitSource: "painted-jpg",
        paintedKeyCount: requiredKeys.length,
        characterCount: manifestChars.length,
        portraitCount,
        badgeCount,
        onMapSpriteCount: ON_MAP_CHARACTER_SPRITE_SPECS.length,
        countsByFaction,
        radioStates: RADIO_STATES,
        factions: FACTIONS_META,
        medicalRule: "Pale-blue armband and lamp only; zero red-cross or red-crescent emblems.",
        reducedMotionSafe: true,
        characters: manifestChars
    };

    writeBoth("manifest.json", Buffer.from(JSON.stringify(manifest, null, 2) + "\n", "utf8"));

    console.log(
        `Composited GV31 painted dossiers: ${manifestChars.length} characters (${countsByFaction.UNCC} UNCC, `
        + `${countsByFaction.NALF} NALF, ${countsByFaction.GEC} GEC, ${countsByFaction.CIVIC} CIVIC), `
        + `${portraitCount} portraits, ${badgeCount} radio badges `
        + `(${loadedPlates.size}/${requiredKeys.length} painted plates loaded).`
    );
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
