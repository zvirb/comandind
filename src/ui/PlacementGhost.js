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

/** DS12 section 3: building ghost renders at 72% opacity. */
export const GHOST_ALPHA = 0.72;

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
        this.facing = null;
        this.activeBuildRadiusTiles = null;
        this.lastEvaluation = null;
    }

    /** Enter placement mode for a building type and tile footprint. */
    begin(buildingType, { width = 1, height = 1, weaponRangeTiles = 0, weaponMinRangeTiles = 0, indirectSightCheck = null, coastalDef = null, buildRadiusTiles = null } = {}) {
        this.active = true;
        this.buildingType = buildingType;
        this.width = Math.max(1, Math.trunc(Number(width) || 1));
        this.height = Math.max(1, Math.trunc(Number(height) || 1));
        this.weaponRangeTiles = Math.max(0, Number(weaponRangeTiles) || 0);
        this.weaponMinRangeTiles = Math.max(0, Number(weaponMinRangeTiles) || 0);
        this.indirectSightCheck = typeof indirectSightCheck === "function" ? indirectSightCheck : null;
        this.coastalDef = isCoastalBuilding(coastalDef) ? coastalDef : null;
        this.activeBuildRadiusTiles = Number.isFinite(buildRadiusTiles) ? buildRadiusTiles : null;
        this.facing = null;
        this.lastEvaluation = null;
    }

    /** Rotate a coastal building ghost manually (R key, NV03). */
    rotate() {
        if (!this.coastalDef) return null;
        const current = this.facing ?? this.lastEvaluation?.facing ?? 2;
        this.facing = (current + 1) % 4;
        return this.facing;
    }

    /** Exit placement mode and clear ghost/range graphics. */
    cancel() {
        this.active = false;
        this.buildingType = null;
        this.coastalDef = null;
        this.facing = null;
        this.activeBuildRadiusTiles = null;
        this.lastEvaluation = null;
        this.graphics?.clear?.();
        this.rangeGraphics?.clear?.();
    }

    /** Move ghost to the tile under `(worldX, worldY)` and redraw overlays. */
    updateAtWorld(worldX, worldY, friendlyBuildings = []) {
        if (!this.active || !this.tileMap) return null;
        const tileSize = this.tileMap.tileSize || 48;
        const tx = Math.floor(worldX / tileSize - this.width / 2 + 0.5);
        const ty = Math.floor(worldY / tileSize - this.height / 2 + 0.5);
        return this.updateAtTile(tx, ty, friendlyBuildings);
    }

    /** Evaluate placement at tile `(tx, ty)` and redraw DS12 ghost + circles. */
    updateAtTile(tx, ty, friendlyBuildings = []) {
        if (!this.active || !this.tileMap) return null;
        const radius = this.activeBuildRadiusTiles ?? this.buildRadiusTiles;
        const ground = this.coastalDef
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
        const evaluation = this.refine ? this.refine(this.buildingType, friendlyBuildings, ground) : ground;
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
        }
    }

    /** Confirm placement only if every tile is free and within base radius. */
    tryPlace() {
        if (!this.active || !this.lastEvaluation) return false;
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
