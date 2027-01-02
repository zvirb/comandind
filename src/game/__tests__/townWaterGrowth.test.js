/** @jest-environment node */
import { createComputerMayorState, stepComputerMayor } from "../../ai/computerMayor.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { NEUTRAL_FACTION } from "../../data/gameData.js";
import {
    BuildingComponent,
    HealthComponent,
    SelectableComponent,
    TransformComponent
} from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import AdvancedMapGenerator from "../../mapgen/AdvancedMapGenerator.js";
import { CIVILIAN_BUILDING_CATALOG } from "../../mapgen/civilianBuildingCatalog.js";
import { layoutMatchTowns } from "../../mapgen/townLayout.js";
import { DEFAULT_TILE_SIZE, TERRAIN, TileMap } from "../../map/TileMap.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { buildTownPanelViewModel } from "../../ui/townPanelModel.js";
import { createCivilianSide, stepCivilianSide } from "../civilianSide.js";
import { placeNeutralTowns } from "../neutralTowns.js";
import {
    initTownBuilder,
    isTownPlotBuildable,
    stepAllTownBuilders,
    stepTownBuilder,
    tryFoundRefugeeVillage
} from "../townBuilder.js";
import { assignMayorMinePatches, initTownMines, openTownMine } from "../townMine.js";
import { hasFootWayToSquare, isPlotOnOrTouchingWater } from "../townPlotRules.js";
import { housingCapacityOf, initTownPopulation, stepAllTownPopulations, totalPopulation } from "../townPopulation.js";
import { initTownResidents, stepTownspeople } from "../townspeople.js";
import { stepTownTraffic } from "../townTraffic.js";

const FORBIDDEN_TOUCH = new Set([TERRAIN.WATER, TERRAIN.CLIFF, TERRAIN.ROAD, TERRAIN.BRIDGE]);

function spawnHeadlessCivEntity(world, tileMap, townId, entry) {
    const tileSize = tileMap.tileSize || DEFAULT_TILE_SIZE;
    const w = entry.w || 2;
    const h = entry.h || 2;
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent((entry.x + w / 2) * tileSize, (entry.y + h / 2) * tileSize));
    entity.addComponent(new HealthComponent(entry.health || 240, "wood"));
    const b = new BuildingComponent(entry.buildingType || "n-1950-chalet", NEUTRAL_FACTION, 0, NEUTRAL_FACTION, null, null);
    b.constructing = false;
    b.width = w;
    b.height = h;
    b.footprintWidth = w * tileSize;
    b.footprintHeight = h * tileSize;
    b.blocksGround = true;
    b.lit = true;
    b.tileX = entry.x;
    b.tileY = entry.y;
    b.isCivilian = true;
    b.civilianRole = entry.role || "home";
    b.townId = townId;
    entity.addComponent(b);
    entity.addComponent(new SelectableComponent(Math.max(w, h) * tileSize * 0.45));
    world.refreshEntity(entity);
    tileMap.setBuildingOccupancy(entity.id, entry.x, entry.y, w, h);
    entry.entityId = entity.id;
    return entity;
}

