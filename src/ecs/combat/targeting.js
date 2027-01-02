import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { NEUTRAL_FACTION } from "../../data/gameData.js";
import { getDiplomacyRelation, teamOfSide } from "../../game/players.js";
import { bulletShare, canCloseHatches, isInBlindSpot } from "./closedHatches.js";
import { damageAgainst } from "./damage.js";
import { TRAJECTORIES, weaponTrajectory } from "./weapons.js";
import { isAirEntity, tileElevationOf, traceDirectFireObstacle } from "./lineOfFire.js";
import { isLandedInField } from "../air/fieldLanding.js";
import { rangefinderRangeBonusPx } from "./rangefinderFireControl.js";
import { soldierRangeBonusPx, soldierTargetDamageMultiplier } from "./soldierTactics.js";
import { SMOKE_SIGHT_TILES, isInSmoke, isSmokeBetween, smokePatchesOf } from "./smoke.js";

/**
 * Who a unit or building may shoot, and who it shoots first.
 *
 * No PIXI or DOM access. Distances are in pixels.
 */

/** How urgent a target is. A higher one is always shot first. */
export const THREAT = Object.freeze({ BUILDING: 0, UNIT: 1, DANGER: 2 });

/** Closed vehicle, air, hover, drone and naval armour classes immune to chemical sprayers (AB33 / Q87). */
export const CLOSED_VEHICLE_ARMOURS = Object.freeze(new Set(["light", "heavy", "hover", "drone", "aircraft", "naval"]));

/** Sealed hazmat unit ids immune to chemical sprayers (AB33 / Q87). */
export const SEALED_HAZMAT_UNIT_IDS = Object.freeze(new Set(["hazmat-trooper", "bio-crystal-seeder"]));

/** Stream flame weapons that bypass C13 wall cover and C14 prone reduction (AB33 / Q87). */
export const FLAME_STREAM_WEAPON_IDS = Object.freeze(new Set(["flamethrower", "tank-flamethrower", "purge-flamethrower"]));

/** Cherenkovite chemical sprayer weapons (AB33 / Q87). */
export const CHEM_SPRAYER_WEAPON_IDS = Object.freeze(new Set([
    "chem-sprayer-lance",
    "chem-sprayer-jet",
    "bio-crystal-sprayer",
    "auto-chem-sprayer"
]));

/** True iff `weapon` is a UN stream flamethrower that burns crystal and bypasses cover. */
export function isFlameStreamWeapon(weapon) {
    if (!weapon) return false;
    return weapon.burnsCrystal === true || FLAME_STREAM_WEAPON_IDS.has(weapon.id);
}

/** True iff `weapon` is a Geneva Cherenkovite chemical sprayer (0 closed-vehicle damage). */
export function isChemicalSprayerWeapon(weapon) {
    if (!weapon) return false;
    return weapon.seedsCrystal === true
        || CHEM_SPRAYER_WEAPON_IDS.has(weapon.id)
        || weapon.warhead === "chem";
}

/** The player/side id something belongs to, or null for crystals, herds and neutral things. */
export function sideOf(entity) {
    if (!entity) return null;
    const owner = entity.getComponent(UnitComponent) ?? entity.getComponent(BuildingComponent);
    const side = owner?.playerId ?? owner?.faction ?? null;
    return side && side !== NEUTRAL_FACTION ? side : null;
}

/** The faction id (`factionA`..`factionC`) something belongs to, or null for neutral things. */
export function factionOf(entity) {
    if (!entity) return null;
    const owner = entity.getComponent(UnitComponent) ?? entity.getComponent(BuildingComponent);
    return owner?.faction && owner.faction !== NEUTRAL_FACTION ? owner.faction : null;
}

/** Normalized alliance key for a side id (`"team:<n>"` when teamed, else `"side:<id>"`). */
export function teamKeyForSide(side, worldOrMatch = null, teamOverride = null) {
    if (!side || side === NEUTRAL_FACTION) return null;
    const team = teamOverride !== undefined && teamOverride !== null && teamOverride !== ""
        ? String(teamOverride)
        : teamOfSide(worldOrMatch, side);
    if (team && team !== "none") return `team:${team}`;
    return `side:${side}`;
}

/** Normalized alliance key for an entity (`"team:<n>"` when teamed, else `"side:<id>"`). */
export function teamKeyOf(entity) {
    const side = sideOf(entity);
    if (!side) return null;
    const owner = entity.getComponent(UnitComponent) ?? entity.getComponent(BuildingComponent);
    return teamKeyForSide(side, entity?.world, owner?.team);
}

