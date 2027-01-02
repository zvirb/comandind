/**
 * Pure-ESM procedural civilian house recipes, period paint palettes, deterministic
 * generator, validator and small-silhouette deduplication helpers (CV32).
 *
 * Safe to import in both Node/Jest (no DOM/WebGL) and the Three.js browser
 * render harness at `/hd/civilian-recipes.mjs`.
 *
 * Rules:
 *   - Recipes only allow shapes/roofs that belong to their place and era
 *     (e.g. no stepped or curved gables in the desert; no domes on European brick terraces).
 *   - Period paint palettes use muted real-world colours of the era — never team colours.
 *   - Readable gameplay signifiers (`fixedParts`: `policeLamp`, `doctorDoor`) NEVER come
 *     from random chance; they must be passed explicitly via `overrides.fixedParts`.
 */

export const ROOF_TYPES = Object.freeze([
    "flat-edge",
    "gable-street",
    "gable-side",
    "hipped",
    "mansard",
    "stepped-gable",
    "curved-gable",
    "dome"
]);

export const FRONT_TYPES = Object.freeze([
    "plain",
    "steps",
    "bay-window",
    "balcony",
    "shop"
]);

export const ROOF_EXTRAS = Object.freeze([
    "none",
    "vents",
    "water-tank",
    "washing-line",
    "dormer"
]);

export const ALLOWED_FIXED_PARTS = Object.freeze(["policeLamp", "doctorDoor"]);

/**
 * Period-authentic muted paint palettes per kit for the 2-channel paint mask (M43):
 *   - Red mask channel: walls
 *   - Green mask channel: doors, shutters and awnings
 * Never uses bright team colours (`#3b82f6`, `#ef4444`, `#eab308`, `#00ff00`).
 */
export const KIT_PAINT_PALETTES = Object.freeze({
    "coastal-stone": Object.freeze({
        walls: Object.freeze(["#DFD5C3", "#D2B893", "#C7A782", "#CBC5B8", "#D4BFA8", "#BAC0BA"]),
        trim: Object.freeze(["#4A7B80", "#6B7C59", "#8E5E44", "#556878", "#8B7448", "#5E4836"])
    }),
    "european-brick": Object.freeze({
        walls: Object.freeze(["#8E5443", "#7F4D3E", "#A16E52", "#B5A894", "#9C7A68", "#756558"]),
        trim: Object.freeze(["#3B5241", "#3D4C5A", "#684136", "#58524B", "#4F5A45", "#4E3A2D"])
    }),
    "plain-concrete": Object.freeze({
        walls: Object.freeze(["#9B9A93", "#8E908B", "#ABA494", "#8B877E", "#A0988C", "#838A89"]),
        trim: Object.freeze(["#555C60", "#645B51", "#4C5852", "#6A5448", "#515A64", "#474A4C"])
    }),
    "white-composite": Object.freeze({
        walls: Object.freeze(["#DDE2E6", "#CFD5DA", "#D8D6CE", "#CBD3D8", "#D5DCE0", "#C7CDD2"]),
        trim: Object.freeze(["#566470", "#606B66", "#6D625A", "#4C5B66", "#646B72", "#525860"])
    })
});

