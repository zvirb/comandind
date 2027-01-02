/**
 * GV73 — Single source of truth catalog for flood effects (PL14, WL14, PL15):
 *  - Brown flood water in 3 depths with soft Wang edges, flowing in 8 directions
 *  - Obstacle ripples around walls, trees and vehicles
 *  - Swelling river in 4 steps (bank-full, crest, overflow, torrent)
 *  - Floating & turning debris (driftwood, barrel, hay-bale, shed-roof, empty-boat)
 *  - Advancing wave front with foam (4 cardinal directions)
 *  - Spouting drains & culverts
 *  - 1950s soldiers & townspeople waving from rooftops (restrained, no blood)
 *  - Flooded building overlays (standing water, wet line, mud afterwards)
 *  - Dikes that hold, seep, break and pour
 *  - Climate (temperate, desert, winter) & time-of-day (day, night) tint tokens
 *
 * Pure data & helper logic: zero DOM, zero PIXI, safe in Node/Jest/browsers.
 */

export const FLOOD_CLIMATES = Object.freeze(["temperate", "desert", "winter"]);
export const FLOOD_TIMES_OF_DAY = Object.freeze(["day", "night"]);

export const FLOOD_DEPTHS = Object.freeze(["shallow", "mid", "deep"]);

/**
 * Eight flow directions using integer tile-period vectors so every water tile
 * wraps seamlessly across both tile borders and animation loop boundaries.
 */
export const FLOOD_DIRECTIONS = Object.freeze([
    Object.freeze({ id: "n", label: "N", dx: 0, dy: -1 }),
    Object.freeze({ id: "ne", label: "NE", dx: 1, dy: -1 }),
    Object.freeze({ id: "e", label: "E", dx: 1, dy: 0 }),
    Object.freeze({ id: "se", label: "SE", dx: 1, dy: 1 }),
    Object.freeze({ id: "s", label: "S", dx: 0, dy: 1 }),
    Object.freeze({ id: "sw", label: "SW", dx: -1, dy: 1 }),
    Object.freeze({ id: "w", label: "W", dx: -1, dy: 0 }),
    Object.freeze({ id: "nw", label: "NW", dx: -1, dy: -1 })
]);

export const FLOOD_EDGE_MASKS = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
export const FLOOD_RIPPLE_OBSTACLES = Object.freeze(["wall", "tree", "vehicle"]);
export const FLOOD_RIVER_STEPS = Object.freeze(["step-1", "step-2", "step-3", "step-4"]);
export const FLOOD_DEBRIS_ITEMS = Object.freeze(["driftwood", "barrel", "hay-bale", "shed-roof", "empty-boat"]);
export const FLOOD_WAVE_DIRECTIONS = Object.freeze(["bore-n", "bore-e", "bore-s", "bore-w"]);
export const FLOOD_DRAIN_STATES = Object.freeze(["seep", "spout", "culvert"]);
export const FLOOD_ROOF_WAVERS = Object.freeze(["soldier-wave", "townspeople-wave", "family-lantern"]);
export const FLOOD_BUILDING_STATES = Object.freeze(["standing-water", "wet-line", "mud-after", "example-submerged", "example-mud"]);
export const FLOOD_DIKE_STATES = Object.freeze(["intact", "seep", "break", "pour"]);

/**
 * Three flood water depths. Peak opacity stays strictly <= 0.65 so ground
 * cues, unit silhouettes and DS03 team enamel colours remain readable.
 */
export const FLOOD_DEPTH_CONFIGS = Object.freeze({
    shallow: Object.freeze({
        id: "shallow",
        label: "Shallow (Ankle)",
        maxAlpha: 0.42,
        baseColor: "#8A6D48",
        midColor: "#6B5233",
        deepColor: "#4E3A22",
        foamColor: "#DDD2BC",
        foamStrength: 0.16,
        fps: 6
    }),
    mid: Object.freeze({
        id: "mid",
        label: "Mid (Waist)",
        maxAlpha: 0.54,
        baseColor: "#745735",
        midColor: "#584025",
        deepColor: "#3D2B17",
        foamColor: "#E4DAC6",
        foamStrength: 0.28,
        fps: 7
    }),
    deep: Object.freeze({
        id: "deep",
        label: "Deep (Flood)",
        maxAlpha: 0.65,
        baseColor: "#5E4326",
        midColor: "#442F1A",
        deepColor: "#2C1E10",
        foamColor: "#ECE4D3",
        foamStrength: 0.40,
        fps: 8
    })
});

/**
 * Climate × time-of-day colour tint tokens so the single shared brown raster
 * atlas adapts cleanly across temperate, desert and winter, day and night,
 * without tripling atlas texture memory.
 */
