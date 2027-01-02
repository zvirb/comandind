/**
 * Crystal sickness, UN Doctors and the Field Hospital (AB20).
 *
 * Pure deterministic ECS logic: no PIXI, DOM, wall-clock timers, or Math.random.
 * - Soldiers hurt by live Cherenkovite (`EC09`) keep part of their max health
 *   locked in `HealthComponent.crystalSickHp` until cured.
 * - UNCC UN Doctors are unarmed and treat nearby friendly, allied or neutral
 *   soldiers one at a time, curing sickness and healing wounds. Standing in a
 *   neutral town (`GM05`) also raises the town's trust in the doctor's side.
 * - The UNCC Field Hospital simultaneously cures and heals every non-attacking
 *   soldier beside it (takes in anyone).
 * - On the other two sides (`factionB` / NALF and `factionC` / GEC), crystal
 *   sickness wears off slowly near their own completed Headquarters.
 */

import { hasBuildingCapability } from "../../data/capabilities.js";
import { cureHealTimes } from "../../game/winByTheCure.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { System } from "../System.js";
import { isInfantryUnit } from "./CrystalHazardSystem.js";

export const DEFAULT_CRYSTAL_SICKNESS_RULES = Object.freeze({
    sicknessPerToxinDamage: 1,
    maxSicknessFraction: 0.6,
    doctorRangeTiles: 2.0,
    doctorHealPerSec: 14,
    doctorCurePerSec: 12,
    doctorTownTrustPerSec: 0.25,
    hospitalRadiusTiles: 4.0,
    hospitalHealPerSec: 16,
    hospitalCurePerSec: 16,
    hqWearOffRadiusTiles: 6.0,
    hqWearOffPerSec: 2
});

const TOWN_DEFAULT_RADIUS_TILES = 6;
const TOWN_MIN_TRUST = -100;
const TOWN_MAX_TRUST = 100;

function lookupDef(defs, id) {
    if (!defs || !id) return null;
    if (defs instanceof Map) return defs.get(id) ?? null;
    return defs[id] ?? null;
}

function ownerSideOf(comp) {
    if (!comp) return null;
    return comp.playerId ?? comp.faction ?? null;
}

function isEntityAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent?.(HealthComponent);
    return Boolean(hp && !hp.isDead);
}

function distanceToFootprintEdge(px, py, buildingEntity, tileSize) {
    const pos = buildingEntity.getComponent(TransformComponent);
    const b = buildingEntity.getComponent(BuildingComponent);
    const halfW = (Number(b?.footprintWidth) || 3 * tileSize) * 0.5;
    const halfH = (Number(b?.footprintHeight) || 2 * tileSize) * 0.5;
    const dx = Math.max(0, Math.abs(px - pos.x) - halfW);
    const dy = Math.max(0, Math.abs(py - pos.y) - halfH);
    return Math.hypot(dx, dy);
}

function isSameSideOrAlliedOrNeutral(healerUnit, patientUnit) {
    const hSide = ownerSideOf(healerUnit);
    const pSide = ownerSideOf(patientUnit);
    if (!pSide || pSide === "neutral" || patientUnit?.faction === "neutral") return true;
    if (hSide && hSide === pSide) return true;
    if (healerUnit?.team && patientUnit?.team && healerUnit.team === patientUnit.team) return true;
    return false;
}

function applyCureStep(health, ratePerSec, dtMs) {
    if (!health || health.isDead || (Number(health.crystalSickHp) || 0) <= 0) return 0;
    const rate = Math.max(0, Number(ratePerSec) || 0);
    if (rate <= 0 || dtMs <= 0) return 0;
    const prevCarry = Math.max(0, Math.trunc(Number(health.crystalSickCarryMilli) || 0));
    const total = prevCarry + Math.round(rate * dtMs);
    const whole = Math.trunc(total / 1000);
    health.crystalSickCarryMilli = total - whole * 1000;
    if (whole <= 0) return 0;
    return health.cureCrystalSickness(whole);
}

