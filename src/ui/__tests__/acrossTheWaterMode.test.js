/**
 * Tests for GM41: Across the water skirmish mode setup, launch params,
 * starting landing-craft water spawn, first-time hints, and save metadata.
 */

import {
    acrossWaterHintsFor,
    ACROSS_WATER_HINTS_STORAGE_KEY,
    buildAlliancesFromPlayers,
    createAcrossWaterHintTracker,
    findStartingLandingCraftSpot,
    loadAcrossWaterHintState
} from "../../game/acrossTheWaterMode.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import {
    ACROSS_WATER_KIND_OPTIONS,
    FALLBACK_ACROSS_WATER_MAP_SIZES,
    SKIRMISH_MODES,
    buildMatchLaunchParams,
    createDefaultSkirmishSetup,
    getPreviewMapDimensions,
    normalizeAcrossWaterKind,
    normalizeSkirmishMode
} from "../skirmishSetupModel.js";
import { SkirmishSetupScreen } from "../SkirmishSetupScreen.js";

const SAMPLE_FACTIONS = new Map([
    ["factionA", { id: "factionA", name: "UN Containment Command" }],
    ["factionB", { id: "factionB", name: "Non-Aligned Liberation Front" }],
    ["factionC", { id: "factionC", name: "Geneva Energetics Commission" }]
]);

const NORMAL_MAP_SIZES = [
    { maxPlayers: 2, tiles: 256 },
    { maxPlayers: 4, tiles: 384 },
    { maxPlayers: 8, tiles: 512 }
];

function createMemoryStorage(initial = {}) {
    const map = new Map(Object.entries(initial));
    return {
        getItem: (key) => (map.has(key) ? map.get(key) : null),
        setItem: (key, value) => { map.set(key, String(value)); },
        removeItem: (key) => { map.delete(key); },
        dump: () => Object.fromEntries(map.entries())
    };
}

function makeSetupWithPlayerCount(count, overrides = {}) {
    const setup = createDefaultSkirmishSetup({ seed: 4242, ...overrides });
    setup.slots.forEach((slot, i) => {
        if (i === 0) slot.type = "human";
        else if (i < count) slot.type = ["normal", "hard", "brutal", "easy"][i % 4];
        else slot.type = "open";
        slot.team = i < count ? String((i % 2) + 1) : String(i + 1);
    });
    return setup;
}

describe("GM41 Across the water mode model", () => {
    test("defaults to normal skirmish and exposes Across the water with 3 map kinds", () => {
        const setup = createDefaultSkirmishSetup({ seed: 100 });
        expect(setup.skirmishMode).toBe("normal");
        expect(setup.acrossWaterKind).toBe("two-shores");
        expect(SKIRMISH_MODES.map((m) => m.id)).toEqual(["normal", "across-the-water"]);
        expect(ACROSS_WATER_KIND_OPTIONS.map((o) => o.id)).toEqual([
            "two-shores",
            "islands",
            "great-river"
        ]);
        expect(normalizeSkirmishMode("unknown")).toBe("normal");
        expect(normalizeAcrossWaterKind("unknown")).toBe("two-shores");
    });

    test.each([
        [2, 384],
        [4, 512],
        [8, 768]
    ])("builds launch params for %i sides across all 3 map kinds with %ix%i size", (playerCount, expectedSize) => {
        for (const kind of ["two-shores", "islands", "great-river"]) {
            const setup = makeSetupWithPlayerCount(playerCount, {
                skirmishMode: "across-the-water",
                acrossWaterKind: kind,
                startingMaterials: "plenty",
                winCondition: "destroy-hq",
                biome: "desert"
            });
            const params = buildMatchLaunchParams(setup, {
                mapSizes: NORMAL_MAP_SIZES,
                acrossTheWaterMapSizes: FALLBACK_ACROSS_WATER_MAP_SIZES
            });

            expect(params.skirmishMode).toBe("across-the-water");
            expect(params.acrossWaterKind).toBe(kind);
            expect(params.mapId).toBe("random");
            expect(params.playerCount).toBe(playerCount);
            expect(params.mapSize).toEqual({ width: expectedSize, height: expectedSize });
            expect(params.biome).toBe("desert");
            expect(params.startingMaterials).toBe("plenty");
            expect(params.winCondition).toBe("destroy-hq");
            expect(Array.isArray(params.alliances)).toBe(true);
            expect(params.alliances.flat().sort((a, b) => a - b)).toEqual(
                Array.from({ length: playerCount }, (_, i) => i)
            );
            expect(getPreviewMapDimensions(setup, NORMAL_MAP_SIZES, FALLBACK_ACROSS_WATER_MAP_SIZES)).toEqual({
                width: expectedSize,
                height: expectedSize
            });
        }
    });

    test("keeps normal skirmish launch params unchanged and defaults legacy mode safely", () => {
        const setup = makeSetupWithPlayerCount(2, { mapId: "random", seed: 77 });
        const params = buildMatchLaunchParams(setup, {
            mapSizes: NORMAL_MAP_SIZES,
            acrossTheWaterMapSizes: FALLBACK_ACROSS_WATER_MAP_SIZES
        });
        expect(params.skirmishMode).toBe("normal");
        expect(params.acrossWaterKind).toBeNull();
        expect(params.alliances).toBeUndefined();
        expect(params.mapSize).toEqual({ width: 256, height: 256 });
    });

    test("groups allied players for Two shores and keeps FFA players separate", () => {
        expect(buildAlliancesFromPlayers([
            { team: "1" },
            { team: "2" },
            { team: "1" },
            { team: "none" }
        ])).toEqual([[0, 2], [1], [3]]);
    });
});

