/**
 * @jest-environment node
 */

import { World } from "../../ecs/World.js";
import {
    MovementComponent,
    SelectableComponent,
    TransformComponent,
    UnitComponent
} from "../../ecs/Component.js";
import { AircraftComponent } from "../../ecs/air/AirUnits.js";
import { GroundSystem } from "../../ecs/GroundSystem.js";
import { serializeMatch, deserializeMatch } from "../../core/SaveLoad.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { VisibilityGrid } from "../../fog/VisibilityGrid.js";
import { TileMap, TERRAIN } from "../TileMap.js";
import { MOISTURE_MUD_MIN, WET_STEPS, getSoftGroundSpeedMultiplier, getWetStepAt } from "../wetGround.js";
import { addArrivalTracks } from "../tracksAndTrails.js";
import { applyExplosionGroundMark, applyFireGroundMark } from "../shelledAndBurntGround.js";
import {
    GroundSightMemory,
    HARD_RUT_WORN_FLOOR,
    MAX_PIECES_PER_BLOCK,
    TRAIL_WORN_MIN,
    addGroundVisualPiece,
    stepTracksAndTrails
} from "../index.js";

function makeMap(size = 32, biome = "temperate", baseTerrain = TERRAIN.GROUND) {
    return new TileMap({ width: size, height: size, tileSize: 48, biome, baseTerrain });
}

function makeWorldWithGround(map, options = {}) {
    const world = new World();
    world.tileMap = map;
    const gs = new GroundSystem(world, map.ground, { tileMap: map, ...options });
    world.addSystem(gs);
    return { world, gs };
}

function spawnUnit(world, {
    tx,
    ty,
    unitType = "main-tank",
    movementClass = "tracked",
    unitClass = null,
    playerId = "factionA",
    width = 32,
    isHeavy = false,
    aircraft = null
}) {
    const ts = world.tileMap.tileSize || 48;
    const e = world.createEntity();
    const tr = new TransformComponent((tx + 0.5) * ts, (ty + 0.5) * ts);
    const mv = new MovementComponent();
    mv.movementClass = movementClass;
    mv.isMoving = true;
    const u = new UnitComponent(unitType, playerId, 0, playerId);
    if (unitClass) u.unitClass = unitClass;
    u.movementClass = movementClass;
    u.isHeavy = isHeavy;
    const sel = new SelectableComponent();
    sel.width = width;
    e.addComponent(tr);
    e.addComponent(mv);
    e.addComponent(u);
    e.addComponent(sel);
    if (aircraft) {
        e.addComponent(aircraft);
    }
    world.refreshEntity(e);
    return { e, tr, mv, u, sel };
}

function driveUnitAcross(world, tr, x0, y0, x1, y1, steps = 12, dt = 1 / 15) {
    const ts = world.tileMap.tileSize || 48;
    // Register starting position on tick 0 so the first move computes delta properly
    tr.x = (x0 + 0.5) * ts;
    tr.y = (y0 + 0.5) * ts;
    world.update(dt);
    for (let i = 1; i <= steps; i++) {
        const f = i / steps;
        tr.x = ((x0 + (x1 - x0) * f) + 0.5) * ts;
        tr.y = ((y0 + (y1 - y0) * f) + 0.5) * ts;
        world.tick++;
        world.simTimeMs += Math.round(dt * 1000);
        world.update(dt);
    }
}

