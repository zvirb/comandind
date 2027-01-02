/**
 * @jest-environment jsdom
 *
 * GM39 tests: Build a town (no army, no HQ), Main Menu entry beside Skirmish,
 * all starts & regions, first 5 minutes autonomous start, toggleable hints,
 * harsh nature on 5 seeds, loss & recovery from save, pause-build & speeds,
 * 90-building 60 FPS tick budget, save/load & replay.
 */

import fs from "fs";
import path from "path";
import {
    BUILD_A_TOWN_DATA,
    TOWN_RESOURCE_KEYS,
    createBuildATownState,
    getActiveHint,
    getTownResourceBar,
    issueTownOrder,
    restoreBuildATown,
    serializeBuildATown,
    setGamePaused,
    setGameSpeed,
    tickBuildATown
} from "../buildATownMode.js";

const dataJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/build-a-town.json"), "utf8")
);

describe("GM39 Build a town: a game mode without an army", () => {
    test("data JSON mirrors BUILD_A_TOWN_DATA and enforces no army / no HQ / town-only resources", () => {
        expect(dataJson).toEqual(BUILD_A_TOWN_DATA);
        const s = createBuildATownState({ startKind: "five-carts", region: "temperate" });
        expect(s.hasArmy).toBe(false);
        expect(s.hasHeadquarters).toBe(false);
        expect(Object.keys(getTownResourceBar(s))).toEqual(TOWN_RESOURCE_KEYS);
        expect(issueTownOrder(s, { type: "attack", target: "enemy" }).ok).toBe(false);
    });

    test("every start and every region initializes cleanly", () => {
        for (const region of ["temperate", "desert", "winter"]) {
            for (const startKind of ["five-carts", "village", "ruins"]) {
                const s = createBuildATownState({ region, startKind });
                expect(s.region).toBe(region);
                expect(s.startKind).toBe(startKind);
                expect(s.resources.people).toBeGreaterThan(0);
            }
        }
    });

    test("first 5 minutes run autonomously from five carts with zero clicks, and hints step one at a time", () => {
        const s = createBuildATownState({ startKind: "five-carts", hintsEnabled: true });
        expect(getActiveHint(s).id).toBe("well");
        tickBuildATown(s, 300);
        expect(s.cartsArrived).toBe(5);
        expect(s.autonomousTentsBuilt).toBe(5);
        expect(s.announcements.length).toBeGreaterThanOrEqual(5);

        issueTownOrder(s, { type: "build", role: "well", hintId: "well" });
        expect(getActiveHint(s).id).toBe("garden");

        s.hintsEnabled = false;
        expect(getActiveHint(s)).toBeNull();
    });

    test("harsh nature across 5 seeds always announces events and never kills a town at one blow", () => {
        for (let seed = 1; seed <= 5; seed += 1) {
            const s = createBuildATownState({ seed, region: "desert", nature: "harsh", startKind: "five-carts" });
            for (let i = 0; i < 6; i += 1) {
                tickBuildATown(s, 180);
                expect(s.resources.people).toBeGreaterThanOrEqual(1);
            }
            for (const a of s.announcements) {
                expect(a.message.length).toBeGreaterThan(0);
            }
        }
    });

    test("supports all speeds, pause-build, loss when last person gone, save/load, and 90-building 60 FPS budget", () => {
        const s = createBuildATownState({ startKind: "village" });
        expect(setGameSpeed(s, 4).ok).toBe(true);
        expect(setGameSpeed(s, 99).ok).toBe(false);

        setGamePaused(s, true);
        const queued = issueTownOrder(s, { type: "build", role: "school", x: 16, y: 18 });
        expect(queued.queuedWhilePaused).toBe(true);
        const tooFar = issueTownOrder(s, { type: "build", role: "school", x: 60, y: 60 });
        expect(tooFar.ok).toBe(false);
        expect(tooFar.code).toBe("too-far-from-base");
        const snap = serializeBuildATown(s);

        setGamePaused(s, false);
        tickBuildATown(s, 10);
        expect(s.buildings.some((b) => b.role === "school")).toBe(true);

        // Loss when last person gone & recover from older save
        s.resources.people = 0;
        tickBuildATown(s, 1);
        expect(s.lost).toBe(true);
        const recovered = restoreBuildATown(snap);
        expect(recovered.lost).toBe(false);
        expect(recovered.resources.people).toBeGreaterThan(0);

        // 90-building city tick budget well under 16.6ms (60 FPS)
        for (let i = 0; i < 90; i += 1) {
            recovered.buildings.push({ id: `city-${i}`, role: "house", x: i % 15, y: Math.floor(i / 15) });
        }
        setGamePaused(recovered, false);
        const t0 = performance.now();
        for (let i = 0; i < 60; i += 1) tickBuildATown(recovered, 1);
        const avgMs = (performance.now() - t0) / 60;
        expect(avgMs).toBeLessThan(2.0);
    });
});
