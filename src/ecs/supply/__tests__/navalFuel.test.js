/**
 * @jest-environment node
 *
 * Tests for NV18: ship fuel data in units.json (~4 crossings of 120 tiles),
 * Geneva efficiency, refuelling at naval-yard/pier/towed-harbour (plus free
 * 0.25x emergency trickle), low-fuel auto-return vs warning, empty-tank
 * drifting at 0.1x speed while armed, towing, and SaveLoad round-trip.
 */

import fs from "fs";
import path from "path";
import {
    BuildingComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    World
} from "../../index.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { createResourcePool } from "../../../game/resources.js";
import { FuelComponent } from "../fuel.js";
import {
    SHIP_DRIFT_SPEED_FACTOR,
    SHIP_REFUEL_BUILDINGS,
    refuelShipAtHarbour,
    stepNavalFuel,
    towStrandedShip
} from "../navalFuel.js";

const DATA_DIR = path.resolve(__dirname, "../../../../public/assets/data");
const UNITS = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "units.json"), "utf8"));
const RULES = {
    fuel: { factionA: "diesel", factionB: "diesel", factionC: "diesel" },
    fuelEfficiency: { factionA: 1, factionB: 1, factionC: 1.25 },
    emergencyShare: 0.25
};

function makeShip(world, unitId, faction = "factionA", x = 0, y = 0) {
    const def = UNITS[unitId];
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new UnitComponent(unitId, faction, 0, faction));
    e.addComponent(new HealthComponent(def.health, def.armour));
    const move = new MovementComponent(60);
    move.movementClass = "naval";
    e.addComponent(move);
    e.addComponent(new CommandComponent());
    e.addComponent(new FuelComponent(def.fuel));
    world.refreshEntity(e);
    return e;
}

function makeHarbour(world, buildingType, faction = "factionA", x = 0, y = 0) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    const b = new BuildingComponent(buildingType, faction, 0, faction);
    b.isDropoff = true;
    e.addComponent(b);
    e.addComponent(new HealthComponent(1000));
    world.refreshEntity(e);
    return e;
}

function makeMatch(diesel = 100) {
    const pool = createResourcePool({ diesel });
    return {
        resources: { factionA: pool, factionB: createResourcePool() },
        bases: { factionA: [], factionB: [] },
        players: [{ id: "factionA", faction: "factionA", team: "1" }]
    };
}

describe("NV18 Ships have a tank", () => {
    test("all 6 naval ships carry fuel for ~4 crossings of 120 tiles", () => {
        for (const id of ["gunboat", "landing-craft", "frigate", "cruiser", "aircraft-carrier", "container-ship"]) {
            expect(UNITS[id].fuel).toBeDefined();
            expect(UNITS[id].fuel.range).toBeGreaterThanOrEqual(480);
            expect(UNITS[id].fuel.tank).toBeGreaterThan(0);
        }
        expect(UNITS["container-ship"].fuel.shots).toBeUndefined();
    });

    test("refuels at naval-yard, pier, and towed-harbour; empty base gives 0.25x free trickle", () => {
        for (const buildingType of SHIP_REFUEL_BUILDINGS) {
            const world = new World();
            const ship = makeShip(world, "gunboat");
            const harbour = makeHarbour(world, buildingType);
            const fuel = ship.getComponent(FuelComponent);
            fuel.amount = 100;

            const rich = refuelShipAtHarbour({ ship, harbour, match: makeMatch(100), rules: RULES, deltaTime: 1 });
            expect(rich.freeEmergency).toBe(false);
            expect(rich.refueled).toBeGreaterThan(0);

            fuel.amount = 100;
            const dry = refuelShipAtHarbour({ ship, harbour, match: makeMatch(0), rules: RULES, deltaTime: 1 });
            expect(dry.freeEmergency).toBe(true);
            expect(dry.refueled).toBeCloseTo(rich.refueled * 0.25, 4);
        }
    });

    test("idle low-fuel ship returns home, ordered ship warns once, empty ship drifts at 0.1x, Geneva is efficient", () => {
        const world = new World();
        const harbour = makeHarbour(world, "pier", "factionA", 200, 0);
        const ship = makeShip(world, "frigate", "factionA", 0, 0);
        const genevaShip = makeShip(world, "frigate", "factionC", 0, 0);

        stepNavalFuel({ ship, harbours: [harbour], rules: RULES });
        stepNavalFuel({ ship: genevaShip, harbours: [], rules: RULES });
        expect(genevaShip.getComponent(FuelComponent).burnScale).toBeLessThan(
            ship.getComponent(FuelComponent).burnScale
        );

        // Low fuel (< 25%), idle -> return_home
        ship.getComponent(FuelComponent).amount = 50;
        const ret = stepNavalFuel({ ship, harbours: [harbour], rules: RULES });
        expect(ret.action).toBe("return_home");
        expect(ret.targetHarbour).toBe(harbour);

        // Low fuel (< 25%), on orders -> warns once
        ship.getComponent(CommandComponent).issueCommand("move", { x: 500, y: 0 });
        expect(stepNavalFuel({ ship, harbours: [harbour], rules: RULES }).action).toBe("warn_low_fuel");
        expect(stepNavalFuel({ ship, harbours: [harbour], rules: RULES }).action).toBe("low_fuel");

        // Empty -> drifts at 0.1x speed and stays armed
        ship.getComponent(FuelComponent).amount = 0;
        const drift = stepNavalFuel({ ship, harbours: [harbour], rules: RULES });
        expect(drift.action).toBe("drifting");
        expect(drift.speedMultiplier).toBe(SHIP_DRIFT_SPEED_FACTOR);
        expect(drift.canShoot).toBe(true);
        expect(ship.getComponent(UnitComponent).canMove).toBe(true);
    });

    test("friendly ship can tow a dry ship, and ship FuelComponent round-trips through SaveLoad", () => {
        const world = new World();
        const tug = makeShip(world, "gunboat", "factionA", 0, 0);
        const stranded = makeShip(world, "cruiser", "factionA", 60, 0);
        stranded.getComponent(FuelComponent).amount = 0;

        const tow = towStrandedShip({ tug, ship: stranded, targetX: 200, targetY: 0, deltaTime: 1, towSpeedPx: 40 });
        expect(tow.towing).toBe(true);
        expect(stranded.getComponent(TransformComponent).x).toBeCloseTo(100, 1);

        const saved = serializeMatch({ world, match: { players: null }, seed: 9 });
        const restored = new World();
        deserializeMatch(saved, { world: restored });
        const fuels = [...restored.entities].map((e) => e.getComponent(FuelComponent)).filter(Boolean);
        expect(fuels).toHaveLength(2);
    });
});
