/**
 * Plays a real match, started through the menus, with a computer player on the player's own side too, and takes
 * pictures on the way. No cheats, so it shows what players meet. Build first (`npm run build`).
 *
 *   node .agents/skills/game-check/scripts/real-match.mjs <folder outside the repo> '{"seed":51,"climate":"winter","minutes":[5,10]}'
 *
 * Options: seed, climate, faction and enemy ("a", "b", "c") or sides (["a","b","c"]), level, water ("coast",
 * "two-shores", "islands", "great-river"), minutes, size, scale, touch, reveal (also pictures the enemy's base),
 * menuShot, noViews, eval (code to run in the page), script (module with default ({ page, shot, run }) => ...).
 * In the page: look(x, y, zoom), all("unitType", side), cmp(entity, field), pos(entity).
 */
import { createServer } from "node:http";
import { existsSync, readFileSync, mkdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve, extname } from "node:path";
import { pathToFileURL } from "node:url";
const [, , out, json] = process.argv;
const o = {
    seed: 5,
    climate: "temperate",
    water: null,
    faction: "a",
    enemy: null,
    players: 2,
    minutes: [4, 9, 14],
    size: [1600, 900],
    scale: 1,
    touch: false,
    ...JSON.parse(json || "{}")
};
mkdirSync(out, { recursive: true });
const root = process.cwd(),
    dist = root + "/dist";
const { chromium } = createRequire(root + "/package.json")("playwright");
const T = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".mp4": "video/mp4"
};
const srv = createServer((q, r) => {
    let p = resolve(dist, "." + decodeURIComponent(new URL(q.url, "http://x").pathname));
    if (existsSync(p) && statSync(p).isDirectory()) p = join(p, "index.html");
    if (existsSync(p)) {
        r.writeHead(200, { "Content-Type": T[extname(p)] ?? "application/octet-stream" });
        return r.end(readFileSync(p));
    }
    r.writeHead(404).end();
});
await new Promise((d) => srv.listen(0, "127.0.0.1", d));
const b = await chromium.launch({
    headless: true,
    ...(existsSync("/opt/pw-browsers/chromium") ? { executablePath: "/opt/pw-browsers/chromium" } : {}),
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
});
const page = await (
    await b.newContext({
        viewport: { width: o.size[0], height: o.size[1] },
        deviceScaleFactor: o.scale,
        hasTouch: o.touch,
        isMobile: o.touch
    })
).newPage();
const errs = {};
const err = (m) => {
    m = m.slice(0, 300);
    errs[m] = (errs[m] || 0) + 1;
};
page.on("pageerror", (e) => err("page: " + e.message));
page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") err(m.type() + ": " + m.text());
});
page.on("response", (r) => {
    if (r.status() >= 400) err("http " + r.status() + " " + new URL(r.url()).pathname);
});
const sc = (n, t = 120000) =>
    page.waitForFunction(
        (w) => {
            const s = window.game?.isInitialized && window.game.sceneManager;
            return s && s.currentName === w && !s.transitioning;
        },
        n,
        { timeout: t }
    );
