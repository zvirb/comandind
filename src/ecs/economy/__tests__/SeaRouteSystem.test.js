/** @jest-environment node */
import fs from "fs";
import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { createMatchState } from "../../../game/matchState.js";
import { setLineMaterialTarget } from "../../../game/lineOrders.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { TileMap } from "../../../map/TileMap.js";
import { validateGameData } from "../../../data/dataValidation.js";
import {
    CRAFT_STATES,
    SeaRouteSystem,
    UNLOAD_KINDS,
    computeRouteInTransit,
    computeSafeSeaWaypoint,
    createSeaRoute,
    estimateSeaRouteThroughput,
    resolveSeaRouteRules,
    selectMixedSeaCargo
} from "../SeaRouteSystem.js";

const TILE = 48;

function loadRawData() {
    return {
        rules: JSON.parse(fs.readFileSync("public/assets/data/rules.json", "utf8")),
        units: JSON.parse(fs.readFileSync("public/assets/data/units.json", "utf8")),
        buildings: JSON.parse(fs.readFileSync("public/assets/data/buildings.json", "utf8")),
        weapons: JSON.parse(fs.readFileSync("public/assets/data/weapons.json", "utf8")),
        warheads: JSON.parse(fs.readFileSync("public/assets/data/warheads.json", "utf8")),
        armour: JSON.parse(fs.readFileSync("public/assets/data/armour.json", "utf8")),
        factions: JSON.parse(fs.readFileSync("public/assets/data/factions.json", "utf8"))
    };
}

function makeShip(world, { type = "landing-craft", side = "factionA", x = 100, y = 100, hp = 500, speed = 140 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new UnitComponent(type, side, 700, side, side, 0));
    e.addComponent(new HealthComponent(hp));
    const move = new MovementComponent();
    move.speed = speed;
    move.movementClass = "naval";
    e.addComponent(move);
    world.refreshEntity(e);
    return e;
}

function makeBase(world, { type = "supply-dump", side = "factionA", x = 1000, y = 100 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new BuildingComponent(type, side, 400, side, side, 0));
    e.addComponent(new HealthComponent(400));
    world.refreshEntity(e);
    return e;
}

