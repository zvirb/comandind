/**
 * DS12 building placement ghost controller (B02).
 *
 * Uses `drawPlacementGrid` (green free / red hatched blocked per tile) and
 * `drawRangeCircle` (green build area, red weapon circle for defences) from
 * `src/ui/kit/worldOverlays.js`, with a 72% alpha footprint ghost silhouette.
 */

import { PIXI_COLORS } from "../theme/pixi.js";
import { drawPlacementGrid, drawRangeCircle, outlineArcs } from "./kit/worldOverlays.js";
import { computeIndirectAnnulusUnseenTiles } from "../ecs/combat/indirectDefences.js";
import {
    DEFAULT_BUILD_RADIUS_TILES,
    evaluateBuildingPlacement,
    evaluateCoastalPlacement,
    isCoastalBuilding
} from "../ecs/building/placementRules.js";
import { isPartDefinition } from "../ecs/building/BuildingParts.js";
import { closedWaysOut, laneBetween, sendsOutVehicles, snapToLane, wayOutOf } from "../ecs/building/streets.js";

/** The colour of the ground that a searchlight will reach. */
const LAMP_COLOR = 0xffe2a0;

/** DS12 section 3: building ghost renders at 72% opacity. */
export const GHOST_ALPHA = 0.72;

/** Ways out of factories are shown up to this many tiles from the ghost (B19). */
const WAYS_SHOWN_TILES = 8;
/** How far a way out is drawn from its building, in tiles. */
const WAY_LENGTH_TILES = 3;

export class PlacementGhost {
    constructor({
        tileMap = null,
        graphics = null,
        rangeGraphics = null,
        buildRadiusTiles = DEFAULT_BUILD_RADIUS_TILES,
        allowInitialBase = false,
        refine = null, // (buildingType, friendlyBuildings, evaluation) => evaluation, for rules beyond the ground
        onConfirm = () => {},
        onRefused = () => {}
    } = {}) {
        this.tileMap = tileMap;
        this.graphics = graphics;
        this.rangeGraphics = rangeGraphics;
        this.buildRadiusTiles = buildRadiusTiles;
        this.allowInitialBase = allowInitialBase;
        this.refine = refine;
        this.onConfirm = onConfirm;
        this.onRefused = onRefused;

        this.active = false;
        this.buildingType = null;
        this.width = 1;
        this.height = 1;
        this.weaponRangeTiles = 0;
        this.weaponMinRangeTiles = 0;
        this.indirectSightCheck = null;
        this.coastalDef = null;
        this.partDef = null;
        this.facing = null;
        this.activeBuildRadiusTiles = null;
        this.lastEvaluation = null;
        this.dragStart = null;
        this.dragEvaluations = null;
        this.gate = null;
        this.turned = 0; // which way a gate stands right now
    }

    /** Enter placement mode for a building type and tile footprint. */
    begin(buildingType, { width = 1, height = 1, weaponRangeTiles = 0, weaponMinRangeTiles = 0, indirectSightCheck = null, coastalDef = null, buildRadiusTiles = null, partDef = null, evaluatePart = null, planPartDrag = null, streets = null, gate = null, lightAt = null } = {}) {
        this.active = true;
        this.buildingType = buildingType;
        this.width = Math.max(1, Math.trunc(Number(width) || 1));
        this.height = Math.max(1, Math.trunc(Number(height) || 1));
        this.weaponRangeTiles = Math.max(0, Number(weaponRangeTiles) || 0);
        this.weaponMinRangeTiles = Math.max(0, Number(weaponMinRangeTiles) || 0);
        this.indirectSightCheck = typeof indirectSightCheck === "function" ? indirectSightCheck : null;
        this.coastalDef = isCoastalBuilding(coastalDef) ? coastalDef : null;
        this.activeBuildRadiusTiles = Number.isFinite(buildRadiusTiles) ? buildRadiusTiles : null;
        this.partDef = isPartDefinition(partDef) ? partDef : null;
        // { neighbours, buildingDefs, nav }: the side's own buildings, for the lane beside them and the ways out (B19)
        this.streets = this.coastalDef || this.partDef || gate ? null : streets;
        // { facingAt(tx, ty), footprint(facing), evaluate(tx, ty, facing) } of a gate, which turns with the wall (B06)
        this.gate = gate;
        this.ways = null;
        this.evaluatePart = evaluatePart;
        this.lightAt = lightAt; // (x, y in tiles) => a fan of lit ground, for a searchlight (M99)
        this.light = null;
        this.planPartDrag = planPartDrag;
        this.facing = null;
        this.lastEvaluation = null;
        this.dragStart = null;
        this.dragEvaluations = null;
    }

