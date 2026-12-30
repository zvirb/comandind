/**
 * DS13 Unit art spec catalog for all 16 unit roles across all three factions.
 *
 * Upgraded to Three.js HD PBR pre-rendered sprite-sheet dimensions while
 * keeping legacy `cameoScale`/`cameoOffsetY` until Factions B and C migrate
 * off `scripts/art/cameo.js`. Pure ESM so it can be imported by renderers,
 * atlas generators, `draw.js` wrappers, and Jest tests without a browser.
 */

export const FACINGS = 16;

/**
 * SZ01 role size factors (Markus, 26 Dec 2026):
 * builder 3x, crystal harvester 1.5x, food harvester 1x, metal truck 2x,
 * mobile mine 2x (the three new vehicles measured against the base harvester);
 * all other roles 1x.
 */
export const ROLE_SIZE_FACTORS = Object.freeze({
    builder: 3,
    harvester: 1.5,
    "food-harvester": 1,
    "metal-truck": 2,
    "mine-truck": 2,
    "mobile-mine": 2,
    "oil-rig": 2,
    "offshore-oil-rig": 2,
    "tanker-barge": 2,
    "supply-truck": 1,
    train: 2,
    gunboat: 1,
    "landing-craft": 1,
    frigate: 2,
    cruiser: 2,
    "aircraft-carrier": 2,
    rifle: 1,
    rocket: 1,
    engineer: 1,
    scout: 1,
    apc: 1,
    "light-tank": 1,
    "main-tank": 1,
    artillery: 1,
    aa: 1,
    "special-1": 1,
    "special-2": 1,
    air: 1,
    "heavy-tank": 1,
    bomber: 1
});

/**
 * Drawings that are larger than others of their role. Geneva's airships are five
 * tiles long (Markus, 28 Dec 2026: "the blimp bombers need to be much larger").
 */
export const UNIT_SIZE_FACTORS = Object.freeze({
    "c-bomber": 4,
    "c-1950-helium-airship": 4
});

/** Per-faction unit texture memory ceiling in bytes (masks included). */
export const MAX_FACTION_TEXTURE_BYTES = 256 * 1024 * 1024;

/** Conservative bounding-box fill ratio after transparent-edge trimming. */
export const ESTIMATED_TRIM_RATIO = 0.45;

/**
 * SZ01 pixel density per role (atlas pixels per game pixel).
 * Density 2 keeps combat units razor-sharp at 200% zoom and HiDPI screens.
 * Oversized vehicles (`builder` 300px, `harvester` 126px, `metal-truck` 168px,
 * `mobile-mine` 168px, `bomber` 108px) use density 1 so every faction stays
 * under the 256 MB texture budget (masks included) while still gaining huge
 * pixel counts over the old renders.
 */
export const DEFAULT_DENSITY_BY_ROLE = Object.freeze({
    builder: 1,
    harvester: 1,
    "metal-truck": 1,
    "mine-truck": 1,
    "mobile-mine": 1,
    "oil-rig": 1,
    "offshore-oil-rig": 1,
    "tanker-barge": 1,
    train: 1,
    frigate: 1,
    cruiser: 1,
    "aircraft-carrier": 1,
    bomber: 1
});

export function getRoleSizeFactor(role) {
    return ROLE_SIZE_FACTORS[role] ?? 1;
}

export function getRoleDensity(role) {
    return DEFAULT_DENSITY_BY_ROLE[role] ?? 2;
}

/**
 * Compute scaled game-pixel frame, atlas-pixel frame, anchor, and PPM for a role
 * applying SZ01 size factors and pixel density. `id` is the drawing, such as `c-bomber`.
 */
