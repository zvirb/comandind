/**
 * UI55: Locale-backed copy and gap-free formatting helpers for the top bar.
 */
import topBarLocale from "../../public/locales/en/top-bar.json";

export const TOP_BAR_COPY = topBarLocale;

/** Format a local/global or used/made pair with zero gap around the slash. */
export function formatCompactPair(left, right) {
    return `${String(left ?? 0).trim()}/${String(right ?? 0).trim()}`;
}

/** Compact power readout: "used/made" with zero gap around the slash, or a dash where there is no power. */
export function formatPowerCompact(reading) {
    if (!reading || reading.state === "none") return "–";
    const text = String(reading.text || "").trim();
    const parts = text.split("/");
    if (parts.length === 2) return formatCompactPair(parts[0], parts[1]);
    return text.replace(/\s+/g, "");
}

/** Build a structured explanation object for the top bar popover. */
export function buildTopBarExplanation(key, state = {}) {
    const { resources, scopes, indicators, controls, actions } = TOP_BAR_COPY;

    if (key.startsWith("res:")) {
        const id = key.slice(4);
        const entry = resources[id] || { name: state.name || id, use: "" };
        const lines = [];
        if (state.showLocal && state.isStored) {
            lines.push(`${scopes.thisBase}: ${state.localText}`);
            lines.push(`${scopes.allBases}: ${state.globalText}`);
        } else {
            lines.push(`${scopes.allBases}: ${state.globalText}`);
        }
        if (state.rate > 0) lines.push(`Income: +${state.rateText}/min`);
        if (state.shortage) lines.push(actions.shortageWarning);
        if (state.isEmpty) lines.push("Stock is empty — hides soon.");
        const hint = state.isEnergy ? actions.energyNoTrade : actions.clickToTrade;
        return { title: entry.name, lines, detail: entry.use, hint, shortage: Boolean(state.shortage) };
    }

    if (key === "smog") {
        const info = indicators.smog;
        return {
            title: info.name,
            lines: [`Level: ${state.value}/100 (${state.label})`],
            detail: info.use,
            hint: ""
        };
    }

    if (key === "power:none") {
        return { title: indicators.noPower.name, lines: [], detail: indicators.noPower.use, hint: actions.openPowerBuilds };
    }

    if (key === "power:local" || key === "power:global") {
        const isLocal = key === "power:local";
        const info = isLocal ? indicators.powerLocal : indicators.powerGlobal;
        const val = formatPowerCompact(state.reading);
        const status = state.reading?.state === "low"
            ? "LOW POWER — builds and radar are slowed"
            : state.reading?.state === "warn"
                ? "Near capacity"
                : state.reading?.state === "none"
                    ? "no power"
                    : "Healthy";
        return {
            title: info.name,
            lines: [state.reading?.state === "none" || !state.reading ? indicators.powerLocal.none : `Used/Made: ${val} (${status})`],
            detail: info.use,
            hint: ""
        };
    }

    if (key === "army") {
        const info = indicators.army;
        const n = Number(state.count) || 0;
        return {
            title: info.name,
            lines: [`Active units: ${n}`],
            detail: info.use,
            hint: ""
        };
    }

    if (key === "clock") {
        const info = indicators.clock;
        return {
            title: info.name,
            lines: [state.hudText ? `${state.timeText} · ${state.hudText}` : state.timeText],
            detail: info.use,
            hint: ""
        };
    }

    if (key === "wind") {
        const info = indicators.wind;
        return {
            title: info.name,
            lines: [state.text || "Calm"],
            detail: info.use,
            hint: ""
        };
    }

    if (key === "weather") {
        const { name, use, kinds } = indicators.weather;
        return {
            title: name,
            lines: [state.text, kinds[state.kind], ...(state.nextKind ? [`Next: ${kinds[state.nextKind]}`] : [])].filter(Boolean),
            detail: use,
            hint: ""
        };
    }

    if (controls[key]) {
        return { title: controls[key].name, lines: [], detail: controls[key].use, hint: "" };
    }

    return null;
}
