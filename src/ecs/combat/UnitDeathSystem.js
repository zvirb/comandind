/**
 * Deterministic unit death classification and timed non-blocking vehicle wrecks (C06, DS16 §4).
 *
 * Watches units whose `HealthComponent.isDead` becomes true:
 * - Infantry die without leaving a vehicle wreck (rendered by `InfantryLookSystem` + dust puff).
 * - Ground/naval vehicles and aircraft spawn a timed `WreckComponent` entity (`20s`, capped at `60`)
 *   with no collision, unit, building, or selectable components so it never blocks movement,
 *   never draws auto-targeting, and never counts toward match victory conditions.
 *
 * Pure deterministic simulation module: zero DOM, PIXI, wall-clock timers, or Math.random().
 */

import { Component, HealthComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { AIR_STATES, AircraftComponent } from "../air/AirUnits.js";
import { SinkingShipComponent } from "./navalCombat.js";
import { detonateVolatile } from "./volatility.js";
import { applyExplosionGroundMark, applyFireGroundMark } from "../../map/shelledAndBurntGround.js";

export const DEFAULT_WRECK_DURATION_MS = 20000;
export const DEFAULT_MAX_WRECKS = 60;

export const WRECK_CLASSES = Object.freeze({
    LIGHT: "light",
    MEDIUM: "medium",
    HEAVY: "heavy"
});

function lookupDef(defs, id) {
    if (!defs || !id) return null;
    if (defs instanceof Map) return defs.get(id) || null;
    return defs[id] || null;
}

/**
 * Timed battlefield wreck left by a destroyed vehicle or aircraft (C06, DS16 §4, EC10).
 * Plain JSON-serialisable fields only so `SaveLoad.js` preserves it verbatim.
 */
export class WreckComponent extends Component {
    constructor({
        unitType = "scout",
        faction = null,
        playerId = null,
        wreckClass = WRECK_CLASSES.LIGHT,
        variant = 0,
        rotation = 0,
        createdAtMs = 0,
        durationMs = DEFAULT_WRECK_DURATION_MS,
        salvageValue = 1,
        isAir = false,
        isNaval = false,
        isCold = false
    } = {}) {
        super();
        this.unitType = unitType;
        this.faction = faction;
        this.playerId = playerId ?? faction;
        this.wreckClass = wreckClass;
        this.variant = variant;
        this.rotation = rotation;
        this.createdAtMs = createdAtMs;
        this.durationMs = durationMs;
        this.salvageValue = salvageValue;
        this.isAir = Boolean(isAir);
        this.isNaval = Boolean(isNaval);
        this.isCold = Boolean(isCold); // nothing in it burns, as after a crash without fuel
    }
}

/** Put a wreck on the map that burns for a while and can be salvaged. Everything but the place is a field of WreckComponent. */
export function spawnWreck(world, { x, y, ...fields }) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(x, y, fields.rotation ?? 0));
    const wreck = new WreckComponent({ ...fields, createdAtMs: world.simTimeMs });
    if (!wreck.isCold) wreck.nextGroundBurnMs = world.simTimeMs + 1000;
    entity.addComponent(wreck);
    world.refreshEntity(entity);
    return entity;
}

