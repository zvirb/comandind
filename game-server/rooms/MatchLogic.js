const MAX_HISTORY_STEPS = 64;
const DEFAULT_TURN_INTERVAL_MS = 100;

class MatchState {
  constructor(options = {}) {
    this.matchId = typeof options.matchId === "string" && options.matchId
      ? options.matchId
      : `match-${Date.now()}`;
    this.seed = Number.isFinite(Number(options.seed)) ? Math.floor(Number(options.seed)) : 1;
    this.settings = options.settings && typeof options.settings === "object"
      ? { ...options.settings }
      : {};
    this.tick = 0;
    this.turnIntervalMs = Number.isFinite(Number(options.turnIntervalMs)) && Number(options.turnIntervalMs) > 0
      ? Math.floor(Number(options.turnIntervalMs))
      : DEFAULT_TURN_INTERVAL_MS;
    this.status = "waiting";
    this.players = new Map();
    this.pendingTurns = new Map();
    this.history = [];
    this.desyncs = [];
    this.winnerTeam = null;
    this.nextSlot = 0;
    this.chat = [];
    this.nextChatId = 1;

    if (Array.isArray(options.players)) {
      for (const p of options.players) {
        this.addPlayer(p.id, p);
      }
    }
  }

  addPlayer(sessionId, opts = {}) {
    if (!sessionId || typeof sessionId !== "string") {
      return { ok: false, error: "Invalid session id." };
    }
    if (this.players.has(sessionId)) {
      const existing = this.players.get(sessionId);
      existing.connected = true;
      return { ok: true, player: { ...existing } };
    }
    const slot = Number.isInteger(opts.slot) ? opts.slot : this.nextSlot;
    if (slot >= this.nextSlot) this.nextSlot = slot + 1;
    const player = {
      id: sessionId,
      slot,
      name: typeof opts.name === "string" && opts.name.trim() ? opts.name.trim().slice(0, 32) : `Player ${slot + 1}`,
      faction: typeof opts.faction === "string" ? opts.faction : "factionA",
      color: typeof opts.color === "string" ? opts.color : "#3b82f6",
      team: Number.isInteger(opts.team) ? opts.team : slot + 1,
      connected: true,
      resigned: false
    };
    this.players.set(sessionId, player);
    if (this.status === "waiting" && this.players.size >= 1) {
      this.status = "running";
    }
    return { ok: true, player: { ...player } };
  }

  getActivePlayers() {
    const active = [];
    for (const p of this.players.values()) {
      if (p.connected && !p.resigned) active.push(p);
    }
    active.sort((a, b) => (a.slot !== b.slot ? a.slot - b.slot : a.id.localeCompare(b.id)));
    return active;
  }

  _checkEndCondition() {
    const standingTeams = new Set();
    for (const p of this.players.values()) {
      if (!p.resigned) standingTeams.add(p.team);
    }
    if (this.players.size >= 2 && standingTeams.size <= 1) {
      this.status = "ended";
      this.winnerTeam = standingTeams.size === 1 ? Array.from(standingTeams)[0] : null;
      return true;
    }
    if (this.players.size === 1 && standingTeams.size === 0) {
      this.status = "ended";
      this.winnerTeam = null;
      return true;
    }
    return false;
  }

  markDisconnected(sessionId) {
    const player = this.players.get(sessionId);
    if (!player) return { ok: false, error: "Unknown player." };
    player.connected = false;
    const finalized = this._tryFinalizeCurrentTick();
    return { ok: true, finalized };
  }

  markReconnected(sessionId) {
    const player = this.players.get(sessionId);
    if (!player) return { ok: false, error: "Unknown player." };
    player.connected = true;
    return { ok: true, player: { ...player } };
  }

  resignPlayer(sessionId) {
    const player = this.players.get(sessionId);
    if (!player) return { ok: false, error: "Unknown player." };
    player.resigned = true;
    const ended = this._checkEndCondition();
    const finalized = ended ? { finalized: false } : this._tryFinalizeCurrentTick();
    return { ok: true, ended, winnerTeam: this.winnerTeam, finalized };
  }

  setPaused(sessionId, paused) {
    const player = this.players.get(sessionId);
    if (!player || player.resigned) return { ok: false, error: "Player cannot pause match." };
    if (this.status === "ended") return { ok: false, error: "Match has ended." };
    this.status = paused ? "paused" : "running";
    return { ok: true, status: this.status };
  }

