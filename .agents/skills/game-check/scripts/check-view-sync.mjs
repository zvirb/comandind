import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { WebSocketServer } from "ws";
import { MatchState } from "../../../../game-server/rooms/MatchLogic.js";
import { NET_MSG } from "../../../../src/net/protocol.js";

// Only the room adapter is test-specific. Run the actual lockstep client
// in both Chrome pages and submit each tick to the server's MatchState.
async function startPeer(page, url) {
    for (const module of ["core/fixedPoint.js", "net/protocol.js", "net/LockstepClient.js"]) {
        const body = readFileSync(new URL("../../../../src/" + module, import.meta.url), "utf8");
        await page.route("**/view-check/" + module, route => route.fulfill({ contentType: "text/javascript", body }));
    }
    return page.evaluate(async url => {
        const scene = window.game.sceneManager.current;
        if (!scene.match.online || window.game.gameLoop.isRunning) throw new Error("Expected online mode at tick zero");
        const { hashSimState } = await import("/view-check/core/fixedPoint.js");
        const { LockstepClient } = await import("/view-check/net/LockstepClient.js");
        const peer = new WebSocket(url);
        const handlers = new Map();
        const client = new LockstepClient({
            onMessage: (type, fn) => handlers.set(type, fn),
            send: (type, payload) => peer.send(JSON.stringify({ type, payload }))
        });
        const sync = window.viewSync = { client, hashSimState };
        peer.onmessage = event => {
            const { type, payload } = JSON.parse(event.data);
            handlers.get(type)?.(payload);
            const [step] = client.consumeReadySteps();
            if (step) sync.receiveStep?.(step);
        };
        await new Promise((resolve, reject) => {
            peer.onopen = resolve;
            peer.onerror = () => reject(new Error("Loopback relay unavailable"));
        });
        const [unit] = scene.spawnUnits("main-tank", 1, scene.playerId, { x: 3, y: 0 });
        sync.unit = unit;
        window.game.render(1);
        return { hash: hashSimState(scene.world), id: unit.id, tick: scene.world.tick };
    }, url);
}

async function openCamera(page) {
    await page.locator("#menu-btn").click();
    const [popup] = await Promise.all([page.waitForEvent("popup"), page.locator("#ingame-menu-view").click()]);
    await page.evaluate(() => window.game.render(1));
    await popup.waitForFunction(() => document.querySelector("canvas")?.width > 300);
    return popup;
}

export async function checkViewSync(page, openPage, note) {
    const peer = await page.context().newPage();
    peer.on("pageerror", error => note(error.message));
    const path = "/" + randomUUID();
    const server = new WebSocketServer({ host: "127.0.0.1", port: 0, path, maxPayload: 16384 });
    const match = new MatchState({ players: [{ id: "host" }, { id: "peer" }] });
    let connections = 0;
    server.on("connection", socket => {
        const id = connections++ === 0 ? "host" : "peer";
        socket.on("message", msg => {
            const { type, payload } = JSON.parse(msg);
            if (type !== NET_MSG.LOCKSTEP_TURN) return;
            const result = match.submitTurn(id, payload);
            if (!result.ok) return note(result.error);
            if (!result.finalized) return;
            for (const other of server.clients) {
                other.send(JSON.stringify({ type: NET_MSG.LOCKSTEP_STEP, payload: result.step }));
                if (result.desync) other.send(JSON.stringify({ type: NET_MSG.LOCKSTEP_DESYNC, payload: result.desync }));
            }
        });
    });
    const clients = [page, peer];
    try {
        await peer.goto(page.url());
        await openPage(peer);
        const url = "ws://127.0.0.1:" + server.address().port + path;
        const a = await startPeer(page, url);
        const b = await startPeer(peer, url);
        assert.deepEqual(a, b, "Initial simulation hashes");
        const camera = await openCamera(page);
        await page.evaluate(() => {
            const scene = window.game.sceneManager.current;
            const sync = window.viewSync;
            scene.selectionSystem.selectOnly([sync.unit]);
            const prev = scene.commandSystem.onOrder;
            scene.commandSystem.onOrder = order => {
                prev?.(order);
                // AI and civilian orders are generated locally on both peers.
                if (order.playerId === scene.playerId) sync.client.queueCommand(order);
            };
        });
        await camera.locator("canvas").first().click({ button: "right", position: { x: 365, y: 196 } });
        const hashes = await Promise.all(clients.map((p, index) => p.evaluate(async index => {
            const scene = window.game.sceneManager.current;
            const { client, hashSimState } = window.viewSync;
            const checks = [];
            for (let i = 0; i < 45; i++) {
                const step = await new Promise((resolve, reject) => {
                    const timer = setTimeout(() => reject(new Error("Lockstep timeout at " + i)), 10000);
                    window.viewSync.receiveStep = ready => {
                        clearTimeout(timer);
                        resolve(ready);
                    };
                    client.flushTurn(hashSimState(scene.world));
                });
                // The local command was already queued by the input handler.
                for (const turn of step.turns) {
                    if (turn.slot !== index) for (const order of turn.commands) scene.commandSystem.schedule(order);
                }
                scene.update(1 / 15);
                if (i % 5 === 0) window.game.render(1);
                checks.push(hashSimState(scene.world));
            }
            return { checks, tick: scene.world.tick };
        }, index)));
        assert.equal(connections, 2, "Extra windows must not join the room");
        assert.equal(match.tick, 45, "Server ticks: " + match.tick);
        assert.equal(match.desyncs.length, 0, "First divergent tick: " + JSON.stringify(match.desyncs[0]));
        const received = match.history.flatMap(step => step.turns.flatMap(turn => turn.commands));
        assert.equal(received.length, 1, "Orders in lockstep history: " + JSON.stringify(received).slice(0, 500));
        assert.ok(received[0].payload.entityIds.includes(a.id));
        assert.ok(hashes[0].tick > a.tick, "Simulation advanced");
        assert.deepEqual(hashes[0], hashes[1], "Every network tick must match");
        const dialog = page.waitForEvent("dialog").then(async d => {
            assert.equal(d.type(), "beforeunload");
            await d.accept();
        });
        await Promise.all([dialog, camera.waitForEvent("close"), page.reload()]);
        await openPage(page);
        const reopened = await openCamera(page);
        await reopened.close();
        return { ticks: hashes[0].tick - a.tick, finalHash: hashes[0].checks.at(-1), orders: received.length, reopened: true };
    } finally {
        for (const socket of server.clients) socket.terminate();
        server.close();
        await peer.close();
    }
}
