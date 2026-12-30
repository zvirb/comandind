/** @jest-environment node */
import fs from "fs";
import path from "path";
import { checkTown } from "../../mapgen/townRules.js";
import {
    CREW_CAPS,
    DEMOLISH_REFUND_RATIO,
    HOME_TIERS,
    STREET_WIDTHS,
    ZONE_TYPES,
    checkBuildingPlacement,
    chooseBestPlot,
    createTownStreetState,
    demolishBuilding,
    drawStreet,
    getCrewCap,
    markStreetSide,
    placeTownBuilding,
    restoreTownStreets,
    serializeTownStreets,
    setBuildingProtected,
    setStreetKept,
    tickTownStreets,
    toCheckTownInput
} from "../townStreets.js";

const townRules = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/town-rules.json"), "utf8")
);

function buildFullNetworkFor60(seed) {
    const state = createTownStreetState({
        townId: `tw39-seed-${seed}`,
        seed,
        region: ["temperate", "desert", "winter"][seed % 3],
        step: "city",
        isPlayerLed: true,
        origin: { x: 40, y: 40 },
        knownPlans: [
            "tents-and-kitchen", "solid-homes", "rows-and-gardens",
            "flats", "high-blocks", "gravel-roads", "bridges"
        ],
        stock: { concrete: 50000, timber: 50000, coin: 50000 },
        demand: 0.9,
        need: { homes: 1, shops: 0.7, workshops: 0.6 },
        map: { width: 128, height: 128 }
    });

    // Main boulevard (3 tiles wide) + parallel side streets (2 and 1 tiles wide).
    drawStreet(state, { start: { x: 20, y: 40 }, end: { x: 88, y: 40 }, width: 3, leftZone: "homes", rightZone: "shops" });
    drawStreet(state, { start: { x: 20, y: 40 }, end: { x: 20, y: 60 }, width: 2, leftZone: "homes", rightZone: "homes" });
    drawStreet(state, { start: { x: 20, y: 60 }, end: { x: 88, y: 60 }, width: 2, leftZone: "homes", rightZone: "workshops" });
    drawStreet(state, { start: { x: 50, y: 40 }, end: { x: 50, y: 60 }, width: 2, leftZone: "homes", rightZone: "free" });
    drawStreet(state, { start: { x: 88, y: 40 }, end: { x: 88, y: 60 }, width: 2, leftZone: "homes", rightZone: "shops" });
    drawStreet(state, { start: { x: 20, y: 26 }, end: { x: 88, y: 26 }, width: 2, leftZone: "homes", rightZone: "homes" });
    drawStreet(state, { start: { x: 20, y: 26 }, end: { x: 20, y: 40 }, width: 2, leftZone: "homes", rightZone: "free" });

    // Place civic essentials by hand so the city satisfies TW01 ratios.
    const essentials = [
        { role: "town-hall", x: 54, y: 34 },
        { role: "well", x: 58, y: 34 },
        { role: "school", x: 62, y: 34 },
        { role: "clinic", x: 66, y: 34 },
        { role: "fire-station", x: 70, y: 34 },
        { role: "police-station", x: 74, y: 34 },
        { role: "park", x: 78, y: 34 },
        { role: "faith", x: 82, y: 34 },
        { role: "park", x: 54, y: 20 },
        { role: "well", x: 58, y: 20 },
        { role: "park", x: 62, y: 20 },
        { role: "hospital", x: 66, y: 20 }
    ];
    for (const item of essentials) {
        const res = placeTownBuilding(state, { ...item, immediate: true });
        if (!res.ok) {
            throw new Error(`Failed to place ${item.role}: ${res.reason}`);
        }
    }

    // Advance until at least 60 live buildings exist.
    let guard = 0;
    while (state.buildings.filter((b) => !b.demolished).length < 60 && guard < 120) {
        tickTownStreets(state, 180, { autoBuild: true, autoUpgrade: false });
        guard += 1;
    }

    // Trim strictly to 60 if active crews completed an extra batch simultaneously.
    const live = state.buildings.filter((b) => !b.demolished);
    if (live.length > 60) {
        for (const extra of live.slice(60)) extra.demolished = true;
    }
    return state;
}

