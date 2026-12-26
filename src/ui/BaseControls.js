/**
 * What the player sees and clicks to build a base in a match: the build list,
 * the placement ghost, the line tool, the yellow power range, the power lines
 * and the split power bar.
 *
 * It only reads the simulation. Everything the player decides goes out as a
 * command, so it is saved, replayed and checked like any other order.
 */

import * as PIXI from "pixi.js";
import { COMMAND_TYPES } from "../core/CommandSystem.js";
import { FACTION_IDS } from "../data/gameData.js";
import { BuildingComponent, SpriteComponent, TransformComponent } from "../ecs/Component.js";
import { BUILD_MESSAGES } from "../ecs/building/BaseBuildingSystem.js";
import { linesOf } from "../ecs/economy/NetworkLines.js";
import { networkAt } from "../ecs/economy/PowerNetwork.js";
import { PIXI_COLORS } from "../theme/pixi.js";
import { PlacementGhost } from "./PlacementGhost.js";
import { LineTool } from "./lineTool.js";
import { button, el, icon } from "./kit/controls.js";
import { drawNoPower, drawReach } from "./kit/worldOverlays.js";

const YELLOW = 0xffd83d;
/** A substation that no power plant feeds: it reaches, but there is nothing to hand on. */
const EMPTY = 0x94a3b8;
const RANGE_ALPHA = 0.2;
/** Frames between two looks at the base; the pointer is followed on every move. */
const REFRESH_FRAMES = 10;

const color = (name) => PIXI_COLORS[name].color;

/** The keys of the two switches; typed text and shortcuts of the browser don't count. */
export function baseKey({ key, ctrlKey, metaKey, altKey }) {
    if (ctrlKey || metaKey || altKey) return null;
    return { b: "menu", o: "range" }[key?.toLowerCase()] ?? null;
}

/** One half of the power bar, from a power grid (see computeFactionPowerGrid) or null in the dark. */
export function powerReading(grid) {
    if (!grid) return { text: "none", fill: 0, state: "none" };
    const { totalProduced: made, totalConsumed: used } = grid;
    const state = used > made ? "low" : used > made * 0.8 && used > 0 ? "warn" : "ok";
    return { text: `${used} / ${made}`, fill: made > 0 ? Math.min(1, used / made) : used > 0 ? 1 : 0, state };
}

export class BaseControls {
    constructor({ application, camera, world, tileMap, base, power, commandSystem, selectionSystem, faction, onNotice = () => {}, onFocus = () => {} }) {
        Object.assign(this, { application, camera, world, tileMap, base, power, commandSystem, selectionSystem, faction, onNotice, onFocus });
        this.rangeOn = false;
        this.tool = null; // "place" or "line"
        this.lineTool = null;
        this.hoveredBuilding = null;
        this.pointer = null;
        this.frames = 0;
        this.listKey = "";

        this.rangeArea = new PIXI.Graphics();
        this.rangeArea.filters = [new PIXI.AlphaFilter({ alpha: RANGE_ALPHA })];
        this.rangeEdge = new PIXI.Graphics();
        this.lines = new PIXI.Graphics();
        this.placeRange = new PIXI.Graphics();
        this.ghostGraphics = new PIXI.Graphics();
        this.graphics = [this.rangeArea, this.rangeEdge, this.placeRange, this.lines, this.ghostGraphics];
        for (const graphic of this.graphics) {
            graphic.eventMode = "none";
            application.addToLayer(graphic, "effects");
        }

        this.ghost = new PlacementGhost({
            tileMap,
            graphics: this.ghostGraphics,
            rangeGraphics: this.placeRange,
            onConfirm: ({ buildingType, footprint }) => {
                this.send(COMMAND_TYPES.PLACE_BUILDING, {
                    buildingType,
                    x: (footprint.tx + footprint.width / 2) * tileMap.tileSize,
                    y: (footprint.ty + footprint.height / 2) * tileMap.tileSize,
                    tileX: footprint.tx,
                    tileY: footprint.ty
                });
                this.endTool();
            },
            onRefused: ({ reason }) => onNotice(BUILD_MESSAGES[reason] || "You can't build here.")
        });
        this.createPanel();
        this.refresh();
    }

