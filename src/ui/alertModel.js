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

/**
 * How long an alert stands in full before it shrinks to its icon (UI95). Losses and the base stay longer.
 * A rule's `many` is the title once more than one unit is meant. `perUnit` marks kinds that come with every hit:
 * they count the units that were hit (`unitId`), never the hits.
 */
export const ALERT_OPEN_MS = 4000;
const LONG_OPEN_MS = 8000;

export const ALERT_RULES = Object.freeze({
    "base-under-attack": Object.freeze({
        title: "Base under attack",
        iconId: "attack",
        openMs: LONG_OPEN_MS,
        perUnit: true,
        many: (n) => `Base under attack: ${n} buildings hit`,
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
        iconId: "attack",
        perUnit: true,
        many: (n) => `${n} harvesters under attack`,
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
        iconId: "lost",
        openMs: LONG_OPEN_MS,
        many: (n) => `${n} harvesters lost!`,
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
        iconId: "lost",
        openMs: LONG_OPEN_MS,
        many: (n) => `${n} buildings lost`,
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
        iconId: "lost",
        openMs: LONG_OPEN_MS,
        many: (n) => `${n} units lost`,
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
        iconId: "power",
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
        iconId: "done",
        many: (n) => `${n} buildings ready`,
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
        iconId: "done",
        many: (n) => `${n} units ready`,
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
        iconId: "done",
        many: (n) => `${n} upgrades complete`,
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
        iconId: "scout",
        perUnit: true,
        many: (n) => `${n} enemies spotted`,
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
        iconId: "attack",
        perUnit: true,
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
        iconId: "warning",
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
        iconId: "warning",
        openMs: LONG_OPEN_MS,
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
        iconId: "warning",
        openMs: LONG_OPEN_MS,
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
        iconId: "radio",
        openMs: Infinity,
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
        iconId: "radio",
        openMs: Infinity,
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
        iconId: "warning",
        openMs: Infinity,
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
        iconId: "warning",
        openMs: Infinity,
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
/** A shortage that comes back sooner than this is the same one: only its mark in the top bar shows it. */
const SAME_SHORTAGE_MS = 180000;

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
        this.shortageSeenAt = new Map(); // by key, for those with a mark in the top bar
    }

    push({
        kind = "custom",
        key = null,
        title = null,
        detail = "",
        help = "",
        iconId = null,
        entityIds = null,
        unitId = null,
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
            if (unitId !== null && entry.unitIds.has(unitId)) return true; // it drove on, but it is the same fight
            if (!withCoords || !hasCoords(entry.x, entry.y) || resolvedArea === Infinity) return true;
            return Math.hypot(entry.x - x, entry.y - y) < resolvedArea;
        });

        if (existing) {
            const wasOver = existing.expiresAt <= now;
            const isMore = !rule.perUnit || (unitId !== null && !existing.unitIds.has(unitId));
            if (unitId !== null) existing.unitIds.add(unitId);
            if (isMore) existing.count = rule.perUnit ? Math.max(1, existing.unitIds.size) : existing.count + 1;
            if (isMore || wasOver) existing.openUntil = now + existing.openMs;
            if (rule.many && existing.count > 1 && (!title || title !== existing.title)) existing.title = rule.many(existing.count);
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
            iconId: iconId || rule.iconId,
            entityIds: Array.isArray(entityIds) ? [...entityIds] : null,
            unitIds: new Set(unitId === null ? [] : [unitId]),
            warningId: warningId || null,
            severity: resolvedSeverity,
            priority: resolvedPriority,
            x: withCoords ? x : null,
            y: withCoords ? y : null,
            count: 1,
            createdAt: now,
            lastAt: now,
            expiresAt: now + resolvedDuration,
            forgetAfterMs: rule.perUnit ? resolvedCooldown : 0,
            openMs: rule.openMs ?? ALERT_OPEN_MS,
            openUntil: now + (rule.openMs ?? ALERT_OPEN_MS),
            isDismissed: false,
            soundId: resolvedSound,
            voiceId: resolvedVoice,
            ping: resolvedPing && withCoords
        };

        this.active.unshift(alert);
        this._remember(alert);
        if (this.history.length > this.maxHistory) {
            this.history.length = this.maxHistory;
        }
        this._enforceCap(now);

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

    _remember(alert) {
        this.history.unshift({ ...alert });
    }

    _isShown(entry, now) {
        // A shortage with a mark in the top bar needs its box only once; after that the mark is enough
        return !entry.isDismissed && entry.expiresAt > now && !(entry.hasMark && now >= entry.openUntil);
    }

    _enforceCap(now = this.now()) {
        for (;;) {
            const shown = this.active.filter((entry) => this._isShown(entry, now));
            if (shown.length <= this.maxVisible) return;
            // Evict lowest-priority (highest numeric value), oldest first
            const worst = shown.reduceRight((out, entry) => (!out || entry.priority > out.priority ? entry : out), null);
            if (worst.hasMark) worst.openUntil = now;
            else this.active.splice(this.active.indexOf(worst), 1);
        }
    }

    /** A fight that has gone quiet, or was closed, is kept for its cooldown, so that the next hit in it says nothing new. */
    prune(now = this.now()) {
        this.active = this.active.filter((entry) => entry.expiresAt > now || now - entry.lastAt < entry.forgetAfterMs);
    }

    /** A shortage that lasts. `hasMark` says that the top bar marks `resource`, so that its box comes up only once (UI95). */
    upsertShortage({
        key,
        resource = null,
        hasMark = false,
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
        const seenAt = this.shortageSeenAt.get(key) ?? -Infinity;
        if (hasMark) this.shortageSeenAt.set(key, now);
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
            unitIds: new Set(),
            severity,
            priority: 1,
            x: withCoords ? x : null,
            y: withCoords ? y : null,
            count: 1,
            createdAt: now,
            lastAt: now,
            expiresAt: Infinity,
            forgetAfterMs: 0,
            openMs: LONG_OPEN_MS,
            openUntil: hasMark && now - seenAt < SAME_SHORTAGE_MS ? now : now + LONG_OPEN_MS,
            resource,
            hasMark,
            isDismissed: false,
            soundId: null,
            voiceId: null,
            ping: false
        };
        this.active.unshift(alert);
        this._remember(alert);
        if (this.history.length > this.maxHistory) this.history.length = this.maxHistory;
        this._enforceCap(now);
        return { ...alert };
    }

    /** What the top bar marks: everything that is short now. */
    shortResources() {
        return new Set(this.active.filter((entry) => entry.hasMark).map((entry) => entry.resource));
    }

    /** A press on a mark in the top bar: its boxes come back, also those that were closed. */
    showShortage(resource, now = this.now()) {
        const boxes = this.active.filter((entry) => entry.hasMark && entry.resource === resource);
        for (const entry of boxes) Object.assign(entry, { isDismissed: false, openUntil: now + entry.openMs });
        this._enforceCap(now);
        return boxes.length > 0;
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

    /** Close an alert and all others of its kind. They stay away until that fight or shortage is over. */
    dismiss(id) {
        const chosen = this.active.find((entry) => entry.id === id);
        if (!chosen || chosen.isDismissed) return false;
        for (const entry of this.active) {
            if (entry.dedupeKey === chosen.dedupeKey) entry.isDismissed = true;
        }
        this.active = this.active.filter((entry) => !entry.isDismissed || entry.forgetAfterMs > 0 || entry.expiresAt === Infinity);
        return true;
    }

    /** Where a press on an alert goes: first to its own place, then from one place of the same kind to the next. */
    nextPlace(id, now = this.now()) {
        const own = this.active.find((entry) => entry.id === id);
        if (!own || !hasCoords(own.x, own.y)) return null;
        const places = [own, ...this.active.filter((entry) => entry !== own && entry.dedupeKey === own.dedupeKey
            && this._isShown(entry, now) && hasCoords(entry.x, entry.y))];
        const { x, y } = places[(own.visits ?? 0) % places.length];
        own.visits = (own.visits ?? 0) + 1;
        return { x, y };
    }

    /** What the feed shows. `isSmall` alerts are down to their icon. */
    getVisible(now = this.now()) {
        this.prune(now);
        return this.active.filter((entry) => this._isShown(entry, now))
            .map((entry) => ({ ...entry, isSmall: now >= entry.openUntil }));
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
        this.shortageSeenAt.clear();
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
