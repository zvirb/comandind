/**
 * CV39 — Single source of truth catalog for 22 1950s town service buildings
 * (11 base IDs matching `play-as-civilians.json` × European / `-desert`).
 */

const BASES = [
    ["first-aid-tent", "First aid tent (pale blue marker)", 1, 1, 1.7, 4],
    ["hand-pump-shed", "Hand pump shed", 1, 1, 1.6, 4],
    ["kindergarten", "Kindergarten", 2, 2, 2.0, 4],
    ["old-peoples-home", "Old people's home", 2, 2, 2.1, 4],
    ["technical-college", "Technical college", 3, 2, 2.4, 4],
    ["sewage-works", "Sewage works", 3, 3, 1.9, 2],
    ["telephone-exchange", "Telephone exchange", 2, 2, 2.6, 4],
    ["tram-depot", "Tram depot", 3, 2, 2.4, 4],
    ["travel-kiosk", "Travel kiosk", 1, 1, 1.7, 4],
    ["public-shelter", "Public shelter", 2, 2, 1.6, 4],
    ["warning-siren", "Warning siren mast", 1, 1, 2.5, 1]
];

const entries = [];
for (const [slug, label, w, h, hr, facings] of BASES) {
    for (const [suffix, climate, cLabel] of [
        ["", "green", ""],
        ["-desert", "desert", " (desert)"]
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

export const TOWN_SERVICES_SPECS = Object.freeze(entries);

export const TOWN_SERVICES_BY_ID = Object.freeze(
    Object.fromEntries(entries.map((e) => [e.id, e]))
);

export const TOWN_SERVICES_CATALOG_ENTRIES = Object.freeze(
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
