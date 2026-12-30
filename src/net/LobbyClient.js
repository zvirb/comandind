import { isValidLobbyCode, normalizeLobbyCode, LOBBY_CODE_ALPHABET, LOBBY_CODE_LENGTH } from "./protocol.js";

const DEFAULT_COLORS = [
    "#3b82f6",
    "#ef4444",
    "#eab308",
    "#22c55e",
    "#a855f7",
    "#f97316",
    "#06b6d4",
    "#ec4899"
];

const DEFAULT_FACTIONS = ["factionA", "factionB", "factionC", "civilian"];

function randomCode() {
    let out = "";
    for (let i = 0; i < LOBBY_CODE_LENGTH; i += 1) {
        out += LOBBY_CODE_ALPHABET[Math.floor(Math.random() * LOBBY_CODE_ALPHABET.length)];
    }
    return out;
}

export class InMemoryLobbyHub {
    constructor() {
        this.lobbies = new Map();
        this.listeners = new Map();
        this.nextId = 1;
    }

    _emit(code, snap) {
        const subs = this.listeners.get(code);
        if (!subs) return;
        for (const fn of subs) fn(JSON.parse(JSON.stringify(snap)));
    }

    subscribe(code, fn) {
        if (!this.listeners.has(code)) this.listeners.set(code, new Set());
        this.listeners.get(code).add(fn);
        return () => this.listeners.get(code)?.delete(fn);
    }

    _snapshot(lobby) {
        return {
            code: lobby.code,
            hostId: lobby.hostId,
            maxPlayers: lobby.maxPlayers,
            status: lobby.status,
            settings: { ...lobby.settings },
            players: lobby.players.map((p) => ({ ...p })),
            chat: lobby.chat.map((c) => ({ ...c })),
            startedMatch: lobby.startedMatch ? JSON.parse(JSON.stringify(lobby.startedMatch)) : null
        };
    }

    _pickColor(lobby) {
        const used = new Set(lobby.players.map((p) => p.color));
        return DEFAULT_COLORS.find((c) => !used.has(c)) || DEFAULT_COLORS[0];
    }

    _pickFaction(lobby) {
        const used = new Set(lobby.players.map((p) => p.faction));
        return DEFAULT_FACTIONS.find((f) => f !== "civilian" && !used.has(f)) || "factionA";
    }

    createLobby(opts = {}) {
        let code = randomCode();
        while (this.lobbies.has(code)) code = randomCode();
        const sessionId = `mem-${this.nextId}`;
        this.nextId += 1;
        const lobby = {
            code,
            hostId: sessionId,
            maxPlayers: opts.maxPlayers || 8,
            status: "open",
            settings: { mapId: "default", seed: 1, era: "1950", climate: "temperate", mode: "skirmish", ...(opts.settings || {}) },
            players: [{
                id: sessionId,
                name: (opts.name || "Host").trim().slice(0, 32) || "Host",
                faction: DEFAULT_FACTIONS.includes(opts.faction) ? opts.faction : "factionA",
                color: DEFAULT_COLORS.includes(opts.color) ? opts.color : DEFAULT_COLORS[0],
                team: Number.isInteger(opts.team) ? opts.team : 1,
                ready: false,
                isHost: true
            }],
            chat: [],
            nextChatId: 1,
            startedMatch: null
        };
        this.lobbies.set(code, lobby);
        return { code, sessionId, state: this._snapshot(lobby) };
    }

    joinLobby(rawCode, opts = {}) {
        const code = normalizeLobbyCode(rawCode);
        const lobby = this.lobbies.get(code);
        if (!lobby) throw new Error("Lobby not found.");
        if (lobby.status !== "open") throw new Error("Lobby is not open.");
        if (lobby.players.length >= lobby.maxPlayers) throw new Error("Lobby is full.");
        const sessionId = `mem-${this.nextId}`;
        this.nextId += 1;
        lobby.players.push({
            id: sessionId,
            name: (opts.name || `Player ${lobby.players.length + 1}`).trim().slice(0, 32),
            faction: DEFAULT_FACTIONS.includes(opts.faction) ? opts.faction : this._pickFaction(lobby),
            color: DEFAULT_COLORS.includes(opts.color) ? opts.color : this._pickColor(lobby),
            team: Number.isInteger(opts.team) ? opts.team : lobby.players.length + 1,
            ready: false,
            isHost: false
        });
        const state = this._snapshot(lobby);
        this._emit(code, state);
        return { code, sessionId, state };
    }

    updatePlayer(code, sessionId, patch = {}) {
        const lobby = this.lobbies.get(code);
        if (!lobby) throw new Error("Lobby not found.");
        const p = lobby.players.find((x) => x.id === sessionId);
        if (!p) throw new Error("Player not in lobby.");
        let resetReady = false;
        if (typeof patch.name === "string" && patch.name.trim()) p.name = patch.name.trim().slice(0, 32);
        if (patch.faction !== undefined && DEFAULT_FACTIONS.includes(patch.faction) && p.faction !== patch.faction) {
            p.faction = patch.faction;
            resetReady = true;
        }
        if (patch.color !== undefined && DEFAULT_COLORS.includes(patch.color)) p.color = patch.color;
        if (Number.isInteger(patch.team) && patch.team >= 1 && patch.team <= 8 && p.team !== patch.team) {
            p.team = patch.team;
            resetReady = true;
        }
        if (typeof patch.ready === "boolean") p.ready = patch.ready;
        else if (resetReady) p.ready = false;
        const state = this._snapshot(lobby);
        this._emit(code, state);
        return state;
    }

