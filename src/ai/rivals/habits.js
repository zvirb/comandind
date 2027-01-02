/**
 * Opponents that learn how you play (LC10): a few numbers about the player from each match, kept on this computer
 * only, and what computer players make of them in the next one.
 *
 * Nothing here looks at the match that is being played for them: a plan is made before it starts, from older ones.
 */

import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { areSidesEnemies, sideOf } from "../../ecs/combat/targeting.js";
import { isBarrier } from "../../ecs/orders/GroupTaskSystem.js";
import { isWorkVehicle } from "../../ecs/economy/workVehicleRules.js";
import { classifyThreat } from "../army/ArmyComposer.js";

const STORAGE = "cit.habits.v1";
const LOOK_MS = 5000;
/** A short match says little about anybody. */
const SHORTEST_MIN = 4;
/** From the third match on they count. */
const MATCHES_TO_LEARN = 2;
/** The newest match weighs at least this much, so a new way of playing shows after two or three. */
const NEWEST_SHARE = 0.3;
const KINDS = ["air", "infantry", "light-armour", "heavy-armour"];

/** Distances in tiles. */
const AT_A_BASE = 14;
const AWAY_FROM_HOME = 16;
const GUARD_REACH = 8;

const EARLY_MIN = 5;
const LATE_MIN = 14;
const MUCH = { air: 0.15, infantry: 0.45, "light-armour": 0.45, "heavy-armour": 0.35 };
const POORLY_GUARDED = 0.25;

/** Watches one side through a match. It only reads the world, so a match plays the same with and without it. */
export class HabitWatch {
    constructor({ side, tileSize, unitDefs }) {
        Object.assign(this, { side, tileSize, unitDefs });
        this.seen = new Map(); // id -> kind of fighter, or null
        this.firstAttackMin = null;
        this.trucksOut = 0;
        this.trucksGuarded = 0;
        this.nextMs = 0;
        this.minutes = 0;
    }

    /** Called with every step; looks every few seconds of the match. */
    look(world) {
        const now = world.simTimeMs ?? 0;
        if (now < this.nextMs) return;
        this.nextMs = now + LOOK_MS;
        this.minutes = now / 60000;
        const fighters = [];
        const trucks = [];
        const homes = [];
        const targets = [];
        for (const entity of world.entities) {
            if (!entity.active || entity.destroyed || entity.getComponent(HealthComponent)?.isDead) continue;
            const place = entity.getComponent(TransformComponent);
            const unit = entity.getComponent(UnitComponent);
            const building = unit ? null : entity.getComponent(BuildingComponent);
            if (!place || (!unit && (!building || isBarrier(building)))) continue;
            const owner = sideOf(entity);
            if (owner !== this.side) {
                if (building && owner !== null && areSidesEnemies(this.side, owner, world)) targets.push(place);
                continue;
            }
            if (building) homes.push(place);
            else if (isWorkVehicle(entity)) trucks.push(place);
            else {
                const isArmed = Boolean(this.unitDefs?.get(unit.unitType)?.weapon);
                if (isArmed) fighters.push(place);
                if (!this.seen.has(entity.id)) this.seen.set(entity.id, isArmed ? classifyThreat(unit.unitType, { unitDefs: this.unitDefs }) : null);
            }
        }
        const isNear = (a, list, tiles) => list.some((b) => Math.hypot(a.x - b.x, a.y - b.y) <= tiles * this.tileSize);
        if (this.firstAttackMin === null && fighters.filter((place) => isNear(place, targets, AT_A_BASE)).length >= 3) this.firstAttackMin = this.minutes;
        if (homes.length === 0) return;
        for (const truck of trucks) {
            if (isNear(truck, homes, AWAY_FROM_HOME)) continue;
            this.trucksOut++;
            if (isNear(truck, fighters, GUARD_REACH)) this.trucksGuarded++;
        }
    }

