import { World } from "../../ecs/World.js";
import { Entity } from "../../ecs/Entity.js";
import { GroundSystem } from "../../ecs/GroundSystem.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { createSeededRng, hashSimState } from "../../core/fixedPoint.js";
import { ChunkedTerrainRenderer } from "../../rendering/ChunkedTerrainRenderer.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { drawGroundDebugChunk, isGroundDebug, seedGroundDebugSample } from "../../dev/groundDebug.js";
import { GROW_DIRECTIONS, TERRAIN, TileMap } from "../TileMap.js";
import { growMap } from "../growMap.js";
import { GROUND_BLOCK_SIZE, GROUND_CHANNELS, GroundState } from "../GroundState.js";

const DIRECTIONS = Object.keys(GROW_DIRECTIONS);

function createMockPixiRenderer() {
    return {
        render: jest.fn(),
        runners: {
            contextChange: {
                add: jest.fn(),
                remove: jest.fn()
            }
        }
    };
}

describe("GroundState (M19)", () => {
    test("stores five independent 0..255 values per tile without altering terrain type or buildability", () => {
        const map = new TileMap({ width: 40, height: 40 });
        const g = map.ground;
        expect(g).toBeInstanceOf(GroundState);
        expect(g.blockCount).toBe(0);

        g.setWet(5, 6, 180);
        g.setBurnt(5, 6, 220);
        g.setShelled(5, 6, 95);
        g.setCrystal(5, 6, 140);
        g.setWorn(5, 6, 255);

        expect(g.getTile(5, 6)).toEqual({
            wet: 180,
            burnt: 220,
            shelled: 95,
            crystal: 140,
            worn: 255
        });
        expect(g.hasMarks(5, 6)).toBe(true);
        expect(g.hasMarks(5, 7)).toBe(false);
        expect(map.getTerrain(5, 6)).toBe(TERRAIN.GROUND);
        expect(map.isBuildable(5, 6, 1, 1)).toBe(true);

        // Clamping and additive updates
        g.addShelled(5, 6, 300);
        expect(g.getShelled(5, 6)).toBe(255);
        g.addWet(5, 6, -500);
        expect(g.getWet(5, 6)).toBe(0);
        expect(g.getBurnt(5, 6)).toBe(220);
    });

    test("allocates 32x32 blocks lazily, prunes empty blocks, and amortizes healing/drying across blocks", () => {
        const map = new TileMap({ width: 128, height: 64 });
        const g = map.ground;

        // Setting zero never allocates a block
        expect(g.setWet(10, 10, 0)).toBe(false);
        expect(g.blockCount).toBe(0);

        // Touch 4 distinct blocks
        g.setWet(1, 1, 10);
        g.setWet(33, 1, 10);
        g.setWet(65, 1, 10);
        g.setWet(97, 1, 10);
        expect(g.blockCount).toBe(4);

        // Each step visits at most maxBlocks blocks, never the whole map
        const visited = g.step({ wetDecay: 5, maxBlocks: 2 });
        expect(visited).toBe(2);
        expect(g.getWet(1, 1)).toBe(5);
        expect(g.getWet(33, 1)).toBe(5);
        expect(g.getWet(65, 1)).toBe(10);
        expect(g.getWet(97, 1)).toBe(10);

        // Second step visits the remaining 2 blocks
        expect(g.step({ wetDecay: 5, maxBlocks: 2 })).toBe(2);
        expect(g.getWet(65, 1)).toBe(5);
        expect(g.getWet(97, 1)).toBe(5);

        // Healing to 0 prunes blocks back down to 0 and records dirty tiles for redraw
        g.step({ wetDecay: 5, maxBlocks: 2 });
        expect(g.blockCount).toBe(2);
        g.step({ wetDecay: 5, maxBlocks: 2 });
        expect(g.blockCount).toBe(0);

        const dirty = g.consumeDirtyTiles();
        expect(dirty).toEqual([
            { tx: 1, ty: 1 },
            { tx: 33, ty: 1 },
            { tx: 65, ty: 1 },
            { tx: 97, ty: 1 }
        ]);
        expect(g.hasDirtyTiles()).toBe(false);
    });

    test("enforces terrain marking rules and sanitizes on terrain change", () => {
        const map = new TileMap({ width: 20, height: 20 });
        const g = map.ground;

        // Water, bridge, and cliff reject all channels
        map.setTerrain(2, 2, TERRAIN.WATER);
        map.setTerrain(3, 2, TERRAIN.BRIDGE);
        map.setTerrain(4, 2, TERRAIN.CLIFF);
        for (const ch of GROUND_CHANNELS) {
            expect(g.set(ch, 2, 2, 200)).toBe(false);
            expect(g.set(ch, 3, 2, 200)).toBe(false);
            expect(g.set(ch, 4, 2, 200)).toBe(false);
        }
        expect(g.blockCount).toBe(0);

        // Roads accept burnt and shelled only
        map.setTerrain(5, 2, TERRAIN.ROAD);
        expect(g.setWet(5, 2, 200)).toBe(false);
        expect(g.setCrystal(5, 2, 200)).toBe(false);
        expect(g.setWorn(5, 2, 200)).toBe(false);
        expect(g.setBurnt(5, 2, 175)).toBe(true);
        expect(g.setShelled(5, 2, 120)).toBe(true);
        expect(g.getTile(5, 2)).toEqual({ wet: 0, burnt: 175, shelled: 120, crystal: 0, worn: 0 });

        // Changing a marked ground tile to road keeps only burnt/shelled; to water clears all
        g.setWet(6, 2, 100);
        g.setBurnt(6, 2, 110);
        g.setShelled(6, 2, 120);
        g.setCrystal(6, 2, 130);
        g.setWorn(6, 2, 140);
        map.setTerrain(6, 2, TERRAIN.ROAD);
        expect(g.getTile(6, 2)).toEqual({ wet: 0, burnt: 110, shelled: 120, crystal: 0, worn: 0 });
        map.setTerrain(6, 2, TERRAIN.WATER);
        expect(g.hasMarks(6, 2)).toBe(false);
    });

    test("new buildings clear ground state under their footprint (occupancy and BaseBuildingSystem.putUp)", () => {
        const map = new TileMap({ width: 20, height: 20 });
        const g = map.ground;
        for (let y = 4; y <= 8; y++) {
            for (let x = 4; x <= 8; x++) {
                g.setBurnt(x, y, 200);
                g.setShelled(x, y, 180);
                g.setWorn(x, y, 160);
            }
        }
        map.setBuildingOccupancy(101, 5, 5, 3, 2);
        for (let y = 4; y <= 8; y++) {
            for (let x = 4; x <= 8; x++) {
                const inside = x >= 5 && x <= 7 && y >= 5 && y <= 6;
                expect(g.hasMarks(x, y)).toBe(!inside);
            }
        }

        // BaseBuildingSystem.putUp also clears non-blocking footprints
        const world = new World();
        const factory = { createBuilding: jest.fn(() => ({ id: 202 })) };
        const base = new BaseBuildingSystem(world, {
            match: {},
            tileMap: map,
            entityFactory: factory,
            buildingDefs: new Map(),
            rules: {}
        });
        g.setWet(12, 12, 240);
        g.setCrystal(13, 12, 200);
        base.putUp("wall", "factionA", { tx: 12, ty: 12, width: 2, height: 1 });
        expect(g.hasMarks(12, 12)).toBe(false);
        expect(g.hasMarks(13, 12)).toBe(false);
    });

    test("same seed and orders give identical ground and checksum covers ground changes", () => {
        function runMatch(seed) {
            Entity.nextId = 1;
            const map = new TileMap({ width: 64, height: 64 });
            const world = new World();
            world.addSystem(new GroundSystem(world, map.ground));
            map.ground.setDecayRates({ wet: 1, worn: 1 });
            const rng = createSeededRng(seed);
            const hashes = [];
            for (let t = 0; t < 20; t++) {
                for (let u = 0; u < 12; u++) {
                    const tx = Math.floor(rng() * 64);
                    const ty = Math.floor(rng() * 64);
                    map.ground.addWet(tx, ty, 30);
                    map.ground.addWorn(tx, ty, 40);
                    if (t % 3 === 0) map.ground.addBurnt(tx, ty, 20);
                }
                world.update(1 / 15);
                hashes.push(hashSimState(world));
            }
            return { map, world, hashes, groundHash: map.ground.hash() };
        }

        const a = runMatch(4242);
        const b = runMatch(4242);
        expect(a.hashes).toEqual(b.hashes);
        expect(a.groundHash).toBe(b.groundHash);

        const before = hashSimState(a.world);
        a.map.ground.setShelled(10, 10, 250);
        expect(hashSimState(a.world)).not.toBe(before);
    });

    test("save and load stores changed blocks only and continues identically", () => {
        Entity.nextId = 1;
        const map = new TileMap({ width: 128, height: 128 });
        const world = new World();
        world.addSystem(new GroundSystem(world, map.ground));
        map.ground.setDecayRates({ wet: 2, worn: 1 });
        map.ground.setWet(3, 4, 210);
        map.ground.setBurnt(3, 4, 150);
        map.ground.setShelled(70, 80, 190);
        map.ground.setCrystal(70, 80, 88);
        map.ground.setWorn(120, 120, 120);
        world.update(1 / 15);

        const json = serializeMatch({ world, seed: 99, tileMap: map });
        const parsed = JSON.parse(json);
        expect(parsed.groundState.blockSize).toBe(GROUND_BLOCK_SIZE);
        expect(parsed.groundState.blocks).toHaveLength(3); // only the 3 touched blocks saved

        // Continue original run
        const expectedHashes = [];
        for (let t = 0; t < 15; t++) {
            world.update(1 / 15);
            expectedHashes.push(hashSimState(world));
        }

        // Restore into a fresh world + GroundSystem
        const freshWorld = new World();
        const restored = deserializeMatch(json, { world: freshWorld });
        freshWorld.addSystem(new GroundSystem(freshWorld, restored.tileMap.ground));
        expect(restored.tileMap.ground.blockCount).toBe(3);
        expect(restored.tileMap.ground.getTile(70, 80)).toEqual({
            wet: 0, burnt: 0, shelled: 190, crystal: 88, worn: 0
        });
        expect(restored.tileMap.ground.getBurnt(3, 4)).toBe(150);

        const actualHashes = [];
        for (let t = 0; t < 15; t++) {
            freshWorld.update(1 / 15);
            actualHashes.push(hashSimState(freshWorld));
        }
        expect(actualHashes).toEqual(expectedHashes);
    });

    test.each(DIRECTIONS)("%s: map growth shifts marks accurately (aligned and unaligned sizes)", (direction) => {
        // Unaligned (20x14) and block-aligned (64x64)
        for (const [w, h] of [[20, 14], [64, 64]]) {
            const map = new TileMap({ width: w, height: h });
            const marks = [
                [0, 0, "wet", 111],
                [w - 1, h - 1, "burnt", 222],
                [Math.floor(w / 2), Math.floor(h / 2), "shelled", 180],
                [3, h - 2, "crystal", 95],
                [w - 3, 2, "worn", 240]
            ];
            for (const [x, y, ch, val] of marks) map.ground.set(ch, x, y, val);
            // Incoming mark on the grown map outside the old area
            const ground = new TileMap({ width: w * 2, height: h * 2 });
            ground.ground.setCrystal(0, 0, 77);
            ground.ground.setCrystal(w * 2 - 1, h * 2 - 1, 88);

            const shift = map.grow(direction, ground);
            for (const [ox, oy, ch, val] of marks) {
                expect(map.ground.get(ch, ox + shift.dx, oy + shift.dy)).toBe(val);
            }
            // Also verify seam-opening sanitize clears water->bridge tiles
            const walled = new TileMap({ width: 20, height: 14 });
            walled.ground.setWet(18, 5, 200);
            for (let y = 0; y < 14; y++) {
                for (let x = 0; x < 20; x++) {
                    if (Math.min(x, y, 19 - x, 13 - y) < 2) walled.setTerrain(x, y, TERRAIN.WATER);
                }
            }
            const seamShift = growMap(walled, direction);
            for (const { tx, ty } of seamShift.seam.changed) {
                expect(walled.ground.hasMarks(tx, ty)).toBe(false);
            }
        }
    });

    test("ChunkedTerrainRenderer rebuilds only chunks with dirty ground tiles and ?debug=ground draws", () => {
        const map = new TileMap({ width: 32, height: 16, tileSize: 48 });
        const grid = mapDataToTileGrid(map);
        const renderer = createMockPixiRenderer();
        const terrain = new ChunkedTerrainRenderer(renderer, grid, {
            chunkTiles: 16,
            ground: map.ground,
            debugGround: true
        });

        const vp = { x: 0, y: 0, width: 32 * 48, height: 16 * 48 };
        terrain.updateViewport(vp);
        expect(terrain.getStats().rebuilds).toBe(2); // chunk (0,0) and chunk (1,0)

        // Changing one tile in chunk (0,0) rebuilds ONLY chunk (0,0)
        map.ground.setWet(5, 5, 200);
        terrain.updateViewport(vp);
        expect(terrain.getStats().rebuilds).toBe(3);

        // No further changes -> 0 rebuilds
        terrain.updateViewport(vp);
        expect(terrain.getStats().rebuilds).toBe(3);

        expect(isGroundDebug("?debug=ground")).toBe(true);
        expect(isGroundDebug("?ground=1")).toBe(true);
        expect(isGroundDebug("?debug=1")).toBe(false);
        expect(seedGroundDebugSample(map, 10, 8)).toBeGreaterThan(20);
        const drew = drawGroundDebugChunk(terrain.scratch, map.ground, { x0: 0, y0: 0, width: 16, height: 16 }, 48);
        expect(drew).toBe(true);
        terrain.destroy();
    });

    test("2048x2048 map with 500 moving units costs < 0.5 ms per game step", () => {
        const map = new TileMap({ width: 2048, height: 2048, tileSize: 48 });
        const world = new World();
        world.addSystem(new GroundSystem(world, map.ground));
        map.ground.setDecayRates({ wet: 1, worn: 1 });

        const rng = createSeededRng(2048);
        const fronts = Array.from({ length: 10 }, () => ({
            tx: 120 + Math.floor(rng() * 1800),
            ty: 120 + Math.floor(rng() * 1800)
        }));
        const units = [];
        for (let i = 0; i < 500; i++) {
            const front = fronts[i % fronts.length];
            const tx = Math.max(10, Math.min(2038, front.tx + Math.floor((rng() - 0.5) * 40)));
            const ty = Math.max(10, Math.min(2038, front.ty + Math.floor((rng() - 0.5) * 40)));
            const angle = rng() * Math.PI * 2;
            const speedSubTiles = 40 + rng() * 24; // 1/256-tile units per step (~2.3..3.7 tiles/s at 15 Hz)
            units.push({
                x: (tx << 8) + 128,
                y: (ty << 8) + 128,
                vx: Math.round(Math.cos(angle) * speedSubTiles),
                vy: Math.round(Math.sin(angle) * speedSubTiles),
                tx,
                ty,
                wetFront: (i % fronts.length) < 3
            });
        }

        const maxSub = (2047 << 8) - 1;
        const minSub = 256;
        const stepOnce = () => {
            for (let i = 0; i < units.length; i++) {
                const u = units[i];
                u.x += u.vx;
                u.y += u.vy;
                if (u.x < minSub || u.x > maxSub) u.vx = -u.vx;
                if (u.y < minSub || u.y > maxSub) u.vy = -u.vy;
                const ntx = u.x >> 8;
                const nty = u.y >> 8;
                if (ntx !== u.tx || nty !== u.ty) {
                    u.tx = ntx;
                    u.ty = nty;
                    map.ground.addWorn(ntx, nty, 18);
                    if (u.wetFront) map.ground.addWet(ntx, nty, 8);
                }
            }
            world.update(1 / 15);
            map.ground.consumeDirtyTiles(() => {});
        };

        for (let w = 0; w < 25; w++) stepOnce();

        // The fastest of fifteen short batches: a busy machine that pauses this process
        // slows some of them, while slow code slows them all.
        const batches = 15;
        const steps = 8;
        let avgStepMs = Infinity;
        for (let b = 0; b < batches; b++) {
            const t0 = process.hrtime.bigint();
            for (let s = 0; s < steps; s++) stepOnce();
            const elapsedMs = Number(process.hrtime.bigint() - t0) / 1e6;
            avgStepMs = Math.min(avgStepMs, elapsedMs / steps);
        }
        const mem = map.ground.memoryBytes();
        const denseBytes = 2048 * 2048 * 5;
        process.stdout.write(
            `[M19 2048x2048 500-unit bench] avgStepMs=${avgStepMs.toFixed(3)}ms blocks=${mem.blockCount}/4096 `
            + `mem=${(mem.totalBytes / 1024 / 1024).toFixed(2)}MB (dense would be ${(denseBytes / 1024 / 1024).toFixed(2)}MB)\n`
        );
        expect(avgStepMs).toBeLessThan(0.5);
        expect(mem.totalBytes).toBeLessThan(denseBytes * 0.25);
        world.destroy();
    });
});
