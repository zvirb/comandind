/**
 * DS13 Unit art spec catalog for all 16 unit roles across all three factions.
 *
 * Every unit has 16 clockwise facings (0 = North/-Y, 4 = East/+X, 8 = South,
 * 12 = West) and team-colour mask enabled. Pure ESM so it can be imported by
 * atlas generators, `draw.js` wrappers, and Jest tests without a browser.
 */

export const FACINGS = 16;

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

export const FACTION_PREFIXES = Object.freeze({
    a: "factionA",
    b: "factionB",
    c: "factionC"
});

const INFANTRY_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 3, loop: true }),
    move: Object.freeze({ frames: 4, fps: 10, loop: true }),
    fire: Object.freeze({ frames: 3, fps: 12, loop: false }),
    prone: Object.freeze({ frames: 2, fps: 6, loop: true }),
    death: Object.freeze({ frames: 4, fps: 10, loop: false })
});

const VEHICLE_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 1, fps: 1, loop: true }),
    move: Object.freeze({ frames: 4, fps: 12, loop: true }),
    fire: Object.freeze({ frames: 3, fps: 12, loop: false }),
    death: Object.freeze({ frames: 4, fps: 10, loop: false })
});

const BUILDER_ANIMS = Object.freeze({
    ...VEHICLE_ANIMS,
    deploy: Object.freeze({ frames: 6, fps: 8, loop: false })
});

const HARVESTER_ANIMS = Object.freeze({
    ...VEHICLE_ANIMS,
    harvest: Object.freeze({ frames: 4, fps: 8, loop: true })
});

const AIR_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 16, loop: true }),
    move: Object.freeze({ frames: 2, fps: 16, loop: true }),
    fire: Object.freeze({ frames: 2, fps: 12, loop: false }),
    death: Object.freeze({ frames: 4, fps: 12, loop: false })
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
        size: Object.freeze([80, 80]),
        anchor: Object.freeze([0.5, 0.62]),
        cameoScale: 1.32,
        cameoOffsetY: 16,
        isAir: false,
        animations: BUILDER_ANIMS
    }),
    harvester: Object.freeze({
        name: "Harvester",
        sizeClass: "medium",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.58]),
        cameoScale: 1.85,
        cameoOffsetY: 12,
        isAir: false,
        animations: HARVESTER_ANIMS
    }),
    rifle: Object.freeze({
        name: "Rifle infantry",
        sizeClass: "infantry",
        size: Object.freeze([32, 32]),
        anchor: Object.freeze([0.5, 0.72]),
        cameoScale: 3.1,
        cameoOffsetY: 28,
        isAir: false,
        animations: INFANTRY_ANIMS
    }),
    rocket: Object.freeze({
        name: "Anti-armour infantry",
        sizeClass: "infantry",
        size: Object.freeze([32, 32]),
        anchor: Object.freeze([0.5, 0.72]),
        cameoScale: 3.1,
        cameoOffsetY: 28,
        isAir: false,
        animations: INFANTRY_ANIMS
    }),
    engineer: Object.freeze({
        name: "Engineer",
        sizeClass: "infantry",
        size: Object.freeze([32, 32]),
        anchor: Object.freeze([0.5, 0.72]),
        cameoScale: 3.1,
        cameoOffsetY: 28,
        isAir: false,
        animations: INFANTRY_ANIMS
    }),
    scout: Object.freeze({
        name: "Scout vehicle",
        sizeClass: "light",
        size: Object.freeze([56, 56]),
        anchor: Object.freeze([0.5, 0.58]),
        cameoScale: 2.15,
        cameoOffsetY: 12,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    apc: Object.freeze({
        name: "Armoured transport",
        sizeClass: "light",
        size: Object.freeze([56, 56]),
        anchor: Object.freeze([0.5, 0.58]),
        cameoScale: 2.05,
        cameoOffsetY: 12,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    "light-tank": Object.freeze({
        name: "Light tank",
        sizeClass: "light",
        size: Object.freeze([56, 56]),
        anchor: Object.freeze([0.5, 0.58]),
        cameoScale: 2.1,
        cameoOffsetY: 12,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    "main-tank": Object.freeze({
        name: "Main battle tank",
        sizeClass: "medium",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.58]),
        cameoScale: 1.9,
        cameoOffsetY: 12,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    artillery: Object.freeze({
        name: "Artillery",
        sizeClass: "medium",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.58]),
        cameoScale: 1.78,
        cameoOffsetY: 14,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    aa: Object.freeze({
        name: "Anti-air vehicle",
        sizeClass: "light",
        size: Object.freeze([56, 56]),
        anchor: Object.freeze([0.5, 0.58]),
        cameoScale: 2.0,
        cameoOffsetY: 14,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    "special-1": Object.freeze({
        name: "Signature unit 1",
        sizeClass: "heavy",
        size: Object.freeze([80, 80]),
        anchor: Object.freeze([0.5, 0.62]),
        cameoScale: 1.5,
        cameoOffsetY: 14,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    "special-2": Object.freeze({
        name: "Signature unit 2",
        sizeClass: "medium",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.58]),
        cameoScale: 1.85,
        cameoOffsetY: 12,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    air: Object.freeze({
        name: "Attack aircraft",
        sizeClass: "air",
        size: Object.freeze([72, 72]),
        anchor: Object.freeze([0.5, 0.5]),
        cameoScale: 1.38,
        cameoOffsetY: 10,
        isAir: true,
        animations: AIR_ANIMS
    }),
    "heavy-tank": Object.freeze({
        name: "Heavy assault tank",
        sizeClass: "heavy",
        size: Object.freeze([80, 80]),
        anchor: Object.freeze([0.5, 0.62]),
        cameoScale: 1.30,
        cameoOffsetY: 16,
        isAir: false,
        animations: VEHICLE_ANIMS
    }),
    bomber: Object.freeze({
        name: "Bomber",
        sizeClass: "bomber",
        size: Object.freeze([96, 96]),
        anchor: Object.freeze([0.5, 0.5]),
        cameoScale: 1.02,
        cameoOffsetY: 12,
        isAir: true,
        animations: AIR_ANIMS
    })
});

/** Build the sprite.json object for a unit role (DS13). */
export function spriteJsonForUnit(role, { faction } = {}) {
    const spec = UNIT_SPECS[role];
    if (!spec) throw new Error(`Unknown unit role: ${role}`);
    // Faction C coil units shimmer subtly in idle (DS13 §7)
    const animations = faction === "factionC" && !spec.isAir && spec.sizeClass !== "infantry"
        ? {
            ...spec.animations,
            idle: { frames: 2, fps: 4, loop: true }
        }
        : spec.animations;
    return {
        size: [...spec.size],
        anchor: [...spec.anchor],
        facings: FACINGS,
        team: true,
        animations: Object.fromEntries(
            Object.entries(animations).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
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
