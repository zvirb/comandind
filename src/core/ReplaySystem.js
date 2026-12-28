/**
 * Deterministic replay recording and playback with speed controls (E07).
 *
 * Records the match seed and canonical tick-scheduled command log (plus
 * optional state-hash checkpoints for desync detection). Playback feeds the
 * exact same fixed simulation ticks regardless of playback speed (0x..8x) by
 * accumulating fractional steps (`stepCarry`), so replaying at any speed ends
 * with the identical simulation state hash as the live match.
 *
 * Pure module: no DOM, PIXI, or wall-clock dependencies.
 */

import { DEFAULT_SIM_TICK_HZ } from "./GameLoop.js";
import { hashSimState } from "./fixedPoint.js";
import {
    CommandQueue,
    compareCommands,
    createCommand,
    deserializeCommandBatch,
    executeCommand
} from "./CommandSystem.js";
import { MAX_SPEED, MIN_SPEED } from "../game/matchState.js";
import {
    DEFAULT_ERA,
    DEFAULT_GAME_VERSION,
    FORMAT_ERROR_CODES,
    FormatDurabilityError,
    buildEnvelope,
    cloneSafeJson,
    detectEraCrossContamination,
    normalizeCampaignMeta,
    normalizeEra,
    runMigrations,
    safeJsonParse,
    verifyEnvelopeChecksum
} from "./formatEnvelope.js";

export const REPLAY_FORMAT_VERSION = 2;
export const REPLAY_SPEEDS = Object.freeze([0, 0.5, 1, 2, 4, 8]);

const REPLAY_MIGRATIONS = Object.freeze({
    1: (legacy) => {
        const era = normalizeEra(legacy.meta?.era ?? DEFAULT_ERA, { kind: "replay" });
        return {
            ...legacy,
            version: 2,
            envelope: buildEnvelope({
                kind: "replay",
                formatVersion: 2,
                gameVersion: legacy.meta?.gameVersion ?? DEFAULT_GAME_VERSION,
                era,
                campaign: normalizeCampaignMeta(legacy.meta?.campaign ?? null),
                rulesHash: legacy.meta?.rulesHash ?? null,
                customRulesPatch: legacy.meta?.customRulesPatch ?? null,
                stateHash: typeof legacy.finalHash === "string" ? legacy.finalHash : null,
                payload: undefined
            })
        };
    }
});

function extractReplayPayload(data) {
    return {
        seed: data.seed,
        tickHz: data.tickHz,
        biome: data.biome,
        playerCount: data.playerCount,
        totalTicks: data.totalTicks,
        finalHash: data.finalHash ?? null,
        commands: data.commands ?? [],
        checkpoints: data.checkpoints ?? [],
        meta: data.meta ?? null
    };
}

function collectReplayUnitIds(data) {
    const ids = [];
    if (!Array.isArray(data?.commands)) return ids;
    for (const cmd of data.commands) {
        const payload = cmd?.payload;
        if (!payload || typeof payload !== "object") continue;
        if (typeof payload.unitType === "string") ids.push(payload.unitType);
        if (typeof payload.buildingType === "string") ids.push(payload.buildingType);
    }
    return ids;
}

/**
 * Step a parsed replay object sequentially from v1..current to REPLAY_FORMAT_VERSION.
 */
export function migrateReplay(rawReplay) {
    const parsed = typeof rawReplay === "string" ? safeJsonParse(rawReplay, { kind: "replay" }) : rawReplay;
    const migrated = runMigrations(parsed, {
        kind: "replay",
        targetVersion: REPLAY_FORMAT_VERSION,
        migrations: REPLAY_MIGRATIONS
    });
    const era = normalizeEra(migrated.envelope?.era ?? DEFAULT_ERA, { kind: "replay" });
    const badIds = detectEraCrossContamination(era, collectReplayUnitIds(migrated));
    if (badIds.length > 0) {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.ERA_MISMATCH,
            `Invalid replay data: ${era} replay contains cross-era definitions: ${badIds.join(", ")}`,
            {
                kind: "replay",
                version: migrated.version,
                details: { era, badIds },
                userMessage: `This ${era} replay contains incompatible units or buildings from another era.`
            }
        );
    }
    return migrated;
}

/**
 * Parse and validate a serialized replay JSON string or object.
 */
