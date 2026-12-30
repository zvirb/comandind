/**
 * Wrecks: salvage, towing and recycling (EC10).
 *
 * Reuses `WreckComponent` entities spawned by `UnitDeathSystem` (preserving the
 * <= 25% steel + copper invariant verified by `tests/balance/resourceBalance.test.js`):
 *   - NALF (`salvage-mechanic`): strips battlefield wrecks for steel + copper and
 *     accrues `wreckScrapCredits` used by `AB31` for a 50% Attack Kit metal discount.
 *     `scrapyard` (Breaker's Yard) recycles friendly/captured vehicles for 40% metals.
 *   - UNCC (`recovery-tank`): tows friendly wrecks back to a Field Workshop /
 *     `repair` / `factory` to rebuild them at 45% of original recipe cost.
 *   - GEC (`survey-engineer`): samples wrecks once per side and delivers assay
 *     samples to `calibration-bay` / `repair` / `tech` for 15 s research credit.
 *
 * Pure deterministic ECS logic: no PIXI, DOM, wall-clock timers, or Math.random.
 */

import { System } from "../System.js";
import { BuildingComponent, TransformComponent, UnitComponent } from "../Component.js";
import { WreckComponent } from "../combat/UnitDeathSystem.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { addFactionResource, getFactionResources } from "../../game/matchState.js";
import { sideOf } from "../combat/targeting.js";

export const DEFAULT_WRECK_SALVAGE_RULES = Object.freeze({
    stripDurationMs: 4000,
    stripRadiusTiles: 1.5,
    recycleRadiusTiles: 2.5,
    recycleMetalShare: 0.4,
    towAttachRadiusTiles: 2.0,
    towSpeedMultiplier: 0.8,
    rebuildRadiusTiles: 2.5,
    rebuildCostShare: 0.45,
    sampleDurationMs: 3000,
    sampleRadiusTiles: 1.5,
    assayDeliverRadiusTiles: 2.5,
    assayResearchBonusMs: 15000
});

function lookupDef(defs, id) {
    if (!defs || !id) return null;
    if (defs instanceof Map) return defs.get(id) ?? null;
    return defs[id] ?? null;
}

/**
 * Split a wreck's capped `salvageValue` (<= 25% of recipe steel + copper)
 * proportionally between `steel` and `copper`.
 */
export function computeWreckMetals(wreck, unitDefs = null) {
    const cap = Math.max(0, Math.floor(Number(wreck?.salvageValue) || 0));
    if (cap <= 0) return { steel: 0, copper: 0 };
    const def = lookupDef(unitDefs, wreck?.unitType);
    const steelCost = Math.max(0, Number(def?.costs?.steel) || 0);
    const copperCost = Math.max(0, Number(def?.costs?.copper) || 0);
    const total = steelCost + copperCost;
    if (total <= 0) return { steel: cap, copper: 0 };
    const copper = Math.min(cap, Math.floor((cap * copperCost) / total));
    const steel = Math.max(0, cap - copper);
    return { steel, copper };
}

function scaledRecipe(def, share) {
    const out = {};
    const costs = def?.costs || {};
    for (const [res, raw] of Object.entries(costs)) {
        const val = Number(raw) || 0;
        if (val > 0) out[res] = Math.ceil(val * share);
    }
    return out;
}

/**
 * Deterministic ECS system implementing faction-specific wreck salvage, towing,
 * recycling and assay sampling over `WreckComponent` entities.
 */
