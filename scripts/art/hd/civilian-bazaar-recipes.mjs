/**
 * Pure-ESM deterministic recipes and street-layout combinator for CV31
 * 1950s bazaar street: houses that share walls and stack up over narrow lanes.
 *
 * Historical 1940s–1950s architectural photograph models (no film sets copied):
 *   1. K. A. C. Creswell Photographic Archive (1940s–1950s plates), AUC Rare
 *      Books & Special Collections Library / Ashmolean Museum, Oxford —
 *      Al-Gamaliya, Darb al-Ahmar, and Khan el-Khalili, Cairo (limestone base
 *      courses, limewashed upper storeys, corbelled timber joists, carved
 *      mashrabiya bays, sabbat rooms bridging 1-tile alleys).
 *   2. G. Eric and Edith Matson Photograph Collection (1940–1946 negatives),
 *      Library of Congress Prints & Photographs Division (LC-M33 / LC-DIG-matpc)
 *      — Al-Muski Street, Cairo and Souq al-Madina / Bab Antakya lanes, Aleppo
 *      (stone transverse arches, stepped cobbled hill alleys, copper/spice/cloth
 *      bays, sacks, clay water jars, merchant handcarts).
 *   3. Jacques Belin Moroccan Protectorate Archive (1945–1955), Archives
 *      diplomatiques de Nantes / Maison de la Photographie, Marrakech, and
 *      Édouard Boubat (Réalités Morocco portfolio, 1954) — Fes el-Bali souks
 *      (cedar-slat reed lattice roofs casting sun stripes, cloth awnings hung
 *      house-to-house, stacked terraces at 1–4 floor heights, stepped lanes).
 *
 * Safe to import in both Node/Jest (no DOM/WebGL) and the Three.js browser
 * harness at `/hd/civilian-bazaar-recipes.mjs`.
 */

import { createSeededRng } from "./civilian-recipes.mjs";

export const BAZAAR_FOOTPRINTS = Object.freeze([
    { id: "1x1", w: 1, h: 1 },
    { id: "1x2", w: 1, h: 2 },
    { id: "2x2", w: 2, h: 2 }
]);

/** 14 distinct historical bazaar fronts (>= 12 required by CV31). */
export const BAZAAR_FRONTS = Object.freeze([
    "studded-door",
    "arched-door",
    "shop-opening",
    "copper-workshop",
    "weaver-workshop",
    "mashrabiya-bay",
    "twin-mashrabiya",
    "blind-wall",
    "outside-stair",
    "sabil-niche",
    "arched-loggia",
    "baker-arch",
    "corner-buttress",
    "dead-end-arch"
]);

/** 9 distinct rooftop silhouettes & extras (>= 8 required by CV31). */
export const BAZAAR_TOPS = Object.freeze([
    "parapet-terrace",
    "low-dome",
    "roof-room",
    "washing-lines",
    "pigeon-loft",
    "water-jars",
    "wind-scoop",
    "pergola-trellis",
    "roof-bridge-stair"
]);

export const BAZAAR_OVER_LANE_KINDS = Object.freeze([
    "bazaar-over-arch",
    "bazaar-over-bridge-room",
    "bazaar-over-lattice",
    "bazaar-over-cloths"
]);

export const BAZAAR_LANE_PROP_KINDS = Object.freeze([
    "bazaar-stall-carpet",
    "bazaar-stall-spice",
    "bazaar-stall-copper",
    "bazaar-stall-lamp",
    "bazaar-stall-cloth",
    "bazaar-stall-fruit",
    "bazaar-lane-sacks-pots",
    "bazaar-lane-cart"
]);

export const BAZAAR_HILL_KINDS = Object.freeze([
    "bazaar-hill-steps",
    "bazaar-hill-wall"
]);