export function parseReplay(replayData, { verifyChecksum = true } = {}) {
    const raw = migrateReplay(replayData);
    verifyEnvelopeChecksum(raw.envelope, extractReplayPayload(raw), { kind: "replay", verifyChecksum });
    if (!Number.isFinite(raw.seed)) {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.INVALID_PAYLOAD,
            "Invalid replay data: missing numeric seed",
            {
                kind: "replay",
                version: raw.version,
                userMessage: "This replay file is missing its match seed and cannot be played."
            }
        );
    }
    if (!Array.isArray(raw.commands)) {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.INVALID_PAYLOAD,
            "Invalid replay data: missing commands array",
            {
                kind: "replay",
                version: raw.version,
                userMessage: "This replay file is missing its command log and cannot be played."
            }
        );
    }
    const commands = deserializeCommandBatch(JSON.stringify(raw.commands));
    const checkpoints = Array.isArray(raw.checkpoints)
        ? raw.checkpoints
            .filter((cp) => cp && Number.isInteger(cp.tick) && typeof cp.hash === "string")
            .map((cp) => ({ tick: cp.tick, hash: cp.hash }))
            .sort((a, b) => a.tick - b.tick)
        : [];

    return {
        version: REPLAY_FORMAT_VERSION,
        envelope: raw.envelope ? cloneSafeJson(raw.envelope) : null,
        era: raw.envelope?.era ?? DEFAULT_ERA,
        campaign: raw.envelope?.campaign ? cloneSafeJson(raw.envelope.campaign) : null,
        rulesHash: raw.envelope?.rulesHash ?? null,
        customRulesPatch: raw.envelope?.customRulesPatch ? cloneSafeJson(raw.envelope.customRulesPatch) : null,
        seed: Math.trunc(raw.seed),
        tickHz: Number.isFinite(raw.tickHz) && raw.tickHz > 0 ? raw.tickHz : DEFAULT_SIM_TICK_HZ,
        biome: typeof raw.biome === "string" ? raw.biome : "temperate",
        playerCount: Number.isInteger(raw.playerCount) && raw.playerCount > 0 ? raw.playerCount : 2,
        totalTicks: Math.max(0, Math.trunc(raw.totalTicks ?? 0)),
        finalHash: typeof raw.finalHash === "string" ? raw.finalHash : null,
        commands,
        checkpoints,
        meta: raw.meta && typeof raw.meta === "object" ? cloneSafeJson(raw.meta) : null
    };
}

/**
 * Records a live match's seed, command log, and optional hash checkpoints.
 */
export class ReplayRecorder {
    constructor({
        seed,
        tickHz = DEFAULT_SIM_TICK_HZ,
        biome = "temperate",
        playerCount = 2,
        meta = null,
        gameVersion = DEFAULT_GAME_VERSION,
        era = DEFAULT_ERA,
        campaign = null,
        rulesHash = null,
        customRulesPatch = null
    } = {}) {
        if (!Number.isFinite(seed)) {
            throw new Error("ReplayRecorder requires a numeric seed");
        }
        this.seed = Math.trunc(seed);
        this.tickHz = tickHz;
        this.biome = biome;
        this.playerCount = playerCount;
        this.meta = meta ? cloneSafeJson(meta) : null;
        this.gameVersion = gameVersion;
        this.era = normalizeEra(era, { kind: "replay" });
        this.campaign = normalizeCampaignMeta(campaign);
        this.rulesHash = typeof rulesHash === "string" && rulesHash.length > 0 ? rulesHash : null;
        this.customRulesPatch = customRulesPatch && typeof customRulesPatch === "object"
            ? cloneSafeJson(customRulesPatch)
            : null;
        this.commands = [];
        this.checkpoints = [];
        this.totalTicks = 0;
        this.finalHash = null;
    }

    recordCommand(command) {
        const canonical = createCommand(command.type, command.payload, command);
        this.commands.push(canonical);
        if (canonical.tick > this.totalTicks) {
            this.totalTicks = canonical.tick;
        }
        return canonical;
    }

    recordCommands(commands = []) {
        for (const cmd of commands) {
            this.recordCommand(cmd);
        }
    }

    recordCheckpoint(tick, hash) {
        const t = Math.max(0, Math.trunc(tick));
        this.checkpoints.push({ tick: t, hash: String(hash) });
        if (t > this.totalTicks) this.totalTicks = t;
    }

    finish({ finalTick, finalHash = null } = {}) {
        if (Number.isInteger(finalTick) && finalTick >= this.totalTicks) {
            this.totalTicks = finalTick;
        }
        if (typeof finalHash === "string") {
            this.finalHash = finalHash;
        }
        return this;
    }

    toObject() {
        const base = {
            version: REPLAY_FORMAT_VERSION,
            seed: this.seed,
            tickHz: this.tickHz,
            biome: this.biome,
            playerCount: this.playerCount,
            totalTicks: this.totalTicks,
            finalHash: this.finalHash,
            commands: [...this.commands].sort(compareCommands),
            checkpoints: [...this.checkpoints].sort((a, b) => a.tick - b.tick),
            meta: this.meta ? cloneSafeJson(this.meta) : null
        };
        return {
            ...base,
            envelope: buildEnvelope({
                kind: "replay",
                formatVersion: REPLAY_FORMAT_VERSION,
                gameVersion: this.gameVersion,
                era: this.era,
                campaign: this.campaign,
                rulesHash: this.rulesHash,
                customRulesPatch: this.customRulesPatch,
                stateHash: this.finalHash,
                payload: extractReplayPayload(base)
            })
        };
    }