export const HOUSE_RECIPES = Object.freeze({
    "terrace-brick": Object.freeze({
        id: "terrace-brick",
        label: "European Brick Terrace",
        kitId: "european-brick",
        era: "1950s",
        widthTiles: Object.freeze([1]),
        depthTiles: Object.freeze([1]),
        floors: Object.freeze([
            { value: 2, weight: 45 },
            { value: 3, weight: 55 }
        ]),
        roofs: Object.freeze([
            { value: "gable-street", weight: 20 },
            { value: "gable-side", weight: 18 },
            { value: "hipped", weight: 16 },
            { value: "mansard", weight: 16 },
            { value: "stepped-gable", weight: 16 },
            { value: "curved-gable", weight: 14 }
        ]),
        fronts: Object.freeze([
            { value: "plain", weight: 20 },
            { value: "steps", weight: 22 },
            { value: "bay-window", weight: 22 },
            { value: "balcony", weight: 18 },
            { value: "shop", weight: 18 }
        ]),
        windowStyles: Object.freeze(["shuttered", "sash", "casement"]),
        shutterChance: 0.72,
        chimneySides: Object.freeze(["left", "right", "none"]),
        roofExtras: Object.freeze([
            { value: "none", weight: 30 },
            { value: "vents", weight: 30 },
            { value: "dormer", weight: 40 }
        ]),
        wearRange: Object.freeze([0.1, 0.7])
    }),
    "desert-house": Object.freeze({
        id: "desert-house",
        label: "Desert Coast House",
        kitId: "coastal-stone",
        era: "1950s",
        widthTiles: Object.freeze([1]),
        depthTiles: Object.freeze([1]),
        floors: Object.freeze([
            { value: 1, weight: 55 },
            { value: 2, weight: 45 }
        ]),
        // Explicitly no stepped gable, curved gable, or mansard in the desert
        roofs: Object.freeze([
            { value: "flat-edge", weight: 70 },
            { value: "dome", weight: 30 }
        ]),
        fronts: Object.freeze([
            { value: "plain", weight: 28 },
            { value: "steps", weight: 26 },
            { value: "balcony", weight: 24 },
            { value: "shop", weight: 22 }
        ]),
        windowStyles: Object.freeze(["shuttered", "casement"]),
        shutterChance: 0.85,
        chimneySides: Object.freeze(["none", "left", "right"]),
        roofExtras: Object.freeze([
            { value: "none", weight: 20 },
            { value: "vents", weight: 26 },
            { value: "water-tank", weight: 26 },
            { value: "washing-line", weight: 28 }
        ]),
        massings: Object.freeze(["full", "terrace-left", "terrace-right", "narrow"]),
        wearRange: Object.freeze([0.15, 0.8])
    }),
    "concrete-block": Object.freeze({
        id: "concrete-block",
        label: "Plain Concrete Block",
        kitId: "plain-concrete",
        era: "1950s",
        widthTiles: Object.freeze([1]),
        depthTiles: Object.freeze([1]),
        floors: Object.freeze([
            { value: 2, weight: 35 },
            { value: 3, weight: 45 },
            { value: 4, weight: 20 }
        ]),
        roofs: Object.freeze([
            { value: "flat-edge", weight: 50 },
            { value: "hipped", weight: 25 },
            { value: "mansard", weight: 25 }
        ]),
        fronts: Object.freeze([
            { value: "plain", weight: 30 },
            { value: "steps", weight: 22 },
            { value: "balcony", weight: 26 },
            { value: "shop", weight: 22 }
        ]),
        windowStyles: Object.freeze(["casement", "recessed"]),
        shutterChance: 0.35,
        chimneySides: Object.freeze(["left", "right", "none"]),
        roofExtras: Object.freeze([
            { value: "none", weight: 30 },
            { value: "vents", weight: 40 },
            { value: "water-tank", weight: 30 }
        ]),
        wearRange: Object.freeze([0.15, 0.75])
    }),
    "composite-home": Object.freeze({
        id: "composite-home",
        label: "2050 White Composite Home",
        kitId: "white-composite",
        era: "2050",
        widthTiles: Object.freeze([1]),
        depthTiles: Object.freeze([1]),
        floors: Object.freeze([
            { value: 1, weight: 35 },
            { value: 2, weight: 45 },
            { value: 3, weight: 20 }
        ]),
        roofs: Object.freeze([
            { value: "flat-edge", weight: 65 },
            { value: "hipped", weight: 35 }
        ]),
        fronts: Object.freeze([
            { value: "plain", weight: 40 },
            { value: "balcony", weight: 35 },
            { value: "shop", weight: 25 }
        ]),
        windowStyles: Object.freeze(["recessed"]),
        shutterChance: 0.0,
        chimneySides: Object.freeze(["none"]),
        roofExtras: Object.freeze([
            { value: "none", weight: 45 },
            { value: "vents", weight: 55 }
        ]),
        wearRange: Object.freeze([0.05, 0.35])
    })
});