describe("GM41 starting landing craft water lookup", () => {
    test("finds open water adjacent to a coastal start and skips isolated puddles", () => {
        const map = new TileMap({ width: 24, height: 24, tileSize: 32, defaultTerrain: TERRAIN.GROUND });
        // Isolated 1-tile puddle closer to start (10,10).
        map.setTerrain(11, 10, TERRAIN.WATER);
        // Open sea along x >= 15.
        for (let y = 0; y < 24; y++) {
            for (let x = 15; x < 24; x++) {
                map.setTerrain(x, y, TERRAIN.WATER);
            }
        }
        const spot = findStartingLandingCraftSpot(map, { x: 10, y: 10 });
        expect(spot).not.toBeNull();
        expect(spot.tileX).toBe(16); // a craft three tiles wide has water all around
        expect(spot.tileY).toBe(10);
        expect(spot.x).toBe((16 + 0.5) * 32);
        expect(spot.y).toBe((10 + 0.5) * 32);
    });

    test("a pond behind the base is not the sea (UI88)", () => {
        const map = new TileMap({ width: 60, height: 40, tileSize: 32, defaultTerrain: TERRAIN.GROUND });
        for (let y = 0; y < 40; y++) for (let x = 0; x < 20; x++) map.setTerrain(x, y, TERRAIN.WATER);
        for (let y = 17; y < 23; y++) for (let x = 44; x < 50; x++) map.setTerrain(x, y, TERRAIN.WATER);
        expect(findStartingLandingCraftSpot(map, { x: 40, y: 20 })).toMatchObject({ tileX: 18, tileY: 20 });
    });

    test("returns null when no water exists within radius", () => {
        const map = new TileMap({ width: 16, height: 16, tileSize: 32, defaultTerrain: TERRAIN.GROUND });
        expect(findStartingLandingCraftSpot(map, { x: 8, y: 8 }, { maxRadius: 6 })).toBeNull();
    });
});

describe("GM41 first-time hints", () => {
    const hints = acrossWaterHintsFor("islands", { island: { x: 1, y: 1, holds: ["crystals"] } });

    test("serves each of the 3 hints once and persists seen state", () => {
        const storage = createMemoryStorage();
        const trackerA = createAcrossWaterHintTracker({ hints, storage });
        expect(hints).toHaveLength(3);

        const h1 = trackerA.getNextHint();
        expect(h1.id).toBe("middle-islands");
        trackerA.markSeen(h1.id);

        const trackerB = createAcrossWaterHintTracker({ hints, storage });
        const h2 = trackerB.getNextHint();
        expect(h2.id).toBe("first-landing");
        trackerB.markSeen(h2.id);

        const h3 = trackerB.getNextHint();
        expect(h3.id).toBe("sea-supply");
        trackerB.markSeen(h3.id);

        expect(trackerB.getNextHint()).toBeNull();
        expect(loadAcrossWaterHintState(storage).seen).toHaveLength(3);
    });

    test("stops returning hints once disabled", () => {
        const storage = createMemoryStorage();
        const tracker = createAcrossWaterHintTracker({ hints, storage });
        expect(tracker.getNextHint()).not.toBeNull();
        tracker.setDisabled(true);
        expect(tracker.getNextHint()).toBeNull();
        expect(tracker.getRemainingHints()).toEqual([]);

        const raw = JSON.parse(storage.dump()[ACROSS_WATER_HINTS_STORAGE_KEY]);
        expect(raw.disabled).toBe(true);
    });
});

describe("GM41 SkirmishSetupScreen mode UI", () => {
    afterEach(() => {
        document.body.replaceChildren();
    });

    test.each([["normal", 512], ["across-the-water", 768]])("chooses a seeded %s map size", (skirmishMode, tiles) => {
        const setup = makeSetupWithPlayerCount(2, { skirmishMode });
        const options = { factions: SAMPLE_FACTIONS, mapSizes: NORMAL_MAP_SIZES };
        const screen = new SkirmishSetupScreen(setup, options);
        screen.show();
        screen.sizeWrap.querySelector("button").click();
        screen.sizeWrap.querySelector("li:last-child").click();
        const dims = { width: tiles, height: tiles };
        expect(getPreviewMapDimensions(setup, NORMAL_MAP_SIZES)).toEqual(dims);
        expect(buildMatchLaunchParams(setup, options).mapSize).toEqual(dims);
        expect(screen.subtitleEl.textContent).toContain(`${tiles}x${tiles}`);
        screen.destroy();
    });

    test("shows Mode summary and Sea map choices when Across the water is selected", () => {
        const setup = createDefaultSkirmishSetup({
            skirmishMode: "across-the-water",
            acrossWaterKind: "great-river",
            seed: 555
        });
        const screen = new SkirmishSetupScreen(setup, {
            factions: SAMPLE_FACTIONS,
            mapSizes: NORMAL_MAP_SIZES,
            acrossTheWaterMapSizes: FALLBACK_ACROSS_WATER_MAP_SIZES
        });
        screen.show();

        expect(document.querySelector(".skirmish-mode-summary").textContent).toMatch(/ship your army/i);
        expect(document.querySelector(".skirmish-subtitle").textContent).toContain("Across the water — Great river");
        expect(document.querySelector(".skirmish-subtitle").textContent).toContain("384x384");
        expect(screen.seaMapWrap.hidden).toBe(false);
        expect(screen.mapWrap.hidden).toBe(true);
        expect(screen.waterWrap.hidden).toBe(true);

        screen.destroy();
    });
});
