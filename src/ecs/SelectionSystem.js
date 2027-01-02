import * as PIXI from "pixi.js";
import { System } from "./System.js";
import { BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, SelectableComponent, TransformComponent, UnitComponent } from "./Component.js";
import { liftOf } from "./air/flightHeight.js";
import { areHatchesClosed } from "./combat/closedHatches.js";
import { areEnemies, canAffect, hitOn } from "./combat/targeting.js";
import { canCrushInfantry } from "./combat/infantryCrush.js";
import { hasHoldSign } from "./combat/outOfReachReaction.js";
import { getEntityVeterancyRank } from "./combat/veterancy.js";
import { formatEntityAccuracyTooltip } from "./combat/accuracy.js";
import { drawRankPips } from "../ui/kit/worldOverlays.js";
import { canHunt, isHunter } from "./economy/HerdSystem.js";
import { countsAsArmyUnit } from "./economy/VehicleConversionSystem.js";
import { MobileMineComponent } from "./economy/MobileMineSystem.js";
import { canTakeDeployOrder } from "./economy/MatchEconomy.js";
import { isPointOnBuilding, selectedRallyProducers } from "./building/rallyPoints.js";
import { isCapturableBuilding, isEmptyCapturableBuilding, isEngineerEntity } from "../game/winConditions.js";
import { canHijackEnemyVehicle, isNalfVehicleThief, isSabotageableBuilding, isSaboteurEntity } from "./combat/specialistsAndHeroes.js";
import { isMineClearerUnit, isMineEntity } from "./combat/MineSystem.js";
import { TransportComponent, canCarryUnit, isSlungLoad } from "./transport/UnitTransportSystem.js";
import { COMMAND_TYPES } from "../core/CommandSystem.js";
import { teamColorEntryOfSide } from "../game/players.js";
import { barAlpha } from "../theme/art.js";
import { EDGE_ALPHA, barBox, barZoom, brighter, hiddenInGroup, roomForBars } from "./healthBars.js";
import { SIGNAL_COLORS, getStatusColors, toPixi } from "../theme/colors.js";
import {
    DEFAULT_DOUBLE_CLICK_MS,
    DEFAULT_DOUBLE_CLICK_RADIUS_PX,
    DRAG_THRESHOLD_PX,
    computeDragBox,
    getEntityTypeKey,
    getHealthBarColor,
    barDropOf,
    barLiftOf,
    getSelectionShapeSpec,
    hitTestBox,
    hitTestPoint,
    isBuildingEntity,
    isOwnSelectable,
    selectSameTypeInViewport,
    shouldShowHealthBar,
    sicknessOf,
    sickestOfEachSquad
} from "./selectionMath.js";
import {
    FORMATION_DRAG_THRESHOLD_PX,
    computeOrientedFormationSlots
} from "./formationMath.js";
import { log } from "../utils/logger.js";
import { isInGroupOrder } from "./orders/groupOrders.js";
import { MatchTaskController, defaultTaskCopyForMode } from "../ui/matchTask.js";
import { canRunForTown, townAt } from "./supply/TownRunSystem.js";

/** The line between an aircraft and the ground: its dashes, and how high it must be to have one. */
const LINK_DASH_PX = 6;
const LINK_FROM_PX = 24;
/** The sign of crystal sickness (UI97), and the zoom from which a squad shares one. */
const SICK_COLOR = 0x2dd4bf;
const SQUAD_SIGN_SCALE = 0.5;

/** A drop round (0, 0), 9 px high at size 1. */
function drawDrop(g, size) {
    const at = (x, y) => [x * size, y * size];
    return g.moveTo(...at(0, -5.5)).bezierCurveTo(...at(1, -3), ...at(3.5, -1), ...at(3.5, 1))
        .bezierCurveTo(...at(3.5, 3), ...at(2, 4), ...at(0, 4)).bezierCurveTo(...at(-2, 4), ...at(-3.5, 3), ...at(-3.5, 1))
        .bezierCurveTo(...at(-3.5, -1), ...at(-1, -3), ...at(0, -5.5)).closePath();
}

/**
 * Unified Selection System (U01 / DS11).
 *
 * Replaces the former duplicate OptimizedSelectionSystem.
 * Handles:
 * - Single click (own units/buildings only when `playerFaction` is set)
 * - Shift+click (add/toggle own entity without dropping existing selection)
 * - Box drag (`> 5 px`, prefers own units over buildings; Shift+box adds)
 * - Double-click by type (selects all own units of the same type on screen)
 * - What the selection keys do: groups, all units on the screen, the army, the next type, idle workers
 * - DS11 ring/bracket and health bar overlays using approved theme tokens
 */
export class SelectionSystem extends System {
    constructor(world, inputHandler, camera, stage, canvasElement = null, commandSystem = null, options = {}) {
        super(world);
        this.priority = 5;
        this.requiredComponents = [SelectableComponent, TransformComponent];
        this.inputHandler = inputHandler;
        this.camera = camera;
        this.stage = stage;
        this.canvasElement = canvasElement;
        this.commandSystem = commandSystem;
        this.playerFaction = options.playerFaction ?? null;
        this.tileSize = options.tileSize || 48;
        this.match = options.match ?? null;
        this.doubleClickMs = options.doubleClickMs ?? DEFAULT_DOUBLE_CLICK_MS;
        this.doubleClickRadiusPx = options.doubleClickRadiusPx ?? DEFAULT_DOUBLE_CLICK_RADIUS_PX;
        this.onNotice = options.onNotice ?? null;
        this.isShown = options.isShown ?? (() => true); // the fog hides the rest
        this.nowFn = typeof options.nowFn === "function" ? options.nowFn : () => performance.now();

        // Selection state
        this.selectedEntities = new Set();
        this.hoveredEntity = null;
        this.groundHint = null; // (worldPos) => what lies there, for pointing at the ground
        this.lastClick = { time: -Infinity, x: 0, y: 0, entityId: null };
        this.lastRightClick = { time: -Infinity, x: 0, y: 0, worldX: 0, worldY: 0 };

        // Box selection & right-drag formation state (U04 / Q43)
        this.isBoxSelecting = false;
        this.boxSelectStart = { x: 0, y: 0 };
        this.boxSelectEnd = { x: 0, y: 0 };
        this.selectionBox = null;
        this.isFormationDragging = false;
        this.formationDragStart = { x: 0, y: 0 };
        this.formationDragEnd = { x: 0, y: 0 };
        this.formationShiftQueued = false;
        this.typeCycle = null; // the group that selectNextType goes through
        this.isPickingArea = false; // the box that is drawn is an area for an order, not a selection (U50)
        this.onPointPicked = null; // set while the player chooses a place on the map
        this.pointPickLasts = false; // every click is a place of one order, until the task is done (U84)
        this.placeTool = null; // PlaceTool, which GameScene makes
        this.placeDown = null; // the press that took hold of a flag
        this.pointPickMode = null; // DS07 cursor mode ("attack-move", "guard", "target") while picking a point
        this.matchTask = options.matchTask ?? new MatchTaskController();
        this.touchBoxArmed = false;
        this.onBoxArmedChange = options.onBoxArmedChange ?? null;
        this.getOrderVisibility = options.getOrderVisibility ?? null;
        this.onTouchTap = options.onTouchTap ?? null;
        this.commandsDisabled = false; // set when local player is beaten (watching / helping allies)
        this.deferEscape = false; // GameScene owns ordered Escape handling when true
        this.healthBarMode = options.healthBarMode || "smart";
        this.shapeCues = options.shapeCues !== false;
        this.trackedHealthBars = new Set();
        this.shownZoom = 1; // the zoom that bars and rings were drawn for, 1 at most (UI90)
        this.holdSigns = new Map();
        this.sickSigns = new Map(); // crystal sickness (UI97)
        this.rankBadges = new Map();

        // Performance tracking (replaces OptimizedSelectionSystem stats API)
        this.performanceStats = {
            lastSelectionTime: 0,
            averageSelectionTime: 0,
            spatialQueries: 0,
            entityCount: 0
        };

        // Visual elements container
        this.selectionGraphics = new PIXI.Container();
        this.selectionGraphics.label = "selection";
        if (stage && typeof stage.addChild === "function") {
            stage.addChild(this.selectionGraphics);
        }

        // Rings lie on the ground, so they go below the units and never cross one out
        this.ringGraphics = this.selectionGraphics;
        if (options.unitsLayer && options.unitsLayer.parent === stage) {
            this.ringGraphics = new PIXI.Container();
            this.ringGraphics.label = "selection-rings";
            stage.addChildAt(this.ringGraphics, stage.getChildIndex(options.unitsLayer));
        }

        // Selection box graphics
        this.createSelectionBox();

        // Event listener tracking for cleanup
        this.eventHandlers = new Map();
        this.isDestroyed = false;

        // Setup input handlers
        this.setupInputHandlers();
    }

    setPlayerFaction(faction) {
        this.playerFaction = faction || null;
    }

    setHealthBarMode(mode) {
        this.healthBarMode = (mode === "always" || mode === "damaged" || mode === "smart") ? mode : "smart";
        this.refreshVisuals();
    }

    setShapeCues(enabled) {
        this.shapeCues = Boolean(enabled);
        this.refreshVisuals();
    }

    _drawShapeBadge(gfx, shape, colorCss, x, y, r = 3, edge = 1) {
        const { color } = toPixi(colorCss);
        gfx.clear();
        if (shape === "diamond") {
            gfx.poly([x, y - r - 0.5, x + r + 0.5, y, x, y + r + 0.5, x - r - 0.5, y]);
        } else if (shape === "triangle") {
            gfx.poly([x, y - r - 0.5, x + r + 0.5, y + r, x - r - 0.5, y + r]);
        } else if (shape === "square") {
            gfx.rect(x - r, y - r, r * 2, r * 2);
        } else if (shape === "hexagon") {
            const pts = [];
            for (let i = 0; i < 6; i++) {
                const a = (Math.PI / 3) * i - Math.PI / 6;
                pts.push(x + Math.cos(a) * (r + 0.4), y + Math.sin(a) * (r + 0.4));
            }
            gfx.poly(pts);
        } else if (shape === "chevron") {
            gfx.poly([x, y - r - 0.4, x + r + 0.5, y + r * 0.4, x, y - r * 0.1, x - r - 0.5, y + r * 0.4]);
        } else if (shape === "cross") {
            const w = r * 0.45;
            const l = r + 0.4;
            gfx.poly([x - w, y - l, x + w, y - l, x + w, y - w, x + l, y - w, x + l, y + w, x + w, y + w, x + w, y + l, x - w, y + l, x - w, y + w, x - l, y + w, x - l, y - w, x - w, y - w]);
        } else {
            gfx.circle(x, y, r);
        }
        gfx.fill({ color }).stroke({ width: edge, color: 0x0b0d10, alpha: EDGE_ALPHA });
    }

