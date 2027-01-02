import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../Component.js";
import { AnimalComponent } from "../ResourceComponents.js";
import { distanceToEdge, isInHangar, sideOf, teamKeyOf } from "./targeting.js";
import { getPoolsForEntitiesSet } from "../worldPools.js";
import { getDiplomacyRelation } from "../../game/players.js";

const CELL = 256; // pixels; a little over five tiles

const cellOf = (value) => Math.floor(value / CELL);
const keyOf = (cx, cy) => cy * 65536 + cx;

/**
 * Every unit, building and animal that can be damaged, sorted by faction and then into
 * squares of the map, so looking for a target reads only the enemies in the
 * squares in range instead of every entity. Neutral ones (faction null) are
 * nobody's enemy, but an explosion finds them.
 *
 * Built once per step: nothing moves while the system that uses it runs.
 */
export class TargetGrid {
    constructor(entities) {
        this.sides = new Map(); // side id or null -> squares of the map -> targets
        this.teamOfSide = new Map(); // side id -> team key ("team:<n>" | "side:<id>")
        this.foes = new Map(); // side -> the sides it fights
        this.world = null;
        this.quiet = new Map(); // side -> what `isQuiet` found out
        this.size = 0;
        this.largestHalf = 0; // a building's edge can be in range when its centre is not
        const pool = getPoolsForEntitiesSet(entities)?.damageableTargets ?? entities;
        for (const entity of pool) {
            if (!entity.active || !entity.hasComponent(HealthComponent)) continue;
            const transform = entity.getComponent(TransformComponent);
            const side = sideOf(entity);
            if (!transform) continue;
            // Crystals and other resources have health too, but are not targets
            if (isInHangar(entity)) continue;
            const building = entity.getComponent(BuildingComponent);
            if (side === null && !building && !entity.hasComponent(UnitComponent) && !entity.hasComponent(AnimalComponent)) continue;
            const { x, y } = transform;
            const halfW = (building?.footprintWidth ?? 0) / 2;
            const halfH = (building?.footprintHeight ?? 0) / 2;
            const target = { entity, x, y, order: this.size++, halfW, halfH };
            this.largestHalf = Math.max(this.largestHalf, target.halfW, target.halfH);
            if (!this.sides.has(side)) this.sides.set(side, new Map());
            if (side !== null && !this.teamOfSide.has(side)) {
                this.teamOfSide.set(side, teamKeyOf(entity));
                this.world ??= entity.world ?? null;
            }
            const cells = this.sides.get(side);
            const key = keyOf(cellOf(x), cellOf(y));
            const cell = cells.get(key);
            if (cell) cell.push(target);
            else cells.set(key, [target]);
        }
    }

    /** The sides that `side` fights: another team, unless the two have agreed otherwise (a truce, a broken pact). */
    foesOf(side) {
        let foes = this.foes.get(side);
        if (foes) return foes;
        foes = [];
        const myTeam = this.teamOfSide.get(side) ?? `side:${side}`;
        for (const other of this.sides.keys()) {
            if (side === null || other === null || other === side) continue;
            const relation = getDiplomacyRelation(this.world, side, other);
            if (relation ? relation === "hostile" : (this.teamOfSide.get(other) ?? `side:${other}`) !== myTeam) foes.push(other);
        }
        this.foes.set(side, foes);
        return foes;
    }

    /**
     * The enemy of `side` within `range` of a point with the lowest cost, or
     * null. On a tie the newest one wins.
     *
     * @param {(entity: Entity, distance: number, bestCost: number) => number} costOf - Infinity
     *   rules an entity out; by default the nearest one wins. `bestCost` is the lowest so far: what costs
     *   more is out anyway, so slow checks can be left out for it
     */
    bestEnemy(side, x, y, range, costOf = (entity, distance) => distance) {
        let best = null;
        let bestCost = Infinity;
        const look = (cell) => {
            for (const target of cell) {
                if (!target.entity.active) continue;
                const distance = distanceToEdge(x, y, target);
                if (distance > range) continue;
                const cost = costOf(target.entity, distance, bestCost);
                if (cost === Infinity || cost > bestCost) continue;
                if (cost === bestCost && target.order < best.order) continue;
                best = target;
                bestCost = cost;
            }
        };

        if (this.isQuiet(side, x, y, range)) return null;
        for (const other of this.foesOf(side)) this.lookAround(this.sides.get(other), x, y, range, look);
        return best ? best.entity : null;
    }

