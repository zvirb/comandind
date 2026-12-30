/**
 * Win by the cure: a remedy for crystal sickness (GM34).
 *
 * Pure deterministic module (zero DOM, PIXI, Math.random, or bare JSON imports).
 * Four steps:
 *   1. Samples from 3 distinct crystal fields + sick people.
 *   2. Laboratory work (time, power, crystal, copper).
 *   3. Trials in 3 agreeing towns (doctor + guard, 300 s each; revealed on map;
 *      reaching step 3 heals sick soldiers 2x faster during the match).
 *   4. Deliver medicine by truck, train, or plane to ceil(2/3) of map towns.
 *
 * Reuses `getTownVictoryThresholds` (`GM06`) for 2–8 side town counts.
 * Disabled in campaign mode so story canon stays intact.
 */

import { getTownVictoryThresholds } from "./winTheTowns.js";

export const CURE_RULES = Object.freeze({
    requiredCrystalFields: 3,
    labWorkSec: 900, // 15 min
    labCrystalCost: 120,
    labCopperCost: 80,
    trialTownsRequired: 3,
    trialDurationSec: 300, // 5 min per town
    agreeTrustMin: 50,
    attackTrustPenalty: 25,
    maxSaboteurStepsSaved: 1,
    step3SoldierHealMultiplier: 2,
    deliveryModes: Object.freeze(["truck", "train", "plane"])
});

function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
}

/** Number of towns that must receive medicine for victory (ceil(2/3) of townsOnMap). */
export function getCureDeliveryTarget(startingSideCount = 2) {
    const { townsOnMap } = getTownVictoryThresholds(startingSideCount);
    return {
        townsOnMap,
        townsNeeded: Math.ceil((townsOnMap * 2) / 3)
    };
}

function emptyTeamProgress() {
    return {
        step: 0, // 0..4 (4 = won)
        crystalFields: [],
        hasSickSample: false,
        labProgressSec: 0,
        labCrystalPaid: 0,
        labCopperPaid: 0,
        trials: {}, // townId -> { progressSec, complete, revealedOnMap }
        deliveredTowns: [],
        stolenNotesUsed: false
    };
}

/** Create deterministic Win-by-the-cure match state. */
export function createWinByTheCureState({
    startingSideCount = 2,
    campaignMode = false,
    sides = ["factionA", "factionB"],
    towns = []
} = {}) {
    const target = getCureDeliveryTarget(startingSideCount);
    const teams = {};
    const teamOfSide = {};
    for (let i = 0; i < sides.length; i++) {
        const s = String(sides[i]);
        teams[s] = emptyTeamProgress();
        teamOfSide[s] = s;
    }
    return {
        campaignMode: Boolean(campaignMode),
        startingSideCount: Math.max(2, Math.min(8, Math.trunc(Number(startingSideCount) || 2))),
        townsOnMap: target.townsOnMap,
        townsNeeded: target.townsNeeded,
        towns: towns.map((t, idx) => ({
            id: String(t.id || `town-${idx + 1}`),
            trust: t.trust ? { ...t.trust } : {},
            hasDoctor: t.hasDoctor !== false,
            hasGuard: t.hasGuard !== false
        })),
        teams,
        teamOfSide,
        winnerSides: null,
        announcements: [],
        revealedTrialTownIds: []
    };
}

function progressOf(state, side) {
    const key = state.teamOfSide[side];
    if (!key) return null;
    if (!state.teams[key]) state.teams[key] = emptyTeamProgress();
    return { key, prog: state.teams[key] };
}

/** Partner deal (`GM21`): share samples, steps, and win together. */
export function linkCurePartners(state, sideA, sideB) {
    if (!state || state.campaignMode) return false;
    const a = progressOf(state, sideA);
    const b = progressOf(state, sideB);
    if (!a || !b || a.key === b.key) return false;

    const merged = a.prog;
    for (const f of b.prog.crystalFields) {
        if (!merged.crystalFields.includes(f)) merged.crystalFields.push(f);
    }
    merged.hasSickSample = merged.hasSickSample || b.prog.hasSickSample;
    merged.step = Math.max(merged.step, b.prog.step);
    merged.labProgressSec = Math.max(merged.labProgressSec, b.prog.labProgressSec);
    for (const [tid, tr] of Object.entries(b.prog.trials)) {
        if (!merged.trials[tid] || tr.progressSec > merged.trials[tid].progressSec) {
            merged.trials[tid] = { ...tr };
        }
    }
    for (const d of b.prog.deliveredTowns) {
        if (!merged.deliveredTowns.includes(d)) merged.deliveredTowns.push(d);
    }

    // Point every member of b's group to a's group key.
    for (const s of Object.keys(state.teamOfSide)) {
        if (state.teamOfSide[s] === b.key) state.teamOfSide[s] = a.key;
    }
    delete state.teams[b.key];
    return true;
}

