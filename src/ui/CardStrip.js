/**
 * The strip of icons that opens the card of a building from anywhere: one icon
 * for each kind, with how many work and a warning when one stands still.
 */

import { TAB_ICONS } from "../theme/tabIcons.js";
import { el } from "./kit/controls.js";

export class CardStrip {
    /** @param {{ kinds: object[], onOpen: (id: string) => void, onArmy?: () => void, onBox?: () => void }} options */
    constructor({ kinds, onOpen, onArmy = null, onBox = null }) {
        this.shown = "";
        this.buttons = Object.fromEntries(kinds.map(({ id }) => {
            const picture = el("span", { class: "card-strip__icon", "aria-hidden": "true" });
            picture.innerHTML = TAB_ICONS[id];
            const badge = el("span", { class: "card-strip__badge", "aria-hidden": "true" });
            const node = el("button", {
                type: "button", class: "card-strip__btn", "data-kind": id, onclick: () => onOpen(id)
            }, picture, badge);
            return [id, { node, badge }];
        }));
        const touchButtons = [];
        this.armyBtn = null;
        this.armyBadge = null;
        if (typeof onArmy === "function") {
            const picture = el("span", { class: "card-strip__icon", "aria-hidden": "true" });
            picture.innerHTML = TAB_ICONS.army;
            this.armyBadge = el("span", { class: "card-strip__badge", "aria-hidden": "true" });
            this.armyBtn = el("button", {
                type: "button",
                id: "strip-army-btn",
                class: "card-strip__btn card-strip__btn--touch",
                "data-kind": "army",
                "aria-label": "Army: pick fighters on screen; tap again for all",
                "data-hint": "Army: pick fighters on screen; tap again for the whole map",
                onclick: () => onArmy()
            }, picture, this.armyBadge);
            touchButtons.push(this.armyBtn);
        }
        this.boxBtn = null;
        if (typeof onBox === "function") {
            const picture = el("span", { class: "card-strip__icon", "aria-hidden": "true" });
            picture.innerHTML = TAB_ICONS.box;
            this.boxBtn = el("button", {
                type: "button",
                id: "strip-box-btn",
                class: "card-strip__btn card-strip__btn--touch",
                "data-kind": "box",
                "aria-pressed": "false",
                "aria-label": "Box select: drag to pick units",
                "data-hint": "Box: drag across the battlefield to pick several units",
                onclick: () => onBox()
            }, picture);
            touchButtons.push(this.boxBtn);
        }
        this.node = el("div", { class: "ui card-strip", id: "card-strip", role: "toolbar", "aria-label": "Open a building" },
            ...touchButtons,
            ...Object.values(this.buttons).map(({ node }) => node));
    }

    setArmyState({ count = 0, active = false } = {}) {
        if (!this.armyBtn) return;
        this.armyBtn.setAttribute("aria-pressed", String(Boolean(active)));
        this.armyBtn.setAttribute("aria-disabled", String(count === 0));
        if (this.armyBadge) this.armyBadge.textContent = count > 0 ? String(count) : "";
    }

    setBoxArmed(armed) {
        if (!this.boxBtn) return;
        this.boxBtn.setAttribute("aria-pressed", String(Boolean(armed)));
    }

    /** `states`: `{ id, title, key, missing, open, ready, working, trouble }` for each kind. */
    show(states) {
        const shown = JSON.stringify(states);
        if (shown === this.shown) return;
        this.shown = shown;
        for (const { id, title, key, missing, open, ready, working, trouble } of states) {
            const { node, badge } = this.buttons[id];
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
