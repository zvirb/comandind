/**
 * @jest-environment node
 */

import { World } from "../../ecs/World.js";
import { TransformComponent } from "../../ecs/Component.js";
import { ResourceNodeComponent } from "../../ecs/ResourceComponents.js";
import { GroundSystem } from "../../ecs/GroundSystem.js";
import { BlossomTreeComponent, ResourceFieldSystem } from "../../ecs/economy/ResourceFieldSystem.js";
import { CrystalHazardSystem } from "../../ecs/economy/CrystalHazardSystem.js";
import { serializeMatch, deserializeMatch } from "../../core/SaveLoad.js";
import { TileMap, TERRAIN } from "../TileMap.js";
import { getSoftGroundSpeedMultiplier } from "../wetGround.js";
import {
    CRYSTAL_GROUND_STAGES,
    applyCrystalGasGroundMark,
    applyCrystalResidueGroundMark,
    applyCrystalSpreadWarning,
    applySplinterPatchGroundMark,
    buildCrystalEquilibriumTargets,
    computeCrystalNodeHalo,
    getCrystalGroundStage,
    seedInitialCrystalGround,
    stepCrystalGround
} from "../crystalGround.js";

function makeMap(size = 32, biome = "temperate", baseTerrain = TERRAIN.GROUND) {
    return new TileMap({ width: size, height: size, tileSize: 48, biome, baseTerrain });
}

