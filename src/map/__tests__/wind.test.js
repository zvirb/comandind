import { World } from "../../ecs/World.js";
import { Entity } from "../../ecs/Entity.js";
import { WindSystem } from "../../ecs/WindSystem.js";
import { TransformComponent, VelocityComponent, MovementComponent, UnitComponent } from "../../ecs/Component.js";
import { MovementSystem } from "../../ecs/System.js";
import { CommandSystem } from "../../core/CommandSystem.js";
import { ReplayPlayer, ReplayRecorder } from "../../core/ReplaySystem.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { createMatchState } from "../../game/matchState.js";
import {
    WIND_DIRECTIONS,
    WIND_STRENGTHS,
    getWind,
    windAngleDiffDeg,
    windFlagPoints,
    windSmokeLean,
    windTreeSkewX
} from "../wind.js";

const HZ = 15;
const DT = 1 / HZ;

describe("wind model (M31)", () => {
    test("same seed and step give identical wind; visits all 8 directions and 3 strengths", () => {
        const a = getWind(12345, 7200);
        const b = getWind(12345, 7200);
        expect(a).toEqual(b);

        const seenDirs = new Set();
        const seenStr = new Set();
        for (let seed = 1; seed <= 12; seed++) {
            for (let epoch = 0; epoch < 15; epoch++) {
                const w = getWind(seed, epoch * 3600);
                seenDirs.add(w.direction);
                seenStr.add(w.strength);
                expect(WIND_DIRECTIONS[w.directionIndex].id).toBe(w.direction);
                expect(WIND_STRENGTHS).toContain(w.strength);
            }
        }
        expect(seenDirs.size).toBe(8);
        expect(seenStr.size).toBe(3);

        // Different seeds diverge across the first few epochs
        const profiles = new Set();
        for (let seed = 1; seed <= 8; seed++) {
            profiles.add([0, 1, 2, 3].map((e) => `${getWind(seed, e * 3600).direction}:${getWind(seed, e * 3600).strength}`).join("|"));
        }
        expect(profiles.size).toBeGreaterThan(4);
    });

    test("turns slowly: at most 45 degrees per 4-minute epoch across 3 hours and 5 seeds", () => {
        const epochSteps = 4 * 60 * HZ;
        const totalEpochs = (3 * 60) / 4; // 45 epochs = 3 hours
        for (let seed = 10; seed < 15; seed++) {
            let prev = getWind(seed, 0);
            for (let epoch = 1; epoch <= totalEpochs; epoch++) {
                const cur = getWind(seed, epoch * epochSteps);
                expect(windAngleDiffDeg(prev.directionIndex, cur.directionIndex)).toBeLessThanOrEqual(45);
                // Within the same epoch, direction and strength never change
                const mid = getWind(seed, epoch * epochSteps + Math.floor(epochSteps / 2));
                expect(mid.directionIndex).toBe(cur.directionIndex);
                expect(mid.strengthIndex).toBe(cur.strengthIndex);
                prev = cur;
            }
        }
    });

    test("one-minute-ahead notice matches the upcoming epoch exactly", () => {
        const epochSteps = 4 * 60 * HZ; // 3600
        const noticeSteps = 60 * HZ; // 900
        let sawActiveNotice = false;
        let sawQuietEnd = false;

        for (let seed = 1; seed <= 8; seed++) {
            for (let epoch = 0; epoch < 10; epoch++) {
                const boundary = (epoch + 1) * epochSteps;
                const expected = getWind(seed, boundary);

                const early = getWind(seed, boundary - noticeSteps - 1);
                expect(early.inNoticeWindow).toBe(false);
                expect(early.noticeActive).toBe(false);
                expect(early.forecast).toBeNull();

                for (const offset of [noticeSteps, 450, 1]) {
                    const warned = getWind(seed, boundary - offset);
                    expect(warned.inNoticeWindow).toBe(true);
                    expect(warned.forecast.direction).toBe(expected.direction);
                    expect(warned.forecast.strength).toBe(expected.strength);
                    const changed = warned.directionIndex !== expected.directionIndex || warned.strengthIndex !== expected.strengthIndex;
                    expect(warned.noticeActive).toBe(changed);
                    if (changed) {
                        sawActiveNotice = true;
                        expect(warned.hudText).toContain(`→ ${expected.direction}`);
                    } else {
                        sawQuietEnd = true;
                    }
                }
            }
        }
        expect(sawActiveNotice).toBe(true);
        expect(sawQuietEnd).toBe(true);
    });

    test("visual lean helpers align smoke, trees, and flags downwind", () => {
        const east = getWind(1, 0, { override: { direction: "E", strength: "strong" } });
        const west = getWind(1, 0, { override: { direction: "W", strength: "strong" } });
        const calm = getWind(1, 0, { override: { direction: "N", strength: "calm" } });

        expect(windSmokeLean(east).skewX).toBeLessThan(0); // negative skew tilts top (+Y inverted) eastward
        expect(windSmokeLean(east).offsetX).toBeGreaterThan(0);
        expect(windTreeSkewX(east)).toBeLessThan(0);
        expect(windFlagPoints(east, 0, 1, true).tipX).toBeGreaterThan(0);

        expect(windSmokeLean(west).skewX).toBeGreaterThan(0);
        expect(windSmokeLean(west).offsetX).toBeLessThan(0);
        expect(windTreeSkewX(west)).toBeGreaterThan(0);
        expect(windFlagPoints(west, 0, 1, true).tipX).toBeLessThan(0);

        expect(windSmokeLean(calm).skewX).toBeCloseTo(0);
        expect(windTreeSkewX(calm)).toBeCloseTo(0);
        expect(windFlagPoints(calm, 0, 1, true).tipY).toBeGreaterThan(windFlagPoints(east, 0, 1, true).tipY);
    });

    test("saves and replays preserve identical wind state and hashes across epoch turns", () => {
        function createSim(seed, match) {
            Entity.nextId = 1;
            const world = new World();
            world.addSystem(new WindSystem(world, { getSeed: () => seed, match }));
            world.addSystem(new MovementSystem(world));
            const e = world.createEntity();
            e.addComponent(new TransformComponent(100, 100));
            e.addComponent(new VelocityComponent(15, 0));
            e.addComponent(new MovementComponent());
            e.addComponent(new UnitComponent("main-tank", "factionA"));
            world.refreshEntity(e);
            return world;
        }

        const seed = 9001;
        // Start just inside the 1-minute notice window before epoch 1
        const startOffset = 3590;

        // Save/load test crossing epoch boundary
        const matchA = createMatchState();
        matchA.windOffsetSteps = startOffset;
        const worldA = createSim(seed, matchA);
        for (let t = 0; t < 15; t++) worldA.stepFixedTick(DT);
        const expectedHashes = [];
        for (let t = 0; t < 20; t++) {
            worldA.stepFixedTick(DT);
            expectedHashes.push(`${hashSimState(worldA)}:${worldA.wind.direction}:${worldA.wind.strength}`);
        }

        const matchB = createMatchState();
        matchB.windOffsetSteps = startOffset;
        const worldB = createSim(seed, matchB);
        for (let t = 0; t < 15; t++) worldB.stepFixedTick(DT);
        const savedJson = serializeMatch({ world: worldB, match: matchB, seed });

        const freshWorld = new World();
        const cmds = new CommandSystem({ defaultPlayerId: "factionA" });
        const restored = deserializeMatch(savedJson, { world: freshWorld, commandSystem: cmds });
        freshWorld.addSystem(new WindSystem(freshWorld, { getSeed: () => restored.seed, match: restored.match }));
        freshWorld.addSystem(new MovementSystem(freshWorld));
        const actualHashes = [];
        for (let t = 0; t < 20; t++) {
            freshWorld.stepFixedTick(DT);
            actualHashes.push(`${hashSimState(freshWorld)}:${freshWorld.wind.direction}:${freshWorld.wind.strength}`);
        }
        expect(actualHashes).toEqual(expectedHashes);

        // Replay test crossing epoch boundary
        const recorder = new ReplayRecorder({ seed, tickHz: HZ });
        const liveMatch = createMatchState();
        liveMatch.windOffsetSteps = startOffset;
        const liveWorld = createSim(seed, liveMatch);
        for (let t = 1; t <= 30; t++) {
            liveWorld.stepFixedTick(DT);
            if (t === 15) recorder.recordCheckpoint(t, hashSimState(liveWorld));
        }
        recorder.finish({ finalTick: 30, finalHash: hashSimState(liveWorld) });

        const replayMatch = createMatchState();
        replayMatch.windOffsetSteps = startOffset;
        const replayWorld = createSim(seed, replayMatch);
        const player = new ReplayPlayer(recorder.toJSON(), { speed: 4 });
        const result = player.runToEnd({ world: replayWorld, match: replayMatch });
        expect(result.matchesExpected).toBe(true);
        expect(result.desyncs).toEqual([]);
        expect(replayWorld.wind.direction).toBe(liveWorld.wind.direction);
        expect(replayWorld.wind.strength).toBe(liveWorld.wind.strength);
    });
});