    _ensureHealthBar(entity, selectable, transform, spec, pct) {
        const { color: trackColor } = toPixi(getStatusColors()["status-hp-track"]);
        if (!selectable.healthBar) {
            const healthBar = new PIXI.Container();
            const bgBar = new PIXI.Graphics();
            const fillBar = new PIXI.Graphics();
            const shapeBadge = new PIXI.Graphics();
            healthBar.addChild(bgBar);
            healthBar.addChild(fillBar);
            healthBar.addChild(shapeBadge);
            selectable.healthBar = healthBar;
            this.selectionGraphics.addChild(healthBar);
            this.trackedHealthBars.add(entity);
            selectable.barDrop = barDropOf(entity);
        }
        const bar = selectable.healthBar;
        // It follows the picture as the vehicle turns, without a jump
        selectable.barDrop += Math.max(-2, Math.min(2, barDropOf(entity) - selectable.barDrop));
        bar.shownBelow = -barLiftOf(entity) - (bar.makesWay ?? 0);
        bar.position.set(transform.x, transform.y + bar.shownBelow);
        bar.alpha = barAlpha(pct);
        bar.visible = true;
        const fillColor = toPixi(getHealthBarColor(pct)).color;
        const owner = this.shapeCues ? entity.getComponent(UnitComponent) ?? entity.getComponent(BuildingComponent) : null;
        // What nobody owns, such as a wild animal, carries no side's mark (FW06)
        const entry = owner ? teamColorEntryOfSide(this.world, owner.playerId ?? owner.faction, owner.colorIndex ?? null) : null;
        // Most bars look the same from step to step, so they are only moved
        const look = `${pct}|${this.shownZoom}|${fillColor}|${entry?.shape}|${entry?.minimap}`;
        if (bar.look === look) return;
        bar.look = look;
        const { width: bw, height: bh, y: by, edge } = barBox(spec.hp, this.shownZoom);
        const bgBar = bar.children[0];
        const fillBar = bar.children[1];
        const shapeBadge = bar.children[2];
        if (bgBar) {
            bgBar.clear();
            bgBar.rect(-bw / 2 - edge, by - edge, bw + 2 * edge, bh + 2 * edge).fill({ color: 0x0b0d10, alpha: EDGE_ALPHA });
            bgBar.rect(-bw / 2, by, bw, bh).fill({ color: trackColor, alpha: 0.9 });
        }
        if (fillBar) {
            fillBar.clear();
            fillBar.rect(-bw / 2, by, bw * pct, bh).fill(brighter(fillColor));
        }
        if (shapeBadge) {
            if (entry) {
                this._drawShapeBadge(shapeBadge, entry.shape, entry.minimap, -bw / 2 - 5 * edge, by + bh / 2, 2.8 * edge, edge);
                shapeBadge.visible = true;
            } else {
                shapeBadge.clear();
                shapeBadge.visible = false;
            }
        }
    }

    /** Close soldiers show only the weakest's bar. Whom the player points at, and a player who wants all bars, get theirs. */
    _barsLeftOut(candidates) {
        if (this.healthBarMode === "always") return new Set();
        const soldiers = [];
        for (const { entity, transform, pct } of candidates) {
            const unit = entity.getComponent(UnitComponent);
            if (unit?.unitClass !== "infantry" || this.hoveredEntity === entity) continue;
            soldiers.push({ id: entity.id, side: unit.playerId ?? unit.faction, x: transform.x, y: transform.y, pct });
        }
        return hiddenInGroup(soldiers);
    }

    /** Bars that would lie on each other move apart, a little at a time so that none jumps. */
    _makeRoomForBars(shown) {
        const up = roomForBars(shown.map(({ entity, transform, spec }) => {
            const { width, height, y } = barBox(spec.hp, this.shownZoom);
            return { id: entity.id, x: transform.x, y: transform.y - barLiftOf(entity) + y, width, height };
        }));
        for (const { entity, transform } of shown) {
            const bar = entity.getComponent(SelectableComponent)?.healthBar;
            if (!bar) continue;
            const now = bar.makesWay ?? 0;
            const aim = up.get(entity.id) ?? 0;
            bar.makesWay = now + Math.max(-1, Math.min(1, aim - now));
            bar.shownBelow = -barLiftOf(entity) - bar.makesWay;
            bar.position.set(transform.x, transform.y + bar.shownBelow);
        }
    }

    /** Draw bars and rings again when the zoom has changed, also while the match is paused. */
    _followZoom() {
        const zoom = barZoom(this.camera?.scale);
        if (zoom === this.shownZoom) return;
        this.shownZoom = zoom;
        for (const entity of this.trackedHealthBars) {
            const health = entity.getComponent(HealthComponent);
            const selectable = entity.getComponent(SelectableComponent);
            const transform = entity.getComponent(TransformComponent);
            if (!health || !selectable || !transform) continue;
            this._ensureHealthBar(entity, selectable, transform, getSelectionShapeSpec(entity), Math.max(0, Math.min(1, health.getHealthPercentage())));
        }
        for (const entity of this.selectedEntities) {
            const ring = entity.getComponent(SelectableComponent)?.selectionBox;
            if (ring) this._drawSelectionShape(ring, getSelectionShapeSpec(entity), liftOf(entity));
        }
    }

    _removeHealthBar(entity) {
        const selectable = entity?.getComponent?.(SelectableComponent);
        if (selectable?.healthBar) {
            if (selectable.healthBar.parent) selectable.healthBar.parent.removeChild(selectable.healthBar);
            else this.selectionGraphics.removeChild(selectable.healthBar);
            selectable.healthBar = null;
        }
        this.trackedHealthBars.delete(entity);
    }

    /** A drop beside the health bar that fills as the crystal sickness grows. From far away a squad shares the sign of its sickest (UI97). */
    _updateSickSigns(sick) {
        const scale = this.camera?.scale || 1;
        const shown = scale <= SQUAD_SIGN_SCALE ? sickestOfEachSquad(sick) : sick;
        const kept = new Set();
        for (const { entity, transform, spec, part } of shown) {
            kept.add(entity);
            let sign = this.sickSigns.get(entity);
            if (!sign) {
                sign = new PIXI.Graphics();
                this.selectionGraphics.addChild(sign);
                this.sickSigns.set(entity, sign);
            }
            const level = Math.max(1, Math.ceil(part * 4));
            if (sign.level !== level) {
                sign.level = level;
                sign.clear();
                drawDrop(sign, 1).fill({ color: 0x0b0d10, alpha: 0.9 }).stroke({ width: 1, color: SICK_COLOR });
                drawDrop(sign, 0.35 + level * 0.12).fill({ color: SICK_COLOR });
            }
            sign.scale.set(scale < 1 ? Math.min(2, 1 / scale) : 1); // it stays as large on the screen
            const { width, height, y, edge } = barBox(spec.hp, this.shownZoom);
            sign.shownAside = width / 2 + 6 * edge;
            sign.shownBelow = y + height / 2 - barLiftOf(entity) - (entity.getComponent(SelectableComponent)?.healthBar?.makesWay ?? 0);
            sign.position.set(transform.x + sign.shownAside, transform.y + sign.shownBelow);
        }
        for (const [entity, sign] of [...this.sickSigns]) {
            if (kept.has(entity)) continue;
            sign.parent?.removeChild(sign);
            sign.destroy();
            this.sickSigns.delete(entity);
        }
    }

    /** A round hatch lid with only the vision slit open, over a tank under rifle fire (C26). */
    _hatchSign() {
        const sign = new PIXI.Container();
        const lid = new PIXI.Graphics();
        lid.roundRect(-10, -14, 20, 14, 3).fill({ color: 0x0f172a, alpha: 0.92 }).stroke({ width: 1.5, color: 0xf59e0b, alpha: 0.98 });
        lid.circle(0, -7, 4.8).fill({ color: 0xf59e0b, alpha: 0.98 });
        lid.rect(-3, -8, 6, 2).fill({ color: 0x0f172a, alpha: 1 });
        sign.addChild(lid);
        return sign;
    }

    _ensureHoldSign(entity, transform, spec, isHatch = false) {
        let sign = this.holdSigns.get(entity);
        if (sign && Boolean(sign.isHatch) !== isHatch) {
            this._removeHoldSign(entity);
            sign = null;
        }
        if (!sign && isHatch) {
            sign = this._hatchSign();
            sign.isHatch = true;
            this.selectionGraphics.addChild(sign);
            this.holdSigns.set(entity, sign);
        }
        if (!sign) {
            sign = new PIXI.Container();
            const bg = new PIXI.Graphics();
            const w = 34;
            const h = 12;
            const x0 = -w / 2;
            const y0 = -h;
            bg.roundRect(x0, y0, w, h, 3)
                .fill({ color: 0x0f172a, alpha: 0.92 })
                .stroke({ width: 1.5, color: 0xf59e0b, alpha: 0.98 });
            // Vector "HOLD" glyph strokes so it renders cleanly without font/canvas metrics.
            const g = 0xfef3c7;
            // H
            bg.rect(-12, -9.5, 1.4, 7).fill(g);
            bg.rect(-8.2, -9.5, 1.4, 7).fill(g);
            bg.rect(-12, -6.7, 5.2, 1.3).fill(g);
            // O
            bg.rect(-4.8, -9.5, 4.8, 1.3).fill(g);
            bg.rect(-4.8, -3.8, 4.8, 1.3).fill(g);
            bg.rect(-4.8, -9.5, 1.3, 7).fill(g);
            bg.rect(-1.3, -9.5, 1.3, 7).fill(g);
            // L
            bg.rect(2.2, -9.5, 1.4, 7).fill(g);
            bg.rect(2.2, -3.8, 4.4, 1.3).fill(g);
            // D
            bg.rect(8.6, -9.5, 1.4, 7).fill(g);
            bg.rect(8.6, -9.5, 3.6, 1.3).fill(g);
            bg.rect(8.6, -3.8, 3.6, 1.3).fill(g);
            bg.rect(11.6, -8.5, 1.3, 5).fill(g);
            // Small downward pointer
            bg.poly([-3, 0, 3, 0, 0, 3.5]).fill(0xf59e0b);
            sign.addChild(bg);
            this.holdSigns.set(entity, sign);
            this.selectionGraphics.addChild(sign);
        }
        const offsetY = (spec?.hp?.offsetY ?? -18) - 8;
        sign.shownBelow = offsetY - barLiftOf(entity);
        sign.position.set(transform.x, transform.y + sign.shownBelow);
        sign.visible = true;
    }

    _isSeen(entity) {
        return !this.playerFaction
            || typeof this.world?.canSeeEntity !== "function"
            || this.world.canSeeEntity(this.playerFaction, entity);
    }

    _removeHoldSign(entity) {
        const sign = this.holdSigns.get(entity);
        if (!sign) return;
        if (sign.parent) sign.parent.removeChild(sign);
        sign.destroy?.({ children: true });
        this.holdSigns.delete(entity);
    }

    _ensureRankBadge(entity, transform, spec, rank) {
        let badge = this.rankBadges.get(entity);
        if (!badge) {
            badge = new PIXI.Graphics();
            badge.label = "rank-pips";
            this.rankBadges.set(entity, badge);
            this.selectionGraphics.addChild(badge);
        }
        const rx = spec.rx || 18;
        const ry = Math.round((spec.ry || 12) * 0.76);
        if (badge.shownRank !== rank || badge.shownRx !== rx || badge.shownRy !== ry) {
            badge.clear();
            drawRankPips(badge, rx, ry, rank);
            badge.shownRank = rank;
            badge.shownRx = rx;
            badge.shownRy = ry;
        }
        badge.shownBelow = -liftOf(entity);
        badge.position.set(transform.x, transform.y + badge.shownBelow);
        badge.visible = true;
    }

