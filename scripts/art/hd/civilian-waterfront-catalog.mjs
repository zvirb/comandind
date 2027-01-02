/**
 * CV41 — Single source of truth catalog for 9 1950s civilian waterfront buildings
 * (3 base IDs × green / desert / alpine with snow).
 */

const BASES = [
    ["marina", "Civilian marina", 4, 3, 2.0, 4],
    ["marine-fire-police-pier", "Marine fire & police pier", 3, 2, 2.5, 4],
    ["cruise-terminal", "Cruise liner terminal", 6, 3, 2.6, 4]
];

const entries = [];
for (const [slug, label, w, h, hr, facings] of BASES) {
    for (const [suffix, climate, cLabel] of [
        ["", "green", ""],
        ["-desert", "desert", " (desert)"],
        ["-alpine", "alpine", " (alpine snow)"]
    ]) {
        entries.push(Object.freeze({
            id: `n-1950-${slug}${suffix}`,
            name: `${label}${cLabel}`,
            kind: slug,
            climate,
            width: w,
            height: h,
            headroomTiles: hr,
            facings
        }));
    }
}

export const WATERFRONT_SPECS = Object.freeze(entries);

export const WATERFRONT_BY_ID = Object.freeze(
    Object.fromEntries(entries.map((e) => [e.id, e]))
);

export const WATERFRONT_CATALOG_ENTRIES = Object.freeze(
    Object.fromEntries(
        entries.map((e) => [
            e.id,
            Object.freeze({
                name: e.name,
                width: e.width,
                height: e.height,
                headroomTiles: e.headroomTiles,
                facings: e.facings
            })
        ])
    )
);
