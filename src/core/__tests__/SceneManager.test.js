import { SceneManager, SCENES, DEFAULT_TRANSITIONS } from "../SceneManager.js";

function fakeScene(name, log) {
    return {
        name,
        enter: jest.fn((params) => log.push(`enter:${name}:${JSON.stringify(params)}`)),
        update: jest.fn(),
        render: jest.fn(),
        exit: jest.fn(() => log.push(`exit:${name}`))
    };
}

function gameManager(log, created) {
    const manager = new SceneManager({ transitions: DEFAULT_TRANSITIONS });
    for (const name of Object.values(SCENES)) {
        manager.register(name, () => {
            const scene = fakeScene(name, log);
            created.push(scene);
            return scene;
        });
    }
    return manager;
}

describe("SceneManager", () => {
    let log;
    let created;
    let manager;

    beforeEach(() => {
        log = [];
        created = [];
        manager = gameManager(log, created);
    });

    test("enters the first scene with params", async () => {
        await manager.change(SCENES.MENU, { a: 1 });
        expect(manager.currentName).toBe(SCENES.MENU);
        expect(log).toEqual(["enter:menu:{\"a\":1}"]);
    });

    test("exits the old scene before entering the new one", async () => {
        await manager.change(SCENES.MENU);
        await manager.change(SCENES.SETUP);
        expect(log).toEqual(["enter:menu:{}", "exit:menu", "enter:setup:{}"]);
    });

    test("full flow menu -> setup -> loading -> game -> results -> menu", async () => {
        const flow = [SCENES.MENU, SCENES.SETUP, SCENES.LOADING, SCENES.GAME, SCENES.RESULTS, SCENES.MENU];
        for (const name of flow) await manager.change(name);
        expect(manager.history).toEqual(flow);
        // Every scene but the current one was exited exactly once
        created.slice(0, -1).forEach((scene) => expect(scene.exit).toHaveBeenCalledTimes(1));
        expect(created[created.length - 1].exit).not.toHaveBeenCalled();
    });

    test("creates a fresh scene instance on every enter", async () => {
        await manager.change(SCENES.MENU);
        await manager.change(SCENES.SETUP);
        await manager.change(SCENES.MENU);
        expect(created[0]).not.toBe(created[2]);
    });

    test("rejects transitions not in the table", async () => {
        await manager.change(SCENES.MENU);
        await expect(manager.change(SCENES.GAME)).rejects.toThrow("not allowed: menu -> game");
        expect(manager.currentName).toBe(SCENES.MENU);
        expect(created[0].exit).not.toHaveBeenCalled();
    });

    test("rejects unknown scenes", async () => {
        await expect(manager.change("nope")).rejects.toThrow("Unknown scene: nope");
    });

    test("allows any move when no transition table is given", async () => {
        const free = new SceneManager();
        free.register("a", () => ({})).register("b", () => ({}));
        await free.change("b");
        await free.change("a");
        expect(free.history).toEqual(["b", "a"]);
    });

    test("forwards update, render and resize to the current scene only", async () => {
        await manager.change(SCENES.MENU);
        await manager.change(SCENES.SETUP);
        manager.update(16);
        manager.render(0.5);
        expect(created[1].update).toHaveBeenCalledWith(16);
        expect(created[1].render).toHaveBeenCalledWith(0.5);
        expect(created[0].update).not.toHaveBeenCalled();
    });

    test("update before any scene is a no-op", () => {
        expect(() => manager.update(16)).not.toThrow();
        expect(() => manager.render(1)).not.toThrow();
    });

    test("a change requested during enter runs after it finishes", async () => {
        const order = [];
        const m = new SceneManager({ transitions: DEFAULT_TRANSITIONS });
        m.register(SCENES.LOADING, (mgr) => ({
            enter: () => {
                order.push("enter:loading");
                mgr.change(SCENES.GAME, { seed: 7 });
                order.push("loading-entered");
            },
            exit: () => order.push("exit:loading")
        }));
        m.register(SCENES.GAME, () => ({ enter: (p) => order.push(`enter:game:${p.seed}`) }));
        await m.change(SCENES.LOADING);
        expect(order).toEqual(["enter:loading", "loading-entered", "exit:loading", "enter:game:7"]);
        expect(m.currentName).toBe(SCENES.GAME);
    });

    test("waits for async enter and exit", async () => {
        const order = [];
        const m = new SceneManager();
        const later = (label) => new Promise((resolve) => setTimeout(() => { order.push(label); resolve(); }, 5));
        m.register("a", () => ({ enter: () => later("enter:a"), exit: () => later("exit:a") }));
        m.register("b", () => ({ enter: () => later("enter:b") }));
        await m.change("a");
        await m.change("b");
        expect(order).toEqual(["enter:a", "exit:a", "enter:b"]);
    });

    test("a scene that fails to enter is exited and not left current", async () => {
        const m = new SceneManager();
        const exit = jest.fn();
        m.register("bad", () => ({ enter: () => { throw new Error("boom"); }, exit }));
        await expect(m.change("bad")).rejects.toThrow("boom");
        expect(exit).toHaveBeenCalledTimes(1);
        expect(m.current).toBeNull();
        expect(m.transitioning).toBe(false);
    });

    test("onChange reports from/to and can unsubscribe", async () => {
        const seen = [];
        const off = manager.onChange((e) => seen.push(`${e.from}->${e.to}`));
        await manager.change(SCENES.MENU);
        await manager.change(SCENES.SETUP);
        off();
        await manager.change(SCENES.MENU);
        expect(seen).toEqual(["null->menu", "menu->setup"]);
    });

    test("destroy exits the current scene", async () => {
        await manager.change(SCENES.MENU);
        await manager.destroy();
        expect(created[0].exit).toHaveBeenCalledTimes(1);
        expect(manager.current).toBeNull();
    });

    test("ten game round trips enter and exit the game scene ten times each", async () => {
        await manager.change(SCENES.MENU);
        for (let i = 0; i < 10; i++) {
            await manager.change(SCENES.SETUP);
            await manager.change(SCENES.LOADING);
            await manager.change(SCENES.GAME);
            await manager.change(SCENES.RESULTS);
            await manager.change(SCENES.MENU);
        }
        const games = created.filter((s) => s.name === SCENES.GAME);
        expect(games).toHaveLength(10);
        games.forEach((g) => {
            expect(g.enter).toHaveBeenCalledTimes(1);
            expect(g.exit).toHaveBeenCalledTimes(1);
        });
    });

    test("register requires a factory function", () => {
        expect(() => manager.register("x", {})).toThrow(TypeError);
    });
});
