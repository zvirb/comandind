/**
 * Keeps units from standing on or driving through one another (U06).
 *
 * PathfindingSystem first gives every moving unit the velocity its route asks
 * for. The crowd then takes the units one by one, oldest order first, and lets
 * each move only to a spot that no other unit holds. Nobody can end a step
 * inside someone else, because a spot is checked against where the units
 * before it are going and where the units after it still stand.
 *
 * A unit whose way is blocked tries, in this order:
 *  1. slide past, keeping right, so that two streams pass each other;
 *  2. ask a standing unit of its own side to step out of the way;
 *  3. wait, and after STUCK_TIME look for a way around (see Detour). Two units
 *     of one side that meet where neither can pass: the later order backs off,
 *     or within one order the one that has further to go.
 *  4. where whole groups block each other, one of them makes way (see Knots).
 *
 * Only plain arithmetic and square roots, so every computer in a match gets
 * the same answer.
 */
import { hasTurn, roundOfTurns } from "../ecs/takingTurns.js";
import { CommandComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent } from "../ecs/Component.js";
import { NEUTRAL_FACTION } from "../data/gameData.js";
import { HarvesterComponent } from "../ecs/ResourceComponents.js";
import { teamKeyOf } from "../ecs/combat/targeting.js";
import { canCrushInfantry } from "../ecs/combat/infantryCrush.js";
import { Detour } from "./Detour.js";
import { hasHandling, lookAlong } from "./Handling.js";
import { navClassOf } from "./NavMap.js";

const PLAIN_TILE = 48; // size of a tile where there is no map
const INFANTRY_RADIUS = 9;
const SIDE_GAP = 2; // free pixels each side of a vehicle that fills its tiles
const CELL = 96;
const EPS = 0.01;

/** Seconds without getting on before a unit counts as stuck, and at most between two tries to get round. */
const STUCK_TIME = 0.7;
const LONGEST_WAIT = 5;
/** Slower than this share of its speed is not getting on. */
const SLOW = 0.25;
/** Seconds of getting on after which earlier tries are forgotten. */
const CALM_TIME = 3;
/** Seconds a unit drives about near its goal without getting closer before it stops there. */
const CIRCLE_TIME = 6;
/** Seconds without getting nearer after which a unit in front of parked strangers stays where it is. */
const LONGEST_CIRCLE = 30;
/** The radius in pixels, that of a tank, after which the size of a full parking place is reckoned. */
const FULL_PLACE = 22;
/** After this many tries a unit no longer settles for a place still further from its goal. */
const MOST_TRIES = 3;
/** Seconds a unit keeps stepping aside after it was asked, and keeps to the side it chose. */
const YIELD_TIME = 0.4;
const BACK_OFF_TIME = 1.5;
/** A unit on hold goes back to its post once no friend has driven within so many tiles for that many seconds. */
const POST_ROOM = 2.8;
const POST_CLEAR_TIME = 0.5;
/** Seconds without room to step aside, after which a unit on its way stops trying to. */
const BOXED_TIME = 3;
const SIDE_TIME = 0.6;
/**
 * A truck or harvester that has been on its way for so many seconds without leaving a place of this many tiles is
 * wedged, for instance between a pit wall and an unpacked mine. It then squeezes past units of its side that can't move.
 */
const WEDGED_TIME = 20;
const WEDGED_TILES = 1.5;
/** How near the middles may come then, as a share of the room that both take. */
const SQUEEZE = 0.75;
const DETOURS_PER_TICK = 3;

/** Directions to try, as [cos, sin] of 30, 60 and 90 degrees off the way. */
const SLIDES = [[0.8660254, 0.5], [0.5, 0.8660254], [0, 1]];
/** Where to go when asked to move: out of the asker's way, or, in a packed crowd, straight away from the push. */
const STEP_ASIDE = [[0, 1], [0.70710678, 0.70710678], [0, -1], [0.70710678, -0.70710678], [1, 0]];
const STEP_AWAY = [[1, 0], [0.70710678, 0.70710678], [0.70710678, -0.70710678], [0, 1], [0, -1]];
/** Ways out for units that stand on exactly the same point. */
const SPREAD = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.70710678, 0.70710678], [-0.70710678, -0.70710678],
    [0.70710678, -0.70710678], [-0.70710678, 0.70710678]];

/** Steps to the places round a point, nearest first. */
const RINGS = Array.from({ length: 17 * 17 }, (_, i) => [(i % 17) - 8, Math.floor(i / 17) - 8])
    .sort(([ax, ay], [bx, by]) => ax * ax + ay * ay - bx * bx - by * by);
/** How much a place on the unit's own side counts against one nearer to the point. */
const OWN_SIDE = 0.5;

/** Half the room a unit takes, in pixels. Units are round here, so they can turn on the spot. */
export function bodyRadius(movement, tileSize = PLAIN_TILE) {
    if (movement.bodyRadius) return movement.bodyRadius;
    if (movement.movementClass === "infantry") return INFANTRY_RADIUS;
    return (movement.navWidth * tileSize) / 2 - SIDE_GAP;
}

/** Distance between the middles of two units standing side by side, with a little slack. 0 if either is no unit. */
export function touchingDistance(entity, other, tileSize = PLAIN_TILE) {
    const a = entity.getComponent(MovementComponent);
    const b = other.getComponent(MovementComponent);
    return a && b ? bodyRadius(a, tileSize) + bodyRadius(b, tileSize) + 8 : 0;
}

export class Crowd {
    /** `nav` is the NavMap to stay on, or null where there is no map. */
    constructor(nav = null, world = null) {
        this.world = world;
        this.bodies = new Map(); // entity id -> body, kept between steps
        this.list = [];
        this.cells = new Map();
        this.largest = 0;
        this.stats = { detours: 0 };
        this.knots = null; // set by PathfindingSystem
        this.narrows = null; // the same
        this.setNav(nav);
    }

    setNav(nav) {
        this.nav = nav;
        this.tileSize = nav ? nav.map.tileSize : PLAIN_TILE;
        this.detour = nav ? new Detour(nav) : null;
    }