export const HOUSE_RECIPE_IDS = Object.freeze(Object.keys(HOUSE_RECIPES));

/** Deterministic mulberry32 PRNG. */
export function createSeededRng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function pickWeighted(rng, entries) {
    const total = entries.reduce((sum, e) => sum + e.weight, 0);
    let r = rng() * total;
    for (const e of entries) {
        r -= e.weight;
        if (r <= 0) return e.value;
    }
    return entries[entries.length - 1].value;
}

function pickOne(rng, list) {
    return list[Math.floor(rng() * list.length) % list.length];
}

function allowedValues(entries) {
    return entries.map((e) => (typeof e === "object" && e !== null ? e.value : e));
}

/**
 * Generate a deterministic house spec from a recipe and seed.
 * Gameplay-readable `fixedParts` (`policeLamp`, `doctorDoor`) are NEVER chosen randomly.
 */
export function generateHouseSpec(recipeId, seed, overrides = {}) {
    const recipe = HOUSE_RECIPES[recipeId];
    if (!recipe) {
        throw new Error(`Unknown house recipe: ${recipeId} (known: ${HOUSE_RECIPE_IDS.join(", ")})`);
    }
    const rng = createSeededRng(seed);
    const [minWear, maxWear] = recipe.wearRange;

    const spec = {
        recipeId: recipe.id,
        seed: seed >>> 0,
        kitId: recipe.kitId,
        era: recipe.era,
        widthTiles: pickOne(rng, recipe.widthTiles),
        depthTiles: pickOne(rng, recipe.depthTiles),
        floors: pickWeighted(rng, recipe.floors),
        roof: pickWeighted(rng, recipe.roofs),
        front: pickWeighted(rng, recipe.fronts),
        doorSide: rng() < 0.5 ? "left" : "right",
        windowStyle: pickOne(rng, recipe.windowStyles),
        hasShutters: rng() < recipe.shutterChance,
        chimneySide: pickOne(rng, recipe.chimneySides),
        roofExtra: pickWeighted(rng, recipe.roofExtras),
        massing: recipe.massings ? pickOne(rng, recipe.massings) : "full",
        awningVariant: Math.floor(rng() * 3),
        wear: Number((minWear + rng() * (maxWear - minWear)).toFixed(2)),
        fixedParts: Object.freeze({})
    };

    if (overrides && typeof overrides === "object") {
        const { fixedParts, ...rest } = overrides;
        Object.assign(spec, rest);
        if (fixedParts && typeof fixedParts === "object") {
            const clean = {};
            for (const key of ALLOWED_FIXED_PARTS) {
                if (fixedParts[key]) clean[key] = true;
            }
            spec.fixedParts = Object.freeze(clean);
        }
    }

    return spec;
}

