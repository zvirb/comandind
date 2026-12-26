import {
    World,
    EntityFactory,
    MovementSystem,
    RenderingSystem,
    UnitMovementSystem,
    CombatSystem,
    AISystem,
    SelectionSystem
} from "../ecs/index.js";
import { PathfindingSystem } from "../ecs/PathfindingSystem.js";
import { CommandSystem } from "../core/CommandSystem.js";
import { ChunkedTerrainRenderer } from "../rendering/ChunkedTerrainRenderer.js";
import { mapDataToTileGrid } from "../rendering/terrainChunkMath.js";
import { DEFAULT_TILE_SIZE } from "../map/TileMap.js";
import { SCENES } from "../core/SceneManager.js";
import { isSpriteTest, spawnSpriteTest } from "../dev/spriteTest.js";
import { keyScroll, edgeScrollVelocity, END_MATCH_KEY } from "./gameInput.js";
import { createMatchState, takeWorldSteps, stepInterpolation } from "../game/matchState.js";
import { ChristmasMode } from "../christmas/ChristmasMode.js";
import { log } from "../utils/logger.js";

/**
 * The match itself. enter() builds the ECS world, its systems and the game
 * controls; exit() tears all of it down so the next match starts clean.
 *
 * Long-lived services (application, camera, input handler, game data,
 * texture atlases, performance monitor, UI update manager) are created once
 * at boot and passed in as `services`; the scene only borrows them.
 * `services.debug` (?debug=1) turns on the performance HUD and debug keys.
 */
export class GameScene {
    constructor(manager, services) {
        this.manager = manager;
        this.services = services;
        this.world = null;
        this.match = null;
        this.entityFactory = null;
        this.pathfindingSystem = null;
        this.selectionSystem = null;
        this.commandSystem = null;
        this.mapData = null;
        this.mapSeed = null;
        this.mapBiome = "temperate";
        this.terrainRenderer = null;
        this.christmas = null; // only while params.christmas is set
        this.inputBindings = [];
        this.startedAt = 0;
        this.ending = false;
    }

    enter(params = {}) {
        const { application, camera, inputHandler, gameData, textureAtlasManager } = this.services;
        this.params = params;
        this.startedAt = Date.now();
        this.ending = false;

        camera.reset();

        this.match = createMatchState({ startingCredits: gameData.rules.startingCredits });
        this.mapData = params.mapData || null;
        this.mapSeed = params.seed ?? this.mapData?.metadata?.seed ?? null;
        this.mapBiome = params.biome ?? this.mapData?.metadata?.climate ?? "temperate";
        this.commandSystem = new CommandSystem({ defaultPlayerId: params.playerFaction || "factionA" });
        this.world = new World();
        this.entityFactory = new EntityFactory(this.world, gameData, textureAtlasManager);

        // Render generated terrain in cached chunks on the terrain layer (M02)
        if (this.mapData && !params.christmas && !isSpriteTest() && application.layers?.terrain) {
            const renderTileSize = Math.max(gameData.getTileSize(), DEFAULT_TILE_SIZE);
            const tileGrid = mapDataToTileGrid(this.mapData, renderTileSize);
            this.terrainRenderer = new ChunkedTerrainRenderer(application.renderer, tileGrid, {
                biome: this.mapBiome
            });
            application.layers.terrain.addChild(this.terrainRenderer.container);
            const worldW = tileGrid.width * tileGrid.tileSize;
            const worldH = tileGrid.height * tileGrid.tileSize;
            camera.bounds = { x: 0, y: 0, width: worldW, height: worldH };
            const start = this.mapData.startingPositions?.[0];
            if (start) {
                camera.centerOn(start.x * tileGrid.tileSize, start.y * tileGrid.tileSize);
                camera.setPosition(camera.targetX, camera.targetY);
                if (camera.bounds) camera.applyBounds();
                camera.updateStagePosition();
            }
            this.terrainRenderer.updateViewport({
                x: camera.x,
                y: camera.y,
                width: camera.screenWidth / camera.scale,
                height: camera.screenHeight / camera.scale
            });
        }

        // Systems in priority order
        this.world.addSystem(new MovementSystem(this.world));
        this.pathfindingSystem = new PathfindingSystem(this.world, 2000, 2000);
        this.world.addSystem(this.pathfindingSystem);
        this.world.addSystem(new UnitMovementSystem(this.world));
        this.selectionSystem = new SelectionSystem(
            this.world,
            inputHandler,
            camera,
            application.stage,
            application.view,
            this.commandSystem
        );
        this.world.addSystem(this.selectionSystem);
        this.world.addSystem(new CombatSystem(this.world));
        this.world.addSystem(new AISystem(this.world));
        // Sprites go into the Application's layers for correct z-order
        this.world.addSystem(new RenderingSystem(this.world, application));

        if (isSpriteTest()) spawnSpriteTest(this.entityFactory);

        if (params.christmas) this.christmas = new ChristmasMode(this);

        this.bindInput();
        this.setPerformanceMonitorVisible(this.services.debug);
    }

