/**
 * Pure alert & announcer model with throttling, spatial coalescing,
 * priority suppression, and optional AU05 voice fallback (UI05 / DS22).
 *
 * Zero DOM, PIXI, or wall-clock imports so throttling rules are deterministic
 * and unit-tested in Node. Designed to also carry EC52 shortage alerts cleanly.
 */

export const ALERT_SEVERITIES = Object.freeze({
    CRITICAL: "critical",
    WARN: "warn",
    INFO: "info"
});

export const ALERT_RULES = Object.freeze({
    "base-under-attack": Object.freeze({
        title: "Base under attack",
        severity: ALERT_SEVERITIES.CRITICAL,
        priority: 0,
        areaPx: 480,
        cooldownMs: 15000,
        durationMs: 9000,
        soundId: "ui-alarm",
        voiceId: "announcer-base-attack",
        ping: true
    }),
    "harvester-under-attack": Object.freeze({
        title: "Harvester under attack",
        severity: ALERT_SEVERITIES.CRITICAL,
        priority: 0,
        areaPx: 480,
        cooldownMs: 15000,
        durationMs: 9000,
        soundId: "ui-alarm",
        voiceId: "announcer-harvester-attack",
        ping: true
    }),
    "harvester-lost": Object.freeze({
        title: "Harvester lost!",
        severity: ALERT_SEVERITIES.CRITICAL,
        priority: 0,
        areaPx: 640,
        cooldownMs: 12000,
        durationMs: 10000,
        soundId: "ui-alarm",
        voiceId: "announcer-harvester-lost",
        ping: true
    }),
    "building-lost": Object.freeze({
        title: "Building lost",
        severity: ALERT_SEVERITIES.CRITICAL,
        priority: 0,
        areaPx: 480,
        cooldownMs: 10000,
        durationMs: 9000,
        soundId: "ui-alarm",
        voiceId: "announcer-building-lost",
        ping: true
    }),
    "unit-lost": Object.freeze({
        title: "Unit lost",
        severity: ALERT_SEVERITIES.WARN,
        priority: 1,
        areaPx: 480,
        cooldownMs: 8000,
        durationMs: 7000,
        soundId: "ui-blocked",
        voiceId: "announcer-unit-lost",
        ping: true
    }),
    "low-power": Object.freeze({
        title: "Low power",
        severity: ALERT_SEVERITIES.WARN,
        priority: 1,
        areaPx: Infinity,
        cooldownMs: 30000,
        durationMs: 9000,
        soundId: "ui-low-power",
        voiceId: "announcer-low-power",
        ping: false
    }),
    "building-complete": Object.freeze({
        title: "Construction complete",
        severity: ALERT_SEVERITIES.INFO,
        priority: 2,
        areaPx: 640,
        cooldownMs: 3000,
        durationMs: 6000,
        soundId: "ui-ready",
        voiceId: "announcer-construction-complete",
        ping: false
    }),
    "unit-ready": Object.freeze({
        title: "Unit ready",
        severity: ALERT_SEVERITIES.INFO,
        priority: 2,
        areaPx: 640,
        cooldownMs: 3000,
        durationMs: 5000,
        soundId: "ui-ready",
        voiceId: "announcer-unit-ready",
        ping: false
    }),
    "upgrade-complete": Object.freeze({
        title: "Upgrade complete",
        severity: ALERT_SEVERITIES.INFO,
        priority: 2,
        areaPx: 640,
        cooldownMs: 3000,
        durationMs: 7000,
        soundId: "ui-upgrade",
        voiceId: "announcer-upgrade-complete",
        ping: false
    }),
    "enemy-spotted": Object.freeze({
        title: "Enemy spotted",
        severity: ALERT_SEVERITIES.WARN,
        priority: 1,
        areaPx: 480,
        cooldownMs: 12000,
        durationMs: 7000,
        soundId: "ui-radar",
        voiceId: "announcer-enemy-spotted",
        ping: true
    }),
    "under-long-range-fire": Object.freeze({
        title: "Units under long-range fire",
        severity: ALERT_SEVERITIES.WARN,
        priority: 1,
        areaPx: 576,
        cooldownMs: 25000,
        durationMs: 8000,
        soundId: "ui-alarm",
        voiceId: "announcer-unit-under-fire",
        ping: true
    }),
    shortage: Object.freeze({
        title: "Low stock",
        severity: ALERT_SEVERITIES.WARN,
        priority: 1,
        areaPx: Infinity,
        cooldownMs: 30000,
        durationMs: 9000,
        soundId: "ui-blocked",
        voiceId: null,
        ping: false
    }),
    "superweapon-ready": Object.freeze({
        title: "Superweapon ready",
        severity: ALERT_SEVERITIES.INFO,
        priority: 1,
        areaPx: Infinity,
        cooldownMs: 2000,
        durationMs: 10000,
        soundId: "ui-ready",
        voiceId: "announcer-superweapon-ready",
        ping: true
    }),
    "superweapon-launched": Object.freeze({
        title: "Superweapon launched!",
        severity: ALERT_SEVERITIES.CRITICAL,
        priority: 0,
        areaPx: Infinity,
        cooldownMs: 1000,
        durationMs: 12000,
        soundId: "ui-alarm",
        voiceId: "announcer-superweapon-launched",
        ping: true
    }),
    "radio-intercept": Object.freeze({
        title: "Radio intercept",
        severity: ALERT_SEVERITIES.INFO,
        priority: 1,
        areaPx: Infinity,
        cooldownMs: 1500,
        durationMs: 9000,
        soundId: "ui-radar",
        voiceId: null,
        ping: false
    }),
    "teletype-intercept": Object.freeze({
        title: "Teletype dispatch",
        severity: ALERT_SEVERITIES.INFO,
        priority: 1,
        areaPx: Infinity,
        cooldownMs: 1500,
        durationMs: 10000,
        soundId: "ui-radar",
        voiceId: null,
        ping: false
    }),
    "ring-load-warning": Object.freeze({
        title: "RING LOAD ABOVE LIMIT",
        severity: ALERT_SEVERITIES.CRITICAL,
        priority: 0,
        areaPx: Infinity,
        cooldownMs: 1000,
        durationMs: 14000,
        soundId: "ui-alarm",
        voiceId: null,
        ping: true
    }),
    custom: Object.freeze({
        title: "Alert",
        severity: ALERT_SEVERITIES.INFO,
        priority: 2,
        areaPx: Infinity,
        cooldownMs: 4000,
        durationMs: 6000,
        soundId: null,
        voiceId: null,
        ping: false
    })
});

