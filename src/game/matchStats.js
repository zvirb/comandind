/**
 * Pure match statistics tracker and chart series builder (UI11).
 *
 * No DOM, CSS, or PixiJS imports so every calculation is unit-tested in Node.
 */

import { UnitComponent } from "../ecs/Component.js";

export const STATS_RESOURCE_IDS = Object.freeze([
    "food",
    "concrete",
    "steel",
    "diesel",
    "copper",
    "crystal",
    "plastics",
    "helium",
    "dirty-energy",
    "clean-energy"
]);

function emptyResources() {
    const out = {};
    for (const id of STATS_RESOURCE_IDS) out[id] = 0;
    return out;
}

function sumResources(pool) {
    if (!pool || typeof pool !== "object") return 0;
    let total = 0;
    for (const id of STATS_RESOURCE_IDS) {
        const val = Number(pool[id] ?? 0);
        if (Number.isFinite(val) && val > 0) total += val;
    }
    return total;
}

function createPlayerRecord(id, meta = {}) {
    return {
        id,
        faction: meta.faction || id,
        team: meta.team ?? null,
        colorIndex: Number.isInteger(meta.colorIndex) ? meta.colorIndex : 0,
        isHuman: Boolean(meta.isHuman),
        aiDifficulty: meta.aiDifficulty ?? null,
        unitsBuilt: 0,
        unitsLost: 0,
        unitsDestroyed: 0,
        materialsGathered: emptyResources(),
        tierReachedMs: { 1: 0, 2: null, 3: null, 4: null }
    };
}

/**
 * Tracks per-player unit counts, gathered materials by kind, tech tier
 * timestamps, and periodic timeline samples for income & army value graphs.
 */
export class MatchStatsTracker {
    constructor({ players = [], sampleIntervalMs = 5000 } = {}) {
        this.sampleIntervalMs = Math.max(1, Number(sampleIntervalMs) || 5000);
        this.players = new Map();
        this.samples = [];
        this.lastSampleMs = -Infinity;
        this.lastResourceSnapshots = new Map();

        if (Array.isArray(players)) {
            players.forEach((player, index) => {
                if (!player) return;
                const id = player.id || player.faction;
                if (!id) return;
                this.ensurePlayer(id, {
                    ...player,
                    colorIndex: Number.isInteger(player.colorIndex) ? player.colorIndex : index
                });
            });
        }
    }

    ensurePlayer(playerId, meta = {}) {
        if (!playerId) return null;
        if (!this.players.has(playerId)) {
            this.players.set(playerId, createPlayerRecord(playerId, {
                ...meta,
                colorIndex: Number.isInteger(meta.colorIndex) ? meta.colorIndex : this.players.size
            }));
        }
        return this.players.get(playerId);
    }

    recordUnitBuilt(playerId, count = 1) {
        const rec = this.ensurePlayer(playerId);
        if (rec) rec.unitsBuilt += Math.max(0, Math.trunc(Number(count) || 0));
    }

    recordUnitLost(playerId, count = 1) {
        const rec = this.ensurePlayer(playerId);
        if (rec) rec.unitsLost += Math.max(0, Math.trunc(Number(count) || 0));
    }

    recordUnitDestroyed(attackerPlayerId, count = 1) {
        const rec = this.ensurePlayer(attackerPlayerId);
        if (rec) rec.unitsDestroyed += Math.max(0, Math.trunc(Number(count) || 0));
    }

    recordMaterialGathered(playerId, resourceId, amount) {
        const rec = this.ensurePlayer(playerId);
        const value = Number(amount);
        if (!rec || !STATS_RESOURCE_IDS.includes(resourceId) || !Number.isFinite(value) || value <= 0) return;
        rec.materialsGathered[resourceId] += value;
    }

    recordTierReached(playerId, tier, simTimeMs = 0) {
        const rec = this.ensurePlayer(playerId);
        const t = Math.trunc(Number(tier));
        if (!rec || t < 2 || t > 4) return;
        if (rec.tierReachedMs[t] === null) {
            rec.tierReachedMs[t] = Math.max(0, Math.round(Number(simTimeMs) || 0));
        }
    }

    computeArmyValues(world) {
        const values = {};
        for (const id of this.players.keys()) values[id] = 0;
        if (!world?.entities) return values;
        for (const entity of world.entities) {
            if (!entity?.active || entity.destroyed) continue;
            const unit = entity.getComponent?.(UnitComponent);
            if (!unit) continue;
            const id = unit.playerId || unit.faction;
            if (!id) continue;
            this.ensurePlayer(id, {
                faction: unit.faction,
                team: unit.team,
                colorIndex: unit.colorIndex
            });
            const cost = Number(unit.cost);
            values[id] = (values[id] || 0) + (Number.isFinite(cost) && cost > 0 ? cost : 100);
        }
        return values;
    }

