/**
 * What the player sees and clicks to build a base in a match: the build list,
 * the placement ghost, the tool for lines between bases, the orders of a line
 * that was clicked, the yellow power range and the split power bar.
 *
 * It only reads the simulation. Everything the player decides goes out as a
 * command, so it is saved, replayed and checked like any other order.
 */

import * as PIXI from "pixi.js";
import { COMMAND_TYPES } from "../core/CommandSystem.js";
import { FACTION_IDS, canEndLine, producerCapabilityForUnit, resolveForFaction } from "../data/gameData.js";
import { hasBuildingCapability } from "../data/capabilities.js";
import { BASE_REACH_TILES, baseAt, basesOf } from "../game/baseStocks.js";
import { lineKey, lineOrder } from "../game/lineOrders.js";
import { AtlasSprite } from "../rendering/AtlasSprite.js";
import { BuildingComponent, SpriteComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { BUILD_MESSAGES } from "../ecs/building/BaseBuildingSystem.js";
import { refundOf } from "../ecs/building/BuildingProgressSystem.js";
import { REPAIR_STATES, repairCost } from "../ecs/combat/RepairSystem.js";
import { sideOf } from "../ecs/combat/targeting.js";
import { MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import { LinePostComponent, distanceToPath, isPumpingRig, linesOf } from "../ecs/economy/NetworkLines.js";
import { formatUnitPanicStatus } from "../ecs/emotion/panic.js";
import { AnimalComponent, FarmComponent } from "../ecs/ResourceComponents.js";
import { herdText } from "../game/livestock.js";
import { DIESEL_BURN, FARM_TIERS } from "../game/resources.js";
import { networkAt } from "../ecs/economy/PowerNetwork.js";
import { cleanEnergySpeed, dirtyPowerTrickleTooltip, isCleanPowerGenerator, isDirtyPowerGenerator, runningPowerOf } from "../ecs/economy/PowerGrid.js";
import { SteppedValue } from "../rendering/steppedValue.js";
import { PIXI_COLORS } from "../theme/pixi.js";
import { PlacementGhost } from "./PlacementGhost.js";
import { LineTool } from "./lineTool.js";
import { button, el } from "./kit/controls.js";
import { cameo } from "./kit/cameo.js";
import { CameoSheet } from "./cameoAtlas.js";
import { getFactionResources } from "../game/matchState.js";
import { drawAirLink, drawLine, drawPickedLine } from "./kit/lineArt.js";
import { drawNoPower, drawReach } from "./kit/worldOverlays.js";

const YELLOW = 0xffd83d;
/** A substation that no power plant feeds: it reaches, but there is nothing to hand on. */
const EMPTY = 0x94a3b8;
const RANGE_ALPHA = 0.2;
/** What the pieces of a line are called. */
const PIECES = {
    "power-line": "pylons", "sea-cable": "cable sections", pipeline: "pipe sections", "sea-pipe": "pipe sections", railway: "track sections"
};
/** How near a click must be to a pipe or a track, in tiles. */
const PICK_TILES = 0.8;
/** From the middle of an oil rig to where a click still takes it as the start of a pipe. */
const RIG_REACH_TILES = 1.4;
/** Frames between two looks at the base; the pointer is followed on every move. */
const REFRESH_FRAMES = 10;

const color = (name) => PIXI_COLORS[name].color;

/** The keys of the two switches; typed text and shortcuts of the browser don't count. */
export function baseKey({ key, ctrlKey, metaKey, altKey }) {
    if (ctrlKey || metaKey || altKey) return null;
    return { b: "menu", o: "range" }[key?.toLowerCase()] ?? null;
}

/** The side of the map that one point lies on, seen from another. */
export function compass(from, to) {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "east" : "west";
    return dy >= 0 ? "south" : "north";
}

/** One half of the power bar, from a power grid (see computeFactionPowerGrid) or null in the dark. */
export function powerReading(grid) {
    if (!grid) return { text: "none", fill: 0, state: "none" };
    const { totalProduced: made, totalConsumed: used } = grid;
    const state = used > made ? "low" : used > made * 0.8 && used > 0 ? "warn" : "ok";
    return { text: `${used} / ${made}`, fill: made > 0 ? Math.min(1, used / made) : used > 0 ? 1 : 0, state };
}

export class BaseControls {
    constructor({ application, camera, world, tileMap, base, power, progress = null, repairs = null, herds = null, transport, commandSystem, selectionSystem, faction, playerId = faction, textures = null, teamColor = "#3b82f6", onNotice = () => {}, onFocus = () => {}, onTrade = null }) {
        Object.assign(this, { application, camera, world, tileMap, base, power, progress, repairs, herds, transport, commandSystem, selectionSystem, faction, playerId: playerId ?? faction, teamColor, onNotice, onFocus, onTrade });
        this.rangeOn = false;
        this.picked = null; // key of the line whose orders are open
        this.tool = null; // "place" or "line"
        this.lineTool = null;
        this.hoveredBuilding = null;
        this.pointer = null;
        this.frames = 0;
        this.listKey = "";
        this.drawnCameos = [];
        this.cameos = new CameoSheet({
            manifest: textures?.manifest ?? null,
            onLoad: () => this.repaintCameos()
        });
        this.cameos.preload();

        this.rangeArea = new PIXI.Graphics();
        this.rangeArea.filters = [new PIXI.AlphaFilter({ alpha: RANGE_ALPHA })];
        this.rangeEdge = new PIXI.Graphics();
        this.lines = new PIXI.Graphics();
        this.tracks = new PIXI.Graphics(); // under the buildings and the trains
        this.tracks.eventMode = "none";
        this.tracks.zIndex = -1;
        application.addToLayer(this.tracks, "buildings");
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
            refine: (...check) => this.base.refine(...check),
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
        this.commandSystem.enqueue(type, payload, { tick: this.world.tick + 1, playerId: this.playerId });
    }

    // ---- the panel -------------------------------------------------------

    createPanel() {
        this.rangeButton = button({ label: "Power range (O)", wide: true, pressed: false, onClick: () => this.toggleRange() });
        this.rangeButton.id = "power-range-btn";
        this.lineThumbEntries = [];
        this.lineButtons = Object.fromEntries(Object.entries(this.base.rules.lines).map(([kind, { name }]) => {
            const cameoId = this.cameos.resolve(this.faction, kind, null);
            const thumb = el("canvas", { class: "base-line__thumb", width: 28, height: 21, "aria-hidden": "true" });
            const tctx = thumb.getContext?.("2d");
            if (tctx && cameoId) this.cameos.draw(tctx, 28, 21, cameoId, this.teamColor);
            if (cameoId) this.lineThumbEntries.push({ canvas: thumb, cameoId, w: 28, h: 21 });
            const node = button({ label: name, pressed: false, onClick: () => (this.lineTool?.kind === kind ? this.endTool() : this.beginLine(kind)) });
            node.id = `${kind}-btn`;
            node.classList.add("base-line__btn");
            node.prepend(thumb);
            return [kind, node];
        }));
        this.lineList = el("div", { class: "base-panel__lines", role: "group", "aria-label": "Lay a line" }, ...Object.values(this.lineButtons));
        this.lineBox = el("div", { class: "base-panel__line", hidden: true });
        this.buildingBox = el("div", { class: "base-panel__building", id: "building-box", hidden: true });
        this.title = el("h2", {}, "Build (B)");
        this.list = el("div", { class: "base-panel__list", id: "build-list" });
        this.panel = el("section", { class: "ui base-panel", id: "base-panel", "aria-label": "Build", "data-faction": this.faction },
            el("div", { class: "ui-panel" }, this.title, this.rangeButton, this.buildingBox, this.lineList, this.lineBox, this.list));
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

    /** A line can be laid once its first building stands. */
    updateLineButtons() {
        for (const [kind, node] of Object.entries(this.lineButtons)) {
            const missing = this.base.missingForLine(this.playerId, kind).map((id) => this.base.buildingDefs.get(id).name.toLowerCase());
            node.disabled = missing.length > 0;
            node.title = missing.length > 0 ? `Needs ${missing.join(" and ")}` : "";
        }
    }

    cancelOrder(itemId, owner = null, category = "building") {
        const { queue, ready } = this.base.yardOf(this.playerId);
        const activeLine = category === "building"
            ? (owner ? this.base.lineOf(this.playerId, owner.id) : queue.items)
            : [];
        const queuedHere = activeLine.some((entry) => entry.itemId === itemId);
        const readyCount = ready.filter((id) => id === itemId).length;
        this.send(COMMAND_TYPES.CANCEL_BUILD, { itemId, ...(owner && { buildingId: owner.id }) });
        if (category === "building" && this.tool === "place" && this.ghost.buildingType === itemId && !queuedHere && readyCount <= 1) {
            this.endTool();
        }
    }

    /** Build button tooltip combining authored description and live rules (e.g. EC39 trickle). */
    itemTooltip(id) {
        const item = this.base.itemOf(id);
        if (!item) return "";
        const baseText = item.text || item.description || "";
        if (!isDirtyPowerGenerator(item)) return baseText;
        const trickle = dirtyPowerTrickleTooltip(item, this.base.rules);
        if (!trickle) return baseText;
        if (baseText.includes(trickle)) return baseText;
        const seconds = Number(this.base.rules?.dirtyPowerTrickle?.secondsPerDirtyEnergy);
        if (Number.isFinite(seconds) && baseText.includes(`${seconds}s`)) return baseText;
        return baseText ? `${baseText} ${trickle}` : trickle;
    }

    updateList() {
        const { queue, ready } = this.base.yardOf(this.playerId);
        if (this.tool === "place" && !ready.includes(this.ghost.buildingType)) {
            this.endTool();
            return;
        }
        const yards = this.base.yardsOf(this.playerId);
        const yard = this.localYard(yards);
        const line = yard ? this.base.lineOf(this.playerId, yard.id) : queue.items;
        const place = yards.length > 1 ? `Headquarters ${yards.indexOf(yard) + 1} of ${yards.length}` : "Build (B)";
        const options = this.base.optionsOf(this.playerId).filter(({ missing }) => missing.length === 0 || missing.length === 1);
        const units = this.base.unitOptionsOf(this.playerId).filter(({ id, missing }) => (
            missing.length <= 1
            || this.base.producersOf(this.playerId, producerCapabilityForUnit(this.base.unitDefs.get(id))).length > 0
        ));
        const upgrades = this.base.upgradeOptionsOf(this.playerId).filter(({ missing }) => missing.length <= 1);
        const unitLines = Object.fromEntries(
            [...new Set(units.map(({ id }) => producerCapabilityForUnit(this.base.unitDefs.get(id))))].map((cap) => {
                const prod = this.localProducer(cap);
                const uq = this.base.unitQueueOf(this.playerId, cap);
                const uLine = prod ? this.base.unitLineOf(this.playerId, cap, prod.id) : uq.items;
                return [cap, { prod, line: uLine, paused: uLine[0]?.pausedMessage ?? null }];
            })
        );
        const [current] = line;
        const capabilities = Object.keys(unitLines);
        const producersOf = Object.fromEntries(capabilities.map((cap) => [cap, this.base.producersOf(this.playerId, cap)]));
        const producerKey = [
            [yard?.id, ...yards.map(({ id }) => this.base.lineOf(this.playerId, id).map((entry) => entry.id))],
            ...capabilities.map((cap) => producersOf[cap].map((entity) => [
                entity.id, this.base.producerPowerStatus(entity).online,
                this.base.unitLineOf(this.playerId, cap, entity.id).map(({ id, pausedMessage }) => [id, pausedMessage])
            ]))
        ];
        const unitKey = Object.entries(unitLines).map(([cap, { prod, line: ul, paused }]) => [
            cap, prod?.id ?? null, ul.map(({ id, itemId }) => [id, itemId]), paused
        ]);
        const key = JSON.stringify([options, units, upgrades, line.map(({ id, itemId }) => [id, itemId]), queue.length, unitKey, producerKey, queue.items.map(({ pausedMessage }) => pausedMessage), place, ready, current?.pausedMessage, this.ghost.buildingType]);
        if (key === this.listKey) return;
        this.listKey = key;
        this.building = null;
        this.unitProgress = new Map();
        this.producerNotes = [];
        this.drawnCameos = [];
        this.unitSteppers ??= new Map();
        this.title.textContent = place;
        const name = (id) => this.base.itemOf(id)?.name || id;
        const missingLabel = (missing) => missing
            .map((m) => name(resolveForFaction(m, "buildings", this.faction, this.base.buildingDefs) || m).toLowerCase())
            .join(" and ");
        const pool = getFactionResources(this.base.match, this.playerId);
        const localGoods = this.localBase()?.goods;
        const tileStock = localGoods
            ? { ...localGoods, "dirty-energy": pool["dirty-energy"], "clean-energy": pool["clean-energy"] }
            : pool;
        const item = (category) => ({ id, unlocked, missing }) => {
            const isUnit = category === "unit";
            const def = isUnit ? this.base.unitDefs.get(id) : category === "building" ? this.base.buildingDefs.get(id) : this.base.itemOf(id);
            const cap = isUnit ? producerCapabilityForUnit(def) : null;
            const prod = isUnit ? unitLines[cap]?.prod : null;
            const activeLine = isUnit ? (unitLines[cap]?.line ?? []) : line;
            const [activeItem] = activeLine;
            const readyCount = isUnit ? 0 : ready.filter((readyId) => readyId === id).length;
            const isReady = readyCount > 0;
            const waiting = activeLine.filter(({ itemId }) => itemId === id).length;
            const canCancel = waiting > 0 || isReady;
            // An upgrade counts for the whole side, so a second headquarters can't make it too
            const elsewhere = category === "upgrade" && waiting === 0 && queue.items.some(({ itemId }) => itemId === id);
            const isActive = activeItem?.itemId === id;
            const progress = isActive && activeItem.buildTimeMs > 0
                ? Math.min(1, Math.max(0, (activeItem.progressMs || 0) / activeItem.buildTimeMs))
                : null;
            const lowPower = Boolean(isActive && activeItem?.pausedMessage && /power/i.test(activeItem.pausedMessage));
            const attr = isUnit ? "data-unit" : category === "upgrade" ? "data-upgrade" : "data-building";
            const cancelOwner = isUnit ? prod : yard;
            const cameoId = this.cameos.resolve(this.faction, id, def);
            const node = cameo({
                name: name(id),
                cost: def?.costs || this.base.itemOf(id)?.costs || {},
                stock: tileStock,
                unlocked: unlocked || isReady,
                needs: missingLabel(missing),
                ready: isReady,
                progress: isReady ? null : progress,
                queue: waiting,
                lowPower,
                onCancel: canCancel ? () => this.cancelOrder(id, cancelOwner, category) : null,
                drawArt: (ctx, w, h) => this.cameos.draw(ctx, w, h, cameoId, this.teamColor),
                onClick: () => (elsewhere ? undefined : isReady ? this.beginPlacing(id) : this.order(id, category))
            });
            node.setAttribute(attr, id);
            if (elsewhere) {
                node.disabled = true;
                node.classList.add("is-locked");
            }
            if (!unlocked && !isReady) {
                node.disabled = true;
            }
            node.setAttribute("aria-pressed", this.ghost.buildingType === id ? "true" : "false");
            node.title = canCancel ? `${name(id)} — right-click or press × to cancel` : elsewhere ? `${name(id)} — At another headquarters` : `${name(id)}${this.itemTooltip(id) ? `: ${this.itemTooltip(id)}` : ""}`;
            node.addEventListener("contextmenu", (event) => {
                event.preventDefault();
                if (canCancel) this.cancelOrder(id, cancelOwner, category);
            });
            const band = node.querySelector(".ui-cameo__band");
            if (band) {
                if (isReady) band.textContent = "Ready: place it";
                else if (elsewhere) band.textContent = "Other HQ";
                else if (isActive && activeItem.pausedMessage) band.textContent = activeItem.pausedMessage;
            }
            const cancelSlot = node.querySelector(".ui-cameo__cancel");
            if (cancelSlot) {
                cancelSlot.dataset.cancel = id;
                cancelSlot.addEventListener("contextmenu", (event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    this.cancelOrder(id, cancelOwner, category);
                });
            }
            if (cameoId) {
                for (const canvas of node.querySelectorAll("canvas")) {
                    this.drawnCameos.push({ canvas, cameoId, w: 144, h: 108 });
                }
            }
            if (isUnit) {
                if (isActive) {
                    const prev = this.unitSteppers.get(cap);
                    const stepper = prev?.entry === activeItem ? prev.stepper : new SteppedValue();
                    this.unitSteppers.set(cap, { entry: activeItem, stepper });
                    this.unitProgress.set(cap, {
                        entry: activeItem,
                        stepper,
                        node,
                        note: activeItem.pausedMessage ? null : band
                    });
                }
            } else if (current?.itemId === id) {
                if (this.progressEntry !== current) this.buildProgress = new SteppedValue();
                this.progressEntry = current;
                this.building = { node, note: isReady || current.pausedMessage ? null : band };
            }
            // A finished one that waits for its place must not stop the headquarters from making the next
            const anotherBtn = isReady && unlocked ? el("button", {
                type: "button",
                class: "base-item__cancel base-item__another base-tile__another",
                "data-another": id,
                title: `Build another ${name(id)}`,
                "aria-label": `Build another ${name(id)}`,
                onclick: () => this.order(id, category)
            }, "+") : null;
            const caption = el("span", { class: "base-tile__name" }, name(id));
            return el("div", { class: "base-item-row base-tile" }, node, anotherBtn, caption);
        };
        const infantry = units.filter(({ id }) => producerCapabilityForUnit(this.base.unitDefs.get(id)) === "build-infantry");
        const vehicles = units.filter(({ id }) => producerCapabilityForUnit(this.base.unitDefs.get(id)) === "build-vehicles");
        const aircraft = units.filter(({ id }) => producerCapabilityForUnit(this.base.unitDefs.get(id)) === "build-air");
        const rowsOf = (cap) => (unitLines[cap]
            ? this.producerRows(producersOf[cap], unitLines[cap].prod, (id) => this.base.unitLineOf(this.playerId, cap, id)) : []);
        const gridOf = (entries, category) => (entries.length > 0
            ? [el("div", { class: "base-panel__grid" }, ...entries.map(item(category)))]
            : []);
        this.list.replaceChildren(
            ...this.producerRows(yards, yard, (id) => this.base.lineOf(this.playerId, id)),
            ...gridOf(options, "building"),
            ...(infantry.length > 0 ? [el("h3", {}, "Infantry")] : []),
            ...rowsOf("build-infantry"),
            ...gridOf(infantry, "unit"),
            ...(vehicles.length > 0 ? [el("h3", {}, "Vehicles")] : []),
            ...rowsOf("build-vehicles"),
            ...gridOf(vehicles, "unit"),
            ...(aircraft.length > 0 ? [el("h3", {}, "Aircraft")] : []),
            ...rowsOf("build-air"),
            ...gridOf(aircraft, "unit"),
            ...(upgrades.length > 0 ? [el("h3", {}, "Transport upgrades")] : []),
            ...gridOf(upgrades, "upgrade")
        );
        this.showProgress();
    }

    repaintCameos() {
        for (const { canvas, cameoId, w, h } of [...(this.lineThumbEntries || []), ...(this.drawnCameos || [])]) {
            const ctx = canvas.getContext?.("2d");
            if (ctx) this.cameos.draw(ctx, w, h, cameoId, this.teamColor);
        }
    }

    /** Fills the button of what is being built, a little further in every picture. */
    showProgress(interpolation = 1) {
        const updateBar = (target, entry, stepper) => {
            const percent = Math.min(100, stepper.at(entry.progressMs / entry.buildTimeMs, this.world.tick, interpolation) * 100);
            target.node.style.setProperty("--progress", `${percent.toFixed(2)}%`);
            const text = `${Math.floor(percent)}%`;
            if (target.note && target.note.textContent !== text) target.note.textContent = text;
        };
        if (this.building) updateBar(this.building, this.progressEntry, this.buildProgress);
        if (this.unitProgress) {
            for (const item of this.unitProgress.values()) updateBar(item, item.entry, item.stepper);
        }
        for (const { note, entity, line } of this.producerNotes ?? []) {
            const text = this.producerStatus(entity, line);
            if (note.textContent !== text) note.textContent = text;
        }
    }

    /** What the queue holds, to redraw the list as soon as something starts or is done. */
    queueKey() {
        const { queue, ready, unitQueues = {} } = this.base.yardOf(this.playerId);
        const unitIds = Object.entries(unitQueues)
            .map(([cap, uq]) => `${cap}:${uq.items.map(({ id, pausedMessage }) => `${id}:${pausedMessage || ""}`)}`)
            .join(";");
        return `${queue.items.map(({ id, pausedMessage }) => `${id}:${pausedMessage || ""}`)}/${ready.length}/${unitIds}`;
    }

    /** The headquarters that the player is building from, see `buildingFrom`. */
    localYard(yards = this.base.yardsOf(this.playerId)) {
        return this.buildingFrom(yards);
    }

    /** The unit producer of `capability` that the player is building from, see `buildingFrom`. */
    localProducer(capability) {
        return this.buildingFrom(this.base.producersOf(this.playerId, capability));
    }

    /** The one building that takes the next order: the selected one, else the one nearest the middle of the screen (oldest on tie). */
    buildingFrom(producers) {
        const selected = this.selectedBuilding();
        if (producers.includes(selected)) return selected;
        if (producers.length <= 1) return producers[0] ?? null;
        const centre = this.centre();
        let best = producers[0];
        let bestDist = Infinity;
        for (const entity of producers) {
            const at = entity.getComponent(TransformComponent);
            const d = at ? Math.hypot(at.x - centre.x, at.y - centre.y) : Infinity;
            if (d < bestDist) {
                best = entity;
                bestDist = d;
            }
        }
        return best;
    }

    /**
     * One row for each of several buildings of a kind: what it makes, and which one takes the next order.
     * A click selects that building, so orders go there also while another place is on the screen.
     */
    producerRows(producers, chosen, lineOf) {
        if (producers.length <= 1) return [];
        return producers.map((entity, index) => {
            const line = lineOf(entity.id);
            const [entry] = line;
            const status = this.producerStatus(entity, line);
            const note = el("span", { class: "base-producer__note" }, status);
            if (entry && !entry.pausedMessage) this.producerNotes.push({ note, entity, line });
            const { buildingType } = entity.getComponent(BuildingComponent);
            return el("button", {
                type: "button",
                class: "base-producer",
                "data-producer": entity.id,
                "aria-pressed": String(entity === chosen),
                title: entity === chosen ? "Your next order goes here" : "Build from this one",
                onclick: () => {
                    this.selectionSystem.clearSelection();
                    this.selectionSystem.selectEntity(entity);
                    this.refresh();
                }
            }, el("span", {}, `${this.base.itemOf(buildingType)?.name || buildingType} ${index + 1}`), note);
        });
    }

    producerStatus(entity, [entry, ...waiting]) {
        const isYard = this.base.isYard(entity.getComponent(BuildingComponent));
        if (!entry) return isYard || this.base.producerPowerStatus(entity).online ? "Free" : "No power";
        const name = this.base.itemOf(entry.itemId)?.name || entry.itemId;
        const state = entry.pausedMessage || `${Math.floor(Math.min(1, entry.progressMs / entry.buildTimeMs) * 100)}%`;
        return `${name}: ${state}${waiting.length > 0 ? `, ${waiting.length} waiting` : ""}`;
    }

    order(itemId, category) {
        if (category === "unit") {
            const def = this.base.unitDefs.get(itemId);
            const producer = def ? this.localProducer(producerCapabilityForUnit(def)) : null;
            this.send(COMMAND_TYPES.BUILD, { itemId, category, ...(producer && { buildingId: producer.id }) });
            return;
        }
        const yard = this.localYard();
        this.send(COMMAND_TYPES.BUILD, { itemId, category, ...(yard && { buildingId: yard.id }) });
    }

    centre() {
        const { camera } = this;
        return camera.screenToWorld(camera.screenWidth / 2, camera.screenHeight / 2);
    }

    /** The player's base in the middle of the screen, or null over empty land. */
    localBase() {
        const { x, y } = this.centre();
        return baseAt(this.base.match, this.playerId, x, y, BASE_REACH_TILES * this.tileMap.tileSize);
    }

    /** The base that the trade buttons use: the one in view, else the oldest. */
    tradingBase() {
        return this.localBase() ?? basesOf(this.base.match, this.playerId)[0] ?? null;
    }

    costText(costs) {
        const { resources } = this.base.rules;
        return Object.entries(costs || {}).filter(([, amount]) => amount > 0)
            .map(([type, amount]) => `${amount} ${(resources[type]?.name || type).toLowerCase()}`).join(", ");
    }

    /** Local is the network in the middle of the screen, global is every power plant the player owns. */
    powerReadings() {
        const power = this.power.powerOf(this.playerId);
        if (!power) return { local: powerReading(null), global: powerReading(null) };
        const centre = this.centre();
        return {
            local: powerReading(networkAt(power, centre.x, centre.y, this.tileMap.tileSize)?.grid),
            global: powerReading(power.sources.length > 0 || power.dark.length > 0 ? power.total : null)
        };
    }

    // ---- tools -----------------------------------------------------------

    beginPlacing(buildingType) {
        this.endTool();
        const { width, height, range } = this.base.buildingDefs.get(buildingType);
        this.tool = "place";
        this.selectionSystem.toolActive = true;
        this.ghost.begin(buildingType, { width, height, weaponRangeTiles: range || 0 });
        this.near = this.base.footprintsNear(this.playerId, buildingType);
        if (this.pointer) this.ghost.updateAtWorld(this.pointer.x, this.pointer.y, this.near);
        this.refresh();
    }

    beginLine(kind) {
        this.endTool();
        this.pickLine(null);
        this.tool = "line";
        this.selectionSystem.toolActive = true;
        this.lineTool = new LineTool(kind, (order) => this.base.planLine(this.playerId, order));
        this.lineButtons[kind].setAttribute("aria-pressed", "true");
        this.updateLineBox();
        this.refresh();
    }

    endTool() {
        if (!this.tool) return;
        this.tool = null;
        this.lineTool = null;
        this.ghost.cancel();
        this.selectionSystem.toolActive = false;
        for (const node of Object.values(this.lineButtons)) node.setAttribute("aria-pressed", "false");
        this.lineBox.hidden = true;
        this.list.hidden = false;
        this.refresh();
    }

    updateLineBox() {
        const { kind, fromId, toId, manual, plan, via } = this.lineTool;
        const { ends, rigs = [] } = this.base.rules.lines[kind];
        const nameOf = (id, category, defs) => {
            const resolved = resolveForFaction(id, category, this.faction, defs) || id;
            return (defs.get(resolved)?.name || id).toLowerCase();
        };
        const end = ends.map((id) => nameOf(id, "buildings", this.base.buildingDefs)).join(" or ");
        const start = rigs.map((id) => ` or an unpacked ${nameOf(id, "units", this.base.unitDefs)}`).join("");
        const hint = fromId === null ? `Click the first ${end}${start}.`
            : toId === null ? (manual ? `Click the map for each of the ${PIECES[kind]}, then the second ${end}. ${via.length} set.` : `Click the second ${end}.`)
                : !plan.ok ? BUILD_MESSAGES[plan.reason]
                    : `${plan.posts.length} ${PIECES[kind]}: ${this.costText(plan.costs)}. Drag the line to move it.`;
        this.lineBox.hidden = false;
        this.list.hidden = true;
        this.lineBox.replaceChildren(
            el("p", { class: plan && !plan.ok ? "is-refused" : undefined, role: "status" }, hint),
            button({ label: manual ? "Suggest the path" : `Place ${PIECES[kind]} by hand`, wide: true, onClick: () => { this.lineTool.setManual(!manual); this.updateLineBox(); this.drawLines(); } }),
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

    // ---- repairing and selling the selected building -------------------------

    /** The player's one selected building, unless it is part of a line. */
    selectedBuilding() {
        const [entity, ...others] = this.selectionSystem.selectedEntities;
        if (!entity?.active || others.length > 0 || entity.hasComponent(LinePostComponent)) return null;
        const building = entity.getComponent(BuildingComponent);
        return building && (building.playerId ?? building.faction) === this.playerId && !building.selling ? entity : null;
    }

    /** What the box says of a farm that stands: its herd and its next tier. */
    farmStatus(entity) {
        const farm = entity?.getComponent(FarmComponent);
        if (!farm || !this.herds || entity.getComponent(BuildingComponent).constructing) return null;
        const animals = this.herds.animalsOf(entity.id).map((animal) => animal.getComponent(AnimalComponent).species);
        const { name, herd: { room } } = FARM_TIERS[farm.tier];
        const next = FARM_TIERS[farm.tier + 1];
        return {
            text: animals.length > 0
                ? `${name}. Feeds ${herdText(animals)} (room for ${room}).`
                : `${name}. No animals yet. Wild herds that come near will stay.`,
            next: next && {
                name: next.name,
                cost: next.upgradeCost,
                offer: `Room for ${next.herd.room} animals behind a fence, one born every ${next.herd.birthSeconds} seconds, and ${herdText(next.livestock)} to start with.`
            }
        };
    }

    /** What the box says of a power plant that runs: what it stores, and what else it can burn. */
    powerPlantStatus(entity) {
        const building = entity?.getComponent(BuildingComponent);
        const def = building && this.base.buildingDefs.get(building.buildingType);
        if (!def || building.constructing) return null;
        const { dirtyPowerTrickle, cleanPowerTrickle } = this.base.rules;
        if (isDirtyPowerGenerator(def, building) && dirtyPowerTrickle) {
            const burning = Boolean(def.dirtyCoal && building.burnsDirtyCoal);
            const seconds = Math.round(dirtyPowerTrickle.secondsPerDirtyEnergy / (burning ? def.dirtyCoal.energyTimes : 1));
            const smoke = def.dirtyCoal ? (def.pollutionRate + def.dirtyCoal.pollutionRate) / def.pollutionRate : 1;
            const { x, y } = entity.getComponent(TransformComponent);
            const near = baseAt(this.base.match, this.playerId, x, y);
            return {
                text: burning
                    ? `Burns dirty coal: 1 dirty energy every ${seconds} s, with ${smoke} times the smoke.`
                    : `Stores 1 dirty energy every ${seconds} s.`,
                coal: def.dirtyCoal ? { burning } : null,
                diesel: { baseId: near?.id ?? null, stock: Math.floor(near ? near.goods.diesel || 0 : getFactionResources(this.base.match, this.playerId).diesel || 0) }
            };
        }
        if (isCleanPowerGenerator(def, building) && cleanPowerTrickle) {
            const made = runningPowerOf(this.world.entities, this.playerId, this.base.buildingDefs);
            const speed = cleanEnergySpeed(made, cleanPowerTrickle);
            if (speed <= 0) return null;
            const full = cleanPowerTrickle.secondsPerCleanEnergy;
            return {
                text: `Stores 1 clean energy every ${Math.round(full / speed)} s.`
                    + (made.dirty > 0 ? ` Your dirty power plants slow it down: without them it is every ${full} s.` : "")
            };
        }
        return null;
    }

    powerPlantNodes(entity, { text, coal, diesel }) {
        const nodes = [el("p", { id: "power-plant-status" }, text)];
        if (coal) {
            const burn = button({
                label: coal.burning ? "Stop burning dirty coal" : "Burn dirty coal", pressed: coal.burning, wide: true,
                onClick: () => this.send(COMMAND_TYPES.BURN_COAL, { entityId: entity.id, enabled: !coal.burning })
            });
            burn.id = "burn-coal-btn";
            nodes.push(burn);
        }
        if (diesel) {
            const { dieselCost, dirtyYield } = DIESEL_BURN;
            const burn = button({
                label: `Burn ${dieselCost} diesel for ${dirtyYield} dirty energy`, wide: true,
                disabledReason: diesel.stock < dieselCost ? `This base has ${diesel.stock} diesel` : undefined,
                onClick: () => this.send(COMMAND_TYPES.CONVERT_ENERGY, { mode: "dirty", ...(diesel.baseId && { baseId: diesel.baseId }) })
            });
            burn.id = "burn-diesel-btn";
            nodes.push(burn, el("p", {}, `Diesel in this base: ${diesel.stock}.`));
        }
        return nodes;
    }

    /** Goods are traded where they are delivered: at the headquarters and the refinery. */
    canTradeAt(entity) {
        const building = entity?.getComponent(BuildingComponent);
        const def = building && this.base.buildingDefs.get(building.buildingType);
        return Boolean(this.onTrade && def && !building.constructing && hasBuildingCapability(building.buildingType, "dropoff", this.base.buildingDefs));
    }

    /** The player's one selected unit, when no building is selected. */
    selectedUnit() {
        const [entity, ...others] = this.selectionSystem.selectedEntities;
        if (!entity?.active || others.length > 0) return null;
        const unit = entity.getComponent(UnitComponent);
        return unit && (unit.playerId ?? unit.faction) === this.playerId ? entity : null;
    }

    updateBuildingBox() {
        const entity = this.selectedBuilding();
        if (!entity) {
            const unitEntity = this.selectedUnit();
            const panicText = unitEntity ? formatUnitPanicStatus(unitEntity, this.world.simTimeMs) : null;
            const unitKey = JSON.stringify(["unit", unitEntity?.id ?? null, panicText]);
            if (unitKey === this.boxKey) return;
            this.boxKey = unitKey;
            this.buildingBox.hidden = !panicText;
            if (panicText) {
                const unitType = unitEntity.getComponent(UnitComponent)?.unitType || "Unit";
                const label = this.base.itemOf(unitType)?.name || unitType;
                this.buildingBox.replaceChildren(
                    el("strong", {}, label),
                    el("p", { id: "unit-panic-status", class: "is-refused", role: "status" }, panicText)
                );
            }
            return;
        }
        if (entity?.id !== this.sellAsked) this.sellAsked = null;
        const { buildingType, costs, repairing } = entity?.getComponent(BuildingComponent) ?? {};
        const canSell = Boolean(entity && this.progress?.canSell(entity));
        const canRepair = Boolean(entity && this.repairs?.isDamaged(entity));
        const price = canRepair ? this.costText(repairCost(entity, this.repairs.rules)) : "";
        const waiting = canRepair && this.repairs.states.get(entity) === REPAIR_STATES.WAITING;
        const farm = this.farmStatus(entity);
        const plant = this.powerPlantStatus(entity);
        const canTrade = this.canTradeAt(entity);
        const key = JSON.stringify([entity?.id, this.sellAsked, canSell, canRepair, price, waiting, repairing, farm, plant, canTrade]);
        if (key === this.boxKey) return;
        this.boxKey = key;
        this.buildingBox.hidden = !canSell && !canRepair && !farm && !plant && !canTrade;
        if (this.buildingBox.hidden) return;
        const refund = this.costText(refundOf(costs));
        const asked = this.sellAsked === entity.id;
        const nodes = [el("strong", {}, this.base.itemOf(buildingType).name)];
        if (farm) {
            nodes.push(el("p", { id: "farm-status" }, farm.text));
            if (farm.next) {
                const upgrade = button({
                    label: `Upgrade: ${farm.next.name}`, wide: true,
                    onClick: () => this.send(COMMAND_TYPES.UPGRADE_BUILDING, { entityId: entity.id })
                });
                upgrade.id = "farm-upgrade-btn";
                nodes.push(el("p", {}, `${farm.next.offer} It takes ${this.costText(farm.next.cost)}.`), upgrade);
            }
        }
        if (plant) nodes.push(...this.powerPlantNodes(entity, plant));
        if (canTrade) {
            const trade = button({ label: "Trade goods", wide: true, onClick: () => this.onTrade() });
            trade.id = "building-trade-btn";
            nodes.push(trade);
        }
        if (canRepair) {
            const note = waiting ? `Repair waits for materials: ${price} to go.` : price ? `A full repair takes ${price}.` : "The rest of the repair is free.";
            const repair = button({
                label: repairing ? "Stop repairing" : "Repair", pressed: Boolean(repairing), wide: true,
                onClick: () => this.send(COMMAND_TYPES.REPAIR, { entityId: entity.id, enabled: !repairing })
            });
            repair.id = "repair-btn";
            nodes.push(el("p", { class: waiting ? "is-refused" : undefined, role: "status" }, note), repair);
        }
        if (canSell) {
            const sell = button({
                label: asked ? "Click again to sell" : "Sell", kind: asked ? "danger" : "secondary", wide: true,
                onClick: () => {
                    if (asked) this.send(COMMAND_TYPES.SELL, { entityId: entity.id });
                    this.sellAsked = asked ? null : entity.id;
                    this.updateBuildingBox();
                }
            });
            sell.id = "sell-btn";
            nodes.push(el("p", {}, refund ? `Selling gives back ${refund}.` : "Selling gives nothing back."), sell);
        }
        this.buildingBox.replaceChildren(...nodes);
    }

    // ---- orders for a line -------------------------------------------------

    /** The player's line for goods with this key, as the transport system last saw it. */
    pickedLine() {
        return this.picked && this.transport.lines.get(this.playerId)?.find((line) => lineKey(line) === this.picked);
    }

    /** Open the orders of a line, or close them with null. */
    pickLine(line) {
        this.picked = line ? lineKey(line) : null;
        this.orderKey = "";
        this.updateOrders();
        this.drawLines();
    }

    lineNear(x, y) {
        const reach = PICK_TILES * this.tileMap.tileSize;
        let best = null;
        for (const line of this.transport.lines.get(this.playerId) ?? []) {
            const distance = line.points.length > 0 ? distanceToPath({ x, y }, line.points) : Infinity;
            if (distance <= reach && (!best || distance < best.distance)) best = { line, distance };
        }
        return best?.line ?? null;
    }

    updateOrders() {
        if (this.tool === "line") return;
        const line = this.pickedLine();
        this.lineBox.hidden = !line;
        this.list.hidden = Boolean(line);
        if (!line) {
            this.picked = null;
            return;
        }
        const { mode, stopped } = lineOrder(this.base.match, this.playerId, line);
        const key = JSON.stringify([this.picked, mode, stopped, line.stands]);
        if (key === this.orderKey) return;
        this.orderKey = key;
        const { points, rule } = line;
        const [first, last] = [points[0], points[points.length - 1]];
        const set = (change) => {
            this.send(COMMAND_TYPES.SET_LINE, { kind: line.kind, fromId: line.from, toId: line.to, mode, stopped, ...change });
        };
        const fromRig = this.transport.rigOf(this.playerId, line) !== null;
        const modes = fromRig ? { auto: "Pump", off: "Stop" }
            : { auto: "By itself", forward: `Only ${compass(first, last)}`, back: `Only ${compass(last, first)}`, off: "Stop" };
        const goods = rule.carries.length > 1 ? rule.carries : [];
        this.lineBox.replaceChildren(
            el("strong", {}, rule.name),
            el("p", { class: line.stands ? undefined : "is-refused", role: "status" },
                line.stands ? (fromRig ? "Oil runs from the rig to the base. No tanker needed." : "Which way do goods go?") : "This line is torn. Lay it again to mend it."),
            el("div", { class: "base-panel__row", id: "line-modes" }, ...Object.entries(modes).map(([id, label]) => {
                const node = button({ label, pressed: id === mode, onClick: () => set({ mode: id }) });
                node.dataset.mode = id;
                return node;
            })),
            ...(goods.length > 0 ? [el("p", {}, "What does it carry?")] : []),
            el("div", { class: "base-panel__row", id: "line-goods" }, ...goods.map((id) => {
                const label = this.base.rules.resources[id].name;
                const node = button({
                    label, pressed: !stopped.includes(id),
                    onClick: () => set({ stopped: stopped.includes(id) ? stopped.filter((other) => other !== id) : [...stopped, id] })
                });
                node.dataset.goods = id;
                return node;
            })),
            button({ label: "Close", onClick: () => this.pickLine(null) })
        );
    }

    /** The player's buildings that can end the line being laid, and the rigs it can start at. */
    lineEnds() {
        const rule = this.base.rules.lines[this.lineTool.kind];
        const { ends } = rule;
        const rigs = this.world.getEntitiesWith(MobileMineComponent, TransformComponent)
            .filter((entity) => sideOf(entity) === this.playerId && isPumpingRig(entity, rule))
            .map((entity) => {
                const { x, y } = entity.getComponent(TransformComponent);
                return { entity, x, y, halfWidth: RIG_REACH_TILES * this.tileMap.tileSize, halfHeight: RIG_REACH_TILES * this.tileMap.tileSize };
            });
        const buildings = this.world.getEntitiesWith(BuildingComponent, TransformComponent).filter((entity) => {
            const building = entity.getComponent(BuildingComponent);
            return (building.playerId ?? building.faction) === this.playerId && !building.constructing
                && canEndLine(building, ends, this.base.buildingDefs, building.faction);
        }).map((entity) => {
            const { footprintWidth, footprintHeight } = entity.getComponent(BuildingComponent);
            const { x, y } = entity.getComponent(TransformComponent);
            return { entity, x, y, halfWidth: footprintWidth / 2, halfHeight: footprintHeight / 2 };
        });
        return [...buildings, ...rigs];
    }

    lineEndAt(x, y) {
        return this.lineEnds().find((end) => Math.abs(x - end.x) <= end.halfWidth && Math.abs(y - end.y) <= end.halfHeight)?.entity.id ?? null;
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
        const { x, y } = this.toWorld(event);
        if (!this.tool) {
            if (event.button === 0) this.pickLine(this.lineNear(x, y));
            return;
        }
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
        if (event.key === "Escape" && this.picked) {
            this.pickLine(null);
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
        const power = this.power.powerOf(this.playerId);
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

    /** Every line in stretches of parts that stand, the bolt over dark buildings, and the line being laid. */
    drawLines() {
        const g = this.lines.clear();
        const ground = this.tracks.clear();
        const { tileSize } = this.tileMap;
        const at = (entity) => entity.getComponent(TransformComponent);
        for (const faction of (this.base?.sidesOfMatch?.() ?? FACTION_IDS)) {
            for (const line of linesOf(this.world, faction)) {
                const buried = [...line.posts.values()].some((post) => post.getComponent(BuildingComponent).buried);
                if (buried && faction !== this.playerId) continue;
                const chain = [
                    this.world.getEntityById(line.from),
                    ...line.tiles.map((_, index) => line.posts.get(index)),
                    this.world.getEntityById(line.to)
                ];
                let stretch = [];
                for (const part of [...chain, null]) {
                    if (part?.active) {
                        stretch.push(at(part));
                        continue;
                    }
                    // Wires hang above everything, the rest lies on the ground
                    drawLine(line.kind === "power-line" && !buried ? g : ground, line.kind, stretch, { live: line.stands, buried });
                    stretch = [];
                }
            }
        }
        const picked = this.pickedLine();
        if (picked) {
            const { mode } = lineOrder(this.base.match, this.playerId, picked);
            const flow = Math.sign(this.transport.flows.get(this.picked) ?? 0);
            drawPickedLine(g, picked.points, { forward: 1, back: -1, off: 0, auto: flow }[mode]);
        }
        const { dark, airLinks } = this.power.powerOf(this.playerId);
        for (const pair of airLinks) drawAirLink(g, ...pair.map((id) => at(this.world.getEntityById(id))));
        for (const { x, y } of dark) drawNoPower(g, x, y);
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
        for (const { entity, x, y, halfWidth, halfHeight } of this.lineEnds()) {
            const picked = entity.id === fromId || entity.id === toId;
            g.rect(x - halfWidth - 4, y - halfHeight - 4, halfWidth * 2 + 8, halfHeight * 2 + 8)
                .stroke({ width: picked ? 5 : 2.5, color: picked ? YELLOW : color("signal-place-ok") });
        }
        for (const { x, y } of points.slice(1, -1)) g.circle(x, y, 7).fill(tint).stroke({ width: 2, color: 0x0b0d10 });
        for (const [x, y] of via) {
            g.rect(x * tileSize, y * tileSize, tileSize, tileSize).stroke({ width: 2.5, color: YELLOW });
        }
    }

    /** Buildings without power turn grey. BuildingLookSystem picks their frames. */
    showDarkBuildings() {
        for (const entity of this.world.getEntitiesWith(BuildingComponent, SpriteComponent)) {
            const spriteComponent = entity.getComponent(SpriteComponent);
            const { sprite } = spriteComponent;
            const { powered } = entity.getComponent(BuildingComponent);
            if (!sprite || sprite.shownPowered === powered || (powered && sprite.shownPowered === undefined)) continue;
            sprite.shownPowered = powered;
            spriteComponent.tint = sprite.tint = powered ? 0xffffff : 0x7a8290;
        }
    }

    /** Tracks, pipes and cables are drawn as whole lines, so their parts show no picture of their own until they have art. */
    hideLineParts() {
        for (const entity of this.world.getEntitiesWith(LinePostComponent, SpriteComponent)) {
            const { blocksGround, buried } = entity.getComponent(BuildingComponent);
            const spriteComponent = entity.getComponent(SpriteComponent);
            const { sprite } = spriteComponent;
            const visible = !buried && (blocksGround || sprite instanceof AtlasSprite);
            if (!sprite || spriteComponent.visible === visible) continue;
            spriteComponent.visible = sprite.visible = visible;
        }
    }

    refresh() {
        this.updateLineButtons();
        this.updateBuildingBox();
        this.updateOrders();
        this.hideLineParts();
        this.updateList();
        this.drawRange();
        this.drawLines();
        this.showDarkBuildings();
    }

    update() {
        const queueKey = this.queueKey();
        if (++this.frames % REFRESH_FRAMES === 0) this.refresh();
        else if (queueKey !== this.shownQueue) this.updateList();
        this.shownQueue = queueKey;
    }

    render(interpolation) {
        this.showProgress(interpolation);
    }

    shiftPosition(shift) {
        this.lineTool?.shiftPosition(shift);
        if (this.tool === "place") this.near = this.base.footprintsNear(this.playerId, this.ghost.buildingType);
        this.refresh();
    }

    destroy() {
        this.selectionSystem.toolActive = false;
        this.cameos?.destroy();
        for (const graphic of [...this.graphics, this.tracks]) graphic.destroy();
        this.panel.remove();
    }
}
