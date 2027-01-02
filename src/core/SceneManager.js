/**
 * SceneManager: owns the current scene and switches between scenes.
 *
 * A scene is any object with optional methods:
 *   enter(params)  - build its objects and listeners (may be async)
 *   update(dt)     - per tick logic
 *   render(alpha)  - per frame drawing
 *   exit()         - remove everything enter() created (may be async)
 *
 * Scenes are registered as factories so every enter() gets a fresh instance
 * and no state leaks from one visit to the next.
 *
 * Pure logic: no PIXI or DOM, so it can be unit tested in Node.
 */

export const SCENES = Object.freeze({
    MENU: "menu",
    CAMPAIGN: "campaign",
    CUTSCENE: "cutscene",
    SETUP: "setup",
    EDITOR: "editor",
    LOADING: "loading",
    GAME: "game",
    RESULTS: "results"
});

/** Allowed moves between the game's scenes. */
export const DEFAULT_TRANSITIONS = Object.freeze({
    [SCENES.MENU]: [SCENES.CAMPAIGN, SCENES.CUTSCENE, SCENES.SETUP, SCENES.EDITOR, SCENES.LOADING],
    [SCENES.CAMPAIGN]: [SCENES.MENU, SCENES.CUTSCENE, SCENES.LOADING],
    [SCENES.CUTSCENE]: [SCENES.LOADING, SCENES.RESULTS, SCENES.MENU],
    [SCENES.SETUP]: [SCENES.MENU, SCENES.LOADING],
    [SCENES.EDITOR]: [SCENES.MENU, SCENES.LOADING],
    [SCENES.LOADING]: [SCENES.GAME, SCENES.CAMPAIGN, SCENES.SETUP, SCENES.EDITOR, SCENES.MENU],
    [SCENES.GAME]: [SCENES.RESULTS, SCENES.CAMPAIGN, SCENES.MENU, SCENES.EDITOR, SCENES.LOADING],
    [SCENES.RESULTS]: [SCENES.MENU, SCENES.SETUP, SCENES.CAMPAIGN, SCENES.CUTSCENE, SCENES.LOADING]
});

export class SceneManager {
    /**
     * @param {object} [options]
     * @param {Object<string,string[]>|null} [options.transitions] allowed moves; null allows any
     */
    constructor({ transitions = null } = {}) {
        this.factories = new Map();
        this.transitions = transitions;
        this.current = null;
        this.currentName = null;
        this.transitioning = false;
        this.pending = null;
        this.listeners = new Set();
        this.history = [];
    }

    /**
     * Register a scene factory. The factory receives the manager and returns a scene.
     */
    register(name, factory) {
        if (typeof factory !== "function") {
            throw new TypeError(`Scene "${name}" needs a factory function`);
        }
        this.factories.set(name, factory);
        return this;
    }

    has(name) {
        return this.factories.has(name);
    }

    canChange(from, to) {
        if (!this.factories.has(to)) return false;
        if (from === null || !this.transitions) return true;
        const allowed = this.transitions[from];
        return Array.isArray(allowed) && allowed.includes(to);
    }

    /** Subscribe to finished transitions: fn({ from, to, params }). Returns an unsubscribe function. */
    onChange(fn) {
        this.listeners.add(fn);
        return () => this.listeners.delete(fn);
    }

    /**
     * Leave the current scene and enter another. A change requested while a
     * transition is running is queued (last request wins) and runs after it.
     */
    async change(name, params = {}) {
        if (!this.factories.has(name)) {
            throw new Error(`Unknown scene: ${name}`);
        }
        if (this.transitioning) {
            this.pending = { name, params };
            return;
        }
        const from = this.currentName;
        if (!this.canChange(from, name)) {
            throw new Error(`Scene change not allowed: ${from} -> ${name}`);
        }

        this.transitioning = true;
        try {
            await this.exitCurrent();

            const scene = this.factories.get(name)(this);
            this.current = scene;
            this.currentName = name;
            try {
                if (scene && typeof scene.enter === "function") {
                    await scene.enter(params);
                }
            } catch (error) {
                // Undo a half-built scene so its objects do not leak
                await this.exitCurrent();
                throw error;
            }

            this.history.push(name);
            for (const fn of this.listeners) fn({ from, to: name, params });
        } finally {
            this.transitioning = false;
        }

        if (this.pending) {
            const next = this.pending;
            this.pending = null;
            await this.change(next.name, next.params);
        }
    }

    async exitCurrent() {
        const scene = this.current;
        this.current = null;
        this.currentName = null;
        if (scene && typeof scene.exit === "function") {
            await scene.exit();
        }
    }

    /** Exit the active scene safely even if its internal state threw an error (E12). */
    async forceExitCurrentSafely() {
        const scene = this.current;
        this.current = null;
        this.currentName = null;
        if (scene && typeof scene.exit === "function") {
            try {
                await scene.exit();
            } catch {
                // Swallow teardown errors so crash recovery can always transition out.
            }
        }
    }

    update(deltaTime) {
        if (this.transitioning || !this.current) return undefined;
        return typeof this.current.update === "function" ? this.current.update(deltaTime) : undefined;
    }

    render(interpolation) {
        if (this.transitioning || !this.current) return;
        if (typeof this.current.render === "function") this.current.render(interpolation);
    }

    resize(width, height) {
        if (this.current && typeof this.current.resize === "function") {
            this.current.resize(width, height);
        }
    }

    /** Exit the current scene and drop all listeners (used on shutdown). */
    async destroy() {
        this.pending = null;
        await this.exitCurrent();
        this.listeners.clear();
    }
}
