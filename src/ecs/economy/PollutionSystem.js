import { System } from "../System.js";
import { BuildingComponent, HealthComponent, TransformComponent } from "../Component.js";
import { addPollution } from "../../game/matchState.js";
import { getSmogTier } from "../../game/resources.js";
import { lookupBuildingDef } from "./PowerGrid.js";

export const DEFAULT_POLLUTION_CYCLE_MS = 5000;

/**
 * Deterministic match-wide smog & pollution simulation (EC11).
 *
 * Every `cycleMs` of simulation time (`world.simTimeMs`):
 *  1. Active finished buildings with `pollutionRate` raise (dirty plants,
 *     powered refineries) or lower (clean advanced plants) `match.pollution`
 *     within `[0, 100]`.
 *  2. During `Acid Smog` (`1` HP/cycle) and `Blackout Crisis` (`2` HP/cycle),
 *     buildings corrode down to a minimum of `1` HP so smog degrades bases
 *     without spontaneously detonating them.
 *
 * With `rules` (`smog` in rules.json) the air also cleans itself: every cycle it
 * loses the same share of its smog. Smog therefore settles where what the bases
 * put out equals what the wind takes away, and a map with more air takes more
 * bases to fill. `getMap` gives the map's size, which can grow.
 */
export class PollutionSystem extends System {
    constructor(world, { match = null, buildingDefs = null, cycleMs = DEFAULT_POLLUTION_CYCLE_MS, rules = null, getMap = null } = {}) {
        super(world);
        this.requiredComponents = [BuildingComponent, HealthComponent, TransformComponent];
        this.priority = 2.8;
        this.match = match;
        this.buildingDefs = buildingDefs;
        this.rules = rules;
        this.getMap = getMap;
        this.cycleMs = Math.max(100, Math.trunc(Number(cycleMs) || DEFAULT_POLLUTION_CYCLE_MS));
        this.lastCycle = Math.floor(Math.max(0, Math.trunc(world?.simTimeMs ?? 0)) / this.cycleMs);
        this.clearShare = rules ? Math.min(1, this.cycleMs / (rules.clearMinutes * 60000)) : 0;
        this._measureAir();
    }

    /** How much smog one unit of dirt makes on a map of this size. */
    _measureAir() {
        if (!this.rules || !this.match) return;
        const { width, height } = this.getMap?.() ?? {};
        const tiles = width * height || this.rules.airTiles;
        this.match.airShare = this.rules.smogPerDirt * this.clearShare * this.rules.airTiles / tiles;
    }

    _runCycle() {
        if (!this.match) return;
        this._measureAir();

        const buildings = [];
        for (const entity of this.entities) {
            if (!entity || !entity.active || entity.destroyed) continue;
            const building = entity.getComponent(BuildingComponent);
            const health = entity.getComponent(HealthComponent);
            if (!building || !health || health.isDead) continue;
            if (building.constructing || building.active === false) continue;
            buildings.push(entity);
        }
        buildings.sort((a, b) => a.id - b.id);

        for (let i = 0; i < buildings.length; i++) {
            const entity = buildings[i];
            const building = entity.getComponent(BuildingComponent);
            const def = lookupBuildingDef(this.buildingDefs, building.buildingType);
            const coal = building.burnsDirtyCoal ? Number(def?.dirtyCoal?.pollutionRate) || 0 : 0;
            const rate = Number(def?.pollutionRate ?? building.pollutionRate ?? 0) + coal;
            if (!rate) continue;
            const needsPower = (Number(def?.powerRequired) || 0) > 0;
            if (needsPower && building.powered === false) continue;
            addPollution(this.match, building.playerId ?? building.faction, rate);
        }

        this.match.pollution = (this.match.pollution || 0) * (1 - Math.min(1, this.clearShare * (this.world.mineRecoverySystem?.smogClearing() ?? 1)));

        const tier = getSmogTier(this.match.pollution || 0);
        if (tier.corrosionPerTick > 0) {
            for (let i = 0; i < buildings.length; i++) {
                const health = buildings[i].getComponent(HealthComponent);
                const hp = Math.trunc(health.currentHealth);
                const least = Math.max(1, Math.ceil(health.maxHealth * (this.rules?.corrosionStopsAt ?? 0)));
                if (hp <= least) continue;
                const dmg = Math.min(tier.corrosionPerTick, hp - least);
                if (dmg > 0) health.takeDamage(dmg, "corrosion");
            }
        }
    }

    update() {
        super.update();
        if (this.destroyed || !this.world || !this.match) return;
        const currentCycle = Math.floor(Math.max(0, Math.trunc(this.world.simTimeMs ?? 0)) / this.cycleMs);
        while (this.lastCycle < currentCycle) {
            this.lastCycle++;
            this._runCycle();
        }
    }
}