    _removeRankBadge(entity) {
        const badge = this.rankBadges.get(entity);
        if (!badge) return;
        if (badge.parent) badge.parent.removeChild(badge);
        else if (this.selectionGraphics) this.selectionGraphics.removeChild(badge);
        badge.destroy?.();
        this.rankBadges.delete(entity);
    }

    /** Re-paint all selection rings, health bars, and DS22 team-shape badges immediately. */
    refreshVisuals() {
        if (this.isDestroyed) return;
        for (const entity of this.selectedEntities) {
            this.removeSelectionVisuals(entity);
            this.createSelectionVisuals(entity);
        }
        this.update(0);
    }

    getViewportWorldBounds() {
        if (!this.camera) return null;
        const scale = this.camera.scale || 1;
        const width = this.camera.screenWidth ? this.camera.screenWidth / scale : 0;
        const height = this.camera.screenHeight ? this.camera.screenHeight / scale : 0;
        if (width <= 0 || height <= 0) return null;
        return { x: this.camera.x || 0, y: this.camera.y || 0, width, height };
    }
    
    /**
     * Create the selection box graphic for box selection
     */
    createSelectionBox() {
        this.selectionBoxGraphic = new PIXI.Graphics();
        this.selectionBoxGraphic.visible = false;
        this.selectionGraphics.addChild(this.selectionBoxGraphic);
        this.formationPreviewGraphic = new PIXI.Graphics();
        this.formationPreviewGraphic.visible = false;
    }
    
    /**
     * Setup input event handlers
     */
    setupInputHandlers() {
        if (this.isDestroyed || !this.inputHandler) return;
        
        this.toolActive = false; // set while the mouse places a building or a line instead

        // Create bound handlers for proper cleanup
        const mousedownHandler = (event) => {
            if (this.isDestroyed) return;
            if (this.toolActive) {
                return;
            }
            if (event.button === 0) { // Left click
                this.handleLeftMouseDown(event);
            } else if (event.button === 2) { // Right click
                this.handleRightMouseDown(event);
            }
        };
        
        const mousemoveHandler = (event) => {
            if (this.isDestroyed || this.toolActive) return;
            this.handleMouseMove(event);
        };
        
        const mouseupHandler = (event) => {
            if (this.isDestroyed) return;
            if (event.button === 0) { // Left click release
                this.handleLeftMouseUp(event);
            } else if (event.button === 2) { // Right click / formation drag release
                this.handleRightMouseUp(event);
            }
        };
        
        const keydownHandler = (event) => {
            if (this.isDestroyed) return;
            this.handleKeyDown(event);
        };

        const touchgestureHandler = (action) => {
            if (this.isDestroyed) return;
            this.handleTouchGesture(action);
        };
        
        // Store handlers for cleanup
        this.eventHandlers.set("mousedown", mousedownHandler);
        this.eventHandlers.set("mousemove", mousemoveHandler);
        this.eventHandlers.set("mouseup", mouseupHandler);
        this.eventHandlers.set("keydown", keydownHandler);
        this.eventHandlers.set("touchgesture", touchgestureHandler);
        
        // Register event handlers
        this.inputHandler.on("mousedown", mousedownHandler);
        this.inputHandler.on("mousemove", mousemoveHandler);
        this.inputHandler.on("mouseup", mouseupHandler);
        this.inputHandler.on("keydown", keydownHandler);
        this.inputHandler.on("touchgesture", touchgestureHandler);
        
        log.debug("✅ SelectionSystem input handlers setup completed");
    }
    
    /**
     * Handle left mouse button down: click, Shift+click toggle, Ctrl+click toggle,
     * double-click by type, and start of drag box.
     */
    handleLeftMouseDown(event) {
        const worldPos = this.camera.screenToWorld(event.clientX, event.clientY, this.canvasElement);
        if (this.onPointPicked) {
            if (this.pointPickIsArea) {
                this.isPickingArea = this.isBoxSelecting = true;
                this.boxSelectStart = { x: event.clientX, y: event.clientY };
                this.boxSelectEnd = { ...this.boxSelectStart };
            } else this.pointPicked(worldPos, event);
            return;
        }
        if (this.commandsDisabled) return;
        if (!this.placeDown && !event.shiftKey && this.placeTool?.grab(worldPos)) {
            this.placeDown = event; // a flag of the way of picked units, or what stands under it (U84)
            return;
        }

        this.isBoxSelecting = true;
        this.boxSelectStart = { x: event.clientX, y: event.clientY };
        this.boxSelectEnd = { x: event.clientX, y: event.clientY };

        const clickedEntity = this.getEntityAtPosition(worldPos.x, worldPos.y, true);
        const now = Number.isFinite(event.timeStamp) && event.timeStamp > 0 ? event.timeStamp : this.nowFn();
        const isDoubleClick = Boolean(
            clickedEntity &&
            this.lastClick.entityId === clickedEntity.id &&
            (now - this.lastClick.time) <= this.doubleClickMs &&
            Math.hypot(event.clientX - this.lastClick.x, event.clientY - this.lastClick.y) <= this.doubleClickRadiusPx
        );

        if (isDoubleClick) {
            if (!this.selectTeamOf(clickedEntity, event.shiftKey)) this.selectSameType(clickedEntity, event.shiftKey);
            this.lastClick = { time: -Infinity, x: 0, y: 0, entityId: null };
        this.lastRightClick = { time: -Infinity, x: 0, y: 0, worldX: 0, worldY: 0 };
            return;
        }

        this.lastClick = {
            time: now,
            x: event.clientX,
            y: event.clientY,
            entityId: clickedEntity ? clickedEntity.id : null
        };

        if (!event.shiftKey && !event.ctrlKey) {
            this.clearSelection();
        }

        if (clickedEntity) {
            if (event.shiftKey || event.ctrlKey) {
                this.toggleEntitySelection(clickedEntity);
            } else {
                this.selectEntity(clickedEntity);
            }
        }
    }

    /**
     * The next left click calls `callback({ x, y }, { shiftKey })` instead of selecting. Right click or Escape cancels.
     * With `isArea` the player can also drag a rectangle, which adds `endX` and `endY` (U50).
     * With `isLasting` every click calls it, until `finishPick` or a cancel (U84).
     */
    pickPoint(callback, mode = null, { isArea = false, isLasting = false, task = null } = {}) {
        const defaults = defaultTaskCopyForMode(mode);
        const taskSpec = task || {};
        const token = this.matchTask.start({
            id: taskSpec.id ?? defaults.id,
            kind: taskSpec.kind ?? "pick",
            name: taskSpec.name ?? defaults.name,
            stepMouse: taskSpec.stepMouse ?? taskSpec.mouse ?? defaults.mouse,
            stepTouch: taskSpec.stepTouch ?? taskSpec.touch ?? defaults.touch,
            placesCount: taskSpec.placesCount ?? 0,
            cursorMode: mode,
            showDone: Boolean(taskSpec.showDone),
            doneDisabled: Boolean(taskSpec.doneDisabled),
            onDone: taskSpec.onDone ?? null,
            showUndo: Boolean(taskSpec.showUndo),
            onUndo: taskSpec.onUndo ?? null,
            meta: taskSpec.meta ?? null,
            onCancel: (reason) => {
                if (this._activePickToken === token) {
                    this._activePickToken = null;
                    this.onPointPicked = null;
                    this.pointPickMode = null;
                    this.pointPickIsArea = false;
                    if (this.isPickingArea) this.cancelDrags();
                }
                taskSpec.onCancel?.(reason);
            }
        });
        this._activePickToken = token;
        this.pointPickMode = mode;
        this.pointPickIsArea = Boolean(isArea);
        this.onPointPicked = (place, meta = {}) => {
            if (this._activePickToken === token && !isLasting) this.finishPick();
            callback(place, meta);
        };
        this.pointPickLasts = isLasting;
    }

    /** The task of `pickPoint` is done: clicks select again. */
    finishPick() {
        const token = this._activePickToken;
        this._activePickToken = null;
        this.onPointPicked = null;
        this.pointPickMode = null;
        this.pointPickIsArea = false;
        if (token) this.matchTask.complete(token);
    }

    /** The place was chosen: hand it over. Whoever asked can ask for another one. */
    pointPicked(place, { shiftKey = false } = {}) {
        const picked = this.onPointPicked;
        if (!this.pointPickLasts) {
            this.onPointPicked = null;
            this.pointPickMode = null;
            this.pointPickIsArea = false;
        }
        picked?.(place, { shiftKey: Boolean(shiftKey) });
    }

    /** The mouse was let go after choosing an area: a place, or a rectangle when it was dragged. */
    areaPicked(event) {
        const { isDrag } = computeDragBox(this.boxSelectStart, this.boxSelectEnd, DRAG_THRESHOLD_PX);
        const world = ({ x, y }) => this.camera.screenToWorld(x, y, this.canvasElement);
        const [start, end] = [world(this.boxSelectStart), world(this.boxSelectEnd)];
        this.cancelDrags();
        if (this.onPointPicked) this.pointPicked({ x: start.x, y: start.y, ...(isDrag ? { endX: end.x, endY: end.y } : {}) }, event);
    }

    /**
     * Handle left mouse button up: commit box selection when drag exceeds threshold.
     */
    handleLeftMouseUp(event) {
        if (this.placeDown) {
            const wasDragged = this.placeTool.drop();
            if (!wasDragged) this.handleLeftMouseDown(this.placeDown); // a click: it picks what stands there
            this.placeDown = null;
            if (wasDragged) return;
        }
        if (!this.isBoxSelecting) return;
        if (this.isPickingArea) {
            this.areaPicked(event);
            return;
        }

        const screenDrag = computeDragBox(this.boxSelectStart, this.boxSelectEnd, DRAG_THRESHOLD_PX);
        if (screenDrag.isDrag) {
            const worldStart = this.camera.screenToWorld(this.boxSelectStart.x, this.boxSelectStart.y, this.canvasElement);
            const worldEnd = this.camera.screenToWorld(this.boxSelectEnd.x, this.boxSelectEnd.y, this.canvasElement);
            const minX = Math.min(worldStart.x, worldEnd.x);
            const maxX = Math.max(worldStart.x, worldEnd.x);
            const minY = Math.min(worldStart.y, worldEnd.y);
            const maxY = Math.max(worldStart.y, worldEnd.y);
            this.selectEntitiesInBox(minX, minY, maxX, maxY, Boolean(event.shiftKey));
            this.lastClick = { time: -Infinity, x: 0, y: 0, entityId: null };
        this.lastRightClick = { time: -Infinity, x: 0, y: 0, worldX: 0, worldY: 0 };
        }

        this.isBoxSelecting = false;
        if (this.selectionBoxGraphic) this.selectionBoxGraphic.visible = false;
    }
    