    /** The map grew: `shift` as in MapShift. */
    shiftPosition(shift) {
        for (const body of this.bodies.values()) {
            body.post = shift.point(body.post);
            if (body.wedge) body.wedge = { ...shift.point(body.wedge), time: body.wedge.time };
            if (body.goalX === null) continue;
            body.goalX += shift.x;
            body.goalY += shift.y;
            body.spot = shift.point(body.spot);
        }
    }

    remove(id) {
        this.bodies.delete(id);
    }

    // ------------------------------------------------------------ one step
    /**
     * Turn the wanted velocities into ones that keep everybody apart.
     * `rankOf(entity)`: number of the order the unit follows, low = given first.
     * `onReroute(entity, points)`: the unit has a new route, or needs one from
     * the planner if `points` is null.
     */
    update(entities, deltaTime, { rankOf, onReroute, speedOf = null, capOf = null, groupIdOf = null }) {
        this.deltaTime = deltaTime;
        this.onReroute = onReroute;
        this.collect(entities, rankOf, speedOf, capOf, groupIdOf);
        for (const body of this.list) {
            if (!body.free && body.velocity && (body.entity.deployed || body.unit?.canMove === false)) {
                body.velocity.vx = body.velocity.vy = 0;
            }
        }
        const movers = this.list.filter((body) => body.moving && body.free)
            .sort(goesFirst);
        for (const body of movers) this.drive(body);
        const round = roundOfTurns(this.list.length);
        for (const body of this.list) {
            if (!body.moving && body.free) this.stand(body, hasTurn(body.entity, body.entity.world, round));
        }
        for (const body of this.list) {
            if (body.post) this.returnToPost(body);
        }
        this.helpStuck(movers);
    }

    collect(entities, rankOf, speedOf = null, capOf = null, groupIdOf = null) {
        this.list.length = 0;
        this.cells.clear();
        this.largest = 0;
        for (const entity of entities) {
            if (!entity.active) continue;
            const transform = entity.getComponent(TransformComponent);
            if (!transform) continue;
            const movement = entity.getComponent(MovementComponent);
            if (!movement) {
                const wreck = entity.getComponent("WreckComponent");
                if (!wreck || wreck.isAir || wreck.isNaval || wreck.towedById) continue;
                let wBody = this.bodies.get(entity.id);
                if (!wBody || wBody.entity !== entity) {
                    wBody = {
                        entity, id: entity.id, side: 0, sideTime: 0, slow: 0, tries: 0, calm: 0, closest: Infinity, circling: 0, spot: null, mark: Infinity, path: null, index: 0,
                        yieldTime: 0, yieldHoldTime: 0, backingLane: false, yieldX: 0, yieldY: 0, yieldFor: null, yieldFrom: null, yieldSide: 1, boxed: 0, held: false, strayed: false, stopped: true, goalX: null, goalY: null,
                        isWreck: true, isHauler: false, cargoLoad: 0, knotShift: 0, groupId: null,
                        post: null, postClear: 0, wedge: null
                    };
                    this.bodies.set(entity.id, wBody);
                }
                const navW = wreck.wreckClass === "heavy" ? 2 : 1;
                wBody.isWreck = true;
                wBody.isHauler = false;
                wBody.cargoLoad = 0;
                wBody.knotShift = 0;
                wBody.groupId = null;
                wBody.movement = { isMoving: false, path: [], pathIndex: 0, movementClass: "tracked", navWidth: navW };
                wBody.velocity = null;
                wBody.unit = null;
                wBody.transform = transform;
                wBody.x = transform.x;
                wBody.y = transform.y;
                wBody.r = wreck.wreckClass === "heavy" ? this.tileSize * 0.9 : this.tileSize * 0.46;
                wBody.air = false;
                wBody.faction = null;
                wBody.speed = 0;
                wBody.pace = 0;
                wBody.free = false;
                wBody.moving = false;
                wBody.rank = Infinity;
                wBody.left = 0;
                wBody.blocker = null;
                this.largest = Math.max(this.largest, wBody.r);
                this.list.push(wBody);
                this.insert(wBody);
                continue;
            }
            let body = this.bodies.get(entity.id);
            if (!body || body.entity !== entity) {
                body = {
                    entity, id: entity.id, side: 0, sideTime: 0, slow: 0, tries: 0, calm: 0, closest: Infinity, circling: 0, spot: null, mark: Infinity, path: null, index: 0,
                    yieldTime: 0, yieldHoldTime: 0, backingLane: false, yieldX: 0, yieldY: 0, yieldFor: null, yieldFrom: null, yieldSide: 1, boxed: 0, held: false, strayed: false, stopped: true, goalX: null, goalY: null,
                    isWreck: false, isHauler: false, cargoLoad: 0, knotShift: 0, groupId: null,
                    post: null, postClear: 0, wedge: null
                };
                this.bodies.set(entity.id, body);
            }
            const unit = entity.getComponent(UnitComponent);
            const velocity = entity.getComponent(VelocityComponent);
            const hauler = entity.getComponent("MetalTruckComponent")
                ?? entity.getComponent(HarvesterComponent)
                ?? entity.getComponent("FoodHarvesterComponent");
            body.isWreck = false;
            body.isHauler = Boolean(hauler);
            body.cargoLoad = hauler?.currentLoad ?? 0;
            body.movement = movement;
            body.velocity = velocity;
            body.unit = unit;
            body.transform = transform;
            body.x = transform.x;
            body.y = transform.y;
            body.r = bodyRadius(movement, this.tileSize);
            body.air = movement.movementClass === "air";
            body.faction = unit ? (unit.playerId ?? unit.faction) : null;
            body.team = null; // looked up when somebody asks
            body.speed = speedOf ? speedOf(entity, movement, transform) : movement.speed;
            body.pace = capOf ? Math.min(body.speed, capOf(entity)) : body.speed; // what its march order lets it do
            // Unpacked mines and the like stay where they are
            body.free = Boolean(velocity) && body.speed > 0 && !entity.deployed && unit?.canMove !== false;
            // One that lets others pass stands beside their way, and makes room like any other standing unit
            body.moving = movement.isMoving && !movement.teamHold && movement.path.length > 0 && !this.knots?.isWaiting(entity.id);
            const knotShift = this.knots?.rankShift(entity.id) ?? 0;
            body.knotShift = body.moving ? knotShift : 0;
            body.rank = body.moving ? rankOf(entity) + knotShift : Infinity;
            body.groupId = body.moving && groupIdOf ? groupIdOf(entity) : null;
            body.left = body.moving ? routeLeft(movement, body.x, body.y) : 0;
            body.blocker = null;
            if (!movement.isMoving) {
                // Whatever it is told next is a new trip, also to the same place: trucks ask again after a stop
                body.spot = null;
                body.stopped = true;
            }
            if (body.moving && (body.stopped || body.goalX !== movement.targetX || body.goalY !== movement.targetY)) {
                // A chased enemy moves a little all the time: that is still the same trip
                const far = body.stopped
                    || squareTo(movement.targetX, movement.targetY, body.goalX, body.goalY) > CELL * CELL;
                body.spot = null;
                if (far) {
                    body.slow = body.tries = body.circling = 0;
                    body.closest = Infinity;
                }
                body.stopped = false;
                body.goalX = movement.targetX;
                body.goalY = movement.targetY;
            }
            if (body.moving && body.isHauler) this.watchWedge(body);
            this.largest = Math.max(this.largest, body.r);
            this.list.push(body);
            this.insert(body);
        }
    }

