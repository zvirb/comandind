import { chooseCutsceneForm } from "../campaign/cutsceneTiming.js";
import { getCutscene } from "../campaign/cutscenes.js";
import { markCutsceneSeen } from "../campaign/seenCutscenes.js";
import { SCENES } from "../core/SceneManager.js";
import { getDeviceLayout } from "../core/deviceProfile.js";
import { CutscenePlayer } from "../ui/CutscenePlayer.js";
import { menusStandStill } from "../ui/kit/menuArrival.js";
import { loadSettings, saveSettings } from "../ui/settingsStore.js";
import { log } from "../utils/logger.js";

/** Videos or pictures for this player, now. */
export function cutsceneFormFor(settings, win = window) {
    return chooseCutsceneForm({
        mode: settings.display.cutscenes,
        layout: getDeviceLayout(win),
        width: win.innerWidth,
        height: win.innerHeight,
        memoryGb: win.navigator.deviceMemory,
        saveData: Boolean(win.navigator.connection?.saveData)
    });
}

/**
 * Plays story scenes one after another, then goes on to where the player was
 * going: `{ ids: ["un-1-before"], next: { scene: SCENES.LOADING, params } }`.
 */
export class CutsceneScene {
    constructor(manager, services) {
        this.manager = manager;
        this.services = services;
        this.player = null;
        this.left = false;
    }

    enter({ ids = [], next = { scene: SCENES.MENU } } = {}) {
        this.ids = [...ids];
        this.goal = next;
        this.services.audio?.setMood("calm", { next: ["menu"] });
        this.playNext();
    }

    /** The mixer's voice, as the player wants it. */
    createVoice() {
        const { audio } = this.services;
        const chronicle = audio?.chronicle;
        if (!chronicle) return undefined;
        return {
            audible: () => audio.isAudible(),
            seconds: (id) => chronicle.clipSeconds(id),
            play: (id, offset) => chronicle.playClip(id, offset),
            stop: () => {
                chronicle.stopVoice();
                chronicle.stopFoley();
            },
            foley: (id) => chronicle.playFoley(id, { volume: 0.4 }),
            release: () => chronicle.releaseBuffers()
        };
    }

    playNext() {
        this.player?.destroy();
        this.player = null;
        if (this.left) return;
        const scene = getCutscene(this.ids.shift());
        if (!scene) {
            this.manager.change(this.goal.scene, this.goal.params).catch((error) => log.error("Leaving the story scene failed:", error));
            return;
        }
        const settings = loadSettings();
        this.player = new CutscenePlayer(scene, {
            form: cutsceneFormFor(settings),
            still: menusStandStill(),
            captions: settings.display.cutsceneText,
            voice: this.createVoice(),
            onCaptions: (on) => {
                const latest = loadSettings();
                latest.display.cutsceneText = on;
                saveSettings(latest);
            },
            onDone: () => this.playNext()
        });
        markCutsceneSeen(scene.id);
        this.player.show().catch((error) => {
            // A story that can't be shown must not keep anybody from the mission
            log.error(`Story scene ${scene.id} failed:`, error);
            this.playNext();
        });
    }

    resize() {
        this.player?.resize();
    }

    exit() {
        this.left = true;
        this.player?.destroy();
        this.player = null;
    }
}