    /**
     * Resolve what a right click at `worldPos` will do for the currently selected
     * entities. Shared by `handleRightMouseDown` and the DS07 cursor controller
     * so the cursor never promises something different from the click (UI13).
     */
    resolveRightClickOrder({
        worldPos,
        shiftKey = false,
        altKey = false,
        isExplored = null,
        isPassable = null,
        isTargetVisible = null,
        canHarvestAt = null,
        minWorldRadius = 0,
        nearestWins = false
    } = {}) {
        if (!worldPos || this.selectedEntities.size === 0) return null;
        const hasUnits = [...this.selectedEntities].some((entity) => entity?.active && entity.hasComponent?.(UnitComponent));
        if (!hasUnits) {
            const producers = selectedRallyProducers(this.selectedEntities, this.playerFaction);
            if (producers.length > 0) {
                const clear = producers.some((p) => isPointOnBuilding(p, worldPos, this.tileSize));
                return { kind: "rally", producers, clear };
            }
            return null;
        }
        if (typeof isExplored === "function" && !isExplored(worldPos)) {
            return { kind: shiftKey ? "waypoint" : "move", target: null, explored: false };
        }
        const rawTarget = this.getEntityAtPosition(worldPos.x, worldPos.y, false, { minWorldRadius, nearestWins });
        const target = rawTarget && (typeof isTargetVisible !== "function" || isTargetVisible(rawTarget))
            ? rawTarget
            : null;
        if (target && isEmptyCapturableBuilding(target)) {
            const engineerIds = [...this.selectedEntities].filter((entity) => isEngineerEntity(entity)).map((entity) => entity.id);
            if (engineerIds.length > 0) {
                return { kind: "capture", target, engineerIds };
            }
        }
        if (target && isMineEntity(target) && this.selectedEntities.size > 0) {
            const selectedArr = [...this.selectedEntities];
            const clearerIds = selectedArr
                .filter((entity) => isMineClearerUnit(entity) && areEnemies(entity, target))
                .map((entity) => entity.id);
            if (clearerIds.length > 0 && (typeof isTargetVisible === "function" ? isTargetVisible(target) : (this.world?.stealthSystem?.canSideSeeTarget?.(this.playerFaction, target) ?? true))) {
                return { kind: "clear_mine", target, clearerIds };
            }
        }
        if (target && target.hasComponent?.(BuildingComponent) && this.selectedEntities.size > 0) {
            const selectedArr = [...this.selectedEntities];
            const engineerIds = selectedArr.filter((entity) => isEngineerEntity(entity)).map((entity) => entity.id);
            if (engineerIds.length > 0 && engineerIds.length === selectedArr.length && isCapturableBuilding(target, selectedArr[0])) {
                return { kind: "capture", target, engineerIds };
            }
            const saboteurIds = selectedArr.filter((entity) => isSaboteurEntity(entity)).map((entity) => entity.id);
            if (saboteurIds.length > 0 && saboteurIds.length === selectedArr.length && isSabotageableBuilding(target, selectedArr[0], this.world)) {
                return { kind: "capture", target, engineerIds: saboteurIds };
            }
        }
        if (target && target.hasComponent?.(UnitComponent) && this.selectedEntities.size > 0) {
            const selectedArr = [...this.selectedEntities];
            const thiefIds = selectedArr.filter((entity) => isNalfVehicleThief(entity)).map((entity) => entity.id);
            if (thiefIds.length > 0 && thiefIds.length === selectedArr.length
                && selectedArr.some((entity) => canHijackEnemyVehicle(target, entity, { world: this.world }).ok)) {
                return { kind: "capture", target, engineerIds: thiefIds };
            }
        }
        if (target?.hasComponent?.(TransportComponent)) {
            const passengerIds = [...this.selectedEntities]
                .filter((entity) => canCarryUnit(target, entity))
                .map((entity) => entity.id);
            if (passengerIds.length > 0) {
                return { kind: "load_transport", target, passengerIds };
            }
        }
        // A helicopter with a hook is sent to one of the own vehicles (U23)
        const lifter = target && [...this.selectedEntities].filter((entity) => entity !== target
            && this.world?.airLiftSystem?.handles(entity) && canCarryUnit(entity, target, this.world.airLiftSystem.unitDefs, this.world)
            && isSlungLoad(entity.getComponent(TransportComponent), target, this.world.airLiftSystem.unitDefs))
            .sort((a, b) => a.id - b.id)[0];
        if (lifter) return { kind: "load_transport", target: lifter, passengerIds: [target.id] };
        const canSelectedCrush = target && [...this.selectedEntities].some((entity) => canCrushInfantry(entity, target, this.world));
        const hasArmedAttacker = target && [...this.selectedEntities].some((entity) => entity.hasComponent?.(CombatComponent) && areEnemies(entity, target, this.world));
        if (canSelectedCrush && (altKey || !hasArmedAttacker)) {
            return { kind: shiftKey ? "waypoint" : "move", target: null };
        }
        if (target && [...this.selectedEntities].some((entity) => areEnemies(entity, target))) {
            return { kind: "attack", target, hunt: false };
        }
        if (this.commandSystem && target && canHunt(this.world, this.playerFaction, target) && this.selectedHunters().length > 0) {
            return { kind: "attack", target, hunt: true };
        }
        // Goods trucks keep the town fed that they are sent to (GM47)
        const town = this.match && [...this.selectedEntities].some(canRunForTown)
            ? this.match.neutralTowns?.find(({ id }) => id === target?.getComponent?.(BuildingComponent)?.townId)
                ?? townAt(this.match, worldPos.x / this.tileSize, worldPos.y / this.tileSize)
            : null;
        if (town) return { kind: "supply_town", target: null, townId: town.id };
        const residue = this.world?.chemicalResidueSystem;
        if (!target && residue?.hasCrystalAt(worldPos.x, worldPos.y)) {
            const burnerIds = [...this.selectedEntities].filter((entity) => residue.burnsCrystal(entity)).map((entity) => entity.id);
            if (burnerIds.length > 0) return { kind: "burn", target: null, burnerIds };
        }
        const allInConvoy = shiftKey
            && this.selectedEntities.size > 0
            && [...this.selectedEntities].every((entity) => entity?.active && isInGroupOrder(entity, "convoy"));
        if (!allInConvoy && typeof canHarvestAt === "function" && canHarvestAt(worldPos, target)) {
            const harvestTarget = target && !this.selectedEntities.has(target) ? target : null;
            return { kind: "harvest", target: harvestTarget };
        }
        if (shiftKey) {
            return { kind: "waypoint", target: null };
        }
        if (typeof isPassable === "function" && !isPassable(worldPos)) {
            return { kind: "blocked", target: null };
        }
        return { kind: "move", target: null };
    }

    _setTouchBoxArmed(armed) {
        const next = Boolean(armed);
        if (this.touchBoxArmed === next) return;
        this.touchBoxArmed = next;
        this.onBoxArmedChange?.(next);
    }

    _touchMinWorldRadius() {
        const scale = Math.max(0.25, Number(this.camera?.scale) || 1);
        return 22 / scale;
    }

    _executeImmediateOrder(order, worldPos, { shiftKey = false, fast = false } = {}) {
        if (!order || order.kind === "blocked") return false;
        if (order.kind === "rally") {
            const entityIds = order.producers.map((entity) => entity.id);
            const rx = order.clear ? null : worldPos.x;
            const ry = order.clear ? null : worldPos.y;
            if (this.commandSystem) {
                this.commandSystem.enqueue(COMMAND_TYPES.SET_RALLY, { entityIds, x: rx, y: ry }, { tick: (this.world?.tick ?? 0) + 1 });
            } else {
                for (const producer of order.producers) {
                    const cmdComp = producer.getComponent(CommandComponent);
                    if (cmdComp) cmdComp.rallyPoint = order.clear ? null : { x: rx, y: ry };
                }
            }
            if (typeof this.onRallySet === "function") {
                this.onRallySet(order.clear ? null : { x: rx, y: ry }, order.producers);
            } else if (!order.clear) {
                this.showCommandMarker(worldPos.x, worldPos.y, "move");
            }
            return true;
        }
        if (order.kind === "clear_mine") {
            this.issueCommandToSelected("clear_mine", { entityIds: order.clearerIds, targetId: order.target.id }, shiftKey);
            this.showCommandMarker(worldPos.x, worldPos.y, "move");
            return true;
        }
        if (order.kind === "capture") {
            this.issueCommandToSelected("capture", { entityIds: order.engineerIds, targetId: order.target.id }, shiftKey);
            this.showCommandMarker(worldPos.x, worldPos.y, "move");
            return true;
        }
        if (order.kind === "supply_town") {
            this.orderTownRun(order.townId, worldPos, shiftKey);
            return true;
        }
        if (order.kind === "load_transport") {
            this.issueCommandToSelected("load_transport", { entityIds: order.passengerIds, targetId: order.target.id }, shiftKey);
            this.showCommandMarker(worldPos.x, worldPos.y, "move");
            return true;
        }
        if (order.kind === "burn" && this.commandSystem) {
            this.commandSystem.enqueue(
                COMMAND_TYPES.HARVEST,
                { entityIds: order.burnerIds, x: worldPos.x, y: worldPos.y, queued: Boolean(shiftKey) },
                { tick: (this.world?.tick ?? 0) + 1 }
            );
            this.showCommandMarker(worldPos.x, worldPos.y, "attack");
            return true;
        }
        if (order.kind === "attack") {
            if (order.hunt) {
                this.orderHunt(order.target, false, shiftKey);
            } else {
                this.issueCommandToSelected("attack", { targetId: order.target.id }, shiftKey);
            }
            this.showCommandMarker(worldPos.x, worldPos.y, "attack");
            return true;
        }
        if (order.kind === "harvest") {
            const payload = order.target?.id
                ? { targetId: order.target.id }
                : { x: worldPos.x, y: worldPos.y };
            this.issueCommandToSelected("harvest", payload, shiftKey);
            this.showCommandMarker(worldPos.x, worldPos.y, "move");
            return true;
        }
        if (order.kind === "move" || order.kind === "waypoint") {
            this.issueCommandToSelected("move", { x: worldPos.x, y: worldPos.y, ...(fast && { fast: true }) }, shiftKey);
            this.showCommandMarker(worldPos.x, worldPos.y, "move");
            return true;
        }
        return false;
    }

