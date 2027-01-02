/**
 * Gates in walls (B06, docs/gameplay/walls-and-gates.md): three tiles of road that open by themselves for the units of
 * the owner and of allies, and are a wall to everybody else. The player can lock one open or shut.
 *
 * Two things are kept apart. Who may drive through is `NavMap.gates`, and it only changes when a gate is built, locked or
 * lost: routes lead through a gate that is still shut, or units would never come near enough to open it. How far the
 * leaves stand open (`BuildingComponent.gateOpen`) follows from who is on the way through, and decides what is drawn and
 * whether shots get past.
 */

import { BuildingComponent, HealthComponent, MovementComponent, TransformComponent } from "../Component.js";
import { areSidesAllied, sideOf } from "../combat/targeting.js";
import { bodyRadius } from "../../pathfinding/Crowd.js";
import { ANY_SIDE, gateClassFor } from "../../pathfinding/NavMap.js";

export const GATE_LOCKS = Object.freeze(["open", "shut"]);

/** Gates look around once in so many steps. */
const LOOK_TICKS = 3;
/** They begin to open for a unit this many tiles away, which is time enough at any speed. */
const OPENS_WITHIN_TILES = 3;
const OPEN_SECONDS = 0.6;
const CLOSE_SECONDS = 1.2;
/** From here on a shot gets through, and somebody sees that it is open. */
export const GATE_IS_OPEN = 0.5;

export const isGateDef = (def) => Boolean(def?.effects?.isGate);

/** The tiles a gate takes: across the road, so 3 x 1 in a wall from west to east, and 1 x 3 (`facing` 1) from north to south. */
export function gateFootprint(def, facing) {
    const { width, height, effects } = def;
    const [turnedWidth, turnedHeight] = effects?.alternateFootprint ?? [height, width];
    return facing % 2 === 1 ? { width: turnedWidth, height: turnedHeight } : { width, height };
}

/** Which way a gate on this tile fits the wall that it would stand in. 0 where no wall tells. */
export function gateFacingAt(grid, family, tx, ty) {
    const isWall = (x, y) => Number(grid.at(x, y)?.kind === "wall" && grid.at(x, y).family === family);
    const along = (dx, dy) => [-2, -1, 1, 2].reduce((sum, i) => sum + isWall(tx + dx * i, ty + dy * i) * (Math.abs(i) === 1 ? 2 : 1), 0);
    return along(0, 1) > along(1, 0) ? 1 : 0;
}

const sameSides = (a, b) => a !== undefined && a.size === b.size && [...a].every((side) => b.has(side));

/** Does the way from `from` along `path` lead through the box? */
function crosses(from, path, index, box) {
    let { x, y } = from;
    for (let i = index; i < path.length; i++) {
        const point = path[i];
        let enter = 0;
        let leave = 1;
        for (const [start, delta, min, max] of [[x, point.x - x, box.x0, box.x1], [y, point.y - y, box.y0, box.y1]]) {
            if (delta === 0) {
                if (start < min || start > max) leave = -1;
                continue;
            }
            const a = (min - start) / delta;
            const b = (max - start) / delta;
            enter = Math.max(enter, Math.min(a, b));
            leave = Math.min(leave, Math.max(a, b));
        }
        if (enter <= leave) return true;
        ({ x, y } = point);
    }
    return false;
}

export class Gates {
    constructor(world, { buildingDefs, getMatch, getPathfinding }) {
        Object.assign(this, { world, buildingDefs, getMatch, getPathfinding });
        this.sides = new Set(); // that may drive through some gate the others can't
        this.nav = null;
    }

    /** @param {Iterable<Entity>} buildings */
    update(buildings, deltaTime) {
        if (this.world.tick % LOOK_TICKS !== 0) return;
        const pathfinding = this.getPathfinding();
        const nav = pathfinding?.nav;
        if (!nav) return;
        if (nav !== this.nav) {
            this.nav = nav;
            this.sides = new Set();
        }
        const gates = [];
        for (const entity of buildings) {
            const building = entity.getComponent(BuildingComponent);
            if (entity.active && building && isGateDef(this.buildingDefs.get(building.buildingType))) gates.push(this.look(entity, building));
        }
        if (gates.length === 0 && nav.gates.size === 0 && this.sides.size === 0) return;

        const movers = [];
        for (const entity of pathfinding.entities) {
            const movement = entity.getComponent(MovementComponent);
            if (!movement || !entity.active || movement.movementClass === "air" || movement.movementClass === "naval"
                || entity.getComponent(HealthComponent)?.isDead) continue;
            const { x, y } = entity.getComponent(TransformComponent);
            movers.push({ movement, side: sideOf(entity), x, y, r: bodyRadius(movement, nav.map.tileSize) });
        }
        this.setPasses(pathfinding, gates, movers);
        for (const gate of gates) this.swing(gate, nav, movers, LOOK_TICKS * deltaTime);
    }

