import { MainMenu } from "../ui/MainMenu.js";
import { LoadingScreen, combineLoadProgress } from "../ui/LoadingScreen.js";
import { ResultsScreen } from "../ui/ResultsScreen.js";
import { SettingsScreen } from "../ui/SettingsScreen.js";
import { SkirmishSetupScreen } from "../ui/SkirmishSetupScreen.js";
import { MapEditorModel, MapEditorScreen } from "../editor/index.js";
import { buildMatchLaunchParams, createDefaultSkirmishSetup } from "../ui/skirmishSetupModel.js";
import { SCENES } from "../core/SceneManager.js";
import { DEFAULT_SPEED_ID, SPEED_PRESETS } from "../core/gameSpeed.js";
import {
    PLAYER_COUNTS,
    SKIRMISH_BIOMES,
    getMapSizeForPlayers,
    normalizeSeed,
    randomSeed
} from "../mapgen/index.js";
import { generateInBackground } from "../mapgen/generateInBackground.js";
import { RANDOM_MAP_ID, loadHandmadeMapData } from "../map/mapPool.js";
import { deleteMatchSlot, listSaveMetas, loadMatchSlot } from "../core/saveStore.js";
import { SaveLoadDialog } from "../ui/SaveLoadDialog.js";
import { hasSea, matchClimate, matchFactions } from "../data/matchArt.js";
import { mapDataToTileGrid } from "../rendering/terrainChunkMath.js";
import { TileMap } from "../map/TileMap.js";
import { log } from "../utils/logger.js";

/**
 * Scenes that are a single placeholder screen. Each builds its screen in
 * enter() and destroys it in exit(). `services` is the shared game services
 * object (application, camera, ...) created once at boot.
 */

class ScreenScene {
    constructor(manager, services) {
        this.manager = manager;
        this.services = services;
        this.screen = null;
    }

    /** The music of all menus. */
    get mood() {
        return { mood: "menu", next: ["calm"] };
    }

    /** A choice in a menu that is drawn on the canvas, whose buttons the page doesn't hear. */
    choose(name) {
        this.services.audio?.click();
        this.go(name);
    }

    go(name, params) {
        this.manager.change(name, params).catch((error) => {
            log.error(`Scene change to ${name} failed:`, error);
        });
    }

    createScreen() {
        throw new Error("createScreen() not implemented");
    }

    enter(params = {}) {
        this.params = params;
        const { mood, ...how } = this.mood;
        this.services.audio?.setMood(mood, how);
        this.screen = this.createScreen(params);
        this.screen.show();
    }

    resize() {
        if (this.screen) this.screen.resize();
    }

    exit() {
        if (this.screen) {
            this.screen.destroy();
            this.screen = null;
        }
    }
}

export class MainMenuScene extends ScreenScene {
    createScreen() {
        const app = this.services.application;
        this.settingsOverlay = null;
        this.loadDialog = null;
        this.disposed = false;
        const menu = new MainMenu(app, app.layers.ui, () => this.go(SCENES.SETUP), {
            onContinue: async () => {
                const record = await loadMatchSlot();
                if (!record?.payload || this.disposed) return;
                this.go(SCENES.LOADING, {
                    savedMatch: record.payload,
                    biome: record.biome,
                    playerFaction: record.faction,
                    mapName: record.mapName
                });
            },
            onLoad: (trigger) => this.openLoadDialog(menu, trigger),
            onMapEditor: () => this.go(SCENES.EDITOR),
            onReport: this.services.reportProblem,
            onSettings: () => {
                if (this.settingsOverlay) return;
                this.settingsOverlay = new SettingsScreen({
                    onChange: (settings) => this.services.audio?.applySettings(settings),
                    onVolumeSample: (bus) => this.services.audio?.playSample(bus),
                    onClose: () => {
                        if (this.settingsOverlay) {
                            this.settingsOverlay.destroy();
                            this.settingsOverlay = null;
                        }
                    }
                });
                this.settingsOverlay.show();
            }
        });
        listSaveMetas().then((metas) => {
            if (!this.disposed) menu.setSaves(metas);
        }).catch(() => {});
        return menu;
    }

