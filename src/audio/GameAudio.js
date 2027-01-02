/**
 * Everything the game plays (AU02, AU03, AU06, AU07): effects and music are
 * made in the browser when the game starts, so there are no sound files. Every
 * call is safe where there is no sound, as in the tests.
 */

import { Howler } from "howler";
import { chordOf } from "../core/keyMap.js";
import { loadSettings, saveSettings } from "../ui/settingsStore.js";
import { AUDIO_BUSES, MIN_WEAPON_RETRIGGER_MS } from "./audioSettings.js";
import { AudioEngine } from "./AudioEngine.js";
import { TakesSound } from "./TakesSound.js";
import { MusicPlayer } from "./music/MusicPlayer.js";
import { AnimalSoundBank } from "./AnimalSoundBank.js";
import { ANIMAL_SPECIES_META, hearAnimal, pitchForAnimal, resolveAnimalSound } from "./animalSoundCatalog.js";
import { AnnouncerVoice } from "./AnnouncerVoice.js";
import { ANNOUNCER_LINES, resolveAnnouncerId } from "./announcerCatalog.js";
import { ChronicleAudio } from "./ChronicleAudio.js";
import { hearFrom, priorityOf } from "./soundRules.js";
import { SOUND_EFFECTS } from "./synth/effects.js";
import { SoundMaker } from "./synth/SoundMaker.js";
import { createLimiter } from "./synth/webAudio.js";
import { log } from "../utils/logger.js";

/** Buttons sound a little different for each side (DS18). */
const CLICKS = Object.freeze({ factionA: "ui-click-a", factionB: "ui-click-b", factionC: "ui-click-c" });
const CLICKABLE = "button, [role=button], [role=tab], [role=option], [role=switch], input[type=checkbox], summary";
/** How long a shot may wait for the one before it, when many guns fire at once. */
const MAX_ROLL_MS = 260;
const ALERT_DUCK_MS = 1600;
const MUSIC_FADE_SECONDS = 0.15;

/** Howler has one output for the whole page, so the limiter goes in once. */
let limited = null;
function limitOutput(howler) {
    if (limited === howler.ctx) return;
    limited = howler.ctx;
    const { input, output } = createLimiter(howler.ctx);
    howler.masterGain.disconnect();
    howler.masterGain.connect(input);
    output.connect(howler.ctx.destination);
}

/** The buttons of a page that is typed into keep their letters. */
export function isTyping(target) {
    return Boolean(target?.isContentEditable || target?.matches?.("input:not([type=checkbox]):not([type=range]), textarea, select"));
}

export class GameAudio {
    constructor({ howler = Howler, maker = null, storage, now = () => performance.now(), seed = Date.now() } = {}) {
        Object.assign(this, { storage, now });
        howler.autoSuspend = false; // our sounds are not Howler's own, so it would think that nothing plays
        this.engine = new AudioEngine({ howler, storage, settings: loadSettings(storage).sound });
        this.context = howler.ctx ?? null;
        this.output = howler.masterGain ?? null;
        this.maker = maker;
        this.seed = seed;
        this.music = null;
        this.animals = null;
        this.announcer = null;
        this.chronicle = null;
        this.view = null; // () => the part of the map on the screen
        this.faction = null;
        this.freeAt = new Map(); // id -> when it may start again
        this.listeners = [];
        this.duckTimer = null;
        this.alarmUntil = -Infinity;
        this.muteKeyTaken = () => false;
        /** Kept once the sounds of the menus are there, at once where there is no sound. */
        this.buttonsMade = Promise.resolve();
    }

