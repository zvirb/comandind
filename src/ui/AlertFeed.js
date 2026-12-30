/**
 * Clickable top-left match alert feed (UI05 / DS22).
 *
 * Displays throttled alerts with severity stripe, count badge, optional detail,
 * click-to-jump to alert coordinates, and dismiss control. Stops pointer
 * propagation so clicks never issue orders on the battlefield beneath.
 */

import { el, icon } from "./kit/controls.js";

function stopProp(event) {
    event.stopPropagation();
}

export class AlertFeed {
    constructor({
        faction = "factionA",
        onJump = null,
        onDismiss = null,
        doc = document,
        parent = null
    } = {}) {
        this.faction = faction;
        this.onJump = onJump;
        this.onDismiss = onDismiss;
        this.doc = doc;
        this.parent = parent || doc.body;
        this.lastKey = "";

        this.root = el("div", {
            id: "alert-feed",
            class: "ui alert-feed",
            role: "region",
            "aria-label": "Match alerts",
            "aria-live": "polite",
            "data-faction": this.faction
        });
        if (this.parent) this.parent.appendChild(this.root);
    }

    render(alerts = []) {
        if (!this.root) return;
        const key = alerts.map((a) => `${a.id}:${a.count}:${a.title}:${a.detail}:${a.help || ""}:${a.iconId || ""}`).join("|");
        if (key === this.lastKey) return;
        this.lastKey = key;

        const nodes = alerts.map((alert) => {
            const hasLoc = Number.isFinite(alert.x) && Number.isFinite(alert.y);
            const hasEntities = Array.isArray(alert.entityIds) && alert.entityIds.length > 0;
            let iconNode = null;
            if (alert.iconId) {
                try {
                    iconNode = icon(alert.iconId);
                    iconNode.classList.add("alert-toast__icon");
                } catch {
                    iconNode = null;
                }
            }
            const jumpBtn = el(
                "button",
                {
                    type: "button",
                    class: "alert-toast__main",
                    title: hasLoc || hasEntities ? "Jump to location and select" : alert.title,
                    onmousedown: stopProp,
                    onpointerdown: stopProp,
                    onclick: (event) => {
                        stopProp(event);
                        if (hasLoc || hasEntities) this.onJump?.({ x: alert.x, y: alert.y }, alert);
                    }
                },
                el(
                    "span",
                    { class: "alert-toast__head" },
                    iconNode,
                    el("span", { class: "alert-toast__title" }, alert.title),
                    alert.count > 1 ? el("span", { class: "alert-toast__count" }, `×${alert.count}`) : null
                ),
                alert.detail ? el("span", { class: "alert-toast__detail" }, alert.detail) : null,
                alert.help ? el("span", { class: "alert-toast__help" }, alert.help) : null
            );

            const closeBtn = el(
                "button",
                {
                    type: "button",
                    class: "alert-toast__close",
                    "aria-label": `Dismiss ${alert.title}`,
                    title: "Dismiss",
                    onmousedown: stopProp,
                    onpointerdown: stopProp,
                    onclick: (event) => {
                        stopProp(event);
                        this.onDismiss?.(alert.id);
                    }
                },
                "×"
            );

            return el(
                "div",
                {
                    class: `alert-toast alert-toast--${alert.severity || "info"}`,
                    role: alert.severity === "critical" ? "alert" : "status",
                    "data-alert-kind": alert.kind,
                    "data-alert-id": String(alert.id)
                },
                jumpBtn,
                closeBtn
            );
        });

        this.root.replaceChildren(...nodes);
    }

    destroy() {
        this.root?.remove();
        this.root = null;
    }
}
