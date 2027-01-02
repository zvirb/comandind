/**
 * The one table of every key in a match: what it does, and when it counts
 * (docs/gameplay/keyboard-shortcuts.md). The match, the settings, the hints on
 * the buttons and the list of keys all read it, and nothing else in a match
 * looks at which key was pressed.
 *
 * A key is written as a chord of `KeyboardEvent.code` with its modifiers, such
 * as "Ctrl+KeyA". Codes name the place on the keyboard, so the keys lie the
 * same on every layout, and `chordLabel` shows what is printed there.
 *
 * Pure module: no DOM.
 */

const ROW = (prefix, count, start = 1) => Array.from({ length: count }, (_, i) => `${prefix}${i + start}`);

export const KEY_GROUPS = Object.freeze({
    camera: "Look around",
    select: "Pick units",
    orders: "Orders",
    build: "Buildings",
    match: "Match"
});

/**
 * `key` is the standard key. `alt` always works too and can't be changed.
 * `keys` is a row of keys that belong together, such as the nine groups: those stay where they are.
 * `when`: "match" is any time; "placing" and "helping" come before it, while a
 * line is laid or a beaten player helps an ally. `later` keeps a key free for a
 * job that is still in the queue: nothing lists it, and a player may take it.
 */
export const KEY_ACTIONS = Object.freeze([
    { id: "home", group: "camera", label: "Go to your headquarters, again for the next one", key: "Home" },
    { id: "nextBase", group: "camera", label: "Go to the next base", key: "Backspace" },
    { id: "lastAlert", group: "camera", label: "Go to the last alert, again for the one before", key: "Space" },
    { id: "goPlace", group: "camera", label: "Go to a saved place", keys: ROW("F", 4) },
    { id: "savePlace", group: "camera", label: "Save this place", keys: ROW("Shift+F", 4) },
    { id: "scrollUp", group: "camera", label: "Scroll up", key: "ArrowUp", alt: ["ArrowUp"] },
    { id: "scrollLeft", group: "camera", label: "Scroll left", key: "ArrowLeft", alt: ["ArrowLeft"] },
    { id: "scrollDown", group: "camera", label: "Scroll down", key: "ArrowDown", alt: ["ArrowDown"] },
    { id: "scrollRight", group: "camera", label: "Scroll right", key: "ArrowRight", alt: ["ArrowRight"] },
    { id: "zoomIn", group: "camera", label: "Zoom in", key: "Equal", alt: ["Shift+Equal", "NumpadAdd"] },
    { id: "zoomOut", group: "camera", label: "Zoom out", key: "Minus", alt: ["NumpadSubtract"] },

    { id: "selectScreen", group: "select", label: "All units on the screen, again for all on the map", key: "Ctrl+KeyA" },
    { id: "selectArmy", group: "select", label: "Your whole army, without work vehicles", key: "F8" },
    { id: "nextType", group: "select", label: "Next kind of unit in the group", key: "Tab" },
    { id: "previousType", group: "select", label: "Previous kind of unit in the group", key: "Shift+Tab" },
    { id: "nextIdle", group: "select", label: "Next idle builder or truck", key: "Period" },
    { id: "pickGroup", group: "select", label: "Pick a group, twice to go there", keys: ROW("Digit", 9) },
    { id: "setGroup", group: "select", label: "Make a group of what is picked", keys: ROW("Ctrl+Digit", 9) },
    { id: "makeTeam", group: "select", label: "Make a team of what is picked", keys: ["Ctrl+KeyG"] },
    { id: "splitTeam", group: "select", label: "Split up the team", keys: ["Ctrl+Shift+KeyG"] },
    { id: "addToGroup", group: "select", label: "Add what is picked to a group", keys: ROW("Shift+Digit", 9) },

    { id: "attackMove", group: "orders", label: "Attack-move: go there and fight on the way", key: "KeyA" },
    { id: "stop", group: "orders", label: "Stop", key: "KeyS" },
    { id: "guard", group: "orders", label: "Guard a place", key: "KeyG" },
    { id: "hold", group: "orders", label: "Hold position: shoot, but don't move", key: "KeyH" },
    { id: "stanceAggressive", group: "orders", label: "Aggressive: go after every enemy they notice", key: "Shift+KeyA" },
    { id: "stanceGuard", group: "orders", label: "On guard: fight whoever comes near their place", key: "Shift+KeyG" },
    { id: "stanceReturnFire", group: "orders", label: "Return fire: shoot only after being shot at", key: "Shift+KeyR" },
    { id: "unpack", group: "orders", label: "Unpack or pack up", key: "KeyU" },
    { id: "refuel", group: "orders", label: "Refuel", key: "KeyF" },
    { id: "land", group: "orders", label: "Land a helicopter", key: "Shift+KeyF" },
    { id: "hunt", group: "orders", label: "Hunt", key: "KeyJ" },
    { id: "airDrop", group: "orders", label: "Air drop of fuel", key: "KeyK" },
    { id: "holdFire", group: "orders", label: "Hold fire", key: "KeyY" },
    { id: "patrol", group: "orders", label: "Patrol", key: "KeyL" },
    { id: "takeBack", group: "orders", label: "Take back the last order in line", keys: ["Shift+Escape"] },
    { id: "convoy", group: "orders", label: "Convoy: drive in a column along places", key: "Shift+KeyL" },
    { id: "scout", group: "orders", label: "Scout: look at all the ground of an area", key: "Shift+KeyJ" },
    { id: "aiCommand", group: "orders", label: "AI command for picked units; base adviser when none are picked", key: "F7" },
    { id: "scatter", group: "orders", label: "Scatter", key: "KeyX" },
    { id: "whiteFlare", group: "orders", label: "White flare", key: "KeyI", later: "U28" },
    { id: "greenFlare", group: "orders", label: "Green flare", key: "Shift+KeyI", later: "U28" },

    { id: "cardBase", group: "build", label: "Headquarters: buildings", key: "KeyQ" },
    { id: "cardDefence", group: "build", label: "Headquarters: defences", key: "KeyW" },
    { id: "cardInfantry", group: "build", label: "Barracks: infantry", key: "KeyE" },
    { id: "cardVehicles", group: "build", label: "Factory: vehicles", key: "KeyR" },
    { id: "cardAir", group: "build", label: "Airfield: aircraft", key: "KeyT" },
    { id: "cardShips", group: "build", label: "Naval yard: ships", key: "KeyZ" },
    { id: "pickTile", group: "build", label: "Then, within 3 seconds, what to build", keys: ROW("Digit", 9), when: "tiles" },
    { id: "sell", group: "build", label: "Sell the building, twice to confirm", key: "KeyV" },
    { id: "repair", group: "build", label: "Repair the building", key: "KeyC" },
    { id: "pinCard", group: "build", label: "Keep the building's card open", key: "KeyB" },
    { id: "powerRange", group: "build", label: "Show the power range", key: "KeyO" },
    { id: "baseLights", group: "build", label: "Base lights: on, off or automatic", key: "Shift+KeyO" },
    { id: "confirmLine", group: "build", label: "Build the line you are laying", keys: ["Enter"], when: "placing" },
    { id: "turnBuilding", group: "build", label: "Turn the building", key: "KeyR", when: "placing", later: "B06" },

    { id: "back", group: "match", label: "One step back, then the menu", keys: ["Escape"] },
    { id: "pause", group: "match", label: "Pause", key: "KeyP", alt: ["Pause"] },
    { id: "quickSave", group: "match", label: "Quick save", key: "F9" },
    { id: "mute", group: "match", label: "Sound on or off", key: "Shift+KeyM" },
    { id: "keyList", group: "match", label: "This list of keys", key: "Shift+Slash" },
    { id: "mapMark", group: "match", label: "Mark the map for an ally, after a defeat", key: "KeyX", when: "helping" },
    { id: "bigMap", group: "match", label: "Big map", key: "KeyM" },
    { id: "techTree", group: "match", label: "Technology tree: how to get everything", key: "F6" },
    { id: "panels", group: "match", label: "More panels", key: "KeyN", later: "UI24" },
    { id: "talks", group: "match", label: "Talk to other sides", key: "KeyD", later: "UI44" }
].map((action) => Object.freeze({ when: "match", ...action })));

