import { tutorialLaunch } from "../game/Tutorial.js";
import { MainMenu } from "../ui/MainMenu.js";
import { bringIn } from "../ui/kit/menuArrival.js";
import { VIDEO_PATIENCE_MS, warmScene } from "../ui/kit/sceneBackdrop.js";
import { CampaignScreen } from "../ui/CampaignScreen.js";
import { LoadingScreen, combineLoadProgress } from "../ui/LoadingScreen.js";
import { ResultsScreen } from "../ui/ResultsScreen.js";
import { SettingsScreen } from "../ui/SettingsScreen.js";
import { SkirmishSetupScreen } from "../ui/SkirmishSetupScreen.js";
import { MapEditorModel, MapEditorScreen, buildEditorLaunchParams } from "../editor/index.js";
import { cutscenesAfter, cutscenesBefore } from "../campaign/cutscenes.js";
import { loadSeenCutscenes } from "../campaign/seenCutscenes.js";
import { openStoryScenes } from "../ui/StoryScenesDialog.js";
import { getNextCampaignId } from "../campaign/campaignCatalog.js";
import { normalizeCampaignDifficulty } from "../campaign/campaignDifficulty.js";
import {
    loadCampaignContinue,
    loadCampaignMissionStart,
    loadCampaignProgress,
    setCampaignDifficulty
} from "../campaign/campaignStore.js";
import { deserializeCampaignCarryOver } from "../campaign/carryOver.js";
import { buildStartingMap } from "../campaign/missions/index.js";
import { FIRST_CAMPAIGN_MAP_SIZE } from "../map/growMap.js";
import {
    FALLBACK_ACROSS_WATER_MAP_SIZES,
    buildMatchLaunchParams,
    createDefaultSkirmishSetup,
    normalizeAcrossWaterKind,
    normalizeSkirmishMode
} from "../ui/skirmishSetupModel.js";
import { SCENES } from "../core/SceneManager.js";
import { enterPhoneMatchDisplay } from "../core/phoneMatchSession.js";
import { DEFAULT_SPEED_ID, SPEED_PRESETS } from "../core/gameSpeed.js";
import {
    DEFAULT_WATER_MODE,
    PLAYER_COUNTS,
    SKIRMISH_BIOMES,
    getMapSizeForPlayers,
    normalizeMapLayout,
    normalizeSeed,
    normalizeWaterMode,
    randomSeed
} from "../mapgen/index.js";
import { generateInBackground } from "../mapgen/generateInBackground.js";
import { RANDOM_MAP_ID, loadHandmadeMapData } from "../map/mapPool.js";
import { formatUserRefusal } from "../core/formatEnvelope.js";
import { deleteMatchSlot, listSaveMetas, loadMatchSlot } from "../core/saveStore.js";
import { deleteReplay, keepReplay, listReplays, loadReplay } from "../core/replayStore.js";
import { replayLaunch } from "../game/matchReplay.js";
import { SaveLoadDialog } from "../ui/SaveLoadDialog.js";
import { hasSea, matchClimate, matchFactions } from "../data/matchArt.js";
import { HttpLobbyTransport, InMemoryLobbyTransport, LobbyClient } from "../net/LobbyClient.js";
import { LobbyUI } from "../net/LobbyUI.js";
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

    /** How the screen comes in (`bringIn` in menuArrival.js), or null when it is just there. */
    get arrival() {
        return null;
    }

    /** A choice in a menu that is drawn on the canvas, whose buttons the page doesn't hear. */
    choose(name, params) {
        this.services.audio?.click();
        this.go(name, params);
    }

    go(name, params) {
        this.manager.change(name, params).catch((error) => {
            log.error(`Scene change to ${name} failed:`, error);
        });
    }

    /** Load a campaign mission, after the scenes that lead to it (CM18). */
    startMission(launch) {
        const { campaignId, missionNumber } = launch.campaign;
        const seen = loadSeenCutscenes();
        this.go(SCENES.CUTSCENE, {
            ids: cutscenesBefore(campaignId, missionNumber, (id) => seen.has(id)),
            next: { scene: SCENES.LOADING, params: launch }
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
        if (!this.arrival) return;
        this.stopArrival = bringIn(this.screen.root, () => this.screen.getArrivalParts(), {
            sound: this.services.audio,
            scene: this.screen.backdrop.ready,
            ...this.arrival
        });
    }

    resize() {
        if (this.screen) this.screen.resize();
    }

    exit() {
        this.stopArrival?.();
        if (this.screen) {
            this.screen.destroy();
            this.screen = null;
        }
    }
}

/** A moment of the scene alone, and the menu doesn't wait for a slow video. */
const SUB_MENU_ARRIVAL = Object.freeze({ patience: 500, lead: 250 });

export class MainMenuScene extends ScreenScene {
    get arrival() {
        return { patience: VIDEO_PATIENCE_MS, lead: 900, ask: 6000 };
    }

    enter(params) {
        super.enter(params);
        // Skirmish setup is the likeliest next screen
        const { screen } = this;
        screen.backdrop.ready.then(() => {
            if (this.screen === screen) warmScene("valley");
        });
    }

    createScreen() {
        const app = this.services.application;
        this.settingsOverlay = null;
        this.loadDialog = null;
        this.lobbyOverlay = null;
        this.disposed = false;
        const seen = loadSeenCutscenes();
        const menu = new MainMenu(app, app.layers.ui, () => this.go(SCENES.SETUP), {
            campaignEnabled: true,
            onCampaign: () => this.go(SCENES.CAMPAIGN),
            onTutorial: () => {
                enterPhoneMatchDisplay();
                this.go(SCENES.LOADING, tutorialLaunch(this.services.gameData?.rules?.startingResources));
            },
            onContinue: async () => {
                enterPhoneMatchDisplay();
                let record;
                try {
                    record = await loadMatchSlot();
                } catch (error) {
                    // A damaged newest save must not look like a dead button: say so, with the older ones to choose from
                    if (this.disposed) return;
                    this.openLoadDialog(menu);
                    this.loadDialog?.setStatus(formatUserRefusal(error), true);
                    return;
                }
                if (!record?.payload || this.disposed) return;
                this.go(SCENES.LOADING, {
                    savedMatch: record.payload,
                    biome: record.biome,
                    playerFaction: record.faction,
                    mapName: record.mapName
                });
            },
            onLoad: (trigger) => this.openLoadDialog(menu, trigger),
            onReplays: (trigger) => this.openReplayDialog(trigger),
            onStory: seen.size === 0 ? null : (trigger) => {
                this.storyDialog ??= openStoryScenes({
                    seen,
                    trigger,
                    onWatch: (id) => this.go(SCENES.CUTSCENE, { ids: [id] }),
                    onClose: () => { this.storyDialog = null; }
                });
            },
            onMultiplayer: () => this.openLobbyOverlay(menu),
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
        const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
        if (params?.get("debug") === "lobby") {
            this.openLobbyOverlay(menu);
        }
        return menu;
    }

    openLobbyOverlay() {
        if (this.lobbyOverlay) return;
        const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
        const serverUrl = params?.get("lobbyServer");
        const transport = serverUrl ? new HttpLobbyTransport(serverUrl) : new InMemoryLobbyTransport();
        const client = new LobbyClient({ transport });
        this.lobbyOverlay = new LobbyUI(document.body, {
            client,
            onClose: () => {
                if (this.lobbyOverlay) {
                    this.lobbyOverlay.destroy();
                    this.lobbyOverlay = null;
                }
            }
        });
    }

    openReplayDialog(trigger = null) {
        if (this.loadDialog?.isOpen()) return;
        this.loadDialog = new SaveLoadDialog({
            mode: "replay",
            trigger,
            listSlots: () => listReplays(),
            onLoadSlot: async (id) => {
                const replay = await loadReplay(id);
                if (!replay) throw new Error("This replay is no longer on this computer.");
                if (this.disposed) return;
                this.loadDialog?.close();
                this.loadDialog = null;
                this.go(SCENES.LOADING, replayLaunch(replay));
            },
            onDeleteSlot: (id) => deleteReplay(id),
            onClose: () => {
                this.loadDialog = null;
            }
        });
        this.loadDialog.open();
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
        this.storyDialog?.close();
        if (this.loadDialog) {
            this.loadDialog.destroy();
            this.loadDialog = null;
        }
        if (this.lobbyOverlay) {
            this.lobbyOverlay.destroy();
            this.lobbyOverlay = null;
        }
        if (this.settingsOverlay) {
            this.settingsOverlay.destroy();
            this.settingsOverlay = null;
        }
        super.exit();
    }
}

export class CampaignScene extends ScreenScene {
    get arrival() {
        return SUB_MENU_ARRIVAL;
    }

    createScreen(params = {}) {
        this.disposed = false;
        const progress = loadCampaignProgress();
        const rules = this.services.gameData?.rules || null;
        return new CampaignScreen(progress, {
            initialCampaignId: params?.selectedCampaignId || null,
            initialMissionNumber: params?.selectedMissionNumber || null,
            onBack: () => this.go(SCENES.MENU),
            onDifficultyChange: ({ campaignId, difficulty }) => {
                setCampaignDifficulty({ campaignId, difficulty });
            },
            onContinue: async ({ campaignId, difficulty }) => {
                enterPhoneMatchDisplay();
                const launch = await loadCampaignContinue({ campaignId, difficulty, rules });
                if (this.disposed) return;
                // In the middle of a mission its story has been told
                if (launch.campaign.mode === "continue") this.go(SCENES.LOADING, launch);
                else this.startMission(launch);
            },
            onStartMission: async ({ campaignId, missionNumber, difficulty }) => {
                enterPhoneMatchDisplay();
                const launch = await loadCampaignMissionStart({ campaignId, missionNumber, difficulty, rules });
                if (!this.disposed) this.startMission(launch);
            }
        });
    }

    exit() {
        this.disposed = true;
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
            factions: this.services.gameData?.factions,
            onPlay: (mapData, choice) => {
                this.services.mapBiome = mapData.biome;
                this.go(SCENES.LOADING, buildEditorLaunchParams(mapData, choice, {
                    baseStartingResources: this.services.gameData?.rules?.startingResources
                }));
            },
            onBack: () => this.go(SCENES.MENU)
        });
    }
}

export class SkirmishSetupScene extends ScreenScene {
    get arrival() {
        return SUB_MENU_ARRIVAL;
    }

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
                skirmishMode: this.services.skirmishMode,
                acrossWaterKind: this.services.acrossWaterKind,
                seed: this.services.mapSeed,
                biome: this.services.mapBiome,
                waterMode: this.services.waterMode ?? DEFAULT_WATER_MODE,
                mapLayout: this.services.mapLayout,
                speedId: this.services.speedId,
                christmas: Boolean(this.services.christmas)
            });
        }
    }

    syncServiceFields(setup) {
        this.services.skirmishSetup = setup;
        this.services.skirmishMode = normalizeSkirmishMode(setup.skirmishMode);
        this.services.acrossWaterKind = normalizeAcrossWaterKind(setup.acrossWaterKind);
        this.services.mapSeed = setup.seed;
        this.services.mapBiome = setup.biome;
        this.services.waterMode = normalizeWaterMode(setup.waterMode);
        this.services.mapLayout = normalizeMapLayout(setup.mapLayout);
        this.services.speedId = setup.speedId;
        this.services.christmas = Boolean(setup.christmas);
        this.services.playerCount = setup.slots.filter((s) => s.type !== "open").length;
    }

    createScreen() {
        this.ensureDefaults();
        const setup = this.services.skirmishSetup;
        const mapSizes = this.services.gameData?.rules?.mapSizes || [];
        const acrossTheWaterMapSizes = this.services.gameData?.rules?.acrossTheWater?.mapSizes
            || FALLBACK_ACROSS_WATER_MAP_SIZES;
        return new SkirmishSetupScreen(setup, {
            factions: this.services.gameData?.factions,
            mapSizes,
            acrossTheWaterMapSizes,
            onChange: (next) => this.syncServiceFields(next),
            onStart: (next) => {
                enterPhoneMatchDisplay();
                this.syncServiceFields(next);
                const launch = buildMatchLaunchParams(next, {
                    mapSizes,
                    acrossTheWaterMapSizes,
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

function mapHasSea({ mapData, savedMatch, carryOver }) {
    const saved = savedMatch && JSON.parse(savedMatch).tileMap;
    let map = saved ? TileMap.fromJSON(saved) : mapData;
    if (!map && carryOver) {
        try {
            const parsedCarry = typeof carryOver === "string"
                ? deserializeCampaignCarryOver(carryOver).carryOver
                : (carryOver.carryOver ?? carryOver);
            if (parsedCarry?.ground?.tileMap) {
                map = TileMap.fromJSON(parsedCarry.ground.tileMap);
            }
        } catch {
            map = null;
        }
    }
    return Boolean(map) && hasSea(mapDataToTileGrid(map));
}

let nextLoadGeneration = 0;

/**
 * Loading: loads the art of the sides in the match and generates the skirmish
 * map from the chosen seed on a worker thread (M04, LM01), then enters the game.
 */
export class LoadingScene extends ScreenScene {
    /** At once: loading already takes long enough. */
    get arrival() {
        return {};
    }

    createScreen(params = {}) {
        return new LoadingScreen(params, {
            onCancel: () => this.cancelLoad()
        });
    }

    isStale(token) {
        return this.cancelled || !this.screen || token !== this.loadToken;
    }

    enter(params = {}) {
        this.cancelled = false;
        this.started = false;
        this.loadToken = ++nextLoadGeneration;
        super.enter(params);
    }

    cancelLoad() {
        if (this.cancelled) return;
        this.cancelled = true;
        this.loadToken = ++nextLoadGeneration;
        if (this.params?.campaign) {
            this.go(SCENES.CAMPAIGN, {
                selectedCampaignId: this.params.campaign.campaignId,
                selectedMissionNumber: this.params.campaign.missionNumber
            });
            return;
        }
        this.go(this.params?.fromEditor ? SCENES.EDITOR : SCENES.SETUP);
    }

    retryLoad() {
        if (!this.screen) return;
        this.cancelled = false;
        this.loadToken = ++nextLoadGeneration;
        this.screen.clearError?.();
        this.load();
    }

    exit() {
        this.cancelled = true;
        this.loadToken = ++nextLoadGeneration;
        super.exit();
    }

    update() {
        if (this.started) return;
        this.started = true;
        this.load();
    }

    /** Load the art this match can show, and free the last match's. */
    async loadArt(sea, params = this.params) {
        const { textureAtlasManager, gameData } = this.services;
        return textureAtlasManager.loadOnlySprites(textureAtlasManager.getMatchSpriteIds({
            factions: matchFactions(this.params),
            defs: [...gameData.getAvailableUnits(), ...gameData.getAvailableBuildings()],
            climate: matchClimate(params),
            mission: params.mission,
            sea
        }));
    }

    failLoad(token, title, detail) {
        if (this.isStale(token)) return;
        this.screen.showError?.(title, detail, {
            onRetry: () => this.retryLoad(),
            onMainMenu: () => this.go(SCENES.MENU)
        });
    }

    async load() {
        const token = this.loadToken;
        const progress = { art: 0, map: 0, extraArt: 1 };
        const report = (statusText) => {
            if (!this.isStale(token)) {
                this.screen.setProgress(combineLoadProgress(progress), statusText);
            }
        };
        report("Loading battlefield art...");

        let artFailed = null;
        // While the map is made, load what every map needs. Ships and docks follow if it has a sea.
        const art = this.loadArt(false)
            .then(() => {
                progress.art = 1;
                report("Battlefield art loaded");
            })
            .catch((error) => {
                artFailed = error;
                log.error("Battlefield art load failed:", error);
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
                if (!nextParams.mission && savedParams.mission) nextParams.mission = savedParams.mission;
                if (!nextParams.skirmishMode && savedParams.skirmishMode) nextParams.skirmishMode = savedParams.skirmishMode;
                if (!nextParams.acrossWaterKind && savedParams.acrossWaterKind) nextParams.acrossWaterKind = savedParams.acrossWaterKind;
                if (!nextParams.campaign && savedParams.campaign) nextParams.campaign = savedParams.campaign;
                if (!nextParams.mission && savedParams.mission) nextParams.mission = savedParams.mission;
                if (!this.isStale(token) && savedParams.mapName) {
                    this.screen.setSubtitle(`Restoring ${savedParams.mapName}...`);
                }
            } catch (error) {
                log.error("Could not parse saved match metadata:", error);
                await art;
                this.failLoad(token, "Could not restore saved match", error?.message || "The save data appears corrupted.");
                return;
            }
            progress.map = 1;
        } else if (!nextParams.christmas && !nextParams.mapData && !nextParams.carryOver) {
            const missionMap = nextParams.mission ? buildStartingMap(nextParams.mission) : null;
            nextParams.mapIsMade = !missionMap; // so a replay can make it again
            if (missionMap) {
                nextParams.mapData = missionMap;
                nextParams.biome = missionMap.biome;
                nextParams.seed = missionMap.metadata.seed;
                progress.map = 1;
                report("Map loaded");
            } else if (nextParams.mapId && nextParams.mapId !== RANDOM_MAP_ID) {
                try {
                    nextParams.mapData = loadHandmadeMapData(nextParams.mapId);
                    nextParams.biome = nextParams.mapData.biome;
                } catch (error) {
                    log.error("Hand-made map load failed:", error);
                    await art;
                    this.failLoad(token, "Could not load map", `Failed to load "${nextParams.mapId}": ${error?.message || "unknown error"}.`);
                    return;
                }
                progress.map = 1;
                report("Map loaded");
            } else {
                const seed = normalizeSeed(nextParams.seed ?? this.services.mapSeed);
                const playerCount = nextParams.playerCount ?? 2;
                const mapPlayerCount = nextParams.mapPlayerCount ?? (PLAYER_COUNTS.find((n) => playerCount <= n) ?? 8);
                const biome = nextParams.biome ?? "temperate";
                const waterMode = normalizeWaterMode(nextParams.waterMode ?? this.services.waterMode);
                if (!nextParams.tutorial && !nextParams.campaign) {
                    this.services.mapSeed = seed;
                    this.services.waterMode = waterMode;
                }
                nextParams.seed = seed;
                nextParams.biome = biome;
                nextParams.waterMode = waterMode;
                // Missions and the tutorial are written for the mirrored land
                const mapLayout = nextParams.tutorial || nextParams.campaign
                    ? "mirrored"
                    : normalizeMapLayout(nextParams.mapLayout ?? this.services.mapLayout);
                nextParams.mapLayout = mapLayout;
                nextParams.playerCount = playerCount;
                nextParams.mapPlayerCount = mapPlayerCount;
                const isAcrossWater = normalizeSkirmishMode(nextParams.skirmishMode) === "across-the-water";
                const acrossWaterKind = isAcrossWater
                    ? normalizeAcrossWaterKind(nextParams.acrossWaterKind)
                    : undefined;
                nextParams.skirmishMode = isAcrossWater ? "across-the-water" : "normal";
                nextParams.acrossWaterKind = acrossWaterKind ?? null;
                try {
                    const sizeTable = isAcrossWater
                        ? (this.services.gameData?.rules?.acrossTheWater?.mapSizes || FALLBACK_ACROSS_WATER_MAP_SIZES)
                        : this.services.gameData.rules.mapSizes;
                    const size = nextParams.campaign
                        ? { width: FIRST_CAMPAIGN_MAP_SIZE, height: FIRST_CAMPAIGN_MAP_SIZE }
                        : getMapSizeForPlayers(mapPlayerCount, sizeTable, nextParams.mapSize?.width);
                    const genOptions = { ...size, seed, biome, waterMode, layout: mapLayout };
                    if (isAcrossWater) {
                        genOptions.acrossWaterKind = acrossWaterKind;
                        if (Array.isArray(nextParams.alliances)) {
                            genOptions.alliances = nextParams.alliances;
                        }
                    }
                    nextParams.mapData = await generateInBackground(mapPlayerCount, genOptions, (done) => {
                        progress.map = done;
                        report(`Generating battlefield: ${Math.round(done * 100)}%`);
                    });
                } catch (error) {
                    log.error("Map generation failed:", error);
                    await art;
                    this.failLoad(token, "Map generation failed", error?.message || "The battlefield generator encountered an error.");
                    return;
                }
                progress.map = 1;
                report("Battlefield ready");
            }
        } else {
            progress.map = 1;
        }

        await art;
        if (this.isStale(token)) return;
        if (artFailed) {
            this.failLoad(token, "Could not load battlefield art", artFailed?.message || "Required sprite assets failed to load.");
            return;
        }
        if (!nextParams.christmas && !nextParams.savedMatch && !nextParams.mapData && !nextParams.carryOver) {
            this.failLoad(token, "Map data unavailable", "No valid map data was produced for this match.");
            return;
        }

        // The player may have left in the meantime. The climate of a hand-made map is only known now.
        const sea = mapHasSea(nextParams);
        const savedMission = Boolean(nextParams.mission && !this.params.mission); // a save brings its own props and people
        if (sea || savedMission || matchClimate(nextParams) !== matchClimate(this.params)) {
            progress.extraArt = 0;
            report("Loading naval & climate art...");
            try {
                await this.loadArt(sea, nextParams);
            } catch (error) {
                log.error("Naval & climate art load failed:", error);
                this.failLoad(token, "Could not load naval & climate art", error?.message || "Additional sprite assets failed to load.");
                return;
            }
            progress.extraArt = 1;
        }
        if (this.isStale(token)) return;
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

    /** What a campaign mission led to is told before its results. */
    enter(params = {}) {
        const { campaign, outcome, storyTold } = params;
        const ids = campaign && !storyTold ? cutscenesAfter(campaign.campaignId, campaign.missionNumber, outcome) : [];
        if (ids.length === 0) {
            super.enter(params);
            return;
        }
        this.go(SCENES.CUTSCENE, { ids, next: { scene: SCENES.RESULTS, params: { ...params, storyTold: true } } });
    }

    createScreen(params) {
        if (params?.campaign) {
            const { campaignId, missionNumber } = params.campaign;
            const rules = this.services.gameData?.rules || null;
            let restartDifficulty = normalizeCampaignDifficulty(params.campaign.difficulty || "normal");
            return new ResultsScreen(params, {
                onCampaign: () => this.choose(SCENES.CAMPAIGN, { selectedCampaignId: campaignId }),
                onDifficultyChange: (nextDifficulty) => {
                    restartDifficulty = normalizeCampaignDifficulty(nextDifficulty);
                    setCampaignDifficulty({ campaignId, difficulty: restartDifficulty });
                },
                onPlayAgain: async () => {
                    this.services.audio?.click();
                    if (params.outcome === "lost") {
                        const launch = await loadCampaignMissionStart({
                            campaignId,
                            missionNumber,
                            difficulty: restartDifficulty,
                            rules
                        });
                        this.go(SCENES.LOADING, launch);
                        return;
                    }
                    if (params.outcome === "won" && missionNumber < 4) {
                        const launch = await loadCampaignMissionStart({
                            campaignId,
                            missionNumber: missionNumber + 1,
                            rules
                        });
                        this.startMission(launch);
                        return;
                    }
                    this.go(SCENES.CAMPAIGN, { selectedCampaignId: getNextCampaignId(campaignId) || campaignId });
                },
                onMainMenu: () => this.choose(SCENES.MENU),
                onKeepReplay: keepReplay
            });
        }
        return new ResultsScreen(params, {
            onKeepReplay: keepReplay,
            onPlayAgain: () => this.choose(SCENES.SETUP),
            onMainMenu: () => this.choose(SCENES.MENU)
        });
    }
}
