/**
 * UI39 — Pure view-model builder for the Town Panel.
 *
 * Zero DOM / PIXI / JSON imports so HeadlessMatchRunner and Node Jest suites
 * can exercise every state cleanly.
 *
 * Colour-blind safe: every status, temper, and alert carries both an explicit
 * geometric symbol/icon AND a short text label — never colour alone.
 */

import {
    MAYOR_TEMPERS,
    PLAYER_REQUEST_KINDS,
    TOWN_REQUEST_STRINGS
} from "../game/townRequests.js";
import { totalPopulation } from "../game/townPopulation.js";
import { formatContractPanelStatus } from "../ecs/economy/powerContracts.js";

const TEMPER_META = Object.freeze({
    cautious: { label: "Cautious", symbol: "◇", thresholdDelta: 5, tone: "warn" },
    pragmatic: { label: "Pragmatic", symbol: "●", thresholdDelta: 0, tone: "neutral" },
    proud: { label: "Proud", symbol: "▲", thresholdDelta: 8, tone: "caution" },
    warm: { label: "Warm", symbol: "♥", thresholdDelta: -5, tone: "good" }
});

const STATUS_META = Object.freeze({
    ok: { symbol: "✓", label: "OK", className: "is-ok" },
    warn: { symbol: "!", label: "Low", className: "is-warn" },
    critical: { symbol: "×", label: "Out", className: "is-critical" }
});

const MAYOR_NAMES = Object.freeze([
    "Elena Novak",
    "Tariq Haddad",
    "Martin Lindholm",
    "Nadia Okafor",
    "Tomasz Kowalski",
    "Sadia Rahman",
    "Arthur Bellamy",
    "Lina Varga"
]);

