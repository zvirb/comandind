/**
 * @jest-environment node
 *
 * Tests for the interlocking Catan hex-board resource layout on all
 * pre-generated skirmish pool maps.
 */

import {
    CATAN_EXPANSION_MIN_START_DIST,
    CATAN_HEX_SPACING_LARGE,
    CATAN_HEX_SPACING_SMALL,
    CATAN_STARTER_MIN_DIST
} from "../catanResourceLayout.js";
import { MAP_POOL, getHandmadePreviewDeposits, loadHandmadeMapData } from "../mapPool.js";
import { checkFeatureOverlaps, computeMapFeatureFairness } from "../mapFeatures.js";
import { computeStripMineFairness } from "../stripMines.js";
import { TileMap } from "../TileMap.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import {
    DEFAULT_FAIRNESS_RADIUS,
    START_CRYSTAL_CLEAR_RADIUS,
    computePlayerResourceFairness
} from "../../mapgen/ResourcePlacer.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";

describe("Catan hex-board resource layout on pre-generated maps", () => {
    const handmade = MAP_POOL.filter((entry) => entry.kind === "handmade");

    test.each(handmade.map((e) => [e.id, e]))(
        "%s has cleared starter ring, balanced expansion hexes, zero overlaps, and width-2 reachability",
        (mapId, entry) => {
            const mapData = loadHandmadeMapData(mapId);
            const grid = mapDataToTileGrid(mapData);
            const tileMap = TileMap.fromTileGrid(grid);
            const navLayer = new NavMap(tileMap).layer("tracked", 2);
            const playerCount = entry.maxPlayers;
            const starts = mapData.startingPositions;

            // 1. Starter deposits are never too close to any player HQ
            for (const sp of starts) {
                const pid = sp.playerId;
                const steel = mapData.stripMines.find((s) => s.ownerPlayerId === pid && s.resourceType === "steel");
                const concrete = mapData.stripMines.find((s) => s.ownerPlayerId === pid && s.resourceType === "concrete");
                const diesel = mapData.dieselSeeps.find((s) => s.ownerPlayerId === pid);
                const herd = mapData.wildHerds.find((h) => h.ownerPlayerId === pid);
                const marine = mapData.marineOilSeeps.find((m) => m.ownerPlayerId === pid);
                const nearCopper = mapData.stripMines
                    .filter((s) => s.resourceType === "copper")
                    .sort((a, b) => Math.hypot(a.centerX - sp.x, a.centerY - sp.y) - Math.hypot(b.centerX - sp.x, b.centerY - sp.y))[0];

                expect(steel).toBeDefined();
                expect(concrete).toBeDefined();
                expect(diesel).toBeDefined();
                expect(herd).toBeDefined();
                expect(marine).toBeDefined();
                expect(nearCopper).toBeDefined();

                expect(Math.hypot(steel.centerX - sp.x, steel.centerY - sp.y)).toBeGreaterThanOrEqual(CATAN_STARTER_MIN_DIST.steel);
                expect(Math.hypot(concrete.centerX - sp.x, concrete.centerY - sp.y)).toBeGreaterThanOrEqual(CATAN_STARTER_MIN_DIST.concrete);
                expect(Math.hypot(diesel.centerX - sp.x, diesel.centerY - sp.y)).toBeGreaterThanOrEqual(CATAN_STARTER_MIN_DIST.diesel);
                expect(Math.hypot(herd.x + 0.5 - sp.x, herd.y + 0.5 - sp.y)).toBeGreaterThanOrEqual(CATAN_STARTER_MIN_DIST.food);
                expect(Math.hypot(nearCopper.centerX - sp.x, nearCopper.centerY - sp.y)).toBeGreaterThanOrEqual(CATAN_STARTER_MIN_DIST.copper);
                expect(Math.hypot(marine.centerX - sp.x, marine.centerY - sp.y)).toBeGreaterThanOrEqual(CATAN_STARTER_MIN_DIST.marine);
            }

            // Every crystal tile stays outside START_CRYSTAL_CLEAR_RADIUS from every HQ
            for (const field of mapData.resources) {
                for (const node of field) {
                    for (const sp of starts) {
                        expect(Math.hypot(node.x - sp.x, node.y - sp.y)).toBeGreaterThanOrEqual(START_CRYSTAL_CLEAR_RADIUS);
                    }
                }
            }

            // 2. Starter fairness across all players (<= 5% diff)
            expect(computePlayerResourceFairness(mapData.resources, starts, DEFAULT_FAIRNESS_RADIUS, 5).fair).toBe(true);
            expect(computeStripMineFairness(mapData.stripMines, starts, 5).fair).toBe(true);
            expect(computeMapFeatureFairness({
                dieselSeeps: mapData.dieselSeeps,
                wildHerds: mapData.wildHerds,
                marineOilSeeps: mapData.marineOilSeeps,
                bolideCraters: mapData.bolideCraters
            }, starts, 5).fair).toBe(true);

            // 3. Balanced extra expansion deposits elsewhere (ownerPlayerId === null)
            const expMines = mapData.stripMines.filter((s) => s.ownerPlayerId === null && s.expansion);
            const expSteel = expMines.filter((s) => s.resourceType === "steel");
            const expConcrete = expMines.filter((s) => s.resourceType === "concrete");
            const expCopper = expMines.filter((s) => s.resourceType === "copper");
            const expDiesel = mapData.dieselSeeps.filter((s) => s.ownerPlayerId === null);
            const expHerds = mapData.wildHerds.filter((h) => h.ownerPlayerId === null);

            expect(expSteel.length).toBeGreaterThanOrEqual(4);
            expect(expConcrete.length).toBeGreaterThanOrEqual(4);
            expect(expCopper.length).toBeGreaterThanOrEqual(playerCount + 4);
            expect(expDiesel.length).toBeGreaterThanOrEqual(4);
            expect(expHerds.length).toBeGreaterThanOrEqual(4);

            // Mid-map expansion orbits (excluding per-player copper-near-*) stay >= CATAN_EXPANSION_MIN_START_DIST from every start
            const midMapDeposits = [
                ...expMines.filter((s) => !String(s.id).startsWith("copper-near-")).map((s) => ({ x: s.centerX, y: s.centerY })),
                ...expDiesel.map((s) => ({ x: s.centerX, y: s.centerY })),
                ...expHerds.map((h) => ({ x: h.x + 0.5, y: h.y + 0.5 }))
            ];
            for (const dep of midMapDeposits) {
                for (const sp of starts) {
                    expect(Math.hypot(dep.x - sp.x, dep.y - sp.y)).toBeGreaterThanOrEqual(CATAN_EXPANSION_MIN_START_DIST - 1);
                }
            }

            // 4. Non-adjacent Catan hex coloring among mid-map expansion orbits
            const hexCells = (mapData.metadata?.catanHexCells || []).filter((c) => c.ring >= 1);
            const hexSpacing = Math.min(entry.width, entry.height) > 256 ? CATAN_HEX_SPACING_LARGE : CATAN_HEX_SPACING_SMALL;
            expect(hexCells.length).toBeGreaterThanOrEqual(20);
            for (let i = 0; i < hexCells.length; i++) {
                for (let j = i + 1; j < hexCells.length; j++) {
                    if (hexCells[i].resourceType !== hexCells[j].resourceType) continue;
                    const dist = Math.hypot(hexCells[i].x - hexCells[j].x, hexCells[i].y - hexCells[j].y);
                    expect(dist).toBeGreaterThanOrEqual(hexSpacing * 1.45 - 1);
                }
            }

            // 5. Zero overlaps
            expect(checkFeatureOverlaps({
                dieselSeeps: mapData.dieselSeeps,
                wildHerds: mapData.wildHerds,
                marineOilSeeps: mapData.marineOilSeeps,
                bolideCraters: mapData.bolideCraters,
                stripMines: mapData.stripMines,
                resources: mapData.resources,
                startingPositions: starts
            })).toEqual([]);

            // 6. Width-2 ground vehicle reachability from every start to EVERY strip mine seam, diesel seep, and wild herd
            for (const sp of starts) {
                const startComp = navLayer.componentOf(tileMap.index(sp.x, sp.y));
                expect(startComp).toBeGreaterThanOrEqual(0);
                for (const site of mapData.stripMines) {
                    const anyReachable = site.seamTiles.some((seam) => {
                        for (let dy = -1; dy <= 1; dy++) {
                            for (let dx = -1; dx <= 1; dx++) {
                                const tx = seam.x + dx;
                                const ty = seam.y + dy;
                                if (tileMap.inBounds(tx, ty) && navLayer.componentOf(tileMap.index(tx, ty)) === startComp) {
                                    return true;
                                }
                            }
                        }
                        return false;
                    });
                    expect(anyReachable).toBe(true);
                }
                for (const seep of mapData.dieselSeeps) {
                    const sx = seep.seepTile?.x ?? seep.x;
                    const sy = seep.seepTile?.y ?? seep.y;
                    expect(navLayer.componentOf(tileMap.index(sx, sy))).toBe(startComp);
                }
                for (const herd of mapData.wildHerds) {
                    expect(navLayer.componentOf(tileMap.index(herd.x, herd.y))).toBe(startComp);
                }
            }

            // 7. Preview deposit helper matches actual built mines, seeps, and herds
            const previewDeps = getHandmadePreviewDeposits(mapId);
            expect(previewDeps.length).toBe(
                mapData.stripMines.length + mapData.dieselSeeps.length + mapData.wildHerds.length
            );
        }
    );
});
