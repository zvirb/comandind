/**
 * CV35 — Single source of truth catalog for 108 modular pieces for parks,
 * playgrounds, avenues, paddocks, small places, and 2050 variants.
 *
 * Pure ESM (safe in Node, Jest, Vite, and headless Three.js).
 */

const entries = [];
const add = (id, name, width, height, headroomTiles, facings, meta) => {
    entries.push(Object.freeze({
        id,
        name,
        width,
        height,
        headroomTiles,
        facings,
        ...meta
    }));
};

// 1. Playground, 1950s (8)
add("n-1950-playground", "Playground (1950s composite)", 2, 2, 2.0, 4, { group: "playground", kind: "playground-composite", climate: "green", era: "1950s" });
add("n-1950-playground-swings", "Playground swings", 1, 1, 1.8, 4, { group: "playground", kind: "swings", climate: "green", era: "1950s" });
add("n-1950-playground-slide", "Playground steel slide", 1, 1, 1.8, 4, { group: "playground", kind: "slide", climate: "green", era: "1950s" });
add("n-1950-playground-seesaw", "Playground seesaw", 1, 1, 1.4, 4, { group: "playground", kind: "seesaw", climate: "green", era: "1950s" });
add("n-1950-playground-sandpit", "Playground sandpit", 1, 1, 1.2, 2, { group: "playground", kind: "sandpit", climate: "green", era: "1950s" });
add("n-1950-playground-climbing-frame", "Playground climbing frame", 1, 1, 1.8, 2, { group: "playground", kind: "climbing-frame", climate: "green", era: "1950s" });
add("n-1950-playground-merry-go-round", "Playground merry-go-round", 1, 1, 1.4, 1, { group: "playground", kind: "merry-go-round", climate: "green", era: "1950s" });
add("n-1950-playground-hopscotch", "Chalked hopscotch square", 1, 1, 1.0, 2, { group: "playground", kind: "hopscotch", climate: "green", era: "1950s" });

// 2. Park pieces: green, desert & winter (19)
add("n-1950-park-path-straight", "Park gravel path (straight)", 1, 1, 1.0, 2, { group: "park", kind: "path-straight", climate: "green", era: "1950s", joinable: true });
add("n-1950-park-path-curve", "Park gravel path (curve)", 1, 1, 1.0, 4, { group: "park", kind: "path-curve", climate: "green", era: "1950s", joinable: true });
add("n-1950-park-flower-bed-spring", "Flower bed (spring)", 1, 1, 1.2, 2, { group: "park", kind: "flower-bed", variant: "spring", climate: "green", era: "1950s" });
add("n-1950-park-flower-bed-autumn", "Flower bed (autumn)", 1, 1, 1.2, 2, { group: "park", kind: "flower-bed", variant: "autumn", climate: "green", era: "1950s" });
add("n-1950-park-flower-bed-winter", "Flower bed (winter)", 1, 1, 1.2, 2, { group: "park", kind: "flower-bed", variant: "winter", climate: "winter", era: "1950s" });
add("n-1950-park-pond-ducks", "Park pond with ducks and bridge", 2, 2, 1.6, 2, { group: "park", kind: "pond-ducks", climate: "green", era: "1950s" });
add("n-1950-park-fountain", "Stone park fountain", 1, 1, 1.8, 1, { group: "park", kind: "fountain", climate: "green", era: "1950s" });
add("n-1950-park-bandstand-octagon", "Octagonal bandstand", 2, 2, 2.5, 2, { group: "park", kind: "bandstand", climate: "green", era: "1950s" });
add("n-1950-park-statue", "Park plinth statue", 1, 1, 2.0, 4, { group: "park", kind: "statue", climate: "green", era: "1950s" });
add("n-1950-park-drinking-tap", "Park drinking tap", 1, 1, 1.4, 4, { group: "park", kind: "drinking-tap", climate: "green", era: "1950s" });
add("n-1950-park-tea-kiosk", "Park tea kiosk", 1, 1, 1.9, 4, { group: "park", kind: "tea-kiosk", climate: "green", era: "1950s" });
add("n-1950-park-chess-table", "Park stone chess table", 1, 1, 1.2, 2, { group: "park", kind: "chess-table", climate: "green", era: "1950s" });
add("n-1950-park-boat-hire-hut", "Boat hire hut", 2, 1, 1.9, 4, { group: "park", kind: "boat-hire-hut", climate: "green", era: "1950s" });
add("n-1950-park-gate-railings", "Park gate and iron railings", 2, 1, 1.8, 4, { group: "park", kind: "gate-railings", climate: "green", era: "1950s", joinable: true });
add("n-1950-park-keepers-hut", "Park keeper's hut", 1, 1, 1.8, 4, { group: "park", kind: "keepers-hut", climate: "green", era: "1950s" });
add("n-1950-park-palm-water-channel", "Desert palm garden & water channel", 2, 2, 2.4, 2, { group: "park", kind: "palm-water-channel", climate: "desert", era: "1950s" });
add("n-1950-park-shaded-arcade", "Desert shaded park arcade", 2, 1, 2.0, 4, { group: "park", kind: "shaded-arcade", climate: "desert", era: "1950s" });
add("n-1950-park-pond-icerink", "Winter park ice-rink pond", 2, 2, 1.5, 2, { group: "park", kind: "pond-icerink", climate: "winter", era: "1950s" });
add("n-1950-park-bench-snow", "Snow-dusted park bench", 1, 1, 1.2, 4, { group: "park", kind: "bench-snow", climate: "winter", era: "1950s" });