    openLoadDialog(menu, trigger = null) {
        if (this.loadDialog?.isOpen()) return;
        this.loadDialog = new SaveLoadDialog({
            mode: "load",
            trigger,
            listSlots: () => listSaveMetas(),
            onLoadSlot: async (slotId) => {
                const record = await loadMatchSlot({ slotId });
                if (!record?.payload) throw new Error("Saved game could not be found.");
                if (this.disposed) return;
                this.loadDialog?.close();
                this.loadDialog = null;
                this.go(SCENES.LOADING, {
                    savedMatch: record.payload,
                    biome: record.biome,
                    playerFaction: record.faction,
                    mapName: record.mapName
                });
            },
            onDeleteSlot: async (slotId) => {
                await deleteMatchSlot({ slotId });
                const metas = await listSaveMetas();
                if (!this.disposed) menu.setSaves(metas);
            },
            onClose: () => {
                this.loadDialog = null;
            }
        });
        this.loadDialog.open();
    }

    exit() {
        this.disposed = true;
        if (this.loadDialog) {
            this.loadDialog.destroy();
            this.loadDialog = null;
        }
        if (this.settingsOverlay) {
            this.settingsOverlay.destroy();
            this.settingsOverlay = null;
        }
        super.exit();
    }
}

export class MapEditorScene extends ScreenScene {
    createScreen() {
        if (!(this.services.editorModel instanceof MapEditorModel)) {
            this.services.editorModel = new MapEditorModel({
                name: "Custom Skirmish",
                width: 48,
                height: 36,
                biome: this.services.mapBiome || "temperate"
            });
        }
        return new MapEditorScreen({
            model: this.services.editorModel,
            onPlay: (mapData) => {
                this.services.mapBiome = mapData.biome;
                this.go(SCENES.LOADING, {
                    mapData,
                    biome: mapData.biome,
                    playerCount: Math.max(2, mapData.startingPositions.length),
                    fromEditor: true
                });
            },
            onBack: () => this.go(SCENES.MENU)
        });
    }
}

export class SkirmishSetupScene extends ScreenScene {
    ensureDefaults() {
        if (this.services.mapSeed === undefined || this.services.mapSeed === null) {
            this.services.mapSeed = randomSeed();
        }
        if (!SKIRMISH_BIOMES.includes(this.services.mapBiome)) {
            this.services.mapBiome = SKIRMISH_BIOMES[0];
        }
        if (!PLAYER_COUNTS.includes(this.services.playerCount)) {
            this.services.playerCount = PLAYER_COUNTS[0];
        }
        if (!SPEED_PRESETS.some((p) => p.id === this.services.speedId)) {
            this.services.speedId = DEFAULT_SPEED_ID;
        }
        if (!this.services.skirmishSetup) {
            this.services.skirmishSetup = createDefaultSkirmishSetup({
                seed: this.services.mapSeed,
                biome: this.services.mapBiome,
                speedId: this.services.speedId,
                christmas: Boolean(this.services.christmas)
            });
        }
    }

    syncServiceFields(setup) {
        this.services.skirmishSetup = setup;
        this.services.mapSeed = setup.seed;
        this.services.mapBiome = setup.biome;
        this.services.speedId = setup.speedId;
        this.services.christmas = Boolean(setup.christmas);
        this.services.playerCount = setup.slots.filter((s) => s.type !== "open").length;
    }

    createScreen() {
        this.ensureDefaults();
        const setup = this.services.skirmishSetup;
        const mapSizes = this.services.gameData?.rules?.mapSizes || [];
        return new SkirmishSetupScreen(setup, {
            factions: this.services.gameData?.factions,
            mapSizes,
            onChange: (next) => this.syncServiceFields(next),
            onStart: (next) => {
                this.syncServiceFields(next);
                const launch = buildMatchLaunchParams(next, {
                    mapSizes,
                    baseStartingResources: this.services.gameData?.rules?.startingResources
                });
                this.go(SCENES.LOADING, launch);
            },
            onBack: () => {
                this.syncServiceFields(setup);
                this.go(SCENES.MENU);
            }
        });
    }
}

function mapHasSea({ mapData, savedMatch }) {
    const saved = savedMatch && JSON.parse(savedMatch).tileMap;
    const map = saved ? TileMap.fromJSON(saved) : mapData;
    return Boolean(map) && hasSea(mapDataToTileGrid(map));
}

/**
 * Loading: loads the art of the sides in the match and generates the skirmish
 * map from the chosen seed on a worker thread (M04, LM01), then enters the game.
 */
export class LoadingScene extends ScreenScene {
    createScreen(params = {}) {
        return new LoadingScreen(params, {
            onCancel: () => this.cancelLoad()
        });
    }

    enter(params = {}) {
        this.cancelled = false;
        this.started = false;
        super.enter(params);
    }

    cancelLoad() {
        if (this.cancelled) return;
        this.cancelled = true;
        this.go(this.params?.fromEditor ? SCENES.EDITOR : SCENES.SETUP);
    }

