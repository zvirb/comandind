/**
 * @jest-environment node
 *
 * Tests for E12 crash recovery controller, fast checkpointing, corrupt-save
 * fallback, 10-second repeat-error skipping, and 512x512 copy timing gate.
 */

import { performance } from "node:perf_hooks";
import { hashSimState } from "../fixedPoint.js";
import { Entity } from "../../ecs/Entity.js";
import { HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { TileMap } from "../../map/TileMap.js";
import { captureFastCheckpoint, deserializeMatch, materializeCheckpoint, serializeMatch } from "../SaveLoad.js";
import { CrashRecoveryController, describeCrashOneSentence } from "../crashRecovery.js";

function makeWorld({ entityCount = 12, tick = 100, simTimeMs = 60000 } = {}) {
    Entity.nextId = 1;
    const world = new World(42);
    world.tick = tick;
    world.simTimeMs = simTimeMs;
    for (let i = 0; i < entityCount; i++) {
        const e = world.createEntity();
        e.addComponent(new TransformComponent((i % 32) * 48, Math.floor(i / 32) * 48));
        e.addComponent(new HealthComponent(200, 200));
        e.addComponent(new UnitComponent("main-tank", i % 2 === 0 ? "factionA" : "factionB"));
        world.refreshEntity(e);
    }
    return world;
}

describe("E12 CrashRecoveryController", () => {
    test("describes step and render crashes in one plain sentence", () => {
        expect(describeCrashOneSentence(new Error("NaN velocity"), { phase: "step" }))
            .toMatch(/stopped a match step.*NaN velocity/);
        expect(describeCrashOneSentence(new Error("WebGL lost"), { phase: "render", consecutiveRenderErrors: 30 }))
            .toMatch(/failed 30 frames in a row.*WebGL lost/);
    });

    test("step crash recovers clean pre-crash checkpoint without half-finished state", async () => {
        const world = makeWorld({ tick: 900, simTimeMs: 60000 });
        const cleanHash = hashSimState(world);
        const tileMap = new TileMap({ width: 32, height: 32, biome: "temperate" });
        const ctrl = new CrashRecoveryController();

        ctrl.recordMemoryCheckpoint({
            checkpoint: captureFastCheckpoint({ world, seed: 42, tileMap }),
            playTimeMs: 60000,
            tick: 900,
            savedAt: 1000
        });

        // Mutate live world mid-step to simulate a half-finished failing tick
        const first = [...world.entities][0];
        first.getComponent(HealthComponent).current = 1;
        world.tick = 901;
        expect(hashSimState(world)).not.toBe(cleanHash);

        const crash = await ctrl.prepareCrashState(new Error("mid-step boom"), { phase: "step" });
        expect(crash.eligibleCandidates).toHaveLength(1);

        const restoredWorld = new World(42);
        const result = await ctrl.recoverNextWorkingSave(crash, async (_cand, payload) => {
            deserializeMatch(payload, { world: restoredWorld });
        });
        expect(result.ok).toBe(true);
        expect(result.failedSaves).toEqual([]);
        expect(hashSimState(restoredWorld)).toBe(cleanHash);
        expect(restoredWorld.tick).toBe(900);
    });

    test("match without any save offers no recovery candidate cleanly", async () => {
        const ctrl = new CrashRecoveryController();
        const crash = await ctrl.prepareCrashState(new Error("early crash"), { phase: "step" });
        expect(crash.eligibleCandidates).toEqual([]);
        const result = await ctrl.recoverNextWorkingSave(crash, jest.fn());
        expect(result.ok).toBe(false);
        expect(result.failedSaves).toEqual([]);
    });

    test("names a corrupt newest save and falls back to the save before it", async () => {
        const goodWorld = makeWorld({ tick: 600, simTimeMs: 40000 });
        const goodPayload = serializeMatch({ world: goodWorld, seed: 7 });
        const ctrl = new CrashRecoveryController({
            listPersistedMetas: async () => [
                { id: "slot-corrupt", name: "Broken Save", kind: "manual", playTimeMs: 90000, tick: 1350, savedAt: 5000 },
                { id: "slot-good", name: "Good Earlier Save", kind: "manual", playTimeMs: 40000, tick: 600, savedAt: 3000 }
            ],
            loadPersistedSlot: async (id) => (
                id === "slot-corrupt" ? { payload: "{not valid json" } : { payload: goodPayload }
            )
        });

        const crash = await ctrl.prepareCrashState(new Error("fault"), { phase: "step" });
        let loadedId = null;
        const result = await ctrl.recoverNextWorkingSave(crash, async (cand) => {
            loadedId = cand.id;
        });
        expect(result.ok).toBe(true);
        expect(loadedId).toBe("slot-good");
        expect(result.failedSaves).toHaveLength(1);
        expect(result.failedSaves[0].label).toContain("Broken Save");
    });

    test("same error twice within 10s skips the first save and offers the one before it", async () => {
        let wallMs = 10000;
        const w1 = makeWorld({ tick: 900, simTimeMs: 60000 });
        const w2 = makeWorld({ tick: 1800, simTimeMs: 120000 });
        const ctrl = new CrashRecoveryController({
            now: () => wallMs,
            listPersistedMetas: async () => [
                { id: "slot-2", name: "Minute 2", kind: "autosave", playTimeMs: 120000, tick: 1800, savedAt: 2000 },
                { id: "slot-1", name: "Minute 1", kind: "autosave", playTimeMs: 60000, tick: 900, savedAt: 1000 }
            ],
            loadPersistedSlot: async (id) => ({
                payload: serializeMatch({ world: id === "slot-2" ? w2 : w1, seed: 42 })
            })
        });

        const err = new Error("deterministic bad order");
        const firstCrash = await ctrl.prepareCrashState(err, { phase: "step" });
        expect(firstCrash.eligibleCandidates.map((c) => c.id)).toEqual(["slot-2", "slot-1"]);

        await ctrl.recoverNextWorkingSave(firstCrash, async () => {});
        ctrl.notifyResumedOnMatch();

        // Same error 4 seconds later -> bans slot-2 and offers slot-1
        wallMs += 4000;
        const secondCrash = await ctrl.prepareCrashState(err, { phase: "step" });
        expect(secondCrash.skippedRepeatSaveLabel).toContain("Minute 2");
        expect(secondCrash.eligibleCandidates.map((c) => c.id)).toEqual(["slot-1"]);

        // Recovering slot-1 and crashing > 10s later does NOT ban slot-1
        await ctrl.recoverNextWorkingSave(secondCrash, async () => {});
        ctrl.notifyResumedOnMatch();
        wallMs += 12000;
        const thirdCrash = await ctrl.prepareCrashState(err, { phase: "step" });
        expect(thirdCrash.skippedRepeatSaveLabel).toBeNull();
        expect(thirdCrash.eligibleCandidates.map((c) => c.id)).toEqual(["slot-1"]);
    });

    test("512x512 largest-map 1-minute checkpoint finishes under one 15 Hz step and round-trips identically", () => {
        const tileMap = new TileMap({ width: 512, height: 512, biome: "temperate" });
        for (let i = 0; i < tileMap.terrain.length; i += 257) {
            tileMap.terrain[i] = 3;
            tileMap.elevation[i] = 1;
        }
        const world = makeWorld({ entityCount: 600, tick: 900, simTimeMs: 60000 });
        const expectedHash = hashSimState(world);

        const t0 = performance.now();
        const checkpoint = captureFastCheckpoint({ world, seed: 99, tileMap });
        const elapsedMs = performance.now() - t0;

        // One 15 Hz simulation step is 66.67 ms.
        expect(elapsedMs).toBeLessThan(66.67);

        const json = materializeCheckpoint(checkpoint);
        const restored = new World(99);
        const data = deserializeMatch(json, { world: restored });
        expect(hashSimState(restored)).toBe(expectedHash);
        expect(data.tileMap.width).toBe(512);
        expect(data.tileMap.height).toBe(512);
    });
});