describe("M23: Vehicle tracks, footprints and worn trails", () => {
    test("counts crossings per tile and emits half-tile visual pieces independent of step rate", () => {
        const fastMap = makeMap(24);
        const slowMap = makeMap(24);
        for (let x = 2; x <= 14; x++) {
            fastMap.ground.setWet(x, 8, MOISTURE_MUD_MIN + 20);
            slowMap.ground.setWet(x, 8, MOISTURE_MUD_MIN + 20);
        }
        const { world: wFast } = makeWorldWithGround(fastMap);
        const { world: wSlow } = makeWorldWithGround(slowMap);

        const uFast = spawnUnit(wFast, { tx: 4, ty: 8, unitType: "main-tank", movementClass: "tracked", width: 34 });
        const uSlow = spawnUnit(wSlow, { tx: 4, ty: 8, unitType: "main-tank", movementClass: "tracked", width: 34 });

        // Same 6-tile path crossed in 6 steps (fast) vs 60 steps (slow)
        driveUnitAcross(wFast, uFast.tr, 4, 8, 10, 8, 6, 0.25);
        driveUnitAcross(wSlow, uSlow.tr, 4, 8, 10, 8, 60, 0.025);

        for (let x = 5; x <= 10; x++) {
            expect(fastMap.ground.getWorn(x, 8)).toBe(slowMap.ground.getWorn(x, 8));
            expect(fastMap.ground.getWorn(x, 8)).toBeGreaterThan(0);
            expect(fastMap.getTrackInfo(x, 8).hasVehicleTrack).toBe(true);
            expect(slowMap.getTrackInfo(x, 8).hasVehicleTrack).toBe(true);
        }

        const fastPieces = fastMap.ground.trackStore.getPiecesForTileRect(fastMap, 0, 0, 24, 24, { nowMs: 0 });
        const slowPieces = slowMap.ground.trackStore.getPiecesForTileRect(slowMap, 0, 0, 24, 24, { nowMs: 0 });
        expect(fastPieces.length).toBe(12); // 6 tiles / 0.5 tile step
        expect(slowPieces.length).toBe(12);
    });

    test("caps 16x16 piece blocks at 1,000 FIFO pieces and records scorch/crater pieces without affecting sim hash", () => {
        const map = makeMap(24);
        const world = new World();
        world.tileMap = map;
        const hashEmpty = map.ground.hash();

        for (let i = 0; i < MAX_PIECES_PER_BLOCK + 50; i++) {
            addGroundVisualPiece(map, {
                x: 4.5 * 48 + (i % 10),
                y: 4.5 * 48,
                direction: 0,
                kind: "tank",
                surface: "mud",
                width: 30,
                timeMs: 1000 + i
            });
        }

        const pieces = map.ground.trackStore.getPiecesForTileRect(map, 0, 0, 16, 16, { nowMs: 2500 });
        expect(pieces.length).toBe(MAX_PIECES_PER_BLOCK);
        // Oldest 50 (timeMs 1000..1049) dropped first
        expect(pieces[0].timeMs).toBe(1050);
        expect(pieces[pieces.length - 1].timeMs).toBe(1000 + MAX_PIECES_PER_BLOCK + 49);
        // Visual pieces alone do not alter gameplay ground hash
        expect(map.ground.hash()).toBe(hashEmpty);

        // Battle overlays record scorch and crater visual pieces
        expect(applyFireGroundMark(map, 6.5 * 48, 6.5 * 48, { radiusTiles: 1.2, intensity: 140, world })).toBeGreaterThan(0);
        expect(applyExplosionGroundMark(map, 10.5 * 48, 6.5 * 48, { damage: 300, radiusTiles: 1.8, world })).toBeGreaterThan(0);
        const allPieces = map.ground.trackStore.getPiecesForTileRect(map, 0, 0, 16, 16, { nowMs: 2500 });
        expect(allPieces.some((p) => p.kind === "scorch")).toBe(true);
        expect(allPieces.some((p) => p.kind === "crater")).toBe(true);
    });

    test("mud: 1 vehicle leaves width-matched tracks immediately; 1 soldier leaves nothing; 10 soldiers leave footprints", () => {
        const map = makeMap(24);
        for (let y = 4; y <= 14; y++) {
            for (let x = 4; x <= 14; x++) {
                map.ground.setWet(x, y, MOISTURE_MUD_MIN + 20);
            }
        }
        const { world } = makeWorldWithGround(map);
        world.simTimeMs = 1000;

        // 1 heavy tank and 1 light jeep
        const tank = spawnUnit(world, { tx: 4, ty: 5, unitType: "main-tank", movementClass: "tracked", playerId: "factionB", width: 34 });
        const light = spawnUnit(world, { tx: 4, ty: 7, unitType: "scout", movementClass: "wheeled", playerId: "factionA", width: 18 });
        driveUnitAcross(world, tank.tr, 4, 5, 8, 5, 8, 0.2);
        driveUnitAcross(world, light.tr, 4, 7, 8, 7, 8, 0.2);

        const tankInfo = map.getTrackInfo(6, 5);
        expect(tankInfo).not.toBeNull();
        expect(tankInfo.hasVehicleTrack).toBe(true);
        expect(tankInfo.side).toBe("factionB");
        expect(tankInfo.lastTimeMs).toBeGreaterThan(1000);
        expect(tankInfo.direction).toBeCloseTo(0, 1);

        const tankPieces = map.ground.trackStore.getPiecesForTileRect(map, 5, 5, 3, 1, { nowMs: world.simTimeMs });
        const lightPieces = map.ground.trackStore.getPiecesForTileRect(map, 5, 7, 3, 1, { nowMs: world.simTimeMs });
        expect(tankPieces[0].width).toBeGreaterThan(lightPieces[0].width);
        expect(tankPieces[0].kind).toBe("tank");
        expect(lightPieces[0].kind).toBe("light");

        // 1 soldier crossing mud row 9 leaves nothing lasting
        const lone = spawnUnit(world, { tx: 4, ty: 9, unitType: "rifle", movementClass: "infantry", unitClass: "infantry", width: 14 });
        driveUnitAcross(world, lone.tr, 4, 9, 8, 9, 8, 0.1);
        expect(map.ground.getWorn(6, 9)).toBe(0);
        expect(map.getTrackInfo(6, 9)).toBeNull();
        expect(map.ground.trackStore.getPiecesForTileRect(map, 5, 9, 3, 1, { nowMs: world.simTimeMs }).length).toBe(0);

        // 9 more soldiers (10 total) crossing row 9 leave lasting footprints
        for (let i = 0; i < 9; i++) {
            const s = spawnUnit(world, { tx: 4, ty: 9, unitType: "rifle", movementClass: "infantry", unitClass: "infantry", width: 14 });
            driveUnitAcross(world, s.tr, 4, 9, 8, 9, 4, 0.1);
        }
        const fpInfo = map.getTrackInfo(6, 9);
        expect(fpInfo).not.toBeNull();
        expect(fpInfo.hasFootprints).toBe(true);
        expect(map.ground.getWorn(6, 9)).toBeGreaterThan(0);
        const fpPieces = map.ground.trackStore.getPiecesForTileRect(map, 5, 9, 3, 1, { nowMs: world.simTimeMs });
        expect(fpPieces.some((p) => p.kind === "footprints")).toBe(true);
    });

    test("sand marks lighter than mud; dry frozen winter snow marks vehicle and lone soldier; snowfall covers sooner", () => {
        const mudMap = makeMap(24, "temperate");
        mudMap.ground.setWet(6, 6, MOISTURE_MUD_MIN + 20);
        const sandMap = makeMap(24, "desert");
        const snowDry = makeMap(24, "winter");
        const snowFall = makeMap(24, "winter");
        snowDry.wetState.frozen = true;
        snowFall.wetState.frozen = true;

        const { world: wMud } = makeWorldWithGround(mudMap);
        const { world: wSand } = makeWorldWithGround(sandMap);
        const { world: wSnowDry } = makeWorldWithGround(snowDry);
        const { world: wSnowFall, gs: gsSnowFall } = makeWorldWithGround(snowFall);

        const mTank = spawnUnit(wMud, { tx: 4, ty: 6, unitType: "main-tank", movementClass: "tracked" });
        const sTank = spawnUnit(wSand, { tx: 4, ty: 6, unitType: "main-tank", movementClass: "tracked" });
        const wTankA = spawnUnit(wSnowDry, { tx: 4, ty: 6, unitType: "main-tank", movementClass: "tracked" });
        const wTankB = spawnUnit(wSnowFall, { tx: 4, ty: 6, unitType: "main-tank", movementClass: "tracked" });
        const wSoldier = spawnUnit(wSnowDry, { tx: 4, ty: 8, unitType: "rifle", movementClass: "infantry", unitClass: "infantry", width: 14 });
        const sLone = spawnUnit(wSand, { tx: 4, ty: 8, unitType: "rifle", movementClass: "infantry", unitClass: "infantry", width: 14 });

        driveUnitAcross(wMud, mTank.tr, 4, 6, 8, 6, 8, 0.1);
        driveUnitAcross(wSand, sTank.tr, 4, 6, 8, 6, 8, 0.1);
        driveUnitAcross(wSand, sLone.tr, 4, 8, 8, 8, 8, 0.1);
        driveUnitAcross(wSnowDry, wTankA.tr, 4, 6, 8, 6, 8, 0.1);
        driveUnitAcross(wSnowDry, wSoldier.tr, 4, 8, 8, 8, 8, 0.1);
        driveUnitAcross(wSnowFall, wTankB.tr, 4, 6, 8, 6, 8, 0.1);

        // Sand marks vehicles immediately but lighter than mud; lone soldier in sand leaves nothing
        expect(sandMap.ground.getWorn(6, 6)).toBeGreaterThan(0);
        expect(sandMap.ground.getWorn(6, 6)).toBeLessThan(mudMap.ground.getWorn(6, 6));
        expect(sandMap.ground.getWorn(6, 8)).toBe(0);

        // Dry frozen winter snow marks BOTH vehicle and lone soldier immediately with wet === 0
        expect(snowDry.ground.getWet(6, 6)).toBe(0);
        expect(snowDry.ground.getWorn(6, 6)).toBeGreaterThan(0);
        expect(snowDry.getTrackInfo(6, 6).hasVehicleTrack).toBe(true);
        expect(snowDry.ground.getWorn(6, 8)).toBeGreaterThan(0);
        expect(snowDry.getTrackInfo(6, 8).hasFootprints).toBe(true);
        expect(snowDry.ground.trackStore.getPiecesForTileRect(snowDry, 5, 8, 3, 1, { nowMs: wSnowDry.simTimeMs }).length).toBeGreaterThan(0);

        // Falling snow covers snow tracks significantly sooner than clear winter air
        const beforeDry = snowDry.ground.getWorn(6, 6);
        wSnowDry.simTimeMs += 60000;
        wSnowFall.simTimeMs += 60000;
        stepTracksAndTrails(snowDry, 60, { snowAmount: 0, stepSeq: 64, nowMs: wSnowDry.simTimeMs, maxBlocks: 16 });
        gsSnowFall.applySnow(1.0, 60);
        expect(snowDry.ground.getWorn(6, 6)).toBeLessThan(beforeDry);
        expect(snowFall.ground.getWorn(6, 6)).toBeLessThan(snowDry.ground.getWorn(6, 6));
    });

    test("grass heavy pass, bare trail wear, rain trail-to-mud first, dried hard ruts, and zero speed boost", () => {
        const map = makeMap(24, "temperate");
        const { world, gs } = makeWorldWithGround(map);
        world.simTimeMs = 1000;

        // 1 light vehicle on dry grass leaves no mark on 1 pass; 1 heavy vehicle presses grass flat immediately
        const light = spawnUnit(world, { tx: 4, ty: 4, unitType: "scout", movementClass: "wheeled", width: 20 });
        const heavy = spawnUnit(world, { tx: 4, ty: 6, unitType: "main-tank", movementClass: "tracked", width: 34 });
        driveUnitAcross(world, light.tr, 4, 4, 8, 4, 8, 0.1);
        driveUnitAcross(world, heavy.tr, 4, 6, 8, 6, 8, 0.1);
        expect(map.ground.getWorn(6, 4)).toBe(0);
        expect(map.ground.getWorn(6, 6)).toBeGreaterThan(0);

        // Repeated trips by mine trucks wear a bare trail (no speed boost when dry)
        const truck = spawnUnit(world, { tx: 4, ty: 10, unitType: "mine-truck", movementClass: "wheeled", width: 30, isHeavy: true });
        for (let pass = 0; pass < 6; pass++) {
            const fromX = pass % 2 === 0 ? 4 : 9;
            const toX = pass % 2 === 0 ? 9 : 4;
            driveUnitAcross(world, truck.tr, fromX, 10, toX, 10, 6, 0.1);
        }
        expect(map.ground.getWorn(6, 10)).toBeGreaterThanOrEqual(TRAIL_WORN_MIN);
        expect(map.isWornTrail(6, 10)).toBe(true);
        expect(getSoftGroundSpeedMultiplier(map, 6, 10, "wheeled")).toBe(1);
        expect(getSoftGroundSpeedMultiplier(map, 6, 10, "tracked")).toBe(1);

        // Under rain, worn trail turns to mud before adjacent unworn grass (6, 12)
        world.simTimeMs += 5000;
        gs.applyRain(1.0, 12);
        expect(getWetStepAt(map, 6, 10)).toBe(WET_STEPS.MUD);
        expect(getWetStepAt(map, 6, 12)).toBeLessThan(WET_STEPS.MUD);

        // Dried mud ruts harden and hold worn >= HARD_RUT_WORN_FLOOR past normal 5m track fade until next rain
        map.ground.setWet(6, 15, MOISTURE_MUD_MIN + 20);
        const rutTank = spawnUnit(world, { tx: 4, ty: 15, unitType: "main-tank", movementClass: "tracked", width: 34 });
        driveUnitAcross(world, rutTank.tr, 4, 15, 8, 15, 6, 0.1);
        // Dry the mud without rain
        map.ground.setWet(6, 15, 40);
        world.simTimeMs += 5000;
        stepTracksAndTrails(map, 10, { rainAmount: 0, stepSeq: 64, nowMs: world.simTimeMs, maxBlocks: 16 });
        expect(map.getTrackInfo(6, 15).hardDriedRuts).toBe(true);
        for (let t = 0; t < 40; t++) {
            world.simTimeMs += 10000;
            stepTracksAndTrails(map, 10, { rainAmount: 0, stepSeq: t + 1, nowMs: world.simTimeMs, maxBlocks: 16 });
        }
        expect(map.ground.getWorn(6, 15)).toBeGreaterThanOrEqual(HARD_RUT_WORN_FLOOR);

        // Once rain returns, hard ruts soften and clear flag
        map.ground.setWet(6, 15, 160);
        stepTracksAndTrails(map, 5, { rainAmount: 1.0, stepSeq: 128, nowMs: world.simTimeMs, maxBlocks: 16 });
        expect(map.getTrackInfo(6, 15).hardDriedRuts).toBe(false);
    });

    test("fades tracks (~5m) and trails (~10m), rain washes footprints, and excludes air/ships/roads/bridges/cliffs/water", () => {
        const map = makeMap(24, "temperate");
        map.ground.setWet(6, 4, MOISTURE_MUD_MIN + 20); // single track
        map.ground.setWet(6, 8, MOISTURE_MUD_MIN + 20); // footprint tile
        map.setTerrain(6, 12, TERRAIN.ROAD);
        map.setTerrain(7, 12, TERRAIN.BRIDGE);
        map.setTerrain(8, 12, TERRAIN.CLIFF);
        map.setTerrain(9, 12, TERRAIN.WATER);

        const { world } = makeWorldWithGround(map);
        world.simTimeMs = 1000;

        // Track on mud
        const tank = spawnUnit(world, { tx: 4, ty: 4, unitType: "main-tank", movementClass: "tracked" });
        driveUnitAcross(world, tank.tr, 4, 4, 8, 4, 6, 0.1);
        // Worn trail on grass (6, 6)
        map.ground.setWorn(6, 6, 180);
        // 10 soldiers leaving footprints on mud (6, 8)
        for (let i = 0; i < 10; i++) {
            const s = spawnUnit(world, { tx: 4, ty: 8, unitType: "rifle", movementClass: "infantry", unitClass: "infantry", width: 14 });
            driveUnitAcross(world, s.tr, 4, 8, 8, 8, 4, 0.1);
        }
        // Tank driving over road, bridge, cliff, water leaves zero marks
        const badTank = spawnUnit(world, { tx: 5, ty: 12, unitType: "main-tank", movementClass: "tracked" });
        driveUnitAcross(world, badTank.tr, 5, 12, 10, 12, 10, 0.1);
        for (const x of [6, 7, 8, 9]) {
            expect(map.ground.getWorn(x, 12)).toBe(0);
            expect(map.getTrackInfo(x, 12)).toBeNull();
        }
        // Aircraft & ship leave nothing even over mud
        const air = spawnUnit(world, {
            tx: 4,
            ty: 14,
            unitType: "fighter",
            movementClass: "air",
            unitClass: "air",
            aircraft: new AircraftComponent("orca")
        });
        const ship = spawnUnit(world, { tx: 4, ty: 15, unitType: "gunboat", movementClass: "ship", unitClass: "naval" });
        map.ground.setWet(6, 14, MOISTURE_MUD_MIN + 20);
        map.ground.setWet(6, 15, MOISTURE_MUD_MIN + 20);
        driveUnitAcross(world, air.tr, 4, 14, 8, 14, 8, 0.1);
        driveUnitAcross(world, ship.tr, 4, 15, 8, 15, 8, 0.1);
        expect(map.ground.getWorn(6, 14)).toBe(0);
        expect(map.ground.getWorn(6, 15)).toBe(0);

        // Rain washes footprints away quickly (~30s) while keeping vehicle tracks/trails
        const trailBeforeRain = map.ground.getWorn(6, 6);
        for (let t = 0; t < 3; t++) {
            world.simTimeMs += 12000;
            stepTracksAndTrails(map, 12, { rainAmount: 1.0, stepSeq: t + 1, nowMs: world.simTimeMs, maxBlocks: 16 });
        }
        expect(map.ground.getWorn(6, 8)).toBe(0);
        expect(map.ground.trackStore.getPiecesForTileRect(map, 6, 8, 1, 1, { nowMs: world.simTimeMs }).length).toBe(0);
        expect(map.ground.getWorn(6, 4)).toBeGreaterThan(0);
        expect(map.ground.getWorn(6, 6)).toBeLessThanOrEqual(trailBeforeRain);

        // After ~340s dry, single track fades to 0 while trail still remains
        for (let t = 0; t < 34; t++) {
            world.simTimeMs += 10000;
            stepTracksAndTrails(map, 10, { rainAmount: 0, stepSeq: t + 1, nowMs: world.simTimeMs, maxBlocks: 16 });
        }
        expect(map.ground.getWorn(6, 4)).toBe(0);
        expect(map.ground.getWorn(6, 6)).toBeGreaterThan(0);

        // After another ~360s (~11.5 min total), unused trail fades to 0
        for (let t = 0; t < 36; t++) {
            world.simTimeMs += 10000;
            stepTracksAndTrails(map, 10, { rainAmount: 0, stepSeq: t + 1, nowMs: world.simTimeMs, maxBlocks: 16 });
        }
        expect(map.ground.getWorn(6, 6)).toBe(0);
    });

    test("fog of war hides unseen enemy tracks, reveals on scout, and remembers last seen snapshot", () => {
        const map = makeMap(24, "temperate");
        map.ground.setWet(10, 10, MOISTURE_MUD_MIN + 20);
        const { world } = makeWorldWithGround(map);
        const vis = new VisibilityGrid(24, 24);
        const sight = new GroundSightMemory(24, 24);

        // Enemy tank crosses (10, 10) while tile is completely unexplored
        world.simTimeMs = 1000;
        const enemy = spawnUnit(world, { tx: 8, ty: 10, unitType: "main-tank", movementClass: "tracked", playerId: "factionB" });
        driveUnitAcross(world, enemy.tr, 8, 10, 12, 10, 8, 0.1);
        const actualWorn = map.ground.getWorn(10, 10);
        expect(actualWorn).toBeGreaterThan(0);

        sight.sync(map, vis, ["factionA"], world.simTimeMs);
        expect(sight.getPerceivedWorn(map, 10, 10)).toBe(0);
        expect(map.ground.trackStore.getPiecesForTileRect(map, 9, 10, 3, 1, { nowMs: world.simTimeMs, sightMemory: sight }).length).toBe(0);

        // Scout arrives and sees (10, 10)
        vis.addSource("scout-1", "factionA", 10, 10, 4);
        world.simTimeMs += 500;
        sight.sync(map, vis, ["factionA"], world.simTimeMs);
        expect(sight.getPerceivedWorn(map, 10, 10)).toBe(actualWorn);
        const scoutedPieces = map.ground.trackStore.getPiecesForTileRect(map, 9, 10, 3, 1, { nowMs: world.simTimeMs, sightMemory: sight });
        expect(scoutedPieces.length).toBeGreaterThan(0);

        // Scout leaves; snapshot remains as last seen, and new enemy crossing stays hidden
        vis.removeSource("scout-1");
        world.simTimeMs += 1000;
        driveUnitAcross(world, enemy.tr, 12, 10, 8, 10, 8, 0.1);
        expect(map.ground.getWorn(10, 10)).toBeGreaterThan(actualWorn);
        sight.sync(map, vis, ["factionA"], world.simTimeMs, { force: true });
        expect(sight.getPerceivedWorn(map, 10, 10)).toBe(actualWorn);
        const rememberedPieces = map.ground.trackStore.getPiecesForTileRect(map, 9, 10, 3, 1, { nowMs: world.simTimeMs, sightMemory: sight });
        expect(rememberedPieces.length).toBe(scoutedPieces.length);

        // Re-scouting reveals the new worn value and pieces
        vis.addSource("scout-1", "factionA", 10, 10, 4);
        world.simTimeMs += 500;
        sight.sync(map, vis, ["factionA"], world.simTimeMs);
        expect(sight.getPerceivedWorn(map, 10, 10)).toBe(map.ground.getWorn(10, 10));
        expect(map.ground.trackStore.getPiecesForTileRect(map, 9, 10, 3, 1, { nowMs: world.simTimeMs, sightMemory: sight }).length).toBeGreaterThan(rememberedPieces.length);
    });

    test("SaveLoad round-trip preserves worn, crossings, visual pieces, and deterministic sim hashes", () => {
        const map = makeMap(24, "temperate");
        map.ground.setWet(6, 6, MOISTURE_MUD_MIN + 20);
        map.ground.setWet(7, 6, MOISTURE_MUD_MIN + 20);
        const { world } = makeWorldWithGround(map);
        world.simTimeMs = 2000;

        const tank = spawnUnit(world, { tx: 4, ty: 6, unitType: "main-tank", movementClass: "tracked", playerId: "factionB" });
        driveUnitAcross(world, tank.tr, 4, 6, 8, 6, 8, 0.1);

        const raw = serializeMatch({ world, seed: 42, tileMap: map });
        const freshWorld = new World();
        const restored = deserializeMatch(raw, { world: freshWorld });
        const rMap = restored.tileMap;
        freshWorld.tileMap = rMap;
        freshWorld.addSystem(new GroundSystem(freshWorld, rMap.ground, { tileMap: rMap }));

        expect(rMap.ground.getWorn(6, 6)).toBe(map.ground.getWorn(6, 6));
        expect(rMap.getTrackInfo(6, 6)).toEqual(map.getTrackInfo(6, 6));
        expect(rMap.ground.trackStore.getPiecesForTileRect(rMap, 0, 0, 24, 24, { nowMs: freshWorld.simTimeMs }).length)
            .toBe(map.ground.trackStore.getPiecesForTileRect(map, 0, 0, 24, 24, { nowMs: world.simTimeMs }).length);

        const expectedHashes = [];
        const actualHashes = [];
        for (let i = 0; i < 40; i++) {
            world.tick++;
            world.simTimeMs += 67;
            world.update(1 / 15);
            expectedHashes.push(hashSimState(world));

            freshWorld.tick++;
            freshWorld.simTimeMs += 67;
            freshWorld.update(1 / 15);
            actualHashes.push(hashSimState(freshWorld));
        }
        expect(actualHashes).toEqual(expectedHashes);
    });

    test("GroundSightMemory.sync skips dirtying untouched clean tiles on first reveal, but dirties tracked tiles", () => {
        const map = makeMap(24, "temperate");
        const vis = new VisibilityGrid(24, 24);
        const sight = new GroundSightMemory(24, 24);

        // Reveal clean ground with zero worn/track pieces -> must NOT dirty GroundState
        vis.addSource("scout-1", "factionA", 6, 6, 3);
        const dirtyClean = sight.sync(map, vis, ["factionA"], 1000);
        expect(dirtyClean).toBe(false);
        expect(map.ground.hasDirtyTiles()).toBe(false);

        // Enemy leaves tracks on an unrevealed tile -> revealing it MUST dirty GroundState
        map.ground.setWorn(18, 18, 80);
        map.ground.consumeDirtyTiles(() => {});
        vis.addSource("scout-2", "factionA", 18, 18, 2);
        const dirtyTracked = sight.sync(map, vis, ["factionA"], 1500);
        expect(dirtyTracked).toBe(true);
        expect(map.ground.hasDirtyTiles()).toBe(true);
    });

    test("vehicles that stand ready have a few tiles of their own track behind them, and no tile is worn by it (M105)", () => {
        const map = makeMap(24);
        const { world } = makeWorldWithGround(map);
        const before = map.ground.hash();
        const truck = spawnUnit(world, { tx: 12, ty: 8, unitType: "main-tank", movementClass: "tracked", width: 34 });
        expect(addArrivalTracks(map, truck.e)).toBe(8);
        const pieces = map.ground.trackStore.getPiecesForTileRect(map, 0, 0, 24, 24, { nowMs: 50 });
        expect(pieces).toHaveLength(8);
        expect(pieces.every(({ x }) => x < 12.5 * 48)).toBe(true);
        expect(map.ground.getWorn(10, 8)).toBe(0);
        expect(map.ground.hash()).toBe(before);
    });
});
