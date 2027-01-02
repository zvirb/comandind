/**
 * What the player sees and clicks to build a base in a match: the card of the
 * building that was clicked, with what it can make, the strip of icons that
 * opens those cards from anywhere (cardKinds.js), the placement ghost, the tool for lines between bases, the orders of a line
 * that was clicked, the yellow power range and the split power bar.
 *
 * It only reads the simulation. Everything the player decides goes out as a
 * command, so it is saved, replayed and checked like any other order. An order
 * names the building on the card. Which card is open belongs to this window only.
 */

import * as PIXI from "pixi.js";
import { COMMAND_TYPES } from "../core/CommandSystem.js";
import { FACTION_IDS, RESOURCE_IDS, canEndLine, producerCapabilityForUnit, resolveForFaction, rosterForFaction } from "../data/gameData.js";
import { hasBuildingCapability } from "../data/capabilities.js";
import { BASE_REACH_TILES, baseAt, baseOfDepot, basesOf } from "../game/baseStocks.js";
import { getBaseLightState } from "../game/baseLights.js";
import { DAY_NIGHT_DEFAULTS, isSearchlightType } from "../game/dayNight.js";
import { lineKey, lineOrder } from "../game/lineOrders.js";
import { hasUpgrade, isUpgradeEnabled, upgradesFor } from "../game/upgrades.js";
import { explainLinePanelReasons } from "../game/supplyReasons.js";
import { AtlasSprite } from "../rendering/AtlasSprite.js";
import { buildingHeightTiles, searchCircle, searchLamp, standingOnTiles } from "../rendering/lightRays.js";
import { AIComponent, BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, SpriteComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { aircraftAt } from "../ecs/air/airfieldPlaces.js";
import { FuelComponent } from "../ecs/supply/fuel.js";
import { BUILD_MESSAGES } from "../ecs/building/BaseBuildingSystem.js";
import { refundOf, refundShareOf } from "../ecs/building/BuildingProgressSystem.js";
import { extractFriendlyBuildingFootprints } from "../ecs/building/placementRules.js";
import { REPAIR_STATES, repairCost } from "../ecs/combat/RepairSystem.js";
import { sideOf } from "../ecs/combat/targeting.js";
import {
    SHELL_MODES,
    computeIndirectAnnulusUnseenTiles,
    isIndirectDefenceBuilding,
    isOpenCrewDefence,
    isShellModeUnlocked,
    remanCostOf
} from "../ecs/combat/indirectDefences.js";
import { effectiveStratosphericMaxRangeTiles, getStratosphericGunSpec } from "../ecs/combat/stratosphericGun.js";
import { SUPERWEAPON_META, isSuperweaponBuilding, resolveSuperweaponKind } from "../ecs/combat/SuperweaponSystem.js";
import { smokeGeneratorOf } from "../ecs/combat/SmokeSystem.js";
import { TRAJECTORIES, weaponTrajectory } from "../ecs/combat/weapons.js";
import { formatRankGlyphs, veterancyTierLabel } from "../ecs/combat/veterancy.js";
import { isHunter } from "../ecs/economy/HerdSystem.js";
import { countsAsArmyUnit } from "../ecs/economy/VehicleConversionSystem.js";
import { CrystalBatteryComponent } from "../ecs/supply/crystalBattery.js";
import { isMcvEntity } from "../ecs/deploy/McvDeploySystem.js";
import { MobileMineComponent, isOilRigEntity } from "../ecs/economy/MobileMineSystem.js";
import { mineLevels } from "../ecs/economy/mineLevels.js";
import { LinePostComponent, distanceToPath, isPumpingRig, linesOf } from "../ecs/economy/NetworkLines.js";
import { formatUnitPanicStatus } from "../ecs/emotion/panic.js";
import { AnimalComponent, FarmComponent } from "../ecs/ResourceComponents.js";
import { herdText } from "../game/livestock.js";
import { plainName } from "../game/placeWords.js";
import { DIESEL_BURN, FARM_TIERS } from "../game/resources.js";
import { networkAt } from "../ecs/economy/PowerNetwork.js";
import { cleanEnergySpeed, dirtyPowerTrickleTooltip, isCleanPowerGenerator, isDirtyPowerGenerator, runningPowerOf } from "../ecs/economy/PowerGrid.js";
import { SteppedValue } from "../rendering/steppedValue.js";
import { PIXI_COLORS } from "../theme/pixi.js";
import { prefersReducedMotion } from "../theme/css.js";
import { isPointOnBuilding, isUnitProducerBuilding, selectedRallyProducers } from "../ecs/building/rallyPoints.js";
import { RADAR_BUILDINGS } from "../ecs/building/radar.js";
import { gateFootprint, isGateDef } from "../ecs/building/gates.js";
import { WallTool } from "./wallTool.js";
import { PlacementGhost } from "./PlacementGhost.js";
import { LineTool } from "./lineTool.js";
import { button, el, icon, tabs } from "./kit/controls.js";
import { createPanelFrame } from "./kit/panelFrame.js";
import { hudLayout } from "../theme/layout.js";
import { KeyMap, chordOf } from "../core/keyMap.js";
import { CarrierDismountSystem } from "../ecs/transport/CarrierDismountSystem.js";
import { TransportComponent } from "../ecs/transport/UnitTransportSystem.js";
import { CARD_KINDS, CARRIER_WORDS, ESCORT_WORDS, STANCE_WORDS, pageOf } from "./cardKinds.js";
import { CardStrip } from "./CardStrip.js";
import { cameo, formatCostTooltip } from "./kit/cameo.js";
import { BuildTooltip, buildTooltipModel } from "./BuildTooltip.js";
import { CameoSheet } from "./cameoAtlas.js";
import { describeTeam, teamNodes } from "./teamCard.js";
import { describeSelectedUnit, evaluateUnitOrders, evaluateVehicleKitOptions, selectCardMode } from "./selectionPanelModel.js";
import { MatchTaskController, TASKS_COPY, formatTaskCopy } from "./matchTask.js";
import { compassOf, nearestFreePit } from "./oreHint.js";
import { describeThing, thingAt } from "./foundThings.js";
import { seepsForSelection } from "./SeepOverlay.js";
import { getFactionResources } from "../game/matchState.js";
import { sightOf } from "../fog/RadarContacts.js";
import { FLYING, STANDING_LAYER } from "../rendering/StandingLayerSystem.js";
import { buildRailwayCenterline, resolvePowerWireStretches, smoothLinePath } from "../ecs/economy/lineGeometry.js";
import { drawAirLink, drawLine, drawPickedLine, drawPowerLine, wireUnit } from "./kit/lineArt.js";
import { groundLiftAt } from "../map/groundLift.js";
import { canTakeBack } from "../ecs/orders/places.js";
import { drawMoveMarker, drawNoPower, drawOrderPath, drawRallyFlag, drawRangeCircle, drawReach, markerProgress } from "./kit/worldOverlays.js";
import {
    buildingMatchesParentRole,
    canonicalBuildingRole,
    footprintOfEntity,
    getAirfieldPadSummary,
    getEffectiveRunwayLength,
    getEffectiveSlipwayLength,
    getPierExpansionSummary,
    getStationExpansionSummary,
    isPartDefinition,
    planLinearPartDrag
} from "../ecs/building/BuildingParts.js";
import { PAD_CHOICES, PAD_WORKS, padChoiceOf, workOfPad } from "../ecs/air/padWorks.js";
import { isHelipad, padWork, waysOfPad } from "../ecs/building/helipads.js";
import { keepFocus } from "./kit/keepPlace.js";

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
/** Shift and click orders this many. */
const SHIFT_ORDERS = 5;
const DOUBLE_CLICK_MS = 400;
/** So long after the key of a card, digits pick a tile on it instead of a group of units. */
const TILE_KEYS_MS = 3000;
const TILE_KEYS = 9;
/** So long the tile that the technology tree led to is marked. */
const POINT_MS = 4000;
/** Between the map, the strip and the card, in pixels. */
const DOCK_GAP = 6;

const color = (name) => PIXI_COLORS[name].color;

/** The side of the map that one point lies on, seen from another. */
export function compass(from, to) {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "east" : "west";
    return dy >= 0 ? "south" : "north";
}

/** "UNCC Tank Works" -> "tank works": inside a sentence, without the side in front. */

const isOwnUnit = (entity, type, side) => {
    const unit = entity.active ? entity.getComponent(UnitComponent) : null;
    return unit?.unitType === type && (unit.playerId ?? unit.faction) === side && !entity.getComponent(HealthComponent)?.isDead;
};

/** One half of the power bar, from a power grid (see computeFactionPowerGrid) or null in the dark. */
export function powerReading(grid) {
    if (!grid) return { text: "none", fill: 0, state: "none" };
    const { totalProduced: made, totalConsumed: used } = grid;
    const state = used > made ? "low" : used > made * 0.8 && used > 0 ? "warn" : "ok";
    return { text: `${used} / ${made}`, fill: made > 0 ? Math.min(1, used / made) : used > 0 ? 1 : 0, state };
}

/** What a helipad's helicopters do by themselves (U38). */
const PAD_WORK_WORDS = Object.freeze({
    auto: { label: "By itself", text: "What the building beside it is for: crates at a headquarters, squads at barracks, wounded at a hospital, a mechanic at a repair building, fuel at a supply depot." },
    freight: { label: "Crates", text: "Brings other bases the crates that they lack, and takes some back." },
    squads: { label: "Squads", text: "Flies new soldiers of the barracks beside it to their rally point." },
    wounded: { label: "Wounded", text: "Fetches badly wounded soldiers out of the fight." },
    mechanic: { label: "Mechanic", text: "Brings a mechanic to vehicles that stand broken." },
    fuel: { label: "Fuel", text: "Brings a crate of fuel to vehicles that ran dry." },
    none: { label: "Nothing", text: "Its helicopters wait for your orders." }
});

export class BaseControls {
    constructor({ application, camera, world, tileMap, base, power, progress = null, repairs = null, herds = null, transport, supply = null, dayNight = null, commandSystem, selectionSystem, matchTask = null, faction, playerId = faction, textures = null, teamColor = "#3b82f6", panelManager = null, gameData = null, onNotice = () => {}, onFocus = () => {}, onTrade = null, onOpenBigMap = null, onOpenTechTree = null, onOrder = null, onSendMine = null, getStripMines = () => [], getDieselSeeps = () => [], foundThings = null, onStance = () => {}, isRadarShown = () => false, isKnown = () => true, keyMap = new KeyMap() }) {
        Object.assign(this, { application, camera, world, tileMap, base, power, progress, repairs, herds, transport, supply, dayNight, commandSystem, selectionSystem, faction, playerId: playerId ?? faction, teamColor, panelManager, gameData, onNotice, onFocus, onTrade, onOpenBigMap, onOpenTechTree, onOrder, onSendMine, getStripMines, getDieselSeeps, foundThings, onStance, isRadarShown, isKnown, keyMap });
        this.matchTask = matchTask ?? selectionSystem?.matchTask ?? new MatchTaskController();
        if (selectionSystem && !selectionSystem.matchTask) selectionSystem.matchTask = this.matchTask;
        this._inDestroy = false;
        this._activeToolToken = null;
        this.buildTooltip = new BuildTooltip();
        this.tileKeyTimer = null; // runs while digits pick a tile
        this.pinned = false; // the card stays open without a selection, with the building used last
        this.unitsShown = []; // selected units whose card is open
        this.page = "buildings"; // of the headquarters
        this.lastUsed = {}; // capability -> id of the building whose card was open last
        this.lastCard = null;
        this.openedCard = null;
        this.cardScrolls = new Map(); // kind of card -> how far down the player had scrolled
        this.cardTop = 0;
        this.cardReturns = false;
        this.pointedId = null; // the tile that the technology tree led to
        this.chosenId = null; // which of several selected buildings of one kind takes the orders
        this.placingFrom = null; // the headquarters that built what is being placed
        this.rangeOn = false;
        this.picked = null; // key of the line whose orders are open
        this.tool = null; // "place" or "line"
        this.lineTool = null;
        this.wall = null; // WallTool while a wall is being put down
        this.rallyMarker = null;
        this._rallyDrawn = false;
        this._onRallySet = (point) => {
            this.rallyMarker = point ? { x: point.x, y: point.y, atMs: this.nowMs() } : null;
            this.refresh();
        };
        if (this.selectionSystem && !this.selectionSystem.onRallySet) {
            this.selectionSystem.onRallySet = this._onRallySet;
        }
        this._unsubTask = this.matchTask.subscribe(() => {
            if (!this._inDestroy && this.dock) this.refresh();
        });
        this.hoveredBuilding = null;
        this.pointer = null;
        this.frames = 0;
        this.listKey = "";
        this.drawnCameos = [];
        this.cameos = new CameoSheet({
            manifest: textures?.manifest ?? null,
            // The pages of the picture set the match uses (P06)
            ...(textures?.basePath ? { baseUrl: textures.basePath } : {}),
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
        this.overheadWires = new PIXI.Graphics(); // above ground/vehicles/low buildings, below aircraft/smoke/menus (B32)
        this.overheadWires.eventMode = "none";
        this.overheadWires.zIndex = FLYING - 20;
        const wireLayer = application?.layers?.[STANDING_LAYER] ? STANDING_LAYER : "effects";
        application.addToLayer(this.overheadWires, wireLayer);
        this.airLinkGraphics = new PIXI.Graphics();
        this._airLinksDrawn = false;
        this.lastLightSig = "";
        this.placeRange = new PIXI.Graphics();
        this.ghostGraphics = new PIXI.Graphics();
        this.rallyGraphics = new PIXI.Graphics();
        this.graphics = [this.rangeArea, this.rangeEdge, this.placeRange, this.airLinkGraphics, this.lines, this.rallyGraphics, this.ghostGraphics];
        for (const graphic of this.graphics) {
            graphic.eventMode = "none";
            application.addToLayer(graphic, "ui"); // the player put it there, so it shows above the fog too
        }

        this.ghost = new PlacementGhost({
            tileMap,
            graphics: this.ghostGraphics,
            rangeGraphics: this.placeRange,
            refine: (type, near, check) => this.base.explainOtherBase(this.playerId, type, this.base.checkUnits(this.playerId, type, this.base.refine(type, near, check, this.playerId)), this.placingFrom),
            onConfirm: ({ buildingType, footprint, facing, placements }) => {
                this.send(COMMAND_TYPES.PLACE_BUILDING, {
                    buildingType,
                    x: (footprint.tx + footprint.width / 2) * tileMap.tileSize,
                    y: (footprint.ty + footprint.height / 2) * tileMap.tileSize,
                    tileX: footprint.tx,
                    tileY: footprint.ty,
                    ...(Number.isInteger(facing) ? { facing } : {}),
                    ...(Array.isArray(placements) && placements.length > 0 ? { placements } : {}),
                    ...(this.placingFrom !== null && { buildingId: this.placingFrom })
                });
                this.endTool({ completed: true });
            },
            onRefused: ({ reason, message }) => onNotice(message || BUILD_MESSAGES[reason] || "You can't build here.")
        });
        this.createPanel();
        this.refresh();
    }

    send(type, payload) {
        this.commandSystem.enqueue(type, payload, { tick: this.world.tick + 1, playerId: this.playerId });
    }

    // ---- the panel -------------------------------------------------------

    createPanel() {
        this.rangeButton = button({ label: this.keyMap.hint("Power range", "powerRange"), wide: true, pressed: false, onClick: () => this.toggleRange() });
        this.rangeButton.id = "power-range-btn";
        this.lineThumbEntries = [];
        this.lineButtons = Object.fromEntries(Object.entries(this.base.rules.lines).map(([kind, { name }]) => {
            const cameoId = this.cameos.resolve(this.faction, kind, null);
            const thumb = el("canvas", { class: "base-line__thumb", width: 28, height: 21, "aria-hidden": "true" });
            const tctx = thumb.getContext?.("2d");
            if (tctx && cameoId) this.cameos.draw(tctx, 28, 21, cameoId, this.teamColor);
            if (cameoId) this.lineThumbEntries.push({ canvas: thumb, cameoId, w: 28, h: 21 });
            const node = button({ label: name, pressed: false, onClick: () => (this.lineTool?.kind === kind ? this.endTool() : this.beginLine(kind, { preselect: true })) });
            node.id = `${kind}-btn`;
            node.classList.add("base-line__btn");
            node.prepend(thumb);
            return [kind, node];
        }));
        this.lineList = el("div", { class: "base-panel__lines", role: "group", "aria-label": "Lay a line" }, ...Object.values(this.lineButtons));
        this.lineBox = el("div", { class: "base-panel__line", hidden: true });
        this.buildingBox = el("div", { class: "base-panel__building", id: "building-box", hidden: true });
        this.title = el("h2", {}, "");
        this.pinButton = el("button", {
            type: "button", class: "base-card__tool", id: "card-pin", "aria-pressed": "false",
            title: this.keyMap.hint("Keep this card open", "pinCard"), "aria-label": "Keep this card open", onclick: () => this.togglePin()
        }, "Pin");
        this.closeButton = el("button", {
            type: "button", class: "base-card__tool", id: "card-close", title: "Close", "aria-label": "Close this card", onclick: () => this.closeCard()
        }, icon("close"));
        this.health = el("div", { class: "base-card__health", role: "img" }, el("i", {}));
        this.numbers = el("div", { class: "base-card__numbers", id: "card-numbers", role: "group", "aria-label": "Which one takes your orders" });
        this.status = el("p", { class: "base-card__status", id: "card-status", role: "status" });
        this.pages = el("div", { id: "card-pages" });
        this.tierBox = el("div", { class: "base-panel__tier", id: "tier-research-box", hidden: true });
        this.unitCard = el("div", { class: "unit-card", id: "unit-card", hidden: true });
        this.unitCardKey = "";
        this.thingBox = el("div", { class: "base-panel__building", id: "thing-box", hidden: true });
        this.thing = null; // what was clicked that isn't the player's (UI42)
        this.thingShown = null;
        this.thingKey = "";
        this.selectedUnitsShown = [];
        this.list = el("div", { class: "base-panel__list", id: "build-list" });
        this.body = el("div", { class: "base-card__body" }, this.tierBox, this.list, this.rangeButton, this.lineList, this.lineBox);
        this.panel = el("section", { class: "ui base-panel", id: "base-panel", "aria-label": "Selected building", "data-faction": this.faction, hidden: true },
            el("div", { class: "ui-panel" },
                el("div", { class: "base-card__head" }, this.title, this.pinButton, this.closeButton),
                this.health, this.numbers, this.status, this.pages, this.body, this.buildingBox, this.unitCard, this.thingBox));
        const roster = rosterForFaction(this.base.buildingDefs, this.faction, "buildings");
        const maker = ({ capability }) => roster.find(({ id }) => hasBuildingCapability(id, capability, this.base.buildingDefs));
        this.kinds = CARD_KINDS.filter((kind) => !kind.onlyWithYard || maker(kind))
            .map((kind) => ({ ...kind, makerName: maker(kind)?.name ?? kind.label }));
        this.superweaponStrip = el("div", { class: "superweapon-strip", id: "superweapon-strip", role: "status", hidden: true });
        this.superweaponStripKey = "";
        this.strip = new CardStrip({
            kinds: this.kinds,
            onOpen: (id) => this.openKind(id),
            onStart: () => this.showBuilder(),
            onArmy: () => this.selectArmyScreenFirst(),
            onBox: () => this.toggleBoxSelect(),
            onTree: this.onOpenTechTree ? () => this.onOpenTechTree() : null
        });
        this.touchBoxArmed = false;
        if (this.panelManager) {
            this.frame = createPanelFrame({
                id: "build",
                elementId: "card-dock",
                className: "card-dock",
                title: "Build",
                faction: this.faction,
                closable: true,
                resizable: true,
                content: [this.superweaponStrip, this.strip.node, this.panel],
                onDragStart: () => this.panelManager.beginDrag("build"),
                onDragMove: (dx, dy) => this.panelManager.moveDrag("build", dx, dy),
                onDragEnd: () => this.panelManager.endDrag("build"),
                onKeyMove: (dx, dy) => this.panelManager.nudgePanel("build", dx, dy),
                onResizeStart: () => this.panelManager.beginResize("build"),
                onResizeMove: (dw, dh) => this.panelManager.moveResize("build", dw, dh),
                onResizeEnd: () => this.panelManager.endResize("build"),
                onResetSize: () => this.panelManager.resetPanelSize("build"),
                onKeyResize: (dw, dh) => this.panelManager.resizeByKey("build", dw, dh),
                onPinToggle: (next) => this.panelManager.setPinned("build", next),
                onClose: () => this.panelManager.closePanel("build")
            });
            this.dock = this.frame.root;
            document.body.appendChild(this.dock);
            this.panelManager.register({
                id: "build",
                title: "Build",
                element: this.dock,
                frame: this.frame,
                closable: true,
                resizable: true
            });
        } else {
            this.frame = null;
            this.dock = el("div", { class: "card-dock", id: "card-dock" }, this.superweaponStrip, this.strip.node, this.panel);
            document.body.appendChild(this.dock);
        }
        // Game keys are read from the canvas, so using the panel must not keep the focus
        this.dock.addEventListener("mousedown", (event) => event.preventDefault());
        this.dock.addEventListener("click", () => this.onFocus());
        this._dockPointerDownUntil = 0;
        const markPressed = () => {
            this._dockPointerDownUntil = (typeof performance !== "undefined" ? performance.now() : Date.now()) + 600;
        };
        const clearPressed = () => {
            this._dockPointerDownUntil = 0;
        };
        this.dock.addEventListener("touchstart", markPressed, { passive: true });
        this.dock.addEventListener("pointerdown", markPressed, { passive: true });
        this.dock.addEventListener("touchend", clearPressed, { passive: true });
        this.dock.addEventListener("touchcancel", clearPressed, { passive: true });
        this.dock.addEventListener("pointerup", clearPressed, { passive: true });
        this.dock.addEventListener("pointercancel", clearPressed, { passive: true });
    }

    _isDockPressed() {
        const now = typeof performance !== "undefined" ? performance.now() : Date.now();
        return this._dockPointerDownUntil > now;
    }

    /** Under the map, or at the top while there is no radar to draw one. */
    placeDock() {
        if (this.panelManager) return;
        const { minimap, topBar } = hudLayout(window.innerWidth, window.innerHeight, 1);
        const top = `${(this.isRadarShown() ? minimap.y + minimap.height : topBar.height) + DOCK_GAP}px`;
        if (this.dock.style.getPropertyValue("--dock-top") !== top) this.dock.style.setProperty("--dock-top", top);
    }

    /** After a defeat nothing can be ordered any more. */
    lock() {
        this.locked = true;
        this.dock.hidden = true;
    }

    // ---- which card is open ----------------------------------------------

    togglePin() {
        this.pinned = !this.pinned;
        if (this.pinned && !this.card().entity) this.lastCard = this.nearest(this.base.yardsOf(this.playerId))?.id ?? null;
        this.refresh();
    }

    closeCard() {
        this.pinned = false;
        this.thing = null;
        if (this.tool === "line") this.endTool();
        this.pickLine(null);
        this.selectionSystem.clearSelection();
        this.refresh();
    }

    /** The player's selected buildings. Units come first, so with one of them there are none. */
    selectedBuildings() {
        const own = [];
        for (const entity of this.selectionSystem.selectedEntities) {
            if (!entity?.active) continue;
            if (entity.hasComponent(UnitComponent)) return [];
            if (this.isOwnBuilding(entity)) own.push(entity);
        }
        return own;
    }

    isOwnBuilding(entity) {
        const building = entity?.active && !entity.hasComponent(LinePostComponent) ? entity.getComponent(BuildingComponent) : null;
        return Boolean(building && (building.playerId ?? building.faction) === this.playerId && !building.selling
            && !entity.getComponent(HealthComponent)?.isDead);
    }

    /**
     * The card that is open: `entity` is the building that takes the orders, `group` all buildings that are selected.
     * Different kinds of buildings have no `entity`, the player picks one of the kinds first.
     */
    card() {
        const group = this.selectedBuildings();
        if (new Set(group.map((entity) => entity.getComponent(BuildingComponent).buildingType)).size > 1) return { entity: null, group };
        const chosen = group.find(({ id }) => id === this.chosenId) ?? group[0];
        if (chosen) return { entity: chosen, group };
        const last = this.pinned && this.lastCard !== null ? this.world.getEntityById(this.lastCard) : null;
        return { entity: this.isOwnBuilding(last) ? last : null, group: [] };
    }

    /** What the building makes, from the table of cards, or null when it makes nothing or still goes up. */
    kindOf(entity) {
        const building = entity?.getComponent(BuildingComponent);
        if (!building || building.constructing) return null;
        const able = this.kinds.filter(({ capability }) => (capability === "headquarters"
            ? this.base.isYard(building) : hasBuildingCapability(building.buildingType, capability, this.base.buildingDefs)));
        return able.find(({ page }) => page === this.page) ?? able[0] ?? null;
    }

    makersOf({ capability }) {
        return capability === "headquarters" ? this.base.yardsOf(this.playerId) : this.base.producersOf(this.playerId, capability);
    }

    /** What a building works on, first what it makes now. */
    lineOfMaker({ capability }, id) {
        return capability === "headquarters" ? this.base.lineOf(this.playerId, id) : this.base.unitLineOf(this.playerId, capability, id);
    }

    /** Finished buildings that this headquarters can put down: its own, and what a lost one left. */
    readyAt(yardId) {
        const standing = new Set(this.base.yardsOf(this.playerId).map(({ id }) => id));
        const { readyEntries } = this.base.yardOf(this.playerId);
        return readyEntries.filter(({ payer }) => payer === yardId || !standing.has(payer));
    }

    /**
     * A strip icon or its key: the card of that kind of building, first the one used last, then the next one.
     * A building that waits for its place comes first: then the map waits for a click.
     */
    openKind(id) {
        if (this.panelManager?.getPanelState("build")?.closed) {
            this.panelManager.openPanel("build");
        }
        const kind = this.kinds.find((one) => one.id === id);
        const makers = this.makersOf(kind);
        this.useTileKeys(false);
        if (makers.length === 0) {
            this.onNotice(this.missingText(kind));
            return;
        }
        const wasPlacing = this.tool === "place";
        this.endTool();
        if (id === "base" && !wasPlacing) {
            const [entry] = this.base.yardOf(this.playerId).readyEntries;
            if (entry) {
                this.page = pageOf(this.base.buildingDefs.get(entry.itemId), this.base.buildingDefs);
                this.select(makers.find((maker) => maker.id === entry.payer) ?? this.usedLast(kind, makers));
                this.beginPlacing(entry.itemId, entry.payer);
                return;
            }
        }
        const { entity } = this.card();
        const shown = makers.indexOf(entity);
        const samePage = !kind.page || this.page === kind.page;
        if (kind.page) this.page = kind.page;
        this.select(shown < 0 ? this.usedLast(kind, makers) : samePage ? makers[(shown + 1) % makers.length] : entity);
    }

    /** Open the card that makes a building, unit or upgrade, or the card of the tier research (no id), and point at its tile. */
    showItem(itemId = null) {
        const { buildingDefs, unitDefs } = this.base;
        const [building, unit] = [buildingDefs.get(itemId), unitDefs.get(itemId)];
        const kind = this.kinds.find(({ page, capability }) => (unit
            ? capability === producerCapabilityForUnit(unit)
            : page === (building ? pageOf(building, buildingDefs) : "buildings")));
        const makers = kind ? this.makersOf(kind) : [];
        if (makers.length === 0) {
            if (kind) this.onNotice(this.missingText(kind));
            return;
        }
        if (this.panelManager?.getPanelState("build")?.closed) this.panelManager.openPanel("build");
        this.endTool();
        if (kind.page) this.page = kind.page;
        this.pointedId = itemId;
        clearTimeout(this.pointTimer);
        this.pointTimer = setTimeout(() => {
            this.pointedId = null;
            this.refresh();
        }, POINT_MS);
        this.select(this.usedLast(kind, makers));
        this.list.querySelector(".is-pointed")?.scrollIntoView?.({ block: "center" });
    }

    /** Select the player's nearest building or unit of a type and look at it. */
    goToOwn(type) {
        const own = this.world.getEntitiesWith(TransformComponent).filter((entity) => (this.isOwnBuilding(entity)
            ? entity.getComponent(BuildingComponent).buildingType === type && !entity.getComponent(BuildingComponent).constructing
            : isOwnUnit(entity, type, this.playerId)));
        const nearest = own.length > 0 ? this.nearest(own) : null;
        if (!nearest) return;
        const { x, y } = nearest.getComponent(TransformComponent);
        this.endTool();
        this.select(nearest);
        this.camera.centerOn(x, y);
    }

    /** Let the digits pick a tile for a moment, and show them on the tiles. */
    useTileKeys(on) {
        clearTimeout(this.tileKeyTimer);
        this.tileKeyTimer = on ? setTimeout(() => this.useTileKeys(false), TILE_KEYS_MS) : null;
        this.list.classList.toggle("shows-keys", on);
    }

    /** Write the player's keys on the buttons, after they were changed in the settings. */
    showKeys() {
        this.rangeButton.textContent = this.keyMap.hint("Power range", "powerRange");
        this.pinButton.title = this.keyMap.hint("Keep this card open", "pinCard");
        this.boxKey = "";
        this.refresh();
    }

    usedLast({ capability }, makers) {
        return makers.find(({ id }) => id === this.lastUsed[capability]) ?? this.nearest(makers);
    }

    /** Why nothing of a kind can be built yet. The strip and the notice both say it with these words (UI94). */
    missingText({ page, makerName }) {
        if (this.base.yardsOf(this.playerId).length === 0) {
            return this.builder() ? "Unpack your builder to start" : "No builder and no headquarters left";
        }
        return page ? "Needs headquarters" : `Needs ${plainName(makerName)}`;
    }

    /** The player's vehicle that turns into a headquarters, or null. */
    builder() {
        return this.world.getEntitiesWith(UnitComponent).find((entity) => entity.active
            && (entity.getComponent(UnitComponent).playerId ?? entity.getComponent(UnitComponent).faction) === this.playerId
            && !entity.getComponent(HealthComponent)?.isDead && isMcvEntity(entity, this.base.unitDefs)) ?? null;
    }

    /** Pick the builder and bring it into view: its card then has the order to unpack. */
    showBuilder() {
        const builder = this.builder();
        if (!builder) return;
        const { x, y } = builder.getComponent(TransformComponent);
        this.select(builder);
        this.camera.centerOn(x, y);
    }

    select(...entities) {
        this.selectionSystem.clearSelection();
        for (const entity of entities) this.selectionSystem.selectEntity(entity);
        this.pickLine(null);
        this.refresh();
    }

    /** The building nearest the middle of the screen, the oldest on a tie. */
    nearest(entities) {
        const centre = this.centre();
        let best = entities[0] ?? null;
        let bestDistance = Infinity;
        for (const entity of entities) {
            const { x, y } = entity.getComponent(TransformComponent);
            const distance = Math.hypot(x - centre.x, y - centre.y);
            if (distance < bestDistance) [best, bestDistance] = [entity, distance];
        }
        return best;
    }

    /** Pick own fighting units on screen; tap again (or if none in view) for all on the map (DS30 section 3). */
    selectArmyScreenFirst() {
        const sel = this.selectionSystem;
        if (!sel || typeof sel.ownUnits !== "function" || typeof sel.selectOnly !== "function") return [];
        const fighters = sel.ownUnits().filter((entity) => isHunter(entity) && countsAsArmyUnit(entity));
        if (fighters.length === 0) {
            this.onNotice("You have no units with guns yet.");
            return [];
        }
        const view = typeof sel.getViewportWorldBounds === "function" ? sel.getViewportWorldBounds() : null;
        const onScreen = view
            ? fighters.filter((entity) => {
                const pos = entity.getComponent?.(TransformComponent);
                return pos && pos.x >= view.x && pos.x <= view.x + view.width && pos.y >= view.y && pos.y <= view.y + view.height;
            })
            : fighters;
        const current = sel.selectedEntities || new Set();
        const screenAlreadyPicked = onScreen.length > 0
            && onScreen.length === current.size
            && onScreen.every((entity) => current.has(entity));
        const next = (screenAlreadyPicked || onScreen.length === 0) ? fighters : onScreen;
        this.touchBoxArmed = false;
        this.strip?.setBoxArmed(false);
        if (this.selectionSystem) this.selectionSystem.touchBoxArmed = false;
        sel.selectOnly(next);
        this.refresh();
        return next;
    }

    /** Toggle touch box-selection mode for players who prefer tapping a button instead of holding. */
    toggleBoxSelect() {
        this.touchBoxArmed = !this.touchBoxArmed;
        if (this.selectionSystem) this.selectionSystem.touchBoxArmed = this.touchBoxArmed;
        this.strip?.setBoxArmed(this.touchBoxArmed);
        if (this.touchBoxArmed) {
            this.onNotice("Drag across units to pick them.");
        }
        return this.touchBoxArmed;
    }

    updateStrip() {
        const { entity } = this.card();
        const open = this.kindOf(entity)?.id;
        const { readyEntries } = this.base.yardOf(this.playerId);
        const research = this.base.researchOf?.(this.playerId) ?? null;
        const hasYard = this.base.yardsOf(this.playerId).length > 0;
        const start = hasYard ? null : { text: this.missingText(this.kinds[0]), canShow: Boolean(this.builder()) };
        const sel = this.selectionSystem;
        if (sel && typeof sel.touchBoxArmed === "boolean" && sel.touchBoxArmed !== this.touchBoxArmed) {
            this.touchBoxArmed = sel.touchBoxArmed;
        }
        const fighters = typeof sel?.ownUnits === "function"
            ? sel.ownUnits().filter((unit) => isHunter(unit) && countsAsArmyUnit(unit))
            : [];
        const current = sel?.selectedEntities || new Set();
        const armyActive = fighters.length > 0 && fighters.every((unit) => current.has(unit));
        this.strip.setArmyState({ count: fighters.length, active: armyActive });
        this.strip.setBoxArmed(this.touchBoxArmed);
        this.strip.setTreeText(this.keyMap.hint("Technology tree", "techTree"));
        this.strip.show(this.kinds.map((kind) => {
            const { id, label, action, page } = kind;
            const makers = this.makersOf(kind);
            const states = makers.map((maker) => {
                const line = this.lineOfMaker(kind, maker.id);
                const mine = !page || (line[0] && pageOf(this.base.itemOf(line[0].itemId), this.base.buildingDefs) === page);
                const researchHere = id === "base" && research?.hqId === maker.id;
                if (!mine && researchHere) {
                    const still = Boolean(research.pausedMessage);
                    return { works: !still, still, text: still ? `Tier ${research.tier}: ${research.pausedMessage}` : `Researching Tier ${research.tier}` };
                }
                const still = mine && (line[0] ? Boolean(line[0].pausedMessage) : !page && !this.base.producerPowerStatus(maker).online);
                return { works: Boolean(mine && line[0] && !still), still, text: still ? this.producerStatus(maker, line) : "" };
            });
            const working = states.filter(({ works }) => works).length;
            const trouble = states.filter(({ still }) => still);
            const ready = id === "base" && readyEntries.length > 0;
            const words = [
                ready ? `${this.base.itemOf(readyEntries[0].itemId)?.name} is ready: click to place it` : null,
                working > 0 ? `${working} working` : null, trouble[0]?.text ?? null
            ].filter(Boolean).join(". ");
            return {
                id, key: this.keyMap.label(action), missing: makers.length === 0,
                needs: makers.length === 0 && hasYard ? this.missingText(kind) : "", open: open === id, ready, working, trouble: trouble.length > 0,
                title: `${this.keyMap.hint(label, action)}${makers.length === 0 ? `: ${this.missingText(kind)}` : words ? `: ${words}` : ""}`
            };
        }), start);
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
        const { queue, readyEntries } = this.base.yardOf(this.playerId);
        const activeLine = category === "building"
            ? (owner ? this.base.lineOf(this.playerId, owner.id) : queue.items)
            : [];
        const queuedHere = activeLine.some((entry) => entry.itemId === itemId);
        const readyCount = (owner ? this.readyAt(owner.id) : readyEntries).filter((entry) => entry.itemId === itemId).length;
        this.send(COMMAND_TYPES.CANCEL_BUILD, { itemId, ...(owner && { buildingId: owner.id }) });
        if (category === "building" && this.tool === "place" && this.ghost.buildingType === itemId && (!owner || this.placingFrom === null || this.placingFrom === owner.id) && !queuedHere && readyCount <= 1) {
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
        const { queue, readyEntries } = this.base.yardOf(this.playerId);
        if (this.tool === "place" && !this.wall?.from && !readyEntries.some(({ itemId, payer }) => itemId === this.ghost.buildingType && payer === this.placingFrom)) {
            this.endTool();
            return;
        }
        const { entity, group } = this.card();
        const kind = this.kindOf(entity);
        const isYard = Boolean(kind?.page);
        if (kind) this.lastUsed[kind.capability] = entity.id;
        if (entity) this.lastCard = entity.id;
        const makers = kind ? this.makersOf(kind) : [];
        const line = kind ? this.lineOfMaker(kind, entity.id) : [];
        const [current] = line;
        const mine = isYard ? this.readyAt(entity.id) : [];
        const { unitDefs, buildingDefs } = this.base;
        const options = !kind ? [] : isYard
            ? this.base.optionsOf(this.playerId).filter(({ id, missing }) => missing.length <= 1 && pageOf(buildingDefs.get(id), buildingDefs) === this.page)
            : this.base.unitOptionsOf(this.playerId, entity?.id).filter(({ id }) => producerCapabilityForUnit(unitDefs.get(id)) === kind.capability);
        const upgrades = isYard && this.page === "buildings" ? this.base.upgradeOptionsOf(this.playerId).filter(({ missing }) => missing.length <= 1) : [];
        const toggleUpgrades = isYard && this.page === "buildings"
            ? upgradesFor(this.base.rules, this.faction)
                .filter((u) => u.toggleable && hasUpgrade(this.base.match, this.playerId, u.id))
                .map((u) => ({ id: u.id, name: u.name, text: u.text, enabled: isUpgradeEnabled(this.base.match, this.playerId, u.id) }))
            : [];
        const researched = this.base.researchedTiersOf?.(this.playerId) ?? [1];
        const research = this.base.researchOf?.(this.playerId) ?? null;
        const nextResearch = this.base.nextResearchOf?.(this.playerId) ?? null;
        const makerLines = makers.map((maker) => this.lineOfMaker(kind, maker.id));
        const pool = getFactionResources(this.base.match, this.playerId);
        const paying = entity ? this.base.payingBase(this.playerId, { payer: entity.id }) : null;
        const localGoods = paying?.goods || null;
        const tileStock = localGoods
            ? { ...localGoods, "dirty-energy": pool["dirty-energy"], "clean-energy": pool["clean-energy"] }
            : pool;
        const otherStock = {};
        const zeroOther = {};
        for (const rid of RESOURCE_IDS) {
            zeroOther[rid] = 0;
            otherStock[rid] = !localGoods || rid === "dirty-energy" || rid === "clean-energy"
                ? 0
                : Math.max(0, Math.floor((pool[rid] ?? 0) - (localGoods[rid] ?? 0)));
        }
        const key = JSON.stringify([
            entity?.id, entity?.getComponent(BuildingComponent).constructing, entity?.getComponent(BuildingComponent).powered, group.map(({ id }) => id), kind?.id, options, upgrades, toggleUpgrades.map(({ id, enabled }) => [id, enabled]), line.map(({ id, itemId }) => [id, itemId]), queue.length, current?.pausedMessage,
            makers.map((maker, i) => [maker.id, makerLines[i].map(({ id, pausedMessage }) => [id, pausedMessage]), isYard || this.base.producerPowerStatus(maker).online]),
            basesOf(this.base.match, this.playerId).map(({ id }) => id), mine, this.ghost.buildingType, this.placingFrom,
            this.pointedId, researched, research?.id ?? null, research?.hqId ?? null, research?.pausedMessage ?? null, nextResearch,
            RESOURCE_IDS.map((rid) => [Math.floor(tileStock[rid] ?? 0), otherStock[rid] ?? 0])
        ]);
        if (key === this.listKey) return;
        this.listKey = key;
        this.updateTierBox(entity, isYard, researched, research, nextResearch);
        const opened = kind?.id ?? entity?.id;
        if (opened !== this.openedCard) {
            this.leaveCard();
            this.openedCard = opened;
        }
        this.building = null;
        this.producerNotes = [];
        this.drawnCameos = [];
        const name = (id) => this.base.itemOf(id)?.name || id;
        const missingLabel = (missing) => missing
            .map((m) => name(resolveForFaction(m, "buildings", this.faction, buildingDefs) || m).toLowerCase())
            .join(" and ");
        const lockReason = (missing, missingTier, heroLimitReached = false) => {
            if (heroLimitReached) return "Limit 1";
            const parts = [];
            if (missing.length > 0) parts.push(missingLabel(missing));
            if (missingTier !== null && missingTier !== undefined) parts.push(`tier ${missingTier} research`);
            return parts.join(" and ");
        };
        let tiles = 0;
        const item = (category) => ({ id, unlocked, missing, missingTier, partReason, heroLimitReached = false }) => {
            tiles += 1;
            const def = category === "unit" ? unitDefs.get(id) : category === "building" ? buildingDefs.get(id) : this.base.itemOf(id);
            const tileCost = def?.costs || this.base.itemOf(id)?.costs || {};
            const waitsForPlace = mine.find(({ itemId }) => itemId === id);
            const isReady = Boolean(waitsForPlace);
            const waiting = line.filter(({ itemId }) => itemId === id).length;
            const canCancel = waiting > 0 || isReady;
            // An upgrade counts for the whole side, so a second headquarters can't make it too
            const elsewhere = category === "upgrade" && waiting === 0 && queue.items.some(({ itemId }) => itemId === id);
            const isActive = current?.itemId === id;
            const progress = isActive && current.buildTimeMs > 0
                ? Math.min(1, Math.max(0, (current.progressMs || 0) / current.buildTimeMs))
                : null;
            const lowPower = Boolean(isActive && current.pausedMessage && /power/i.test(current.pausedMessage));
            const attr = category === "unit" ? "data-unit" : category === "upgrade" ? "data-upgrade" : "data-building";
            const cameoId = this.cameos.resolve(this.faction, id, def);
            const isConnector = category === "building" && Boolean(this.base.joinsBases?.(id));
            const itemStock = isConnector ? pool : tileStock;
            const itemOtherStock = isConnector ? zeroOther : otherStock;
            const node = cameo({
                name: name(id),
                cost: tileCost,
                stock: itemStock,
                otherStock: itemOtherStock,
                showName: true,
                unlocked: unlocked || isReady,
                needs: partReason || lockReason(missing, missingTier, heroLimitReached),
                ready: isReady,
                progress: isReady ? null : progress,
                queue: waiting,
                hotkey: tiles <= TILE_KEYS ? String(tiles) : "",
                lowPower,
                onCancel: canCancel ? () => this.cancelOrder(id, entity, category) : null,
                drawArt: (ctx, w, h) => this.cameos.draw(ctx, w, h, cameoId, this.teamColor),
                onClick: (event) => (elsewhere ? undefined : isReady ? this.beginPlacing(id, waitsForPlace.payer) : this.order(entity, id, category, event?.shiftKey))
            });
            node.setAttribute(attr, id);
            if (elsewhere) {
                node.disabled = true;
                node.classList.add("is-locked");
            }
            const leadsToTree = !unlocked && !isReady && Boolean(this.onOpenTechTree) && (missing.length > 0 || Boolean(missingTier));
            if (leadsToTree) {
                node.classList.add("leads-to-tree");
                node.addEventListener("click", () => {
                    this.buildTooltip?.hideSoon();
                    this.onOpenTechTree(category === "upgrade" ? `ability:${id}` : id);
                });
            } else if (!unlocked && !isReady) {
                node.disabled = true;
            }
            node.classList.toggle("is-pointed", this.pointedId === id);
            node.setAttribute("aria-pressed", isReady && this.ghost.buildingType === id ? "true" : "false");
            const desc = this.itemTooltip(id);
            const header = canCancel
                ? `${name(id)} — right-click or press × to cancel`
                : elsewhere
                    ? `${name(id)} — At another headquarters`
                    : `${name(id)}${desc ? `: ${desc}` : ""}`;
            const costTip = formatCostTooltip(tileCost, itemStock, itemOtherStock);
            const tipModel = buildTooltipModel({
                name: name(id),
                cost: tileCost,
                stock: itemStock,
                otherStock: itemOtherStock,
                def,
                category,
                gameData: this.gameData,
                description: desc,
                needs: !unlocked && !isReady ? missingLabel(missing) : "",
                statusNote: isActive && current.pausedMessage
                    ? `${current.pausedMessage}. Right-click or press × to cancel`
                    : (canCancel ? "Right-click or press × to cancel" : elsewhere ? "At another headquarters" : leadsToTree ? "Click to see how to get it" : "")
            });
            node.removeAttribute("title");
            node.title = "";
            node.setAttribute("aria-description", [header, costTip].filter(Boolean).join(". "));
            node._buildTipModel = tipModel;
            const allowAutoTip = () => {
                const ds = typeof document !== "undefined" ? document.documentElement?.dataset : null;
                return ds?.controls !== "touch" && ds?.layout !== "phone";
            };
            node.addEventListener("mouseenter", () => { if (allowAutoTip()) this.buildTooltip?.schedule(node, tipModel, this.panel); });
            node.addEventListener("focus", () => { if (allowAutoTip()) this.buildTooltip?.schedule(node, tipModel, this.panel); });
            node.addEventListener("mouseleave", () => this.buildTooltip?.hideSoon());
            node.addEventListener("blur", () => this.buildTooltip?.hideSoon());
            node.addEventListener("contextmenu", (event) => {
                event.preventDefault();
                if (canCancel) this.cancelOrder(id, entity, category);
            });
            const band = node.querySelector(".ui-cameo__band");
            if (band) {
                if (isReady) band.textContent = "Ready: place it";
                else if (elsewhere) band.textContent = "Other HQ";
                else if (isActive && current.pausedMessage) band.textContent = current.supplyReasons?.[0] ?? current.pausedMessage;
            }
            const cancelSlot = node.querySelector(".ui-cameo__cancel");
            if (cancelSlot) {
                cancelSlot.dataset.cancel = id;
                cancelSlot.addEventListener("contextmenu", (event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    this.cancelOrder(id, entity, category);
                });
            }
            if (cameoId) {
                for (const canvas of node.querySelectorAll("canvas")) {
                    this.drawnCameos.push({ canvas, cameoId, w: 144, h: 108 });
                }
            }
            if (isActive) {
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
                onclick: (event) => this.order(entity, id, category, event.shiftKey)
            }, "+") : null;
            return el("div", { class: "base-item-row base-tile" }, node, anotherBtn);
        };
        const gridOf = (entries, category) => (entries.length > 0
            ? [el("div", { class: "base-panel__grid" }, ...entries.map(item(category)))]
            : []);
        this.pages.hidden = !isYard;
        if (isYard) this.showPages(mine);
        this.numbers.replaceChildren(...this.numberButtons(entity, group, makers, makerLines));
        this.numbers.hidden = this.numbers.children.length === 0;
        this.updateStatus(entity, kind, line);
        this.list.replaceChildren(
            ...this.kindButtons(entity ? [] : group),
            ...gridOf(options, kind?.makes),
            ...(upgrades.length > 0 || toggleUpgrades.length > 0 ? [el("h3", {}, "Transport upgrades")] : []),
            ...gridOf(upgrades, "upgrade"),
            ...toggleUpgrades.map((u) => el(
                "div",
                { class: "base-item-row" },
                el("button", {
                    type: "button",
                    class: `base-item${u.enabled ? " is-active" : ""}`,
                    "data-toggle-upgrade": u.id,
                    "aria-pressed": u.enabled ? "true" : "false",
                    title: u.text || u.name,
                    onclick: () => this.send(COMMAND_TYPES.SET_UPGRADE_ENABLED, { upgradeId: u.id, enabled: !u.enabled })
                },
                el("span", { class: "base-item__name" }, u.name),
                el("span", { class: "base-item__note" }, u.enabled ? "On · uses crystal" : "Off · plain diesel"))
            ))
        );
        this.showProgress();
    }

    /** Look how far down the card is, before anything changes its height. */
    noteScroll() {
        if (!this.panel.hidden && !this.list.hidden) this.cardTop = this.body.scrollTop;
    }

    /** Remember how far down the open card is. showCard goes back there. */
    leaveCard() {
        if (!this.panel.hidden && !this.list.hidden) this.cardScrolls.set(this.openedCard, this.cardTop);
        this.cardReturns = true;
    }

    /** Format research duration in seconds (e.g. `720` -> `12m`, `90` -> `1m 30s`). */
    durationText(seconds) {
        const total = Math.max(0, Math.round(Number(seconds) || 0));
        if (total >= 60) {
            const mins = Math.floor(total / 60);
            const rem = total % 60;
            return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
        }
        return `${total}s`;
    }

    /** Render the current tier, next-tier research action, active progress, and shortage notice on the HQ card. */
    updateTierBox(entity, isYard, researched = [1], research = null, next = null) {
        const isTechBuilding = Boolean(entity && !isYard && (() => {
            const b = entity.getComponent(BuildingComponent);
            return b && !b.constructing && b.buildingType === "tech";
        })());
        this.researchProgressTarget = null;
        if (!isYard && !isTechBuilding) {
            this.tierBox.replaceChildren();
            return;
        }
        const tier = this.base.currentTierOf?.(this.playerId) ?? 1;
        const yards = this.base.yardsOf(this.playerId);
        const head = el(
            "div",
            { class: "base-panel__tier-head" },
            el("strong", {}, "Tech tier"),
            el("span", { class: "ui-badge", id: "current-tier-badge" }, tier >= 4 ? "Tier 4 · Max" : `Tier ${tier} of 4`)
        );
        if (research) {
            const atOtherHq = Boolean(isYard && entity && research.hqId && entity.id !== research.hqId && yards.some((y) => y.id === research.hqId));
            const noteText = research.pausedMessage
                ? research.pausedMessage
                : atOtherHq
                    ? "At another headquarters"
                    : `${Math.floor(Math.min(1, research.progressMs / Math.max(1, research.buildTimeMs)) * 100)}%`;
            const node = el("button", {
                type: "button",
                class: `base-item is-building has-cancel${research.paused ? " is-paused" : ""}`,
                "data-research-tier": String(research.tier),
                title: "Right-click or press × to cancel",
                oncontextmenu: (event) => {
                    event.preventDefault();
                    this.send(COMMAND_TYPES.CANCEL_RESEARCH, { buildingId: research.hqId });
                }
            }, el("span", { class: "base-item__name" }, `Researching Tier ${research.tier}`), el("span", { class: "base-item__note" }, noteText));
            const cancelBtn = el("button", {
                type: "button",
                class: "base-item__cancel",
                "data-cancel-research": String(research.tier),
                title: `Cancel Tier ${research.tier} research`,
                "aria-label": `Cancel Tier ${research.tier} research`,
                onclick: (event) => {
                    event.stopPropagation();
                    this.send(COMMAND_TYPES.CANCEL_RESEARCH, { buildingId: research.hqId });
                },
                oncontextmenu: (event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    this.send(COMMAND_TYPES.CANCEL_RESEARCH, { buildingId: research.hqId });
                }
            }, icon("close"));
            if (this.researchEntry !== research) this.researchStepper = new SteppedValue();
            this.researchEntry = research;
            this.researchProgressTarget = {
                node,
                entry: research,
                stepper: this.researchStepper,
                note: research.pausedMessage || atOtherHq ? null : node.querySelector(".base-item__note")
            };
            this.tierBox.replaceChildren(head, el("div", { class: "base-item-row" }, node, cancelBtn));
            return;
        }
        if (next) {
            const missingNames = next.missingBuildings.map((id) => {
                const resolved = resolveForFaction(id, "buildings", this.faction, this.base.buildingDefs) || id;
                return (this.base.buildingDefs.get(resolved)?.name || id).toLowerCase();
            });
            const canOrder = yards.length > 0 && next.canStart;
            const price = [this.costText(next.costs), next.seconds > 0 ? this.durationText(next.seconds) : ""].filter(Boolean).join(" · ");
            const noteText = yards.length === 0
                ? "Needs headquarters"
                : !next.canStart
                    ? `Needs ${missingNames.join(" and ")}`
                    : price;
            const targetHqId = isYard && entity ? entity.id : yards[0]?.id;
            const node = el("button", {
                type: "button",
                class: "base-item",
                disabled: !canOrder,
                "data-research-tier": String(next.tier),
                title: price ? `Research Tier ${next.tier} (${price})` : `Research Tier ${next.tier}`,
                onclick: () => this.send(COMMAND_TYPES.RESEARCH_TIER, { tier: next.tier, ...(targetHqId && { buildingId: targetHqId }) })
            }, el("span", { class: "base-item__name" }, `Research Tier ${next.tier}`), el("span", { class: "base-item__note" }, noteText));
            this.tierBox.replaceChildren(head, el("div", { class: "base-item-row" }, node));
            return;
        }
        const message = tier < 4 && researched.includes(4)
            ? "Rebuild required tier buildings to reopen Tier 4."
            : "All four tiers unlocked.";
        this.tierBox.replaceChildren(head, el("p", { class: "base-panel__tier-note", role: "status" }, message));
    }

    showPages(ready) {
        const { buildingDefs } = this.base;
        const readyOn = (page) => ready.some(({ itemId }) => pageOf(buildingDefs.get(itemId), buildingDefs) === page);
        this.pages.replaceChildren(tabs({
            label: "What to build",
            selected: this.page,
            items: this.kinds.filter(({ page }) => page).map(({ page, label }) => ({ id: page, label, ready: readyOn(page) })),
            onSelect: (page) => {
                this.page = page;
                this.refresh();
            }
        }));
    }

    /** What the building does now, in words. A building that makes nothing says only what is wrong. */
    updateStatus(entity, kind, line) {
        const building = entity?.getComponent(BuildingComponent);
        const text = !entity ? "" : building.constructing ? "Being built" : kind ? this.producerStatus(entity, line) : building.powered === false ? "No power" : "";
        this.status.textContent = text;
        this.status.hidden = !text;
        this.status.classList.toggle("is-refused", Boolean(line[0]?.pausedMessage) || text === "No power");
        if (line[0] && !line[0].pausedMessage) this.producerNotes.push({ note: this.status, entity, line });
    }

    /** Buildings of different kinds are selected: a picture of each kind, and a click keeps only those. */
    kindButtons(group) {
        const types = new Map();
        for (const entity of group) {
            const { buildingType } = entity.getComponent(BuildingComponent);
            types.set(buildingType, [...(types.get(buildingType) ?? []), entity]);
        }
        if (types.size === 0) return [];
        return [el("div", { class: "base-panel__grid" }, ...[...types].map(([type, entities]) => {
            const def = this.base.buildingDefs.get(type);
            const cameoId = this.cameos.resolve(this.faction, type, def);
            const node = cameo({
                name: def.name, cost: {}, queue: entities.length, showName: true,
                drawArt: (ctx, w, h) => this.cameos.draw(ctx, w, h, cameoId, this.teamColor),
                onClick: () => this.select(...entities)
            });
            node.dataset.pick = type;
            node.title = node.ariaLabel = `Only ${def.name}: ${entities.length}`;
            if (cameoId) for (const canvas of node.querySelectorAll("canvas")) this.drawnCameos.push({ canvas, cameoId, w: 144, h: 108 });
            return el("div", { class: "base-tile" }, node);
        }))];
    }

    repaintCameos() {
        this.onPicturesLoaded?.();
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
        if (this.researchProgressTarget) {
            updateBar(this.researchProgressTarget, this.researchProgressTarget.entry, this.researchProgressTarget.stepper);
        }
        for (const { note, entity, line, short } of this.producerNotes ?? []) {
            const text = short ? this.shortStatus(entity, line) : this.producerStatus(entity, line);
            if (note.textContent !== text) note.textContent = text;
        }
    }

    /** What the queue holds, to redraw the list as soon as something starts or is done. */
    queueKey() {
        const { queue, ready, unitQueues = {} } = this.base.yardOf(this.playerId);
        const unitIds = Object.entries(unitQueues)
            .map(([cap, uq]) => `${cap}:${uq.items.map(({ id, pausedMessage }) => `${id}:${pausedMessage || ""}`)}`)
            .join(";");
        const research = this.base.researchOf?.(this.playerId);
        const researched = this.base.researchedTiersOf?.(this.playerId)?.join(",") ?? "1";
        const next = this.base.nextResearchOf?.(this.playerId);
        return `${queue.items.map(({ id, pausedMessage }) => `${id}:${pausedMessage || ""}`)}/${ready.length}/${unitIds}/${researched}/${research ? `${research.id}:${research.pausedMessage || ""}` : ""}/${next ? `${next.tier}:${next.canStart}` : ""}`;
    }

    /**
     * A small numbered button for each of several buildings of a kind: its base, its progress, and which one takes the orders.
     * A click changes to that one while the map stays, a double click goes there.
     */
    numberButtons(chosen, group, makers, makerLines) {
        const several = makers.length > 0 ? makers : group;
        if (!chosen || several.length <= 1) return [];
        const bases = basesOf(this.base.match, this.playerId);
        return several.map((entity, index) => {
            const line = makerLines[index] ?? [];
            const { x, y } = entity.getComponent(TransformComponent);
            const base = bases.indexOf(baseAt(this.base.match, this.playerId, x, y)) + 1;
            const { buildingType } = entity.getComponent(BuildingComponent);
            const status = makers.length > 0 ? this.producerStatus(entity, line) : "";
            const note = el("span", { class: "base-producer__note" }, makers.length > 0 ? this.shortStatus(entity, line) : "");
            if (line[0] && !line[0].pausedMessage) this.producerNotes.push({ note, entity, line, short: true });
            const words = `${this.base.itemOf(buildingType)?.name || buildingType} ${index + 1}${base > 0 ? `, base ${base}` : ""}${status ? `. ${status}` : ""}`;
            return el("button", {
                type: "button",
                class: `base-producer${group.length > 1 && group.includes(entity) ? " is-marked" : ""}${note.textContent === "!" ? " is-trouble" : ""}`,
                "data-producer": entity.id,
                "aria-pressed": String(entity === chosen),
                "aria-label": words,
                title: `${words}. Double click to go there`,
                onclick: (event) => this.pickNumber(entity, group, event.timeStamp)
            }, el("b", {}, String(index + 1)), bases.length > 1 && base > 0 ? el("span", { class: "base-producer__base" }, `Base ${base}`) : null, note);
        });
    }

    pickNumber(entity, group, time) {
        // The buttons are made anew with each change, so the browser doesn't see a double click on one of them
        const again = this.lastNumber?.id === entity.id && time - this.lastNumber.time < DOUBLE_CLICK_MS;
        this.lastNumber = { id: entity.id, time };
        if (again) {
            const { x, y } = entity.getComponent(TransformComponent);
            this.camera.centerOn(x, y);
            return;
        }
        this.chosenId = entity.id;
        if (group.includes(entity)) this.refresh();
        else this.select(entity);
    }

    /** What fits on a small button: how far it is, or that something is wrong. */
    shortStatus(entity, [entry]) {
        if (entry) return entry.pausedMessage ? "!" : `${Math.floor(Math.min(1, entry.progressMs / entry.buildTimeMs) * 100)}%`;
        return this.base.isYard(entity.getComponent(BuildingComponent)) || this.base.producerPowerStatus(entity).online ? "" : "!";
    }

    producerStatus(entity, [entry, ...waiting]) {
        const isYard = this.base.isYard(entity.getComponent(BuildingComponent));
        if (!entry) return isYard || this.base.producerPowerStatus(entity).online ? "Free" : "No power";
        const name = this.base.itemOf(entry.itemId)?.name || entry.itemId;
        const state = entry.pausedMessage || `${Math.floor(Math.min(1, entry.progressMs / entry.buildTimeMs) * 100)}%`;
        return `${name}: ${state}${waiting.length > 0 ? `, ${waiting.length} waiting` : ""}`;
    }

    /** One press makes one thing, in this building and no other. With Shift it is five, and they wait in its line. */
    order(entity, itemId, category, five = false) {
        for (let i = 0; i < (five && category !== "upgrade" ? SHIFT_ORDERS : 1); i++) {
            this.send(COMMAND_TYPES.BUILD, { itemId, category, buildingId: entity.id });
        }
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

    /** For a tower with a searchlight: which ground it will light from a place, by night as it turns (M99). */
    lightPreview(buildingType) {
        if (!isSearchlightType(buildingType)) return null;
        const { tileSize } = this.tileMap;
        const { lamp, reach } = searchLamp(this.dayNight?.lighting?.rules?.searchlightTiles ?? DAY_NIGHT_DEFAULTS.searchlightTiles, buildingType);
        return (x, y) => searchCircle({
            tileMap: this.tileMap, x, y, lamp, reach,
            standing: standingOnTiles(this.world.entities, tileSize, (building) => buildingHeightTiles(building.buildingType, this.base.buildingDefs.get(building.buildingType)))
        });
    }

    /** `yardId` is the headquarters that built it, and in whose base it goes. */
    beginPlacing(buildingType, yardId = null) {
        const taskId = `place:${buildingType}`;
        if (this.matchTask?.is(taskId)) {
            this.endTool();
            return;
        }
        this.endTool();
        this.placingFrom = yardId;
        const def = this.base.buildingDefs.get(buildingType);
        const stratSpec = getStratosphericGunSpec(def);
        const { width, height } = def;
        const range = stratSpec ? effectiveStratosphericMaxRangeTiles(stratSpec, this.tileMap) : def.range;
        const minRange = stratSpec ? stratSpec.minRangeTiles : (def.weaponInfo?.minRange ?? def.minRange ?? 0);
        const isIndirect = Boolean(stratSpec) || weaponTrajectory(def.weaponInfo ?? def.weapon) === TRAJECTORIES.BALLISTIC;
        const indirectSightCheck = isIndirect && this.dayNight?.visibilityGrid
            ? (tx, ty) => this.dayNight.visibilityGrid.isTileVisible(this.playerId, tx, ty)
            : null;
        this.tool = "place";
        this.selectionSystem.toolActive = true;
        const buildRadiusTiles = this.base.effectiveBuildDistance?.(def) || null;
        this.ghost.begin(buildingType, {
            width,
            height,
            weaponRangeTiles: range || 0, weaponMinRangeTiles: minRange, indirectSightCheck,
            coastalDef: def,
            buildRadiusTiles,
            gate: isGateDef(def) ? {
                facingAt: (tx, ty) => this.base.gateFacing(this.playerId, buildingType, tx, ty),
                footprint: (facing) => gateFootprint(def, facing),
                evaluate: (tx, ty, facing) => this.base.evaluate(this.playerId, buildingType, tx, ty, yardId, facing)
            } : null,
            partDef: def,
            evaluatePart: isPartDefinition(def) ? (tx, ty, facing) => this.base.evaluateGround(this.playerId, buildingType, tx, ty, yardId, null, facing) : null,
            planPartDrag: isPartDefinition(def) ? (sx, sy, ex, ey) => planLinearPartDrag({
                world: this.world,
                tileMap: this.tileMap,
                side: this.playerId,
                faction: this.faction,
                buildingType,
                def,
                startTx: sx,
                startTy: sy,
                endTx: ex,
                endTy: ey,
                buildingDefs: this.base.buildingDefs
            }) : null,
            lightAt: this.lightPreview(buildingType),
            streets: {
                neighbours: extractFriendlyBuildingFootprints(this.world, this.playerId, this.tileMap.tileSize, this.base.buildingDefs),
                buildingDefs: this.base.buildingDefs,
                nav: this.base.pathfinding?.nav ?? null
            }
        });
        this.near = this.base.footprintsNear(this.playerId, buildingType, yardId);
        this.wall = WallTool.fits(this.base, this.playerId, buildingType)
            ? new WallTool({ base: this.base, playerId: this.playerId, buildingType, yardId, onPlace: (order) => this.send(COMMAND_TYPES.PLACE_WALL_SPAN, order) })
            : null;
        this.moveGhost();
        const { canRotate } = this.ghost;
        const placeCopy = TASKS_COPY.tasks.placing;
        this._activeToolToken = this.matchTask.start({
            id: taskId,
            kind: "building",
            name: formatTaskCopy(placeCopy.name, { item: def.name || buildingType }),
            stepMouse: canRotate ? placeCopy.rotateMouse : placeCopy.mouse,
            stepTouch: canRotate ? placeCopy.rotateTouch : placeCopy.touch,
            showDone: false,
            showUndo: false,
            onDone: this.wall ? () => this.endTool({ completed: true }) : null,
            onCancel: () => this._clearToolState()
        });
        if (this.wall) this.moveGhost();
        this.refresh();
    }

    tileUnder({ x, y }) {
        const { tileSize } = this.tileMap;
        return { tx: Math.floor(x / tileSize), ty: Math.floor(y / tileSize) };
    }

    /** The stretch of wall from the last post to the pointer, and its price (B35). */
    previewWall() {
        const { wall, ghost } = this;
        if (!wall.move(this.tileUnder(this.pointer), this.standalone)) return;
        const { plan, target } = wall;
        const end = plan.pieces.at(-1);
        const valid = plan.valid && !plan.missing;
        ghost.lastEvaluation = {
            valid,
            reason: plan.reason,
            footprint: { ...target, width: 1, height: 1 },
            cells: [[end?.check?.valid ?? true]],
            ...(plan.closes?.length > 0 && {
                previewSummary: `Vehicles could not get out of the ${plan.closes.map(({ buildingType }) => this.base.buildingDefs.get(buildingType)?.name ?? buildingType).join(" or the ")} any more. You can still build here.`
            })
        };
        // Where a wall may start shows as it does for every building. From there on the wall leads the way
        if (wall.from) this.placeRange.clear();
        else ghost.draw(ghost.lastEvaluation, this.near);
        this.ghostGraphics.clear();
        if (!wall.isAtStart) wall.draw(this.ghostGraphics, this.tileMap.tileSize);
        this.updateWallTask();
    }

    updateWallTask() {
        if (this._activeToolToken === null || !this.wall) return;
        const { plan, from, isAtStart } = this.wall;
        const copy = TASKS_COPY.tasks.wall;
        const count = plan?.pieces.filter(({ isNew }) => isNew).length ?? 0;
        const words = {
            pieces: `${count} ${count === 1 ? "piece" : "pieces"}`,
            cost: this.costText(plan?.costs) || "already paid",
            missing: this.costText(plan?.missing && Object.fromEntries(Object.entries(plan.missing).map(([id, amount]) => [id, Math.ceil(amount)]))),
            reason: plan?.reason
        };
        const step = !plan || isAtStart ? (from ? "next" : "first")
            : !plan.valid ? (from ? "blocked" : "first")
                : plan.missing ? "short"
                    : from ? "span" : count > 1 ? "join" : "first";
        const next = { stepMouse: formatTaskCopy(copy[`${step}Mouse`], words), stepTouch: formatTaskCopy(copy[`${step}Touch`], words), showDone: Boolean(from) };
        const shown = this.matchTask.active;
        if (shown?.token === this._activeToolToken && Object.entries(next).some(([key, value]) => shown[key] !== value)) this.matchTask.update(next, this._activeToolToken);
    }

    /** What a click or the end of a drag came to. */
    afterWallPress(result) {
        if (!result) return;
        if (result.missing) this.onNotice(formatTaskCopy(TASKS_COPY.tasks.wall.shortTouch, { pieces: "These pieces", missing: this.costText(Object.fromEntries(Object.entries(result.missing).map(([id, amount]) => [id, Math.ceil(amount)]))) }));
        else if (!result.ok && result.reason) this.onNotice(result.reason);
        if (result.closed) this.endTool({ completed: true });
        else if (this.pointer) this.moveGhost();
    }

    /** The ghost to where the pointer is. Shift puts it wall to wall instead of leaving a lane (B19). */
    moveGhost() {
        if (!this.pointer) return;
        if (this.wall) {
            this.previewWall();
            return;
        }
        const evaluation = this.ghost.updateAtWorld(this.pointer.x, this.pointer.y, this.near, { wallToWall: this.wallToWall });
        if (evaluation?.snapped && !this.toldOfLane) {
            this.toldOfLane = true;
            this.onNotice("There is a lane left between the buildings. Hold Shift to build wall to wall.");
        }
    }

    /** Shift went down or up. */
    setWallToWall(isHeld) {
        if (this.wallToWall === isHeld) return;
        this.wallToWall = isHeld;
        if (this.tool === "place" && !this.ghost.dragStart) this.moveGhost();
    }

    /** Line kinds that make sense to start from the currently selected card (B38). */
    lineKindsForSelection(entity, units = []) {
        const lines = this.base?.rules?.lines || {};
        const hasSea = this.base?.hasMapSea ? this.base.hasMapSea() : true;
        const mapAllowed = (kind) => hasSea || lines[kind]?.ground !== "water";

        if (entity) {
            const b = entity.getComponent(BuildingComponent);
            if (!b || b.constructing) return [];
            if (this.kindOf(entity)?.page && this.page === "buildings") {
                return Object.keys(lines).filter(mapAllowed);
            }
            if (this.kindOf(entity)?.page) return [];
            return Object.keys(lines).filter((kind) => mapAllowed(kind)
                && canEndLine(b, lines[kind].ends, this.base.buildingDefs, b.faction));
        }

        if (Array.isArray(units) && units.length === 1 && units[0]?.hasComponent?.(MobileMineComponent)) {
            return Object.keys(lines).filter((kind) => mapAllowed(kind) && isPumpingRig(units[0], lines[kind]));
        }
        return [];
    }

    beginLine(kind, { preselect: shouldPreselect = false } = {}) {
        const { entity } = this.card();
        const units = this.selectedUnits();
        const rule = this.base.rules.lines[kind];
        let preselect = null;
        if (shouldPreselect && entity && rule && !this.kindOf(entity)?.page) {
            const b = entity.getComponent(BuildingComponent);
            if (b && !b.constructing && canEndLine(b, rule.ends, this.base.buildingDefs, b.faction)) {
                preselect = entity;
            }
        } else if (shouldPreselect && units.length === 1 && rule && isPumpingRig(units[0], rule)) {
            preselect = units[0];
        }
        this.endTool();
        this.pickLine(null);
        this.tool = "line";
        this.selectionSystem.toolActive = true;
        this.lineTool = new LineTool(kind, (order) => this.base.planLine(this.playerId, order));
        if (preselect) {
            const tr = preselect.getComponent(TransformComponent);
            const tileSize = this.tileMap?.tileSize || 48;
            this.lineTool.press(preselect.id, tr ? { x: tr.x / tileSize, y: tr.y / tileSize } : { x: 0, y: 0 });
        }
        this.lineButtons[kind].setAttribute("aria-pressed", "true");
        this._activeToolToken = this.matchTask.start({
            id: `line:${kind}`,
            kind: "line",
            name: rule.name,
            stepMouse: "",
            stepTouch: "",
            placesCount: 0,
            showDone: false,
            doneDisabled: true,
            onDone: () => this.confirmLine(),
            showUndo: false,
            onUndo: () => {
                if (!this.lineTool?.undo()) {
                    this.endTool();
                } else {
                    this.updateLineBox();
                    this.drawLines();
                }
            },
            onCancel: () => this._clearToolState()
        });
        this.updateLineBox();
        this.refresh();
    }

    _clearToolState() {
        this._activeToolToken = null;
        if (!this.tool) return;
        this.tool = null;
        this.lineTool = null;
        this.wall = null;
        this.placingFrom = null;
        this.ghost.cancel();
        this.selectionSystem.toolActive = false;
        for (const node of Object.values(this.lineButtons)) node.setAttribute("aria-pressed", "false");
        if (!this._inDestroy) this.refresh();
    }

    endTool({ completed = false } = {}) {
        const token = this._activeToolToken;
        if (!this.tool && token === null) return;
        this._activeToolToken = null;
        this._clearToolState();
        if (token !== null) {
            if (completed) this.matchTask?.complete(token);
            else this.matchTask?.cancel({ token, reason: "endTool" });
        }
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
        const lineCopy = TASKS_COPY.tasks.line;
        const pieces = PIECES[kind];
        const placesCount = (fromId !== null ? 1 : 0) + via.length + (toId !== null ? 1 : 0);
        const stepMouse = fromId === null
            ? formatTaskCopy(lineCopy.firstMouse, { ends: `${end}${start}` })
            : toId === null
                ? (manual
                    ? formatTaskCopy(lineCopy.manualMouse, { pieces, end, count: via.length })
                    : formatTaskCopy(lineCopy.secondMouse, { end }))
                : !plan?.ok
                    ? formatTaskCopy(lineCopy.blockedMouse, { reason: BUILD_MESSAGES[plan?.reason] || "" })
                    : lineCopy.readyMouse;
        const stepTouch = fromId === null
            ? formatTaskCopy(lineCopy.firstTouch, { ends: `${end}${start}` })
            : toId === null
                ? (manual
                    ? formatTaskCopy(lineCopy.manualTouch, { pieces, end, count: via.length })
                    : formatTaskCopy(lineCopy.secondTouch, { end }))
                : !plan?.ok
                    ? formatTaskCopy(lineCopy.blockedTouch, { reason: BUILD_MESSAGES[plan?.reason] || "" })
                    : lineCopy.readyTouch;

        if (this._activeToolToken !== null) {
            this.matchTask?.update({
                stepMouse,
                stepTouch,
                placesCount,
                showUndo: placesCount > 0,
                showDone: toId !== null,
                doneDisabled: !plan?.ok
            }, this._activeToolToken);
        }

        const statusText = toId === null
            ? `Connects ${end}${start}.`
            : !plan.ok
                ? BUILD_MESSAGES[plan.reason]
                : `${plan.posts.length} ${pieces}: ${this.costText(plan.costs)}`;
        this.lineBox.replaceChildren(
            el("p", { class: plan && !plan.ok ? "is-refused" : undefined, role: "status" }, statusText),
            button({ label: manual ? "Suggest the path" : `Place ${pieces} by hand`, wide: true, onClick: () => { this.lineTool.setManual(!manual); this.updateLineBox(); this.drawLines(); } })
        );
    }

    confirmLine() {
        if (!this.lineTool?.plan?.ok) return;
        this.send(COMMAND_TYPES.BUILD_LINE, this.lineTool.order);
        this.endTool({ completed: true });
    }

    // ---- repairing and selling the selected building -------------------------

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

    /** What the box of an own gate says, and how it is locked. */
    gateStatus(entity) {
        const building = entity?.getComponent(BuildingComponent);
        if (!building || building.constructing || (building.playerId ?? building.faction) !== this.playerId
            || !this.base.buildingDefs.get(building.buildingType)?.effects?.lockable) return null;
        return { lock: building.gateLock ?? null };
    }

    gateNodes(entity, { lock }) {
        const choices = [
            [null, "By itself", "Opens for your units and your allies'."],
            ["open", "Keep open", "Stays open. Enemies can drive through too."],
            ["shut", "Keep shut", "Stays shut. Nobody gets through, your own units neither."]
        ];
        return [
            el("p", { id: "gate-status" }, choices.find(([value]) => value === lock)[2]),
            el("div", { class: "base-lights-controls", role: "group", "aria-label": "Gate" }, ...choices.map(([value, label]) => {
                const choice = button({ label, pressed: value === lock, onClick: () => this.send(COMMAND_TYPES.LOCK_GATE, { entityId: entity.id, lock: value }) });
                choice.id = `gate-${value ?? "auto"}-btn`;
                return choice;
            }))
        ];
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

    selectedUnits() {
        return [...this.selectionSystem.selectedEntities].filter((entity) => {
            const unit = entity?.active ? entity.getComponent(UnitComponent) : null;
            return unit && (unit.playerId ?? unit.faction) === this.playerId;
        });
    }

    /** The card of units: who is in panic, and how those with guns act by themselves. */
    unitNodes(panicText, stance) {
        const nodes = panicText ? [el("p", { id: "unit-panic-status", class: "is-refused", role: "status" }, panicText)] : [];
        if (!stance) return nodes;
        const buttons = Object.entries(STANCE_WORDS).map(([id, { label, action, text }]) => {
            const node = button({ label, pressed: stance.shared === id, onClick: () => this.onStance(id) });
            node.dataset.stance = id;
            node.title = `${this.keyMap.hint(label, action)}. ${text}`;
            return node;
        });
        return [...nodes, el("div", { class: "base-panel__row", id: "unit-stances", role: "group", "aria-label": "How they act by themselves" }, ...buttons)];
    }

    /** What the card says about escorts: the places of those who guard, and how much slower a guarded one is. */
    escortOfUnits(units) {
        const escorts = this.world?.escortSystem;
        if (!escorts) return null;
        const guards = units.filter((unit) => unit.getComponent(AIComponent)?.escortTargetId && unit.getComponent(CommandComponent)?.currentCommand === "guard");
        const places = new Set(guards.map((unit) => unit.getComponent(AIComponent).escortPlace));
        const wards = units.filter((unit) => unit.hasComponent(MovementComponent) && escorts.guardsOf.has(unit.id));
        if (guards.length === 0 && wards.length === 0) return null;
        const slowed = wards.map((unit) => unit.getComponent(MovementComponent)).find(({ escortCap }) => escortCap !== null);
        const slowest = slowed && wards.find((unit) => unit.getComponent(MovementComponent) === slowed);
        const waitsFor = slowed && this.world.getEntityById(slowed.escortWaitsFor);
        const waitType = waitsFor?.getComponent(UnitComponent)?.unitType;
        const share = slowed ? Math.round(slowed.escortCap / Math.max(1, escorts.speedOf(slowest)) * 20) * 5 : 100;
        return {
            place: guards.length === 0 ? undefined : places.size === 1 ? [...places][0] : null,
            slows: wards.length === 0 ? undefined : wards.every((unit) => unit.getComponent(MovementComponent).slowsForGuards),
            text: slowed && waitType ? `${share > 0 ? `Speed ${share}%` : "Stopped"}, waits for the ${(this.base?.unitDefs?.get(waitType)?.name ?? waitType).toLowerCase()}` : ""
        };
    }

    escortNodes(units, escort) {
        const order = (payload) => {
            this.commandSystem?.enqueue?.(COMMAND_TYPES.ESCORT, { entityIds: units.map(({ id }) => id), ...payload }, { tick: (this.world?.tick ?? 0) + 1, playerId: this.playerId });
        };
        const nodes = [];
        if (escort.place !== undefined) {
            const buttons = Object.entries(ESCORT_WORDS).map(([place, { label, text }]) => {
                const node = button({ label, pressed: escort.place === place, onClick: () => order({ place }) });
                node.dataset.escortPlace = place;
                node.title = text;
                return node;
            });
            nodes.push(el("p", {}, "As an escort"));
            nodes.push(el("div", { class: "base-panel__row", id: "unit-escort-places", role: "group", "aria-label": "Where they drive as an escort" }, ...buttons));
        }
        if (escort.slows !== undefined) {
            const node = button({ label: "Slow down for guards", pressed: escort.slows, onClick: () => order({ slows: !escort.slows }) });
            node.id = "unit-slows-for-guards";
            node.title = "It drives slower until its guards are in front, for 10 seconds at most.";
            nodes.push(el("div", { class: "base-panel__row" }, node));
            if (escort.text) nodes.push(el("p", { id: "unit-escort-speed", role: "status" }, escort.text));
        }
        return nodes;
    }

    /** What the card says about troop carriers: the seats taken, how many on board have no weapon, and what they do by themselves. */
    carriersOfUnits(units) {
        const carriers = units.filter((unit) => CarrierDismountSystem.isCarrier(unit));
        if (carriers.length === 0) return null;
        const transports = carriers.map((unit) => unit.getComponent(TransportComponent));
        const modes = new Set(transports.map(({ letOut }) => letOut));
        const aboard = transports.flatMap(({ passengerIds }) => passengerIds);
        const soldiersOut = transports.reduce((sum, { sortie }) => sum + (sortie?.outIds.length ?? 0), 0);
        return {
            ids: carriers.map(({ id }) => id),
            mode: modes.size === 1 ? [...modes][0] : null,
            taken: aboard.length,
            seats: transports.reduce((sum, { capacity }) => sum + capacity, 0),
            unarmed: aboard.filter((id) => !((this.world.getEntityById(id)?.getComponent(CombatComponent)?.damage ?? 0) > 0)).length,
            soldiersOut,
            isCallingBack: transports.some(({ sortie }) => sortie?.phase === "recall")
        };
    }

    carrierNodes({ ids, mode, taken, seats, unarmed, soldiersOut, isCallingBack }) {
        const order = (type, payload = {}) => {
            this.commandSystem?.enqueue?.(type, { entityIds: ids, ...payload }, { tick: (this.world?.tick ?? 0) + 1, playerId: this.playerId });
        };
        const buttons = Object.entries(CARRIER_WORDS).map(([id, { label, text }]) => {
            const node = button({ label, pressed: mode === id, onClick: () => order(COMMAND_TYPES.CARRIER_MODE, { mode: id }) });
            node.dataset.carrierMode = id;
            node.title = text;
            return node;
        });
        const now = button({ label: "Unload now", disabled: taken === 0, onClick: () => order(COMMAND_TYPES.UNLOAD_TRANSPORT) });
        now.id = "unit-unload-now";
        now.title = "Everybody gets out here, also those without a weapon, and stays out.";
        const notes = [`Seats ${taken} / ${seats}`];
        if (unarmed > 0) notes.push(`${unarmed} without a weapon`);
        if (soldiersOut > 0) notes.push(isCallingBack ? `calling ${soldiersOut} back` : `${soldiersOut} outside`);
        return [
            el("p", { id: "unit-carrier-seats", role: "status" }, notes.join(", ")),
            el("div", { class: "base-panel__row", id: "unit-carrier-mode", role: "group", "aria-label": "What its soldiers do on patrol or as an escort" }, ...buttons, now)
        ];
    }

    /** What the card says about Smoke Trucks (AB04): how many are ready, or how many seconds until the next one is. */
    smokeOfUnits(units) {
        const trucks = this.world?.smokeSystem ? units.filter((unit) => smokeGeneratorOf(unit)) : [];
        if (trucks.length === 0) return null;
        const waits = trucks.map((unit) => this.world.smokeSystem.waitMs(unit));
        return { ids: trucks.map(({ id }) => id), ready: waits.filter((ms) => ms === 0).length, seconds: Math.ceil(Math.min(...waits) / 1000) };
    }

    smokeNodes({ ids, ready, seconds }) {
        const node = button({
            label: ready > 0 ? "Lay smoke" : `Smoke in ${seconds} s`,
            disabled: ready === 0,
            onClick: () => this.send(COMMAND_TYPES.LAY_SMOKE, { entityIds: ids })
        });
        node.id = "unit-lay-smoke";
        node.title = "A wall of smoke towards the nearest enemy, for 10 seconds. Nobody can aim into it, out of it or through it, your own units included.";
        return [el("div", { class: "base-panel__row" }, node)];
    }

    /** What the card says about helicopters that carry (U23): who or what is on board. */
    helicoptersOfUnits(units) {
        const lifts = this.world?.airLiftSystem;
        const helicopters = units.filter((unit) => lifts?.handles(unit));
        if (helicopters.length === 0) return null;
        const transports = helicopters.map((unit) => unit.getComponent(TransportComponent));
        const loads = helicopters.map((unit) => lifts.loadOf(unit)).filter(Boolean);
        return {
            ids: helicopters.map(({ id }) => id),
            taken: transports.reduce((sum, { passengerIds }) => sum + passengerIds.length, 0) - loads.length,
            seats: transports.reduce((sum, { capacity }) => sum + capacity, 0),
            landed: transports.filter(({ landed }) => landed).length,
            isFetching: transports.some(({ lift }) => lift?.job === "fetch"),
            onHook: loads.map((load) => lifts.unitDefs?.get(load.getComponent(UnitComponent).unitType)?.name ?? "a vehicle")
        };
    }

    helicopterNodes({ ids, taken, seats, onHook, isFetching, landed }) {
        const order = (place = {}) => {
            this.commandSystem?.enqueue?.(COMMAND_TYPES.UNLOAD_TRANSPORT, { entityIds: ids, ...place }, { tick: (this.world?.tick ?? 0) + 1, playerId: this.playerId });
        };
        const isEmpty = taken + onHook.length === 0;
        const here = button({
            label: "Unload here",
            disabled: isEmpty || isFetching,
            onClick: () => {
                this.matchTask?.cancel({ reason: "order" });
                order();
            }
        });
        here.id = "unit-unload-here";
        here.title = "It lands on the nearest clear ground and everybody gets out. A vehicle on its hook is put down.";
        const pickingUnload = Boolean(this.matchTask?.is("unload"));
        const there = button({
            label: "Unload at…",
            pressed: pickingUnload,
            disabled: isEmpty && !isFetching,
            onClick: () => {
                if (this.matchTask?.is("unload")) {
                    this.matchTask.cancel({ reason: "toggle" });
                    return;
                }
                this.selectionSystem?.pickPoint(
                    ({ x, y }, { shiftKey = false } = {}) => order({ x, y, queued: isFetching || shiftKey }),
                    "deploy",
                    { task: { id: "unload", ...TASKS_COPY.tasks.unload } }
                );
            }
        });
        there.id = "unit-unload-there";
        there.title = "Choose on the map where it lands or puts the vehicle down. While it fetches somebody it goes there afterwards.";
        return [
            el("p", { id: "unit-helicopter-seats", role: "status" }, [`Seats ${taken} / ${seats}`, ...onHook.map((name) => `on the hook: ${name}`), ...(landed > 0 ? [ids.length === 1 ? "landed" : `${landed} landed`] : [])].join(", ")),
            el("div", { class: "base-panel__row", role: "group", "aria-label": "Unload the helicopter" }, here, there)
        ];
    }

    stanceOfUnits(units) {
        const stances = new Set(units.filter((unit) => isHunter(unit) && unit.hasComponent(MovementComponent))
            .map((unit) => unit.getComponent(CommandComponent)?.stance));
        return stances.size > 0 ? { shared: stances.size === 1 ? [...stances][0] : null } : null;
    }

    nowMs() {
        return typeof performance !== "undefined" ? performance.now() : Date.now();
    }

    toggleRallyPick(producers) {
        if (this.matchTask?.is("rally")) {
            this.matchTask.cancel({ reason: "toggle" });
            this.refresh();
            return;
        }
        if (typeof this.selectionSystem?.pickPoint === "function") {
            this.selectionSystem.pickPoint(
                (worldPos) => this.applyPickedRally(producers, worldPos),
                "rally",
                { task: { id: "rally", ...TASKS_COPY.tasks.rally, cursorMode: "rally" } }
            );
        } else {
            this.matchTask?.start({
                id: "rally",
                kind: "pick",
                ...TASKS_COPY.tasks.rally,
                cursorMode: "rally",
                meta: { targets: producers }
            });
        }
        this.refresh();
    }

    applyPickedRally(producers, worldPos) {
        if (!producers?.length || !worldPos) return;
        const clear = producers.some((p) => isPointOnBuilding(p, worldPos, this.tileMap.tileSize));
        this.send(COMMAND_TYPES.SET_RALLY, {
            entityIds: producers.map((p) => p.id),
            x: clear ? null : worldPos.x,
            y: clear ? null : worldPos.y
        });
        this.rallyMarker = clear ? null : { x: worldPos.x, y: worldPos.y, atMs: this.nowMs() };
        this.refresh();
    }

    /** Summary and compatible expansion parts for the selected building (B20). */
    expansionStatus(entity) {
        const b = entity?.getComponent?.(BuildingComponent);
        if (!b || b.constructing) return null;
        const def = this.base.buildingDefs.get(b.buildingType);
        const tileSize = this.tileMap?.tileSize || 48;
        if (isPartDefinition(def)) {
            const places = (def.partEffects?.shelteredPads || 0) + (def.partEffects?.openPads || 0) + (def.partEffects?.heliPads || 0);
            return {
                text: b.partIdle && !def.partEffects?.heliPads
                    ? "Idle orphan part — build a matching main building beside it."
                    : places > 0 ? this.placesText(entity, places, def) : "Attached expansion module.",
                parts: []
            };
        }
        const role = canonicalBuildingRole(entity, this.base.buildingDefs, b.faction);
        let text = "";
        if (role === "airfield") {
            const r = getEffectiveRunwayLength(this.world, entity, this.base.buildingDefs, tileSize);
            const p = getAirfieldPadSummary(this.world, entity, this.base.buildingDefs);
            text = `Runway: ${r.lengthTiles} tiles (${r.allowedClassesLabel}).${r.isMud ? ` Mud after the rain, ${r.dryLengthTiles} tiles when dry.` : ""}${r.brokenPieces > 0 ? ` ${r.brokenPieces} ${r.brokenPieces === 1 ? "piece has" : "pieces have"} a hole.` : ""} Pads: ${p.usedPlanePads}/${p.totalPlanePads}${p.heliPads ? ` · Heli: ${p.usedHeliPads}/${p.heliPads}` : ""}${p.airRepairBays ? ` · ${p.airRepairBays} repair bay` : ""}${p.rearmMultiplier > 1 ? ` · ${p.rearmMultiplier}x rearm` : ""}.`;
        } else if (role === "rail-station") {
            const s = getStationExpansionSummary(this.world, entity, this.base.buildingDefs, tileSize);
            text = `Platform: ${s.wagonSlots} ${s.wagonSlots === 1 ? "wagon" : "wagons"} (${s.wagonSlots * 12} cargo). Trains: ${1 + Math.min(2, s.extraTrains)}.${s.loadSpeedMultiplier > 1 ? ` Load ${s.loadSpeedMultiplier}x.` : ""}`;
        } else if (role === "naval-yard") {
            const s = getEffectiveSlipwayLength(this.world, entity, this.base.buildingDefs, tileSize);
            text = `Slipway: ${s.lengthTiles} tiles (${s.allowedShipsLabel}).${s.hasDryDock ? " Dry dock ready (<50% HP)." : " No dry dock (<50% HP blocked)."}${s.buildSpeedMultiplier > 1 ? ` Build ${s.buildSpeedMultiplier}x.` : ""}`;
        } else if (role === "pier") {
            const s = getPierExpansionSummary(this.world, entity, this.base.buildingDefs);
            text = `Pier berths: ${s.maxBerths}.${s.boardSpeedMultiplier > 1 ? ` Boarding ${3 * s.boardSpeedMultiplier}x.` : ""}`;
        }
        const compatible = [...this.base.buildingDefs.values()].filter((pDef) => {
            if (!isPartDefinition(pDef)) return false;
            if (Array.isArray(pDef.factions) && !pDef.factions.includes(this.faction)) return false;
            return buildingMatchesParentRole(entity, pDef.partOf, this.base.buildingDefs, b.faction);
        });
        if (!text && compatible.length === 0) return null;
        return { text, parts: compatible };
    }

    /** What the helicopters of an own helipad do by themselves (U38), or null. */
    padStatus(entity) {
        const building = entity?.getComponent?.(BuildingComponent);
        const { buildingDefs, match } = this.base;
        if (!building || building.constructing || !this.world?.padWorkSystem || !isHelipad(entity, buildingDefs)) return null;
        if ((building.playerId ?? building.faction) !== this.playerId) return null;
        const work = workOfPad(this.world, entity, buildingDefs);
        const { toId = null } = building.padWork ?? {};
        const flying = aircraftAt(this.world, entity).filter((one) => one.getComponent(TransportComponent)?.errand).length;
        const bases = basesOf(match, this.playerId);
        const fixed = toId === null ? null : baseOfDepot(match, this.playerId, toId);
        return {
            choice: padChoiceOf(entity), work, toId: fixed ? toId : null, canFix: work === PAD_WORKS.FREIGHT && bases.length > 1,
            text: [
                PAD_WORK_WORDS[work ?? "none"].text,
                fixed ? `Always to base ${bases.indexOf(fixed) + 1}.` : "",
                work === PAD_WORKS.WOUNDED && !this.world.padWorkSystem.hospitalFor(this.playerId, entity.getComponent(TransformComponent)) ? "Without a hospital, medics treat them beside the pad." : "",
                work === PAD_WORKS.FREIGHT && bases.length < 2 ? "It needs a second base." : "",
                flying > 0 ? "On its way now." : ""
            ].filter(Boolean).join(" ")
        };
    }

    padNodes(entity, { choice, toId, canFix, text }) {
        const order = (work, to = null) => this.send(COMMAND_TYPES.PAD_WORK, { entityIds: [entity.id], work, toId: to });
        const buttons = PAD_CHOICES.map((id) => {
            const node = button({ label: PAD_WORK_WORDS[id].label, pressed: choice === id, onClick: () => order(id) });
            node.dataset.padWork = id;
            node.title = PAD_WORK_WORDS[id].text;
            return node;
        });
        const nodes = [
            el("p", { id: "pad-work-status", role: "status" }, text),
            el("div", { class: "base-panel__row", id: "pad-work", role: "group", "aria-label": "What its helicopters do by themselves" }, ...buttons)
        ];
        if (canFix) {
            const isPicking = Boolean(this.matchTask?.is("padRoute"));
            const route = button({
                label: toId === null ? "Fix the route…" : "To any base",
                pressed: isPicking,
                onClick: () => {
                    if (toId !== null) order(choice);
                    else if (isPicking) this.matchTask.cancel({ reason: "toggle" });
                    else this.selectionSystem?.pickPoint(({ x, y }) => {
                        const base = baseAt(this.base.match, this.playerId, x, y, BASE_REACH_TILES * this.tileMap.tileSize);
                        if (base) order(choice, base.depots[0].id);
                        this.refresh();
                    }, "deploy", { task: { id: "padRoute", ...TASKS_COPY.tasks.padRoute } });
                    this.refresh();
                }
            });
            route.id = "pad-route-btn";
            route.title = toId === null ? "Choose one of your bases on the map. Its crates then always go there." : "Crates go to the base that needs them most again.";
            nodes.push(el("div", { class: "base-panel__row" }, route));
        }
        return nodes;
    }

    /** Who stands in a hangar, on a stand or on a helipad, and who has the place while in the air (B21). */
    placesText(entity, places, def) {
        if (def.partEffects?.heliPads) return `${this.wayInText(entity)} ${this.tenantsText(entity, places, def)}`;
        return this.tenantsText(entity, places, def);
    }

    /** Over which side helicopters come to this pad, and what the building beside it does for them (B22). */
    wayInText(pad) {
        const { buildingDefs } = this.base;
        const { ways } = waysOfPad(this.world, footprintOfEntity(pad, buildingDefs, this.tileMap?.tileSize || 48), { buildingDefs, tileMap: this.tileMap });
        const work = padWork(this.world, pad, buildingDefs);
        return [
            ways.length > 0 ? `Helicopters come in from the ${ways[0].name}.` : "Tall buildings on all sides: helicopters can't come in any more.",
            work.fuelRate < 1 ? "Fills them slowly, without a fuel store." : "Fills them at full speed.",
            work.mends ? "The repair building mends them here." : ""
        ].filter(Boolean).join(" ");
    }

    tenantsText(entity, places, def) {
        const planes = aircraftAt(this.world, entity);
        if (planes.length === 0) return `Room for ${places === 1 ? "1 aircraft" : `${places} aircraft`}.`;
        const lines = planes.map((plane) => {
            const name = this.base.unitDefs.get(plane.getComponent(UnitComponent).unitType)?.name ?? "Aircraft";
            const share = Math.round(plane.getComponent(HealthComponent).getHealthPercentage() * 100);
            const isAway = !plane.getComponent(FuelComponent)?.flight?.isDown;
            const state = this.repairs?.states.get(plane);
            const mending = state === REPAIR_STATES.WAITING ? ", repair waits for materials" : state ? ", under repair" : "";
            return `${name}: ${isAway ? "in the air" : `${share}% health${mending}`}`;
        });
        return `${planes.length} of ${places} ${def.partEffects?.shelteredPads ? "places under the roof" : "places"} taken. ${lines.join(". ")}.`;
    }

    updateBuildingBox() {
        const { entity, group } = this.card();
        const units = this.selectedUnits();
        const panicText = units.length === 1 ? formatUnitPanicStatus(units[0], this.world.simTimeMs) : null;
        const stance = this.stanceOfUnits(units);
        this.unitsShown = panicText || stance ? units : [];
        if (this.unitsShown.length > 0 || !entity) {
            this.boxKey = "unit-card";
            this.buildingBox.hidden = true;
            this.buildingBox.replaceChildren();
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
        const gate = this.gateStatus(entity);
        const expansion = this.expansionStatus(entity);
        const supplies = this.landings?.depotLines(entity) ?? null;
        const padStatus = this.padStatus(entity);
        const isOwnField = Boolean(expansion) && canonicalBuildingRole(entity, this.base.buildingDefs, entity.getComponent(BuildingComponent).faction) === "airfield";
        const planes = expansion ? aircraftAt(this.world, entity, { isField: isOwnField }) : [];
        const canTrade = this.canTradeAt(entity);
        const canOpenBigMap = Boolean(entity && RADAR_BUILDINGS.has(buildingType) && this.onOpenBigMap && this.isRadarShown());
        const canRally = Boolean(entity && isUnitProducerBuilding(entity, this.base.buildingDefs));
        const bldgComp = entity?.getComponent(BuildingComponent) ?? null;
        const bldgDef = buildingType ? this.base.buildingDefs.get(buildingType) : null;
        const isIndirectDef = Boolean(entity && (isIndirectDefenceBuilding(entity) || isOpenCrewDefence(bldgDef, buildingType)));
        const rallyPoint = canRally ? entity.getComponent(CommandComponent)?.rallyPoint : null;
        const hasRally = Boolean(rallyPoint && Number.isFinite(rallyPoint.x) && Number.isFinite(rallyPoint.y));
        const pickingRally = Boolean(canRally && (this.matchTask?.is("rally") || this.selectionSystem?.pointPickMode === "rally"));
        const pickingBombard = Boolean(isIndirectDef && (this.matchTask?.is("bombard") || this.selectionSystem?.pointPickMode === "bombard"));
        const bldgTr = entity?.getComponent?.(TransformComponent);
        const isOwnBuilding = Boolean(entity && bldgComp && (bldgComp.playerId ?? bldgComp.faction) === this.playerId && !bldgComp.isTown && bldgComp.faction !== "neutral");
        const lightBase = isOwnBuilding && bldgTr && this.base?.match
            ? (baseAt(this.base.match, this.playerId, bldgTr.x, bldgTr.y, BASE_REACH_TILES * this.tileMap.tileSize) ?? basesOf(this.base.match, this.playerId)[0] ?? null)
            : null;
        const canControlLights = Boolean(isOwnBuilding && this.base?.match && bldgComp && !bldgComp.isLinePost && !bldgComp.isWall);
        const lightState = canControlLights ? getBaseLightState(this.base.match, this.playerId, lightBase?.id ?? "all") : null;
        const goingDarkSec = lightState && lightState.goingDarkMs > 0 ? Math.ceil(lightState.goingDarkMs / 1000) : 0;
        const swSystem = this.world?.superweaponSystem ?? null;
        const isSuperweaponBldg = Boolean(isOwnBuilding && swSystem && isSuperweaponBuilding(entity, this.base?.buildingDefs));
        const swSlot = isSuperweaponBldg ? swSystem.getSlot(this.playerId) : null;
        const swWeaponId = isSuperweaponBldg
            ? (swSlot?.weaponId ?? resolveSuperweaponKind(entity, this.base?.buildingDefs, this.faction))
            : null;
        const swRemainSec = swSlot ? Math.max(0, Math.ceil((swSlot.requiredMs - swSlot.chargeMs) / 1000)) : 0;
        const swAiming = Boolean(isSuperweaponBldg && swWeaponId && (this.matchTask?.is(`superweapon:${swWeaponId}`) || this.selectionSystem?.pointPickMode === "target"));
        const key = JSON.stringify([
            entity?.id, this.sellAsked, canSell, canRepair, price, waiting, repairing, farm, plant, gate, supplies, expansion?.text ?? "", padStatus, this.matchTask?.is("padRoute") ?? false, expansion?.parts?.map((p) => p.id) ?? [], planes.map(({ id }) => id), canTrade,
            canOpenBigMap, canRally, hasRally ? Math.round(rallyPoint.x) : null, hasRally ? Math.round(rallyPoint.y) : null, pickingRally,
            isIndirectDef, bldgComp?.holdFire, bldgComp?.bombardSpot, bldgComp?.shellMode, bldgComp?.crewEmpty, Math.trunc(bldgComp?.crewHealth || 0), pickingBombard,
            canControlLights, lightBase?.id ?? null, lightState?.mode ?? null, lightState?.lit ?? null, goingDarkSec,
            isSuperweaponBldg, swWeaponId, swSlot?.ready ?? false, swSlot?.pausedLowPower ?? false, swRemainSec, swAiming
        ]);
        if (key === this.boxKey) return;
        this.boxKey = key;
        this.buildingBox.hidden = !supplies && !expansion && !canSell && !canRepair && !farm && !plant && !gate && !canTrade && !canOpenBigMap && !canRally && !isIndirectDef && !canControlLights && !isSuperweaponBldg;
        if (this.buildingBox.hidden) return;
        const refund = this.costText(refundOf(costs, refundShareOf(entity, this.base.buildingDefs)));
        const asked = this.sellAsked === entity.id;
        const nodes = [];
        const tools = [];
        if (supplies) nodes.push(...supplies.map((line, i) => el("p", { id: `sea-supply-${i}` }, line)));
        if (expansion) {
            if (expansion.text) nodes.push(el("p", { id: "expansion-status" }, expansion.text));
            if (expansion.parts.length > 0) {
                const { readyEntries } = this.base.yardOf(this.playerId);
                const hq = this.base.yardsOf(this.playerId)[0] ?? null;
                const row = el("div", { class: "base-panel__row", id: "expansion-parts" }, ...expansion.parts.map((pDef) => {
                    const ready = readyEntries.find(({ itemId }) => itemId === pDef.id);
                    const btn = button({
                        label: ready ? `Place ${pDef.name}` : `+ ${pDef.name}`,
                        pressed: this.ghost.buildingType === pDef.id,
                        onClick: () => {
                            if (ready) {
                                this.beginPlacing(pDef.id, ready.payer);
                            } else if (hq) {
                                this.send(COMMAND_TYPES.BUILD, { itemId: pDef.id, category: "building", buildingId: hq.id });
                            }
                        }
                    });
                    btn.dataset.part = pDef.id;
                    btn.title = pDef.description || "";
                    return btn;
                }));
                nodes.push(row);
            }
        }
        if (padStatus) nodes.push(...this.padNodes(entity, padStatus));
        if (planes.length > 0) {
            const planesBtn = button({
                label: planes.length === 1 ? "Select its aircraft" : `Select its ${planes.length} aircraft`,
                wide: true,
                onClick: () => this.select(...aircraftAt(this.world, entity, { isField: isOwnField }))
            });
            planesBtn.id = "select-aircraft-btn";
            planesBtn.title = "Also those in the hangar. Send them somewhere and they roll out.";
            nodes.push(planesBtn);
        }
        if (isSuperweaponBldg && swWeaponId) {
            const label = SUPERWEAPON_META[swWeaponId]?.name ?? swWeaponId;
            const statusText = swSlot?.ready
                ? `${label}: READY`
                : (swSlot?.pausedLowPower
                    ? `${label}: Low power — paused`
                    : `${label}: ${Math.floor(swRemainSec / 60)}:${String(swRemainSec % 60).padStart(2, "0")}`);
            const fireBtn = button({
                label: `Fire ${label}`,
                pressed: swAiming,
                disabled: !swSlot?.ready,
                wide: true,
                onClick: () => this.beginSuperweaponAim(swSlot)
            });
            fireBtn.id = "superweapon-fire-btn";
            nodes.push(el(
                "div",
                { class: "superweapon-controls", id: "superweapon-controls" },
                el("p", { class: `superweapon-controls__status${swSlot?.ready ? " is-ready" : ""}` }, statusText),
                fireBtn
            ));
        }
        if (canControlLights && lightState) {
            const targetBaseId = lightBase ? lightBase.id : "all";
            const lightBtns = [
                { id: "on", label: "On" },
                { id: "auto", label: "Auto" },
                { id: "off", label: "Off" }
            ].map(({ id, label }) => {
                const btn = button({
                    label,
                    pressed: lightState.mode === id,
                    onClick: () => this.send(COMMAND_TYPES.SET_BASE_LIGHTS, { baseId: targetBaseId, mode: id })
                });
                btn.dataset.lightMode = id;
                btn.title = this.keyMap.hint(`Base lights: ${label}`, "baseLights");
                return btn;
            });
            const note = goingDarkSec > 0
                ? `Going dark (${goingDarkSec}s)…`
                : (!lightState.lit ? "Dark (25% slower work)" : (lightState.mode === "auto" ? "Auto blackout on air raid" : ""));
            nodes.push(el(
                "div",
                { class: "base-lights-controls", id: "base-lights-controls", role: "group", "aria-label": "Base lights" },
                el("span", { class: "base-lights-controls__label" }, "Lights:"),
                ...lightBtns
            ));
            if (note) {
                nodes.push(el("p", { class: "base-lights-controls__note", role: "status" }, note));
            }
        }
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
        if (gate) nodes.push(...this.gateNodes(entity, gate));
        if (isIndirectDef && bldgComp) {
            const targets = group.length > 0 ? group : [entity];
            const targetIds = targets.map((t) => t.id);
            if (bldgComp.crewEmpty) {
                const reman = remanCostOf(bldgComp, bldgDef);
                nodes.push(el("p", { id: "defence-crew-status", class: "is-refused", role: "status" }, "Pit is empty — crew lost."));
                const remanBtn = button({
                    label: `Man pit (${this.costText(reman.costs) || `${reman.credits} cr`})`,
                    onClick: () => this.send(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: [entity.id], order: "reman" })
                });
                remanBtn.id = "defence-reman-btn";
                tools.push(remanBtn);
            } else {
                const holdBtn = button({
                    label: bldgComp.holdFire ? "Fire at will" : "Hold fire",
                    pressed: Boolean(bldgComp.holdFire),
                    onClick: () => this.send(COMMAND_TYPES.DEFENCE_ORDER, {
                        entityIds: targetIds,
                        order: bldgComp.holdFire ? "free_fire" : "hold_fire"
                    })
                });
                holdBtn.id = "defence-hold-fire-btn";
                const bombardBtn = button({
                    label: bldgComp.bombardSpot && !pickingBombard ? "Stop shelling" : "Shell spot",
                    pressed: Boolean(pickingBombard || bldgComp.bombardSpot),
                    onClick: () => {
                        if (pickingBombard) {
                            this.matchTask?.cancel({ reason: "toggle" });
                        } else if (bldgComp.bombardSpot) {
                            this.send(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: targetIds, order: "free_fire" });
                        } else if (typeof this.selectionSystem?.pickPoint === "function") {
                            this.selectionSystem.pickPoint((pt) => {
                                if (pt) this.send(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: targetIds, order: "bombard", x: pt.x, y: pt.y });
                                this.refresh();
                            }, "bombard", { task: { id: "bombard", ...TASKS_COPY.tasks.bombard } });
                        } else {
                            this.matchTask?.start({
                                id: "bombard",
                                kind: "pick",
                                ...TASKS_COPY.tasks.bombard,
                                cursorMode: "bombard",
                                meta: { targets }
                            });
                        }
                        this.refresh();
                    }
                });
                bombardBtn.id = "defence-bombard-btn";
                tools.push(holdBtn, bombardBtn);
                if (isOpenCrewDefence(bldgDef, buildingType) || bldgDef?.effects?.shellModes) {
                    const modeBtns = SHELL_MODES.map((mode) => {
                        const unlocked = isShellModeUnlocked(mode, bldgComp, { ...this.base?.rules, ...(this.world?.smokeSystem ? { smokeShellsEnabled: true } : {}) });
                        const btn = button({
                            label: mode[0].toUpperCase() + mode.slice(1),
                            pressed: (bldgComp.shellMode || "explosive") === mode,
                            disabled: !unlocked,
                            onClick: () => this.send(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: targetIds, order: "shell_mode", shellMode: mode })
                        });
                        btn.dataset.shellMode = mode;
                        return btn;
                    });
                    nodes.push(el("div", { class: "base-panel__row", id: "defence-shell-modes", role: "group", "aria-label": "Shell type" }, ...modeBtns));
                }
            }
        }
        if (canRally) {
            const targets = group.length > 0 ? group : [entity];
            const rallyBtn = button({
                label: "Rally point",
                iconId: "capture",
                pressed: pickingRally,
                onClick: () => this.toggleRallyPick(targets)
            });
            rallyBtn.id = "rally-btn";
            rallyBtn.title = "Set where newly built units go. Right-click the ground directly, or right-click this building to clear.";
            tools.push(rallyBtn);
            if (hasRally) {
                const clearBtn = button({
                    label: "Clear rally",
                    onClick: () => {
                        if (this.matchTask?.is("rally")) {
                            this.matchTask.cancel({ reason: "clear" });
                        } else if (this.selectionSystem?.pointPickMode === "rally") {
                            this.selectionSystem.onPointPicked = null;
                            this.selectionSystem.pointPickMode = null;
                        }
                        this.send(COMMAND_TYPES.SET_RALLY, {
                            entityIds: targets.map((p) => p.id),
                            x: null,
                            y: null
                        });
                        this.rallyMarker = null;
                        this.refresh();
                    }
                });
                clearBtn.id = "clear-rally-btn";
                tools.push(clearBtn);
            }
        }
        if (canOpenBigMap) {
            const bigMapBtn = button({ label: "Big map", onClick: () => this.onOpenBigMap() });
            bigMapBtn.id = "building-big-map-btn";
            bigMapBtn.title = this.keyMap.hint("Expand radar to full-screen map", "bigMap");
            tools.push(bigMapBtn);
        }
        if (canTrade) {
            const trade = button({ label: "Trade goods", onClick: () => this.onTrade() });
            trade.id = "building-trade-btn";
            tools.push(trade);
        }
        if (canRepair) {
            const note = waiting ? `Repair waits for materials: ${price} to go.` : price ? `A full repair takes ${price}.` : "The rest of the repair is free.";
            const repair = button({
                label: repairing ? "Stop repairing" : "Repair", pressed: Boolean(repairing),
                onClick: () => this.send(COMMAND_TYPES.REPAIR, { entityId: entity.id, enabled: !repairing })
            });
            repair.id = "repair-btn";
            repair.title = this.keyMap.hint("Repair", "repair");
            nodes.push(el("p", { class: waiting ? "is-refused" : undefined, role: "status" }, note));
            tools.push(repair);
        }
        if (canSell) {
            const sell = button({
                label: asked ? "Click again to sell" : "Sell", kind: asked ? "danger" : "secondary",
                onClick: () => {
                    if (asked) this.send(COMMAND_TYPES.SELL, { entityId: entity.id });
                    this.sellAsked = asked ? null : entity.id;
                    this.updateBuildingBox();
                }
            });
            sell.id = "sell-btn";
            const gives = refund ? `Selling gives back ${refund}.` : "Selling gives nothing back.";
            sell.title = `${this.keyMap.hint("Sell", "sell")}. ${gives}`;
            if (asked) nodes.push(el("p", {}, gives));
            tools.push(sell);
        }
        if (tools.length > 0) nodes.push(el("div", { class: "base-card__tools" }, ...tools));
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
        this.showCard();
        this.drawLines();
    }

    // ---- what is not the player's (UI42) -----------------------------------

    hasOwnSelected() {
        return this.selectedBuildings().length > 0 || this.selectedUnits().length > 0;
    }

    /** All that a card of such a thing may know. */
    thingView() {
        return {
            world: this.world, tileMap: this.tileMap, buildingDefs: this.base.buildingDefs, unitDefs: this.base.unitDefs,
            playerId: this.playerId, faction: this.faction, stripMines: this.getStripMines(), dieselSeeps: this.getDieselSeeps(), ...this.foundThings
        };
    }

    findThing(x, y) {
        const view = this.foundThings && this.thingView();
        const thing = view ? thingAt(view, x, y) : null;
        return describeThing(view, thing) ? thing : null;
    }

    /** The card closes when the thing is gone or out of sight, or when the player selects something of their own. */
    updateThingBox() {
        if (this.thing && (this.tool || this.picked || this.hasOwnSelected())) this.thing = null;
        const shown = this.thing ? describeThing(this.thingView(), this.thing) : null;
        if (!shown) this.thing = null;
        this.thingShown = shown;
        const canSend = Boolean(shown?.send) && !this.selectionSystem.commandsDisabled;
        const key = shown ? JSON.stringify([this.thing, shown.lines, canSend && [shown.send.label, shown.send.disabledReason]]) : "";
        if (key === this.thingKey) return;
        this.thingKey = key;
        const nodes = (shown?.lines ?? []).map((line) => el("p", {}, line));
        if (canSend) {
            const { send } = shown;
            const node = button({
                label: send.label, disabledReason: send.disabledReason,
                onClick: () => this.sendToThing()
            });
            node.id = "thing-send-btn";
            nodes.push(node);
            if (send.disabledReason) nodes.push(el("p", { class: "is-refused" }, send.disabledReason));
        }
        this.thingBox.replaceChildren(...nodes);
    }

    /** Send the one that is nearest and free at this moment. */
    sendToThing() {
        const send = this.thing && describeThing(this.thingView(), this.thing)?.send;
        if (!send?.orders.length) return;
        send.orders.forEach(({ type, payload }, i) => {
            this.commandSystem.enqueue(type, payload, { tick: this.world.tick + 1 + i, playerId: this.playerId });
        });
        this.onNotice(`${send.name} is on its way.`);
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
        if (!line) {
            this.picked = null;
            return;
        }
        const { mode, stopped } = lineOrder(this.base.match, this.playerId, line);
        const { points, rule } = line;
        const fromRig = this.transport.rigOf(this.playerId, line) !== null;
        const lineInfo = line.stands && !fromRig
            ? explainLinePanelReasons({
                world: this.world,
                match: this.base.match,
                side: this.playerId,
                line,
                rules: this.base.rules,
                baseSystem: this.base,
                tileSize: this.tileMap.tileSize
            })
            : null;
        const reasonTexts = lineInfo?.reasons?.map((r) => `${r.blocked ? "!" : ""}${r.text}`) ?? [];
        const key = JSON.stringify([this.picked, mode, stopped, line.stands, lineInfo?.fromName, lineInfo?.toName, reasonTexts]);
        if (key === this.orderKey) return;
        this.orderKey = key;
        const [first, last] = [points[0], points[points.length - 1]];
        const set = (change) => {
            this.send(COMMAND_TYPES.SET_LINE, { kind: line.kind, fromId: line.from, toId: line.to, mode, stopped, ...change });
        };
        const modes = fromRig ? { auto: "Pump", off: "Stop" }
            : { auto: "By itself", forward: `Only ${compass(first, last)}`, back: `Only ${compass(last, first)}`, off: "Stop" };
        const goods = rule.carries.length > 1 ? rule.carries : [];
        const endsNode = lineInfo?.fromName && lineInfo?.toName
            ? el("p", { class: "base-line__ends", id: "line-endpoints" }, `${lineInfo.fromName} ↔ ${lineInfo.toName}`)
            : null;
        const reasonsNode = lineInfo?.reasons?.length > 0
            ? el(
                "div",
                { class: "base-line__reasons", id: "line-reasons", role: "status" },
                ...lineInfo.reasons.map((r) => el("p", { class: `base-line__reason${r.blocked ? " is-refused" : ""}` }, r.text))
            )
            : null;
        this.lineBox.replaceChildren(
            el("strong", {}, rule.name),
            endsNode,
            el("p", { class: line.stands ? undefined : "is-refused", role: "status" },
                line.stands ? (fromRig ? "Oil runs from the rig to the base. No tanker needed." : "Which way do goods go?") : "This line is torn. Lay it again to mend it."),
            reasonsNode,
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
            const prevSummary = this.ghost.lastEvaluation?.previewSummary ?? "";
            if (this.ghost.dragStart) {
                this.ghost.updateDragAtWorld(x, y, this.near);
            } else {
                this.wallToWall = Boolean(event.shiftKey);
                this.standalone = Boolean(event.altKey);
                this.moveGhost();
            }
            const nextEval = this.ghost.lastEvaluation;
            const footprint = nextEval?.footprint;
            if (this.placedRange > 0 && footprint && (before?.tx !== footprint.tx || before?.ty !== footprint.ty)) this.drawRange();
            const summary = nextEval?.previewSummary ?? "";
            if (summary && summary !== prevSummary && summary !== this.lastPreviewSummary) {
                this.lastPreviewSummary = summary;
                this.onNotice(summary);
            } else if (!summary) {
                this.lastPreviewSummary = "";
            }
        } else if (this.tool === "line") {
            const { tileSize } = this.tileMap;
            if (this.lineTool.drag({ x: x / tileSize, y: y / tileSize })) this.updateLineBox();
            this.drawLines();
        }
    }

    handleTouchTap(worldPos) {
        if (this.tool || !worldPos) return false;
        const { x, y } = worldPos;
        if (this.matchTask?.is("bombard") && this.matchTask.active.meta?.targets) {
            const targets = this.matchTask.active.meta.targets;
            this.matchTask.complete();
            this.send(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: targets.map((t) => t.id), order: "bombard", x, y });
            this.refresh();
            return true;
        }
        if (this.matchTask?.is("rally") && this.matchTask.active.meta?.targets) {
            const targets = this.matchTask.active.meta.targets;
            this.matchTask.complete();
            this.applyPickedRally(targets, { x, y });
            return true;
        }
        return false;
    }

    onMouseDown(event) {
        const { x, y } = this.toWorld(event);
        if (!this.tool) {
            if (this.matchTask?.is("bombard") && this.matchTask.active.meta?.targets) {
                if (event.button === 0) {
                    const targets = this.matchTask.active.meta.targets;
                    this.matchTask.complete();
                    this.send(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: targets.map((t) => t.id), order: "bombard", x, y });
                    this.refresh();
                    return;
                }
                if (event.button === 2) {
                    this.matchTask.cancel({ reason: "right-click" });
                    this.refresh();
                    return;
                }
            }
            if (this.matchTask?.is("rally") && this.matchTask.active.meta?.targets) {
                if (event.button === 0) {
                    const targets = this.matchTask.active.meta.targets;
                    this.matchTask.complete();
                    this.applyPickedRally(targets, { x, y });
                    return;
                }
                if (event.button === 2) {
                    this.matchTask.cancel({ reason: "right-click" });
                    this.refresh();
                    return;
                }
            }
            // A line ends at a building, and a click there means the building
            if (event.button === 0) {
                const onThing = [...this.selectionSystem.selectedEntities].some((entity) => !entity.hasComponent(LinePostComponent));
                const line = onThing ? null : this.lineNear(x, y);
                this.thing = line || this.hasOwnSelected() ? null : this.findThing(x, y);
                this.pickLine(line);
                this.refresh();
            }
            return;
        }
        if (event.button === 2) {
            if (this.wall?.back()) this.moveGhost();
            else if (this.tool === "place" || !this.lineTool.undo()) this.endTool();
            else {
                this.updateLineBox();
                this.drawLines();
            }
        } else if (event.button === 0) {
            if (this.tool === "place") {
                this.wallToWall = Boolean(event.shiftKey);
                this.standalone = Boolean(event.altKey);
                if (this.wall) {
                    this.afterWallPress(this.wall.press(this.tileUnder({ x, y }), this.standalone));
                    return;
                }
                this.moveGhost();
                if (["runway", "platform", "slipway"].includes(this.ghost.partDef?.partKind)) {
                    this.ghost.beginDrag(x, y);
                } else {
                    this.ghost.tryPlace();
                }
                return;
            }
            const { tileSize } = this.tileMap;
            this.lineTool.press(this.lineEndAt(x, y), { x: x / tileSize, y: y / tileSize });
            this.updateLineBox();
            this.drawLines();
        }
    }

    onMouseUp() {
        if (this.wall) {
            if (this.pointer) this.afterWallPress(this.wall.release(this.tileUnder(this.pointer)));
            return;
        }
        if (this.tool === "place" && this.ghost.dragStart) {
            const ok = this.ghost.tryPlace();
            if (!ok) this.ghost.endDrag();
            return;
        }
        if (this.lineTool) this.lineTool.release();
    }

    /** The button was let go in another window: nothing is built where the pointer last was. */
    cancelDrag() {
        if (this.ghost.dragStart) this.ghost.endDrag();
        this.wall?.cancelDrag();
        this.lineTool?.release();
    }

    /** The tab was left: no building is carried along until the player is back. */
    putAway() {
        if (this.tool === "place") this.endTool();
    }

    onKeyDown(event) {
        if (this.locked) return false;
        if (event.key === "Escape" && this.tool) {
            if (this.matchTask?.active) this.matchTask.stepBack();
            else this.endTool();
            return true;
        }
        if ((event.key === "r" || event.key === "R") && this.tool === "place" && this.ghost.canRotate) {
            this.ghost.rotate();
            this.moveGhost();
            return true;
        }
        if (event.key === "Escape" && (this.matchTask?.is("rally") || this.selectionSystem?.pointPickMode === "rally")) {
            if (this.matchTask?.is("rally")) {
                this.matchTask.cancel({ reason: "escape" });
            } else if (this.selectionSystem?.pointPickMode === "rally") {
                this.selectionSystem.onPointPicked = null;
                this.selectionSystem.pointPickMode = null;
            }
            this.refresh();
            return true;
        }
        if (event.key === "Escape" && this.thing) {
            this.thing = null;
            this.refresh();
            return true;
        }
        if (event.key === "Escape" && this.picked) {
            this.pickLine(null);
            return true;
        }
        const digits = this.tileKeyTimer !== null;
        const hit = this.keyMap.match(event, [...(digits ? ["tiles"] : []), ...(this.lineTool ? ["placing"] : []), "match"]);
        if (digits && chordOf(event) && !event.repeat) this.useTileKeys(false);
        if (!hit) return false;
        const kind = this.kinds.find(({ action }) => action === hit.id);
        const act = {
            pickTile: () => {
                const tile = this.list.querySelectorAll(".ui-cameo")[hit.index];
                if (tile?.getAttribute("aria-disabled") !== "true") tile?.click(); // a locked one opens the technology tree by click only
            },
            confirmLine: () => this.confirmLine(),
            pinCard: () => this.togglePin(),
            powerRange: () => this.toggleRange(),
            sell: () => this.pressTool("#sell-btn", "Click the building to sell first."),
            repair: () => this.pressTool("#repair-btn", "Click a damaged building to repair first.")
        }[hit.id] ?? (kind && (() => {
            this.openKind(kind.id);
            if (this.tool !== "place" && this.card().entity) this.useTileKeys(true);
        }));
        if (!act) return false;
        if (!event.repeat) act();
        return true;
    }

    /** Press a button of the open card. */
    pressTool(id, missing) {
        const node = this.buildingBox.hidden ? null : this.buildingBox.querySelector(id);
        if (node) node.click();
        else this.onNotice(missing);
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
        const overhead = this.overheadWires.clear();
        this.drawnWireUnit = wireUnit(this.camera?.scale);
        const { tileSize } = this.tileMap;
        const clock = this.dayNight?.lighting?.clock ?? this.dayNight?.getClock?.() ?? null;
        const lighting = clock
            ? (wx, wy) => ({
                clock,
                tileLight: this.dayNight.getTileLight(Math.floor(wx / tileSize), Math.floor(wy / tileSize))
            })
            : null;
        const at = (entity) => entity.getComponent(TransformComponent);
        for (const faction of (this.base?.sidesOfMatch?.() ?? FACTION_IDS)) {
            for (const line of linesOf(this.world, faction)) {
                const buried = [...line.posts.values()].some((post) => post.getComponent(BuildingComponent).buried);
                if (buried && faction !== this.playerId) continue;
                const chain = [
                    this.world.getEntityById(line.from),
                    ...line.tiles.map((_, index) => line.posts.get(index)),
                    this.world.getEntityById(line.to)
                ].map((part) => (!part || faction === this.playerId || this.isKnown(part) ? part : null));
                // Where the player's knowledge ends, the line isn't torn
                const isPartlyKnown = chain.some((part) => part === null);
                if (line.kind === "power-line" && !buried) {
                    const highlighted = this.rangeShown || this.picked === lineKey(line);
                    const stretches = resolvePowerWireStretches(chain, {
                        textures: this.textures,
                        buildingDefs: this.base?.buildingDefs,
                        tileSize
                    });
                    for (const stretch of stretches) {
                        drawPowerLine(overhead, stretch.anchors, {
                            live: line.stands,
                            highlighted,
                            lighting,
                            shadowGraphics: ground,
                            unit: this.drawnWireUnit,
                            tornBefore: stretch.tornBefore && !isPartlyKnown,
                            tornAfter: stretch.tornAfter && !isPartlyKnown
                        });
                    }
                    continue;
                }
                let stretchEntities = [];
                for (let i = 0; i <= chain.length; i++) {
                    const part = i < chain.length ? chain[i] : null;
                    if (part?.active) {
                        stretchEntities.push(part);
                        continue;
                    }
                    if (stretchEntities.length >= 2) {
                        let pts = stretchEntities.map(at);
                        if (line.kind === "railway" && !buried) {
                            const start = stretchEntities[0];
                            const end = stretchEntities[stretchEntities.length - 1];
                            const mid = stretchEntities.slice(1, -1).map(at);
                            pts = buildRailwayCenterline(start, mid, end, tileSize, this.base?.buildingDefs);
                        }
                        drawLine(ground, line.kind, pts, { live: line.stands, buried, lighting, tileSize });
                    }
                    stretchEntities = [];
                }
            }
        }
        const picked = this.pickedLine();
        if (picked) {
            const { mode } = lineOrder(this.base.match, this.playerId, picked);
            const flow = Math.sign(this.transport.flows.get(this.picked) ?? 0);
            drawPickedLine(g, picked.points, { forward: 1, back: -1, off: 0, auto: flow }[mode]);
        }
        const { dark } = this.power.powerOf(this.playerId);
        for (const { x, y } of dark) drawNoPower(g, x, y);
        for (const entity of this.selectedBuildings()) {
            if (!isIndirectDefenceBuilding(entity)) continue;
            const c = entity.getComponent("CombatComponent");
            const pos = entity.getComponent(TransformComponent);
            if (!c || !pos) continue;
            const minR = (c.minRange || 0) / tileSize;
            const maxR = (c.range || 0) / tileSize;
            if (this.dayNight?.visibilityGrid) {
                const unseen = computeIndirectAnnulusUnseenTiles({
                    centerX: pos.x,
                    centerY: pos.y,
                    minRangeTiles: minR,
                    maxRangeTiles: maxR,
                    tileSize,
                    mapWidth: this.tileMap.width,
                    mapHeight: this.tileMap.height,
                    isTileSeen: (tx, ty) => this.dayNight.visibilityGrid.isTileVisible(this.playerId, tx, ty)
                });
                for (let i = 0; i < unseen.length; i++) {
                    g.rect(unseen[i].tx * tileSize, unseen[i].ty * tileSize, tileSize, tileSize);
                }
                if (unseen.length > 0) g.fill({ color: 0x0b0d10, alpha: 0.28 });
            }
            drawRangeCircle(g, pos.x, pos.y, maxR, "weapon");
            if (minR > 0) drawRangeCircle(g, pos.x, pos.y, minR, "minimum");
            drawRangeCircle(g, pos.x, pos.y, sightOf(entity, tileSize), "sight");
        }
        this.drawWaitingSites(g, tileSize);
        if (this.lineTool) this.drawLineTool(g, tileSize);
    }

    /**
     * Power through the air has no cable, so nothing shows until the player asks for it: with the key for the
     * power range, while power or a line is being placed, or for a picked substation (B49).
     */
    shownAirLinks() {
        const { airLinks } = this.power.powerOf(this.playerId);
        if (airLinks.length === 0 || this.rangeShown) return airLinks;
        const picked = new Set(this.selectedBuildings().map(({ id }) => id));
        return airLinks.filter((pair) => pair.some((id) => picked.has(id)));
    }

    drawAirLinks() {
        const g = this.airLinkGraphics;
        const links = this.shownAirLinks();
        if (links.length === 0 && !this._airLinksDrawn) return;
        g.clear();
        this._airLinksDrawn = links.length > 0;
        const atMs = this.camera?.reducedMotion ? null : this.nowMs();
        for (const pair of links) {
            const ends = pair.map((id) => this.world.getEntityById(id)?.getComponent(TransformComponent));
            if (ends.every(Boolean)) drawAirLink(g, ...ends, atMs);
        }
    }

    /** The buildings the player has put down whose ground units still have to leave. */
    drawWaitingSites(g, tileSize) {
        for (const { tx, ty, width, height } of this.base.match.construction?.[this.playerId]?.sites ?? []) {
            g.rect(tx * tileSize, ty * tileSize, width * tileSize, height * tileSize)
                .fill({ color: color("signal-place-ok"), alpha: 0.14 })
                .stroke({ width: 2.5, color: color("signal-place-ok"), alpha: 0.9 });
        }
    }

    drawLineTool(g, tileSize) {
        const { kind, plan, fromId, toId, via } = this.lineTool;
        const tint = color(plan && !plan.ok ? "signal-place-bad" : "signal-place-ok");
        const scaled = (p) => ({ x: p.x * tileSize, y: p.y * tileSize });
        let points = plan?.points.map(scaled) ?? [];
        if (toId === null && fromId !== null) {
            points = [this.world.getEntityById(fromId)?.getComponent(TransformComponent), ...via.map(([x, y]) => scaled({ x: x + 0.5, y: y + 0.5 })), this.pointer].filter(Boolean);
        }
        const preview = (kind === "railway" || kind === "pipeline" || kind === "sea-pipe") && points.length >= 2
            ? smoothLinePath(points, { kind, tileSize, stepPx: 10 })
            : points;
        for (const [width, c, alpha] of [[7, 0x0b0d10, 0.6], [3.5, tint, 1]]) {
            preview.forEach(({ x, y }, i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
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

    _makeUnitThumb(unitInfo, w = 48, h = 36) {
        const cameoId = this.cameos.resolve(this.faction, unitInfo.unitType, null);
        const canvas = el("canvas", { class: "unit-card__thumb", width: w, height: h, "aria-hidden": "true" });
        const ctx = canvas.getContext?.("2d");
        if (ctx && cameoId) this.cameos.draw(ctx, w, h, cameoId, this.teamColor);
        return canvas;
    }

    updateUnitCard() {
        const mode = selectCardMode(this.selectionSystem.selectedEntities, this.playerId);
        this.selectedUnitsShown = mode.units;
        if (mode.kind !== "units") {
            this.closeAsked = null;
            this.unitCardKey = "";
            this.unitCard.hidden = true;
            return;
        }
        if (mode.units.length !== 1 || mode.units[0].id !== this.closeAsked) this.closeAsked = null;
        const simTimeMs = this.world?.simTimeMs ?? 0;
        const unitDefs = this.base?.unitDefs ?? null;
        const infos = mode.units.map((u) => describeSelectedUnit(u, { unitDefs, simTimeMs }));
        const orders = evaluateUnitOrders(mode.units, {
            supply: this.supply,
            playerId: this.playerId,
            keyMap: this.keyMap
        });
        const stance = this.stanceOfUnits(mode.units);
        const escort = this.escortOfUnits(mode.units);
        const carriers = this.carriersOfUnits(mode.units);
        const helicopters = this.helicoptersOfUnits(mode.units);
        const landing = this.landings?.craftOf(mode.units) ?? null;
        const smoke = this.smokeOfUnits(mode.units);
        const team = describeTeam(mode.units, { world: this.world, match: this.world?.teamSystem?.match });
        const mineSummary = mode.units.map((u) => {
            const m = u.getComponent(MobileMineComponent);
            return m ? [m.unitType, m.unpacked, m.resourceType, Math.floor(m.storedAmount || 0), m.storeCapacity, m.level, Math.ceil(m.deeperMs / 1000), Math.ceil(m.closingMs / 1000), this.closeAsked === u.id] : null;
        });
        const kitSummary = mode.units.map((u) => {
            const unit = u.getComponent(UnitComponent);
            if (!unit) return null;
            const bat = u.getComponent(CrystalBatteryComponent);
            return [
                unit.attackKitId || "",
                unit.ammoMode || "",
                unit.conversionJob ? [unit.conversionJob.kitId, Math.ceil((unit.conversionJob.remainingMs || 0) / 1000)] : null,
                bat ? [bat.active, Math.round(bat.level() * 100), bat.canActivate()] : null
            ];
        });
        const convSystem = this.world?.vehicleConversionSystem ?? null;
        const kitConverterOk = Boolean(convSystem && mode.units.every((u) => {
            const found = convSystem.findConverterForVehicle(u);
            return Boolean(found.workshop || found.mechanic);
        }));
        const activeTaskId = this.matchTask?.active?.id ?? "";
        const hasWaiting = mode.units.some((unit) => canTakeBack(unit, this.world));
        const key = JSON.stringify([
            activeTaskId,
            hasWaiting,
            infos.map((i) => [i.id, i.unitType, i.hpPct, i.fuelPct, i.fuelNote, i.rank, i.feeling, i.sickNote]),
            orders.map((o) => [o.id, o.supported, o.label, o.opacity, o.disabled]),
            stance,
            escort,
            carriers,
            helicopters,
            landing,
            smoke,
            team,
            mineSummary,
            kitSummary,
            kitConverterOk
        ]);
        if (key === this.unitCardKey) return;
        if (this._isDockPressed?.()) return;
        this.unitCardKey = key;

        const rosterNodes = [];
        if (infos.length === 1) {
            const info = infos[0];
            const stats = [];
            stats.push(el(
                "div",
                { class: "unit-card__meter", "data-state": info.hpState, title: `Health ${info.hpPct}%` },
                el("span", { class: "unit-card__meter-label" }, "HP"),
                el("span", { class: "unit-card__meter-track" }, el("i", { style: `width:${info.hpPct}%` })),
                el("span", { class: "unit-card__meter-val" }, `${info.hpPct}%`)
            ));
            if (info.fuelPct !== null) {
                const fState = info.fuelNote ? "low" : info.fuelPct > 40 ? "ok" : info.fuelPct > 15 ? "warn" : "low";
                stats.push(el(
                    "div",
                    { class: "unit-card__meter unit-card__meter--fuel", "data-state": fState, title: `Fuel ${info.fuelPct}%` },
                    el("span", { class: "unit-card__meter-label" }, "Fuel"),
                    el("span", { class: "unit-card__meter-track" }, el("i", { style: `width:${info.fuelPct}%` })),
                    el("span", { class: "unit-card__meter-val" }, `${info.fuelPct}%`)
                ));
            }
            if (info.fuelNote) stats.push(el("p", { class: "unit-card__fuel-note", role: "status" }, `⚠ ${info.fuelNote}`));
            if (info.sickNote) stats.push(el("p", { class: "unit-card__fuel-note", role: "status" }, info.sickNote));
            if (info.rank > 0) {
                stats.push(el(
                    "div",
                    {
                        class: "unit-card__rank",
                        title: `Rank ${info.rank} (${veterancyTierLabel(info.rank)})`,
                        "aria-label": `Rank ${info.rank}`
                    },
                    formatRankGlyphs(info.rank)
                ));
            }
            rosterNodes.push(el(
                "div",
                { class: "unit-card__single" },
                this._makeUnitThumb(info, 56, 42),
                el("div", { class: "unit-card__stats" }, ...stats)
            ));
            if (info.feeling) {
                rosterNodes.push(el("p", { id: "unit-panic-status", class: "unit-card__feeling is-refused", role: "status" }, info.feeling));
            }
        } else {
            const cells = infos.map((info, idx) => {
                const entity = mode.units[idx];
                const rankLabel = info.rank > 0 ? ` (${formatRankGlyphs(info.rank)} Rank ${info.rank})` : "";
                const cell = el(
                    "button",
                    {
                        type: "button",
                        class: "unit-card__cell",
                        title: `${info.name}${rankLabel} — ${info.hpPct}% HP${info.fuelNote ? `, ${info.fuelNote.toLowerCase()}` : ""}${info.sickNote ? ", crystal sickness" : ""} (click to select, Shift+click to remove)`,
                        "aria-label": `${info.name}${rankLabel}, ${info.hpPct}% health`,
                        onclick: (event) => {
                            if (event.shiftKey) {
                                this.selectionSystem.deselectEntity?.(entity);
                            } else {
                                this.selectionSystem.selectOnly?.([entity]);
                            }
                            this.refresh();
                        }
                    },
                    this._makeUnitThumb(info, 40, 30),
                    el("span", { class: "unit-card__cell-hp", "data-state": info.hpState }, el("i", { style: `width:${info.hpPct}%` })),
                    info.fuelNote ? el("span", { class: "unit-card__cell-fuel", "aria-hidden": "true" }, "⚠") : null
                );
                return cell;
            });
            rosterNodes.push(el("div", { class: "unit-card__grid", role: "group", "aria-label": "Selected units" }, ...cells));
        }

        const orderCells = orders.map((slot) => {
            if (!slot.supported) {
                return el("span", { class: "unit-card__slot-empty", "aria-hidden": "true", "data-empty-slot": slot.id });
            }
            const btn = button({
                label: slot.label,
                iconId: slot.iconId,
                disabled: slot.disabled,
                pressed: activeTaskId === slot.id,
                onClick: () => this.onOrder?.(slot.id)
            });
            btn.id = slot.elementId;
            btn.title = slot.title;
            btn.classList.add("unit-card__order-btn");
            btn.style.opacity = slot.opacity;
            return btn;
        });
        const ordersGrid = el("div", { class: "unit-card__orders", role: "toolbar", "aria-label": "Unit orders" }, ...orderCells);
        if (hasWaiting) {
            const back = button({ label: this.keyMap?.hint ? `${TASKS_COPY.buttons.takeBack} (⇧Esc)` : TASKS_COPY.buttons.takeBack, onClick: () => this.onOrder?.("takeBack") });
            back.id = "take-back-btn";
            back.title = "Takes back the last order in line that has not started (Shift+Esc)";
            back.classList.add("unit-card__order-btn", "unit-card__order-btn--wide");
            ordersGrid.append(back);
        }
        const stanceNodes = stance ? this.unitNodes(null, stance) : [];
        const escortNodes = escort ? this.escortNodes(mode.units, escort) : [];
        const carrierNodes = carriers ? this.carrierNodes(carriers) : [];
        const teamPart = team ? teamNodes(team, {
            keyMap: this.keyMap,
            joining: activeTaskId === "joinTeam",
            make: () => this.onOrder?.("makeTeam"),
            join: () => this.onOrder?.("joinTeam"),
            order: (payload) => this.send(COMMAND_TYPES.TEAM, { ...(payload.action === "leave" ? { entityIds: mode.units.map(({ id }) => id) } : {}), ...payload })
        }) : [];
        const mineNodes = this._buildMineGuideNodes(mode.units);
        const batteryNodes = this._buildCrystalBatteryNodes(mode.units);
        const kitNodes = this._buildVehicleKitNodes(mode.units, convSystem, kitConverterOk);

        this.unitCard.replaceChildren(...rosterNodes, ...(landing ? this.landings.craftNodes(landing) : []), ...teamPart, ...mineNodes, ...batteryNodes, ...kitNodes, ...stanceNodes, ...escortNodes, ...carrierNodes, ...(smoke ? this.smokeNodes(smoke) : []), ...(helicopters ? this.helicopterNodes(helicopters) : []), ordersGrid);
        this.unitCard.hidden = false;
    }

    _buildCrystalBatteryNodes(units) {
        if (!Array.isArray(units) || units.length === 0) return [];
        const carriers = units.filter((u) => u?.hasComponent?.(CrystalBatteryComponent));
        if (carriers.length === 0) return [];
        const batteries = carriers.map((u) => u.getComponent(CrystalBatteryComponent));
        const anyActive = batteries.some((b) => b.active);
        const anyCanActivate = batteries.some((b) => b.canActivate());
        const avgPct = Math.round((batteries.reduce((sum, b) => sum + b.level(), 0) / batteries.length) * 100);
        const entityIds = carriers.map((u) => u.id);
        const btn = button({
            label: anyActive ? `Battery on (${avgPct}%)` : `Crystal battery (${avgPct}%)`,
            pressed: anyActive,
            disabled: !anyActive && !anyCanActivate,
            onClick: () => {
                this.commandSystem?.enqueue?.(COMMAND_TYPES.SET_CRYSTAL_BATTERY, { entityIds, enabled: !anyActive }, {
                    tick: this.world?.tick ?? 0,
                    playerId: this.playerId
                });
                this.refresh();
            }
        });
        btn.id = "crystal-battery-btn";
        return [btn];
    }

    _buildVehicleKitNodes(units, convSystem, converterAvailable) {
        if (!Array.isArray(units) || units.length === 0) return [];
        const scrapCredits = convSystem?.wreckSalvage?.getScrapCredits?.(this.playerId) ?? 0;
        const hasTech = convSystem?.hasTech
            ? (tech) => convSystem.hasTech(this.playerId, tech)
            : () => true;
        const model = evaluateVehicleKitOptions(units, { converterAvailable, hasTech, scrapCredits });
        if (!model) return [];

        const entityIds = units.map((u) => u.id);
        const enqueueConvert = (payload) => {
            this.commandSystem?.enqueue?.(COMMAND_TYPES.CONVERT_VEHICLE, { entityIds, ...payload }, {
                tick: this.world?.tick ?? 0,
                playerId: this.playerId
            });
            this.refresh();
        };

        if (model.mode === "converting") {
            return [
                el(
                    "p",
                    { id: "vehicle-kit-status", role: "status", style: "margin:4px 0;font-size:12px;opacity:0.92;" },
                    `Fitting ${model.kitName}… ${model.remainingSec}s`
                )
            ];
        }

        if (model.mode === "converted") {
            const extra = [];
            if (model.ammoModes.length > 0) {
                const pills = model.ammoModes.map((mode) => {
                    const btn = button({
                        label: mode.toUpperCase(),
                        kind: mode === model.activeAmmoMode ? "primary" : "secondary",
                        onClick: () => enqueueConvert({ ammoMode: mode })
                    });
                    btn.dataset.ammoMode = mode;
                    return btn;
                });
                extra.push(el("div", { class: "base-panel__row", style: "display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;" }, ...pills));
            }
            return [
                el(
                    "div",
                    { id: "vehicle-kit-options", style: "margin:4px 0;" },
                    el("p", { style: "margin:0;font-size:12px;opacity:0.92;" }, `Kit: ${model.kitName}`),
                    ...extra
                )
            ];
        }

        const buttons = model.kits.map((kit) => {
            const costText = Object.entries(kit.cost).map(([r, v]) => `${v} ${r}`).join(", ");
            const btn = button({
                label: `${kit.name} (T${kit.tier})`,
                kind: kit.tier === 1 ? "primary" : "secondary",
                disabledReason: kit.disabled ? kit.disabledReason : undefined,
                onClick: () => enqueueConvert({ kitId: kit.id })
            });
            btn.dataset.kitId = kit.id;
            btn.title = `${kit.name} — ${costText}${kit.scrapUsed > 0 ? ` (saved ${kit.scrapUsed} scrap)` : ""}${kit.keepsSeats > 0 ? ` · Keeps ${kit.keepsSeats} seats` : ""}`;
            return btn;
        });

        return [
            el(
                "div",
                { id: "vehicle-kit-options", style: "margin:6px 0 4px;" },
                el(
                    "p",
                    { style: "margin:0 0 4px;font-size:11.5px;line-height:1.35;opacity:0.9;" },
                    model.converterAvailable
                        ? "Attack Kits (workshop 8s / mechanic 12s):"
                        : "Attack Kits (move beside Desert Workshop or Salvage Mechanic):"
                ),
                el("div", { class: "base-panel__row", style: "display:flex;flex-wrap:wrap;gap:4px;" }, ...buttons)
            )
        ];
    }

    /** How deep an own mine is, what it gives, and the button for the next level (EC46). */
    _buildMineLevelNodes(entity, mine) {
        const depths = this.world?.mineDepthSystem;
        const levels = mineLevels(depths?.rules);
        if (!depths || isOilRigEntity(entity) || levels.length < 2) return [];
        const line = (id, text) => el("p", { id, role: "status", style: "margin:4px 0;font-size:12px;opacity:0.92;" }, text);
        const now = levels[mine.level - 1];
        const name = mine.resourceType === "concrete" && now.stoneName ? now.stoneName : now.name;
        const nodes = [line("mine-level", `Level ${mine.level} of ${levels.length}: ${name}. ${Math.round(mine.yieldPerMinute || 0)} a minute.`)];
        if (mine.deeperMs > 0) {
            return [...nodes, line("mine-deeper", `Digging deeper: ${Math.ceil(mine.deeperMs / 1000)} s left. Half speed until then.`)];
        }
        const next = depths.nextOf(entity);
        if (!next) return nodes;
        const gain = next.again || depths.hasRoom(entity) ? "" : " No room to widen the pit here, so it gives three quarters of the gain.";
        const researched = this.base.researchedTiersOf(this.playerId).includes(next.tier);
        const { x, y } = entity.getComponent(TransformComponent);
        const stock = baseAt(this.base.match, this.playerId, x, y)?.goods ?? getFactionResources(this.base.match, this.playerId);
        const short = Object.entries(next.costs).filter(([type, amount]) => (stock[type] || 0) < amount).map(([type]) => this.base.rules.resources[type]?.name?.toLowerCase() ?? type);
        const button1 = button({
            label: `${next.again ? "Reopen" : "Dig deeper"}: ${next.name}`,
            kind: "primary",
            disabledReason: !researched ? `Research Tier ${next.tier} first` : short.length > 0 ? `Not enough ${short.join(", ")}` : undefined,
            onClick: () => this.send(COMMAND_TYPES.DIG_DEEPER, { entityId: entity.id })
        });
        button1.id = "mine-dig-deeper";
        const times = (next.again ? "These works were dug before, so they cost half. " : "") + `Takes ${Math.round(next.seconds)} s.`;
        return [...nodes, button1, line("mine-next", `${this.costText(next.costs)}. ${times}${gain}`)];
    }

    /** Close an own mine for good (EC91): what that brings stands beside the button, and it asks once more. */
    _buildMineCloseNodes(entity, mine) {
        const pits = this.world?.mineRecoverySystem;
        const line = (id, text) => el("p", { id, role: "status", style: "margin:4px 0;font-size:12px;opacity:0.92;" }, text);
        if (mine.closingMs > 0) {
            return [line("mine-closing", `The crew is taking this mine down: ${Math.ceil(mine.closingMs / 1000)} s left. What is still in its store goes to the base.`)];
        }
        const offer = pits?.offerOf(entity);
        if (!offer) return [];
        const isAsked = this.closeAsked === entity.id;
        const close = button({
            label: isAsked ? "Click again to close for good" : "Close the mine",
            kind: isAsked ? "danger" : "secondary",
            onClick: () => {
                if (isAsked) this.send(COMMAND_TYPES.CLOSE_MINE, { entityId: entity.id });
                this.closeAsked = isAsked ? null : entity.id;
                this.updateUnitCard();
            }
        });
        close.id = "mine-close";
        const back = Object.keys(offer.refund).length > 0 ? `Brings back ${this.costText(offer.refund)}` : "Brings nothing back";
        return [close, line("mine-close-note", `${back}, in ${Math.round(offer.seconds)} s. The mine is gone, and its pit turns green again. The ore stays below for a new mine.`)];
    }

    _buildMineGuideNodes(units) {
        if (!Array.isArray(units) || units.length === 0) return [];
        const mines = units.filter((u) => u.hasComponent(MobileMineComponent));
        if (mines.length === 0) return [];

        if (units.length === 1) {
            const mine = units[0].getComponent(MobileMineComponent);
            if (mine?.unpacked) {
                const res = mine.resourceType || (isOilRigEntity(units[0]) ? "diesel" : "ore");
                const label = res.charAt(0).toUpperCase() + res.slice(1);
                const verb = isOilRigEntity(units[0]) ? "Pumping" : "Digging";
                const rockMs = mine.oreAtMs - (this.world?.simTimeMs ?? 0);
                const haul = isOilRigEntity(units[0]) ? "oil tankers or pipes haul to base" : "mine trucks haul to base";
                return [
                    ...(mine.closingMs > 0 ? [] : this._buildMineLevelNodes(units[0], mine)),
                    el(
                        "p",
                        { id: "mobile-mine-status", role: "status", style: "margin:4px 0;font-size:12px;opacity:0.92;" },
                        rockMs > 0
                            ? `Digging through the rock on top. ${label} in ${Math.ceil(rockMs / 1000)} s.`
                            : `${verb} ${label} · ${Math.floor(mine.storedAmount || 0)} / ${mine.storeCapacity} stored (${haul}).`
                    ),
                    ...this._buildMineCloseNodes(units[0], mine)
                ];
            }
        }

        const tileSize = this.tileMap?.tileSize || 48;
        const packedSolid = mines.filter((u) => !isOilRigEntity(u) && !u.getComponent(MobileMineComponent)?.unpacked);
        const packedRigs = mines.filter((u) => isOilRigEntity(u) && !u.getComponent(MobileMineComponent)?.unpacked);

        if (packedSolid.length > 0 && this.onSendMine) {
            const refPos = packedSolid[0].getComponent(TransformComponent);
            const refTx = refPos ? refPos.x / tileSize : 0;
            const refTy = refPos ? refPos.y / tileSize : 0;
            const stripMines = this.getStripMines ? this.getStripMines() : [];
            const SHORT_DIR = {
                north: "N", "north-east": "NE", east: "E", "south-east": "SE",
                south: "S", "south-west": "SW", west: "W", "north-west": "NW"
            };
            const buttons = ["copper", "steel", "concrete"].map((res) => {
                const pit = nearestFreePit(this.world, stripMines, res, refTx, refTy);
                const cap = res.charAt(0).toUpperCase() + res.slice(1);
                const distTag = pit ? ` (${Math.max(1, Math.round(pit.distance))}t ${SHORT_DIR[compassOf(pit.dx, pit.dy)] || ""})` : "";
                const btn = button({
                    label: `${cap}${distTag}`,
                    kind: res === "copper" ? "primary" : "secondary",
                    disabledReason: pit ? undefined : `No free ${res} patch`,
                    onClick: () => this.onSendMine(res, false)
                });
                btn.dataset.mineResource = res;
                if (pit) {
                    btn.title = `Click to send mobile mine to nearest free ${res} patch and unpack (${Math.round(pit.distance)} tiles ${compassOf(pit.dx, pit.dy)}). Right-click to view pit.`;
                    btn.addEventListener("contextmenu", (event) => {
                        event.preventDefault();
                        this.onSendMine(res, true);
                    });
                }
                return btn;
            });
            return [
                el(
                    "div",
                    { id: "mobile-mine-guide", style: "margin:6px 0 4px;" },
                    el(
                        "p",
                        { style: "margin:0 0 4px;font-size:11.5px;line-height:1.35;opacity:0.9;" },
                        "Mine ore: drive onto an outlined patch and press Unpack, or send straight to:"
                    ),
                    el("div", { class: "base-panel__row", style: "display:flex;flex-wrap:wrap;gap:4px;" }, ...buttons)
                )
            ];
        }

        if (packedRigs.length > 0 && this.onSendMine) {
            const refPos = packedRigs[0].getComponent(TransformComponent);
            const refTx = refPos ? refPos.x / tileSize : 0;
            const refTy = refPos ? refPos.y / tileSize : 0;
            const seeps = seepsForSelection({
                selected: packedRigs,
                seeps: this.getDieselSeeps ? this.getDieselSeeps() : [],
                entities: this.world?.entities || [],
                isSeen: () => true
            });
            let nearest = null;
            for (const s of seeps) {
                const st = s.seepTile ?? s;
                const d = Math.hypot(st.x - refTx, st.y - refTy);
                if (!nearest || d < nearest.d) nearest = { st, d };
            }
            const btn = button({
                label: nearest ? `Pump Diesel (${Math.max(1, Math.round(nearest.d))}t)` : "Pump Diesel",
                kind: "primary",
                disabledReason: nearest ? undefined : "No free oil seep",
                onClick: () => this.onSendMine("diesel", false)
            });
            btn.dataset.mineResource = "diesel";
            if (nearest) {
                btn.title = "Click to send oil rig to nearest free oil seep and unpack. Right-click to view seep.";
                btn.addEventListener("contextmenu", (event) => {
                    event.preventDefault();
                    this.onSendMine("diesel", true);
                });
            }
            return [
                el("div", { id: "mobile-mine-guide", style: "margin:6px 0 4px;" }, btn)
            ];
        }

        return [];
    }

    /** Which parts of the card show: the line being laid or clicked, else the units, else the building, else nothing at all. */
    showCard() {
        const { entity, group } = this.card();
        const line = this.tool === "line" ? this.base.rules.lines[this.lineTool.kind].name : this.pickedLine()?.rule.name;
        const units = !line ? (this.selectedUnitsShown.length > 0 ? this.selectedUnitsShown : this.unitsShown) : [];
        const hasUnits = units.length > 0;
        const unit = hasUnits && units.length === 1 ? units[0] : (!hasUnits ? this.unitShown : null);
        const isYard = Boolean(this.kindOf(entity)?.page);
        const onBuildings = isYard && this.page === "buildings";
        const found = !line && !hasUnits && !unit ? this.thingShown : null;
        const nameOf = (id) => this.base.itemOf(id)?.name || id;
        const unitTypes = [...new Set(units.map((one) => one.getComponent(UnitComponent).unitType))];
        const unitTitle = unitTypes.length > 1 ? `${units.length} units` : `${nameOf(unitTypes[0])}${units.length > 1 ? ` × ${units.length}` : ""}`;
        const title = line ?? found?.title ?? (hasUnits ? unitTitle
            : unit ? nameOf(unit.getComponent(UnitComponent).unitType)
                : entity ? nameOf(entity.getComponent(BuildingComponent).buildingType) : group.length > 0 ? `${group.length} buildings` : "");
        if (this.title.textContent !== title) this.title.textContent = title;
        this.panel.hidden = !title;
        const building = !line && !found && !hasUnits && !unit && entity;
        const isTechBuilding = Boolean(building && !isYard && !entity.getComponent(BuildingComponent).constructing && entity.getComponent(BuildingComponent).buildingType === "tech");
        this.lineBox.hidden = !line;
        if (this.panel.hidden) this.buildTooltip?.hideNow();
        this.panel.classList.toggle("is-line", Boolean(line || hasUnits || unit));
        this.panel.classList.toggle("is-found", Boolean(found));
        this.thingBox.hidden = !found;
        this.panel.classList.toggle("is-unit", Boolean((hasUnits || unit) && !line));
        this.tierBox.hidden = !building || (!isYard && !isTechBuilding);
        const hidesList = Boolean(line || found || hasUnits || unit);
        if (hidesList && !this.list.hidden) {
            this.noteScroll();
            this.leaveCard();
        }
        this.list.hidden = hidesList;
        const allowedLines = !line && !found && !unit ? this.lineKindsForSelection(building, units) : [];
        for (const [kind, node] of Object.entries(this.lineButtons)) {
            node.hidden = allowedLines.length > 0 && !allowedLines.includes(kind);
        }
        this.lineList.hidden = allowedLines.length === 0;
        this.rangeButton.hidden = !building || !(onBuildings || this.base.buildingDefs.get(entity.getComponent(BuildingComponent).buildingType)?.powerRange);
        this.unitCard.hidden = !hasUnits || Boolean(line);
        if (hasUnits && !line) this.buildingBox.hidden = true;
        this.pinButton.setAttribute("aria-pressed", String(this.pinned));
        const share = found ? found.health ?? null : building ? entity.getComponent(HealthComponent)?.getHealthPercentage() ?? null : null;
        this.health.hidden = share === null;
        if (share !== null) {
            const percent = Math.ceil(share * 100);
            this.health.style.setProperty("--health", `${percent}%`);
            this.health.dataset.state = percent > 60 ? "ok" : percent > 30 ? "warn" : "low";
            this.health.title = `Health ${percent}%`;
            this.health.setAttribute("aria-label", `Health ${percent}%`);
        }
        if (this.cardReturns && !this.panel.hidden && !hidesList) {
            this.cardReturns = false;
            this.body.scrollTop = this.cardScrolls.get(this.openedCard) ?? 0;
        }
    }

    drawRallies() {
        const selected = selectedRallyProducers(this.selectionSystem.selectedEntities, this.playerId, this.base.buildingDefs);
        const { entity } = selected.length === 0 ? this.card() : { entity: null };
        const shown = selected.length > 0
            ? selected
            : (entity && isUnitProducerBuilding(entity, this.base.buildingDefs) ? [entity] : []);
        const pairs = [];
        for (const producer of shown) {
            const at = producer.getComponent(TransformComponent);
            const rally = producer.getComponent(CommandComponent)?.rallyPoint;
            if (at && rally && Number.isFinite(rally.x) && Number.isFinite(rally.y)) {
                pairs.push([at, rally]);
            }
        }
        const now = this.nowMs();
        const reducedMotion = prefersReducedMotion();
        let progress = null;
        if (this.rallyMarker) {
            progress = markerProgress("rally", now - this.rallyMarker.atMs, reducedMotion);
            if (progress.done) {
                this.rallyMarker = null;
                progress = null;
            }
        }
        if (pairs.length === 0 && !this.rallyMarker) {
            if (this._rallyDrawn) {
                this.rallyGraphics.clear();
                this._rallyDrawn = false;
            }
            return;
        }
        this.rallyGraphics.clear();
        this._rallyDrawn = true;
        const offset = reducedMotion ? 0 : ((now / 1000) * 18) % 8;
        for (const [at, rally] of pairs) {
            // Both ends sit on the ground as it is shown, up on a plateau or down in a pit (M69)
            const atY = at.y - groundLiftAt(this.tileMap, at.x, at.y);
            const rallyY = rally.y - groundLiftAt(this.tileMap, rally.x, rally.y);
            drawOrderPath(this.rallyGraphics, [[at.x, atY], [rally.x, rallyY]], { kind: "rally", offset });
            drawRallyFlag(this.rallyGraphics, rally.x, rallyY);
        }
        if (this.rallyMarker && progress) {
            drawMoveMarker(this.rallyGraphics, this.rallyMarker.x, this.rallyMarker.y, progress.size, 1 - progress.t * 0.6);
        }
    }

    beginSuperweaponAim(slot) {
        if (!slot?.ready || typeof this.selectionSystem?.pickPoint !== "function") return;
        const taskId = `superweapon:${slot.weaponId}`;
        if (this.matchTask?.is(taskId)) {
            this.matchTask.cancel({ reason: "toggle" });
            this.refresh();
            return;
        }
        const label = SUPERWEAPON_META[slot.weaponId]?.name ?? slot.weaponId;
        this.selectionSystem.pickPoint((pt) => {
            if (pt) {
                this.send(COMMAND_TYPES.SUPERWEAPON, { weaponId: slot.weaponId, x: pt.x, y: pt.y });
            }
            this.refresh();
        }, "target", {
            task: {
                id: taskId,
                kind: "superweapon",
                name: label,
                mouse: TASKS_COPY.tasks.superweapon.mouse,
                touch: TASKS_COPY.tasks.superweapon.touch,
                onCancel: () => this.refresh()
            }
        });
        this.refresh();
    }

    updateSuperweaponStrip() {
        const sw = this.world?.superweaponSystem ?? null;
        if (!sw || !this.superweaponStrip) {
            if (this.superweaponStrip) this.superweaponStrip.hidden = true;
            return;
        }
        const slot = sw.getSlot(this.playerId);
        const activeStrikes = sw.activeStrikes || [];
        const aiming = Boolean(slot && (this.matchTask?.is(`superweapon:${slot.weaponId}`) || this.selectionSystem?.pointPickMode === "target"));
        const remainSec = slot ? Math.max(0, Math.ceil((slot.requiredMs - slot.chargeMs) / 1000)) : 0;
        const strikeSig = activeStrikes.map((s) => `${s.strikeId}:${s.weaponId}:${s.phase}:${Math.ceil((s.raiseRemainingMs || 0) / 1000)}:${Math.ceil((s.flightRemainingMs || 0) / 1000)}`).join("|");
        const key = `${slot?.weaponId ?? ""}:${slot?.ready ?? ""}:${slot?.pausedLowPower ?? ""}:${remainSec}:${aiming}:${strikeSig}`;
        if (key === this.superweaponStripKey) return;
        this.superweaponStripKey = key;

        const children = [];
        if (slot) {
            const label = SUPERWEAPON_META[slot.weaponId]?.name ?? slot.weaponId;
            const timeText = slot.ready
                ? "READY"
                : (slot.pausedLowPower ? "Low power" : `${Math.floor(remainSec / 60)}:${String(remainSec % 60).padStart(2, "0")}`);
            const btn = button({
                label: `${label} — ${timeText}`,
                pressed: aiming,
                disabled: !slot.ready,
                wide: true,
                onClick: () => this.beginSuperweaponAim(slot)
            });
            btn.id = "superweapon-ready-btn";
            btn.className += ` superweapon-strip__btn${slot.ready ? " is-ready" : ""}`;
            children.push(btn);
        }
        for (const s of activeStrikes) {
            if (s.dropped) continue;
            const name = SUPERWEAPON_META[s.weaponId]?.name ?? s.weaponId;
            const msg = s.phase === "raising"
                ? `Warning: ${name} raising (${Math.max(1, Math.ceil(s.raiseRemainingMs / 1000))}s)`
                : (s.weaponId === "atomic-bomber"
                    ? `Warning: ${name} airborne!`
                    : `Warning: ${name} incoming (${Math.max(1, Math.ceil((s.flightRemainingMs || 0) / 1000))}s)`);
            children.push(el("p", { class: "superweapon-strip__warn" }, msg));
        }
        this.superweaponStrip.hidden = children.length === 0;
        if (children.length > 0) this.superweaponStrip.replaceChildren(...children);
    }

    refresh() {
        keepFocus(this.dock, () => this.redraw());
    }

    redraw() {
        this.noteScroll();
        this.placeDock();
        this.updateLineButtons();
        this.updateUnitCard();
        this.updateBuildingBox();
        this.updateSuperweaponStrip();
        this.updateOrders();
        this.updateThingBox();
        this.hideLineParts();
        this.updateList();
        this.updateStrip();
        this.showCard();
        this.drawRange();
        this.drawLines();
        this.drawRallies();
        this.showDarkBuildings();
    }

    update() {
        const queueKey = this.queueKey();
        const selKey = [...(this.selectionSystem?.selectedEntities || [])].map((e) => e.id).join(",");
        const lightClock = this.dayNight?.lighting?.clock ?? null;
        const lightSig = lightClock ? `${Math.round(lightClock.sunlight * 40)}:${this.dayNight?.lighting?.sources?.length ?? 0}` : "day";
        if (selKey !== this._lastSelKey || lightSig !== this.lastLightSig) {
            this._lastSelKey = selKey;
            this.lastLightSig = lightSig;
            this.refresh();
        } else if (++this.frames % REFRESH_FRAMES === 0) {
            this.refresh();
        } else if (queueKey !== this.shownQueue) {
            keepFocus(this.dock, () => {
                this.noteScroll();
                this.updateList();
                this.updateStrip();
            });
        }
        this.shownQueue = queueKey;
    }

    render(interpolation) {
        this.showProgress(interpolation);
        this.drawAirLinks();
        // Cables keep their width on the screen
        if (wireUnit(this.camera?.scale) !== this.drawnWireUnit) this.drawLines();
        if (this._rallyDrawn || this.rallyMarker) this.drawRallies();
    }

    shiftPosition(shift) {
        this.lineTool?.shiftPosition(shift);
        this.wall?.shiftPosition(shift);
        if (this.tool === "place") this.near = this.base.footprintsNear(this.playerId, this.ghost.buildingType, this.placingFrom);
        this.refresh();
    }

    destroy() {
        clearTimeout(this.pointTimer);
        this._inDestroy = true;
        this._unsubTask?.();
        this._unsubTask = null;
        if (this._activeToolToken !== null) {
            this.matchTask?.cancel({ token: this._activeToolToken, reason: "destroy" });
            this._activeToolToken = null;
        }
        this.buildTooltip?.destroy();
        this.buildTooltip = null;
        this.useTileKeys(false);
        this.selectionSystem.toolActive = false;
        if (this.selectionSystem?.onRallySet === this._onRallySet) {
            this.selectionSystem.onRallySet = null;
        }
        this.cameos?.destroy();
        if (this.panelManager) this.panelManager.unregister("build");
        this.frame?.destroy();
        for (const graphic of [...this.graphics, this.tracks, this.overheadWires]) graphic.destroy();
        this.dock.remove();
    }
}
