/**
 * The strip of icons that opens the card of a building from anywhere: one icon
 * for each kind, with how many work and a warning when one stands still.
 */

import { TAB_ICONS } from "../theme/tabIcons.js";
import { el } from "./kit/controls.js";

export class CardStrip {
    /** @param {{ kinds: object[], onOpen: (id: string) => void }} options */
    constructor({ kinds, onOpen }) {
        this.shown = "";
        this.buttons = Object.fromEntries(kinds.map(({ id, key }) => {
            const picture = el("span", { class: "card-strip__icon", "aria-hidden": "true" });
            picture.innerHTML = TAB_ICONS[id];
            const badge = el("span", { class: "card-strip__badge", "aria-hidden": "true" });
            const node = el("button", {
                type: "button", class: "card-strip__btn", "data-kind": id, "aria-keyshortcuts": key.toUpperCase(), onclick: () => onOpen(id)
            }, picture, badge);
            return [id, { node, badge }];
        }));
        this.node = el("div", { class: "ui card-strip", id: "card-strip", role: "toolbar", "aria-label": "Open a building" },
            ...Object.values(this.buttons).map(({ node }) => node));
    }

    /** `states`: `{ id, title, missing, open, ready, working, trouble }` for each kind. */
    show(states) {
        const key = JSON.stringify(states);
        if (key === this.shown) return;
        this.shown = key;
        for (const { id, title, missing, open, ready, working, trouble } of states) {
            const { node, badge } = this.buttons[id];
            node.title = title;
            node.setAttribute("aria-label", title);
            node.setAttribute("aria-disabled", String(missing));
            node.setAttribute("aria-pressed", String(open));
            node.classList.toggle("is-ready", ready);
            node.classList.toggle("is-trouble", trouble);
            badge.textContent = trouble ? "!" : working > 0 ? String(working) : "";
        }
    }
}