// 3. Street trees: 4 kinds x 3 climates x 3 sizes = 36
const TREE_DEFS = [
    ["green", "plane", "Plane", true],
    ["green", "linden", "Linden", true],
    ["green", "oak", "Oak", false],
    ["green", "chestnut", "Chestnut", false],
    ["desert", "date-palm", "Date palm", false],
    ["desert", "olive", "Olive", true],
    ["desert", "jacaranda", "Jacaranda", false],
    ["desert", "tamarisk", "Tamarisk", false],
    ["winter", "spruce", "Spruce", false],
    ["winter", "birch", "Birch", false],
    ["winter", "bare-elm", "Bare elm", true],
    ["winter", "pine", "Pine", false]
];
const TREE_SIZES = [
    ["sm", "small", 2.0],
    ["md", "medium", 2.6],
    ["lg", "large", 3.3]
];
for (const [climate, species, label, lgBench] of TREE_DEFS) {
    for (const [sz, szLabel, hr] of TREE_SIZES) {
        add(
            `n-1950-street-tree-${species}-${sz}`,
            `Street ${label.toLowerCase()} (${szLabel})`,
            1,
            1,
            hr,
            1,
            {
                group: "trees",
                kind: "street-tree",
                species,
                sizeCode: sz,
                climate,
                hasBench: sz === "lg" && lgBench,
                era: "1950s"
            }
        );
    }
}

// 4. Plots & paddocks (12 seamless 1-tile boundaries + 15 structures = 27)
for (const [style, label] of [
    ["post-rail", "Post and rail"],
    ["wire", "Farm wire"],
    ["hedge", "Clipped hedge"],
    ["drystone", "Dry stone wall"]
]) {
    for (const [shape, sLabel] of [
        ["straight", "straight"],
        ["corner", "corner"],
        ["gate", "gate"]
    ]) {
        add(
            `n-1950-plot-${style}-${shape}`,
            `${label} (${sLabel})`,
            1,
            1,
            1.4,
            4,
            { group: "plots", kind: "boundary", variant: style, shape, climate: "green", era: "1950s", joinable: true }
        );
    }
}
add("n-1950-paddock-stable", "Timber paddock stable", 2, 1, 2.0, 4, { group: "plots", kind: "stable", climate: "green", era: "1950s" });
add("n-1950-paddock-shelter", "Open paddock field shelter", 2, 1, 1.8, 4, { group: "plots", kind: "paddock-shelter", climate: "green", era: "1950s" });
add("n-1950-paddock-trough", "Paddock water trough", 1, 1, 1.2, 2, { group: "plots", kind: "trough", climate: "green", era: "1950s" });
add("n-1950-paddock-hay-rack", "Paddock hay rack", 1, 1, 1.4, 2, { group: "plots", kind: "hay-rack", climate: "green", era: "1950s" });
add("n-1950-paddock-jumps", "Paddock timber jumps", 1, 1, 1.4, 4, { group: "plots", kind: "jumps", climate: "green", era: "1950s" });
add("n-1950-plot-chicken-run", "Coop and chicken run", 1, 1, 1.5, 4, { group: "plots", kind: "chicken-run", climate: "green", era: "1950s" });
add("n-1950-plot-dog-kennel", "Wooden dog kennel", 1, 1, 1.2, 4, { group: "plots", kind: "dog-kennel", climate: "green", era: "1950s" });
add("n-1950-plot-beehives", "Garden beehives", 1, 1, 1.3, 2, { group: "plots", kind: "beehives", climate: "green", era: "1950s" });
add("n-1950-greenhouse", "Timber glass greenhouse", 2, 1, 1.9, 4, { group: "plots", kind: "greenhouse", climate: "green", era: "1950s" });
add("n-1950-plot-vegetable-rows", "Garden vegetable rows", 1, 1, 1.2, 2, { group: "plots", kind: "vegetable-rows", climate: "green", era: "1950s" });
add("n-1950-plot-garden-shed", "Garden tool shed", 1, 1, 1.6, 4, { group: "plots", kind: "garden-shed", climate: "green", era: "1950s" });
add("n-1950-plot-private-garage", "Private garage and drive", 1, 2, 1.8, 4, { group: "plots", kind: "private-garage", climate: "green", era: "1950s" });
add("n-1950-plot-garden-path", "Paved garden path", 1, 1, 1.0, 2, { group: "plots", kind: "garden-path", climate: "green", era: "1950s", joinable: true });
add("n-1950-plot-washing-line", "Garden washing line", 1, 1, 1.6, 2, { group: "plots", kind: "washing-line", climate: "green", era: "1950s" });
add("n-1950-plot-paddling-pool", "Round paddling pool", 1, 1, 1.2, 1, { group: "plots", kind: "paddling-pool", climate: "green", era: "1950s" });