/** Muted 1947–1956 Levantine / North African architectural palette (zero team colours). */
export const BAZAAR_PALETTE = Object.freeze({
    walls: Object.freeze([
        "#E2D4BC", // sun-bleached limewash
        "#D8C4A4", // warm Cairo limestone
        "#CEB38E", // ochre-sand plaster
        "#D5BDA5", // dusty clay plaster
        "#C8B8A2", // pale Aleppo ashlar
        "#DEC9A9", // golden sandstone
        "#CBB99E", // weathered mortar stone
        "#E5D8C4"  // cream stucco
    ]),
    lowerStone: Object.freeze([
        "#C6B394",
        "#B9A587",
        "#C0AC8E",
        "#B29F82"
    ]),
    trim: Object.freeze([
        "#4A6E72", // faded teal-blue shutter
        "#5D6E4E", // faded olive timber
        "#6B4D36", // weathered cedar
        "#7D523E", // muted terracotta wood
        "#54636D", // dusty slate blue
        "#5A4634"  // dark cypress joinery
    ]),
    cloths: Object.freeze([
        "#9E4B3E", // faded madder red
        "#4B687D", // faded indigo blue
        "#C49A58"  // dusty ochre
    ]),
    dado: Object.freeze([
        "#BFA888",
        "#9EB0B2",
        "#C4A188",
        "#AEB49E"
    ])
});

/**
 * 20 canonical modular bazaar house presets (1x1 x 8, 1x2 x 8, 2x2 x 4)
 * covering ALL 14 fronts and ALL 9 tops so 20 houses in a row never repeat.
 */
