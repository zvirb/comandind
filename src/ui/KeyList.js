/** The list of every key in a match, with the player's own keys (docs/gameplay/keyboard-shortcuts.md). */

import { KEY_GROUPS, workingActions } from "../core/keyMap.js";
import { openDialog } from "./kit/dialog.js";
import { el } from "./kit/controls.js";

const STYLE_ID = "key-list-styles";
const KEY_LIST_CSS = `
.key-list { width: min(64rem, calc(100vw - 2rem)); max-width: none; }
.key-list .ui-dialog__body { max-height: calc(100vh - 12rem); overflow-y: auto; }
.key-list__groups { columns: 3 17rem; column-gap: var(--space-4); }
.key-list__group { break-inside: avoid; margin: 0 0 var(--space-3); }
.key-list__group h3 { margin: 0 0 var(--space-1); font: 600 0.8125rem/1.2 var(--font-display); letter-spacing: 0.06em; text-transform: uppercase; color: var(--hud-accent); }
.key-list__row { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-2); padding: 0.1875rem 0; border-bottom: var(--border-hairline) solid rgba(255, 255, 255, 0.06); font-size: 0.8125rem; line-height: 1.3; }
.key-list__keys { flex: 0 0 auto; display: flex; gap: 0.25rem; }
.key-list kbd { padding: 0.125rem 0.375rem; background: var(--hud-surface-sunken); border: var(--border-hairline) solid var(--hud-ink-muted); border-radius: var(--radius-sm); font: 600 0.75rem/1.2 var(--font-mono); white-space: nowrap; }
`;

/** @param {{ keyMap: import("../core/keyMap.js").KeyMap, onChangeKeys?: () => void, onClose?: () => void }} options */
export function openKeyList({ keyMap, onChangeKeys = null, onClose = null, doc = document }) {
    if (!doc.getElementById(STYLE_ID)) {
        const style = doc.createElement("style");
        style.id = STYLE_ID;
        style.textContent = KEY_LIST_CSS;
        doc.head.appendChild(style);
    }
    const groups = Object.entries(KEY_GROUPS).map(([group, heading]) => el("section", { class: "key-list__group" },
        el("h3", {}, heading),
        ...workingActions().filter((action) => action.group === group).map(({ id, label }) => {
            const keys = keyMap.labels(id);
            return el("div", { class: "key-list__row", "data-action": id },
                el("span", {}, label),
                el("span", { class: "key-list__keys" }, ...(keys.length > 0 ? keys.map((key) => el("kbd", {}, key)) : ["no key"])));
        })));
    return openDialog({
        id: "key-list",
        title: "Keys",
        body: el("div", { class: "key-list__groups" }, ...groups),
        panelClass: "key-list",
        placeId: "key-list",
        actions: [
            ...(onChangeKeys ? [{ id: "key-list-change", label: "Change keys", onClick: (_, dialog) => { dialog.close("change"); onChangeKeys(); } }] : []),
            { id: "key-list-close", label: "Close", kind: "primary", onClick: (_, dialog) => dialog.close() }
        ],
        onClose,
        doc
    });
}