// 5. Small places (10)
add("n-1950-allotments", "Allotment gardens", 2, 2, 1.6, 2, { group: "small-places", kind: "allotments", climate: "green", era: "1950s" });
add("n-1950-football-field", "Football field with goals", 4, 2, 1.6, 2, { group: "small-places", kind: "football-field", climate: "green", era: "1950s" });
add("n-1950-tennis-court", "Tennis court", 3, 2, 1.6, 2, { group: "small-places", kind: "tennis-court", climate: "green", era: "1950s" });
add("n-1950-bowls-green", "Lawn bowls green", 2, 2, 1.4, 2, { group: "small-places", kind: "bowls-green", climate: "green", era: "1950s" });
add("n-1950-bus-stop-shelter", "Bus stop shelter", 1, 1, 1.7, 4, { group: "small-places", kind: "bus-stop", climate: "green", era: "1950s" });
add("n-1950-street-taxi-rank", "Taxi rank and post", 2, 1, 1.6, 4, { group: "small-places", kind: "taxi-rank", climate: "green", era: "1950s" });
add("n-1950-public-toilet", "Public convenience", 1, 1, 1.7, 4, { group: "small-places", kind: "public-toilet", climate: "green", era: "1950s" });
add("n-1950-war-memorial", "Town war memorial", 1, 1, 2.2, 2, { group: "small-places", kind: "war-memorial", climate: "green", era: "1950s" });
add("n-1950-street-market-pitch", "Street market pitch", 2, 1, 1.7, 4, { group: "small-places", kind: "market-pitch", climate: "green", era: "1950s" });
add("n-1950-lake-jetty", "Timber lake jetty", 2, 1, 1.5, 4, { group: "small-places", kind: "lake-jetty", climate: "green", era: "1950s" });

// 6. 2050 versions of common ones from the same models (8)
add("n-2050-playground", "Playground (2050)", 2, 2, 2.0, 2, { group: "era-2050", kind: "playground-composite", climate: "green", era: "2050" });
add("n-2050-park-fountain", "Park fountain (2050)", 1, 1, 1.8, 1, { group: "era-2050", kind: "fountain", climate: "green", era: "2050" });
add("n-2050-park-tea-kiosk", "Park kiosk (2050)", 1, 1, 1.9, 4, { group: "era-2050", kind: "tea-kiosk", climate: "green", era: "2050" });
add("n-2050-street-tree-plane-md", "Street plane tree (2050)", 1, 1, 2.6, 1, { group: "era-2050", kind: "street-tree", species: "plane", sizeCode: "md", climate: "green", hasBench: false, era: "2050" });
add("n-2050-greenhouse", "Hydroponic greenhouse (2050)", 2, 1, 1.9, 4, { group: "era-2050", kind: "greenhouse", climate: "green", era: "2050" });
add("n-2050-bus-stop-shelter", "Transit stop shelter (2050)", 1, 1, 1.7, 4, { group: "era-2050", kind: "bus-stop", climate: "green", era: "2050" });
add("n-2050-public-toilet", "Public convenience (2050)", 1, 1, 1.7, 4, { group: "era-2050", kind: "public-toilet", climate: "green", era: "2050" });
add("n-2050-park-path-straight", "Park path (2050)", 1, 1, 1.0, 2, { group: "era-2050", kind: "path-straight", climate: "green", era: "2050", joinable: true });

export const PARKS_AND_PLOTS_SPECS = Object.freeze(entries);

export const PARKS_AND_PLOTS_BY_ID = Object.freeze(
    Object.fromEntries(entries.map((e) => [e.id, e]))
);

export const PARKS_AND_PLOTS_CATALOG_ENTRIES = Object.freeze(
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