/** True iff two sides are hostile under pair-wise diplomacy overrides or opposing teams. */
export function areSidesEnemies(sideA, sideB, worldOrMatch = null, teamA = null, teamB = null) {
    if (!sideA || !sideB || sideA === sideB || sideA === NEUTRAL_FACTION || sideB === NEUTRAL_FACTION) {
        return false;
    }
    const rel = getDiplomacyRelation(worldOrMatch, sideA, sideB);
    if (rel === "hostile") return true;
    if (rel === "allied" || rel === "neutral") return false;
    const keyA = teamKeyForSide(sideA, worldOrMatch, teamA);
    const keyB = teamKeyForSide(sideB, worldOrMatch, teamB);
    return keyA !== null && keyB !== null && keyA !== keyB;
}

/** True iff two sides are allied under pair-wise diplomacy overrides or shared team membership. */
export function areSidesAllied(sideA, sideB, worldOrMatch = null, teamA = null, teamB = null) {
    if (!sideA || !sideB || sideA === NEUTRAL_FACTION || sideB === NEUTRAL_FACTION) {
        return false;
    }
    if (sideA === sideB) return true;
    const rel = getDiplomacyRelation(worldOrMatch, sideA, sideB);
    if (rel === "allied") return true;
    if (rel === "neutral" || rel === "hostile") return false;
    const keyA = teamKeyForSide(sideA, worldOrMatch, teamA);
    const keyB = teamKeyForSide(sideB, worldOrMatch, teamB);
    return keyA !== null && keyA === keyB;
}

export function areEnemies(a, b) {
    const ownerA = a?.getComponent?.(UnitComponent) ?? a?.getComponent?.(BuildingComponent);
    const ownerB = b?.getComponent?.(UnitComponent) ?? b?.getComponent?.(BuildingComponent);
    return areSidesEnemies(sideOf(a), sideOf(b), a?.world ?? b?.world ?? null, ownerA?.team, ownerB?.team);
}

/** Whether an aircraft stands on the ground of an airfield (B21). */
const isParked = (entity) => entity?.components?.get?.("FuelComponent")?.flight?.isDown === true;

/** Whether an aircraft stands in a hangar: nobody sees it and no shot gets there (B21). */
export const isInHangar = (entity) => (entity?.getComponent?.(UnitComponent)?.shelteredInId ?? null) !== null;

/**
 * True iff `entity` is currently airborne (air-layer target).
 * Parked aircraft sitting on a helipad count as ground targets (C09).
 */
export function isAirTarget(entity) {
    // Avoid importing AirUnits.js here (Component -> weapons -> accuracy -> targeting cycle).
    const ac = entity?.components?.get?.("AircraftComponent");
    if (ac) return ac.state !== "parked";
    return isAirEntity(entity) && !isLandedInField(entity) && !isParked(entity);
}

/** True iff `combat` can damage airborne aircraft (C09 / Q12). */
export function canWeaponHitAir(combat) {
    if (!combat) return false;
    if (combat.weapon?.wireGuided === true || combat.weapon?.id === "wire-atgm") return false;
    if (combat.weapon && Array.isArray(combat.weapon.targets)) {
        return combat.weapon.targets.includes("air") && combat.canAttackAir !== false;
    }
    return Boolean(combat.canAttackAir);
}

/** True iff `combat` can damage ground/naval targets (C09 / Q12). */
export function canWeaponHitGround(combat) {
    if (!combat) return false;
    if (combat.weapon && Array.isArray(combat.weapon.targets)) {
        return combat.weapon.targets.includes("ground") && combat.canAttackGround !== false;
    }
    return Boolean(combat.canAttackGround);
}

/** True iff `combat` is allowed to engage `entity`'s current layer (air vs ground). */
export function canReach(combat, entity) {
    return isAirTarget(entity) ? canWeaponHitAir(combat) : canWeaponHitGround(combat);
}

/**
 * Health one shot takes off a target; 0 when the weapon cannot hurt it.
 * `share` is the part of the weapon's damage that arrives (area damage).
 */
