import { DURATION, prefersReducedMotion } from "./theme/index.js";
// Enable CSP support for unsafe-eval restrictions - loaded early
import 'pixi.js/unsafe-eval';
import './ui/kit/kit.css';
import { installTheme } from './theme/index.js';
import { getDeviceLayout, installDeviceProfile, setControlModePreference } from "./core/deviceProfile.js";
import { loadSettings, subscribeSettings } from "./ui/settingsStore.js";
import {
    formatPictureMemorySummary,
    measureMatchPictureMemory,
    readDeviceMemoryGb,
    resolveEffectivePictureSet,
    resolveMatchPoolLimits,
    resolvePhoneAntialias,
    resolveRendererResolution
} from "./rendering/phoneBudget.js";
import { Application } from './core/Application.js';
import { GameLoop, DEFAULT_SIM_TICK_HZ } from './core/GameLoop.js';
import { Camera } from './core/Camera.js';
import { PerformanceMonitor } from './utils/PerformanceMonitor.js';
import { InputHandler } from './core/InputHandler.js';
import { createEventManager } from './utils/EventListenerManager.js';
import { GameDataLoader } from './rendering/GameDataLoader.js';
import { TextureAtlasManager } from './rendering/TextureAtlasManager.js';
import { UIUpdateManager } from './core/UIUpdateManager.js';
import { SceneManager, SCENES, DEFAULT_TRANSITIONS } from './core/SceneManager.js';
import { MainMenuScene, CampaignScene, MapEditorScene, SkirmishSetupScene, LoadingScene, ResultsScene } from './scenes/menuScenes.js';
import { CutsceneScene } from './scenes/CutsceneScene.js';
import { GameScene } from './scenes/GameScene.js';
import { GameAudio } from "./audio/GameAudio.js";
import { CrashRecoveryController } from "./core/crashRecovery.js";
import { listSaveMetas, loadMatchSlot } from "./core/saveStore.js";
import { warmScene } from "./ui/kit/sceneBackdrop.js";
import { MatchCrashDialog } from "./ui/MatchCrashDialog.js";
import { downloadCrashReport, openProblemReport } from "./ui/problemReport.js";
import { isChristmasLink } from "./christmas/ChristmasMode.js";
import { log, isDebugMode } from "./utils/logger.js";

/**
 * Boots the long-lived services (renderer, camera, loop, input, data) once,
 * then hands control to the SceneManager: menu -> setup -> loading -> game
 * -> results. Each scene builds and tears down its own objects.
 */
class CommandAndIndependentThought {
    constructor() {
        this.application = null;
        this.gameLoop = null;
        this.camera = null;
        this.performanceMonitor = null;
        this.inputHandler = null;
        this.gameData = null;
        this.textureAtlasManager = null;
        this.uiUpdateManager = null;
        this.sceneManager = null;
        this.audio = null;
        this.cheatConsole = null; // ?debug=1 only
        this.crashRecovery = new CrashRecoveryController({
            listPersistedMetas: () => listSaveMetas(),
            loadPersistedSlot: (slotId) => loadMatchSlot({ slotId })
        });
        this.crashDialog = null;
        this.isInitialized = false;
        
        // Create event listener manager for this game instance
        this.eventManager = createEventManager("GameInstance");
    }

