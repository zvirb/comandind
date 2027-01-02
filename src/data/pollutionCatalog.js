/**
 * GV28 — Single source of truth catalog for PL01–PL12 pollution & cleanup sprites.
 *
 * Every subject ships BOTH a `polluted` state and a `clean` state side-by-side.
 * `n-poll-trees-decline` additionally defines the 3-step leaf/wood decline (`step1`, `step2`, `step3`)
 * alongside its `clean` state.
 *
 * Strictly 1950s period look, Cherenkovite-canon safe, NO blood, NO suffering children,
 * NO mutants, NO walking machines. Great smog overlay peak alpha strictly <= 0.60 (DS16 §5).
 * Pure data & helpers: zero DOM, zero PIXI, safe in Node/Jest/browsers.
 */

export const GV28_CATEGORIES = Object.freeze([
    Object.freeze({
        id: "people",
        label: "People",
        ref: "PL02–PL03",
        summary: "1950s adults wearing masks, coughing into handkerchiefs, and bracing a hand on the wall (restrained, zero blood, no suffering children).",
        sprites: Object.freeze(["n-poll-masked-walker", "n-poll-coughing-adult", "n-poll-hand-on-wall"])
    }),
    Object.freeze({
        id: "town",
        label: "Town Life & Evacuation",
        ref: "PL02 / PL04",
        summary: "Soot-grey washing on a line, bolted shutters, a full adult waiting room, and a calm family relocating with suitcases.",
        sprites: Object.freeze(["n-poll-washing-line", "n-poll-shutters", "n-poll-waiting-room", "n-poll-family-suitcases"])
    }),
    Object.freeze({
        id: "cleanup",
        label: "Cleanup & Monitoring",
        ref: "PL05 / PL09",
        summary: "Industrial baghouse filters, tall chimney with scrubber collar, air measuring post, and council inspector with sample case.",
        sprites: Object.freeze(["n-poll-filter-unit", "n-poll-tall-chimney", "n-poll-measuring-post", "n-poll-inspector"])
    }),
    Object.freeze({
        id: "nature",
        label: "Nature & Wear",
        ref: "PL06 / PL07",
        summary: "Deciduous trees in three decline steps (browning, thinning, bare deadened), acid-worn stone figure, and rust on parked 1950s vehicles.",
        sprites: Object.freeze(["n-poll-trees-decline", "n-poll-stone-figure", "n-poll-parked-vehicle-rust"])
    }),
    Object.freeze({
        id: "water",
        label: "Water & Coast",
        ref: "PL06 / PL07 / PL09",
        summary: "Coloured rivers, iridescent oil slicks, washed-up silver fish (no blood), moored floating containment barriers, and adult beach cleanup.",
        sprites: Object.freeze(["n-poll-coloured-river", "n-poll-oil-slick", "n-poll-dead-fish", "n-poll-floating-barrier", "n-poll-beach-cleanup"])
    }),
    Object.freeze({
        id: "atmosphere",
        label: "Atmosphere",
        ref: "PL10",
        summary: "Yellow-black 1950s London Great Smog overlay (capped <= 0.60 alpha per DS16 §5) paired with a clear sunlit air state.",
        sprites: Object.freeze(["n-poll-great-smog"])
    })
]);