/** Classify how a dying unit explodes and whether it leaves a light, medium, or heavy wreck. */
export function classifyUnitDeath(unitType = "", unitDef = null, health = null) {
    const id = String(unitType || "");
    const maxHp = Math.max(1, Number(health?.maxHealth ?? unitDef?.health) || 100);
    const isInfantry = unitDef?.class === "infantry"
        || (unitDef?.armour === "none" && unitDef?.class !== "vehicle" && unitDef?.class !== "air");
    if (isInfantry) {
        return {
            isInfantry: true,
            isAir: false,
            leavesWreck: false,
            wreckClass: null,
            explosionSize: "small"
        };
    }

    const isAir = unitDef?.class === "air"
        || unitDef?.armour === "aircraft"
        || unitDef?.movementClass === "air";
    if (isAir) {
        return {
            isInfantry: false,
            isAir: true,
            leavesWreck: true,
            wreckClass: maxHp >= 280 ? WRECK_CLASSES.MEDIUM : WRECK_CLASSES.LIGHT,
            explosionSize: maxHp >= 280 ? "large" : "medium"
        };
    }

    const isHeavy = maxHp >= 600
        || (Number(unitDef?.navWidth) || 1) >= 2
        || /heavy|builder|mcv|crawler|harvester|mobile-mine|train/.test(id);
    if (isHeavy) {
        return {
            isInfantry: false,
            isAir: false,
            leavesWreck: true,
            wreckClass: WRECK_CLASSES.HEAVY,
            explosionSize: "large"
        };
    }

    const isMedium = unitDef?.armour === "heavy"
        || maxHp >= 350
        || /main-tank|precision-tank|line-tank/.test(id);
    return {
        isInfantry: false,
        isAir: false,
        leavesWreck: true,
        wreckClass: isMedium ? WRECK_CLASSES.MEDIUM : WRECK_CLASSES.LIGHT,
        explosionSize: "medium"
    };
}

/**
 * Spawns timed `WreckComponent` entities for destroyed vehicles/aircraft, fires
 * `onUnitDeath` hooks for rendering effects, and expires old or surplus wrecks.
 */
export class UnitDeathSystem extends System {
    constructor(world, {
        unitDefs = null,
        wreckDurationMs = DEFAULT_WRECK_DURATION_MS,
        maxWrecks = DEFAULT_MAX_WRECKS,
        onUnitDeath = null
    } = {}) {
        super(world);
        this.requiredComponents = [UnitComponent, HealthComponent, TransformComponent];
        // Runs after CombatSystem (3) and ProjectileSystem (3.5), before BuildingDamageSystem (3.7).
        this.priority = 3.6;
        this.unitDefs = unitDefs;
        this.wreckDurationMs = Math.max(0, Number(wreckDurationMs) ?? DEFAULT_WRECK_DURATION_MS);
        this.maxWrecks = Math.max(0, Math.trunc(Number(maxWrecks) ?? DEFAULT_MAX_WRECKS));
        this.onUnitDeath = typeof onUnitDeath === "function" ? onUnitDeath : null;
    }