export function getUnitRenderSpec(role, id = null) {
    const spec = UNIT_SPECS[role];
    if (!spec) throw new Error(`Unknown unit role: ${role}`);
    const sizeFactor = UNIT_SIZE_FACTORS[id] ?? getRoleSizeFactor(role);
    const density = getRoleDensity(role);
    const gameWidth = Math.round(spec.size[0] * sizeFactor);
    const gameHeight = Math.round(spec.size[1] * sizeFactor);
    const atlasWidth = gameWidth * density;
    const atlasHeight = gameHeight * density;
    return {
        role,
        sizeFactor,
        density,
        displayScale: 1 / density,
        gameSize: Object.freeze([gameWidth, gameHeight]),
        atlasSize: Object.freeze([atlasWidth, atlasHeight]),
        anchor: spec.anchor,
        pixelsPerMeter: spec.pixelsPerMeter * sizeFactor * density,
        basePixelsPerMeter: spec.pixelsPerMeter
    };
}

/**
 * Estimate RGBA texture memory for a faction (color + team masks included).
 */
export function estimateFactionTextureMemory({
    roles = UNIT_ROLES,
    trimRatio = ESTIMATED_TRIM_RATIO,
    includeTeamMasks = true
} = {}) {
    const layerMult = includeTeamMasks ? 2 : 1;
    let untrimmedBytes = 0;
    const byRole = {};
    for (const role of roles) {
        const spec = UNIT_SPECS[role];
        if (!spec) continue;
        const render = getUnitRenderSpec(role);
        const framesPerFacing = Object.values(spec.animations).reduce((sum, a) => sum + a.frames, 0);
        const totalFrames = framesPerFacing * FACINGS;
        const rawBytes = render.atlasSize[0] * render.atlasSize[1] * 4 * totalFrames * layerMult;
        untrimmedBytes += rawBytes;
        byRole[role] = {
            gameSize: render.gameSize,
            atlasSize: render.atlasSize,
            density: render.density,
            totalFrames,
            untrimmedBytes: rawBytes,
            estimatedTrimmedBytes: Math.round(rawBytes * trimRatio)
        };
    }
    const estimatedTrimmedBytes = Math.round(untrimmedBytes * trimRatio);
    return {
        untrimmedBytes,
        estimatedTrimmedBytes,
        untrimmedMB: untrimmedBytes / (1024 * 1024),
        estimatedTrimmedMB: estimatedTrimmedBytes / (1024 * 1024),
        withinBudget: estimatedTrimmedBytes <= MAX_FACTION_TEXTURE_BYTES,
        byRole
    };
}

export const UNIT_ROLES = Object.freeze([
    "builder",
    "harvester",
    "rifle",
    "rocket",
    "engineer",
    "scout",
    "apc",
    "light-tank",
    "main-tank",
    "artillery",
    "aa",
    "special-1",
    "special-2",
    "air",
    "heavy-tank",
    "bomber"
]);

/** Working vehicles, trains and ships shared across both eras (U21-U35). */
export const WORKING_UNIT_ROLES = Object.freeze([
    "food-harvester",
    "mine-truck",
    "mobile-mine",
    "supply-truck",
    "train",
    "oil-rig",
    "offshore-oil-rig",
    "tanker-barge",
    "gunboat",
    "landing-craft",
    "frigate",
    "cruiser",
    "aircraft-carrier"
]);

export const FACTION_PREFIXES = Object.freeze({
    a: "factionA",
    b: "factionB",
    c: "factionC"
});

export const NEUTRAL_UNIT_ROLES = Object.freeze(["civilian"]);

const CIVILIAN_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 4, fps: 2, loop: true }),
    move: Object.freeze({ frames: 12, fps: 19, loop: true }),
    flee: Object.freeze({ frames: 8, fps: 16, loop: true }),
    death: Object.freeze({ frames: 6, fps: 10, loop: false })
});

export const NEUTRAL_UNIT_SPECS = Object.freeze({
    civilian: Object.freeze({
        name: "Civilian",
        sizeClass: "infantry",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.72]),
        pixelsPerMeter: 8.8,
        cameoZoom: 0.72,
        cameoScale: 3.1,
        cameoOffsetY: 28,
        isAir: false,
        team: false,
        animations: CIVILIAN_ANIMS
    })
});