    /** Have all effects made and listen for the first click, before which browsers allow no sound. */
    start(target = window) {
        this.listen(target);
        if (!this.context || !this.output) return Promise.resolve();
        limitOutput({ ctx: this.context, masterGain: this.output });
        this.maker ??= new SoundMaker();
        const make = (jobs) => this.maker.make(jobs);
        const bus = this.context.createGain();
        bus.gain.value = 0;
        bus.connect(this.output);
        const fade = (level) => bus.gain.setTargetAtTime(level, this.context.currentTime, MUSIC_FADE_SECONDS);
        this.engine.register("music", { bus: "music", loop: true, howl: { volume: fade } });
        this.animals = new AnimalSoundBank({ context: this.context, destination: this.output, engine: this.engine });
        const syncDuck = () => {
            const announcerActive = Boolean(this.announcer?.current);
            const chronicleActive = Boolean(this.chronicle?.activeVoice);
            const p0Active = this.announcer?.current?.priority === 0;
            const alarmActive = this.now() < this.alarmUntil;
            this.engine.setDucking({
                voiceActive: announcerActive || chronicleActive,
                alertActive: Boolean(p0Active || alarmActive)
            });
        };
        const fetchIfDecodable = typeof this.context.decodeAudioData === "function" && typeof fetch === "function"
            ? fetch.bind(globalThis)
            : null;
        this.announcer = new AnnouncerVoice({
            context: this.context,
            destination: this.output,
            engine: this.engine,
            now: this.now,
            fetchImpl: fetchIfDecodable,
            onDuckChange: syncDuck
        });
        this.chronicle = new ChronicleAudio({
            context: this.context,
            destination: this.output,
            engine: this.engine,
            fetchImpl: fetchIfDecodable,
            onDuckChange: syncDuck
        });
        this.engine.syncAllGains();
        this.music = new MusicPlayer({ context: this.context, destination: bus, make, seed: this.seed });
        let made;
        this.buttonsMade = new Promise((resolve) => { made = resolve; });
        return this.makeEffects(make, made)
            .then(() => {
                if (!this.destroyed) this.announcer?.preloadAll?.();
            })
            .catch((error) => log.error("Sound effects could not be made:", error));
    }

    /**
     * What menus need comes first, in one order, so it is there when the first
     * menu comes in. The rest follows in small orders, so the music of the menu
     * doesn't wait for every explosion.
     */
    async makeEffects(make, onButtonsMade) {
        const ids = Object.keys(SOUND_EFFECTS);
        const isMenu = (id) => /^ui-(click|menu)-/.test(id);
        const rest = ids.filter((id) => !isMenu(id)).sort((a, b) => (SOUND_EFFECTS[b].bus === "ui") - (SOUND_EFFECTS[a].bus === "ui"));
        for (const order of [ids.filter(isMenu), ...rest.map((id) => [id])]) {
            const jobs = order.flatMap((id) => Array.from({ length: SOUND_EFFECTS[id].versions }, (_, version) => ({ key: `${id} ${version}`, effect: id, version })));
            const takes = await make(jobs);
            if (this.destroyed) return;
            for (const id of order) {
                const { bus, volume, versions } = SOUND_EFFECTS[id];
                const sounds = Array.from({ length: versions }, (_, version) => takes.get(`${id} ${version}`));
                this.engine.register(id, { bus, volume, howl: new TakesSound(this.context, this.output, sounds) });
            }
            onButtonsMade();
        }
    }

    listen(target) {
        const on = (type, handler) => {
            target.addEventListener(type, handler, true);
            this.listeners.push(() => target.removeEventListener(type, handler, true));
        };
        const unlock = () => this.engine.unlock();
        on("pointerdown", unlock);
        on("keydown", (event) => {
            unlock();
            this.onKeyDown(event);
        });
        on("click", ({ target: node }) => {
            const control = node?.closest?.(CLICKABLE);
            if (!control || control.disabled || control.getAttribute("aria-disabled") === "true") return;
            if (control.matches("[role=tab]")) this.play("ui-select", { volume: 0.5 });
            else if (control.matches("summary, [aria-expanded]")) this.play("ui-queued", { volume: 0.35 });
            else this.click();
        });
        // Nobody wants a war in a tab they can't see
        on("visibilitychange", () => {
            if (document.hidden) this.context?.suspend?.();
            else if (this.engine.unlocked) this.context?.resume?.();
        });
    }