    /**
     * Handle normalised touch gestures from `InputHandler` (UI16 / DS30 §3).
     * Never clears selection on an empty-ground or blocked tap.
     */
    handleTouchGesture(action) {
        if (!action || this.isDestroyed || this.toolActive) return;
        const type = action.type;

        if (type === "cancel") {
            this.cancelDrags();
            this._setTouchBoxArmed(false);
            return;
        }
        if (type === "boxReady") return;

        if (type === "pinchPan") {
            this.cancelDrags();
            this._setTouchBoxArmed(false);
            const rect = this.canvasElement?.getBoundingClientRect?.() || { left: 0, top: 0 };
            this.camera?.pinchPan?.(
                action.scaleFactor,
                action.cx - (rect.left || 0),
                action.cy - (rect.top || 0),
                action.panDx,
                action.panDy
            );
            return;
        }

        if (type === "pan") {
            if (this.isPickingArea && this.pointPickMode === "formation" && this.isFormationDragging) {
                this.formationDragEnd = { x: action.x, y: action.y };
                this.updateFormationPreview();
                return;
            }
            if (this.isPickingArea && this.isBoxSelecting) {
                this.boxSelectEnd = { x: action.x, y: action.y };
                this.updateSelectionBox();
                return;
            }
            if (!this.pointPickIsArea) {
                this.camera?.panByScreenDelta?.(action.dx, action.dy);
            }
            return;
        }

        if (type === "flick") {
            if (!this.isPickingArea) {
                this.camera?.startFlick?.(action.vx, action.vy);
            }
            return;
        }

        if (type === "boxStart") {
            if (!this.camera) return;
            if (this.pointPickMode === "formation" && this.pointPickIsArea) {
                this.isPickingArea = true;
                this.isFormationDragging = true;
                this.formationDragStart = { x: action.x, y: action.y };
                this.formationDragEnd = { x: action.x, y: action.y };
                this.updateFormationPreview();
                return;
            }
            this.isPickingArea = Boolean(this.pointPickIsArea);
            this.isBoxSelecting = true;
            this.boxSelectStart = { x: action.x, y: action.y };
            this.boxSelectEnd = { x: action.x, y: action.y };
            this.updateSelectionBox();
            return;
        }

        if (type === "boxUpdate") {
            if (this.isPickingArea && this.pointPickMode === "formation" && this.isFormationDragging) {
                this.formationDragEnd = { x: action.endX, y: action.endY };
                this.updateFormationPreview();
                return;
            }
            if (this.isBoxSelecting) {
                this.boxSelectEnd = { x: action.endX, y: action.endY };
                this.updateSelectionBox();
            }
            return;
        }

        if (type === "boxEnd") {
            if (!this.camera) return;
            if (this.isPickingArea && this.pointPickMode === "formation" && this.isFormationDragging) {
                const start = this.camera.screenToWorld(action.startX, action.startY, this.canvasElement);
                const end = this.camera.screenToWorld(action.endX, action.endY, this.canvasElement);
                this.cancelDrags();
                this._setTouchBoxArmed(false);
                if (this.onPointPicked) {
                    this.pointPicked({ x: start.x, y: start.y, endX: end.x, endY: end.y }, {});
                }
                return;
            }
            if (this.isPickingArea) {
                this.boxSelectStart = { x: action.startX, y: action.startY };
                this.boxSelectEnd = { x: action.endX, y: action.endY };
                this.areaPicked({});
                this._setTouchBoxArmed(false);
                return;
            }
            if (this.isBoxSelecting) {
                this.boxSelectStart = { x: action.startX, y: action.startY };
                this.boxSelectEnd = { x: action.endX, y: action.endY };
                this.handleLeftMouseUp({});
                this._setTouchBoxArmed(false);
            }
            return;
        }

        if (type === "doubleTap") {
            if (this.commandsDisabled || !this.camera) return;
            const worldPos = this.camera.screenToWorld(action.x, action.y, this.canvasElement);
            const minWorldRadius = this._touchMinWorldRadius();
            const ownHit = this.getEntityAtPosition(worldPos.x, worldPos.y, true, { minWorldRadius, nearestWins: true });
            if (ownHit) {
                if (!this.selectTeamOf(ownHit, false)) this.selectSameType(ownHit, false);
            }
            return;
        }

        if (type === "tap") {
            if (!this.camera) return;
            const worldPos = this.camera.screenToWorld(action.x, action.y, this.canvasElement);
            if (action.fromBoxArmed && !this.onPointPicked) {
                this._setTouchBoxArmed(false);
                return;
            }
            if (this.onTouchTap?.(worldPos)) return;
            if (this.onPointPicked) {
                this._setTouchBoxArmed(false);
                this.pointPicked(worldPos, {});
                return;
            }
            if (this.commandsDisabled) return;

            const minWorldRadius = this._touchMinWorldRadius();
            const ownHit = this.getEntityAtPosition(worldPos.x, worldPos.y, true, { minWorldRadius, nearestWins: true });
            const selectedActive = [...this.selectedEntities].filter((entity) => entity?.active);
            const hasUnits = selectedActive.some((entity) => entity.hasComponent?.(UnitComponent));
            const hasProducers = !hasUnits && selectedRallyProducers(selectedActive, this.playerFaction).length > 0;

            if (!hasUnits && !hasProducers) {
                if (ownHit) this.selectOnly([ownHit]);
                return;
            }

            const visibility = typeof this.getOrderVisibility === "function" ? (this.getOrderVisibility() || {}) : {};
            const order = SelectionSystem.prototype.resolveRightClickOrder.call(this, {
                worldPos,
                minWorldRadius,
                nearestWins: true,
                ...visibility
            });

            if (hasUnits) {
                const isDirectTargetOrder = Boolean(
                    order && (
                        order.kind === "attack"
                        || order.kind === "capture"
                        || order.kind === "clear_mine"
                        || order.kind === "load_transport"
                        || order.kind === "burn"
                        || order.kind === "supply_town"
                        || (order.kind === "harvest" && order.target)
                    )
                );
                if (isDirectTargetOrder) {
                    SelectionSystem.prototype._executeImmediateOrder.call(this, order, worldPos);
                    return;
                }
                if (order?.kind === "harvest" && (!ownHit || this.selectedEntities.has(ownHit))) {
                    SelectionSystem.prototype._executeImmediateOrder.call(this, order, worldPos);
                    return;
                }
                if (ownHit) {
                    this.selectOnly([ownHit]);
                    return;
                }
                SelectionSystem.prototype._executeImmediateOrder.call(this, order, worldPos);
                return;
            }

            if (ownHit) {
                this.selectOnly([ownHit]);
                return;
            }
            if (order?.kind === "rally") {
                SelectionSystem.prototype._executeImmediateOrder.call(this, order, worldPos);
            }
        }
    }

    /**
     * Handle right mouse button down: immediate attack/hunt on target, or begin
     * click-move / right-drag oriented formation preview over ground (U04 / Q43).
     */
    handleRightMouseDown(event, camera = this.camera, canvas = this.canvasElement, visibility = {}) {
        if (this.onPointPicked || this.matchTask?.active) {
            if (this.matchTask?.active) {
                this.matchTask.stepBack();
            } else {
                this.onPointPicked = null; // changed their mind
                this.pointPickMode = null;
                this.pointPickIsArea = false;
                if (this.isPickingArea) this.cancelDrags();
            }
            return;
        }
        if (this.commandsDisabled) return;
        const worldPos = camera.screenToWorld(event.clientX, event.clientY, canvas);
        const mergedVisibility = {
            ...(typeof this.getOrderVisibility === "function" ? (this.getOrderVisibility() || {}) : {}),
            ...visibility
        };

        const order = SelectionSystem.prototype.resolveRightClickOrder.call(this, {
            worldPos,
            shiftKey: Boolean(event.shiftKey),
            altKey: Boolean(event.altKey),
            ...mergedVisibility
        });
        if (!order) return;
        if (
            order.kind === "rally"
            || order.kind === "clear_mine"
            || order.kind === "capture"
            || order.kind === "supply_town"
            || order.kind === "load_transport"
            || order.kind === "burn"
            || order.kind === "attack"
            || order.kind === "harvest"
        ) {
            SelectionSystem.prototype._executeImmediateOrder.call(this, order, worldPos, { shiftKey: Boolean(event.shiftKey) });
            return;
        }

        if (this.selectedEntities.size === 1) {
            const fast = typeof this.checkDoubleRightClick === "function"
                ? this.checkDoubleRightClick(event.clientX, event.clientY, worldPos)
                : false;
            SelectionSystem.prototype._executeImmediateOrder.call(this, order, worldPos, { shiftKey: Boolean(event.shiftKey), fast });
            return;
        }

        if (this.selectedEntities.size > 1) {
            this.isFormationDragging = true;
            this.formationDragStart = { x: event.clientX, y: event.clientY };
            this.formationDragEnd = { x: event.clientX, y: event.clientY };
            this.formationShiftQueued = Boolean(event.shiftKey);
            this.formationRightTime = typeof this.nowFn === "function" ? this.nowFn() : 0;
        }
    }

    /** Detect a quick second right-click on the same spot (U36: break cohesion and move at max speed). */
    checkDoubleRightClick(screenX, screenY, worldPos, nowOverride = null) {
        const now = Number.isFinite(nowOverride) ? nowOverride : (typeof this.nowFn === "function" ? this.nowFn() : 0);
        const windowMs = this.doubleClickMs ?? DEFAULT_DOUBLE_CLICK_MS;
        const prev = this.lastRightClick;
        const isFast = Boolean(
            prev
            && (now - prev.time) <= windowMs
            && (
                Math.hypot(screenX - prev.x, screenY - prev.y) <= 18
                || Math.hypot(worldPos.x - prev.worldX, worldPos.y - prev.worldY) <= 48
            )
        );
        this.lastRightClick = isFast
            ? { time: -Infinity, x: 0, y: 0, worldX: 0, worldY: 0 }
            : { time: now, x: screenX, y: screenY, worldX: worldPos.x, worldY: worldPos.y };
        return isFast;
    }

    /** Commit either a single click-move or a dragged oriented line formation (U04 / Q43). */
    handleRightMouseUp(event, camera = this.camera, canvas = this.canvasElement) {
        if (!this.isFormationDragging) return;
        const startScreen = this.formationDragStart;
        const endScreen = { x: event.clientX, y: event.clientY };
        const queued = Boolean(event.shiftKey || this.formationShiftQueued);
        const clickTime = this.formationRightTime;
        this.cancelFormationDrag();

        if (this.selectedEntities.size === 0) return;
        const startWorld = camera.screenToWorld(startScreen.x, startScreen.y, canvas);
        const dragDist = Math.hypot(endScreen.x - startScreen.x, endScreen.y - startScreen.y);

        if (dragDist >= FORMATION_DRAG_THRESHOLD_PX && this.selectedEntities.size > 1) {
            this.lastRightClick = { time: -Infinity, x: 0, y: 0, worldX: 0, worldY: 0 };
            const endWorld = camera.screenToWorld(endScreen.x, endScreen.y, canvas);
            this.issueCommandToSelected(
                "move",
                { x: startWorld.x, y: startWorld.y, endX: endWorld.x, endY: endWorld.y, formation: "line" },
                queued
            );
            this.showCommandMarker((startWorld.x + endWorld.x) / 2, (startWorld.y + endWorld.y) / 2, "move");
        } else {
            const fast = typeof this.checkDoubleRightClick === "function"
                ? this.checkDoubleRightClick(startScreen.x, startScreen.y, startWorld, clickTime)
                : false;
            this.issueCommandToSelected("move", { x: startWorld.x, y: startWorld.y, ...(fast && { fast: true }) }, queued);
            this.showCommandMarker(startWorld.x, startWorld.y, "move");
        }
    }

    /** Drop a selection box or a formation being drawn, without selecting or ordering anything. */
    cancelDrags() {
        this.placeTool?.letGo();
        this.placeDown = null;
        this.isBoxSelecting = this.isPickingArea = false;
        if (this.selectionBoxGraphic) this.selectionBoxGraphic.visible = false;
        this.cancelFormationDrag();
    }

