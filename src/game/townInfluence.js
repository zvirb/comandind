/**
 * TW11 — Winning over towns: liaison (UNCC), propaganda (NALF) and advertising (GEC).
 *
 * Pure ESM module (zero bare `.json` imports, zero DOM/PIXI deps) so
 * HeadlessMatchRunner runs cleanly.
 *
 * Core invariant ("Deeds beat words"):
 * - Words alone can NEVER lift a side's trust above WORDS_TRUST_CAP (50 / 100).
 * - Shelling a town immediately wipes all word-based trust for the attacker.
 * - When two sides talk in the same town, the side with stronger deeds is heard
 *   and the rival is booed.
 * - Only one envoy per side counts in a given town.
 * - In a town that hates an envoy's side (trust < HOSTILE_PELT_THRESHOLD), the
 *   unarmed envoy is pelted with vegetables and leaves.
 */

export const WORDS_TRUST_CAP = 50;
export const HOSTILE_PELT_THRESHOLD = 20;
export const RELIEF_PARCEL_INTERVAL_SEC = 120;
export const GEC_FREE_PERIOD_EXTENSION_SEC = 60;
export const CELL_HIDE_SPEED_MULTIPLIER = 1.5;

export const ENVOY_ROLES = Object.freeze({
    factionA: Object.freeze({
        side: "factionA",
        label: "UNCC Liaison Officer",
        unitId: "liaison-officer",
        buildingId: "civil-affairs-office",
        posterPrefix: "a-prop-poster-",
        leafletSprite: "a-prop-leaflets-falling",
        trustRatePerMin: 3.0,
        deliveryTrustMultiplier: 1.25,
        calmsUnrest: true,
        revealsShortages: true,
        wearsOff: false,
        decayRatePerMin: 0,
        reason: "Talks with elders, reveals shortages and calms unrest after fighting"
    }),
    factionB: Object.freeze({
        side: "factionB",
        label: "NALF Street Speaker",
        unitId: "street-speaker",
        buildingId: "print-shop",
        posterPrefix: "b-prop-poster-",
        leafletSprite: "b-prop-leaflets-falling",
        trustRatePerMin: 6.0,
        doubtRatePerMin: 8.0,
        wearsOff: true,
        decayRatePerMin: 2.5,
        speedsCellHiding: true,
        printsLeaflets: true,
        reason: "Gathers a crowd, pastes posters and makes towns doubt their favoured side"
    }),
    factionC: Object.freeze({
        side: "factionC",
        label: "GEC Sales Representative",
        unitId: "sales-representative",
        buildingId: "exhibition-pavilion",
        posterPrefix: "c-prop-poster-",
        leafletSprite: "c-prop-leaflets-falling",
        trustRateLightsOnPerMin: 7.5,
        trustDecayLightsOffPerMin: 15.0,
        wearsOff: true,
        drawsVisitors: true,
        extendsPowerFreePeriod: true,
        reason: "Shows electric light, a cooker and a radio on the square to win a power contract"
    })
});

const SIDES = Object.freeze(["factionA", "factionB", "factionC"]);

function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
}

function emptySideMap(val = 0) {
    return { factionA: val, factionB: val, factionC: val };
}

export function createTownInfluenceState(init = {}) {
    const mergeSides = (src, fallback) => ({
        factionA: Number.isFinite(Number(src?.factionA)) ? Number(src.factionA) : fallback,
        factionB: Number.isFinite(Number(src?.factionB)) ? Number(src.factionB) : fallback,
        factionC: Number.isFinite(Number(src?.factionC)) ? Number(src.factionC) : fallback
    });
    return {
        deedsTrust: mergeSides(init.deedsTrust, 30),
        wordsTrust: mergeSides(init.wordsTrust, 0),
        tempDoubt: mergeSides(init.tempDoubt, 0),
        deedsScore: mergeSides(init.deedsScore, 0),
        envoys: Array.isArray(init.envoys) ? init.envoys.map((e) => ({ ...e })) : [],
        posters: Array.isArray(init.posters) ? init.posters.map((p) => ({ ...p })) : [],
        leaflets: Array.isArray(init.leaflets) ? init.leaflets.map((l) => ({ ...l })) : [],
        booedSides: Array.isArray(init.booedSides) ? [...init.booedSides] : [],
        peltedEvents: Array.isArray(init.peltedEvents) ? init.peltedEvents.map((e) => ({ ...e })) : [],
        revealedShortagesTo: Array.isArray(init.revealedShortagesTo) ? [...init.revealedShortagesTo] : [],
        reliefTimerSec: Number.isFinite(Number(init.reliefTimerSec)) ? Number(init.reliefTimerSec) : 0,
        reliefParcelsSent: Number.isFinite(Number(init.reliefParcelsSent)) ? Number(init.reliefParcelsSent) : 0,
        powerContractDemand: Number.isFinite(Number(init.powerContractDemand)) ? Number(init.powerContractDemand) : 0,
        powerFreePeriodBonusSec: Number.isFinite(Number(init.powerFreePeriodBonusSec)) ? Number(init.powerFreePeriodBonusSec) : 0,
        pavilionVisitors: Number.isFinite(Number(init.pavilionVisitors)) ? Number(init.pavilionVisitors) : 0,
        unrest: Number.isFinite(Number(init.unrest)) ? Number(init.unrest) : 0
    };
}

