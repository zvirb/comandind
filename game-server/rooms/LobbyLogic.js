const LOBBY_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LOBBY_CODE_LENGTH = 6;
const ALLOWED_FACTIONS = Object.freeze(["factionA", "factionB", "factionC", "civilian"]);
const ALLOWED_COLORS = Object.freeze([
  "#3b82f6",
  "#ef4444",
  "#eab308",
  "#22c55e",
  "#a855f7",
  "#f97316",
  "#06b6d4",
  "#ec4899"
]);
const MAX_CHAT_HISTORY = 100;
const MAX_CHAT_LENGTH = 240;

const DEFAULT_SETTINGS = Object.freeze({
  mapId: "default",
  seed: 1,
  era: "1950",
  climate: "temperate",
  mode: "skirmish"
});

function normalizeLobbyCode(code) {
  if (typeof code !== "string") return "";
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function isValidLobbyCode(code) {
  const normalized = normalizeLobbyCode(code);
  if (normalized.length !== LOBBY_CODE_LENGTH) return false;
  for (let i = 0; i < normalized.length; i += 1) {
    if (!LOBBY_CODE_ALPHABET.includes(normalized[i])) return false;
  }
  return true;
}

function generateLobbyCode(rng = Math.random) {
  let code = "";
  for (let i = 0; i < LOBBY_CODE_LENGTH; i += 1) {
    const idx = Math.floor(rng() * LOBBY_CODE_ALPHABET.length) % LOBBY_CODE_ALPHABET.length;
    code += LOBBY_CODE_ALPHABET[idx];
  }
  return code;
}

function clampMaxPlayers(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 8;
  return Math.max(2, Math.min(8, Math.floor(n)));
}

function sanitizeName(name, fallback) {
  if (typeof name !== "string") return fallback;
  const trimmed = name.trim().slice(0, 32);
  return trimmed || fallback;
}

class LobbyState {
  constructor(options = {}) {
    const rawCode = options.code ? normalizeLobbyCode(options.code) : "";
    this.code = isValidLobbyCode(rawCode) ? rawCode : generateLobbyCode(options.rng);
    this.maxPlayers = clampMaxPlayers(options.maxPlayers);
    this.allowSolo = Boolean(options.allowSolo);
    this.status = "open";
    this.hostId = null;
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...(options.settings && typeof options.settings === "object" ? options.settings : {})
    };
    this.players = new Map();
    this.chat = [];
    this.nextChatId = 1;
    this.joinSeq = 1;
    this.startedMatch = null;
  }

  _pickUnusedColor() {
    const used = new Set();
    for (const p of this.players.values()) used.add(p.color);
    for (const color of ALLOWED_COLORS) {
      if (!used.has(color)) return color;
    }
    return ALLOWED_COLORS[this.players.size % ALLOWED_COLORS.length];
  }

  _pickDefaultFaction() {
    const used = new Set();
    for (const p of this.players.values()) used.add(p.faction);
    for (const faction of ALLOWED_FACTIONS) {
      if (faction !== "civilian" && !used.has(faction)) return faction;
    }
    return ALLOWED_FACTIONS[0];
  }

  addPlayer(sessionId, opts = {}) {
    if (!sessionId || typeof sessionId !== "string") {
      return { ok: false, error: "Invalid session id." };
    }
    if (this.status !== "open") {
      return { ok: false, error: "Lobby is not open for new players." };
    }
    if (this.players.has(sessionId)) {
      return { ok: true, player: { ...this.players.get(sessionId) } };
    }
    if (this.players.size >= this.maxPlayers) {
      return { ok: false, error: "Lobby is full." };
    }
    const isHost = this.hostId === null;
    if (isHost) this.hostId = sessionId;
    const joinedAt = this.joinSeq;
    this.joinSeq += 1;
    const faction = ALLOWED_FACTIONS.includes(opts.faction) ? opts.faction : this._pickDefaultFaction();
    const color = ALLOWED_COLORS.includes(opts.color) ? opts.color : this._pickUnusedColor();
    const team = Number.isInteger(opts.team) && opts.team >= 1 && opts.team <= 8 ? opts.team : this.players.size + 1;
    const player = {
      id: sessionId,
      name: sanitizeName(opts.name, `Player ${this.players.size + 1}`),
      faction,
      color,
      team,
      ready: false,
      isHost,
      joinedAt
    };
    this.players.set(sessionId, player);
    return { ok: true, player: { ...player } };
  }

  removePlayer(sessionId) {
    if (!this.players.has(sessionId)) return { ok: false, error: "Player not in lobby." };
    this.players.delete(sessionId);
    let newHostId = this.hostId;
    if (this.hostId === sessionId) {
      let oldest = null;
      for (const p of this.players.values()) {
        p.isHost = false;
        if (!oldest || p.joinedAt < oldest.joinedAt) oldest = p;
      }
      if (oldest) {
        oldest.isHost = true;
        this.hostId = oldest.id;
      } else {
        this.hostId = null;
      }
      newHostId = this.hostId;
    }
    if (this.players.size === 0 && this.status === "open") {
      this.status = "closed";
    }
    return { ok: true, newHostId };
  }

  updatePlayer(sessionId, patch = {}) {
    const player = this.players.get(sessionId);
    if (!player) return { ok: false, error: "Player not in lobby." };
    if (this.status !== "open") return { ok: false, error: "Lobby is locked." };

    let resetReady = false;
    if (patch.name !== undefined) {
      player.name = sanitizeName(patch.name, player.name);
    }
    if (patch.faction !== undefined) {
      if (!ALLOWED_FACTIONS.includes(patch.faction)) {
        return { ok: false, error: `Invalid faction: ${patch.faction}` };
      }
      if (player.faction !== patch.faction) {
        player.faction = patch.faction;
        resetReady = true;
      }
    }
    if (patch.color !== undefined) {
      if (!ALLOWED_COLORS.includes(patch.color)) {
        return { ok: false, error: `Invalid color: ${patch.color}` };
      }
      player.color = patch.color;
    }
    if (patch.team !== undefined) {
      if (!Number.isInteger(patch.team) || patch.team < 1 || patch.team > 8) {
        return { ok: false, error: "Team must be an integer from 1 to 8." };
      }
      if (player.team !== patch.team) {
        player.team = patch.team;
        resetReady = true;
      }
    }
    if (typeof patch.ready === "boolean") {
      player.ready = patch.ready;
    } else if (resetReady) {
      player.ready = false;
    }
    return { ok: true, player: { ...player } };
  }

  updateSettings(sessionId, patch = {}) {
    if (sessionId !== this.hostId) {
      return { ok: false, error: "Only the host can change lobby settings." };
    }
    if (this.status !== "open") {
      return { ok: false, error: "Lobby settings are locked." };
    }
    const allowedKeys = ["mapId", "seed", "era", "climate", "mode"];
    let changed = false;
    for (const key of allowedKeys) {
      if (patch[key] === undefined) continue;
      if (key === "seed") {
        const seed = Number(patch.seed);
        if (!Number.isFinite(seed)) return { ok: false, error: "Seed must be a finite number." };
        const intSeed = Math.floor(seed);
        if (this.settings.seed !== intSeed) {
          this.settings.seed = intSeed;
          changed = true;
        }
      } else if (typeof patch[key] === "string" && patch[key].trim()) {
        const nextVal = patch[key].trim().slice(0, 48);
        if (this.settings[key] !== nextVal) {
          this.settings[key] = nextVal;
          changed = true;
        }
      }
    }
    if (changed) {
      for (const p of this.players.values()) {
        if (p.id !== this.hostId) p.ready = false;
      }
    }
    return { ok: true, settings: { ...this.settings } };
  }

  addChat(sessionId, text, timestamp = Date.now()) {
    const player = this.players.get(sessionId);
    if (!player) return { ok: false, error: "Player not in lobby." };
    if (typeof text !== "string") return { ok: false, error: "Chat message must be text." };
    const cleaned = text.trim().slice(0, MAX_CHAT_LENGTH);
    if (!cleaned) return { ok: false, error: "Chat message cannot be empty." };
    const entry = {
      id: this.nextChatId,
      from: sessionId,
      name: player.name,
      text: cleaned,
      timestamp
    };
    this.nextChatId += 1;
    this.chat.push(entry);
    if (this.chat.length > MAX_CHAT_HISTORY) {
      this.chat.splice(0, this.chat.length - MAX_CHAT_HISTORY);
    }
    return { ok: true, entry };
  }

  canStart(sessionId) {
    if (sessionId !== this.hostId) {
      return { ok: false, reason: "Only the host can start the match." };
    }
    if (this.status !== "open") {
      return { ok: false, reason: "Lobby is not open." };
    }
    const minPlayers = this.allowSolo ? 1 : 2;
    if (this.players.size < minPlayers) {
      return { ok: false, reason: `Need at least ${minPlayers} player(s) to start.` };
    }
    for (const p of this.players.values()) {
      if (!p.ready) {
        return { ok: false, reason: `${p.name} is not ready.` };
      }
    }
    return { ok: true };
  }

  startMatch(sessionId, options = {}) {
    const check = this.canStart(sessionId);
    if (!check.ok) return { ok: false, error: check.reason };
    this.status = "started";
    const sorted = Array.from(this.players.values()).sort((a, b) => {
      if (a.joinedAt !== b.joinedAt) return a.joinedAt - b.joinedAt;
      return a.id.localeCompare(b.id);
    });
    const roster = sorted.map((p, slot) => ({
      id: p.id,
      slot,
      name: p.name,
      faction: p.faction,
      color: p.color,
      team: p.team,
      isHost: p.isHost
    }));
    const matchId = typeof options.matchId === "string" && options.matchId
      ? options.matchId
      : `match-${this.code}-${Date.now()}`;
    const seed = Number.isFinite(Number(options.seed)) ? Math.floor(Number(options.seed)) : this.settings.seed;
    this.startedMatch = {
      matchId,
      code: this.code,
      seed,
      settings: { ...this.settings, seed },
      players: roster
    };
    return { ok: true, match: this.startedMatch };
  }

  snapshot() {
    return {
      code: this.code,
      hostId: this.hostId,
      maxPlayers: this.maxPlayers,
      status: this.status,
      settings: { ...this.settings },
      players: Array.from(this.players.values()).map((p) => ({ ...p })),
      chat: this.chat.map((m) => ({ ...m })),
      startedMatch: this.startedMatch ? JSON.parse(JSON.stringify(this.startedMatch)) : null
    };
  }
}

module.exports = {
  LOBBY_CODE_ALPHABET,
  LOBBY_CODE_LENGTH,
  ALLOWED_FACTIONS,
  ALLOWED_COLORS,
  MAX_CHAT_HISTORY,
  MAX_CHAT_LENGTH,
  normalizeLobbyCode,
  isValidLobbyCode,
  generateLobbyCode,
  LobbyState
};