    /** Whether the player can turn it: coastal buildings and gates. */
    get canRotate() {
        return Boolean(this.gate || this.coastalDef || this.partDef?.partKind === "coastal");
    }

    /** Rotate a coastal building or a gate manually (R key, NV03). */
    rotate() {
        if (this.gate) {
            this.facing = ((this.facing ?? this.lastEvaluation?.facing ?? 0) + 1) % 2;
            return this.facing;
        }
        if (!this.coastalDef && this.partDef?.partKind !== "coastal") return null;
        const current = this.facing ?? this.lastEvaluation?.facing ?? 2;
        this.facing = (current + 1) % 4;
        return this.facing;
    }

    /** Clear active drag-to-lay strip state without cancelling placement mode. */
    endDrag() {
        this.dragStart = null;
        this.dragEvaluations = null;
    }

    /** Exit placement mode and clear ghost/range graphics. */
    cancel() {
        this.active = false;
        this.buildingType = null;
        this.coastalDef = null;
        this.partDef = null;
        this.gate = null;
        this.streets = null;
        this.ways = null;
        this.evaluatePart = null;
        this.planPartDrag = null;
        this.facing = null;
        this.activeBuildRadiusTiles = null;
        this.lastEvaluation = null;
        this.dragStart = null;
        this.dragEvaluations = null;
        this.graphics?.clear?.();
        this.rangeGraphics?.clear?.();
    }

    /**
     * Move ghost to the tile under `(worldX, worldY)` and redraw overlays. Where the building would touch
     * another, it goes to the nearest good place with a lane between them, unless `wallToWall` (B19).
     */
    updateAtWorld(worldX, worldY, friendlyBuildings = [], { wallToWall = false } = {}) {
        if (!this.active || !this.tileMap) return null;
        const tileSize = this.tileMap.tileSize || 48;
        if (this.gate) {
            this.turned = this.facing ?? this.gate.facingAt(Math.floor(worldX / tileSize), Math.floor(worldY / tileSize));
            ({ width: this.width, height: this.height } = this.gate.footprint(this.turned));
        }
        const tx = Math.floor(worldX / tileSize - this.width / 2 + 0.5);
        const ty = Math.floor(worldY / tileSize - this.height / 2 + 0.5);
        if (!this.streets || wallToWall) return this.updateAtTile(tx, ty, friendlyBuildings);
        const isGood = (spot) => this.evaluateAt(spot.tx, spot.ty, friendlyBuildings).valid;
        const here = { tx, ty, width: this.width, height: this.height };
        const spot = isGood(here) ? snapToLane(here, this.buildingType, this.streets.neighbours, this.streets.buildingDefs, isGood) : here;
        const evaluation = this.updateAtTile(spot.tx, spot.ty, friendlyBuildings);
        evaluation.snapped = spot.tx !== tx || spot.ty !== ty;
        return evaluation;
    }

    /** The ways out for vehicles beside the ghost, its own too, and the ones it would close, in words as well. */
    lookAtWays(evaluation) {
        const { footprint } = evaluation;
        const { neighbours, buildingDefs, nav } = this.streets;
        const key = `${footprint.tx},${footprint.ty},${neighbours.length}`;
        if (this.ways?.key !== key) {
            const closed = closedWaysOut(nav, footprint, this.buildingType, neighbours, buildingDefs);
            const open = neighbours.filter(({ buildingType }) => sendsOutVehicles(buildingType, buildingDefs))
                .filter((other) => laneBetween(footprint, other) <= WAYS_SHOWN_TILES && !closed.includes(other))
                .map((other) => wayOutOf(nav, other, [footprint]));
            if (sendsOutVehicles(this.buildingType, buildingDefs)) open.push(wayOutOf(nav, footprint, [footprint]));
            this.ways = {
                key,
                open: open.filter(Boolean),
                closed: closed.map((building) => wayOutOf(nav, building)).filter(Boolean),
                names: closed.map(({ buildingType }) => buildingDefs.get(buildingType)?.name ?? buildingType)
            };
        }
        const { names } = this.ways;
        if (names.length > 0) {
            evaluation.previewSummary = `Vehicles could not get out of the ${names.join(" or the ")} any more. You can still build here.`;
        }
    }

    /** Begin drag-to-lay for linear parts (`runway-piece`, `platform-piece`, `slipway-piece`). */
    beginDrag(worldX, worldY) {
        if (!this.active || !this.partDef || !["runway", "platform", "slipway"].includes(this.partDef.partKind)) return false;
        const tileSize = this.tileMap?.tileSize || 48;
        this.dragStart = {
            tx: Math.floor(worldX / tileSize - this.width / 2 + 0.5),
            ty: Math.floor(worldY / tileSize - this.height / 2 + 0.5)
        };
        return true;
    }

