/** @jest-environment node */
import { populateWildlife, stepWildlife } from "../wildlife.js";
import { TileMap, TERRAIN, WATER_DEPTH } from "../../map/TileMap.js";
import { matchClimate, suitsShared } from "../../data/matchArt.js";

function habitat() {
    const map = new TileMap({ width: 64, height: 64, defaultTerrain: TERRAIN.GROUND });
    for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
            if (x > 39) {
                map.setTerrain(x, y, TERRAIN.WATER);
                map.setWaterDepth(x, y, x < 44 ? 1 : x < 50 ? 2 : 3);
            } else if (x === 12) map.setTerrain(x, y, TERRAIN.CLIFF);
            else if (x % 8 === 2) map.setTerrain(x, y, TERRAIN.TREES);
        }
    }
    return map;
}

test.each([
    ["temperate", "beast-wolf"], ["winter", "arctic-snowy-owl"], ["desert", "beast-hyena"],
    ["wetland", "jungle-parrot"], ["western-australia", "aus-kookaburra"]
])("%s selects resident sheets and protects starts", (biome, resident) => {
    const map = habitat();
    const starts = [{ x: 8, y: 8 }];
    const options = { biome, seed: 43, starts };
    const state = populateWildlife(map, options);
    expect(state).toEqual(populateWildlife(map, options));
    expect(state.animals.map((a) => a.sprite)).toContain("n-" + resident);
    for (const a of state.animals) {
        expect(suitsShared(a.sprite, { climate: matchClimate({ biome }), sea: true })).toBe(true);
        if (a.kind === "hunter") expect(Math.hypot(a.x - 8, a.y - 8)).toBeGreaterThanOrEqual(18);
    }
    const safe = populateWildlife(map, { ...options, predators: "off" });
    expect(safe.animals.some((a) => a.kind === "hunter")).toBe(false);
    expect(safe.animals.some((a) => a.kind === "bird")).toBe(true);
});

test("deep swimmers stay offshore and saved patrols continue identically", () => {
    const map = habitat();
    const state = populateWildlife(map, { biome: "winter", seed: 17 });
    expect(state.animals.some((a) => a.sprite === "n-arctic-narwhal")).toBe(true);
    const resumed = JSON.parse(JSON.stringify(state));
    for (let i = 0; i < 100; i++) {
        for (const s of [state, resumed]) stepWildlife(s, map, () => []);
        for (const a of state.animals.filter((v) => v.kind === "swimmer")) {
            expect(map.getWaterDepth(Math.floor(a.x), Math.floor(a.y)))
                .toBeGreaterThanOrEqual(a.habitat === "deep" ? WATER_DEPTH.DEEP : WATER_DEPTH.MIDDLE);
        }
    }
    expect(state).toEqual(resumed);
});

test("a hunter bites exposed infantry, hunts prey and retreats from a squad or engine", () => {
    const map = habitat();
    const state = populateWildlife(map, { biome: "desert", seed: 123 });
    const hunter = state.animals.find((a) => a.kind === "hunter");
    state.animals = [hunter];
    const soldier = { x: hunter.x, y: hunter.y, soldier: true, health: { takeDamage: jest.fn() } };
    stepWildlife(state, map, () => [soldier]);
    expect(soldier.health.takeDamage).toHaveBeenCalledWith(6);
    hunter.cooldown = 0;
    const prey = { ...soldier, soldier: false, prey: true };
    stepWildlife(state, map, () => [prey]);
    expect(prey.health.takeDamage).toHaveBeenCalledWith(12);
    for (const danger of [Array(4).fill(soldier), [{ ...soldier, engine: true }], [{ ...soldier, loud: true }]]) {
        hunter.scared = hunter.cooldown = 0;
        stepWildlife(state, map, () => danger);
        expect(hunter.scared).toBeGreaterThan(0);
    }
    expect(soldier.health.takeDamage).toHaveBeenCalledTimes(2);
});

test("birds take off and settle again, passive animals flee", () => {
    const map = habitat();
    const state = populateWildlife(map, { biome: "winter", seed: 50 });
    const bird = state.animals.find((a) => a.kind === "bird");
    const fox = state.animals.find((a) => a.kind === "shy");
    state.animals = [bird, fox];
    stepWildlife(state, map, (a) => [{ x: a.x - 1, y: a.y, soldier: true }]);
    expect(bird.action).toBe("fly");
    expect(fox.action).toBe("run");
    for (let i = 0; i < 60 && bird.lift; i++) stepWildlife(state, map, () => []);
    expect(bird.lift).toBe(0);
});
