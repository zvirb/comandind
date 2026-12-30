/**
 * TW28 — Parks, playgrounds, benches and streets with trees.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 */

export const GREEN_SPACE_RULES = Object.freeze({
    village: { greens: 1, parks: 0, playgrounds: 0, sportsFields: 0, allotments: 0, largeParkWithLake: false, sideStreetTrees: false },
    "small-town": { greens: 0, parks: 1, playgrounds: 1, sportsFields: 0, allotments: 0, largeParkWithLake: false, sideStreetTrees: false },
    "big-town": { greens: 0, parks: 2, playgrounds: 2, sportsFields: 1, allotments: 1, largeParkWithLake: false, sideStreetTrees: true },
    "major-city": { greens: 0, parks: 2, playgrounds: 3, sportsFields: 1, allotments: 1, largeParkWithLake: true, sideStreetTrees: true }
});

export const TREE_SPACING_MAIN_TILES = 3;
export const BENCH_SPACING_TILES = 12;

export const SMALL_CIVIC_FEATURES = Object.freeze([
    "bus-stop",
    "taxi-rank",
    "toilet",
    "memorial",
    "kiosk",
    "fountain",
    "market-pitch",
    "jetty"
]);

const CENTERPIECES = Object.freeze(["fountain", "pond", "bandstand", "memorial", "flower-bed"]);