export function initTownInfluence(town, init = {}) {
    if (!town) return null;
    if (!town.influenceState) {
        town.influenceState = createTownInfluenceState(init);
    }
    return town.influenceState;
}

export function getEffectiveTrust(town, side) {
    const st = initTownInfluence(town);
    if (!st || !SIDES.includes(side)) return 0;
    const raw = (st.deedsTrust[side] || 0) + (st.wordsTrust[side] || 0) - (st.tempDoubt[side] || 0);
    return clamp(raw, 0, 100);
}

export function addDeed(town, side, { trustDelta = 0, scoreDelta = 0, delivered = false } = {}) {
    const st = initTownInfluence(town);
    if (!st || !SIDES.includes(side)) return 0;
    let mult = 1;
    if (delivered && side === "factionA" && hasActiveEnvoy(st, "factionA")) {
        mult = ENVOY_ROLES.factionA.deliveryTrustMultiplier;
    }
    const applied = trustDelta * mult;
    st.deedsTrust[side] = clamp((st.deedsTrust[side] || 0) + applied, 0, 100);
    st.deedsScore[side] = (st.deedsScore[side] || 0) + (scoreDelta || applied);
    return applied;
}

export function recordTownShelling(town, attackerSide, severity = 15) {
    const st = initTownInfluence(town);
    if (!st || !SIDES.includes(attackerSide)) return;
    // Shelling wipes everything words won in this town.
    st.wordsTrust[attackerSide] = 0;
    st.deedsTrust[attackerSide] = clamp((st.deedsTrust[attackerSide] || 0) - severity, 0, 100);
    st.deedsScore[attackerSide] = (st.deedsScore[attackerSide] || 0) - severity * 1.5;
    st.unrest = clamp(st.unrest + severity, 0, 100);
}

export function hasActiveEnvoy(state, side) {
    return Boolean(state?.envoys?.some((e) => e.side === side && !e.evicted));
}

export function assignEnvoy(town, side, entityId, opts = {}) {
    const st = initTownInfluence(town);
    if (!st || !ENVOY_ROLES[side]) return { ok: false, reason: "invalid_side" };
    const trust = getEffectiveTrust(town, side);
    if (trust < HOSTILE_PELT_THRESHOLD && !opts.ignoreHostility) {
        const evt = { side, entityId, reason: "pelted_with_vegetables", trust };
        st.peltedEvents.push(evt);
        return { ok: false, pelted: true, retreated: true, event: evt };
    }
    const existing = st.envoys.find((e) => e.side === side && !e.evicted);
    if (existing) {
        // One of a side counts per town; additional envoys register but do not stack.
        return { ok: true, counts: false, activeEntityId: existing.entityId };
    }
    const rec = {
        side,
        entityId,
        unitId: ENVOY_ROLES[side].unitId,
        active: true,
        evicted: false
    };
    st.envoys.push(rec);
    return { ok: true, counts: true, envoy: rec };
}

export function removeEnvoy(town, entityId) {
    const st = initTownInfluence(town);
    if (!st) return false;
    const before = st.envoys.length;
    st.envoys = st.envoys.filter((e) => e.entityId !== entityId);
    return st.envoys.length < before;
}

export function putUpPoster(town, side, index = 1) {
    const st = initTownInfluence(town);
    if (!st || !ENVOY_ROLES[side]) return null;
    const num = String(((index - 1) % 8) + 1).padStart(2, "0");
    const spriteId = `${ENVOY_ROLES[side].posterPrefix}${num}`;
    // Rival posters paste over the most recent poster from another side
    const other = st.posters.find((p) => p.side !== side && p.state === "whole");
    if (other) {
        other.state = "pasted-over";
        other.pastedBy = side;
    }
    const poster = { side, spriteId, state: "whole" };
    st.posters.push(poster);
    if (st.posters.length > 24) st.posters.splice(0, st.posters.length - 24);
    return poster;
}