  addChat(sessionId, text, timestamp = Date.now()) {
    const player = this.players.get(sessionId);
    if (!player) return { ok: false, error: "Unknown player." };
    if (typeof text !== "string") return { ok: false, error: "Chat message must be text." };
    const cleaned = text.trim().slice(0, 240);
    if (!cleaned) return { ok: false, error: "Empty chat message." };
    const entry = {
      id: this.nextChatId,
      from: sessionId,
      name: player.name,
      text: cleaned,
      timestamp
    };
    this.nextChatId += 1;
    this.chat.push(entry);
    if (this.chat.length > 100) this.chat.splice(0, this.chat.length - 100);
    return { ok: true, entry };
  }

  submitTurn(sessionId, payload = {}) {
    const player = this.players.get(sessionId);
    if (!player) return { ok: false, error: "Unknown player." };
    if (player.resigned) return { ok: false, error: "Resigned players cannot submit turns." };
    if (this.status === "ended") return { ok: false, error: "Match has ended." };

    const tick = payload.tick;
    if (!Number.isInteger(tick) || tick < 0) {
      return { ok: false, error: "Tick must be a non-negative integer." };
    }
    if (tick < this.tick) {
      return { ok: false, error: `Stale tick ${tick}; current tick is ${this.tick}.` };
    }
    if (!Array.isArray(payload.commands)) {
      return { ok: false, error: "Commands must be an array." };
    }

    let bucket = this.pendingTurns.get(tick);
    if (!bucket) {
      bucket = new Map();
      this.pendingTurns.set(tick, bucket);
    }
    const checksum = payload.checksum === undefined || payload.checksum === null
      ? null
      : String(payload.checksum);
    bucket.set(sessionId, {
      commands: payload.commands,
      checksum
    });

    if (tick > this.tick) {
      return { ok: true, finalized: false, waitingFor: this._missingPlayersForTick(this.tick) };
    }
    return { ok: true, ...this._tryFinalizeCurrentTick() };
  }

  _missingPlayersForTick(tick) {
    const bucket = this.pendingTurns.get(tick);
    const active = this.getActivePlayers();
    const missing = [];
    for (const p of active) {
      if (!bucket || !bucket.has(p.id)) missing.push(p.id);
    }
    return missing;
  }

  _tryFinalizeCurrentTick() {
    if (this.status === "ended") return { finalized: false, waitingFor: [] };
    const active = this.getActivePlayers();
    if (active.length === 0) return { finalized: false, waitingFor: [] };
    const missing = this._missingPlayersForTick(this.tick);
    if (missing.length > 0) {
      return { finalized: false, waitingFor: missing };
    }
    return this.finalizeCurrentTick();
  }

  finalizeCurrentTick() {
    const tick = this.tick;
    const bucket = this.pendingTurns.get(tick) || new Map();
    const active = this.getActivePlayers();

    const turns = [];
    const checksums = {};
    const distinctChecksums = new Set();

    for (const p of active) {
      const submission = bucket.get(p.id) || { commands: [], checksum: null };
      turns.push({
        playerId: p.id,
        slot: p.slot,
        commands: submission.commands
      });
      if (submission.checksum !== null) {
        checksums[p.id] = submission.checksum;
        distinctChecksums.add(submission.checksum);
      }
    }

    let desync = null;
    if (distinctChecksums.size >= 2) {
      desync = { tick, checksums };
      this.desyncs.push(desync);
    }

    const step = { tick, turns };
    this.history.push(step);
    if (this.history.length > MAX_HISTORY_STEPS) {
      this.history.splice(0, this.history.length - MAX_HISTORY_STEPS);
    }
    this.pendingTurns.delete(tick);
    this.tick += 1;

    return { finalized: true, step, desync };
  }

  getReplaySlice(fromTick = 0) {
    const start = Number.isInteger(fromTick) && fromTick >= 0 ? fromTick : 0;
    return this.history.filter((s) => s.tick >= start);
  }

  snapshot() {
    return {
      matchId: this.matchId,
      seed: this.seed,
      settings: { ...this.settings },
      tick: this.tick,
      turnIntervalMs: this.turnIntervalMs,
      status: this.status,
      winnerTeam: this.winnerTeam,
      players: Array.from(this.players.values())
        .sort((a, b) => (a.slot !== b.slot ? a.slot - b.slot : a.id.localeCompare(b.id)))
        .map((p) => ({ ...p })),
      desyncCount: this.desyncs.length
    };
  }
}

module.exports = {
  MAX_HISTORY_STEPS,
  DEFAULT_TURN_INTERVAL_MS,
  MatchState
};
