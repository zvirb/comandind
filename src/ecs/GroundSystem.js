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
import {
    DEFAULT_TRACKS_AND_TRAILS_RULES,
    stepTracksAndTrails,
    stepUnitMovementTracks
} from "../map/tracksAndTrails.js";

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
        this.trackRules = options.trackRules ?? DEFAULT_TRACKS_AND_TRAILS_RULES;
        this.rainAmount = options.rainAmount ?? null; // null = no weather hook driving drying yet
        this.snowAmount = options.snowAmount ?? 0;
        this.onAmbientStepChange = options.onAmbientStepChange ?? null;
        this._prevGetSpeedMultiplier = null;
        this._stepSeq = 0;
        this._unitTrackers = new Map();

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

    onEntityRemoved(entity) {
        this._unitTrackers.delete(entity.id);
    }

    shiftPosition(shift) {
        if (!shift || this._unitTrackers.size === 0) return;
        const dx = shift.dx || 0;
        const dy = shift.dy || 0;
        const ts = this.tileMap?.tileSize || 48;
        const sx = shift.x !== undefined ? shift.x : dx * ts;
        const sy = shift.y !== undefined ? shift.y : dy * ts;
        for (const t of this._unitTrackers.values()) {
            t.x += sx;
            t.y += sy;
            t.tx += dx;
            t.ty += dy;
        }
    }

    /** Set active rain intensity (`0` = dry/sun, `1` = normal rain) for automatic stepping. */
    setRain(rainAmount) {
        this.rainAmount = rainAmount === null || rainAmount === undefined ? null : Math.max(0, Number(rainAmount) || 0);
    }

    /** Set active snowfall intensity (`0` = none, `1` = steady snow) for faster snow track cover (M15 / M23). */
    setSnow(snowAmount) {
        this.snowAmount = snowAmount === null || snowAmount === undefined ? 0 : Math.max(0, Number(snowAmount) || 0);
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
            const tr = stepTracksAndTrails(this.tileMap, deltaSeconds, {
                rainAmount,
                snowAmount: this.snowAmount ?? 0,
                stepSeq: tickSeq,
                nowMs: this.world?.simTimeMs ?? 0,
                rules: this.trackRules
            });
            if (tr.mudChangedBounds) {
                this.nav?.refreshCosts(tr.mudChangedBounds.minX, tr.mudChangedBounds.minY, tr.mudChangedBounds.maxX, tr.mudChangedBounds.maxY);
            }
        }
        if (result.changedStep) {
            this.nav?.refreshCosts(0, 0, this.tileMap.width - 1, this.tileMap.height - 1);
            this.onAmbientStepChange?.(result);
        }
        return result;
    }

    /** Single snowfall weather call (M15 / M23): cover snow tracks faster over `deltaSeconds`. */
    applySnow(snowAmount, deltaSeconds) {
        if (!this.tileMap || !(deltaSeconds > 0)) return { visited: 0, mudChangedBounds: null };
        const tickSeq = (this.world && this.world.tick > 0) ? this.world.tick : (++this._stepSeq);
        return stepTracksAndTrails(this.tileMap, deltaSeconds, {
            rainAmount: this.rainAmount ?? 0,
            snowAmount: Math.max(0, Number(snowAmount) || 0),
            stepSeq: tickSeq,
            nowMs: this.world?.simTimeMs ?? 0,
            rules: this.trackRules
        });
    }

    update(deltaTime = 1 / 15) {
        if (this.destroyed || !this.ground) return;
        this.ground.step();

        const map = this.tileMap;
        if (!map) return;

        let dirtyMinX = Infinity;
        let dirtyMinY = Infinity;
        let dirtyMaxX = -1;
        let dirtyMaxY = -1;
        const mergeDirty = (x0, y0, x1, y1) => {
            if (x0 < dirtyMinX) dirtyMinX = x0;
            if (y0 < dirtyMinY) dirtyMinY = y0;
            if (x1 > dirtyMaxX) dirtyMaxX = x1;
            if (y1 > dirtyMaxY) dirtyMaxY = y1;
        };

        if (this.rainAmount !== null && deltaTime > 0) {
            this.applyRain(this.rainAmount, deltaTime);
        }
        const tickSeq = (this.world && this.world.tick > 0) ? this.world.tick : (++this._stepSeq);
        if (deltaTime > 0) {
            stepShelledAndBurntGround(map, deltaTime, {
                rainAmount: this.rainAmount ?? 0,
                stepSeq: tickSeq,
                world: this.world,
                rules: this.battleGroundRules
            });
            if (deltaTime >= 0.5 || (tickSeq & 7) === 0) {
                const cadenceDt = deltaTime >= 0.5 ? deltaTime : deltaTime * 8;
                stepCrystalGround(map, cadenceDt, {
                    world: this.world,
                    stepSeq: tickSeq,
                    rules: this.crystalGroundRules
                });
                const tr = stepTracksAndTrails(map, cadenceDt, {
                    rainAmount: this.rainAmount ?? 0,
                    snowAmount: this.snowAmount ?? 0,
                    stepSeq: tickSeq,
                    nowMs: this.world?.simTimeMs ?? 0,
                    rules: this.trackRules
                });
                if (tr.mudChangedBounds) {
                    mergeDirty(tr.mudChangedBounds.minX, tr.mudChangedBounds.minY, tr.mudChangedBounds.maxX, tr.mudChangedBounds.maxY);
                }
            }
        }

        if (this.entities.size > 0 && deltaTime && deltaTime > 0) {
            const ts = map.tileSize || 48;
            const nowMs = this.world?.simTimeMs ?? 0;

            for (const entity of this.entities) {
                if (!entity.active) continue;
                const movement = entity.getComponent(MovementComponent);
                if (!movement?.isMoving) {
                    const tracker = this._unitTrackers.get(entity.id);
                    if (!tracker || tracker.settled) continue;
                    const transform = entity.getComponent(TransformComponent);
                    if (transform) {
                        stepUnitMovementTracks(map, entity, transform, movement, nowMs, this._unitTrackers, this.trackRules);
                    }
                    tracker.settled = true;
                    continue;
                }
                const transform = entity.getComponent(TransformComponent);
                if (!transform) continue;
                const tracker = this._unitTrackers.get(entity.id);
                if (tracker) tracker.settled = false;
                stepUnitMovementTracks(map, entity, transform, movement, nowMs, this._unitTrackers, this.trackRules);

                const mc = movement.movementClass;
                if (mc === "air" || mc === "ship") continue;
                const tx = Math.floor(transform.x / ts);
                const ty = Math.floor(transform.y / ts);
                if (churnGroundAt(map, tx, ty, mc, deltaTime, this.rules)) {
                    mergeDirty(tx, ty, tx, ty);
                }
            }

            if ((tickSeq & 63) === 0 && this._unitTrackers.size > this.entities.size) {
                const alive = new Set();
                for (const e of this.entities) alive.add(e.id);
                for (const id of Array.from(this._unitTrackers.keys())) {
                    if (!alive.has(id)) this._unitTrackers.delete(id);
                }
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
        this._unitTrackers.clear();
        this._prevGetSpeedMultiplier = null;
        this.ground = null;
        this.tileMap = null;
        this.nav = null;
        this.onAmbientStepChange = null;
        super.destroy();
    }
}