    updateSettings(code, sessionId, patch = {}) {
        const lobby = this.lobbies.get(code);
        if (!lobby) throw new Error("Lobby not found.");
        if (lobby.hostId !== sessionId) throw new Error("Only the host can change settings.");
        Object.assign(lobby.settings, patch);
        for (const p of lobby.players) {
            if (p.id !== lobby.hostId) p.ready = false;
        }
        const state = this._snapshot(lobby);
        this._emit(code, state);
        return state;
    }

    sendChat(code, sessionId, text) {
        const lobby = this.lobbies.get(code);
        if (!lobby) throw new Error("Lobby not found.");
        const p = lobby.players.find((x) => x.id === sessionId);
        if (!p) throw new Error("Player not in lobby.");
        const cleaned = String(text || "").trim().slice(0, 240);
        if (!cleaned) throw new Error("Chat message cannot be empty.");
        const entry = { id: lobby.nextChatId, from: sessionId, name: p.name, text: cleaned, timestamp: Date.now() };
        lobby.nextChatId += 1;
        lobby.chat.push(entry);
        if (lobby.chat.length > 100) lobby.chat.splice(0, lobby.chat.length - 100);
        const state = this._snapshot(lobby);
        this._emit(code, state);
        return state;
    }

    startMatch(code, sessionId) {
        const lobby = this.lobbies.get(code);
        if (!lobby) throw new Error("Lobby not found.");
        if (lobby.hostId !== sessionId) throw new Error("Only the host can start the match.");
        if (lobby.players.length < 2) throw new Error("Need at least 2 players to start.");
        for (const p of lobby.players) {
            if (!p.ready) throw new Error(`${p.name} is not ready.`);
        }
        lobby.status = "started";
        lobby.startedMatch = {
            matchId: `match-${code}`,
            code,
            seed: lobby.settings.seed,
            settings: { ...lobby.settings },
            players: lobby.players.map((p, slot) => ({ ...p, slot }))
        };
        const state = this._snapshot(lobby);
        this._emit(code, state);
        return state;
    }

    leave(code, sessionId) {
        const lobby = this.lobbies.get(code);
        if (!lobby) return;
        lobby.players = lobby.players.filter((p) => p.id !== sessionId);
        if (lobby.players.length === 0) {
            this.lobbies.delete(code);
            return;
        }
        if (lobby.hostId === sessionId) {
            lobby.players[0].isHost = true;
            lobby.hostId = lobby.players[0].id;
        }
        this._emit(code, this._snapshot(lobby));
    }
}

export class InMemoryLobbyTransport {
    constructor(hub = new InMemoryLobbyHub()) {
        this.hub = hub;
        this.unsub = null;
        this.stateCb = null;
    }

    async createLobby(opts) {
        const res = this.hub.createLobby(opts);
        this._watch(res.code);
        return res;
    }

    async joinLobby(code, opts) {
        const res = this.hub.joinLobby(code, opts);
        this._watch(res.code);
        return res;
    }

    async updatePlayer(code, sessionId, patch) {
        return this.hub.updatePlayer(code, sessionId, patch);
    }

    async updateSettings(code, sessionId, patch) {
        return this.hub.updateSettings(code, sessionId, patch);
    }

    async sendChat(code, sessionId, text) {
        return this.hub.sendChat(code, sessionId, text);
    }

    async startMatch(code, sessionId) {
        return this.hub.startMatch(code, sessionId);
    }

    async leave(code, sessionId) {
        this._unwatch();
        this.hub.leave(code, sessionId);
    }

    onState(cb) {
        this.stateCb = cb;
    }

    _watch(code) {
        this._unwatch();
        this.unsub = this.hub.subscribe(code, (state) => {
            if (this.stateCb) this.stateCb(state);
        });
    }

    _unwatch() {
        if (this.unsub) {
            this.unsub();
            this.unsub = null;
        }
    }
}

export class HttpLobbyTransport {
    constructor(baseUrl, options = {}) {
        this.baseUrl = String(baseUrl || "http://127.0.0.1:2568").replace(/\/+$/, "");
        this.pollMs = Number.isFinite(options.pollMs) ? options.pollMs : 250;
        this.timer = null;
        this.stateCb = null;
        this.activeCode = null;
    }