const BY_ID = new Map(KEY_ACTIONS.map((action) => [action.id, action]));

/** Actions whose key the player may change. */
const CHANGEABLE = KEY_ACTIONS.filter(({ keys }) => !keys);

const HAND_PAIRS = [
    ["KeyQ", "KeyP"], ["KeyW", "KeyO"], ["KeyE", "KeyI"], ["KeyR", "KeyU"], ["KeyT", "KeyY"],
    ["KeyA", "Semicolon"], ["KeyS", "KeyL"], ["KeyD", "KeyK"], ["KeyF", "KeyJ"], ["KeyG", "KeyH"],
    ["KeyZ", "Slash"], ["KeyX", "Period"], ["KeyC", "Comma"], ["KeyV", "KeyM"], ["KeyB", "KeyN"]
];
const MIRROR = new Map(HAND_PAIRS.flatMap(([left, right]) => [[left, right], [right, left]]));

/** The same key for the other hand. The chords with Ctrl stay, since the browser has most of the others. */
function mirrored(chord) {
    if (chord.startsWith("Ctrl+") || chord === "Shift+Slash") return chord;
    const code = chord.split("+").at(-1);
    return chord.slice(0, -code.length) + (MIRROR.get(code) ?? code);
}

const standard = Object.fromEntries(CHANGEABLE.map(({ id, key }) => [id, key]));