    bindInput() {
        const { inputHandler, camera } = this.services;
        const bind = (event, handler) => {
            inputHandler.on(event, handler);
            this.inputBindings.push([event, handler]);
        };

        bind("mousemove", (event) => {
            const v = edgeScrollVelocity(event.clientX, event.clientY, window.innerWidth, window.innerHeight);
            camera.velocity.x = v.x;
            camera.velocity.y = v.y;
        });

        bind("keydown", (event) => {
            if (this.christmas) this.christmas.onKeyDown(event);
            const scroll = keyScroll(event.key);
            if (scroll) {
                camera.velocity[scroll.axis] = scroll.value;
                return;
            }
            if (this.services.debug && (event.key === "p" || event.key === "P")) {
                // Toggle pathfinding debug visualisation (?debug=1 only)
                this.pathfindingSystem.toggleDebugMode(this.services.application.stage);
            } else if (event.key === END_MATCH_KEY) {
                this.endMatch("ended");
            }
        });

        bind("keyup", (event) => {
            const scroll = keyScroll(event.key);
            if (scroll) camera.velocity[scroll.axis] = 0;
        });

        // Bound after the selection system's handler, so its orders are already given
        bind("mousedown", (event) => {
            if (this.christmas && event.button === 2) this.christmas.onOrder(event);
        });

        const zoom = (event) => {
            camera.zoomToPoint(camera.scale + event.delta, event.clientX, event.clientY);
        };
        bind("pinchzoom", zoom);
        bind("wheelzoom", zoom);

        bind("trackpadpan", (event) => {
            camera.targetX += event.deltaX;
            camera.targetY += event.deltaY;
        });
    }

    /** Place player-controlled units in a block at the centre of the view. */
    spawnUnits(unitId, count, faction) {
        const { camera } = this.services;
        const centre = camera.screenToWorld(camera.screenWidth / 2, camera.screenHeight / 2);
        const spacing = 2 * this.services.gameData.getTileSize();
        const columns = Math.ceil(Math.sqrt(count));
        const rows = Math.ceil(count / columns);
        const units = [];
        for (let i = 0; i < count; i++) {
            const x = centre.x + ((i % columns) - (columns - 1) / 2) * spacing;
            const y = centre.y + (Math.floor(i / columns) - (rows - 1) / 2) * spacing;
            const unit = this.entityFactory.createPlayerUnit(unitId, x, y, faction);
            if (unit) units.push(unit);
        }
        return units;
    }

    endMatch(outcome) {
        if (this.ending) return;
        this.ending = true;
        const durationMs = Date.now() - this.startedAt;
        const summary = this.christmas ? this.christmas.results() : {};
        const seed = this.mapSeed !== null ? this.mapSeed : undefined;
        this.manager.change(SCENES.RESULTS, { outcome, durationMs, seed, ...summary }).catch((error) => {
            log.error("Failed to show results:", error);
        });
    }

    update(deltaTime) {
        const { camera, performanceMonitor } = this.services;
        camera.update(deltaTime);
        const steps = takeWorldSteps(this.match);
        // A step can end the match, which tears the world down
        for (let i = 0; i < steps && this.world; i++) {
            if (this.commandSystem) {
                this.commandSystem.processTick(this.world.tick + 1, {
                    world: this.world,
                    match: this.match,
                    pathfindingSystem: this.pathfindingSystem
                });
            }
            this.world.update(deltaTime);
            if (this.christmas) this.christmas.update(deltaTime);
        }
        if (!this.world) return;
        if (this.services.debug) {
            if (performanceMonitor) performanceMonitor.update();
            this.updatePerformanceUI();
        }
    }

    render(interpolation) {
        if (this.terrainRenderer) {
            const { camera } = this.services;
            this.terrainRenderer.updateViewport({
                x: camera.x,
                y: camera.y,
                width: camera.screenWidth / camera.scale,
                height: camera.screenHeight / camera.scale
            });
        }
        this.world.render(stepInterpolation(this.match, interpolation));
        if (this.christmas) this.christmas.render();
    }

    resize() {
        if (this.christmas) this.christmas.fitCamera();
    }

    updatePerformanceUI() {
        const { uiUpdateManager, performanceMonitor, application } = this.services;
        if (!uiUpdateManager || !performanceMonitor) return;

        const drawCalls = application.renderer.gl?.drawingBufferHeight
            ? application.renderer.drawCalls || 0
            : 0;
        uiUpdateManager.updatePerformanceStats({
            fps: Math.round(performanceMonitor.getFPS()),
            drawCalls,
            spriteCount: `${application.stage.children.length} (${this.world.entities.size} ECS)`,
            memory: Math.round(performanceMonitor.getMemoryUsage())
        });
    }

    setPerformanceMonitorVisible(visible) {
        const el = typeof document !== "undefined" ? document.getElementById("performance-monitor") : null;
        if (el) el.classList.toggle("hidden", !visible);
    }

    exit() {
        const { inputHandler, camera } = this.services;

        for (const [event, handler] of this.inputBindings) {
            inputHandler.off(event, handler);
        }
        this.inputBindings = [];

        // Pathfinding debug overlay lives on the stage, outside the world
        const debug = this.pathfindingSystem && this.pathfindingSystem.debugGraphics;
        if (debug) {
            if (debug.parent) debug.parent.removeChild(debug);
            debug.destroy({ children: true });
        }

        if (this.christmas) this.christmas.destroy();
        this.christmas = null;

        // Destroys every system (SelectionSystem removes its input handlers
        // and graphics, RenderingSystem removes sprites) and every entity
        if (this.world) this.world.destroy();

        if (this.terrainRenderer) {
            this.terrainRenderer.destroy();
            this.terrainRenderer = null;
        }
        camera.bounds = null;
        if (this.commandSystem) this.commandSystem.clear();
        this.commandSystem = null;
        this.mapData = null;
        this.mapSeed = null;
        this.world = null;
        this.match = null;
        this.entityFactory = null;
        this.pathfindingSystem = null;
        this.selectionSystem = null;

        // The menus are drawn on the same stage, so a moved camera would shift them
        camera.reset();
        this.setPerformanceMonitorVisible(false);
    }
}