    async initialize() {
        try {
            installTheme();
            const initialSettings = loadSettings();
            installDeviceProfile({ setting: initialSettings.controls.mode });
            const urlPictureSet = new URLSearchParams(window.location.search).get("pictures");
            const layout = getDeviceLayout();
            const deviceMemory = readDeviceMemoryGb(window);
            const poolLimits = resolveMatchPoolLimits({ layout, deviceMemory });
            subscribeSettings((settings) => {
                setControlModePreference(settings.controls?.mode);
                if (!urlPictureSet) this.applyPictureSetPreference(settings);
            });
            this.updateLoadingProgress(10, "Creating application...");
            
            warmScene("crater"); // the video behind the main menu loads while the game does

            // Initialize PixiJS application
            this.application = new Application({
                width: window.innerWidth,
                height: window.innerHeight,
                backgroundColor: 0x1a1a1a,
                antialias: resolvePhoneAntialias({ layout }),
                resolution: resolveRendererResolution({
                    layout,
                    deviceMemory,
                    devicePixelRatio: window.devicePixelRatio || 1
                }),
                autoDensity: true,
                powerPreference: "high-performance"
            });
            
            await this.application.initialize();
            this.updateLoadingProgress(30, "Setting up camera...");
            
            this.camera = new Camera(
                this.application.stage,
                window.innerWidth,
                window.innerHeight
            );
            
            this.updateLoadingProgress(50, "Initializing game loop...");
            
            this.gameLoop = new GameLoop(
                this.update.bind(this),
                this.render.bind(this),
                DEFAULT_SIM_TICK_HZ, // Fixed 15 Hz sim ticks, 60 FPS interpolated render (E01)
                { onError: (error, info) => this.handleLoopError(error, info) }
            );
            this.gameLoop.setMaxRenderFPS(poolLimits.maxRenderFps);
            
            this.updateLoadingProgress(70, "Setting up input handlers...");
            // A canvas only receives key events if it can hold the focus
            this.application.view.tabIndex = 0;
            this.application.view.style.outline = "none";
            this.inputHandler = new InputHandler(this.application.view);
            
            this.updateLoadingProgress(80, "Starting performance monitor...");
            this.performanceMonitor = new PerformanceMonitor();
            this.uiUpdateManager = new UIUpdateManager({
                updateHz: 10, // 10Hz for performance stats
                enableVirtualDOM: true
            });
            
            this.updateLoadingProgress(85, "Loading game data...");
            
            // Unit, building, faction and rules data (placeholder ids until DS02)
            this.gameData = new GameDataLoader();
            await this.gameData.loadGameData();
            this.watchGameData();
            
            // Sprite atlases packed by `npm run atlas`. Only the manifest is read here;
            // the loading scene loads the images. Phones default to Low (Very low at <= 4 GB).
            const initialPictureSet = resolveEffectivePictureSet({
                urlPictureSet,
                settingPictureSet: initialSettings.display?.pictureSet ?? "auto",
                layout,
                deviceMemory
            });
            this.textureAtlasManager = new TextureAtlasManager({
                pictureSet: initialPictureSet
            });
            await this.textureAtlasManager.initialize();
            this.application.setTextureAtlasManager?.(this.textureAtlasManager);
            log.info(formatPictureMemorySummary(measureMatchPictureMemory({
                textureAtlasManager: this.textureAtlasManager,
                renderer: this.application.renderer
            })));

            this.updateLoadingProgress(90, "Preparing scenes...");
            this.audio = new GameAudio();
            this.audio.start();
            this.sceneManager = this.createSceneManager();
            if (isDebugMode()) await this.createCheatConsole();
            
            this.updateLoadingProgress(95, "Finalizing...");
            
            this.eventManager.addEventListener(window, "resize", this.handleResize.bind(this));
            this.handleResize(); // the window may have changed size while the game loaded
            
            const initialScene = new URLSearchParams(window.location.search).get("editor") === "1"
                ? SCENES.EDITOR
                : SCENES.MENU;
            await this.sceneManager.change(initialScene);
            this.updateLoadingProgress(100, "Ready!");
            document.getElementById("loading-screen").classList.add("hidden");
            document.getElementById("performance-monitor").classList.add("hidden");
            this.isInitialized = true;
            this.gameLoop.start();
            this.uiUpdateManager.start();
        } catch (error) {
            log.error("Failed to initialize Command and Independent Thought:", error);
            showStartupError(error);
        }
    }

    /** Switch the loaded atlas picture set when the player changes Settings > Display > Picture size (P11). */
    async applyPictureSetPreference(settings) {
        if (!this.textureAtlasManager) return;
        const target = resolveEffectivePictureSet({
            settingPictureSet: settings?.display?.pictureSet ?? "auto",
            layout: getDeviceLayout(),
            deviceMemory: readDeviceMemoryGb(window)
        });
        if (target === this.textureAtlasManager.pictureSet) return;
        const activeScene = this.sceneManager?.current;
        const inGame = this.sceneManager?.currentName === SCENES.GAME && activeScene;
        if (inGame && typeof activeScene.applyPictureSet === "function") {
            await activeScene.applyPictureSet(target);
        } else {
            await this.textureAtlasManager.setPictureSet(target, { reloadActive: false });
        }
        log.info(formatPictureMemorySummary(measureMatchPictureMemory({
            textureAtlasManager: this.textureAtlasManager,
            terrainRenderer: inGame ? activeScene.terrainRenderer : null,
            renderer: this.application?.renderer
        })));
    }