describe("TW39 you draw the streets, and people build along them", () => {
    test("draws 1, 2 and 3 tile streets joined together, with bridges when plan allows", () => {
        expect(STREET_WIDTHS).toEqual([1, 2, 3]);
        expect(ZONE_TYPES).toEqual(["homes", "shops", "workshops", "free", "nothing"]);

        const waterTiles = new Set(["25,30", "26,30", "25,31", "26,31"]);
        const map = { width: 64, height: 64, waterTiles };
        const state = createTownStreetState({
            seed: 42,
            knownPlans: ["tents-and-kitchen", "solid-homes"],
            map
        });

        expect(drawStreet(state, { start: { x: 10, y: 30 }, end: { x: 20, y: 30 }, width: 4, map }).ok).toBe(false);
        const s1 = drawStreet(state, { start: { x: 10, y: 30 }, end: { x: 22, y: 30 }, width: 2, map });
        expect(s1.ok).toBe(true);
        expect(s1.plots.length).toBeGreaterThan(0);

        // Disconnected street is refused.
        const badJoin = drawStreet(state, { start: { x: 40, y: 50 }, end: { x: 48, y: 50 }, width: 1, map });
        expect(badJoin.ok).toBe(false);
        expect(badJoin.reason).toMatch(/join/i);

        // Crossing water without bridge plan fails.
        const noBridge = drawStreet(state, { start: { x: 22, y: 30 }, end: { x: 30, y: 30 }, width: 1, map });
        expect(noBridge.ok).toBe(false);
        expect(noBridge.reason).toMatch(/bridge/i);

        // Unlock bridges and cross water cleanly.
        state.knownPlans.push("bridges");
        const bridged = drawStreet(state, { start: { x: 22, y: 30 }, end: { x: 30, y: 30 }, width: 1, map });
        expect(bridged.ok).toBe(true);
        expect(bridged.bridges).toBeGreaterThanOrEqual(2);

        // Width 3 boulevard joining existing street.
        const s3 = drawStreet(state, { start: { x: 16, y: 30 }, end: { x: 16, y: 42 }, width: 3, map });
        expect(s3.ok).toBe(true);
        expect(s3.street.width).toBe(3);
    });

    test("marks street sides and generates plots on slope, by river, and around corners facing street", () => {
        const waterTiles = new Set(["12,18", "13,18", "14,18", "15,18", "16,18", "17,18"]);
        const elevations = { "14,22": 1, "15,22": 1, "16,22": 1, "14,23": 1, "15,23": 1, "16,23": 1 };
        const map = { width: 64, height: 64, waterTiles, elevations };
        const state = createTownStreetState({ seed: 7, map });

        // L-shaped street around a corner adjacent to river and gentle slope.
        const res = drawStreet(state, {
            start: { x: 10, y: 21 },
            end: { x: 22, y: 30 },
            width: 1,
            leftZone: "homes",
            rightZone: "shops",
            map
        });
        expect(res.ok).toBe(true);
        expect(res.plots.length).toBeGreaterThan(2);
        expect(res.plots.every((p) => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"].includes(p.facing))).toBe(true);
        expect(res.plots.some((p) => p.onSlope)).toBe(true);
        expect(res.plots.some((p) => p.waterfront)).toBe(true);

        // Left side turns toward S or W; right side turns toward N or E.
        const leftPlots = res.plots.filter((p) => p.side === "left");
        const rightPlots = res.plots.filter((p) => p.side === "right");
        expect(leftPlots.length).toBeGreaterThan(0);
        expect(rightPlots.length).toBeGreaterThan(0);

        // Re-mark sides.
        expect(markStreetSide(state, res.street.id, "right", "workshops").ok).toBe(true);
        expect(state.plots.filter((p) => p.side === "right").every((p) => p.zone === "workshops")).toBe(true);
        expect(markStreetSide(state, res.street.id, "left", "nothing").ok).toBe(true);
        expect(chooseBestPlot(state, "house")).toBeNull();
    });

    test("shared placement validator rejects army bases, seams (except town mine), ways, and reports red ground", () => {
        const map = {
            width: 64,
            height: 64,
            armyBases: [{ x: 10, y: 10 }],
            seams: [{ x: 40, y: 40 }],
            mainWays: [{ x: 30, y: 30 }],
            wayTiles: new Set(["28,28", "29,28"])
        };
        const state = createTownStreetState({ seed: 3, map });

        const nearArmy = checkBuildingPlacement(state, { role: "house", x: 12, y: 12, map });
        expect(nearArmy.ok).toBe(false);
        expect(nearArmy.redGround).toBe(true);
        expect(nearArmy.reason).toMatch(/army base/i);

        const onSeamHouse = checkBuildingPlacement(state, { role: "house", x: 39, y: 39, map });
        expect(onSeamHouse.ok).toBe(false);
        expect(onSeamHouse.redGround).toBe(true);
        expect(onSeamHouse.reason).toMatch(/seam/i);

        // TW44 exception: the town's own mine MAY sit on a seam.
        const onSeamMine = checkBuildingPlacement(state, { role: "town-mine", x: 39, y: 39, map });
        expect(onSeamMine.ok).toBe(true);
        expect(onSeamMine.redGround).toBe(false);

        // Cannot close a way.
        const onWay = checkBuildingPlacement(state, { role: "well", x: 28, y: 28, map });
        expect(onWay.ok).toBe(false);
        expect(onWay.redGround).toBe(true);
        expect(onWay.reason).toMatch(/way|road/i);
    });

    test("auto-upgrades homes through all tiers and respects kept streets and protected houses", () => {
        expect(HOME_TIERS).toEqual(["tent", "house", "row-house", "flats", "high-block"]);
        const state = createTownStreetState({
            seed: 11,
            step: "city",
            knownPlans: ["tents-and-kitchen", "solid-homes", "rows-and-gardens", "flats", "high-blocks"],
            stock: { concrete: 5000, timber: 5000, coin: 5000 },
            demand: 0.95
        });
        const s1 = drawStreet(state, { start: { x: 20, y: 20 }, end: { x: 40, y: 20 }, width: 2 });
        const s2 = drawStreet(state, { start: { x: 30, y: 20 }, end: { x: 30, y: 32 }, width: 2 });
        const s1OpenPlots = state.plots.filter((p) => p.streetId === s1.street.id);
        const s2OpenPlots = state.plots.filter((p) => p.streetId === s2.street.id);
        const h1 = placeTownBuilding(state, { role: "tent", x: s1OpenPlots[0].x, y: s1OpenPlots[0].y, plotId: s1OpenPlots[0].id, immediate: true }).building;
        const hProtected = placeTownBuilding(state, { role: "tent", x: s1OpenPlots[1].x, y: s1OpenPlots[1].y, plotId: s1OpenPlots[1].id, immediate: true }).building;
        const hKept = placeTownBuilding(state, { role: "tent", x: s2OpenPlots[0].x, y: s2OpenPlots[0].y, plotId: s2OpenPlots[0].id, immediate: true }).building;

        setBuildingProtected(state, hProtected.id, true);
        setStreetKept(state, s2.street.id, true);

        for (let i = 0; i < 20; i += 1) {
            tickTownStreets(state, 200, { autoBuild: false, autoUpgrade: true });
        }

        expect(h1.role).toBe("high-block");
        expect(h1.capacity).toBe(30);
        expect(hProtected.role).toBe("tent");
        expect(hKept.role).toBe("tent");
    });

    test("demolition relocates residents first and returns 50% of material", () => {
        const state = createTownStreetState({
            seed: 5,
            stock: { concrete: 100, timber: 100, coin: 100 }
        });
        drawStreet(state, { start: { x: 20, y: 20 }, end: { x: 30, y: 20 }, width: 1 });
        const h1 = placeTownBuilding(state, { role: "house", x: state.plots[0].x, y: state.plots[0].y, plotId: state.plots[0].id, immediate: true }).building;
        const h2 = placeTownBuilding(state, { role: "row-house", x: state.plots[1].x, y: state.plots[1].y, plotId: state.plots[1].id, immediate: true }).building;
        h1.occupants = 4;
        h2.occupants = 2;
        state.households.push({ id: "hh-1", homeId: h1.id, members: 4 });

        const beforeConcrete = state.stock.concrete;
        const beforeTimber = state.stock.timber;
        const res = demolishBuilding(state, h1.id);
        expect(res.ok).toBe(true);
        expect(res.relocated).toBe(4);
        expect(res.unhoused).toBe(0);
        expect(h2.occupants).toBe(6);
        expect(res.refund.concrete).toBe(Math.floor(h1.cost.concrete * DEMOLISH_REFUND_RATIO));
        expect(state.stock.concrete).toBe(beforeConcrete + res.refund.concrete);
        expect(state.stock.timber).toBe(beforeTimber + res.refund.timber);
        expect(state.plots[0].buildingId).toBeNull();
    });

    test("crew caps scale 1/1/2/3/5 and TW31 pauses apply only to computer-led towns", () => {
        expect(CREW_CAPS.camp).toBe(1);
        expect(CREW_CAPS.village).toBe(1);
        expect(CREW_CAPS["small-town"]).toBe(2);
        expect(CREW_CAPS["big-town"]).toBe(3);
        expect(CREW_CAPS.city).toBe(5);
        expect(getCrewCap("big-town")).toBe(3);

        const player = createTownStreetState({ seed: 1, step: "city", isPlayerLed: true, stock: { concrete: 5000, timber: 5000, coin: 5000 } });
        drawStreet(player, { start: { x: 10, y: 20 }, end: { x: 40, y: 20 }, width: 2 });
        tickTownStreets(player, 1, { autoBuild: true, autoUpgrade: false });
        expect(player.activeBuilds.length).toBe(5);

        const ai = createTownStreetState({ seed: 1, step: "city", isPlayerLed: false, stock: { concrete: 5000, timber: 5000, coin: 5000 } });
        drawStreet(ai, { start: { x: 10, y: 20 }, end: { x: 40, y: 20 }, width: 2 });
        tickTownStreets(ai, 1, { autoBuild: true, autoUpgrade: false });
        expect(ai.activeBuilds.length).toBe(1);
        expect(ai.aiPauseTimerSec).toBeGreaterThan(0);
    });

    test("checkTown passes after 60 buildings across 5 seeds with zero placement violations", () => {
        for (const seed of [101, 202, 303, 404, 505]) {
            const state = buildFullNetworkFor60(seed);
            const liveCount = state.buildings.filter((b) => !b.demolished).length;
            expect(liveCount).toBe(60);

            const check = checkTown(toCheckTownInput(state), townRules);
            expect(check.placementViolations).toEqual([]);
            expect(check.tooMuch.filter((x) => x.code === "too-many-buildings")).toEqual([]);
            expect(check.missing.filter((x) => x.code === "too-few-buildings")).toEqual([]);
        }
    });

    test("save/load round-trip and deterministic replay match identically", () => {
        const run = (withSaveLoad) => {
            let state = createTownStreetState({
                seed: 99,
                step: "big-town",
                knownPlans: ["tents-and-kitchen", "solid-homes", "rows-and-gardens"],
                stock: { concrete: 1500, timber: 1500, coin: 1500 },
                demand: 0.7
            });
            drawStreet(state, { start: { x: 15, y: 30 }, end: { x: 45, y: 30 }, width: 2, leftZone: "homes", rightZone: "shops" });
            tickTownStreets(state, 50, { autoBuild: true });
            if (withSaveLoad) {
                state = restoreTownStreets(serializeTownStreets(state));
            }
            tickTownStreets(state, 120, { autoBuild: true });
            tickTownStreets(state, 120, { autoBuild: true });
            return state;
        };

        const direct = run(false);
        const reloaded = run(true);
        expect(reloaded.buildings).toEqual(direct.buildings);
        expect(reloaded.plots).toEqual(direct.plots);
        expect(reloaded.stock).toEqual(direct.stock);
        expect(reloaded.history).toEqual(direct.history);
    });
});