    onKeyDown(event) {
        if (event.repeat || isTyping(event.target) || this.muteKeyTaken()) return;
        const settings = loadSettings(this.storage);
        if (chordOf(event) !== settings.hotkeys.mute) return;
        settings.sound.muted = !this.engine.isMuted();
        saveSettings(settings, this.storage);
        this.applySettings(settings);
    }

    /** Take over the volumes from the settings screen. */
    applySettings({ sound }) {
        for (const bus of AUDIO_BUSES) this.engine.setVolume(bus, sound.volumes[bus]);
        this.engine.setMuted(sound.muted);
    }

    hasSound(id) {
        if (this.announcer?.isReady?.(id)) return true;
        return Boolean(this.engine?.hasSound?.(id) || SOUND_EFFECTS[id]);
    }

    hasVoice(id) {
        if (this.announcer?.isReady?.(id) || this.announcer?.isReady?.(`announcer-${id}`)) return true;
        return this.engine?.getBusOf?.(id) === "voice" || this.engine?.getBusOf?.(`announcer-${id}`) === "voice";
    }

    /**
     * Play a sound. With `at` it comes from that spot of the map: from the side
     * it lies on, quieter outside the screen and not at all far away.
     * @returns {boolean} whether it is heard
     */
    play(id, { at = null, volume = 1, carries = false, ignoreCooldown = false } = {}) {
        const effect = SOUND_EFFECTS[id];
        if (!effect) {
            if (this.announcer?.knows?.(id)) {
                if (!this.isAudible() || !this.announcer.isReady(id)) return false;
                return this.announcer.play(id, { volume, ignoreCooldown });
            }
            if (this.engine?.hasSound?.(id) && this.isAudible()) {
                const isVoice = this.engine.getBusOf?.(id) === "voice";
                if (isVoice) {
                    this.engine.setDucking({ voiceActive: true });
                    setTimeout(() => this.engine.setDucking({ voiceActive: false }), ALERT_DUCK_MS);
                }
                return this.engine.play(id, { volumeScale: volume, priority: isVoice ? 95 : 80 }) !== null;
            }
            if (this.engine?.hasSound?.(id)) return false;
            throw new Error(`Unknown sound: ${id}`);
        }
        const heard = at && this.view ? hearFrom(this.view(), at, { carries }) : { pan: null, gain: 1 };
        if (!heard || !this.isAudible()) return false;
        const now = this.now();
        // The same sound twice in an instant is only louder, not more. A volley from many guns rolls instead.
        const waitMs = (this.freeAt.get(id) ?? -Infinity) - now;
        if (waitMs > (at && effect.rolls ? MAX_ROLL_MS : 0)) return false;
        const how = { volumeScale: volume * heard.gain, pan: heard.pan, priority: priorityOf(id) };
        if (waitMs > 0) setTimeout(() => this.engine.play(id, how), waitMs);
        else if (this.engine.play(id, how) === null) return false;
        this.freeAt.set(id, Math.max(now, now + waitMs) + (effect.gapMs ?? MIN_WEAPON_RETRIGGER_MS));
        return true;
    }

    /** Play an announcer voice alert when decoded, otherwise fall back immediately to its DS18 tone. */
    announce(id, { volume = 1, priority = null, ignoreCooldown = false } = {}) {
        const resolved = resolveAnnouncerId(id);
        if (!resolved) return false;
        const spec = ANNOUNCER_LINES[resolved];
        if (this.announcer?.isReady?.(resolved)) {
            if (!this.isAudible()) return false;
            return this.announcer.play(resolved, { volume, priority, ignoreCooldown });
        }
        const fallback = spec?.fallbackSoundId;
        if (!fallback) return false;
        return spec.priority === 0 ? this.alarm(fallback) : this.play(fallback, { volume });
    }