    /** A short stop, as when a truck gives up and asks for a new route, doesn't start the time again. */
    watchWedge(body) {
        const { wedge } = body;
        const reach = WEDGED_TILES * this.tileSize;
        if (wedge && squareTo(wedge.x, wedge.y, body.x, body.y) <= reach * reach) wedge.time += this.deltaTime;
        else body.wedge = { x: body.x, y: body.y, time: 0 };
    }

    /** Does a wedged truck squeeze past this one, which can't make way? */
    squeezesPast(body, other) {
        return body.moving && body.wedge?.time >= WEDGED_TIME && !other.free && !other.isWreck && this.isFriend(body, other);
    }

    /** How far apart the middles of two bodies stay. */
    roomOf(body, other) {
        return (body.r + other.r) * (this.squeezesPast(body, other) ? SQUEEZE : 1);
    }

    insert(body) {
        body.cell = Math.floor(body.x / CELL) * 65536 + Math.floor(body.y / CELL);
        const cell = this.cells.get(body.cell);
        if (cell) cell.push(body);
        else this.cells.set(body.cell, [body]);
    }

    /** Move a body to where it will be, so that the ones after it see it there. */
    place(body, x, y) {
        const cell = this.cells.get(body.cell);
        cell.splice(cell.indexOf(body), 1);
        body.x = x;
        body.y = y;
        this.insert(body);
    }

    /** Call `visit` for every other body that could touch `body` within `reach` pixels. */
    near(body, reach, visit) {
        const range = body.r + this.largest + reach;
        const x1 = Math.floor((body.x + range) / CELL);
        const y1 = Math.floor((body.y + range) / CELL);
        for (let cx = Math.floor((body.x - range) / CELL); cx <= x1; cx++) {
            for (let cy = Math.floor((body.y - range) / CELL); cy <= y1; cy++) {
                const cell = this.cells.get(cx * 65536 + cy);
                if (!cell) continue;
                for (const other of cell) {
                    if (other !== body && other.air === body.air) visit(other);
                }
            }
        }
    }

    // ------------------------------------------------------------ moving
    /** The unit would like to go (dx, dy) in this step. Do that, or the best there is. */
    drive(body) {
        const { velocity } = body;
        const around = [];
        const reach = body.speed * this.deltaTime + 1;
        this.near(body, reach, (other) => {
            const x = body.x - other.x;
            const y = body.y - other.y;
            const room = body.r + other.r + reach;
            if (x * x + y * y < room * room) around.push(other);
        });
        body.around = around;

        const dx = velocity.vx * this.deltaTime;
        const dy = velocity.vy * this.deltaTime;
        const step = Math.sqrt(dx * dx + dy * dy);
        if (step < EPS) return;
        let ux = dx / step;
        let uy = dy / step;
        this.countProgress(body);

        if (body.yieldTime > 0) {
            body.yieldTime -= this.deltaTime;
            body.boxed = this.stepAside(body) ? 0 : body.boxed + this.deltaTime;
            // No room to step aside for all that time: carrying on along its own route may be what makes some
            if (body.boxed < BOXED_TIME) return;
        } else {
            body.boxed = 0;
            body.backingLane = false;
        }
        // Started on top of someone: drift apart on the way
        const apart = this.pushOut(body, around);
        if (!apart && body.yieldHoldTime > 0) {
            body.yieldHoldTime -= this.deltaTime;
            this.halt(body);
            return;
        }
        if (apart) {
            const x = ux + apart.x;
            const y = uy + apart.y;
            const length = Math.sqrt(x * x + y * y);
            if (length > EPS) {
                ux = x / length;
                uy = y / length;
            }
        }

        // Straight on, unless it was pushed off its line and ground is now in the way
        for (const part of [1, 0.5, 0.2]) {
            if (this.go(body, ux * step * part, uy * step * part, !body.strayed && !apart)) {
                return;
            }
        }
        const { blocker } = body;
        if (blocker) {
            if (this.arrivedBeside(body, blocker)) return;
            if (blocker.movement.isMoving || !sameGoal(body, blocker)) this.askAside(body, blocker, ux, uy);
        }
        const slid = this.slide(body, blocker, ux, uy, step);
        if (!slid && blocker && blocker.moving
            && body.isHauler && blocker.isHauler
            && this.obeys(body, blocker)
            && !(body.groupId !== null && body.groupId === blocker.groupId)
            && !this.knots?.has(body.id)
            && !this.knots?.has(blocker.id)
            && goesFirst(body, blocker) < 0) {
            const bx = blocker.velocity?.vx ?? 0;
            const by = blocker.velocity?.vy ?? 0;
            const bLen = Math.hypot(bx, by);
            let opposing = false;
            if (bLen > EPS) {
                opposing = (ux * (bx / bLen) + uy * (by / bLen)) < -0.6;
            } else {
                const bp = blocker.movement?.path?.[blocker.movement.pathIndex];
                if (bp) {
                    const px = bp.x - blocker.x;
                    const py = bp.y - blocker.y;
                    const pLen = Math.hypot(px, py);
                    opposing = pLen > EPS && (ux * (px / pLen) + uy * (py / pLen)) < -0.6;
                }
            }
            if (opposing) {
                this.askAside(body, blocker, ux, uy, body, true);
            }
        }
    }