/** Step 1: Collect samples from 3 distinct crystal fields and sick people. */
export function collectCureSample(state, side, { crystalFieldId = null, sickSample = false } = {}) {
    if (!state || state.campaignMode || state.winnerSides) return false;
    const entry = progressOf(state, side);
    if (!entry) return false;
    const { key, prog } = entry;

    if (crystalFieldId && !prog.crystalFields.includes(crystalFieldId)) {
        prog.crystalFields.push(String(crystalFieldId));
    }
    if (sickSample) prog.hasSickSample = true;

    if (prog.step === 0 && prog.crystalFields.length >= CURE_RULES.requiredCrystalFields && prog.hasSickSample) {
        prog.step = 1;
        state.announcements.push({ step: 1, group: key, label: "samples-complete" });
    }
    return true;
}

/** Step 2: Laboratory work requiring time, power, crystal, and copper. */
export function advanceCureLab(state, side, {
    dtSec = 60,
    hasPower = true,
    crystal = 0,
    copper = 0
} = {}) {
    if (!state || state.campaignMode || state.winnerSides) return false;
    const entry = progressOf(state, side);
    if (!entry || entry.prog.step < 1) return false;
    const { key, prog } = entry;
    if (prog.step >= 2) return true;
    if (!hasPower) return false;

    const cTake = Math.min(Math.max(0, crystal), CURE_RULES.labCrystalCost - prog.labCrystalPaid);
    const cuTake = Math.min(Math.max(0, copper), CURE_RULES.labCopperCost - prog.labCopperPaid);
    prog.labCrystalPaid += cTake;
    prog.labCopperPaid += cuTake;
    prog.labProgressSec = Math.min(CURE_RULES.labWorkSec, prog.labProgressSec + Math.max(0, dtSec));

    if (
        prog.labProgressSec >= CURE_RULES.labWorkSec
        && prog.labCrystalPaid >= CURE_RULES.labCrystalCost
        && prog.labCopperPaid >= CURE_RULES.labCopperCost
    ) {
        prog.step = 2;
        state.announcements.push({ step: 2, group: key, label: "laboratory-complete" });
        return true;
    }
    return false;
}

/** Step 3: Run 5-minute trials in 3 agreeing towns (doctor + guard); reveals on map. */
export function advanceCureTrial(state, side, townId, dtSec = 60) {
    if (!state || state.campaignMode || state.winnerSides) return false;
    const entry = progressOf(state, side);
    if (!entry || entry.prog.step < 2) return false;
    const { key, prog } = entry;
    const town = state.towns.find((t) => t.id === townId);
    if (!town) return false;
    const trust = Number(town.trust?.[side]) || 0;
    if (trust < CURE_RULES.agreeTrustMin || !town.hasDoctor || !town.hasGuard) return false;

    if (!prog.trials[townId]) {
        prog.trials[townId] = { progressSec: 0, complete: false, revealedOnMap: true };
    }
    if (!state.revealedTrialTownIds.includes(townId)) {
        state.revealedTrialTownIds.push(townId);
    }

    const trial = prog.trials[townId];
    if (!trial.complete) {
        trial.progressSec = Math.min(CURE_RULES.trialDurationSec, trial.progressSec + Math.max(0, dtSec));
        if (trial.progressSec >= CURE_RULES.trialDurationSec) {
            trial.complete = true;
        }
    }

    const doneCount = Object.values(prog.trials).filter((t) => t.complete).length;
    if (prog.step === 2 && doneCount >= CURE_RULES.trialTownsRequired) {
        prog.step = 3;
        state.announcements.push({ step: 3, group: key, label: "trials-complete" });
    }
    return trial.complete;
}

/** Attacking a trial restarts that trial and deducts trust in every town. */
export function attackCureTrial(state, targetSide, townId, attackerSide) {
    const entry = progressOf(state, targetSide);
    if (entry && entry.prog.trials[townId]) {
        entry.prog.trials[townId].progressSec = 0;
        entry.prog.trials[townId].complete = false;
    }
    if (attackerSide && attackerSide !== "neutral") {
        for (const t of state.towns) {
            const prev = Number(t.trust[attackerSide]) || 0;
            t.trust[attackerSide] = clamp(prev - CURE_RULES.attackTrustPenalty, 0, 100);
        }
    }
    return true;
}