/** A match times these itself, by distance and by shots (src/rendering/infantryMotion.js); `fps` is for viewers. */
const INFANTRY_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 4, fps: 2, loop: true }),
    move: Object.freeze({ frames: 12, fps: 19, loop: true }),
    aim: Object.freeze({ frames: 2, fps: 14, loop: false }),
    fire: Object.freeze({ frames: 3, fps: 12, loop: false }),
    prone: Object.freeze({ frames: 2, fps: 6, loop: true }),
    death: Object.freeze({ frames: 6, fps: 10, loop: false })
});

const VEHICLE_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 1, fps: 1, loop: true }),
    move: Object.freeze({ frames: 2, fps: 10, loop: true }),
    fire: Object.freeze({ frames: 2, fps: 12, loop: false }),
    death: Object.freeze({ frames: 3, fps: 10, loop: false })
});

const BUILDER_ANIMS = Object.freeze({
    ...VEHICLE_ANIMS,
    deploy: Object.freeze({ frames: 4, fps: 8, loop: false })
});

const HARVESTER_ANIMS = Object.freeze({
    ...VEHICLE_ANIMS,
    harvest: Object.freeze({ frames: 3, fps: 8, loop: true })
});

const AIR_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 16, loop: true }),
    move: Object.freeze({ frames: 2, fps: 16, loop: true }),
    fire: Object.freeze({ frames: 2, fps: 12, loop: false }),
    death: Object.freeze({ frames: 3, fps: 12, loop: false })
});

const FOOD_HARVESTER_ANIMS = Object.freeze({
    ...VEHICLE_ANIMS,
    harvest: Object.freeze({ frames: 4, fps: 8, loop: true }),
    full: Object.freeze({ frames: 1, fps: 1, loop: true })
});

const HAULER_ANIMS = Object.freeze({
    ...VEHICLE_ANIMS,
    load: Object.freeze({ frames: 3, fps: 6, loop: false }),
    unload: Object.freeze({ frames: 3, fps: 6, loop: false })
});

const MOBILE_MINE_ANIMS = Object.freeze({
    ...VEHICLE_ANIMS,
    deploy: Object.freeze({ frames: 3, fps: 8, loop: false }),
    dig: Object.freeze({ frames: 2, fps: 8, loop: true }),
    harvest: Object.freeze({ frames: 3, fps: 8, loop: true }),
    spent: Object.freeze({ frames: 1, fps: 1, loop: true })
});

const OIL_RIG_ANIMS = Object.freeze({
    ...VEHICLE_ANIMS,
    deploy: Object.freeze({ frames: 3, fps: 8, loop: false }),
    pump: Object.freeze({ frames: 3, fps: 8, loop: true }),
    harvest: Object.freeze({ frames: 3, fps: 8, loop: true })
});

const SUPPLY_TRUCK_ANIMS = Object.freeze({
    ...VEHICLE_ANIMS,
    supply: Object.freeze({ frames: 2, fps: 6, loop: true }),
    empty: Object.freeze({ frames: 1, fps: 1, loop: true })
});

const TRAIN_ANIMS = Object.freeze({
    ...VEHICLE_ANIMS,
    loaded: Object.freeze({ frames: 2, fps: 10, loop: true }),
    armoured: Object.freeze({ frames: 2, fps: 10, loop: true })
});

const SHIP_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 3, loop: true }),
    move: Object.freeze({ frames: 2, fps: 10, loop: true }),
    fire: Object.freeze({ frames: 2, fps: 12, loop: false }),
    death: Object.freeze({ frames: 3, fps: 8, loop: false })
});

const LANDING_CRAFT_ANIMS = Object.freeze({
    ...SHIP_ANIMS,
    unload: Object.freeze({ frames: 3, fps: 8, loop: false })
});