    slide(body, blocker, ux, uy, step) {
        if (body.sideTime <= 0) {
            // Pass on the side that is nearer; keep right when it is about even
            const across = blocker ? ux * (blocker.y - body.y) - uy * (blocker.x - body.x) : 0;
            const even = blocker ? (body.r + blocker.r) * 0.3 : 1;
            body.side = across > even ? -1 : 1;
        }
        body.sideTime -= this.deltaTime;
        for (const side of [body.side, -body.side]) {
            for (const [cos, sin] of SLIDES) {
                const x = (ux * cos - uy * sin * side) * step;
                const y = (uy * cos + ux * sin * side) * step;
                if (this.go(body, x, y) || this.go(body, x * 0.4, y * 0.4)) {
                    body.strayed = true;
                    if (body.side !== side || body.sideTime <= 0) {
                        body.side = side;
                        body.sideTime = SIDE_TIME;
                    }
                    return true;
                }
            }
        }
        this.halt(body);
        return false;
    }

    /**
     * A unit without orders: make room when asked, or when it stands on someone.
     * `looks`: whether it checks for that in this step; in a very large army they take turns.
     */
    stand(body, looks = true) {
        body.held = false;
        body.movement.askedX = body.movement.askedY = 0;
        if (body.yieldTime > 0) {
            body.yieldTime -= this.deltaTime;
            this.stepAside(body);
            return;
        }
        body.backingLane = false;
        if (body.yieldHoldTime > 0) {
            body.yieldHoldTime = Math.max(0, body.yieldHoldTime - this.deltaTime);
        }
        if (!looks) return;
        const touching = [];
        this.near(body, 0, (other) => touching.push(other));
        body.around = touching;
        const apart = this.pushOut(body, touching);
        if (!apart) return;
        const step = Math.min(body.speed * this.deltaTime, apart.depth);
        for (const [cos, sin] of [[1, 0], ...SLIDES, ...SLIDES.map(([c, s]) => [c, -s])]) {
            const x = apart.x * cos - apart.y * sin;
            const y = apart.y * cos + apart.x * sin;
            if (this.go(body, x * step, y * step) || this.go(body, x * step * 0.3, y * step * 0.3)) return;
        }
        // Hemmed in: the ones around it have to make room first
        for (const other of touching) {
            if (!other.moving) this.askAside(body, other, apart.x, apart.y);
        }
    }

    canDriveOver(body, other) {
        if (!body || !other || body.isWreck || other.isWreck || body.air || other.air) return false;
        // Asked for every pair that meets, and most are two soldiers or two vehicles: settle those here
        if (body.movement.movementClass !== "tracked") return false;
        if (other.movement.movementClass !== "infantry" && other.unit?.unitClass !== "infantry") return false;
        return canCrushInfantry(body.entity, other.entity, this.world ?? body.entity?.world ?? null);
    }

    /** Which way leads out of the bodies this one overlaps, or null. */
    pushOut(body, others) {
        let x = 0;
        let y = 0;
        let depth = 0;
        for (const other of others) {
            const dx = body.x - other.x;
            const dy = body.y - other.y;
            const room = this.roomOf(body, other);
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (distance >= room - 0.5) continue;
            if (body.moving && this.canDriveOver(body, other)) continue;
            if ((body.moving || other.moving) && slipsPast(body, other)) continue;
            const [ex, ey] = distance > EPS ? [dx / distance, dy / distance] : this.spread(body, other);
            x += ex * (room - distance);
            y += ey * (room - distance);
            depth = Math.max(depth, room - distance);
        }
        if (depth === 0) return null;
        const length = Math.sqrt(x * x + y * y);
        if (length > EPS) return { x: x / length, y: y / length, depth };
        const [sx, sy] = SPREAD[body.id % SPREAD.length];
        return { x: sx, y: sy, depth };
    }

    /** Two units on the same point go opposite ways. */
    spread(body, other) {
        const pair = (Math.min(body.id, other.id) * 3 + Math.max(body.id, other.id)) % (SPREAD.length / 2);
        return SPREAD[pair * 2 + (body.id < other.id ? 0 : 1)];
    }

    /**
     * Take the step if nobody holds that spot and the ground allows it.
     * `onRoute`: the planner already checked the ground.
     */
    go(body, dx, dy, onRoute = false) {
        const x = body.x + dx;
        const y = body.y + dy;
        let blocker = null;
        let deepest = 0;
        let overlapNow = 0;
        let overlapThen = 0;
        for (const other of body.around) {
            const room = this.roomOf(body, other);
            const now = squareTo(other.x, other.y, body.x, body.y);
            const then = squareTo(other.x, other.y, x, y);
            if (now >= room * room && then >= room * room) continue;
            if (this.canDriveOver(body, other) || slipsPast(body, other)) continue;
            if (now < (room - 0.5) * (room - 0.5)) overlapNow += room - Math.sqrt(now);
            if (then >= room * room) continue;
            const depth = room - Math.sqrt(then);
            overlapThen += depth;
            if (depth > deepest) {
                deepest = depth;
                blocker = other;
            }
        }
        // Already on top of someone, as after a crowded start: any step that gets it further out is fine
        if (overlapNow > 0 && overlapThen < overlapNow) blocker = null;
        if (blocker) {
            if (!body.blocker) body.blocker = blocker;
            return false;
        }
        if (overlapNow === 0 && this.narrows?.crossesMiddle(body, x, y)) return false;
        if (!onRoute && !this.groundIsClear(body, x, y)) {
            // A wall or a narrow lane: go along it if that is more or less the way
            const wide = Math.abs(dx) > Math.abs(dy);
            const across = wide ? dy : dx;
            const length = wide ? dx : dy;
            if (across === 0 || Math.abs(across) > Math.abs(length) * 0.8) return false;
            return this.go(body, wide ? dx : 0, wide ? 0 : dy);
        }
        body.velocity.vx = dx / this.deltaTime;
        body.velocity.vy = dy / this.deltaTime;
        this.place(body, x, y);
        const { unit, transform } = body;
        // Edging forward is not worth turning for
        const turn = body.speed * this.deltaTime * 0.35;
        if (unit && dx * dx + dy * dy > turn * turn) {
            if (hasHandling(body.movement)) {
                const reversing = body.backingLane && body.yieldTime > 0
                    && (dx * (body.movement.hullX ?? 1) + dy * (body.movement.hullY ?? 0)) < -0.1;
                if (reversing) {
                    body.movement.pace = -Math.hypot(body.velocity.vx, body.velocity.vy);
                } else {
                    lookAlong(body.movement, dx, dy);
                }
            } else {
                unit.facing = Math.atan2(dy, dx);
                transform.rotation = unit.facing;
            }
        }
        return true;
    }

