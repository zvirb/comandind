/**
 * Every match keeps a recording of itself (E15): how it was set up and the orders of the player, by step. Played again,
 * the same computer players, towns and weather do the same things, so nothing else has to be stored.
 */

import { hashSimState } from "../core/fixedPoint.js";
import { COMMAND_TYPES } from "../core/CommandSystem.js";
import { ReplayPlayer, ReplayRecorder } from "../core/ReplaySystem.js";

const STEPS_A_SECOND = 15;
/** How often the recording notes what the match looked like, to tell later if it is played again exactly. */
const CHECK_STEPS = 60 * STEPS_A_SECOND;
/** Shorter than this nobody watches again. */
const SHORTEST_STEPS = 30 * STEPS_A_SECOND;

/**
 * The setup to start the match from again. A map that loading made from its seed or its name is made again.
 * @param {object} params - what the match was entered with
 */
export function replaySetup(params = {}) {
    const { replay: _replay, mapIsMade, mapData, trainingProgress: _progress, ...setup } = params;
    return JSON.parse(JSON.stringify(mapIsMade || !mapData ? setup : { ...setup, mapData }));
}

export class MatchRecording {
    /** @param {{ params: object, world: object, playerId: string, seed: number|null, info: object }} options */
    constructor({ params, world, playerId, seed, info = {} }) {
        this.world = world;
        this.playerId = playerId;
        this.startTick = world.tick ?? 0;
        this.isStored = false;
        this.recorder = new ReplayRecorder({
            seed: Number.isFinite(seed) ? seed : 1,
            tickHz: STEPS_A_SECOND,
            biome: info.biome,
            playerCount: params.players?.length || 2,
            meta: { ...info, startTick: this.startTick }
        });
        // Kept out of `meta` above, which copies it key by key: a map or a saved match is large
        this.setup = replaySetup(params);
    }

    /** The orders about to be carried out in step `tick`, in their order. */
    record(tick, commands) {
        let seq = 0;
        for (const command of commands) {
            // What an AI model told a computer player can't be worked out again either (LL06)
            if (command.playerId === this.playerId || command.type === COMMAND_TYPES.AI_PLAN) this.recorder.recordCommand({ ...command, tick, seq: seq++ });
        }
    }

    /** After step `world.tick`. */
    stepped() {
        const { tick } = this.world;
        if ((tick - this.startTick) % CHECK_STEPS === 0) this.recorder.recordCheckpoint(tick, hashSimState(this.world));
    }

    get isWorthKeeping() {
        return this.world.tick - this.startTick >= SHORTEST_STEPS;
    }

    /** The finished recording as JSON text. */
    finish(outcome = null) {
        const { recorder, world } = this;
        recorder.finish({ finalTick: world.tick, finalHash: hashSimState(world) });
        recorder.meta = { ...recorder.meta, outcome, setup: this.setup };
        return recorder.toJSON();
    }
}

/** A recording being played in a match. */
export class MatchPlayback {
    /** @param {string|object} replay - what `MatchRecording.finish` gave */
    constructor(replay) {
        this.player = new ReplayPlayer(replay);
        this.data = this.player.replay;
        this.startTick = this.data.meta?.startTick ?? 0;
        this.isOver = false;
        this.differsFrom = null; // the step from which the match is no longer the one that was recorded
    }

    /** The recorded orders for step `tick`. */
    ordersFor(tick) {
        return this.player.queue.drainForTick(tick);
    }

    /** After step `world.tick`: is that the end of it? */
    stepped(world) {
        const { tick } = world;
        const isEnd = tick >= this.data.totalTicks;
        const isDue = this.player.checkpointMap.has(tick) || (isEnd && this.data.finalHash);
        if (isDue && this.differsFrom === null) {
            const expected = isEnd && this.data.finalHash ? this.data.finalHash : this.player.checkpointMap.get(tick);
            if (hashSimState(world) !== expected) this.differsFrom = tick;
        }
        this.isOver ||= isEnd;
        return this.isOver;
    }

    secondsPlayed(tick) {
        return Math.max(0, Math.min(tick, this.data.totalTicks) - this.startTick) / STEPS_A_SECOND;
    }

    get seconds() {
        return (this.data.totalTicks - this.startTick) / STEPS_A_SECOND;
    }
}

/** What to start the loading screen with to watch `replay`. */
export function replayLaunch(replay) {
    const data = typeof replay === "string" ? JSON.parse(replay) : replay;
    return { ...data.meta.setup, speed: 1, replay: data };
}
