/**
 * UI56 — See at a glance which builds are stopped by a shortage.
 *
 * Pure ESM helper with zero bare `.json` imports. Mirrors
 * `public/locales/en/shortage-highlight.json`.
 */

export const SHORTAGE_STRINGS = {
    stoppedMaterials: "{name}: {missing} missing",
    stoppedMaterialsWithEta: "{name}: {missing} missing, {inbound} on the way, {eta} s",
    stoppedPower: "Stopped: no power",
    onHold: "On hold",
    moreCount: "+{count}",
    haveNeed: "{have} / {need}",
    tabBadgeLabel: "{count} stopped by shortage",
    srStopped: "{build} stopped: {detail}",
    onTheWay: "{name}: {inbound} on the way, {eta} s",
    baseNeedsOwn: "{name}: {base} needs its own",
    baseKeepsReserve: "{name}: {base} keeps {reserve}",
    noLineToBase: "No line to {target}",
    atOtherBaseNoLine: "{name}: at {base}, no line to {target}",
    switchedOffOnLine: "{name}: switched off on the line",
    lineStopped: "{name}: line from {base} is stopped",
    lineTorn: "{name}: line from {base} is torn",
    lineWrongWay: "{name}: line runs only to {base}",
    noWagonOnLine: "{name}: no wagon for it on the line",
    trainFetching: "{name}: train fetching from {base}, {eta} s"
};

export const MAX_VISIBLE_MISSING_ICONS = 3;
export const SHORTAGE_DEBOUNCE_MS = 2000;
export const FAR_ZOOM_HIDE_THRESHOLD = 0.5;
export const WARNING_EDGE_HEX = "#ffb020";
export const PANEL_BG_HEX = "#141922";

function formatTemplate(tpl, vars = {}) {
    return String(tpl).replace(/\{(\w+)\}/g, (_m, k) => (vars[k] !== undefined ? String(vars[k]) : ""));
}

function parseHex(hex) {
    const clean = String(hex || "").replace("#", "");
    const full = clean.length === 3
        ? clean.split("").map((c) => c + c).join("")
        : clean;
    const n = parseInt(full, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function relativeLuminance(hex) {
    const [r, g, b] = parseHex(hex).map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA, hexB) {
    const l1 = relativeLuminance(hexA);
    const l2 = relativeLuminance(hexB);
    const hi = Math.max(l1, l2);
    const lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
}

function labelForResource(id) {
    const names = {
        food: "Food",
        concrete: "Concrete",
        steel: "Steel",
        diesel: "Diesel",
        copper: "Copper",
        crystal: "Cherenkovite",
        plastics: "Plastics",
        helium: "Helium",
        "dirty-energy": "Dirty energy",
        "clean-energy": "Clean energy"
    };
    if (names[id]) return names[id];
    const plain = String(id || "").replace(/-/g, " ");
    return plain ? plain[0].toUpperCase() + plain.slice(1) : "";
}

export function summarizeMissingIcons(missingList = []) {
    const list = Array.isArray(missingList) ? missingList : [];
    const icons = list.slice(0, MAX_VISIBLE_MISSING_ICONS);
    const overflow = Math.max(0, list.length - MAX_VISIBLE_MISSING_ICONS);
    return {
        icons,
        overflow,
        moreText: overflow > 0 ? formatTemplate(SHORTAGE_STRINGS.moreCount, { count: overflow }) : ""
    };
}

export function formatHaveNeed(have, need) {
    return formatTemplate(SHORTAGE_STRINGS.haveNeed, {
        have: Math.max(0, Math.floor(Number(have || 0))),
        need: Math.max(0, Math.floor(Number(need || 0)))
    });
}

export function formatShortageTooltip(missingList = [], inboundByResource = {}, reasonsByResource = null) {
    const lines = [];
    for (const m of missingList) {
        const override = reasonsByResource?.[m.id];
        const overrideText = typeof override === "string" ? override : override?.text;
        if (overrideText) {
            lines.push(overrideText);
            continue;
        }
        const name = labelForResource(m.id);
        const missing = Math.max(0, Math.ceil(Number(m.missing ?? (m.need - m.have) ?? 0)));
        const inbound = inboundByResource?.[m.id];
        if (inbound && Number(inbound.amount) > 0 && Number.isFinite(Number(inbound.etaSec))) {
            lines.push(formatTemplate(SHORTAGE_STRINGS.stoppedMaterialsWithEta, {
                name,
                missing,
                inbound: Math.floor(Number(inbound.amount)),
                eta: Math.max(0, Math.round(Number(inbound.etaSec)))
            }));
        } else {
            lines.push(formatTemplate(SHORTAGE_STRINGS.stoppedMaterials, { name, missing }));
        }
    }
    return lines.join("\n");
}

export function formatTabBadgeLabel(count) {
    return formatTemplate(SHORTAGE_STRINGS.tabBadgeLabel, { count });
}

export function countStoppedByTab(items = []) {
    const counts = {};
    for (const item of items) {
        if (!item) continue;
        if (item.stoppedByShortage || item.stoppedByPower) {
            const tab = item.tab || "default";
            counts[tab] = (counts[tab] || 0) + 1;
        }
    }
    return counts;
}

export function getWorldShortageMarker(building, { zoom = 1, isRadar = false } = {}) {
    if (!building || isRadar || zoom < FAR_ZOOM_HIDE_THRESHOLD) return null;
    if (building.stoppedByPower) {
        return { kind: "power", iconIds: ["power"], overflow: 0, label: SHORTAGE_STRINGS.stoppedPower };
    }
    const missing = Array.isArray(building.missingMaterials) ? building.missingMaterials : [];
    if (missing.length === 0) return null;
    const summary = summarizeMissingIcons(missing);
    return {
        kind: "materials",
        iconIds: summary.icons.map((m) => m.id),
        overflow: summary.overflow,
        label: formatShortageTooltip(missing, building.inbound)
    };
}

/**
 * Hysteresis tracker preventing flicker when goods come and go within 2 seconds,
 * firing recovery flash once when resolved, and announcing once per episode.
 */
export function createShortageTracker({ debounceMs = SHORTAGE_DEBOUNCE_MS } = {}) {
    const entries = new Map();

    return {
        update(buildId, { stopped = false, buildName = buildId, detail = "" }, nowMs = 0) {
            const prev = entries.get(buildId) || {
                active: false,
                lastStoppedAt: -Infinity,
                lastClearAt: -Infinity,
                announced: false
            };
            let recovered = false;
            let announceText = null;

            if (stopped) {
                prev.lastStoppedAt = nowMs;
                if (!prev.active) {
                    prev.active = true;
                    prev.announced = false;
                }
                if (!prev.announced) {
                    prev.announced = true;
                    announceText = formatTemplate(SHORTAGE_STRINGS.srStopped, { build: buildName, detail });
                }
            } else if (prev.active) {
                if (!Number.isFinite(prev.lastClearAt) || prev.lastClearAt < prev.lastStoppedAt) {
                    prev.lastClearAt = nowMs;
                }
                if (nowMs - prev.lastStoppedAt >= debounceMs) {
                    prev.active = false;
                    prev.announced = false;
                    recovered = true;
                }
            }

            entries.set(buildId, prev);
            return {
                active: prev.active,
                recovered,
                announceText
            };
        },
        reset(buildId) {
            if (buildId === undefined) entries.clear();
            else entries.delete(buildId);
        }
    };
}