export const BAZAAR_HOUSE_PRESETS = Object.freeze([
    // 1x1 (8 pieces: 1–3 floors)
    { id: "n-1950-bazaar-house-01", widthTiles: 1, heightTiles: 1, floors: 1, front: "shop-opening",    top: "water-jars",        cantileverOverLane: false, setbackUpperBox: false, sharedSides: { left: true,  right: true,  back: false, front: false } },
    { id: "n-1950-bazaar-house-02", widthTiles: 1, heightTiles: 1, floors: 2, front: "studded-door",    top: "parapet-terrace",   cantileverOverLane: true,  setbackUpperBox: false, sharedSides: { left: true,  right: true,  back: false, front: false } },
    { id: "n-1950-bazaar-house-03", widthTiles: 1, heightTiles: 1, floors: 2, front: "sabil-niche",     top: "low-dome",          cantileverOverLane: false, setbackUpperBox: false, sharedSides: { left: true,  right: false, back: false, front: false } },
    { id: "n-1950-bazaar-house-04", widthTiles: 1, heightTiles: 1, floors: 1, front: "baker-arch",      top: "pergola-trellis",   cantileverOverLane: false, setbackUpperBox: false, sharedSides: { left: true,  right: true,  back: false, front: false } },
    { id: "n-1950-bazaar-house-05", widthTiles: 1, heightTiles: 1, floors: 2, front: "blind-wall",      top: "washing-lines",     cantileverOverLane: false, setbackUpperBox: false, sharedSides: { left: true,  right: true,  back: false, front: false } },
    { id: "n-1950-bazaar-house-06", widthTiles: 1, heightTiles: 1, floors: 3, front: "mashrabiya-bay",  top: "wind-scoop",        cantileverOverLane: true,  setbackUpperBox: false, sharedSides: { left: true,  right: true,  back: false, front: false } },
    { id: "n-1950-bazaar-house-07", widthTiles: 1, heightTiles: 1, floors: 2, front: "corner-buttress", top: "roof-room",         cantileverOverLane: false, setbackUpperBox: true,  sharedSides: { left: false, right: true,  back: false, front: false } },
    { id: "n-1950-bazaar-house-08", widthTiles: 1, heightTiles: 1, floors: 2, front: "dead-end-arch",   top: "parapet-terrace",   cantileverOverLane: false, setbackUpperBox: false, sharedSides: { left: true,  right: true,  back: true,  front: false } },
    // 1x2 (8 pieces: 2–4 floors, cantilevered beams & outside stairs)
    { id: "n-1950-bazaar-house-09", widthTiles: 1, heightTiles: 2, floors: 2, front: "copper-workshop", top: "washing-lines",     cantileverOverLane: false, setbackUpperBox: true,  sharedSides: { left: true,  right: true,  back: false, front: false } },
    { id: "n-1950-bazaar-house-10", widthTiles: 1, heightTiles: 2, floors: 3, front: "twin-mashrabiya", top: "roof-room",         cantileverOverLane: true,  setbackUpperBox: true,  sharedSides: { left: true,  right: true,  back: false, front: false } },
    { id: "n-1950-bazaar-house-11", widthTiles: 1, heightTiles: 2, floors: 3, front: "arched-door",     top: "pigeon-loft",       cantileverOverLane: false, setbackUpperBox: false, sharedSides: { left: true,  right: false, back: false, front: false } },
    { id: "n-1950-bazaar-house-12", widthTiles: 1, heightTiles: 2, floors: 2, front: "outside-stair",   top: "roof-bridge-stair", cantileverOverLane: false, setbackUpperBox: true,  sharedSides: { left: false, right: true,  back: false, front: false } },
    { id: "n-1950-bazaar-house-13", widthTiles: 1, heightTiles: 2, floors: 4, front: "arched-loggia",   top: "parapet-terrace",   cantileverOverLane: true,  setbackUpperBox: false, sharedSides: { left: true,  right: true,  back: false, front: false } },
    { id: "n-1950-bazaar-house-14", widthTiles: 1, heightTiles: 2, floors: 2, front: "weaver-workshop", top: "water-jars",        cantileverOverLane: false, setbackUpperBox: false, sharedSides: { left: true,  right: true,  back: false, front: false } },
    { id: "n-1950-bazaar-house-15", widthTiles: 1, heightTiles: 2, floors: 3, front: "shop-opening",    top: "pergola-trellis",   cantileverOverLane: true,  setbackUpperBox: true,  sharedSides: { left: true,  right: true,  back: false, front: false } },
    { id: "n-1950-bazaar-house-16", widthTiles: 1, heightTiles: 2, floors: 4, front: "mashrabiya-bay",  top: "wind-scoop",        cantileverOverLane: false, setbackUpperBox: true,  sharedSides: { left: true,  right: true,  back: false, front: false } },
    // 2x2 (4 pieces: 2–4 floors, stacked boxes, domes, pigeon loft & roof stairs)
    { id: "n-1950-bazaar-house-17", widthTiles: 2, heightTiles: 2, floors: 2, front: "arched-loggia",   top: "low-dome",          cantileverOverLane: false, setbackUpperBox: true,  sharedSides: { left: true,  right: true,  back: false, front: false } },
    { id: "n-1950-bazaar-house-18", widthTiles: 2, heightTiles: 2, floors: 3, front: "twin-mashrabiya", top: "pigeon-loft",       cantileverOverLane: true,  setbackUpperBox: true,  sharedSides: { left: true,  right: false, back: false, front: false } },
    { id: "n-1950-bazaar-house-19", widthTiles: 2, heightTiles: 2, floors: 3, front: "copper-workshop", top: "roof-bridge-stair", cantileverOverLane: false, setbackUpperBox: true,  sharedSides: { left: false, right: true,  back: false, front: false } },
    { id: "n-1950-bazaar-house-20", widthTiles: 2, heightTiles: 2, floors: 4, front: "studded-door",    top: "roof-room",         cantileverOverLane: true,  setbackUpperBox: true,  sharedSides: { left: true,  right: true,  back: false, front: false } }
]);

/** Deterministic headroom calculation keeping 1–4 floor + stacked roof structures unclipped. */
export function bazaarHeadroomFor(preset) {
    const base = preset.floors * 0.46;
    const roofExtra = preset.top === "pigeon-loft" ? 0.72
        : preset.top === "wind-scoop" ? 0.62
        : (preset.setbackUpperBox || preset.top === "roof-room" || preset.top === "roof-bridge-stair") ? 0.56
        : preset.top === "low-dome" ? 0.48
        : 0.36;
    const worldH = base + roofExtra + 0.55; // smoke/washing/cantilever clearance
    return Number(Math.max(1.8, Math.ceil(worldH * 1.15 * 10) / 10).toFixed(1));
}

