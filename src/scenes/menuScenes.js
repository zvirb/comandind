import { MainMenu } from "../ui/MainMenu.js";
import { MenuScreen } from "../ui/MenuScreen.js";
import { SCENES } from "../core/SceneManager.js";
import { DEFAULT_SPEED_ID, getSpeedPreset, nextSpeedPreset, SPEED_PRESETS } from "../core/gameSpeed.js";
import {
    BIOME_LABELS,
    PLAYER_COUNTS,
    SKIRMISH_BIOMES,
    getMapSizeForPlayers,
    normalizeSeed,
    randomSeed
} from "../mapgen/index.js";
import { generateInBackground } from "../mapgen/generateInBackground.js";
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
        return new MainMenu(app, app.layers.ui, () => this.go(SCENES.SETUP));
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
    }

    refresh() {
        this.screen.destroy();
        this.screen = this.createScreen();
        this.screen.show();
    }

    rerollSeed() {
        this.services.mapSeed = randomSeed();
        this.refresh();
    }

    cycleBiome() {
        const idx = SKIRMISH_BIOMES.indexOf(this.services.mapBiome);
        this.services.mapBiome = SKIRMISH_BIOMES[(idx + 1) % SKIRMISH_BIOMES.length];
        this.refresh();
    }

    cyclePlayers() {
        const idx = PLAYER_COUNTS.indexOf(this.services.playerCount);
        this.services.playerCount = PLAYER_COUNTS[(idx + 1) % PLAYER_COUNTS.length];
        this.refresh();
    }

    cycleSpeed() {
        this.services.speedId = nextSpeedPreset(this.services.speedId).id;
        this.refresh();
    }

    toggleChristmas() {
        this.services.christmas = !this.services.christmas;
        this.refresh();
    }

    createScreen() {
        this.ensureDefaults();
        const app = this.services.application;
        const christmas = Boolean(this.services.christmas);
        const seed = normalizeSeed(this.services.mapSeed);
        const biome = this.services.mapBiome;
        const playerCount = this.services.playerCount;
        const speedPreset = getSpeedPreset(this.services.speedId);
        const size = getMapSizeForPlayers(playerCount, this.services.gameData.rules.mapSizes);
        return new MenuScreen(app, app.layers.ui, {
            title: "Skirmish Setup",
            subtitle: christmas
                ? `Santa, kangaroos, utes and three minutes to grab the presents.  |  Speed: ${speedPreset.label}`
                : `Seed: ${seed}  |  ${BIOME_LABELS[biome]}  |  ${playerCount}P (${size.width}x${size.height})  |  Speed: ${speedPreset.label}`,
            items: [
                {
                    label: "Start",
                    onSelect: () => this.go(SCENES.LOADING, {
                        mode: "skirmish",
                        christmas,
                        seed,
                        biome,
                        playerCount,
                        speedId: speedPreset.id,
                        speed: speedPreset.multiplier
                    })
                },
                { label: "New Seed", onSelect: () => this.rerollSeed() },
                { label: `Biome: ${BIOME_LABELS[biome]}`, onSelect: () => this.cycleBiome() },
                { label: `Players: ${playerCount}`, onSelect: () => this.cyclePlayers() },
                { label: `Speed: ${speedPreset.label}`, onSelect: () => this.cycleSpeed() },
                { label: `Aussie Xmas: ${christmas ? "On" : "Off"}`, onSelect: () => this.toggleChristmas() },
                { label: "Back", onSelect: () => this.go(SCENES.MENU) }
            ]
        });
    }
}

/**
 * Loading: loads sprite atlases and generates the skirmish map from the
 * chosen seed on a worker thread (M04, LM01), then enters the game.
 */
export class LoadingScene extends ScreenScene {
    createScreen(params = {}) {
        const app = this.services.application;
        const seedNote = params.seed !== undefined ? ` (Seed ${normalizeSeed(params.seed)})` : "";
        return new MenuScreen(app, app.layers.ui, {
            title: "Loading",
            subtitle: `Preparing the battlefield...${seedNote}`
        });
    }

    enter(params = {}) {
        super.enter(params);
        this.started = false;
    }

    update() {
        if (this.started) return;
        this.started = true;
        this.load();
    }

    async load() {
        await this.services.textureAtlasManager.loadSprites();
        // The player may have left while the images were loading
        if (!this.screen) return;

        const nextParams = { ...this.params };
        if (!nextParams.christmas) {
            const seed = normalizeSeed(nextParams.seed ?? this.services.mapSeed);
            const playerCount = nextParams.playerCount ?? 2;
            const biome = nextParams.biome ?? "temperate";
            this.services.mapSeed = seed;
            nextParams.seed = seed;
            nextParams.biome = biome;
            nextParams.playerCount = playerCount;
            try {
                const size = getMapSizeForPlayers(playerCount, this.services.gameData.rules.mapSizes);
                nextParams.mapData = await generateInBackground(playerCount, { ...size, seed, biome }, (done) => {
                    if (this.screen) this.screen.setSubtitle(`Building the battlefield: ${Math.round(done * 100)}%`);
                });
            } catch (error) {
                log.error("Map generation failed:", error);
                nextParams.mapData = null;
            }
        }

        if (this.screen) this.go(SCENES.GAME, nextParams);
    }
}

export class ResultsScene extends ScreenScene {
    createScreen(params) {
        const app = this.services.application;
        const outcome = params.outcome || "ended";
        const seconds = Math.round((params.durationMs || 0) / 1000);
        const seedNote = params.seed !== undefined ? ` | Seed: ${params.seed}` : "";
        return new MenuScreen(app, app.layers.ui, {
            title: params.title || "Match Over",
            subtitle: params.subtitle || `Result: ${outcome} | Time: ${seconds}s${seedNote}`,
            items: [
                { label: "Play Again", onSelect: () => this.go(SCENES.SETUP) },
                { label: "Main Menu", onSelect: () => this.go(SCENES.MENU) }
            ]
        });
    }
}
