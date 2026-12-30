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
    assault: "Wave 1 · Soldiers & engineers",
    armour: "Wave 2 · Tanks",
    support: "Wave 3 · Guns & repair",
    logistics: "Wave 4 · Supplies & builder",
    air_assault: "Air wave · Helicopters"
});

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
    underFirePolicy = UNDER_FIRE_POLICIES.LAND_ANYWAY
} = {}) {
    const proposal = proposeLandingWaves(world, unitIds, craftIds, { unitDefs, helicopterIds });
    const waves = proposal.waves.map((w, idx) => ({
        index: idx,
        role: w.role,
        label: WAVE_LABELS[w.role] || `Wave ${idx + 1}`,
        isAir: Boolean(w.isAir),
        unitIds: [...w.unitIds]
    }));
    // Ensure at least 4 editable wave slots exist for dragging units around.
    if (waves.length === 0 && unitIds.length > 0) {
        waves.push({ index: 0, role: "assault", label: WAVE_LABELS.assault, isAir: false, unitIds: [...unitIds] });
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
            bombardSeconds: clampBombardSeconds(state.bombardSeconds),
            underFirePolicy: state.underFirePolicy
        }
    };
}

/**
 * Render an accessible, mouse- and touch-friendly DOM card for `Land here`.
 * Only instantiated on demand — never stays open automatically.
 */
export function renderLandingPlanCard(initialState, {
    doc = globalThis.document,
    onConfirm = null,
    onCancel = null
} = {}) {
    if (!doc) return null;
    let state = initialState;

    const root = doc.createElement("div");
    root.className = "landing-plan-card";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "Landing plan");

    const draw = () => {
        root.innerHTML = "";

        const heading = doc.createElement("div");
        heading.className = "landing-plan-heading";
        heading.textContent = "Land here · Wave plan";
        root.appendChild(heading);

        const craftSummary = doc.createElement("div");
        craftSummary.className = "landing-plan-craft";
        craftSummary.textContent = state.missingCraft > 0
            ? `Craft: ${state.craftAvailable}/${state.craftNeeded} (${state.missingCraft} missing)`
            : `Craft: ${state.craftAvailable}/${state.craftNeeded} ready`;
        root.appendChild(craftSummary);

        for (const wave of state.waves) {
            const row = doc.createElement("div");
            row.className = "landing-plan-wave";
            row.dataset.waveIndex = String(wave.index);

            const title = doc.createElement("span");
            title.textContent = `${wave.label} (${wave.unitIds.length})`;
            row.appendChild(title);

            row.addEventListener("dragover", (e) => e.preventDefault());
            row.addEventListener("drop", (e) => {
                e.preventDefault();
                const uid = Number(e.dataTransfer?.getData("text/plain"));
                if (Number.isInteger(uid) && uid > 0) {
                    state = moveUnitToWave(state, uid, wave.index);
                    draw();
                }
            });

            const list = doc.createElement("div");
            list.className = "landing-plan-units";
            for (const uid of wave.unitIds) {
                const chip = doc.createElement("button");
                chip.type = "button";
                chip.draggable = true;
                chip.className = "landing-plan-unit";
                chip.textContent = `#${uid}`;
                chip.addEventListener("dragstart", (e) => {
                    e.dataTransfer?.setData("text/plain", String(uid));
                });
                // Touch-friendly tap cycles unit to next wave (UI61).
                chip.addEventListener("click", () => {
                    const nextIdx = (wave.index + 1) % Math.max(1, state.waves.length);
                    state = moveUnitToWave(state, uid, nextIdx);
                    draw();
                });
                list.appendChild(chip);
            }
            row.appendChild(list);
            root.appendChild(row);
        }

        const bombardRow = doc.createElement("label");
        bombardRow.textContent = `Shelling: ${state.bombardSeconds}s `;
        const slider = doc.createElement("input");
        slider.type = "range";
        slider.min = "0";
        slider.max = "60";
        slider.value = String(state.bombardSeconds);
        slider.addEventListener("input", () => {
            state = setLandingBombardSeconds(state, Number(slider.value));
            bombardRow.firstChild.textContent = `Shelling: ${state.bombardSeconds}s `;
        });
        bombardRow.appendChild(slider);
        root.appendChild(bombardRow);

        const policyRow = doc.createElement("label");
        policyRow.textContent = "Under fire: ";
        const select = doc.createElement("select");
        for (const [val, label] of [
            [UNDER_FIRE_POLICIES.LAND_ANYWAY, "Land anyway"],
            [UNDER_FIRE_POLICIES.SECOND_BEACH, "Second beach"],
            [UNDER_FIRE_POLICIES.TURN_BACK, "Turn back (>1/3 lost)"]
        ]) {
            const opt = doc.createElement("option");
            opt.value = val;
            opt.textContent = label;
            if (val === state.underFirePolicy) opt.selected = true;
            select.appendChild(opt);
        }
        select.addEventListener("change", () => {
            state = setLandingUnderFirePolicy(state, select.value);
        });
        policyRow.appendChild(select);
        root.appendChild(policyRow);

        const actions = doc.createElement("div");
        actions.className = "landing-plan-actions";
        const go = doc.createElement("button");
        go.type = "button";
        go.textContent = "Launch landing";
        go.addEventListener("click", () => onConfirm?.(buildLandingCommandPayload(state)));
        const cancel = doc.createElement("button");
        cancel.type = "button";
        cancel.textContent = "Cancel";
        cancel.addEventListener("click", () => onCancel?.());
        actions.appendChild(go);
        actions.appendChild(cancel);
        root.appendChild(actions);
    };

    draw();
    return root;
}
