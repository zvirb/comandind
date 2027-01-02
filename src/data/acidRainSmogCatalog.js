/**
 * GV81 — Single source of truth catalog for PL06 (acid rain) and PL10 (great smog)
 * animated sprite sheets beside the still pictures of GV28.
 *
 * Pure data & helpers: zero DOM, zero PIXI, safe in Node/Jest/browsers.
 * Canon: 1950s story look, zero blood, zero suffering children, zero red cross,
 * zero mutants/walking machines/green crystals. Fog overlay alpha <= 0.60 (DS16 §5).
 */

export const GV81_CATEGORIES = Object.freeze([
    Object.freeze({
        id: "acid-rain",
        label: "Acid Rain (PL06)",
        ref: "PL06",
        summary: "Slightly yellow rain with steam rising on hot metal, three-step leaf curl/brown/fall, spreading rust on vehicles/pipes/pylons, statue face erosion, fish turning up, and lime-spreading truck clearing milky water."
    }),
    Object.freeze({
        id: "great-smog",
        label: "Great Smog (PL10)",
        ref: "PL10",
        summary: "Yellow-black fog rolling in, thickening, swirling around people and warm streetlamps, and torn open by the first wind; adults feeling along a wall and a man with a flare walking before a 1950s bus."
    })
]);