    look(entity, building) {
        const { x, y } = entity.getComponent(TransformComponent);
        const halfW = building.footprintWidth / 2;
        const halfH = building.footprintHeight / 2;
        return { id: entity.id, building, side: sideOf(entity), box: { x0: x - halfW, y0: y - halfH, x1: x + halfW, y1: y + halfH } };
    }

    /** Who may drive through this gate as things are. */
    sidesFor({ building, side }, sides) {
        if (building.constructing || building.gateLock === "shut") return new Set();
        if (building.gateLock === "open") return new Set([ANY_SIDE]);
        const match = this.getMatch();
        return new Set([...sides].filter((other) => other === side || areSidesAllied(side, other, match ?? this.world)));
    }

    setPasses(pathfinding, gates, movers) {
        const { nav } = pathfinding;
        const sides = new Set(gates.map(({ side }) => side).filter(Boolean));
        for (const { side } of movers) if (side) sides.add(side);
        const standing = new Set(gates.map(({ id }) => id));
        for (const id of [...nav.gates.keys()]) if (!standing.has(id)) nav.gates.delete(id);
        for (const gate of gates) {
            const wanted = this.sidesFor(gate, sides);
            const now = nav.gates.get(gate.id);
            if (sameSides(now ?? new Set(), wanted)) continue;
            // Nobody gets a gate shut on them: it waits until they are through
            const isCaught = ({ side }) => !wanted.has(ANY_SIDE) && !wanted.has(side);
            if (now && movers.some((mover) => isCaught(mover) && this.isIn(mover, gate.box))) continue;
            nav.gates.set(gate.id, wanted);
            const rect = pathfinding.footprints.get(gate.id);
            if (rect) pathfinding.groundChanged(rect);
        }
        this.sides = new Set([...nav.gates.values()].flatMap((passing) => [...passing]).filter((side) => side !== ANY_SIDE));
        for (const { movement, side } of movers) {
            const gateClass = this.sides.has(side) ? gateClassFor(movement.movementClass, side) : null;
            if ((movement.gateClass ?? null) !== gateClass) movement.gateClass = gateClass;
        }
        nav.keepSides(this.sides);
    }

    isIn({ x, y, r }, { x0, y0, x1, y1 }, margin = 0) {
        const dx = x - Math.max(x0, Math.min(x1, x));
        const dy = y - Math.max(y0, Math.min(y1, y));
        return dx * dx + dy * dy < (r + margin) * (r + margin);
    }

    /** Open for whoever is on the way through, and close again behind them. */
    swing({ id, building, box }, nav, movers, seconds) {
        const passing = nav.gates.get(id) ?? new Set();
        const near = OPENS_WITHIN_TILES * nav.map.tileSize;
        const isWanted = passing.has(ANY_SIDE) || movers.some((mover) => passing.has(mover.side) && this.isIn(mover, box, near)
            && (this.isIn(mover, box) || (mover.movement.isMoving && crosses(mover, mover.movement.path, mover.movement.pathIndex, box))));
        const step = seconds / (isWanted ? OPEN_SECONDS : CLOSE_SECONDS);
        building.gateOpen = isWanted ? Math.min(1, (building.gateOpen ?? 0) + step) : Math.max(0, (building.gateOpen ?? 0) - step);
        building.blocksDirectFire = building.gateOpen < GATE_IS_OPEN && !building.constructing && this.stopsShots(building);
    }

    /** A gate stops what the wall beside it stops: wire does not. */
    stopsShots({ buildingType }) {
        const { wallFamily } = this.buildingDefs.get(buildingType).effects;
        return !["wire-fence", "rubble-barricade"].includes(wallFamily);
    }
}