    halt(body) {
        body.velocity.vx = body.velocity.vy = 0;
    }

    groundIsClear(body, x, y) {
        if (!this.nav || body.air) return true;
        const layer = this.nav.layer(navClassOf(body.movement), body.movement.navWidth);
        const half = layer.width / 2;
        const at = (pixels, hair) => onTile(pixels / this.tileSize - half, hair);
        const clear = (fromX, fromY, hair) => layer.lineCost(at(fromX, hair), at(fromY, hair), at(x, hair), at(y, hair)) > 0;
        if (clear(body.x, body.y)) return true;
        // Touching a wall by a pixel or two, as cutting corners can leave it: let it off again,
        // but never across a cliff edge or pit wall (M51).
        if (!this.standsClear(layer, at(body.x), at(body.y)) && clear(x, y, LOOSE_HAIR)) {
            const map = this.nav.map;
            if (typeof map?.isCliffEdge === "function") {
                const cx0 = Math.floor(body.x / this.tileSize);
                const cy0 = Math.floor(body.y / this.tileSize);
                const cx1 = Math.floor(x / this.tileSize);
                const cy1 = Math.floor(y / this.tileSize);
                if (cx0 !== cx1 || cy0 !== cy1) {
                    if (Math.abs(cx0 - cx1) + Math.abs(cy0 - cy1) === 1 && map.isCliffEdge(cx0, cy0, cx1, cy1)) {
                        return false;
                    }
                    if (cx0 !== cx1 && cy0 !== cy1 && (
                        map.isCliffEdge(cx0, cy0, cx1, cy0)
                        || map.isCliffEdge(cx1, cy0, cx1, cy1)
                        || map.isCliffEdge(cx0, cy0, cx0, cy1)
                        || map.isCliffEdge(cx0, cy1, cx1, cy1)
                    )) {
                        return false;
                    }
                }
            }
            return true;
        }
        return false;
    }

    standsClear(layer, x, y) {
        return layer.lineCost(x, y, x, y) > 0;
    }

    /** Does the unit stand well inside something, such as a building that went up over it? */
    isBuiltOver({ x, y, movement }) {
        const layer = this.nav.layer(navClassOf(movement), movement.navWidth);
        const at = (pixels) => onTile(pixels / this.tileSize - layer.width / 2, LOOSE_HAIR);
        return !this.standsClear(layer, at(x), at(y));
    }

    // ------------------------------------------------------------ giving way
    /** Can `other` be told to move for a unit of `body`'s side, or of an ally? */
    obeys(body, other) {
        return other.free && this.isFriend(body, other);
    }

    /** Units of one side, and of allies, make way for each other. */
    isFriend(a, b) {
        if (a.faction === null || b.faction === null) return false;
        if (a.faction === b.faction) return true;
        a.team ??= teamKeyOf(a.entity);
        b.team ??= teamKeyOf(b.entity);
        return a.team !== null && a.team === b.team;
    }

    /** `asker` is the unit that has to get through; `body` may only be passing its request on. */
    askAside(body, other, ux, uy, asker = body, backingLane = false) {
        if (!this.obeys(body, other)) return;
        if (other.moving) {
            // On its way too: it backs off only when neither gets on (or head-on in a lane), and the lower priority gives way
            const comesOut = this.narrows?.comesOutTo(asker, other); // those who wait to get in let it out at once
            if (!comesOut && !backingLane && !body.held && body.yieldTime <= 0) return;
            if (other === asker || (!comesOut && goesFirst(other, asker) < 0)) return;
            if (this.knots?.isMakingWay(other.id)) return; // it is on its way out already
            if (backingLane && this.knots?.has(other.id)) return;
        }
        if (other.yieldTime > 0 && other.yieldFor !== asker && goesFirst(other.yieldFor, asker) < 0) return;
        if (!other.moving && !other.post && isOnHold(other)) {
            other.post = { x: other.x, y: other.y };
            other.postClear = 0;
        }
        other.yieldTime = other.moving ? BACK_OFF_TIME : YIELD_TIME;
        if (backingLane) other.backingLane = true;
        other.yieldX = ux;
        other.yieldY = uy;
        other.yieldFor = asker;
        other.yieldFrom = body;
        // Leave towards the side it already stands on
        const across = ux * (other.y - body.y) - uy * (other.x - body.x);
        other.yieldSide = across >= 0 ? 1 : -1;
    }

    /** A unit on hold that made way goes back to where it stood, once nobody drives past there any more. */
    returnToPost(body) {
        const { post, movement } = body;
        if (movement.isMoving || !isOnHold(body)) {
            body.post = null; // it has other orders now
            return;
        }
        const room = POST_ROOM * this.tileSize;
        const isBusy = body.yieldTime > 0 || this.list.some((other) => other !== body && other.moving && other.air === body.air
            && this.isFriend(body, other)
            && (squareTo(other.x, other.y, body.x, body.y) < room * room || squareTo(other.x, other.y, post.x, post.y) < room * room));
        body.postClear = isBusy ? 0 : body.postClear + this.deltaTime;
        if (body.postClear < POST_CLEAR_TIME) return;
        body.post = null;
        if (squareTo(body.x, body.y, post.x, post.y) > body.r * body.r / 4) movement.setTarget(post.x, post.y);
    }