    toJSON() {
        return JSON.stringify(this.toObject());
    }

    static fromJSON(json, options) {
        const data = parseReplay(json, options);
        const recorder = new ReplayRecorder({
            seed: data.seed,
            tickHz: data.tickHz,
            biome: data.biome,
            playerCount: data.playerCount,
            meta: data.meta,
            gameVersion: data.envelope?.gameVersion ?? DEFAULT_GAME_VERSION,
            era: data.era,
            campaign: data.campaign,
            rulesHash: data.rulesHash,
            customRulesPatch: data.customRulesPatch
        });
        recorder.commands = data.commands;
        recorder.checkpoints = data.checkpoints;
        recorder.totalTicks = data.totalTicks;
        recorder.finalHash = data.finalHash;
        return recorder;
    }
}

/**
 * Plays back a recorded replay deterministically with speed & pause controls.
 */
export class ReplayPlayer {
    constructor(replayData, { speed = 1, verifyChecksum = true } = {}) {
        this.replay = parseReplay(replayData, { verifyChecksum });
        this.queue = new CommandQueue();
        for (const cmd of this.replay.commands) {
            this.queue.schedule(cmd);
        }
        this.checkpointMap = new Map();
        for (const cp of this.replay.checkpoints) {
            this.checkpointMap.set(cp.tick, cp.hash);
        }
        this.speed = this._clampSpeed(speed);
        this.paused = false;
        this.stepCarry = 0;
        this.currentTick = 0;
        this.finished = this.replay.totalTicks === 0;
        this.desyncs = [];
    }

    _clampSpeed(value) {
        const num = Number(value);
        if (!Number.isFinite(num)) return 1;
        return Math.max(MIN_SPEED, Math.min(MAX_SPEED, num));
    }

    setSpeed(speed) {
        this.speed = this._clampSpeed(speed);
        return this.speed;
    }

    getSpeed() {
        return this.speed;
    }

    pause() {
        this.paused = true;
    }

    resume() {
        this.paused = false;
    }

    togglePause() {
        this.paused = !this.paused;
        return this.paused;
    }

    isPaused() {
        return this.paused;
    }

    getProgress() {
        if (this.replay.totalTicks <= 0) return 1;
        return Math.max(0, Math.min(1, this.currentTick / this.replay.totalTicks));
    }

    verifyCheckpoint(tick, actualHash) {
        if (!this.checkpointMap.has(tick)) return true;
        const expected = this.checkpointMap.get(tick);
        if (expected !== actualHash) {
            this.desyncs.push({ tick, expected, actual: actualHash });
            return false;
        }
        return true;
    }

    _stepOneTick(context) {
        const { world, match = null, onTick = null, pathfindingSystem = null, enforceOwnership = false } = context;
        const nextTick = this.currentTick + 1;
        const due = this.queue.drainForTick(nextTick);
        for (const cmd of due) {
            executeCommand(cmd, { ...context, world, match, pathfindingSystem, enforceOwnership });
        }
        const dt = 1 / this.replay.tickHz;
        world.stepFixedTick(dt);
        this.currentTick = nextTick;
        if (typeof onTick === "function") {
            onTick(nextTick, world, match);
        }
        if (this.checkpointMap.has(nextTick)) {
            this.verifyCheckpoint(nextTick, hashSimState(world));
        }
        if (this.currentTick >= this.replay.totalTicks) {
            this.finished = true;
        }
    }

    /**
     * Advance playback for one render/loop frame using the active speed factor.
     * Speed changes how many fixed ticks run, never the duration of a tick.
     */
    stepFrame(context = {}) {
        if (this.finished || this.paused || this.speed <= 0) return 0;
        const total = this.stepCarry + this.speed;
        const steps = Math.floor(total + 1e-9);
        this.stepCarry = Math.max(0, total - steps);

        let executed = 0;
        for (let i = 0; i < steps && !this.finished; i++) {
            this._stepOneTick(context);
            executed++;
        }
        return executed;
    }

    /**
     * Run the replay straight to `totalTicks` and compare against `finalHash`.
     */
    runToEnd(context = {}) {
        while (!this.finished) {
            this._stepOneTick(context);
        }
        const finalHash = hashSimState(context.world);
        return {
            finalTick: this.currentTick,
            finalHash,
            expectedHash: this.replay.finalHash,
            matchesExpected: this.replay.finalHash === null || finalHash === this.replay.finalHash,
            desyncs: [...this.desyncs]
        };
    }
}
