/**
 * UI64 — The mayor's building card: seven branches, 8-12 tiles at a time,
 * search, `People ask for` top-3, drawing/zoning/rail tools, reach preview,
 * mine-seam highlight, undo, UI56 stopped-build highlight, and touch support.
 */

import { TOWN_TECH_TREE } from "../game/townTechData.js";
import { button, el } from "./kit/controls.js";
import {
    BRANCH_IDS,
    buildMayorCatalogView,
    createBuildUndoStack,
    getHighlightedSeamsForBuilding,
    getPeopleAskForRecommendations,
    undoLastOrder
} from "./mayorBuildCardModel.js";
import { keepPlace } from "./kit/keepPlace.js";

function stopProp(event) {
    event.stopPropagation();
}

export class MayorBuildCard {
    constructor({
        region = "temperate",
        step = "camp",
        knownPlans = null,
        needs = {},
        seams = [],
        stoppedBuilds = {},
        doc = typeof document !== "undefined" ? document : null,
        parent = null,
        onSelectBuilding = null,
        onSelectTool = null,
        onUndo = null
    } = {}) {
        this.region = region;
        this.step = step;
        this.knownPlans = knownPlans;
        this.needs = needs;
        this.seams = seams;
        this.stoppedBuilds = stoppedBuilds;
        this.doc = doc;
        this.parent = parent || doc?.body || null;
        this.onSelectBuilding = onSelectBuilding;
        this.onSelectTool = onSelectTool;
        this.onUndo = onUndo;

        this.branch = BRANCH_IDS[0];
        this.search = "";
        this.page = 0;
        this.selectedBuildingId = null;
        this.activeTool = null;
        this.undoStack = createBuildUndoStack();
        this.highlightedSeams = [];
        this.lastView = null;
        this.root = null;
        this._buildDom();
    }

    _buildDom() {
        if (!this.doc) return;
        this.root = el("aside", {
            id: "mayor-build-card",
            class: "ui mayor-card",
            role: "region",
            "aria-label": "Mayor building card",
            onmousedown: stopProp,
            onpointerdown: stopProp,
            onclick: stopProp
        });
        if (this.parent) this.parent.appendChild(this.root);
    }

    setBranch(branchId) {
        if (!BRANCH_IDS.includes(branchId)) return;
        this.branch = branchId;
        this.search = "";
        this.page = 0;
        this.render();
    }

    setSearch(query) {
        this.search = String(query || "");
        this.page = 0;
        this.render();
    }

    setPage(page) {
        this.page = Math.max(0, Math.round(Number(page) || 0));
        this.render();
    }

    selectBuilding(buildingId) {
        this.selectedBuildingId = buildingId;
        this.highlightedSeams = getHighlightedSeamsForBuilding(buildingId, this.seams);
        this.onSelectBuilding?.(buildingId, { highlightedSeams: this.highlightedSeams });
        this.render();
    }

    selectTool(tool) {
        this.activeTool = tool;
        this.onSelectTool?.(tool);
        this.render();
    }

    undo() {
        const res = undoLastOrder(this.undoStack);
        this.onUndo?.(res);
        this.render();
        return res;
    }

    render() {
        return keepPlace(this.root, () => this.draw());
    }

