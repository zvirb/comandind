/**
 * @jest-environment node
 *
 * Gate suite for TW54: townspeople, cars, vans, buses, carts, patients,
 * ambulances, fire engines, refugees, traders, town animals, herds, and
 * land wildlife stay strictly on passable ground (never water, walls/buildings,
 * or pits), while boats stay strictly on water. Ways are cached per town and
 * recompute automatically when a bridge falls.
 */

import { World } from "../../ecs/World.js";
import { BuildingComponent, HealthComponent, TransformComponent } from "../../ecs/Component.js";
import { AnimalComponent } from "../../ecs/ResourceComponents.js";
import { HerdSystem } from "../../ecs/economy/HerdSystem.js";
import { createTradeDelivery, stepTradeDeliveries } from "../../ecs/supply/tradeDelivery.js";
import { createEvacueeGroup, stepEvacueeGroup } from "../../campaign/missionMechanics.js";
import AdvancedMapGenerator from "../../mapgen/AdvancedMapGenerator.js";
import { CIVILIAN_BUILDING_CATALOG } from "../../mapgen/civilianBuildingCatalog.js";
import { layoutMatchTowns } from "../../mapgen/townLayout.js";
import { DEFAULT_TILE_SIZE, TERRAIN, TILE_FLAGS, TileMap } from "../../map/TileMap.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { NEUTRAL_FACTION } from "../../data/gameData.js";
import { createCivilianSide } from "../civilianSide.js";
import { initMatchFireBrigades, stepFireBrigades } from "../fireBrigade.js";
import { initHarbourBoatsState, stepHarbourBoats } from "../harbourBoats.js";
import { initMaritimeCivilState, scheduleLinerCall, stepMaritimeCivil } from "../leisureBoatsAndLiners.js";
import { placeNeutralTowns } from "../neutralTowns.js";
import { initTownAnimals, stepTownAnimals } from "../townAnimals.js";
import { dispatchTownCart, stepTownCarts } from "../townEconomy.js";
import { createMedicalServiceState, reportInjury, stepMedicalService } from "../townMedicalService.js";
import { isTownPlotBuildable } from "../townPlotRules.js";
import { initTownReaction, stepTownReactions } from "../townReactions.js";
import { initTownResidents, stepTownspeople } from "../townspeople.js";
import { initTownTraffic, stepTownTraffic } from "../townTraffic.js";
import { createTownWarEventState, dispatchRefugeeGroup, stepRefugees } from "../townWarEvents.js";
import { findGroundWay, findNearestDoor, findNearestWaterTile, isPassableGroundTile } from "../townWays.js";
import { populateWildlife, stepWildlife } from "../wildlife.js";

function spawnBuildingEntity(world, tileMap, townId, entry) {
    const tileSize = tileMap.tileSize || DEFAULT_TILE_SIZE;
    const w = entry.w || 2;
    const h = entry.h || 2;
    const ent = world.createEntity();
    ent.addComponent(new TransformComponent((entry.x + w / 2) * tileSize, (entry.y + h / 2) * tileSize));
    ent.addComponent(new HealthComponent(entry.health || 250, "wood"));
    const b = new BuildingComponent(entry.buildingType || "n-1950-chalet", NEUTRAL_FACTION, 0, NEUTRAL_FACTION, null, null);
    b.constructing = false;
    b.width = w;
    b.height = h;
    b.footprintWidth = w * tileSize;
    b.footprintHeight = h * tileSize;
    b.tileX = entry.x;
    b.tileY = entry.y;
    b.isCivilian = true;
    b.townId = townId;
    ent.addComponent(b);
    world.refreshEntity(ent);
    tileMap.setBuildingOccupancy(ent.id, entry.x, entry.y, w, h);
    entry.entityId = ent.id;
    return ent;
}

