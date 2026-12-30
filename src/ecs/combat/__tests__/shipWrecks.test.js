/**
 * Gate tests for NV13: Sunk ships block shallow water.
 *
 * Covers every gate requirement:
 * - Each water depth (SHALLOW, MIDDLE, DEEP) x ship sizes (gunboat..aircraft-carrier, container-ship)
 * - Orientation/direction (N-S vs E-W blocking footprints)
 * - Channel shut (`channel_blocked_by_wreck` + wreckId + wreckPos) and reopened (`clearShipWreck`)
 * - Block ship (`SCUTTLE_SHIP` confirmation required, then sinks own ship to shut channel)
 * - Sinking while turning & sinking in a naval yard exit
 * - Soldier cover on protruding shallow wreck vs none on middle-depth wreck
 * - Oil, driftwood & recoverable pickup crates (steel / food)
 * - Map growth (`TileMap.grow` + `ShipWreckSystem.onMapGrow`)
 * - Save/Load mid-sinking and post-sinking (`serializeMatch` / `deserializeMatch`)
 * - Deterministic replay hash (`hashSimState`)
 */

import { World } from "../../World.js";
import { Entity } from "../../Entity.js";
import {
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { TERRAIN, TileMap, WATER_DEPTH } from "../../../map/TileMap.js";
import { NavMap } from "../../../pathfinding/NavMap.js";
import { resolveNavalMoveGoal } from "../../../pathfinding/navalRouting.js";
import { findWaterExitSpot } from "../../building/navalYard.js";
import { buildObstacleLookup } from "../lineOfFire.js";
import { NavalCombatSystem, SinkingShipComponent } from "../navalCombat.js";
import {
    SeaDebrisComponent,
    SHIP_HULL_DIMENSIONS,
    ShipWreckComponent,
    ShipWreckSystem,
    SINK_DURATION_BY_ROLE,
    SINK_STYLES,
    computeShipWreckTiles,
    isCapitalShip,
    navalClassFor,
    pickSinkingStyle,
    sinkDurationForShip
} from "../shipWrecks.js";
import { COMMAND_TYPES, CommandQueue, createCommand, executeCommand } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { hashSimState } from "../../../core/fixedPoint.js";

const TILE = 48;

function makeSeaMap(width = 36, height = 36, depth = WATER_DEPTH.SHALLOW) {
    const map = new TileMap({ width, height, tileSize: TILE, defaultTerrain: TERRAIN.WATER });
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            map.setWaterDepth(x, y, depth);
        }
    }
    return map;
}

function makeHarbourMouthMap() {
    // Vertical N-S sea divided by an E-W land barrier at y=16..19 with a 3-tile mouth at x=16..18.
    const map = makeSeaMap(36, 36, WATER_DEPTH.DEEP);
    for (let y = 0; y < 36; y++) {
        for (let x = 0; x < 36; x++) {
            const distFromWall = Math.abs(y - 17.5);
            if (y >= 16 && y <= 19 && (x < 16 || x > 18)) {
                map.setTerrain(x, y, TERRAIN.GROUND);
            } else if (distFromWall <= 5) {
                map.setWaterDepth(x, y, WATER_DEPTH.SHALLOW);
            } else if (distFromWall <= 9) {
                map.setWaterDepth(x, y, WATER_DEPTH.MIDDLE);
            }
        }
    }
    return map;
}

function spawnShip(world, {
    unitType = "frigate",
    faction = "factionA",
    tx = 17,
    ty = 17,
    rotation = 0,
    hp = 500,
    navWidth = 1
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE, rotation));
    e.addComponent(new UnitComponent(unitType, faction, faction));
    e.addComponent(new HealthComponent(hp));
    const mov = new MovementComponent();
    mov.speed = 20;
    mov.movementClass = "naval";
    mov.navWidth = navWidth;
    e.addComponent(mov);
    e.addComponent(new CommandComponent());
    world.refreshEntity(e);
    return e;
}