const shot = async (n) => {
    await page.screenshot({ path: join(out, n + ".png") });
    console.log("shot", n);
};
try {
    await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: "load" });
    await sc("menu");
    await page.waitForTimeout(o.menuShot ? 6000 : 1500);
    if (o.menuShot) await shot("menu");
    await page.evaluate((o) => {
        const s = window.game.sceneManager.current.services;
        Object.assign(s, { mapSeed: o.seed, mapBiome: o.climate });
    }, o);
    await page.getByRole("button", { name: "Skirmish", exact: true }).click();
    await sc("setup");
    await page.waitForTimeout(o.menuShot ? 4500 : 500);
    if (o.menuShot) await shot("setup");
    await page.evaluate((o) => {
        const sc = window.game.sceneManager.current,
            s = sc.services.skirmishSetup;
        const F = { a: "factionA", b: "factionB", c: "factionC" };
        const fs = o.sides || [o.faction, o.enemy || (o.faction === "b" ? "a" : "b")];
        fs.forEach((f, i) => {
            s.slots[i].faction = F[f];
            if (i) {
                s.slots[i].type = o.level || "normal";
                s.slots[i].team = String(i + 1);
            }
        });
        if (o.water) {
            if (o.water === "coast") {
                s.skirmishMode = "standard";
                s.waterMode = "coast";
                s.acrossWaterKind = null;
            } else {
                s.skirmishMode = "across-the-water";
                s.acrossWaterKind = o.water;
            }
        }
        sc.services.playerCount = fs.length;
        sc.screen?.render?.();
    }, o);
    await page.getByRole("button", { name: "Start match", exact: true }).click();
    if (o.touch) {
        const g = page.getByRole("button", { name: "Start anyway" });
        await g.click({ timeout: 5000 }).catch(() => {});
    }
    await sc("game");
    await page.waitForTimeout(3000);
    await shot("t00");
    console.log(
        await page.evaluate(() => {
            const s = window.game.sceneManager.current;
            const d = s.skirmishAI;
            s.endMatch = () => {
                s.checkMatchOutcome = () => null;
            };
            const g = s.terrainRenderer?.grid;
            const ps = s.matchPlayers.map((p) => ({ ...p, isHuman: false, type: "ai", aiDifficulty: p.aiDifficulty || "normal" }));
            s.skirmishAI = new d.constructor({
                world: s.world,
                match: s.match,
                commandSystem: s.commandSystem,
                baseSystem: s.base,
                powerSystem: s.power,
                transportSystem: s.transport,
                supplySystem: s.supply,
                tileMap: s.tileMap,
                stripMines: g?.stripMines || [],
                dieselSeeps: g?.dieselSeeps || [],
                startingPositions: s.mapData?.startingPositions || [],
                players: ps,
                seed: s.mapSeed ?? 1,
                buildOrders: s.services.gameData.buildOrders || null,
                applyStartingBonus: false
            });
            window.pos = (e) => {
                for (const c of e.components?.values?.() || [])
                    if (typeof c?.x === "number" && typeof c?.y === "number" && !("buildingType" in c) && !("unitType" in c)) return c;
            };
            window.cmp = (e, f) => {
                for (const c of e.components?.values?.() || []) if (c && f in c) return c;
            };
            window.look = (x, y, z) => {
                const c = s.services.camera;
                c.zoom(z);
                c.centerOn(x, y);
                c.setPosition(c.targetX, c.targetY);
            };
            window.all = (f, pl) =>
                [...s.world.entities]
                    .filter((e) => e?.active && !e.destroyed)
                    .map((e) => {
                        const c = cmp(e, f);
                        return c && { e, t: c[f], p: c.playerId ?? c.faction, ...(({ x, y }) => ({ x, y }))(pos(e) || {}) };
                    })
                    .filter(Boolean)
                    .filter((u) => !pl || u.p === pl);
            return JSON.stringify({
                pid: s.playerId,
                players: ps.map((p) => [p.id, p.faction]),
                ai: s.skirmishAI.controllers.length,
                map: [s.tileMap.width, s.tileMap.height]
            });
        })
    );
    const run = async (secs) => {
        let n = Math.round(secs * 15);
        while (n > 0) {
            const k = Math.min(150, n);
            n -= k;
            await page.evaluate((k) => {
                const s = window.game.sceneManager.current;
                const m = s.match;
                m.paused = true;
                for (let i = 0; i < k && s.world; i++) {
                    s.skirmishAI.update(1 / 15, { tick: s.world.tick });
                    s.commandSystem.processTick(s.world.tick + 1, {
                        world: s.world,
                        match: m,
                        buildingDefs: s.services.gameData?.buildings,
                        unitDefs: s.services.gameData?.units,
                        pathfindingSystem: s.pathfindingSystem,
                        supplySystem: s.supply,
                        sellBuilding: s.progress && ((e) => s.progress.sell(e)),
                        onVisualChange: (e) => s.entityFactory?.refreshEntityOwnerVisual(e),
                        onEvent: (e) => s.base?.handleCommand(e)
                    });
                    s.world.update(1 / 15);
                }
                m.paused = false;
                m.speed = 1;
            }, k);
        }
    };
    let t = 0;
    for (const m of o.minutes) {
        const t0 = Date.now();
        await run(m * 60 - t);
        t = m * 60;
        await page.waitForTimeout(2500);
        const info = await page.evaluate(() => {
            const s = window.game.sceneManager.current;
            const B = {},
                U = {};
            for (const x of all("buildingType")) (B[x.p] ??= {})[x.t] = ((B[x.p] ??= {})[x.t] || 0) + 1;
            for (const x of all("unitType")) (U[x.p] ??= {})[x.t] = ((U[x.p] ??= {})[x.t] || 0) + 1;
            return { B, U, tick: s.world.tick };
        });
        console.log("min", m, ((Date.now() - t0) / 1000) | 0, "s", JSON.stringify(info));
        const spots = await page.evaluate(() => {
            const s = window.game.sceneManager.current,
                me = s.playerId;
            const mid = (l) => (l.length ? [l.reduce((a, b) => a + b.x, 0) / l.length, l.reduce((a, b) => a + b.y, 0) / l.length] : null);
            const near = (l) => {
                if (!l.length) return null;
                const a = l[0];
                return mid(l.filter((b) => Math.hypot(b.x - a.x, b.y - a.y) < 1100));
            };
            const mine = all("buildingType", me),
                foe = all("buildingType").filter(
                    (b) => b.p !== me && b.p?.startsWith?.(s.matchPlayers.find((p) => p.id !== me)?.id || "~")
                );
            const u = all("unitType", me);
            const foes = all("unitType").filter((x) => s.matchPlayers.some((p) => p.id === x.p && p.id !== me));
            let f = null,
                bd = 1e9;
            for (const a of u)
                for (const c of foes) {
                    const d = Math.hypot(a.x - c.x, a.y - c.y);
                    if (d < bd) {
                        bd = d;
                        f = [(a.x + c.x) / 2, (a.y + c.y) / 2];
                    }
                }
            const mm = u.find((x) => /mine/.test(x.t) && !/truck/.test(x.t));
            return {
                home: near(mine) || near(u),
                foe: near(foe),
                fight: f,
                fd: bd,
                mine: mm && [mm.x, mm.y],
                last: u.length ? [u[u.length - 1].x, u[u.length - 1].y] : null
            };
        });
        const views = [
            ["home", spots.home, 1],
            ["homefar", spots.home, 0.5],
            ["near", spots.last || spots.home, 2],
            ["mine", spots.mine, 1],
            ["fight", spots.fight, 1]
        ];
        for (const [n, p, z] of o.noViews ? [] : views) {
            if (!p) continue;
            await page.evaluate(([p, z]) => look(p[0], p[1], z), [p, z]);
            await page.waitForTimeout(2200);
            await shot(`m${m}-${n}`);
        }
        if (o.reveal) {
            await page.evaluate(() => {
                window.game.sceneManager.current.match.revealMap = true;
            });
            for (const [n, p, z] of [["foe", spots.foe, 1]]) {
                if (!p) continue;
                await page.evaluate(([p, z]) => look(p[0], p[1], z), [p, z]);
                await page.waitForTimeout(2200);
                await shot(`m${m}-${n}`);
            }
            await page.evaluate(() => {
                window.game.sceneManager.current.match.revealMap = false;
            });
        }
        if (o.eval) {
            const r = await page.evaluate(o.eval);
            if (r) console.log("eval", JSON.stringify(r));
            await page.waitForTimeout(1500);
            await shot(`m${m}-eval`);
        }
    }
    if (o.script) await (await import(pathToFileURL(resolve(o.script)).href)).default({ page, shot, run, o });
} catch (e) {
    console.log("FAIL", e.message);
    process.exitCode = 1;
    try {
        await shot("fail");
    } catch {
        /* the page is gone */
    }
}
console.log("errors", JSON.stringify(errs, null, 1));
await b.close();
srv.close();
srv.closeAllConnections();