/** Validate that a house spec uses only choices permitted by its recipe. */
export function validateHouseSpec(spec, recipeId = spec?.recipeId) {
    const errors = [];
    const recipe = HOUSE_RECIPES[recipeId];
    if (!recipe) {
        return { valid: false, errors: [`Unknown recipe: ${recipeId}`] };
    }
    if (!spec || typeof spec !== "object") {
        return { valid: false, errors: ["Spec must be an object"] };
    }
    if (spec.kitId !== recipe.kitId) {
        errors.push(`kitId "${spec.kitId}" does not match recipe kit "${recipe.kitId}"`);
    }
    if (!recipe.widthTiles.includes(spec.widthTiles)) {
        errors.push(`widthTiles ${spec.widthTiles} not allowed by ${recipeId}`);
    }
    if (!recipe.depthTiles.includes(spec.depthTiles)) {
        errors.push(`depthTiles ${spec.depthTiles} not allowed by ${recipeId}`);
    }
    if (!allowedValues(recipe.floors).includes(spec.floors)) {
        errors.push(`floors ${spec.floors} not allowed by ${recipeId}`);
    }
    if (!allowedValues(recipe.roofs).includes(spec.roof)) {
        errors.push(`roof "${spec.roof}" not allowed by ${recipeId}`);
    }
    if (!allowedValues(recipe.fronts).includes(spec.front)) {
        errors.push(`front "${spec.front}" not allowed by ${recipeId}`);
    }
    if (!["left", "right"].includes(spec.doorSide)) {
        errors.push(`doorSide "${spec.doorSide}" must be "left" or "right"`);
    }
    if (!recipe.windowStyles.includes(spec.windowStyle)) {
        errors.push(`windowStyle "${spec.windowStyle}" not allowed by ${recipeId}`);
    }
    if (!recipe.chimneySides.includes(spec.chimneySide)) {
        errors.push(`chimneySide "${spec.chimneySide}" not allowed by ${recipeId}`);
    }
    if (!allowedValues(recipe.roofExtras).includes(spec.roofExtra)) {
        errors.push(`roofExtra "${spec.roofExtra}" not allowed by ${recipeId}`);
    }
    if (typeof spec.wear !== "number" || spec.wear < 0 || spec.wear > 1) {
        errors.push(`wear ${spec.wear} must be a number in [0, 1]`);
    }
    if (spec.fixedParts && typeof spec.fixedParts === "object") {
        for (const k of Object.keys(spec.fixedParts)) {
            if (!ALLOWED_FIXED_PARTS.includes(k)) {
                errors.push(`unknown fixedPart "${k}"`);
            }
        }
    }
    return { valid: errors.length === 0, errors };
}

/**
 * Compare two small solid-black silhouette masks (alpha or binary 0..255 arrays).
 * Returns `{ iou, diffRatio, tooAlike }` where `tooAlike = diffRatio < 0.06 || iou > 0.92`.
 */
export function compareSilhouetteMasks(maskA, maskB, { threshold = 128, maxIou = 0.92, minDiffRatio = 0.06 } = {}) {
    if (!maskA || !maskB || maskA.length !== maskB.length || maskA.length === 0) {
        return { iou: 0, diffRatio: 1, tooAlike: false };
    }
    let inter = 0;
    let union = 0;
    let diff = 0;
    for (let i = 0; i < maskA.length; i++) {
        const a = maskA[i] >= threshold;
        const b = maskB[i] >= threshold;
        if (a && b) inter++;
        if (a || b) union++;
        if (a !== b) diff++;
    }
    const iou = union === 0 ? 1 : inter / union;
    const diffRatio = diff / maskA.length;
    return {
        iou: Number(iou.toFixed(4)),
        diffRatio: Number(diffRatio.toFixed(4)),
        tooAlike: diffRatio < minDiffRatio || iou > maxIou
    };
}

/** Structural feature distance between two house specs (0 = identical, 1 = completely different). */
export function specSignatureDistance(a, b) {
    let score = 0;
    if (a.floors !== b.floors) score += 0.30;
    if (a.roof !== b.roof) score += 0.30;
    if (a.front !== b.front) score += 0.16;
    if (a.doorSide !== b.doorSide) score += 0.06;
    if (a.roofExtra !== b.roofExtra) score += 0.10;
    if (a.chimneySide !== b.chimneySide) score += 0.08;
    if ((a.massing || "full") !== (b.massing || "full")) score += 0.16;
    return Number(Math.min(1, score).toFixed(4));
}

/**
 * Pure-JS diversity pre-filter producing `count` distinct house specs for a recipe.
 * (The WebGL renderer additionally compares rendered solid-black silhouettes!)
 */
export function selectDistinctSpecs(recipeId, count = 12, { startSeed = 1, minDistance = 0.24, maxAttempts = 240 } = {}) {
    const selected = [];
    let dropped = 0;
    for (let attempt = 0; attempt < maxAttempts && selected.length < count; attempt++) {
        const seed = startSeed + attempt * 17;
        const candidate = generateHouseSpec(recipeId, seed);
        const tooClose = selected.some((kept) => specSignatureDistance(kept, candidate) < minDistance);
        if (tooClose) {
            dropped++;
            continue;
        }
        selected.push(candidate);
    }
    return { specs: selected, dropped };
}

