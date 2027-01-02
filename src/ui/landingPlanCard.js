/**
 * Landing plan card for explored beaches (`UI67`).
 *
 * Supports click-for-options `Land here` with draggable/touch-movable wave rows,
 * craft needed vs available counter, 0..60s shelling slider, under-fire policy,
 * and non-colour-only beach highlights encoded by kind and width.
 */

import { COMMAND_TYPES } from "../core/CommandSystem.js";
import {
    UNDER_FIRE_POLICIES,
    WAVE_MODES,
    clampBombardSeconds,
    proposeLandingWaves
} from "../ecs/transport/WaveLandingSystem.js";
import { button, el } from "./kit/controls.js";

export const BEACH_HIGHLIGHTS = Object.freeze({
    wide: Object.freeze({
        kind: "wide",
        label: "Wide beach",
        symbol: "▓▓▓▓",
        pattern: "solid-stripe",
        borderStyle: "solid",
        craftSlots: 4
    }),
    narrow: Object.freeze({
        kind: "narrow",
        label: "Narrow beach",
        symbol: "▓▓",
        pattern: "dashed-stripe",
        borderStyle: "dashed",
        craftSlots: 2
    }),
    hidden: Object.freeze({
        kind: "hidden",
        label: "Hidden cove",
        symbol: "▒",
        pattern: "dotted-stripe",
        borderStyle: "dotted",
        craftSlots: 1
    })
});

const WAVE_LABELS = Object.freeze({
    assault: "soldiers and engineers",
    armour: "tanks and cars",
    support: "guns and repair",
    logistics: "trucks and builders",
    air_assault: "helicopters"
});
const labelOf = (role, idx) => WAVE_LABELS[role] ? `Wave ${idx + 1}: ${WAVE_LABELS[role]}` : `Wave ${idx + 1}`;

/**
 * Non-colour-only highlight descriptor for a beach once explored.
 * Hidden beaches never show while unexplored.
 */
export function beachHighlightStyle(beach, explored = false) {
    if (!beach || !explored) return { visible: false };
    const widthTiles = Math.max(1, Number(beach.widthTiles) || 1);
    const kind = beach.kind && BEACH_HIGHLIGHTS[beach.kind]
        ? beach.kind
        : (widthTiles >= 4 ? "wide" : (widthTiles >= 2 ? "narrow" : "hidden"));
    const meta = BEACH_HIGHLIGHTS[kind];
    return {
        visible: true,
        kind: meta.kind,
        widthTiles,
        craftSlots: meta.craftSlots,
        label: `${meta.label} (${widthTiles} tiles)`,
        symbol: meta.symbol,
        pattern: meta.pattern,
        borderStyle: meta.borderStyle,
        x: beach.x,
        y: beach.y
    };
}

/**
 * Initialize an editable landing-plan state from a beach click and selected army.
 */
export function createLandingPlanState({
    world = null,
    beach,
    backupBeach = null,
    homeShore = null,
    unitIds = [],
    craftIds = [],
    escortIds = [],
    helicopterIds = [],
    unitDefs = null,
    bombardSeconds = 15,
    underFirePolicy = UNDER_FIRE_POLICIES.LAND_ANYWAY,
    supplies = false,
    keepSupplied = false
} = {}) {
    const proposal = proposeLandingWaves(world, unitIds, craftIds, { unitDefs, helicopterIds });
    const waves = proposal.waves.map((w, idx) => ({
        index: idx,
        role: w.role,
        label: labelOf(w.role, idx),
        isAir: Boolean(w.isAir),
        unitIds: [...w.unitIds]
    }));
    // Ensure at least 4 editable wave slots exist for dragging units around.
    if (waves.length === 0 && unitIds.length > 0) {
        waves.push({ index: 0, role: "assault", label: labelOf("assault", 0), isAir: false, unitIds: [...unitIds] });
    }
    return {
        beach: beach ? { x: beach.x, y: beach.y } : null,
        backupBeach: backupBeach ? { x: backupBeach.x, y: backupBeach.y } : null,
        homeShore: homeShore ? { x: homeShore.x, y: homeShore.y } : null,
        unitIds: [...unitIds],
        craftIds: [...craftIds],
        escortIds: [...escortIds],
        helicopterIds: [...helicopterIds],
        waves,
        craftNeeded: proposal.craftNeeded,
        craftAvailable: proposal.craftAvailable,
        missingCraft: proposal.missingCraft,
        overflowUnitIds: [...proposal.overflowUnitIds],
        supplies: Boolean(supplies),
        keepSupplied: Boolean(supplies && keepSupplied),
        bombardSeconds: clampBombardSeconds(bombardSeconds),
        underFirePolicy: Object.values(UNDER_FIRE_POLICIES).includes(underFirePolicy)
            ? underFirePolicy
            : UNDER_FIRE_POLICIES.LAND_ANYWAY
    };
}