export class WreckSalvageSystem extends System {
    constructor(world, {
        match = null,
        tileSize = DEFAULT_TILE_SIZE,
        unitDefs = null,
        rules = null,
        onRebuildUnit = null,
        onAssayDelivered = null
    } = {}) {
        super(world);
        this.requiredComponents = [TransformComponent];
        this.priority = 3.65;
        this.match = match;
        this.tileSize = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
        this.unitDefs = unitDefs;
        this.rules = {
            ...DEFAULT_WRECK_SALVAGE_RULES,
            ...(rules && typeof rules === "object" ? rules : {})
        };
        this.onRebuildUnit = typeof onRebuildUnit === "function" ? onRebuildUnit : null;
        this.onAssayDelivered = typeof onAssayDelivered === "function" ? onAssayDelivered : null;

        this.stripProgressMs = new Map(); // mechanicId -> { wreckId, ms }
        this.sampleProgressMs = new Map(); // engineerId -> { wreckId, ms }
        this.towedByUnitId = new Map(); // recoveryTankId -> wreckEntity
        this.assaySamplesByUnitId = new Map(); // surveyEngineerId -> { unitType, researchBonusMs }
        this.scrapCreditsBySide = new Map(); // side -> number (for AB31 50% kit discount)
        this.assayResearchCreditMs = new Map(); // side -> number
        this._entitiesById = new Map();
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent)
            && (entity.hasComponent(WreckComponent) || entity.hasComponent(UnitComponent));
    }

    getScrapCredits(side) {
        return this.scrapCreditsBySide.get(side) ?? 0;
    }

    /** Consume up to `amount` wreck scrap credits for `side`, returning the amount spent. */
    consumeScrapCredits(side, amount) {
        const have = this.getScrapCredits(side);
        const take = Math.max(0, Math.min(have, Math.floor(Number(amount) || 0)));
        if (take > 0) this.scrapCreditsBySide.set(side, have - take);
        return take;
    }

    getAssayResearchCreditMs(side) {
        return this.assayResearchCreditMs.get(side) ?? 0;
    }

    getTowSpeedMultiplier(entity) {
        return this.towedByUnitId.has(entity?.id) ? this.rules.towSpeedMultiplier : 1;
    }

    _dist(a, b) {
        const pa = a?.getComponent?.(TransformComponent);
        const pb = b?.getComponent?.(TransformComponent);
        if (!pa || !pb) return Infinity;
        return Math.hypot(pa.x - pb.x, pa.y - pb.y);
    }

    /** Immediately strip a wreck for NALF steel + copper + scrap credits. */
    completeStrip(mechanic, wreckEntity) {
        const wreck = wreckEntity?.getComponent?.(WreckComponent);
        const side = sideOf(mechanic);
        if (!wreck || !wreckEntity.active || !side) return null;
        const { steel, copper } = computeWreckMetals(wreck, this.unitDefs);
        if (this.match) {
            if (steel > 0) addFactionResource(this.match, side, "steel", steel);
            if (copper > 0) addFactionResource(this.match, side, "copper", copper);
        }
        const credits = steel + copper;
        this.scrapCreditsBySide.set(side, this.getScrapCredits(side) + credits);
        this.stripProgressMs.delete(mechanic.id);
        wreckEntity.active = false;
        return { steel, copper, credits };
    }

    /** Recycle a friendly or captured vehicle at a Breaker's Yard (`scrapyard` / `repair`). */
    recycleVehicleAtScrapyard(vehicle, scrapyard) {
        const unit = vehicle?.getComponent?.(UnitComponent);
        const bldg = scrapyard?.getComponent?.(BuildingComponent);
        const side = sideOf(scrapyard);
        if (!unit || !bldg || !vehicle.active || !scrapyard.active || !side) return null;
        if (bldg.buildingType !== "scrapyard" && bldg.buildingType !== "repair") return null;
        if (this._dist(vehicle, scrapyard) > this.rules.recycleRadiusTiles * this.tileSize) return null;
        const def = lookupDef(this.unitDefs, unit.unitType);
        if (!def || def.class === "infantry") return null;

        const steel = Math.floor((Number(def.costs?.steel) || 0) * this.rules.recycleMetalShare);
        const copper = Math.floor((Number(def.costs?.copper) || 0) * this.rules.recycleMetalShare);
        if (this.match) {
            if (steel > 0) addFactionResource(this.match, side, "steel", steel);
            if (copper > 0) addFactionResource(this.match, side, "copper", copper);
        }
        this.scrapCreditsBySide.set(side, this.getScrapCredits(side) + steel + copper);
        vehicle.active = false;
        return { steel, copper };
    }

    /** Hook a friendly wreck onto a UNCC Recovery Tank for towing. */
    attachTow(recoveryTank, wreckEntity) {
        const unit = recoveryTank?.getComponent?.(UnitComponent);
        const wreck = wreckEntity?.getComponent?.(WreckComponent);
        if (!unit || !wreck || !recoveryTank.active || !wreckEntity.active) return false;
        if (unit.unitType !== "recovery-tank") return false;
        if (wreck.faction && unit.faction && wreck.faction !== unit.faction) return false;
        if (this._dist(recoveryTank, wreckEntity) > this.rules.towAttachRadiusTiles * this.tileSize) return false;
        this.towedByUnitId.set(recoveryTank.id, wreckEntity);
        wreck.towedById = recoveryTank.id;
        return true;
    }

    dropTow(recoveryTank) {
        const wreckEntity = this.towedByUnitId.get(recoveryTank?.id);
        const wc = wreckEntity?.getComponent?.(WreckComponent);
        if (wc) wc.towedById = null;
        return this.towedByUnitId.delete(recoveryTank?.id);
    }

    /** Rebuild a towed friendly wreck at a friendly `repair` or `factory` workshop. */
    rebuildTowedWreck(recoveryTank, workshop) {
        const wreckEntity = this.towedByUnitId.get(recoveryTank?.id);
        const bldg = workshop?.getComponent?.(BuildingComponent);
        const side = sideOf(recoveryTank);
        if (!wreckEntity || !wreckEntity.active || !bldg || !side) return null;
        if (sideOf(workshop) !== side) return null;
        if (bldg.buildingType !== "repair" && bldg.buildingType !== "factory") return null;
        if (this._dist(recoveryTank, workshop) > this.rules.rebuildRadiusTiles * this.tileSize) return null;

        const wreck = wreckEntity.getComponent(WreckComponent);
        const def = lookupDef(this.unitDefs, wreck?.unitType);
        const cost = scaledRecipe(def, this.rules.rebuildCostShare);
        if (this.match) {
            const stock = getFactionResources(this.match, side);
            for (const [res, amt] of Object.entries(cost)) {
                if ((Number(stock?.[res]) || 0) < amt) return null;
            }
            for (const [res, amt] of Object.entries(cost)) {
                addFactionResource(this.match, side, res, -amt);
            }
        }
        const pos = workshop.getComponent(TransformComponent);
        if (wreck) wreck.towedById = null;
        this.towedByUnitId.delete(recoveryTank.id);
        wreckEntity.active = false;
        const rebuilt = this.onRebuildUnit?.({
            unitType: wreck.unitType,
            x: pos.x,
            y: pos.y + this.tileSize,
            faction: wreck.faction,
            playerId: wreck.playerId
        }) ?? null;
        return { unitType: wreck.unitType, cost, rebuilt };
    }

    /** Complete assay sampling of a wreck by a GEC Chemical Survey Engineer. */
    completeSample(engineer, wreckEntity) {
        const wreck = wreckEntity?.getComponent?.(WreckComponent);
        const side = sideOf(engineer);
        if (!wreck || !wreckEntity.active || !side) return null;
        wreck.sampledBySides ??= [];
        if (wreck.sampledBySides.includes(side)) return null;
        wreck.sampledBySides.push(side);
        const sample = { unitType: wreck.unitType, researchBonusMs: this.rules.assayResearchBonusMs };
        this.assaySamplesByUnitId.set(engineer.id, sample);
        this.sampleProgressMs.delete(engineer.id);
        return sample;
    }

    /** Deliver a collected assay sample to a friendly `calibration-bay`, `repair`, or `tech`. */
    deliverAssaySample(engineer, facility) {
        const sample = this.assaySamplesByUnitId.get(engineer?.id);
        const bldg = facility?.getComponent?.(BuildingComponent);
        const side = sideOf(engineer);
        if (!sample || !bldg || !side || sideOf(facility) !== side) return null;
        if (!["calibration-bay", "repair", "tech"].includes(bldg.buildingType)) return null;
        if (this._dist(engineer, facility) > this.rules.assayDeliverRadiusTiles * this.tileSize) return null;

        this.assaySamplesByUnitId.delete(engineer.id);
        const next = this.getAssayResearchCreditMs(side) + sample.researchBonusMs;
        this.assayResearchCreditMs.set(side, next);
        this.onAssayDelivered?.({ side, bonusMs: sample.researchBonusMs, unitType: sample.unitType });
        return { bonusMs: sample.researchBonusMs, totalMs: next };
    }

    update(deltaTime) {
        if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
        const dtMs = Math.round(deltaTime * 1000);
        if (dtMs <= 0) return;

        const wrecks = [];
        const mechanics = [];
        const engineers = [];
        this._entitiesById.clear();

        for (const entity of this.entities) {
            if (!entity?.active || entity.destroyed) continue;
            this._entitiesById.set(entity.id, entity);
            if (entity.hasComponent(WreckComponent)) {
                wrecks.push(entity);
            } else {
                const u = entity.getComponent(UnitComponent);
                if (u?.unitType === "salvage-mechanic") mechanics.push(entity);
                else if (u?.unitType === "survey-engineer") engineers.push(entity);
            }
        }

        // Keep towed wrecks positioned cleanly behind their Recovery Tank.
        for (const [tankId, wreckEntity] of [...this.towedByUnitId]) {
            const tank = this._entitiesById.get(tankId);
            if (!tank || !tank.active || !wreckEntity?.active) {
                const wc = wreckEntity?.getComponent?.(WreckComponent);
                if (wc) wc.towedById = null;
                this.towedByUnitId.delete(tankId);
                continue;
            }
            const tp = tank.getComponent(TransformComponent);
            const wp = wreckEntity.getComponent(TransformComponent);
            if (tp && wp) {
                wp.x = tp.x;
                wp.y = tp.y;
            }
        }

        if (wrecks.length === 0) return;

        const stripR = this.rules.stripRadiusTiles * this.tileSize;
        for (const mech of mechanics) {
            const near = wrecks.find((w) => w.active && this._dist(mech, w) <= stripR);
            if (!near) {
                this.stripProgressMs.delete(mech.id);
                continue;
            }
            const prev = this.stripProgressMs.get(mech.id);
            const ms = prev && prev.wreckId === near.id ? prev.ms + dtMs : dtMs;
            if (ms >= this.rules.stripDurationMs) {
                this.completeStrip(mech, near);
            } else {
                this.stripProgressMs.set(mech.id, { wreckId: near.id, ms });
            }
        }

        const sampleR = this.rules.sampleRadiusTiles * this.tileSize;
        for (const eng of engineers) {
            if (this.assaySamplesByUnitId.has(eng.id)) continue;
            const side = sideOf(eng);
            const near = wrecks.find((w) => {
                if (!w.active) return false;
                const wc = w.getComponent(WreckComponent);
                return (!wc.sampledBySides || !wc.sampledBySides.includes(side)) && this._dist(eng, w) <= sampleR;
            });
            if (!near) {
                this.sampleProgressMs.delete(eng.id);
                continue;
            }
            const prev = this.sampleProgressMs.get(eng.id);
            const ms = prev && prev.wreckId === near.id ? prev.ms + dtMs : dtMs;
            if (ms >= this.rules.sampleDurationMs) {
                this.completeSample(eng, near);
            } else {
                this.sampleProgressMs.set(eng.id, { wreckId: near.id, ms });
            }
        }
    }
}