function applyHealStep(unit, health, ratePerSec, dtMs) {
    if (!unit || !health || health.isDead) return 0;
    const cap = health.getEffectiveMaxHealth();
    if (health.currentHealth >= cap) {
        if (unit.medicalHealCarryMilli) unit.medicalHealCarryMilli = 0;
        return 0;
    }
    const rate = Math.max(0, Number(ratePerSec) || 0);
    if (rate <= 0 || dtMs <= 0) return 0;
    const prevCarry = Math.max(0, Math.trunc(Number(unit.medicalHealCarryMilli) || 0));
    const total = prevCarry + Math.round(rate * dtMs);
    const whole = Math.trunc(total / 1000);
    unit.medicalHealCarryMilli = total - whole * 1000;
    if (whole <= 0) return 0;
    const healed = health.heal(whole);
    if (health.currentHealth >= cap) unit.medicalHealCarryMilli = 0;
    return healed;
}

/** True if `entity` is a living, unarmed, unembarked UN Doctor (or medical unit that treats crystal sickness). */
export function isUnDoctorEntity(entity, unitDefs = null) {
    if (!isEntityAlive(entity)) return false;
    const unit = entity.getComponent?.(UnitComponent);
    const pos = entity.getComponent?.(TransformComponent);
    if (!unit || !pos) return false;
    if (unit.embarkedInId !== null && unit.embarkedInId !== undefined) return false;
    const combat = entity.getComponent?.(CombatComponent);
    if (combat && Number(combat.damage) > 0) return false;
    if (unit.unitType === "un-doctor") return true;
    if (unit.abilities?.treatsCrystalSickness === true) return true;
    const def = lookupDef(unitDefs, unit.unitType);
    return def?.abilities?.treatsCrystalSickness === true;
}

/** True if `entity` is an active, completed Field Hospital building. */
export function isFieldHospitalEntity(entity, buildingDefs = null) {
    if (!isEntityAlive(entity)) return false;
    const b = entity.getComponent?.(BuildingComponent);
    const pos = entity.getComponent?.(TransformComponent);
    if (!b || !pos || b.constructing || b.selling) return false;
    if (b.buildingType === "field-hospital") return true;
    const def = lookupDef(buildingDefs, b.buildingType);
    return Boolean(def?.effects?.infantryHospital?.treatsCrystalSickness);
}

/** True if `entity` is an active, completed Headquarters building. */
export function isHeadquartersEntity(entity, buildingDefs = null) {
    if (!isEntityAlive(entity)) return false;
    const b = entity.getComponent?.(BuildingComponent);
    const pos = entity.getComponent?.(TransformComponent);
    if (!b || !pos || b.constructing || b.selling) return false;
    if (b.isHeadquarters === true) return true;
    const def = lookupDef(buildingDefs, b.buildingType) ?? { id: b.buildingType, factions: [b.faction] };
    return hasBuildingCapability(def, "headquarters", buildingDefs);
}

/** True if `entity` is a living, unembarked infantry soldier outside live Cherenkovite. */
export function isTreatableSoldier(entity, unitDefs = null) {
    if (!isEntityAlive(entity)) return false;
    const unit = entity.getComponent?.(UnitComponent);
    const pos = entity.getComponent?.(TransformComponent);
    if (!unit || !pos) return false;
    if (unit.embarkedInId !== null && unit.embarkedInId !== undefined) return false;
    if (!isInfantryUnit(entity, unitDefs)) return false;
    return !unit.inCrystalHazard;
}

function clampTrust(value) {
    return Math.min(TOWN_MAX_TRUST, Math.max(TOWN_MIN_TRUST, Math.round(value * 100) / 100));
}

/**
 * Raise neutral town trust slowly when a living UN Doctor visits the town (GM05 / AB20).
 * Non-stacking per side per town and deduplicated within the same positive `simTimeMs`.
 */
