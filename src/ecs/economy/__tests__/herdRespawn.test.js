import {
    FOREST_MIN_TILES,
    RESPAWN_WAIT_TIERS_SEC,
    findFreePasture,
    findHerdSpawnFeature,
    registerWildHerds,
    stepWildHerdRespawn
} from "../herdRespawn.js";
import { AnimalComponent } from "../../ResourceComponents.js";
import { TransformComponent } from "../../Component.js";
import { GROW_SECONDS } from "../../../game/livestock.js";
import { TERRAIN } from "../../../map/TileMap.js";

function makeTileMap(w, h, fill = TERRAIN.GROUND) {
    const grid = new Uint8Array(w * h).fill(fill);
    return {
        width: w,
        height: h,
        tileSize: 48,
        inBounds: (x, y) => x >= 0 && y >= 0 && x < w && y < h,
        index: (x, y) => y * w + x,
        getTerrain: (x, y) => grid[y * w + x],
        setTerrain: (x, y, t) => { grid[y * w + x] = t; },
        getMovementCost: (x, y) => {
            const t = grid[y * w + x];
            return (t === TERRAIN.WATER || t === TERRAIN.CLIFF) ? Infinity : 1;
        },
        getBuildingAt: () => null,
        getFlags: () => 0,
        getElevation: () => 0
    };
}

function makeFakeHerdSystem(tileMap) {
    const entities = [];
    let nextId = 1;
    const createAnimal = (species, x, y, opts) => {
        const comp = { ...opts, species, farmId: opts.farmId ?? null };
        const ent = {
            id: nextId++,
            active: true,
            destroyed: false,
            hasComponent: (C) => C === AnimalComponent || C === TransformComponent,
            getComponent: (C) => {
                if (C === AnimalComponent) return comp;
                if (C === TransformComponent) return { x, y };
                return null;
            }
        };
        entities.push(ent);
        return ent;
    };
    return {
        match: { wildHerds: [], burntTiles: new Set() },
        tileMap,
        world: { entities },
        entityFactory: { createAnimal },
        animalsOf: (farmId) => entities.filter((e) => e.active && e.getComponent(AnimalComponent).farmId === farmId)
    };
}

