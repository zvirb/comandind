/**
 * CV38 — Single source of truth catalog for 30 1950s town gathering & making
 * buildings (10 base IDs matching `play-as-civilians.json` × green / desert / snow).
 */

const BASES = [
    ["woodcutters-hut", "Woodcutter's hut", 2, 2, 2.0, 4],
    ["tree-nursery", "Tree nursery", 2, 2, 1.8, 4],
    ["orchard", "Orchard", 3, 2, 2.1, 2],
    ["town-garden", "Town garden", 1, 1, 1.4, 4],
    ["town-pit", "Small town quarry pit", 2, 2, 2.0, 4],
    ["lime-kiln", "Stone lime kiln", 1, 1, 2.1, 4],
    ["brickworks", "Ring-kiln brickworks", 3, 3, 3.3, 4],
    ["slaughterhouse", "Municipal abattoir", 2, 2, 2.2, 4],
    ["smokehouse", "Curing smokehouse", 1, 1, 2.0, 4],
    ["brewery", "Brewery", 3, 2, 2.5, 4]
];

const entries = [];
for (const [slug, label, w, h, hr, facings] of BASES) {
    for (const [suffix, climate, cLabel] of [
        ["", "green", ""],
        ["-desert", "desert", " (desert)"],
        ["-snow", "winter", " (snow)"]
    ]) {
        const displayName = slug === "brewery" && climate === "desert"
            ? "Lemonade works (desert)"
            : `${label}${cLabel}`;
        entries.push(Object.freeze({
            id: `n-1950-${slug}${suffix}`,
            name: displayName,
            kind: slug,
            climate,
            width: w,
            height: h,
            headroomTiles: hr,
            facings
        }));
    }
}

export const TOWN_GATHERING_SPECS = Object.freeze(entries);

export const TOWN_GATHERING_BY_ID = Object.freeze(
    Object.fromEntries(entries.map((e) => [e.id, e]))
);

export const TOWN_GATHERING_CATALOG_ENTRIES = Object.freeze(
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