export const ALERT_KINDS = Object.freeze(Object.keys(ALERT_RULES));

const DEFAULT_MAX_VISIBLE = 4;
const DEFAULT_MAX_HISTORY = 12;
const DEFAULT_INFO_GAP_MS = 1500;
const DEFAULT_UNDER_ATTACK_QUIET_MS = 6000;

function hasCoords(x, y) {
    return Number.isFinite(x) && Number.isFinite(y);
}

/**
 * Stateful, deterministic alert queue with per-key spatial coalescing,
 * cooldown throttling, and combat-priority sound suppression.
 */
export class AlertManager {
    constructor({
        now = () => Date.now(),
        maxVisible = DEFAULT_MAX_VISIBLE,
        maxHistory = DEFAULT_MAX_HISTORY,
        minInfoGapMs = DEFAULT_INFO_GAP_MS,
        underAttackQuietMs = DEFAULT_UNDER_ATTACK_QUIET_MS
    } = {}) {
        this.now = now;
        this.maxVisible = maxVisible;
        this.maxHistory = maxHistory;
        this.minInfoGapMs = minInfoGapMs;
        this.underAttackQuietMs = underAttackQuietMs;

        this.nextId = 1;
        this.active = []; // active alerts (newest first when queried)
        this.history = []; // recent emitted alerts (newest first)
        this.lastSoundByKey = new Map();
        this.lastInfoSoundAt = -Infinity;
        this.lastCombatAt = -Infinity;
    }

