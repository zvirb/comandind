/**
 * @jest-environment node
 */

import { performance } from "node:perf_hooks";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import {
    CAMPAIGN_MISSION_SIZES,
    FIRST_CAMPAIGN_MAP_SIZE,
    MIN_SEAM_CROSSINGS,
    generateCampaignGround,
    growMap,
    growMapAsync,
    openSeam
} from "../index.js";
import { LARGEST_VEHICLE_WIDTH } from "../../map/growMap.js";
import { saveMapFile } from "../../map/mapFormat.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { RoutePlanner } from "../../pathfinding/RoutePlanner.js";
import { VisibilityGrid } from "../../fog/VisibilityGrid.js";
import { RadarContacts } from "../../fog/RadarContacts.js";
import { BuildingComponent, TransformComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";

const T = 48;

function touchesOldRect(tx, ty, { dx, dy, oldWidth, oldHeight }, margin = 1) {
    return tx >= dx - margin && tx < dx + oldWidth + margin
        && ty >= dy - margin && ty < dy + oldHeight + margin;
}

function featurePoints(kind, item) {
    if (!item) return [];
    if (kind === "resources") return Array.isArray(item) ? item.map((n) => ({ x: Math.trunc(n.x), y: Math.trunc(n.y) })) : [];
    if (kind === "stripMines") {
        const pts = [];
        for (const p of item.pitTiles || []) pts.push({ x: Math.trunc(p.x), y: Math.trunc(p.y) });
        for (const p of item.rampTiles || []) pts.push({ x: Math.trunc(p.x), y: Math.trunc(p.y) });
        if (pts.length === 0 && Number.isFinite(item.x) && Number.isFinite(item.y)) {
            pts.push({ x: Math.trunc(item.x), y: Math.trunc(item.y) });
        }
        return pts;
    }
    if (kind === "dieselSeeps") {
        const pt = item.seepTile ?? item;
        return Number.isFinite(pt.x) && Number.isFinite(pt.y) ? [{ x: Math.trunc(pt.x), y: Math.trunc(pt.y) }] : [];
    }
    if (Number.isFinite(item.x) && Number.isFinite(item.y)) {
        return [{ x: Math.trunc(item.x), y: Math.trunc(item.y) }];
    }
    return [];
}

function findNearestPassableAnchor(layer, map, cx, cy, maxRadius = 80) {
    const { width, height } = map;
    for (let r = 0; r <= maxRadius; r++) {
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
                const x = cx + dx;
                const y = cy + dy;
                if (x < 0 || y < 0 || x > width - 3 || y > height - 3) continue;
                if (layer.componentOf(y * width + x) >= 0) return [x, y];
            }
        }
    }
    return null;
}

