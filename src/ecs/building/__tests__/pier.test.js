/**
 * @jest-environment node
 */
import { World } from "../../World.js";
import {
    BuildingComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { createMatchState } from "../../../game/matchState.js";
import { BuildingDamageSystem } from "../../combat/BuildingDamageSystem.js";
import {
    OffshoreOilSystem,
    OffshoreRigComponent,
    TankerBargeComponent
} from "../../economy/OffshoreOilSystem.js";
import { TransportComponent, UnitTransportSystem } from "../../transport/UnitTransportSystem.js";
import { serializeMatch, deserializeMatch } from "../../../core/SaveLoad.js";
import {
    BEACH_BOARD_SECONDS,
    MAX_PIER_BERTHS,
    PIER_BOARD_SECONDS,
    PIER_BOARD_SPEED_MULTIPLIER,
    PierDockComponent,
    PierSystem,
    canBuildOrRepairShips,
    getPierBerthSpots,
    isPierBuilding
} from "../pier.js";

const TILE = 48;

function addBuilding(world, type, x, y, { faction = "factionA", wTiles = 2, hTiles = 6, hp = 800 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    const b = new BuildingComponent(type, faction, 700);
    b.footprintWidth = wTiles * TILE;
    b.footprintHeight = hTiles * TILE;
    e.addComponent(b);
    e.addComponent(new HealthComponent(hp));
    world.refreshEntity(e);
    return e;
}

function addUnit(world, type, x, y, { faction = "factionA", movementClass = "naval", hp = 300 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new UnitComponent(type, faction));
    const mv = new MovementComponent();
    mv.movementClass = movementClass;
    e.addComponent(mv);
    e.addComponent(new HealthComponent(hp));
    world.refreshEntity(e);
    return e;
}

describe("PierSystem (NV06)", () => {
    test("two ships moor on either long side and load simultaneously; a third waits in FIFO queue", () => {
        const world = new World();
        const piers = new PierSystem(world, { tileSize: TILE });
        world.addSystem(piers);

        const pier = addBuilding(world, "pier", TILE * 10, TILE * 10, { wTiles: 2, hTiles: 6 });
        const spots = getPierBerthSpots(pier, TILE);
        expect(spots).toHaveLength(2);
        expect(spots.map((s) => s.side)).toEqual(["west", "east"]);

        const ship1 = addUnit(world, "landing-craft", TILE * 8, TILE * 10);
        const ship2 = addUnit(world, "landing-craft", TILE * 12, TILE * 10);
        const ship3 = addUnit(world, "landing-craft", TILE * 14, TILE * 10);

        expect(MAX_PIER_BERTHS).toBe(2);
        expect(piers.requestMoor(pier, ship1)).toEqual({ status: "moored", berthIndex: 0 });
        expect(piers.requestMoor(pier, ship2)).toEqual({ status: "moored", berthIndex: 1 });
        expect(piers.requestMoor(pier, ship3)).toEqual({ status: "queued", berthIndex: -1 });

        expect(piers.isShipMooredAtPier(world, ship1)).toBe(pier);
        expect(piers.isShipMooredAtPier(world, ship2)).toBe(pier);
        expect(piers.isShipMooredAtPier(world, ship3)).toBeNull();

        // When ship1 departs, ship3 is automatically promoted into the freed berth.
        expect(piers.releaseMoor(pier, ship1)).toBe(true);
        expect(piers.isShipMooredAtPier(world, ship3)).toBe(pier);
        expect(pier.getComponent(PierDockComponent).queue).toEqual([]);
    });

    test("units board a ship moored at a pier 3x faster than on a beach", () => {
        const world = new World();
        const piers = new PierSystem(world, { tileSize: TILE });
        const transports = new UnitTransportSystem(world, { tileSize: TILE, timedBoarding: true });
        world.addSystem(piers);
        world.addSystem(transports);

        const pier = addBuilding(world, "pier", TILE * 10, TILE * 10);
        const pierCraft = addUnit(world, "landing-craft", TILE * 8.5, TILE * 10);
        pierCraft.addComponent(new TransportComponent({ capacity: 6, allowedClasses: ["infantry"] }));
        world.refreshEntity(pierCraft);
        piers.requestMoor(pier, pierCraft);

        const beachCraft = addUnit(world, "landing-craft", TILE * 25, TILE * 10);
        beachCraft.addComponent(new TransportComponent({ capacity: 6, allowedClasses: ["infantry"] }));
        world.refreshEntity(beachCraft);

        expect(piers.getBoardingSpeedMultiplier(world, pierCraft)).toBe(PIER_BOARD_SPEED_MULTIPLIER);
        expect(piers.getBoardingSpeedMultiplier(world, beachCraft)).toBe(1);
        expect(piers.boardDurationFor(world, pierCraft)).toBeCloseTo(PIER_BOARD_SECONDS, 5);
        expect(piers.boardDurationFor(world, beachCraft)).toBeCloseTo(BEACH_BOARD_SECONDS, 5);

        const s1 = addUnit(world, "rifle", TILE * 8.6, TILE * 10, { movementClass: "infantry" });
        s1.addComponent(new CommandComponent());
        s1.getComponent(CommandComponent).issueCommand("load_transport", { targetId: pierCraft.id });
        world.refreshEntity(s1);

        const s2 = addUnit(world, "rifle", TILE * 25.1, TILE * 10, { movementClass: "infantry" });
        s2.addComponent(new CommandComponent());
        s2.getComponent(CommandComponent).issueCommand("load_transport", { targetId: beachCraft.id });
        world.refreshEntity(s2);

        // After 0.6s: pier soldier has boarded, beach soldier has not yet.
        transports.update(0.6);
        expect(pierCraft.getComponent(TransportComponent).passengerIds).toEqual([s1.id]);
        expect(beachCraft.getComponent(TransportComponent).passengerIds).toEqual([]);

        // After another 1.0s (1.6s total): beach soldier finishes boarding.
        transports.update(1.0);
        expect(beachCraft.getComponent(TransportComponent).passengerIds).toEqual([s2.id]);
    });

    test("amphibious tanker barge picks the nearer drop-off between pier and refinery, delivering to stockpile", () => {
        const world = new World();
        const match = createMatchState();
        match.resources.factionA.diesel = 0;
        match.resources.factionA.helium = 0;
        const oilSys = new OffshoreOilSystem(world, { match, tileSize: TILE });
        world.addSystem(oilSys);

        // Refinery is far away (x = 30), pier is near (x = 12).
        addBuilding(world, "refinery", TILE * 30, TILE * 10, { wTiles: 4, hTiles: 4 });
        const pier = addBuilding(world, "pier", TILE * 12, TILE * 10, { wTiles: 2, hTiles: 6 });
        const barge = addUnit(world, "tanker-barge", TILE * 10, TILE * 10, { movementClass: "amphibious" });
        const tc = new TankerBargeComponent({ capacity: 24, cargoType: "helium", cargoAmount: 18, state: "to_refinery" });
        barge.addComponent(tc);
        world.refreshEntity(barge);

        oilSys.update(0.2);
        expect(tc.cargoAmount).toBe(0);
        expect(match.resources.factionA.helium).toBe(18);
        expect(isPierBuilding(pier)).toBe(true);
        expect(canBuildOrRepairShips(pier)).toBe(false);
    });

    test("captured pier drops old-owner berths and serves its new owner immediately", () => {
        const world = new World();
        const match = createMatchState();
        match.resources.factionB.diesel = 0;
        const piers = new PierSystem(world, { tileSize: TILE });
        const oilSys = new OffshoreOilSystem(world, { match, tileSize: TILE });
        world.addSystem(piers);
        world.addSystem(oilSys);

        const pier = addBuilding(world, "pier", TILE * 10, TILE * 10, { faction: "factionA" });
        const shipA = addUnit(world, "landing-craft", TILE * 8, TILE * 10, { faction: "factionA" });
        expect(piers.requestMoor(pier, shipA).status).toBe("moored");

        // Capture pier by factionB engineer
        const b = pier.getComponent(BuildingComponent);
        b.faction = "factionB";
        b.playerId = "factionB";
        piers.update();

        expect(pier.getComponent(PierDockComponent).berths).toEqual([]);
        expect(piers.requestMoor(pier, shipA).status).toBe("rejected");

        const bargeB = addUnit(world, "tanker-barge", TILE * 10.5, TILE * 10, { faction: "factionB", movementClass: "amphibious" });
        bargeB.addComponent(new TankerBargeComponent({ capacity: 24, cargoType: "diesel", cargoAmount: 12, state: "to_refinery" }));
        world.refreshEntity(bargeB);
        oilSys.update(0.2);
        expect(match.resources.factionB.diesel).toBe(12);
    });

    test("destroying a pier destroys land units on its deck while sparing nearby units off deck", () => {
        const world = new World();
        const piers = new PierSystem(world, { tileSize: TILE });
        const dmg = new BuildingDamageSystem(world);
        world.addSystem(piers);
        world.addSystem(dmg);

        const pier = addBuilding(world, "pier", TILE * 10, TILE * 10, { wTiles: 2, hTiles: 6 });
        const onDeck = addUnit(world, "rifle", TILE * 10, TILE * 11, { movementClass: "infantry" });
        const offDeck = addUnit(world, "rifle", TILE * 14, TILE * 10, { movementClass: "infantry" });
        const boat = addUnit(world, "gunboat", TILE * 10, TILE * 10, { movementClass: "naval" });

        pier.getComponent(HealthComponent).takeDamage(9999, "high-explosive");
        dmg.update();

        expect(onDeck.getComponent(HealthComponent).isDead).toBe(true);
        expect(onDeck.active).toBe(false);
        expect(offDeck.getComponent(HealthComponent).isDead).toBe(false);
        expect(offDeck.active).toBe(true);
        expect(boat.getComponent(HealthComponent).isDead).toBe(false);
    });

    test("save/load round-trip preserves PierDockComponent berths and queue", () => {
        const world = new World();
        const piers = new PierSystem(world, { tileSize: TILE });
        world.addSystem(piers);

        const pier = addBuilding(world, "pier", TILE * 10, TILE * 10);
        const s1 = addUnit(world, "landing-craft", TILE * 8, TILE * 10);
        const s2 = addUnit(world, "landing-craft", TILE * 12, TILE * 10);
        const s3 = addUnit(world, "landing-craft", TILE * 14, TILE * 10);
        piers.requestMoor(pier, s1);
        piers.requestMoor(pier, s2);
        piers.requestMoor(pier, s3);

        const saved = serializeMatch({ world, match: createMatchState(), map: null });
        const loadedWorld = new World();
        deserializeMatch(saved, { world: loadedWorld });
        const loadedPier = [...loadedWorld.entities].find((e) => e.getComponent(BuildingComponent)?.buildingType === "pier");
        const dock = loadedPier.getComponent(PierDockComponent);
        expect(dock).not.toBeNull();
        expect(dock.berths).toEqual([s1.id, s2.id]);
        expect(dock.queue).toEqual([s3.id]);
    });
});
