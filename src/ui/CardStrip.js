/**
 * The strip of icons that opens the card of a building from anywhere: one icon
 * for each kind, with how many work and a warning when one stands still. A kind
 * that can't be used yet has a lock and the building it needs, and without a
 * headquarters one line says how to start (UI94).
 */

import { TAB_ICONS } from "../theme/tabIcons.js";
import { button, el, icon } from "./kit/controls.js";

export class CardStrip {
    /** @param {{ kinds: object[], onOpen: (id: string) => void, onStart?: () => void }} options */
    constructor({ kinds, onOpen, onStart = () => {} }) {
        this.shown = "";
        this.buttons = Object.fromEntries(kinds.map(({ id }) => {
            const picture = el("span", { class: "card-strip__icon", "aria-hidden": "true" });
            picture.innerHTML = TAB_ICONS[id];
            const badge = el("span", { class: "card-strip__badge", "aria-hidden": "true" });
            const needs = el("span", { class: "card-strip__needs", "aria-hidden": "true" });
            const node = el("button", {
                type: "button", class: "card-strip__btn", "data-kind": id, onclick: () => onOpen(id)
            }, el("span", { class: "card-strip__lock", "aria-hidden": "true" }, icon("lock")), picture, needs, badge);
            return [id, { node, badge, needs }];
        }));
        this.startButton = button({ label: "", iconId: "deploy", kind: "primary", wide: true, onClick: () => onStart() });
        this.startButton.id = "strip-start-btn";
        this.startText = el("span", {});
        this.startButton.append(this.startText);
        this.startNote = el("p", { class: "card-strip__note", role: "status", hidden: true });
        this.startButton.hidden = true;
        this.node = el("div", { class: "ui card-strip", id: "card-strip", role: "toolbar", "aria-label": "Open a building" },
            this.startButton, this.startNote,
            ...Object.values(this.buttons).map(({ node }) => node));
    }

    /**
     * `states`: `{ id, title, key, missing, needs, open, ready, working, trouble }` for each kind.
     * `start`: `{ text, canShow }` while there is no headquarters.
     */
    show(states, start = null) {
        const shown = JSON.stringify([states, start]);
        if (shown === this.shown) return;
        this.shown = shown;
        this.startButton.hidden = !start?.canShow;
        this.startNote.hidden = !start || start.canShow;
        this.startText.textContent = start?.text ?? "";
        this.startNote.textContent = start && !start.canShow ? start.text : "";
        for (const { id, title, key, missing, needs = "", open, ready, working, trouble } of states) {
            const { node, badge, needs: needsNode } = this.buttons[id];
            needsNode.textContent = needs;
            node.title = title;
            node.setAttribute("aria-keyshortcuts", key);
            node.setAttribute("aria-label", title);
            node.setAttribute("aria-disabled", String(missing));
            node.setAttribute("aria-pressed", String(open));
            node.classList.toggle("is-ready", ready);
            node.classList.toggle("is-trouble", trouble);
            badge.textContent = trouble ? "!" : working > 0 ? String(working) : "";
        }
    }
}
