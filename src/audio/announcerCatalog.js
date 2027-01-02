/**
 * Pure announcer alert catalog and DS18 section 5 4-tier priority rules (AU05).
 *
 * Zero DOM, Web Audio, or wall-clock imports so cooldown, queue cap, and
 * preemption metadata can be shared across runtime audio, demo UI, and Node tests.
 */

export const ANNOUNCER_PRIORITIES = Object.freeze({
    CRITICAL: 0,
    URGENT: 1,
    PRODUCTION: 2,
    INFO: 3
});

export const ANNOUNCER_MAX_P2_QUEUE = 2;

export const ANNOUNCER_TIER_RULES = Object.freeze({
    [ANNOUNCER_PRIORITIES.CRITICAL]: Object.freeze({
        priority: ANNOUNCER_PRIORITIES.CRITICAL,
        code: "P0",
        label: "P0 — Critical",
        ruleSummary: "Interrupts P1–P3 immediately · 15 s cooldown",
        cooldownMs: 15000,
        interruptsFrom: 1,
        maxQueued: 1,
        dropIfBusy: false,
        alertDuck: true
    }),
    [ANNOUNCER_PRIORITIES.URGENT]: Object.freeze({
        priority: ANNOUNCER_PRIORITIES.URGENT,
        code: "P1",
        label: "P1 — Urgent",
        ruleSummary: "Interrupts P2–P3 · 20 s cooldown",
        cooldownMs: 20000,
        interruptsFrom: 2,
        maxQueued: 1,
        dropIfBusy: false,
        alertDuck: false
    }),
    [ANNOUNCER_PRIORITIES.PRODUCTION]: Object.freeze({
        priority: ANNOUNCER_PRIORITIES.PRODUCTION,
        code: "P2",
        label: "P2 — Production",
        ruleSummary: "Queues behind P0/P1, drops if > 2 queued · 5 s cooldown",
        cooldownMs: 5000,
        interruptsFrom: Infinity,
        maxQueued: ANNOUNCER_MAX_P2_QUEUE,
        dropIfBusy: false,
        alertDuck: false
    }),
    [ANNOUNCER_PRIORITIES.INFO]: Object.freeze({
        priority: ANNOUNCER_PRIORITIES.INFO,
        code: "P3",
        label: "P3 — Info",
        ruleSummary: "Drops if busy · 4 s cooldown",
        cooldownMs: 4000,
        interruptsFrom: Infinity,
        maxQueued: 0,
        dropIfBusy: true,
        alertDuck: false
    })
});

const makeLine = (id, title, text, priority, fallbackSoundId) => Object.freeze({
    id,
    title,
    text,
    priority,
    cooldownMs: ANNOUNCER_TIER_RULES[priority].cooldownMs,
    fallbackSoundId
});

export const ANNOUNCER_LINE_LIST = Object.freeze([
    // P0 — Critical
    makeLine("announcer-base-attack", "Base under attack", "Alert. Friendly base is under attack.", 0, "ui-alarm"),
    makeLine("announcer-harvester-attack", "Harvester under attack", "Supply convoy under fire. Check your harvesters.", 0, "ui-alarm"),
    makeLine("announcer-harvester-lost", "Harvester lost", "Harvester lost. Collection route interrupted.", 0, "ui-alarm"),
    makeLine("announcer-building-lost", "Building lost", "Structure lost inside the perimeter.", 0, "ui-alarm"),
    makeLine("announcer-hq-lost", "HQ lost", "Command headquarters lost. Field control critical.", 0, "ui-alarm"),
    makeLine("announcer-superweapon-launched", "Superweapon launched", "Critical warning. Strategic weapon launched.", 0, "ui-alarm"),
    makeLine("announcer-superweapon-detected", "Superweapon detected", "Warning. Enemy strategic weapon detected on grid.", 0, "ui-alarm"),
    // P1 — Urgent
    makeLine("announcer-low-power", "Low power", "Low power. Grid output below demand.", 1, "ui-low-power"),
    makeLine("announcer-unit-lost", "Unit lost", "Friendly unit lost in action.", 1, "ui-blocked"),
    makeLine("announcer-enemy-spotted", "Enemy spotted", "Hostile contacts sighted near our sector.", 1, "ui-radar"),
    makeLine("announcer-unit-under-fire", "Long-range fire", "Friendly forces taking long-range fire.", 1, "ui-alarm"),
    makeLine("announcer-superweapon-ready", "Superweapon ready", "Strategic weapon charged and standing by.", 1, "ui-ready"),
    makeLine("announcer-capture-warning", "Capture warning", "Security alert. Boarding party inside friendly structure.", 1, "ui-alarm"),
    // P2 — Production
    makeLine("announcer-construction-complete", "Construction complete", "Construction complete. Structure ready for placement.", 2, "ui-ready"),
    makeLine("announcer-unit-ready", "Unit ready", "Unit ready and awaiting orders.", 2, "ui-ready"),
    makeLine("announcer-upgrade-complete", "Upgrade complete", "Technical upgrade complete.", 2, "ui-upgrade"),
    // P3 — Info
    makeLine("announcer-insufficient-funds", "Insufficient reserves", "Insufficient reserves in stockpile.", 3, "ui-blocked"),
    makeLine("announcer-cannot-deploy", "Cannot deploy here", "Ground unsuitable. Cannot build at those coordinates.", 3, "ui-blocked"),
    makeLine("announcer-rally-set", "Rally set", "Assembly point established.", 3, "ui-order"),
    makeLine("announcer-cancelled", "Order cancelled", "Production order cancelled.", 3, "ui-queued")
]);

export const ANNOUNCER_LINES = Object.freeze(
    Object.fromEntries(ANNOUNCER_LINE_LIST.map((line) => [line.id, line]))
);

/** Resolve either `announcer-low-power` or `low-power` to its canonical announcer line id. */
export function resolveAnnouncerId(id) {
    if (typeof id !== "string" || !id) return null;
    if (ANNOUNCER_LINES[id]) return id;
    const prefixed = `announcer-${id}`;
    return ANNOUNCER_LINES[prefixed] ? prefixed : null;
}