function assertBuildingPlotClean(tileMap, b, squarePos, label) {
    const w = b.w || 2;
    const h = b.h || 2;
    const px = Math.round(b.x);
    const py = Math.round(b.y);
    let baseH = null;
    for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
            const tx = px + dx;
            const ty = py + dy;
            expect({ label, inBounds: tileMap.inBounds(tx, ty), tx, ty }).toEqual({ label, inBounds: true, tx, ty });
            const t = tileMap.getTerrain(tx, ty);
            if (t === TERRAIN.WATER || t === TERRAIN.SHORE || t === TERRAIN.CLIFF || t === TERRAIN.ROAD || t === TERRAIN.BRIDGE || t === TERRAIN.CRYSTAL) {
                throw new Error(`${label} placed on forbidden terrain ${t} at (${tx},${ty})`);
            }
            const elev = tileMap.getHeight(tx, ty);
            if (elev < 0) throw new Error(`${label} placed in pit height ${elev} at (${tx},${ty})`);
            if (baseH === null) baseH = elev;
            else if (elev !== baseH) throw new Error(`${label} spans elevation step at (${tx},${ty})`);
        }
    }
    for (let ny = py - 1; ny <= py + h; ny++) {
        for (let nx = px - 1; nx <= px + w; nx++) {
            if (nx >= px && nx < px + w && ny >= py && ny < py + h) continue;
            if (!tileMap.inBounds(nx, ny)) continue;
            const nt = tileMap.getTerrain(nx, ny);
            if (FORBIDDEN_TOUCH.has(nt)) {
                throw new Error(`${label} touches forbidden terrain ${nt} at (${nx},${ny})`);
            }
        }
    }
    for (let dx = 0; dx < w; dx++) {
        if (tileMap.inBounds(px + dx, py - 1) && tileMap.isCliffEdge(px + dx, py, px + dx, py - 1)) {
            throw new Error(`${label} touches north cliff edge at (${px + dx},${py})`);
        }
        if (tileMap.inBounds(px + dx, py + h) && tileMap.isCliffEdge(px + dx, py + h - 1, px + dx, py + h)) {
            throw new Error(`${label} touches south cliff edge at (${px + dx},${py + h - 1})`);
        }
    }
    for (let dy = 0; dy < h; dy++) {
        if (tileMap.inBounds(px - 1, py + dy) && tileMap.isCliffEdge(px, py + dy, px - 1, py + dy)) {
            throw new Error(`${label} touches west cliff edge at (${px},${py + dy})`);
        }
        if (tileMap.inBounds(px + w, py + dy) && tileMap.isCliffEdge(px + w - 1, py + dy, px + w, py + dy)) {
            throw new Error(`${label} touches east cliff edge at (${px + w - 1},${py + dy})`);
        }
    }
    if (squarePos && !hasFootWayToSquare(tileMap, px, py, w, h, squarePos)) {
        throw new Error(`${label} has no foot way to town square (${squarePos.x},${squarePos.y})`);
    }
}

