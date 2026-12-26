import * as PIXI from "pixi.js";
import { System } from "./System.js";
import { MovementComponent, TransformComponent, UnitComponent, BuildingComponent, VelocityComponent } from "./Component.js";
import { NavMap } from "../pathfinding/NavMap.js";
import { RoutePlanner, STEPS_PER_TICK } from "../pathfinding/RoutePlanner.js";

/** Waypoints count as reached this close, so a wide vehicle keeps clear of the walls beside its route. */
const WAYPOINT_DISTANCE = 1;

/**
 * Pathfinding System - gives every ordered unit a route and drives it there.
 *
 * With a TileMap, routes go around terrain and buildings for the unit's
 * movement class and width, and units ordered together share one search (see
 * RoutePlanner). Without one (Christmas mode, sprite test) units go straight.
 */
export class PathfindingSystem extends System {
    constructor(world, tileMap = null) {
        super(world);
        this.priority = 3; // Run after movement systems, so its velocity is the one used next
        this.requiredComponents = [MovementComponent, TransformComponent];

        this.tileMap = tileMap;
        this.nav = tileMap ? new NavMap(tileMap) : null;
        this.planner = tileMap ? new RoutePlanner(this.nav) : null;
        this.stepsPerTick = STEPS_PER_TICK;

        this.plans = new Map(); // entity id -> { targetX, targetY, group, path, index }
        this.groupOrders = new Map(); // entity id -> { id, x, y }, until the next update
        this.nextGroupId = 1;
        this.footprints = new Map(); // building id -> tile rectangle

        // Group movement
        this.groupMoveFormation = "box"; // box, line, wedge
        this.groupSpacing = 40;

        // Debug visualization
        this.debugMode = false;
        this.debugGraphics = null;
    }

    /** Build the navigation layers these units need now, so the first order in a match does not wait for them. */
    prepare(movers) {
        if (!this.nav) return;
        for (const { movementClass, navWidth } of movers) {
            if (movementClass !== "air") this.nav.layer(movementClass, navWidth);
        }
    }

    /** The map grew: search the bigger map from now on. Routes in use stay, on the same ground. */
    shiftPosition(shift) {
        if (!this.nav) return;
        const layers = [...this.nav.layers.keys()];
        this.nav = new NavMap(this.tileMap);
        this.planner = new RoutePlanner(this.nav);
        for (const key of layers) {
            const [movementClass, width] = key.split(":");
            this.nav.layer(movementClass, Number(width));
        }
        for (const [id, { x0, y0, x1, y1 }] of this.footprints) {
            this.footprints.set(id, { x0: x0 + shift.dx, y0: y0 + shift.dy, x1: x1 + shift.dx, y1: y1 + shift.dy });
        }
        for (const [id, group] of this.groupOrders) this.groupOrders.set(id, shift.point(group));
        for (const plan of this.plans.values()) {
            plan.targetX += shift.x;
            plan.targetY += shift.y;
            plan.group = shift.point(plan.group);
            // Still waiting for a route: the old planner is gone, so ask again
            if (plan.path.length === 0) plan.stale = true;
            plan.path = shift.path(plan.path);
        }
    }

    /** Buildings are tracked too: they block the ground they stand on. */
    matchesEntity(entity) {
        return super.matchesEntity(entity)
            || (entity.hasComponent(BuildingComponent) && entity.hasComponent(TransformComponent));
    }

    onEntityAdded(entity) {
        if (!this.nav || !entity.hasComponent(BuildingComponent)) return;
        const { x, y } = entity.getComponent(TransformComponent);
        const building = entity.getComponent(BuildingComponent);
        const { tileSize } = this.tileMap;
        const halfW = (building.footprintWidth || tileSize) / 2;
        const halfH = (building.footprintHeight || tileSize) / 2;
        // A building that only touches a tile's edge does not take that tile
        const rect = {
            x0: Math.floor((x - halfW + 1) / tileSize),
            y0: Math.floor((y - halfH + 1) / tileSize),
            x1: Math.floor((x + halfW - 1) / tileSize),
            y1: Math.floor((y + halfH - 1) / tileSize)
        };
        this.footprints.set(entity.id, rect);
        this.tileMap.setBuildingOccupancy(
            entity.id, rect.x0, rect.y0, rect.x1 - rect.x0 + 1, rect.y1 - rect.y0 + 1
        );
        this.groundChanged(rect);
    }

    onEntityRemoved(entity) {
        this.plans.delete(entity.id);
        this.groupOrders.delete(entity.id);
        const rect = this.footprints.get(entity.id);
        if (!rect) return;
        this.footprints.delete(entity.id);
        if (this.destroyed) return;
        this.tileMap.clearBuildingOccupancy(entity.id);
        this.groundChanged(rect);
    }

