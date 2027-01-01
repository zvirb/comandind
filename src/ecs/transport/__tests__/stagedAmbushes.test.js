/** @jest-environment node */
import { createHeadlessGameData } from "../../../ai/headless/HeadlessMatchRunner.js";
import { createSeededRng } from "../../../core/fixedPoint.js";
import { mapFrom } from "../../../dev/testMaps.js";
import { TERRAIN } from "../../../map/TileMap.js";
import { InfantrySuppressionSystem } from "../../combat/InfantrySuppressionSystem.js";
import { ProjectileSystem } from "../../combat/ProjectileSystem.js";
import { UnitDeathSystem } from "../../combat/UnitDeathSystem.js";
import { AIComponent, CommandComponent, HealthComponent, MovementComponent } from "../../Component.js";
import { Entity } from "../../Entity.js";
import { EntityFactory } from "../../EntityFactory.js";
import { EscortSystem } from "../../orders/EscortSystem.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { World } from "../../World.js";
import { CarrierDismountSystem } from "../CarrierDismountSystem.js";
import { TransportComponent, UnitTransportSystem, boardPassenger } from "../UnitTransportSystem.js";

const T = 48;
const data = createHeadlessGameData();
/** Who waits beside the road, by turns. */
const AMBUSHES = [
    ["rifle", "rifle", "rocket"],
    ["rocket", "rocket"],
    ["machine-gunner", "rifle", "rocket"],
    ["rifle", "rifle", "rifle", "rocket"]
];
const CARRIERS = ["apc", "troop-truck", "troop-carrier", "road-car", "pickup-truck"];

/** A carrier full of soldiers drives along a road past a wood with enemies in it. */
function ambush(i, letOut) {
    Entity.nextId = 1;
    const rng = createSeededRng(100 + i);
    const map = mapFrom(Array.from({ length: 40 }, (_, y) => (y === 20 ? "=" : ".").repeat(70)));
    const side = rng() < 0.5 ? -1 : 1;
    const wood = { x: 30 + Math.floor(rng() * 8), y: 20 + side * (3 + Math.floor(rng() * 3)) };
    for (let x = wood.x - 2; x <= wood.x + 2; x++) for (let y = wood.y - 1; y <= wood.y + 1; y++) if (rng() < 0.7) map.setTerrain(x, y, TERRAIN.TREES);
    const world = new World();
    world.tileMap = map;
    world.addSystem(new MovementSystem(world));
    world.addSystem(new CarrierDismountSystem(world, { tileMap: map, unitDefs: data.units }));
    world.addSystem(new EscortSystem(world, { tileMap: map }));
    world.addSystem(new PathfindingSystem(world, map));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(new CombatSystem(world, null, { tileMap: map, combatRules: data.rules.combat }));
    const projectileSystem = new ProjectileSystem(world, { tileSize: T, tileMap: map, combatRules: data.rules.combat, veterancyRules: data.rules.veterancy });
    world.addSystem(projectileSystem);
    world.addSystem(new InfantrySuppressionSystem(world, { tileSize: T, unitDefs: data.units, projectileSystem }));
    world.addSystem(new UnitTransportSystem(world, { unitDefs: data.units, tileSize: T, getNav: () => world.pathfindingSystem.nav }));
    world.addSystem(new UnitDeathSystem(world, { unitDefs: data.units }));
    world.addSystem(new AISystem(world));
    const factory = new EntityFactory(world, data, null, { headless: true });
    const carrier = factory.createUnit(CARRIERS[i % CARRIERS.length], 10.5 * T, 20.5 * T, "factionA");
    const transport = carrier.getComponent(TransportComponent);
    transport.letOut = letOut;
    const soldiers = [];
    while (transport.hasRoom()) {
        const soldier = factory.createUnit(soldiers.length % 4 === 1 ? "rocket" : "rifle", 10.5 * T, 20.5 * T, "factionA");
        expect(boardPassenger(world, carrier, soldier, { unitDefs: data.units }).ok).toBe(true);
        soldiers.push(soldier);
    }
    AMBUSHES[i % AMBUSHES.length].forEach((type, k) => factory.createUnit(type, (wood.x - 1.5 + k) * T, (wood.y + 0.5) * T, "factionB"));
    const ai = carrier.getComponent(AIComponent);
    Object.assign(ai, { behaviorType: "patrol", patrolLegs: [{ x: 10.5 * T, y: 20.5 * T }, { x: 60.5 * T, y: 20.5 * T }], patrolIndex: 1 });
    carrier.getComponent(CommandComponent).issueCommand("patrol", { x: 60.5 * T, y: 20.5 * T });
    carrier.getComponent(MovementComponent).setTarget(60.5 * T, 20.5 * T);
    const isAlive = (entity) => !entity.destroyed && !entity.getComponent(HealthComponent)?.isDead && (entity.getComponent(HealthComponent)?.currentHealth ?? 0) > 0;
    for (let tick = 0; tick < 150 * 15; tick++) world.stepFixedTick(1 / 15);
    return soldiers.filter(isAlive).length;
}

test("in twenty staged ambushes more soldiers live when they get out than when they stay inside", () => {
    const sum = { auto: 0, stay: 0 };
    for (let i = 0; i < 20; i++) {
        for (const letOut of ["auto", "stay"]) sum[letOut] += ambush(i, letOut);
    }
    expect(sum.auto).toBeGreaterThan(3 * sum.stay);
});