describe("M50 wild herd respawn from forests", () => {
    test("wiped-out herd and single survivor both respawn a grown pair from >=8-tile forest after 120s", () => {
        const map = makeTileMap(32, 32, TERRAIN.GROUND);
        // Place a 3x3 forest (9 tiles >= FOREST_MIN_TILES) at x=2..4, y=2..4
        for (let x = 2; x <= 4; x++) {
            for (let y = 2; y <= 4; y++) map.setTerrain(x, y, TERRAIN.TREES);
        }
        const sys = makeFakeHerdSystem(map);
        registerWildHerds(sys.match, [
            { id: "h1", x: 18, y: 18, width: 2, height: 2 },
            { id: "h2", x: 24, y: 24, width: 2, height: 2 }
        ], "temperate", 48);

        // h1 wiped out (0 animals); h2 has 1 lone survivor
        sys.entityFactory.createAnimal("deer", 24 * 48, 24 * 48, { herd: "h2", age: GROW_SECONDS });

        expect(stepWildHerdRespawn(sys, 60)).toEqual([]); // only 60s elapsed
        const spawned = stepWildHerdRespawn(sys, 60); // 120s total
        expect(spawned.length).toBe(2);
        expect(spawned[0].kind).toBe("forest");
        expect(spawned[1].kind).toBe("forest");

        const h1Animals = sys.animalsOf(null).filter((e) => e.getComponent(AnimalComponent).herd === "h1");
        const h2Animals = sys.animalsOf(null).filter((e) => e.getComponent(AnimalComponent).herd === "h2");
        expect(h1Animals.length).toBe(2);
        expect(h2Animals.length).toBe(3); // 1 survivor + 2 newcomers
        expect(h1Animals[0].getComponent(AnimalComponent).age).toBe(GROW_SECONDS);
    });

    test("escalating waits (120 -> 240 -> 480s), reset at size 4, and built-on pasture relocation", () => {
        const map = makeTileMap(28, 28, TERRAIN.GROUND);
        for (let x = 1; x <= 3; x++) for (let y = 1; y <= 3; y++) map.setTerrain(x, y, TERRAIN.TREES);
        const sys = makeFakeHerdSystem(map);
        registerWildHerds(sys.match, [{ id: "h1", x: 16, y: 16, width: 2, height: 2 }], "temperate", 48);

        // 1st respawn: 120s
        expect(stepWildHerdRespawn(sys, RESPAWN_WAIT_TIERS_SEC[0]).length).toBe(1);
        expect(sys.match.wildHerds[0].waitTier).toBe(1);

        // Hunt immediately -> 2nd respawn needs 240s
        sys.world.entities.forEach((e) => { e.active = false; });
        expect(stepWildHerdRespawn(sys, 120)).toEqual([]);
        expect(stepWildHerdRespawn(sys, 120).length).toBe(1);
        expect(sys.match.wildHerds[0].waitTier).toBe(2);

        // Hunt immediately -> 3rd respawn needs 480s
        sys.world.entities.forEach((e) => { e.active = false; });
        expect(stepWildHerdRespawn(sys, 240)).toEqual([]);
        expect(stepWildHerdRespawn(sys, 240).length).toBe(1);

        // Grow herd to 4 -> waitTier resets back to 0 (120s)
        sys.entityFactory.createAnimal("deer", 16 * 48, 16 * 48, { herd: "h1", age: GROW_SECONDS });
        sys.entityFactory.createAnimal("deer", 16 * 48, 16 * 48, { herd: "h1", age: GROW_SECONDS });
        stepWildHerdRespawn(sys, 1);
        expect(sys.match.wildHerds[0].waitTier).toBe(0);

        // Built-on home tile relocates to nearest free pasture
        const built = new Set([map.index(17, 17)]);
        const pasture = findFreePasture(map, { x: 17, y: 17 }, built);
        expect(pasture).not.toEqual({ x: 17, y: 17 });
    });

    test("burnt/occupied forest skipped, desert falls back to edge, walled island returns null", () => {
        const map = makeTileMap(30, 30, TERRAIN.GROUND);
        // Too-small forest (4 tiles < 8)
        map.setTerrain(2, 2, TERRAIN.TREES); map.setTerrain(3, 2, TERRAIN.TREES);
        map.setTerrain(2, 3, TERRAIN.TREES); map.setTerrain(3, 3, TERRAIN.TREES);
        expect(FOREST_MIN_TILES).toBe(8);

        // No qualifying forest -> desert falls back to map edge
        const edgeSpawn = findHerdSpawnFeature(map, { x: 15, y: 15 });
        expect(edgeSpawn.kind).toBe("edge");

        // Qualifying forest at x=5..8, y=5..6 (8 tiles) but burnt -> falls back to edge
        const burnt = new Set();
        for (let x = 5; x <= 8; x++) {
            for (let y = 5; y <= 6; y++) {
                map.setTerrain(x, y, TERRAIN.TREES);
                burnt.add(`${x},${y}`);
            }
        }
        expect(findHerdSpawnFeature(map, { x: 15, y: 15 }, { burntTiles: burnt }).kind).toBe("edge");

        // Unburnt forest occupied by a unit within 10 tiles -> skipped!
        const occupied = [{ x: 6, y: 6 }];
        expect(findHerdSpawnFeature(map, { x: 15, y: 15 }, { occupiedTiles: occupied }).kind).toBe("edge");

        // Walled island ringed with water -> returns null (never spawns in open ground)
        const island = makeTileMap(16, 16, TERRAIN.GROUND);
        for (let i = 0; i < 16; i++) {
            island.setTerrain(i, 3, TERRAIN.WATER);
            island.setTerrain(i, 12, TERRAIN.WATER);
            island.setTerrain(3, i, TERRAIN.WATER);
            island.setTerrain(12, i, TERRAIN.WATER);
        }
        expect(findHerdSpawnFeature(island, { x: 8, y: 8 })).toBeNull();
    });

    test("1-hour hunting across 5 seeds never leaves any map empty >10m; save/load preserves timers", () => {
        for (let seed = 1; seed <= 5; seed++) {
            const map = makeTileMap(30, 30, TERRAIN.GROUND);
            for (let x = 2; x <= 4; x++) for (let y = 2; y <= 4; y++) map.setTerrain(x, y, TERRAIN.TREES);
            const sys = makeFakeHerdSystem(map);
            registerWildHerds(sys.match, [{ id: `h-${seed}`, x: 20, y: 20, width: 2, height: 2 }], "temperate", 48);

            let drySec = 0;
            let maxDrySec = 0;
            for (let t = 0; t < 3600; t += 30) {
                stepWildHerdRespawn(sys, 30);
                const live = sys.animalsOf(null).length;
                if (live === 0) {
                    drySec += 30;
                    maxDrySec = Math.max(maxDrySec, drySec);
                } else {
                    drySec = 0;
                    // Simulate hunting every spawned herd immediately
                    if (t % 60 === 0) sys.world.entities.forEach((e) => { e.active = false; });
                }
            }
            expect(maxDrySec).toBeLessThanOrEqual(600);
        }

        // Mid-wait save/load round-trip preserves pending timer identically
        const map = makeTileMap(24, 24, TERRAIN.GROUND);
        for (let x = 1; x <= 3; x++) for (let y = 1; y <= 3; y++) map.setTerrain(x, y, TERRAIN.TREES);
        const sys = makeFakeHerdSystem(map);
        registerWildHerds(sys.match, [{ id: "hs", x: 14, y: 14, width: 2, height: 2 }], "temperate", 48);
        stepWildHerdRespawn(sys, 50);
        const saved = JSON.parse(JSON.stringify(sys.match.wildHerds));
        expect(saved[0].pendingRespawn).toBe(true);
        expect(saved[0].waitRemainingSec).toBe(70);
        sys.match.wildHerds = saved;
        expect(stepWildHerdRespawn(sys, 70).length).toBe(1);
    });
});