    /** Cancel any active right-drag formation preview immediately (DS19 §1). */
    cancelFormationDrag() {
        this.isFormationDragging = false;
        this.formationShiftQueued = false;
        if (this.formationPreviewGraphic) {
            this.formationPreviewGraphic.clear();
            this.formationPreviewGraphic.visible = false;
            if (this.formationPreviewGraphic.parent) {
                this.formationPreviewGraphic.parent.removeChild(this.formationPreviewGraphic);
            }
        }
    }

    /** Render live DS12 preview rings & facing ticks during a right-drag formation. */
    updateFormationPreview() {
        if (!this.isFormationDragging || !this.formationPreviewGraphic) return;
        const dragDist = Math.hypot(
            this.formationDragEnd.x - this.formationDragStart.x,
            this.formationDragEnd.y - this.formationDragStart.y
        );
        if (dragDist < FORMATION_DRAG_THRESHOLD_PX || this.selectedEntities.size <= 1) {
            this.formationPreviewGraphic.clear();
            this.formationPreviewGraphic.visible = false;
            if (this.formationPreviewGraphic.parent) {
                this.formationPreviewGraphic.parent.removeChild(this.formationPreviewGraphic);
            }
            return;
        }
        const startWorld = this.camera.screenToWorld(this.formationDragStart.x, this.formationDragStart.y, this.canvasElement);
        const endWorld = this.camera.screenToWorld(this.formationDragEnd.x, this.formationDragEnd.y, this.canvasElement);
        const pathfinding = this.world?.systems?.find((s) => s.constructor?.name === "PathfindingSystem") ?? null;
        const units = [...this.selectedEntities].filter((e) => e.getComponent(MovementComponent)).map((entity) => {
            const t = entity.getComponent(TransformComponent);
            const m = entity.getComponent(MovementComponent);
            return {
                id: entity.id,
                entity,
                x: t ? t.x : 0,
                y: t ? t.y : 0,
                navWidth: pathfinding?.tileMap ? m.navWidth : 1,
                movementClass: m.movementClass || "tracked"
            };
        });
        if (units.length === 0) return;

        const layout = computeOrientedFormationSlots({
            units,
            targetX: startWorld.x,
            targetY: startWorld.y,
            dragEndX: endWorld.x,
            dragEndY: endWorld.y,
            formation: "line",
            defaultSpacing: pathfinding?.groupSpacing,
            tileMap: pathfinding?.tileMap ?? null
        });

        const g = this.formationPreviewGraphic;
        if (!g.parent && this.ringGraphics) {
            this.ringGraphics.addChild(g);
        }
        g.clear();
        const { color: ringColor } = toPixi(SIGNAL_COLORS["signal-move"]);
        g.moveTo(startWorld.x, startWorld.y).lineTo(endWorld.x, endWorld.y).stroke({ width: 1.5, color: ringColor, alpha: 0.45 });
        for (const slot of layout.slots) {
            g.ellipse(slot.x, slot.y, 13, 8).stroke({ width: 2, color: ringColor, alpha: 0.85 });
            if (slot.rank === 0) {
                g.moveTo(slot.x, slot.y)
                    .lineTo(slot.x + layout.forward.x * 16, slot.y + layout.forward.y * 16)
                    .stroke({ width: 2, color: ringColor, alpha: 0.9 });
            }
        }
        g.visible = true;
    }
    
    selectedHunters() {
        return [...this.selectedEntities].filter(isHunter);
    }

    /** Send the selected units with guns after an animal, and with `on` after the rest of its herd too. */
    orderHunt(target, on, queued = false) {
        const entityIds = this.selectedHunters().map((entity) => entity.id);
        this.commandSystem.enqueue(COMMAND_TYPES.ATTACK, { entityIds, targetId: target.id, hunt: on, queued }, { tick: this.world.tick + 1 });
    }

    /**
     * Handle mouse move
     */
    handleMouseMove(event) {
        const worldPos = this.camera.screenToWorld(event.clientX, event.clientY, this.canvasElement);
        
        // Update box selection or right-drag formation preview
        if (this.placeDown) this.placeTool.drag(worldPos);
        else if (this.isBoxSelecting) {
            this.boxSelectEnd = { x: event.clientX, y: event.clientY };
            this.updateSelectionBox();
        } else if (this.isFormationDragging) {
            this.formationDragEnd = { x: event.clientX, y: event.clientY };
            this.updateFormationPreview();
        } else {
            // Update hover state
            const hoveredEntity = this.getEntityAtPosition(worldPos.x, worldPos.y);
            this.updateHoverState(hoveredEntity, worldPos);
        }
    }
    
    /**
     * Escape, for a selection on its own. In a match GameScene reads every key (core/keyMap.js).
     */
    handleKeyDown(event) {
        // Escape - Cancel active drag/pick or clear selection
        if (event.key === "Escape" && !this.deferEscape) {
            if (!this.cancelActiveOperation()) this.clearSelection();
        }
    }
    
    /** Cancel any active formation drag or point pick; returns true if one was active. */
    cancelActiveOperation() {
        if (this.placeTool?.letGo()) {
            this.placeDown = null;
            return true;
        }
        if (this.isFormationDragging) {
            this.cancelFormationDrag();
            return true;
        }
        if (this.matchTask?.active) {
            this.matchTask.stepBack();
            return true;
        }
        if (this.onPointPicked) {
            this.onPointPicked = null;
            this.pointPickMode = null;
            this.pointPickIsArea = false;
            if (this.isPickingArea) this.cancelDrags();
            return true;
        }
        return false;
    }

    /**
     * Get entity at world position using deterministic priority & distance hit testing.
     */
    getEntityAtPosition(x, y, requireOwn = false, { minWorldRadius = 0, nearestWins = false } = {}) {
        const start = this.world?.simTimeMs ?? 0;
        this.performanceStats.spatialQueries++;
        const hit = hitTestPoint(this.entities, x, y, {
            playerFaction: this.playerFaction,
            requireOwn,
            accept: this.isShown,
            minWorldRadius,
            nearestWins
        });
        const elapsed = (this.world?.simTimeMs ?? 0) - start;
        this.performanceStats.lastSelectionTime = elapsed;
        this.performanceStats.averageSelectionTime =
            (this.performanceStats.averageSelectionTime * 0.9) + (elapsed * 0.1);
        this.performanceStats.entityCount = this.entities.size;
        return hit;
    }

    /**
     * Select own entities within a world-space box (prefers units over buildings).
     */
    selectEntitiesInBox(minX, minY, maxX, maxY, addToSelection = false) {
        if (!addToSelection) {
            this.clearSelection();
        }
        const matches = hitTestBox(this.entities, minX, minY, maxX, maxY, {
            playerFaction: this.playerFaction,
            ownOnly: true,
            preferUnitsOverBuildings: true
        });
        for (const entity of matches) {
            this.selectEntity(entity);
        }
        return matches;
    }

    /** Everybody of a team who is out on the map (U49). */
    selectTeam(teamId, addToSelection = false) {
        if (!addToSelection) this.clearSelection();
        const members = [...this.entities].filter((entity) => entity.active && entity.getComponent(UnitComponent)?.teamId === teamId && isOwnSelectable(entity, this.playerFaction));
        for (const entity of members) this.selectEntity(entity);
        return members;
    }

    /** Double-click on a member: its team, or null for a unit without one. */
    selectTeamOf(entity, addToSelection = false) {
        const teamId = entity.getComponent(UnitComponent)?.teamId ?? null;
        return teamId === null || !isOwnSelectable(entity, this.playerFaction) ? null : this.selectTeam(teamId, addToSelection);
    }

    /**
     * Double-click selection: select all own entities sharing `referenceEntity`'s
     * type inside the current camera viewport (or everywhere if no viewport).
     */
    selectSameType(referenceEntity, addToSelection = false) {
        if (!referenceEntity) return [];
        if (!addToSelection) {
            this.clearSelection();
        }
        const matches = selectSameTypeInViewport(
            this.entities,
            referenceEntity,
            this.getViewportWorldBounds(),
            { playerFaction: this.playerFaction }
        );
        for (const entity of matches) {
            this.selectEntity(entity);
        }
        return matches;
    }
    
    /**
     * Select a single entity
     */
    selectEntity(entity) {
        const selectable = entity.getComponent(SelectableComponent);
        if (selectable && !selectable.isSelected) {
            selectable.select();
            this.selectedEntities.add(entity);
            this.createSelectionVisuals(entity);
        }
    }
    
    /**
     * Deselect a single entity
     */
    deselectEntity(entity) {
        const selectable = entity.getComponent(SelectableComponent);
        if (selectable && selectable.isSelected) {
            selectable.deselect();
            this.selectedEntities.delete(entity);
            this.removeSelectionVisuals(entity);
        }
    }
    
    /**
     * Toggle entity selection
     */
    toggleEntitySelection(entity) {
        const selectable = entity.getComponent(SelectableComponent);
        if (selectable) {
            if (selectable.isSelected) {
                this.deselectEntity(entity);
            } else {
                this.selectEntity(entity);
            }
        }
    }
    
    /**
     * Clear all selections
     */
    clearSelection() {
        this.cancelFormationDrag();
        for (const entity of this.selectedEntities) {
            const selectable = entity.getComponent(SelectableComponent);
            if (selectable) {
                selectable.deselect();
                this.removeSelectionVisuals(entity);
            }
        }
        this.selectedEntities.clear();
    }
    
    /** The player's units that can take orders to move, oldest first: no buildings, and no mine that has unpacked. */
    ownUnits() {
        return [...this.entities]
            .filter((entity) => isOwnSelectable(entity, this.playerFaction) && !isBuildingEntity(entity) && !entity.getComponent(MobileMineComponent)?.unpacked)
            .sort((a, b) => a.id - b.id);
    }

    selectOnly(entities) {
        this.clearSelection();
        for (const entity of entities) this.selectEntity(entity);
        return entities;
    }

    /** All own units on the screen. When those are picked already, or there are none, all on the map. */
    selectAllUnits() {
        const units = this.ownUnits();
        const view = this.getViewportWorldBounds();
        const seen = units.filter((entity) => {
            const { x, y } = entity.getComponent(TransformComponent);
            const shownY = y - liftOf(entity);
            return !view || (x >= view.x && x <= view.x + view.width && shownY >= view.y && shownY <= view.y + view.height);
        });
        const again = seen.length === this.selectedEntities.size && seen.every((entity) => this.selectedEntities.has(entity));
        return this.selectOnly(again ? units : seen);
    }

    /** Every own unit with a gun (excludes empty unmodified civilian-bodied vehicles). */
    selectArmy() {
        return this.selectOnly(this.ownUnits().filter((entity) => isHunter(entity) && countsAsArmyUnit(entity)));
    }