function createRng(seed) {
    let s = (Number(seed) || 1) >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Allocate green places required for each town size.
 */
export function getGreenPlaceAllocation(size = "small-town") {
    return GREEN_SPACE_RULES[size] || GREEN_SPACE_RULES["small-town"];
}

/**
 * Build a deterministic town park from rules: gates where streets meet it,
 * connecting paths, centerpiece, benches facing the view, trees and features.
 */
export function buildTownPark(options = {}) {
    const seed = Number.isFinite(options.seed) ? options.seed : 1;
    const rng = createRng(seed);
    const size = options.size || "small-town";
    const width = Math.max(6, Math.round(options.width || 10));
    const height = Math.max(6, Math.round(options.height || 8));
    const kind = options.kind || (size === "major-city" ? "large-park" : size === "village" ? "green" : "park");

    const gates = Array.isArray(options.gates) && options.gates.length > 0
        ? options.gates.map((g) => ({ x: g.x, y: g.y }))
        : [
            { x: 0, y: Math.floor(height / 2) },
            { x: width - 1, y: Math.floor(height / 2) },
            { x: Math.floor(width / 2), y: 0 },
            { x: Math.floor(width / 2), y: height - 1 }
        ];

    const cx = Math.max(1, Math.min(width - 2, Math.floor(width / 2) + (Math.floor(rng() * 3) - 1)));
    const cy = Math.max(1, Math.min(height - 2, Math.floor(height / 2) + (Math.floor(rng() * 3) - 1)));
    const centerpieceType = kind === "large-park"
        ? "lake"
        : kind === "green"
            ? "pond"
            : CENTERPIECES[Math.floor(rng() * CENTERPIECES.length)];

    // Paths join every gate straight through to the centerpiece
    const pathSet = new Set();
    const paths = [];
    const addPath = (x, y) => {
        const k = `${x},${y}`;
        if (pathSet.has(k)) return;
        pathSet.add(k);
        paths.push({ x, y });
    };
    for (const g of gates) {
        const sx = g.x <= cx ? 1 : -1;
        for (let x = g.x; x !== cx; x += sx) addPath(x, g.y);
        const sy = g.y <= cy ? 1 : -1;
        for (let y = g.y; y !== cy; y += sy) addPath(cx, y);
        addPath(cx, cy);
    }

    // Benches beside paths facing the centerpiece
    const benches = [];
    const benchCandidates = [
        { x: Math.max(1, cx - 1), y: Math.max(1, cy - 1), facing: "center" },
        { x: Math.min(width - 2, cx + 1), y: Math.max(1, cy - 1), facing: "center" },
        { x: Math.max(1, cx - 1), y: Math.min(height - 2, cy + 1), facing: "center" },
        { x: Math.min(width - 2, cx + 1), y: Math.min(height - 2, cy + 1), facing: "center" }
    ];
    for (const bc of benchCandidates) {
        if (!pathSet.has(`${bc.x},${bc.y}`) && rng() < 0.85) {
            benches.push(bc);
        }
    }
    if (benches.length === 0) benches.push({ x: Math.max(1, cx - 1), y: cy, facing: "center" });

    // Trees scattered away from paths and centerpiece (provide shade + cover)
    const trees = [];
    for (let y = 1; y < height - 1; y += 1) {
        for (let x = 1; x < width - 1; x += 1) {
            if (x === cx && y === cy) continue;
            if (pathSet.has(`${x},${y}`)) continue;
            if (benches.some((b) => b.x === x && b.y === y)) continue;
            if (rng() < 0.25) {
                trees.push({ x, y, shadeRadius: 1, coverBonus: true });
            }
        }
    }
    if (trees.length === 0) trees.push({ x: 1, y: 1, shadeRadius: 1, coverBonus: true });

    const features = [];
    if (options.includeKiosk !== false && width >= 8) features.push({ type: "kiosk", x: 1, y: height - 2 });
    if (kind === "large-park") features.push({ type: "avenue", x: cx, y: 1 });
    if (options.includeJetty) features.push({ type: "jetty", x: cx, y: cy + 1 });

    return {
        id: options.id || `park-${seed}`,
        kind,
        seed,
        size,
        width,
        height,
        gates,
        centerpiece: { type: centerpieceType, x: cx, y: cy },
        paths,
        benches,
        trees,
        features,
        flowerBedsIntact: true,
        playgroundIntact: Boolean(options.hasPlayground),
        heliLandingClear: width >= 8 && height >= 6
    };
}

/**
 * Place avenue trees every 3 tiles along roads (and benches every ~12 tiles),
 * never in front of a door, loading dock or lamp post.
 */
export function placeStreetTreesAndBenches(roadTiles = [], options = {}) {
    const blocked = new Set();
    for (const key of ["doors", "docks", "lamps"]) {
        for (const p of options[key] || []) {
            blocked.add(`${p.x},${p.y}`);
        }
    }
    const isSideStreet = Boolean(options.isSideStreet);
    const size = options.size || "small-town";
    const allowSideTrees = GREEN_SPACE_RULES[size]?.sideStreetTrees ?? false;

    const trees = [];
    const benches = [];

    if (!isSideStreet || allowSideTrees) {
        for (let i = 0; i < roadTiles.length; i += 1) {
            const tile = roadTiles[i];
            const k = `${tile.x},${tile.y}`;
            if (blocked.has(k)) continue;
            if (i % TREE_SPACING_MAIN_TILES === 0) {
                trees.push({ x: tile.x, y: tile.y, shade: true });
            }
            if (i > 0 && i % BENCH_SPACING_TILES === 0) {
                benches.push({ x: tile.x, y: tile.y, inShade: true });
            }
        }
    }

    return { trees, benches };
}

/**
 * Schedule park users by hour, weather and danger.
 * Children ALWAYS leave before the first shot and can never be hit (TW03).
 */
export function getParkActivities({ hour = 14, weather = "sunny", dayOfWeek = "weekday", dangerActive = false } = {}) {
    if (dangerActive) {
        return {
            activities: [],
            childrenPresent: 0,
            childrenCanBeHit: false,
            sheltered: true
        };
    }

    const h = ((Number(hour) % 24) + 24) % 24;
    const activities = [];
    let childrenPresent = 0;

    if (weather === "snow" && h >= 10 && h < 17) {
        activities.push("ice-skating");
        childrenPresent += 3;
    } else if (weather === "sunny" || weather === "cloudy") {
        if (h >= 15 && h < 19) {
            activities.push("swings-after-school");
            childrenPresent += 4;
        }
        if (h >= 10 && h < 17) {
            activities.push("elders-chess", "prams", "feed-ducks");
        }
        if (h >= 18 && h < 22) {
            activities.push("couples-dusk");
        }
        if (dayOfWeek === "sunday" && h >= 13 && h < 17) {
            activities.push("sunday-band");
        }
    }

    return {
        activities,
        childrenPresent,
        childrenCanBeHit: false,
        sheltered: false
    };
}

/**
 * Evaluate match effects of green space & vehicle/trench damage inside parks.
 */
export function evaluateParkEffects(park, { tankOnFlowerBeds = false, trenchInPlayground = false } = {}) {
    let trustPenalty = 0;
    if (tankOnFlowerBeds && park.flowerBedsIntact) {
        park.flowerBedsIntact = false;
        trustPenalty += 3;
    }
    if (trenchInPlayground && park.playgroundIntact) {
        park.playgroundIntact = false;
        trustPenalty += 5;
    }
    const intact = park.flowerBedsIntact;
    return {
        moodRecoveryBonus: intact ? 2 : 0,
        airQualityBonus: intact ? 3 : 1, // PL02
        shadeCover: park.trees.length > 0,
        heliPadAvailable: park.heliLandingClear,
        trustPenalty
    };
}

export function serializeTownParks(parks) {
    return JSON.stringify(parks);
}

export function deserializeTownParks(raw) {
    return typeof raw === "string" ? JSON.parse(raw) : JSON.parse(JSON.stringify(raw));
}
