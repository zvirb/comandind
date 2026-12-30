/**
 * TW09 — Town troubles that a player can help with.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * Mirrors `public/assets/data/town-troubles.json` (verified equal in Jest).
 */

export const TOWN_TROUBLES_DATA = {
    intervalSec: 600,
    maxActivePerPlayer: 1,
    troubles: [
        { id: "sickness-in-town", label: "Sickness in town", markIcon: "cross", hintSentence: "Send a doctor or a medicine truck to help the clinic.", acceptedUnits: ["doctor", "medicine-truck"], requireAll: false, timeLimitSec: 240, trustReward: 8, bonusReward: "hospital-beds", ignorePenalty: 0, fallbackAction: "town-endures" },
        { id: "burst-water-main", label: "Burst water main", markIcon: "drop", hintSentence: "Send an engineer to mend the burst water main.", acceptedUnits: ["engineer"], requireAll: false, timeLimitSec: 200, trustReward: 6, bonusReward: "road-cleared", ignorePenalty: 0, fallbackAction: "road-detoured" },
        { id: "dry-well", label: "Dry well", markIcon: "bucket", hintSentence: "Send a water truck to refill the town well.", acceptedUnits: ["water-truck"], requireAll: false, timeLimitSec: 220, trustReward: 7, bonusReward: "water-thanks", ignorePenalty: 0, fallbackAction: "town-rations" },
        { id: "landslide-blockage", label: "Blocked bridge or road", markIcon: "shovel", hintSentence: "Send an engineer or builder to clear the landslide.", acceptedUnits: ["engineer", "builder"], requireAll: false, timeLimitSec: 240, trustReward: 7, bonusReward: "shortcut-open", ignorePenalty: 0, fallbackAction: "town-clears-slowly" },
        { id: "lost-child", label: "Lost child", markIcon: "lamp", hintSentence: "Send soldiers to search near the marked woods.", acceptedUnits: ["infantry", "soldier", "scout"], requireAll: false, timeLimitSec: 200, trustReward: 9, bonusReward: "cheering-crowd", ignorePenalty: 0, fallbackAction: "villagers-find-child" },
        { id: "unexploded-shell", label: "Unexploded shell in a garden", markIcon: "warning", hintSentence: "Send an engineer to defuse the shell safely.", acceptedUnits: ["engineer"], requireAll: false, timeLimitSec: 240, trustReward: 8, bonusReward: "garden-safe", ignorePenalty: 0, fallbackAction: "town-fenced-off" },
        { id: "stuck-bus", label: "Bus stuck in mud or snow", markIcon: "tow", hintSentence: "Send a tank or recovery vehicle to pull the bus free.", acceptedUnits: ["tank", "recovery-vehicle"], requireAll: false, timeLimitSec: 200, trustReward: 6, bonusReward: "route-resumed", ignorePenalty: 0, fallbackAction: "horses-pull-later" },
        { id: "flooded-street", label: "Flooded street", markIcon: "wave", hintSentence: "Send a boat or soldiers with sandbags to clear the flood.", acceptedUnits: ["boat", "infantry", "soldier"], requireAll: false, timeLimitSec: 220, trustReward: 7, bonusReward: "street-dry", ignorePenalty: 0, fallbackAction: "water-drains" },
        { id: "road-robbers", label: "Robbers on the road", markIcon: "shield", hintSentence: "Send a patrol to stop the robbers on the road.", acceptedUnits: ["patrol", "infantry", "armoured-car"], requireAll: false, timeLimitSec: 200, trustReward: 8, bonusReward: "stolen-goods", ignorePenalty: 0, fallbackAction: "robbers-leave" },
        { id: "wolves-or-creature", label: "Wolves or stray crystal creature", markIcon: "paw", hintSentence: "Send armed soldiers to drive the danger away.", acceptedUnits: ["infantry", "soldier"], requireAll: false, timeLimitSec: 200, trustReward: 8, bonusReward: "food-gift", ignorePenalty: 0, fallbackAction: "animals-scatter" },
        { id: "bakery-no-flour", label: "Bakery out of flour", markIcon: "bread", hintSentence: "Send a food truck to keep the bakery open.", acceptedUnits: ["food-truck"], requireAll: false, timeLimitSec: 220, trustReward: 7, bonusReward: "fresh-bread", ignorePenalty: 0, fallbackAction: "grain-cart-tomorrow" },
        { id: "birth-on-the-way", label: "A birth on the way", markIcon: "heart", hintSentence: "Send any vehicle to drive her to the hospital.", acceptedUnits: ["car", "truck", "ambulance", "jeep", "halftrack", "tank"], requireAll: false, timeLimitSec: 180, trustReward: 10, bonusReward: "child-named-after-side", ignorePenalty: 0, fallbackAction: "midwife-reaches-home" },
        { id: "mine-accident", label: "Mine accident", markIcon: "pickaxe", hintSentence: "Send both an engineer and a doctor to the pit.", acceptedUnits: ["engineer", "doctor"], requireAll: true, timeLimitSec: 260, trustReward: 11, bonusReward: "miner-repair-helpers", ignorePenalty: 0, fallbackAction: "neighbour-town-helps" },
        { id: "garden-crystals", label: "Crystals growing in a garden", markIcon: "crystal", hintSentence: "Send a crystal harvester to clear the garden.", acceptedUnits: ["harvester", "crystal-harvester"], requireAll: false, timeLimitSec: 240, trustReward: 7, bonusReward: "crystal-load", ignorePenalty: 0, fallbackAction: "garden-closed" }
    ]
};

