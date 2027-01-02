/**
 * GV54 — Deterministic catalog of 23 1950s open gates, windows and work-place
 * layer sprites under `art/shared/n-workplace-<id>/` for B27 & TW24.
 *
 * Each layer renders 3 lighting states (`day`, `lamp`, `dark`) at `facings: 1`,
 * `team: false` (0 `sheet.team.png`), with strict >=4px transparent border margin.
 * Zero real brand names, zero red cross/crescent.
 */

const WORKPLACE_ANIMS = Object.freeze({
    day: Object.freeze({ frames: 1, fps: 1, loop: true }),
    lamp: Object.freeze({ frames: 1, fps: 1, loop: true }),
    dark: Object.freeze({ frames: 1, fps: 1, loop: true })
});

const rawSpecs = [
    // 9 town work places
    { id: "n-workplace-shop-front", category: "town", kind: "shop-front", size: [64, 64] },
    { id: "n-workplace-bakers-oven", category: "town", kind: "bakers-oven", size: [64, 64] },
    { id: "n-workplace-barbers-chair", category: "town", kind: "barbers-chair", size: [64, 64] },
    { id: "n-workplace-anvil-smithy", category: "town", kind: "anvil-smithy", size: [64, 64] },
    { id: "n-workplace-tailor-machine", category: "town", kind: "tailor-machine", size: [64, 64] },
    { id: "n-workplace-market-scales", category: "town", kind: "market-scales", size: [64, 64] },
    { id: "n-workplace-shutters", category: "town", kind: "shutters", size: [64, 64] },
    { id: "n-workplace-ticket-window", category: "town", kind: "ticket-window", size: [64, 64] },
    { id: "n-workplace-teachers-yard", category: "town", kind: "teachers-yard", size: [64, 64] },
    // 14 base work places
    { id: "n-workplace-factory-gate-crane", category: "base", kind: "factory-gate-crane", size: [96, 64] },
    { id: "n-workplace-repair-pit", category: "base", kind: "repair-pit", size: [96, 64] },
    { id: "n-workplace-map-table-awning", category: "base", kind: "map-table-awning", size: [64, 64] },
    { id: "n-workplace-plotting-table", category: "base", kind: "plotting-table", size: [64, 64] },
    { id: "n-workplace-dock-hose-flap", category: "base", kind: "dock-hose-flap", size: [96, 64] },
    { id: "n-workplace-workbench", category: "base", kind: "workbench", size: [64, 64] },
    { id: "n-workplace-tool-chest", category: "base", kind: "tool-chest", size: [48, 48] },
    { id: "n-workplace-blackboard", category: "base", kind: "blackboard", size: [64, 64] },
    { id: "n-workplace-field-kitchen", category: "base", kind: "field-kitchen", size: [64, 64] },
    { id: "n-workplace-bomb-trolley", category: "base", kind: "bomb-trolley", size: [64, 48] },
    { id: "n-workplace-ladder-scaffold", category: "base", kind: "ladder-scaffold", size: [64, 64] },
    { id: "n-workplace-sentry-box", category: "base", kind: "sentry-box", size: [48, 64] },
    { id: "n-workplace-trench-opening", category: "base", kind: "trench-opening", size: [64, 48] },
    { id: "n-workplace-cellar-door", category: "base", kind: "cellar-door", size: [64, 48] }
];

export const OPEN_WORKPLACES_SPECS = Object.freeze(
    rawSpecs.map((s) => Object.freeze({
        ...s,
        size: Object.freeze(s.size),
        anchor: Object.freeze([0.5, 0.5]),
        facings: 1,
        team: false,
        animations: WORKPLACE_ANIMS
    }))
);

export function spriteJsonForWorkplace(spec) {
    return {
        size: [...spec.size],
        anchor: [...spec.anchor],
        facings: spec.facings,
        team: false,
        animations: Object.fromEntries(
            Object.entries(spec.animations).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
}
