/**
 * Shared versioned envelope, deterministic checksum, safe JSON parsing,
 * ERF story-choice profile helpers, and sequential forward-migration runner
 * for `.save.json`, `.replay.json`, and `.map.json` files (E10).
 *
 * Pure module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

export const SUPPORTED_ERAS = Object.freeze(["classic", "2050"]);
export const DEFAULT_ERA = "classic";
export const DEFAULT_GAME_VERSION = "0.1.0";

export const ERF_CHOICES = Object.freeze(["2050-A", "2050-B", "undecided"]);
export const DEFAULT_INHERITED_ERF_CHOICE = "2050-B";

export const FORMAT_ERROR_CODES = Object.freeze({
    INVALID_INPUT: "INVALID_INPUT",
    CORRUPT_JSON: "CORRUPT_JSON",
    UNSUPPORTED_VERSION: "UNSUPPORTED_VERSION",
    CHECKSUM_MISMATCH: "CHECKSUM_MISMATCH",
    INVALID_PAYLOAD: "INVALID_PAYLOAD",
    ERA_MISMATCH: "ERA_MISMATCH",
    INVALID_METADATA: "INVALID_METADATA",
    UNSUPPORTED_ENCODING: "UNSUPPORTED_ENCODING"
});

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Structured error thrown when a save, replay, or map file cannot be loaded.
 * Includes a stable `code` and a player-readable `userMessage` for UI refusal.
 */
export class FormatDurabilityError extends Error {
    constructor(code, message, { userMessage = null, kind = "file", version = null, details = null } = {}) {
        super(message);
        this.name = "FormatDurabilityError";
        this.code = code;
        this.kind = kind;
        this.version = version;
        this.details = details;
        this.userMessage = userMessage || message;
    }
}

/** Return a readable UI refusal message for any durability or parse error. */
export function formatUserRefusal(error) {
    if (!error) return "The file could not be loaded.";
    if (typeof error.userMessage === "string" && error.userMessage.length > 0) {
        return error.userMessage;
    }
    return String(error.message || error);
}

/**
 * Deep-clone a plain JSON value deterministically with sorted keys and
 * dangerous prototype-pollution keys stripped.
 */
export function cloneSafeJson(value) {
    if (value === null || value === undefined) return value;
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value === "string" || typeof value === "boolean") return value;
    if (Array.isArray(value)) {
        return value.map(cloneSafeJson);
    }
    if (typeof value === "object") {
        const out = {};
        for (const key of Object.keys(value).sort()) {
            if (DANGEROUS_KEYS.has(key)) continue;
            const v = value[key];
            if (v === undefined || typeof v === "function") continue;
            out[key] = cloneSafeJson(v);
        }
        return out;
    }
    return undefined;
}

/** Deterministic canonical JSON string (sorted object keys, no whitespace). */
export function stableStringify(value) {
    return JSON.stringify(cloneSafeJson(value));
}

/**
 * Pure-JS dual 32-bit FNV-1a checksum rendered as 16 lowercase hex chars.
 * Identical across Node, browsers, and Jest without external dependencies.
 */
export function computePayloadChecksum(value) {
    const str = typeof value === "string" ? value : stableStringify(value);
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < str.length; i++) {
        const c = str.charCodeAt(i);
        h1 ^= c;
        h1 = Math.imul(h1, 0x01000193);
        h2 ^= c ^ (i & 0xff);
        h2 = Math.imul(h2, 0x85ebca6b);
    }
    return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

/**
 * Parse a JSON string safely, stripping prototype-pollution keys and converting
 * truncated/malformed JSON into a `FormatDurabilityError(CORRUPT_JSON)`.
 */