    /**
     * Dev only: the Vite plugin in vite.config.js sends `game-data:changed`
     * when a file in public/assets/data changes. Valid data is swapped in
     * (new entities use it); invalid data is reported and the old data kept.
     */
    watchGameData() {
        if (!import.meta.hot) return;
        import.meta.hot.on("game-data:changed", async ({ file } = {}) => {
            const result = await this.gameData.reload();
            if (result.ok) {
                log.info(`♻️ Game data reloaded (${file || "data"} changed)`);
            } else {
                log.error(`❌ Game data reload rejected, keeping the previous data:\n${result.error.message}`);
            }
        });
    }

    /** Developer cheat console (backtick). A separate chunk, so players never download it. */
    async createCheatConsole() {
        const { CheatConsole } = await import("./dev/CheatConsole.js");
        this.cheatConsole = new CheatConsole({
            getScene: () => (this.sceneManager.currentName === SCENES.GAME ? this.sceneManager.current : null),
            stopCamera: () => {
                this.camera.velocity.x = 0;
                this.camera.velocity.y = 0;
            }
        });
    }

    createSceneManager() {
        const services = {
            application: this.application,
            camera: this.camera,
            gameLoop: this.gameLoop,
            inputHandler: this.inputHandler,
            gameData: this.gameData,
            textureAtlasManager: this.textureAtlasManager,
            performanceMonitor: this.performanceMonitor,
            uiUpdateManager: this.uiUpdateManager,
            audio: this.audio,
            crashRecovery: this.crashRecovery,
            reportProblem: () => openProblemReport({
                application: this.application,
                getScene: () => ({ name: this.sceneManager.currentName, scene: this.sceneManager.current })
            }),
            debug: isDebugMode(),
            christmas: isChristmasLink() // the Skirmish Setup screen can switch it
        };
        const manager = new SceneManager({ transitions: DEFAULT_TRANSITIONS });
        manager
            .register(SCENES.MENU, (m) => new MainMenuScene(m, services))
            .register(SCENES.CAMPAIGN, (m) => new CampaignScene(m, services))
            .register(SCENES.CUTSCENE, (m) => new CutsceneScene(m, services))
            .register(SCENES.SETUP, (m) => new SkirmishSetupScene(m, services))
            .register(SCENES.EDITOR, (m) => new MapEditorScene(m, services))
            .register(SCENES.LOADING, (m) => new LoadingScene(m, services))
            .register(SCENES.GAME, (m) => new GameScene(m, services))
            .register(SCENES.RESULTS, (m) => new ResultsScene(m, services));
        manager.onChange(({ from, to }) => log.debug(`🎬 Scene: ${from || 'boot'} -> ${to}`));
        manager.onChange(() => {
            if (document.documentElement.dataset.motion !== "reduced" && !prefersReducedMotion()) {
                document.body.animate?.([{ opacity: 0 }, { opacity: 1 }], DURATION.screen);
            }
        });
        return manager;
    }
    
    updateLoadingProgress(percent, message) {
        const progressBar = document.getElementById("loading-progress");
        const loadingText = document.getElementById("loading-text");
        
        if (progressBar) {
            progressBar.parentElement.setAttribute("aria-valuenow", String(percent));
            progressBar.style.width = `${percent}%`;
        }
        
        if (loadingText && message) {
            loadingText.textContent = message;
        }
    }