/**
 * Move a unit to a specific wave index (used by both mouse drag-and-drop and
 * touch move buttons). Returns a new immutable state object.
 */
export function moveUnitToWave(state, unitId, targetWaveIndex) {
    if (!state || !Array.isArray(state.waves)) return state;
    const waves = state.waves.map((w) => ({
        ...w,
        unitIds: w.unitIds.filter((id) => id !== unitId)
    }));
    while (waves.length <= targetWaveIndex) {
        const idx = waves.length;
        waves.push({ index: idx, role: `wave_${idx + 1}`, label: `Wave ${idx + 1}`, isAir: false, unitIds: [] });
    }
    const clampedIdx = Math.max(0, Math.min(waves.length - 1, Math.trunc(targetWaveIndex)));
    if (!waves[clampedIdx].unitIds.includes(unitId)) {
        waves[clampedIdx].unitIds.push(unitId);
    }
    return {
        ...state,
        waves: waves.map((w, idx) => ({ ...w, index: idx }))
    };
}

export function setLandingBombardSeconds(state, seconds) {
    return { ...state, bombardSeconds: clampBombardSeconds(seconds) };
}

export function setLandingUnderFirePolicy(state, policy) {
    const valid = Object.values(UNDER_FIRE_POLICIES).includes(policy)
        ? policy
        : UNDER_FIRE_POLICIES.LAND_ANYWAY;
    return { ...state, underFirePolicy: valid };
}

/** The first craft brings goods for a dump; only then can the craft go on supplying it. */
export function setLandingSupplies(state, { supplies = state.supplies, keepSupplied = state.keepSupplied }) {
    return { ...state, supplies, keepSupplied: supplies && keepSupplied };
}

/**
 * Build the exact `COMMAND_TYPES.WAVE_LANDING` payload reflecting manual edits.
 */
export function buildLandingCommandPayload(state) {
    const nonEmptyWaves = (state?.waves || [])
        .filter((w) => Array.isArray(w.unitIds) && w.unitIds.length > 0)
        .map((w, idx) => ({
            index: idx,
            role: w.role,
            isAir: Boolean(w.isAir),
            unitIds: [...w.unitIds]
        }));
    const unitIds = [...new Set(nonEmptyWaves.flatMap((w) => w.unitIds))].sort((a, b) => a - b);
    return {
        type: COMMAND_TYPES.WAVE_LANDING,
        payload: {
            mode: WAVE_MODES.LAND,
            beach: state.beach ? { x: state.beach.x, y: state.beach.y } : null,
            ...(state.backupBeach ? { backupBeach: { x: state.backupBeach.x, y: state.backupBeach.y } } : {}),
            ...(state.homeShore ? { homeShore: { x: state.homeShore.x, y: state.homeShore.y } } : {}),
            unitIds,
            craftIds: [...(state.craftIds || [])],
            escortIds: [...(state.escortIds || [])],
            helicopterIds: [...(state.helicopterIds || [])],
            waves: nonEmptyWaves,
            ...(state.supplies ? { supplies: true, keepSupplied: Boolean(state.keepSupplied) } : {}),
            bombardSeconds: clampBombardSeconds(state.bombardSeconds),
            underFirePolicy: state.underFirePolicy
        }
    };
}

const POLICY_WORDS = Object.freeze([
    [UNDER_FIRE_POLICIES.LAND_ANYWAY, "Land anyway"],
    [UNDER_FIRE_POLICIES.SECOND_BEACH, "Go to another beach"],
    [UNDER_FIRE_POLICIES.TURN_BACK, "Turn back"]
]);

function craftWords({ craftNeeded, craftAvailable, missingCraft }) {
    const craft = `${craftAvailable} landing craft`;
    if (craftNeeded === 0) return craft;
    return missingCraft > 0
        ? `${craft}. All at once would take ${craftNeeded}, so they go more than once.`
        : `${craft}, room for everybody at once.`;
}