export const FLOOD_CLIMATE_TINTS = Object.freeze({
    temperate: Object.freeze({
        label: "Temperate",
        groundHex: "#5A6648",
        day: Object.freeze({
            waterTint: "#FFFFFF",
            foamTint: "#F5EEE0",
            mudTint: "#4F3B26",
            ambientOverlay: "#1F261A",
            ambientAlpha: 0.0,
            lanternAlpha: 0.18,
            bgHex: "#5A6648"
        }),
        night: Object.freeze({
            waterTint: "#6E7985",
            foamTint: "#8D9AA6",
            mudTint: "#2C241B",
            ambientOverlay: "#0F1724",
            ambientAlpha: 0.50,
            lanternAlpha: 0.88,
            bgHex: "#242B22"
        })
    }),
    desert: Object.freeze({
        label: "Desert",
        groundHex: "#9A8562",
        day: Object.freeze({
            waterTint: "#E8C59B",
            foamTint: "#F6E7CA",
            mudTint: "#6D4C2B",
            ambientOverlay: "#47311B",
            ambientAlpha: 0.04,
            lanternAlpha: 0.15,
            bgHex: "#9A8562"
        }),
        night: Object.freeze({
            waterTint: "#7D7062",
            foamTint: "#A3998C",
            mudTint: "#3B2C1D",
            ambientOverlay: "#121521",
            ambientAlpha: 0.48,
            lanternAlpha: 0.90,
            bgHex: "#3C3327"
        })
    }),
    winter: Object.freeze({
        label: "Winter",
        groundHex: "#9FA8B0",
        day: Object.freeze({
            waterTint: "#B7BDC4",
            foamTint: "#E4ECF2",
            mudTint: "#4B4742",
            ambientOverlay: "#2C3540",
            ambientAlpha: 0.06,
            lanternAlpha: 0.24,
            bgHex: "#9FA8B0"
        }),
        night: Object.freeze({
            waterTint: "#627182",
            foamTint: "#9BB0C2",
            mudTint: "#272A2E",
            ambientOverlay: "#0C1422",
            ambientAlpha: 0.38,
            lanternAlpha: 0.92,
            bgHex: "#3E4852"
        })
    })
});

function buildWaterAnimations() {
    const anims = {};
    for (const depth of FLOOD_DEPTHS) {
        const cfg = FLOOD_DEPTH_CONFIGS[depth];
        for (const dir of FLOOD_DIRECTIONS) {
            anims[`${depth}-${dir.id}`] = { frames: 4, fps: cfg.fps, loop: true };
        }
    }
    return anims;
}

function buildEdgeAnimations() {
    const anims = {};
    for (const m of FLOOD_EDGE_MASKS) {
        anims[`m${m}`] = { frames: 4, fps: 5, loop: true };
    }
    for (const m of FLOOD_EDGE_MASKS) {
        anims[`mud-m${m}`] = { frames: 1, fps: 1, loop: false };
    }
    return anims;
}

/**
 * Full sprite specification table for the 10 compact `art/shared/n-flood-*`
 * procedural sheets (total raw footprint < 1.0 Mpx).
 */