describe("M22: Ground touched by crystal", () => {
    test("mining one node gives the same ground as working out every halo again", () => {
        const kept = makeMap(32);
        const sources = [
            { tx: 8, ty: 8, density: 1, rich: false },
            { tx: 10, ty: 9, density: 0.6, rich: true },
            { tx: 0, ty: 31, density: 0.8, rich: false }
        ];
        for (let step = 1; step <= 60; step++) {
            const now = sources.map((src, i) => ({ ...src, density: i === 1 ? Math.max(0, src.density - step * 0.015) : src.density }))
                .slice(0, step > 50 ? 2 : 3);
            stepCrystalGround(kept, 20, { sources: now, stepSeq: step });
            // A new map has nothing kept from the step before
            const targets = buildCrystalEquilibriumTargets(kept, now);
            const fresh = makeMap(32);
            stepCrystalGround(fresh, 100000, { sources: now, stepSeq: 1 });
            const again = makeMap(32);
            stepCrystalGround(again, 20, { sources, stepSeq: 0 });
            again.ground.step({ maxBlocks: 99, crystalDecay: 255 });
            stepCrystalGround(again, 100000, { sources: now, stepSeq: 1 });
            for (const [i, target] of targets) {
                expect(fresh.ground.getCrystal(i % 32, Math.floor(i / 32))).toBe(target);
                expect(again.ground.getCrystal(i % 32, Math.floor(i / 32))).toBe(target);
            }
        }
    });

    test("reach and strength scale with crystal density and duration up to 3 tiles", () => {
        const sparseHalo = computeCrystalNodeHalo(0.125, { rich: false });
        const midHalo = computeCrystalNodeHalo(0.5, { rich: false });
        const fullHalo = computeCrystalNodeHalo(1.0, { rich: false });
        const richHalo = computeCrystalNodeHalo(1.0, { rich: true });

        expect(sparseHalo.reachTiles).toBeGreaterThan(0.9);
        expect(sparseHalo.reachTiles).toBeLessThan(midHalo.reachTiles);
        expect(midHalo.reachTiles).toBeLessThan(fullHalo.reachTiles);
        expect(fullHalo.reachTiles).toBeCloseTo(3.0, 2);
        expect(richHalo.reachTiles).toBe(3);
        expect(richHalo.centerTarget).toBeGreaterThanOrEqual(fullHalo.centerTarget);

        const map = makeMap(24);
        const sources = [{ tx: 12, ty: 12, density: 1.0, rich: true }];
        // After 20s growth is partial; after 120s it reaches full equilibrium up to 3 tiles away
        for (let t = 0; t < 20; t++) stepCrystalGround(map, 1, { sources, stepSeq: t });
        const earlyCenter = map.ground.getCrystal(12, 12);
        expect(earlyCenter).toBeGreaterThan(0);

        for (let t = 20; t < 120; t++) stepCrystalGround(map, 1, { sources, stepSeq: t });
        expect(map.ground.getCrystal(12, 12)).toBeGreaterThan(earlyCenter);
        expect(map.getCrystalGroundStage(12, 12)).toBe(CRYSTAL_GROUND_STAGES.DEEP_BLUEGLASS);
        expect(map.ground.getCrystal(15, 12)).toBeGreaterThan(0); // dist 3
        expect(map.ground.getCrystal(16, 12)).toBe(0); // dist 4 beyond max reach
    });

    test("pre-spread warning marks target tile grey-brittle before Blossom Tree sprouts crystal", () => {
        const map = makeMap(24);
        const world = new World();
        world.tileMap = map;
        let seeded = 0;
        const sys = new ResourceFieldSystem(world, {
            tileMap: map,
            tileSize: 48,
            startClearRadiusTiles: 0,
            onSeedCrystal: () => { seeded++; }
        });
        world.addSystem(sys);

        const tree = world.createEntity();
        tree.addComponent(new TransformComponent(10.5 * 48, 10.5 * 48));
        tree.addComponent(new BlossomTreeComponent({ seedIntervalMs: 5000, radiusTiles: 2, tileSize: 48 }));
        world.refreshEntity(tree);

        // Step 3.5s (before 5s seed pulse!)
        sys.update(3.5);
        expect(seeded).toBe(0);
        const candidate = sys.findNextSpreadCandidate(tree.getComponent(BlossomTreeComponent), tree.getComponent(TransformComponent), 48);
        expect(candidate).not.toBeNull();
        expect(getCrystalGroundStage(map.ground.getCrystal(candidate.tx, candidate.ty))).toBe(CRYSTAL_GROUND_STAGES.GREY_BRITTLE);
        expect(sys.warnedSpreadTiles.size).toBeGreaterThan(0);
    });

    test("superweapon/weapon hooks (splinter patch, crystal gas, residue, spread warning) respect terrain exclusions", () => {
        const map = makeMap(24);
        map.setTerrain(10, 10, TERRAIN.WATER);
        map.setTerrain(11, 10, TERRAIN.ROAD);
        map.setTerrain(12, 10, TERRAIN.CLIFF);
        map.setTerrain(13, 10, TERRAIN.BRIDGE);

        applySplinterPatchGroundMark(map, 10.5 * 48, 10.5 * 48);
        expect(map.ground.getCrystal(10, 10)).toBe(0);
        expect(map.ground.getCrystal(11, 10)).toBe(0);
        expect(map.ground.getCrystal(12, 10)).toBe(0);
        expect(map.ground.getCrystal(13, 10)).toBe(0);
        expect(map.ground.getCrystal(10, 11)).toBeGreaterThan(0);

        applyCrystalGasGroundMark(map, 18.5 * 48, 18.5 * 48);
        expect(map.ground.getCrystal(18, 18)).toBeGreaterThan(0);
        expect(map.ground.getCrystal(20, 18)).toBeGreaterThan(0);

        applyCrystalResidueGroundMark(map, 5.5 * 48, 5.5 * 48);
        expect(map.ground.getCrystal(5, 5)).toBeGreaterThan(0);

        applyCrystalSpreadWarning(map, 4, 18, { progress: 0.8 });
        expect(map.getCrystalGroundStage(4, 18)).toBe(CRYSTAL_GROUND_STAGES.GREY_BRITTLE);
    });

    test("harvested crystal recovers from the outer edge inwards over ~10 minutes and prunes empty blocks", () => {
        const map = makeMap(24);
        for (let y = 10; y <= 14; y++) {
            for (let x = 10; x <= 14; x++) {
                map.ground.setCrystal(x, y, 200);
            }
        }

        // Advance 240s with zero active crystal sources -> outer corners/edges decay far faster than center
        for (let t = 0; t < 240; t++) {
            stepCrystalGround(map, 1, { sources: [], stepSeq: t });
        }
        const cornerVal = map.ground.getCrystal(10, 10);
        const edgeVal = map.ground.getCrystal(12, 10);
        const centerVal = map.ground.getCrystal(12, 12);
        expect(cornerVal).toBeLessThan(edgeVal);
        expect(edgeVal).toBeLessThan(centerVal);

        // By ~660s (just past 10 minutes), the entire 5x5 patch has healed cleanly back to 0
        for (let t = 240; t < 720; t++) {
            stepCrystalGround(map, 1, { sources: [], stepSeq: t });
        }
        expect(map.ground.getCrystal(12, 12)).toBe(0);
        expect(map.ground.blockCount).toBe(0);
    });

    test("initial seeding, cosmetic-only behavior, and SaveLoad round-trip stay bit-identical", () => {
        const map = makeMap(24);
        const world = new World();
        world.tileMap = map;
        const gs = new GroundSystem(world, map.ground, { tileMap: map });
        world.addSystem(gs);
        const fs = new ResourceFieldSystem(world, { tileMap: map, tileSize: 48 });
        world.addSystem(fs);

        const crystal = world.createEntity();
        crystal.addComponent(new TransformComponent(12.5 * 48, 12.5 * 48));
        crystal.addComponent(new ResourceNodeComponent("crystal", 200, 25, { variant: "green" }));
        world.refreshEntity(crystal);

        seedInitialCrystalGround(map, world);
        expect(map.ground.getCrystal(12, 12)).toBeGreaterThan(150);

        // Cosmetic only: never blocks movement or slows vehicles
        expect(map.isPassable(12, 12, "wheeled")).toBe(true);
        expect(map.isPassable(12, 12, "infantry")).toBe(true);
        expect(getSoftGroundSpeedMultiplier(map, 12, 12, "wheeled")).toBe(1);

        // Hazard system ignores GroundState.crystal when no live crystal entity sits on the tile
        const haz = new CrystalHazardSystem(world, { tileSize: 48 });
        map.ground.setCrystal(4, 4, 255);
        expect(haz.isNearLiveCrystal ? haz.isNearLiveCrystal(4.5 * 48, 4.5 * 48) : false).toBe(false);

        const hashBefore = map.ground.hash();
        const raw = serializeMatch({ world, tileMap: map, groundState: map.ground });
        const restoredWorld = new World();
        const restored = deserializeMatch(raw, { world: restoredWorld });
        expect(restored.tileMap.ground.hash()).toBe(hashBefore);
        expect(restored.tileMap.ground.getCrystal(12, 12)).toBe(map.ground.getCrystal(12, 12));
    });

    test("multi-block recovery does not phase-lock with GroundSystem step callers across y=32 block boundary", () => {
        const map = makeMap(256);
        const world = new World();
        world.tileMap = map;
        const gs = new GroundSystem(world, map.ground, { tileMap: map });
        world.addSystem(gs);
        const fs = new ResourceFieldSystem(world, { tileMap: map, tileSize: 48 });
        world.addSystem(fs);

        // Seed field centered at (45, 30) straddling block (1,0) and block (1,1) plus 20+ fields across other blocks
        const seedDiamond = (cx, cy) => {
            const srcs = [];
            for (let dy = -2; dy <= 2; dy++) {
                for (let dx = -2; dx <= 2; dx++) {
                    if (Math.abs(dx) + Math.abs(dy) <= 2) {
                        srcs.push({ tx: cx + dx, ty: cy + dy, density: 1, rich: false });
                    }
                }
            }
            seedInitialCrystalGround(map, srcs, { share: 1.0 });
        };
        seedDiamond(45, 30);
        for (let bx = 0; bx < 5; bx++) {
            for (let by = 0; by < 4; by++) {
                seedDiamond(bx * 48 + 16, by * 48 + 16);
            }
        }
        expect(map.ground.getCrystal(45, 27)).toBeGreaterThan(0);
        expect(map.ground.getCrystal(45, 33)).toBeGreaterThan(0);

        // Harvested clean (zero live crystal nodes) and stepped at 15 Hz for 330s
        const steps = 330 * 15;
        for (let i = 0; i < steps; i++) {
            gs.update(1 / 15);
        }
        expect(map.ground.getCrystal(45, 27)).toBe(0);
        expect(map.ground.getCrystal(45, 33)).toBe(0);
        const core = map.ground.getCrystal(45, 30);
        expect(core).toBeGreaterThan(0);
        expect(core).toBeLessThan(240);
    });
});