/* -------------------------------------------------------------------------- */
/* CV33: 1950s terrace row families, street generator, and variation helpers  */
/* -------------------------------------------------------------------------- */

export const TERRACE_ROLES = Object.freeze([
    "middle",
    "end-left",
    "end-right",
    "corner-shop"
]);

export const TERRACE_DEFECTS = Object.freeze([
    "none",
    "bricked-window",
    "repaired-roof"
]);

export const TERRACE_CURTAIN_STYLES = Object.freeze([
    "lace-pair",
    "half-drawn",
    "cafe-curtain",
    "tied-back"
]);

export const TERRACE_SHOP_SIGNS = Object.freeze([
    "BAKERY",
    "GROCER",
    "HABERDASHER",
    "IRONMONGER",
    "TEA & COFFEE",
    "DAIRY",
    "TAILOR",
    "BOOKSHOP"
]);

/**
 * Muted 1947-1956 European period palettes per terrace family (zero team colours).
 * Used for both direct PBR materials and M43 2-channel paint mask tinting.
 */
export const TERRACE_FAMILY_PALETTES = Object.freeze({
    "brick-terrace": Object.freeze({
        walls: Object.freeze(["#A46652", "#965D4B", "#B3745B", "#9E6D5A", "#B88164", "#8E6455"]),
        trim: Object.freeze(["#3B5241", "#3D4C5A", "#684136", "#4F4942", "#4F5A45", "#5B3B31"]),
        roofs: Object.freeze(["#4E5258", "#74473A", "#5D5A57", "#805040"])
    }),
    "plaster-terrace": Object.freeze({
        walls: Object.freeze(["#E6DEC9", "#DDD3BF", "#DECBA8", "#CDD4C8", "#E0D2C0", "#C8C6BC"]),
        trim: Object.freeze(["#2F3C44", "#3E4B3E", "#4A3A33", "#4A5259", "#5C4738", "#35403D"]),
        roofs: Object.freeze(["#4B5158", "#585C62", "#645D57", "#444B52"])
    }),
    "canal-terrace": Object.freeze({
        walls: Object.freeze(["#985E4B", "#6A675F", "#B28162", "#A46956", "#847264", "#C8B8A0"]),
        trim: Object.freeze(["#2E4738", "#EAE4D8", "#374654", "#6B3830", "#4A5645", "#3C3631"]),
        roofs: Object.freeze(["#784434", "#4E5257", "#885340", "#5C544E"])
    }),
    "balcony-terrace": Object.freeze({
        walls: Object.freeze(["#E4DAC6", "#DAD0BC", "#D2C9B6", "#CFC9C0", "#DFD2BC", "#C7C4BC"]),
        trim: Object.freeze(["#31373C", "#424E47", "#4D463E", "#3B4650", "#594A3E", "#2C3338"]),
        roofs: Object.freeze(["#5E666E", "#525A62", "#686E74", "#4A5056"])
    }),
    "alpine-terrace": Object.freeze({
        walls: Object.freeze(["#A4A49E", "#969792", "#B2AFA6", "#9E9C95", "#ACA9A2", "#8E8F8A"]),
        trim: Object.freeze(["#5E4532", "#4B5D47", "#6B4F3A", "#524B42", "#43534C", "#664937"]),
        roofs: Object.freeze(["#54504A", "#645E56", "#4B4843", "#6B6056"])
    })
});

