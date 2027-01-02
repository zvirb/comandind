/**
 * @jest-environment node
 *
 * UI99: the small map before a match is the map of the match.
 */
import fs from "node:fs";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { paintMapPicture } from "../../mapgen/mapPicture.js";
import { MapPreviewMaker, REST_MS } from "../../mapgen/MapPreviewMaker.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { buildMatchLaunchParams, createDefaultSkirmishSetup, getPreviewStartPoints } from "../../ui/skirmishSetupModel.js";
import { rasterizeTerrainToRGBA } from "../../ui/minimapMath.js";
import { mapRequestOf } from "../mapRequest.js";

jest.mock("../../mapgen/generateInBackground.js", () => ({ createMapWorker: jest.fn() }));

const rules = JSON.parse(fs.readFileSync("public/assets/data/rules.json", "utf8"));
const KINDS = {
    land: { skirmishMode: "normal", waterMode: "land" },
    "two-shores": { skirmishMode: "across-the-water", acrossWaterKind: "two-shores" },
    islands: { skirmishMode: "across-the-water", acrossWaterKind: "islands" },
    "great-river": { skirmishMode: "across-the-water", acrossWaterKind: "great-river" }
};
const launchOf = (setup) => buildMatchLaunchParams(setup, { mapSizes: rules.mapSizes, acrossTheWaterMapSizes: rules.acrossTheWater.mapSizes });
const make = ({ playerCount, options }) => createCompetitiveGenerator(playerCount, options).generateMap({ seed: options.seed });

describe.each(Object.entries(KINDS))("the small map of %s", (_, choices) => {
    test.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])("seed %i has the starts of the match", async (seed) => {
        const setup = createDefaultSkirmishSetup({ seed });
        Object.assign(setup, choices, { seed });
        const before = mapRequestOf(launchOf(setup), { rules });
        // The loading screen asks with params that it filled in itself
        const launch = { ...launchOf(setup), ...before.settings };
        const inMatch = mapRequestOf(launch, { rules, services: { mapSeed: 99, waterMode: "coast", mapLayout: "mirrored" } });
        expect(inMatch.key).toBe(before.key);

        const match = await make(inMatch);
        const picture = paintMapPicture(seed <= 2 ? await make(before) : match, { width: 64, height: 64 });
        expect(picture.starts).toEqual(match.startingPositions.map(({ x, y }) => ({ x, y })));
        for (const { startIndex, x, y } of getPreviewStartPoints(setup, picture.mapWidth, picture.mapHeight, picture)) {
            expect([x - 0.5, y - 0.5].map(Math.round)).toEqual([match.startingPositions[startIndex].x, match.startingPositions[startIndex].y]);
        }
        if (seed <= 2) expect(picture.rgba).toEqual(rasterizeTerrainToRGBA(mapDataToTileGrid(match), 64, 64));
    });
});

describe("making the small map", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    const request = (key) => ({ key, playerCount: 2, options: {} });
    const size = { width: 10, height: 10 };
    const setUp = () => {
        const workers = [];
        const maker = new MapPreviewMaker({
            createWorker: () => {
                const worker = { postMessage: jest.fn(), terminate: jest.fn() };
                workers.push(worker);
                return worker;
            }
        });
        return { maker, workers };
    };

    test("quick changes make one map, and a new request stops the one before", () => {
        const { maker, workers } = setUp();
        const done = jest.fn();
        maker.ask(request("a"), size, done);
        maker.ask(request("b"), size, done);
        jest.advanceTimersByTime(REST_MS);
        expect(workers).toHaveLength(1);
        maker.ask(request("c"), size, done);
        expect(workers[0].terminate).toHaveBeenCalled();
        jest.advanceTimersByTime(REST_MS);
        workers[1].onmessage({ data: { progress: 0.5 } });
        expect(done).not.toHaveBeenCalled();
        workers[1].onmessage({ data: { map: 1, picture: 2 } });
        expect(done).toHaveBeenCalledWith({ key: "c", map: 1, picture: 2 });
        expect(maker.ask(request("c"), size, done)).toBe(false); // the same map again
    });

    test("says so when there is no worker, and never makes the map on the page's own thread", () => {
        const done = jest.fn();
        new MapPreviewMaker({ createWorker: () => { throw new Error("no workers"); } }).ask(request("a"), size, done);
        jest.advanceTimersByTime(REST_MS);
        expect(done).toHaveBeenCalledWith({ key: "a", error: "no workers" });
    });
});
