import { NET_MSG } from "./protocol.js";

/**
 * Transport-agnostic deterministic lockstep client wrapper.
 * Works with any room-like object providing `send(type, payload)`,
 * `onMessage(type, handler)`, and optional `leave()`.
 */
export class LockstepClient {
    constructor(room, options = {}) {
        if (!room || typeof room.send !== "function" || typeof room.onMessage !== "function") {
            throw new TypeError("LockstepClient requires a room with send() and onMessage().");
        }
        this.room = room;
        this.nextSendTick = Number.isInteger(options.startTick) && options.startTick >= 0 ? options.startTick : 0;
        this.nextConsumeTick = this.nextSendTick;
        this.queuedCommands = [];
        this.stepBuffer = new Map();
        this.desyncHandlers = new Set();
        this.stateHandlers = new Set();
        this.endedHandlers = new Set();
        this.desyncs = [];

        this.room.onMessage(NET_MSG.LOCKSTEP_STEP, (step) => {
            if (!step || !Number.isInteger(step.tick)) return;
            if (step.tick < this.nextConsumeTick) return;
            this.stepBuffer.set(step.tick, step);
        });

        this.room.onMessage(NET_MSG.LOCKSTEP_DESYNC, (report) => {
            this.desyncs.push(report);
            for (const handler of this.desyncHandlers) handler(report);
        });

        this.room.onMessage(NET_MSG.MATCH_STATE, (state) => {
            if (Array.isArray(state?.replaySlice)) {
                for (const step of state.replaySlice) {
                    if (step && Number.isInteger(step.tick) && step.tick >= this.nextConsumeTick) {
                        this.stepBuffer.set(step.tick, step);
                    }
                }
            }
            for (const handler of this.stateHandlers) handler(state);
        });

        this.room.onMessage(NET_MSG.MATCH_ENDED, (payload) => {
            for (const handler of this.endedHandlers) handler(payload);
        });
    }

    queueCommand(command) {
        this.queuedCommands.push(command);
    }

    flushTurn(checksum = null) {
        const tick = this.nextSendTick;
        const commands = this.queuedCommands;
        this.queuedCommands = [];
        this.nextSendTick += 1;
        this.room.send(NET_MSG.LOCKSTEP_TURN, { tick, commands, checksum });
        return tick;
    }

    consumeReadySteps() {
        const ready = [];
        while (this.stepBuffer.has(this.nextConsumeTick)) {
            const step = this.stepBuffer.get(this.nextConsumeTick);
            this.stepBuffer.delete(this.nextConsumeTick);
            this.nextConsumeTick += 1;
            ready.push(step);
        }
        return ready;
    }

    requestSync(fromTick = this.nextConsumeTick) {
        this.room.send(NET_MSG.MATCH_SYNC_REQUEST, { fromTick });
    }

    onDesync(handler) {
        this.desyncHandlers.add(handler);
        return () => this.desyncHandlers.delete(handler);
    }

    onState(handler) {
        this.stateHandlers.add(handler);
        return () => this.stateHandlers.delete(handler);
    }

    onEnded(handler) {
        this.endedHandlers.add(handler);
        return () => this.endedHandlers.delete(handler);
    }

    leave() {
        if (typeof this.room.leave === "function") return this.room.leave();
        return undefined;
    }
}