    /**
     * Play a mastered open-source animal or nature call on the capped `nature` bus.
     * Louder near viewport centre and when zoomed in; silent off-screen or muted.
     * @returns {boolean} whether it played
     */
    playAnimal(speciesOrSpriteId, event = "call", { at = null, zoom = 1, volume = 1, entityId = 0, young = false, priority = 1 } = {}) {
        if (!this.animals || !this.isAudible()) return false;
        const resolved = resolveAnimalSound(speciesOrSpriteId);
        if (!resolved) return false;
        const heard = at && this.view ? hearAnimal(this.view(), at, { zoom }) : { pan: 0, gain: 1 };
        if (!heard) return false;
        const spec = ANIMAL_SPECIES_META[resolved.species];
        const pitch = pitchForAnimal(entityId, spec?.pitchRange, young ? 1.2 : 1);
        return this.animals.playSpecies(speciesOrSpriteId, event, {
            volume: volume * heard.gain,
            pan: heard.pan,
            pitch,
            priority
        });
    }

    /** Whether the browser keeps the game silent until the player clicks or presses a key. */
    isWaitingForPlayer() {
        return this.context?.state === "suspended" && !this.engine.unlocked && !this.engine.isMuted();
    }

    unlock() {
        this.engine.unlock();
    }

    /** Sounds that start while the output stands still would all be heard at once later. */
    isAudible() {
        return this.context?.state === "running" && !this.engine.isMuted();
    }

    click() {
        this.play(CLICKS[this.faction ?? document.documentElement.dataset.faction] ?? "ui-click-a", { volume: 0.65 });
    }

    /** Short audible sample when a player releases a volume slider (UI29). */
    playSample(bus = "ui") {
        this.engine.unlock();
        if (bus === "nature" && this.animals?.playSample?.()) {
            return true;
        }
        if (bus === "voice" && this.announcer?.playSample?.()) {
            return true;
        }
        const sampleByBus = {
            master: "ui-click-a",
            music: "ui-upgrade",
            effects: "building-placed",
            nature: "ui-select",
            voice: "ui-ready",
            ui: CLICKS[this.faction] ?? "ui-click-a"
        };
        const id = sampleByBus[bus] || "ui-click-a";
        try {
            return this.play(id);
        } catch {
            return false;
        }
    }

    /** A sound the player must not miss: music and battle step back for it. */
    alarm(id) {
        if (!this.play(id)) return false;
        clearTimeout(this.duckTimer);
        this.alarmUntil = this.now() + ALERT_DUCK_MS;
        this.engine.setDucking({ alertActive: true });
        this.duckTimer = setTimeout(() => {
            this.alarmUntil = -Infinity;
            if (this.announcer?.current?.priority !== 0) {
                this.engine.setDucking({ alertActive: false });
            }
        }, ALERT_DUCK_MS);
        return true;
    }

    /** Which music plays: a mood of songs.js. `next` are moods that may follow soon. */
    setMood(mood, { after = null, next = [] } = {}) {
        this.music?.setMood(mood, { after });
        this.music?.prepare([mood, after, ...next].filter((name) => name && name !== mood));
    }

    /** A match: whose buttons they are, and what part of the map is on the screen. */
    enterMatch({ faction, view, muteKeyTaken = () => false }) {
        Object.assign(this, { faction, view, muteKeyTaken });
    }

    leaveMatch() {
        this.engine.stopBus("effects");
        this.animals?.stopAll();
        this.announcer?.stopAll();
        this.chronicle?.stop();
        Object.assign(this, { faction: null, view: null, muteKeyTaken: () => false });
    }

    silence() {
        this.music?.stop();
    }

    destroy() {
        this.destroyed = true;
        clearTimeout(this.duckTimer);
        this.alarmUntil = -Infinity;
        for (const remove of this.listeners) remove();
        this.listeners = [];
        this.animals?.destroy();
        this.announcer?.destroy();
        this.chronicle?.destroy();
        this.music?.destroy();
        this.maker?.destroy();
        this.engine.destroy();
    }
}
