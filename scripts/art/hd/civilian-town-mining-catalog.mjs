/**
 * CV40 — Single source of truth catalog for 27 1950s mine, foundry and
 * railway buildings of a town (9 base IDs matching `play-as-civilians.json`
 * × green / desert / snow).
 */

const BASES = [
    ["town-mine", "Town mine (timber headframe)", 3, 3, 3.0, 4],
    ["winding-tower", "Steel winding tower", 3, 3, 3.4, 4],
    ["coal-drift", "Coal drift portal", 2, 2, 2.0, 4],
    ["ore-bunker", "Elevated ore bunker", 2, 2, 2.4, 4],
    ["miners-washhouse", "Miners' washhouse", 2, 2, 2.0, 4],
    ["foundry", "Town foundry", 3, 3, 3.3, 4],
    ["wayside-halt", "Wayside rail halt", 2, 1, 1.7, 4],
    ["engine-shed", "Engine shed", 3, 3, 2.6, 4],
    ["road-yard", "Road maintenance yard", 2, 2, 2.0, 4]
];

const entries = [];
for (const [slug, label, w, h, hr, facings] of BASES) {
    for (const [suffix, climate, cLabel] of [
        ["", "green", ""],
        ["-desert", "desert", " (desert)"],
        ["-snow", "winter", " (snow)"]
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

export const TOWN_MINING_SPECS = Object.freeze(entries);

export const TOWN_MINING_BY_ID = Object.freeze(
    Object.fromEntries(entries.map((e) => [e.id, e]))
);

export const TOWN_MINING_CATALOG_ENTRIES = Object.freeze(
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
