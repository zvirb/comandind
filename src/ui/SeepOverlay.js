/**
 * Lights up the oil seeps a selected oil rig can go to (EC51), and the free
 * solid ore seam pockets (Copper, Steel, Concrete) a selected mobile mine can
 * unpack on: pulsing rings + world badges on the ground, and the same sites as
 * marks on the radar (Minimap) and Big Map.
 */

import * as PIXI from "pixi.js";
import {
    MobileMineComponent,
    isMobileMineEntity,
    isOilRigEntity,
    isSeamPocketOccupied
} from "../ecs/economy/MobileMineSystem.js";
import { getPocketYieldPerMinute, isFiniteStripMineSite } from "../map/stripMines.js";
import { PIXI_COLORS } from "../theme/pixi.js";

/** How long a ring takes to grow and shrink again, in ms. */
const PULSE_MS = 1600;

const SEAM_COLORS = Object.freeze({
    copper: 0xff8c42,
    steel: 0x7ec8f2,
    concrete: 0xcbd5e1
});

const SEAM_LABELS = Object.freeze({
    copper: "COPPER SEAM",
    steel: "STEEL SEAM",
    concrete: "CONCRETE SEAM"
});

const MATERIAL_NAMES = Object.freeze({ copper: "Copper", steel: "Iron ore", concrete: "Limestone" });

/** How rich a patch is, in words, from what a mine digs there in a minute (90 is an average patch). */
export function richnessWord(yieldPerMinute) {
    if (!(yieldPerMinute > 0)) return "unknown";
    if (yieldPerMinute >= 120) return "rich";
    if (yieldPerMinute >= 70) return "average";
    return "poor";
}

/** The patch whose tiles hold (tx, ty) among the lit ones, or null (M54). */
export function patchAtTile(markers, tx, ty) {
    for (const marker of markers || []) {
        if (marker.tiles?.some((t) => t.x === tx && t.y === ty)) return marker;
    }
    return null;
}

/** What pointing at a patch says: material, how rich it is and whether it is free (M54). */
export function describePatch(marker) {
    if (!marker) return "";
    const name = MATERIAL_NAMES[marker.resourceType] ?? String(marker.resourceType);
    return `${name} · ${marker.richness} · ${marker.taken ? "taken" : "free"}`;
}

/**
 * The seeps to light up: none unless a rig that can still drive is selected.
 * A seep that a rig works on is left out, but only once the player can see that rig.
 */
export function seepsForSelection({ selected, seeps = [], entities, isSeen = () => true }) {
    const choosing = [...selected].some((entity) => isOilRigEntity(entity) && !entity.getComponent(MobileMineComponent).unpacked);
    if (!choosing) return [];
    const taken = new Set();
    for (const entity of entities) {
        if (!entity.active) continue;
        const mine = entity.getComponent?.(MobileMineComponent);
        if (!mine?.unpacked || !isOilRigEntity(entity) || !isSeen(entity)) continue;
        taken.add(mine.stripMineId);
    }
    return seeps.filter((seep) => !taken.has(seep.id) && !(seep.finite && seep.amount <= 0));
}

/**
 * Free solid ore seam pockets (Copper, Steel, Concrete) to light up while a
 * packed mobile mine is selected. Returns one marker per free pocket so players
 * can clearly see which pit holds Copper vs Steel vs Concrete and which tile to
 * park on to unpack.
 */
export function seamsForSelection({ selected, stripMines = [], entities, world = null, isSeen = () => true }) {
    const choosing = [...selected].some((entity) => (
        isMobileMineEntity(entity)
        && !isOilRigEntity(entity)
        && !entity.getComponent(MobileMineComponent)?.unpacked
    ));
    if (!choosing) return [];

    const worldLike = world || { entities };
    let occupied = null;
    if (entities) {
        occupied = new Set();
        for (const entity of entities) {
            if (!entity || !entity.active || entity.destroyed) continue;
            const mine = entity.getComponent?.(MobileMineComponent);
            if (!mine || !mine.unpacked || !isSeen(entity)) continue;
            occupied.add(`${mine.stripMineId}:${mine.pocketId}`);
        }
    }

    const markers = [];
    for (const site of stripMines || []) {
        if (!site || !Array.isArray(site.seamTiles) || site.seamTiles.length === 0) continue;
        const byPocket = new Map();
        for (const seam of site.seamTiles) {
            if (!seam) continue;
            if (isFiniteStripMineSite(site, seam) && (seam.depleted || seam.amount <= 0)) continue;
            const pid = seam.pocketId ?? `${site.id}-default`;
            if (!byPocket.has(pid)) byPocket.set(pid, []);
            byPocket.get(pid).push(seam);
        }
        for (const [pocketId, tiles] of byPocket.entries()) {
            const isTaken = occupied
                ? occupied.has(`${site.id}:${pocketId}`)
                : isSeamPocketOccupied(worldLike, site.id, pocketId);
            if (isTaken) continue;
            const anchor = tiles[Math.floor(tiles.length / 2)];
            const resourceType = anchor.resourceType || site.resourceType || "steel";
            const yieldPerMinute = getPocketYieldPerMinute(site, pocketId);
            markers.push({
                tiles: tiles.map(({ x, y }) => ({ x, y })),
                yieldPerMinute,
                richness: richnessWord(yieldPerMinute),
                taken: false,
                id: `${site.id}:${pocketId}`,
                siteId: site.id,
                pocketId,
                resourceType,
                x: anchor.x,
                y: anchor.y,
                seepTile: { x: anchor.x, y: anchor.y },
                color: SEAM_COLORS[resourceType] ?? 0xcbd5e1,
                label: SEAM_LABELS[resourceType] ?? `${String(resourceType).toUpperCase()} SEAM`
            });
        }
    }
    return markers;
}

