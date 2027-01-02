/**
 * Puts everything that stands up in the right order (M28): units, buildings and
 * trees share one layer, and what touches the ground further down the screen
 * lies in front. What a unit is hidden by shows a faint shape of it, so that it
 * can still be found and commanded.
 *
 * It only reads the simulation. Nothing here is saved.
 */

import * as PIXI from "pixi.js";
import { multiplyTint } from "../game/dayNight.js";
import { BuildingComponent, MovementComponent, SpriteComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { AnimalComponent } from "../ecs/ResourceComponents.js";
import { TrainCarComponent, TrainComponent } from "../ecs/economy/TransportSystem.js";
import { System } from "../ecs/System.js";
import { groundLiftAt } from "../map/groundLift.js";
import { sporeTreeFrameState } from "./sporeTreeRendering.js";

/** The layer of all that stands. Flat buildings, rubble, fields and tracks lie in "buildings" below it. */
export const STANDING_LAYER = "units";
/** How far under its middle a unit touches the ground, for each tile of its width, in px. */
const UNIT_FOOT = 8;
/** Aircraft and shots fly above all that stands. */
export const FLYING = 1e7;
/** Trees reach this many tiles out of their own tile. */
const TREE_REACH = 3;
/** Crystals reach at most 2 tiles out of their own tile. */
const CRYSTAL_REACH = 2;
/** The outer part of a tree's picture is thin: this much of each side hides nothing. */
const TREE_EDGE = 0.2;
/** Sorting makes the graphics card's list new, so it is done every second step: a unit moves about 7 px meanwhile. */
const SORT_STEPS = 2;
const SHAPE_ALPHA = 0.7;

/** The height on the map at which something touches the ground: the larger, the further in front. */
export function footOf(entity) {
    const { y } = entity.getComponent(TransformComponent);
    const building = entity.getComponent(BuildingComponent);
    if (building) return y + (building.footprintHeight || 0) / 2;
    const trainCar = entity.getComponent(TrainComponent) ?? entity.getComponent(TrainCarComponent);
    if (trainCar) {
        const groundY = y + UNIT_FOOT;
        if (trainCar.underRoof && Number.isFinite(trainCar.roofStationFootY)) {
            return Math.min(groundY, trainCar.roofStationFootY - 2);
        }
        return groundY;
    }
    const movement = entity.getComponent(MovementComponent);
    const isShot = !movement && !entity.hasComponent(AnimalComponent);
    if (isShot || movement?.movementClass === "air") return FLYING + y;
    return y + UNIT_FOOT * (movement?.navWidth || 1);
}

/** Where a sprite's picture lies on the map, without its empty border, as [left, top, right, bottom]. */
export function pictureOf({ texture, anchor, scale, x, y }) {
    const { width, height } = texture.orig;
    const { trim } = texture;
    const left = x + ((trim?.x ?? 0) - anchor.x * width) * scale.x;
    const top = y + ((trim?.y ?? 0) - anchor.y * height) * scale.y;
    return [left, top, left + (trim?.width ?? width) * scale.x, top + (trim?.height ?? height) * scale.y];
}

const covers = ([left, top, right, bottom], x, y) => x > left && x < right && y > top && y < bottom;

export class StandingLayerSystem extends System {
    /**
     * @param {object} options
     * @param {object|null} options.terrainRenderer - gives the trees (`treesOnTile`) and their night colour
     * @param {(faction: string) => number} options.teamColor
     * @param {(entity: Entity) => boolean} options.isSeen - whether the player may know where this is
     */
    constructor(world, { application, camera, terrainRenderer = null, tileSize = 48, teamColor = () => 0xffffff, isSeen = () => true }) {
        super(world);
        this.priority = 10.5; // after RenderingSystem, which places the sprites
        this.requiredComponents = [TransformComponent, SpriteComponent];
        Object.assign(this, { application, camera, terrainRenderer, tileSize, teamColor, isSeen });
        this.sortedTick = null;
        this.trees = new Map(); // tile index -> sprites
        this.sporeSprites = new Map(); // active spore tree sprite -> animation metadata
        this.spareTrees = [];
        this.treeView = "";
        this.crystals = new Map(); // tile index -> { sprite, glow, glowBaseAlpha }
        this.spareCrystals = [];
        this.spareGlows = [];
        this.crystalView = "";
        this.crystalContent = "";
        this.cliffOccluders = new Map(); // key -> sprite
        this.spareCliffOccluders = [];
        this.cliffView = "";
        this.cliffContent = "";
        this.crystalGlows = new PIXI.Container({ label: "crystal-glows", eventMode: "none" });
        this.seepLayer = new PIXI.Container({ label: "oil-seeps", eventMode: "none" });
        this.seepSprites = [];
        this.usedSeeps = 0;
        this.shapes = new PIXI.Container({ label: "hidden-units", eventMode: "none" });
        this.usedShapes = 0;
        this.hidden = [];
        this.hiddenView = null;
        application.addToLayer(this.seepLayer, "buildings");
        application.addToLayer(this.crystalGlows, "buildings");
        application.addToLayer(this.shapes, "effects");
    }

    render(interpolation = 1) {
        super.render(interpolation);
        if (this.destroyed) return;
        const { camera } = this;
        const width = camera.screenWidth / camera.scale;
        const height = camera.screenHeight / camera.scale;
        const view = { left: camera.x, top: camera.y, right: camera.x + width, bottom: camera.y + height };
        this.showTrees(view);
        this.showCrystals(view);
        this.showCliffOccluders(view);
        this.showSeeps(view);
        this.animateSporeTrees();
        const isDue = this.sortedTick === null || Math.abs(this.world.tick - this.sortedTick) >= SORT_STEPS;
        if (isDue) {
            this.sortedTick = this.world.tick;
            this.sort();
        }
        const visKey = `${this.treeView}|${this.cliffView}`;
        if (isDue || this.hiddenView !== visKey) {
            this.hiddenView = visKey;
            this.findHidden(view);
        }
        this.showHidden();
    }

    onEntityAdded() {
        this.sortedTick = null;
    }

    sort() {
        for (const entity of this.entities) {
            const { sprite, layer } = entity.getComponent(SpriteComponent);
            if (sprite && layer === STANDING_LAYER) sprite.zIndex = Math.round(footOf(entity));
        }
    }

    /** Only the trees on the screen have a sprite, and it is used again for the next tree. */
    showTrees({ left, top, right, bottom }) {
        const { terrainRenderer: terrain, tileSize } = this;
        if (!terrain?.treesStand || !terrain.grid) return;
        const { width, height } = terrain.grid;
        const x0 = Math.max(0, Math.floor(left / tileSize) - TREE_REACH);
        const y0 = Math.max(0, Math.floor(top / tileSize) - TREE_REACH);
        const x1 = Math.min(width - 1, Math.floor(right / tileSize) + TREE_REACH);
        const y1 = Math.min(height - 1, Math.floor(bottom / tileSize) + TREE_REACH);
        const view = [x0, y0, x1, y1, terrain.treeVersion, terrain.tint, terrain.lightKey].join();
        if (view === this.treeView) return;
        const content = `${terrain.treeVersion},${terrain.tint},${terrain.lightKey}`;
        const isSame = this.treeContent === content;
        this.treeView = view;
        this.treeContent = content;
        for (const [tile, sprites] of this.trees) {
            const [tx, ty] = [tile % width, Math.floor(tile / width)];
            if (isSame && tx >= x0 && tx <= x1 && ty >= y0 && ty <= y1) continue;
            for (const sprite of sprites) {
                sprite.visible = false;
                this.sporeSprites.delete(sprite);
            }
            this.spareTrees.push(...sprites);
            this.trees.delete(tile);
        }
        for (let ty = y0; ty <= y1; ty++) {
            for (let tx = x0; tx <= x1; tx++) {
                if (this.trees.has(ty * width + tx)) continue;
                const trees = terrain.treesOnTile(tx, ty);
                if (trees.length > 0) this.trees.set(ty * width + tx, trees.map((tree) => this.placeTree(tree)));
            }
        }
    }

    /** Trees and crystals are as dark as the ground that they stand on (M98). */
    litTint(tint, x, y) {
        const { lightAt } = this.terrainRenderer;
        return lightAt ? multiplyTint(tint, lightAt(x, y)) : tint;
    }

    placeTree({ texture, anchor, x, y, scale, skew = 0, tint, sporeTree = null }) {
        let sprite = this.spareTrees.pop();
        if (!sprite) {
            sprite = new PIXI.Sprite({ eventMode: "none" });
            this.application.addToLayer(sprite, STANDING_LAYER);
        }
        sprite.texture = texture;
        sprite.anchor.set(...anchor);
        sprite.scale.set(scale);
        sprite.skew.set(skew, 0);
        // A tree on a plateau stands up there, one in a pit down below (M69); it is sorted by where it grows
        sprite.position.set(x, y - groundLiftAt(this.world?.tileMap, x, y));
        sprite.tint = this.litTint(tint, x, y);
        sprite.zIndex = Math.round(y);
        sprite.visible = true;
        if (sporeTree) this.sporeSprites.set(sprite, sporeTree);
        else this.sporeSprites.delete(sprite);
        const [left, top, right, bottom] = pictureOf(sprite);
        const [dx, dy] = [(right - left) * TREE_EDGE, (bottom - top) * TREE_EDGE];
        sprite.crown = [left + dx, top + dy, right - dx, bottom - dy];
        return sprite;
    }

    /** Only crystals on screen get a standing sprite in the M28 layer and a soft ground glow below units (RA03). */
    showCrystals({ left, top, right, bottom }) {
        const { terrainRenderer: terrain, tileSize } = this;
        if (!terrain?.crystalsStand || !terrain.grid || typeof terrain.crystalOnTile !== "function") return;
        const { width, height } = terrain.grid;
        const x0 = Math.max(0, Math.floor(left / tileSize) - CRYSTAL_REACH);
        const y0 = Math.max(0, Math.floor(top / tileSize) - CRYSTAL_REACH);
        const x1 = Math.min(width - 1, Math.floor(right / tileSize) + CRYSTAL_REACH);
        const y1 = Math.min(height - 1, Math.floor(bottom / tileSize) + CRYSTAL_REACH);
        const content = `${terrain.crystalVersion ?? 0},${terrain.tint},${terrain.lightKey}`;
        const view = `${x0},${y0},${x1},${y1},${content}`;
        if (view !== this.crystalView) {
            const isSame = this.crystalContent === content;
            this.crystalView = view;
            this.crystalContent = content;
            for (const [tile, rec] of this.crystals) {
                const tx = tile % width;
                const ty = Math.floor(tile / width);
                if (isSame && tx >= x0 && tx <= x1 && ty >= y0 && ty <= y1) continue;
                rec.sprite.visible = false;
                this.spareCrystals.push(rec.sprite);
                if (rec.glow) {
                    rec.glow.visible = false;
                    this.spareGlows.push(rec.glow);
                }
                this.crystals.delete(tile);
            }
            for (let ty = y0; ty <= y1; ty++) {
                for (let tx = x0; tx <= x1; tx++) {
                    const key = ty * width + tx;
                    if (this.crystals.has(key)) continue;
                    const desc = terrain.crystalOnTile(tx, ty);
                    if (desc) this.crystals.set(key, this.placeCrystal(desc));
                }
            }
        }
        // Update GV09 night ground-glow intensity without rebuilding sprites
        const darkness = Math.max(0, Math.min(1, terrain.nightDarkness ?? 0));
        const isUnderNight = Boolean(terrain.lightAt); // the night of the ground lies over the glow too
        const boost = 1 + darkness * (isUnderNight ? 4.2 : 2.1);
        for (const rec of this.crystals.values()) {
            if (rec.glow) rec.glow.alpha = Math.min(isUnderNight ? 0.95 : 0.58, rec.glowBaseAlpha * boost);
        }
    }

    placeCrystal({ texture, anchor, x, y, scale, rotation = 0, tint, glowTexture = null, glowColor = 0x22d3ee, glowSize = 48, glowBaseAlpha = 0.16 }) {
        let sprite = this.spareCrystals.pop();
        if (!sprite) {
            sprite = new PIXI.Sprite({ eventMode: "none" });
            this.application.addToLayer(sprite, STANDING_LAYER);
        }
        sprite.texture = texture;
        sprite.anchor.set(...anchor);
        sprite.scale.set(scale);
        sprite.rotation = rotation;
        sprite.position.set(x, y);
        sprite.tint = this.litTint(tint, x, y);
        sprite.zIndex = Math.round(y);
        sprite.visible = true;

        let glow = null;
        if (glowTexture) {
            glow = this.spareGlows.pop();
            if (!glow) {
                glow = new PIXI.Sprite({ eventMode: "none" });
                glow.blendMode = "add";
                this.crystalGlows.addChild(glow);
            }
            glow.texture = glowTexture;
            glow.anchor.set(0.5, 0.5);
            glow.position.set(x, y + 2);
            glow.width = glowSize;
            glow.height = glowSize * 0.72;
            glow.tint = glowColor;
            glow.alpha = glowBaseAlpha;
            glow.visible = true;
        }
        return { sprite, glow, glowBaseAlpha };
    }

    /** Pool standing sprites for away-facing tall cliff rims so units directly behind them tuck underneath with outlines (M52). */
    showCliffOccluders(view) {
        const { terrainRenderer: terrain } = this;
        if (typeof terrain?.cliffOccludersInView !== "function") return;
        const list = terrain.cliffOccludersInView(view);
        const content = `${terrain._cliffPieceLayoutKey ?? ""},${terrain.tint}`;
        const viewKey = `${list.length}:${content}:${Math.round(view.left / 48)},${Math.round(view.top / 48)}`;
        if (viewKey === this.cliffView) return;
        this.cliffView = viewKey;
        const wanted = new Set(list.map((d) => d.key));
        for (const [k, sprite] of this.cliffOccluders) {
            if (content === this.cliffContent && wanted.has(k)) continue;
            sprite.visible = false;
            this.spareCliffOccluders.push(sprite);
            this.cliffOccluders.delete(k);
        }
        this.cliffContent = content;
        for (const desc of list) {
            let sprite = this.cliffOccluders.get(desc.key);
            if (!sprite) {
                sprite = this.spareCliffOccluders.pop();
                if (!sprite) {
                    sprite = new PIXI.Sprite({ eventMode: "none" });
                    this.application.addToLayer(sprite, STANDING_LAYER);
                }
                this.cliffOccluders.set(desc.key, sprite);
            }
            sprite.texture = desc.texture;
            sprite.anchor.set(...desc.anchor);
            sprite.scale.set(desc.scale);
            sprite.position.set(desc.x, desc.y);
            sprite.tint = desc.tint;
            sprite.zIndex = desc.zIndex;
            sprite.cliffBox = desc.box;
            sprite.visible = true;
        }
    }

    /** Slowly animate bubbling land & offshore marine diesel seeps without redrawing terrain chunks (RA03). */
    showSeeps({ left, top, right, bottom }) {
        const { terrainRenderer: terrain, tileSize } = this;
        const atlas = terrain?.tileAtlas;
        this.usedSeeps = 0;
        if (terrain?.crystalsStand && terrain.grid && atlas) {
            const simSec = (this.world?.simTimeMs ?? 0) / 1000;
            const tint = terrain.tint ?? 0xffffff;
            const landSeeps = terrain.grid.dieselSeeps || [];
            if (landSeeps.length > 0 && atlas.hasSharedSprite?.("tiberium-field")) {
                const count = atlas.sharedFrameCount?.("tiberium-field", "diesel-seep") || 0;
                const fps = atlas.getSharedSpriteMeta?.("tiberium-field")?.animations?.["diesel-seep"]?.fps || 4;
                if (count > 0) {
                    const frame = Math.floor(simSec * fps) % count;
                    const tex = atlas.getSharedSpriteTexture("tiberium-field", "diesel-seep", frame);
                    if (tex) {
                        for (const seep of landSeeps) {
                            const sx = seep.seepTile ? seep.seepTile.x : seep.x;
                            const sy = seep.seepTile ? seep.seepTile.y : seep.y;
                            const cx = (sx + 0.5) * tileSize;
                            const cy = (sy + 0.5) * tileSize;
                            if (cx + tileSize * 1.5 < left || cx - tileSize * 1.5 > right || cy + tileSize * 1.5 < top || cy - tileSize * 1.5 > bottom) continue;
                            const size = tileSize * 1.38;
                            this.nextSeepSprite(tex, cx, cy, size, size, tint);
                        }
                    }
                }
            }
            // Moving water draws the oil itself, so that waves run over it (M110); still water gets the picture
            const marineSeeps = terrain.waterSurface?.mesh && terrain.waterAnimated ? [] : terrain.grid.marineOilSeeps || [];
            if (marineSeeps.length > 0 && atlas.hasSharedSprite?.("marine-oil-hazard")) {
                const count = atlas.sharedFrameCount?.("marine-oil-hazard", "marine-seep") || 0;
                const fps = atlas.getSharedSpriteMeta?.("marine-oil-hazard")?.animations?.["marine-seep"]?.fps || 3;
                if (count > 0) {
                    const frame = Math.floor(simSec * fps) % count;
                    const tex = atlas.getSharedSpriteTexture("marine-oil-hazard", "marine-seep", frame);
                    if (tex) {
                        for (const seep of marineSeeps) {
                            const w = (seep.width || 4) * tileSize;
                            const h = (seep.height || 4) * tileSize;
                            const cx = seep.x * tileSize + w * 0.5;
                            const cy = seep.y * tileSize + h * 0.5;
                            if (cx + w < left || cx - w > right || cy + h < top || cy - h > bottom) continue;
                            this.nextSeepSprite(tex, cx, cy, w * 1.15, h * 1.1, tint);
                        }
                    }
                }
            }
        }
        for (let i = this.usedSeeps; i < this.seepSprites.length; i++) {
            this.seepSprites[i].visible = false;
        }
    }

    nextSeepSprite(texture, x, y, width, height, tint) {
        let sprite = this.seepSprites[this.usedSeeps];
        if (!sprite) {
            sprite = new PIXI.Sprite({ eventMode: "none" });
            sprite.anchor.set(0.5, 0.5);
            this.seepSprites.push(this.seepLayer.addChild(sprite));
        }
        this.usedSeeps++;
        sprite.texture = texture;
        sprite.position.set(x, y);
        sprite.width = width;
        sprite.height = height;
        sprite.tint = tint;
        sprite.visible = true;
        return sprite;
    }

    /** Advance idle vein pulse & periodic venting dust on visible spore trees. */
    animateSporeTrees(timeMs = typeof performance !== "undefined" ? performance.now() : ((this.world?.tick ?? 0) * 1000) / 60) {
        if (this.sporeSprites.size === 0) return;
        for (const [sprite, spore] of this.sporeSprites) {
            if (!sprite.visible || sprite.destroyed) continue;
            const { state, frame } = sporeTreeFrameState({
                tx: spore.tx,
                ty: spore.ty,
                timeMs,
                idleFrames: spore.idleFrames.length,
                idleFps: spore.idleFps,
                ventFrames: spore.ventFrames.length,
                ventFps: spore.ventFps
            });
            const list = state === "vent" && spore.ventFrames.length > 0 ? spore.ventFrames : spore.idleFrames;
            const nextTex = list[frame % list.length];
            if (nextTex && sprite.texture !== nextTex) sprite.texture = nextTex;
        }
    }
    /** The units on the screen that something stands in front of. */
    findHidden({ left, top, right, bottom }) {
        const buildings = [];
        const units = [];
        for (const entity of this.entities) {
            const { sprite, layer, visible } = entity.getComponent(SpriteComponent);
            if (!sprite || !visible || layer !== STANDING_LAYER || sprite.x < left - 300 || sprite.x > right + 300 || sprite.y < top - 300 || sprite.y > bottom + 300) continue;
            if (entity.hasComponent(BuildingComponent)) buildings.push({ zIndex: sprite.zIndex, picture: pictureOf(sprite) });
            else if (entity.hasComponent(UnitComponent) && sprite.zIndex < FLYING) units.push({ entity, sprite });
        }
        this.hidden = units.filter(({ entity, sprite }) => (
            (buildings.some(({ zIndex, picture }) => zIndex > sprite.zIndex && covers(picture, sprite.x, sprite.y))
                || this.isInWood(sprite)
                || this.isBehindCliff(sprite))
            && this.isSeen(entity)
        ));
    }

    /** A faint shape in the owner's colour over each hidden unit, which it follows between two steps. */
    showHidden() {
        this.usedShapes = 0;
        for (const { entity, sprite } of this.hidden) {
            if (!entity.active || sprite.destroyed) continue;
            const unit = entity.getComponent(UnitComponent);
            const color = this.teamColor(unit.playerId ?? unit.faction);
            this.showShape(sprite, color);
            if (sprite.workLayers) {
                for (const slot of ["load", "tool", "hose"]) {
                    const layer = sprite.workLayers[slot];
                    if (!layer || !layer.visible || layer.destroyed) continue;
                    this.showShape(layer, color, {
                        x: sprite.x + layer.x * sprite.scale.x,
                        y: sprite.y + layer.y * sprite.scale.y,
                        scaleX: sprite.scale.x * layer.scale.x,
                        scaleY: sprite.scale.y * layer.scale.y
                    });
                }
            }
            if (sprite.turretSprites?.length) {
                for (const turret of sprite.turretSprites) {
                    if (!turret.visible || turret.destroyed) continue;
                    this.showShape(turret, color, {
                        x: sprite.x + turret.x * sprite.scale.x,
                        y: sprite.y + turret.y * sprite.scale.y,
                        scaleX: sprite.scale.x * turret.scale.x,
                        scaleY: sprite.scale.y * turret.scale.y
                    });
                }
            }
        }
        for (let i = this.usedShapes; i < this.shapes.children.length; i++) this.shapes.children[i].visible = false;
    }

    isBehindCliff(sprite) {
        if (this.cliffOccluders.size === 0) return false;
        for (const occ of this.cliffOccluders.values()) {
            if (occ.visible && occ.zIndex > sprite.zIndex && occ.cliffBox && covers(occ.cliffBox, sprite.x, sprite.y)) {
                return true;
            }
        }
        return false;
    }

    isInWood(sprite) {
        const { terrainRenderer: terrain, tileSize } = this;
        if (this.trees.size === 0) return false;
        const { width } = terrain.grid;
        const [tx, ty] = [Math.floor(sprite.x / tileSize), Math.floor(sprite.y / tileSize)];
        for (let y = ty; y <= ty + TREE_REACH; y++) {
            for (let x = tx - 1; x <= tx + 1; x++) {
                for (const tree of this.trees.get(y * width + x) ?? []) {
                    if (tree.zIndex > sprite.zIndex && covers(tree.crown, sprite.x, sprite.y)) return true;
                }
            }
        }
        return false;
    }

    showShape(sprite, color, worldTransform = null) {
        const shape = this.shapes.children[this.usedShapes] ?? this.shapes.addChild(new PIXI.Sprite());
        this.usedShapes++;
        shape.texture = sprite.texture;
        shape.anchor.copyFrom(sprite.anchor);
        if (worldTransform) {
            shape.position.set(worldTransform.x, worldTransform.y);
            shape.scale.set(worldTransform.scaleX, worldTransform.scaleY);
        } else {
            shape.position.copyFrom(sprite.position);
            shape.scale.copyFrom(sprite.scale);
        }
        shape.rotation = sprite.rotation;
        shape.tint = color;
        shape.alpha = SHAPE_ALPHA;
        shape.visible = true;
    }

    destroy() {
        for (const sprite of [...this.spareTrees, ...[...this.trees.values()].flat()]) sprite.destroy();
        this.trees.clear();
        this.sporeSprites.clear();
        this.spareTrees.length = 0;
        for (const rec of this.crystals.values()) {
            rec.sprite.destroy();
            rec.glow?.destroy();
        }
        for (const sprite of [...this.spareCrystals, ...this.spareGlows]) sprite.destroy();
        this.crystals.clear();
        this.spareCrystals.length = 0;
        this.spareGlows.length = 0;
        for (const sprite of [...this.spareCliffOccluders, ...this.cliffOccluders.values()]) sprite.destroy();
        this.cliffOccluders.clear();
        this.spareCliffOccluders.length = 0;
        this.seepSprites.length = 0;
        this.crystalGlows.destroy({ children: true });
        this.seepLayer.destroy({ children: true });
        this.shapes.destroy({ children: true });
        super.destroy();
    }
}
