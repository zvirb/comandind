/**
 * The technology tree of the player's side in a match (UI101): a column for each
 * tier, a row for each kind of thing. Picking one shows the way to it step by
 * step, where it is made and what it opens; every name there is a link, and
 * `Show in the build menu` and `Go to` lead back to the battlefield.
 */

import { TIERS } from "../ecs/building/techTree.js";
import { ICONS } from "../theme/icons.js";
import { TAB_ICONS } from "../theme/tabIcons.js";
import { formatBuildTime } from "./BuildTooltip.js";
import { isRecipeCost, resourceDisplayName } from "./kit/cameo.js";
import { button, el, icon } from "./kit/controls.js";
import { openDialog } from "./kit/dialog.js";
import { keepPlace, placeOf, restorePlace, savePlace } from "./kit/keepPlace.js";
import { TREE_GROUPS, readTechFacts, stepsTo, techTreeOfMatch, techTreeStates, tierNeeds, tierNodeId } from "./techTreeModel.js";

const PLACE = "tech-tree";
const PICKED = "tech-tree-picked";
/** Frames between two looks at the match while the tree is open. */
const REFRESH_FRAMES = 20;
const STATE_ICONS = { have: "done", locked: "lock" };
const DOT = "•";
const SIGNS = { buildings: "base", defences: "defence", infantry: "infantry", vehicles: "vehicles", air: "air", ships: "ships" };

const sentence = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

export class TechTreeScreen {
    /**
     * @param {object} options
     * @param {object} options.base - BaseBuildingSystem of the match
     * @param {string} options.playerId
     * @param {(ctx: object, width: number, height: number, itemId: string) => ?boolean} [options.drawPicture] - null where nothing is drawn yet
     * @param {(node: object) => void} options.onShow - open the card that makes it
     * @param {(itemId: string) => void} options.onGoTo - select the nearest one of the player's and look at it
     */
    constructor({ base, playerId, faction = null, startId = null, drawPicture = () => {}, onShow = () => {}, onGoTo = () => {}, onClose = () => {}, doc = document }) {
        Object.assign(this, { base, playerId, drawPicture, onShow, onGoTo, doc });
        this.tree = techTreeOfMatch(base, playerId);
        const before = placeOf(PICKED);
        this.group = (!startId && before?.group) || "all";
        this.pickedId = [startId, before?.pickedId].find((id) => this.tree.nodes.has(id)) ?? null;
        this.back = [];
        this.pictures = [];
        this.frames = 0;
        this.key = "";
        this.filters = el("div", { class: "tech-tree__filters", role: "group", "aria-label": "Show" });
        this.grid = el("div", { class: "tech-tree__grid", tabindex: "-1" });
        this.details = el("aside", { class: "tech-tree__details", "aria-label": "What you picked", tabindex: "-1" });
        this.dialog = openDialog({
            id: "tech-tree",
            title: "Technology tree",
            panelClass: "tech-tree",
            body: [this.filters, el("div", { class: "tech-tree__main" }, this.grid, this.details)],
            placeId: PLACE,
            actions: [{ id: "tech-tree-close", label: "Close", kind: "primary", onClick: (_, dialog) => dialog.close() }],
            onClose: () => {
                savePlace(PICKED, this.dialog.panel, { group: this.group, pickedId: this.pickedId });
                onClose();
            },
            doc
        });
        this.dialog.element.dataset.faction = faction ?? this.tree.faction;
        // A click beside the window closes it (docs/design-system/start-finish-cancel.md)
        this.dialog.element.addEventListener("click", ({ target }) => { if (target === this.dialog.element) this.close(); });
        this.refresh();
        if (startId) this.scrollToPicked();
        else restorePlace(PLACE, this.dialog.panel);
    }

    isOpen() {
        return this.dialog.isOpen();
    }

    close() {
        this.dialog.close();
    }

    /** Called every frame: the tree follows the match. */
    update() {
        if (++this.frames % REFRESH_FRAMES === 0) this.refresh();
    }

    refresh() {
        const facts = readTechFacts(this.base, this.playerId);
        const key = JSON.stringify([[...facts.counts], [...facts.owned], facts.researched, facts.research?.tier, facts.upgrades, this.group, this.pickedId]);
        if (key === this.key) return;
        this.key = key;
        this.states = techTreeStates(this.tree, facts);
        this.pictures = [];
        keepPlace(this.dialog.panel, () => {
            this.drawFilters();
            this.drawGrid();
            this.drawDetails();
        });
    }

    node(id) {
        return this.tree.nodes.get(id);
    }

    pick(id, { remember = true } = {}) {
        if (id === this.pickedId) return;
        if (remember && this.pickedId) this.back.push(this.pickedId);
        this.pickedId = id;
        const { group } = this.node(id);
        if (this.group !== "all" && group && group !== this.group) this.group = "all";
        this.refresh();
        this.details.scrollTop = 0;
    }