    async handleLoopError(error, info = {}) {
        logError(error, info?.phase === "render" ? "render_loop" : "step_loop");
        const activeScene = this.sceneManager?.current;
        if (activeScene?.match) activeScene.match.paused = true;
        if (this.crashDialog?.isOpen()) return;

        const crashState = await this.crashRecovery.prepareCrashState(error, info);
        this.crashDialog = new MatchCrashDialog({
            crashState,
            onRecover: async () => {
                const result = await this.crashRecovery.recoverNextWorkingSave(
                    crashState,
                    async (cand, payload, failedSoFar) => {
                        this.crashDialog?.close();
                        this.crashDialog = null;
                        const failedNames = failedSoFar.map((f) => `"${f.label}"`).join(", ");
                        const recoveryNotice = failedNames
                            ? `Could not load ${failedNames}; resumed from "${cand.name || "saved game"}" instead.`
                            : null;
                        await this.sceneManager.forceExitCurrentSafely();
                        await this.sceneManager.change(SCENES.LOADING, {
                            savedMatch: payload,
                            biome: cand.biome,
                            playerFaction: cand.faction,
                            mapName: cand.mapName,
                            _isCrashRecovery: true,
                            _recoveryNotice: recoveryNotice
                        });
                        this.gameLoop?.resetTiming();
                        this.gameLoop?.start();
                    }
                );
                return result;
            },
            onSaveReport: () => downloadCrashReport({
                error,
                info,
                sentence: crashState.sentence,
                application: this.application,
                sceneName: this.sceneManager?.currentName || "game",
                savePayload: crashState.reportSavePayload
            }),
            onMainMenu: async () => {
                this.crashDialog?.close();
                this.crashDialog = null;
                this.crashRecovery.resetForNewMatch();
                await this.sceneManager.forceExitCurrentSafely();
                await this.sceneManager.change(SCENES.MENU);
                this.gameLoop?.resetTiming();
                this.gameLoop?.start();
            }
        });
        this.crashDialog.open();
    }

    update(deltaTime) {
        if (!this.isInitialized) return;
        return this.sceneManager.update(deltaTime);
    }
    
    render(interpolation) {
        if (!this.isInitialized || this.application?.isContextLost?.() || this.sceneManager?.current?._pictureSetSwapInFlight) return;
        this.sceneManager.render(interpolation);
        const startedAt = performance.now();
        this.application.render(interpolation);
        this.application.drawMs = performance.now() - startedAt;
    }
    
    handleResize() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        
        this.application.resize(width, height);
        this.camera.resize(width, height);
        if (this.sceneManager) this.sceneManager.resize(width, height);
    }
    
    /**
     * Clean up resources when the page is going away
     */
    cleanup() {
        log.debug("🧹 Starting game cleanup...");
        
        try {
            if (this.uiUpdateManager) this.uiUpdateManager.stop();
            if (this.gameLoop) this.gameLoop.stop();
            if (this.cheatConsole) this.cheatConsole.destroy();
            if (this.performanceMonitor) this.performanceMonitor.stop();

            // Exit the current scene (tears down the world when in a match)
            if (this.sceneManager) {
                this.sceneManager.destroy().catch((error) => {
                    log.error("❌ Error leaving scene during cleanup:", error);
                });
            }
            
            if (this.audio) this.audio.destroy();

            if (this.inputHandler && this.inputHandler.destroy) {
                this.inputHandler.destroy();
            } else if (this.inputHandler && this.inputHandler.cleanup) {
                this.inputHandler.cleanup();
            }
            
            if (this.eventManager) {
                this.eventManager.destroy();
                this.eventManager = null;
            }
            
            if (this.application) {
                this.application.destroy();
            }
            
            log.debug("✅ Game cleanup completed");
        } catch (error) {
            log.error("❌ Error during cleanup:", error);
        }
    }
}

// Global error logging to localStorage
function logError(error, context = "unknown") {
    try {
        const errors = JSON.parse(localStorage.getItem("commandind_errors") || "[]");
        errors.push({
            timestamp: new Date().toISOString(),
            message: error.message || "Unknown error",
            stack: error.stack || "No stack trace",
            context: context,
            url: window.location.href,
            userAgent: navigator.userAgent
        });
        
        // Keep only last 10 errors
        if (errors.length > 10) {
            errors.splice(0, errors.length - 10);
        }
        
        localStorage.setItem("commandind_errors", JSON.stringify(errors));
        log.error(`[${context}] Error logged:`, error);
    } catch (logError) {
        log.error("Failed to log error:", logError);
    }
}