    send(type, payload) {
        this.commandSystem.enqueue(type, payload, { tick: this.world.tick + 1, playerId: this.faction });
    }

    // ---- the panel -------------------------------------------------------

    createPanel() {
        this.meters = Object.fromEntries(["local", "global"].map((id) => {
            const fill = el("span", { class: "power-bar__fill" });
            const text = el("strong", {});
            const label = id === "local" ? "Local" : "Global";
            const node = el("div", { class: "power-bar__half", role: "group", "aria-label": `${label} power, used and made` },
                el("span", { class: "power-bar__label" }, label), text, el("span", { class: "power-bar__track" }, fill));
            return [id, { node, fill, text }];
        }));
        this.powerBar = el("div", { class: "power-bar", id: "power-bar" }, icon("power"), this.meters.local.node, this.meters.global.node);
        this.rangeButton = button({ label: "Power range (O)", wide: true, pressed: false, onClick: () => this.toggleRange() });
        this.rangeButton.id = "power-range-btn";
        this.lineButton = button({ label: "Lay a power line", wide: true, pressed: false, onClick: () => (this.tool === "line" ? this.endTool() : this.beginLine("power-line")) });
        this.lineButton.id = "power-line-btn";
        this.lineBox = el("div", { class: "base-panel__line", hidden: true });
        this.list = el("div", { class: "base-panel__list", id: "build-list" });
        this.panel = el("section", { class: "ui base-panel", id: "base-panel", "aria-label": "Build", "data-faction": this.faction },
            el("div", { class: "ui-panel" }, el("h2", {}, "Build (B)"), this.powerBar, this.rangeButton, this.lineButton, this.lineBox, this.list));
        // Game keys are read from the canvas, so using the panel must not keep the focus
        this.panel.addEventListener("mousedown", (event) => event.preventDefault());
        this.panel.addEventListener("click", () => this.onFocus());
        document.body.appendChild(this.panel);
    }

    togglePanel() {
        this.panel.classList.toggle("is-folded");
    }

    toggleRange() {
        this.rangeOn = !this.rangeOn;
        this.rangeButton.setAttribute("aria-pressed", String(this.rangeOn));
        this.drawRange();
    }

    /** The range shows when the player wants it, and by itself while a source or a line is being placed. */
    get rangeShown() {
        return this.rangeOn || this.tool === "line" || (this.tool === "place" && this.placedRange > 0);
    }

    get placedRange() {
        return this.base.buildingDefs.get(this.ghost.buildingType)?.powerRange || 0;
    }

    updateList() {
        const { queue, ready } = this.base.yardOf(this.faction);
        const options = this.base.optionsOf(this.faction).filter(({ missing }) => missing.length === 0 || missing.length === 1);
        const [current] = queue.items;
        const percent = current ? Math.floor((current.progressMs / current.buildTimeMs) * 100) : 0;
        const key = JSON.stringify([options, queue.items.map(({ itemId }) => itemId), ready, percent, current?.pausedMessage, this.ghost.buildingType]);
        if (key === this.listKey) return;
        this.listKey = key;
        const name = (id) => this.base.buildingDefs.get(id).name;
        this.list.replaceChildren(...options.map(({ id, unlocked, missing }) => {
            const isReady = ready.includes(id);
            const waiting = queue.items.filter(({ itemId }) => itemId === id).length;
            const note = isReady ? "Ready: place it"
                : !unlocked ? `Needs ${name(missing[0]).toLowerCase()}`
                    : current?.itemId === id ? (current.pausedMessage || `${percent}%`)
                        : waiting > 0 ? `Waiting ${waiting}` : this.costText(this.base.buildingDefs.get(id).costs);
            const node = el("button", {
                type: "button",
                class: `base-item${isReady ? " is-ready" : ""}${current?.itemId === id ? " is-building" : ""}`,
                style: `--progress: ${current?.itemId === id ? percent : 0}%`,
                disabled: !unlocked && !isReady,
                "data-building": id,
                "aria-pressed": this.ghost.buildingType === id ? "true" : undefined,
                title: waiting > 0 ? "Right-click to cancel" : undefined,
                onclick: () => (isReady ? this.beginPlacing(id) : this.send(COMMAND_TYPES.BUILD, { itemId: id, category: "building" })),
                oncontextmenu: (event) => {
                    event.preventDefault();
                    if (waiting > 0) this.send(COMMAND_TYPES.CANCEL_BUILD, { itemId: id });
                }
            }, el("span", { class: "base-item__name" }, name(id)), el("span", { class: "base-item__note" }, note));
            return node;
        }));
    }

