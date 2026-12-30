/**
 * TW27 — Plots with fences: gardens, farmyards and paddocks.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * `GARDEN_PROPS_DATA` mirrors `public/assets/data/garden-props.json`
 * (verified equal in Jest).
 */

export const GARDEN_PROPS_DATA = {
    fenceByClimate: {
        temperate: ["wood", "hedge"],
        desert: ["mud-wall"],
        winter: ["rail"],
        mountain: ["rail"],
        town: ["brick"]
    },
    gardenProps: [
        { id: "vegetables", chancePercent: 45 },
        { id: "fruit-trees", chancePercent: 35 },
        { id: "shed", chancePercent: 30 },
        { id: "washing-line", chancePercent: 40 },
        { id: "chicken-run", chancePercent: 20 },
        { id: "kennel", chancePercent: 25 },
        { id: "garage-car", chancePercent: 15 },
        { id: "swing", chancePercent: 15 },
        { id: "greenhouse", chancePercent: 12 },
        { id: "beehives", chancePercent: 10 }
    ]
};

function createRng(seed) {
    let s = (Number(seed) || 1) >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function pickGardenMix(rng, previousSignature) {
    for (let attempt = 0; attempt < 12; attempt += 1) {
        const picked = [];
        for (const prop of GARDEN_PROPS_DATA.gardenProps) {
            if (rng() * 100 < prop.chancePercent) {
                picked.push(prop.id);
            }
        }
        if (picked.length === 0) {
            picked.push(GARDEN_PROPS_DATA.gardenProps[Math.floor(rng() * GARDEN_PROPS_DATA.gardenProps.length)].id);
        }
        const sig = picked.join(",");
        if (sig !== previousSignature) {
            return { items: picked, signature: sig };
        }
    }
    // Deterministic fallback guaranteeing neighbor difference
    const fallback = previousSignature === "vegetables" ? ["fruit-trees", "shed"] : ["vegetables"];
    return { items: fallback, signature: fallback.join(",") };
}

/**
 * Build a row of fenced house plots along a street with shared fences, gates on
 * the street, and guaranteed distinct neighbor garden mixes.
 */
export function buildFencedPlotRow({
    seed = 1,
    count = 4,
    climate = "temperate",
    kind = "house", // "house" | "terrace" | "flats"
    origin = { x: 10, y: 10 }
} = {}) {
    const rng = createRng(seed);
    const fenceChoices = GARDEN_PROPS_DATA.fenceByClimate[climate] || GARDEN_PROPS_DATA.fenceByClimate.temperate;
    const plots = [];
    let prevSig = "";

    for (let i = 0; i < count; i += 1) {
        const px = origin.x + i * 3;
        const py = origin.y;
        const fenceType = fenceChoices[i % fenceChoices.length];
        const mix = pickGardenMix(rng, prevSig);
        prevSig = mix.signature;

        if (kind === "flats") {
            plots.push({
                id: `plot-${seed}-${i + 1}`,
                kind: "flats",
                x: px,
                y: py,
                fenceType: "brick",
                gateTile: { x: px, y: py + 1 },
                sharedGreen: true,
                washingLines: true,
                items: ["washing-line", "shared-green"],
                hasDog: false,
                sharedRightFenceWith: i < count - 1 ? `plot-${seed}-${i + 2}` : null,
                builderCanCross: true,
                soldierCover: true
            });
            continue;
        }

        plots.push({
            id: `plot-${seed}-${i + 1}`,
            kind,
            x: px,
            y: py,
            fenceType,
            gateTile: { x: px, y: py + 1 },
            pathTile: { x: px, y: py },
            frontGarden: kind === "terrace" ? false : true,
            backGarden: true,
            items: mix.items,
            hasDog: mix.items.includes("kennel"),
            sharedRightFenceWith: i < count - 1 ? `plot-${seed}-${i + 2}` : null,
            builderCanCross: true,
            soldierCover: fenceType === "hedge" || fenceType === "mud-wall" || fenceType === "brick",
            nobodyWalledIn: true
        });
    }

    return {
        seed,
        climate,
        kind,
        plots
    };
}

/**
 * Trigger a dog barking when a stranger steps inside a garden with a kennel.
 */
export function checkGardenIntruder(plot, stranger = {}) {
    if (!plot || !plot.hasDog || !stranger.isStranger) {
        return { barking: false };
    }
    return { barking: true, plotId: plot.id, soundCue: "dog-bark" };
}

/**
 * Build a grazing paddock (4x4 to 12x8) avoiding roads, seams, streams and starts.
 */
export function buildPaddock({
    seed = 1,
    x = 20,
    y = 20,
    width = 6,
    height = 5,
    species = "cows", // "horses" | "cows" | "sheep"
    fenceType = "rail", // "rail" | "wire"
    avoidTiles = []
} = {}) {
    const w = Math.max(4, Math.min(12, Math.round(width)));
    const h = Math.max(4, Math.min(8, Math.round(height)));
    const avoidSet = new Set(avoidTiles.map((t) => `${t.x},${t.y}`));
    let overlaps = false;
    for (let dy = 0; dy < h; dy += 1) {
        for (let dx = 0; dx < w; dx += 1) {
            if (avoidSet.has(`${x + dx},${y + dy}`)) overlaps = true;
        }
    }
    if (overlaps) {
        return { ok: false, reason: "Paddock overlaps a road, seam, stream or start zone" };
    }

    return {
        ok: true,
        id: `paddock-${seed}`,
        x,
        y,
        width: w,
        height: h,
        species,
        fenceType,
        fenceIntact: true,
        gateTile: { x, y: y + Math.floor(h / 2) },
        troughTile: { x: x + 1, y: y + 1 },
        shelterTile: { x: x + w - 2, y: y + 1 },
        grassInside: "short",
        grassOutside: "long",
        animalsCount: Math.max(2, Math.floor((w * h) / 8)),
        animalsInside: true,
        wanderingTimerSec: 0,
        builderCanCross: true
    };
}

/**
 * Break a paddock fence (M44) — animals wander out within a minute.
 */
export function breakPaddockFence(paddock) {
    paddock.fenceIntact = false;
    paddock.wanderingTimerSec = 0;
    return paddock;
}

/**
 * Advance paddock herd behavior: escape within 60s when broken; return when quiet & mended.
 */
export function stepPaddock(paddock, dtSec, { quiet = false } = {}) {
    const dt = Math.max(0, Number(dtSec) || 0);
    if (!paddock.fenceIntact) {
        paddock.wanderingTimerSec += dt;
        if (paddock.wanderingTimerSec >= 60) {
            paddock.animalsInside = false;
        }
        if (quiet && paddock.wanderingTimerSec >= 120) {
            paddock.fenceIntact = true;
            paddock.animalsInside = true;
            paddock.wanderingTimerSec = 0;
            return { returned: true, escaped: false };
        }
        return { returned: false, escaped: !paddock.animalsInside };
    }
    return { returned: false, escaped: false };
}

export function serializeFencedPlots(data) {
    return JSON.stringify(data);
}

export function deserializeFencedPlots(raw) {
    return typeof raw === "string" ? JSON.parse(raw) : JSON.parse(JSON.stringify(raw));
}
