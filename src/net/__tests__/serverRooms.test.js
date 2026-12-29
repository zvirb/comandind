/**
 * @jest-environment node
 */

import {
    NET_MSG,
    normalizeLobbyCode,
    isValidLobbyCode,
    formatLobbyCode
} from "../protocol.js";
import { LockstepClient } from "../LockstepClient.js";

import LobbyLogic from "../../../game-server/rooms/LobbyLogic.js";
import MatchLogic from "../../../game-server/rooms/MatchLogic.js";

const {
    LOBBY_CODE_ALPHABET,
    MAX_CHAT_HISTORY,
    generateLobbyCode,
    normalizeLobbyCode: serverNormalizeCode,
    isValidLobbyCode: serverIsValidCode,
    LobbyState
} = LobbyLogic;
const { MatchState } = MatchLogic;

function createMatchBridge(matchState) {
    const clients = new Map();

    function broadcast(type, payload) {
        for (const c of clients.values()) {
            const handlers = c.handlers.get(type);
            if (!handlers) continue;
            for (const fn of handlers) fn(JSON.parse(JSON.stringify(payload)));
        }
    }

    function connect(sessionId, opts = {}) {
        const handlers = new Map();
        const client = {
            sessionId,
            handlers,
            onMessage(type, fn) {
                if (!handlers.has(type)) handlers.set(type, []);
                handlers.get(type).push(fn);
            },
            send(type, payload) {
                if (type === NET_MSG.LOCKSTEP_TURN) {
                    const res = matchState.submitTurn(sessionId, payload);
                    if (res.ok && res.finalized) {
                        broadcast(NET_MSG.LOCKSTEP_STEP, res.step);
                        if (res.desync) {
                            broadcast(NET_MSG.LOCKSTEP_DESYNC, res.desync);
                        }
                    }
                } else if (type === NET_MSG.MATCH_SYNC_REQUEST) {
                    const slice = matchState.getReplaySlice(payload?.fromTick ?? 0);
                    const fns = handlers.get(NET_MSG.MATCH_STATE) || [];
                    for (const fn of fns) fn({ ...matchState.snapshot(), replaySlice: slice });
                }
            },
            leave() {
                clients.delete(sessionId);
                const res = matchState.markDisconnected(sessionId);
                if (res.finalized?.finalized) {
                    broadcast(NET_MSG.LOCKSTEP_STEP, res.finalized.step);
                }
            }
        };
        clients.set(sessionId, client);
        matchState.addPlayer(sessionId, opts);
        return client;
    }

    return { connect, broadcast };
}

describe("MP02 lobby logic & protocol parity", () => {
    test("lobby codes generate cleanly and match between server and client helpers", () => {
        let i = 0;
        const rng = () => ((i += 1) % LOBBY_CODE_ALPHABET.length) / LOBBY_CODE_ALPHABET.length;
        const code = generateLobbyCode(rng);
        expect(code).toHaveLength(6);
        expect(isValidLobbyCode(code)).toBe(true);
        expect(serverIsValidCode(code)).toBe(true);
        expect(formatLobbyCode(code)).toBe(`${code.slice(0, 3)}-${code.slice(3)}`);
        expect(normalizeLobbyCode(` ${code.slice(0, 3).toLowerCase()}-${code.slice(3)} `)).toBe(code);
        expect(serverNormalizeCode(` ${code.slice(0, 3).toLowerCase()}-${code.slice(3)} `)).toBe(code);
        expect(isValidLobbyCode("O0I1LL")).toBe(false);
        expect(isValidLobbyCode("ABC")).toBe(false);
    });

    test("lobby manages capacity, host transfer, ready resets, settings, chat, and start", () => {
        const lobby = new LobbyState({ code: "ABCDEF", maxPlayers: 2 });
        expect(lobby.addPlayer("p1", { name: "Alice" }).ok).toBe(true);
        expect(lobby.addPlayer("p2", { name: "Bob" }).ok).toBe(true);
        expect(lobby.addPlayer("p3", { name: "Carol" }).ok).toBe(false);

        // Non-host cannot change settings or start
        expect(lobby.updateSettings("p2", { mapId: "four-corners" }).ok).toBe(false);
        expect(lobby.startMatch("p2").ok).toBe(false);

        // Players ready up, then faction change resets ready
        expect(lobby.updatePlayer("p1", { ready: true }).ok).toBe(true);
        expect(lobby.updatePlayer("p2", { ready: true }).ok).toBe(true);
        expect(lobby.updatePlayer("p2", { faction: "factionC" }).player.ready).toBe(false);
        expect(lobby.startMatch("p1").ok).toBe(false);

        // Changing settings resets non-host ready
        expect(lobby.updatePlayer("p2", { ready: true }).ok).toBe(true);
        expect(lobby.updateSettings("p1", { mapId: "desert-basin", seed: 42 }).ok).toBe(true);
        expect(lobby.snapshot().players.find((p) => p.id === "p2").ready).toBe(false);
        expect(lobby.snapshot().players.find((p) => p.id === "p1").ready).toBe(true);

        // Chat trims and caps history
        expect(lobby.addChat("p1", "   hello world   ").entry.text).toBe("hello world");
        for (let idx = 0; idx < MAX_CHAT_HISTORY + 10; idx += 1) {
            lobby.addChat("p2", `msg-${idx}`);
        }
        expect(lobby.snapshot().chat).toHaveLength(MAX_CHAT_HISTORY);

        // Host leaving transfers host to oldest remaining player
        expect(lobby.removePlayer("p1").newHostId).toBe("p2");
        expect(lobby.snapshot().hostId).toBe("p2");

        // Re-join p1 and start deterministically
        expect(lobby.addPlayer("p1", { name: "Alice" }).ok).toBe(true);
        expect(lobby.updatePlayer("p1", { ready: true }).ok).toBe(true);
        expect(lobby.updatePlayer("p2", { ready: true }).ok).toBe(true);
        const started = lobby.startMatch("p2", { matchId: "m-1" });
        expect(started.ok).toBe(true);
        expect(started.match.matchId).toBe("m-1");
        expect(started.match.seed).toBe(42);
        expect(started.match.players.map((p) => [p.id, p.slot])).toEqual([
            ["p2", 0],
            ["p1", 1]
        ]);
        expect(lobby.addPlayer("p4").ok).toBe(false);
    });
});

