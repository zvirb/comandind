/**
 * Comprehensive coverage, licence, mastering, and runtime tests for open-source
 * animal & nature audio (AU24, AU16, AU23).
 */

import fs from "fs";
import path from "path";
import { SPECIES } from "../../game/livestock.js";
import { TERRAIN } from "../../map/TileMap.js";
import { Entity } from "../../ecs/Entity.js";
import { TransformComponent } from "../../ecs/Component.js";
import { AnimalComponent } from "../../ecs/ResourceComponents.js";
import {
    ALLOWED_ANIMAL_LICENSES,
    ANIMAL_SPECIES_META,
    MAX_ANIMAL_VOICES,
    NON_ANIMAL_SPRITE_IDS,
    SHOT_QUIET_MS,
    hearAnimal,
    isShotQuieted,
    pickBiomeBird,
    pitchForAnimal,
    resolveAnimalSound
} from "../animalSoundCatalog.js";
import { AnimalSoundBank } from "../AnimalSoundBank.js";
import { AnimalSoundscape } from "../AnimalSoundscape.js";

const REPO_ROOT = path.resolve(__dirname, "../../..");
const ART_SHARED_DIR = path.join(REPO_ROOT, "art/shared");
const ANIMALS_DIR = path.join(REPO_ROOT, "public/assets/audio/animals");
const MANIFEST_PATH = path.join(ANIMALS_DIR, "manifest.json");
const CREDITS_PATH = path.join(ANIMALS_DIR, "CREDITS.md");

const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

function createMockContext() {
    const sources = [];
    let currentTime = 0;
    const makeParam = (init = 1) => ({
        value: init,
        setTargetAtTime(v) { this.value = v; },
        setValueAtTime(v) { this.value = v; }
    });
    return {
        state: "running",
        get currentTime() { return currentTime; },
        set currentTime(v) { currentTime = v; },
        sources,
        createGain: () => ({ gain: makeParam(1), connect(n) { return n; }, disconnect: jest.fn() }),
        createStereoPanner: () => ({ pan: makeParam(0), connect(n) { return n; }, disconnect: jest.fn() }),
        createPanner: () => ({ setPosition: jest.fn(), connect(n) { return n; }, disconnect: jest.fn() }),
        createBufferSource: () => {
            const src = {
                buffer: null,
                playbackRate: makeParam(1),
                onended: null,
                started: false,
                stopped: false,
                connect(n) { return n; },
                start() { this.started = true; },
                stop() {
                    this.stopped = true;
                    this.onended?.();
                }
            };
            sources.push(src);
            return src;
        },
        decodeAudioData: jest.fn(async () => ({ duration: 1.0 }))
    };
}