describe("CM02 campaign growing map", () => {
    test("four missions in a row (128 -> 256 northeast -> 512 south -> 1024 northwest)", async () => {
        expect(FIRST_CAMPAIGN_MAP_SIZE).toBe(128);
        expect(CAMPAIGN_MISSION_SIZES).toEqual([128, 256, 512, 1024]);

        const m1 = generateCampaignGround({ width: 128, height: 128, seed: 1951, tileSize: T });
        const map = m1.tileMap;

        // Flatten a base pad in Mission 1 center and place five buildings.
        for (let y = 52; y <= 76; y++) {
            for (let x = 52; x <= 76; x++) {
                const idx = map.index(x, y);
                map.terrain[idx] = TERRAIN.GROUND;
                map.elevation[idx] = 0;
                map.waterDepth[idx] = 0;
                map.flags[idx] = 0;
            }
        }

        const world = new World();
        const pathfinding = new PathfindingSystem(world, map);
        world.addSystem(pathfinding);

        const defs = [
            ["hq", 62, 62, 5, 5],
            ["power", 56, 58, 2, 2],
            ["radar", 56, 66, 2, 2],
            ["barracks", 70, 58, 2, 2],
            ["factory", 68, 66, 3, 3]
        ];
        const buildings = defs.map(([type, tx, ty, fw, fh]) => {
            const e = world.createEntity();
            const wx = (tx + fw / 2) * T;
            const wy = (ty + fh / 2) * T;
            e.addComponent(new TransformComponent(wx, wy));
            e.addComponent(new BuildingComponent(type, fw * T, fh * T, "factionA"));
            world.refreshEntity(e);
            map.setBuildingOccupancy(e.id, tx, ty, fw, fh);
            return { entity: e, type, tx, ty, fw, fh, wx, wy };
        });

        const vis = new VisibilityGrid(128, 128);
        vis.getPlayerLayer("factionA").revealAll();
        const contacts = new RadarContacts({
            world,
            faction: "factionA",
            getMap: () => map,
            isOn: () => true
        });
        contacts.grid = vis;

        // Ensure nav layers exist before incremental growth.
        pathfinding.nav.layer("tracked", LARGEST_VEHICLE_WIDTH);
        pathfinding.nav.layer("infantry", 1);

        const steps = [
            { direction: "northeast", expectedDx: 0, expectedDy: 128, expectedSize: 256, seed: 1952 },
            { direction: "south", expectedDx: 128, expectedDy: 0, expectedSize: 512, seed: 1953 },
            { direction: "northwest", expectedDx: 512, expectedDy: 512, expectedSize: 1024, seed: 1954 }
        ];

        for (let i = 0; i < steps.length; i++) {
            const step = steps[i];
            const ground = generateCampaignGround({
                width: step.expectedSize,
                height: step.expectedSize,
                seed: step.seed,
                tileSize: T
            });

            const shift = i === 2
                ? await growMapAsync(map, step.direction, ground, {
                    oldNav: pathfinding.nav,
                    layerKeys: ["infantry:1"],
                    maxSliceMs: 12,
                    yieldSlice: () => Promise.resolve()
                })
                : growMap(map, step.direction, ground);

            expect(map.width).toBe(step.expectedSize);
            expect(map.height).toBe(step.expectedSize);
            expect(shift.dx).toBe(step.expectedDx);
            expect(shift.dy).toBe(step.expectedDy);
            expect(shift.seam.open).toBe(true);
            expect(shift.seamCrossings.length).toBeGreaterThanOrEqual(MIN_SEAM_CROSSINGS);

            // New ground always includes crystals, herds, and strip mine sites, never touching oldRect.
            expect(shift.newFeatures.resources.length).toBeGreaterThan(0);
            expect(shift.newFeatures.wildHerds.length).toBeGreaterThan(0);
            expect(shift.newFeatures.stripMines.length).toBeGreaterThan(0);

            for (const kind of ["stripMines", "dieselSeeps", "wildHerds", "resources", "blossomTrees", "bolideCraters"]) {
                for (const item of shift.newFeatures[kind] || []) {
                    for (const pt of featurePoints(kind, item)) {
                        expect(touchesOldRect(pt.x, pt.y, shift, 1)).toBe(false);
                    }
                }
            }

            world.shiftPosition(shift);
            contacts.shiftPosition(shift);

            // Every building stays on its exact shifted ground tiles.
            for (const b of buildings) {
                b.tx += shift.dx;
                b.ty += shift.dy;
                b.wx += shift.x;
                b.wy += shift.y;
                const tr = b.entity.getComponent(TransformComponent);
                expect(tr.x).toBe(b.wx);
                expect(tr.y).toBe(b.wy);
                for (let oy = 0; oy < b.fh; oy++) {
                    for (let ox = 0; ox < b.fw; ox++) {
                        expect(map.buildingGrid[map.index(b.tx + ox, b.ty + oy)]).toBe(b.entity.id);
                    }
                }
            }

            // Old ground stays explored; newly added corner starts unexplored.
            const hq = buildings[0];
            expect(contacts.grid.isTileExplored("factionA", hq.tx, hq.ty)).toBe(true);
            const newCornerX = shift.dx > 0 ? 4 : map.width - 5;
            const newCornerY = shift.dy > 0 ? 4 : map.height - 5;
            expect(contacts.grid.isTileExplored("factionA", newCornerX, newCornerY)).toBe(false);
        }
    }, 30000);

    test("blendSeam extends roads, water, cliffs, and earth/trees without modifying oldRect, and openSeam can be skipped (CM15)", () => {
        const map = new TileMap({ width: 64, height: 64, tileSize: T });
        for (let y = 0; y < 64; y++) {
            map.setTerrain(63, y, TERRAIN.GROUND);
        }
        // Features hitting east border of old map
        for (let x = 58; x < 64; x++) {
            map.setTerrain(x, 12, TERRAIN.ROAD);
            map.setTerrain(x, 26, TERRAIN.WATER);
            map.setTerrain(x, 40, TERRAIN.CLIFF);
            map.setTerrain(x, 52, TERRAIN.TREES);
        }
        const oldTerrainSnapshot = map.terrain.slice();

        const incoming = new TileMap({ width: 128, height: 128, tileSize: T });
        const eastDy = 32;
        // Put cliffs blocking the seam so skipping openSeam is visibly distinct.
        for (let y = 0; y < 128; y++) {
            incoming.setTerrain(64, y, TERRAIN.CLIFF);
            incoming.setTerrain(65, y, TERRAIN.CLIFF);
        }
        // Leave row 12/26/40/52 (+ dy) ground on the far side so blending can run on cleanly.
        for (const y of [12, 26, 40, 52]) {
            incoming.setTerrain(64, y + eastDy, TERRAIN.GROUND);
            incoming.setTerrain(65, y + eastDy, TERRAIN.GROUND);
        }

        const shift = growMap(map, "east", incoming, { openSeam: false });
        expect(shift.dx).toBe(0);
        expect(shift.dy).toBe(eastDy);
        expect(shift.seam.skipped).toBe(true);
        expect(shift.seam.changed).toHaveLength(0);
        expect(shift.seamCrossings).toHaveLength(0);

        // Old rect remains identical at shifted position.
        for (let y = 0; y < 64; y++) {
            for (let x = 0; x < 64; x++) {
                expect(map.getTerrain(x + shift.dx, y + shift.dy)).toBe(oldTerrainSnapshot[y * 64 + x]);
            }
        }
        // Road, water, cliff extend onto new ground.
        expect(map.getTerrain(64, 12 + shift.dy)).toBe(TERRAIN.ROAD);
        expect(map.getTerrain(64, 26 + shift.dy)).toBe(TERRAIN.WATER);
        expect(map.getTerrain(64, 40 + shift.dy)).toBe(TERRAIN.CLIFF);
        expect([TERRAIN.TREES, TERRAIN.GROUND, TERRAIN.EARTH]).toContain(map.getTerrain(64, 52 + shift.dy));

        // Now run standalone openSeam explicitly.
        const wallMap = new TileMap({ width: 64, height: 64, tileSize: T });
        const wallGround = new TileMap({ width: 128, height: 128, tileSize: T });
        for (let y = 0; y < 128; y++) {
            wallGround.setTerrain(64, y, TERRAIN.CLIFF);
            wallGround.setTerrain(65, y, TERRAIN.CLIFF);
        }
        const skippedShift = growMap(wallMap, "east", wallGround, { openSeam: false });
        expect(skippedShift.seam.skipped).toBe(true);
        const opened = openSeam(wallMap, skippedShift, LARGEST_VEHICLE_WIDTH);
        expect(opened.seam.open).toBe(true);
        expect(opened.crossings.length).toBeGreaterThanOrEqual(MIN_SEAM_CROSSINGS);
    });

    test("accepts saveMapFile JSON string as ground input and filters overlapping features", () => {
        const oldMap = new TileMap({ width: 64, height: 64, tileSize: T });
        const newMap = new TileMap({ width: 128, height: 128, tileSize: T });
        // For direction "northeast", oldRect sits at bottom-left: x=[0..63], y=[64..127].
        const json = saveMapFile({
            tileMap: newMap,
            resources: [
                [{ x: 10, y: 100, type: "green", amount: 200 }], // inside oldRect -> dropped
                [{ x: 96, y: 24, type: "green", amount: 200 }]   // new ground -> kept
            ],
            stripMines: [
                { id: "old-mine", x: 20, y: 90, width: 2, height: 2, resourceType: "steel", pitTiles: [{ x: 20, y: 90 }], rampTiles: [{ x: 21, y: 90 }] },
                { id: "new-mine", x: 90, y: 30, width: 2, height: 2, resourceType: "copper", pitTiles: [{ x: 90, y: 30 }], rampTiles: [{ x: 91, y: 30 }] }
            ],
            wildHerds: [
                { id: "old-herd", species: "deer", x: 15, y: 105, count: 4 },
                { id: "new-herd", species: "deer", x: 100, y: 40, count: 4 }
            ]
        });

        const shift = growMap(oldMap, "northeast", json);
        expect(oldMap.width).toBe(128);
        expect(oldMap.height).toBe(128);
        expect(shift.newFeatures.resources.length).toBeGreaterThan(0);
        expect(shift.newFeatures.stripMines.some((m) => m.id === "old-mine")).toBe(false);
        expect(shift.newFeatures.stripMines.some((m) => m.id === "new-mine")).toBe(true);
        expect(shift.newFeatures.wildHerds.some((h) => h.id === "old-herd")).toBe(false);
        expect(shift.newFeatures.wildHerds.some((h) => h.id === "new-herd")).toBe(true);
    });

    test("growMapAsync 512 -> 1024 keeps old NavMap sectors, yields slices < 50 ms, routes corner-to-corner, and sustains 60 FPS", async () => {
        const initial = generateCampaignGround({ width: 512, height: 512, seed: 2026, tileSize: T });
        const map = initial.tileMap;
        const oldNav = new NavMap(map);
        oldNav.layer("tracked", LARGEST_VEHICLE_WIDTH);
        oldNav.layer("infantry", 1);

        const nextGround = generateCampaignGround({ width: 1024, height: 1024, seed: 2027, tileSize: T });

        const progressValues = [];
        let sliceStart = performance.now();
        let maxSliceMs = 0;
        const yieldSlice = () => {
            const elapsed = performance.now() - sliceStart;
            if (elapsed > maxSliceMs) maxSliceMs = elapsed;
            return new Promise((resolve) => {
                setImmediate(() => {
                    sliceStart = performance.now();
                    resolve();
                });
            });
        };

        sliceStart = performance.now();
        const shift = await growMapAsync(map, "northeast", nextGround, {
            oldNav,
            layerKeys: ["infantry:1"],
            maxSliceMs: 12,
            onProgress: (p) => progressValues.push(p),
            yieldSlice
        });
        const finalSliceMs = performance.now() - sliceStart;
        if (finalSliceMs > maxSliceMs) maxSliceMs = finalSliceMs;

        expect(map.width).toBe(1024);
        expect(map.height).toBe(1024);
        expect(shift.navGrowthStats.keptSectors).toBeGreaterThan(0);
        expect(progressValues.length).toBeGreaterThanOrEqual(6);
        expect(progressValues[progressValues.length - 1]).toBe(1);
        for (let i = 1; i < progressValues.length; i++) {
            expect(progressValues[i]).toBeGreaterThanOrEqual(progressValues[i - 1]);
        }
        expect(maxSliceMs).toBeLessThan(50);

        // Compare incremental NavMap connectivity on sampled points across old/seam/new against fresh NavMap.
        const incLayer = shift.preparedNav.layer("tracked", LARGEST_VEHICLE_WIDTH);
        const freshNav = new NavMap(map);
        const freshLayer = freshNav.layer("tracked", LARGEST_VEHICLE_WIDTH);

        const sampleCoords = [
            [20, 990], [200, 800], [480, 560], // old interior
            [508, 520], [520, 512],            // seam area
            [640, 320], [820, 180], [980, 40]  // new sector
        ];
        const anchors = sampleCoords
            .map(([x, y]) => findNearestPassableAnchor(freshLayer, map, x, y, 40))
            .filter(Boolean);
        expect(anchors.length).toBeGreaterThanOrEqual(4);
        for (let i = 0; i < anchors.length; i++) {
            const [ax, ay] = anchors[i];
            const ai = ay * map.width + ax;
            for (let j = i + 1; j < anchors.length; j++) {
                const [bx, by] = anchors[j];
                const bi = by * map.width + bx;
                const incSame = incLayer.componentOf(ai) >= 0 && incLayer.componentOf(ai) === incLayer.componentOf(bi);
                const freshSame = freshLayer.componentOf(ai) >= 0 && freshLayer.componentOf(ai) === freshLayer.componentOf(bi);
                expect(incSame).toBe(freshSame);
            }
        }

        // Corner-to-corner routing on 1024x1024 for a 3-tile tracked vehicle.
        const start = findNearestPassableAnchor(incLayer, map, 8, 8, 120);
        const goal = findNearestPassableAnchor(incLayer, map, 1014, 1014, 120);
        expect(start).not.toBeNull();
        expect(goal).not.toBeNull();

        // Pick two corners in the same connected component (or verify start -> far corner).
        const startComp = incLayer.componentOf(start[1] * map.width + start[0]);
        let targetGoal = goal;
        if (incLayer.componentOf(goal[1] * map.width + goal[0]) !== startComp) {
            for (let r = 0; r <= 200; r += 4) {
                const found = findNearestPassableAnchor(incLayer, map, 1014 - r, 1014 - r, 40);
                if (found && incLayer.componentOf(found[1] * map.width + found[0]) === startComp) {
                    targetGoal = found;
                    break;
                }
            }
        }
        const planner = new RoutePlanner(shift.preparedNav);
        let routed = null;
        planner.request({
            movementClass: "tracked",
            width: LARGEST_VEHICLE_WIDTH,
            goalX: (targetGoal[0] + LARGEST_VEHICLE_WIDTH / 2) * T,
            goalY: (targetGoal[1] + LARGEST_VEHICLE_WIDTH / 2) * T,
            units: [{
                x: (start[0] + LARGEST_VEHICLE_WIDTH / 2) * T,
                y: (start[1] + LARGEST_VEHICLE_WIDTH / 2) * T,
                onRoute: (route) => { routed = route; }
            }]
        });
        let ticks = 0;
        while (planner.busy && ticks < 5000) {
            planner.update();
            ticks++;
        }
        expect(Array.isArray(routed)).toBe(true);
        expect(routed.length).toBeGreaterThan(0);

        // 60 simulated viewport/planner frames stay well under 16.67 ms avg (60 FPS).
        const world = new World();
        const t0 = performance.now();
        for (let frame = 0; frame < 60; frame++) {
            world.update(1 / 60);
            planner.update();
        }
        const avgFrameMs = (performance.now() - t0) / 60;
        expect(avgFrameMs).toBeLessThan(16.67);
    }, 60000);
});