    /** A link in the details: the tree follows it too. */
    follow(id) {
        this.pick(id);
        this.scrollToPicked();
        this.details.focus({ preventScroll: true });
    }

    scrollToPicked() {
        this.grid.querySelector("[aria-pressed=true]")?.scrollIntoView?.({ block: "center", inline: "nearest" });
    }

    picture(node, width, height, className) {
        const canvas = el("canvas", { class: className, width, height, "aria-hidden": "true" });
        const ctx = canvas.getContext?.("2d");
        const itemId = node.itemId && !node.upgrade ? node.itemId : node.pictureId;
        if (!ctx || !itemId) return canvas;
        if (this.drawPicture(ctx, width, height, itemId) === null) { // none is drawn yet: the sign of its kind
            const sign = el("span", { class: `${className} tech-tree__sign`, "aria-hidden": "true" });
            sign.innerHTML = TAB_ICONS[SIGNS[node.group]] ?? "";
            return sign;
        }
        this.pictures.push({ ctx, width, height, itemId });
        return canvas;
    }

    /** The pictures have arrived after the tree was opened. */
    repaint() {
        for (const { ctx, width, height, itemId } of this.pictures) this.drawPicture(ctx, width, height, itemId);
    }

    drawFilters() {
        const used = new Set([...this.tree.nodes.values()].map(({ group }) => group));
        const groups = [{ id: "all", label: "All" }, ...TREE_GROUPS.filter(({ id }) => used.has(id))];
        this.filters.replaceChildren(
            ...groups.map(({ id, label }) => {
                const node = button({
                    label, pressed: id === this.group, onClick: () => {
                        this.group = id;
                        this.refresh();
                        this.grid.scrollTop = 0;
                    }
                });
                node.dataset.group = id;
                return node;
            }),
            el("span", { class: "tech-tree__key" },
                el("span", { class: "is-have" }, icon("done"), "You have it"),
                el("span", { class: "is-open" }, el("span", { class: "tech-tree__dot" }, DOT), "Available now"),
                el("span", { class: "is-locked" }, icon("lock"), "Needs something first")));
    }

    drawGrid() {
        const steps = this.pickedId ? stepsTo(this.tree, this.states, this.pickedId) : [];
        const way = new Map(steps.slice(0, -1).filter(({ done }) => !done).map(({ id }, index) => [id, index + 1]));
        const opens = new Set(this.pickedId ? [...this.node(this.pickedId).opens, ...this.node(this.pickedId).makes] : []);
        const nodes = [...this.tree.nodes.values()];
        this.grid.replaceChildren(
            ...TIERS.map((tier) => this.tierHead(tier, way)),
            ...TREE_GROUPS.filter(({ id }) => this.group === "all" || this.group === id).flatMap(({ id, label }) => {
                const inGroup = nodes.filter(({ group }) => group === id).sort((a, b) => a.depth - b.depth);
                if (inGroup.length === 0) return [];
                return [
                    el("h3", { class: "tech-tree__group" }, label),
                    ...TIERS.map((tier) => el("div", { class: "tech-tree__cell", role: "group", "aria-label": `${label}, tier ${tier}` },
                        ...inGroup.filter((node) => node.tier === tier).map((node) => this.tile(node, way, opens))))
                ];
            }));
    }

    tierHead(tier, way) {
        if (tier === 1) {
            return el("div", { class: "tech-tree__tier is-have" }, el("strong", {}, "Tier 1"), el("span", {}, "From the start"));
        }
        const id = tierNodeId(tier);
        const { state, working } = this.states.get(id);
        const text = working ? "Research under way"
            : state === "have" ? "Researched"
                : state === "open" ? "Research it at your headquarters"
                    : `Needs ${sentence([...(this.states.get(id).missingTier ? [`tier ${tier - 1}`] : []), ...tierNeeds(this.tree, tier).filter((need) => this.states.get(need).count === 0).map((need) => this.node(need).name)])}`;
        return el("button", {
            type: "button", class: this.classesOf(id, "tech-tree__tier", way), "data-tech": id, "aria-pressed": String(id === this.pickedId),
            onclick: () => this.pick(id)
        }, this.stepMark(id, way), el("strong", {}, `Tier ${tier}`), el("span", {}, text));
    }

    classesOf(id, name, way, opens = null) {
        return [name, `is-${this.states.get(id).state}`, way.has(id) && "is-way", opens?.has(id) && "is-opened"].filter(Boolean).join(" ");
    }

    stepMark(id, way) {
        return way.has(id) ? el("b", { class: "tech-tree__step", title: `Step ${way.get(id)}` }, String(way.get(id))) : null;
    }

    stateMark(id) {
        const { state, count } = this.states.get(id);
        return el("span", { class: "tech-tree__mark", "aria-hidden": "true" },
            STATE_ICONS[state] ? icon(STATE_ICONS[state]) : el("span", { class: "tech-tree__dot" }, DOT), count > 1 ? String(count) : null);
    }

