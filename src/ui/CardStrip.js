/**
 * The strip of icons that opens the card of a building from anywhere: one icon
 * for each kind, with how many work and a warning when one stands still. A kind
 * that can't be used yet has a lock and the building it needs, and without a
 * headquarters one line says how to start (UI94).
 */

import copy from "../../public/locales/en/adviser.json";
import { TAB_ICONS } from "../theme/tabIcons.js";
import { button, el, icon } from "./kit/controls.js";

export class CardStrip {
    /** @param {{ kinds: object[], onOpen: (id: string) => void, onStart?: () => void, onArmy?: () => void, onBox?: () => void, onTree?: () => void, onAdviser?: () => void }} options */
    constructor({ kinds, onOpen, onStart = () => {}, onArmy = null, onBox = null, onTree = null, onAdviser = null }) {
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
        this.treeBtn = null;
        if (typeof onTree === "function") {
            const picture = el("span", { class: "card-strip__icon", "aria-hidden": "true" });
            picture.innerHTML = TAB_ICONS.tree;
            this.treeBtn = el("button", {
                type: "button", id: "strip-tree-btn", class: "card-strip__btn", "data-hint": "Technology tree: how to get everything", onclick: () => onTree()
            }, picture);
        }
        this.adviserBtn = typeof onAdviser === "function" ? el("button", {
            type: "button", id: "strip-adviser-btn", class: "card-strip__btn", title: copy.button, "aria-label": copy.button, "data-hint": copy.button, onclick: () => onAdviser()
        }, el("span", { class: "card-strip__icon", "aria-hidden": "true" }, icon("radio"))) : null;
        this.node = el("div", { class: "ui card-strip", id: "card-strip", role: "toolbar", "aria-label": "Open a building" },
            this.startButton, this.startNote,
            ...touchButtons,
            ...Object.values(this.buttons).map(({ node }) => node), this.treeBtn, this.adviserBtn);
    }

    setArmyState({ count = 0, active = false } = {}) {
        if (!this.armyBtn) return;
        this.armyBtn.setAttribute("aria-pressed", String(Boolean(active)));
        this.armyBtn.setAttribute("aria-disabled", String(count === 0));
        if (this.armyBadge) this.armyBadge.textContent = count > 0 ? String(count) : "";
    }

    /** `text` names the tree and the player's key for it. */
    setTreeText(text) {
        if (!this.treeBtn || this.treeBtn.title === text) return;
        this.treeBtn.title = text;
        this.treeBtn.setAttribute("aria-label", text);
    }

    setBoxArmed(armed) {
        if (!this.boxBtn) return;
        this.boxBtn.setAttribute("aria-pressed", String(Boolean(armed)));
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