export function safeJsonParse(json, { kind = "file" } = {}) {
    if (typeof json !== "string") {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.INVALID_INPUT,
            `Invalid ${kind} input: expects a JSON string`,
            {
                kind,
                userMessage: `Could not read ${kind} file: expected JSON text.`
            }
        );
    }
    const trimmed = json.trim();
    if (trimmed.length === 0) {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.CORRUPT_JSON,
            `Corrupted ${kind} JSON: file is empty or truncated`,
            {
                kind,
                userMessage: `This ${kind} file is empty or truncated and cannot be loaded.`
            }
        );
    }
    let parsed;
    try {
        parsed = JSON.parse(trimmed, (key, value) => {
            if (DANGEROUS_KEYS.has(key)) return undefined;
            return value;
        });
    } catch (err) {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.CORRUPT_JSON,
            `Corrupted ${kind} JSON: ${err.message}`,
            {
                kind,
                userMessage: `This ${kind} file is corrupted or truncated and cannot be loaded.`
            }
        );
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.INVALID_PAYLOAD,
            `Invalid ${kind} data: root must be a JSON object`,
            {
                kind,
                userMessage: `This ${kind} file has an invalid structure and cannot be loaded.`
            }
        );
    }
    return parsed;
}

/** Normalize an era id to `"classic"` or `"2050"`, rejecting unknown values. */
export function normalizeEra(era, { kind = "file", allowDefault = true } = {}) {
    if (era === undefined || era === null) {
        if (allowDefault) return DEFAULT_ERA;
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.ERA_MISMATCH,
            `Missing ${kind} era`,
            { kind, userMessage: `This ${kind} file is missing its era identifier.` }
        );
    }
    if (!SUPPORTED_ERAS.includes(era)) {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.ERA_MISMATCH,
            `Unsupported ${kind} era: ${String(era)}`,
            {
                kind,
                userMessage: `This ${kind} file targets an unsupported era (${String(era)}).`
            }
        );
    }
    return era;
}

/** Validate and normalize an ERF truth-or-silence choice (`2050-A`, `2050-B`, `undecided`). */
export function normalizeErfChoice(choice) {
    if (choice === undefined || choice === null || choice === "") return "undecided";
    if (!ERF_CHOICES.includes(choice)) {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.INVALID_METADATA,
            `Invalid ERF story choice: ${String(choice)}`,
            {
                userMessage: `Invalid 2050 story choice (${String(choice)}). Expected 2050-A, 2050-B, or undecided.`
            }
        );
    }
    return choice;
}

/**
 * Return the ERF choice inherited by NCZM/GOS runs from persistent profile state.
 * Defaults to `"2050-B"` (*Keep it Quiet*) when no decision has been recorded yet.
 */
export function getInheritedErfChoice(profile) {
    const raw = profile && typeof profile === "object" ? profile.erfChoice : null;
    if (raw === "2050-A" || raw === "2050-B") return raw;
    return DEFAULT_INHERITED_ERF_CHOICE;
}

/** Record an ERF choice into a new immutable profile snapshot. */
export function recordErfChoice(profile, choice) {
    const base = profile && typeof profile === "object" ? cloneSafeJson(profile) : {};
    return {
        ...base,
        erfChoice: normalizeErfChoice(choice)
    };
}

/**
 * Normalize campaign & scenario durability metadata (CM01, CM08, CM10, EC24,
 * NV11/N05, EX11/Q80, CU01/CU03, EX13/EX14, EX18).
 */
export function normalizeCampaignMeta(campaign) {
    if (!campaign || typeof campaign !== "object") return null;
    const clean = cloneSafeJson(campaign);
    if ("erfChoice" in clean) {
        clean.erfChoice = normalizeErfChoice(clean.erfChoice);
    }
    return clean;
}

/**
 * Build a stamped versioned envelope for `.save.json`, `.replay.json`, or `.map.json`.
 * Deep-clones `customRulesPatch` so subsequent mutations to live rules never
 * retroactively alter a historical envelope.
 */
