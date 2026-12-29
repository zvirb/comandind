/**
 * Geneva's power contracts (EC24).
 *
 * Pure deterministic module: no PIXI, DOM, or JSON imports (Node v20 worker safe).
 * Mirrors `genevaPowerContract` in `public/assets/data/rules.json` (verified in Jest).
 * Only clean power counts; dirty power or a cut line stops billing immediately.
 * Works whether or not Win the towns is enabled.
 */

export const GENEVA_CONTRACT_DEFAULTS = Object.freeze({
    freePeriodSec: 180,
    foodPerMin: 3,
    copperPerMin: 2,
    freeTrustPerMin: 4,
    cutoffTrustPenalty: 18
});

function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

function getPool(match, faction) {
    if (!match) return null;
    if (!match.resources) match.resources = {};
    if (!match.resources[faction]) match.resources[faction] = {};
    return match.resources[faction];
}

function adjustTrust(town, faction, delta) {
    if (!town || !faction) return;
    if (!town.trust) town.trust = {};
    const cur = typeof town.trust[faction] === "number" ? town.trust[faction] : 50;
    town.trust[faction] = clamp(cur + delta, 0, 100);
}

export function initGenevaContract(town, config = GENEVA_CONTRACT_DEFAULTS) {
    const cfg = { ...GENEVA_CONTRACT_DEFAULTS, ...(config || {}) };
    const contract = {
        providerSide: null,
        freeRemainingSec: cfg.freePeriodSec,
        switchedOff: false,
        billingActive: false,
        delivering: false,
        streetLightsPowered: false,
        paidFood: 0,
        paidCopper: 0,
        accumFood: 0,
        accumCopper: 0,
        timesSwitchedOff: 0
    };
    if (town) town.powerContract = contract;
    return contract;
}

/**
 * Geneva can switch a town off or on at any time. Switching off stops billing,
 * darkens street lights, and lowers Geneva's trust in that town.
 */
export function setGenevaTownPower(town, enabled, {
    genevaFaction = "factionC",
    config = GENEVA_CONTRACT_DEFAULTS
} = {}) {
    if (!town) return null;
    if (!town.powerContract) initGenevaContract(town, config);
    const c = town.powerContract;
    const cfg = { ...GENEVA_CONTRACT_DEFAULTS, ...(config || {}) };

    if (!enabled) {
        if (!c.switchedOff) {
            c.switchedOff = true;
            c.billingActive = false;
            c.delivering = false;
            c.streetLightsPowered = false;
            c.timesSwitchedOff += 1;
            adjustTrust(town, genevaFaction, -cfg.cutoffTrustPenalty);
        }
    } else {
        c.switchedOff = false;
    }
    return c;
}

/**
 * Step Geneva's clean-power contracts for all towns in `match`.
 * Works identically whether `match.winTowns` is enabled or disabled.
 */
export function stepGenevaPowerContracts(match, dtSec, {
    genevaFaction = "factionC",
    powerFeeds = {},
    config = GENEVA_CONTRACT_DEFAULTS
} = {}) {
    if (!match || !Array.isArray(match.neutralTowns)) return [];
    const dt = Math.max(0, Number(dtSec) || 0);
    const cfg = { ...GENEVA_CONTRACT_DEFAULTS, ...(config || {}) };
    const minutes = dt / 60;
    const updated = [];

    for (const town of match.neutralTowns) {
        if (!town) continue;
        if (!town.powerContract) initGenevaContract(town, cfg);
        const c = town.powerContract;
        const feed = powerFeeds[town.id] || town.powerFeed || null;

        // If Geneva switched this town off, check if a rival side lights it instead
        if (c.switchedOff) {
            c.delivering = false;
            c.billingActive = false;
            c.streetLightsPowered = false;
            if (feed && feed.lineIntact !== false && feed.cleanPowerDelivered && feed.providerSide && feed.providerSide !== genevaFaction) {
                adjustTrust(town, feed.providerSide, cfg.freeTrustPerMin * minutes);
                c.providerSide = feed.providerSide;
            }
            updated.push(c);
            continue;
        }

        // Only clean power over an intact line qualifies for Geneva's contract
        const cleanOn = Boolean(feed && feed.providerSide === genevaFaction && feed.cleanPowerDelivered === true && feed.lineIntact !== false);
        if (!cleanOn) {
            c.delivering = false;
            c.billingActive = false;
            c.streetLightsPowered = false;
            updated.push(c);
            continue;
        }

        c.providerSide = genevaFaction;
        c.delivering = true;
        c.streetLightsPowered = true;

        if (c.freeRemainingSec > 0) {
            const freeSlice = Math.min(c.freeRemainingSec, dt);
            c.freeRemainingSec = Math.max(0, Math.round((c.freeRemainingSec - freeSlice) * 100) / 100);
            c.billingActive = false;
            adjustTrust(town, genevaFaction, cfg.freeTrustPerMin * (freeSlice / 60));

            const billSlice = dt - freeSlice;
            if (billSlice > 0) {
                c.billingActive = true;
                applyBill(match, c, genevaFaction, cfg, billSlice / 60);
            }
        } else {
            c.billingActive = true;
            applyBill(match, c, genevaFaction, cfg, minutes);
        }
        updated.push(c);
    }
    return updated;
}

function applyBill(match, c, faction, cfg, minutes) {
    if (minutes <= 0) return;
    const pool = getPool(match, faction);
    c.accumFood += cfg.foodPerMin * minutes;
    c.accumCopper += cfg.copperPerMin * minutes;
    if (c.accumFood >= 1) {
        const pay = Math.floor(c.accumFood);
        c.accumFood -= pay;
        c.paidFood += pay;
        pool.food = (Number(pool.food) || 0) + pay;
    }
    if (c.accumCopper >= 1) {
        const pay = Math.floor(c.accumCopper);
        c.accumCopper -= pay;
        c.paidCopper += pay;
        pool.copper = (Number(pool.copper) || 0) + pay;
    }
}

/**
 * Human-readable panel status showing how long light stays free, billing rate,
 * or switched-off status.
 */
export function formatContractPanelStatus(town) {
    const c = town?.powerContract;
    if (!c) return { state: "none", freeRemainingSec: 0, label: "No power contract" };
    if (c.switchedOff) return { state: "switched-off", freeRemainingSec: c.freeRemainingSec, label: "Switched off by Geneva" };
    if (!c.delivering) return { state: "no-power", freeRemainingSec: c.freeRemainingSec, label: "No clean power delivered" };
    if (c.freeRemainingSec > 0) {
        const s = Math.ceil(c.freeRemainingSec);
        const mins = Math.floor(s / 60);
        const rem = s % 60;
        const timeStr = mins > 0 ? `${mins}m ${rem}s` : `${rem}s`;
        return { state: "free", freeRemainingSec: c.freeRemainingSec, label: `Light free for ${timeStr}` };
    }
    return {
        state: "billing",
        freeRemainingSec: 0,
        label: `Billing: ${GENEVA_CONTRACT_DEFAULTS.foodPerMin} food, ${GENEVA_CONTRACT_DEFAULTS.copperPerMin} copper/min`
    };
}