function makeHeadlessAnimalFactory(world) {
    return {
        createAnimal(species, x, y, opts = {}) {
            const e = world.createEntity();
            e.addComponent(new TransformComponent(x, y));
            e.addComponent(new HealthComponent(40, "organic"));
            e.addComponent(new AnimalComponent(species, opts));
            world.refreshEntity(e);
            return e;
        }
    };
}

function checkLandViolation(tileMap, wx, wy, label, { allowInsideWall = false } = {}) {
    const tx = Math.floor(wx);
    const ty = Math.floor(wy);
    if (!tileMap.inBounds(tx, ty)) return `${label} out-of-bounds (${wx},${wy})`;
    const t = tileMap.getTerrain(tx, ty);
    if (t === TERRAIN.WATER) return `${label} on water at (${wx},${wy})`;
    if (t === TERRAIN.CLIFF || tileMap.hasFlag(tx, ty, TILE_FLAGS.IMPASSABLE)) {
        return `${label} in wall/cliff at (${wx},${wy})`;
    }
    if (!allowInsideWall && tileMap.getBuildingAt(tx, ty) !== 0) {
        return `${label} inside building wall at (${wx},${wy})`;
    }
    if (tileMap.getHeight(tx, ty) < 0) return `${label} inside pit (h=${tileMap.getHeight(tx, ty)}) at (${wx},${wy})`;
    return null;
}

function checkWaterViolation(tileMap, wx, wy, label) {
    const tx = Math.floor(wx);
    const ty = Math.floor(wy);
    if (!tileMap.inBounds(tx, ty)) return `${label} boat out-of-bounds (${wx},${wy})`;
    if (tileMap.getTerrain(tx, ty) !== TERRAIN.WATER) {
        return `${label} boat off water (terrain=${tileMap.getTerrain(tx, ty)}) at (${wx},${wy})`;
    }
    return null;
}

function buildBridgeBankMap({ width = 32, height = 20, middleTerrain = TERRAIN.BRIDGE } = {}) {
    const tileMap = new TileMap({ width, height, tileSize: 48, biome: "temperate", defaultTerrain: TERRAIN.GROUND });
    // Vertical river at x = 15..16
    for (let y = 0; y < height; y++) {
        tileMap.setTerrain(15, y, TERRAIN.WATER);
        tileMap.setTerrain(16, y, TERRAIN.WATER);
    }
    if (middleTerrain !== TERRAIN.WATER) {
        tileMap.setTerrain(15, 10, middleTerrain);
        tileMap.setTerrain(16, 10, middleTerrain);
    }
    const world = new World();
    const townA = {
        id: "west-town",
        name: "Westbank",
        x: 9,
        y: 10,
        size: "small-town",
        radius: 5,
        climate: "temperate",
        trust: { factionA: 80 },
        squarePos: { x: 9, y: 10 },
        layout: {
            center: { x: 9, y: 10 },
            buildings: [
                { id: "w-1", buildingType: "n-1950-chalet", category: "homes", x: 6, y: 7, w: 2, h: 2, health: 250 },
                { id: "w-2", buildingType: "n-1950-chalet", category: "homes", x: 10, y: 12, w: 2, h: 2, health: 250 }
            ]
        }
    };
    const townB = {
        id: "east-town",
        name: "Eastbank",
        x: 22,
        y: 10,
        size: "small-town",
        radius: 5,
        climate: "temperate",
        trust: { factionA: 80 },
        squarePos: { x: 22, y: 10 },
        layout: {
            center: { x: 22, y: 10 },
            buildings: [
                { id: "e-1", buildingType: "n-1950-chalet", category: "homes", x: 20, y: 7, w: 2, h: 2, health: 250 },
                { id: "e-2", buildingType: "n-1950-chalet", category: "homes", x: 23, y: 12, w: 2, h: 2, health: 250 }
            ]
        }
    };
    for (const t of [townA, townB]) {
        for (const b of t.layout.buildings) spawnBuildingEntity(world, tileMap, t.id, b);
    }
    return { tileMap, world, townA, townB };
}