    draw() {
        const view = buildMayorCatalogView({
            branch: this.branch,
            region: this.region,
            step: this.step,
            search: this.search,
            page: this.page,
            knownPlans: this.knownPlans,
            stoppedBuilds: this.stoppedBuilds
        });
        this.lastView = view;
        if (!this.root) return view;

        this.root.innerHTML = "";
        this.root.setAttribute("data-step", view.step);

        // Header + step badge + undo
        const header = el(
            "header",
            { class: "mayor-card__header" },
            el("span", { class: "mayor-card__title" }, `Mayor's Build Card (${view.step})`),
            button({
                label: "Undo",
                onClick: () => this.undo()
            })
        );
        this.root.appendChild(header);

        // `People ask for` (up to 3 recommendations)
        const recs = getPeopleAskForRecommendations(this.needs);
        if (recs.length > 0) {
            const recBar = el("div", { class: "mayor-card__ask", role: "group", "aria-label": "People ask for" });
            recBar.appendChild(el("span", { class: "mayor-card__ask-label" }, "People ask for:"));
            for (const r of recs) {
                recBar.appendChild(
                    el("button", {
                        type: "button",
                        class: "mayor-card__ask-btn",
                        title: r.reason,
                        onclick: () => this.selectBuilding(r.id)
                    }, `${r.name} - ${r.reason}`)
                );
            }
            this.root.appendChild(recBar);
        }

        // Search input
        const searchInput = el("input", {
            type: "search",
            class: "mayor-card__search",
            placeholder: "Search buildings by name...",
            "aria-label": "Search civilian buildings",
            value: this.search,
            oninput: (e) => this.setSearch(e.target.value)
        });
        this.root.appendChild(searchInput);

        // Seven branch tabs
        const tabs = el("div", { class: "mayor-card__branches", role: "tablist", "aria-label": "Building branches" });
        for (const id of BRANCH_IDS) {
            const active = !this.search && this.branch === id;
            tabs.appendChild(
                el("button", {
                    type: "button",
                    role: "tab",
                    "aria-selected": String(active),
                    class: `mayor-card__branch-btn${active ? " is-active" : ""}`,
                    onclick: () => this.setBranch(id)
                }, TOWN_TECH_TREE.branches[id])
            );
        }
        this.root.appendChild(tabs);

        // 8-12 tile grid (never a wall of 200+ icons)
        const grid = el("div", { class: "mayor-card__grid", role: "list" });
        for (const tile of view.tiles) {
            const cls = [
                "mayor-tile",
                tile.locked ? "is-locked" : "",
                tile.id === this.selectedBuildingId ? "is-selected" : "",
                tile.stoppedKind === "shortage" ? "is-stopped-shortage" : "",
                tile.stoppedKind === "power" ? "is-stopped-power" : ""
            ].filter(Boolean).join(" ");
            grid.appendChild(
                el(
                    "button",
                    {
                        type: "button",
                        class: cls,
                        "aria-disabled": tile.locked ? "true" : undefined,
                        "data-building-id": tile.id,
                        title: tile.lockedReason || tile.stoppedText || `${tile.name} (${tile.costText})`,
                        onclick: () => {
                            if (tile.locked) return;
                            this.selectBuilding(tile.id);
                        }
                    },
                    el("div", { class: "mayor-tile__name" }, `${tile.locked ? "🔒 " : ""}${tile.name}`),
                    el("div", { class: "mayor-tile__meta" }, `${tile.costText}  |  ${tile.jobs} jobs`),
                    el("div", { class: "mayor-tile__serves" }, tile.serves),
                    tile.lockedReason ? el("div", { class: "mayor-tile__lock-reason" }, tile.lockedReason) : null,
                    tile.stoppedText ? el("div", { class: "mayor-tile__stopped" }, `! ${tile.stoppedText}`) : null
                )
            );
        }
        this.root.appendChild(grid);

        // Pagination footer
        if (view.totalPages > 1) {
            this.root.appendChild(
                el(
                    "div",
                    { class: "mayor-card__pager" },
                    el("button", { type: "button", disabled: view.page <= 0, onclick: () => this.setPage(view.page - 1) }, "Prev"),
                    el("span", {}, `Page ${view.page + 1} / ${view.totalPages} (${view.totalMatching})`),
                    el("button", { type: "button", disabled: view.page >= view.totalPages - 1, onclick: () => this.setPage(view.page + 1) }, "Next")
                )
            );
        }

        // Drawing, zoning, road, and rail tools strip
        const tools = el("div", { class: "mayor-card__tools", role: "toolbar", "aria-label": "Drawing and zoning tools" });
        const toolList = [
            ["street-1", "Street 1"],
            ["street-2", "Street 2"],
            ["street-3", "Street 3"],
            ["road-track", "Track"],
            ["road-gravel", "Gravel"],
            ["road-asphalt", "Asphalt"],
            ...(view.tools.railwayUnlocked ? [["rail-track", "Rail Track"]] : []),
            ["zone-homes", "Zone Homes"],
            ["zone-shops", "Zone Shops"],
            ["zone-workshops", "Zone Works"],
            ["zone-free", "Zone Free"],
            ["demolish", "Take Down"]
        ];
        for (const [id, label] of toolList) {
            tools.appendChild(
                el("button", {
                    type: "button",
                    class: `mayor-card__tool-btn${this.activeTool === id ? " is-active" : ""}`,
                    "data-tool": id,
                    onclick: () => this.selectTool(id)
                }, label)
            );
        }
        this.root.appendChild(tools);

        return view;
    }

    destroy() {
        this.root?.remove?.();
        this.root = null;
    }
}
