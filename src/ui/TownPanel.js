/**
 * UI39 — Panel of a town: mayor, needs, plans and requests.
 *
 * Follows DS28 in-play menu rules: movable, closable, hideable/pinnable via
 * PanelManager, stops pointer propagation, keyboard-accessible, colour-blind
 * safe, and NEVER pauses the match.
 */

import { button, el, icon } from "./kit/controls.js";
import { buildTownPanelViewModel } from "./townPanelModel.js";
import { keepPlace } from "./kit/keepPlace.js";

function stopProp(event) {
    event.stopPropagation();
}

export class TownPanel {
    constructor({
        faction = "factionA",
        viewerSide = "factionA",
        panelManager = null,
        doc = typeof document !== "undefined" ? document : null,
        parent = null,
        onAccept = null,
        onRefuse = null,
        onPlayerRequest = null,
        onSelectTown = null,
        onSetLights = null,
        onSetPower = null,
        onClose = null
    } = {}) {
        this.faction = faction;
        this.viewerSide = viewerSide;
        this.panelManager = panelManager;
        this.doc = doc;
        this.parent = parent || doc?.body || null;
        this.onAccept = onAccept;
        this.onRefuse = onRefuse;
        this.onPlayerRequest = onPlayerRequest;
        this.onSelectTown = onSelectTown;
        this.onSetLights = onSetLights;
        this.onSetPower = onSetPower;
        this.onClose = onClose;

        // UI39 guarantee: no town panel or question ever pauses the match.
        this.pausesMatch = false;

        this.visible = false;
        this.hidden = false;
        this.pinned = false;
        this.position = { x: 24, y: 64 };
        this.currentTown = null;
        this.allTowns = [];
        this.viewModel = null;

        this.root = null;
        this._buildDom();
    }

    _buildDom() {
        if (!this.doc) return;
        this.root = el("aside", {
            id: "town-panel",
            class: "ui town-panel",
            role: "region",
            "aria-label": "Town panel",
            "data-faction": this.faction,
            hidden: true,
            onmousedown: stopProp,
            onpointerdown: (event) => {
                event.stopPropagation();
                this.isPressed = true;
                this.doc.defaultView?.addEventListener("pointerup", () => { this.isPressed = false; }, { once: true });
            },
            onclick: stopProp
        });
        this.root.style.position = "fixed";
        this.root.style.left = `${this.position.x}px`;
        this.root.style.top = `${this.position.y}px`;
        if (this.parent) this.parent.appendChild(this.root);

        this.panelManager?.register?.({
            id: "town",
            title: "Town",
            element: this.root,
            closable: true,
            resizable: false,
            onRectChange: (rect) => {
                if (rect) this.position = { x: rect.x, y: rect.y };
            },
            onVisibilityChange: (isClosed) => {
                this.visible = !isClosed;
                if (this.root) this.root.hidden = Boolean(isClosed || this.hidden);
            }
        });
    }

    /** Open the panel for a town (and optional list of all towns for multi-request switching). */
    open(town, allTowns = this.allTowns) {
        this.allTowns = Array.isArray(allTowns) ? allTowns : [];
        this.currentTown = town || null;
        this.visible = Boolean(town);
        this.hidden = false;
        if (this.panelManager?.setClosed && this.visible) {
            this.panelManager.setClosed("town", false);
        }
        this.render();
    }

    update(town, allTowns = this.allTowns) {
        this.allTowns = Array.isArray(allTowns) ? allTowns : [];
        if (town) this.currentTown = town;
        // A button that is replaced between press and release never gets its click.
        if (!this.isPressed && JSON.stringify(this.buildModel()) !== JSON.stringify(this.viewModel)) this.render();
    }

    close() {
        this.visible = false;
        if (this.root) this.root.hidden = true;
        this.panelManager?.setClosed?.("town", true);
        this.onClose?.();
    }

    hide() {
        this.hidden = true;
        if (this.root) this.root.hidden = true;
        this.render();
    }

    show() {
        this.hidden = false;
        if (this.currentTown) this.visible = true;
        this.render();
    }

    setPinned(pinned) {
        this.pinned = Boolean(pinned);
        this.root?.setAttribute("data-pinned", String(this.pinned));
        this.render();
    }