    /** Get out of the asker's way. False if there is no room to. */
    stepAside(body) {
        const step = body.speed * this.deltaTime;
        const { yieldX, yieldY, yieldSide } = body;
        if (!body.moving) {
            body.around = [];
            this.near(body, step + 1, (other) => body.around.push(other));
        }
        const directions = body.backingLane
            ? [[0, 1], [0, -1], [0.70710678, 0.70710678], [0.70710678, -0.70710678], [1, 0]]
            : (body.yieldFrom === body.yieldFor ? STEP_ASIDE : STEP_AWAY);
        for (const [cos, sin] of directions) {
            const s = sin * yieldSide;
            if (this.go(body, (yieldX * cos - yieldY * s) * step, (yieldY * cos + yieldX * s) * step)) {
                body.strayed = true;
                if (body.backingLane && cos === 0) {
                    body.backingLane = false;
                    body.yieldHoldTime = 1.2;
                    body.yieldTime = 0;
                }
                return true;
            }
        }
        this.halt(body);
        // No room: pass the request on, outwards, until it reaches someone who has
        for (const other of body.around) {
            const x = other.x - body.x;
            const y = other.y - body.y;
            const room = body.r + other.r + step;
            const distance = Math.sqrt(x * x + y * y);
            if (distance < room && distance > EPS && x * yieldX + y * yieldY > -0.3 * distance) {
                this.askAside(body, other, x / distance, y / distance, body.yieldFor, body.backingLane && Boolean(other.isHauler));
            }
        }
        return false;
    }

    /** Is nobody standing on the straight line from this unit to a point? */
    lineIsFree(id, to) {
        const body = this.bodies.get(id);
        if (!body) return true;
        const dx = to.x - body.x;
        const dy = to.y - body.y;
        const length = dx * dx + dy * dy || 1;
        for (const other of this.list) {
            if (other === body || other.moving || other.air !== body.air) continue;
            const t = Math.max(0, Math.min(1, ((other.x - body.x) * dx + (other.y - body.y) * dy) / length));
            const room = body.r + other.r;
            if (squareTo(other.x, other.y, body.x + dx * t, body.y + dy * t) >= room * room) continue;
            if (!this.canDriveOver(body, other)) return false;
        }
        return true;
    }

    // ------------------------------------------------------------ waiting and going round
    /**
     * The end of the route is taken by a unit that stands there. Where that is
     * one we can't move, stop beside it. Where it was sent to the same point,
     * as when units get the same order one by one, gather round that point.
     */
    arrivedBeside(body, blocker) {
        const { movement } = body;
        if (blocker.movement.isMoving || movement.pathIndex < movement.path.length - 1) return false;
        if (sameGoal(body, blocker)) {
            if (body.spot && this.isOpen(body, body.spot)) return false;
            body.spot = this.findSpot(body);
            if (!body.spot) return false;
            this.onReroute(body.entity, [body.spot]);
            body.slow = LONGEST_WAIT; // look for the way round to it at once
        } else {
            const room = body.r + blocker.r;
            if (this.obeys(body, blocker) || squareTo(blocker.x, blocker.y, body.goalX, body.goalY) >= room * room) return false;
            movement.stop();
        }
        this.halt(body);
        return true;
    }

    /** The open place nearest to the unit's goal, rather on its own side of it, or null. */
    findSpot(body) {
        const pitch = 2 * body.r + SIDE_GAP;
        let best = null;
        let least = Infinity;
        const taken = this.placesTaken(body);
        for (const [x, y] of RINGS) {
            const spot = { x: body.goalX + x * pitch, y: body.goalY + y * pitch };
            const away = Math.sqrt(squareTo(spot.x, spot.y, body.goalX, body.goalY));
            if (away > least + 1) break; // the places come nearest first, so none after this one can be better
            const cost = away + Math.sqrt(squareTo(spot.x, spot.y, body.x, body.y)) * OWN_SIDE;
            if (cost >= least || !this.isOpen(body, spot, taken) || !this.groundIsClear(body, spot.x, spot.y)) continue;
            best = spot;
            least = cost;
        }
        return best;
    }

    /** Where the others stand, or will stand if they are on the way to the same goal. */
    placesTaken(body) {
        const taken = [];
        for (const other of this.list) {
            if (other === body || other.air !== body.air) continue;
            const at = other.movement.isMoving ? sameGoal(body, other) && other.spot : other;
            if (at) taken.push({ other, at });
        }
        return taken;
    }

    /** Does nobody stand there, and is nobody else with the same goal on the way there? */
    isOpen(body, spot, taken = this.placesTaken(body)) {
        for (const { other, at } of taken) {
            const room = body.r + other.r;
            if (squareTo(at.x, at.y, spot.x, spot.y) >= room * room) continue;
            if (!this.canDriveOver(body, other)) return false;
        }
        return true;
    }

    /** Time how long the unit has gone without getting nearer to its next path point. */
    countProgress(body) {
        const { movement } = body;
        const point = movement.path[movement.pathIndex];
        const left = Math.sqrt(squareTo(point.x, point.y, body.x, body.y));
        const { path, index } = body;
        body.path = movement.path;
        body.index = movement.pathIndex;
        if (path !== movement.path) body.mark = left; // a new route is not progress yet
        if ((path === movement.path && index !== movement.pathIndex) || body.mark - left >= body.pace * STUCK_TIME * SLOW) {
            body.mark = left;
            body.calm += body.slow;
            body.slow = 0;
            body.held = false;
            if (body.calm > CALM_TIME) body.tries = 0;
        }
        body.slow += this.deltaTime;
        if (body.slow >= STUCK_TIME) body.held = true;

        const toGoal = Math.sqrt(squareTo(body.x, body.y, body.goalX, body.goalY));
        if (toGoal < body.closest - body.r / 2) {
            body.closest = toGoal;
            body.circling = 0;
        }
        body.circling += this.deltaTime;
    }

