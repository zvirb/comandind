const { Room } = require("colyseus");
const { LobbyState } = require("./LobbyLogic");

class LobbyRoom extends Room {
  onCreate(options = {}) {
    this.registry = options.registry instanceof Map ? options.registry : null;
    this.lobby = new LobbyState({
      code: options.code,
      maxPlayers: options.maxPlayers,
      allowSolo: options.allowSolo,
      settings: options.settings
    });
    this.maxClients = this.lobby.maxPlayers;

    this._syncRegistry();

    this.onMessage("lobby:update_player", (client, patch) => {
      const res = this.lobby.updatePlayer(client.sessionId, patch);
      if (!res.ok) {
        client.send("lobby:error", { error: res.error });
        return;
      }
      this._broadcastState();
    });

    this.onMessage("lobby:update_settings", (client, patch) => {
      const res = this.lobby.updateSettings(client.sessionId, patch);
      if (!res.ok) {
        client.send("lobby:error", { error: res.error });
        return;
      }
      this._broadcastState();
    });

    this.onMessage("lobby:chat", (client, payload) => {
      const text = typeof payload === "string" ? payload : payload?.text;
      const res = this.lobby.addChat(client.sessionId, text);
      if (!res.ok) {
        client.send("lobby:error", { error: res.error });
        return;
      }
      this.broadcast("lobby:chat", res.entry);
    });

    this.onMessage("lobby:start", (client, optionsOverride = {}) => {
      const res = this.lobby.startMatch(client.sessionId, optionsOverride);
      if (!res.ok) {
        client.send("lobby:error", { error: res.error });
        return;
      }
      this._syncRegistry();
      this.broadcast("lobby:match_started", res.match);
      this._broadcastState();
    });
  }

  onJoin(client, options = {}) {
    const res = this.lobby.addPlayer(client.sessionId, options);
    if (!res.ok) {
      client.send("lobby:error", { error: res.error });
      client.leave(4000, res.error);
      return;
    }
    this._syncRegistry();
    this._broadcastState();
  }

  onLeave(client) {
    this.lobby.removePlayer(client.sessionId);
    this._syncRegistry();
    this._broadcastState();
  }

  onDispose() {
    if (this.registry && this.lobby) {
      this.registry.delete(this.lobby.code);
    }
  }

  _broadcastState() {
    const snap = this.lobby.snapshot();
    this.setMetadata({
      code: snap.code,
      playerCount: snap.players.length,
      maxPlayers: snap.maxPlayers,
      status: snap.status
    });
    this.broadcast("lobby:state", snap);
  }

  _syncRegistry() {
    if (!this.registry || !this.lobby) return;
    const snap = this.lobby.snapshot();
    if (snap.status === "closed") {
      this.registry.delete(snap.code);
      return;
    }
    this.registry.set(snap.code, {
      code: snap.code,
      roomId: this.roomId,
      playerCount: snap.players.length,
      maxPlayers: snap.maxPlayers,
      status: snap.status
    });
  }
}

module.exports = { LobbyRoom };
