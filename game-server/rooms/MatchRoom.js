const { Room } = require("colyseus");
const { MatchState } = require("./MatchLogic");

class MatchRoom extends Room {
  onCreate(options = {}) {
    this.match = new MatchState({
      matchId: options.matchId,
      seed: options.seed,
      settings: options.settings,
      turnIntervalMs: options.turnIntervalMs,
      players: Array.isArray(options.players) ? options.players : undefined
    });

    this.onMessage("lockstep:turn", (client, payload) => {
      const res = this.match.submitTurn(client.sessionId, payload);
      if (!res.ok) {
        client.send("match:state", { ...this.match.snapshot(), error: res.error });
        return;
      }
      if (res.finalized) {
        this.broadcast("lockstep:step", res.step);
        if (res.desync) {
          this.broadcast("lockstep:desync", res.desync);
        }
      }
    });

    this.onMessage("match:chat", (client, payload) => {
      const text = typeof payload === "string" ? payload : payload?.text;
      const res = this.match.addChat(client.sessionId, text);
      if (res.ok) {
        this.broadcast("match:chat", res.entry);
      }
    });

    this.onMessage("match:pause", (client, payload) => {
      const paused = typeof payload === "boolean" ? payload : Boolean(payload?.paused);
      const res = this.match.setPaused(client.sessionId, paused);
      if (res.ok) {
        this.broadcast("match:state", this.match.snapshot());
      }
    });

    this.onMessage("match:resign", (client) => {
      const res = this.match.resignPlayer(client.sessionId);
      if (!res.ok) return;
      if (res.finalized && res.finalized.finalized) {
        this.broadcast("lockstep:step", res.finalized.step);
        if (res.finalized.desync) {
          this.broadcast("lockstep:desync", res.finalized.desync);
        }
      }
      if (res.ended) {
        this.broadcast("match:ended", { winnerTeam: res.winnerTeam });
      }
      this.broadcast("match:state", this.match.snapshot());
    });

    this.onMessage("match:sync_request", (client, payload = {}) => {
      const fromTick = Number.isInteger(payload?.fromTick) ? payload.fromTick : 0;
      client.send("match:state", {
        ...this.match.snapshot(),
        replaySlice: this.match.getReplaySlice(fromTick)
      });
    });
  }

  onJoin(client, options = {}) {
    this.match.addPlayer(client.sessionId, options);
    this.broadcast("match:state", this.match.snapshot());
  }

  onLeave(client) {
    const res = this.match.markDisconnected(client.sessionId);
    this.broadcast("match:player_left", { playerId: client.sessionId });
    if (res.finalized && res.finalized.finalized) {
      this.broadcast("lockstep:step", res.finalized.step);
      if (res.finalized.desync) {
        this.broadcast("lockstep:desync", res.finalized.desync);
      }
    }
    this.broadcast("match:state", this.match.snapshot());
  }

  onDispose() {
    this.match = null;
  }
}

module.exports = { MatchRoom };
