/**
 * Vehicles and shells break the small things of a town (M102): fences, lamp posts, stalls and the like. The rules are in
 * map/smallThings.js. Nothing here stops or slows anybody, and soldiers break nothing.
 */
import { NEUTRAL_FACTION } from "../data/gameData.js";
import { loseTownTrust } from "../game/neutralTowns.js";
import {
    breakThing, conditionOf, conditionUnder, getSmallThingDef, mendThings, removeThing, trustLostFor
} from "../map/smallThings.js";
import { HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "./Component.js";
import { System } from "./System.js";
import { crushContactRadiusPx } from "./combat/infantryCrush.js";
import { sideOf } from "./combat/targeting.js";

/** World steps between two looks at what can be mended, and over which all places are looked at once. */
const LOOK_STEPS = 30;
const WEIGHTS = Object.freeze({ light: 5, medium: 10, heavy: 20 });
/** From here on a blast knocks things over, nearer by it flattens them. */
const FLAT_SHARE = 0.6;
/** Nobody mends a fence with a tank on it, in tiles. */
const CLEAR_TILES = 1.5;

/** What a vehicle weighs for a fence: 5 a car or truck, 10 a tank, 20 a heavy one, 0 who breaks nothing. */
export function crushWeight(entity, unitDefs = null) {
    const unit = entity.getComponent(UnitComponent);
    const movement = entity.getComponent(MovementComponent);
    const kind = movement?.movementClass;
    if (!unit || !movement || !["wheeled", "tracked", "amphibious"].includes(kind) || ["infantry", "air"].includes(unit.unitClass)) return 0;
    const def = unitDefs?.get?.(unit.unitType) ?? unitDefs?.[unit.unitType];
    return WEIGHTS[def?.weight] ?? (kind === "tracked" ? WEIGHTS.medium : WEIGHTS.light);
}

export class SmallThingsSystem extends System {
    constructor(world, { match, tileMap = null, projectiles = null, unitDefs = null, tileSize = 48, onChange = null }) {
        super(world);
        this.requiredComponents = [UnitComponent, MovementComponent, TransformComponent];
        this.priority = 11; // after everybody moved
        Object.assign(this, { match, tileMap, projectiles, unitDefs, tileSize, onChange });
        this.weights = new WeakMap();
        this.version = 0; // counts every change, for the drawing
        this.onShot = (impact) => this.hitBy(impact);
        projectiles?.addImpactListener(this.onShot);
        world.smallThingsSystem = this;
    }

    get state() {
        return this.match?.smallThings ?? null;
    }

    matchesEntity(entity) {
        return super.matchesEntity(entity) && crushWeight(entity, this.unitDefs) > 0;
    }

    onEntityAdded() {
        this.drivers = null;
    }

    onEntityRemoved() {
        this.drivers = null;
    }

    /** Everybody who can break something, in an order that is the same on every computer and after loading. */
    inOrder() {
        this.drivers ??= [...this.entities].sort((a, b) => a.id - b.id);
        return this.drivers;
    }

    /** The places on each tile. Places never change their order, only the whole list when a match loads or the map grows. */
    index() {
        const places = this.state?.places;
        if (this.indexed !== places) {
            this.indexed = places;
            this.byTile = new Map();
            (places ?? []).forEach(([, x, y], place) => {
                const key = this.keyOf(Math.floor(x), Math.floor(y));
                if (this.byTile.has(key)) this.byTile.get(key).push(place);
                else this.byTile.set(key, [place]);
            });
            this.version++;
        }
        return this.byTile;
    }

    keyOf(tx, ty) {
        return ty * 4096 + tx;
    }

    /** Every place in these tiles, in order of the tiles. */
    placesIn(left, top, right, bottom, visit) {
        const byTile = this.index();
        for (let ty = Math.floor(top); ty <= Math.floor(bottom); ty++) {
            for (let tx = Math.floor(left); tx <= Math.floor(right); tx++) {
                const places = byTile.get(this.keyOf(tx, ty));
                if (places) for (const place of places) visit(place);
            }
        }
    }

    placesWithin(x, y, radius, visit) {
        this.placesIn(x - radius, y - radius, x + radius, y + radius, (place) => {
            const [, px, py] = this.state.places[place];
            if ((px - x) ** 2 + (py - y) ** 2 <= radius * radius) visit(place);
        });
    }

    hasActiveState() {
        return Object.keys(this.state?.changed ?? {}).length > 0;
    }

    /** What the player last saw there is not part of the match. */
    hash() {
        return JSON.stringify([this.state.changed, this.state.trust]);
    }

    update() {
        if (!this.state?.places.length) return;
        this.index();
        for (const entity of this.inOrder()) this.driveOver(entity);
        const { places } = this.state;
        for (let place = this.world.tick % LOOK_STEPS; place < places.length; place += LOOK_STEPS) this.clear(place);
        if (this.world.tick % LOOK_STEPS === 0) {
            const before = { ...this.state.changed };
            for (const place of mendThings(this.state, this.world.simTimeMs, (entry) => this.canMend(entry))) this.changed(place, before[place]);
        }
    }

    driveOver(entity) {
        const unit = entity.getComponent(UnitComponent);
        if (!entity.active || entity.destroyed || (unit.embarkedInId ?? null) !== null || (unit.carriedById ?? null) !== null
            || entity.getComponent(HealthComponent)?.isDead) return;
        const { x, y, rotation } = entity.getComponent(TransformComponent);
        const radius = crushContactRadiusPx(entity.getComponent(MovementComponent), this.tileSize) / this.tileSize;
        this.placesWithin(x / this.tileSize, y / this.tileSize, radius, (place) => {
            if (!this.weights.has(entity)) this.weights.set(entity, crushWeight(entity, this.unitDefs));
            const to = conditionUnder(getSmallThingDef(this.state.places[place][0]), this.weights.get(entity));
            // Who brings a town its food is forgiven
            if (to) this.break(place, to, Math.cos(rotation), Math.sin(rotation), unit.townRun ? null : sideOf(entity));
        });
    }

    /** A shell or a bomb. Bullets only make holes. */
    hitBy({ x, y, weapon, smokeRound, attackerSide }) {
        const radius = weapon?.splash?.radius;
        if (!radius || smokeRound || !this.state?.places.length) return;
        const [tx, ty] = [x / this.tileSize, y / this.tileSize];
        this.placesWithin(tx, ty, radius, (place) => {
            const [, px, py] = this.state.places[place];
            const isNear = Math.hypot(px - tx, py - ty) <= radius * FLAT_SHARE;
            this.break(place, isNear ? "flat" : "bent", px - tx, py - ty, attackerSide);
        });
    }

    break(place, to, dx, dy, side) {
        const before = this.state.changed[place];
        const nowMs = this.world.simTimeMs;
        if (!breakThing(this.state, place, to, { dx, dy, nowMs })) return;
        const [type, , , , townId] = this.state.places[place];
        if (side && side !== NEUTRAL_FACTION && !before) {
            const lost = trustLostFor(this.state, side, type, nowMs);
            if (lost > 0) loseTownTrust(this.match, townId, side, lost);
        }
        this.changed(place, before);
    }

    /** What stands where somebody builds now is gone for good. */
    clear(place) {
        const [, x, y] = this.state.places[place];
        if (!this.tileMap?.getBuildingAt(Math.floor(x), Math.floor(y))) return;
        const before = this.state.changed[place];
        if (removeThing(this.state, place)) this.changed(place, before);
    }

    canMend([, x, y]) {
        for (const entity of this.entities) {
            const at = entity.getComponent(TransformComponent);
            if (Math.hypot(at.x / this.tileSize - x, at.y / this.tileSize - y) < CLEAR_TILES) return false;
        }
        return true;
    }

    changed(place, before) {
        this.version++;
        this.onChange?.(place, before ?? null, conditionOf(this.state, place));
    }

    shiftPosition(shift) {
        if (!this.state) return;
        this.state.places = this.state.places.map((entry) => {
            const { x, y } = shift.tile({ x: entry[1], y: entry[2] });
            return [entry[0], x, y, ...entry.slice(3)];
        });
    }

    destroy() {
        this.projectiles?.removeImpactListener(this.onShot);
        super.destroy?.();
    }
}