describe("animal sprite & species coverage gate", () => {
    test("every species in livestock.js has metadata, >= 3 call clips, fright, and graze/walk coverage", () => {
        expect(fs.existsSync(MANIFEST_PATH)).toBe(true);
        const manifest = readJson(MANIFEST_PATH);
        for (const species of Object.keys(SPECIES)) {
            expect(ANIMAL_SPECIES_META).toHaveProperty([species]);
            const bucket = manifest.species[species];
            expect(bucket).toBeDefined();
            expect((bucket.call || []).length).toBeGreaterThanOrEqual(3);
            expect((bucket.fright || []).length).toBeGreaterThanOrEqual(1);
            const hasGraze = (bucket.graze || []).length > 0 || (manifest.species["herd-graze"]?.graze || []).length > 0;
            const hasWalk = (bucket.walk || []).length > 0 || (manifest.species["herd-walk"]?.walk || []).length > 0;
            expect(hasGraze).toBe(true);
            expect(hasWalk).toBe(true);
        }
    });

    test("every non-marker animal sprite in art/shared/ maps to mastered clips in manifest.json", () => {
        const manifest = readJson(MANIFEST_PATH);
        const nonAnimal = new Set(NON_ANIMAL_SPRITE_IDS);
        const dirs = fs.readdirSync(ART_SHARED_DIR)
            .filter((name) => /^n-(animal|pet|bird|beast|sea)-/.test(name))
            .filter((name) => fs.existsSync(path.join(ART_SHARED_DIR, name, "sprite.json")))
            .sort();

        expect(dirs.length).toBeGreaterThanOrEqual(70);
        const unmapped = [];
        for (const spriteId of dirs) {
            if (nonAnimal.has(spriteId)) continue;
            const resolved = resolveAnimalSound(spriteId);
            if (!resolved) {
                unmapped.push(`${spriteId} (missing SPRITE_TO_ANIMAL_SOUND)`);
                continue;
            }
            const bucket = manifest.species[resolved.species];
            const totalClips = bucket ? Object.values(bucket).reduce((s, arr) => s + arr.length, 0) : 0;
            if (totalClips === 0) {
                unmapped.push(`${spriteId} -> ${resolved.species} (0 clips in manifest)`);
            }
        }
        expect(unmapped).toEqual([]);
    });

    test("every manifest clip has dual formats on disk, valid licences, zero orphans, and CREDITS.md entry", () => {
        const manifest = readJson(MANIFEST_PATH);
        expect(fs.existsSync(CREDITS_PATH)).toBe(true);
        const credits = fs.readFileSync(CREDITS_PATH, "utf8");
        const allowed = new Set(ALLOWED_ANIMAL_LICENSES);
        const expectedFiles = new Set(["manifest.json", "CREDITS.md"]);

        expect(manifest.clips.length).toBeGreaterThan(100);
        for (const clip of manifest.clips) {
            expect(allowed.has(clip.license)).toBe(true);
            expect(clip.license).not.toMatch(/NC|ND|SA/i);
            expect(String(clip.author || "").trim().length).toBeGreaterThan(0);
            expect(String(clip.title || "").trim().length).toBeGreaterThan(0);
            expect(String(clip.sourceUrl || "")).toMatch(/^https:\/\//);
            expect(String(clip.licenseUrl || "")).toMatch(/^https:\/\//);

            expect(clip.ogg).toBe(`assets/audio/animals/${clip.id}.ogg`);
            expect(clip.m4a).toBe(`assets/audio/animals/${clip.id}.m4a`);
            expectedFiles.add(`${clip.id}.ogg`);
            expectedFiles.add(`${clip.id}.m4a`);

            const oggPath = path.join(ANIMALS_DIR, `${clip.id}.ogg`);
            const m4aPath = path.join(ANIMALS_DIR, `${clip.id}.m4a`);
            expect(fs.existsSync(oggPath)).toBe(true);
            expect(fs.existsSync(m4aPath)).toBe(true);
            expect(fs.statSync(oggPath).size).toBeGreaterThan(800);
            expect(fs.statSync(m4aPath).size).toBeGreaterThan(800);

            expect(clip.duration).toBeGreaterThanOrEqual(0.25);
            expect(clip.duration).toBeLessThanOrEqual(5.0);
            expect(clip.peakDb).toBeLessThanOrEqual(-1.0);
            expect(clip.meanDb).toBeGreaterThanOrEqual(-34);
            expect(clip.meanDb).toBeLessThanOrEqual(-10);
            expect(clip.lufs).toBeGreaterThanOrEqual(-24);
            expect(clip.lufs).toBeLessThanOrEqual(-12);

            expect(credits).toContain(`\`${clip.id}\``);
        }

        for (const name of fs.readdirSync(ANIMALS_DIR)) {
            expect(expectedFiles.has(name)).toBe(true);
        }
    });
});

describe("animal spatial, pitch, quiet, and biome rules", () => {
    const VIEW = { x: 100, y: 100, width: 800, height: 600 };

    test("hearAnimal is louder at centre, quieter near edges, louder zoomed in, silent off-screen", () => {
        const centre = hearAnimal(VIEW, { x: 500, y: 400 }, { zoom: 1 });
        const edge = hearAnimal(VIEW, { x: 120, y: 120 }, { zoom: 1 });
        const zoomedIn = hearAnimal(VIEW, { x: 500, y: 400 }, { zoom: 1.5 });
        const zoomedOut = hearAnimal(VIEW, { x: 500, y: 400 }, { zoom: 0.4 });
        expect(centre.pan).toBeCloseTo(0, 3);
        expect(centre.gain).toBeGreaterThan(edge.gain);
        expect(edge.pan).toBeLessThan(-0.5);
        expect(zoomedIn.gain).toBeGreaterThan(zoomedOut.gain);
        expect(hearAnimal(VIEW, { x: 2000, y: 2000 }, { zoom: 1 })).toBeNull();
    });

    test("pitchForAnimal is deterministic and raises pitch for young animals", () => {
        const p1 = pitchForAnimal(42, [0.92, 1.08], 1);
        const p2 = pitchForAnimal(42, [0.92, 1.08], 1);
        const young = pitchForAnimal(42, [0.92, 1.08], 1.2);
        expect(p1).toBe(p2);
        expect(p1).toBeGreaterThanOrEqual(0.92);
        expect(p1).toBeLessThanOrEqual(1.08);
        expect(young).toBeCloseTo(p1 * 1.2, 3);
    });

    test("isShotQuieted silences calm audio for 30 s then resumes", () => {
        expect(isShotQuieted(5000, 0)).toBe(true);
        expect(isShotQuieted(SHOT_QUIET_MS - 1, 0)).toBe(true);
        expect(isShotQuieted(SHOT_QUIET_MS, 0)).toBe(false);
        expect(isShotQuieted(1000, -Infinity)).toBe(false);
    });

    test("pickBiomeBird respects climate, hour, and coastal water", () => {
        expect(pickBiomeBird("temperate", "night", { random: () => 0.1 })).toBe("owl");
        expect(pickBiomeBird("winter", "day", { random: () => 0 })).toBe("crow");
        expect(["kookaburra", "magpie", "cockatoo", "lark"]).toContain(
            pickBiomeBird("western-australia", "dawn", { random: () => 0 })
        );
        expect(["dove", "vulture", "eagle"]).toContain(
            pickBiomeBird("desert", "day", { random: () => 0 })
        );
        // Near water adds gulls
        const nearWaterPicks = new Set();
        for (let i = 0; i < 10; i++) {
            nearWaterPicks.add(pickBiomeBird("temperate", "day", { nearWater: true, random: () => i / 10 }));
        }
        expect(nearWaterPicks.has("gull")).toBe(true);
    });
});

describe("AnimalSoundBank voice cap & non-repeating takes", () => {
    test("enforces MAX_ANIMAL_VOICES = 5 and avoids repeating the same take twice in a row", () => {
        const ctx = createMockContext();
        const engine = { register: jest.fn() };
        const bank = new AnimalSoundBank({ context: ctx, destination: ctx.createGain(), engine, fetchImpl: null });
        bank.manifest = {
            species: {
                cow: { call: ["cow-call-01", "cow-call-02", "cow-call-03"] }
            },
            clips: []
        };
        for (const id of ["cow-call-01", "cow-call-02", "cow-call-03"]) {
            bank.buffers.set(id, { duration: 1.0 });
        }

        // Non-repeating takes
        let prev = null;
        for (let i = 0; i < 6; i++) {
            const pick = bank.pickClipId("cow", "call");
            expect(pick).not.toBe(prev);
            prev = pick;
        }

        // Voice cap
        for (let i = 0; i < MAX_ANIMAL_VOICES + 3; i++) {
            ctx.currentTime = i;
            bank.playClip("cow-call-01", { priority: 1, volume: 0.7 });
        }
        expect(bank.active.length).toBeLessThanOrEqual(MAX_ANIMAL_VOICES);
        const stoppedCount = ctx.sources.filter((s) => s.stopped).length;
        expect(stoppedCount).toBe(3);

        // Nature bus registration
        expect(engine.register).toHaveBeenCalledWith("nature-animals", expect.objectContaining({ bus: "nature" }));
    });
});

describe("AnimalSoundscape fog-of-war, combat silence, fright, and social answers", () => {
    function makeAnimal(id, species, x, y, { fleeing = false } = {}) {
        const e = new Entity(id);
        e.addComponent(new TransformComponent(x, y));
        const a = new AnimalComponent(species, { age: 60 });
        a.fleeing = fleeing;
        e.addComponent(a);
        return e;
    }

    function makeMockMap(terrain = TERRAIN.GROUND) {
        return {
            tileSize: 48,
            inBounds: () => true,
            getTerrain: () => terrain
        };
    }

    test("never plays sounds for fogged animals or fogged tiles", () => {
        let now = 10_000;
        const playAnimal = jest.fn(() => true);
        const audio = { now: () => now, view: () => ({ x: 0, y: 0, width: 800, height: 600 }), playAnimal };
        const cow = makeAnimal(1, "cow", 240, 240, { fleeing: true });
        const scape = new AnimalSoundscape({
            audio,
            world: { entities: new Set([cow]) },
            tileMap: makeMockMap(TERRAIN.TREES),
            biome: "temperate",
            isVisible: () => false, // completely under fog
            random: () => 0.1
        });
        scape.update(false);
        now += 30_000;
        scape.update(false);
        scape.notifyCombat({ x: 240, y: 240 }, now);
        expect(scape.playAnimalEvent("wolf", "call", { x: 240, y: 240 })).toBe(false);
        expect(playAnimal).not.toHaveBeenCalled();
    });

    test("silences calm calls and birds for 30 s after shots, flushes flock near visible trees, and resumes", () => {
        let now = 10_000;
        const playAnimal = jest.fn(() => true);
        const audio = { now: () => now, view: () => ({ x: 0, y: 0, width: 800, height: 600 }), playAnimal };
        const cow = makeAnimal(1, "cow", 240, 240);
        const scape = new AnimalSoundscape({
            audio,
            world: { entities: new Set([cow]) },
            tileMap: makeMockMap(TERRAIN.TREES),
            biome: "temperate",
            isVisible: () => true,
            random: () => 0.1
        });

        scape.notifyCombat({ x: 240, y: 240 }, now);
        expect(playAnimal).toHaveBeenCalledWith("bird-flock", "burst", expect.anything());
        playAnimal.mockClear();

        now += 15_000;
        scape.update(false);
        expect(playAnimal).not.toHaveBeenCalled();

        now += 20_000; // > 30 s elapsed
        scape.update(false);
        expect(playAnimal).toHaveBeenCalled();
    });

    test("triggers fright when an animal begins fleeing and schedules social answer from nearby mate", () => {
        let now = 10_000;
        const playAnimal = jest.fn(() => true);
        const audio = { now: () => now, view: () => ({ x: 0, y: 0, width: 800, height: 600 }), playAnimal };
        const cow1 = makeAnimal(1, "cow", 240, 240);
        const cow2 = makeAnimal(2, "cow", 320, 240);
        const scape = new AnimalSoundscape({
            audio,
            world: { entities: new Set([cow1, cow2]) },
            tileMap: makeMockMap(TERRAIN.GROUND),
            biome: "temperate",
            isVisible: () => true,
            random: () => 0.0
        });

        now += 3000;
        scape.update(false); // triggers calm call + schedules answer
        expect(playAnimal).toHaveBeenCalledWith("cow", "call", expect.objectContaining({ entityId: cow1.id }));
        playAnimal.mockClear();

        now += 2000;
        scape.update(false);
        expect(playAnimal).toHaveBeenCalledWith("cow", "answer", expect.objectContaining({ entityId: cow2.id }));
        playAnimal.mockClear();

        cow1.getComponent(AnimalComponent).fleeing = true;
        scape.update(false);
        expect(playAnimal).toHaveBeenCalledWith("cow", "fright", expect.objectContaining({ entityId: cow1.id }));
    });

    test("animal soundscape never mutates HerdSystem simulation state across 50 ticks", () => {
        const runSim = (muted) => {
            const tileMap = makeMockMap(TERRAIN.GROUND);
            tileMap.width = 20;
            tileMap.height = 20;
            tileMap.index = (x, y) => y * 20 + x;
            tileMap.isCliffEdge = () => false;
            const world = { entities: new Set(), tick: 0 };
            const cows = [makeAnimal(1, "cow", 240, 240), makeAnimal(2, "cow", 290, 240)];
            cows.forEach((c) => world.entities.add(c));
            cows[0].getComponent(AnimalComponent).herd = "h1";
            cows[0].getComponent(AnimalComponent).home = { x: 240, y: 240 };
            cows[0].getComponent(AnimalComponent).seed = 101;
            cows[0].getComponent(AnimalComponent).rolls = 0;
            cows[0].getComponent(AnimalComponent).wait = 0.2;
            cows[0].getComponent(AnimalComponent).path = [{ x: 300, y: 260 }];
            cows[1].getComponent(AnimalComponent).herd = "h1";
            cows[1].getComponent(AnimalComponent).home = { x: 240, y: 240 };
            cows[1].getComponent(AnimalComponent).seed = 202;
            cows[1].getComponent(AnimalComponent).rolls = 0;
            cows[1].getComponent(AnimalComponent).wait = 0.5;
            cows[1].getComponent(AnimalComponent).path = [];
            let now = 0;
            const scape = new AnimalSoundscape({
                audio: {
                    now: () => now,
                    view: () => ({ x: 0, y: 0, width: 800, height: 600 }),
                    playAnimal: muted ? () => false : () => true
                },
                world,
                tileMap,
                biome: "temperate",
                isVisible: () => true,
                random: () => 0.25
            });
            for (let t = 0; t < 50; t++) {
                world.tick = t;
                now += 150;
                // Deterministic motion equivalent to HerdSystem walk step
                for (const c of cows) {
                    const a = c.getComponent(AnimalComponent);
                    const tr = c.getComponent(TransformComponent);
                    if (a.path.length > 0) {
                        const dx = a.path[0].x - tr.x;
                        const dy = a.path[0].y - tr.y;
                        const d = Math.hypot(dx, dy);
                        const step = 1.1;
                        if (d <= step) { tr.x = a.path[0].x; tr.y = a.path[0].y; a.path.shift(); }
                        else { tr.x += (dx / d) * step; tr.y += (dy / d) * step; }
                    }
                }
                scape.update(false);
            }
            return cows.map((c) => {
                const tr = c.getComponent(TransformComponent);
                const a = c.getComponent(AnimalComponent);
                return { x: tr.x, y: tr.y, wait: a.wait, fleeing: a.fleeing, pathLen: a.path.length };
            });
        };

        expect(runSim(true)).toEqual(runSim(false));
    });
});