export const TERRACE_FAMILIES = Object.freeze({
    "brick-terrace": Object.freeze({
        id: "brick-terrace",
        label: "Plain Brick Workers' Terrace",
        kitId: "european-brick",
        wallKind: "brick",
        era: "1950s",
        headroomTiles: 2.3,
        floorH: 0.50,
        floors: Object.freeze([2]),
        roofs: Object.freeze(["gable-side"]),
        hasFrontSteps: false,
        hasBalcony: false,
        hasHoistBeam: false,
        hasDeepEaves: false,
        awningColors: Object.freeze(["#365242", "#6D3F35", "#3C4C5C"]),
        wallpaperColors: Object.freeze(["#C9B49D", "#B2BEAF", "#C4A8A1"])
    }),
    "plaster-terrace": Object.freeze({
        id: "plaster-terrace",
        label: "Plastered Town Terrace with Steps & Railings",
        kitId: "european-brick",
        wallKind: "plaster",
        era: "1950s",
        headroomTiles: 2.7,
        floorH: 0.48,
        floors: Object.freeze([3]),
        roofs: Object.freeze(["mansard", "gable-side"]),
        hasFrontSteps: true,
        hasBalcony: false,
        hasHoistBeam: false,
        hasDeepEaves: false,
        awningColors: Object.freeze(["#364954", "#4A5948", "#6B433B"]),
        wallpaperColors: Object.freeze(["#C6C0B0", "#AABAB8", "#C8B69A"])
    }),
    "canal-terrace": Object.freeze({
        id: "canal-terrace",
        label: "Narrow Gabled Canal Houses",
        kitId: "european-brick",
        wallKind: "brick",
        era: "1950s",
        headroomTiles: 2.9,
        floorH: 0.44,
        floors: Object.freeze([3, 4]),
        roofs: Object.freeze(["stepped-gable", "curved-gable", "gable-street"]),
        hasFrontSteps: true,
        hasBalcony: false,
        hasHoistBeam: true,
        hasDeepEaves: false,
        awningColors: Object.freeze(["#2F4D3F", "#6B3A32", "#3B4B59"]),
        wallpaperColors: Object.freeze(["#C8C2B2", "#B5BFC2", "#C9B09E"])
    }),
    "balcony-terrace": Object.freeze({
        id: "balcony-terrace",
        label: "Terrace with Iron Lace Balconies",
        kitId: "european-brick",
        wallKind: "plaster",
        era: "1950s",
        headroomTiles: 2.7,
        floorH: 0.48,
        floors: Object.freeze([3]),
        roofs: Object.freeze(["mansard", "hipped"]),
        hasFrontSteps: false,
        hasBalcony: true,
        hasHoistBeam: false,
        hasDeepEaves: false,
        awningColors: Object.freeze(["#3E4B59", "#693F3A", "#3F5448"]),
        wallpaperColors: Object.freeze(["#CEC4B4", "#B8C0B4", "#C7AEAA"])
    }),
    "alpine-terrace": Object.freeze({
        id: "alpine-terrace",
        label: "Grey Stone Alpine Town Terrace",
        kitId: "european-brick",
        wallKind: "stone",
        era: "1950s",
        headroomTiles: 2.6,
        floorH: 0.48,
        floors: Object.freeze([2, 3]),
        roofs: Object.freeze(["gable-side"]),
        hasFrontSteps: false,
        hasBalcony: false,
        hasHoistBeam: false,
        hasDeepEaves: true,
        awningColors: Object.freeze(["#4B5946", "#6A4435", "#3C4B54"]),
        wallpaperColors: Object.freeze(["#BFB8A8", "#B6B9B0", "#C4B5A2"])
    })
});

export const TERRACE_FAMILY_IDS = Object.freeze(Object.keys(TERRACE_FAMILIES));

/**
 * Built-in 8 canonical sprite presets per family (variants 0..7):
 *   0: middle A (standard, also backs CV12 `n-1950-row-house` for `brick-terrace`)
 *   1: middle B (alternate door/roof/chimney)
 *   2: middle C (neglected wear)
 *   3: middle D (bricked-up window)
 *   4: middle E (repaired roof patch)
 *   5: end-left (outer gable left, flush party wall right)
 *   6: end-right (flush party wall left, outer gable right)
 *   7: corner-shop (ground-floor shopfront with awning & invented sign)
 */
const CANONICAL_TERRACE_VARIANTS = Object.freeze([
    { role: "middle", doorSide: "left", defect: "none", neglected: false },
    { role: "middle", doorSide: "right", defect: "none", neglected: false },
    { role: "middle", doorSide: "left", defect: "none", neglected: true },
    { role: "middle", doorSide: "right", defect: "bricked-window", neglected: true },
    { role: "middle", doorSide: "left", defect: "repaired-roof", neglected: false },
    { role: "end-left", doorSide: "right", defect: "none", neglected: false },
    { role: "end-right", doorSide: "left", defect: "none", neglected: false },
    { role: "corner-shop", doorSide: "right", defect: "none", neglected: false }
]);

