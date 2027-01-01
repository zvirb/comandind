/**
 * Brings the weather (src/map/weather.js, M15) into the match.
 *
 * Others ask for its numbers through `world.getWeather().effects`; here only
 * the three things are set that hold a state of their own: rain and snow on
 * the ground, sight, and the moon behind clouds. A match without weather
 * (`match.weatherOn` is false) leaves all of them alone.
 *
 * Pure simulation module: no DOM, PIXI, wall-clock timers or Math.random.
 */

import { System } from "./System.js";
import { climateInitialWetState } from "../map/wetGround.js";
import { getWeather, weatherEffects } from "../map/weather.js";

const WITHOUT_WEATHER = Object.freeze({ kind: "clear", label: "Clear", next: null, effects: Object.freeze(weatherEffects("clear")), hudText: "Clear" });

export class WeatherSystem extends System {
    constructor(world, { match = null, getSeed = () => 0, biome = "temperate", rules = null, groundSystem = null, dayNight = null } = {}) {
        super(world);
        this.priority = 0.45; // before light and sight (0.5), the wind (0.6) and the ground (0.8)
        this.match = match;
        this.getSeed = getSeed;
        this.biome = biome;
        this.rules = rules;
        this.groundSystem = groundSystem;
        this.dayNight = dayNight;
        this.previousSpeedMultiplier = world?.getSpeedMultiplier ?? null;
        this.refresh();
        if (!world) return;
        world.getWeather = () => (this.refreshedAt === world.tick ? this.weather : this.refresh());
        world.getSpeedMultiplier = (entity, movement, transform) => (
            (this.previousSpeedMultiplier?.(entity, movement, transform) ?? 1) * (this.weather.effects.speed[movement?.movementClass] ?? 1)
        );
    }

    matchesEntity() {
        return false;
    }

    get isOn() {
        return this.match?.weatherOn === true;
    }

    /** How hard it rains, 0 to 1: fires and gas ask for it. */
    get rainIntensity() {
        return this.weather.effects.rain;
    }

    refresh() {
        this.refreshedAt = this.world?.tick;
        this.weather = this.isOn
            ? getWeather(this.getSeed(), this.world?.tick ?? 0, { biome: this.biome, rules: this.rules, override: this.match.weatherOverride })
            : WITHOUT_WEATHER;
        return this.weather;
    }

    update() {
        if (this.destroyed) return;
        const { effects } = this.refresh();
        if (!this.isOn) return;
        this.dayNight?.setOvercast(effects.overcast);
        this.dayNight?.setWeatherSight(effects.sight);
        this.groundSystem?.setRain(this.rainOnGround(effects.rain));
        this.groundSystem?.setSnow(effects.snow);
    }

    /**
     * Rain wets the ground, and afterwards it dries to what is normal for the
     * climate. Without this floor every dry spell would crack a green map.
     */
    rainOnGround(rain) {
        if (rain > 0) return rain;
        const tileMap = this.groundSystem?.tileMap;
        const normal = climateInitialWetState(tileMap?.biome).ambient;
        return (tileMap?.wetState?.ambient ?? normal) > normal ? 0 : null;
    }

    destroy() {
        if (this.world) {
            delete this.world.getWeather;
            if (this.previousSpeedMultiplier) this.world.getSpeedMultiplier = this.previousSpeedMultiplier;
            else delete this.world.getSpeedMultiplier;
        }
        this.groundSystem = null;
        this.dayNight = null;
        super.destroy();
    }
}