    push({
        kind = "custom",
        key = null,
        title = null,
        detail = "",
        help = "",
        iconId = null,
        entityIds = null,
        warningId = null,
        x = null,
        y = null,
        severity = null,
        priority = null,
        areaPx = null,
        cooldownMs = null,
        durationMs = null,
        soundId = undefined,
        voiceId = undefined,
        ping = undefined,
        now = this.now()
    } = {}) {
        this.prune(now);
        const rule = ALERT_RULES[kind] || ALERT_RULES.custom;
        const resolvedPriority = Number.isInteger(priority) ? priority : rule.priority;
        const resolvedSeverity = severity || rule.severity;
        const resolvedArea = Number.isFinite(areaPx) || areaPx === Infinity ? areaPx : rule.areaPx;
        const resolvedCooldown = Number.isFinite(cooldownMs) ? cooldownMs : rule.cooldownMs;
        const resolvedDuration = Number.isFinite(durationMs) ? durationMs : rule.durationMs;
        const resolvedSound = soundId === undefined ? rule.soundId : soundId;
        const resolvedVoice = voiceId === undefined ? rule.voiceId : voiceId;
        const resolvedPing = ping === undefined ? rule.ping : Boolean(ping);
        const dedupeKey = key || kind;
        const withCoords = hasCoords(x, y);

        if (resolvedPriority === 0) {
            this.lastCombatAt = now;
        }

        // Spatial + key coalescing inside cooldown window
        const existing = this.active.find((entry) => {
            if (entry.dedupeKey !== dedupeKey) return false;
            if (now - entry.lastAt >= resolvedCooldown) return false;
            if (!withCoords || !hasCoords(entry.x, entry.y) || resolvedArea === Infinity) return true;
            return Math.hypot(entry.x - x, entry.y - y) < resolvedArea;
        });

        if (existing) {
            existing.count += 1;
            existing.lastAt = now;
            existing.expiresAt = Math.max(existing.expiresAt, now + resolvedDuration);
            if (detail) existing.detail = detail;
            if (withCoords) {
                existing.x = x;
                existing.y = y;
            }
            return {
                emitted: false,
                coalesced: true,
                alert: { ...existing },
                playSound: false,
                soundId: null,
                voiceId: null,
                ping: false
            };
        }

        const alert = {
            id: this.nextId++,
            kind,
            dedupeKey,
            title: title || rule.title,
            detail: detail || "",
            help: help || "",
            iconId: iconId || null,
            entityIds: Array.isArray(entityIds) ? [...entityIds] : null,
            warningId: warningId || null,
            severity: resolvedSeverity,
            priority: resolvedPriority,
            x: withCoords ? x : null,
            y: withCoords ? y : null,
            count: 1,
            createdAt: now,
            lastAt: now,
            expiresAt: now + resolvedDuration,
            soundId: resolvedSound,
            voiceId: resolvedVoice,
            ping: resolvedPing && withCoords
        };

        this.active.unshift(alert);
        this.history.unshift({ ...alert });
        if (this.history.length > this.maxHistory) {
            this.history.length = this.maxHistory;
        }
        this._enforceCap();

        // Sound throttling: P0 always speaks; P2 info quiets down during active combat or rapid bursts
        const lastKeySound = this.lastSoundByKey.get(dedupeKey) ?? -Infinity;
        let playSound = Boolean(resolvedSound || resolvedVoice) && (now - lastKeySound >= resolvedCooldown);
        if (playSound && resolvedPriority >= 2) {
            const underAttack = now - this.lastCombatAt < this.underAttackQuietMs;
            const tooSoon = now - this.lastInfoSoundAt < this.minInfoGapMs;
            if (underAttack || tooSoon) {
                playSound = false;
            }
        }
        if (playSound) {
            this.lastSoundByKey.set(dedupeKey, now);
            if (resolvedPriority >= 2) this.lastInfoSoundAt = now;
        }

        return {
            emitted: true,
            coalesced: false,
            alert: { ...alert },
            playSound,
            soundId: playSound ? resolvedSound : null,
            voiceId: playSound ? resolvedVoice : null,
            ping: alert.ping
        };
    }

