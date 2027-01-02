/**
 * Menus that are drawn again, or opened again, show the player what they were
 * looking at: the same scroll position and the same button in focus.
 *
 * - `keepFocus` and `keepPlace` go around a redraw of a part of the page.
 * - `savePlace` and `restorePlace` go around closing and opening a screen. Places
 *   last until the page is closed, like the other choices in the menus.
 */

/** What an element is, and not how it is: these change while it stays the same button. */
const STATE_DATA = new Set(["disabledReason", "state"]);

function nameOf(node) {
    if (node.id) return `#${node.id}`;
    const data = Object.entries(node.dataset ?? {}).filter(([key]) => !STATE_DATA.has(key));
    return data.length > 0 ? `${node.tagName} ${JSON.stringify(data)}` : null;
}

const named = (root, name) => [...root.querySelectorAll("*")].find((node) => nameOf(node) === name);

/** The names around a node. A Delete button in another row isn't the same button. */
function ownersOf(root, node) {
    const owners = [];
    for (let at = node.parentNode; at && node !== root && at !== root; at = at.parentNode) owners.push(nameOf(at) ?? "");
    return owners.filter(Boolean).join(" < ");
}

/** The way from `root` to `node`: itself or its nearest parent with a name of its own, then the numbers of the children. */
function addressOf(root, node) {
    const steps = [];
    let at = node;
    while (at !== root) {
        const name = nameOf(at);
        if (name && named(root, name) === at) return { name, steps, owners: ownersOf(root, at) };
        steps.unshift([...at.parentNode.children].indexOf(at));
        at = at.parentNode;
    }
    return { name: null, steps };
}

function find(root, { name, steps, owners }) {
    const start = name ? named(root, name) : root;
    if (name && start && ownersOf(root, start) !== owners) return null;
    return steps.reduce((node, step) => node?.children[step], start) ?? null;
}

function scrollsOf(root) {
    return [root, ...root.querySelectorAll("*")]
        .filter(({ scrollTop, scrollLeft }) => scrollTop || scrollLeft)
        .map((node) => ({ address: addressOf(root, node), top: node.scrollTop, left: node.scrollLeft }));
}

function scrollBack(root, scrolls) {
    for (const { address, top, left } of scrolls) {
        const node = find(root, address);
        if (!node) continue;
        node.scrollTop = top;
        node.scrollLeft = left;
    }
}

/** Run `draw`, which may replace what is in `root`, and give the focus back to the same control. */
export function keepFocus(root, draw) {
    const active = root?.ownerDocument.activeElement;
    if (!active || active === root || !root.contains(active)) return draw();
    const address = addressOf(root, active);
    const { selectionStart, selectionEnd } = active;
    const result = draw();
    if (active.isConnected) return result;
    const next = find(root, address);
    next?.focus({ preventScroll: true });
    if (typeof selectionStart === "number") next?.setSelectionRange?.(selectionStart, selectionEnd);
    return result;
}

/** As `keepFocus`, and everything in `root` stays scrolled to where it was. */
export function keepPlace(root, draw) {
    if (!root) return draw();
    const scrolls = scrollsOf(root);
    const result = keepFocus(root, draw);
    scrollBack(root, scrolls);
    return result;
}

const places = new Map();

/** Remember where the player is in a screen that closes, with anything else it wants back. */
export function savePlace(id, root, more = {}) {
    if (root) places.set(id, { ...more, scrolls: scrollsOf(root) });
}

/** What `savePlace` was given as `more`, or null on the first visit. */
export function placeOf(id) {
    return places.get(id) ?? null;
}

/** Scroll a screen that is open again, and visible, to where it was. */
export function restorePlace(id, root) {
    const place = places.get(id);
    if (place && root) scrollBack(root, place.scrolls);
    return place ?? null;
}

/** For tests: as if the page had just been opened. */
export function forgetPlaces() {
    places.clear();
}
