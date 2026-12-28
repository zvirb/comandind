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