    /** Find ways round for the units that are held up, a few per step. */
    helpStuck(movers) {
        let left = DETOURS_PER_TICK;
        for (const body of movers) {
            if (left === 0) return;
            if (!body.movement.isMoving) continue;
            const makesWay = this.knots?.isMakingWay(body.id);
            if (!this.knots?.has(body.id) && this.goesInCircles(body)) {
                body.movement.stop(); // it still finishes this step: the others counted on that
                continue;
            }
            if (body.air) continue;
            if (this.detour && body.strayed && !this.seesWaypoint(body)) {
                // Pushed round a corner
                left--;
                this.goRound(body, () => false, true);
                continue;
            }
            if (makesWay) continue;
            if (body.slow < Math.min(LONGEST_WAIT, STUCK_TIME * 2 ** body.tries)) continue;
            left--;
            body.tries++;
            body.slow = body.calm = 0;
            body.held = true;
            if (this.nav && this.isBuiltOver(body)) body.strayed = false; // its route is the way out
            if (this.nearEnough(body)) {
                body.movement.stop();
                continue;
            }
            // First only round units that won't move, later round everybody who is not getting on
            this.goRound(body, (other) => (body.tries > 1
                ? !other.moving || (other.held && other.rank !== body.rank)
                : !other.moving && (!this.obeys(body, other) || sameGoal(body, other))), false);
        }
    }

    /** Its place is taken or walled in by others: settle for one close by, further off the longer it has tried. */
    nearEnough(body) {
        const tries = body.blocker && !body.blocker.moving ? Math.min(body.tries, MOST_TRIES) : 1;
        return body.left < 2 * body.r * (tries + 1);
    }

    /** Close to its goal, and for a while no closer: it is going round a full parking place. */
    goesInCircles(body) {
        const patience = Math.max(CIRCLE_TIME, (12 * body.r) / body.pace);
        if (body.circling < patience) return false;
        const { blocker } = body;
        if (blocker?.moving && !sameGoal(body, blocker)) return false; // that is traffic, not a full parking place
        const isParked = Boolean(blocker) && !blocker.movement.isMoving;
        if (isParked && body.circling > 4 * patience && sameGoal(body, blocker)) return true;
        // Others parked all over the last bit of its way, and won't make way for it
        if (isParked && body.circling > LONGEST_CIRCLE && body.left < 12 * body.r) return true;
        const size = Math.min(body.r, FULL_PLACE); // twenty wide trucks don't need sixteen tiles to park
        const far = 26 * size; // it may have been pushed back out
        return body.closest < 18 * size
            && squareTo(body.x, body.y, body.goalX, body.goalY) < far * far
            && this.groundIsClear(body, body.goalX, body.goalY);
    }

    seesWaypoint(body) {
        const point = body.movement.path[body.movement.pathIndex];
        return this.groundIsClear(body, point.x, point.y);
    }

    goRound(body, inTheWay, lost) {
        if (!this.detour) return;
        const { movement } = body;
        // In a narrow place with two lanes the way round others would be the lane of those who come the other way
        const isPassing = this.narrows?.isPassing(body.id);
        if (isPassing && lost) {
            body.strayed = false;
            this.onReroute(body.entity, null);
            return;
        }
        const obstacles = this.list.filter((other) => other !== body && !(isPassing && other.moving) && !other.air && inTheWay(other)
            && !this.canDriveOver(body, other) && !this.squeezesPast(body, other));
        if (!lost && obstacles.length === 0) return;
        const points = this.detour.find({
            movement, x: body.x, y: body.y, r: body.r, obstacles, wide: body.tries > 2
        });
        if (points) {
            this.stats.detours++;
            body.strayed = false;
            this.onReroute(body.entity, points);
        } else if (lost) {
            body.strayed = false;
            this.onReroute(body.entity, null);
        }
    }

    toJSON() {
        return {
            detours: this.stats.detours ?? 0,
            listOrder: this.list.map((b) => b.id),
            bodies: [...this.bodies.values()].map((b) => ({
                id: b.id,
                x: b.x,
                y: b.y,
                moving: Boolean(b.moving),
                rank: Number.isFinite(b.rank) ? b.rank : null,
                left: Number.isFinite(b.left) ? b.left : 0,
                side: b.side,
                sideTime: b.sideTime,
                slow: b.slow,
                tries: b.tries,
                calm: b.calm,
                closest: Number.isFinite(b.closest) ? b.closest : null,
                circling: b.circling,
                spot: b.spot ? { x: b.spot.x, y: b.spot.y } : null,
                mark: Number.isFinite(b.mark) ? b.mark : null,
                hasPath: Boolean(b.path),
                index: b.index ?? 0,
                yieldTime: b.yieldTime,
                yieldHoldTime: b.yieldHoldTime ?? 0,
                backingLane: Boolean(b.backingLane),
                isWreck: Boolean(b.isWreck),
                isHauler: Boolean(b.isHauler),
                cargoLoad: b.cargoLoad ?? 0,
                knotShift: b.knotShift ?? 0,
                yieldX: b.yieldX,
                yieldY: b.yieldY,
                yieldForId: b.yieldFor?.id ?? null,
                yieldFromId: b.yieldFrom?.id ?? null,
                yieldSide: b.yieldSide,
                boxed: b.boxed,
                held: Boolean(b.held),
                strayed: Boolean(b.strayed),
                stopped: Boolean(b.stopped),
                goalX: b.goalX ?? null,
                goalY: b.goalY ?? null,
                post: b.post ? { ...b.post } : null,
                postClear: b.postClear,
                wedge: b.wedge ? { ...b.wedge } : null
            }))
        };
    }

