import { MainMenu } from "../ui/MainMenu.js";
import { MenuScreen } from "../ui/MenuScreen.js";
import { SCENES } from "../core/SceneManager.js";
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
    toggleChristmas() {
        this.services.christmas = !this.services.christmas;
        this.screen.destroy();
        this.screen = this.createScreen();
        this.screen.show();
    }

    createScreen() {
        const app = this.services.application;
        const christmas = Boolean(this.services.christmas);
        return new MenuScreen(app, app.layers.ui, {
            title: "Skirmish Setup",
            subtitle: christmas
                ? "Santa, kangaroos, utes and three minutes to grab the presents."
                : "Map, players and options arrive with the game-mode jobs.",
            items: [
                { label: "Start", onSelect: () => this.go(SCENES.LOADING, { mode: "skirmish", christmas }) },
                { label: `Aussie Xmas: ${christmas ? "On" : "Off"}`, onSelect: () => this.toggleChristmas() },
                { label: "Back", onSelect: () => this.go(SCENES.MENU) }
            ]
        });
    }
}

/**
 * Loading: shows a loading screen while the sprite atlases load, then enters
 * the game with the setup params. Map loading hooks in here later (M04).
 */
export class LoadingScene extends ScreenScene {
    createScreen() {
        const app = this.services.application;
        return new MenuScreen(app, app.layers.ui, {
            title: "Loading",
            subtitle: "Preparing the battlefield..."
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
        if (this.screen) this.go(SCENES.GAME, this.params);
    }
}

export class ResultsScene extends ScreenScene {
    createScreen(params) {
        const app = this.services.application;
        const outcome = params.outcome || "ended";
        const seconds = Math.round((params.durationMs || 0) / 1000);
        return new MenuScreen(app, app.layers.ui, {
            title: params.title || "Match Over",
            subtitle: params.subtitle || `Result: ${outcome} | Time: ${seconds}s`,
            items: [
                { label: "Play Again", onSelect: () => this.go(SCENES.SETUP) },
                { label: "Main Menu", onSelect: () => this.go(SCENES.MENU) }
            ]
        });
    }
}