export function applyLeafletDrop(town, side, { intensity = 12 } = {}) {
    const st = initTownInfluence(town);
    if (!st || !ENVOY_ROLES[side]) return { ok: false };
    st.leaflets.push({
        side,
        spriteId: ENVOY_ROLES[side].leafletSprite,
        state: "falling",
        intensity
    });
    if (st.leaflets.length > 16) st.leaflets.splice(0, st.leaflets.length - 16);
    // Leaflets make the town doubt the side it trusts most (temporary, wears off).
    const leading = getLeadingSide(town, side);
    if (leading) {
        st.tempDoubt[leading] = clamp((st.tempDoubt[leading] || 0) + intensity, 0, 35);
    }
    return { ok: true, targetSide: leading };
}

export function getCellHidingMultiplier(sideBuildings = []) {
    return sideBuildings.some((b) => (b?.id || b?.type) === "print-shop" && !b?.destroyed)
        ? CELL_HIDE_SPEED_MULTIPLIER
        : 1;
}

export function getLeadingSide(town, excludeSide = null) {
    let best = null;
    let bestVal = -1;
    for (const s of SIDES) {
        if (s === excludeSide) continue;
        const val = getEffectiveTrust(town, s);
        if (val > bestVal) {
            bestVal = val;
            best = s;
        }
    }
    return best;
}

function addWordTrustCapped(st, side, delta) {
    if (delta <= 0) return;
    // Deeds beat words: total (deeds + words) from talking alone never exceeds WORDS_TRUST_CAP.
    const currentTotal = (st.deedsTrust[side] || 0) + (st.wordsTrust[side] || 0);
    if (currentTotal >= WORDS_TRUST_CAP) return;
    const headroom = WORDS_TRUST_CAP - currentTotal;
    const gain = Math.min(delta, headroom);
    st.wordsTrust[side] = (st.wordsTrust[side] || 0) + gain;
}

