/**
 * Gate tests for U11: Tracked vehicles crush enemy infantry they drive over (Q15).
 */

import { World } from "../../World.js";
import { Entity } from "../../Entity.js";
import { MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { SelectionSystem } from "../../SelectionSystem.js";
import {
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    SelectableComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../Component.js";
import { UnitDeathSystem, WreckComponent } from "../UnitDeathSystem.js";
import { DEFAULT_SIM_TICK_HZ } from "../../../core/GameLoop.js";
import { mapFrom } from "../../../dev/testMaps.js";
import {
    canCrushInfantry,
    crushContactRadiusPx,
    isCrushableInfantry,
    isTrackedCrusher,
    resolveTrackedInfantryCrushes
} from "../infantryCrush.js";

const T = 48;
const DT = 1 / DEFAULT_SIM_TICK_HZ;
const open = (width, height) => mapFrom(Array.from({ length: height }, () => ".".repeat(width)));

function createRig({ width = 24, height = 16 } = {}) {
    Entity.nextId = 1;
    const map = open(width, height);
    const world = new World();
    const damageEvents = [];
    const vetEvents = [];
    world.onCombatDamage = (ev) => damageEvents.push(ev);
    world.veterancySystem = { recordDamage: (ev) => vetEvents.push(ev) };

    world.addSystem(new MovementSystem(world));
    world.addSystem(new UnitMovementSystem(world));
    const pathfinding = new PathfindingSystem(world, map);
    world.addSystem(pathfinding);
    world.addSystem(new UnitDeathSystem(world, {
        unitDefs: new Map([
            ["main-tank", { class: "vehicle", armour: "heavy" }],
            ["wedge-raider-car", { class: "vehicle", armour: "light" }],
            ["rifle", { class: "infantry", armour: "none" }],
            ["saboteur", { class: "infantry", armour: "none" }],
            ["civilian", { class: "infantry", armour: "none" }]
        ])
    }));

    const spawn = ({
        unitType = "main-tank",
        faction = "factionA",
        playerId = faction,
        team = null,
        unitClass = "vehicle",
        movementClass = "tracked",
        tx = 4,
        ty = 8,
        health = 450,
        speed = 120,
        navWidth = 1,
        armed = true
    } = {}) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent((tx + 0.5) * T, (ty + 0.5) * T));
        entity.addComponent(new VelocityComponent(0, 0, speed));
        entity.addComponent(new HealthComponent(health, unitClass === "infantry" ? "none" : "heavy"));
        const u = new UnitComponent(unitType, faction, 100, playerId, team);
        u.unitClass = unitClass;
        entity.addComponent(u);
        const mv = new MovementComponent();
        Object.assign(mv, { speed, navWidth, movementClass });
        entity.addComponent(mv);
        entity.addComponent(new SelectableComponent(10));
        entity.addComponent(new CommandComponent());
        if (armed) entity.addComponent(new CombatComponent(25, 4 * T, 1));
        return world.refreshEntity(entity);
    };

    const driveTo = (entity, tx, ty) => {
        pathfinding.calculateGroupMovement([entity], (tx + 0.5) * T, (ty + 0.5) * T);
    };

    const step = (ticks) => {
        for (let i = 0; i < ticks; i++) world.update(DT);
    };

    return { world, map, pathfinding, damageEvents, vetEvents, spawn, driveTo, step };
}