    costText(costs) {
        const { resources } = this.base.rules;
        return Object.entries(costs || {}).filter(([, amount]) => amount > 0)
            .map(([type, amount]) => `${amount} ${(resources[type]?.name || type).toLowerCase()}`).join(", ");
    }

    /** Local is the network in the middle of the screen, global is every power plant the player owns. */
    updatePowerBar() {
        const power = this.power.powerOf(this.faction);
        const { camera } = this;
        const centre = camera.screenToWorld(camera.screenWidth / 2, camera.screenHeight / 2);
        const readings = {
            local: powerReading(networkAt(power, centre.x, centre.y, this.tileMap.tileSize)?.grid),
            global: powerReading(power.sources.length > 0 || power.dark.length > 0 ? power.total : null)
        };
        for (const [id, { text, fill, state }] of Object.entries(readings)) {
            const meter = this.meters[id];
            if (meter.text.textContent !== text) meter.text.textContent = text;
            meter.node.dataset.state = state;
            meter.fill.style.width = `${Math.round(fill * 100)}%`;
        }
    }

    // ---- tools -----------------------------------------------------------

    beginPlacing(buildingType) {
        this.endTool();
        const { width, height, range } = this.base.buildingDefs.get(buildingType);
        this.tool = "place";
        this.selectionSystem.toolActive = true;
        this.ghost.begin(buildingType, { width, height, weaponRangeTiles: range || 0 });
        this.near = this.base.footprintsNear(this.faction, buildingType);
        if (this.pointer) this.ghost.updateAtWorld(this.pointer.x, this.pointer.y, this.near);
        this.refresh();
    }

    beginLine(kind) {
        this.endTool();
        this.tool = "line";
        this.selectionSystem.toolActive = true;
        this.lineTool = new LineTool(kind, (order) => this.base.planLine(this.faction, order));
        this.lineButton.setAttribute("aria-pressed", "true");
        this.updateLineBox();
        this.refresh();
    }

    endTool() {
        if (!this.tool) return;
        this.tool = null;
        this.lineTool = null;
        this.ghost.cancel();
        this.selectionSystem.toolActive = false;
        this.lineButton.setAttribute("aria-pressed", "false");
        this.lineBox.hidden = true;
        this.list.hidden = false;
        this.refresh();
    }

    updateLineBox() {
        const { fromId, toId, manual, plan, via } = this.lineTool;
        const hint = fromId === null ? "Click the first substation."
            : toId === null ? (manual ? `Click the ground for each pylon, then the second substation. ${via.length} set.` : "Click the second substation.")
                : !plan.ok ? BUILD_MESSAGES[plan.reason]
                    : `${plan.posts.length} pylons: ${this.costText(plan.costs)}. Drag the line to move it.`;
        this.lineBox.hidden = false;
        this.list.hidden = true;
        this.lineBox.replaceChildren(
            el("p", { class: plan && !plan.ok ? "is-refused" : undefined, role: "status" }, hint),
            button({ label: manual ? "Suggest the path" : "Place pylons by hand", wide: true, onClick: () => { this.lineTool.setManual(!manual); this.updateLineBox(); this.drawLines(); } }),
            el("div", { class: "base-panel__row" },
                button({ label: "Build line", kind: "primary", disabled: !plan?.ok, onClick: () => this.confirmLine() }),
                button({ label: "Cancel", onClick: () => this.endTool() }))
        );
    }

    confirmLine() {
        if (!this.lineTool?.plan?.ok) return;
        this.send(COMMAND_TYPES.BUILD_LINE, this.lineTool.order);
        this.endTool();
    }