    moveTo(x, y) {
        this.position = { x: Math.round(Number(x) || 0), y: Math.round(Number(y) || 0) };
        if (this.root?.style) {
            this.root.style.left = `${this.position.x}px`;
            this.root.style.top = `${this.position.y}px`;
        }
    }

    /** The same letters as on the windows of the radar and the build menu. */
    headerButton(text, label, onclick, pressed) {
        return el("button", {
            type: "button", class: "ui-button ui-button--icon", title: label, "aria-label": label,
            "aria-pressed": pressed === undefined ? undefined : String(pressed), onclick
        }, text);
    }

    buildModel() {
        return buildTownPanelViewModel(this.currentTown, {
            viewerSide: this.viewerSide,
            isGeneva: this.faction === "factionC",
            allTowns: this.allTowns
        });
    }

    render() {
        return keepPlace(this.root, () => this.draw());
    }

    draw() {
        if (!this.root) return;
        const vm = this.buildModel();
        this.viewModel = vm;

        if (!vm || !this.visible || this.hidden) {
            this.root.hidden = true;
            return;
        }
        this.root.hidden = false;
        this.root.setAttribute("data-town-id", vm.id);
        this.root.setAttribute("aria-label", `${vm.name} town panel`);
        this.root.innerHTML = "";

        // Header (drag handle + pin/hide/close)
        const header = el(
            "header",
            { class: "town-panel__header", "data-drag-handle": "true" },
            el("span", { class: "town-panel__title" }, vm.name),
            el(
                "span",
                { class: "town-panel__controls" },
                this.headerButton("P", this.pinned ? "Unpin town panel" : "Pin town panel", () => this.setPinned(!this.pinned), this.pinned),
                this.headerButton("×", "Close town panel", () => this.close())
            )
        );
        this.root.appendChild(header);

        // Multi-town alert switcher when several towns ask at once
        if (vm.askingTowns.length > 1) {
            const bar = el("div", { class: "town-panel__asking", role: "group", "aria-label": "Towns asking for help" });
            for (const entry of vm.askingTowns) {
                const isActive = entry.id === vm.id;
                bar.appendChild(
                    el("button", {
                        type: "button",
                        class: `town-panel__asking-btn${isActive ? " is-active" : ""}`,
                        "aria-pressed": String(isActive),
                        title: entry.requestLabel,
                        onclick: () => {
                            const nextTown = this.allTowns.find((t) => t.id === entry.id);
                            if (nextTown) {
                                this.open(nextTown, this.allTowns);
                                this.onSelectTown?.(nextTown);
                            }
                        }
                    }, `! ${entry.name}`)
                );
            }
            this.root.appendChild(bar);
        }

        // Mayor portrait + temper
        const portraitHolder = el("div", { class: "town-panel__portrait" });
        portraitHolder.innerHTML = vm.mayor.portraitSvg;
        const mayorRow = el(
            "section",
            { class: "town-panel__mayor" },
            portraitHolder,
            el(
                "div",
                { class: "town-panel__mayor-info" },
                el("div", { class: "town-panel__mayor-name" }, vm.mayor.name),
                el(
                    "div",
                    { class: `town-panel__temper is-${vm.mayor.temperTone}` },
                    `${vm.mayor.temperSymbol} Mayor: ${vm.mayor.temperLabel}`
                )
            )
        );
        this.root.appendChild(mayorRow);

        // Core metrics (icons + explicit symbols & values, colour-blind safe)
        const metricGrid = el("section", { class: "town-panel__metrics", "aria-label": "Town status" });
        for (const m of Object.values(vm.metrics)) {
            let iconNode = null;
            try {
                iconNode = icon(m.iconId);
            } catch {
                iconNode = null;
            }
            metricGrid.appendChild(
                el(
                    "div",
                    { class: `town-panel__metric ${m.statusClass}`, "data-metric": m.id, title: m.help },
                    el("span", { class: "town-panel__metric-icon" }, iconNode),
                    el("span", { class: "town-panel__metric-label" }, m.label),
                    el("span", { class: "town-panel__metric-val" }, `${m.valueText} ${m.statusSymbol}`)
                )
            );
        }
        this.root.appendChild(metricGrid);

        // Current & next build plan with reason
        const buildBox = el(
            "section",
            { class: "town-panel__build", "aria-label": "Build plan" },
            el("div", { class: "town-panel__build-row" }, el("strong", {}, "Now: "), el("span", {}, vm.buildPlan.current)),
            el("div", { class: "town-panel__build-row" }, el("strong", {}, "Next: "), el("span", {}, vm.buildPlan.next)),
            el("div", { class: "town-panel__build-reason" }, vm.buildPlan.reason)
        );
        this.root.appendChild(buildBox);

        // Geneva's power contract (EC24)
        if (vm.powerContract) {
            const contract = vm.powerContract;
            const powerSwitch = contract.canSwitch
                ? button({
                    label: contract.isOn ? "Switch off" : "Switch on",
                    kind: contract.isOn ? "danger" : "primary",
                    onClick: () => this.onSetPower?.(this.currentTown, !contract.isOn)
                })
                : null;
            if (powerSwitch) powerSwitch.title = contract.isOn ? "The town goes dark and trusts you much less." : "Send power again.";
            this.root.appendChild(
                el(
                    "section",
                    { class: "town-panel__contract", role: "group", "aria-label": "Power contract" },
                    el("span", { class: "town-panel__contract-label" }, el("strong", {}, "Power contract: "), contract.label),
                    powerSwitch
                )
            );
        }

        // Controlled town lights switch (B12)
        if (vm.lights?.canControl) {
            const modeBtns = [
                { id: "on", label: "On" },
                { id: "auto", label: "Auto" },
                { id: "off", label: "Off" }
            ].map(({ id, label }) => {
                const btn = button({
                    label,
                    pressed: vm.lights.mode === id,
                    onClick: () => this.onSetLights?.(this.currentTown, id)
                });
                btn.dataset.townLightMode = id;
                return btn;
            });
            const noteText = vm.lights.goingDarkMs > 0
                ? `Going dark (${Math.ceil(vm.lights.goingDarkMs / 1000)}s)…`
                : null;
            this.root.appendChild(
                el(
                    "section",
                    { class: "town-panel__lights", role: "group", "aria-label": "Town lights" },
                    el("span", { class: "town-panel__lights-label" }, "Lights:"),
                    ...modeBtns,
                    noteText ? el("span", { class: "town-panel__lights-note", role: "status" }, noteText) : null
                )
            );
        }

        // Open request from the town (Accept / Refuse)
        if (vm.openRequest) {
            const req = vm.openRequest;
            const reqBox = el(
                "section",
                { class: "town-panel__request", role: "group", "aria-label": "Town request" },
                el("div", { class: "town-panel__request-title" }, `! Request: ${req.label}`),
                req.cause ? el("div", { class: "town-panel__request-cause" }, req.cause) : null,
                el(
                    "div",
                    { class: "town-panel__request-actions" },
                    button({
                        label: "Accept",
                        kind: "primary",
                        disabled: !req.canAnswer,
                        onClick: () => this.onAccept?.(this.currentTown, req)
                    }),
                    button({
                        label: "Refuse",
                        kind: "danger",
                        disabled: !req.canAnswer,
                        onClick: () => this.onRefuse?.(this.currentTown, req)
                    })
                )
            );
            this.root.appendChild(reqBox);
        } else {
            this.root.appendChild(
                el("section", { class: "town-panel__request is-empty" }, "No open request from this town.")
            );
        }

        // Player requests (greyed out with reason when trust is too low)
        const askSection = el(
            "section",
            { class: "town-panel__ask", "aria-label": "Ask the town" },
            el("div", { class: "town-panel__section-title" }, "Ask the town")
        );
        const list = el("div", { class: "town-panel__ask-list" });
        for (const item of vm.playerRequests) {
            const row = el(
                "div",
                { class: `town-panel__ask-item${item.enabled ? "" : " is-disabled"}` },
                button({
                    label: item.label,
                    wide: true,
                    disabledReason: item.disabledReason || undefined,
                    onClick: () => this.onPlayerRequest?.(this.currentTown, item.kind)
                }),
                item.disabledReason
                    ? el("div", { class: "town-panel__ask-reason" }, item.disabledReason)
                    : null
            );
            list.appendChild(row);
        }
        askSection.appendChild(list);
        this.root.appendChild(askSection);
    }

    destroy() {
        this.root?.remove?.();
        this.root = null;
    }
}
