/**
 * Friendly towns: beds and a doctor (GM13).
 *
 * Pure deterministic module (zero DOM, PIXI, Math.random, or bare JSON imports).
 * Reuses U20 (`src/ecs/guardFatigue.js`) so tired troops resting in a friendly
 * town recover twice as fast as at a base, wounded idle soldiers heal slowly
 * (up to six at a time, never vehicles), hungry/dark towns keep beds but have
 * no doctor, and resting troops count as town guards (`GM11`) with their U20
 * fatigue sight range.
 */

import {
    GUARD_FATIGUE_RULES,
    getGuardSightPermille,
    stepGuardFatigue
} from "../ecs/guardFatigue.js";

export const TOWN_MEDICAL_REST_RULES = Object.freeze({
    maxHealingSoldiers: 6,
    healHpPerSec: 3,
    restMultiplier: GUARD_FATIGUE_RULES.townRestMultiplier, // 2x faster than base
    friendlyTrustMin: 50,
    townRadiusTiles: 8
});

function clampInt(value, min, max) {
    const n = Math.trunc(Number(value) || 0);
    if (n < min) return min;
    if (n > max) return max;
    return n === 0 ? 0 : n;
}

/** True if `side` is considered friendly by `town` (and not hostile). */
export function isTownFriendly(town, side, rules = TOWN_MEDICAL_REST_RULES) {
    if (!town || !side || side === "neutral") return false;
    if (Array.isArray(town.hostileSides) && town.hostileSides.includes(side)) return false;
    if (town.friendlySide && town.friendlySide === side) return true;
    const trust = Number(town.trust?.[side]);
    const min = rules?.friendlyTrustMin ?? TOWN_MEDICAL_REST_RULES.friendlyTrustMin;
    return Number.isFinite(trust) && trust >= min;
}

/**
 * True if the town's doctor can currently treat wounded soldiers.
 * A town that is hungry or dark still gives beds, but no doctor.
 */
export function hasTownDoctorAvailable(town) {
    if (!town) return false;
    if (town.hungry || town.noFood || town.dark || town.powerOff) return false;
    if (town.hasDoctor === false) return false;
    return true;
}

function isInsideTown(town, unit, radiusTiles) {
    const tx = Number(town?.x) || 0;
    const ty = Number(town?.y) || 0;
    const ux = Number(unit?.x) || 0;
    const uy = Number(unit?.y) || 0;
    const dx = ux - tx;
    const dy = uy - ty;
    const r = Number.isFinite(Number(town?.radiusTiles)) ? Number(town.radiusTiles) : radiusTiles;
    return dx * dx + dy * dy <= r * r;
}

function isSoldierUnit(unit) {
    const cls = String(unit?.unitClass || unit?.class || "infantry").toLowerCase();
    return cls === "infantry" || cls === "soldier";
}

function hasActiveOrder(unit) {
    if (!unit) return false;
    if (unit.hasOrder) return true;
    if (unit.order && unit.order !== "idle" && unit.order !== "none") return true;
    return false;
}

/**
 * Advance one deterministic tick of town beds, doctor healing, and GM11 guard
 * presence for all units inside a friendly town.
 */
export function stepTownMedicalRest(town, units = [], dtMs = 0, {
    simTimeMs = 0,
    rules = TOWN_MEDICAL_REST_RULES
} = {}) {
    const r = rules || TOWN_MEDICAL_REST_RULES;
    const dt = Math.max(0, Math.trunc(Number(dtMs) || 0));
    const doctorAvailable = hasTownDoctorAvailable(town);

    const restingIds = [];
    const healingIds = [];
    const guards = [];
    const healingCandidates = [];

    const ordered = [...units].sort((a, b) => (a.id || 0) - (b.id || 0));

    for (let i = 0; i < ordered.length; i++) {
        const unit = ordered[i];
        if (!unit || !isTownFriendly(town, unit.side, r)) continue;
        if (!isInsideTown(town, unit, r.townRadiusTiles)) continue;

        // Resting beds work for all tired friendly troops (soldiers and vehicle crews),
        // even if the town is hungry or dark.
        if (dt > 0 && unit.fatigue) {
            stepGuardFatigue(unit.fatigue, dt, {
                simTimeMs,
                restingInTown: true,
                restingAtBase: false,
                onGuard: false,
                inCombat: false
            });
        }
        restingIds.push(unit.id);

        // Resting troops count as town guards (GM11), with U20 fatigue sight penalty.
        const sightPermille = unit.fatigue ? getGuardSightPermille(unit.fatigue) : 1000;
        guards.push({
            id: unit.id,
            side: unit.side,
            sightPermille,
            tiredness: unit.fatigue ? clampInt(unit.fatigue.tiredness, 0, GUARD_FATIGUE_RULES.maxTiredness) : 0
        });

        // Doctor healing: idle wounded soldiers only (vehicles are never repaired),
        // capped below crystal-sick ceiling until cured by UN Doctor or Field Hospital (AB20).
        const hp = Number(unit.hp) || 0;
        const maxHp = Number(unit.maxHp) || 0;
        const sickHp = Math.max(0, Math.trunc(Number(unit.crystalSickHp) || 0));
        const effectiveMaxHp = Math.max(1, maxHp - sickHp);
        if (doctorAvailable && isSoldierUnit(unit) && !hasActiveOrder(unit) && maxHp > 0 && hp > 0 && hp < effectiveMaxHp) {
            healingCandidates.push({ unit, effectiveMaxHp });
        }
    }

    // Deterministic priority: lowest HP ratio (in permille), then unit id.
    healingCandidates.sort((a, b) => {
        const ratioA = Math.trunc((a.unit.hp * 1000) / a.unit.maxHp);
        const ratioB = Math.trunc((b.unit.hp * 1000) / b.unit.maxHp);
        if (ratioA !== ratioB) return ratioA - ratioB;
        return (a.unit.id || 0) - (b.unit.id || 0);
    });

    const chosen = healingCandidates.slice(0, r.maxHealingSoldiers);
    for (let i = 0; i < chosen.length; i++) {
        const { unit, effectiveMaxHp } = chosen[i];
        const prevRem = Math.trunc(Number(unit.healRemainderMilli) || 0);
        const totalMilli = prevRem + r.healHpPerSec * dt;
        const whole = Math.trunc(totalMilli / 1000);
        const rem = totalMilli - whole * 1000;
        const nextHp = clampInt(unit.hp + whole, 0, effectiveMaxHp);
        unit.hp = nextHp;
        unit.healRemainderMilli = nextHp >= effectiveMaxHp ? 0 : rem;
        healingIds.push(unit.id);
    }

    return {
        restingIds,
        healingIds,
        doctorAvailable,
        guards
    };
}

