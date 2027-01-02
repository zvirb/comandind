import * as PIXI from "pixi.js";
import { System } from "./System.js";
import { CombatComponent, CommandComponent, MovementComponent, TransformComponent, UnitComponent, BuildingComponent, VelocityComponent } from "./Component.js";
import { NavMap, navClassOf } from "../pathfinding/NavMap.js";
import { RoutePlanner, STEPS_PER_TICK } from "../pathfinding/RoutePlanner.js";
import { Crowd, onTile } from "../pathfinding/Crowd.js";
import { Knots } from "../pathfinding/Knots.js";
import { Narrows } from "../pathfinding/Narrows.js";
import { hasHandling, steer, stepBraking, turnHull } from "../pathfinding/Handling.js";
import { defaultMaxMarchLengthPx, shapeMarchRoute, updateMarchGroups } from "../pathfinding/MarchOrder.js";
import { MARCH_ROLE_ORDER, computeGroupArrivalRadius, computeOrientedFormationSlots } from "./formationMath.js";
import { getRaidLeaderSpeedMultiplier } from "./combat/specialistsAndHeroes.js";
import { navalClassFor } from "./combat/shipWrecks.js";

/** Waypoints count as reached this close, so a wide vehicle keeps clear of the walls beside its route. */
const WAYPOINT_DISTANCE = 1;
/** This near a corner, in tiles, a unit cuts to the next leg as soon as that is clear, so a crowd need not queue for the corner. */
const CORNER_TILES = 3;

