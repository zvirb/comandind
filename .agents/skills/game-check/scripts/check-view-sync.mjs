import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { WebSocketServer } from "ws";

// Exercise the built scene on both sides. The transport here only forwards
// commands between the two local clients. It is not the future MP04 server.
async function startPeer(page, url) {
    const hashModule = readFileSync(new URL("../../../../src/core/fixedPoint.js", import.meta.url), "utf8");
    await page.route("**/view-check-hash.js", route => route.fulfill({ contentType: "text/javascript", body: hashModule }));
    return page.evaluate(async url => {
        const scene = window.game.sceneManager.current;
        if (!scene.match.online || window.game.gameLoop.isRunning) throw new Error("Expected online mode at tick zero");
        const { hashSimState } = await import("/view-check-hash.js");
        const peer = new WebSocket(url);
        const sync = window.viewSync = { peer, received: [], hashSimState };
        peer.onmessage = event => {
            const order = JSON.parse(event.data);
            scene.commandSystem.schedule(order);
            sync.received.push(order);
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
    server.on("connection", socket => socket.on("message", msg => {
        for (const other of server.clients) if (other !== socket) other.send(msg.toString());
    }));
    const clients = [page, peer];
    try {
        await peer.goto(page.url());
        await openPage(peer);
        const url = "ws://127.0.0.1:" + server.address().port + path;
        const [a, b] = await Promise.all(clients.map(p => startPeer(p, url)));
        assert.deepEqual(a, b, "Initial simulation hashes");
        const camera = await openCamera(page);
        await page.evaluate(() => {
            const scene = window.game.sceneManager.current;
            const sync = window.viewSync;
            scene.selectionSystem.selectOnly([sync.unit]);
            const prev = scene.commandSystem.onOrder;
            scene.commandSystem.onOrder = order => {
                prev?.(order);
                sync.peer.send(JSON.stringify(order));
            };
        });
        await camera.locator("canvas").first().click({ button: "right", position: { x: 365, y: 196 } });
        await peer.waitForFunction(() => window.viewSync.received.length > 0, null, { timeout: 8000 });
        const received = await peer.evaluate(() => window.viewSync.received);
        assert.equal(received.length, 1);
        assert.ok(received[0].payload.entityIds.includes(a.id));
        const hashes = await Promise.all(clients.map(p => p.evaluate(() => {
            const scene = window.game.sceneManager.current;
            const checks = [];
            for (let i = 0; i < 45; i++) {
                scene.update(1 / 15);
                if (i % 5 === 0) window.game.render(1);
                checks.push(window.viewSync.hashSimState(scene.world));
            }
            return { checks, tick: scene.world.tick };
        })));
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