    async _req(method, path, body) {
        const res = await fetch(`${this.baseUrl}${path}`, {
            method,
            headers: body ? { "Content-Type": "application/json" } : undefined,
            body: body ? JSON.stringify(body) : undefined
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        return data;
    }

    async createLobby(opts) {
        const data = await this._req("POST", "/api/lobbies", opts);
        this._startPolling(data.code);
        return data;
    }

    async joinLobby(code, opts) {
        const data = await this._req("POST", `/api/lobbies/${encodeURIComponent(code)}/join`, opts);
        this._startPolling(data.code);
        return data;
    }

    async updatePlayer(code, sessionId, patch) {
        const data = await this._req("POST", `/api/lobbies/${encodeURIComponent(code)}/player`, { sessionId, patch });
        return data.state;
    }

    async updateSettings(code, sessionId, patch) {
        const data = await this._req("POST", `/api/lobbies/${encodeURIComponent(code)}/settings`, { sessionId, patch });
        return data.state;
    }

    async sendChat(code, sessionId, text) {
        const data = await this._req("POST", `/api/lobbies/${encodeURIComponent(code)}/chat`, { sessionId, text });
        return data.state;
    }

    async startMatch(code, sessionId) {
        const data = await this._req("POST", `/api/lobbies/${encodeURIComponent(code)}/start`, { sessionId });
        return data.state;
    }

    async leave(code, sessionId) {
        this._stopPolling();
        if (code && sessionId) {
            await this._req("POST", `/api/lobbies/${encodeURIComponent(code)}/leave`, { sessionId }).catch(() => {});
        }
    }

    onState(cb) {
        this.stateCb = cb;
    }

    _startPolling(code) {
        this._stopPolling();
        this.activeCode = code;
        this.timer = setInterval(async () => {
            if (!this.activeCode) return;
            try {
                const data = await this._req("GET", `/api/lobbies/${encodeURIComponent(this.activeCode)}/state`);
                if (this.stateCb && data.state) this.stateCb(data.state);
            } catch {
                // Keep polling transiently; UI stays visible.
            }
        }, this.pollMs);
    }

    _stopPolling() {
        this.activeCode = null;
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }
}

export class LobbyClient {
    constructor({ transport }) {
        this.transport = transport;
        this.code = null;
        this.sessionId = null;
        this.state = null;
        this.stateHandlers = new Set();
        this.startedHandlers = new Set();
        this.errorHandlers = new Set();
        this._lastStartedId = null;

        this.transport.onState((nextState) => this._applyState(nextState));
    }

    _applyState(nextState) {
        this.state = nextState;
        for (const fn of this.stateHandlers) fn(nextState);
        if (nextState?.startedMatch && nextState.startedMatch.matchId !== this._lastStartedId) {
            this._lastStartedId = nextState.startedMatch.matchId;
            for (const fn of this.startedHandlers) fn(nextState.startedMatch);
        }
    }

    _emitError(err) {
        const msg = err instanceof Error ? err.message : String(err);
        for (const fn of this.errorHandlers) fn(msg);
        return msg;
    }

    async createLobby(opts = {}) {
        try {
            const res = await this.transport.createLobby(opts);
            this.code = res.code;
            this.sessionId = res.sessionId;
            this._lastStartedId = null;
            this._applyState(res.state);
            return res;
        } catch (err) {
            this._emitError(err);
            return null;
        }
    }

    async joinLobby(rawCode, opts = {}) {
        const code = normalizeLobbyCode(rawCode);
        if (!isValidLobbyCode(code)) {
            this._emitError("Enter a valid 6-character lobby code.");
            return null;
        }
        try {
            const res = await this.transport.joinLobby(code, opts);
            this.code = res.code;
            this.sessionId = res.sessionId;
            this._lastStartedId = null;
            this._applyState(res.state);
            return res;
        } catch (err) {
            this._emitError(err);
            return null;
        }
    }

    async updatePlayer(patch) {
        if (!this.code || !this.sessionId) return null;
        try {
            const next = await this.transport.updatePlayer(this.code, this.sessionId, patch);
            this._applyState(next);
            return next;
        } catch (err) {
            this._emitError(err);
            return null;
        }
    }

    async updateSettings(patch) {
        if (!this.code || !this.sessionId) return null;
        try {
            const next = await this.transport.updateSettings(this.code, this.sessionId, patch);
            this._applyState(next);
            return next;
        } catch (err) {
            this._emitError(err);
            return null;
        }
    }

    async sendChat(text) {
        if (!this.code || !this.sessionId) return null;
        try {
            const next = await this.transport.sendChat(this.code, this.sessionId, text);
            this._applyState(next);
            return next;
        } catch (err) {
            this._emitError(err);
            return null;
        }
    }

    async startMatch() {
        if (!this.code || !this.sessionId) return null;
        try {
            const next = await this.transport.startMatch(this.code, this.sessionId);
            this._applyState(next);
            return next;
        } catch (err) {
            this._emitError(err);
            return null;
        }
    }

    async leave() {
        const code = this.code;
        const sessionId = this.sessionId;
        this.code = null;
        this.sessionId = null;
        this.state = null;
        this._lastStartedId = null;
        await this.transport.leave(code, sessionId);
    }

    onState(fn) {
        this.stateHandlers.add(fn);
        return () => this.stateHandlers.delete(fn);
    }

    onMatchStarted(fn) {
        this.startedHandlers.add(fn);
        return () => this.startedHandlers.delete(fn);
    }

    onError(fn) {
        this.errorHandlers.add(fn);
        return () => this.errorHandlers.delete(fn);
    }
}
