/**
 * ECS system exposing deterministic map-wide wind (`getWind`, M31).
 *
 * Runs early in each fixed simulation tick (priority 0.6), attaches
 * `world.wind` and `world.getWind()`, and never stores mutable wind random
 * state — everything follows deterministically from match seed and step.
 *
 * Pure simulation module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { System } from "./System.js";
import { getWind } from "../map/wind.js";

export class WindSystem extends System {
    constructor(world, { getSeed = () => 0, match = null, rules = null } = {}) {
        super(world);
        this.priority = 0.6;
        this.getSeed = typeof getSeed === "function" ? getSeed : () => Number(getSeed) || 0;
        this.match = match;
        this.rules = rules;
        this.wind = null;
        this.refresh();

        if (world) {
            world.wind = this.wind;
            world.getWind = () => this.refresh();
        }
    }

    matchesEntity() {
        return false;
    }

    refresh() {
        const seed = this.getSeed();
        const step = Math.max(0, Math.trunc((this.world?.tick ?? 0) + (this.match?.windOffsetSteps ?? 0)));
        const override = this.match?.windOverride || null;
        const minStrength = this.match?.windMinStrength ?? this.world?.getWeather?.().effects.windMin ?? null;
        this.wind = getWind(seed, step, {
            ...(this.rules || {}),
            minStrength,
            override
        });
        if (this.world) {
            this.world.wind = this.wind;
        }
        return this.wind;
    }

    update() {
        if (this.destroyed) return;
        this.refresh();
    }

    destroy() {
        if (this.world) {
            if (this.world.wind === this.wind) this.world.wind = null;
            if (this.world.getWind) delete this.world.getWind;
        }
        this.wind = null;
        super.destroy();
    }
}