describe("TW58 growing towns never build in the sea, on cliffs, or on roads", () => {
    const MAP_CASES = [];
    for (const seed of [11, 22, 33, 44, 55]) {
        MAP_CASES.push({ kind: "coast", seed, waterMode: "coast", acrossWaterKind: null });
        // Islands need room for a town on land (TW50): an 80x80 island map has none
        MAP_CASES.push({ kind: "islands", seed, waterMode: "islands", acrossWaterKind: null, size: 128 });
        MAP_CASES.push({ kind: "river", seed, waterMode: "land", acrossWaterKind: "great-river" });
    }

    test("90 minutes of growth across 5 seeds each of coast, islands, and river maps keeps every town building on dry level land", async () => {
        let totalBuiltOrDensified = 0;
        let mapsWithTowns = 0;

        for (const spec of MAP_CASES) {
            const gen = new AdvancedMapGenerator();
            const data = await gen.generateMap({
                width: spec.size || 80,
                height: spec.size || 80,
                algorithm: "skirmish",
                climate: "temperate",
                playerCount: 2,
                seed: spec.seed,
                waterMode: spec.waterMode,
                acrossWaterKind: spec.acrossWaterKind,
                enableValidation: false,
                maxGenerationAttempts: 1
            });
            const tileMap = TileMap.fromTileGrid(mapDataToTileGrid(data));
            const world = new World();
            const starts = data.startingPositions || [];
            const towns = placeNeutralTowns({
                width: tileMap.width,
                height: tileMap.height,
                startPositions: starts,
                seed: spec.seed,
                climate: "temperate",
                tileMap
            });
            const layouts = layoutMatchTowns({ towns, climate: "temperate", seed: spec.seed, width: tileMap.width, height: tileMap.height });

            towns.forEach((t, i) => {
                t.layout = layouts[i];
                t.seed = spec.seed;
                t.squarePos = { x: t.x, y: t.y };
                t.buildingIds = [];
                t.isPlayerMayor = i === 0;
                const kept = [];
                for (const entry of t.layout.buildings) {
                    const def = CIVILIAN_BUILDING_CATALOG[entry.buildingType];
                    if (!def) continue;
                    const w = entry.w || def.sizeTiles[0];
                    const h = entry.h || def.sizeTiles[1];
                    if (!isTownPlotBuildable(tileMap, entry.x, entry.y, w, h, {
                        role: entry.role || def.role,
                        squarePos: t.squarePos,
                        startPositions: starts,
                        minStartDist: 8
                    })) {
                        continue;
                    }
                    const ent = spawnHeadlessCivEntity(world, tileMap, t.id, { ...entry, w, h });
                    entry.entityId = ent.id;
                    kept.push(entry);
                    t.buildingIds.push(ent.id);
                }
                t.layout.buildings = kept;
                initTownPopulation(t);
                initTownBuilder(t);
                initTownMines(t);
                initTownResidents(t, { seed: spec.seed });
            });

            if (towns.some((t) => t.layout.buildings.length > 0)) mapsWithTowns++;

            // Exercise mayor mine patches and openTownMine with tileMap
            const { mayorPatches } = assignMayorMinePatches(towns, [], { seed: spec.seed, tileMap });
            for (const patch of mayorPatches) {
                const owner = towns.find((t) => t.id === patch.reservedForMayor);
                const opened = openTownMine(owner, patch, { tileMap, step: 2 });
                if (opened.ok) {
                    assertBuildingPlotClean(tileMap, { x: patch.x, y: patch.y, w: 2, h: 2 }, owner.squarePos, `${spec.kind}-${spec.seed}-mine`);
                }
            }

            // Inject a water tile ruin into the first town to ensure raid rebuilds relocate off water
            let waterSpot = null;
            for (let y = 0; y < tileMap.height && !waterSpot; y++) {
                for (let x = 0; x < tileMap.width && !waterSpot; x++) {
                    if (tileMap.getTerrain(x, y) === TERRAIN.WATER) waterSpot = { x, y };
                }
            }
            if (waterSpot && towns[0]) {
                towns[0].builderState.ruins.push({ id: `water-ruin-${spec.seed}`, role: "home", x: waterSpot.x, y: waterSpot.y });
            }

            const match = {
                neutralTowns: towns,
                civilianMode: "rebuild-and-grow"
            };
            match.civilianSide = createCivilianSide({ mode: "rebuild-and-grow", towns, seed: spec.seed });
            const mayor = createComputerMayorState({ id: `mayor-${spec.seed}`, temper: "busy" });

            const stock = { concrete: 50000, coin: 50000 };
            const stripMines = data.stripMines || [];
            const seeps = data.dieselSeeps || [];
            const seams = stripMines.flatMap((m) => m.seamTiles || []);

            const onBuildingComplete = (town, built) => {
                const w = built.w || 2;
                const h = built.h || 2;
                const ignoreIds = built.replacedEntityId != null ? [built.replacedEntityId] : null;
                if (!isTownPlotBuildable(tileMap, built.x, built.y, w, h, {
                    role: built.role,
                    squarePos: town.squarePos,
                    stripMines,
                    seeps,
                    seams,
                    ignoreEntityIds: ignoreIds
                })) {
                    town.layout.buildings = town.layout.buildings.filter((b) => b !== built);
                    return;
                }
                if (built.replacedEntityId != null) {
                    tileMap.clearBuildingOccupancy(built.replacedEntityId);
                    const old = world.getEntityById(built.replacedEntityId);
                    if (old) {
                        world.removeEntity(old);
                        world.cleanupEntities();
                    }
                    town.buildingIds = town.buildingIds.filter((id) => id !== built.replacedEntityId);
                }
                const ent = spawnHeadlessCivEntity(world, tileMap, town.id, built);
                town.buildingIds.push(ent.id);
                totalBuiltOrDensified++;
            };

            // Simulate 90 minutes (5400 s) in 30 s steps
            for (let t = 0; t < 5400; t += 30) {
                stepAllTownPopulations(match, 30);
                stepCivilianSide(match, { simSec: t, tick: t * 15, tileMap });
                stepAllTownBuilders(match, 30, {
                    stock,
                    tileMap,
                    stripMines,
                    seeps,
                    seams,
                    onBuildingComplete
                });
                stepTownspeople(match, 30, { hourOfDay: 12, tileMap });
                stepTownTraffic(match, 30, { hour: 12, tileMap, allowRandomAccidents: false });
                if (t % 60 === 0 && towns[0]) {
                    stepComputerMayor(mayor, 60, { town: towns[0], tileMap, stripMines, seeps, seams });
                }
            }

            // Exercise refugee village founding on water spot
            if (waterSpot) {
                const ref = tryFoundRefugeeVillage(match, { x: waterSpot.x, y: waterSpot.y }, { tileMap });
                if (ref.founded) {
                    for (const b of ref.town.layout.buildings) {
                        assertBuildingPlotClean(tileMap, b, ref.town.squarePos, `${spec.kind}-${spec.seed}-refugee-${b.id}`);
                    }
                }
            }

            for (const town of towns) {
                for (const b of town.layout.buildings) {
                    assertBuildingPlotClean(tileMap, b, town.squarePos, `${spec.kind}-${spec.seed}-${town.id}-${b.id}`);
                }
                for (const p of town.residents?.people || []) {
                    const tx = Math.floor(p.x);
                    const ty = Math.floor(p.y);
                    expect(tileMap.inBounds(tx, ty)).toBe(true);
                    expect(tileMap.getTerrain(tx, ty)).not.toBe(TERRAIN.WATER);
                }
                for (const v of match.townTraffic?.byTown?.[town.id]?.vehicles || []) {
                    const vx = Math.floor(v.x);
                    const vy = Math.floor(v.y);
                    expect(tileMap.inBounds(vx, vy)).toBe(true);
                    expect(tileMap.getTerrain(vx, vy)).not.toBe(TERRAIN.WATER);
                }
            }
            for (const entity of world.entities) {
                const b = entity.getComponent(BuildingComponent);
                if (!b || !b.isCivilian) continue;
                const town = towns.find((t) => t.id === b.townId);
                assertBuildingPlotClean(
                    tileMap,
                    { x: b.tileX, y: b.tileY, w: b.width, h: b.height },
                    town?.squarePos || null,
                    `${spec.kind}-${spec.seed}-ecs-${entity.id}`
                );
            }
        }

        expect(mapsWithTowns).toBe(MAP_CASES.length);
        expect(totalBuiltOrDensified).toBeGreaterThan(0);
    }, 120000);

    test("town with no dry land left densifies on land, stops, and says so in its panel", () => {
        const tileMap = new TileMap({ width: 48, height: 48, defaultTerrain: TERRAIN.WATER });
        for (let y = 19; y <= 29; y++) {
            for (let x = 19; x <= 29; x++) {
                tileMap.setTerrain(x, y, TERRAIN.GROUND);
            }
        }
        const town = {
            id: "island-town",
            name: "Cragholm",
            x: 24,
            y: 24,
            squarePos: { x: 24, y: 24 },
            size: "village",
            food: 90,
            lit: true,
            trust: {},
            buildingIds: [],
            layout: {
                buildings: [
                    { id: "h1", buildingType: "n-1950-chalet", role: "home", category: "homes", x: 21, y: 21, w: 2, h: 2, health: 100 },
                    { id: "h2", buildingType: "n-1950-chalet", role: "home", category: "homes", x: 25, y: 21, w: 2, h: 2, health: 100 },
                    { id: "w1", buildingType: "n-1950-street-tap", role: "well", category: "publicAndFaith", x: 23, y: 25, w: 2, h: 2, health: 100 }
                ]
            }
        };
        initTownBuilder(town);
        const initialCap = housingCapacityOf(town);
        const stock = { concrete: 5000, coin: 5000 };

        let sawNoRoom = false;
        for (let i = 0; i < 20; i++) {
            const start = stepTownBuilder(town, 1, { stock, tileMap, homeless: 10 });
            if (start.status === "no-site" && start.reason === "no-room") {
                sawNoRoom = true;
                break;
            }
            if (start.status === "started") {
                const done = stepTownBuilder(town, 500, { stock, tileMap, homeless: 10 });
                expect(done.status).toBe("completed");
            }
        }

        expect(sawNoRoom).toBe(true);
        expect(housingCapacityOf(town)).toBeGreaterThan(initialCap);
        expect(town.layout.buildings.every((b) => !isPlotOnOrTouchingWater(tileMap, b.x, b.y, b.w, b.h))).toBe(true);
        expect(town.builderState.noRoomLeft).toBe(true);

        const vm = buildTownPanelViewModel(town, { viewerSide: "factionA" });
        expect(vm.buildPlan.current).toBe("Stopped");
        expect(vm.buildPlan.next).toBe("None");
        expect(vm.buildPlan.reason).toMatch(/no dry buildable land left/i);
    });

    test("saved match with houses in the sea loads without them and moves residents to houses on land", () => {
        const tileMap = new TileMap({ width: 48, height: 48, defaultTerrain: TERRAIN.GROUND });
        for (let y = 0; y < 48; y++) {
            tileMap.setTerrain(26, y, TERRAIN.SHORE);
            for (let x = 27; x < 48; x++) {
                tileMap.setTerrain(x, y, TERRAIN.WATER);
            }
        }
        const world = new World();
        const town = {
            id: "coast-1",
            name: "Saltquay",
            x: 18,
            y: 24,
            squarePos: { x: 18, y: 24 },
            size: "village",
            food: 80,
            lit: true,
            trust: {},
            buildingIds: [],
            layout: { buildings: [] }
        };
        const land1 = { id: "land-1", buildingType: "n-1950-chalet", role: "home", category: "homes", x: 14, y: 20, w: 2, h: 2, health: 240 };
        const land2 = { id: "land-2", buildingType: "n-1950-chalet", role: "home", category: "homes", x: 14, y: 26, w: 2, h: 2, health: 240 };
        const sea1 = { id: "sea-1", buildingType: "n-1950-chalet", role: "home", category: "homes", x: 32, y: 20, w: 2, h: 2, health: 240 };
        const sea2 = { id: "sea-2", buildingType: "n-1950-chalet", role: "home", category: "homes", x: 32, y: 26, w: 2, h: 2, health: 240 };
        town.layout.buildings = [land1, land2, sea1, sea2];
        for (const entry of town.layout.buildings) {
            const ent = spawnHeadlessCivEntity(world, tileMap, town.id, entry);
            town.buildingIds.push(ent.id);
        }
        initTownPopulation(town, { children: 4, pupils: 4, workers: 10, elders: 2 });
        initTownBuilder(town);
        town.builderState.activeSite = { role: "home", x: 36, y: 20, w: 2, h: 2, progressSec: 10, durationSec: 90 };
        town.residents = {
            residentCount: 4,
            maxResidents: 4,
            carriedAway: 0,
            outsideCount: 0,
            simClockSec: 0,
            weather: "sunny",
            phase: "day",
            people: [
                { id: "p1", homeX: 33, homeY: 21, destX: 33, destY: 27, x: 33, y: 21, outside: false },
                { id: "p2", homeX: 33, homeY: 27, destX: 33, destY: 21, x: 33, y: 27, outside: false },
                { id: "p3", homeX: 15, homeY: 21, destX: 33, destY: 21, x: 15, y: 21, outside: false },
                { id: "p4", homeX: 15, homeY: 27, destX: 15, destY: 21, x: 15, y: 27, outside: false }
            ]
        };

        const json = serializeMatch({ world, match: { neutralTowns: [town] }, tileMap });
        const freshWorld = new World();
        const restored = deserializeMatch(json, { world: freshWorld });
        const rTown = restored.match.neutralTowns[0];
        const rMap = restored.tileMap;

        expect(rTown.layout.buildings.map((b) => b.id)).toEqual(["land-1", "land-2"]);
        expect(rTown.builderState.activeSite).toBeNull();
        expect(rMap.getBuildingAt(32, 20)).toBe(0);
        expect(rMap.getBuildingAt(32, 26)).toBe(0);

        const ecsBuildings = [...freshWorld.entities].filter((e) => e.getComponent(BuildingComponent)?.isCivilian);
        expect(ecsBuildings).toHaveLength(2);
        for (const e of ecsBuildings) {
            const b = e.getComponent(BuildingComponent);
            expect(isPlotOnOrTouchingWater(rMap, b.tileX, b.tileY, b.width, b.height)).toBe(false);
        }

        expect(totalPopulation(rTown.populationState)).toBe(20);
        expect(housingCapacityOf(rTown)).toBeGreaterThanOrEqual(20);
        for (const p of rTown.residents.people) {
            expect(rMap.getTerrain(Math.floor(p.homeX), Math.floor(p.homeY))).toBe(TERRAIN.GROUND);
            expect(rMap.getTerrain(Math.floor(p.x), Math.floor(p.y))).toBe(TERRAIN.GROUND);
            expect(rMap.getTerrain(Math.floor(p.destX), Math.floor(p.destY))).toBe(TERRAIN.GROUND);
        }
    });

    test("building plot flooded mid-construction cancels at completion instead of spawning in water", () => {
        const tileMap = new TileMap({ width: 48, height: 48, defaultTerrain: TERRAIN.GROUND });
        const town = {
            id: "flood-town",
            x: 24,
            y: 24,
            squarePos: { x: 24, y: 24 },
            food: 80,
            lit: true,
            buildingIds: [],
            layout: {
                buildings: [
                    { id: "h1", role: "home", category: "homes", x: 18, y: 18, w: 2, h: 2, health: 100 }
                ]
            }
        };
        initTownBuilder(town);
        const stock = { concrete: 500, coin: 500 };
        const started = stepTownBuilder(town, 1, { stock, tileMap });
        expect(started.status).toBe("started");
        const { x, y } = town.builderState.activeSite;
        tileMap.setTerrain(x, y, TERRAIN.WATER);
        const done = stepTownBuilder(town, 400, { stock, tileMap });
        expect(done.status).toBe("cancelled");
        expect(town.layout.buildings).toHaveLength(1);
    });

    test("pre-TW58 behavior without tileMap places buildings onto water, confirming the gate catches it", () => {
        const tileMap = new TileMap({ width: 48, height: 48, defaultTerrain: TERRAIN.GROUND });
        for (let y = 0; y < 48; y++) {
            for (let x = 25; x < 48; x++) tileMap.setTerrain(x, y, TERRAIN.WATER);
        }
        const town = {
            id: "legacy-coast",
            x: 20,
            y: 24,
            squarePos: { x: 20, y: 24 },
            food: 80,
            lit: true,
            buildingIds: [],
            layout: {
                buildings: [
                    { id: "h1", role: "home", category: "homes", x: 18, y: 20, w: 2, h: 2, health: 100 }
                ]
            }
        };
        initTownBuilder(town);
        const stock = { concrete: 5000, coin: 5000 };
        for (let i = 0; i < 6; i++) {
            stepTownBuilder(town, 1, { stock });
            stepTownBuilder(town, 400, { stock });
        }
        expect(town.layout.buildings.some((b) => isPlotOnOrTouchingWater(tileMap, b.x, b.y, b.w, b.h))).toBe(true);
    });
});