function hashString(input) {
    let h = 2166136261 >>> 0;
    const s = String(input || "town");
    for (let i = 0; i < s.length; i += 1) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function readTrust(town, side) {
    if (town?.trust && Number.isFinite(Number(town.trust[side]))) {
        return Math.max(0, Math.min(100, Number(town.trust[side])));
    }
    if (town?.influenceState?.deedsTrust && Number.isFinite(Number(town.influenceState.deedsTrust[side]))) {
        const d = town.influenceState.deedsTrust[side] || 0;
        const w = town.influenceState.wordsTrust?.[side] || 0;
        const dbt = town.influenceState.tempDoubt?.[side] || 0;
        return Math.max(0, Math.min(100, d + w - dbt));
    }
    return 40;
}

function readPopulation(town) {
    if (Number.isFinite(town?.population)) return Math.max(0, Math.round(town.population));
    if (town?.populationState) return Math.round(town.populationState.total ?? totalPopulation(town.populationState));
    if (Array.isArray(town?.residents)) return town.residents.length;
    return 0;
}

/** Deterministic SVG mayor portrait (clean 44x44 vector, zero external assets). */
export function buildMayorPortraitSvg(seedInput = "mayor", temper = "pragmatic") {
    const h = hashString(seedInput);
    const skins = ["#f2d1b3", "#e0b08a", "#c68b59", "#8d5b3c"];
    const coats = ["#3b4c5e", "#5b4a3e", "#3d5548", "#4e3f52"];
    const hairs = ["#2b211b", "#4e3a28", "#706861", "#1e1e22"];
    const skin = skins[h % skins.length];
    const coat = coats[(h >>> 3) % coats.length];
    const hair = hairs[(h >>> 6) % hairs.length];
    const hasGlasses = ((h >>> 9) & 1) === 1;
    const collarAccent = temper === "warm" ? "#d9a441" : temper === "proud" ? "#c05248" : temper === "cautious" ? "#5f93b2" : "#9aa8b4";
    const browY = temper === "proud" ? 19 : temper === "cautious" ? 18 : 19;
    const mouthPath = temper === "warm"
        ? "M18 28 Q22 31 26 28"
        : temper === "proud"
            ? "M18 29 Q22 27 26 29"
            : "M18.5 29 L25.5 29";
    const glassesSvg = hasGlasses
        ? "<rect x=\"15.5\" y=\"20\" width=\"5\" height=\"3.5\" rx=\"1\" fill=\"none\" stroke=\"#1e242c\" stroke-width=\"1\"/><rect x=\"23.5\" y=\"20\" width=\"5\" height=\"3.5\" rx=\"1\" fill=\"none\" stroke=\"#1e242c\" stroke-width=\"1\"/><line x1=\"20.5\" y1=\"21.5\" x2=\"23.5\" y2=\"21.5\" stroke=\"#1e242c\" stroke-width=\"1\"/>"
        : "";
    return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 44 44\" width=\"44\" height=\"44\" aria-hidden=\"true\">"
        + "<rect width=\"44\" height=\"44\" rx=\"4\" fill=\"#1e2730\"/>"
        + `<path d="M8 44 Q10 33 22 33 Q34 33 36 44 Z" fill="${coat}"/>`
        + `<polygon points="19,33 22,38 25,33" fill="${collarAccent}"/>`
        + `<circle cx="22" cy="21" r="10" fill="${skin}"/>`
        + `<path d="M12 19 Q12 10 22 10 Q32 10 32 19 Q28 14 22 14 Q16 14 12 19 Z" fill="${hair}"/>`
        + "<circle cx=\"18\" cy=\"21.5\" r=\"1.2\" fill=\"#1a1f24\"/>"
        + "<circle cx=\"26\" cy=\"21.5\" r=\"1.2\" fill=\"#1a1f24\"/>"
        + `<line x1="16" y1="${browY}" x2="20" y2="${browY}" stroke="${hair}" stroke-width="1.2"/>`
        + `<line x1="24" y1="${browY}" x2="28" y2="${browY}" stroke="${hair}" stroke-width="1.2"/>`
        + glassesSvg
        + `<path d="${mouthPath}" fill="none" stroke="#4a2e22" stroke-width="1.4" stroke-linecap="round"/>`
        + "</svg>";
}

/** "water-supply" as people write it: "Water supply". */
const inWords = (id) => {
    const words = String(id).replace(/-/g, " ");
    return words.charAt(0).toUpperCase() + words.slice(1);
};

function resolveBuildPlan(town) {
    const bs = town?.builderState || {};
    if (bs.noRoomLeft || bs.pausedReason === "no-room") {
        return {
            current: "Stopped",
            next: "None",
            reason: String(bs.nextReason || "No dry buildable land left")
        };
    }
    const current = bs.currentBuild
        || bs.activeSite?.role
        || (Array.isArray(bs.activeSites) && bs.activeSites[0]?.role)
        || town?.currentBuild
        || "None";
    const next = bs.nextBuild
        || (Array.isArray(bs.queue) && bs.queue[0]?.role)
        || town?.nextBuild
        || (town?.food <= 0 ? "farm" : !town?.lit ? "town-power-plant" : "clinic");
    let reason = bs.nextReason || town?.buildReason || "";
    if (!reason) {
        if (town?.food <= 0) reason = "Food stores are empty";
        else if (!town?.lit) reason = "No electric light in town";
        else if (next === "clinic") reason = "No clinic within reach";
        else if (next === "school") reason = "No school within reach";
        else if (next === "well" || next === "water-supply") reason = "Not enough water pressure";
        else reason = "Growing steadily";
    }
    return {
        current: inWords(current),
        next: inWords(next),
        reason: inWords(reason)
    };
}

function getOpenRequestForSide(town, viewerSide) {
    const reqs = town?.requestState?.requests;
    if (!Array.isArray(reqs)) return null;
    const req = reqs.find((r) => r && r.side === viewerSide && r.status === "open");
    if (!req) return null;
    return {
        id: req.id,
        kind: req.kind,
        label: TOWN_REQUEST_STRINGS.townRequests[req.kind] || req.kind,
        cause: req.cause || "",
        amount: req.amount || 1,
        deadlineSec: Number.isFinite(req.deadlineSec) ? req.deadlineSec : 0,
        status: req.status,
        canAnswer: !town.lost
    };
}

/** Return map sign markers for every town with an open request for `viewerSide`. */
export function getTownRequestMarkers(towns = [], viewerSide = "factionA") {
    const markers = [];
    for (const town of towns) {
        if (!town || town.lost) continue;
        const req = getOpenRequestForSide(town, viewerSide);
        if (!req) continue;
        const x = Number.isFinite(town.x) ? town.x : (Number.isFinite(town.stationPad?.x) ? town.stationPad.x : 0);
        const y = Number.isFinite(town.y) ? town.y : (Number.isFinite(town.stationPad?.y) ? town.stationPad.y : 0);
        markers.push({
            townId: town.id,
            townName: town.name || town.id,
            requestId: req.id,
            x,
            y,
            symbol: "!",
            label: `${town.name || town.id}: ${req.label}`
        });
    }
    return markers;
}

/** Build a single-line AlertFeed-compatible entry for a town request. */
export function buildTownRequestAlert(town, request) {
    if (!town || !request) return null;
    const label = request.label || TOWN_REQUEST_STRINGS.townRequests[request.kind] || request.kind;
    const x = Number.isFinite(town.x) ? town.x : undefined;
    const y = Number.isFinite(town.y) ? town.y : undefined;
    return {
        id: `town-req-${town.id}-${request.id}`,
        title: `${town.name || town.id} asks for help`,
        detail: String(label),
        iconId: "capture",
        x,
        y,
        count: 1,
        townId: town.id,
        requestId: request.id
    };
}

/** Geneva's power contract with this town (EC24): for its own side always, for others once it runs. */
function describePowerContract(town, viewerSide, isGeneva) {
    const c = town.powerContract;
    const isMine = c && (c.switchedOff ? c.switchedOffBy : c.delivering && c.providerSide) === viewerSide;
    if (!c || (!isGeneva && !c.delivering && !c.switchedOff)) return null;
    const { state, label } = formatContractPanelStatus(town);
    return {
        state,
        label: state === "no-power" ? "None. Bring a line with clean power to the town." : label,
        canSwitch: Boolean(isMine),
        isOn: !c.switchedOff
    };
}

/** Build the complete view-model consumed by `TownPanel`. */
export function buildTownPanelViewModel(town, { viewerSide = "factionA", isGeneva = viewerSide === "factionC", allTowns = [] } = {}) {
    if (!town) return null;
    const h = hashString(town.id || town.name);
    const rawTemper = town.requestState?.temper || town.mayorTemper || MAYOR_TEMPERS[h % MAYOR_TEMPERS.length];
    const temper = TEMPER_META[rawTemper] ? rawTemper : "pragmatic";
    const tMeta = TEMPER_META[temper];
    const mayorName = town.mayorName || MAYOR_NAMES[h % MAYOR_NAMES.length];

    const population = readPopulation(town);
    const food = Math.round(Number(town.food) || 0);
    const foodCap = Math.max(1, Math.round(Number(town.foodCapacity) || 100));
    const lit = Boolean(town.lit || town.powered || Number(town.power) > 0);
    const power = Math.round(Number(town.power) || 0);
    const trust = Math.round(readTrust(town, viewerSide) * 10) / 10;

    const foodStatus = food <= 0 ? "critical" : food < foodCap * 0.25 ? "warn" : "ok";
    const lightStatus = !lit ? "critical" : "ok";
    const trustStatus = trust < 30 ? "critical" : trust < 55 ? "warn" : "ok";
    const peopleStatus = population <= 0 ? "critical" : "ok";

    const metric = (id, iconId, label, valueText, statusKey) => {
        const s = STATUS_META[statusKey] || STATUS_META.ok;
        return {
            id,
            iconId,
            label,
            valueText,
            status: statusKey,
            statusSymbol: s.symbol,
            statusLabel: s.label,
            statusClass: s.className
        };
    };

    const metrics = {
        people: metric("people", "guard", "People", String(population), peopleStatus),
        food: { ...metric("food", "res-food", "Food", `${food}/${foodCap}`, foodStatus), help: "Select a goods truck and right-click the town: it keeps bringing food from your nearest base." },
        light: { ...metric("light", "power", "Light", lit ? (power > 0 ? `Lit (${power})` : "Lit") : "Dark", lightStatus), help: "A power line or a power plant near the town keeps it lit." },
        trust: metric("trust", "capture", "Trust", String(Math.round(trust)), trustStatus)
    };

    const openRequest = getOpenRequestForSide(town, viewerSide);

    const activePacts = Array.isArray(town.requestState?.pacts) ? town.requestState.pacts : [];
    const playerRequests = Object.entries(PLAYER_REQUEST_KINDS).map(([kind, baseMin]) => {
        const requiredTrust = Math.max(0, Math.min(100, baseMin + tMeta.thresholdDelta));
        const label = TOWN_REQUEST_STRINGS.playerRequests[kind] || kind;
        let enabled = true;
        let disabledReason = null;
        if (town.lost) {
            enabled = false;
            disabledReason = TOWN_REQUEST_STRINGS.reasons.town_lost;
        } else if (kind === "embargo_rival" && activePacts.some((p) => p.kind === "embargo_rival" && p.side !== viewerSide)) {
            enabled = false;
            disabledReason = TOWN_REQUEST_STRINGS.reasons.opposite_pact_active;
        } else if (trust < requiredTrust) {
            enabled = false;
            disabledReason = `Trust too low (need ${requiredTrust}, have ${Math.floor(trust)})`;
        }
        return {
            kind,
            label,
            requiredTrust,
            enabled,
            disabledReason
        };
    });

    const askingTowns = (Array.isArray(allTowns) ? allTowns : [])
        .map((t) => {
            const req = getOpenRequestForSide(t, viewerSide);
            return req ? { id: t.id, name: t.name || t.id, requestLabel: req.label, requestId: req.id } : null;
        })
        .filter(Boolean);

    return {
        id: town.id,
        name: town.name || town.id,
        size: town.size || "village",
        lost: Boolean(town.lost),
        mayor: {
            name: mayorName,
            temper,
            temperLabel: tMeta.label,
            temperSymbol: tMeta.symbol,
            temperTone: tMeta.tone,
            portraitSvg: buildMayorPortraitSvg(`${town.id}:${mayorName}`, temper)
        },
        metrics,
        buildPlan: resolveBuildPlan(town),
        openRequest,
        playerRequests,
        askingTowns,
        powerContract: describePowerContract(town, viewerSide, isGeneva),
        lights: {
            mode: town.lightsMode || "on",
            lit: town.lit !== false && town.lightsOn !== false,
            goingDarkMs: Math.max(0, Math.round(Number(town.goingDarkMs) || 0)),
            canControl: Boolean(town.owner === viewerSide || town.faction === viewerSide || town.poweredBy === viewerSide)
        }
    };
}