export const GV73_SPRITES = Object.freeze([
    Object.freeze({
        id: "n-flood-water",
        label: "Flood Water (3 depths × 8 dirs)",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.5]),
        fullBleed: true,
        animations: Object.freeze(buildWaterAnimations())
    }),
    Object.freeze({
        id: "n-flood-edge",
        label: "Soft Flood & Mud Wang Edges",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.5]),
        fullBleed: true,
        animations: Object.freeze(buildEdgeAnimations())
    }),
    Object.freeze({
        id: "n-flood-ripples",
        label: "Obstacle Ripples (Wall, Tree, Vehicle)",
        size: Object.freeze([64, 48]),
        anchor: Object.freeze([0.5, 0.5]),
        fullBleed: false,
        animations: Object.freeze({
            wall: Object.freeze({ frames: 4, fps: 6, loop: true }),
            tree: Object.freeze({ frames: 4, fps: 6, loop: true }),
            vehicle: Object.freeze({ frames: 4, fps: 6, loop: true })
        })
    }),
    Object.freeze({
        id: "n-flood-river",
        label: "Swelling River (4 Steps)",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.5]),
        fullBleed: true,
        animations: Object.freeze({
            "step-1": Object.freeze({ frames: 4, fps: 5, loop: true }),
            "step-2": Object.freeze({ frames: 4, fps: 6, loop: true }),
            "step-3": Object.freeze({ frames: 4, fps: 7, loop: true }),
            "step-4": Object.freeze({ frames: 4, fps: 9, loop: true })
        })
    }),
    Object.freeze({
        id: "n-flood-debris",
        label: "Floating & Turning Debris",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.5]),
        fullBleed: false,
        animations: Object.freeze({
            driftwood: Object.freeze({ frames: 6, fps: 6, loop: true }),
            barrel: Object.freeze({ frames: 6, fps: 6, loop: true }),
            "hay-bale": Object.freeze({ frames: 6, fps: 5, loop: true }),
            "shed-roof": Object.freeze({ frames: 6, fps: 5, loop: true }),
            "empty-boat": Object.freeze({ frames: 6, fps: 6, loop: true })
        })
    }),
    Object.freeze({
        id: "n-flood-wavefront",
        label: "Foaming Wave Front (4 Dirs)",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.5]),
        fullBleed: true,
        animations: Object.freeze({
            "bore-n": Object.freeze({ frames: 4, fps: 8, loop: true }),
            "bore-e": Object.freeze({ frames: 4, fps: 8, loop: true }),
            "bore-s": Object.freeze({ frames: 4, fps: 8, loop: true }),
            "bore-w": Object.freeze({ frames: 4, fps: 8, loop: true })
        })
    }),
    Object.freeze({
        id: "n-flood-drain",
        label: "Spouting Drains & Culvert",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.72]),
        fullBleed: false,
        animations: Object.freeze({
            seep: Object.freeze({ frames: 4, fps: 5, loop: true }),
            spout: Object.freeze({ frames: 6, fps: 9, loop: true }),
            culvert: Object.freeze({ frames: 6, fps: 9, loop: true })
        })
    }),
    Object.freeze({
        id: "n-flood-roof-wavers",
        label: "Soldiers & Townspeople Waving on Roofs",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.78]),
        fullBleed: false,
        animations: Object.freeze({
            "soldier-wave": Object.freeze({ frames: 6, fps: 6, loop: true }),
            "townspeople-wave": Object.freeze({ frames: 6, fps: 6, loop: true }),
            "family-lantern": Object.freeze({ frames: 6, fps: 5, loop: true })
        })
    }),
    Object.freeze({
        id: "n-flood-building",
        label: "Buildings in Water, Wet Line & Mud",
        size: Object.freeze([80, 80]),
        anchor: Object.freeze([0.5, 0.62]),
        fullBleed: false,
        animations: Object.freeze({
            "standing-water": Object.freeze({ frames: 4, fps: 6, loop: true }),
            "wet-line": Object.freeze({ frames: 2, fps: 1, loop: false }),
            "mud-after": Object.freeze({ frames: 2, fps: 1, loop: false }),
            "example-submerged": Object.freeze({ frames: 4, fps: 6, loop: true }),
            "example-mud": Object.freeze({ frames: 2, fps: 1, loop: false })
        })
    }),
    Object.freeze({
        id: "n-flood-dike",
        label: "Dikes: Intact, Seep, Break & Pour",
        size: Object.freeze([80, 64]),
        anchor: Object.freeze([0.5, 0.55]),
        fullBleed: false,
        animations: Object.freeze({
            intact: Object.freeze({ frames: 4, fps: 5, loop: true }),
            seep: Object.freeze({ frames: 4, fps: 6, loop: true }),
            break: Object.freeze({ frames: 6, fps: 7, loop: false }),
            pour: Object.freeze({ frames: 6, fps: 9, loop: true })
        })
    })
]);

export const GV73_SPRITE_IDS = Object.freeze(GV73_SPRITES.map((s) => s.id));

export const GV73_GROUPS = Object.freeze([
    Object.freeze({
        id: "water",
        label: "Water, Edges & Wave Front",
        summary: "3 depths × 8 flow dirs, soft Wang masks, obstacle ripples, 4-step river & bore",
        sprites: Object.freeze(["n-flood-water", "n-flood-edge", "n-flood-ripples", "n-flood-river", "n-flood-wavefront"])
    }),
    Object.freeze({
        id: "props",
        label: "Debris, Drains & Roof Wavers",
        summary: "Driftwood, barrel, hay bale, shed roof, empty boat, spouting drains & roof rescues",
        sprites: Object.freeze(["n-flood-debris", "n-flood-drain", "n-flood-roof-wavers"])
    }),
    Object.freeze({
        id: "structures",
        label: "Flooded Buildings & Dikes",
        summary: "Standing water, wet lines, drying mud afterwards & sandbag dikes (seep, break, pour)",
        sprites: Object.freeze(["n-flood-building", "n-flood-dike"])
    })
]);

export function getFloodDepthConfig(depth = "mid") {
    return FLOOD_DEPTH_CONFIGS[depth] || FLOOD_DEPTH_CONFIGS.mid;
}

export function getFloodTint(climate = "temperate", timeOfDay = "day") {
    const clim = FLOOD_CLIMATE_TINTS[climate] || FLOOD_CLIMATE_TINTS.temperate;
    const tod = FLOOD_TIMES_OF_DAY.includes(timeOfDay) ? timeOfDay : "day";
    return {
        climate: FLOOD_CLIMATE_TINTS[climate] ? climate : "temperate",
        timeOfDay: tod,
        groundHex: clim.groundHex,
        ...clim[tod]
    };
}

export function getGv73SpriteSpec(id) {
    return GV73_SPRITES.find((s) => s.id === id) || null;
}