/**
 * Pathfinding System - gives every ordered unit a route and drives it there.
 *
 * With a TileMap, routes go around terrain and buildings for the unit's
 * movement class and width, and units ordered together share one search (see
 * RoutePlanner). Without one (Christmas mode, sprite test) units go straight.
 * Units on the way keep clear of each other (see Crowd).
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
        this.crowd = new Crowd(this.nav, world);

        this.plans = new Map(); // entity id -> { targetX, targetY, group, slot, marchRole, speedCap, rank, path, index }
        this.knots = new Knots(this.nav, this.crowd, this.plans);
        this.crowd.knots = this.knots;
        this.narrows = this.crowd.narrows = new Narrows(this.nav, this.crowd, this.knots, this.plans);
        this.groups = new Map(); // group id -> active march group metadata (U36)
        this.groupOrders = new Map(); // entity id -> { group, slot }, until the next update
        this.maxGroupLength = null; // optional override in pixels (U36)
        this.nextGroupId = 1;
        this.nextRank = 1; // orders are numbered: when two units block each other, the later one gives way
        this.footprints = new Map(); // building id -> tile rectangle

        this.crowdRules = {
            rankOf: (entity) => this.plans.get(entity.id)?.rank ?? 0,
            groupIdOf: (entity) => this.plans.get(entity.id)?.group?.id ?? null,
            onReroute: (entity, points) => this.reroute(entity, points),
            speedOf: (entity, movement, transform) => ((typeof this.world?.getSpeedMultiplier === "function"
                ? movement.speed * this.world.getSpeedMultiplier(entity, movement, transform)
                : movement.speed) * getRaidLeaderSpeedMultiplier(entity, this.world, this.tileMap?.tileSize ?? 48)),
            // A leader that waits for its group has the cap 0, but it can still be asked aside
            capOf: (entity) => entity.getComponent(MovementComponent)?.teamHold ? 0 : Math.min(this.plans.get(entity.id)?.speedCap ?? Infinity, entity.getComponent(MovementComponent)?.escortCap ?? Infinity, entity.getComponent(MovementComponent)?.teamCap ?? Infinity, entity.getComponent(MovementComponent)?.fuelCap ?? Infinity)
        };

        // Group movement
        this.groupMoveFormation = "box"; // box, line, wedge
        this.groupSpacing = 48; // a tile: room to stand side by side

        // Debug visualization
        this.debugMode = false;
        this.debugGraphics = null;

        if (world) world.pathfindingSystem = this;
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
        this.knots.shiftPosition();
        this.narrows.shiftPosition();
        this.crowd.shiftPosition(shift);
        if (!this.nav) return;
        const layers = [...this.nav.layers.keys()];
        if (shift.preparedNav) {
            this.nav = shift.preparedNav;
            for (const key of layers) {
                const [movementClass, width] = key.split(":");
                this.nav.layer(movementClass, Number(width));
            }
        } else {
            const changedTiles = shift.allChangedTiles || [
                ...(shift.seam?.changed || []),
                ...(shift.waterSeam?.changed || [])
            ];
            this.nav.grow(this.tileMap, shift, { changedTiles });
        }
        this.planner = new RoutePlanner(this.nav);
        this.crowd.setNav(this.nav);
        this.knots.setNav(this.nav);
        this.narrows.setNav(this.nav);
        const dx = shift.dx || 0;
        const dy = shift.dy || 0;
        const sx = shift.x || 0;
        const sy = shift.y || 0;
        for (const [id, { x0, y0, x1, y1 }] of this.footprints) {
            this.footprints.set(id, { x0: x0 + dx, y0: y0 + dy, x1: x1 + dx, y1: y1 + dy });
        }
        for (const [id, group] of this.groupOrders) this.groupOrders.set(id, shift.point(group));
        for (const plan of this.plans.values()) {
            plan.targetX += sx;
            plan.targetY += sy;
            plan.group = shift.point(plan.group);
            // Still waiting for a route: the old planner is gone, so ask again
            if (plan.path.length === 0) plan.stale = true;
            plan.path = shift.path(plan.path);
        }
    }

    /** Time-sliced async map-grow update for PathfindingSystem (CM02). */
    async shiftPositionAsync(shift, { maxSliceMs = 12, onProgress = () => {}, yieldSlice = null } = {}) {
        if (this.nav && !shift.preparedNav) {
            const changedTiles = shift.allChangedTiles || [
                ...(shift.seam?.changed || []),
                ...(shift.waterSeam?.changed || [])
            ];
            await this.nav.growAsync(this.tileMap, shift, {
                changedTiles,
                maxSliceMs,
                onProgress,
                yieldSlice
            });
            shift.preparedNav = this.nav;
        }
        this.shiftPosition(shift);
    }

    /** Replace the navigation graph cleanly when resetting the map (e.g. campaign-map cheat). */
    resetMap(tileMap) {
        this.tileMap = tileMap;
        this.nav = tileMap ? new NavMap(tileMap) : null;
        this.planner = tileMap ? new RoutePlanner(this.nav) : null;
        this.crowd.setNav(this.nav);
        this.knots.setNav(this.nav);
        this.narrows.setNav(this.nav);
        this.footprints.clear();
        this.plans.clear();
        this.groupOrders.clear();
        this.groups.clear();
    }

    /** Buildings and ground wrecks are tracked too: they block movement. */
    matchesEntity(entity) {
        return super.matchesEntity(entity)
            || ((entity.hasComponent(BuildingComponent) || entity.hasComponent("WreckComponent"))
                && entity.hasComponent(TransformComponent));
    }

    onEntityAdded(entity) {
        if (!this.nav) return;
        if (!entity.hasComponent(BuildingComponent)) {
            this.evacuateUnitFromWall(entity);
            return;
        }
        const { x, y } = entity.getComponent(TransformComponent);
        const building = entity.getComponent(BuildingComponent);
        if (!building.blocksGround) return;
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
        this.knots.remove(entity.id);
        this.plans.delete(entity.id);
        this.groupOrders.delete(entity.id);
        this.crowd.remove(entity.id);
        const rect = this.footprints.get(entity.id);
        if (!rect) return;
        this.footprints.delete(entity.id);
        if (this.destroyed) return;
        this.tileMap.clearBuildingOccupancy(entity.id);
        this.groundChanged(rect);
    }

    /**
     * Move a ground/naval unit that already stands inside a wall or overhangs a
     * cliff edge to the nearest open fitting anchor on the height level it is on
     * (falling back to any level only if its level has no open spot nearby) (M51).
     */
    evacuateUnitFromWall(entity) {
        if (!this.nav || !this.tileMap || !entity || !entity.active || entity.destroyed) return false;
        const movement = entity.getComponent(MovementComponent);
        const transform = entity.getComponent(TransformComponent);
        if (!movement || !transform || movement.movementClass === "air") return false;
        const map = this.tileMap;
        const ts = map.tileSize || 48;
        const w = Math.max(1, movement.navWidth || 1);
        const layer = this.nav.layer(navClassOf(movement), w);
        const ax = Math.round(transform.x / ts - w / 2);
        const ay = Math.round(transform.y / ts - w / 2);
        if (w === 1 || layer.fits(ax, ay) || !map.straddlesCliff?.(ax, ay, w)) return false;

        const centerTx = Math.max(0, Math.min(map.width - 1, Math.floor(transform.x / ts)));
        const centerTy = Math.max(0, Math.min(map.height - 1, Math.floor(transform.y / ts)));
        const ownLevel = typeof map.getHeight === "function" ? map.getHeight(centerTx, centerTy) : 0;

        const findBest = (requireSameLevel) => {
            let bestAnchor = null;
            let bestDistSq = Infinity;
            const maxR = Math.min(16, Math.max(map.width, map.height));
            for (let r = 0; r <= maxR; r++) {
                if (bestAnchor && (Math.max(0, r - 1) * ts) ** 2 > bestDistSq) break;
                const minY = Math.max(0, ay - r);
                const maxY = Math.min(map.height - 1, ay + r);
                const minX = Math.max(0, ax - r);
                const maxX = Math.min(map.width - 1, ax + r);
                for (let ny = minY; ny <= maxY; ny++) {
                    const edgeRow = ny === ay - r || ny === ay + r;
                    for (let nx = minX; nx <= maxX; nx++) {
                        if (!edgeRow && nx !== ax - r && nx !== ax + r) continue;
                        if (!layer.fits(nx, ny)) continue;
                        if (requireSameLevel && typeof map.getHeight === "function") {
                            let same = true;
                            for (let oy = 0; oy < w && same; oy++) {
                                for (let ox = 0; ox < w; ox++) {
                                    if (map.getHeight(nx + ox, ny + oy) !== ownLevel) {
                                        same = false;
                                        break;
                                    }
                                }
                            }
                            if (!same) continue;
                        }
                        const wx = (nx + w / 2) * ts;
                        const wy = (ny + w / 2) * ts;
                        const dSq = (wx - transform.x) ** 2 + (wy - transform.y) ** 2;
                        if (dSq < bestDistSq) {
                            bestDistSq = dSq;
                            bestAnchor = { nx, ny, wx, wy };
                        }
                    }
                }
            }
            return bestAnchor;
        };

        const target = findBest(true) ?? findBest(false);
        if (!target) return false;
        transform.x = target.wx;
        transform.y = target.wy;
        if (typeof transform.storePrevious === "function") transform.storePrevious();
        const velocity = entity.getComponent(VelocityComponent);
        if (velocity) {
            velocity.vx = 0;
            velocity.vy = 0;
        }
        return true;
    }

    /** Check every tracked entity and relocate any unit standing in a wall or cliff overhang (M51). */
    evacuateUnitsInWalls() {
        let moved = 0;
        for (const entity of this.entities) {
            if (this.evacuateUnitFromWall(entity)) moved++;
        }
        return moved;
    }

    /** Whether no way at all leads a ground unit from where it stands to a place (world pixels), such as behind a closed wall. */
    isShutOff(entity, { x, y }) {
        const movement = entity.getComponent(MovementComponent);
        const at = entity.getComponent(TransformComponent);
        if (!this.tileMap || !movement || !at || movement.movementClass === "air") return false;
        const navClass = movement.movementClass === "naval" ? navalClassFor(entity, movement, this.unitDefs ?? null) : movement.movementClass;
        const layer = this.nav.layer(navClass, movement.navWidth);
        const [from, to] = [at, { x, y }].map((place) => layer.nearestFit(
            Math.floor(place.x / this.tileMap.tileSize), Math.floor(place.y / this.tileMap.tileSize), -1, 6
        ));
        return from >= 0 && to >= 0 && layer.componentOf(from) !== layer.componentOf(to);
    }

    /** Tiles opened or closed: units whose way is now blocked get a new route. */
    groundChanged({ x0, y0, x1, y1 }) {
        this.nav.refresh(x0, y0, x1, y1);
        for (const entity of this.entities) {
            this.evacuateUnitFromWall(entity);
            const plan = this.plans.get(entity.id);
            if (!plan || !plan.path || plan.path.length === 0) continue;
            const movement = entity.getComponent(MovementComponent);
            if (movement.path !== plan.path || movement.movementClass === "air") continue;
            const navClass = movement.movementClass === "naval" ? navalClassFor(entity, movement, this.unitDefs ?? null) : navClassOf(movement);
            let from = entity.getComponent(TransformComponent);
            for (let i = movement.pathIndex; i < plan.path.length; i++) {
                if (!this.planner.legIsClear(navClass, movement.navWidth, from, plan.path[i])) {
                    plan.stale = true;
                    break;
                }
                from = plan.path[i];
            }
        }
    }

    /** Invalidate moving ground-unit paths whose remaining segments cross near a newly laid mine. */
    invalidatePathsNear(x, y, radiusPx) {
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radiusPx)) return;
        const r = Math.max(0, radiusPx);
        const segDist = (ax, ay, bx, by) => {
            const dx = bx - ax;
            const dy = by - ay;
            const lenSq = dx * dx + dy * dy;
            if (lenSq <= 0) return Math.hypot(x - ax, y - ay);
            const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / lenSq));
            return Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
        };
        for (const entity of this.entities) {
            const plan = this.plans.get(entity.id);
            if (!plan || !plan.path || plan.path.length === 0) continue;
            const movement = entity.getComponent(MovementComponent);
            if (!movement || movement.path !== plan.path || movement.movementClass === "air" || movement.movementClass === "naval") continue;
            const pos = entity.getComponent(TransformComponent);
            let prev = pos;
            for (let i = movement.pathIndex; i < plan.path.length; i++) {
                const pt = plan.path[i];
                if (!pt) continue;
                if (prev ? segDist(prev.x, prev.y, pt.x, pt.y) <= r : Math.hypot(pt.x - x, pt.y - y) <= r) {
                    plan.stale = true;
                    break;
                }
                prev = pt;
            }
        }
    }

    /** A unit found its own way round others (`points`), or was pushed off its route and needs a new one. */
    reroute(entity, points) {
        const plan = this.plans.get(entity.id);
        if (!plan) return;
        const movement = entity.getComponent(MovementComponent);
        if (!points) {
            if (movement) movement.pathPlanned = false;
            plan.stale = true;
            return;
        }
        plan.path = movement.path = points;
        movement.pathIndex = 0;
        movement.pathPlanned = true;
        this.knots.rerouted(entity.id, points);
    }

    /** Give a unit a way that somebody else has worked out, such as the one of the unit that it escorts (U47). It doesn't stop for it. */
    takeRoute(entity, points) {
        const movement = entity.getComponent(MovementComponent);
        const end = points[points.length - 1];
        const rank = this.plans.get(entity.id)?.rank ?? this.nextRank++;
        movement.setTarget(end.x, end.y);
        movement.path = points;
        movement.pathPlanned = true;
        movement.planRank = rank;
        movement.arrivalDistance = WAYPOINT_DISTANCE;
        movement.groupArrivalDistance = 0;
        this.knots.leave(entity.id);
        this.groupOrders.delete(entity.id);
        this.plans.set(entity.id, {
            targetX: end.x, targetY: end.y, group: null, slot: null, marchRole: null, speedCap: null, rank, path: points, route: points, index: 0, stale: false
        });
    }

    /**
     * A group parks from the back: whoever gets there first takes the place
     * furthest on that is still open, and its owner takes theirs. Otherwise the
     * first ones would park in front and shut the others out.
     */
    claimPlace(entity, movement) {
        const plan = this.plans.get(entity.id);
        if (!plan || !plan.group || plan.parking || !this.nav || movement.movementClass === "air") return;
        if (this.knots.isMakingWay(entity.id)) return;
        const { tileSize } = this.tileMap;
        const at = entity.getComponent(TransformComponent);
        const end = plan.path[plan.path.length - 1];
        const near = (Math.sqrt(plan.group.size) * movement.navWidth + 2) * tileSize;
        if (Math.abs(end.x - at.x) > near || Math.abs(end.y - at.y) > near) return;
        if (!this.canDrive(movement, at, end)) return;
        plan.parking = true;

        const far = (point) => (point.x - at.x) * (point.x - at.x) + (point.y - at.y) * (point.y - at.y);
        let best = null;
        let bestFar = far(end);
        for (const [id, other] of this.plans) {
            if (other === plan || other.parking || other.group?.id !== plan.group.id || other.path.length === 0) continue;
            if (this.knots.isMakingWay(id)) continue;
            if (plan.marchRole && other.marchRole && plan.marchRole !== other.marchRole) continue;
            const theirs = other.path[other.path.length - 1];
            if (plan.group?.forward && plan.group?.right && (plan.group.isDrag || plan.group.size <= 12)) {
                const dSlotX = theirs.x - end.x;
                const dSlotY = theirs.y - end.y;
                const alongForward = dSlotX * plan.group.forward.x + dSlotY * plan.group.forward.y;
                const alongRight = Math.abs(dSlotX * plan.group.right.x + dSlotY * plan.group.right.y);
                if (alongRight > tileSize * 0.35 || alongForward <= tileSize * 0.35) continue;
            }
            if (far(theirs) <= bestFar || !this.canDrive(movement, at, theirs)) continue;
            const owner = this.world.getEntityById(id);
            const wheels = owner?.getComponent(MovementComponent);
            if (!wheels || wheels.path !== other.path) continue;
            if (navClassOf(wheels) !== navClassOf(movement) || wheels.navWidth !== movement.navWidth) continue;
            const before = wheels.pathIndex < other.path.length - 1
                ? other.path[other.path.length - 2] : owner.getComponent(TransformComponent);
            if (!this.canDrive(movement, before, end)) continue;
            best = { other, owner, wheels, theirs };
            bestFar = far(theirs);
        }
        if (!best) return;
        const { other, owner, wheels, theirs } = best;
        other.path[other.path.length - 1] = end;
        plan.path.splice(movement.pathIndex, plan.path.length, theirs);
        [plan.targetX, other.targetX] = [other.targetX, plan.targetX];
        [plan.targetY, other.targetY] = [other.targetY, plan.targetY];
        for (const [unitEntity, mover, { targetX, targetY }] of [[entity, movement, plan], [owner, wheels, other]]) {
            mover.targetX = targetX;
            mover.targetY = targetY;
            const cmd = unitEntity.getComponent(CommandComponent);
            if (cmd?.currentCommand === "move" && cmd.commandTarget) {
                cmd.commandTarget = { ...cmd.commandTarget, x: targetX, y: targetY };
            }
        }
    }

    /** Is the straight way clear of terrain and buildings? */
    canDrive(movement, from, to) {
        const { navWidth } = movement;
        const { tileSize } = this.tileMap;
        const at = (pixels) => onTile(pixels / tileSize - navWidth / 2);
        return this.nav.layer(navClassOf(movement), navWidth).lineCost(at(from.x), at(from.y), at(to.x), at(to.y)) > 0;
    }

    update(deltaTime) {
        if (this.planner) {
            this.collectOrders();
            this.planner.update(this.stepsPerTick);
        }
        updateMarchGroups(this.groups, this.plans, this.world, this.tileMap, this.knots);
        for (const entity of this.entities) {
            const movement = entity.getComponent(MovementComponent);
            if (!movement) continue;
            if (!movement.isMoving || movement.path.length === 0) {
                const transform = entity.getComponent(TransformComponent);
                const velocity = entity.getComponent(VelocityComponent);
                if (movement.braking) {
                    stepBraking(movement, transform, velocity, deltaTime, (dx, dy) => (
                        !this.nav || movement.movementClass === "air"
                        || this.canDrive(movement, transform, { x: transform.x + dx, y: transform.y + dy })
                    ));
                    continue;
                }
                if (this.nav && movement.movementClass !== "air") {
                    this.evacuateUnitFromWall(entity);
                }
                if (velocity) velocity.vx = velocity.vy = 0;
                if (
                    Number.isFinite(movement.arrivalHeading)
                    && !entity.getComponent(CombatComponent)?.target?.active
                    && (this.crowd.bodies.get(entity.id)?.yieldTime ?? 0) <= 0
                ) {
                    if (velocity && hasHandling(movement)) {
                        movement.aimX = Math.cos(movement.arrivalHeading);
                        movement.aimY = Math.sin(movement.arrivalHeading);
                    } else {
                        const unit = entity.getComponent(UnitComponent);
                        if (unit) unit.facing = movement.arrivalHeading;
                        if (transform) transform.rotation = movement.arrivalHeading;
                    }
                }
                continue;
            }
            this.claimPlace(entity, movement);
            this.followPath(entity, deltaTime);
        }
        this.crowd.update(this.entities, deltaTime, this.crowdRules);
        this.knots.update(deltaTime);
        this.narrows.update(deltaTime);
        for (const entity of this.entities) {
            const movement = entity.getComponent(MovementComponent);
            const velocity = entity.getComponent(VelocityComponent);
            if (velocity && movement && hasHandling(movement)) turnHull(movement, entity.getComponent(TransformComponent), velocity, deltaTime);
        }
        for (const [id, plan] of this.plans) {
            const movement = this.world.getEntityById(id)?.getComponent(MovementComponent);
            if (movement) plan.index = movement.pathIndex;
        }
        if (this.debugMode) this.drawDebug();
    }

    applyGroupFacing(entity, movement, transform) {
        const plan = this.plans.get(entity.id);
        if (!plan?.group?.forward) return;
        const velocity = entity.getComponent(VelocityComponent);
        if (velocity && hasHandling(movement)) {
            movement.aimX = plan.group.forward.x;
            movement.aimY = plan.group.forward.y;
        } else if (Number.isFinite(plan.group.headingAngle)) {
            const unit = entity.getComponent(UnitComponent);
            if (unit) {
                unit.facing = plan.group.headingAngle;
                transform.rotation = plan.group.headingAngle;
            }
        }
    }

    /** Find units with a new target and send their orders to the planner, one request per goal. */
    collectOrders() {
        const requests = new Map();
        const ranks = new Map(); // one base rank per group order (5 slots for combined-arms echelons)
        for (const entity of this.entities) {
            const movement = entity.getComponent(MovementComponent);
            if (!movement) continue;
            if (!movement.isMoving || movement.targetX === null || movement.targetY === null) {
                const old = this.plans.get(entity.id);
                if (old?.group?.forward) {
                    this.applyGroupFacing(entity, movement, entity.getComponent(TransformComponent));
                }
                this.plans.delete(entity.id);
                continue;
            }
            const old = this.plans.get(entity.id);
            if (!old && movement.pathPlanned && Array.isArray(movement.path) && movement.path.length > 0) {
                const restoredRank = Number.isInteger(movement.planRank) && movement.planRank > 0
                    ? movement.planRank
                    : this.nextRank++;
                if (restoredRank >= this.nextRank) this.nextRank = restoredRank + 1;
                this.plans.set(entity.id, {
                    targetX: movement.targetX,
                    targetY: movement.targetY,
                    group: null,
                    slot: null,
                    marchRole: null,
                    speedCap: null,
                    rank: restoredRank,
                    path: movement.path,
                    index: movement.pathIndex,
                    stale: false
                });
                continue;
            }
            // setTarget() swaps in a new path array, which is how an order shows
            const ordered = !old || movement.path !== old.path;
            if (!ordered && !old.stale) continue;
            const order = ordered ? this.groupOrders.get(entity.id) : null;
            const group = ordered ? (order?.group ?? order ?? null) : old.group;
            const slot = ordered ? (order?.slot ?? null) : old.slot;
            const sameTarget = old && old.targetX === movement.targetX && old.targetY === movement.targetY;
            if (ordered && sameTarget && !old.stale && !group) {
                // The same order again, as units chasing a standing target give: keep going
                movement.path = old.path;
                movement.pathIndex = old.index;
                movement.pathPlanned = old.path.length > 0;
                continue;
            }
            let baseRank = ordered ? ranks.get(group?.id) : old.rank;
            if (baseRank === undefined) {
                if (group && (group.hasEchelons || group.formation === "column")) {
                    baseRank = this.nextRank;
                    this.nextRank += 50;
                } else {
                    baseRank = this.nextRank++;
                }
                if (group) ranks.set(group.id, baseRank);
            }
            let rank = baseRank;
            if (ordered && group && (group.hasEchelons || group.formation === "column") && slot) {
                const roleBase = baseRank + (MARCH_ROLE_ORDER[slot.marchRole] ?? 1) * 10;
                rank = slot.navWidth >= 2 && slot.wideIndex !== null && slot.wideIndex !== undefined
                    ? roleBase + Math.min(8, slot.wideIndex)
                    : roleBase + 9;
            }
            const plan = {
                targetX: movement.targetX,
                targetY: movement.targetY,
                group,
                slot,
                marchRole: slot?.marchRole ?? null,
                speedCap: null,
                rank,
                path: movement.path,
                index: 0,
                stale: false,
                pass: ordered ? null : old.pass // it keeps to its right in a narrow place (see Narrows)
            };
            movement.planRank = rank;
            if (ordered) this.knots.leave(entity.id); // a new order counts at once, also for one that makes way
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
        movement.pathPlanned = false;
        movement.arrivalDistance = WAYPOINT_DISTANCE;
        movement.groupArrivalDistance = plan.group?.arrivalRadius ?? 0;
        const velocity = entity.getComponent(VelocityComponent);
        if (velocity) velocity.vx = velocity.vy = 0;

        const { group } = plan;
        const goalX = group ? group.x : movement.targetX;
        const goalY = group ? group.y : movement.targetY;
        const { movementClass: rawClass, navWidth } = movement;
        const movementClass = rawClass === "naval" ? navalClassFor(entity, movement, this.unitDefs ?? null) : navClassOf(movement);
        const { tileSize } = this.tileMap;
        const goal = group ? `g${group.id}` : `${Math.floor(goalX / tileSize)},${Math.floor(goalY / tileSize)}`;
        const now = this.world.simTimeMs ?? 0;
        const mineAvoid = this.world?.mineSystem?.getAvoidZonesForEntity?.(entity) ?? [];
        const guns = this.world?.workDangerSystem?.zonesFor(entity, { x: movement.targetX, y: movement.targetY }) ?? [];
        const avoid = [...movement.avoid.filter(({ until }) => now < until), ...mineAvoid, ...guns];
        const key = `${movementClass}:${navWidth}:${goal}${avoid.length > 0 ? `:${entity.id}` : ""}`;
        if (!requests.has(key)) requests.set(key, { movementClass, width: navWidth, goalX, goalY, avoid, units: [] });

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
                const shaped = (
                    plan.group
                    && !plan.group.released
                    && this.tileMap
                    && plan.slot
                    && (plan.group.hasEchelons || plan.group.formation === "column")
                )
                    ? shapeMarchRoute(points, plan.slot, plan.group, this.tileMap, (a, b) => this.canDrive(movement, a, b))
                    : points;
                plan.path = plan.route = movement.path = shaped; // `route` stays when it goes round someone
                movement.pathIndex = 0;
                movement.pathPlanned = true;
                const body = plan.pass ? this.crowd.bodies.get(entity.id) : null;
                if (body) this.narrows.keepRight(body, plan);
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
        if (this.knots.isWaiting(entity.id)) {
            // It stays where it lets the others pass, also when one of them pushed it a little
            if (velocity) velocity.vx = velocity.vy = 0;
            return;
        }

        let dx = 0;
        let dy = 0;
        let distance = 0;
        for (;;) {
            const waypoint = movement.path[movement.pathIndex];
            if (waypoint) {
                dx = waypoint.x - transform.x;
                dy = waypoint.y - transform.y;
                distance = Math.sqrt(dx * dx + dy * dy);
                const isFinalLeg = movement.pathIndex === movement.path.length - 1;
                const isGuide = Boolean(waypoint.guide) && !isFinalLeg;
                const body = isFinalLeg && !this.knots.isMakingWay(entity.id) ? this.crowd?.bodies?.get(entity.id) : null;
                const crowded = Boolean(
                    body && (
                        body.circling >= 1.2
                        || (body.slow >= 0.7 && body.tries >= 1)
                    )
                );
                const reach = isGuide
                    ? Math.max(12, (this.tileMap?.tileSize || 48) * 0.45)
                    : (isFinalLeg && crowded)
                        ? Math.max(movement.arrivalDistance, movement.groupArrivalDistance || 0)
                        : movement.arrivalDistance;
                if (distance > reach && !this.canCutCorner(entity, movement, distance)) break;
                if (isFinalLeg && this.knots.isMakingWay(entity.id)) {
                    // Here it lets the others pass; its own order goes on afterwards
                    this.knots.wait(entity.id);
                    if (velocity) velocity.vx = velocity.vy = 0;
                    return;
                }
                movement.pathIndex++;
            }
            if (movement.pathIndex >= movement.path.length) {
                movement.stop();
                if (velocity) velocity.vx = velocity.vy = 0;
                this.applyGroupFacing(entity, movement, transform);
                this.plans.delete(entity.id);
                return;
            }
        }

        // Never overshoot the waypoint: past it could be a wall
        const baseSpeed = (typeof this.world?.getSpeedMultiplier === "function"
            ? movement.speed * this.world.getSpeedMultiplier(entity, movement, transform)
            : movement.speed) * getRaidLeaderSpeedMultiplier(entity, this.world, this.tileMap?.tileSize ?? 48);
        const speedCap = this.plans.get(entity.id)?.speedCap;
        const effectiveSpeed = movement.teamHold ? 0 : Math.min(baseSpeed, speedCap ?? Infinity, movement.escortCap ?? Infinity, movement.teamCap ?? Infinity, movement.fuelCap ?? Infinity);
        if (velocity && hasHandling(movement)) {
            const next = movement.path[movement.pathIndex + 1];
            const point = movement.path[movement.pathIndex];
            const wanted = steer(movement, transform, {
                dx, dy, distance, deltaTime,
                speed: effectiveSpeed,
                next: next ? { x: next.x - point.x, y: next.y - point.y } : null,
                isClear: (x, y) => {
                    if (!this.nav || movement.movementClass === "air") return true;
                    const there = { x: transform.x + x, y: transform.y + y };
                    return this.canDrive(movement, transform, there) && this.canDrive(movement, there, point);
                }
            });
            velocity.vx = wanted.vx;
            velocity.vy = wanted.vy;
            const length = Math.sqrt(wanted.vx * wanted.vx + wanted.vy * wanted.vy) || 1;
            movement.askedX = wanted.vx / length;
            movement.askedY = wanted.vy / length;
            return;
        }
        const step = Math.min(effectiveSpeed * deltaTime, distance);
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

    canCutCorner(entity, movement, distance) {
        const { path, pathIndex, movementClass } = movement;
        if (!this.nav || movementClass === "air" || pathIndex >= path.length - 1) return false;
        if (distance > CORNER_TILES * this.tileMap.tileSize) return false;
        const next = path[pathIndex + 1];
        if (path[pathIndex].around && !this.crowd.lineIsFree(entity.id, next)) return false;
        const from = entity.getComponent(TransformComponent);
        const body = this.crowd.bodies.get(entity.id);
        if (body && this.narrows.cutsIn(body, next)) return false;
        const mineAvoid = this.world?.mineSystem?.getAvoidZonesForEntity?.(entity) ?? [];
        if (mineAvoid.length > 0 && this.planner?.crossesAvoided?.({ avoid: mineAvoid }, from, next)) return false;
        return this.canDrive(movement, from, next);
    }

    /** The place of each unit of a group around a target, without sending anybody there. */
    layoutGroup(movers, targetX, targetY, options = {}) {
        const units = movers.map((entity) => {
            const t = entity.getComponent(TransformComponent);
            const m = entity.getComponent(MovementComponent);
            return {
                id: entity.id,
                entity,
                x: t ? t.x : 0,
                y: t ? t.y : 0,
                navWidth: this.tileMap ? m.navWidth : 1,
                movementClass: m.movementClass || "tracked"
            };
        });

        const layout = computeOrientedFormationSlots({
            units,
            targetX,
            targetY,
            dragEndX: options.endX,
            dragEndY: options.endY,
            formation: options.formation ?? this.groupMoveFormation,
            defaultSpacing: this.groupSpacing,
            tileMap: this.tileMap
        });
        return { units, layout };
    }

    /**
     * Send a group to one place (or stretched along a right-dragged line):
     * units share a route, march without crossing, orient to the approach or
     * drag line, clamp slots onto passable tiles, and settle inside DS19's
     * expanded arrival radius with zero perpetual orbiting (U04, Q43).
     */
    calculateGroupMovement(entities, targetX, targetY, options = {}) {
        const movers = entities.filter((entity) => entity.getComponent(MovementComponent));
        if (movers.length === 0) return null;
        const { units, layout } = this.layoutGroup(movers, targetX, targetY, options);

        const unitRadius = Math.max(
            12,
            ...movers.map((entity) => {
                const m = entity.getComponent(MovementComponent);
                return this.tileMap ? (m.navWidth || 1) * this.tileMap.tileSize * 0.35 : 18;
            })
        );
        const arrivalRadius = computeGroupArrivalRadius(WAYPOINT_DISTANCE, unitRadius, movers.length);
        const ts = this.tileMap?.tileSize || 48;
        let originX = 0;
        let originY = 0;
        for (const u of units) {
            originX += u.x;
            originY += u.y;
        }
        originX /= units.length;
        originY /= units.length;
        const mdx = layout.centerX - originX;
        const mdy = layout.centerY - originY;
        const mdLen = Math.hypot(mdx, mdy);
        const marchDir = mdLen > 1 ? { x: mdx / mdLen, y: mdy / mdLen } : layout.forward;

        let minStartProj = Infinity;
        let maxStartProj = -Infinity;
        for (const u of units) {
            const p = (u.x - originX) * marchDir.x + (u.y - originY) * marchDir.y;
            if (p < minStartProj) minStartProj = p;
            if (p > maxStartProj) maxStartProj = p;
        }
        const initialProjSpan = Math.max(0, maxStartProj - minStartProj);
        const maxLengthPx = options.maxLength
            ?? (Number.isFinite(options.maxLengthTiles) ? options.maxLengthTiles * ts : null)
            ?? this.maxGroupLength
            ?? Math.max(defaultMaxMarchLengthPx(units, ts), initialProjSpan + 2.5 * ts);

        const group = {
            id: this.nextGroupId++,
            x: layout.centerX,
            y: layout.centerY,
            size: movers.length,
            arrivalRadius,
            headingAngle: layout.headingAngle,
            forward: layout.forward,
            right: layout.right,
            isDrag: layout.isDrag,
            hasEchelons: Boolean(layout.hasEchelons),
            formation: layout.formation || "box",
            released: Boolean(options.fast),
            maxLengthPx,
            originX,
            originY,
            marchDirX: marchDir.x,
            marchDirY: marchDir.y,
            memberIds: layout.slots.map((s) => s.id)
        };
        if (group.hasEchelons || group.formation === "column" || group.size <= 12) {
            this.groups.set(group.id, group);
        }

        const wideCounts = new Map();
        const orderedSlots = [...layout.slots].sort((a, b) => (a.columnIndex ?? 0) - (b.columnIndex ?? 0));
        for (const slot of orderedSlots) {
            const movement = slot.entity.getComponent(MovementComponent);
            if (options.queued && movement.isMoving) {
                continue;
            }
            const navWidth = this.tileMap ? (movement.navWidth || 1) : 1;
            const roleKey = slot.marchRole || "tank";
            let wideIndex = null;
            if (navWidth >= 2) {
                wideIndex = wideCounts.get(roleKey) ?? 0;
                wideCounts.set(roleKey, wideIndex + 1);
            }
            movement.setTarget(slot.x, slot.y);
            movement.arrivalHeading = layout.headingAngle;
            movement.groupArrivalDistance = arrivalRadius;
            this.groupOrders.set(slot.id, {
                group,
                slot: {
                    marchRole: roleKey,
                    localRight: slot.localRight || 0,
                    localBack: slot.localBack || 0,
                    columnIndex: slot.columnIndex ?? 0,
                    wideIndex,
                    movementClass: movement.movementClass || "tracked",
                    navWidth
                }
            });
        }
        return layout;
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
            this.debugGraphics.label = "pathfinding-debug";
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
                g.moveTo(x, y);
                for (const point of rest) g.lineTo(point.x, point.y);
                g.stroke({ width, color, alpha });
            }
            for (const point of rest) g.circle(point.x, point.y, 4).fill({ color: 0xffff00, alpha: 0.9 });
        }
    }

    /** Where units of this side are untying a knot right now, for factories (U64). */
    getActiveKnotZones(side) {
        return this.knots.zones(side);
    }

    toJSON() {
        return {
            nextRank: this.nextRank,
            nextGroupId: this.nextGroupId,
            groups: [...this.groups.values()].map((g) => ({ ...g })),
            plans: [...this.plans.entries()].map(([id, p]) => ({
                id,
                targetX: p.targetX,
                targetY: p.targetY,
                groupId: p.group?.id ?? null,
                groupSnapshot: p.group && !this.groups.has(p.group.id) ? { ...p.group } : null,
                slot: p.slot ? { ...p.slot } : null,
                marchRole: p.marchRole ?? null,
                speedCap: p.speedCap ?? null,
                rank: p.rank,
                index: p.index ?? 0,
                stale: Boolean(p.stale),
                parking: Boolean(p.parking),
                pass: p.pass ? { place: p.pass.place, keys: [...p.pass.keys] } : null,
                fence: p.fence ? p.fence.map((part) => ({ ...part })) : null,
                // Its own route, where it goes round somebody at the moment
                route: p.route && p.route !== p.path ? p.route.map(({ x, y }) => ({ x, y })) : null,
                hasRoute: Boolean(p.route),
                hasPath: Array.isArray(p.path) && p.path.length > 0
            })),
            crowd: this.crowd ? this.crowd.toJSON() : null,
            knots: this.knots.toJSON(),
            narrows: this.narrows.toJSON()
        };
    }

    restoreFromJSON(snapshot) {
        if (!snapshot || typeof snapshot !== "object") return;
        this.nextRank = Number.isInteger(snapshot.nextRank) ? snapshot.nextRank : 1;
        this.nextGroupId = Number.isInteger(snapshot.nextGroupId) ? snapshot.nextGroupId : 1;
        this.groups.clear();
        for (const group of Array.isArray(snapshot.groups) ? snapshot.groups : []) {
            if (group && group.id !== undefined) {
                this.groups.set(group.id, { ...group });
            }
        }
        this.plans.clear();
        this.groupOrders.clear();
        for (const entry of Array.isArray(snapshot.plans) ? snapshot.plans : []) {
            const entity = this.world?.getEntityById(entry.id);
            const movement = entity?.getComponent(MovementComponent);
            if (!entity || !movement) continue;
            const group = entry.groupId !== null && entry.groupId !== undefined
                ? (this.groups.get(entry.groupId) || (entry.groupSnapshot ? { ...entry.groupSnapshot } : null))
                : null;
            const hasRestoredPath = Boolean(entry.hasPath) && Array.isArray(movement.path) && movement.path.length > 0;
            movement.pathPlanned = hasRestoredPath;
            movement.planRank = entry.rank ?? 0;
            this.plans.set(entry.id, {
                targetX: entry.targetX,
                targetY: entry.targetY,
                group,
                slot: entry.slot ? { ...entry.slot } : null,
                marchRole: entry.marchRole ?? null,
                speedCap: entry.speedCap ?? null,
                rank: entry.rank,
                path: hasRestoredPath ? movement.path : [],
                route: entry.route ?? (entry.hasRoute && hasRestoredPath ? movement.path : undefined),
                index: entry.index ?? movement.pathIndex ?? 0,
                stale: hasRestoredPath ? Boolean(entry.stale) : true,
                parking: Boolean(entry.parking),
                pass: entry.pass ?? null,
                fence: entry.fence ?? null
            });
        }
        if (this.crowd && snapshot.crowd) {
            this.crowd.restoreFromJSON(snapshot.crowd, this.world);
        }
        this.knots.restoreFromJSON(snapshot.knots);
        this.narrows.restoreFromJSON(snapshot.narrows);
    }

    destroy() {
        if (this.world?.pathfindingSystem === this) delete this.world.pathfindingSystem;
        super.destroy();
    }

    getStats() {
        return {
            plans: this.plans.size,
            waiting: this.planner ? this.planner.requests.length + (this.planner.active ? 1 : 0) : 0,
            ...(this.planner ? this.planner.stats : {})
        };
    }
}