    _enforceCap() {
        while (this.active.length > this.maxVisible) {
            // Evict lowest-priority (highest numeric value), oldest first
            let evictIdx = this.active.length - 1;
            let worstPriority = this.active[evictIdx].priority;
            for (let i = this.active.length - 2; i >= 0; i--) {
                if (this.active[i].priority > worstPriority) {
                    worstPriority = this.active[i].priority;
                    evictIdx = i;
                }
            }
            this.active.splice(evictIdx, 1);
        }
    }

    prune(now = this.now()) {
        this.active = this.active.filter((entry) => entry.expiresAt > now);
    }

    upsertShortage({
        key,
        title,
        detail = "",
        help = "",
        iconId = null,
        x = null,
        y = null,
        entityIds = [],
        warningId = null,
        severity = ALERT_SEVERITIES.WARN,
        now = this.now()
    }) {
        if (!key) return null;
        const withCoords = hasCoords(x, y);
        const existing = this.active.find((entry) => entry.kind === "shortage" && entry.dedupeKey === key);
        if (existing) {
            existing.title = title;
            existing.detail = detail;
            existing.help = help;
            existing.iconId = iconId;
            existing.warningId = warningId;
            existing.entityIds = Array.isArray(entityIds) ? [...entityIds] : [];
            existing.severity = severity;
            existing.x = withCoords ? x : null;
            existing.y = withCoords ? y : null;
            existing.lastAt = now;
            existing.expiresAt = Infinity;
            return { ...existing };
        }
        const alert = {
            id: this.nextId++,
            kind: "shortage",
            dedupeKey: key,
            title,
            detail,
            help,
            iconId,
            entityIds: Array.isArray(entityIds) ? [...entityIds] : [],
            warningId,
            severity,
            priority: 1,
            x: withCoords ? x : null,
            y: withCoords ? y : null,
            count: 1,
            createdAt: now,
            lastAt: now,
            expiresAt: Infinity,
            soundId: null,
            voiceId: null,
            ping: false
        };
        this.active.unshift(alert);
        this.history.unshift({ ...alert });
        if (this.history.length > this.maxHistory) this.history.length = this.maxHistory;
        this._enforceCap();
        return { ...alert };
    }

    removeByKey(key) {
        const before = this.active.length;
        this.active = this.active.filter((entry) => entry.dedupeKey !== key);
        return this.active.length < before;
    }

    clearShortages() {
        const before = this.active.length;
        this.active = this.active.filter((entry) => entry.kind !== "shortage");
        return this.active.length < before;
    }

    dismiss(id) {
        const before = this.active.length;
        this.active = this.active.filter((entry) => entry.id !== id);
        return this.active.length < before;
    }

    getVisible(now = this.now()) {
        this.prune(now);
        return this.active.map((entry) => ({ ...entry }));
    }

    getHistory() {
        return this.history.map((entry) => ({ ...entry }));
    }

    clear() {
        this.active = [];
        this.history = [];
        this.lastSoundByKey.clear();
        this.lastInfoSoundAt = -Infinity;
        this.lastCombatAt = -Infinity;
    }
}

/**
 * Play alert audio immediately: uses optional AU05 voice clip when available,
 * otherwise falls back straight to the short synthesized tone (never waits).
 */
export function playAlertAudio(audio, result) {
    if (!audio || !result?.playSound) return false;
    const { voiceId, soundId, alert } = result;
    const priority = alert?.priority ?? 2;
    try {
        if (voiceId && typeof audio.hasSound === "function" && audio.hasSound(voiceId)) {
            return Boolean(audio.play?.(voiceId));
        }
        if (!soundId) return false;
        if (priority === 0 && typeof audio.alarm === "function") {
            return Boolean(audio.alarm(soundId));
        }
        if (typeof audio.play === "function") {
            return Boolean(audio.play(soundId));
        }
    } catch {
        return false;
    }
    return false;
}
