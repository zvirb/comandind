/**
 * Geneva's power contracts (EC24).
 *
 * Pure deterministic module: no PIXI, DOM, or JSON imports (Node v20 worker safe).
 * Mirrors `genevaPowerContract` in `public/assets/data/rules.json` (verified in Jest).
 * `stepNeutralTowns` steps it with the line that really feeds each town.
 * Only clean power counts; dirty power or a cut line stops billing immediately.
 * Works whether or not Win the towns is enabled.
 */

import { addFactionResource } from "../../game/matchState.js";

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

function adjustTrust(town, faction, delta) {
    if (!town || !faction) return;
    if (!town.trust) town.trust = {};
    town.trust[faction] = clamp((Number(town.trust[faction]) || 0) + delta, 0, 100);
}

/** Trust that grows slowly: towns keep two decimals, so the crumbs of each step are saved up first. */
function growTrust(town, c, side, delta) {
    c.trustCarry = (c.trustCarry || 0) + delta;
    if (c.trustCarry < 0.1) return;
    adjustTrust(town, side, c.trustCarry);
    c.trustCarry = 0;
}

export function initGenevaContract(town, config = GENEVA_CONTRACT_DEFAULTS) {
    const cfg = { ...GENEVA_CONTRACT_DEFAULTS, ...(config || {}) };
    const contract = {
        providerSide: null,
        freeRemainingSec: cfg.freePeriodSec,
        bonusSec: 0,
        trustCarry: 0,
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
            c.switchedOffBy = genevaFaction;
            Object.assign(town, { power: 0, powered: false, poweredBy: null, lit: false });
            adjustTrust(town, genevaFaction, -cfg.cutoffTrustPenalty);
        }
    } else {
        c.switchedOff = false;
    }
    return c;
}

/** The side that switched this town off and so sends it no power, or null. */
export function switchedOffBy(town) {
    return town?.powerContract?.switchedOff ? town.powerContract.switchedOffBy : null;
}

/** An order of a Geneva side: only the side whose contract it is can switch. */
export function orderGenevaTownPower(town, side, enabled, config) {
    const c = town?.powerContract;
    if (!c || (c.switchedOff ? c.switchedOffBy : c.delivering && c.providerSide) !== side) return { ok: false, reason: "no_contract" };
    setGenevaTownPower(town, enabled, { genevaFaction: side, config });
    return { ok: true, townId: town.id, enabled: Boolean(enabled) };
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
            if (feed && feed.lineIntact !== false && feed.cleanPowerDelivered && feed.providerSide && feed.providerSide !== (c.switchedOffBy ?? genevaFaction)) {
                growTrust(town, c, feed.providerSide, cfg.freeTrustPerMin * minutes);
                c.providerSide = feed.providerSide;
            }
            updated.push(c);
            continue;
        }

        // Only clean power over an intact line qualifies for Geneva's contract
        const cleanOn = Boolean(feed && (feed.isGeneva ?? feed.providerSide === genevaFaction) && feed.cleanPowerDelivered === true && feed.lineIntact !== false);
        if (!cleanOn) {
            c.delivering = false;
            c.billingActive = false;
            c.streetLightsPowered = false;
            updated.push(c);
            continue;
        }

        const side = feed.providerSide;
        c.providerSide = side;
        c.delivering = true;
        c.streetLightsPowered = true;

        // A sales representative in the town wins it some more free time (TW11).
        const bonusSec = town.influenceState?.powerFreePeriodBonusSec || 0;
        if (bonusSec > (c.bonusSec || 0)) {
            c.freeRemainingSec += bonusSec - (c.bonusSec || 0);
            c.bonusSec = bonusSec;
        }

        if (c.freeRemainingSec > 0) {
            const freeSlice = Math.min(c.freeRemainingSec, dt);
            c.freeRemainingSec = Math.max(0, Math.round((c.freeRemainingSec - freeSlice) * 1e6) / 1e6);
            c.billingActive = false;
            growTrust(town, c, side, cfg.freeTrustPerMin * (freeSlice / 60));

            const billSlice = dt - freeSlice;
            if (billSlice > 0) {
                c.billingActive = true;
                applyBill(match, c, side, cfg, billSlice / 60);
            }
        } else {
            c.billingActive = true;
            applyBill(match, c, side, cfg, minutes);
        }
        updated.push(c);
    }
    return updated;
}

function applyBill(match, c, faction, cfg, minutes) {
    if (minutes <= 0) return;
    c.accumFood += cfg.foodPerMin * minutes;
    c.accumCopper += cfg.copperPerMin * minutes;
    if (c.accumFood >= 1) {
        const pay = Math.floor(c.accumFood);
        c.accumFood -= pay;
        c.paidFood += pay;
        addFactionResource(match, faction, "food", pay);
    }
    if (c.accumCopper >= 1) {
        const pay = Math.floor(c.accumCopper);
        c.accumCopper -= pay;
        c.paidCopper += pay;
        addFactionResource(match, faction, "copper", pay);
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
