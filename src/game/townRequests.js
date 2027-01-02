/**
 * TW22 — Towns ask players, and players ask towns.
 *
 * Pure ESM module (zero bare `.json` imports, zero DOM/PIXI dependencies) so
 * HeadlessMatchRunner runs cleanly. Mirrors `public/locales/en/town-requests.json`.
 */

import { orderGenevaTownPower } from "../ecs/economy/powerContracts.js";

export const TOWN_REQUEST_STRINGS = {
    townRequests: {
        concrete_homes: "Concrete for six homes",
        escort: "Escort for a supply cart",
        doctor: "Doctor for the clinic",
        less_smoke: "Cut smoke near our streets",
        trouble_aid: "Help with town trouble"
    },
    playerRequests: {
        base_room: "Room near town for a base",
        road_link: "Build a road link",
        clinic_access: "Clinic access for troops",
        warehouse_use: "Use of a town warehouse",
        wounded_shelter: "Shelter for wounded soldiers",
        embargo_rival: "Stop trading with a rival"
    },
    reasons: {
        accepted: "The mayor agrees.",
        trust_too_low: "Trust is too low for that request.",
        opposite_pact_active: "An opposite pact is already in force.",
        town_lost: "The town was lost.",
        already_open: "A request is already open for this side.",
        temper_refusal: "The mayor's temper turns that down for now."
    }
};

export const TOWN_REQUEST_KINDS = Object.freeze([
    "concrete_homes",
    "escort",
    "doctor",
    "less_smoke",
    "trouble_aid"
]);

export const PLAYER_REQUEST_KINDS = Object.freeze({
    base_room: 55,
    road_link: 40,
    clinic_access: 35,
    warehouse_use: 50,
    wounded_shelter: 45,
    embargo_rival: 70
});

export const TRUST_DELTAS = Object.freeze({
    kept: 12,
    refused: -3,
    ignored: -4,
    broken: -10 // strictly worse than refusing
});

export const SPONSOR_TRUST_FLOOR = 35;

export const MAYOR_TEMPERS = Object.freeze(["cautious", "pragmatic", "proud", "warm"]);

const TEMPER_MODIFIER = Object.freeze({
    cautious: 5,
    pragmatic: 0,
    proud: 8,
    warm: -5
});

function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
}

function readTrust(town, side) {
    if (town.trust && Number.isFinite(Number(town.trust[side]))) {
        return Number(town.trust[side]);
    }
    if (town.influenceState?.deedsTrust && Number.isFinite(Number(town.influenceState.deedsTrust[side]))) {
        const d = town.influenceState.deedsTrust[side] || 0;
        const w = town.influenceState.wordsTrust?.[side] || 0;
        const dbt = town.influenceState.tempDoubt?.[side] || 0;
        return clamp(d + w - dbt, 0, 100);
    }
    return 40;
}

function adjustTrust(town, side, delta) {
    if (!town.trust) town.trust = {};
    const cur = readTrust(town, side);
    town.trust[side] = clamp(cur + delta, 0, 100);
    return town.trust[side];
}

export function createTownRequestState(init = {}) {
    return {
        nextId: Number.isInteger(init.nextId) ? init.nextId : 1,
        temper: MAYOR_TEMPERS.includes(init.temper) ? init.temper : "pragmatic",
        requests: Array.isArray(init.requests) ? init.requests.map((r) => ({ ...r })) : [],
        pacts: Array.isArray(init.pacts) ? init.pacts.map((p) => ({ ...p })) : [],
        fundedBuildings: Array.isArray(init.fundedBuildings) ? init.fundedBuildings.map((b) => ({ ...b })) : [],
        history: Array.isArray(init.history) ? init.history.map((h) => ({ ...h })) : []
    };
}

export function initTownRequests(town, init = {}) {
    if (!town) return null;
    if (!town.requestState) {
        town.requestState = createTownRequestState(init);
    }
    return town.requestState;
}