describe("MP02 deterministic lockstep match logic", () => {
    test("orders commands by slot regardless of arrival order and waits for all active players", () => {
        const match = new MatchState({
            matchId: "m-lockstep",
            seed: 7,
            players: [
                { id: "pA", slot: 0, faction: "factionA", team: 1 },
                { id: "pB", slot: 1, faction: "factionB", team: 2 },
                { id: "pC", slot: 2, faction: "factionC", team: 3 }
            ]
        });

        const r1 = match.submitTurn("pC", { tick: 0, commands: [{ type: "move", id: 3 }], checksum: "aaa" });
        expect(r1.finalized).toBe(false);
        expect(r1.waitingFor).toEqual(["pA", "pB"]);

        const r2 = match.submitTurn("pA", { tick: 0, commands: [{ type: "move", id: 1 }], checksum: "aaa" });
        expect(r2.finalized).toBe(false);
        expect(r2.waitingFor).toEqual(["pB"]);

        const r3 = match.submitTurn("pB", { tick: 0, commands: [{ type: "move", id: 2 }], checksum: "aaa" });
        expect(r3.finalized).toBe(true);
        expect(r3.desync).toBeNull();
        expect(r3.step.tick).toBe(0);
        expect(r3.step.turns.map((t) => t.playerId)).toEqual(["pA", "pB", "pC"]);
        expect(match.tick).toBe(1);

        // Stale tick rejected
        expect(match.submitTurn("pA", { tick: 0, commands: [] }).ok).toBe(false);
    });

    test("disconnect unblocks waiting tick, reconnect can fetch replay slice, pause & resign work", () => {
        const match = new MatchState({
            players: [
                { id: "p1", slot: 0, team: 1 },
                { id: "p2", slot: 1, team: 2 }
            ]
        });

        expect(match.submitTurn("p1", { tick: 0, commands: [{ type: "build" }] }).finalized).toBe(false);
        const dc = match.markDisconnected("p2");
        expect(dc.finalized.finalized).toBe(true);
        expect(dc.finalized.step.tick).toBe(0);

        match.markReconnected("p2");
        expect(match.getReplaySlice(0)).toHaveLength(1);

        expect(match.setPaused("p1", true).status).toBe("paused");
        expect(match.setPaused("p2", false).status).toBe("running");

        const res = match.resignPlayer("p2");
        expect(res.ended).toBe(true);
        expect(res.winnerTeam).toBe(1);
    });

    test("two LockstepClient instances receive identical canonical steps and detect desyncs", () => {
        const match = new MatchState({ matchId: "m-bridge", seed: 99 });
        const bridge = createMatchBridge(match);
        const c1 = new LockstepClient(bridge.connect("p1", { slot: 0, team: 1 }));
        const c2 = new LockstepClient(bridge.connect("p2", { slot: 1, team: 2 }));

        const desyncs1 = [];
        const desyncs2 = [];
        c1.onDesync((d) => desyncs1.push(d));
        c2.onDesync((d) => desyncs2.push(d));

        const consumed1 = [];
        const consumed2 = [];

        for (let t = 0; t < 5; t += 1) {
            c1.queueCommand({ type: "train", unit: "rifle", t });
            c2.queueCommand({ type: "move", to: [t, t + 1] });
            if (t % 2 === 0) {
                c2.flushTurn(t === 4 ? "bad-hash" : `hash-${t}`);
                c1.flushTurn(`hash-${t}`);
            } else {
                c1.flushTurn(`hash-${t}`);
                c2.flushTurn(`hash-${t}`);
            }
            consumed1.push(...c1.consumeReadySteps());
            consumed2.push(...c2.consumeReadySteps());
        }

        expect(consumed1).toHaveLength(5);
        expect(consumed1).toEqual(consumed2);
        expect(desyncs1).toHaveLength(1);
        expect(desyncs1[0]).toEqual({
            tick: 4,
            checksums: { p1: "hash-4", p2: "bad-hash" }
        });
        expect(desyncs2).toEqual(desyncs1);
    });
});