    restoreFromJSON(snapshot, world) {
        if (!snapshot || typeof snapshot !== "object" || !world) return;
        this.stats.detours = snapshot.detours ?? 0;
        this.bodies.clear();
        this.list.length = 0;

        const entries = Array.isArray(snapshot.bodies) ? snapshot.bodies : [];
        for (const entry of entries) {
            const entity = world.getEntityById(entry.id);
            const transform = entity?.getComponent(TransformComponent);
            if (!entity || !entity.active || !transform) continue;
            const movement = entity.getComponent(MovementComponent);
            if (!movement) {
                const wreck = entity.getComponent("WreckComponent");
                if (!wreck || wreck.isAir || wreck.isNaval || wreck.towedById) continue;
                const navW = wreck.wreckClass === "heavy" ? 2 : 1;
                const wx = Number.isFinite(entry.x) ? entry.x : transform.x;
                const wy = Number.isFinite(entry.y) ? entry.y : transform.y;
                const wBody = {
                    entity,
                    id: entity.id,
                    side: entry.side ?? 0,
                    sideTime: entry.sideTime ?? 0,
                    slow: entry.slow ?? 0,
                    tries: entry.tries ?? 0,
                    calm: entry.calm ?? 0,
                    closest: Infinity,
                    circling: 0,
                    spot: null,
                    mark: Infinity,
                    path: null,
                    index: 0,
                    yieldTime: 0,
                    yieldHoldTime: 0,
                    backingLane: false,
                    yieldX: 0,
                    yieldY: 0,
                    yieldFor: null,
                    yieldFrom: null,
                    yieldSide: 1,
                    boxed: 0,
                    held: false,
                    strayed: false,
                    stopped: true,
                    goalX: null,
                    goalY: null,
                    isWreck: true,
                    isHauler: false,
                    cargoLoad: 0,
                    knotShift: 0,
                    groupId: null,
                    post: null,
                    postClear: 0,
                    wedge: null,
                    movement: { isMoving: false, path: [], pathIndex: 0, movementClass: "tracked", navWidth: navW },
                    velocity: null,
                    unit: null,
                    transform,
                    x: wx,
                    y: wy,
                    r: wreck.wreckClass === "heavy" ? this.tileSize * 0.9 : this.tileSize * 0.46,
                    air: false,
                    faction: null,
                    speed: 0,
                    pace: 0,
                    free: false,
                    moving: false,
                    rank: Infinity,
                    left: 0,
                    blocker: null
                };
                this.bodies.set(entity.id, wBody);
                continue;
            }
            const unit = entity.getComponent(UnitComponent);
            const velocity = entity.getComponent(VelocityComponent);
            const body = {
                entity,
                id: entity.id,
                side: entry.side ?? 0,
                sideTime: entry.sideTime ?? 0,
                slow: entry.slow ?? 0,
                tries: entry.tries ?? 0,
                calm: entry.calm ?? 0,
                closest: entry.closest === null || entry.closest === undefined ? Infinity : entry.closest,
                circling: entry.circling ?? 0,
                spot: entry.spot ? { x: entry.spot.x, y: entry.spot.y } : null,
                mark: entry.mark === null || entry.mark === undefined ? Infinity : entry.mark,
                path: entry.hasPath ? movement.path : null,
                index: entry.index ?? 0,
                yieldTime: entry.yieldTime ?? 0,
                yieldHoldTime: entry.yieldHoldTime ?? 0,
                backingLane: Boolean(entry.backingLane),
                isWreck: Boolean(entry.isWreck),
                isHauler: Boolean(entry.isHauler),
                cargoLoad: entry.cargoLoad ?? 0,
                knotShift: entry.knotShift ?? 0,
                groupId: null,
                yieldX: entry.yieldX ?? 0,
                yieldY: entry.yieldY ?? 0,
                yieldFor: null,
                yieldFrom: null,
                yieldSide: entry.yieldSide ?? 1,
                boxed: entry.boxed ?? 0,
                held: Boolean(entry.held),
                strayed: Boolean(entry.strayed),
                stopped: Boolean(entry.stopped),
                goalX: entry.goalX ?? null,
                goalY: entry.goalY ?? null,
                post: entry.post ? { x: entry.post.x, y: entry.post.y } : null,
                postClear: entry.postClear ?? 0,
                wedge: entry.wedge ? { x: entry.wedge.x, y: entry.wedge.y, time: entry.wedge.time } : null,
                movement,
                transform,
                unit,
                velocity,
                x: Number.isFinite(entry.x) ? entry.x : transform.x,
                y: Number.isFinite(entry.y) ? entry.y : transform.y,
                r: bodyRadius(movement, this.tileSize),
                air: movement.movementClass === "air",
                faction: unit ? (unit.playerId ?? unit.faction) : null,
                moving: Boolean(entry.moving),
                rank: entry.rank === null || entry.rank === undefined ? Infinity : entry.rank,
                left: entry.left ?? 0,
                blocker: null
            };
            this.bodies.set(entity.id, body);
        }

        for (const entry of entries) {
            const body = this.bodies.get(entry.id);
            if (!body) continue;
            body.yieldFor = entry.yieldForId !== null && entry.yieldForId !== undefined
                ? (this.bodies.get(entry.yieldForId) || null)
                : null;
            body.yieldFrom = entry.yieldFromId !== null && entry.yieldFromId !== undefined
                ? (this.bodies.get(entry.yieldFromId) || null)
                : null;
        }

        for (const id of Array.isArray(snapshot.listOrder) ? snapshot.listOrder : []) {
            const body = this.bodies.get(id);
            if (body) this.list.push(body);
        }
    }
}

/** Order of going: knot priority first, then loaded haulers, then earlier order, then nearer to goal. */
function goesFirst(a, b) {
    return ((a.knotShift || 0) - (b.knotShift || 0))
        || ((b.cargoLoad ?? 0) - (a.cargoLoad ?? 0))
        || (a.rank - b.rank)
        || (a.left - b.left)
        || (a.id - b.id);
}

/** Was the unit told to stay where it is? */
function isOnHold({ entity }) {
    const command = entity.getComponent(CommandComponent);
    return command?.stance === "hold" && !command.currentCommand;
}

/** Were both sent to exactly the same point? */
function sameGoal(a, b) {
    return a.goalX === b.goalX && a.goalY === b.goalY;
}

/** Length of the rest of a unit's route in pixels. */
function routeLeft({ path, pathIndex }, x, y) {
    let left = 0;
    for (let i = pathIndex; i < path.length; i++) {
        left += Math.sqrt(squareTo(path[i].x, path[i].y, x, y));
        ({ x, y } = path[i]);
    }
    return left;
}

/** Square of the distance between two points. */
/** Townspeople on foot squeeze past soldiers, who may well stand in the only gap there is. */
function slipsPast(a, b) {
    return a.movement.movementClass === "infantry" && b.movement.movementClass === "infantry"
        && (a.faction === NEUTRAL_FACTION) !== (b.faction === NEUTRAL_FACTION);
}

function squareTo(ax, ay, bx, by) {
    return (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
}

/** Units reach their path points to within a pixel: a hair off a tile line is on it. */
const HAIR = 0.021;
const LOOSE_HAIR = 0.045;
export function onTile(value, hair = HAIR) {
    const whole = Math.round(value);
    return Math.abs(value - whole) < hair ? whole : value;
}