export function issueTownRequest(town, side, { kind, cause = "", amount = 1, deadlineSec = 180, simSec = 0 } = {}) {
    const st = initTownRequests(town);
    if (!st || town.lost) return { ok: false, reason: "town_lost" };
    if (!TOWN_REQUEST_KINDS.includes(kind)) return { ok: false, reason: "unknown_kind" };
    const already = st.requests.find((r) => r.side === side && (r.status === "open" || r.status === "accepted"));
    if (already) return { ok: false, reason: "already_open", existingId: already.id };

    const req = {
        id: `req-${st.nextId}`,
        side,
        kind,
        cause: cause || TOWN_REQUEST_STRINGS.townRequests[kind],
        amount,
        status: "open",
        issuedAtSec: simSec,
        deadlineSec: simSec + deadlineSec
    };
    st.nextId += 1;
    st.requests.push(req);
    return { ok: true, request: { ...req } };
}

export function respondToTownRequest(town, requestId, side, response) {
    const st = initTownRequests(town);
    if (!st || town.lost) return { ok: false, reason: "town_lost" };
    const req = st.requests.find((r) => r.id === requestId && r.side === side);
    if (!req || req.status !== "open") return { ok: false, reason: "request_not_open" };

    if (response === "accept") {
        req.status = "accepted";
        return { ok: true, status: "accepted", trustDelta: 0 };
    }
    if (response === "refuse") {
        req.status = "refused";
        adjustTrust(town, side, TRUST_DELTAS.refused);
        st.history.push({ ...req });
        return { ok: true, status: "refused", trustDelta: TRUST_DELTAS.refused };
    }
    if (response === "ignore") {
        req.status = "ignored";
        adjustTrust(town, side, TRUST_DELTAS.ignored);
        st.history.push({ ...req });
        return { ok: true, status: "ignored", trustDelta: TRUST_DELTAS.ignored };
    }
    return { ok: false, reason: "invalid_response" };
}

export function completeTownRequest(town, requestId, side) {
    const st = initTownRequests(town);
    if (!st || town.lost) return { ok: false, reason: "town_lost" };
    const req = st.requests.find((r) => r.id === requestId && r.side === side);
    if (!req || (req.status !== "accepted" && req.status !== "open")) {
        return { ok: false, reason: "request_not_active" };
    }
    req.status = "kept";
    adjustTrust(town, side, TRUST_DELTAS.kept);
    st.history.push({ ...req });
    return { ok: true, status: "kept", trustDelta: TRUST_DELTAS.kept };
}

export function submitPlayerRequest(town, side, { kind, targetSide = null, simSec = 0 } = {}) {
    const st = initTownRequests(town);
    if (!st || town.lost) {
        return { ok: false, accepted: false, reason: "town_lost", message: TOWN_REQUEST_STRINGS.reasons.town_lost };
    }
    const baseReq = PLAYER_REQUEST_KINDS[kind];
    if (!Number.isFinite(baseReq)) {
        return { ok: false, accepted: false, reason: "unknown_kind", message: "Unknown request." };
    }
    const trustHave = readTrust(town, side);
    const trustRequired = clamp(baseReq + (TEMPER_MODIFIER[st.temper] || 0), 10, 95);

    if (kind === "embargo_rival" && targetSide) {
        const opposite = st.pacts.find((p) => p.kind === "embargo_rival" && p.side === targetSide && p.targetSide === side);
        if (opposite && readTrust(town, opposite.side) >= trustHave) {
            return {
                ok: true,
                accepted: false,
                reason: "opposite_pact_active",
                message: TOWN_REQUEST_STRINGS.reasons.opposite_pact_active,
                trustRequired,
                trustHave
            };
        }
        if (opposite) {
            st.pacts = st.pacts.filter((p) => p !== opposite);
        }
    }

    if (trustHave < trustRequired) {
        const reason = trustHave >= baseReq ? "temper_refusal" : "trust_too_low";
        return {
            ok: true,
            accepted: false,
            reason,
            message: TOWN_REQUEST_STRINGS.reasons[reason],
            trustRequired,
            trustHave
        };
    }

    const pact = { side, kind, targetSide, grantedAtSec: simSec };
    st.pacts.push(pact);
    return {
        ok: true,
        accepted: true,
        reason: "accepted",
        message: TOWN_REQUEST_STRINGS.reasons.accepted,
        trustRequired,
        trustHave,
        pact
    };
}

