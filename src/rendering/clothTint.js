/**
 * Pure 2-channel non-military civilian garment-tint helper (GV30).
 *
 * Uses `sheet.cloth.png` (R = upper garment, G = lower garment + headwear).
 * Skin, hair, boots, trade props, and pale-blue medical armbands have R=0, G=0
 * and are left byte-identical. Completely separate from military `.team.png` masks.
 */

export const REGIONAL_CLOTH_PALETTES = Object.freeze({
    desert: Object.freeze([
        Object.freeze({ name: "Linen & Ochre", upper: "#D8C6A2", lower: "#6E5842" }),
        Object.freeze({ name: "Indigo & Sand", upper: "#3E5D72", lower: "#C8B89A" }),
        Object.freeze({ name: "Terracotta & Clay", upper: "#9B523E", lower: "#5B4D42" }),
        Object.freeze({ name: "Olive & Flax", upper: "#6B6F52", lower: "#D2C4A8" })
    ]),
    temperate: Object.freeze([
        Object.freeze({ name: "Wool & Slate", upper: "#6B6458", lower: "#3E434A" }),
        Object.freeze({ name: "Harbour Blue & Brown", upper: "#445A6E", lower: "#584D42" }),
        Object.freeze({ name: "Burgundy & Charcoal", upper: "#764246", lower: "#42464A" }),
        Object.freeze({ name: "Moss & Tweed", upper: "#4D6856", lower: "#5A5246" })
    ]),
    winter: Object.freeze([
        Object.freeze({ name: "Greatcoat Slate", upper: "#424952", lower: "#32373E" }),
        Object.freeze({ name: "Peat & Pewter", upper: "#5B4E42", lower: "#484F58" }),
        Object.freeze({ name: "Pine & Bark", upper: "#425648", lower: "#3A342E" }),
        Object.freeze({ name: "Plum & Iron", upper: "#5E3E44", lower: "#454B52" })
    ]),
    wetland: Object.freeze([
        Object.freeze({ name: "Reed & Peat", upper: "#8A8262", lower: "#4C4535" }),
        Object.freeze({ name: "Oilskin Green", upper: "#52664B", lower: "#453E32" }),
        Object.freeze({ name: "Mudcloth & Teal", upper: "#8E6F4E", lower: "#3D4C4A" }),
        Object.freeze({ name: "River Grey & Khaki", upper: "#586868", lower: "#6E6048" })
    ])
});

export function hexToRgb(hex) {
    const clean = String(hex).replace("#", "");
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Apply 2-channel cloth tinting directly to an RGBA buffer copy.
 * Pixels where `mask.R === 0 && mask.G === 0` remain byte-identical.
 */
export function applyClothTintPixels(baseRgba, maskRgba, upperHex, lowerHex) {
    const out = new Uint8ClampedArray(baseRgba);
    const [ur, ug, ub] = Array.isArray(upperHex) ? upperHex : hexToRgb(upperHex);
    const [lr, lg, lb] = Array.isArray(lowerHex) ? lowerHex : hexToRgb(lowerHex);
    for (let i = 0; i < out.length; i += 4) {
        if (out[i + 3] === 0) continue;
        const mr = maskRgba[i];
        const mg = maskRgba[i + 1];
        if (mr === 0 && mg === 0) continue;
        const isUpper = mr >= mg;
        const tr = isUpper ? ur : lr;
        const tg = isUpper ? ug : lg;
        const tb = isUpper ? ub : lb;
        // Preserve shading luminance from the lit HD render while applying regional cloth dye
        const lum = Math.max(0.28, (0.299 * out[i] + 0.587 * out[i + 1] + 0.114 * out[i + 2]) / 200);
        out[i] = Math.min(255, Math.round(tr * lum));
        out[i + 1] = Math.min(255, Math.round(tg * lum));
        out[i + 2] = Math.min(255, Math.round(tb * lum));
    }
    return out;
}