    /** Update drag-to-lay preview strip for linear parts. */
    updateDragAtWorld(worldX, worldY, friendlyBuildings = []) {
        if (!this.dragStart || !this.planPartDrag) return this.updateAtWorld(worldX, worldY, friendlyBuildings);
        const tileSize = this.tileMap?.tileSize || 48;
        const endTx = Math.floor(worldX / tileSize - this.width / 2 + 0.5);
        const endTy = Math.floor(worldY / tileSize - this.height / 2 + 0.5);
        const strip = this.planPartDrag(this.dragStart.tx, this.dragStart.ty, endTx, endTy);
        this.dragEvaluations = strip;
        this.lastEvaluation = strip[strip.length - 1] ?? null;
        this.drawStrip(strip);
        return strip;
    }

    /** Render a multi-piece strip ghost for linear drag placement. */
    drawStrip(strip = []) {
        if (!this.graphics) return;
        const tileSize = this.tileMap?.tileSize || 48;
        this.graphics.clear?.();
        this.rangeGraphics?.clear?.();
        for (const ev of strip) {
            const worldX = ev.footprint.tx * tileSize;
            const worldY = ev.footprint.ty * tileSize;
            const wPx = ev.footprint.width * tileSize;
            const hPx = ev.footprint.height * tileSize;
            const token = ev.valid ? PIXI_COLORS["signal-place-ok"] : PIXI_COLORS["signal-place-bad"];
            this.graphics.rect(worldX, worldY, wPx, hPx)
                .fill({ color: token.color, alpha: GHOST_ALPHA * 0.45 })
                .stroke({ width: 2, color: token.color, alpha: GHOST_ALPHA });
            drawPlacementGrid(this.graphics, worldX, worldY, ev.cells);
        }
    }

    /** What the rules say about tile `(tx, ty)`, without drawing. */
    evaluateAt(tx, ty, friendlyBuildings = []) {
        if (this.gate) return this.gate.evaluate(tx, ty, this.turned);
        const radius = this.activeBuildRadiusTiles ?? this.buildRadiusTiles;
        const ground = this.partDef && this.evaluatePart
            ? this.evaluatePart(tx, ty, this.facing)
            : this.coastalDef
                ? evaluateCoastalPlacement({
                    tileMap: this.tileMap,
                    tx,
                    ty,
                    def: this.coastalDef,
                    facing: this.facing,
                    friendlyBuildings,
                    buildRadiusTiles: radius,
                    allowInitialBase: this.allowInitialBase
                })
                : evaluateBuildingPlacement({
                    tileMap: this.tileMap,
                    tx,
                    ty,
                    width: this.width,
                    height: this.height,
                    friendlyBuildings,
                    buildRadiusTiles: radius,
                    allowInitialBase: this.allowInitialBase
                });
        return this.partDef || !this.refine ? ground : this.refine(this.buildingType, friendlyBuildings, ground);
    }

    /** Evaluate placement at tile `(tx, ty)` and redraw DS12 ghost + circles. */
    updateAtTile(tx, ty, friendlyBuildings = []) {
        if (!this.active || !this.tileMap) return null;
        const evaluation = this.evaluateAt(tx, ty, friendlyBuildings);
        if (this.streets?.nav && evaluation.valid) this.lookAtWays(evaluation);
        else this.ways = null;
        this.lastEvaluation = evaluation;
        this.draw(evaluation, friendlyBuildings);
        return evaluation;
    }