export function stepDoctorTownTrust(match, world, dtSec, {
    tileSize = DEFAULT_TILE_SIZE,
    unitDefs = null,
    trustPerSec = DEFAULT_CRYSTAL_SICKNESS_RULES.doctorTownTrustPerSec
} = {}) {
    if (!match || !Array.isArray(match.neutralTowns) || match.neutralTowns.length === 0) return 0;
    if (!world?.entities) return 0;
    const dt = Math.max(0, Number(dtSec) || 0);
    const rate = Math.max(0, Number(trustPerSec) || 0);
    if (dt <= 0 || rate <= 0) return 0;

    const simMs = world.simTimeMs;
    const useDedup = Number.isFinite(simMs) && simMs > 0;
    const doctors = [];
    for (const entity of world.entities) {
        if (!isUnDoctorEntity(entity, unitDefs)) continue;
        const unit = entity.getComponent(UnitComponent);
        const side = ownerSideOf(unit);
        if (!side || side === "neutral") continue;
        const pos = entity.getComponent(TransformComponent);
        doctors.push({ side, x: pos.x, y: pos.y });
    }
    if (doctors.length === 0) return 0;

    let updates = 0;
    for (const town of match.neutralTowns) {
        if (!town) continue;
        if (useDedup && town._lastDoctorTrustSimMs === simMs) continue;
        const radiusPx = (Number(town.radius) || TOWN_DEFAULT_RADIUS_TILES) * tileSize;
        const tx = (town.x + 0.5) * tileSize;
        const ty = (town.y + 0.5) * tileSize;
        const presentSides = new Set();
        for (const doc of doctors) {
            if (Math.hypot(doc.x - tx, doc.y - ty) <= radiusPx) {
                presentSides.add(doc.side);
            }
        }
        if (presentSides.size === 0) continue;
        if (!town.trust || typeof town.trust !== "object") town.trust = {};
        for (const side of presentSides) {
            const prev = Number(town.trust[side] || 0);
            town.trust[side] = clampTrust(prev + rate * dt);
            updates++;
        }
        if (useDedup) {
            Object.defineProperty(town, "_lastDoctorTrustSimMs", {
                value: simMs,
                writable: true,
                configurable: true
            });
        }
    }
    return updates;
}

/**
 * Deterministic ECS system for crystal sickness care (AB20).
 */
export class CrystalSicknessSystem extends System {
    constructor(world, {
        match = null,
        tileSize = DEFAULT_TILE_SIZE,
        unitDefs = null,
        buildingDefs = null,
        rules = null
    } = {}) {
        super(world);
        this.requiredComponents = [TransformComponent, HealthComponent];
        this.priority = 3.58; // right after CrystalHazardSystem (3.55), before RepairSystem (3.6)
        this.match = match;
        this.tileSize = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
        this.unitDefs = unitDefs;
        this.buildingDefs = buildingDefs;
        this.rules = {
            ...DEFAULT_CRYSTAL_SICKNESS_RULES,
            ...(rules && typeof rules === "object" ? rules : {})
        };
    }