export const GV28_SPRITES = Object.freeze([
    // ── People (adults only, no blood, no suffering children) ──
    Object.freeze({
        id: "n-poll-masked-walker",
        ref: "PL02",
        category: "people",
        label: "Masked Adult Walker",
        pollutedLabel: "Cloth mask in haze",
        cleanLabel: "Unmasked fresh stride",
        ground: "temperate",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.86]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 4, fps: 6, loop: true }),
            clean: Object.freeze({ frames: 4, fps: 6, loop: true })
        })
    }),
    Object.freeze({
        id: "n-poll-coughing-adult",
        ref: "PL03",
        category: "people",
        label: "Coughing Adult",
        pollutedLabel: "Handkerchief over mouth",
        cleanLabel: "Breathing easy upright",
        ground: "temperate",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.86]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 4, fps: 5, loop: true }),
            clean: Object.freeze({ frames: 4, fps: 4, loop: true })
        })
    }),
    Object.freeze({
        id: "n-poll-hand-on-wall",
        ref: "PL02",
        category: "people",
        label: "Adult With Hand on Wall",
        pollutedLabel: "Steadying by soot wall",
        cleanLabel: "Easy pause by clean wall",
        ground: "temperate",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.86]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 4, fps: 4, loop: true }),
            clean: Object.freeze({ frames: 4, fps: 4, loop: true })
        })
    }),

    // ── Town life & evacuation ──
    Object.freeze({
        id: "n-poll-washing-line",
        ref: "PL02",
        category: "town",
        label: "Washing Line",
        pollutedLabel: "Grey soot-stained linen",
        cleanLabel: "Crisp white & pastel",
        ground: "temperate",
        size: Object.freeze([64, 48]),
        anchor: Object.freeze([0.5, 0.86]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 4, fps: 4, loop: true }),
            clean: Object.freeze({ frames: 4, fps: 5, loop: true })
        })
    }),
    Object.freeze({
        id: "n-poll-shutters",
        ref: "PL02",
        category: "town",
        label: "House Shutters",
        pollutedLabel: "Closed & soot-streaked",
        cleanLabel: "Open with sunlit box",
        ground: "temperate",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.86]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 2, fps: 2, loop: true }),
            clean: Object.freeze({ frames: 2, fps: 2, loop: true })
        })
    }),
    Object.freeze({
        id: "n-poll-waiting-room",
        ref: "PL02",
        category: "town",
        label: "Waiting Room (Adults)",
        pollutedLabel: "Full clinic bench, haze",
        cleanLabel: "Calm airy room, bright",
        ground: "dark",
        size: Object.freeze([96, 64]),
        anchor: Object.freeze([0.5, 0.82]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 4, fps: 3, loop: true }),
            clean: Object.freeze({ frames: 4, fps: 3, loop: true })
        })
    }),
    Object.freeze({
        id: "n-poll-family-suitcases",
        ref: "PL04",
        category: "town",
        label: "Family With Suitcases",
        pollutedLabel: "Calm exit in light haze",
        cleanLabel: "Bright return home",
        ground: "temperate",
        size: Object.freeze([64, 48]),
        anchor: Object.freeze([0.5, 0.86]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 4, fps: 5, loop: true }),
            clean: Object.freeze({ frames: 4, fps: 5, loop: true })
        })
    }),

    // ── Cleanup & monitoring ──
    Object.freeze({
        id: "n-poll-filter-unit",
        ref: "PL09",
        category: "cleanup",
        label: "Industrial Filter Unit",
        pollutedLabel: "Clogged soot louvers",
        cleanLabel: "Fresh filter & green dial",
        ground: "temperate",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.82]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 4, fps: 4, loop: true }),
            clean: Object.freeze({ frames: 4, fps: 4, loop: true })
        })
    }),
    Object.freeze({
        id: "n-poll-tall-chimney",
        ref: "PL09",
        category: "cleanup",
        label: "Tall Chimney",
        pollutedLabel: "Heavy coal soot plume",
        cleanLabel: "Scrubbed white vapour",
        ground: "temperate",
        size: Object.freeze([64, 96]),
        anchor: Object.freeze([0.5, 0.90]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 6, fps: 5, loop: true }),
            clean: Object.freeze({ frames: 6, fps: 5, loop: true })
        })
    }),
    Object.freeze({
        id: "n-poll-measuring-post",
        ref: "PL05",
        category: "cleanup",
        label: "Air Measuring Post",
        pollutedLabel: "Amber-red alert dial",
        cleanLabel: "Green clear reading",
        ground: "temperate",
        size: Object.freeze([48, 64]),
        anchor: Object.freeze([0.5, 0.88]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 4, fps: 4, loop: true }),
            clean: Object.freeze({ frames: 4, fps: 3, loop: true })
        })
    }),
    Object.freeze({
        id: "n-poll-inspector",
        ref: "PL05",
        category: "cleanup",
        label: "Inspector With Case",
        pollutedLabel: "Sampling soot reading",
        cleanLabel: "Clean check sign-off",
        ground: "temperate",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.86]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 4, fps: 4, loop: true }),
            clean: Object.freeze({ frames: 4, fps: 4, loop: true })
        })
    }),

    // ── Nature & wear (3-step tree decline + clean) ──
    Object.freeze({
        id: "n-poll-trees-decline",
        ref: "PL06",
        category: "nature",
        label: "Woods Decline (3 Steps)",
        pollutedLabel: "Step 3: Bare deadened",
        cleanLabel: "Healthy green canopy",
        ground: "temperate",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.86]),
        pollutedAnim: "step3",
        cleanAnim: "clean",
        progressionAnims: Object.freeze([
            Object.freeze({ name: "clean", label: "Clean" }),
            Object.freeze({ name: "step1", label: "Step 1: Brown" }),
            Object.freeze({ name: "step2", label: "Step 2: Thin" }),
            Object.freeze({ name: "step3", label: "Step 3: Bare" })
        ]),
        animations: Object.freeze({
            clean: Object.freeze({ frames: 2, fps: 2, loop: true }),
            step1: Object.freeze({ frames: 2, fps: 2, loop: true }),
            step2: Object.freeze({ frames: 2, fps: 2, loop: true }),
            step3: Object.freeze({ frames: 2, fps: 2, loop: true })
        })
    }),
    Object.freeze({
        id: "n-poll-stone-figure",
        ref: "PL06",
        category: "nature",
        label: "Stone Figure",
        pollutedLabel: "Acid-worn & pitted",
        cleanLabel: "Crisp pale limestone",
        ground: "temperate",
        size: Object.freeze([48, 64]),
        anchor: Object.freeze([0.5, 0.88]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 2, fps: 2, loop: true }),
            clean: Object.freeze({ frames: 2, fps: 2, loop: true })
        })
    }),
    Object.freeze({
        id: "n-poll-parked-vehicle-rust",
        ref: "PL07",
        category: "nature",
        label: "Parked 1950s Vehicle",
        pollutedLabel: "Rusted sills & soot",
        cleanLabel: "Clean painted enamel",
        ground: "temperate",
        size: Object.freeze([64, 48]),
        anchor: Object.freeze([0.5, 0.80]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 2, fps: 2, loop: true }),
            clean: Object.freeze({ frames: 2, fps: 2, loop: true })
        })
    }),

    // ── Water & coast ──
    Object.freeze({
        id: "n-poll-coloured-river",
        ref: "PL06",
        category: "water",
        label: "Coloured River",
        pollutedLabel: "Chemical dye & scum",
        cleanLabel: "Clear blue-teal flow",
        ground: "water",
        size: Object.freeze([64, 48]),
        anchor: Object.freeze([0.5, 0.50]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 4, fps: 4, loop: true }),
            clean: Object.freeze({ frames: 4, fps: 4, loop: true })
        })
    }),
    Object.freeze({
        id: "n-poll-oil-slick",
        ref: "PL07",
        category: "water",
        label: "Oil Slick",
        pollutedLabel: "Iridescent dark crude",
        cleanLabel: "Clear gentle ripples",
        ground: "water",
        size: Object.freeze([64, 48]),
        anchor: Object.freeze([0.5, 0.50]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 4, fps: 4, loop: true }),
            clean: Object.freeze({ frames: 4, fps: 4, loop: true })
        })
    }),
    Object.freeze({
        id: "n-poll-dead-fish",
        ref: "PL06",
        category: "water",
        label: "River Fish",
        pollutedLabel: "Silver bellies (no blood)",
        cleanLabel: "Healthy swimming fish",
        ground: "water",
        size: Object.freeze([64, 48]),
        anchor: Object.freeze([0.5, 0.50]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 4, fps: 3, loop: true }),
            clean: Object.freeze({ frames: 4, fps: 5, loop: true })
        })
    }),
    Object.freeze({
        id: "n-poll-floating-barrier",
        ref: "PL09",
        category: "water",
        label: "Floating Barrier",
        pollutedLabel: "Boom holding trapped scum",
        cleanLabel: "Moored over clear water",
        ground: "water",
        size: Object.freeze([96, 48]),
        anchor: Object.freeze([0.5, 0.55]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 4, fps: 4, loop: true }),
            clean: Object.freeze({ frames: 4, fps: 4, loop: true })
        })
    }),
    Object.freeze({
        id: "n-poll-beach-cleanup",
        ref: "PL09",
        category: "water",
        label: "Beach Cleanup",
        pollutedLabel: "Bagging tarred debris",
        cleanLabel: "Clean sand & tidy drums",
        ground: "desert",
        size: Object.freeze([96, 64]),
        anchor: Object.freeze([0.5, 0.80]),
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 4, fps: 4, loop: true }),
            clean: Object.freeze({ frames: 4, fps: 3, loop: true })
        })
    }),

    // ── Atmosphere (capped <= 0.60 alpha per DS16 §5) ──
    Object.freeze({
        id: "n-poll-great-smog",
        ref: "PL10",
        category: "atmosphere",
        label: "Great Smog Overlay",
        pollutedLabel: "Yellow-black haze <= 0.60α",
        cleanLabel: "Clear sunlit air",
        ground: "temperate",
        size: Object.freeze([96, 64]),
        anchor: Object.freeze([0.5, 0.50]),
        maxAlphaCap: 0.60,
        pollutedAnim: "polluted",
        cleanAnim: "clean",
        animations: Object.freeze({
            polluted: Object.freeze({ frames: 4, fps: 3, loop: true }),
            clean: Object.freeze({ frames: 4, fps: 2, loop: true })
        })
    })
]);

export const GV28_SPRITE_IDS = Object.freeze(GV28_SPRITES.map((s) => s.id));

export function getGv28SpriteSpec(id) {
    return GV28_SPRITES.find((s) => s.id === id) || null;
}

export function getGv28CategorySprites(categoryId) {
    return GV28_SPRITES.filter((s) => s.category === categoryId);
}
