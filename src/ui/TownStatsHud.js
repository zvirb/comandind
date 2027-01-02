/**
 * UI65 — Top summary bar, drill-down cards, 9 colour-blind-safe overlay
 * toggles, building/home inspector, and hourly charts for a town.
 */

import { el } from "./kit/controls.js";
import {
    OVERLAY_LAYERS,
    buildHistoryChartSvg,
    buildMapOverlay,
    buildTownStatsSummary,
    inspectTownBuilding
} from "./townStatsModel.js";
import { keepPlace } from "./kit/keepPlace.js";

function stopProp(event) {
    event.stopPropagation();
}

export class TownStatsHud {
    constructor({
        doc = typeof document !== "undefined" ? document : null,
        parent = null,
        onOverlayChange = null
    } = {}) {
        this.doc = doc;
        this.parent = parent || doc?.body || null;
        this.onOverlayChange = onOverlayChange;

        this.activeCardId = null;
        this.activeOverlayId = null;
        this.inspected = null;
        this.lastTown = null;
        this.lastSummary = null;
        this.root = null;
        this._buildDom();
    }

    _buildDom() {
        if (!this.doc) return;
        this.root = el("div", {
            id: "town-stats-hud",
            class: "ui town-stats-hud",
            role: "region",
            "aria-label": "Town figures",
            onmousedown: stopProp,
            onpointerdown: stopProp,
            onclick: stopProp
        });
        if (this.parent) this.parent.appendChild(this.root);
    }

    setOverlay(layerId) {
        this.activeOverlayId = this.activeOverlayId === layerId ? null : layerId;
        const overlay = this.activeOverlayId && this.lastTown
            ? buildMapOverlay(this.lastTown, this.activeOverlayId)
            : null;
        this.onOverlayChange?.(overlay);
        this.render(this.lastTown);
        return overlay;
    }

    inspectBuilding(building) {
        this.inspected = building ? inspectTownBuilding(building, this.lastTown || {}) : null;
        this.render(this.lastTown);
        return this.inspected;
    }

    toggleCard(cardId) {
        this.activeCardId = this.activeCardId === cardId ? null : cardId;
        this.render(this.lastTown);
    }

    render(town) {
        return keepPlace(this.root, () => this.draw(town));
    }

    draw(town) {
        if (!town) return null;
        this.lastTown = town;
        const summary = buildTownStatsSummary(town);
        this.lastSummary = summary;
        if (!this.root) return summary;

        this.root.innerHTML = "";

        // 1. Compact top summary bar
        const bar = el("div", { class: "town-stats-bar", role: "toolbar", "aria-label": "Town summary" });
        for (const card of Object.values(summary.cards)) {
            const isOpen = this.activeCardId === card.id;
            bar.appendChild(
                el(
                    "button",
                    {
                        type: "button",
                        class: `town-stats-pill${isOpen ? " is-active" : ""}`,
                        "aria-pressed": String(isOpen),
                        "data-card": card.id,
                        onclick: () => this.toggleCard(card.id)
                    },
                    el("span", { class: "town-stats-pill__label" }, card.label),
                    el("span", { class: "town-stats-pill__val" }, card.value)
                )
            );
        }
        this.root.appendChild(bar);

        // 2. Nine colour-blind-safe overlay buttons (one at a time)
        const overlays = el("div", { class: "town-stats-overlays", role: "group", "aria-label": "Map overlays" });
        for (const layer of OVERLAY_LAYERS) {
            const active = this.activeOverlayId === layer.id;
            overlays.appendChild(
                el(
                    "button",
                    {
                        type: "button",
                        class: `town-overlay-btn${active ? " is-active" : ""}`,
                        "aria-pressed": String(active),
                        "data-overlay": layer.id,
                        title: `${layer.label} (${layer.goodLabel} vs ${layer.badLabel})`,
                        onclick: () => this.setOverlay(layer.id)
                    },
                    `${layer.symbol} ${layer.label}`
                )
            );
        }
        this.root.appendChild(overlays);

        // 3. Active drill-down card (figures + 1-sentence why)
        if (this.activeCardId && summary.cards[this.activeCardId]) {
            const c = summary.cards[this.activeCardId];
            const cardEl = el("section", { class: "town-stats-card", role: "region", "aria-label": `${c.label} details` });
            cardEl.appendChild(el("div", { class: "town-stats-card__title" }, `${c.label}: ${c.value}`));
            if (c.id === "people") {
                cardEl.appendChild(el("div", { class: "town-stats-card__grid" },
                    `Came: +${c.came}  |  Born: +${c.born}  |  Left: -${c.left}  |  Died: -${c.died}`
                ));
            } else if (c.id === "food" || c.id === "money") {
                cardEl.appendChild(el("div", { class: "town-stats-card__grid" },
                    `Made: ${c.made}  |  Used: ${c.used}  |  Bought: ${c.bought}  |  Sold: ${c.sold}`
                ));
            } else if (c.id === "jobs") {
                cardEl.appendChild(el("div", { class: "town-stats-card__grid" },
                    `Filled: ${c.filledJobs}  |  Open: ${c.freeJobs}`
                ));
            }
            cardEl.appendChild(el("div", { class: "town-stats-card__why" }, c.why));
            this.root.appendChild(cardEl);
        }

        // 4. Optional hourly charts row (people, food, money)
        const history = town.historySeries || {};
        if (history.people || history.food || history.money) {
            const charts = el("section", { class: "town-stats-charts", "aria-label": "Hourly charts" });
            const specs = [
                ["People", history.people || [summary.people], "#7ae59b"],
                ["Food", history.food || [summary.food], "#f6c453"],
                ["Money", history.money || [summary.money], "#67b7dc"]
            ];
            for (const [label, data, stroke] of specs) {
                const wrap = el("div", { class: "town-chart" }, el("div", { class: "town-chart__label" }, label));
                const svgBox = el("div", {});
                svgBox.innerHTML = buildHistoryChartSvg(data, { stroke, label: `${label} history` });
                wrap.appendChild(svgBox);
                charts.appendChild(wrap);
            }
            this.root.appendChild(charts);
        }

        // 5. Building / Home inspector
        if (this.inspected) {
            const box = el("section", { class: "town-inspector", "aria-label": "Building inspector" });
            box.appendChild(el("div", { class: "town-inspector__title" }, this.inspected.title));
            if (this.inspected.kind === "home") {
                box.appendChild(el("div", {}, `Family: ${this.inspected.members}/${this.inspected.capacity}`));
                box.appendChild(el("div", {}, `Work: ${this.inspected.workplace}  |  School: ${this.inspected.school}`));
                box.appendChild(el("div", { class: "town-stats-card__why" }, this.inspected.summary));
            } else {
                box.appendChild(el("div", {}, `People: ${this.inspected.workers}/${this.inspected.workersNeeded}`));
                box.appendChild(el("div", {}, `In: ${this.inspected.input}  ->  Out: ${this.inspected.output}`));
                box.appendChild(el("div", { class: "town-stats-card__why" }, this.inspected.status));
            }
            this.root.appendChild(box);
        }

        return summary;
    }

    destroy() {
        this.root?.remove?.();
        this.root = null;
    }
}