    update(deltaTime) {
        if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
        const dtMs = Math.max(0, Math.round(deltaTime * 1000));
        if (dtMs <= 0) return;

        const ordered = [...this.entities]
            .filter((entity) => isEntityAlive(entity))
            .sort((a, b) => a.id - b.id);

        const doctors = [];
        const hospitals = [];
        const hqs = [];
        const soldiers = [];

        for (const entity of ordered) {
            if (entity.hasComponent?.(UnitComponent)) {
                const unit = entity.getComponent(UnitComponent);
                unit.treatingTargetId = null;
                if (isUnDoctorEntity(entity, this.unitDefs)) {
                    doctors.push(entity);
                }
                if (isTreatableSoldier(entity, this.unitDefs)) {
                    soldiers.push(entity);
                }
            } else if (entity.hasComponent?.(BuildingComponent)) {
                if (isFieldHospitalEntity(entity, this.buildingDefs)) {
                    hospitals.push(entity);
                }
                if (isHeadquartersEntity(entity, this.buildingDefs)) {
                    hqs.push(entity);
                }
            }
        }

        // A. UN Doctors treat nearby friendly, allied or neutral soldiers one at a time.
        for (const doctor of doctors) {
            const docUnit = doctor.getComponent(UnitComponent);
            const docPos = doctor.getComponent(TransformComponent);
            const docDef = lookupDef(this.unitDefs, docUnit.unitType);
            const rangeTiles = Number(docUnit.abilities?.healsInfantry?.rangeTiles)
                || Number(docDef?.abilities?.healsInfantry?.rangeTiles)
                || this.rules.doctorRangeTiles;
            const healRate = Number(docUnit.abilities?.healsInfantry?.healPerSec)
                || Number(docDef?.abilities?.healsInfantry?.healPerSec)
                || this.rules.doctorHealPerSec;
            const cureRate = Number(docUnit.abilities?.curePerSec)
                || Number(docDef?.abilities?.curePerSec)
                || this.rules.doctorCurePerSec;
            const rangePx = rangeTiles * this.tileSize;

            const candidates = [];
            for (const patient of soldiers) {
                if (patient.id === doctor.id) continue;
                const pUnit = patient.getComponent(UnitComponent);
                const pHp = patient.getComponent(HealthComponent);
                const pPos = patient.getComponent(TransformComponent);
                if (!isSameSideOrAlliedOrNeutral(docUnit, pUnit)) continue;
                const needsCare = (Number(pHp.crystalSickHp) || 0) > 0 || pHp.currentHealth < pHp.maxHealth;
                if (!needsCare) continue;
                if (Math.hypot(pPos.x - docPos.x, pPos.y - docPos.y) > rangePx) continue;
                candidates.push(patient);
            }
            if (candidates.length === 0) continue;

            candidates.sort((a, b) => {
                const ah = a.getComponent(HealthComponent);
                const bh = b.getComponent(HealthComponent);
                const ratioA = Math.trunc((ah.currentHealth * 1000) / Math.max(1, ah.maxHealth));
                const ratioB = Math.trunc((bh.currentHealth * 1000) / Math.max(1, bh.maxHealth));
                if (ratioA !== ratioB) return ratioA - ratioB;
                const sickA = (Number(ah.crystalSickHp) || 0) > 0 ? 1 : 0;
                const sickB = (Number(bh.crystalSickHp) || 0) > 0 ? 1 : 0;
                if (sickA !== sickB) return sickB - sickA;
                return a.id - b.id;
            });

            const target = candidates[0];
            docUnit.treatingTargetId = target.id;
            const tUnit = target.getComponent(UnitComponent);
            const tHp = target.getComponent(HealthComponent);
            const times = cureHealTimes(this.match, ownerSideOf(tUnit));
            applyCureStep(tHp, cureRate * times, dtMs);
            applyHealStep(tUnit, tHp, healRate, dtMs);
        }

        // B. Field Hospital cures and heals every non-attacking soldier beside it.
        for (const hospital of hospitals) {
            const hBuild = hospital.getComponent(BuildingComponent);
            const hDef = lookupDef(this.buildingDefs, hBuild.buildingType);
            const radiusTiles = Number(hDef?.effects?.infantryHospital?.healRadiusTiles) || this.rules.hospitalRadiusTiles;
            const radiusPx = radiusTiles * this.tileSize;
            for (const patient of soldiers) {
                const pHp = patient.getComponent(HealthComponent);
                if ((Number(pHp.crystalSickHp) || 0) <= 0 && pHp.currentHealth >= pHp.maxHealth) continue;
                const pCombat = patient.getComponent?.(CombatComponent);
                if (pCombat?.target?.id === hospital.id) continue;
                const pPos = patient.getComponent(TransformComponent);
                if (distanceToFootprintEdge(pPos.x, pPos.y, hospital, this.tileSize) > radiusPx) continue;
                const pUnit = patient.getComponent(UnitComponent);
                applyCureStep(pHp, this.rules.hospitalCurePerSec * cureHealTimes(this.match, ownerSideOf(pUnit)), dtMs);
                applyHealStep(pUnit, pHp, this.rules.hospitalHealPerSec, dtMs);
            }
        }

        // C. On NALF (factionB) and GEC (factionC), sickness wears off slowly near own HQ.
        const hqRadiusPx = this.rules.hqWearOffRadiusTiles * this.tileSize;
        for (const soldier of soldiers) {
            const sUnit = soldier.getComponent(UnitComponent);
            const sHp = soldier.getComponent(HealthComponent);
            if (sUnit.faction === "factionA" || (Number(sHp.crystalSickHp) || 0) <= 0) continue;
            const sSide = ownerSideOf(sUnit);
            const sPos = soldier.getComponent(TransformComponent);
            const nearOwnHq = hqs.some((hq) => (
                ownerSideOf(hq.getComponent(BuildingComponent)) === sSide
                && distanceToFootprintEdge(sPos.x, sPos.y, hq, this.tileSize) <= hqRadiusPx
            ));
            if (nearOwnHq) {
                applyCureStep(sHp, this.rules.hqWearOffPerSec * cureHealTimes(this.match, sSide), dtMs);
            }
        }

        // D. UN Doctor standing inside a neutral town slowly raises trust.
        if (this.match) {
            stepDoctorTownTrust(this.match, this.world, dtMs / 1000, {
                tileSize: this.tileSize,
                unitDefs: this.unitDefs,
                trustPerSec: this.rules.doctorTownTrustPerSec
            });
        }
    }
}