/**
 * Generate a deterministic terrace row house spec for a family, variant/seed,
 * and optional overrides (`role`, `defect`, `slopeStep`, `snow`, etc.).
 */
export function generateTerraceHouseSpec(familyId, seed = 1, overrides = {}) {
    const family = TERRACE_FAMILIES[familyId];
    if (!family) {
        throw new Error(`Unknown terrace family: ${familyId} (known: ${TERRACE_FAMILY_IDS.join(", ")})`);
    }
    const palette = TERRACE_FAMILY_PALETTES[familyId];
    const familyOffset = TERRACE_FAMILY_IDS.indexOf(familyId) * 97;
    const effectiveSeed = ((seed >>> 0) + familyOffset + 33) >>> 0;
    const rng = createSeededRng(effectiveSeed);

    const variantIdx = Number.isInteger(overrides.variantIndex)
        ? ((overrides.variantIndex % CANONICAL_TERRACE_VARIANTS.length) + CANONICAL_TERRACE_VARIANTS.length) % CANONICAL_TERRACE_VARIANTS.length
        : null;
    const preset = variantIdx !== null ? CANONICAL_TERRACE_VARIANTS[variantIdx] : null;

    const floors = family.floors.length === 1
        ? family.floors[0]
        : (variantIdx !== null ? family.floors[variantIdx % family.floors.length] : pickOne(rng, family.floors));
    const roof = family.roofs.length === 1
        ? family.roofs[0]
        : (variantIdx !== null ? family.roofs[variantIdx % family.roofs.length] : pickOne(rng, family.roofs));
    const paintWallHex = variantIdx !== null
        ? palette.walls[variantIdx % palette.walls.length]
        : pickOne(rng, palette.walls);
    const paintTrimHex = variantIdx !== null
        ? palette.trim[variantIdx % palette.trim.length]
        : pickOne(rng, palette.trim);
    const roofHex = variantIdx !== null
        ? palette.roofs[variantIdx % palette.roofs.length]
        : pickOne(rng, palette.roofs);
    const chimneyPotCount = variantIdx !== null ? 1 + (variantIdx % 3) : 1 + Math.floor(rng() * 3);
    const curtainStyle = variantIdx !== null
        ? TERRACE_CURTAIN_STYLES[variantIdx % TERRACE_CURTAIN_STYLES.length]
        : pickOne(rng, TERRACE_CURTAIN_STYLES);

    const neglected = preset ? preset.neglected : rng() < 0.22;
    const defectRoll = rng();
    const defect = preset
        ? preset.defect
        : (defectRoll < 0.05 ? "bricked-window" : defectRoll < 0.10 ? "repaired-roof" : "none");
    const role = preset ? preset.role : "middle";
    const doorSide = preset ? preset.doorSide : (rng() < 0.5 ? "left" : "right");

    const spec = {
        familyId: family.id,
        kitId: family.kitId,
        wallKind: family.wallKind,
        era: family.era,
        seed: effectiveSeed,
        variantIndex: variantIdx,
        role,
        widthTiles: 1,
        depthTiles: 2,
        floors,
        floorH: family.floorH,
        roof,
        doorSide,
        chimneySide: doorSide === "left" ? "right" : "left",
        chimneyPotCount,
        curtainStyle,
        paintWallHex,
        paintTrimHex,
        roofHex,
        awningColor: pickOne(rng, family.awningColors),
        shopSign: pickOne(rng, TERRACE_SHOP_SIGNS),
        wallpaperColor: pickOne(rng, family.wallpaperColors),
        hasFrontSteps: family.hasFrontSteps,
        hasBalcony: family.hasBalcony,
        hasHoistBeam: family.hasHoistBeam,
        hasDeepEaves: family.hasDeepEaves,
        hasShutters: familyId === "alpine-terrace" || familyId === "balcony-terrace" || rng() < 0.45,
        hasDormer: (roof === "mansard" || roof === "gable-side") && (variantIdx !== null ? variantIdx % 2 === 1 : rng() < 0.35),
        neglected,
        wear: neglected ? Number((0.60 + rng() * 0.28).toFixed(2)) : Number((0.12 + rng() * 0.28).toFixed(2)),
        defect,
        slopeStep: 0,
        snow: false,
        fixedParts: Object.freeze({})
    };

    if (overrides && typeof overrides === "object") {
        const { fixedParts: _ignored, variantIndex: _vi, ...rest } = overrides;
        Object.assign(spec, rest);
    }

    return spec;
}

