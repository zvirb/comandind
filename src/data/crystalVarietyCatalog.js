/**
 * GV132 — Single source of truth for varied Cherenkovite crystal clumps,
 * growth steps, size tiers, seamless seam-crack pieces, loose scatter, and
 * compatibility mapping back to the legacy `tiberium-field` RA03 sheet.
 *
 * Colour & lighting conventions match RA03 / GT09 / DS15:
 *   - Common Cherenkovite: cyan-blue broad/chunky prisms (never green)
 *   - Rich Cherenkovite: deep violet-blue razor-sharp tall spires
 *   - Fixed upper-left sun (-8, 12, -8), 50° oblique orthographic camera
 */

export const CRYSTAL_COMMON_VARIANTS = Object.freeze([
    "low-cushion",
    "single-prism",
    "leaning-fan",
    "broken-cluster",
    "long-ridge",
    "ring-hollow",
    "twin-horns",
    "stepped-shelf",
    "radial-starburst",
    "terraced-mound"
]);

export const CRYSTAL_RICH_VARIANTS = Object.freeze([
    "lone-spire",
    "toothed-wall",
    "cathedral-cluster",
    "spiral-crown",
    "split-geode",
    "leaning-obelisk",
    "fortified-ring",
    "jagged-crest",
    "stepped-monolith",
    "starburst-monolith"
]);

export const CRYSTAL_GROWTH_STEPS = Object.freeze([
    "sprout",
    "half",
    "full",
    "nearly-harvested"
]);

export const CRYSTAL_SIZES = Object.freeze({
    small: Object.freeze({
        id: "small",
        label: "Small (0.5 tile)",
        tileSpan: 0.5,
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.65]),
        ppu: 20
    }),
    medium: Object.freeze({
        id: "medium",
        label: "Medium (1 tile)",
        tileSpan: 1.0,
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.68]),
        ppu: 18
    }),
    large: Object.freeze({
        id: "large",
        label: "Large (2 tiles, seam knot)",
        tileSpan: 2.0,
        size: Object.freeze([128, 128]),
        anchor: Object.freeze([0.5, 0.68]),
        ppu: 18
    })
});

export const CRYSTAL_SIZE_IDS = Object.freeze(Object.keys(CRYSTAL_SIZES));

export const CRYSTAL_SEAM_ANIMS = Object.freeze({
    "straight-ew": Object.freeze({ frames: 2, fps: 1, loop: false, sockets: Object.freeze(["e", "w"]) }),
    "straight-ns": Object.freeze({ frames: 2, fps: 1, loop: false, sockets: Object.freeze(["n", "s"]) }),
    "bent-ne": Object.freeze({ frames: 1, fps: 1, loop: false, sockets: Object.freeze(["n", "e"]) }),
    "bent-se": Object.freeze({ frames: 1, fps: 1, loop: false, sockets: Object.freeze(["s", "e"]) }),
    "bent-sw": Object.freeze({ frames: 1, fps: 1, loop: false, sockets: Object.freeze(["s", "w"]) }),
    "bent-nw": Object.freeze({ frames: 1, fps: 1, loop: false, sockets: Object.freeze(["n", "w"]) }),
    "forked-n": Object.freeze({ frames: 1, fps: 1, loop: false, sockets: Object.freeze(["n", "e", "w"]) }),
    "forked-e": Object.freeze({ frames: 1, fps: 1, loop: false, sockets: Object.freeze(["e", "n", "s"]) }),
    "forked-s": Object.freeze({ frames: 1, fps: 1, loop: false, sockets: Object.freeze(["s", "e", "w"]) }),
    "forked-w": Object.freeze({ frames: 1, fps: 1, loop: false, sockets: Object.freeze(["w", "n", "s"]) }),
    cross: Object.freeze({ frames: 1, fps: 1, loop: false, sockets: Object.freeze(["n", "e", "s", "w"]) }),
    "end-n": Object.freeze({ frames: 1, fps: 1, loop: false, sockets: Object.freeze(["s"]) }),
    "end-e": Object.freeze({ frames: 1, fps: 1, loop: false, sockets: Object.freeze(["w"]) }),
    "end-s": Object.freeze({ frames: 1, fps: 1, loop: false, sockets: Object.freeze(["n"]) }),
    "end-w": Object.freeze({ frames: 1, fps: 1, loop: false, sockets: Object.freeze(["e"]) }),
    splinters: Object.freeze({ frames: 8, fps: 1, loop: false, sockets: Object.freeze([]) }),
    pebbles: Object.freeze({ frames: 8, fps: 1, loop: false, sockets: Object.freeze([]) })
});

export const CRYSTAL_SHEET_IDS = Object.freeze([
    "tiberium-field-common-small",
    "tiberium-field-common-medium",
    "tiberium-field-common-large",
    "tiberium-field-rich-small",
    "tiberium-field-rich-medium",
    "tiberium-field-rich-large",
    "tiberium-field-seams"
]);