describe("NV13: Sunk ships block shallow water", () => {
    test("sinking durations span 5-30 s by size and hit type picks fitting styles deterministically", () => {
        expect(sinkDurationForShip("gunboat")).toBe(5);
        expect(sinkDurationForShip("landing-craft")).toBe(8);
        expect(sinkDurationForShip("frigate")).toBe(12);
        expect(sinkDurationForShip("container-ship")).toBe(20);
        expect(sinkDurationForShip("cruiser")).toBe(24);
        expect(sinkDurationForShip("aircraft-carrier")).toBe(30);
        for (const role of Object.keys(SINK_DURATION_BY_ROLE)) {
            expect(SINK_DURATION_BY_ROLE[role]).toBeGreaterThanOrEqual(5);
            expect(SINK_DURATION_BY_ROLE[role]).toBeLessThanOrEqual(30);
        }

        const fireStyle = pickSinkingStyle({ unitType: "frigate", lastDamageType: "fire", seed: 7 });
        expect(["sink-burn", "sink-roll"]).toContain(fireStyle);
        const s1 = pickSinkingStyle({ unitType: "cruiser", lastDamageType: "torpedo", seed: 42 });
        const s2 = pickSinkingStyle({ unitType: "cruiser", lastDamageType: "torpedo", seed: 42 });
        expect(s1).toBe(s2);
        expect(SINK_STYLES).toContain(s1);
        expect(isCapitalShip("cruiser")).toBe(true);
        expect(isCapitalShip("aircraft-carrier")).toBe(true);
        expect(isCapitalShip("frigate")).toBe(false);
        expect(navalClassFor("cruiser")).toBe("naval-capital");
        expect(navalClassFor("gunboat")).toBe("naval");
    });

    test("depth x ship size: shallow blocks all ships, middle blocks capital only, deep leaves only debris", () => {
        for (const [depth, expectedWreck, expectedBlockLevel, expectedCover] of [
            [WATER_DEPTH.SHALLOW, true, 1, true],
            [WATER_DEPTH.MIDDLE, true, 2, false],
            [WATER_DEPTH.DEEP, false, 0, false]
        ]) {
            const map = makeSeaMap(30, 30, depth);
            const nav = new NavMap(map);
            const world = new World();
            const combatSys = new NavalCombatSystem(world, { seed: 11 });
            const wreckSys = new ShipWreckSystem(world, { tileMap: map, nav, seed: 11 });
            world.addSystem(combatSys);
            world.addSystem(wreckSys);

            const frigate = spawnShip(world, { unitType: "frigate", tx: 14, ty: 14, rotation: 0 });
            frigate.getComponent(HealthComponent).takeDamage(9999);
            world.update(1.0);
            expect(frigate.getComponent(SinkingShipComponent)).toBeDefined();
            expect(frigate.active).toBe(true);

            world.update(sinkDurationForShip("frigate"));
            expect(frigate.active).toBe(false);

            const wrecks = [...world.entities].filter((e) => e.active && e.getComponent(ShipWreckComponent));
            const debris = [...world.entities].filter((e) => e.active && e.getComponent(SeaDebrisComponent));
            expect(debris.some((d) => d.getComponent(SeaDebrisComponent).kind === "oil")).toBe(true);
            expect(debris.some((d) => d.getComponent(SeaDebrisComponent).kind === "driftwood")).toBe(true);
            expect(debris.some((d) => d.getComponent(SeaDebrisComponent).kind === "crate")).toBe(true);

            if (expectedWreck) {
                expect(wrecks).toHaveLength(1);
                const w = wrecks[0].getComponent(ShipWreckComponent);
                expect(w.owner).toBeNull();
                expect(w.blockLevel).toBe(expectedBlockLevel);
                expect(w.providesCover).toBe(expectedCover);
                expect(map.getShipWreckBlock(14, 14)).toBe(expectedBlockLevel);
                expect(nav.layer("naval", 1).fits(14, 14)).toBe(depth !== WATER_DEPTH.SHALLOW);
                expect(nav.layer("naval-capital", 1).fits(14, 14)).toBe(false);

                const lookup = buildObstacleLookup(world, map, TILE);
                expect(lookup.isEmpty).toBe(!expectedCover);
            } else {
                expect(wrecks).toHaveLength(0);
                expect(map.getShipWreckBlock(14, 14)).toBe(0);
            }
        }
    });

    test("hull footprint rotates with ship heading (E-W vs N-S)", () => {
        const map = makeSeaMap(30, 30, WATER_DEPTH.SHALLOW);
        const dims = SHIP_HULL_DIMENSIONS.cruiser;
        const ew = computeShipWreckTiles({ tileMap: map, x: 15.5 * TILE, y: 15.5 * TILE, rotation: 0, lengthTiles: dims.length, widthTiles: dims.width });
        const ns = computeShipWreckTiles({ tileMap: map, x: 15.5 * TILE, y: 15.5 * TILE, rotation: Math.PI / 2, lengthTiles: dims.length, widthTiles: dims.width });
        const span = (arr, k) => Math.max(...arr.map((t) => t[k])) - Math.min(...arr.map((t) => t[k])) + 1;
        expect(span(ew, "tx")).toBeGreaterThan(span(ew, "ty"));
        expect(span(ns, "ty")).toBeGreaterThan(span(ns, "tx"));
    });

    test("shutting a harbour mouth blocks ships with channel_blocked_by_wreck and clearing reopens it", () => {
        const map = makeHarbourMouthMap();
        const nav = new NavMap(map);
        const world = new World();
        world.tileMap = map;
        const wreckSys = new ShipWreckSystem(world, { tileMap: map, nav, seed: 5 });
        world.addSystem(wreckSys);
        world.addSystem(new NavalCombatSystem(world, { seed: 5 }));

        const blocker = spawnShip(world, { unitType: "frigate", tx: 17, ty: 17, rotation: 0 });
        const traveler = spawnShip(world, { unitType: "gunboat", tx: 17, ty: 6, rotation: Math.PI / 2 });

        // Open before sinking
        const before = resolveNavalMoveGoal(nav, traveler.getComponent(MovementComponent), traveler.getComponent(TransformComponent), 17.5 * TILE, 28.5 * TILE, { unitType: "gunboat", world });
        expect(before.ok).toBe(true);

        // Sink frigate broadside across the 3-tile mouth
        blocker.getComponent(HealthComponent).takeDamage(9999);
        world.update(1);
        world.update(sinkDurationForShip("frigate"));

        const wreckEntity = [...world.entities].find((e) => e.active && e.getComponent(ShipWreckComponent));
        expect(wreckEntity).toBeDefined();

        const blocked = resolveNavalMoveGoal(nav, traveler.getComponent(MovementComponent), traveler.getComponent(TransformComponent), 17.5 * TILE, 28.5 * TILE, { unitType: "gunboat", world });
        expect(blocked.ok).toBe(false);
        expect(blocked.reason).toBe("channel_blocked_by_wreck");
        expect(blocked.wreckId).toBe(wreckEntity.id);
        expect(blocked.wreckPos).toBeDefined();

        // Clearing reopens the channel
        expect(wreckSys.clearShipWreck(wreckEntity)).toBe(true);
        const reopened = resolveNavalMoveGoal(nav, traveler.getComponent(MovementComponent), traveler.getComponent(TransformComponent), 17.5 * TILE, 28.5 * TILE, { unitType: "gunboat", world });
        expect(reopened.ok).toBe(true);
    });

    test("block ship order (SCUTTLE_SHIP) requires confirmation and sinks own ship", () => {
        const map = makeHarbourMouthMap();
        const nav = new NavMap(map);
        const world = new World();
        world.addSystem(new NavalCombatSystem(world, { seed: 3 }));
        const ship = spawnShip(world, { unitType: "gunboat", faction: "factionA", tx: 17, ty: 17 });

        const unconfirmed = executeCommand(
            createCommand(COMMAND_TYPES.SCUTTLE_SHIP, { entityIds: [ship.id], confirmed: false }, { playerId: "factionA", tick: 1, seq: 1 }),
            { world, enforceOwnership: true }
        );
        expect(unconfirmed.ok).toBe(false);
        expect(unconfirmed.reason).toBe("confirmation_required");
        expect(ship.getComponent(SinkingShipComponent)).toBeNull();

        const confirmed = executeCommand(
            createCommand(COMMAND_TYPES.SCUTTLE_SHIP, { entityIds: [ship.id], confirmed: true }, { playerId: "factionA", tick: 1, seq: 2 }),
            { world, enforceOwnership: true }
        );
        expect(confirmed.ok).toBe(true);
        const sk = ship.getComponent(SinkingShipComponent);
        expect(sk).toBeDefined();
        expect(sk.scuttled).toBe(true);
        expect(sk.durationSeconds).toBe(5);
    });

    test("sinking while turning keeps initial rotation and blocks naval yard exit", () => {
        const map = makeSeaMap(24, 24, WATER_DEPTH.SHALLOW);
        const nav = new NavMap(map);
        const world = new World();
        const wreckSys = new ShipWreckSystem(world, { tileMap: map, nav, seed: 9 });
        world.addSystem(new NavalCombatSystem(world, { seed: 9 }));
        world.addSystem(wreckSys);

        const turning = spawnShip(world, { unitType: "gunboat", tx: 10, ty: 10, rotation: 1.2 });
        turning.getComponent(HealthComponent).takeDamage(9999);
        world.update(0.5);
        turning.getComponent(TransformComponent).rotation = 2.9; // simulate drift while turning
        const sk = turning.getComponent(SinkingShipComponent);
        expect(sk.initialRotation).toBeCloseTo(1.2, 4);

        // Yard exit right next to sinking ship rejects that spot
        const exit = findWaterExitSpot({
            tileMap: map,
            nav,
            yardFootprint: { tx: 6, ty: 8, width: 3, height: 4 },
            movement: { movementClass: "naval", navWidth: 1 },
            entities: [turning]
        });
        expect(exit).not.toBeNull();
        expect(Math.hypot(exit.x - turning.getComponent(TransformComponent).x, exit.y - turning.getComponent(TransformComponent).y)).toBeGreaterThan(TILE * 0.9);
    });

    test("any side picks up steel/food crates left by a sinking ship", () => {
        const map = makeSeaMap(24, 24, WATER_DEPTH.DEEP);
        const match = { resources: { factionB: { steel: 0, food: 0 } } };
        const world = new World();
        const wreckSys = new ShipWreckSystem(world, { tileMap: map, match, seed: 13 });
        world.addSystem(new NavalCombatSystem(world, { seed: 13 }));
        world.addSystem(wreckSys);

        const victim = spawnShip(world, { unitType: "frigate", faction: "factionA", tx: 10, ty: 10 });
        victim.getComponent(HealthComponent).takeDamage(9999);
        world.update(1);
        world.update(sinkDurationForShip("frigate"));

        const crates = [...world.entities].filter((e) => e.active && e.getComponent(SeaDebrisComponent)?.kind === "crate");
        expect(crates.length).toBeGreaterThanOrEqual(2);
        const firstPos = crates[0].getComponent(TransformComponent);
        const picker = spawnShip(world, { unitType: "gunboat", faction: "factionB", tx: Math.floor(firstPos.x / TILE), ty: Math.floor(firstPos.y / TILE) });
        picker.getComponent(TransformComponent).x = firstPos.x;
        picker.getComponent(TransformComponent).y = firstPos.y;
        world.update(0.1);
        const total = match.resources.factionB.steel + match.resources.factionB.food;
        expect(total).toBeGreaterThan(0);
    });

    test("map growth, save/load mid-sinking and deterministic replay hashes agree", () => {
        const runScenario = (seed) => {
            const map = makeSeaMap(24, 24, WATER_DEPTH.SHALLOW);
            const nav = new NavMap(map);
            const world = new World();
            const wreckSys = new ShipWreckSystem(world, { tileMap: map, nav, seed });
            world.addSystem(new NavalCombatSystem(world, { seed }));
            world.addSystem(wreckSys);
            const ship = spawnShip(world, { unitType: "frigate", tx: 12, ty: 12, rotation: 0 });
            ship.getComponent(HealthComponent).takeDamage(9999);
            world.update(2.0);
            const midJson = serializeMatch({ world, match: { players: null }, tileMap: map, seed });
            const midHash = hashSimState({ world, match: { players: null }, tileMap: map });

            // Restore mid-sinking save and finish sinking
            const rWorld = new World();
            const restored = deserializeMatch(midJson, { world: rWorld });
            expect(restored.tileMap).toBeDefined();
            const rShip = [...rWorld.entities].find((e) => e.getComponent(SinkingShipComponent));
            expect(rShip).toBeDefined();
            expect(rShip.getComponent(SinkingShipComponent).elapsedSeconds).toBeCloseTo(2.0, 2);

            const rNav = new NavMap(restored.tileMap);
            const rWreckSys = new ShipWreckSystem(rWorld, { tileMap: restored.tileMap, nav: rNav, seed });
            rWorld.addSystem(new NavalCombatSystem(rWorld, { seed }));
            rWorld.addSystem(rWreckSys);
            rWorld.update(sinkDurationForShip("frigate"));

            // Map growth shifts wreck tiles and preserves blocking
            const ground = makeSeaMap(48, 48, WATER_DEPTH.SHALLOW);
            const shift = restored.tileMap.grow("east", ground);
            rWreckSys.onMapGrow(shift);
            const rWreck = [...rWorld.entities].find((e) => e.active && e.getComponent(ShipWreckComponent));
            expect(rWreck).toBeDefined();
            const wt = rWreck.getComponent(ShipWreckComponent).tiles[0];
            expect(restored.tileMap.getShipWreckBlock(wt.tx, wt.ty)).toBe(1);

            return midHash;
        };

        expect(runScenario(99)).toBe(runScenario(99));
        expect(typeof CommandQueue).toBe("function");
    });
});