export const KEY_SETS = Object.freeze({
    standard: Object.freeze({ label: "Standard", keys: Object.freeze(standard) }),
    wasd: Object.freeze({
        label: "Scroll with WASD",
        keys: Object.freeze({
            ...standard,
            scrollUp: "KeyW", scrollLeft: "KeyA", scrollDown: "KeyS", scrollRight: "KeyD",
            cardDefence: "Shift+KeyQ", attackMove: "KeyC", stop: "KeyV", stanceAggressive: "Shift+KeyE",
            repair: "Shift+KeyC", sell: "Shift+KeyV", talks: "Shift+KeyT"
        })
    }),
    left: Object.freeze({
        label: "Left-handed",
        keys: Object.freeze(Object.fromEntries(Object.entries(standard).map(([id, key]) => [id, mirrored(key)])))
    })
});
export const DEFAULT_KEY_SET = "standard";

export const isKeySet = (id) => Object.hasOwn(KEY_SETS, id);
export const actionOf = (id) => BY_ID.get(id) ?? null;
export const canChangeKey = (id) => Object.hasOwn(standard, id);
/** Actions that work today, in the order in which they are listed. */
export const workingActions = () => KEY_ACTIONS.filter(({ later }) => !later);

// ---- from a key press to a chord -------------------------------------------

const CODE_OF_KEY = {
    " ": "Space", ".": "Period", ",": "Comma", "/": "Slash", ";": "Semicolon", "'": "Quote",
    "=": "Equal", "-": "Minus", "[": "BracketLeft", "]": "BracketRight", "\\": "Backslash", "`": "Backquote"
};
const MODIFIER = /^(Control|Shift|Alt|Meta|OS)(Left|Right)?$|^(AltGraph|CapsLock|Fn)$/;

/** Where the key lies. Made-up events in tests may carry only `key`. */
function codeOf({ code, key }) {
    if (code) return code;
    if (/^[a-z]$/i.test(key ?? "")) return `Key${key.toUpperCase()}`;
    if (/^\d$/.test(key ?? "")) return `Digit${key}`;
    return CODE_OF_KEY[key] ?? key ?? "";
}

/** "Ctrl+Shift+KeyA" for a key press, or null while only a modifier is down. Cmd counts as Ctrl. */
export function chordOf(event) {
    const code = codeOf(event);
    if (!code || MODIFIER.test(code)) return null;
    return `${event.ctrlKey || event.metaKey ? "Ctrl+" : ""}${event.altKey ? "Alt+" : ""}${event.shiftKey ? "Shift+" : ""}${code}`;
}

const BROWSER_CODES = new Set(["F5", "F11", "F12"]);
// Without G: a page may keep that one from the browser's search, and the match does (U49)
const BROWSER_CTRL = new Set([..."DFHJKLMNOPQRTUWYZ"].map((letter) => `Key${letter}`).concat("Tab"));