    /**
     * Keep only one type of what is picked, and with every call the next one.
     * After the last type the whole group comes back.
     */
    selectNextType(step = 1) {
        const picked = [...this.selectedEntities];
        const stillCycling = this.typeCycle && picked.length > 0
            && picked.length === this.typeCycle.shown.length && this.typeCycle.shown.every((entity) => this.selectedEntities.has(entity));
        if (!stillCycling) this.typeCycle = { group: picked, index: -1, shown: picked };
        const group = this.typeCycle.group.filter((entity) => isOwnSelectable(entity, this.playerFaction));
        const types = [...new Set(group.sort((a, b) => a.id - b.id).map(getEntityTypeKey))];
        if (types.length < 2) return picked;
        const turns = types.length + 1; // -1 is the whole group
        const index = ((this.typeCycle.index + 1 + step + turns) % turns) - 1;
        const shown = index < 0 ? group : group.filter((entity) => getEntityTypeKey(entity) === types[index]);
        this.selectOnly(shown);
        this.typeCycle = { group, index, shown };
        return shown;
    }

    /**
     * Create DS11 selection visuals (ground ellipse or building corner brackets + health bar).
     */
    createSelectionVisuals(entity) {
        const selectable = entity.getComponent(SelectableComponent);
        const transform = entity.getComponent(TransformComponent);
        if (!selectable || !transform) return;

        const spec = getSelectionShapeSpec(entity);
        const selectionBox = new PIXI.Graphics();
        this._drawSelectionShape(selectionBox, spec, liftOf(entity));
        selectionBox.position.set(transform.x, transform.y);
        selectable.selectionBox = selectionBox;
        (spec.kind === "ellipse" ? this.ringGraphics : this.selectionGraphics).addChild(selectionBox);

        const health = entity.getComponent(HealthComponent);
        if (health) {
            const pct = Math.max(0, Math.min(1, health.getHealthPercentage()));
            if (this.isShown(entity) && shouldShowHealthBar(this.healthBarMode, { selected: true, hovered: this.hoveredEntity === entity, pct })) {
                this._ensureHealthBar(entity, selectable, transform, spec, pct);
            } else {
                this._removeHealthBar(entity);
            }
        }
    }

    /** Ring on the ground or corner brackets, with an edge of 1 px. Zoomed out, lines keep their width on the screen. */
    _drawSelectionShape(selectionBox, spec, lift = 0) {
        selectionBox.clear();
        const { color: ringColor } = toPixi(spec.color);
        const edge = 1 / this.shownZoom;
        if (spec.kind === "brackets") {
            const hw = spec.width / 2;
            const hh = spec.height / 2;
            const a = spec.arm;
            const drawBrackets = (lineW, col, alpha) => {
                selectionBox.moveTo(-hw, -hh + a).lineTo(-hw, -hh).lineTo(-hw + a, -hh);
                selectionBox.moveTo(hw - a, -hh).lineTo(hw, -hh).lineTo(hw, -hh + a);
                selectionBox.moveTo(-hw, hh - a).lineTo(-hw, hh).lineTo(-hw + a, hh);
                selectionBox.moveTo(hw - a, hh).lineTo(hw, hh).lineTo(hw, hh - a);
                selectionBox.stroke({ width: lineW, color: col, alpha });
            };
            drawBrackets((spec.strokeWidth + 2) * edge, 0x0b0d10, EDGE_ALPHA);
            drawBrackets(spec.strokeWidth * edge, ringColor, spec.alpha);
        } else {
            this.drawRing(selectionBox, spec, lift);
        }
    }

    /** The ring lies on the ground. A dashed line leads from it up to an aircraft that is `lift` px high (DS11). */
    drawRing(ring, spec, lift = 0) {
        const { color } = toPixi(spec.color);
        const edge = 1 / this.shownZoom;
        for (const [width, tint, alpha] of [[(spec.strokeWidth + 2) * edge, 0x0b0d10, EDGE_ALPHA], [spec.strokeWidth * edge, color, spec.alpha]]) {
            ring.ellipse(0, 0, spec.rx, spec.ry).stroke({ width, color: tint, alpha });
            if (lift < LINK_FROM_PX) continue;
            for (let y = 0; y < lift; y += LINK_DASH_PX * 2) ring.moveTo(0, -y).lineTo(0, -Math.min(lift, y + LINK_DASH_PX));
            ring.stroke({ width, color: tint, alpha: alpha * 0.7 });
        }
        ring.shownLift = lift;
    }

    /**
     * Remove selection visuals for an entity
     */
    removeSelectionVisuals(entity) {
        const selectable = entity.getComponent(SelectableComponent);
        if (!selectable) return;
        
        if (selectable.selectionBox) {
            selectable.selectionBox.removeFromParent();
            selectable.selectionBox = null;
        }
        
        this._removeHealthBar(entity);
    }
    
    /**
     * Update hover state
     */
    updateHoverState(entity, worldPos = null) {
        // Clear previous hover
        if (this.hoveredEntity && this.hoveredEntity !== entity) {
            const selectable = this.hoveredEntity.getComponent(SelectableComponent);
            if (selectable) {
                selectable.isHovered = false;
            }
        }
        
        // Set new hover
        this.hoveredEntity = entity;
        if (entity) {
            const selectable = entity.getComponent(SelectableComponent);
            if (selectable) {
                selectable.isHovered = true;
            }
        }
        if (this.canvasElement) {
            this.canvasElement.title = entity ? formatEntityAccuracyTooltip(entity, this.tileSize) : (worldPos && this.groundHint?.(worldPos)) || "";
        }
    }
    
    /**
     * Update selection box visual
     */
    updateSelectionBox() {
        if (!this.isBoxSelecting || !this.selectionBoxGraphic) return;
        
        // Convert screen coordinates to world coordinates
        const worldStart = this.camera.screenToWorld(this.boxSelectStart.x, this.boxSelectStart.y, this.canvasElement);
        const worldEnd = this.camera.screenToWorld(this.boxSelectEnd.x, this.boxSelectEnd.y, this.canvasElement);
        
        const minX = Math.min(worldStart.x, worldEnd.x);
        const minY = Math.min(worldStart.y, worldEnd.y);
        const width = Math.abs(worldEnd.x - worldStart.x);
        const height = Math.abs(worldEnd.y - worldStart.y);
        
        this.selectionBoxGraphic.clear();
        this.selectionBoxGraphic.rect(minX, minY, width, height).fill({ color: 0xf8fafc, alpha: 0.12 }).stroke({ width: 1.5, color: 0xf8fafc, alpha: 0.9 });
        this.selectionBoxGraphic.visible = true;
    }
    
    /** Say once per match that the selected guns can't hurt what they are sent against. */
    warnIfUseless(targetId) {
        const target = targetId != null ? this.world?.getEntityById?.(targetId) : null;
        if (!target || this.saidUseless || !this.onNotice) return;
        const armed = [...this.selectedEntities].filter((entity) => entity.getComponent(CombatComponent)?.weapon);
        if (armed.length === 0 || armed.some((entity) => hitOn(entity.getComponent(CombatComponent), target, 1, entity) > 0)) return;
        this.saidUseless = true;
        this.onNotice(armed.some((entity) => canAffect(entity.getComponent(CombatComponent), target, entity))
            ? "Bullets can't get through a tank's armour. They only make the crew close the hatches. Use launchers, grenades or mines."
            : "These units can't hurt that target.");
    }

    /** The goods trucks of the selection keep this town fed, and everybody else drives there. */
    orderTownRun(townId, { x, y }, queued = false) {
        if (this.commandsDisabled || !this.commandSystem) return;
        const entities = [...this.selectedEntities].filter((entity) => entity?.active && entity.hasComponent(UnitComponent));
        const idsOf = (list) => list.map(({ id }) => id);
        const others = idsOf(entities.filter((entity) => !canRunForTown(entity)));
        const tick = (this.world?.tick ?? 0) + 1;
        this.commandSystem.enqueue(COMMAND_TYPES.SUPPLY_TOWN, { entityIds: idsOf(entities.filter(canRunForTown)), townId }, { tick });
        if (others.length > 0) this.commandSystem.enqueue(COMMAND_TYPES.MOVE, { entityIds: others, x, y, queued }, { tick });
        this.showCommandMarker(x, y, "move");
    }

    /**
     * Issue command to selected units
     */
    issueCommandToSelected(command, target, queued = false) {
        if (this.commandsDisabled) return;
        // Route player orders through the deterministic command queue when wired (E03)
        if (this.commandSystem && this.selectedEntities.size > 0) {
            const entityIds = Array.from(this.selectedEntities).map((entity) => entity.id);
            const tick = (this.world?.tick ?? 0) + 1;
            if (command === "clear_mine" && target?.targetId) {
                const clearerIds = Array.isArray(target.entityIds) && target.entityIds.length > 0
                    ? target.entityIds
                    : entityIds;
                if (clearerIds.length > 0) {
                    this.commandSystem.enqueue(COMMAND_TYPES.CLEAR_MINE, { entityIds: clearerIds, targetId: target.targetId, queued }, { tick });
                }
                return;
            }
            if (command === "capture" && target?.targetId) {
                const captureIds = Array.isArray(target.entityIds) && target.entityIds.length > 0
                    ? target.entityIds
                    : Array.from(this.selectedEntities).filter((entity) => isEngineerEntity(entity)).map((entity) => entity.id);
                if (captureIds.length > 0) {
                    this.commandSystem.enqueue(COMMAND_TYPES.CAPTURE, { entityIds: captureIds, targetId: target.targetId, queued }, { tick });
                }
                return;
            }
            if (command === "harvest" && target) {
                const payload = { entityIds, queued };
                if (target.targetId) {
                    payload.targetId = target.targetId;
                } else if (Number.isFinite(target.x) && Number.isFinite(target.y)) {
                    payload.x = target.x;
                    payload.y = target.y;
                } else {
                    return;
                }
                this.commandSystem.enqueue(COMMAND_TYPES.HARVEST, payload, { tick });
                return;
            }
            if (command === "load_transport" && target?.targetId) {
                const loadIds = Array.isArray(target.entityIds) && target.entityIds.length > 0
                    ? target.entityIds
                    : entityIds;
                if (loadIds.length > 0) {
                    this.commandSystem.enqueue(COMMAND_TYPES.LOAD_TRANSPORT, { entityIds: loadIds, targetId: target.targetId, queued }, { tick });
                }
                return;
            }
            if (command === "unload_transport") {
                const payload = { entityIds, queued };
                if (Number.isFinite(target?.x) && Number.isFinite(target?.y)) {
                    payload.x = target.x;
                    payload.y = target.y;
                }
                this.commandSystem.enqueue(COMMAND_TYPES.UNLOAD_TRANSPORT, payload, { tick });
                return;
            }
            // Shift adds a place to the way of a convoy too (U50)
            const inConvoy = command === "move" && target && queued && !Number.isFinite(target.endX)
                ? Array.from(this.selectedEntities).filter((entity) => entity.active && isInGroupOrder(entity, "convoy")) : [];
            if (inConvoy.length > 0 && inConvoy.length === this.selectedEntities.size) {
                this.commandSystem.enqueue(COMMAND_TYPES.CONVOY, { entityIds, x: target.x, y: target.y, queued }, { tick });
                return;
            }
            if (command === "move" && target) {
                const payload = { entityIds, x: target.x, y: target.y, queued };
                if (Number.isFinite(target.endX) && Number.isFinite(target.endY)) {
                    payload.endX = target.endX;
                    payload.endY = target.endY;
                }
                if (target.formation) payload.formation = target.formation;
                if (target.fast) payload.fast = true;
                this.commandSystem.enqueue(COMMAND_TYPES.MOVE, payload, { tick });
                return;
            }
            if (command === "attack" && target) {
                this.warnIfUseless(target.targetId);
                this.commandSystem.enqueue(COMMAND_TYPES.ATTACK, { entityIds, ...target, queued }, { tick });
                return;
            }
            if (command === "deploy") {
                // Only what can unpack: the rest of the group keeps its orders
                const deployable = Array.from(this.selectedEntities).filter(canTakeDeployOrder).map((entity) => entity.id);
                if (deployable.length > 0) this.commandSystem.enqueue(COMMAND_TYPES.DEPLOY, { entityIds: deployable }, { tick });
                return;
            }
            if (command === "refuel") {
                this.commandSystem.enqueue(COMMAND_TYPES.REFUEL, { entityIds }, { tick });
                return;
            }
            if (command === "stop") {
                this.commandSystem.enqueue(COMMAND_TYPES.STOP, { entityIds }, { tick });
                return;
            }
        }

        // Check if we have a pathfinding system for group movement
        const pathfindingSystem = this.world.systems.find(s => s.constructor.name === "PathfindingSystem");
        
        if (command === "move" && target) {
            // Use group movement if available and multiple units selected
            if (pathfindingSystem && this.selectedEntities.size > 1) {
                const entitiesArray = Array.from(this.selectedEntities);
                pathfindingSystem.calculateGroupMovement(entitiesArray, target.x, target.y, {
                    endX: target.endX,
                    endY: target.endY,
                    formation: target.formation,
                    queued,
                    fast: Boolean(target.fast)
                });
            } else {
                // Individual movement for single unit or no pathfinding
                for (const entity of this.selectedEntities) {
                    const commandComp = entity.getComponent(CommandComponent);
                    const movement = entity.getComponent(MovementComponent);
                    
                    if (movement) {
                        movement.setTarget(target.x, target.y);
                        if (commandComp) {
                            commandComp.issueCommand("move", target, queued);
                        }
                    }
                }
            }
        }
    }
    