    /** The player's building at a point that can end the line being laid. */
    lineEndAt(x, y) {
        const { ends } = this.base.rules.lines[this.lineTool.kind];
        for (const entity of this.world.getEntitiesWith(BuildingComponent, TransformComponent)) {
            const building = entity.getComponent(BuildingComponent);
            if (!entity.active || building.faction !== this.faction || !ends.includes(building.buildingType)) continue;
            const at = entity.getComponent(TransformComponent);
            if (Math.abs(x - at.x) <= building.footprintWidth / 2 && Math.abs(y - at.y) <= building.footprintHeight / 2) return entity.id;
        }
        return null;
    }

    // ---- input: each returns whether the panel took it ---------------------

    toWorld(event) {
        this.pointer = this.camera.screenToWorld(event.clientX, event.clientY, this.application.view);
        return this.pointer;
    }

    onMouseMove(event) {
        const { x, y } = this.toWorld(event);
        if (this.tool === "place") {
            const before = this.ghost.lastEvaluation?.footprint;
            const { footprint } = this.ghost.updateAtWorld(x, y, this.near);
            if (this.placedRange > 0 && (before?.tx !== footprint.tx || before?.ty !== footprint.ty)) this.drawRange();
        } else if (this.tool === "line") {
            const { tileSize } = this.tileMap;
            if (this.lineTool.drag({ x: x / tileSize, y: y / tileSize })) this.updateLineBox();
            this.drawLines();
        }
    }

    onMouseDown(event) {
        if (!this.tool) return;
        const { x, y } = this.toWorld(event);
        if (event.button === 2) {
            if (this.tool === "place" || !this.lineTool.undo()) this.endTool();
            else {
                this.updateLineBox();
                this.drawLines();
            }
        } else if (event.button === 0) {
            if (this.tool === "place") {
                this.ghost.updateAtWorld(x, y, this.near);
                this.ghost.tryPlace();
                return;
            }
            const { tileSize } = this.tileMap;
            this.lineTool.press(this.lineEndAt(x, y), { x: x / tileSize, y: y / tileSize });
            this.updateLineBox();
            this.drawLines();
        }
    }

    onMouseUp() {
        if (this.lineTool) this.lineTool.release();
    }

    onKeyDown(event) {
        if (event.key === "Escape" && this.tool) {
            this.endTool();
            return true;
        }
        if (event.key === "Enter" && this.lineTool) {
            this.confirmLine();
            return true;
        }
        const key = baseKey(event);
        if (key === "menu") this.togglePanel();
        if (key === "range") this.toggleRange();
        return key !== null;
    }

    // ---- drawing -----------------------------------------------------------

    drawRange() {
        this.rangeArea.clear();
        this.rangeEdge.clear();
        if (!this.rangeShown) return;
        const { tileSize } = this.tileMap;
        const power = this.power.powerOf(this.faction);
        const circles = { [YELLOW]: [], [EMPTY]: [] };
        for (const source of power.sources) {
            const fed = power.networkOf.get(source.id).grid.totalProduced > 0;
            circles[fed ? YELLOW : EMPTY].push({ x: source.x, y: source.y, r: source.range * tileSize });
        }
        const spot = this.tool === "place" && this.ghost.lastEvaluation?.footprint;
        if (spot && this.placedRange > 0) {
            circles[YELLOW].push({
                x: (spot.tx + spot.width / 2) * tileSize, y: (spot.ty + spot.height / 2) * tileSize, r: this.placedRange * tileSize
            });
        }
        for (const [tint, list] of Object.entries(circles)) {
            if (list.length > 0) drawReach(this.rangeArea, this.rangeEdge, list, Number(tint));
        }
    }

    /** Cables between posts, the bolt over dark buildings, and the line being laid. */
    drawLines() {
        const g = this.lines.clear();
        const { tileSize } = this.tileMap;
        const at = (entity) => entity.getComponent(TransformComponent);
        for (const faction of FACTION_IDS) {
            for (const line of linesOf(this.world, faction)) {
                const chain = [
                    this.world.getEntityById(line.from),
                    ...line.tiles.map((_, index) => line.posts.get(index)),
                    this.world.getEntityById(line.to)
                ];
                for (let i = 1; i < chain.length; i++) {
                    if (chain[i - 1]?.active && chain[i]?.active) drawCables(g, at(chain[i - 1]), at(chain[i]), line.stands);
                }
            }
        }
        for (const { x, y } of this.power.powerOf(this.faction).dark) drawNoPower(g, x, y);
        if (this.lineTool) this.drawLineTool(g, tileSize);
    }

