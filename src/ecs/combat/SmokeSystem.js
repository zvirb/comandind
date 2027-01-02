/**
 * Smoke Trucks (AB04): on an order, or when it is hit, a truck lays a wall of thick smoke between itself and the
 * nearest enemy it knows of. The boiler then needs a while to build up pressure again. The smoke of everybody is kept
 * here, in the match, so that it is saved with it.
 */

import { System } from "../System.js";
import { CombatComponent, HealthComponent, TransformComponent, UnitComponent } from "../Component.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { addSmoke } from "./smoke.js";
import { areEnemies, sideOf } from "./targeting.js";

/** What a unit's smoke generator does, or null when it has none. */
export const smokeGeneratorOf = (entity) => entity?.getComponent?.(UnitComponent)?.abilities?.smokeScreenGenerator ?? null;

const LOOK_TILES = 14; // how far off an enemy still says where the wall goes
const HIT_MS = 6000; // whoever hit one of them this recently is known, seen or not
const AHEAD_TILES = 3; // the wall stands this far before the truck, or halfway to an enemy who is closer

export class SmokeSystem extends System {
    constructor(world, { match, tileSize = DEFAULT_TILE_SIZE } = {}) {
        super(world);
        this.match = match;
        this.tileSize = tileSize;
        this.priority = 2.9; // before CombatSystem: nobody gets a last aimed shot through smoke that is there
        world.smokeSystem = this;
    }

    matchesEntity(entity) {
        return smokeGeneratorOf(entity) !== null && entity.hasComponent(TransformComponent);
    }

    get state() {
        return (this.match.smoke ??= { patches: [], trucks: {} });
    }

    get patches() {
        return this.match.smoke?.patches ?? [];
    }

    set patches(patches) {
        this.state.patches = patches;
    }

    onEntityRemoved(entity) {
        if (this.match.smoke) delete this.match.smoke.trucks[entity.id];
    }

    update() {
        const now = this.world.simTimeMs;
        if (this.patches.some(({ untilMs }) => untilMs <= now)) this.patches = this.patches.filter(({ untilMs }) => untilMs > now);
        const { trucks } = this.match.smoke ?? { trucks: {} };
        for (const id of Object.keys(trucks)) if (trucks[id].health === 0 && trucks[id].readyMs <= now) delete trucks[id]; // a tank that is ready again
        for (const entity of this.entities) {
            const health = entity.active && entity.getComponent(HealthComponent)?.currentHealth;
            if (!health) continue;
            const truck = (this.state.trucks[entity.id] ??= { health, readyMs: 0 });
            const isHit = health < truck.health;
            truck.health = health;
            if (isHit && this.enemyNear(entity)) this.lay(entity);
        }
    }

    /** How long until a truck can lay smoke again, in ms. */
    waitMs(entity) {
        return Math.max(0, (this.match.smoke?.trucks[entity.id]?.readyMs ?? 0) - this.world.simTimeMs);
    }

    /** The nearest enemy that the side sees, or that has just hit one of its units near here. */
    enemyNear(entity) {
        const at = entity.getComponent(TransformComponent);
        const side = sideOf(entity);
        let best = null;
        let bestFar = (LOOK_TILES * this.tileSize) ** 2;
        const hitUs = new Set();
        for (const friend of this.world.entities) {
            const combat = friend.active && sideOf(friend) === side && friend.getComponent(CombatComponent);
            if (!combat || combat.lastAttackerId == null || this.world.simTimeMs - combat.lastAttackedAtMs > HIT_MS) continue;
            const place = friend.getComponent(TransformComponent);
            if (place && (place.x - at.x) ** 2 + (place.y - at.y) ** 2 <= bestFar) hitUs.add(combat.lastAttackerId);
        }
        for (const other of this.world.entities) {
            const place = other.active && other.hasComponent(UnitComponent) && other.getComponent(TransformComponent);
            if (!place) continue;
            const far = (place.x - at.x) ** 2 + (place.y - at.y) ** 2;
            if (far > bestFar || (far === bestFar && best && other.id > best.id) || !areEnemies(entity, other)) continue;
            if (!hitUs.has(other.id) && this.world.canSeeEntity && !this.world.canSeeEntity(side, other)) continue;
            best = other;
            bestFar = far;
        }
        return best;
    }

    /** @returns {boolean} whether there was pressure for it */
    lay(entity) {
        const generator = smokeGeneratorOf(entity);
        if (!generator || entity.getComponent(UnitComponent).embarkedInId != null || this.waitMs(entity) > 0) return false;
        const now = this.world.simTimeMs;
        const at = entity.getComponent(TransformComponent);
        const enemy = this.enemyNear(entity)?.getComponent(TransformComponent);
        const far = enemy ? Math.hypot(enemy.x - at.x, enemy.y - at.y) : 0;
        const [ux, uy] = far > 1 ? [(enemy.x - at.x) / far, (enemy.y - at.y) / far] : [Math.cos(at.rotation), Math.sin(at.rotation)];
        const ahead = Math.min(AHEAD_TILES * this.tileSize, far > 1 ? far / 2 : Infinity);
        const { wallLengthTiles, radiusTiles, durationSeconds, reloadSeconds } = generator;
        // Close enough together that no gap is left between two of them
        const gaps = Math.max(1, Math.ceil(wallLengthTiles / radiusTiles));
        for (let i = 0; i <= gaps; i++) {
            const aside = (i / gaps - 0.5) * wallLengthTiles * this.tileSize;
            addSmoke(this.world, at.x + ux * ahead - uy * aside, at.y + uy * ahead + ux * aside, {
                radiusPx: radiusTiles * this.tileSize, durationMs: durationSeconds * 1000, thick: true
            });
        }
        const truck = (this.state.trucks[entity.id] ??= { health: entity.getComponent(HealthComponent).currentHealth, readyMs: 0 });
        truck.readyMs = now + reloadSeconds * 1000;
        return true;
    }

    /** A tank's one small puff, at a place beside it (U62). It shares the waiting time with the trucks. */
    puff(entity, { x, y }, { puffTiles, puffSeconds, puffAgainSeconds }) {
        addSmoke(this.world, x, y, { radiusPx: puffTiles * this.tileSize, durationMs: puffSeconds * 1000, thick: true });
        this.state.trucks[entity.id] = { health: 0, readyMs: this.world.simTimeMs + puffAgainSeconds * 1000 };
    }

    /** The map has grown: the smoke moves with the ground that it lies on. */
    shiftPosition(shift) {
        for (const patch of this.patches) Object.assign(patch, shift.point(patch));
    }

    hasActiveState() {
        return this.patches.length > 0 || Object.keys(this.match.smoke?.trucks ?? {}).length > 0;
    }

    hash() {
        const { patches, trucks } = this.match.smoke;
        return [
            patches.map(({ x, y, radiusPx, untilMs, thick }) => `${Math.round(x)},${Math.round(y)},${radiusPx},${Math.trunc(untilMs)},${thick ? 1 : 0}`).join("+"),
            Object.keys(trucks).sort((a, b) => a - b).map((id) => `${id}=${Math.trunc(trucks[id].health)},${Math.trunc(trucks[id].readyMs)}`).join("+")
        ].join("|");
    }
}
