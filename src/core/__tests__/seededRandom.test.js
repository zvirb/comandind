import fs from "fs";
import path from "path";
import {
    SeededRNG,
    createRngFn,
    createSeededRng,
    deriveSeed,
    generateFreshSeed,
    normalizeRngSeed
} from "../seededRandom.js";

describe("SeededRNG and E02 lint gate", () => {
    test("same seed produces identical sequence; different seeds diverge", () => {
        const a = createSeededRng(424242);
        const b = createSeededRng(424242);
        const c = createSeededRng(424243);

        const seqA = Array.from({ length: 25 }, () => a.next());
        const seqB = Array.from({ length: 25 }, () => b.next());
        const seqC = Array.from({ length: 25 }, () => c.next());

        expect(seqA).toEqual(seqB);
        expect(seqA).not.toEqual(seqC);
        for (const v of seqA) {
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThan(1);
        }
    });

    test("supports state save/restore, fork isolation, shuffle, pick, chance, and int/float ranges", () => {
        const rng = new SeededRNG("match-alpha");
        expect(normalizeRngSeed("match-alpha")).toBe(rng.seed);
        expect(deriveSeed(10, "a")).not.toBe(deriveSeed(10, "b"));

        const first = rng.next();
        const saved = rng.getState();
        const branch = rng.fork("ai");
        const expectedAfter = Array.from({ length: 5 }, () => rng.next());

        rng.setState(saved);
        const replayedAfter = Array.from({ length: 5 }, () => rng.next());
        expect(replayedAfter).toEqual(expectedAfter);
        expect(branch.next()).toBeGreaterThanOrEqual(0);

        const items = [1, 2, 3, 4, 5, 6];
        const shuffled = rng.shuffle(items);
        expect(items).toEqual([1, 2, 3, 4, 5, 6]);
        expect(shuffled.slice().sort((x, y) => x - y)).toEqual(items);
        expect(items).toContain(rng.pick(items));
        expect(typeof rng.chance(0.5)).toBe("boolean");

        const fn = createRngFn(99);
        expect(fn()).toBe(createSeededRng(99).next());

        const i = rng.nextInt(3, 7);
        expect(i).toBeGreaterThanOrEqual(3);
        expect(i).toBeLessThan(7);

        const f = rng.nextFloat(10, 20);
        expect(f).toBeGreaterThanOrEqual(10);
        expect(f).toBeLessThan(20);

        const fresh = generateFreshSeed();
        expect(fresh).toBeGreaterThanOrEqual(100000);
        expect(fresh).toBeLessThan(1000000);
    });

    test("ESLint config blocks Math.random in src/ecs, src/ai, and src/mapgen", () => {
        const raw = fs.readFileSync(path.resolve(process.cwd(), ".eslintrc.cjs"), "utf8");
        expect(raw).toContain("src/ecs/**/*.js");
        expect(raw).toContain("src/ai/**/*.js");
        expect(raw).toContain("src/mapgen/**/*.js");
        expect(raw).toContain("\"object\": \"Math\"");
        expect(raw).toContain("\"property\": \"random\"");
        expect(fs.existsSync(path.resolve(process.cwd(), "src/core/seededRandom.js"))).toBe(true);
    });
});
