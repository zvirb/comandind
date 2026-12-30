const http = require("http");
const { LobbyState, normalizeLobbyCode, isValidLobbyCode } = require("./rooms/LobbyLogic");

function setCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function sendJson(res, status, body) {
  setCors(res);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function createLobbyHttpServer(options = {}) {
  const port = Number.isInteger(options.port) ? options.port : 0;
  const allowSolo = Boolean(options.allowSolo);
  const lobbies = new Map();
  let nextSessionSeq = 1;

  const nextSessionId = () => `s-${nextSessionSeq++}`;

  const server = http.createServer(async (req, res) => {
    if (req.method === "OPTIONS") {
      setCors(res);
      res.statusCode = 204;
      res.end();
      return;
    }

    const url = new URL(req.url || "/", "http://127.0.0.1");
    const pathname = url.pathname;

    if (req.method === "GET" && pathname === "/health") {
      sendJson(res, 200, { ok: true });
      return;
    }

    let body = {};
    if (req.method === "POST") {
      try {
        body = await readJson(req);
      } catch {
        sendJson(res, 400, { error: "Invalid JSON body." });
        return;
      }
    }

    if (req.method === "POST" && pathname === "/api/lobbies") {
      let code = null;
      let lobby = null;
      for (let attempt = 0; attempt < 16; attempt += 1) {
        const candidate = new LobbyState({
          maxPlayers: body.maxPlayers,
          allowSolo: Boolean(body.allowSolo ?? allowSolo),
          settings: body.settings
        });
        if (!lobbies.has(candidate.code)) {
          lobby = candidate;
          code = candidate.code;
          break;
        }
      }
      if (!lobby) {
        sendJson(res, 500, { error: "Failed to allocate lobby code." });
        return;
      }
      const sessionId = nextSessionId();
      const added = lobby.addPlayer(sessionId, {
        name: body.name,
        faction: body.faction,
        color: body.color,
        team: body.team
      });
      if (!added.ok) {
        sendJson(res, 400, { error: added.error });
        return;
      }
      lobbies.set(code, lobby);
      sendJson(res, 201, { code, sessionId, state: lobby.snapshot() });
      return;
    }

    const match = pathname.match(/^\/api\/lobbies\/([^/]+)\/(join|state|player|settings|chat|start|leave)$/);
    if (!match) {
      sendJson(res, 404, { error: "Not found." });
      return;
    }

    const code = normalizeLobbyCode(decodeURIComponent(match[1]));
    const action = match[2];
    if (!isValidLobbyCode(code)) {
      sendJson(res, 400, { error: "Invalid lobby code." });
      return;
    }
    const lobby = lobbies.get(code);
    if (!lobby) {
      sendJson(res, 404, { error: "Lobby not found." });
      return;
    }

    if (req.method === "GET" && action === "state") {
      sendJson(res, 200, { state: lobby.snapshot() });
      return;
    }

    if (req.method === "POST" && action === "join") {
      const sessionId = nextSessionId();
      const added = lobby.addPlayer(sessionId, {
        name: body.name,
        faction: body.faction,
        color: body.color,
        team: body.team
      });
      if (!added.ok) {
        sendJson(res, 400, { error: added.error });
        return;
      }
      sendJson(res, 200, { code, sessionId, state: lobby.snapshot() });
      return;
    }

    if (req.method === "POST" && action === "player") {
      const resUpdate = lobby.updatePlayer(body.sessionId, body.patch || {});
      if (!resUpdate.ok) {
        sendJson(res, 400, { error: resUpdate.error });
        return;
      }
      sendJson(res, 200, { state: lobby.snapshot() });
      return;
    }

    if (req.method === "POST" && action === "settings") {
      const resUpdate = lobby.updateSettings(body.sessionId, body.patch || {});
      if (!resUpdate.ok) {
        sendJson(res, 400, { error: resUpdate.error });
        return;
      }
      sendJson(res, 200, { state: lobby.snapshot() });
      return;
    }

    if (req.method === "POST" && action === "chat") {
      const resChat = lobby.addChat(body.sessionId, body.text);
      if (!resChat.ok) {
        sendJson(res, 400, { error: resChat.error });
        return;
      }
      sendJson(res, 200, { entry: resChat.entry, state: lobby.snapshot() });
      return;
    }

    if (req.method === "POST" && action === "start") {
      const resStart = lobby.startMatch(body.sessionId, {
        matchId: body.matchId,
        seed: body.seed
      });
      if (!resStart.ok) {
        sendJson(res, 400, { error: resStart.error });
        return;
      }
      sendJson(res, 200, { match: resStart.match, state: lobby.snapshot() });
      return;
    }

    if (req.method === "POST" && action === "leave") {
      lobby.removePlayer(body.sessionId);
      const snap = lobby.snapshot();
      if (snap.status === "closed") {
        lobbies.delete(code);
      }
      sendJson(res, 200, { state: snap });
      return;
    }

    sendJson(res, 405, { error: "Method not allowed." });
  });

  return {
    server,
    lobbies,
    start() {
      return new Promise((resolve) => {
        server.listen(port, "127.0.0.1", () => {
          const addr = server.address();
          resolve({ port: addr.port, url: `http://127.0.0.1:${addr.port}` });
        });
      });
    },
    close() {
      return new Promise((resolve) => server.close(() => resolve()));
    }
  };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 2568;
  const bridge = createLobbyHttpServer({ port });
  bridge.start().then(({ url }) => {
    console.log(`Lobby HTTP bridge listening on ${url}`);
  });
}

module.exports = { createLobbyHttpServer };