/** Saboteur steals notes — saves at most 1 step once per team. */
export function stealCureNotes(state, thiefSide, victimSide) {
    if (!state || state.campaignMode) return { stolen: false, stepsSaved: 0 };
    const thief = progressOf(state, thiefSide);
    const victim = progressOf(state, victimSide);
    if (!thief || !victim || thief.key === victim.key) return { stolen: false, stepsSaved: 0 };
    if (thief.prog.stolenNotesUsed || victim.prog.step <= thief.prog.step) {
        return { stolen: false, stepsSaved: 0 };
    }
    thief.prog.step = Math.min(3, thief.prog.step + CURE_RULES.maxSaboteurStepsSaved);
    thief.prog.stolenNotesUsed = true;
    state.announcements.push({ step: thief.prog.step, group: thief.key, label: "notes-stolen" });
    return { stolen: true, stepsSaved: CURE_RULES.maxSaboteurStepsSaved };
}

/** Healing multiplier for sick soldiers (2x once step 3 is reached). */
export function getSickSoldierHealMultiplier(state, side) {
    if (!state || state.campaignMode) return 1;
    const entry = progressOf(state, side);
    return entry && entry.prog.step >= 3 ? CURE_RULES.step3SoldierHealMultiplier : 1;
}

/** Step 4: Deliver medicine by truck, train, or plane to 2/3 of towns. */
export function deliverCureMedicine(state, side, townId, mode = "truck") {
    if (!state || state.campaignMode || state.winnerSides) return false;
    if (!CURE_RULES.deliveryModes.includes(mode)) return false;
    const entry = progressOf(state, side);
    if (!entry || entry.prog.step < 3) return false;
    const { key, prog } = entry;
    if (!prog.deliveredTowns.includes(townId)) {
        prog.deliveredTowns.push(String(townId));
    }
    if (prog.deliveredTowns.length >= state.townsNeeded) {
        prog.step = 4;
        state.winnerSides = Object.keys(state.teamOfSide).filter((s) => state.teamOfSide[s] === key);
        state.announcements.push({ step: 4, group: key, label: "cure-victory", winners: [...state.winnerSides] });
    }
    return true;
}

/** Run a headless cure-victory match finishing after minute 60 (3600 s). */
export function runCureVictoryHeadlessMatch({ startingSideCount = 2 } = {}) {
    const { townsOnMap } = getCureDeliveryTarget(startingSideCount);
    const towns = Array.from({ length: townsOnMap }, (_, i) => ({
        id: `t-${i + 1}`,
        trust: { factionA: 75, factionB: 20 },
        hasDoctor: true,
        hasGuard: true
    }));
    const state = createWinByTheCureState({ startingSideCount, towns });
    // Minute 0–15: samples
    collectCureSample(state, "factionA", { crystalFieldId: "f1" });
    collectCureSample(state, "factionA", { crystalFieldId: "f2" });
    collectCureSample(state, "factionA", { crystalFieldId: "f3", sickSample: true });
    // Minute 15–35: lab work
    advanceCureLab(state, "factionA", { dtSec: 900, hasPower: true, crystal: 120, copper: 80 });
    // Minute 35–50: 3 town trials
    advanceCureTrial(state, "factionA", "t-1", 300);
    advanceCureTrial(state, "factionA", "t-2", 300);
    advanceCureTrial(state, "factionA", "t-3", 300);
    // Minute 50–65: deliveries
    let simTimeSec = 3900; // 65 min
    for (let i = 0; i < state.townsNeeded; i++) {
        deliverCureMedicine(state, "factionA", `t-${i + 1}`, i % 3 === 0 ? "truck" : (i % 3 === 1 ? "train" : "plane"));
    }
    return { state, finishedAtSec: simTimeSec };
}

export function serializeWinByTheCure(state) {
    return JSON.parse(JSON.stringify(state));
}

export function deserializeWinByTheCure(data) {
    return JSON.parse(JSON.stringify(data));
}

export function hashWinByTheCure(state) {
    const payload = JSON.stringify(serializeWinByTheCure(state));
    let hash = 2166136261;
    for (let i = 0; i < payload.length; i++) {
        hash ^= payload.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}