export function buildEnvelope({
    kind,
    formatVersion,
    gameVersion = DEFAULT_GAME_VERSION,
    era = DEFAULT_ERA,
    campaign = null,
    rulesHash = null,
    customRulesPatch = null,
    stateHash = null,
    payload
}) {
    const normalizedEra = normalizeEra(era, { kind });
    const normalizedCampaign = normalizeCampaignMeta(campaign);
    const patchSnapshot = customRulesPatch && typeof customRulesPatch === "object"
        ? cloneSafeJson(customRulesPatch)
        : null;
    const checksum = payload !== undefined ? computePayloadChecksum(payload) : null;

    return {
        kind,
        formatVersion,
        gameVersion: typeof gameVersion === "string" && gameVersion.length > 0 ? gameVersion : DEFAULT_GAME_VERSION,
        era: normalizedEra,
        campaign: normalizedCampaign,
        rulesHash: typeof rulesHash === "string" && rulesHash.length > 0 ? rulesHash : null,
        customRulesPatch: patchSnapshot,
        stateHash: typeof stateHash === "string" && stateHash.length > 0 ? stateHash : null,
        checksum
    };
}

/**
 * Verify that `envelope.checksum` matches `computePayloadChecksum(payload)`.
 * Skips silently only when `envelope.checksum` is absent/null (e.g. migrated v1 files).
 */
export function verifyEnvelopeChecksum(envelope, payload, { kind = "file", verifyChecksum = true } = {}) {
    if (!verifyChecksum || !envelope || typeof envelope.checksum !== "string" || envelope.checksum.length === 0) {
        return true;
    }
    const actual = computePayloadChecksum(payload);
    if (actual !== envelope.checksum) {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.CHECKSUM_MISMATCH,
            `${kind} checksum mismatch: expected ${envelope.checksum}, got ${actual}`,
            {
                kind,
                version: envelope.formatVersion ?? null,
                details: { expected: envelope.checksum, actual },
                userMessage: `This ${kind} file failed its integrity check (checksum mismatch) and may have been modified or corrupted.`
            }
        );
    }
    return true;
}

/**
 * Check whether an object mixes `classic` (1950s) and `2050` unit/sprite defs
 * across its declared era boundary.
 */
export function detectEraCrossContamination(era, unitIds = []) {
    if (!Array.isArray(unitIds) || unitIds.length === 0) return [];
    const bad = [];
    for (const id of unitIds) {
        if (typeof id !== "string") continue;
        if (era === "classic" && /-2050-/.test(id)) {
            bad.push(id);
        } else if (era === "2050" && /-1950-/.test(id)) {
            bad.push(id);
        }
    }
    return bad;
}

/**
 * Pure sequential forward-migration runner (`v -> v+1 -> ... -> targetVersion`).
 * Rejects missing, non-integer, negative, or future versions loudly.
 */
export function runMigrations(raw, { kind, targetVersion, migrations = {} } = {}) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.INVALID_PAYLOAD,
            `Invalid ${kind} data: expected object`,
            {
                kind,
                userMessage: `This ${kind} file has an invalid structure and cannot be loaded.`
            }
        );
    }

    const version = raw.version ?? raw.envelope?.formatVersion;
    if (!Number.isInteger(version) || version < 1 || version > targetVersion) {
        const label = version > targetVersion
            ? `This ${kind} file was created by a newer version of the game (format v${String(version)}; supported up to v${targetVersion}).`
            : `Unsupported ${kind} format version: ${String(version)}.`;
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.UNSUPPORTED_VERSION,
            `Unsupported ${kind} format version: ${String(version)}`,
            {
                kind,
                version: version ?? null,
                userMessage: label
            }
        );
    }

    let current = cloneSafeJson(raw);
    let currentVersion = version;
    while (currentVersion < targetVersion) {
        const step = migrations[currentVersion];
        if (typeof step !== "function") {
            throw new FormatDurabilityError(
                FORMAT_ERROR_CODES.UNSUPPORTED_VERSION,
                `Missing migration step for ${kind} v${currentVersion} -> v${currentVersion + 1}`,
                {
                    kind,
                    version: currentVersion,
                    userMessage: `This ${kind} file uses an unsupported legacy format (v${currentVersion}).`
                }
            );
        }
        current = step(current);
        currentVersion += 1;
        current.version = currentVersion;
        if (current.envelope && typeof current.envelope === "object") {
            current.envelope.formatVersion = currentVersion;
        }
    }

    if (current.envelope && current.envelope.era !== undefined) {
        current.envelope.era = normalizeEra(current.envelope.era, { kind });
    }
    return current;
}