function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length) % arr.length];
}

/** Generate a deterministic bazaar house spec from seed and optional overrides. */
export function generateBazaarHouseSpec(seed = 1, overrides = {}) {
    const rng = createSeededRng(seed >>> 0);
    const presetIdx = Number.isInteger(overrides.presetIndex)
        ? ((overrides.presetIndex % BAZAAR_HOUSE_PRESETS.length) + BAZAAR_HOUSE_PRESETS.length) % BAZAAR_HOUSE_PRESETS.length
        : null;
    const preset = presetIdx !== null ? BAZAAR_HOUSE_PRESETS[presetIdx] : null;

    const fp = preset
        ? { w: preset.widthTiles, h: preset.heightTiles }
        : pick(rng, BAZAAR_FOOTPRINTS);

    const spec = {
        seed: (seed >>> 0) || 1,
        presetIndex: presetIdx,
        widthTiles: fp.w,
        heightTiles: fp.h,
        floors: preset ? preset.floors : 1 + Math.floor(rng() * 4),
        floorH: 0.46,
        front: preset ? preset.front : pick(rng, BAZAAR_FRONTS),
        top: preset ? preset.top : pick(rng, BAZAAR_TOPS),
        wallHex: preset ? BAZAAR_PALETTE.walls[presetIdx % BAZAAR_PALETTE.walls.length] : pick(rng, BAZAAR_PALETTE.walls),
        lowerStoneHex: preset ? BAZAAR_PALETTE.lowerStone[presetIdx % BAZAAR_PALETTE.lowerStone.length] : pick(rng, BAZAAR_PALETTE.lowerStone),
        trimHex: preset ? BAZAAR_PALETTE.trim[presetIdx % BAZAAR_PALETTE.trim.length] : pick(rng, BAZAAR_PALETTE.trim),
        dadoHex: pick(rng, BAZAAR_PALETTE.dado),
        cantileverOverLane: preset ? preset.cantileverOverLane : (rng() < 0.35),
        setbackUpperBox: preset ? preset.setbackUpperBox : (fp.h >= 2 && rng() < 0.45),
        sharedSides: preset ? { ...preset.sharedSides } : { left: true, right: true, back: false, front: false },
        hillStep: 0,
        doorSide: rng() < 0.5 ? "left" : "right",
        wear: Number((0.18 + rng() * 0.42).toFixed(2))
    };

    if (overrides && typeof overrides === "object") {
        const { presetIndex: _pi, ...rest } = overrides;
        Object.assign(spec, rest);
        if (overrides.sharedSides) spec.sharedSides = { ...spec.sharedSides, ...overrides.sharedSides };
    }
    if (spec.floors < 2) spec.cantileverOverLane = false;
    return spec;
}

export function bazaarSignature(spec) {
    return `${spec.widthTiles}x${spec.heightTiles}:${spec.floors}F:${spec.front}:${spec.top}:${spec.cantileverOverLane ? "C" : "F"}:${spec.wallHex}`;
}

/**
 * Generate a full 30-house bazaar quarter layout:
 *   - 20 taller/mixed back-row houses (far side of narrow lane, 1–4 floors, climbing & stacked)
 *   - 10 lower front-row edge shops (1–2 floors, spaced/stepped along near edge so pedestrians,
 *     stalls, cats, and glowing lanterns inside the lane remain clearly visible from 45°)
 *   - over-lane layer elements (arches, bridge rooms, reed lattices, hanging cloths)
 *   - in-lane stalls, sacks/pots/cats, and merchant cart
 *   - hill steps when `hilly: true` (half-floor stepping!)
 */