    exit() {
        this.cancelled = true;
        super.exit();
    }

    update() {
        if (this.started) return;
        this.started = true;
        this.load();
    }

    /** Load the art this match can show, and free the last match's. */
    loadArt(sea, params = this.params) {
        const { textureAtlasManager, gameData } = this.services;
        return textureAtlasManager.loadOnlySprites(textureAtlasManager.getMatchSpriteIds({
            factions: matchFactions(this.params),
            defs: [...gameData.getAvailableUnits(), ...gameData.getAvailableBuildings()],
            climate: matchClimate(params),
            sea
        }));
    }

    async load() {
        const progress = { art: 0, map: 0, extraArt: 1 };
        const report = (statusText) => {
            if (!this.cancelled && this.screen) {
                this.screen.setProgress(combineLoadProgress(progress), statusText);
            }
        };
        report("Loading battlefield art...");

        // While the map is made, load what every map needs. Ships and docks follow if it has a sea.
        const art = Promise.resolve(this.loadArt(false)).then(() => {
            progress.art = 1;
            report("Battlefield art loaded");
        });
        const nextParams = { ...this.params };
        if (nextParams.savedMatch) {
            try {
                const parsed = JSON.parse(nextParams.savedMatch);
                const savedParams = parsed?.meta?.params || {};
                if (!nextParams.biome && savedParams.biome) nextParams.biome = savedParams.biome;
                if (!nextParams.playerFaction && savedParams.playerFaction) nextParams.playerFaction = savedParams.playerFaction;
                if (!nextParams.players && savedParams.players) nextParams.players = savedParams.players;
                if (!nextParams.mapName && savedParams.mapName) nextParams.mapName = savedParams.mapName;
                if (this.screen && savedParams.mapName) {
                    this.screen.setSubtitle(`Restoring ${savedParams.mapName}...`);
                }
            } catch (error) {
                log.error("Could not parse saved match metadata:", error);
            }
            progress.map = 1;
        } else if (!nextParams.christmas && !nextParams.mapData) {
            if (nextParams.mapId && nextParams.mapId !== RANDOM_MAP_ID) {
                try {
                    nextParams.mapData = loadHandmadeMapData(nextParams.mapId);
                    nextParams.biome = nextParams.mapData.biome;
                } catch (error) {
                    log.error("Hand-made map load failed:", error);
                    nextParams.mapData = null;
                }
                progress.map = 1;
                report("Map loaded");
            } else {
                const seed = normalizeSeed(nextParams.seed ?? this.services.mapSeed);
                const playerCount = nextParams.playerCount ?? 2;
                const mapPlayerCount = nextParams.mapPlayerCount ?? (PLAYER_COUNTS.find((n) => playerCount <= n) ?? 8);
                const biome = nextParams.biome ?? "temperate";
                this.services.mapSeed = seed;
                nextParams.seed = seed;
                nextParams.biome = biome;
                nextParams.playerCount = playerCount;
                nextParams.mapPlayerCount = mapPlayerCount;
                try {
                    const size = getMapSizeForPlayers(mapPlayerCount, this.services.gameData.rules.mapSizes);
                    nextParams.mapData = await generateInBackground(mapPlayerCount, { ...size, seed, biome }, (done) => {
                        progress.map = done;
                        report(`Generating battlefield: ${Math.round(done * 100)}%`);
                    });
                } catch (error) {
                    log.error("Map generation failed:", error);
                    nextParams.mapData = null;
                }
                progress.map = 1;
                report("Battlefield ready");
            }
        } else {
            progress.map = 1;
        }

        await art;
        if (this.cancelled || !this.screen) return;
        // The player may have left in the meantime. The climate of a hand-made map is only known now.
        const sea = mapHasSea(nextParams);
        if (sea || matchClimate(nextParams) !== matchClimate(this.params)) {
            progress.extraArt = 0;
            report("Loading naval & climate art...");
            await this.loadArt(sea, nextParams);
            progress.extraArt = 1;
        }
        if (this.cancelled || !this.screen) return;
        report("Entering battlefield...");
        this.go(SCENES.GAME, nextParams);
    }
}

export class ResultsScene extends ScreenScene {
    get mood() {
        const { outcome } = this.params;
        if (outcome === "won") return { mood: "victory", after: "menu" };
        return outcome === "lost" ? { mood: "defeat", after: "menu" } : { mood: "menu" };
    }

    createScreen(params) {
        return new ResultsScreen(params, {
            onPlayAgain: () => this.choose(SCENES.SETUP),
            onMainMenu: () => this.choose(SCENES.MENU)
        });
    }
}