export const CRYSTAL_CLUMP_SHEET_SPECS = Object.freeze([
    Object.freeze({ id: "tiberium-field-common-small", kind: "common", sizeId: "small", variants: CRYSTAL_COMMON_VARIANTS }),
    Object.freeze({ id: "tiberium-field-common-medium", kind: "common", sizeId: "medium", variants: CRYSTAL_COMMON_VARIANTS }),
    Object.freeze({ id: "tiberium-field-common-large", kind: "common", sizeId: "large", variants: CRYSTAL_COMMON_VARIANTS }),
    Object.freeze({ id: "tiberium-field-rich-small", kind: "rich", sizeId: "small", variants: CRYSTAL_RICH_VARIANTS }),
    Object.freeze({ id: "tiberium-field-rich-medium", kind: "rich", sizeId: "medium", variants: CRYSTAL_RICH_VARIANTS }),
    Object.freeze({ id: "tiberium-field-rich-large", kind: "rich", sizeId: "large", variants: CRYSTAL_RICH_VARIANTS })
]);

export const SEAM_TILE_PX = 48;
export const SEAM_SHEET_ID = "tiberium-field-seams";
export const SEAM_CELL_SIZE = Object.freeze([64, 64]);
export const SEAM_ANCHOR = Object.freeze([0.5, 0.5]);

/**
 * Compatibility mapping from legacy RA03 `tiberium-field` rows to GV132 sheets.
 * Legacy `art/shared/tiberium-field` stays intact so all existing callers and
 * tests continue to pass unchanged.
 */
export const LEGACY_TIBERIUM_FIELD_MAP = Object.freeze({
    legacySpriteId: "tiberium-field",
    animations: Object.freeze({
        green: Object.freeze({
            replacementSheets: Object.freeze([
                "tiberium-field-common-small",
                "tiberium-field-common-medium",
                "tiberium-field-common-large"
            ]),
            stageToStep: Object.freeze([
                "nearly-harvested", "nearly-harvested",
                "sprout", "sprout", "sprout",
                "half", "half", "half",
                "full", "full", "full", "full"
            ])
        }),
        blue: Object.freeze({
            replacementSheets: Object.freeze([
                "tiberium-field-rich-small",
                "tiberium-field-rich-medium",
                "tiberium-field-rich-large"
            ]),
            stageToStep: Object.freeze([
                "nearly-harvested", "nearly-harvested",
                "sprout", "sprout", "sprout",
                "half", "half", "half",
                "full", "full", "full", "full"
            ])
        }),
        "diesel-seep": Object.freeze({ keptIn: "tiberium-field" }),
        "glow-green": Object.freeze({ keptIn: "tiberium-field" }),
        "glow-blue": Object.freeze({ keptIn: "tiberium-field" })
    })
});

function deterministicRng(seed) {
    let s = (seed >>> 0) || 1;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

/**
 * Deterministically assign crystal clumps onto a grid so no two orthogonal or
 * diagonal neighbors share the same `(kind, variant)` outline.
 * Used by the `?debug=roster&view=crystals` QA field of 30 clumps and unit tests.
 */
export function buildNonRepeatingCrystalField({
    cols = 6,
    rows = 5,
    seed = 132,
    richFraction = 0.35
} = {}) {
    const rng = deterministicRng(seed);
    const grid = [];
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const forbidden = new Set();
            for (const item of grid) {
                if (Math.abs(item.col - c) <= 1 && Math.abs(item.row - r) <= 1) {
                    forbidden.add(`${item.kind}:${item.variant}`);
                }
            }
            const preferRich = rng() < richFraction;
            const kindOrder = preferRich ? ["rich", "common"] : ["common", "rich"];
            let chosen = null;
            for (const kind of kindOrder) {
                const variants = kind === "rich" ? CRYSTAL_RICH_VARIANTS : CRYSTAL_COMMON_VARIANTS;
                const open = variants.filter((v) => !forbidden.has(`${kind}:${v}`));
                if (open.length > 0) {
                    chosen = {
                        kind,
                        variant: open[Math.floor(rng() * open.length)]
                    };
                    break;
                }
            }
            if (!chosen) {
                chosen = { kind: "common", variant: CRYSTAL_COMMON_VARIANTS[(r * 3 + c) % CRYSTAL_COMMON_VARIANTS.length] };
            }
            const sizeRoll = rng();
            const sizeId = sizeRoll < 0.25 ? "small" : (sizeRoll < 0.85 ? "medium" : "large");
            const stepRoll = rng();
            const step = stepRoll < 0.14 ? 0 : (stepRoll < 0.38 ? 1 : (stepRoll < 0.84 ? 2 : 3));
            grid.push({
                index: r * cols + c,
                col: c,
                row: r,
                kind: chosen.kind,
                variant: chosen.variant,
                sheetId: `tiberium-field-${chosen.kind}-${sizeId}`,
                sizeId,
                step,
                stepName: CRYSTAL_GROWTH_STEPS[step],
                jitterX: Math.round((rng() - 0.5) * 14),
                jitterY: Math.round((rng() - 0.5) * 10)
            });
        }
    }
    return grid;
}

export function getSheetIdForCrystal(kind, sizeId = "medium") {
    const safeKind = kind === "rich" ? "rich" : "common";
    const safeSize = CRYSTAL_SIZES[sizeId] ? sizeId : "medium";
    return `tiberium-field-${safeKind}-${safeSize}`;
}