export function generateBazaarStreetLayout(count = 30, { seed = 3101, hilly = false } = {}) {
    const rng = createSeededRng(seed);
    const total = Math.max(20, count);
    const backCount = Math.ceil((total * 2) / 3); // 20 for count=30
    const frontCount = total - backCount;         // 10 for count=30

    const backRow = [];
    const seen20 = new Set();
    let xCursor = 0;

    for (let i = 0; i < backCount; i++) {
        const presetIdx = i % BAZAAR_HOUSE_PRESETS.length;
        const base = BAZAAR_HOUSE_PRESETS[presetIdx];
        // Guarantee distinct signature across the 20-house window
        let spec = generateBazaarHouseSpec(seed + i * 29, {
            presetIndex: presetIdx,
            hillStep: hilly ? Math.floor((backCount - 1 - i) / 3) : 0,
            sharedSides: {
                left: i > 0,
                right: i < backCount - 1,
                back: false,
                front: false
            }
        });
        if (seen20.has(bazaarSignature(spec))) {
            spec = {
                ...spec,
                wallHex: BAZAAR_PALETTE.walls[(i + 3) % BAZAAR_PALETTE.walls.length],
                floors: Math.max(1, Math.min(4, spec.floors + (i % 2 === 0 ? 1 : -1)))
            };
        }
        seen20.add(bazaarSignature(spec));
        const widthTiles = base.widthTiles;
        backRow.push({
            ...spec,
            row: "back",
            x: xCursor + widthTiles * 0.5,
            z: -(spec.heightTiles * 0.5 + 0.72)
        });
        xCursor += widthTiles;
    }

    // Lower front-row shops (1–2 floors, staggered with openings so lane interior stays readable!)
    const frontRow = [];
    const stride = xCursor / Math.max(1, frontCount);
    for (let j = 0; j < frontCount; j++) {
        const bx = Math.round(j * stride) + 0.5;
        const fronts1F = ["shop-opening", "copper-workshop", "weaver-workshop", "baker-arch", "sabil-niche", "studded-door", "blind-wall", "arched-door"];
        const tops1F = ["parapet-terrace", "water-jars", "pergola-trellis", "washing-lines"];
        const spec = generateBazaarHouseSpec(seed + 500 + j * 41, {
            widthTiles: 1,
            heightTiles: 1,
            floors: j % 4 === 0 ? 2 : 1,
            front: fronts1F[j % fronts1F.length],
            top: tops1F[j % tops1F.length],
            cantileverOverLane: false,
            setbackUpperBox: false,
            wallHex: BAZAAR_PALETTE.walls[(j * 2 + 1) % BAZAAR_PALETTE.walls.length],
            hillStep: hilly ? Math.max(0, Math.floor((backCount - 1 - Math.floor((bx / xCursor) * backCount)) / 3)) : 0,
            sharedSides: { left: false, right: false, back: false, front: false }
        });
        frontRow.push({
            ...spec,
            row: "front",
            x: bx,
            z: 1.25
        });
    }

    // Over-lane layer spanning the narrow lane between backRow and frontRow
    const overLane = [];
    for (let ox = 2; ox < xCursor - 1; ox += 4) {
        const kind = BAZAAR_OVER_LANE_KINDS[Math.floor(ox / 4) % BAZAAR_OVER_LANE_KINDS.length];
        overLane.push({
            kind,
            x: ox,
            z: -0.02,
            hillStep: hilly ? Math.max(0, Math.floor((backCount - 1 - Math.floor((ox / xCursor) * backCount)) / 3)) : 0,
            seed: seed + 900 + Math.floor(rng() * 100)
        });
    }

    // In-lane stalls, sacks/pots/cats, and merchant cart
    const laneProps = [];
    for (let lx = 1.2; lx < xCursor - 0.8; lx += 2.6) {
        const kind = BAZAAR_LANE_PROP_KINDS[Math.floor(lx / 2.6) % BAZAAR_LANE_PROP_KINDS.length];
        laneProps.push({
            kind,
            x: Number(lx.toFixed(2)),
            z: -0.35 + (laneProps.length % 2) * 0.45,
            hillStep: hilly ? Math.max(0, Math.floor((backCount - 1 - Math.floor((lx / xCursor) * backCount)) / 3)) : 0,
            seed: seed + 1200 + laneProps.length * 13
        });
    }

    return {
        count: backRow.length + frontRow.length,
        streetSpanTiles: xCursor,
        hilly,
        backRow,
        frontRow,
        overLane,
        laneProps
    };
}
