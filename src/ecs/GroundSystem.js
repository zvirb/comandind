/**
 * ECS system advancing sparse persistent ground state (`GroundState`, M19).
 *
 * Runs early in the fixed simulation tick (priority 0.8), attaches
 * `world.ground` for checksum hashing and downstream systems (`M20`..`M23`),
 * and calls the amortized `ground.step()` once per tick.
 *
 * Pure simulation module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { System } from "./System.js";

export class GroundSystem extends System {
    constructor(world, ground = null) {
        super(world);
        this.priority = 0.8;
        this.ground = ground;
        if (world) {
            world.ground = ground;
        }
    }

    matchesEntity() {
        return false;
    }

    update() {
        if (this.destroyed || !this.ground) return;
        this.ground.step();
    }

    destroy() {
        if (this.world && this.world.ground === this.ground) {
            this.world.ground = null;
        }
        this.ground = null;
        super.destroy();
    }
}