export function hitOn(combat, target, share = 1, attacker = null) {
    const health = target.getComponent(HealthComponent);
    if (!health || health.isDead || !canReach(combat, target)) return 0;
    if (target.getComponent(BuildingComponent)?.buried || isInHangar(target)) return 0;
    const unit = target.getComponent?.(UnitComponent) ?? null;
    const isChem = isChemicalSprayerWeapon(combat.weapon);
    let damage;
    if (isChem) {
        if (unit && (unit.crystalImmune === true || SEALED_HAZMAT_UNIT_IDS.has(unit.unitType))) {
            return 0;
        }
        if (CLOSED_VEHICLE_ARMOURS.has(health.armorType) && unit?.openTop !== true) {
            return 0;
        }
        const effectiveArmour = unit?.openTop === true ? "none" : health.armorType;
        damage = combat.weapon
            ? damageAgainst(combat.weapon, effectiveArmour, share)
            : (share === 1 ? combat.damage : (combat.damage * share > 0 ? Math.max(1, Math.round(combat.damage * share)) : 0));
    } else if (combat.weapon) {
        damage = damageAgainst(combat.weapon, health.armorType, share * bulletShare(combat, target, attacker ?? combat.attacker ?? null));
    } else if (share === 1) {
        damage = combat.damage;
    } else {
        const raw = combat.damage * share;
        damage = raw > 0 ? Math.max(1, Math.round(raw)) : 0;
    }
    if (damage > 0 && unit?.isProne === true && !isFlameStreamWeapon(combat.weapon) && !isChemicalSprayerWeapon(combat.weapon)) {
        const proneMult = Number.isFinite(unit.proneDamageMultiplier) ? unit.proneDamageMultiplier : 0.6;
        damage = Math.max(1, Math.round(damage * proneMult));
    }
    const resolvedAttacker = attacker ?? combat.attacker ?? null;
    if (damage > 0 && resolvedAttacker) {
        const mult = soldierTargetDamageMultiplier(resolvedAttacker, target);
        if (mult !== 1) damage = Math.max(1, Math.round(damage * mult));
    }
    return damage;
}

/** True if shooting at `target` is of any use: it does harm, or makes the crew of a tank close the hatches (C26). */
export function canAffect(combat, target, attacker = null) {
    return hitOn(combat, target, 1, attacker) > 0
        || (canCloseHatches(combat?.weapon, target) && canReach(combat, target) && !target.getComponent(HealthComponent)?.isDead);
}

/** Half the width and height of the ground something covers; units count as a point. */
export function halfSize(entity) {
    const building = entity.getComponent(BuildingComponent);
    return { halfW: (building?.footprintWidth ?? 0) / 2, halfH: (building?.footprintHeight ?? 0) / 2 };
}