export function stepTownInfluence(town, dtSeconds, context = {}) {
    if (!town || !Number.isFinite(dtSeconds) || dtSeconds <= 0) return null;
    const st = initTownInfluence(town);
    const dtMin = dtSeconds / 60;
    const lightsOn = Boolean(context.powerOn ?? town.powerOn ?? town.serviceState?.powerCovered ?? false);
    const buildingsBySide = context.buildingsBySide || {};
    const shortages = Array.isArray(context.shortages) ? context.shortages : [];

    // 1. Check hostility: evict & pelt unarmed envoys in towns that hate their side
    const surviving = [];
    for (const envoy of st.envoys) {
        if (envoy.evicted) continue;
        const trust = getEffectiveTrust(town, envoy.side);
        if (trust < HOSTILE_PELT_THRESHOLD) {
            st.peltedEvents.push({ side: envoy.side, entityId: envoy.entityId, reason: "pelted_with_vegetables", trust });
        } else {
            surviving.push(envoy);
        }
    }
    st.envoys = surviving;

    // 2. Deduplicate: one envoy per side counts per town
    const activeSides = [];
    const seen = new Set();
    for (const e of st.envoys) {
        if (!seen.has(e.side)) {
            seen.add(e.side);
            activeSides.push(e.side);
        }
    }

    // 3. Two sides in one town -> people listen to better deeds, boo the other(s)
    st.booedSides = [];
    let heardSides = activeSides;
    if (activeSides.length >= 2) {
        let bestSide = activeSides[0];
        let bestDeeds = st.deedsScore[bestSide] || 0;
        for (let i = 1; i < activeSides.length; i += 1) {
            const s = activeSides[i];
            const score = st.deedsScore[s] || 0;
            if (score > bestDeeds) {
                bestDeeds = score;
                bestSide = s;
            }
        }
        heardSides = [bestSide];
        st.booedSides = activeSides.filter((s) => s !== bestSide);
    }

    // 4. Temporary effects decay naturally ("wears off")
    for (const s of SIDES) {
        if (st.tempDoubt[s] > 0) {
            st.tempDoubt[s] = Math.max(0, st.tempDoubt[s] - ENVOY_ROLES.factionB.decayRatePerMin * dtMin);
        }
    }
    if (st.wordsTrust.factionB > 0 && !heardSides.includes("factionB")) {
        st.wordsTrust.factionB = Math.max(0, st.wordsTrust.factionB - ENVOY_ROLES.factionB.decayRatePerMin * dtMin);
    }
    // Geneva: falls 2x as fast when lights go out!
    if (!lightsOn && st.wordsTrust.factionC > 0) {
        st.wordsTrust.factionC = Math.max(0, st.wordsTrust.factionC - ENVOY_ROLES.factionC.trustDecayLightsOffPerMin * dtMin);
    }

    // 5. Apply each heard side's active envoy effect
    for (const side of heardSides) {
        if (side === "factionA") {
            addWordTrustCapped(st, "factionA", ENVOY_ROLES.factionA.trustRatePerMin * dtMin);
            if (st.unrest > 0) st.unrest = Math.max(0, st.unrest - 12 * dtMin);
            if (!st.revealedShortagesTo.includes("factionA")) {
                st.revealedShortagesTo.push("factionA");
            }
        } else if (side === "factionB") {
            addWordTrustCapped(st, "factionB", ENVOY_ROLES.factionB.trustRatePerMin * dtMin);
            const leading = getLeadingSide(town, "factionB");
            if (leading) {
                st.tempDoubt[leading] = clamp((st.tempDoubt[leading] || 0) + ENVOY_ROLES.factionB.doubtRatePerMin * dtMin, 0, 35);
            }
            if (st.posters.length === 0 || st.posters[st.posters.length - 1].side !== "factionB") {
                putUpPoster(town, "factionB", (st.posters.length % 8) + 1);
            }
        } else if (side === "factionC") {
            if (lightsOn) {
                addWordTrustCapped(st, "factionC", ENVOY_ROLES.factionC.trustRateLightsOnPerMin * dtMin);
            }
            st.powerContractDemand = clamp(st.powerContractDemand + 10 * dtMin, 0, 100);
            st.powerFreePeriodBonusSec = GEC_FREE_PERIOD_EXTENSION_SEC;
            if (st.posters.length === 0 || st.posters[st.posters.length - 1].side !== "factionC") {
                putUpPoster(town, "factionC", (st.posters.length % 8) + 1);
            }
        }
    }

    // 6. Special building side-effects
    if (buildingsBySide.factionA?.includes("civil-affairs-office")) {
        st.reliefTimerSec += dtSeconds;
        while (st.reliefTimerSec >= RELIEF_PARCEL_INTERVAL_SEC) {
            st.reliefTimerSec -= RELIEF_PARCEL_INTERVAL_SEC;
            st.reliefParcelsSent += 1;
            addDeed(town, "factionA", { trustDelta: 1.5, scoreDelta: 2, delivered: false });
        }
    }
    if (buildingsBySide.factionC?.includes("exhibition-pavilion")) {
        st.pavilionVisitors = Math.min(200, st.pavilionVisitors + Math.max(0, 4 * dtMin));
    }

    // 7. Settle falling leaflets to lying
    for (const l of st.leaflets) {
        if (l.state === "falling") l.state = "lying";
    }

    return getTownInfluenceSummary(town, shortages);
}

export function getTownInfluenceSummary(town, shortages = []) {
    const st = initTownInfluence(town);
    const trust = emptySideMap(0);
    for (const s of SIDES) trust[s] = getEffectiveTrust(town, s);
    const speakers = [];
    const seen = new Set();
    for (const e of st.envoys) {
        if (seen.has(e.side) || e.evicted) continue;
        seen.add(e.side);
        const role = ENVOY_ROLES[e.side];
        speakers.push({
            side: e.side,
            label: role.label,
            entityId: e.entityId,
            booed: st.booedSides.includes(e.side),
            wordsTrust: Number((st.wordsTrust[e.side] || 0).toFixed(2)),
            reason: st.booedSides.includes(e.side)
                ? "Booed — rival has stronger deeds here"
                : role.reason
        });
    }
    return {
        trust,
        speakers,
        posters: st.posters.slice(-8),
        leaflets: st.leaflets.slice(-8),
        booedSides: [...st.booedSides],
        peltedCount: st.peltedEvents.length,
        revealedShortages: st.revealedShortagesTo.includes("factionA") ? [...shortages] : [],
        powerContractDemand: st.powerContractDemand,
        powerFreePeriodBonusSec: st.powerFreePeriodBonusSec,
        reliefParcelsSent: st.reliefParcelsSent,
        pavilionVisitors: Math.floor(st.pavilionVisitors),
        unrest: st.unrest
    };
}

export function stepAllTownInfluence(match, dtSeconds) {
    const towns = match?.neutralTowns;
    if (!Array.isArray(towns)) return;
    for (const town of towns) {
        if (!town) continue;
        stepTownInfluence(town, dtSeconds, {});
    }
}
