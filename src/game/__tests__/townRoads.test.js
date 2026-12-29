/** @jest-environment node */
import fs from "fs";
import path from "path";
import {
    ROAD_GRADES,
    TOWN_ROAD_DATA,
    applyRoadWear,
    computeTravelTimeTable,
    createTownRoadState,
    cutRoadAt,
    evaluateRoadConnectivity,
    mendRoadAt,
    previewTownRoad,
    recomputeRoadWays,
    recordFootTraffic,
    restoreTownRoads,
    serializeTownRoads,
    startTownRoad,
    tickTownRoads
} from "../townRoads.js";

const roadJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/town-roads.json"), "utf8")
);

describe("TW42 the town builds roads: tracks, gravel and asphalt across the map", () => {
    test("data JSON mirrors TOWN_ROAD_DATA and defines 3 grades", () => {
        expect(roadJson).toEqual(TOWN_ROAD_DATA);
        expect(ROAD_GRADES).toEqual(["cart-track", "gravel-road", "asphalt-road"]);
        expect(TOWN_ROAD_DATA.grades["cart-track"].arrivalCap).toBe(4);
        expect(TOWN_ROAD_DATA.grades["gravel-road"].arrivalCap).toBe(6);
        expect(TOWN_ROAD_DATA.grades["asphalt-road"].arrivalCap).toBe(8);
    });

    test("preview handles gentle slopes, draggable waypoints, river bridges, rail/pipe crossings, and forbids seams/crystal/bases", () => {
        const map = {
            width: 40,
            height: 24,
            waterTiles: new Set(["10,6", "11,6", "10,7", "11,7", "10,8", "11,8", "10,9", "11,9", "10,10", "11,10"]),
            railTiles: new Set(["14,6", "14,7", "14,8", "14,9", "14,10"]),
            pipeTiles: new Set(["16,6", "16,7", "16,8", "16,9", "16,10"]),
            crystalTiles: new Set(["8,12"]),
            seams: [{ x: 20, y: 12 }],
            armyBases: [{ x: 25, y: 12 }],
            elevations: { "10,6": 5, "11,6": 5 } // steep bluff avoided
        };
        const state = createTownRoadState({ step: "small-town", origin: { x: 4, y: 8 } });

        const ok = previewTownRoad(state, {
            start: { x: 4, y: 8 },
            end: { x: 20, y: 8 },
            grade: "asphalt-road",
            waypoints: [{ x: 10, y: 8 }],
            map
        });
        expect(ok.ok).toBe(true);
        expect(ok.width).toBe(3);
        expect(ok.bridges.length).toBeGreaterThanOrEqual(2);
        expect(ok.crossings.some((c) => c.over === "rail")).toBe(true);
        expect(ok.crossings.some((c) => c.over === "pipe")).toBe(true);
        expect(ok.cost.stone).toBe(ok.length * 3);
        expect(ok.cost.fuel).toBe(ok.length * 1);
        expect(ok.buildMinutes).toBeGreaterThan(0);

        // Forbidden endpoints
        expect(previewTownRoad(state, { end: { x: 8, y: 12 }, grade: "cart-track", map }).ok).toBe(false);
        expect(previewTownRoad(state, { end: { x: 20, y: 12 }, grade: "cart-track", map }).ok).toBe(false);
        expect(previewTownRoad(state, { end: { x: 25, y: 12 }, grade: "cart-track", map }).ok).toBe(false);

        // Step locking
        const camp = createTownRoadState({ step: "camp", origin: { x: 4, y: 8 } });
        expect(previewTownRoad(camp, { end: { x: 12, y: 8 }, grade: "asphalt-road", map }).ok).toBe(false);
    });

    test("crew lays tile-by-tile (usable immediately), pauses on danger or no stone, and resumes cleanly", () => {
        const state = createTownRoadState({
            step: "village",
            origin: { x: 2, y: 5 },
            stock: { stone: 6, fuel: 0, coin: 100 } // enough for 3 gravel tiles
        });
        const started = startTownRoad(state, { start: { x: 2, y: 5 }, end: { x: 7, y: 5 }, grade: "gravel-road", map: { width: 20, height: 20 } });
        expect(started.ok).toBe(true);

        // Pause in danger
        tickTownRoads(state, 30, { inDanger: true });
        expect(started.road.pausedReason).toBe("danger");
        expect(started.road.laidCount).toBe(0);

        // Resume when safe -> lays 3 tiles then stops on no-stone
        tickTownRoads(state, 60, { inDanger: false });
        expect(started.road.laidCount).toBe(3);
        expect(started.road.pausedReason).toBe("no-stone");
        expect(Object.keys(state.tiles)).toHaveLength(3); // usable at once

        // Restock stone -> finishes road
        state.stock.stone += 10;
        tickTownRoads(state, 60, { inDanger: false });
        expect(started.road.done).toBe(true);
        expect(started.road.pausedReason).toBeNull();
    });

    test("foot traffic wears in a cart track automatically", () => {
        const state = createTownRoadState({ step: "camp", origin: { x: 5, y: 5 } });
        for (let i = 0; i < TOWN_ROAD_DATA.footTrafficTrackThreshold; i += 1) {
            recordFootTraffic(state, [{ x: 6, y: 5 }, { x: 7, y: 5 }]);
        }
        expect(state.tiles["6,5"].grade).toBe("cart-track");
        expect(state.tiles["7,5"].grade).toBe("cart-track");
    });

    test("connectivity respects map edge / other town, worst stretch caps arrivals (4/6/8), and cut/mend marks map", () => {
        const state = createTownRoadState({ step: "small-town", origin: { x: 5, y: 5 }, stock: { stone: 500, fuel: 500, coin: 500 } });
        startTownRoad(state, { start: { x: 0, y: 5 }, end: { x: 5, y: 5 }, grade: "asphalt-road", map: { width: 16, height: 16 } });
        tickTownRoads(state, 200);

        let conn = evaluateRoadConnectivity(state, { mapWidth: 16, mapHeight: 16 });
        expect(conn.connected).toBe(true);
        expect(conn.arrivalCap).toBe(8);
        expect(conn.worstGrade).toBe("asphalt-road");

        // Downgrade one tile to gravel -> bottleneck becomes 6
        state.tiles["2,5"].grade = "gravel-road";
        conn = evaluateRoadConnectivity(state, { mapWidth: 16, mapHeight: 16 });
        expect(conn.arrivalCap).toBe(6);
        expect(conn.worstGrade).toBe("gravel-road");

        // Cut road -> stops arrivals and adds map marker
        cutRoadAt(state, 2, 5);
        conn = evaluateRoadConnectivity(state, { mapWidth: 16, mapHeight: 16 });
        expect(conn.connected).toBe(false);
        expect(conn.cut).toBe(true);
        expect(conn.arrivalCap).toBe(0);
        expect(conn.cutMarkers).toHaveLength(1);

        // Mend road -> restores asphalt cap 8
        mendRoadAt(state, 2, 5);
        conn = evaluateRoadConnectivity(state, { mapWidth: 16, mapHeight: 16 });
        expect(conn.connected).toBe(true);
        expect(conn.arrivalCap).toBe(8);
        expect(conn.cutMarkers).toHaveLength(0);
    });

    test("wear degrades at most one grade (never vanishes) and road yard auto-mends", () => {
        const state = createTownRoadState({ step: "small-town", origin: { x: 2, y: 2 }, hasRoadYard: false, stock: { stone: 500, fuel: 500, coin: 500 } });
        const r = startTownRoad(state, { start: { x: 2, y: 2 }, end: { x: 5, y: 2 }, grade: "asphalt-road", map: { width: 16, height: 16 } });
        tickTownRoads(state, 100);

        const worn = applyRoadWear(state, r.road.id, { traffic: 80, shells: 5, rain: 40, hasRoadYard: false });
        expect(worn.grade).toBe("gravel-road"); // at most 1 grade drop

        const mended = applyRoadWear(state, r.road.id, { hasRoadYard: true });
        expect(mended.grade).toBe("asphalt-road"); // auto-mended by road yard
    });

    test("100-tile travel time table matches spec and 200-tile recompute is fast", () => {
        const table = computeTravelTimeTable(100);
        expect(table["cart-track"].lorry).toBeLessThan(table.open.lorry);
        expect(table["gravel-road"].lorry).toBeLessThan(table["cart-track"].lorry);
        expect(table["asphalt-road"].lorry).toBeLessThan(table["gravel-road"].lorry);
        expect(table["asphalt-road"].tank).toBeLessThan(table["gravel-road"].tank);
        expect(table["asphalt-road"].cart).toBeLessThan(table["gravel-road"].cart);

        const state = createTownRoadState({ step: "small-town" });
        const bulk = Array.from({ length: 200 }, (_, i) => ({ x: i % 50, y: Math.floor(i / 50), grade: "gravel-road" }));
        const recompute = recomputeRoadWays(state, bulk);
        expect(recompute.count).toBe(200);
        expect(recompute.ms).toBeLessThan(50);
    });

    test("save/load round-trip and deterministic replay match identically", () => {
        const run = (withSave) => {
            let s = createTownRoadState({ step: "small-town", origin: { x: 2, y: 4 }, stock: { stone: 200, fuel: 100, coin: 200 } });
            startTownRoad(s, { start: { x: 2, y: 4 }, end: { x: 10, y: 4 }, grade: "gravel-road", map: { width: 24, height: 16 } });
            tickTownRoads(s, 35);
            if (withSave) s = restoreTownRoads(serializeTownRoads(s));
            tickTownRoads(s, 80);
            return s;
        };
        expect(run(true)).toEqual(run(false));
    });
});