function createRng(seed) {
    let s = (Number(seed) || 1) >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function initTownTroublesState(options = {}) {
    const players = Array.isArray(options.players) && options.players.length > 0 ? options.players : ["a", "b"];
    const cooldownByPlayer = {};
    const offersByPlayer = {};
    const trustBySide = {};
    for (const p of players) {
        cooldownByPlayer[p] = 0;
        offersByPlayer[p] = 0;
        trustBySide[p] = 0;
    }
    return {
        seed: Number.isFinite(options.seed) ? options.seed : 101,
        rngState: Number.isFinite(options.seed) ? options.seed : 101,
        elapsedSec: 0,
        players: [...players],
        activeTroubles: [],
        cooldownByPlayer,
        offersByPlayer,
        trustBySide,
        resolved: [],
        expired: []
    };
}

/**
 * Spawn a town trouble for a target player (fair limits, no spawn during base attack).
 */
export function spawnTownTrouble(state, options = {}, data = TOWN_TROUBLES_DATA) {
    const playerId = options.playerId || state.players[0];
    if (options.baseUnderAttack) {
        return { ok: false, reason: "Suppressed while player base is under attack" };
    }
    const activeForPlayer = state.activeTroubles.filter((t) => t.targetPlayerId === playerId).length;
    if (activeForPlayer >= data.maxActivePerPlayer) {
        return { ok: false, reason: "Player already has an active trouble" };
    }
    if (!options.ignoreCooldown && (state.cooldownByPlayer[playerId] || 0) > 0) {
        return { ok: false, reason: "Cooldown active for player" };
    }

    const rng = createRng(state.rngState);
    const def = options.troubleId
        ? data.troubles.find((t) => t.id === options.troubleId)
        : data.troubles[Math.floor(rng() * data.troubles.length)];
    state.rngState = Math.floor(rng() * 0xffffffff);
    if (!def) return { ok: false, reason: `Unknown trouble: ${options.troubleId}` };

    const instance = {
        uid: `${def.id}-${state.elapsedSec}-${state.offersByPlayer[playerId] || 0}-${playerId}`,
        troubleId: def.id,
        label: def.label,
        townId: options.townId || "town-1",
        targetPlayerId: playerId,
        markIcon: def.markIcon,
        hintSentence: def.hintSentence,
        acceptedUnits: [...def.acceptedUnits],
        requireAll: Boolean(def.requireAll),
        remainingSec: def.timeLimitSec,
        trustReward: def.trustReward,
        bonusReward: def.bonusReward,
        ignorePenalty: def.ignorePenalty,
        fallbackAction: def.fallbackAction,
        position: options.position || { x: 20, y: 20 }
    };

    state.activeTroubles.push(instance);
    state.cooldownByPlayer[playerId] = data.intervalSec;
    state.offersByPlayer[playerId] = (state.offersByPlayer[playerId] || 0) + 1;
    return { ok: true, trouble: instance };
}

/**
 * Attempt to solve an active trouble with units belonging to `sideId`.
 * Any side may help; the first qualifying side wins the thanks and trust.
 */
export function attemptResolveTrouble(state, uid, sideId, unitTypes = []) {
    const idx = state.activeTroubles.findIndex((t) => t.uid === uid);
    if (idx < 0) return { ok: false, reason: "Trouble no longer active" };
    const trouble = state.activeTroubles[idx];
    const provided = new Set(unitTypes);
    const satisfies = trouble.requireAll
        ? trouble.acceptedUnits.every((u) => provided.has(u))
        : trouble.acceptedUnits.some((u) => provided.has(u));
    if (!satisfies) {
        return { ok: false, reason: "Units do not match trouble requirement" };
    }

    state.activeTroubles.splice(idx, 1);
    state.trustBySide[sideId] = (state.trustBySide[sideId] || 0) + trouble.trustReward;
    const record = {
        uid: trouble.uid,
        troubleId: trouble.troubleId,
        solvedBySide: sideId,
        intendedForPlayer: trouble.targetPlayerId,
        trustEarned: trouble.trustReward,
        bonusReward: trouble.bonusReward,
        atSec: state.elapsedSec
    };
    state.resolved.push(record);
    return { ok: true, ...record };
}

/**
 * Advance timers; expired troubles resolve harmlessly via fallbackAction (zero/low cost).
 */
export function stepTownTroubles(state, dtSec) {
    const dt = Math.max(0, Number(dtSec) || 0);
    state.elapsedSec += dt;
    for (const p of state.players) {
        if ((state.cooldownByPlayer[p] || 0) > 0) {
            state.cooldownByPlayer[p] = Math.max(0, state.cooldownByPlayer[p] - dt);
        }
    }

    const newlyExpired = [];
    state.activeTroubles = state.activeTroubles.filter((t) => {
        t.remainingSec = Math.max(0, t.remainingSec - dt);
        if (t.remainingSec <= 0) {
            const rec = {
                uid: t.uid,
                troubleId: t.troubleId,
                fallbackAction: t.fallbackAction,
                ignorePenalty: t.ignorePenalty,
                atSec: state.elapsedSec
            };
            state.trustBySide[t.targetPlayerId] = (state.trustBySide[t.targetPlayerId] || 0) - t.ignorePenalty;
            state.expired.push(rec);
            newlyExpired.push(rec);
            return false;
        }
        return true;
    });

    return { expired: newlyExpired };
}

/**
 * Computer player helper: checks if any nearby AI unit fits an active trouble and dispatches/solves it.
 */
export function evaluateAiTroubleHelp(state, sideId, units = [], maxRangeTiles = 18) {
    const actions = [];
    for (const trouble of [...state.activeTroubles]) {
        const nearby = units.filter(
            (u) => u && Math.hypot(u.x - trouble.position.x, u.y - trouble.position.y) <= maxRangeTiles
        );
        if (nearby.length === 0) continue;
        const types = nearby.map((u) => u.type);
        const res = attemptResolveTrouble(state, trouble.uid, sideId, types);
        if (res.ok) actions.push(res);
    }
    return actions;
}

export function serializeTownTroubles(state) {
    return JSON.stringify(state);
}

export function deserializeTownTroubles(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
        ...parsed,
        players: [...(parsed.players || [])],
        activeTroubles: (parsed.activeTroubles || []).map((t) => ({ ...t, acceptedUnits: [...t.acceptedUnits], position: { ...t.position } })),
        cooldownByPlayer: { ...(parsed.cooldownByPlayer || {}) },
        offersByPlayer: { ...(parsed.offersByPlayer || {}) },
        trustBySide: { ...(parsed.trustBySide || {}) },
        resolved: (parsed.resolved || []).map((r) => ({ ...r })),
        expired: (parsed.expired || []).map((e) => ({ ...e }))
    };
}