    /** The match in a few numbers, or null when it was too short. */
    summary() {
        const kinds = [...this.seen.values()].filter(Boolean);
        if (this.minutes < SHORTEST_MIN || kinds.length < 3) return null;
        const share = (kind) => kinds.filter((other) => other === kind).length / kinds.length;
        return {
            ...Object.fromEntries(KINDS.map((kind) => [kind, share(kind)])),
            firstAttackMin: this.firstAttackMin ?? Math.max(this.minutes, LATE_MIN),
            guarded: this.trucksOut >= 10 ? this.trucksGuarded / this.trucksOut : null // null: nothing to tell
        };
    }
}

const isShare = (value) => typeof value === "number" && value >= 0 && value <= 1;

/** What was stored, or null when it is nothing that this made. */
export function cleanHabits(raw) {
    if (!raw || !Number.isInteger(raw.matches) || raw.matches < 1 || KINDS.some((kind) => !isShare(raw[kind]))) return null;
    if (!(Number.isFinite(raw.firstAttackMin) && raw.firstAttackMin >= 0)) return null;
    return {
        matches: raw.matches, firstAttackMin: raw.firstAttackMin, guarded: isShare(raw.guarded) ? raw.guarded : null,
        ...Object.fromEntries(KINDS.map((kind) => [kind, raw[kind]]))
    };
}

/** Add a match to what is known. */
export function withMatch(habits, match) {
    if (!match) return habits;
    const old = cleanHabits(habits);
    if (!old) return { matches: 1, ...match };
    const matches = old.matches + 1;
    const weight = Math.max(NEWEST_SHARE, 1 / matches);
    const mix = (key) => (match[key] === null ? old[key] : old[key] === null ? match[key] : Math.round((old[key] * (1 - weight) + match[key] * weight) * 1000) / 1000);
    return { matches, ...Object.fromEntries([...KINDS, "firstAttackMin", "guarded"].map((key) => [key, mix(key)])) };
}

/**
 * What stands out about a player, the clearest first: what the opponents prepare for, and what the player is told.
 * @returns {string[]} "air", "infantry", "light-armour", "heavy-armour", "early", "late", "trucks"
 */
export function traitsOf(raw) {
    const habits = cleanHabits(raw);
    if (!habits || habits.matches < MATCHES_TO_LEARN) return [];
    const traits = KINDS.filter((kind) => habits[kind] >= MUCH[kind]).sort((a, b) => habits[b] / MUCH[b] - habits[a] / MUCH[a]);
    if (habits.firstAttackMin <= EARLY_MIN) traits.push("early");
    else if (habits.firstAttackMin >= LATE_MIN) traits.push("late");
    if (habits.guarded !== null && habits.guarded <= POORLY_GUARDED) traits.push("trucks");
    return traits;
}

/** The plan of a computer player against this player, or null. Easy ones don't learn; normal ones see the clearest thing only. */
export function planFromHabits(habits, difficulty = "normal") {
    if (difficulty === "easy") return null;
    const traits = difficulty === "normal" ? traitsOf(habits).slice(0, 1) : traitsOf(habits);
    if (traits.length === 0) return null;
    return {
        mood: traits.includes("early") ? "defend" : traits.includes("late") ? "attack" : "steady",
        prepare: traits.filter((trait) => KINDS.includes(trait)).slice(0, 2),
        raid: traits.includes("trucks") ? "harass_harvest" : "none",
        by: "habits"
    };
}

const store = () => {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        return null;
    }
};

export function loadHabits(storage = store()) {
    try {
        return cleanHabits(JSON.parse(storage?.getItem(STORAGE) ?? "null"));
    } catch {
        return null;
    }
}

/** Keep the numbers, or forget them with null. */
export function keepHabits(habits, storage = store()) {
    try {
        if (habits) storage?.setItem(STORAGE, JSON.stringify(habits));
        else storage?.removeItem(STORAGE);
    } catch {
        // A browser that keeps nothing: the next match starts without them
    }
}