    drawLineTool(g, tileSize) {
        const { plan, fromId, toId, via } = this.lineTool;
        const tint = color(plan && !plan.ok ? "signal-place-bad" : "signal-place-ok");
        const scaled = (p) => ({ x: p.x * tileSize, y: p.y * tileSize });
        let points = plan?.points.map(scaled) ?? [];
        if (toId === null && fromId !== null) {
            points = [this.world.getEntityById(fromId)?.getComponent(TransformComponent), ...via.map(([x, y]) => scaled({ x: x + 0.5, y: y + 0.5 })), this.pointer].filter(Boolean);
        }
        for (const [width, c, alpha] of [[7, 0x0b0d10, 0.6], [3.5, tint, 1]]) {
            points.forEach(({ x, y }, i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
            g.stroke({ width, color: c, alpha });
        }
        const { ends } = this.base.rules.lines[this.lineTool.kind];
        for (const { entity, x, y, halfWidth, halfHeight } of this.power.powerOf(this.faction).sources) {
            if (!ends.includes(entity.getComponent(BuildingComponent).buildingType)) continue;
            const picked = entity.id === fromId || entity.id === toId;
            g.rect(x - halfWidth - 4, y - halfHeight - 4, halfWidth * 2 + 8, halfHeight * 2 + 8)
                .stroke({ width: picked ? 5 : 2.5, color: picked ? YELLOW : color("signal-place-ok") });
        }
        for (const { x, y } of points.slice(1, -1)) g.circle(x, y, 7).fill(tint).stroke({ width: 2, color: 0x0b0d10 });
        for (const [x, y] of via) {
            g.rect(x * tileSize, y * tileSize, tileSize, tileSize).stroke({ width: 2.5, color: YELLOW });
        }
    }

    /** Buildings without power stop moving and turn grey. */
    showDarkBuildings() {
        for (const entity of this.world.getEntitiesWith(BuildingComponent, SpriteComponent)) {
            const sprite = entity.getComponent(SpriteComponent).sprite;
            const { powered } = entity.getComponent(BuildingComponent);
            if (!sprite || sprite.shownPowered === powered || (powered && sprite.shownPowered === undefined)) continue;
            sprite.shownPowered = powered;
            sprite.tint = powered ? 0xffffff : 0x7a8290;
            sprite.setAnimation?.(powered ? "idle" : "unpowered");
        }
    }

    refresh() {
        this.updateList();
        this.updatePowerBar();
        this.drawRange();
        this.drawLines();
        this.showDarkBuildings();
    }

    update() {
        if (++this.frames % REFRESH_FRAMES === 0) this.refresh();
    }

    shiftPosition(shift) {
        this.lineTool?.shiftPosition(shift);
        if (this.tool === "place") this.near = this.base.footprintsNear(this.faction, this.ghost.buildingType);
        this.refresh();
    }

    destroy() {
        this.selectionSystem.toolActive = false;
        for (const graphic of this.graphics) graphic.destroy();
        this.panel.remove();
    }
}

/** Two hanging wires between two posts. A line that carries nothing is grey. */
function drawCables(g, a, b, live) {
    const sag = Math.min(18, Math.hypot(b.x - a.x, b.y - a.y) * 0.06);
    for (const [width, c, alpha] of [[4, 0x0b0d10, 0.35], [1.75, live ? 0xf4d35e : 0x8a929e, 0.95]]) {
        for (const side of [-8, 8]) {
            g.moveTo(a.x + side, a.y - 14).quadraticCurveTo((a.x + b.x) / 2 + side, (a.y + b.y) / 2 - 14 + sag * 2, b.x + side, b.y - 14);
        }
        g.stroke({ width, color: c, alpha });
    }
}