function terraceNeighborEqual(a, b) {
    return a.role === b.role
        && a.paintWallHex === b.paintWallHex
        && a.paintTrimHex === b.paintTrimHex
        && a.doorSide === b.doorSide
        && a.roof === b.roof
        && a.curtainStyle === b.curtainStyle
        && a.chimneyPotCount === b.chimneyPotCount
        && a.defect === b.defect;
}

/**
 * Generate a full street of `count` (4..24+) terrace houses for a family.
 * Enforces:
 *   - end-left cap at index 0, end-right cap at last index (or corner-shop on corners/blocks)
 *   - contiguous flush middle houses between caps
 *   - ~1-in-10 defect rate (`bricked-window` or `repaired-roof`)
 *   - NO TWO EQUAL NEIGHBOURS along the entire street
 *   - optional half-floor `slopeStep` stepping (`sloped: true`)
 */
export function generateTerraceStreetSpecs(familyId, count = 24, { seed = 1001, sloped = false, snow = false } = {}) {
    const family = TERRACE_FAMILIES[familyId];
    if (!family) throw new Error(`Unknown terrace family: ${familyId}`);
    const palette = TERRACE_FAMILY_PALETTES[familyId];
    const street = [];
    const midCount = Math.max(4, count);

    for (let i = 0; i < midCount; i++) {
        let role = "middle";
        if (i === 0) role = "end-left";
        else if (i === midCount - 1) role = "corner-shop";
        else if (i === Math.floor(midCount / 2) - 1 && midCount >= 12) role = "end-right";
        else if (i === Math.floor(midCount / 2) && midCount >= 12) role = "end-left";

        // Guarantee roughly 1 in 10 houses has a bricked-up window or repaired roof
        let defect = "none";
        if (i % 10 === 3) defect = "bricked-window";
        else if (i % 10 === 8) defect = "repaired-roof";

        const neglected = i % 5 === 2;
        const slopeStep = sloped ? Math.floor((midCount - 1 - i) / 3) : 0;

        let spec = generateTerraceHouseSpec(familyId, seed + i * 31, {
            role,
            defect,
            neglected,
            wear: neglected ? 0.68 : 0.18 + ((i * 7) % 5) * 0.05,
            slopeStep,
            snow,
            doorSide: i % 2 === 0 ? "left" : "right",
            paintWallHex: palette.walls[(i + Math.floor(i / palette.walls.length)) % palette.walls.length],
            paintTrimHex: palette.trim[(i * 2 + 1) % palette.trim.length],
            roofHex: palette.roofs[i % palette.roofs.length],
            chimneyPotCount: 1 + (i % 3),
            curtainStyle: TERRACE_CURTAIN_STYLES[i % TERRACE_CURTAIN_STYLES.length],
            shopSign: TERRACE_SHOP_SIGNS[i % TERRACE_SHOP_SIGNS.length]
        });

        // Guarantee neighbours never match identically
        if (street.length > 0 && terraceNeighborEqual(street[street.length - 1], spec)) {
            const prev = street[street.length - 1];
            spec = {
                ...spec,
                paintWallHex: palette.walls[(palette.walls.indexOf(prev.paintWallHex) + 1) % palette.walls.length],
                doorSide: prev.doorSide === "left" ? "right" : "left"
            };
        }
        street.push(spec);
    }

    return street;
}