/**
 * The card for `Land here`, for mouse and touch: who goes in which wave, and what to do on the way.
 * `nameOf` turns a unit's id into what the player calls it.
 */
export function renderLandingPlanCard(initialState, { onConfirm = null, onCancel = null, nameOf = (id) => `#${id}`, beachLabel = "" } = {}) {
    if (!globalThis.document) return null;
    let state = initialState;
    const root = el("section", { class: "ui landing-plan-card", id: "landing-plan", role: "dialog", "aria-label": "Landing plan" });
    const change = (next) => {
        state = next;
        draw();
    };

    const unitChip = (wave, id) => {
        const chip = el("button", {
            type: "button", class: "ui-button landing-plan-unit", draggable: "true",
            title: "Click to move it to the next wave, or drag it to another one.",
            ondragstart: (event) => event.dataTransfer?.setData("text/plain", String(id)),
            // Behind the last wave begins a new one, as long as that doesn't only leave an empty one behind
            onclick: () => {
                const last = state.waves.length - 1;
                const next = wave.index < last || wave.unitIds.length > 1 ? wave.index + 1 : 0;
                change(moveUnitToWave(state, id, next));
            }
        }, nameOf(id));
        return chip;
    };
    const waveRow = (wave) => el("div", {
        class: "landing-plan-wave", "data-wave-index": String(wave.index),
        ondragover: (event) => event.preventDefault(),
        ondrop: (event) => {
            event.preventDefault();
            const id = Number(event.dataTransfer?.getData("text/plain"));
            if (Number.isInteger(id) && id > 0) change(moveUnitToWave(state, id, wave.index));
        }
    }, el("h3", {}, `${wave.label} (${wave.unitIds.length})`), el("div", { class: "landing-plan-units" }, ...wave.unitIds.map((id) => unitChip(wave, id))));
    const tick = (id, label, isOn, isPossible, onChange) => {
        const box = el("input", { type: "checkbox", id, onchange: () => onChange(box.checked) });
        box.checked = isOn;
        box.disabled = !isPossible;
        return el("label", { class: "landing-plan-row" }, box, label);
    };

    const draw = () => {
        const shelling = el("span", {}, `${state.bombardSeconds} s`);
        const slider = el("input", {
            type: "range", min: "0", max: "60", step: "5", "aria-label": "Seconds of shelling",
            oninput: () => {
                state = setLandingBombardSeconds(state, Number(slider.value));
                shelling.textContent = `${state.bombardSeconds} s`;
            }
        });
        slider.value = String(state.bombardSeconds);
        const policies = POLICY_WORDS.filter(([policy]) => policy !== UNDER_FIRE_POLICIES.SECOND_BEACH || state.backupBeach);
        const policy = el("select", {
            "aria-label": "When more than a third of the craft are lost", onchange: () => { state = setLandingUnderFirePolicy(state, policy.value); }
        }, ...policies.map(([value, label]) => el("option", { value, selected: value === state.underFirePolicy }, label)));
        root.replaceChildren(el("div", { class: "ui-panel" },
            el("h2", { class: "landing-plan-heading" }, beachLabel ? `Land here: ${beachLabel}` : "Land here"),
            el("p", { class: "landing-plan-craft" }, craftWords(state)),
            ...state.waves.filter(({ unitIds }) => unitIds.length > 0).map(waveRow),
            tick("landing-supplies", "Bring goods and set up a supply dump", state.supplies, true, (on) => change(setLandingSupplies(state, { supplies: on }))),
            tick("landing-keep", "Afterwards the craft keep it supplied", state.keepSupplied, state.supplies, (on) => change(setLandingSupplies(state, { keepSupplied: on }))),
            state.escortIds.length > 0 ? el("label", { class: "landing-plan-row" }, "Warships shell first: ", slider, shelling) : null,
            el("label", { class: "landing-plan-row" }, "If a third of the craft are lost: ", policy),
            el("div", { class: "landing-plan-actions" },
                button({ label: "Cancel", onClick: () => onCancel?.() }),
                button({ label: "Launch landing", kind: "primary", onClick: () => onConfirm?.(buildLandingCommandPayload(state)) }))));
    };
    draw();
    return root;
}