/** Distance from a point to the nearest edge of a target centred on (x, y). */
export function distanceToEdge(fromX, fromY, { x, y, halfW, halfH }) {
    const dx = Math.max(0, Math.abs(x - fromX) - halfW);
    const dy = Math.max(0, Math.abs(y - fromY) - halfH);
    return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Extra weapon range (in pixels) granted when a non-air attacker shoots down
 * from elevated terrain such as a bolide crater rim (M17).
 */
export function elevationRangeBonus(attacker, target, tileMap = null, rimRangeBonusTiles = 1) {
    if (!tileMap || (typeof tileMap.getHeight !== "function" && typeof tileMap.getElevation !== "function" && !tileMap.terrainHeight && !tileMap.elevation) || !rimRangeBonusTiles) return 0;
    if (isAirEntity(attacker)) return 0;
    const tileSize = tileMap.tileSize || 48;
    const aPos = attacker.getComponent(TransformComponent);
    const tPos = target.getComponent(TransformComponent);
    if (!aPos || !tPos) return 0;
    const aElev = tileElevationOf(tileMap, Math.floor(aPos.x / tileSize), Math.floor(aPos.y / tileSize));
    const tElev = tileElevationOf(tileMap, Math.floor(tPos.x / tileSize), Math.floor(tPos.y / tileSize));
    return aElev > tElev ? rimRangeBonusTiles * tileSize : 0;
}

/**
 * Whether smoke keeps an attacker from aiming at a target (AB04). Shells that arc over it, and aircraft, can aim past
 * it, but nobody can aim at what stands in it unless it is right beside them.
 */
export function isAimLostInSmoke(attacker, target, world, tileSize = 48) {
    if (smokePatchesOf(world).length === 0) return false;
    const from = attacker?.getComponent?.(TransformComponent);
    const to = target?.getComponent?.(TransformComponent);
    if (!from || !to || distanceToEdge(from.x, from.y, { x: to.x, y: to.y, ...halfSize(target) }) <= SMOKE_SIGHT_TILES * tileSize) return false;
    if (isAirEntity(target)) return false;
    if (isInSmoke(world, to)) return true;
    const isOver = isAirEntity(attacker)
        || weaponTrajectory(attacker.getComponent(CombatComponent)?.weapon, attacker.getComponent(UnitComponent)?.unitType ?? null) === TRAJECTORIES.BALLISTIC;
    return !isOver && isSmokeBetween(world, from, to);
}

/**
 * True iff `attacker` has a clear line of fire to `target`.
 * Indirect arcing weapons (`trajectory: 'ballistic'`) and air-layer engagements
 * always bypass terrain cliffs and concrete blast walls.
 */
export function hasDirectLineOfFire(attacker, target, {
    tileMap = null,
    world = null,
    wallLookup = undefined,
    obstacleLookup = undefined,
    tileSize = 48
} = {}) {
    if (isAimLostInSmoke(attacker, target, world, tileMap?.tileSize || tileSize)) return false;
    const combat = attacker?.getComponent?.(CombatComponent);
    const unitType = attacker?.getComponent?.(UnitComponent)?.unitType ?? null;
    if (weaponTrajectory(combat?.weapon, unitType) === TRAJECTORIES.BALLISTIC) return true;
    if (isAirEntity(attacker) || isAirEntity(target)) return true;
    const aPos = attacker?.getComponent?.(TransformComponent);
    const tPos = target?.getComponent?.(TransformComponent);
    if (!aPos || !tPos) return true;
    return traceDirectFireObstacle({
        startX: aPos.x,
        startY: aPos.y,
        endX: tPos.x,
        endY: tPos.y,
        attacker,
        target,
        tileMap,
        world,
        wallLookup,
        obstacleLookup,
        checkWoods: false,
        tileSize: tileMap?.tileSize || tileSize
    }) === null;
}

/** Whether a target is neither too far for the attacker's weapon nor too close. */
export function isInRange(attacker, target, tileMap = null, rimRangeBonusTiles = 1, speedThresholdPx = 2) {
    const { x, y } = attacker.getComponent(TransformComponent);
    const at = target.getComponent(TransformComponent);
    const { range, minRange } = attacker.getComponent(CombatComponent);
    const building = target.getComponent(BuildingComponent);
    const dx = Math.max(0, Math.abs(at.x - x) - (building?.footprintWidth ?? 0) / 2);
    const dy = Math.max(0, Math.abs(at.y - y) - (building?.footprintHeight ?? 0) / 2);
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance < minRange) return false;
    if (distance <= range) return true; // the bonuses only ever add to it
    const tileSize = tileMap?.tileSize || 48;
    const bonus = elevationRangeBonus(attacker, target, tileMap, rimRangeBonusTiles)
        + rangefinderRangeBonusPx(attacker, target, {
            world: attacker?.world,
            tileMap,
            tileSize,
            speedThresholdPx
        })
        + soldierRangeBonusPx(attacker, target, {
            world: attacker?.world,
            tileMap,
            tileSize
        });
    return distance <= range + bonus;
}

/** `THREAT` level of a target: things that can shoot back at the attacker come first. */
export function threatOf(attacker, target) {
    const weapon = target.getComponent(CombatComponent);
    if (weapon && canReach(weapon, attacker)) return THREAT.DANGER;
    return target.hasComponent(BuildingComponent) ? THREAT.BUILDING : THREAT.UNIT;
}

/**
 * How little an attacker wants to pick an enemy by itself: the lowest goes
 * first, Infinity is never picked. Threat decides; between equal threats it
 * is the damage of a shot against the distance, which can count for up to half.
 */
export function targetCost(attacker, target, distance) {
    const combat = attacker.getComponent(CombatComponent);
    if (distance < combat.minRange) return Infinity;
    // Walls are only shot on orders
    const targetBuilding = target.getComponent(BuildingComponent);
    if (targetBuilding && (targetBuilding.isWall ?? (targetBuilding.buildingType === "wall"))) return Infinity;
    if (attacker?.world?.stealthSystem?.shouldSkipAutoTarget?.(attacker, target)) return Infinity;
    if (isInBlindSpot(attacker, target, distance)) return Infinity;
    const hit = hitOn(combat, target, 1, attacker);
    // Blinding a tank is better than doing nothing, and worse than any target that can be hurt
    if (hit <= 0) return canAffect(combat, target, attacker) ? 3 + distance / combat.range : Infinity;
    // The second part is at most 2, as a hit takes at least 1 health
    return (1 + distance / combat.range) / hit - 10 * threatOf(attacker, target);
}