describe("TW54: town people, vehicles, traders, refugees, patients, animals, and herds stay on valid ground", () => {
    jest.setTimeout(120000);

    test("10 minutes of 5 towns across 5 seeds x 4 climates x land/coast/islands x 2/4 players keeps 0 actors on water, in walls, or in pits", async () => {
        const seeds = [11, 23, 37, 53, 71];
        const climates = ["temperate", "desert", "winter", "wetland"];
        const waterModes = ["land", "coast", "islands"];
        const playerCounts = [2, 4];

        let mapsTested = 0;
        let totalTownStepMs = 0;
        let totalTownSteps = 0;
        let totalActorChecks = 0;

        for (const climate of climates) {
            for (const waterMode of waterModes) {
                for (const playerCount of playerCounts) {
                    for (const seed of seeds) {
                        const gen = new AdvancedMapGenerator();
                        // Towns need land clear of pits, crystal and sea (TW50): a 64x64 map has little
                        const size = playerCount === 2 ? 128 : 192;
                        const data = await gen.generateMap({
                            width: size,
                            height: size,
                            algorithm: "skirmish",
                            climate,
                            playerCount,
                            seed,
                            waterMode,
                            enableValidation: false,
                            maxGenerationAttempts: 1
                        });
                        const tileMap = TileMap.fromTileGrid(mapDataToTileGrid(data));
                        const world = new World();
                        const starts = data.startingPositions || [];
                        const allTowns = placeNeutralTowns({
                            width: tileMap.width,
                            height: tileMap.height,
                            startPositions: starts,
                            seed,
                            climate,
                            tileMap
                        });
                        const towns = allTowns.slice(0, 5);
                        const layouts = layoutMatchTowns({ towns, climate, seed, width: tileMap.width, height: tileMap.height });

                        let hasWater = false;
                        for (let i = 0; i < tileMap.terrain.length; i++) {
                            if (tileMap.terrain[i] === TERRAIN.WATER) {
                                hasWater = true;
                                break;
                            }
                        }

                        const townAnimals = [];
                        const medServices = [];
                        const warStates = [];

                        towns.forEach((t, i) => {
                            t.layout = layouts[i];
                            t.seed = seed;
                            t.squarePos = { x: t.x, y: t.y };
                            t.buildingIds = [];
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
                                    minStartDist: 6
                                })) {
                                    continue;
                                }
                                const ent = spawnBuildingEntity(world, tileMap, t.id, { ...entry, w, h });
                                kept.push(entry);
                                t.buildingIds.push(ent.id);
                            }
                            t.layout.buildings = kept;
                            initTownResidents(t, { seed, tileMap, allTowns: towns });
                            initTownReaction(t);
                            townAnimals.push(initTownAnimals({
                                townId: t.id,
                                size: t.size || "small-town",
                                climate,
                                seed: seed + i,
                                center: { x: t.x, y: t.y },
                                tileMap,
                                town: t,
                                allTowns: towns
                            }));
                            const med = createMedicalServiceState({
                                townId: t.id,
                                townSize: "small-town",
                                x: t.x,
                                y: t.y,
                                tileMap,
                                town: t,
                                allTowns: towns
                            });
                            reportInjury(med, {
                                x: t.x + 2,
                                y: t.y + 1,
                                tileMap,
                                town: t,
                                allTowns: towns
                            });
                            medServices.push({ town: t, svc: med });
                            const ws = createTownWarEventState({ townId: t.id });
                            if (towns.length > 1) {
                                const destTown = towns[(i + 1) % towns.length];
                                dispatchRefugeeGroup(ws, {
                                    families: 2,
                                    x: t.x,
                                    y: t.y,
                                    gate: { x: t.x + 1, y: t.y, radius: 1 },
                                    reliefCamp: { id: destTown.id, x: destTown.x, y: destTown.y, radius: 2 },
                                    tileMap,
                                    town: t,
                                    allTowns: towns
                                });
                            }
                            warStates.push({ town: t, ws });
                        });

                        const match = {
                            seed,
                            neutralTowns: towns,
                            resources: { factionA: { food: 1000, concrete: 1000 } },
                            townCarts: [],
                            tradeDeliveries: []
                        };
                        match.civilianSide = createCivilianSide({ mode: "rebuild-and-grow", towns, seed });
                        initTownTraffic(match, towns, { seed, tileMap });
                        initMatchFireBrigades(match);

                        // Spawn inter-town cart & trade deliveries
                        if (towns.length >= 2) {
                            dispatchTownCart(match, towns[0].id, towns[1].id, { food: 5 }, { tileMap });
                            createTradeDelivery(match, {
                                faction: "factionA",
                                giveType: "concrete",
                                giveAmount: 10,
                                receiveType: "food",
                                receiveAmount: 10,
                                origin: { x: towns[0].x, y: towns[0].y },
                                dest: { x: towns[1].x, y: towns[1].y },
                                routeInfo: { hasRoadToEdge: true },
                                tileMap
                            });
                        }

                        // Spawn boats on maps with water
                        let harbour = null;
                        let maritime = null;
                        if (hasWater) {
                            const wSpot = findNearestWaterTile(tileMap, towns[0].x, towns[0].y);
                            if (wSpot) {
                                harbour = initHarbourBoatsState({ townId: towns[0].id, size: "big-town", pier: wSpot, tileMap });
                                maritime = initMaritimeCivilState({ seed, townId: towns[0].id });
                                scheduleLinerCall(maritime, { x: wSpot.x, y: wSpot.y, tileMap });
                                createTradeDelivery(match, {
                                    faction: "factionA",
                                    giveType: "concrete",
                                    giveAmount: 10,
                                    receiveType: "fuel",
                                    receiveAmount: 10,
                                    origin: wSpot,
                                    dest: wSpot,
                                    routeInfo: { hasPort: true, hasRoadToEdge: false },
                                    tileMap
                                });
                            }
                        }

                        // Spawn wild herds and wildlife
                        const herdSys = new HerdSystem(world, {
                            match,
                            tileMap,
                            entityFactory: makeHeadlessAnimalFactory(world)
                        });
                        world.addSystem(herdSys);
                        const herds = data.herds || [];
                        herdSys.populate(herds, climate);
                        const wildlife = populateWildlife(tileMap, { biome: climate, seed, starts });

                        const labelBase = `${climate}/${waterMode}/${playerCount}p/s${seed}`;

                        // Verify 10 minutes (600s) counted every single second
                        for (let sec = 1; sec <= 600; sec++) {
                            world.tick = sec * 15;
                            const t0 = performance.now();
                            stepTownspeople(match, 1, { hourOfDay: 12, weather: "sunny", tileMap });
                            stepTownTraffic(match, 1, { hour: 12, allowRandomAccidents: false, tileMap });
                            totalTownStepMs += performance.now() - t0;
                            totalTownSteps++;

                            stepTownReactions(match, 1, { tileMap });
                            stepTownCarts(match, 1, { tileMap });
                            stepTradeDeliveries(match, 1, { tileMap });
                            stepFireBrigades(match, 1, { tileMap, simSec: sec });

                            for (let i = 0; i < towns.length; i++) {
                                stepTownAnimals(townAnimals[i], { dtSec: 1, hour: 12, tileMap, town: towns[i], allTowns: towns });
                                stepMedicalService(medServices[i].svc, 1, { tileMap, town: towns[i], allTowns: towns });
                                stepRefugees(warStates[i].ws, 1, { simTimeSec: sec, tileMap, town: towns[i], allTowns: towns });
                            }
                            if (harbour) stepHarbourBoats(harbour, 1, { tileMap });
                            if (maritime) stepMaritimeCivil(maritime, 1, { hour: 14, tileMap });

                            herdSys.update(1);
                            stepWildlife(wildlife, tileMap, () => [], false);

                            if (sec % 60 === 0 && towns.length >= 2) {
                                dispatchTownCart(match, towns[0].id, towns[1].id, { food: 1 }, { tileMap });
                            }

                            // Audit EVERY actor position at this second
                            for (const town of towns) {
                                const people = town.residents?.people || [];
                                for (const p of people) {
                                    totalActorChecks++;
                                    const err = checkLandViolation(tileMap, p.x, p.y, `${labelBase} t=${sec} person ${p.id}`);
                                    if (err) throw new Error(err);
                                }
                                const traffic = match.townTraffic?.byTown?.[town.id]?.vehicles || [];
                                for (const v of traffic) {
                                    totalActorChecks++;
                                    const err = checkLandViolation(tileMap, v.x, v.y, `${labelBase} t=${sec} veh ${v.id} (${v.state})`);
                                    if (err) throw new Error(err);
                                }
                            }
                            for (const ta of townAnimals) {
                                for (const a of ta.animals) {
                                    if (!a.alive || a.elevation !== "ground" || a.flying) continue;
                                    totalActorChecks++;
                                    const err = checkLandViolation(tileMap, a.x, a.y, `${labelBase} t=${sec} townAnimal ${a.id}`);
                                    if (err) throw new Error(err);
                                }
                            }
                            for (const cart of match.townCarts || []) {
                                totalActorChecks++;
                                const err = checkLandViolation(tileMap, cart.x, cart.y, `${labelBase} t=${sec} cart ${cart.id}`);
                                if (err) throw new Error(err);
                            }
                            for (const d of match.tradeDeliveries || []) {
                                if (d.status !== "in-transit" || d.mode === "air-drop") continue;
                                totalActorChecks++;
                                const err = d.mode === "ship"
                                    ? checkWaterViolation(tileMap, d.x, d.y, `${labelBase} t=${sec} trade ${d.id}`)
                                    : checkLandViolation(tileMap, d.x, d.y, `${labelBase} t=${sec} trade ${d.id}`);
                                if (err) throw new Error(err);
                            }
                            for (const { svc } of medServices) {
                                for (const veh of svc.vehicles) {
                                    totalActorChecks++;
                                    const err = checkLandViolation(tileMap, veh.x, veh.y, `${labelBase} t=${sec} amb ${veh.id}`);
                                    if (err) throw new Error(err);
                                }
                                for (const vic of svc.victims) {
                                    if (vic.status === "healing" || vic.status === "in-transit") continue;
                                    totalActorChecks++;
                                    const err = checkLandViolation(tileMap, vic.x, vic.y, `${labelBase} t=${sec} vic ${vic.id}`);
                                    if (err) throw new Error(err);
                                }
                            }
                            for (const { ws } of warStates) {
                                for (const g of ws.refugeeGroups) {
                                    totalActorChecks++;
                                    const err = checkLandViolation(tileMap, g.x, g.y, `${labelBase} t=${sec} refugee ${g.id}`);
                                    if (err) throw new Error(err);
                                }
                            }
                            for (const ent of world.entities) {
                                if (!ent.active || !ent.hasComponent(AnimalComponent)) continue;
                                const tr = ent.getComponent(TransformComponent);
                                totalActorChecks++;
                                const err = checkLandViolation(
                                    tileMap,
                                    tr.x / tileMap.tileSize,
                                    tr.y / tileMap.tileSize,
                                    `${labelBase} t=${sec} herdAnimal ${ent.id}`
                                );
                                if (err) throw new Error(err);
                            }
                            for (const wa of wildlife.animals) {
                                if (wa.kind === "bird" && wa.lift > 0.2) continue;
                                totalActorChecks++;
                                const err = wa.kind === "swimmer"
                                    ? checkWaterViolation(tileMap, wa.x, wa.y, `${labelBase} t=${sec} swimmer ${wa.sprite}`)
                                    : checkLandViolation(tileMap, wa.x, wa.y, `${labelBase} t=${sec} wildlife ${wa.sprite}`);
                                if (err) throw new Error(err);
                            }
                            if (harbour) {
                                for (const v of harbour.vessels) {
                                    totalActorChecks++;
                                    const err = checkWaterViolation(tileMap, v.x, v.y, `${labelBase} t=${sec} harbour ${v.id}`);
                                    if (err) throw new Error(err);
                                }
                            }
                            if (maritime) {
                                for (const l of maritime.liners) {
                                    if (!Number.isFinite(l.x)) continue;
                                    totalActorChecks++;
                                    const err = checkWaterViolation(tileMap, l.x, l.y, `${labelBase} t=${sec} liner ${l.id}`);
                                    if (err) throw new Error(err);
                                }
                                for (const b of maritime.leisureBoats) {
                                    if (!Number.isFinite(b.x)) continue;
                                    totalActorChecks++;
                                    const err = checkWaterViolation(tileMap, b.x, b.y, `${labelBase} t=${sec} boat ${b.id}`);
                                    if (err) throw new Error(err);
                                }
                            }
                        }

                        mapsTested++;
                    }
                }
            }
        }

        expect(mapsTested).toBe(120);
        expect(totalActorChecks).toBeGreaterThan(100000);
        const avgMs = totalTownStepMs / Math.max(1, totalTownSteps);
        expect(avgMs).toBeLessThan(1.0);
    });

    test("wet starts snap to the nearest house door and unreachable destinations stay at home", () => {
        const { tileMap, world, townA, townB } = buildBridgeBankMap({ middleTerrain: TERRAIN.WATER });
        // Place a pit on tile (3,3)
        tileMap.terrainHeight[tileMap.index(3, 3)] = -1;
        tileMap.touchGround();

        const match = {
            seed: 5,
            neutralTowns: [townA, townB],
            resources: { factionA: { concrete: 100, food: 0 } },
            townCarts: [],
            tradeDeliveries: []
        };
        match.civilianSide = createCivilianSide({ mode: "rebuild-and-grow", towns: [townA, townB], seed: 5 });

        // Townspeople starting on water snap to west-town door; resident whose dest is across water stays at home
        const rs = initTownResidents(townA, { seed: 7, tileMap, allTowns: [townA, townB] });
        rs.people[0].x = 15.5;
        rs.people[0].y = 5.5;
        rs.people[0].homeX = 15.5;
        rs.people[0].homeY = 5.5;
        rs.people[0].homeBuildingId = "missing";
        rs.people[0].destBuildingId = "e-1";
        rs._wayStamp = null;
        stepTownspeople(match, 1, { hourOfDay: 12, tileMap });
        expect(checkLandViolation(tileMap, rs.people[0].x, rs.people[0].y, "wet resident")).toBeNull();
        expect(rs.people[0].x).toBe(rs.people[0].homeX);
        expect(rs.people[0].y).toBe(rs.people[0].homeY);

        // Vehicles starting in water or pit snap beside a house door, and parked cars never sit inside a house
        initTownTraffic(match, [townA], { seed: 9, tileMap });
        const veh = match.townTraffic.byTown[townA.id].vehicles[0];
        veh.x = 15.5;
        veh.y = 4.5;
        veh.state = "parked";
        stepTownTraffic(match, 1, { hour: 2, allowRandomAccidents: false, tileMap });
        expect(checkLandViolation(tileMap, veh.x, veh.y, "wet parked veh")).toBeNull();
        expect(tileMap.getBuildingAt(Math.floor(veh.x), Math.floor(veh.y))).toBe(0);

        // Cart between separated banks refuses dispatch (stays home, spends nothing)
        const purseBefore = match.civilianSide.mayors[townA.id].purse;
        const cart = dispatchTownCart(match, townA.id, townB.id, { purse: 5 }, { tileMap });
        expect(cart).toBeNull();
        expect(match.civilianSide.mayors[townA.id].purse).toBe(purseBefore);

        // Ground trader starting in water snaps to door and stays home when cut off
        const td = createTradeDelivery(match, {
            faction: "factionA",
            giveType: "concrete",
            giveAmount: 5,
            receiveType: "food",
            receiveAmount: 5,
            origin: { x: 15.5, y: 12.5 },
            dest: { x: 22.5, y: 10.5 },
            routeInfo: { hasRoadToEdge: true },
            tileMap
        });
        expect(checkLandViolation(tileMap, td.delivery.x, td.delivery.y, "wet trader")).toBeNull();
        stepTradeDeliveries(match, 5, { tileMap });
        expect(td.delivery.stayedHome).toBe(true);

        // Patient & ambulance starting in water snap to door; unreachable victim stays waiting (no-way)
        const med = createMedicalServiceState({
            townId: townA.id,
            townSize: "small-town",
            x: 15.5,
            y: 2.5,
            tileMap,
            town: townA,
            allTowns: [townA, townB]
        });
        expect(checkLandViolation(tileMap, med.hospitalX, med.hospitalY, "wet hospital")).toBeNull();
        const vic = reportInjury(med, { x: 22.5, y: 10.5, tileMap, town: townB, allTowns: [townA, townB] });
        stepMedicalService(med, 5, { tileMap, town: townA, allTowns: [townA, townB] });
        expect(vic.roadReachable).toBe(false);
        expect(med.vehicles[0].state).toBe("idle");

        // Refugee group starting in water snaps to nearest door and stays home across open water
        const group = createEvacueeGroup({
            id: "ref-cut",
            total: 3,
            minSurvivors: 1,
            x: 15.5,
            y: 3.5,
            gate: { x: 22.5, y: 10.5, radius: 1 },
            reliefCamp: { id: townB.id, x: 22.5, y: 10.5, radius: 1 },
            tileMap,
            town: townA,
            allTowns: [townA, townB]
        });
        expect(checkLandViolation(tileMap, group.x, group.y, "wet refugee")).toBeNull();
        stepEvacueeGroup(group, 5, { tileMap, town: townA, allTowns: [townA, townB] });
        expect(group.stayedHome).toBe(true);

        // Town animal & herd animal starting in water/pit snap to dry door
        const ta = initTownAnimals({ townId: townA.id, center: { x: 15, y: 5 }, tileMap, town: townA, allTowns: [townA, townB] });
        for (const a of ta.animals) {
            if (a.elevation !== "ground") continue;
            expect(checkLandViolation(tileMap, a.x, a.y, `wet townAnimal ${a.id}`)).toBeNull();
        }
        const herdSys = new HerdSystem(world, { match, tileMap, entityFactory: makeHeadlessAnimalFactory(world) });
        world.addSystem(herdSys);
        const wetCow = herdSys.entityFactory.createAnimal("cow", 15.5 * 48, 4.5 * 48, { herd: "h1", home: { x: 9.5 * 48, y: 10.5 * 48 }, age: 60, seed: 3 });
        herdSys.update(1);
        const tr = wetCow.getComponent(TransformComponent);
        expect(checkLandViolation(tileMap, tr.x / 48, tr.y / 48, "wet cow")).toBeNull();

        // Fire brigade engine starting in water snaps to nearest dry door
        initMatchFireBrigades(match);
        const fb = match.fireBrigades[townA.id];
        fb.engines[0].x = 15.5;
        fb.engines[0].y = 3.5;
        stepFireBrigades(match, 1, { tileMap });
        expect(checkLandViolation(tileMap, fb.engines[0].x, fb.engines[0].y, "wet fire engine")).toBeNull();

        // Boat starting on dry land snaps to water
        const hb = initHarbourBoatsState({ townId: townA.id, size: "big-town", pier: { x: 8, y: 10 }, tileMap });
        for (const v of hb.vessels) {
            expect(checkWaterViolation(tileMap, v.x, v.y, `dry harbour boat ${v.id}`)).toBeNull();
        }
        expect(isPassableGroundTile(tileMap, 3, 3, { kind: "foot" })).toBe(false);
        expect(findNearestDoor(tileMap, 15.5, 5.5, townA, [townA, townB], { kind: "foot" })).not.toBeNull();
    });

    test("bridges and fords allow crossing until a bridge falls, which invalidates cached ways immediately", () => {
        // 1. Bridge crossing, then collapse
        const { tileMap, townA, townB } = buildBridgeBankMap({ middleTerrain: TERRAIN.BRIDGE });
        const match = {
            seed: 12,
            neutralTowns: [townA, townB],
            resources: { factionA: { concrete: 100, food: 0 } },
            townCarts: [],
            tradeDeliveries: []
        };
        match.civilianSide = createCivilianSide({ mode: "rebuild-and-grow", towns: [townA, townB], seed: 12 });

        const wayBefore = findGroundWay(tileMap, { x: 10.5, y: 10.5 }, { x: 21.5, y: 10.5 }, { kind: "road-vehicle" });
        expect(wayBefore).not.toBeNull();
        expect(wayBefore.some((pt) => pt.tx === 15 && pt.ty === 10)).toBe(true);

        const cart = dispatchTownCart(match, townA.id, townB.id, { food: 2 }, { tileMap });
        expect(cart).not.toBeNull();
        stepTownCarts(match, 2, { tileMap });
        expect(cart.progress).toBeGreaterThan(0);

        const td = createTradeDelivery(match, {
            faction: "factionA",
            giveType: "concrete",
            giveAmount: 10,
            receiveType: "food",
            receiveAmount: 10,
            origin: { x: 10.5, y: 10.5 },
            dest: { x: 21.5, y: 10.5 },
            routeInfo: { hasRoadToEdge: true },
            tileMap
        });
        stepTradeDeliveries(match, 5, { tileMap });
        expect(td.delivery.stayedHome).toBe(false);

        // Collapse the bridge!
        tileMap.setTerrain(15, 10, TERRAIN.WATER);
        tileMap.setTerrain(16, 10, TERRAIN.WATER);

        expect(findGroundWay(tileMap, { x: 10.5, y: 10.5 }, { x: 21.5, y: 10.5 }, { kind: "road-vehicle" })).toBeNull();

        // Active cart cancels safely and refunds; trader halts on dry ground
        stepTownCarts(match, 1, { tileMap });
        expect(match.townCarts.length).toBe(0);

        for (let s = 0; s < 120; s++) {
            stepTradeDeliveries(match, 1, { tileMap });
            expect(checkLandViolation(tileMap, td.delivery.x, td.delivery.y, `trader after bridge fall t=${s}`)).toBeNull();
        }
        expect(td.delivery.stayedHome).toBe(true);

        // Boats cannot cross a bridge, only water
        expect(findGroundWay(tileMap, { x: 15.5, y: 5.5 }, { x: 15.5, y: 15.5 }, { kind: "boat" })).not.toBeNull();

        // 2. Ford crossing (TERRAIN.SHORE with height >= 0)
        const fordMap = buildBridgeBankMap({ middleTerrain: TERRAIN.SHORE });
        const fordFoot = findGroundWay(fordMap.tileMap, { x: 10.5, y: 10.5 }, { x: 21.5, y: 10.5 }, { kind: "foot" });
        const fordRoad = findGroundWay(fordMap.tileMap, { x: 10.5, y: 10.5 }, { x: 21.5, y: 10.5 }, { kind: "road-vehicle" });
        const fordBoat = findGroundWay(fordMap.tileMap, { x: 15.5, y: 5.5 }, { x: 15.5, y: 15.5 }, { kind: "boat" });
        expect(fordFoot).not.toBeNull();
        expect(fordRoad).not.toBeNull();
        expect(fordBoat).toBeNull();
    });
});