/** Keys that the browser or the system keeps for itself, so the game would never get them, or would lose the page. */
export function isBrowserChord(chord) {
    const parts = chord.split("+");
    const code = parts.at(-1);
    return BROWSER_CODES.has(code) || parts.includes("Alt") || (parts.includes("Ctrl") && BROWSER_CTRL.has(code))
        || code === "Backquote"; // the test console
}

// ---- who has which key -----------------------------------------------------

/** Chords of an action that no player can change. */
const fixedChords = ({ keys = [], alt = [] }) => [...keys, ...alt];

/** The action that always has this chord at the same moment as `action`, or null. */
export function fixedOwner(action, chord) {
    const { id, when } = BY_ID.get(action);
    return KEY_ACTIONS.find((other) => other.id !== id && other.when === when && fixedChords(other).includes(chord))?.id ?? null;
}

/** Another action that works today and that the player gave, or left, this chord at the same moment. */
export function keyConflict(hotkeys, action, chord) {
    if (!chord) return null;
    const when = BY_ID.get(action)?.when;
    return CHANGEABLE.find(({ id, when: moment, later }) => id !== action && !later && moment === when && hotkeys?.[id] === chord)?.id ?? null;
}

/** Every pair of actions, working or planned, that would get the same key at the same moment. */
export function keyClashes(hotkeys) {
    const taken = new Map();
    const clashes = [];
    for (const action of KEY_ACTIONS) {
        const chords = new Set([...fixedChords(action), ...(hotkeys[action.id] ? [hotkeys[action.id]] : [])]);
        for (const chord of chords) {
            const slot = `${action.when} ${chord}`;
            if (taken.has(slot)) clashes.push([taken.get(slot), action.id, chord]);
            else taken.set(slot, action.id);
        }
    }
    return clashes;
}

/**
 * All keys of a set, with the player's own changes in it. A change wins over
 * the set's own key: the action that had that key is left without one.
 */
export function resolveKeys(set = DEFAULT_KEY_SET, changes = {}) {
    const defaults = KEY_SETS[isKeySet(set) ? set : DEFAULT_KEY_SET].keys;
    const keys = { ...defaults };
    const own = new Set();
    for (const [id, chord] of Object.entries(changes ?? {})) {
        if (!canChangeKey(id) || typeof chord !== "string" || !chord || chord === defaults[id]) continue;
        if (isBrowserChord(chord) || fixedOwner(id, chord)) continue;
        if ([...own].some((other) => keys[other] === chord && BY_ID.get(other).when === BY_ID.get(id).when)) continue;
        keys[id] = chord;
        own.add(id);
    }
    for (const id of own) {
        for (const other of CHANGEABLE) {
            if (other.id !== id && !own.has(other.id) && other.when === BY_ID.get(id).when && keys[other.id] === keys[id]) keys[other.id] = "";
        }
    }
    return keys;
}

/** What a player changed in a set, which is all that is stored: a new game version may then bring better defaults. */
export function changedKeys(set, hotkeys) {
    const defaults = KEY_SETS[isKeySet(set) ? set : DEFAULT_KEY_SET].keys;
    return Object.fromEntries(Object.entries(hotkeys).filter(([id, chord]) => canChangeKey(id) && chord && chord !== defaults[id]));
}

/** The names and standard keys that settings had before this table, all of them written down whether changed or not. */
const OLD_KEYS = {
    pause: ["pause", "KeyP"], attackMove: ["attackMove", "KeyA"], stop: ["stop", "KeyS"], hold: ["hold", "KeyH"],
    guard: ["guard", "KeyG"], centerHq: ["home", "KeyQ"], mute: ["mute", "KeyM"], tabBase: ["cardBase", "F1"],
    tabDefence: ["cardDefence", "F2"], tabInfantry: ["cardInfantry", "F3"], tabVehicle: ["cardVehicles", "F4"], tabAir: ["cardAir", "F5"]
};

/** The player's own changes in settings from before this table. */
export function changesFromOldKeys(old) {
    return Object.fromEntries(Object.entries(OLD_KEYS)
        .filter(([name, [, key]]) => typeof old?.[name] === "string" && old[name] && old[name] !== key)
        .map(([name, [id]]) => [id, old[name]]));
}