describe("U11: Infantry crushing", () => {
    test("tracked tank drives straight over enemy infantry and crushes them without leaving a wreck", () => {
        const { world, damageEvents, vetEvents, spawn, driveTo, step } = createRig();
        const tank = spawn({ unitType: "main-tank", faction: "factionA", tx: 4, ty: 8, movementClass: "tracked", speed: 150 });
        const rifle = spawn({ unitType: "rifle", faction: "factionB", unitClass: "infantry", movementClass: "infantry", tx: 9, ty: 8, health: 100, speed: 60 });

        const hp = rifle.getComponent(HealthComponent);
        const u = rifle.getComponent(UnitComponent);

        driveTo(tank, 13, 8);
        step(120);

        expect(hp.isDead).toBe(true);
        expect(u.deathCause).toBe("crush");
        expect(u.crushedByEntityId).toBe(tank.id);
        expect(rifle.active).toBe(false);

        const wrecks = [...world.entities].filter((e) => e.hasComponent(WreckComponent));
        expect(wrecks).toHaveLength(0);

        expect(damageEvents.some((e) => e.target === rifle && e.damageType === "crush" && e.killed)).toBe(true);
        expect(vetEvents.some((e) => e.attackerId === tank.id && e.target === rifle && e.killed)).toBe(true);
        expect(tank.getComponent(TransformComponent).x).toBeGreaterThan(11 * T);
    });

    test("prone enemy infantry still take 100% lethal crush damage", () => {
        const { spawn, driveTo, step } = createRig();
        const tank = spawn({ unitType: "main-tank", faction: "factionA", tx: 4, ty: 8, movementClass: "tracked", speed: 150 });
        const rifle = spawn({ unitType: "rifle", faction: "factionB", unitClass: "infantry", movementClass: "infantry", tx: 8, ty: 8, health: 100, speed: 40 });
        const rhp = rifle.getComponent(HealthComponent);
        const ru = rifle.getComponent(UnitComponent);
        ru.isProne = true;
        ru.proneDamageMultiplier = 0.25;

        driveTo(tank, 11, 8);
        step(100);

        expect(rhp.isDead).toBe(true);
        expect(ru.deathCause).toBe("crush");
    });

    test("wheeled vehicles do NOT crush enemy infantry", () => {
        const { spawn, driveTo, step } = createRig();
        const scout = spawn({ unitType: "wedge-raider-car", faction: "factionB", tx: 4, ty: 8, movementClass: "wheeled", speed: 180 });
        const rifle = spawn({ unitType: "rifle", faction: "factionA", unitClass: "infantry", movementClass: "infantry", tx: 8, ty: 8, health: 100, speed: 60 });

        expect(isTrackedCrusher(scout)).toBe(false);
        expect(canCrushInfantry(scout, rifle)).toBe(false);

        driveTo(scout, 12, 8);
        step(120);

        expect(rifle.getComponent(HealthComponent).isDead).toBe(false);
        expect(rifle.getComponent(HealthComponent).currentHealth).toBe(100);
    });

    test("friendly, allied, neutral, embarked, garrisoned and tunnel infantry are never crushed", () => {
        const { world, spawn, driveTo, step } = createRig();
        const tank = spawn({ unitType: "main-tank", faction: "factionA", team: "1", tx: 4, ty: 8, movementClass: "tracked", speed: 150 });
        const friendly = spawn({ unitType: "rifle", faction: "factionA", team: "1", unitClass: "infantry", movementClass: "infantry", tx: 8, ty: 8, health: 100 });
        const ally = spawn({ unitType: "rifle", faction: "factionC", team: "1", unitClass: "infantry", movementClass: "infantry", tx: 8, ty: 9, health: 100 });
        const neutral = spawn({ unitType: "civilian", faction: "neutral", unitClass: "infantry", movementClass: "infantry", tx: 8, ty: 10, health: 100 });
        const embarked = spawn({ unitType: "rifle", faction: "factionB", unitClass: "infantry", movementClass: "infantry", tx: 6, ty: 8, health: 100 });
        embarked.getComponent(UnitComponent).embarkedInId = 999;
        const garrisoned = spawn({ unitType: "rifle", faction: "factionB", unitClass: "infantry", movementClass: "infantry", tx: 7, ty: 8, health: 100 });
        garrisoned.getComponent(UnitComponent).garrisonedInId = 888;
        const tunneled = spawn({ unitType: "saboteur", faction: "factionB", unitClass: "infantry", movementClass: "infantry", tx: 9, ty: 8, health: 100 });
        tunneled.getComponent(UnitComponent).inTunnel = true;

        expect(canCrushInfantry(tank, friendly, world)).toBe(false);
        expect(canCrushInfantry(tank, ally, world)).toBe(false);
        expect(canCrushInfantry(tank, neutral, world)).toBe(false);
        expect(isCrushableInfantry(embarked)).toBe(false);
        expect(isCrushableInfantry(garrisoned)).toBe(false);
        expect(isCrushableInfantry(tunneled)).toBe(false);

        driveTo(tank, 12, 8);
        step(120);

        for (const s of [friendly, ally, neutral, embarked, garrisoned, tunneled]) {
            expect(s.getComponent(HealthComponent).isDead).toBe(false);
        }
    });

    test("stationary parked tank and adjacent-lane pass (48 px) do not crush infantry", () => {
        const { world, spawn, driveTo, step } = createRig();
        const tank = spawn({ unitType: "main-tank", faction: "factionA", tx: 8, ty: 8, movementClass: "tracked", speed: 150 });
        const adjacentSameTileEdge = spawn({ unitType: "rifle", faction: "factionB", unitClass: "infantry", movementClass: "infantry", tx: 8, ty: 8, health: 100 });
        adjacentSameTileEdge.getComponent(TransformComponent).x += crushContactRadiusPx(tank.getComponent(MovementComponent), T) - 4;
        adjacentSameTileEdge.getComponent(TransformComponent).storePrevious();

        // Stationary tank does NOT crush.
        expect(resolveTrackedInfantryCrushes(world, [tank, adjacentSameTileEdge])).toBe(0);
        expect(adjacentSameTileEdge.getComponent(HealthComponent).isDead).toBe(false);

        // Drive past in neighbouring lane (48 px away in Y): no crush.
        const neighbour = spawn({ unitType: "rifle", faction: "factionB", unitClass: "infantry", movementClass: "infantry", tx: 11, ty: 9, health: 100 });
        driveTo(tank, 14, 8);
        step(120);
        expect(neighbour.getComponent(HealthComponent).isDead).toBe(false);
    });

    test("SelectionSystem right-click: armed tank attacks normally, Alt+right-click crushes, unarmed harvester crushes", () => {
        const { world, spawn } = createRig();
        const tank = spawn({ unitType: "main-tank", faction: "factionA", tx: 4, ty: 8, movementClass: "tracked", armed: true });
        const harvester = spawn({ unitType: "harvester", faction: "factionA", tx: 4, ty: 9, movementClass: "tracked", armed: false });
        const enemyRifle = spawn({ unitType: "rifle", faction: "factionB", unitClass: "infantry", movementClass: "infantry", tx: 8, ty: 8, health: 100 });

        const sel = Object.create(SelectionSystem.prototype);
        sel.world = world;
        sel.playerFaction = "factionA";
        sel.tileSize = T;
        sel.selectedEntities = new Set([tank]);
        sel.getEntityAtPosition = () => enemyRifle;
        sel.commandSystem = null;
        sel.selectedHunters = () => [];

        const enemyPos = { x: enemyRifle.getComponent(TransformComponent).x, y: enemyRifle.getComponent(TransformComponent).y };
        expect(sel.resolveRightClickOrder({ worldPos: enemyPos, altKey: false }).kind).toBe("attack");
        expect(sel.resolveRightClickOrder({ worldPos: enemyPos, altKey: true }).kind).toBe("move");

        sel.selectedEntities = new Set([harvester]);
        expect(sel.resolveRightClickOrder({ worldPos: enemyPos, altKey: false }).kind).toBe("move");
    });
});