    /**
     * Is there surely no enemy of `side` within `range` of a point? Looks at whole squares and remembers the
     * answer, so an army that stands far from the front asks once per square and not once per unit.
     */
    isQuiet(side, x, y, range) {
        if (side === null) return true;
        const squares = Math.ceil((range + this.largestHalf) / CELL);
        const cx = cellOf(x);
        const cy = cellOf(y);
        if (!(squares <= 64)) return false; // the whole map
        let known = this.quiet.get(side);
        if (!known) this.quiet.set(side, known = new Map());
        const key = keyOf(cx, cy) * 128 + squares;
        let quiet = known.get(key);
        if (quiet === undefined) {
            quiet = !this.hasEnemyInSquares(side, cx, cy, squares);
            known.set(key, quiet);
        }
        return quiet;
    }

    hasEnemyInSquares(side, cx, cy, squares) {
        for (const other of this.foesOf(side)) {
            const cells = this.sides.get(other);
            for (let y = cy - squares; y <= cy + squares; y++) {
                for (let x = cx - squares; x <= cx + squares; x++) {
                    if (cells.has(keyOf(x, y))) return true;
                }
            }
        }
        return false;
    }

    /**
     * Everything of any side, neutral included, whose edge is within `range`
     * of a point, oldest first.
     *
     * @returns {{entity: Entity, x: number, y: number, halfW: number, halfH: number}[]}
     */
    within(x, y, range) {
        const found = [];
        for (const cells of this.sides.values()) {
            this.lookAround(cells, x, y, range, (cell) => {
                for (const target of cell) {
                    if (target.entity.active && distanceToEdge(x, y, target) <= range) found.push(target);
                }
            });
        }
        return found.sort((a, b) => a.order - b.order);
    }

    /**
     * Visit every active entity on `side` within `range` pixels with zero array allocation.
     */
    forEachFriend(side, x, y, range, visit) {
        if (side === null) return;
        const cells = this.sides.get(side);
        if (!cells) return;
        this.lookAround(cells, x, y, range, (cell) => {
            for (let i = 0; i < cell.length; i++) {
                const target = cell[i];
                if (!target.entity.active) continue;
                const distance = distanceToEdge(x, y, target);
                if (distance <= range) visit(target, distance);
            }
        });
    }

    /**
     * Visit every active enemy entity of `side` within `range` pixels with zero array allocation.
     */
    forEachEnemy(side, x, y, range, visit) {
        if (this.isQuiet(side, x, y, range)) return;
        for (const other of this.foesOf(side)) {
            this.lookAround(this.sides.get(other), x, y, range, (cell) => {
                for (let i = 0; i < cell.length; i++) {
                    const target = cell[i];
                    if (!target.entity.active) continue;
                    const distance = distanceToEdge(x, y, target);
                    if (distance <= range) visit(target, distance);
                }
            });
        }
    }

    /**
     * Every active entity on `side` whose edge is within `range`, oldest first.
     */
    friendsWithin(side, x, y, range) {
        const found = [];
        this.forEachFriend(side, x, y, range, (target) => found.push(target));
        return found.sort((a, b) => a.order - b.order);
    }

    /**
     * The friend on `side` within `range` with the lowest cost, or null.
     * On a tie the newest one wins (matching `bestEnemy`).
     */
    bestFriend(side, x, y, range, costOf = (entity, distance) => distance) {
        let best = null;
        let bestCost = Infinity;
        this.forEachFriend(side, x, y, range, (target, distance) => {
            const cost = costOf(target.entity, distance);
            if (cost === Infinity || cost > bestCost) return;
            if (cost === bestCost && target.order < best.order) return;
            best = target;
            bestCost = cost;
        });
        return best ? best.entity : null;
    }

    /** Call `look` with each square of `cells` that can hold something in range. */
    lookAround(cells, x, y, range, look) {
        const reach = range + this.largestHalf;
        const x0 = cellOf(x - reach);
        const x1 = cellOf(x + reach);
        const y0 = cellOf(y - reach);
        const y1 = cellOf(y + reach);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) > cells.size) {
            for (const cell of cells.values()) look(cell);
            return;
        }
        for (let cy = y0; cy <= y1; cy++) {
            for (let cx = x0; cx <= x1; cx++) {
                const cell = cells.get(keyOf(cx, cy));
                if (cell) look(cell);
            }
        }
    }
}