    /** Render build area circles, optional weapon range, ghost body, and per-tile grid. */
    draw(evaluation, friendlyBuildings = []) {
        const tileSize = this.tileMap?.tileSize || 48;
        const worldX = evaluation.footprint.tx * tileSize;
        const worldY = evaluation.footprint.ty * tileSize;
        const wPx = evaluation.footprint.width * tileSize;
        const hPx = evaluation.footprint.height * tileSize;

        if (this.rangeGraphics) {
            this.rangeGraphics.clear?.();
            if (this.lightAt) this.drawLight(worldX + wPx / 2, worldY + hPx / 2, tileSize);
            // One outline around the whole area to build in, not a circle per building
            for (const { x, y, r, from, to } of outlineArcs(friendlyBuildings.map((building) => ({
                x: (building.tx + building.width / 2) * tileSize,
                y: (building.ty + building.height / 2) * tileSize,
                r: (Number.isFinite(building.buildRadiusTiles) ? building.buildRadiusTiles : this.buildRadiusTiles) * tileSize
            })))) {
                this.rangeGraphics.moveTo(x + Math.cos(from) * r, y + Math.sin(from) * r).arc(x, y, r, from, to);
            }
            this.rangeGraphics.stroke({ width: 2, color: PIXI_COLORS["signal-move"].color, alpha: 0.9 });
            if (this.weaponRangeTiles > 0) {
                const cx = worldX + wPx / 2;
                const cy = worldY + hPx / 2;
                if (this.indirectSightCheck && this.tileMap) {
                    const unseen = computeIndirectAnnulusUnseenTiles({
                        centerX: cx,
                        centerY: cy,
                        minRangeTiles: this.weaponMinRangeTiles,
                        maxRangeTiles: this.weaponRangeTiles,
                        tileSize,
                        mapWidth: this.tileMap.width,
                        mapHeight: this.tileMap.height,
                        isTileSeen: this.indirectSightCheck
                    });
                    for (let i = 0; i < unseen.length; i++) {
                        this.rangeGraphics.rect(unseen[i].tx * tileSize, unseen[i].ty * tileSize, tileSize, tileSize);
                    }
                    if (unseen.length > 0) {
                        this.rangeGraphics.fill({ color: 0x0b0d10, alpha: 0.28 });
                    }
                }
                drawRangeCircle(this.rangeGraphics, cx, cy, this.weaponRangeTiles, "weapon");
                if (this.weaponMinRangeTiles > 0) {
                    drawRangeCircle(this.rangeGraphics, cx, cy, this.weaponMinRangeTiles, "minimum");
                }
            }
        }

        if (this.graphics) {
            this.graphics.clear?.();
            const token = evaluation.valid ? PIXI_COLORS["signal-place-ok"] : PIXI_COLORS["signal-place-bad"];
            this.graphics.rect(worldX, worldY, wPx, hPx)
                .fill({ color: token.color, alpha: GHOST_ALPHA * 0.45 })
                .stroke({ width: 2, color: token.color, alpha: GHOST_ALPHA });
            drawPlacementGrid(this.graphics, worldX, worldY, evaluation.cells);
            if (evaluation.wayIn) this.drawWay(evaluation.wayIn, PIXI_COLORS["signal-move"]); // of a helipad (B22)
            for (const way of this.ways?.open ?? []) this.drawWay(way, PIXI_COLORS["signal-move"]);
            for (const way of this.ways?.closed ?? []) this.drawWay(way, PIXI_COLORS["signal-place-bad"]);
        }
    }

    /** The ground that a searchlight will reach from here, without what lies behind buildings and cliffs (M99). */
    drawLight(x, y, tileSize) {
        if (this.light?.x !== x || this.light?.y !== y) this.light = { x, y, fan: this.lightAt(x / tileSize, y / tileSize) };
        for (const { start, end, lit } of this.light.fan) {
            for (const [from, to] of lit) {
                this.rangeGraphics.poly([[start, from], [start, to], [end, to], [end, from]].flatMap(([angle, far]) =>
                    [x + Math.cos(angle) * far * tileSize, y + Math.sin(angle) * far * tileSize]));
            }
        }
        this.rangeGraphics.fill({ color: LAMP_COLOR, alpha: 0.2 });
    }

    /** Chevrons from a factory's door outwards, as wide as its widest vehicles. */
    drawWay({ tx, ty, size, dx, dy }, { color }) {
        const tileSize = this.tileMap.tileSize || 48;
        const half = size * tileSize / 2;
        const x = tx * tileSize + half;
        const y = ty * tileSize + half;
        for (let i = 0; i < WAY_LENGTH_TILES; i++) {
            const tip = (i + 1) * tileSize - half;
            const back = tip - tileSize * 0.5;
            this.graphics
                .moveTo(x + dx * back - dy * half * 0.6, y + dy * back + dx * half * 0.6)
                .lineTo(x + dx * tip, y + dy * tip)
                .lineTo(x + dx * back + dy * half * 0.6, y + dy * back - dx * half * 0.6);
        }
        this.graphics.stroke({ width: 4, color, alpha: 0.9 });
    }

    /** Confirm placement only if every tile is free and within base radius. */
    tryPlace() {
        if (!this.active || !this.lastEvaluation) return false;
        const validStrip = Array.isArray(this.dragEvaluations) ? this.dragEvaluations.filter((e) => e.valid) : null;
        if (validStrip && validStrip.length > 1) {
            this.onConfirm({
                buildingType: this.buildingType,
                ...validStrip[0],
                placements: validStrip.map((e) => ({ tileX: e.footprint.tx, tileY: e.footprint.ty, facing: e.facing }))
            });
            return true;
        }
        if (!this.lastEvaluation.valid) {
            this.onRefused(this.lastEvaluation);
            return false;
        }
        this.onConfirm({
            buildingType: this.buildingType,
            ...this.lastEvaluation
        });
        return true;
    }
}