    /** Tiles opened or closed: units whose way is now blocked get a new route. */
    groundChanged({ x0, y0, x1, y1 }) {
        this.nav.refresh(x0, y0, x1, y1);
        for (const entity of this.entities) {
            const plan = this.plans.get(entity.id);
            if (!plan || !plan.path || plan.path.length === 0) continue;
            const movement = entity.getComponent(MovementComponent);
            if (movement.path !== plan.path || movement.movementClass === "air") continue;
            let from = entity.getComponent(TransformComponent);
            for (let i = movement.pathIndex; i < plan.path.length; i++) {
                if (!this.planner.legIsClear(movement.movementClass, movement.navWidth, from, plan.path[i])) {
                    plan.stale = true;
                    break;
                }
                from = plan.path[i];
            }
        }
    }

    update(deltaTime) {
        if (this.planner) {
            this.collectOrders();
            this.planner.update(this.stepsPerTick);
        }
        for (const entity of this.entities) {
            const movement = entity.getComponent(MovementComponent);
            if (!movement || !movement.isMoving || movement.path.length === 0) continue;
            this.followPath(entity, deltaTime);
            const plan = this.plans.get(entity.id);
            if (plan) plan.index = movement.pathIndex;
        }
        if (this.debugMode) this.drawDebug();
    }

    /** Find units with a new target and send their orders to the planner, one request per goal. */
    collectOrders() {
        const requests = new Map();
        for (const entity of this.entities) {
            const movement = entity.getComponent(MovementComponent);
            if (!movement) continue;
            if (!movement.isMoving || movement.targetX === null || movement.targetY === null) {
                this.plans.delete(entity.id);
                continue;
            }
            const old = this.plans.get(entity.id);
            // setTarget() swaps in a new path array, which is how an order shows
            const ordered = !old || movement.path !== old.path;
            if (!ordered && !old.stale) continue;
            const group = ordered ? this.groupOrders.get(entity.id) : old.group;
            const sameTarget = old && old.targetX === movement.targetX && old.targetY === movement.targetY;
            if (ordered && sameTarget && !old.stale && !group) {
                // The same order again, as units chasing a standing target give: keep going
                movement.path = old.path;
                movement.pathIndex = old.index;
                continue;
            }
            const plan = {
                targetX: movement.targetX, targetY: movement.targetY, group, path: movement.path, index: 0, stale: false
            };
            this.plans.set(entity.id, plan);
            if (movement.movementClass !== "air") this.plan(entity, movement, plan, requests);
        }
        this.groupOrders.clear();
        for (const request of requests.values()) this.planner.request(request);
    }

    plan(entity, movement, plan, requests) {
        // Stand still until the route is there, normally within this same tick
        plan.path = movement.path = [];
        movement.pathIndex = 0;
        movement.arrivalDistance = WAYPOINT_DISTANCE;
        const velocity = entity.getComponent(VelocityComponent);
        if (velocity) velocity.vx = velocity.vy = 0;

        const { group } = plan;
        const goalX = group ? group.x : movement.targetX;
        const goalY = group ? group.y : movement.targetY;
        const { movementClass, navWidth } = movement;
        const { tileSize } = this.tileMap;
        const goal = group ? `g${group.id}` : `${Math.floor(goalX / tileSize)},${Math.floor(goalY / tileSize)}`;
        const key = `${movementClass}:${navWidth}:${goal}`;
        if (!requests.has(key)) requests.set(key, { movementClass, width: navWidth, goalX, goalY, units: [] });

        const { x, y } = entity.getComponent(TransformComponent);
        requests.get(key).units.push({
            x,
            y,
            slotX: group ? movement.targetX : undefined,
            slotY: group ? movement.targetY : undefined,
            cancelled: () => !entity.active || this.plans.get(entity.id) !== plan || movement.path !== plan.path,
            onRoute: (points) => {
                if (!points || points.length === 0) {
                    movement.stop();
                    return;
                }
                plan.path = movement.path = points;
                movement.pathIndex = 0;
            }
        });
    }

    /**
     * Make entity follow its path
     */
    followPath(entity, deltaTime) {
        const movement = entity.getComponent(MovementComponent);
        const transform = entity.getComponent(TransformComponent);
        const velocity = entity.getComponent(VelocityComponent);

        let dx = 0;
        let dy = 0;
        let distance = 0;
        for (;;) {
            const waypoint = movement.path[movement.pathIndex];
            if (waypoint) {
                dx = waypoint.x - transform.x;
                dy = waypoint.y - transform.y;
                distance = Math.sqrt(dx * dx + dy * dy);
                if (distance > movement.arrivalDistance) break;
                movement.pathIndex++;
            }
            if (movement.pathIndex >= movement.path.length) {
                movement.stop();
                if (velocity) velocity.vx = velocity.vy = 0;
                return;
            }
        }

        // Never overshoot the waypoint: past it could be a wall
        const step = Math.min(movement.speed * deltaTime, distance);
        if (velocity) {
            velocity.vx = (dx / distance) * (step / deltaTime);
            velocity.vy = (dy / distance) * (step / deltaTime);
        } else {
            transform.x += (dx / distance) * step;
            transform.y += (dy / distance) * step;
        }

        // Update rotation to face movement direction
        const unit = entity.getComponent(UnitComponent);
        if (unit) {
            unit.facing = Math.atan2(dy, dx);
            transform.rotation = unit.facing;
        }
    }

