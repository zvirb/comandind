/**
 * What the radar map may show of the other sides: only what stands in the
 * player's sight at this moment. It also tells when an enemy comes into view.
 *
 * It watches the match and never changes it, so it isn't saved. Times are
 * match seconds.
 */

import { BuildingComponent, CombatComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { sideOf } from "../ecs/combat/targeting.js";
import { VisibilityGrid } from "./VisibilityGrid.js";

/** Time between two looks at the battlefield. */
export const LOOK_SECONDS = 0.25;
/** An enemy counts as new again after it was out of sight for this long. */
export const FORGET_SECONDS = 10;
/** How long a ping stays on the map. */
export const PING_SECONDS = 4;
/** An enemy that shows up this near to a ping, while it still shows, belongs to it. */
export const PING_GROUP_TILES = 10;

const DEFAULT_SIGHT = 4;
const BUILDING_SIGHT = 6;

/** Tiles a unit or building sees around itself: always at least as far as it shoots. */
export function sightOf(entity, tileSize) {
    const unit = entity.getComponent(UnitComponent);
    const range = (entity.getComponent(CombatComponent)?.range || 0) / tileSize;
    return Math.max(unit ? unit.sight ?? DEFAULT_SIGHT : BUILDING_SIGHT, Math.ceil(range));
}

export class RadarContacts {
    /**
     * @param {object} options
     * @param {World} options.world
     * @param {string} options.faction - the player's
     * @param {() => {width: number, height: number, tileSize: number}} options.getMap - the match's map, which can grow
     * @param {() => boolean} [options.isOn] - whether the player has a radar; without one nothing is reported
     * @param {(ping: {x: number, y: number}) => void} [options.onSpotted]
     */
    constructor({ world, faction, getMap, isOn = () => true, onSpotted = () => {}, dayNight = null }) {
        Object.assign(this, { world, faction, getMap, isOn, onSpotted, dayNight });
        this.grid = null;
        this.time = 0;
        this.nextLook = 0;
        this.visible = new Set(); // ids of what is in sight and isn't ours
        this.lastSeen = null; // enemy id -> time; null before the first look, which reports nothing
        this.pings = []; // { x, y, time }, in world pixels
    }

    /** Whether the player may see this on the radar: all of their own, others only while in sight. */
    shows(entity) {
        const owner = entity.getComponent(UnitComponent) ?? entity.getComponent(BuildingComponent);
        return owner?.faction === this.faction || this.visible.has(entity.id);
    }

    update(seconds) {
        this.time += seconds;
        if (this.time < this.nextLook) return;
        this.nextLook = this.time + LOOK_SECONDS;
        this.look();
    }

    look() {
        const { width, height, tileSize } = this.getMap();
        const ours = [];
        const others = [];
        for (const entity of this.world.entities) {
            if (!entity.active || entity.destroyed || !entity.hasComponent(TransformComponent)) continue;
            const owner = entity.getComponent(UnitComponent) ?? entity.getComponent(BuildingComponent);
            if (owner) (owner.faction === this.faction ? ours : others).push(entity);
        }
        if (this.dayNight) {
            this.visible = new Set(others.filter((entity) => this.dayNight.canSeeEntity(this.faction, entity)).map((entity) => entity.id));
        } else {
            if (this.grid?.width !== width || this.grid?.height !== height) this.grid = new VisibilityGrid(width, height);
            this.grid.syncEntities(ours, { tileSize, getSightRadius: (entity) => sightOf(entity, tileSize) });
            this.visible = new Set(others.filter((entity) => this.isInSight(entity, tileSize)).map((entity) => entity.id));
        }

        this.pings = this.pings.filter((ping) => this.time - ping.time < PING_SECONDS);
        const first = this.lastSeen === null;
        this.lastSeen ??= new Map();
        for (const [id, time] of this.lastSeen) {
            if (this.time - time > FORGET_SECONDS) this.lastSeen.delete(id);
        }
        const isOn = this.isOn();
        for (const entity of others) {
            if (!this.visible.has(entity.id) || sideOf(entity) === null) continue;
            const isNew = !this.lastSeen.has(entity.id);
            this.lastSeen.set(entity.id, this.time);
            if (isNew && !first && isOn) this.report(entity.getComponent(TransformComponent), PING_GROUP_TILES * tileSize);
        }
    }

    isInSight(entity, tileSize) {
        const building = entity.getComponent(BuildingComponent);
        if (building?.buried) return false;
        const { x, y } = entity.getComponent(TransformComponent);
        const [halfW, halfH] = [(building?.footprintWidth ?? 0) / 2, (building?.footprintHeight ?? 0) / 2];
        const tile = (at) => Math.floor(at / tileSize);
        for (let ty = tile(y - halfH); ty <= tile(y + Math.max(0, halfH - 1)); ty++) {
            for (let tx = tile(x - halfW); tx <= tile(x + Math.max(0, halfW - 1)); tx++) {
                if (this.grid.isTileVisible(this.faction, tx, ty)) return true;
            }
        }
        return false;
    }

    report({ x, y }, groupDistance) {
        if (this.pings.some((ping) => Math.hypot(ping.x - x, ping.y - y) < groupDistance)) return;
        const ping = { x, y, time: this.time };
        this.pings.push(ping);
        this.onSpotted(ping);
    }

    /** The map grew: everything on it has moved, see growMap. */
    shiftPosition({ x, y }) {
        for (const ping of this.pings) {
            ping.x += x;
            ping.y += y;
        }
        this.grid = null;
    }
}