    /**
     * Show command marker effect
     */
    showCommandMarker(x, y, type) {
        const marker = new PIXI.Graphics();
        marker.circle(0, 0, 10).stroke({ width: 2, color: type === "move" ? 0x00ff00 : 0xff0000 });
        marker.position.set(x, y);
        marker.alpha = 1;
        
        this.selectionGraphics.addChild(marker);
        
        // Animate and remove
        let animFrame = 0;
        const animate = () => {
            animFrame++;
            marker.scale.set(1 + animFrame * 0.05);
            marker.alpha = 1 - animFrame * 0.05;
            
            if (animFrame < 20) {
                requestAnimationFrame(animate);
            } else {
                this.selectionGraphics.removeChild(marker);
            }
        };
        animate();
    }
    
    /**
     * Create control group
     */
    createControlGroup(groupNumber, { add = false } = {}) {
        if (!add) {
            for (const entity of this.controlGroup(groupNumber)) entity.getComponent(SelectableComponent).selectionGroup = null;
        }
        for (const entity of this.selectedEntities) {
            const selectable = entity.getComponent(SelectableComponent);
            if (selectable) {
                selectable.selectionGroup = groupNumber;
            }
        }
        log.debug(`Created control group ${groupNumber} with ${this.selectedEntities.size} units`);
    }
    
    controlGroup(groupNumber) {
        return [...this.entities].filter((entity) => entity.active && entity.getComponent(SelectableComponent)?.selectionGroup === groupNumber);
    }

    /**
     * Select control group
     */
    selectControlGroup(groupNumber) {
        return this.selectOnly(this.controlGroup(groupNumber));
    }
    
    /**
     * Called when entity is added to system
     */
    onEntityAdded(entity) {
        // Entity added to system
    }
    
    /**
     * Called when entity is removed from system
     */
    onEntityRemoved(entity) {
        // Clean up if this entity was selected
        if (this.selectedEntities.has(entity)) {
            this.deselectEntity(entity);
        } else {
            this._removeHealthBar(entity);
        }
        this._removeHoldSign(entity);
        this._removeRankBadge(entity);
    }

    /**
     * Update selection visuals positions and health bar visibility (UI29).
     */
    update(deltaTime) {
        if (this.isDestroyed) return;

        // Update visual positions for selected entities
        for (const entity of this.selectedEntities) {
            const selectable = entity.getComponent(SelectableComponent);
            const transform = entity.getComponent(TransformComponent);

            if (selectable && transform) {
                if (selectable.selectionBox) {
                    selectable.selectionBox.position.set(transform.x, transform.y);
                    const lift = liftOf(entity);
                    if (lift !== (selectable.selectionBox.shownLift ?? 0)) {
                        selectable.selectionBox.clear();
                        this.drawRing(selectable.selectionBox, getSelectionShapeSpec(entity), lift);
                    }
                }
            }
        }

        // Show/hide/update health bars, Hold signs, and DS11 veterancy rank pips across world entities
        const entities = this.world?.entities || [];
        const simTimeMs = this.world?.simTimeMs ?? 0;
        const seen = new Set();
        const seenHold = new Set();
        const seenRanks = new Set();
        const sick = [];
        const withBar = [];
        for (const entity of entities) {
            if (!entity || entity.destroyed || entity.active === false) continue;
            const health = entity.getComponent(HealthComponent);
            const transform = entity.getComponent(TransformComponent);
            const selectable = entity.getComponent(SelectableComponent);
            if (!health || !transform || !selectable) continue;
            const spec = getSelectionShapeSpec(entity);
            const pct = Math.max(0, Math.min(1, health.getHealthPercentage()));
            const isShown = this.isShown(entity);
            const show = isShown && !health.isDead && shouldShowHealthBar(this.healthBarMode, {
                selected: this.selectedEntities.has(entity),
                hovered: this.hoveredEntity === entity,
                pct
            });
            if (show) withBar.push({ entity, selectable, transform, spec, pct });
            const part = isShown ? sicknessOf(health) : 0;
            if (part > 0 && entity.getComponent(UnitComponent)?.embarkedInId == null) sick.push({ entity, transform, spec, part });
            if (isShown && hasHoldSign(entity, simTimeMs)) {
                seenHold.add(entity);
                this._ensureHoldSign(entity, transform, spec);
            } else if (!health.isDead && areHatchesClosed(entity, simTimeMs) && this._isSeen(entity)) {
                seenHold.add(entity);
                this._ensureHoldSign(entity, transform, spec, true);
            }

            if (!health.isDead && entity.hasComponent?.(UnitComponent)) {
                const rank = getEntityVeterancyRank(entity);
                if (rank >= 1 && this._isSeen(entity)) {
                    seenRanks.add(entity);
                    this._ensureRankBadge(entity, transform, spec, rank);
                } else if (this.rankBadges.has(entity)) {
                    this._removeRankBadge(entity);
                }
            }
        }
        const leftOut = this._barsLeftOut(withBar);
        const shownBars = withBar.filter(({ entity }) => !leftOut.has(entity.id));
        for (const { entity, selectable, transform, spec, pct } of shownBars) {
            seen.add(entity);
            this._ensureHealthBar(entity, selectable, transform, spec, pct);
        }
        this._updateSickSigns(sick);
        for (const entity of [...this.trackedHealthBars]) {
            if (!seen.has(entity)) this._removeHealthBar(entity);
        }
        this._makeRoomForBars(shownBars);
        for (const entity of [...this.holdSigns.keys()]) {
            if (!seenHold.has(entity)) this._removeHoldSign(entity);
        }
        for (const entity of [...this.rankBadges.keys()]) {
            if (!seenRanks.has(entity)) this._removeRankBadge(entity);
        }
    }
    
    /**
     * Clean up all event listeners and resources
     */
    /** Rings, bars and signs glide along with the units, and don't jump from step to step. */
    render(interpolation = 1) {
        super.render();
        if (this.isDestroyed) return;
        this._followZoom();
        const move = (graphic, entity) => {
            const transform = entity.getComponent(TransformComponent);
            if (!graphic || !transform) return;
            const { x, y } = transform.getInterpolated(interpolation);
            graphic.position.set(x + (graphic.shownAside ?? 0), y + (graphic.shownBelow ?? 0));
        };
        for (const entity of this.selectedEntities) move(entity.getComponent(SelectableComponent)?.selectionBox, entity);
        for (const entity of this.trackedHealthBars) move(entity.getComponent(SelectableComponent)?.healthBar, entity);
        for (const [entity, sign] of this.holdSigns) move(sign, entity);
        for (const [entity, sign] of this.sickSigns) move(sign, entity);
        for (const [entity, badge] of this.rankBadges) move(badge, entity);
    }

    destroy() {
        if (this.isDestroyed) {
            log.warn("SelectionSystem already destroyed");
            return;
        }
        
        log.debug("🗑️ Destroying SelectionSystem...");
        
        this.isDestroyed = true;
        
        // Remove all input event handlers
        if (this.inputHandler && this.inputHandler.isAlive()) {
            for (const [eventType, handler] of this.eventHandlers) {
                try {
                    this.inputHandler.off(eventType, handler);
                } catch (error) {
                    log.warn(`Failed to remove ${eventType} handler:`, error);
                }
            }
        }
        
        // Clear event handlers
        this.eventHandlers.clear();
        
        // Clear all selections and any floating health bars or rank badges
        this.clearSelection();
        for (const entity of [...this.trackedHealthBars]) {
            this._removeHealthBar(entity);
        }
        for (const entity of [...this.holdSigns.keys()]) {
            this._removeHoldSign(entity);
        }
        this._updateSickSigns([]);
        for (const entity of [...this.rankBadges.keys()]) {
            this._removeRankBadge(entity);
        }
        
        // Clean up graphics
        this.cancelFormationDrag();
        if (this.formationPreviewGraphic) {
            this.formationPreviewGraphic.destroy();
            this.formationPreviewGraphic = null;
        }
        if (this.ringGraphics !== this.selectionGraphics) this.ringGraphics.destroy({ children: true });
        this.ringGraphics = null;
        if (this.selectionGraphics) {
            this.selectionGraphics.destroy({ children: true });
            if (this.stage && this.stage.children.includes(this.selectionGraphics)) {
                this.stage.removeChild(this.selectionGraphics);
            }
        }
        
        // Clear references
        this.selectedEntities.clear();
        this.inputHandler = null;
        this.camera = null;
        this.stage = null;
        this.selectionGraphics = null;
        this.selectionBoxGraphic = null;
        this.hoveredEntity = null;
        this.groundHint = null;
        
        log.debug("✅ SelectionSystem destroyed successfully");
    }
    
    /**
     * Check if SelectionSystem is destroyed
     */
    isAlive() {
        return !this.isDestroyed;
    }
    
    /**
     * Get performance statistics (replaces OptimizedSelectionSystem stats API).
     */
    getPerformanceStats() {
        return {
            ...this.performanceStats,
            selectedEntities: this.selectedEntities.size
        };
    }

    /**
     * Get event listener statistics for debugging
     */
    getListenerStats() {
        return {
            eventHandlers: this.eventHandlers.size,
            selectedEntities: this.selectedEntities.size,
            isDestroyed: this.isDestroyed
        };
    }
}