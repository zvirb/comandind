// Exercise the real match, EC77 rail placement and atlas, including pre-UR103 builds.
export async function checkTrain(page, prefix, file, runCheats, lookAt) {
    await page.evaluate(() => {
        window.game.gameLoop.stop();
        window.game.sceneManager.current.match.revealMap = true;
    });
    await lookAt(page, "128,128");
    const player = await page.evaluate(() => {
        const scene = window.game.sceneManager.current;
        return { id: scene.playerId, faction: scene.playerFaction };
    });
    if (player.faction !== "faction" + prefix.toUpperCase()) throw new Error("Wrong side: " + player.faction);
    await runCheats(page, ["traincurve " + player.id + " 1 7.5"]);
    const checks = [];
    for (const platform of [false, true]) {
        const state = await page.evaluate((platform) => {
            const game = window.game;
            const scene = game.sceneManager.current;
            const components = e => [...e.components.values()];
            const engine = [...scene.world.entities].find(e => components(e).some(c => c.carriageIds?.length));
            if (!engine) throw new Error("No articulated train");
            const train = components(engine).find(c => c.carriageIds);
            const wagon = scene.world.getEntityById(train.carriageIds[0]);
            const car = components(wagon).find(c => c.trainEntityId === engine.id);
            const line = scene.transport.lines.get(scene.playerId).find(l => l.from === train.from && l.to === train.to);
            if (platform) scene.world.update(1 / 15);
            train.moving = !platform;
            train.distance = platform ? 3.55 : 7.75;
            train.wait = 2;
            car.cargoAmount = platform ? 6 : 0;
            car.cargoType = platform ? "steel" : null;
            scene.transport.runTrain(engine, line, 0);
            const position = e => components(e).find(c => typeof c.getInterpolated === "function");
            const a = position(engine), b = position(wagon);
            const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
            // Same 1950s scale reference in all three biomes. NALF has no salvaged tank sheet yet.
            const owner = scene.match.players.find(p => p.faction === "factionA").id;
            const [tank] = scene.spawnUnits("line-tank", 1, owner);
            if (!platform) scene.entityFactory.createBuilding("guard-tower", x - 92, y + 54, owner);
            position(tank).x = x - 25;
            position(tank).y = y + 55;
            position(tank).storePrevious();
            scene.selectionSystem.clearSelection();
            scene.selectionSystem.selectEntity(engine);
            if (scene.selectionSystem.selectedEntities.has(engine)) throw new Error("Automatic train unexpectedly accepts selection");
            if (platform) {
                const station = scene.world.getEntityById(train.from);
                scene.selectionSystem.selectEntity(station);
                if (!scene.selectionSystem.selectedEntities.has(station)) throw new Error("Station selection failed");
            }
            scene.baseControls.refresh();
            game.render(1);
            if (!platform) {
                scene.world.update(1 / 15);
                game.render(1);
                if (Math.abs(a.rotation - b.rotation) < 0.1) throw new Error("Cars did not take independent headings");
            }
            const atlas = scene.entityFactory.textureAtlasManager;
            const tankSprite = components(tank).find(c => c.sprite?.spriteDef)?.sprite;
            if (!tankSprite || tankSprite.spriteDef !== atlas.getSpriteConfig("a-1950-line-tank")) throw new Error("Missing 1950s reference tank");
            return { x, y, ids: [engine.id, wagon.id] };
        }, platform);
        for (const zoom of [1, 4]) {
            const cars = await page.evaluate(({ state, zoom, prefix, platform }) => {
                const game = window.game;
                const scene = game.sceneManager.current;
                const { camera } = scene.services;
                // Allow the inspection close-up in this browser context only.
                camera.maxScale = 4;
                camera.zoom(zoom);
                if (camera.scale !== zoom) throw new Error("Zoom clamped to " + camera.scale);
                camera.centerOn(state.x + (platform ? 6 : 20), state.y + 10);
                camera.setPosition(camera.targetX, camera.targetY);
                scene.terrainRenderer.updateViewport({ x: camera.x, y: camera.y, width: camera.screenWidth / zoom, height: camera.screenHeight / zoom });
                game.render(1);
                return state.ids.map((id, i) => {
                    const entity = scene.world.getEntityById(id);
                    const sprite = [...entity.components.values()].find(c => c.sprite?.spriteDef)?.sprite;
                    const key = prefix + "-train-" + (i ? "wagon" : "engine");
                    if (!sprite?.texture || !sprite.teamLayer?.texture || sprite.teamLayer.tint !== sprite.teamColor) {
                        throw new Error("Missing frame or team tint for " + key);
                    }
                    const atlas = scene.entityFactory.textureAtlasManager;
                    const def = atlas.getSpriteConfig(key);
                    if (!def && atlas.manifest.sprites[key]) throw new Error("Atlas page not loaded for " + key);
                    if (def && (sprite.spriteDef !== def || def.facings !== 32 || sprite._trainCarHalf)) throw new Error("Wrong sprite for " + key);
                    if (!platform && sprite.animation !== "move") throw new Error("Train did not move: " + sprite.animation);
                    if (def && i && platform && sprite.animation !== "loaded") throw new Error("Wagon missing its load");
                    return { key: def ? key : sprite._trainSpriteId, facing: sprite.facing, animation: sprite.animation, team: sprite.teamColor };
                });
            }, { state, zoom, prefix, platform });
            const shot = file && (platform && zoom === 4 ? file : file.replace(/\.png$/, "-" + (platform ? "platform" : "curve") + "-" + zoom + "x.png"));
            if (shot && shot !== file) await page.screenshot({ path: shot });
            checks.push({ platform, zoom, cars, shot });
        }
    }
    const atlas = await page.evaluate(prefix => {
        const { manifest } = window.game.sceneManager.current.entityFactory.textureAtlasManager;
        const rects = new Set();
        let cells = 0, bytes = 0;
        for (const suffix of ["engine", "wagon"]) {
            const key = prefix + "-train-" + suffix;
            const sprite = manifest.sprites[key];
            if (!sprite) continue; // A master build with combined sheets.
            if (!sprite.bogieSpacingPx || !sprite.couplerPx) throw new Error("Missing rail metadata for " + key);
            for (const anim of Object.values(sprite.animations)) {
                if (anim.frames.length !== 32 || anim.team?.length !== 32) throw new Error("Missing facings for " + key);
                for (const index of [...anim.frames.flat(), ...anim.team.flat()]) {
                    const [page, x, y, w, h] = manifest.frames[index];
                    const rect = [page, x, y].join(",");
                    if (rects.has(rect)) continue;
                    rects.add(rect);
                    bytes += (w + 4) * (h + 4) * 4;
                }
                for (const index of anim.frames.flat()) {
                    const [, , , w, h, x, y] = manifest.frames[index];
                    if (!x || !y || x + w >= sprite.size[0] || y + h >= sprite.size[1]) throw new Error("Clipped cell in " + key);
                    cells++;
                }
            }
        }
        return { cells, paddedBytes: bytes };
    }, prefix);
    return { checks, atlas };
}