    stateText(id) {
        const node = this.node(id);
        const { state, missing, missingTier, count, working } = this.states.get(id);
        if (working) return "Research under way";
        if (state === "have") return node.kind === "building" ? `You have ${count}` : "Researched";
        if (state === "open") return node.kind === "ability" && !node.upgrade ? "Ready to use" : node.kind === "tier" ? "Can be researched now" : count > 0 ? `Available now. You have ${count}` : "Available now";
        return `Needs ${sentence([...missing.map((need) => this.node(need).name), ...(missingTier ? [`tier ${missingTier} research`] : [])])}`;
    }

    tile(node, way, opens) {
        return el("button", {
            type: "button", class: this.classesOf(node.id, "tech-tree__tile", way, opens), "data-tech": node.id,
            "aria-pressed": String(node.id === this.pickedId), "aria-label": `${node.name}. ${this.stateText(node.id)}`,
            onclick: () => this.pick(node.id)
        }, this.picture(node, 72, 54, "tech-tree__picture"), el("span", { class: "tech-tree__name" }, node.name), this.stateMark(node.id), this.stepMark(node.id, way));
    }

    link(id, { mark = true } = {}) {
        const node = this.node(id);
        return el("button", {
            type: "button", class: `tech-tree__link is-${this.states.get(id).state}`, "data-link": id, title: this.stateText(id), onclick: () => this.follow(id)
        }, mark ? this.stateMark(id) : null, el("span", {}, node.name));
    }

    links(heading, ids) {
        return ids.length === 0 ? null : el("section", {}, el("h4", {}, heading), el("div", { class: "tech-tree__links" }, ...ids.map((id) => this.link(id))));
    }

    drawDetails() {
        if (!this.pickedId) {
            this.details.replaceChildren(el("p", { class: "tech-tree__hint" }, "Pick anything to see how to get it, where it is made and what it opens."));
            return;
        }
        const node = this.node(this.pickedId);
        const { state, count } = this.states.get(node.id);
        const steps = stepsTo(this.tree, this.states, node.id).slice(0, -1);
        const costs = isRecipeCost(node.costs) ? Object.entries(node.costs).filter(([, amount]) => amount > 0) : [];
        const standing = node.makers.filter((id) => this.states.get(id).count > 0);
        const placedAt = node.partOf.filter((id) => this.tree.nodes.has(id));
        // A building of the player's, or the one that makes the unit
        const goTo = count > 0 ? [node.id] : standing;
        const canShow = state !== "locked" && (node.kind === "tier" || Boolean(node.itemId));
        this.details.replaceChildren(
            this.back.length > 0 ? button({
                label: `Back to ${this.node(this.back.at(-1)).name}`, onClick: () => {
                    this.pick(this.back.pop(), { remember: false });
                    this.scrollToPicked();
                }
            }) : "",
            el("div", { class: "tech-tree__title" },
                node.kind === "tier" ? "" : this.picture(node, 144, 108, "tech-tree__portrait"),
                el("div", {}, el("h3", {}, node.name),
                    el("p", { class: `tech-tree__state is-${state}`, role: "status" }, this.stateMark(node.id), this.stateText(node.id)))),
            node.text ? el("p", { class: "tech-tree__text" }, node.text) : "",
            costs.length > 0 || node.seconds > 0 ? el("p", { class: "tech-tree__costs" },
                ...costs.map(([id, amount]) => el("span", { title: resourceDisplayName(id), "aria-label": `${amount} ${resourceDisplayName(id)}` },
                    ICONS[`res-${id}`] ? icon(`res-${id}`) : resourceDisplayName(id), String(amount))),
                node.seconds > 0 ? el("span", {}, formatBuildTime(node.seconds)) : null) : "",
            el("div", { class: "tech-tree__actions" },
                canShow && standing.length > 0 && !node.isYard ? this.action("tech-tree-show", "Show in the build menu", () => this.onShow(node)) : null,
                ...goTo.slice(0, 2).map((id) => this.action(null, `Go to ${this.node(id).name}`, () => this.onGoTo(this.node(id).itemId)))),
            steps.length > 0 ? el("section", {},
                el("h4", {}, state === "locked" ? "How to get it" : "What it took"),
                el("ol", { class: "tech-tree__steps" }, ...steps.map(({ id, done }) => el("li", { class: done ? "is-done" : "" }, this.link(id))))) : "",
            this.links(node.kind === "building" && node.isYard ? "Unpack it from" : node.kind === "tier" ? "Researched at" : node.kind === "building" ? "Built at" : node.kind === "unit" ? "Trained or made at" : "Used or bought at", node.makers) ?? "",
            this.links("Stands beside", placedAt) ?? "",
            this.links("Makes and can do", node.makes) ?? "",
            this.links("Opens", node.opens) ?? "");
    }

    /** Lead back to the battlefield. */
    action(id, label, run) {
        const node = button({ label, kind: "primary", onClick: () => { this.close(); run(); } });
        if (id) node.id = id;
        return node;
    }
}