// ---- how a key is written --------------------------------------------------

const CODE_LABELS = {
    ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Escape: "Esc", Period: ".", Comma: ",", Slash: "/",
    Semicolon: ";", Quote: "'", Equal: "+", Minus: "−", BracketLeft: "[", BracketRight: "]", Backslash: "\\",
    NumpadAdd: "Num +", NumpadSubtract: "Num −"
};
let layout = null;

/** `map` is what `navigator.keyboard.getLayoutMap()` gives: the letter printed on each key. */
export function useKeyboardLayout(map) {
    layout = map;
}

/** Chrome and Edge tell what is printed on the keys; elsewhere the names are those of an English keyboard. */
export async function readKeyboardLayout(keyboard = globalThis.navigator?.keyboard) {
    try {
        const map = await keyboard?.getLayoutMap?.();
        if (map) useKeyboardLayout(map);
        return Boolean(map);
    } catch {
        return false; // not allowed inside another page
    }
}

export function chordLabel(chord) {
    if (!chord) return "";
    if (chord === "Shift+Slash") return "?";
    const parts = chord.split("+");
    const code = parts.pop();
    const printed = CODE_LABELS[code] && /^(Arrow|Numpad|Escape|Equal|Minus)/.test(code) ? null : layout?.get(code);
    const name = printed?.toUpperCase() ?? CODE_LABELS[code] ?? code.replace(/^(Key|Digit)/, "");
    return [...parts, name].join("+");
}

/** The player's keys in a match. The settings screen may give it new ones at any time. */
export class KeyMap {
    constructor(hotkeys = KEY_SETS[DEFAULT_KEY_SET].keys) {
        this.use(hotkeys);
    }

    use(hotkeys) {
        this.hotkeys = hotkeys;
        this.byChord = new Map();
        for (const action of KEY_ACTIONS) {
            if (action.later) continue;
            const add = (chord, index) => this.byChord.set(`${action.when} ${chord}`, { id: action.id, index });
            (action.keys ?? []).forEach(add);
            for (const chord of action.alt ?? []) add(chord, 0);
            if (hotkeys[action.id]) add(hotkeys[action.id], 0);
        }
    }

    /**
     * What a key press means: `{ id, index }`, where `index` counts from 0 in a row of keys, or null.
     * `moments` are tried in turn, the narrowest first.
     */
    match(event, moments = ["match"]) {
        const chord = chordOf(event);
        if (!chord) return null;
        for (const when of moments) {
            const hit = this.byChord.get(`${when} ${chord}`);
            if (hit) return hit;
        }
        // The key with ? lies elsewhere on other layouts, and Shift must not stop the scrolling
        if (event.key === "?" && !event.ctrlKey && !event.altKey) return { id: "keyList", index: 0 };
        if (chord.startsWith("Shift+")) {
            const plain = this.byChord.get(`match ${chord.slice(6)}`);
            if (plain?.id.startsWith("scroll")) return plain;
        }
        return null;
    }

    /** "A", "Shift+M", "1–9", or nothing for an action without a key. */
    label(id) {
        const entry = BY_ID.get(id);
        if (!entry) return "";
        const { keys } = entry;
        if (!keys) return chordLabel(this.hotkeys[id]);
        const first = chordLabel(keys[0]);
        return keys.length > 1 ? `${first}–${chordLabel(keys.at(-1)).split("+").at(-1)}` : first;
    }

    /** `text` with its key behind it, such as "Refuel (F)". Keys are left out on touch/phone. */
    hint(text, id) {
        if (typeof document !== "undefined") {
            const ds = document.documentElement?.dataset;
            if (ds?.controls === "touch" || ds?.layout === "phone") return text;
        }
        const key = this.label(id);
        return key ? `${text} (${key})` : text;
    }

    /** All keys of an action, the player's own first. */
    labels(id) {
        const { alt = [] } = BY_ID.get(id);
        const own = this.label(id);
        return [...new Set([own, ...alt.filter((chord) => chord !== "Shift+Equal").map(chordLabel)])].filter(Boolean);
    }
}
