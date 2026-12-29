/**
 * ECS system advancing sparse persistent ground state (`GroundState`, M19)
 * and wet/muddy/dry ground simulation (`wetGround.js`, M20).
 *
 * Runs early in the fixed simulation tick (priority 0.8), attaches
 * `world.ground` for checksum hashing, chains `world.getSpeedMultiplier`
 * for soft-ground movement speeds, exposes `applyRain(rainAmount, deltaSeconds)`
 * as the single weather hook for M15, and churns wet soil beneath moving ground
 * units without replanning every active route on each tile change.
 *
 * Pure simulation module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { MovementComponent, TransformComponent } from "./Component.js";
import { System } from "./System.js";
import {
    DEFAULT_WET_GROUND_RULES,
    churnGroundAt,
    getSoftGroundSpeedMultiplier,
    stepWeatherMoisture
} from "../map/wetGround.js";
import {
    DEFAULT_BATTLE_GROUND_RULES,
    stepShelledAndBurntGround
} from "../map/shelledAndBurntGround.js";
import {
    DEFAULT_CRYSTAL_GROUND_RULES,
    stepCrystalGround
} from "../map/crystalGround.js";

export class GroundSystem extends System {
    constructor(world, ground = null, options = {}) {
        super(world);
        this.priority = 0.8;
        this.requiredComponents = [TransformComponent, MovementComponent];
        this.ground = ground;
        this.tileMap = options.tileMap ?? ground?.tileMap ?? null;
        this.nav = options.nav ?? null;
        this.rules = options.rules ?? DEFAULT_WET_GROUND_RULES;
        this.battleGroundRules = options.battleGroundRules ?? DEFAULT_BATTLE_GROUND_RULES;
        this.crystalGroundRules = options.crystalGroundRules ?? DEFAULT_CRYSTAL_GROUND_RULES;
        this.rainAmount = options.rainAmount ?? null; // null = no weather hook driving drying yet
        this.onAmbientStepChange = options.onAmbientStepChange ?? null;
        this._prevGetSpeedMultiplier = null;
        this._stepSeq = 0;

        if (world) {
            world.ground = ground;
            this._prevGetSpeedMultiplier = typeof world.getSpeedMultiplier === "function"
                ? world.getSpeedMultiplier
                : null;
            world.getSpeedMultiplier = (entity, movement, transform) => {
                const prev = this._prevGetSpeedMultiplier
                    ? this._prevGetSpeedMultiplier(entity, movement, transform)
                    : 1;
                if (!this.tileMap || !movement || !transform) return prev;
                const mc = movement.movementClass;
                if (!mc || mc === "air" || mc === "ship") return prev;
                const ts = this.tileMap.tileSize || 48;
                const tx = Math.floor(transform.x / ts);
                const ty = Math.floor(transform.y / ts);
                return prev * getSoftGroundSpeedMultiplier(this.tileMap, tx, ty, mc, this.rules);
            };
        }
    }

    matchesEntity(entity) {
        return super.matchesEntity(entity);
    }

    /** Set active rain intensity (`0` = dry/sun, `1` = normal rain) for automatic stepping. */
    setRain(rainAmount) {
        this.rainAmount = rainAmount === null || rainAmount === undefined ? null : Math.max(0, Number(rainAmount) || 0);
    }

    /** Single weather call (M15): advance moisture by `rainAmount` over `deltaSeconds`. */
    applyRain(rainAmount, deltaSeconds) {
        if (!this.tileMap) return { ambient: 85, step: 1, changedStep: false };
        const result = stepWeatherMoisture(this.tileMap, rainAmount, deltaSeconds, this.rules);
        if (this.rainAmount === null && deltaSeconds > 0) {
            const tickSeq = (this.world && this.world.tick > 0) ? this.world.tick : (++this._stepSeq);
            stepShelledAndBurntGround(this.tileMap, deltaSeconds, {
                rainAmount,
                stepSeq: tickSeq,
                world: this.world,
                rules: this.battleGroundRules
            });
        }
        if (result.changedStep) {
            this.nav?.refreshCosts(0, 0, this.tileMap.width - 1, this.tileMap.height - 1);
            this.onAmbientStepChange?.(result);
        }
        return result;
    }

    update(deltaTime = 1 / 15) {
        if (this.destroyed || !this.ground) return;
        this.ground.step();

        const map = this.tileMap;
        if (!map) return;

        if (this.rainAmount !== null && deltaTime > 0) {
            this.applyRain(this.rainAmount, deltaTime);
        }
        if (deltaTime > 0) {
            const tickSeq = (this.world && this.world.tick > 0) ? this.world.tick : (++this._stepSeq);
            stepShelledAndBurntGround(map, deltaTime, {
                rainAmount: this.rainAmount ?? 0,
                stepSeq: tickSeq,
                world: this.world,
                rules: this.battleGroundRules
            });
            if (deltaTime >= 0.5 || (tickSeq & 7) === 0) {
                const crystalDt = deltaTime >= 0.5 ? deltaTime : deltaTime * 8;
                stepCrystalGround(map, crystalDt, {
                    world: this.world,
                    stepSeq: tickSeq,
                    rules: this.crystalGroundRules
                });
            }
        }

        if (this.entities.size === 0 || !deltaTime || deltaTime <= 0) return;
        const ts = map.tileSize || 48;
        let dirtyMinX = Infinity;
        let dirtyMinY = Infinity;
        let dirtyMaxX = -1;
        let dirtyMaxY = -1;

        for (const entity of this.entities) {
            if (!entity.active) continue;
            const movement = entity.getComponent(MovementComponent);
            if (!movement?.isMoving) continue;
            const mc = movement.movementClass;
            if (mc === "air" || mc === "ship") continue;
            const transform = entity.getComponent(TransformComponent);
            const tx = Math.floor(transform.x / ts);
            const ty = Math.floor(transform.y / ts);
            if (churnGroundAt(map, tx, ty, mc, deltaTime, this.rules)) {
                if (tx < dirtyMinX) dirtyMinX = tx;
                if (ty < dirtyMinY) dirtyMinY = ty;
                if (tx > dirtyMaxX) dirtyMaxX = tx;
                if (ty > dirtyMaxY) dirtyMaxY = ty;
            }
        }

        if (dirtyMaxX >= dirtyMinX && dirtyMaxY >= dirtyMinY) {
            this.nav?.refreshCosts(dirtyMinX, dirtyMinY, dirtyMaxX, dirtyMaxY);
        }
    }

    destroy() {
        if (this.world) {
            if (this.world.ground === this.ground) {
                this.world.ground = null;
            }
            if (this._prevGetSpeedMultiplier) {
                this.world.getSpeedMultiplier = this._prevGetSpeedMultiplier;
            } else {
                delete this.world.getSpeedMultiplier;
            }
        }
        this._prevGetSpeedMultiplier = null;
        this.ground = null;
        this.tileMap = null;
        this.nav = null;
        this.onAmbientStepChange = null;
        super.destroy();
    }
}