export class SeepOverlay {
    /**
     * @param {() => object[]} getSeeps - the oil seeps to light up right now
     * @param {() => object[]} [getSeams] - the solid ore seams to light up right now
     */
    constructor(application, { getSeeps, getSeams = () => [], getPointerTile = () => null, tileSize, reducedMotion = false }) {
        Object.assign(this, { getSeeps, getSeams, getPointerTile, tileSize, reducedMotion });
        this.container = new PIXI.Container();
        this.container.label = "resource-deposit-highlights";
        this.graphics = new PIXI.Graphics();
        this.graphics.label = "oil-seeps";
        this.labelsLayer = new PIXI.Container();
        this.labelsLayer.label = "seam-labels";
        this.labelPool = new Map();
        this.container.addChild(this.graphics, this.labelsLayer);
        application.addToLayer(this.container, "ui"); // above the fog, as on the radar map
        this._wasEmpty = false;
    }

    _syncLabels(seams) {
        const activeKeys = new Set();
        let siteLabeled = new Set();
        for (const seam of seams) {
            if (!seam.label || siteLabeled.has(seam.siteId)) continue;
            siteLabeled.add(seam.siteId);
            const key = seam.siteId || seam.id;
            activeKeys.add(key);
            let badge = this.labelPool.get(key);
            if (!badge) {
                badge = new PIXI.Text({
                    text: seam.label,
                    style: {
                        fontFamily: "Barlow Condensed, IBM Plex Sans, sans-serif",
                        fontSize: 14,
                        fontWeight: "700",
                        fill: seam.color ?? 0xffffff,
                        stroke: { color: 0x0b0d10, width: 3.5 },
                        letterSpacing: 0.6
                    }
                });
                badge.anchor?.set?.(0.5, 1);
                this.labelsLayer.addChild(badge);
                this.labelPool.set(key, badge);
            } else if (badge.text !== seam.label) {
                badge.text = seam.label;
            }
            badge.visible = true;
            badge.x = (seam.x + 0.5) * this.tileSize;
            badge.y = seam.y * this.tileSize - 6;
        }
        // Pointing at a patch says what it is, how rich and whether it is free (M54)
        const at = seams.length > 0 ? this.getPointerTile() : null;
        const hovered = at ? patchAtTile(seams, at.x, at.y) : null;
        if (hovered) {
            const key = "__pointed";
            activeKeys.add(key);
            let badge = this.labelPool.get(key);
            if (!badge) {
                badge = new PIXI.Text({
                    text: "",
                    style: {
                        fontFamily: "Barlow Condensed, IBM Plex Sans, sans-serif",
                        fontSize: 15,
                        fontWeight: "700",
                        fill: 0xffffff,
                        stroke: { color: 0x0b0d10, width: 4 },
                        letterSpacing: 0.4
                    }
                });
                badge.anchor?.set?.(0.5, 0);
                this.labelsLayer.addChild(badge);
                this.labelPool.set(key, badge);
            }
            badge.text = describePatch(hovered);
            badge.visible = true;
            badge.x = (at.x + 0.5) * this.tileSize;
            badge.y = (at.y + 1) * this.tileSize + 4;
        }
        for (const [key, badge] of this.labelPool.entries()) {
            if (!activeKeys.has(key)) badge.visible = false;
        }
    }

    render(simTimeMs) {
        const seeps = this.getSeeps();
        const seams = this.getSeams ? this.getSeams() : [];
        if (seeps.length === 0 && seams.length === 0) {
            if (this._wasEmpty) return;
            this.graphics.clear();
            this._syncLabels(seams);
            this._wasEmpty = true;
            return;
        }
        this._wasEmpty = false;
        const g = this.graphics;
        g.clear();
        const swing = this.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin((simTimeMs / PULSE_MS) * Math.PI * 2);
        const { color: seepColor } = PIXI_COLORS["signal-move"];
        for (const seep of seeps) {
            const { x: tx, y: ty } = seep.seepTile ?? seep;
            const x = (tx + 0.5) * this.tileSize;
            const y = (ty + 0.5) * this.tileSize;
            const radius = this.tileSize * (0.8 + 0.25 * swing);
            g.circle(x, y, radius).fill({ color: seepColor, alpha: 0.12 }).stroke({ width: 5, color: 0x000000, alpha: 0.4 });
            g.circle(x, y, radius).stroke({ width: 3, color: seepColor, alpha: 0.95 });
        }

        for (const seam of seams) {
            const ringColor = seam.color ?? seepColor;
            const x = (seam.x + 0.5) * this.tileSize;
            const y = (seam.y + 0.5) * this.tileSize;
            const radius = this.tileSize * (0.72 + 0.22 * swing);
            g.circle(x, y, radius).fill({ color: ringColor, alpha: 0.18 }).stroke({ width: 5, color: 0x000000, alpha: 0.55 });
            g.circle(x, y, radius).stroke({ width: 3, color: ringColor, alpha: 0.98 });
        }
        this._syncLabels(seams);
    }

    destroy() {
        for (const badge of this.labelPool.values()) badge.destroy?.();
        this.labelPool.clear();
        this.container.destroy({ children: true });
    }
}