    /**
     * Send a group to one place: the units share a route and spread out at the end.
     */
    calculateGroupMovement(entities, targetX, targetY) {
        const movers = entities.filter((entity) => entity.getComponent(MovementComponent));
        if (movers.length === 0) return;
        const group = { id: this.nextGroupId++, x: targetX, y: targetY };

        // Each width parks in a block of its own, narrow vehicles in front
        const blocks = new Map();
        for (const entity of movers) {
            const width = this.tileMap ? entity.getComponent(MovementComponent).navWidth : 1;
            if (!blocks.has(width)) blocks.set(width, []);
            blocks.get(width).push(entity);
        }
        const rows = [...blocks].sort(([a], [b]) => a - b).map(([width, units]) => {
            const spacing = width > 1 ? Math.max(this.groupSpacing, width * this.tileMap.tileSize) : this.groupSpacing;
            const slots = this.getFormationPositions(units.length, 0, 0, this.groupMoveFormation, spacing);
            const top = Math.min(...slots.map(({ y }) => y)) - spacing / 2;
            const bottom = Math.max(...slots.map(({ y }) => y)) + spacing / 2;
            return { units, slots, top, height: bottom - top };
        });
        const single = rows.length === 1;
        let y = targetY - rows.reduce((sum, { height }) => sum + height, 0) / 2;
        for (const { units, slots, top, height } of rows) {
            const offset = single ? targetY : y - top;
            units.forEach((entity, i) => {
                entity.getComponent(MovementComponent).setTarget(targetX + slots[i].x, offset + slots[i].y);
                this.groupOrders.set(entity.id, group);
            });
            y += height;
        }
    }

    /**
     * Get formation positions for group movement
     */
    getFormationPositions(count, centerX, centerY, formation = "box", spacing = this.groupSpacing) {
        const positions = [];

        switch (formation) {
        case "box": {
            const cols = Math.ceil(Math.sqrt(count));
            const rows = Math.ceil(count / cols);

            for (let i = 0; i < count; i++) {
                const row = Math.floor(i / cols);
                const col = i % cols;

                positions.push({
                    x: centerX + (col - cols/2) * spacing,
                    y: centerY + (row - rows/2) * spacing
                });
            }
            break;
        }

        case "line": {
            for (let i = 0; i < count; i++) {
                positions.push({
                    x: centerX + (i - count/2) * spacing,
                    y: centerY
                });
            }
            break;
        }

        case "wedge": {
            let row = 0;
            let posInRow = 0;
            let maxInRow = 1;

            for (let i = 0; i < count; i++) {
                positions.push({
                    x: centerX + (posInRow - maxInRow/2) * spacing,
                    y: centerY + row * spacing
                });

                posInRow++;
                if (posInRow >= maxInRow) {
                    row++;
                    maxInRow = Math.min(row + 1, 5); // Cap at 5 wide
                    posInRow = 0;
                }
            }
            break;
        }
        }

        return positions;
    }

    /** Show or hide the routes units are driving (P with ?debug=1). */
    toggleDebugMode(pixiStage) {
        this.debugMode = !this.debugMode;
        if (this.debugMode) {
            this.debugGraphics = new PIXI.Graphics();
            this.debugGraphics.name = "pathfinding-debug";
            pixiStage.addChild(this.debugGraphics);
            return;
        }
        if (this.debugGraphics.parent) this.debugGraphics.parent.removeChild(this.debugGraphics);
        this.debugGraphics.destroy();
        this.debugGraphics = null;
    }

    drawDebug() {
        const g = this.debugGraphics;
        g.clear();
        for (const entity of this.entities) {
            const movement = entity.getComponent(MovementComponent);
            if (!movement || !movement.isMoving || movement.path.length === 0) continue;
            const { x, y } = entity.getComponent(TransformComponent);
            const rest = movement.path.slice(movement.pathIndex);
            // Wide band: the ground the vehicle needs. Thin line: its route.
            const band = this.tileMap ? movement.navWidth * this.tileMap.tileSize : 0;
            for (const [width, color, alpha] of [[band, 0x00ffff, 0.06], [2, 0x00ffff, 0.8]]) {
                if (width === 0) continue;
                g.lineStyle(width, color, alpha);
                g.moveTo(x, y);
                for (const point of rest) g.lineTo(point.x, point.y);
            }
            g.lineStyle(0);
            g.beginFill(0xffff00, 0.9);
            for (const point of rest) g.drawCircle(point.x, point.y, 4);
            g.endFill();
        }
    }

    getStats() {
        return {
            plans: this.plans.size,
            waiting: this.planner ? this.planner.requests.length + (this.planner.active ? 1 : 0) : 0,
            ...(this.planner ? this.planner.stats : {})
        };
    }
}