    update() {
        if (this.destroyed) return;
        const nowMs = this.world ? this.world.simTimeMs : 0;
        const sorted = [...this.entities].sort((a, b) => a.id - b.id);

        for (const entity of sorted) {
            if (!entity || entity.destroyed) continue;
            const unit = entity.getComponent(UnitComponent);
            const health = entity.getComponent(HealthComponent);
            const transform = entity.getComponent(TransformComponent);
            if (!unit || !health || !transform || !health.isDead || unit.deathHandled) continue;

            unit.deathHandled = true;
            const sinking = entity.getComponent(SinkingShipComponent);
            if (!sinking || sinking.complete) {
                entity.active = false;
            }

            const air = entity.getComponent(AircraftComponent);
            if (air && (air.state === AIR_STATES.OFF_MAP_PASS || air.state === AIR_STATES.COMPLETE)) {
                continue;
            }

            // Ensure volatile units (e.g. GEC Volatile Charge Sapper) burst even on non-projectile kills.
            detonateVolatile(this.world, entity, this.world?.tileMap?.tileSize ?? 48);

            const unitDef = lookupDef(this.unitDefs, unit.unitType);
            const info = classifyUnitDeath(unit.unitType, unitDef, health);
            if ((health.chemSprayCoatedUntilMs ?? 0) > nowMs && info.isInfantry) {
                this.world?.chemicalResidueSystem?.notifyCoatedOrganicDeath?.(entity, transform.x, transform.y);
            }
            if (!info.isInfantry && !info.isAir && unitDef?.movementClass !== "naval") {
                this.world?.haulageCrateSystem?.onVehicleDestroyed?.(entity, {
                    x: transform.x,
                    y: transform.y,
                    unit,
                    unitDef,
                    nowMs
                });
            }
            const metalCost = (Number(unitDef?.costs?.steel) || 0) + (Number(unitDef?.costs?.copper) || 0);
            const salvageValue = Math.max(1, Math.floor(metalCost * 0.25));
            let wreckEntity = null;
            // A ship with an active sinking sequence already has its own wreck lifecycle.
            // One that falls from the sky leaves it where it lands (C27).
            const isFalling = Boolean(this.world?.fallingAircraft?.hasFallen(entity));
            if (info.leavesWreck && this.world && !sinking && !isFalling) {
                if (this.world.tileMap?.ground) {
                    const ts = this.world.tileMap.tileSize || 48;
                    const shellRadius = info.wreckClass === WRECK_CLASSES.HEAVY ? 1.45 : (info.wreckClass === WRECK_CLASSES.MEDIUM ? 1.05 : 0.75);
                    const shellCenter = info.wreckClass === WRECK_CLASSES.HEAVY ? 78 : (info.wreckClass === WRECK_CLASSES.MEDIUM ? 46 : 24);
                    const fireRadius = info.wreckClass === WRECK_CLASSES.HEAVY ? 1.6 : (info.wreckClass === WRECK_CLASSES.MEDIUM ? 1.2 : 0.9);
                    const fireIntensity = info.wreckClass === WRECK_CLASSES.HEAVY ? 185 : (info.wreckClass === WRECK_CLASSES.MEDIUM ? 145 : 105);
                    applyExplosionGroundMark(this.world.tileMap, transform.x, transform.y, {
                        radiusTiles: shellRadius,
                        centerShelled: shellCenter,
                        edgeDamage: 0.25,
                        tileSize: ts,
                        world: this.world
                    });
                    applyFireGroundMark(this.world.tileMap, transform.x, transform.y, {
                        radiusTiles: fireRadius,
                        intensity: fireIntensity,
                        tileSize: ts,
                        world: this.world
                    });
                }
                wreckEntity = spawnWreck(this.world, {
                    x: transform.x,
                    y: transform.y,
                    unitType: unit.unitType,
                    faction: unit.faction,
                    playerId: unit.playerId ?? unit.faction,
                    wreckClass: info.wreckClass,
                    variant: Math.abs(entity.id) % 3,
                    rotation: transform.rotation,
                    durationMs: this.wreckDurationMs,
                    salvageValue,
                    isAir: info.isAir,
                    isNaval: unitDef?.movementClass === "naval"
                });
            }

            if (this.onUnitDeath) {
                this.onUnitDeath({
                    entity,
                    wreckEntity,
                    x: transform.x,
                    y: transform.y,
                    rotation: transform.rotation,
                    unitType: unit.unitType,
                    faction: unit.faction,
                    playerId: unit.playerId ?? unit.faction,
                    isFalling,
                    ...info
                });
            }
        }

        if (!this.world) return;
        const activeWrecks = [];
        for (const entity of this.world.entities) {
            if (!entity || !entity.active) continue;
            const wreck = entity.getComponent(WreckComponent);
            if (!wreck) continue;
            const ageMs = nowMs - wreck.createdAtMs;
            if (wreck.durationMs > 0 && ageMs >= wreck.durationMs) {
                entity.active = false;
                continue;
            }
            const burnEndMs = Math.min(10000, wreck.durationMs > 0 ? wreck.durationMs * 0.5 : 10000);
            if (this.world.tileMap?.ground && ageMs < burnEndMs && wreck.nextGroundBurnMs !== undefined && nowMs >= wreck.nextGroundBurnMs) {
                wreck.nextGroundBurnMs = nowMs + 1000;
                const wtr = entity.getComponent(TransformComponent);
                if (wtr) {
                    applyFireGroundMark(this.world.tileMap, wtr.x, wtr.y, {
                        radiusTiles: 0.85,
                        intensity: 24,
                        tileSize: this.world.tileMap.tileSize || 48,
                        world: this.world
                    });
                }
            }
            activeWrecks.push({ entity, wreck });
        }

        if (activeWrecks.length > this.maxWrecks) {
            activeWrecks.sort((a, b) => (a.wreck.createdAtMs - b.wreck.createdAtMs) || (a.entity.id - b.entity.id));
            const excess = activeWrecks.length - this.maxWrecks;
            for (let i = 0; i < excess; i++) {
                activeWrecks[i].entity.active = false;
            }
        }
    }
}
