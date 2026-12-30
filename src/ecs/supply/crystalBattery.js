/**
 * Geneva Alpine Half-Track Carrier crystal battery (`AB19`).
 *
 * Allows Geneva carriers to switch to a silent crystal battery for a limited
 * duration: zero diesel burn and zero engine noise (wild herds ignore it).
 * When depleted, it drops back to the diesel engine, which recharges it while
 * fuel remains.
 *
 * Pure deterministic ECS module: zero PIXI, DOM, wall-clock timers, or Math.random().
 */

import { Component, MovementComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { FuelComponent } from "./fuel.js";

export const DEFAULT_CRYSTAL_BATTERY_RULES = Object.freeze({
    durationSeconds: 18,
    rechargeSeconds: 24,
    minActivateShare: 0.2
});

export class CrystalBatteryComponent extends Component {
    /**
     * @param {object} [spec] - `rules.genevaFieldTech.crystalBattery`
     */
    constructor({
        durationSeconds = DEFAULT_CRYSTAL_BATTERY_RULES.durationSeconds,
        rechargeSeconds = DEFAULT_CRYSTAL_BATTERY_RULES.rechargeSeconds,
        minActivateShare = DEFAULT_CRYSTAL_BATTERY_RULES.minActivateShare,
        active = false,
        chargeMs = null
    } = {}) {
        super();
        const dur = Number.isFinite(durationSeconds) && durationSeconds > 0
            ? durationSeconds
            : DEFAULT_CRYSTAL_BATTERY_RULES.durationSeconds;
        const rech = Number.isFinite(rechargeSeconds) && rechargeSeconds > 0
            ? rechargeSeconds
            : DEFAULT_CRYSTAL_BATTERY_RULES.rechargeSeconds;
        this.capacityMs = Math.max(1000, Math.round(dur * 1000));
        this.chargeMs = chargeMs !== null && Number.isFinite(chargeMs)
            ? Math.max(0, Math.min(this.capacityMs, Math.round(chargeMs)))
            : this.capacityMs;
        this.rechargeMs = Math.max(1000, Math.round(rech * 1000));
        this.minActivateShare = Math.max(0, Math.min(1, Number.isFinite(minActivateShare) ? minActivateShare : DEFAULT_CRYSTAL_BATTERY_RULES.minActivateShare));
        this.active = Boolean(active) && this.chargeMs > 0;
    }

    level() {
        return this.capacityMs > 0 ? this.chargeMs / this.capacityMs : 0;
    }

    canActivate() {
        return this.active || this.chargeMs >= Math.ceil(this.capacityMs * this.minActivateShare);
    }
}

/** True iff `unitId` / `faction` / `unitInfo` should carry a Geneva crystal battery. */
export function shouldCarryCrystalBattery(unitId, faction, unitInfo = null) {
    if (unitId === "alpine-half-track") return true;
    if (unitInfo?.abilities?.crystalBattery) return true;
    return faction === "factionC" && (unitId === "apc" || unitInfo?.covers === "apc");
}

/** Toggle silent crystal battery mode on an entity carrying `CrystalBatteryComponent`. */
export function setCrystalBatteryMode(entity, enabled) {
    const battery = entity?.getComponent?.(CrystalBatteryComponent);
    if (!battery) return false;
    const fuel = entity.getComponent?.(FuelComponent);
    if (enabled) {
        if (!battery.canActivate()) return false;
        battery.active = true;
        if (fuel) {
            fuel.onCrystalBattery = true;
            fuel.stranded = false;
        }
        return true;
    }
    battery.active = false;
    if (fuel) fuel.onCrystalBattery = false;
    return true;
}

/** True iff `entity` is actively running on its silent crystal battery. */
export function isRunningSilentBattery(entity) {
    const battery = entity?.getComponent?.(CrystalBatteryComponent);
    return Boolean(battery?.active && battery.chargeMs > 0);
}

/** Relative engine noise level (`0` when silent/infantry/battery, `0.25` idling, `1` driving). */
export function engineNoiseLevelOf(entity) {
    if (!entity || !entity.active || isRunningSilentBattery(entity)) return 0;
    const unit = entity.getComponent?.(UnitComponent);
    if (unit?.abilities?.silentToWildlife === true || unit?.unitClass === "infantry") return 0;
    const movement = entity.getComponent?.(MovementComponent);
    return movement?.isMoving ? 1 : 0.25;
}

/**
 * Deterministic ECS system draining active crystal batteries and recharging
 * inactive ones whenever the vehicle's engine has diesel.
 */
export class CrystalBatterySystem extends System {
    constructor(world) {
        super(world);
        this.requiredComponents = [CrystalBatteryComponent];
        this.priority = 3.4;
    }

    update(deltaTime = 0) {
        const dtMs = Math.max(0, Math.round(deltaTime * 1000));
        if (dtMs <= 0) return;
        const inOrder = [...this.entities].filter((e) => e.active && !e.destroyed).sort((a, b) => a.id - b.id);
        for (const entity of inOrder) {
            const battery = entity.getComponent(CrystalBatteryComponent);
            const fuel = entity.getComponent(FuelComponent);
            if (battery.active) {
                battery.chargeMs = Math.max(0, battery.chargeMs - dtMs);
                if (battery.chargeMs <= 0) {
                    battery.active = false;
                    if (fuel) fuel.onCrystalBattery = false;
                } else if (fuel) {
                    fuel.onCrystalBattery = true;
                    fuel.stranded = false;
                }
            } else {
                if (fuel) fuel.onCrystalBattery = false;
                const engineRuns = !fuel || (fuel.amount > 0 && !fuel.stranded);
                if (engineRuns && battery.chargeMs < battery.capacityMs) {
                    const gainMs = Math.max(1, Math.round((dtMs * battery.capacityMs) / battery.rechargeMs));
                    battery.chargeMs = Math.min(battery.capacityMs, battery.chargeMs + gainMs);
                }
            }
        }
    }
}