export function fundTownBuilding(town, side, { buildingId, cost = 0 } = {}) {
    const st = initTownRequests(town);
    if (!st || town.lost) return { ok: false, reason: "town_lost" };
    if (!buildingId) return { ok: false, reason: "missing_building" };
    const rec = {
        buildingId,
        owner: town.id, // Always belongs to the town!
        sponsorSide: side,
        cost: Math.max(0, Number(cost || 0))
    };
    st.fundedBuildings.push(rec);
    return { ok: true, building: { ...rec } };
}

export function isFundedBuildingServing(town, buildingId, side) {
    const st = initTownRequests(town);
    if (!st || town.lost) return false;
    const rec = st.fundedBuildings.find((b) => b.buildingId === buildingId && b.sponsorSide === side);
    if (!rec) return false;
    return readTrust(town, side) >= SPONSOR_TRUST_FLOOR;
}

export function stepTownRequests(town, dtSeconds, context = {}) {
    const st = initTownRequests(town);
    if (!st) return null;
    const simSec = Number.isFinite(Number(context.simSec)) ? Number(context.simSec) : (Number(town._reqClockSec || 0) + dtSeconds);
    town._reqClockSec = simSec;

    if (town.lost) {
        for (const r of st.requests) {
            if (r.status === "open" || r.status === "accepted") {
                r.status = "cancelled_town_lost";
                st.history.push({ ...r });
            }
        }
        st.requests = [];
        return st;
    }

    const remaining = [];
    for (const r of st.requests) {
        if (r.status !== "open" && r.status !== "accepted") {
            continue;
        }
        if (simSec >= r.deadlineSec) {
            if (r.status === "accepted") {
                r.status = "broken";
                adjustTrust(town, r.side, TRUST_DELTAS.broken);
            } else {
                r.status = "ignored";
                adjustTrust(town, r.side, TRUST_DELTAS.ignored);
            }
            st.history.push({ ...r });
        } else {
            remaining.push(r);
        }
    }
    st.requests = remaining;
    return st;
}

export function applyTownRequestCommand(match, payload, context = {}) {
    const town = (match?.neutralTowns || []).find((t) => t && t.id === payload?.townId);
    if (!town) return { ok: false, reason: "town_not_found" };
    const side = payload.side || context.playerId || "factionA";
    const action = payload.action;

    if (action === "respond") {
        return respondToTownRequest(town, payload.requestId, side, payload.response);
    }
    if (action === "complete") {
        return completeTownRequest(town, payload.requestId, side);
    }
    if (action === "player_request") {
        return submitPlayerRequest(town, side, {
            kind: payload.kind,
            targetSide: payload.targetSide || null,
            simSec: Number(context.simSec || 0)
        });
    }
    if (action === "fund_building") {
        return fundTownBuilding(town, side, { buildingId: payload.buildingId, cost: payload.cost });
    }
    if (action === "set_power") {
        return orderGenevaTownPower(town, context.playerId, payload.enabled === true, context.rules?.genevaPowerContract);
    }
    return { ok: false, reason: "unknown_action" };
}

export function stepAllTownRequests(match, dtSeconds) {
    const towns = match?.neutralTowns;
    if (!Array.isArray(towns)) return;
    for (const town of towns) {
        if (!town || !town.requestState) continue;
        stepTownRequests(town, dtSeconds, {});
    }
}