export const GV81_SPRITES = Object.freeze([
    // ── PL06: Acid Rain (solid 3D HD PBR matching RA02) ──
    Object.freeze({
        id: "n-acid-tree-decline",
        ref: "PL06",
        category: "acid-rain",
        kind: "solid-3d",
        label: "Tree Decline (Curl / Brown / Fall)",
        size: Object.freeze([160, 160]),
        anchor: Object.freeze([0.38, 0.58]),
        ppu: 16,
        facings: 1,
        team: false,
        ground: "temperate",
        animations: Object.freeze({
            healthy: Object.freeze({ frames: 3, fps: 3, loop: true }),
            "step1-curl": Object.freeze({ frames: 4, fps: 3, loop: true }),
            "step2-brown": Object.freeze({ frames: 4, fps: 3, loop: true }),
            "step3-fall": Object.freeze({ frames: 6, fps: 4, loop: true })
        })
    }),
    Object.freeze({
        id: "n-acid-rust-vehicle",
        ref: "PL06",
        category: "acid-rain",
        kind: "solid-3d",
        label: "1950s Vehicle Spreading Rust",
        size: Object.freeze([96, 80]),
        anchor: Object.freeze([0.5, 0.72]),
        ppu: 22,
        facings: 1,
        team: false,
        ground: "temperate",
        animations: Object.freeze({
            clean: Object.freeze({ frames: 2, fps: 2, loop: true }),
            spread: Object.freeze({ frames: 6, fps: 3, loop: true }),
            rusted: Object.freeze({ frames: 2, fps: 2, loop: true })
        })
    }),
    Object.freeze({
        id: "n-acid-rust-pipe",
        ref: "PL06",
        category: "acid-rain",
        kind: "solid-3d",
        label: "Steel Pipe Run Spreading Rust",
        size: Object.freeze([96, 72]),
        anchor: Object.freeze([0.5, 0.72]),
        ppu: 22,
        facings: 1,
        team: false,
        ground: "temperate",
        animations: Object.freeze({
            clean: Object.freeze({ frames: 2, fps: 2, loop: true }),
            spread: Object.freeze({ frames: 6, fps: 3, loop: true }),
            rusted: Object.freeze({ frames: 2, fps: 2, loop: true })
        })
    }),
    Object.freeze({
        id: "n-acid-rust-pylon",
        ref: "PL06",
        category: "acid-rain",
        kind: "solid-3d",
        label: "Lattice Pylon Spreading Rust",
        size: Object.freeze([96, 128]),
        anchor: Object.freeze([0.5, 0.84]),
        ppu: 22,
        facings: 1,
        team: false,
        ground: "temperate",
        animations: Object.freeze({
            clean: Object.freeze({ frames: 2, fps: 2, loop: true }),
            spread: Object.freeze({ frames: 6, fps: 3, loop: true }),
            rusted: Object.freeze({ frames: 2, fps: 2, loop: true })
        })
    }),
    Object.freeze({
        id: "n-acid-stone-figure",
        ref: "PL06",
        category: "acid-rain",
        kind: "solid-3d",
        label: "Stone Figure Losing Its Face",
        size: Object.freeze([64, 96]),
        anchor: Object.freeze([0.5, 0.84]),
        ppu: 24,
        facings: 1,
        team: false,
        ground: "temperate",
        animations: Object.freeze({
            "stage0-clean": Object.freeze({ frames: 2, fps: 2, loop: true }),
            "stage1-pitted": Object.freeze({ frames: 2, fps: 2, loop: true }),
            "stage2-worn": Object.freeze({ frames: 2, fps: 2, loop: true }),
            "stage3-eroded": Object.freeze({ frames: 2, fps: 2, loop: true }),
            erode: Object.freeze({ frames: 6, fps: 3, loop: true })
        })
    }),
    Object.freeze({
        id: "n-acid-fish-pond",
        ref: "PL06",
        category: "acid-rain",
        kind: "solid-3d",
        label: "Pond With Fish Turning Up",
        size: Object.freeze([128, 96]),
        anchor: Object.freeze([0.5, 0.56]),
        ppu: 19,
        facings: 1,
        team: false,
        ground: "temperate",
        animations: Object.freeze({
            clean: Object.freeze({ frames: 6, fps: 5, loop: true }),
            "turn-up": Object.freeze({ frames: 6, fps: 4, loop: true }),
            "dead-surface": Object.freeze({ frames: 4, fps: 3, loop: true })
        })
    }),
    Object.freeze({
        id: "n-acid-lime-truck",
        ref: "PL06",
        category: "acid-rain",
        kind: "solid-3d",
        label: "Lime-Spreading Truck (8 Facings)",
        size: Object.freeze([112, 88]),
        anchor: Object.freeze([0.5, 0.72]),
        ppu: 15,
        facings: 8,
        team: false,
        ground: "temperate",
        animations: Object.freeze({
            idle: Object.freeze({ frames: 2, fps: 2, loop: true }),
            spread: Object.freeze({ frames: 6, fps: 6, loop: true })
        })
    }),
    Object.freeze({
        id: "n-acid-white-water",
        ref: "PL06",
        category: "acid-rain",
        kind: "solid-3d",
        label: "White Lime Water Clearing",
        size: Object.freeze([128, 96]),
        anchor: Object.freeze([0.5, 0.56]),
        ppu: 19,
        facings: 1,
        team: false,
        ground: "temperate",
        animations: Object.freeze({
            milky: Object.freeze({ frames: 4, fps: 3, loop: true }),
            clearing: Object.freeze({ frames: 8, fps: 4, loop: true }),
            clear: Object.freeze({ frames: 4, fps: 4, loop: true })
        })
    }),
    Object.freeze({
        id: "n-acid-rain-overlay",
        ref: "PL06",
        category: "acid-rain",
        kind: "overlay",
        label: "Acid Rain & Hot-Metal Steam",
        size: Object.freeze([160, 120]),
        anchor: Object.freeze([0.5, 0.5]),
        ppu: 22,
        facings: 1,
        team: false,
        maxAlphaCap: 0.60,
        ground: "temperate",
        animations: Object.freeze({
            "rain-light": Object.freeze({ frames: 6, fps: 8, loop: true }),
            "rain-heavy": Object.freeze({ frames: 6, fps: 10, loop: true }),
            "hiss-steam": Object.freeze({ frames: 8, fps: 7, loop: true })
        })
    }),

    // ── PL10: Great Smog (solid 3D HD PBR + volumetric overlay) ──
    Object.freeze({
        id: "n-smog-wall-walkers",
        ref: "PL10",
        category: "great-smog",
        kind: "solid-3d",
        label: "People Feeling Along a Wall",
        size: Object.freeze([128, 88]),
        anchor: Object.freeze([0.5, 0.76]),
        ppu: 22,
        facings: 1,
        team: false,
        ground: "temperate",
        animations: Object.freeze({
            "feel-wall": Object.freeze({ frames: 8, fps: 5, loop: true })
        })
    }),
    Object.freeze({
        id: "n-smog-flare-bus",
        ref: "PL10",
        category: "great-smog",
        kind: "solid-3d",
        label: "Man With Flare Before 1950s Bus",
        size: Object.freeze([160, 104]),
        anchor: Object.freeze([0.5, 0.74]),
        ppu: 19,
        facings: 1,
        team: false,
        ground: "temperate",
        animations: Object.freeze({
            march: Object.freeze({ frames: 8, fps: 6, loop: true })
        })
    }),
    Object.freeze({
        id: "n-smog-streetlamp",
        ref: "PL10",
        category: "great-smog",
        kind: "solid-3d",
        label: "1950s Cast-Iron Streetlamp",
        size: Object.freeze([64, 112]),
        anchor: Object.freeze([0.5, 0.86]),
        ppu: 24,
        facings: 1,
        team: false,
        ground: "temperate",
        animations: Object.freeze({
            lit: Object.freeze({ frames: 4, fps: 4, loop: true })
        })
    }),
    Object.freeze({
        id: "n-smog-roll-overlay",
        ref: "PL10",
        category: "great-smog",
        kind: "overlay",
        label: "Great Smog Rolling / Swirling / Wind",
        size: Object.freeze([192, 128]),
        anchor: Object.freeze([0.5, 0.5]),
        ppu: 22,
        facings: 1,
        team: false,
        maxAlphaCap: 0.60,
        ground: "temperate",
        animations: Object.freeze({
            "roll-in": Object.freeze({ frames: 8, fps: 5, loop: true }),
            thicken: Object.freeze({ frames: 8, fps: 4, loop: true }),
            swirl: Object.freeze({ frames: 8, fps: 5, loop: true }),
            "wind-tear": Object.freeze({ frames: 8, fps: 6, loop: true })
        })
    })
]);

export const GV81_SPRITE_IDS = Object.freeze(GV81_SPRITES.map((s) => s.id));

export function getGv81SpriteSpec(id) {
    return GV81_SPRITES.find((s) => s.id === id) || null;
}

export function getGv81CategorySprites(categoryId) {
    return GV81_SPRITES.filter((s) => s.category === categoryId);
}