// Initialize game state
let gameInitialized = false;

// Navigation protection configuration
let navigationProtectionEnabled = true;
let hasUnsavedChanges = false;

// Navigation protection utilities
window.navigationUtils = {
    setUnsavedChanges: (hasChanges) => {
        hasUnsavedChanges = hasChanges;
        log.debug(`📝 Unsaved changes: ${hasChanges}`);
    },
    
    setNavigationProtection: (enabled) => {
        navigationProtectionEnabled = enabled;
        log.debug(`🛡️ Navigation protection: ${enabled ? "enabled" : "disabled"}`);
    },
    
    isNavigationProtected: () => navigationProtectionEnabled && hasUnsavedChanges,
    
    // Disable protection temporarily for programmatic navigation
    disableProtectionTemporarily: (callback) => {
        const wasEnabled = navigationProtectionEnabled;
        navigationProtectionEnabled = false;
        try {
            callback();
        } finally {
            navigationProtectionEnabled = wasEnabled;
        }
    }
};

// Initialize global error handlers only in browser environment
if (typeof window !== "undefined") {
    // Capture all unhandled errors (but allow navigation)
    window.addEventListener("error", (e) => {
        logError(e.error || e, "global_error");
        // Don't prevent default - allow browser to handle navigation
        log.debug("🚨 Error occurred but navigation allowed:", e.message);
    });

    window.addEventListener("unhandledrejection", (e) => {
        logError(new Error(`Promise rejection: ${e.reason}`), "promise_rejection");
        // Don't prevent default - allow browser to handle navigation
        log.debug("🚨 Promise rejection occurred but navigation allowed:", e.reason);
    });
    
    // Add proper beforeunload handler for user confirmation
    window.addEventListener("beforeunload", (e) => {
        if (navigationProtectionEnabled && hasUnsavedChanges) {
            // Modern browsers ignore returnValue, but set it for compatibility
            e.preventDefault();
            e.returnValue = "You have unsaved changes. Are you sure you want to leave?";
            return e.returnValue;
        }
        // If no unsaved changes or protection disabled, allow navigation
    });
    
    // Cleanup when the page is really going away ("unload" is blocked by Chromium's
    // permissions policy and logs a console error; pagehide is the supported event)
    window.addEventListener("pagehide", (e) => {
        if (e.persisted) return; // kept in back/forward cache, not unloading

        if (window.game && typeof window.game.cleanup === "function") {
            window.game.cleanup();
        }
        log.debug("🧹 Page unloaded, cleanup performed");
    });

    // Initialize game when DOM is ready
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initGame);
    } else {
        initGame();
    }
}

async function initGame() {
    // Prevent multiple initialization
    if (gameInitialized) {
        log.warn("Game already initialized, skipping...");
        return;
    }
    gameInitialized = true;
    
    try {
        log.debug("🎮 Initializing Command and Independent Thought...");
        const game = new CommandAndIndependentThought();
        window.game = game; // Expose for debugging
        
        await game.initialize();
        log.debug("✅ Game initialized successfully!");
        
    } catch (error) {
        logError(error, "game_initialization");
        log.error("❌ Failed to initialize game:", error);
        log.error("Stack trace:", error.stack);
        gameInitialized = false; // Allow retry
        
        showStartupError(error);
    }
}

/** Show a startup failure on the loading screen; data errors list every problem. */
function showStartupError(error) {
    const loadingText = document.getElementById("loading-text");
    if (!loadingText) return;
    loadingText.textContent = `ERROR: ${error && error.message ? error.message : "Failed to initialize. Check console for details."}`;
    loadingText.style.color = "#f00";
    if (error && error.name === "DataValidationError") {
        loadingText.style.whiteSpace = "pre-wrap";
        loadingText.style.fontSize = "14px";
        loadingText.style.textAlign = "left";
        loadingText.style.maxWidth = "90vw";
        loadingText.style.fontFamily = "monospace";
    }
}

export { CommandAndIndependentThought };