export const CAMEO_SPEC = Object.freeze({
    size: Object.freeze([144, 108]),
    anchor: Object.freeze([0.5, 0.5]),
    facings: 1,
    team: true,
    animations: Object.freeze({
        idle: Object.freeze({ frames: 1, fps: 1, loop: true })
    })
});

export const UNIT_SPECS = Object.freeze({
    builder: Object.freeze({
        name: "Builder vehicle",
        sizeClass: "heavy",
        size: Object.freeze([100, 100]),
        anchor: Object.freeze([0.5, 0.60]),
        pixelsPerMeter: 9.6,
        cameoZoom: 1.48,
        cameoScale: 1.32,
        cameoOffsetY: 16,
        isAir: false,
        animations: BUILDER_ANIMS
    }),
    harvester: Object.freeze({
        name: "Harvester",
        sizeClass: "medium",
        size: Object.freeze([84, 84]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 10.2,
        cameoZoom: 1.65,
        cameoScale: 1.85,
        cameoOffsetY: 12,
        isAir: false,
        animations: HARVESTER_ANIMS
    }),
    rifle: Object.freeze({
        name: "Rifle infantry",
        sizeClass: "infantry",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.72]),
        pixelsPerMeter: 8.8,
        cameoZoom: 0.72,
        cameoScale: 3.1,
        cameoOffsetY: 28,
        isAir: false,
        animations: INFANTRY_ANIMS
    }),
    rocket: Object.freeze({
        name: "Anti-armour infantry",
        sizeClass: "infantry",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.72]),
        pixelsPerMeter: 8.8,
        cameoZoom: 0.72,
        cameoScale: 3.1,
        cameoOffsetY: 28,
        isAir: false,
        animations: INFANTRY_ANIMS
    }),
    engineer: Object.freeze({
        name: "Engineer",
        sizeClass: "infantry",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.72]),
        pixelsPerMeter: 8.8,
        cameoZoom: 0.72,
        cameoScale: 3.1,
        cameoOffsetY: 28,
        isAir: false,
        animations: INFANTRY_ANIMS
    }),
    scout: Object.freeze({
        name: "Scout vehicle",
        sizeClass: "light",
        size: Object.freeze([72, 72]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 10.2,
        cameoZoom: 1.95,
        cameoScale: 2.15,
        cameoOffsetY: 12,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    apc: Object.freeze({
        name: "Armoured transport",
        sizeClass: "light",
        size: Object.freeze([72, 72]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 10.2,
        cameoZoom: 1.85,
        cameoScale: 2.05,
        cameoOffsetY: 12,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    "light-tank": Object.freeze({
        name: "Light tank",
        sizeClass: "light",
        size: Object.freeze([72, 72]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 9.6,
        cameoZoom: 1.90,
        cameoScale: 2.1,
        cameoOffsetY: 12,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    "main-tank": Object.freeze({
        name: "Main battle tank",
        sizeClass: "medium",
        size: Object.freeze([84, 84]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 10.2,
        cameoZoom: 1.65,
        cameoScale: 1.9,
        cameoOffsetY: 12,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    artillery: Object.freeze({
        name: "Artillery",
        sizeClass: "medium",
        size: Object.freeze([84, 84]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 10.2,
        cameoZoom: 1.60,
        cameoScale: 1.78,
        cameoOffsetY: 14,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    aa: Object.freeze({
        name: "Anti-air vehicle",
        sizeClass: "light",
        size: Object.freeze([72, 72]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 10.2,
        cameoZoom: 1.80,
        cameoScale: 2.0,
        cameoOffsetY: 14,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    "special-1": Object.freeze({
        name: "Signature unit 1",
        sizeClass: "heavy",
        size: Object.freeze([100, 100]),
        anchor: Object.freeze([0.5, 0.60]),
        pixelsPerMeter: 9.2,
        cameoZoom: 1.50,
        cameoScale: 1.5,
        cameoOffsetY: 14,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    "special-2": Object.freeze({
        name: "Signature unit 2",
        sizeClass: "medium",
        size: Object.freeze([84, 84]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 10.2,
        cameoZoom: 1.65,
        cameoScale: 1.85,
        cameoOffsetY: 12,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    air: Object.freeze({
        name: "Attack aircraft",
        sizeClass: "air",
        size: Object.freeze([88, 88]),
        anchor: Object.freeze([0.5, 0.50]),
        pixelsPerMeter: 10.5,
        cameoZoom: 1.48,
        cameoScale: 1.38,
        cameoOffsetY: 10,
        isAir: true,
        animations: AIR_ANIMS
    }),
    "heavy-tank": Object.freeze({
        name: "Heavy assault tank",
        sizeClass: "heavy",
        size: Object.freeze([100, 100]),
        anchor: Object.freeze([0.5, 0.60]),
        pixelsPerMeter: 9.6,
        cameoZoom: 1.42,
        cameoScale: 1.30,
        cameoOffsetY: 16,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    bomber: Object.freeze({
        name: "Bomber",
        sizeClass: "bomber",
        size: Object.freeze([108, 108]),
        anchor: Object.freeze([0.5, 0.50]),
        pixelsPerMeter: 8.0,
        cameoZoom: 1.25,
        cameoScale: 1.02,
        cameoOffsetY: 12,
        isAir: true,
        animations: AIR_ANIMS
    }),
    "food-harvester": Object.freeze({
        name: "Food harvester",
        sizeClass: "medium",
        size: Object.freeze([84, 84]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 10.2,
        cameoZoom: 1.65,
        cameoScale: 1.85,
        cameoOffsetY: 12,
        isAir: false,
        animations: FOOD_HARVESTER_ANIMS
    }),
    "mine-truck": Object.freeze({
        name: "Mine truck",
        sizeClass: "medium",
        size: Object.freeze([84, 84]),
        anchor: Object.freeze([0.5, 0.60]),
        pixelsPerMeter: 10.2,
        cameoZoom: 1.58,
        cameoScale: 1.65,
        cameoOffsetY: 14,
        isAir: false,
        animations: HAULER_ANIMS
    }),
    "mobile-mine": Object.freeze({
        name: "Mobile mine",
        sizeClass: "medium",
        size: Object.freeze([84, 84]),
        anchor: Object.freeze([0.5, 0.60]),
        pixelsPerMeter: 9.8,
        cameoZoom: 1.52,
        cameoScale: 1.60,
        cameoOffsetY: 14,
        isAir: false,
        animations: MOBILE_MINE_ANIMS
    }),
    "supply-truck": Object.freeze({
        name: "Supply truck",
        sizeClass: "medium",
        size: Object.freeze([84, 84]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 10.2,
        cameoZoom: 1.65,
        cameoScale: 1.85,
        cameoOffsetY: 12,
        isAir: false,
        animations: SUPPLY_TRUCK_ANIMS
    }),
    train: Object.freeze({
        name: "Goods train",
        sizeClass: "medium",
        size: Object.freeze([84, 84]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 9.2,
        cameoZoom: 1.48,
        cameoScale: 1.55,
        cameoOffsetY: 14,
        isAir: false,
        animations: TRAIN_ANIMS
    }),
    "oil-rig": Object.freeze({
        name: "Oil rig",
        sizeClass: "medium",
        size: Object.freeze([84, 84]),
        anchor: Object.freeze([0.5, 0.60]),
        pixelsPerMeter: 9.6,
        cameoZoom: 1.50,
        cameoScale: 1.58,
        cameoOffsetY: 14,
        isAir: false,
        animations: OIL_RIG_ANIMS
    }),
    "offshore-oil-rig": Object.freeze({
        name: "Offshore oil rig",
        sizeClass: "medium",
        size: Object.freeze([84, 84]),
        anchor: Object.freeze([0.5, 0.60]),
        pixelsPerMeter: 9.6,
        cameoZoom: 1.50,
        cameoScale: 1.58,
        cameoOffsetY: 14,
        isAir: false,
        animations: OIL_RIG_ANIMS
    }),
    "tanker-barge": Object.freeze({
        name: "Tanker barge",
        sizeClass: "medium",
        size: Object.freeze([84, 84]),
        anchor: Object.freeze([0.5, 0.60]),
        pixelsPerMeter: 9.8,
        cameoZoom: 1.54,
        cameoScale: 1.62,
        cameoOffsetY: 14,
        isAir: false,
        animations: HAULER_ANIMS
    }),
    gunboat: Object.freeze({
        name: "Patrol gunboat",
        sizeClass: "medium",
        size: Object.freeze([84, 84]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 9.4,
        cameoZoom: 1.62,
        cameoScale: 1.75,
        cameoOffsetY: 12,
        isAir: false,
        animations: SHIP_ANIMS
    }),
    "landing-craft": Object.freeze({
        name: "Landing craft",
        sizeClass: "medium",
        size: Object.freeze([88, 88]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 9.2,
        cameoZoom: 1.56,
        cameoScale: 1.65,
        cameoOffsetY: 12,
        isAir: false,
        animations: LANDING_CRAFT_ANIMS
    }),
    frigate: Object.freeze({
        name: "Frigate",
        sizeClass: "heavy",
        size: Object.freeze([96, 96]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 8.6,
        cameoZoom: 1.46,
        cameoScale: 1.50,
        cameoOffsetY: 14,
        isAir: false,
        animations: SHIP_ANIMS
    }),
    cruiser: Object.freeze({
        name: "Cruiser",
        sizeClass: "heavy",
        size: Object.freeze([112, 112]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 8.0,
        cameoZoom: 1.38,
        cameoScale: 1.40,
        cameoOffsetY: 14,
        isAir: false,
        animations: SHIP_ANIMS
    }),
    "aircraft-carrier": Object.freeze({
        name: "Aircraft carrier",
        sizeClass: "heavy",
        size: Object.freeze([126, 126]),
        anchor: Object.freeze([0.5, 0.58]),
        pixelsPerMeter: 7.6,
        cameoZoom: 1.32,
        cameoScale: 1.30,
        cameoOffsetY: 14,
        isAir: false,
        animations: SHIP_ANIMS
    })
});

/** Build the sprite.json object for a unit role (DS13 / SZ01). */
export function spriteJsonForUnit(role, { faction, applyNewSizes = false, id = null } = {}) {
    const spec = UNIT_SPECS[role] ?? NEUTRAL_UNIT_SPECS[role];
    if (!spec) throw new Error(`Unknown unit role: ${role}`);
    const isNeutral = spec.team === false || faction === "neutral";
    const animations = faction === "factionC" && !spec.isAir && spec.sizeClass !== "infantry"
        ? {
            ...spec.animations,
            idle: { frames: 2, fps: 4, loop: true }
        }
        : spec.animations;
    const render = applyNewSizes && UNIT_SPECS[role] ? getUnitRenderSpec(role, id) : null;
    const out = {
        size: render ? [...render.atlasSize] : [...spec.size],
        anchor: [...spec.anchor],
        facings: FACINGS,
        team: !isNeutral,
        animations: Object.fromEntries(
            Object.entries(animations).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
    if (render) {
        out.density = render.density;
        out.displayScale = render.displayScale;
        out.sizeFactor = render.sizeFactor;
    }
    return out;
}

const TRAIN_PART_RENDERING = Object.freeze({
    engine: Object.freeze({
        centerZ: -1.55,
        pixelsPerMeter: 22,
        bogieSpacingPx: 32,
        couplerPx: Object.freeze({
            front: Object.freeze({ x: 0, y: -35 }),
            rear: Object.freeze({ x: 0, y: 35 })
        })
    }),
    wagon: Object.freeze({
        centerZ: 1.55,
        pixelsPerMeter: 22,
        bogieSpacingPx: 40,
        couplerPx: Object.freeze({
            front: Object.freeze({ x: 0, y: -34 }),
            rear: Object.freeze({ x: 0, y: 34 })
        })
    })
});

/** Render settings and sprite metadata for the independently posed 1950s train cars. */
export function trainPartRenderSpec(part) {
    const spec = TRAIN_PART_RENDERING[part];
    if (!spec) throw new Error(`Unknown train part: ${part}`);
    return spec;
}

/** Build the 32-facing atlas config for a locomotive or carriage rendered from a combined train model. */
export function spriteJsonForTrainPart(part, { faction } = {}) {
    const trainPart = trainPartRenderSpec(part);
    const out = spriteJsonForUnit("train", { faction });
    out.size = [112, 112];
    out.facings = 32;
    out.density = 1;
    out.displayScale = 1;
    out.bogieSpacingPx = trainPart.bogieSpacingPx;
    out.couplerPx = {
        front: { ...trainPart.couplerPx.front },
        rear: { ...trainPart.couplerPx.rear }
    };
    return out;
}

export const TURRET_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 1, fps: 1, loop: true }),
    fire: Object.freeze({ frames: 2, fps: 12, loop: false })
});

export const SPLIT_TURRET_UNITS = Object.freeze([
    "a-1950-line-tank",
    "a-1950-patrol-car",
    "a-1950-twin-flak-tank",
    "b-1950-quad-gun-truck",
    "c-1950-precision-tank",
    "c-1950-oscillating-light-tank",
    "c-1950-oerlikon-flak-track"
]);

/** Build the sprite.json object for a separate 16-facing turret layer (C15). */
export function spriteJsonForTurret(role, { applyNewSizes = true, turretPivot = [0, 0], padFactor = 1.4 } = {}) {
    const spec = UNIT_SPECS[role];
    if (!spec) throw new Error(`Unknown unit role: ${role}`);
    const render = applyNewSizes ? getUnitRenderSpec(role) : null;
    const baseSize = render ? render.atlasSize : spec.size;
    const tw = Math.ceil((baseSize[0] * padFactor) / 2) * 2;
    const th = Math.ceil((baseSize[1] * padFactor) / 2) * 2;
    const out = {
        size: [tw, th],
        anchor: [...spec.anchor],
        facings: FACINGS,
        team: true,
        turretPivot: [
            Math.round((turretPivot[0] || 0) * 100) / 100,
            Math.round((turretPivot[1] || 0) * 100) / 100
        ],
        animations: Object.fromEntries(
            Object.entries(TURRET_ANIMS).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
    if (render) {
        out.density = render.density;
        out.displayScale = render.displayScale;
        out.sizeFactor = render.sizeFactor;
    }
    return out;
}

/** Build the sprite.json object for a DS10 cameo icon. */
export function spriteJsonForCameo() {
    return {
        size: [...CAMEO_SPEC.size],
        anchor: [...CAMEO_SPEC.anchor],
        facings: 1,
        team: true,
        animations: { idle: { frames: 1, fps: 1, loop: true } }
    };
}

/**
 * Deterministic sheet-cell layout shared by the Three.js renderer, Python
 * post-processor, and synchronous `sliceSheet.js` atlas reader.
 * Rows = 16 facings (0..15). Columns = sorted `(animation, frame)` slots.
 */
export function getSheetLayout(spriteJson) {
    const rows = spriteJson.facings || FACINGS;
    const animNames = Object.keys(spriteJson.animations).sort();
    const columns = [];
    const colIndex = new Map();

    for (const anim of animNames) {
        const count = spriteJson.animations[anim].frames;
        for (let f = 0; f < count; f++) {
            colIndex.set(`${anim}:${f}`, columns.length);
            columns.push({ animation: anim, frame: f, totalFrames: count });
        }
    }

    return {
        rows,
        cols: columns.length,
        columns,
        slotFor(animation, frame, facing) {
            const col = colIndex.get(`${animation}:${frame}`);
            if (col === undefined) return null;
            return { col, row: facing };
        }
    };
}
