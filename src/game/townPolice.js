/**
 * TW15 — Police: patrols, traffic, thieves and crowds.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * Police are never commanded, never shoot at soldiers, and never block an army.
 */

export const POLICE_LIMITS_BY_SIZE = Object.freeze({
    village: { constables: 1, patrolCars: 0 },
    "small-town": { constables: 2, patrolCars: 1 },
    "big-town": { constables: 4, patrolCars: 1 },
    "major-city": { constables: 8, patrolCars: 2 }
});

export function initTownPoliceState(options = {}) {
    const size = POLICE_LIMITS_BY_SIZE[options.size] ? options.size : "small-town";
    const limits = POLICE_LIMITS_BY_SIZE[size];
    return {
        townId: options.townId || "town-1",
        size,
        stationIntact: options.stationIntact !== false,
        hungry: Boolean(options.hungry),
        powerOn: options.powerOn !== false,
        hour: Number.isFinite(options.hour) ? options.hour : 12,
        constableCount: limits.constables,
        patrolCarCount: limits.patrolCars,
        shootsSoldiers: false,
        commandable: false,
        blocksArmy: false,
        trafficBoxActive: false,
        lanternWatchActive: false,
        activeIncident: null,
        parkingTicketsIssued: 0,
        storeLossTotal: 0,
        trustGrowthMult: 1.0,
        thiefRatePerHour: 0.2,
        events: []
    };
}

/**
 * Step police routines, crossing duty, night lanterns, army warning and thief rates.
 */
export function stepTownPolice(state, dtSec, context = {}) {
    const dt = Math.max(0, Number(dtSec) || 0);
    if (Number.isFinite(context.hour)) state.hour = ((context.hour % 24) + 24) % 24;
    if (context.powerOn !== undefined) state.powerOn = Boolean(context.powerOn);
    if (context.stationIntact !== undefined) state.stationIntact = Boolean(context.stationIntact);
    if (context.hungry !== undefined) state.hungry = Boolean(context.hungry);

    const h = state.hour;
    const isNoon = h >= 11 && h < 14;
    const isNight = h >= 21 || h < 5;
    const hasPolice = state.stationIntact && !state.hungry && state.constableCount > 0;

    state.shootsSoldiers = false;
    state.commandable = false;
    state.blocksArmy = false;

    state.trafficBoxActive = hasPolice && (isNoon || !state.powerOn);
    state.lanternWatchActive = hasPolice && isNight;

    // Without police (destroyed station or hunger), thefts rise and trust grows slower
    if (!hasPolice) {
        state.thiefRatePerHour = 1.5;
        state.trustGrowthMult = 0.6;
        const stolen = (state.thiefRatePerHour * dt) / 3600 * 5;
        state.storeLossTotal = Math.round((state.storeLossTotal + stolen) * 100) / 100;
    } else {
        state.thiefRatePerHour = 0.2;
        state.trustGrowthMult = 1.0;
    }

    const actions = [];

    if (isNight && context.drunksPresent && hasPolice) {
        actions.push({ type: "send-drunks-home", ref: "TW06" });
    }

    if (context.armyApproaching) {
        actions.push({
            type: "clear-main-road-warn-civilians",
            blocksArmy: false,
            shootsSoldiers: false
        });
        if (context.armySideDisliked) {
            state.parkingTicketsIssued += 1;
            actions.push({ type: "stern-look-and-ticket", sideId: context.armySideId || "unknown" });
        }
    }

    state.events.push(...actions);
    return {
        hasPolice,
        trafficBoxActive: state.trafficBoxActive,
        lanternWatchActive: state.lanternWatchActive,
        thiefRatePerHour: state.thiefRatePerHour,
        trustGrowthMult: state.trustGrowthMult,
        blocksArmy: false,
        actions
    };
}

/**
 * Trigger a police incident: accident, pickpocket chase (2 corners), crowd control, or escort.
 */
export function triggerPoliceIncident(state, kind, options = {}) {
    if (!state.stationIntact || state.hungry) {
        return { ok: false, reason: "No active police available" };
    }
    const validKinds = {
        accident: { roadBlockedByCar: true, corners: 0 },
        pickpocket: { roadBlockedByCar: false, corners: 2, ref: "TW08" },
        crowd: { roadBlockedByCar: false, corners: 0, ref: "TW10" },
        escort: { roadBlockedByCar: false, corners: 0, target: options.target || "wedding" }
    };
    const spec = validKinds[kind];
    if (!spec) return { ok: false, reason: `Unknown incident: ${kind}` };

    state.activeIncident = {
        kind,
        ...spec,
        blocksArmy: false,
        startedAtHour: state.hour
    };
    state.events.push({ type: `incident-${kind}`, ...spec });
    return { ok: true, incident: state.activeIncident };
}

export function clearPoliceIncident(state) {
    state.activeIncident = null;
}

export function serializeTownPolice(state) {
    return JSON.stringify(state);
}

export function deserializeTownPolice(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
        ...parsed,
        activeIncident: parsed.activeIncident ? { ...parsed.activeIncident } : null,
        events: (parsed.events || []).map((e) => ({ ...e }))
    };
}