    sample({ simTimeMs = 0, world = null, match = null } = {}, { force = false } = {}) {
        const timeMs = Math.max(0, Math.round(Number(simTimeMs) || 0));
        if (!force && this.samples.length > 0 && timeMs - this.lastSampleMs < this.sampleIntervalMs) {
            return null;
        }

        // Track positive stock deltas when explicit gathering hooks haven't fired.
        if (match?.resources && typeof match.resources === "object") {
            for (const id of this.players.keys()) {
                const pool = match.resources[id];
                if (!pool || typeof pool !== "object") continue;
                const prev = this.lastResourceSnapshots.get(id) || null;
                if (prev) {
                    for (const resId of STATS_RESOURCE_IDS) {
                        const curVal = Number(pool[resId] ?? 0);
                        const prevVal = Number(prev[resId] ?? 0);
                        if (Number.isFinite(curVal) && Number.isFinite(prevVal) && curVal > prevVal) {
                            this.players.get(id).materialsGathered[resId] += (curVal - prevVal);
                        }
                    }
                }
                const nextSnap = {};
                for (const resId of STATS_RESOURCE_IDS) nextSnap[resId] = Number(pool[resId] ?? 0);
                this.lastResourceSnapshots.set(id, nextSnap);
            }
        }

        const armyValue = this.computeArmyValues(world);
        const income = {};
        const elapsedMinutes = Math.max(timeMs / 60000, 1 / 60);
        for (const [id, rec] of this.players.entries()) {
            const totalGathered = sumResources(rec.materialsGathered);
            income[id] = Math.round(totalGathered / elapsedMinutes);
        }

        const entry = { timeMs, income, armyValue };
        this.samples.push(entry);
        this.lastSampleMs = timeMs;
        return entry;
    }

    summarize({
        durationMs = 0,
        outcome = "ended",
        reason = null,
        winner = null,
        seed = undefined,
        mapName = null,
        playerId = null,
        playerFaction = "factionA",
        world = null,
        match = null
    } = {}) {
        const finalSimMs = world?.simTimeMs ?? durationMs;
        this.sample({ simTimeMs: finalSimMs, world, match }, { force: true });

        const players = [...this.players.values()].map((rec) => {
            const materialsGathered = { ...rec.materialsGathered };
            return {
                ...rec,
                materialsGathered,
                totalMaterialsGathered: Math.round(sumResources(materialsGathered)),
                tierReachedMs: { ...rec.tierReachedMs }
            };
        });

        return {
            outcome,
            reason,
            winner,
            durationMs: Math.max(0, Math.round(Number(durationMs) || 0)),
            seed,
            mapName,
            playerId,
            playerFaction,
            players,
            samples: this.samples.map((s) => ({
                timeMs: s.timeMs,
                income: { ...s.income },
                armyValue: { ...s.armyValue }
            }))
        };
    }
}

/**
 * Normalize sample data into `0..1` coordinates for SVG line charts.
 */
export function buildChartSeries(samples = [], playerIds = [], field = "armyValue") {
    const list = Array.isArray(samples) ? samples : [];
    const ids = Array.isArray(playerIds) ? playerIds : [];
    let maxTimeMs = 0;
    let maxValue = 0;
    for (const sample of list) {
        if ((sample?.timeMs ?? 0) > maxTimeMs) maxTimeMs = sample.timeMs;
        const bag = sample?.[field];
        if (!bag) continue;
        for (const id of ids) {
            const val = Number(bag[id] ?? 0);
            if (Number.isFinite(val) && val > maxValue) maxValue = val;
        }
    }
    const safeMaxTime = maxTimeMs > 0 ? maxTimeMs : 1;
    const safeMaxVal = maxValue > 0 ? maxValue : 1;

    const series = ids.map((playerId) => ({
        playerId,
        points: list.map((sample) => {
            const timeMs = Math.max(0, Number(sample?.timeMs ?? 0));
            const value = Math.max(0, Number(sample?.[field]?.[playerId] ?? 0));
            return {
                x: list.length === 1 ? 1 : timeMs / safeMaxTime,
                y: value / safeMaxVal,
                timeMs,
                value
            };
        })
    }));

    return { maxTimeMs, maxValue, series };
}