/** Serialize town medical rest state for deterministic SaveLoad. */
export function serializeTownMedicalRest(town, units = []) {
    return {
        townId: String(town?.id || "town-1"),
        hungry: Boolean(town?.hungry),
        noFood: Boolean(town?.noFood),
        dark: Boolean(town?.dark),
        powerOff: Boolean(town?.powerOff),
        friendlySide: town?.friendlySide ?? null,
        trust: town?.trust ? { ...town.trust } : {},
        units: [...units]
            .sort((a, b) => (a.id || 0) - (b.id || 0))
            .map((u) => ({
                id: Math.trunc(Number(u.id) || 0),
                side: String(u.side || "factionA"),
                unitClass: String(u.unitClass || "infantry"),
                x: Number(u.x) || 0,
                y: Number(u.y) || 0,
                hp: Math.trunc(Number(u.hp) || 0),
                maxHp: Math.trunc(Number(u.maxHp) || 0),
                hasOrder: Boolean(hasActiveOrder(u)),
                healRemainderMilli: Math.trunc(Number(u.healRemainderMilli) || 0),
                ...(Math.max(0, Math.trunc(Number(u.crystalSickHp) || 0)) > 0
                    ? { crystalSickHp: Math.max(0, Math.trunc(Number(u.crystalSickHp) || 0)) }
                    : {}),
                tiredness: u.fatigue ? Math.trunc(Number(u.fatigue.tiredness) || 0) : 0
            }))
    };
}

/** Restore normalized town medical rest snapshot from save data. */
export function deserializeTownMedicalRest(data) {
    return {
        town: {
            id: String(data?.townId || "town-1"),
            hungry: Boolean(data?.hungry),
            noFood: Boolean(data?.noFood),
            dark: Boolean(data?.dark),
            powerOff: Boolean(data?.powerOff),
            friendlySide: data?.friendlySide ?? null,
            trust: data?.trust ? { ...data.trust } : {}
        },
        units: Array.isArray(data?.units)
            ? data.units.map((u) => ({
                id: Math.trunc(Number(u.id) || 0),
                side: String(u.side || "factionA"),
                unitClass: String(u.unitClass || "infantry"),
                x: Number(u.x) || 0,
                y: Number(u.y) || 0,
                hp: Math.trunc(Number(u.hp) || 0),
                maxHp: Math.trunc(Number(u.maxHp) || 0),
                hasOrder: Boolean(u.hasOrder),
                healRemainderMilli: Math.trunc(Number(u.healRemainderMilli) || 0),
                ...(Math.max(0, Math.trunc(Number(u.crystalSickHp) || 0)) > 0
                    ? { crystalSickHp: Math.max(0, Math.trunc(Number(u.crystalSickHp) || 0)) }
                    : {}),
                fatigue: {
                    id: Math.trunc(Number(u.id) || 0),
                    rank: 0,
                    unitClass: String(u.unitClass || "infantry"),
                    hasCrew: true,
                    unmanned: false,
                    x: Number(u.x) || 0,
                    y: Number(u.y) || 0,
                    tiredness: clampInt(u.tiredness, 0, GUARD_FATIGUE_RULES.maxTiredness),
                    remainderMilli: 0,
                    attackedAtMs: null,
                    wakeAtMs: null,
                    wideAwake: false,
                    rotating: false,
                    lastFalseAlarmMs: null,
                    falseAlarmCount: 0
                }
            }))
            : []
    };
}
