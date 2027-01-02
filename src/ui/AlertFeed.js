/**
 * Clickable top-left match alert feed (UI05 / DS22).
 *
 * Displays throttled alerts with severity stripe, count badge, optional detail,
 * click-to-jump to alert coordinates, and dismiss control. After a few seconds
 * an alert is down to its icon and opens under the pointer or the keyboard (UI95). Stops pointer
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
        const key = alerts.map((a) => `${a.id}:${a.count}:${a.title}:${a.detail}:${a.help || ""}:${a.iconId || ""}:${Boolean(a.isSmall)}`).join("|");
        if (key === this.lastKey) return;
        this.lastKey = key;
        // The list is built anew: whoever stands on an alert with the keyboard stays there
        const focused = this.root.contains(this.doc.activeElement) ? this.doc.activeElement : null;
        const focusedId = focused?.closest("[data-alert-id]")?.dataset.alertId;
        const focusedClass = focused?.className;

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
                    title: hasLoc || hasEntities ? `${alert.title}: show the place. Press again for the next one.` : alert.title,
                    "aria-label": [alert.title, alert.count > 1 && !alert.title.includes(String(alert.count)) ? `×${alert.count}` : "", alert.detail].filter(Boolean).join(", "),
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
                    alert.count > 1 && !alert.title.includes(String(alert.count)) ? el("span", { class: "alert-toast__count" }, `×${alert.count}`) : null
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
                    title: "Close all of this kind until it is over",
                    onmousedown: stopProp,
                    onpointerdown: stopProp,
                    onclick: (event) => {
                        stopProp(event);
                        this.onDismiss?.(alert.id);
                    }
                },
                icon("close")
            );

            return el(
                "div",
                {
                    class: `alert-toast alert-toast--${alert.severity || "info"}${alert.isSmall ? " is-small" : ""}`,
                    role: alert.severity === "critical" ? "alert" : "status",
                    "data-alert-kind": alert.kind,
                    "data-alert-id": String(alert.id)
                },
                jumpBtn,
                closeBtn
            );
        });

        this.root.replaceChildren(...nodes, ...(this.hintButton ? [this.hintButton] : []));
        if (focusedId) {
            this.root.querySelector(`[data-alert-id="${focusedId}"] .${focusedClass}`)?.focus({ preventScroll: true });
        }
    }

    /** A button below the alerts that opens the last hint again (UI91). */
    setHintButton(onOpen) {
        this.hintButton = el("button", {
            type: "button", class: "alert-feed__hints", title: "Show the last hint again", "aria-label": "Hints",
            onmousedown: stopProp, onpointerdown: stopProp,
            onclick: (event) => {
                stopProp(event);
                onOpen();
            }
        }, icon("radio"), "Hints");
        this.root.append(this.hintButton);
    }

    /** Start below the top bar where that reaches over the alerts, as on a phone. */
    keepBelow(bar) {
        const reaches = bar && bar.y < 44 && bar.x < 328;
        const top = reaches ? Math.max(44, Math.round(bar.y + bar.height) + 4) : 44;
        if (top === this.top || !this.root) return;
        this.top = top;
        this.root.style.setProperty("--alert-feed-bar", `${top}px`);
    }

    /** The rects of the alerts on the screen, for what must not lie on them. */
    openRects() {
        return [...(this.root?.children ?? [])].map((node) => node.getBoundingClientRect());
    }

    destroy() {
        this.root?.remove();
        this.root = null;
    }
}
