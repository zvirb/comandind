/**
 * Mining district data (M53). Mirrors `public/assets/data/mining-districts.json`
 * (a test keeps the two equal): plain node workers cannot import bare `.json`.
 */
export const MINING_DISTRICT_JSON = {
    "_about": "Mining districts (M53, docs/gameplay/where-ore-lies.md). Materials use the game's ids: steel is iron ore, concrete is limestone. Shares are of the patches' richness inside one district; each patch holds one main material. A by-product comes up with the main material and goes into the mine's store as its own load.",
    "kinds": {
        "ironstone": {
            "label": "Ironstone country",
            "shares": {
                "steel": 0.7,
                "concrete": 0.3
            },
            "tint": "#a0522d",
            "ground": "rust-red soil and dark rocks",
            "allowed": [
                "steel",
                "concrete"
            ]
        },
        "copper": {
            "label": "Copper mountain",
            "shares": {
                "copper": 0.6,
                "steel": 0.25,
                "concrete": 0.15
            },
            "tint": "#8a8f98",
            "ground": "bare broken hills with cliffs",
            "allowed": [
                "copper",
                "steel",
                "concrete"
            ]
        },
        "oil": {
            "label": "Oil basin",
            "shares": {
                "concrete": 1
            },
            "tint": "#e8dcc0",
            "ground": "flat land, pale rock and salt patches",
            "allowed": [
                "concrete",
                "diesel"
            ]
        }
    },
    "stone": {
        "material": "concrete",
        "share": 0.05,
        "_about": "Every pit gives up some stone as it is dug: crushed, it is the aggregate of concrete, so it is hauled as concrete."
    },
    "byproducts": {
        "steel": {
            "material": "concrete",
            "share": 0.1
        },
        "copper": {
            "material": "steel",
            "share": 0.1
        }
    },
    "oilBasin": {
        "seeps": 3,
        "seepSpreadTiles": 4,
        "radiusTiles": 9,
        "distanceLargeTiles": 56,
        "distanceShare": 0.3,
        "minDistanceTiles": 20,
        "minFromCopperLargeTiles": 40,
        "minFromCopperShare": 0.16,
        "limestoneMinMapTiles": 128
    },
    "ironstoneRadiusPadTiles": 4,
    "copperRadiusPadTiles": 4,
    "tintAlpha": 0.22
};
