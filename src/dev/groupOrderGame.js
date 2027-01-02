/** A small match with teams, convoys and scouts for their tests (U50, U51). */
import { Entity } from "../ecs/Entity.js";
import { World } from "../ecs/World.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../ecs/System.js";
import { PathfindingSystem } from "../ecs/PathfindingSystem.js";
import {
    AIComponent, BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent
} from "../ecs/Component.js";
import { DayNightSystem } from "../ecs/DayNightSystem.js";
import { WorkDangerSystem } from "../ecs/economy/WorkDangerSystem.js";
import { CommandSystem } from "../core/CommandSystem.js";
import { deserializeMatch } from "../core/SaveLoad.js";
import { mapFrom } from "./testMaps.js";
import { createMatchState } from "../game/matchState.js";
import { ConvoySystem } from "../ecs/orders/ConvoySystem.js";
import { EscortSystem } from "../ecs/orders/EscortSystem.js";
import { GroupTaskSystem } from "../ecs/orders/GroupTaskSystem.js";
import { OrderQueueSystem } from "../ecs/orders/OrderQueueSystem.js";
import { ScoutSystem } from "../ecs/orders/ScoutSystem.js";
import { TeamSystem } from "../ecs/teams/TeamSystem.js";
import { TeamworkSystem } from "../ecs/teams/TeamworkSystem.js";

export const T = 48;
export const at = (entity) => entity.getComponent(TransformComponent);
export const tiles = (a, b) => Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y) / T;
export const orderOf = (entity) => entity.getComponent(CommandComponent).currentCommand;
export const spot = (tx, ty) => ({ x: (tx + 0.5) * T, y: (ty + 0.5) * T });

/** `rows`, or open land with rectangles [x0, y0, x1, y1] of `walls` (#) and `water` (~). */
export function game({ rows = null, walls = [], water = [], width = 80, height = 30, saved = null, withSight = false, withTeamwork = true, timeOfDay = "day" } = {}) {
    if (!saved) Entity.nextId = 1;
    const isIn = (list, x, y) => list.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
    const map = mapFrom(rows ?? Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => (isIn(walls, x, y) ? "#" : isIn(water, x, y) ? "~" : ".")).join("")));
    const world = new World();
    world.tileMap = map;
    let match = createMatchState({ factions: ["a", "b"] });
    if (saved) match = deserializeMatch(saved, { world }).match;
    else match.timeOfDay = timeOfDay;
    const pathfindingSystem = new PathfindingSystem(world, map);
    world.addSystem(new MovementSystem(world));
    world.addSystem(new EscortSystem(world, { tileMap: map }));
    world.addSystem(new TeamSystem(world, { match, pathfinding: pathfindingSystem, tileMap: map }));
    if (withTeamwork) world.addSystem(new TeamworkSystem(world, { match }));
    world.addSystem(new ConvoySystem(world, { match, tileMap: map }));
    world.addSystem(new ScoutSystem(world, { match, tileMap: map }));
    world.addSystem(new GroupTaskSystem(world, { match, tileMap: map }));
    world.addSystem(new WorkDangerSystem(world, { match, tileMap: map, pathfinding: pathfindingSystem }));
    if (withSight) world.addSystem(new DayNightSystem(world, { match, tileMap: map, factions: ["a", "b"] }));
    world.addSystem(new OrderQueueSystem(world, { tileSize: T }));
    world.addSystem(pathfindingSystem);
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(new CombatSystem(world));
    world.addSystem(new AISystem(world));
    const commands = new CommandSystem({ defaultPlayerId: "a" });
    const unit = (type, tx, ty, { side = "a", speed = 100, armed = true, health = 300, damage = 20, range = 5, movementClass = "tracked" } = {}) => {
        const entity = world.createEntity();
        const { x, y } = spot(tx, ty);
        entity.addComponent(new TransformComponent(x, y));
        entity.addComponent(new VelocityComponent(0, 0, speed));
        entity.addComponent(new UnitComponent(type, side, 100, side, side, 0));
        entity.addComponent(new HealthComponent(health));
        entity.addComponent(Object.assign(new MovementComponent(), { speed, movementClass }));
        entity.addComponent(new CommandComponent());
        if (armed) {
            const ai = new AIComponent("guard");
            ai.setPost({ x, y });
            Object.assign(ai, { alertRadius: 8 * T, leashRadius: 12 * T });
            entity.addComponent(ai);
            entity.addComponent(new CombatComponent(damage, range * T, 1));
        }
        return world.refreshEntity(entity);
    };
    const building = (type, tx, ty, { side = "b", health = 400, damage = 0, range = 6, size = 2 } = {}) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent((tx + size / 2) * T, (ty + size / 2) * T));
        entity.addComponent(Object.assign(new BuildingComponent(type, side, 500, side, side, 0), { footprintWidth: size * T, footprintHeight: size * T }));
        entity.addComponent(new HealthComponent(health));
        if (damage > 0) entity.addComponent(new CombatComponent(damage, range * T, 1));
        map.setBuildingOccupancy(entity.id, tx, ty, size, size);
        return world.refreshEntity(entity);
    };
    const order = (type, units, payload, playerId = "a") => commands.enqueue(type, { entityIds: units.map(({ id }) => id), ...payload }, { tick: world.tick + 1, playerId });
    const run = (seconds, each = () => {}) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            commands.processTick(world.tick + 1, { world, match, pathfindingSystem });
            world.stepFixedTick(1 / 15);
            each(world.tick);
        }
    };
    return { world, map, match, commands, unit, building, order, run, pathfindingSystem };
}
