const http = require("http");
const express = require("express");
const { Server } = require("colyseus");
const { LobbyRoom } = require("./rooms/LobbyRoom");
const { MatchRoom } = require("./rooms/MatchRoom");
const { normalizeLobbyCode, isValidLobbyCode } = require("./rooms/LobbyLogic");

function createGameServer(options = {}) {
  const port = options.port || process.env.PORT || 2567;
  const lobbyRegistry = options.lobbyRegistry instanceof Map ? options.lobbyRegistry : new Map();
  const app = express();

  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ ok: true, rooms: ["lobby", "match"] });
  });

  app.get("/lobbies/:code", (req, res) => {
    const code = normalizeLobbyCode(req.params.code);
    if (!isValidLobbyCode(code)) {
      res.status(400).json({ error: "Invalid lobby code." });
      return;
    }
    const entry = lobbyRegistry.get(code);
    if (!entry) {
      res.status(404).json({ error: "Lobby not found." });
      return;
    }
    res.json(entry);
  });

  const server = http.createServer(app);
  const gameServer = new Server({ server });

  gameServer.define("lobby", LobbyRoom, { registry: lobbyRegistry });
  gameServer.define("match", MatchRoom);
  gameServer.define("game", MatchRoom);

  return { app, server, gameServer, port, lobbyRegistry };
}

if (require.main === module) {
  const { gameServer, port } = createGameServer();
  gameServer.listen(port);
  console.log(`Listening on ws://localhost:${port}`);
}

module.exports = { createGameServer };
