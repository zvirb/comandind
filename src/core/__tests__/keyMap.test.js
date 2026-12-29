/** Gate test for UI12: one table of keys, without clashes, in all three sets. */

import {
    KEY_ACTIONS, KEY_SETS, KeyMap, changedKeys, chordLabel, chordOf, isBrowserChord, keyClashes, resolveKeys, useKeyboardLayout
} from "../keyMap.js";
import { createSettings, chooseKeySet, loadSettings, rebindHotkey, saveSettings, SETTINGS_STORAGE_KEY } from "../../ui/settingsStore.js";
import { CARD_KINDS } from "../../ui/cardKinds.js";

const store = () => {
    const map = new Map();
    return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)) };
};

describe.each(Object.keys(KEY_SETS))("the %s set", (id) => {
    const { keys } = KEY_SETS[id];

    test("gives no two actions the same key at the same moment, planned ones included", () => {
        expect(keyClashes(keys)).toEqual([]);
        expect(keyClashes({ ...keys, stop: keys.hunt })).toHaveLength(1);
    });

    test("gives every action a key, and none that the browser needs", () => {
        for (const action of KEY_ACTIONS) {
            for (const chord of action.keys ?? [keys[action.id]]) {
                expect(chord).toBeTruthy();
                expect(isBrowserChord(chord)).toBe(false);
            }
        }
    });
});

test("every icon of the strip has a key", () => {
    const ids = KEY_ACTIONS.map(({ id }) => id);
    expect(CARD_KINDS.every(({ action }) => ids.includes(action))).toBe(true);
});

test("reads a key press by its place on the keyboard, with the modifiers", () => {
    const keys = new KeyMap();
    const meaning = (event, moments) => keys.match(event, moments)?.id ?? null;
    expect(chordOf({ code: "KeyA", key: "a", ctrlKey: true })).toBe("Ctrl+KeyA");
    expect(chordOf({ code: "ShiftLeft", key: "Shift", shiftKey: true })).toBeNull();
    expect(meaning({ code: "KeyA", key: "a" })).toBe("attackMove");
    expect(meaning({ code: "KeyA", key: "a", metaKey: true })).toBe("selectScreen");
    expect(meaning({ key: "P" })).toBe("pause");
    expect(meaning({ code: "Pause", key: "Pause" })).toBe("pause");
    expect(meaning({ code: "Minus", key: "?", shiftKey: true })).toBe("keyList"); // where ? lies on a German keyboard
    expect(keys.match({ code: "Digit3", key: "3", ctrlKey: true })).toEqual({ id: "setGroup", index: 2 });
    expect(meaning({ code: "ArrowLeft", key: "ArrowLeft", shiftKey: true })).toBe("scrollLeft");
    expect(meaning({ code: "KeyX", key: "x" })).toBe("scatter");
    expect(meaning({ code: "KeyL", key: "l" })).toBe("patrol");
    expect(meaning({ code: "KeyY", key: "y" })).toBe("holdFire");
    expect(meaning({ code: "KeyX", key: "x" }, ["helping", "match"])).toBe("mapMark");
    for (const code of ["Delete", "End", "F5", "F11", "F12"]) expect(meaning({ code, key: code })).toBeNull();
});

test("WASD scrolls in its own set, and the arrows always do", () => {
    const keys = new KeyMap(KEY_SETS.wasd.keys);
    for (const [code, id] of [["KeyW", "scrollUp"], ["KeyA", "scrollLeft"], ["KeyS", "scrollDown"], ["KeyD", "scrollRight"], ["ArrowUp", "scrollUp"]]) {
        expect(keys.match({ code }).id).toBe(id);
    }
    expect(keys.labels("scrollUp")).toEqual(["W", "↑"]);
});

test("names keys as they are printed", () => {
    expect(["Shift+KeyM", "Ctrl+Digit1", "Shift+Slash", "Period", "ArrowUp", ""].map(chordLabel)).toEqual(["Shift+M", "Ctrl+1", "?", ".", "↑", ""]);
    expect(new KeyMap().label("pickGroup")).toBe("1–9");
    expect(new KeyMap().label("savePlace")).toBe("Shift+F1–F4");
    useKeyboardLayout(new Map([["KeyZ", "y"]]));
    expect(chordLabel("KeyZ")).toBe("Y");
    useKeyboardLayout(null);
});

describe("the player's own keys", () => {
    test("only the changes are stored, and they win over the set's own keys", () => {
        const storage = store();
        const settings = createSettings();
        expect(rebindHotkey(settings, "stop", "KeyD").ok).toBe(true); // free until talks (UI44) comes
        saveSettings(settings, storage);
        expect(JSON.parse(storage.getItem(SETTINGS_STORAGE_KEY)).hotkeys).toEqual({ stop: "KeyD" });
        expect(loadSettings(storage).hotkeys).toMatchObject({ stop: "KeyD", bigMap: "KeyM", talks: "", pause: "KeyP" });
        // Saved by hand, or left over when a new version gives the key to something else
        const keys = resolveKeys("standard", { stop: "KeyP" });
        expect(keys).toMatchObject({ stop: "KeyP", pause: "" });
        expect(changedKeys("standard", keys)).toEqual({ stop: "KeyP" });
        expect(keyClashes(keys)).toEqual([]);
    });

    test("keys of the browser and fixed keys are refused", () => {
        const settings = createSettings();
        expect(rebindHotkey(settings, "stop", "Ctrl+KeyW")).toMatchObject({ ok: false, reason: "browser" });
        expect(rebindHotkey(settings, "stop", "F5")).toMatchObject({ ok: false, reason: "browser" });
        expect(rebindHotkey(settings, "stop", "Digit4")).toMatchObject({ ok: false, reason: "fixed", owner: "pickGroup" });
        expect(settings.hotkeys.stop).toBe("KeyS");
        expect(resolveKeys("standard", { stop: "F5", hunt: "Digit1", nonsense: "KeyM" })).toEqual(resolveKeys());
    });

    test("old settings bring the changed keys over to the new names, and leave the old defaults behind", () => {
        const old = {
            pause: "KeyP", attackMove: "KeyA", stop: "KeyS", hold: "KeyH", guard: "Shift+KeyG", centerHq: "KeyM", mute: "KeyM",
            tabBase: "F1", tabDefence: "F2", tabInfantry: "F3", tabVehicle: "F4", tabAir: "F5"
        };
        const { keySet, hotkeys } = createSettings({ hotkeys: old });
        expect(keySet).toBe("standard");
        expect(changedKeys(keySet, hotkeys)).toEqual({ home: "KeyM", guard: "Shift+KeyG" });
        expect(hotkeys).toMatchObject({ cardBase: "KeyQ", cardAir: "KeyT", mute: "Shift+KeyM" });
    });

    test("a ready-made set is kept", () => {
        const storage = store();
        saveSettings(chooseKeySet(createSettings(), "left"), storage);
        const settings = loadSettings(storage);
        expect(settings.keySet).toBe("left");
        expect(settings.hotkeys.attackMove).toBe("Semicolon");
    });
});