describe("EC74 Sea route: landing craft supplying a beach", () => {
    test("rules.json seaRoute passes full schema validation", () => {
        const raw = loadRawData();
        const errors = validateGameData(raw).filter((e) => e.file === "rules.json");
        expect(errors).toEqual([]);
        const rules = resolveSeaRouteRules(raw.rules);
        expect(rules).toMatchObject({
            craftCapacity: 24,
            beachUnloadSeconds: 30,
            pierUnloadSeconds: 10,
            towedHarbourUnloadSeconds: 10,
            crateFloatSeconds: 120
        });
    });

    test("selectMixedSeaCargo prioritizes build shortages, counts inTransit, respects leaveAtLeast and keep marks", () => {
        const route = createSeaRoute({ fromId: 1, toId: 2, fromPos: { x: 0, y: 0 }, toPos: { x: 500, y: 0 }, craftIds: [10] });
        const order = {
            mode: "auto",
            stopped: ["food"],
            targets: {
                diesel: { to: "b", keep: 40, leaveAtLeast: 10 },
                steel: { to: "b", keep: 20, leaveAtLeast: 0 },
                food: { to: "b", keep: 20, leaveAtLeast: 0 }
            }
        };
        const cargo = selectMixedSeaCargo(
            route,
            order,
            { diesel: 30, steel: 100, food: 100 },
            { diesel: 10, steel: 2, food: 0 },
            { diesel: 15 },
            24,
            { buildShortages: ["steel"] }
        );
        // Steel prioritized first (deficit 18); diesel capped by min(remaining=6, deficit=40-10-15=15, avail=30-10=20) => 6; food stopped.
        expect(cargo).toEqual({ steel: 18, diesel: 6 });

        // Once inTransit + stock reaches keep mark, nothing more is sent.
        const none = selectMixedSeaCargo(route, order, { diesel: 100, steel: 100 }, { diesel: 20, steel: 10 }, { diesel: 20, steel: 10 }, 24);
        expect(none).toEqual({});
    });

    test("runs full multi-craft route with in-transit tracking, 30s beach / 10s pier unload, and keeps marks", () => {
        Entity.nextId = 1;
        const world = new World();
        const match = createMatchState({ factionA: { credits: 1000 } });
        const home = makeBase(world, { type: "hq", x: 100, y: 100 });
        const dump = makeBase(world, { type: "supply-dump", x: 1000, y: 100 });
        const craft1 = makeShip(world, { x: 100, y: 100 });
        const craft2 = makeShip(world, { x: 100, y: 100 });

        const stocks = {
            [home.id]: { diesel: 100 },
            [dump.id]: { diesel: 0 }
        };
        setLineMaterialTarget(match, "factionA", { kind: "sea", from: home.id, to: dump.id }, "diesel", { to: "b", keep: 40, leaveAtLeast: 10 });

        const route = createSeaRoute({
            side: "factionA",
            fromId: home.id,
            toId: dump.id,
            fromPos: { x: 100, y: 100 },
            toPos: { x: 1000, y: 100 },
            unloadKind: UNLOAD_KINDS.BEACH,
            craftIds: [craft1.id, craft2.id]
        });

        const sys = new SeaRouteSystem(world, {
            match,
            getStocks: (id) => stocks[id],
            removeStock: (id, _s, res, amt) => { stocks[id][res] -= amt; },
            addStock: (id, _s, res, amt) => { stocks[id][res] = (stocks[id][res] || 0) + amt; }
        });
        sys.addRoute(route);

        sys.update(1);
        // craft1 takes 24; craft2 only takes 16 (total 40 == keep mark, never oversent!).
        expect(route.craftState[craft1.id].cargo.diesel).toBe(24);
        expect(route.craftState[craft2.id].cargo.diesel).toBe(16);
        expect(computeRouteInTransit(route).diesel).toBe(40);

        // Move craft1 to dump; beach unload takes 30s (not done at 10s, done at 30s).
        craft1.getComponent(TransformComponent).x = 1000;
        sys.update(1);
        expect(route.craftState[craft1.id].state).toBe(CRAFT_STATES.UNLOADING);
        sys.update(10);
        expect(stocks[dump.id].diesel).toBe(0);
        sys.update(20);
        expect(stocks[dump.id].diesel).toBe(24);
        expect(route.craftState[craft1.id].state).toBe(CRAFT_STATES.RETURNING);

        // Pier unload completes in 10s.
        route.unloadKind = UNLOAD_KINDS.PIER;
        craft2.getComponent(TransformComponent).x = 1000;
        sys.update(1);
        sys.update(10);
        expect(stocks[dump.id].diesel).toBe(40);
    });

    test("handles beach under fire, destination lost return, convoy waiting, danger avoidance, crates, no craft left, and SaveLoad", () => {
        Entity.nextId = 1;
        const world = new World();
        const tileMap = new TileMap({ width: 32, height: 32, tileSize: TILE });
        const match = createMatchState({ factionA: { credits: 1000 } });
        const warnings = [];
        const home = makeBase(world, { type: "hq", x: 100, y: 100 });
        const dump = makeBase(world, { type: "supply-dump", x: 1000, y: 100 });
        const c1 = makeShip(world, { x: 100, y: 100 });
        const c2 = makeShip(world, { x: 500, y: 100 });
        const escort = makeShip(world, { type: "gunboat", x: 100, y: 140 });
        const salvage = makeShip(world, { type: "frigate", x: 400, y: 100 });

        const stocks = {
            [home.id]: { diesel: 100 },
            [dump.id]: { diesel: 0 },
            salvage: { diesel: 0 }
        };
        setLineMaterialTarget(match, "factionA", { kind: "sea", from: home.id, to: dump.id }, "diesel", { to: "b", keep: 60 });

        const route = createSeaRoute({
            side: "factionA",
            fromId: home.id,
            toId: dump.id,
            fromPos: { x: 100, y: 100 },
            toPos: { x: 1000, y: 100 },
            craftIds: [c1.id, c2.id],
            escortIds: [escort.id],
            convoyMode: true
        });
        const sys = new SeaRouteSystem(world, {
            match,
            getStocks: (id) => stocks[id],
            removeStock: (id, _s, res, amt) => { stocks[id][res] -= amt; },
            addStock: (id, _s, res, amt) => { stocks[id][res] = (stocks[id][res] || 0) + amt; },
            onWarning: (w) => warnings.push(w)
        });
        sys.addRoute(route);

        // Convoy: c1 loads at home and waits for c2 still en route.
        sys.update(1);
        expect(route.craftState[c1.id].state).toBe(CRAFT_STATES.CONVOY_WAIT);
        expect(route.craftState[c2.id].state).toBe(CRAFT_STATES.LOADING);

        // Once c2 arrives and loads, both sail together.
        c2.getComponent(TransformComponent).x = 100;
        sys.update(1);
        sys.update(1);
        expect(route.craftState[c1.id].state).toBe(CRAFT_STATES.SAILING_TO);
        expect(route.craftState[c2.id].state).toBe(CRAFT_STATES.SAILING_TO);

        // Beach under fire holds craft outside range and warns.
        route.beachUnderFire = true;
        c1.getComponent(TransformComponent).x = 850;
        sys.update(1);
        expect(route.craftState[c1.id].state).toBe(CRAFT_STATES.WAITING_UNDER_FIRE);
        expect(route.waitingUnderFire).toBe(true);
        expect(warnings.some((w) => w.kind === "beach_under_fire")).toBe(true);

        // Sinking loaded c1 records a danger zone and drops floating crates; salvage ship picks them up.
        c1.getComponent(TransformComponent).x = 420;
        c1.getComponent(HealthComponent).isDead = true;
        c1.active = false;
        sys.update(1);
        expect(route.dangerZones).toHaveLength(1);
        const safeWp = computeSafeSeaWaypoint({ x: 100, y: 100 }, { x: 1000, y: 100 }, route.dangerZones, 200);
        expect(Math.abs(safeWp.y - 100)).toBeGreaterThan(50);
        // Next tick salvage ship picks up the floating crate.
        expect(match.floatingCrates).toHaveLength(1);
        sys.update(1);
        expect(match.floatingCrates).toHaveLength(0);
        expect(stocks.salvage.diesel).toBe(24);

        // Floating crate expires after 120s when no ship is nearby.
        salvage.active = false;
        sys.spawnFloatingCrate(2000, 2000, { steel: 5 });
        expect(match.floatingCrates).toHaveLength(1);
        sys.update(121);
        expect(match.floatingCrates).toHaveLength(0);

        // Destination lost with goods under way returns cargo safely home.
        c2.getComponent(TransformComponent).x = 600;
        dump.active = false;
        route.beachUnderFire = false;
        const homeBefore = stocks[home.id].diesel;
        sys.update(1);
        expect(route.destinationLost).toBe(true);
        expect(route.craftState[c2.id].returningWithCargo).toBe(true);
        c2.getComponent(TransformComponent).x = 100;
        sys.update(1);
        expect(stocks[home.id].diesel).toBe(homeBefore + 24);

        // SaveLoad preserves route state cleanly.
        const saved = serializeMatch({ world, match, tileMap });
        const restored = deserializeMatch(saved, { world: new World() });
        expect(restored.match.seaRoutes).toHaveLength(1);
        expect(restored.match.seaRoutes[0].dangerZones).toHaveLength(1);

        // No craft left sets status cleanly without throwing.
        c2.getComponent(HealthComponent).isDead = true;
        c2.active = false;
        sys.update(1);
        expect(route.status).toBe("no_craft");
    });

    test("throughput table covers 60, 120, 200 tiles x 1, 2, 4 craft x beach, pier, towed harbour", () => {
        const distances = [60, 120, 200];
        const craftCounts = [1, 2, 4];
        const kinds = [UNLOAD_KINDS.BEACH, UNLOAD_KINDS.PIER, UNLOAD_KINDS.TOWED_HARBOUR];
        const rows = [];
        for (const distanceTiles of distances) {
            for (const craftCount of craftCounts) {
                for (const unloadKind of kinds) {
                    const row = estimateSeaRouteThroughput({ distanceTiles, craftCount, unloadKind });
                    rows.push(row);
                    expect(row.totalGoodsPerMinute).toBeGreaterThan(0);
                }
            }
        }
        expect(rows).toHaveLength(27);
        const baseline120 = estimateSeaRouteThroughput({ distanceTiles: 120, craftCount: 1, unloadKind: UNLOAD_KINDS.BEACH });
        expect(baseline120.goodsPerMinutePerCraft).toBeGreaterThan(3.5);
        expect(baseline120.goodsPerMinutePerCraft).toBeLessThan(5.5);
        const pier120 = estimateSeaRouteThroughput({ distanceTiles: 120, craftCount: 1, unloadKind: UNLOAD_KINDS.PIER });
        expect(pier120.goodsPerMinutePerCraft).toBeGreaterThan(baseline120.goodsPerMinutePerCraft);
    });
});
