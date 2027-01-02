/**
 * Lights up the oil seeps a selected oil rig can go to (EC51), and the free
 * patches of ore that a mobile mine can unpack on (M54): an outline with the
 * icon of its material. Both are also marks on the radar and the big map.
 */

import * as PIXI from "pixi.js";
import {
    MobileMineComponent,
    isMobileMineEntity,
    isOilRigEntity
} from "../ecs/economy/MobileMineSystem.js";
import { PIXI_COLORS } from "../theme/pixi.js";
import { ORE_COLORS, drawOreIcon, knownPatches, outlineOf } from "./orePatches.js";

/** How long a ring takes to grow and shrink again, in ms. */
const PULSE_MS = 1600;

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
 * The free patches of ore to light up while a packed mobile mine is selected or
 * being built (`isMineComing`). Only patches the player has seen, and one with a
 * mine on it goes only once the player sees that mine.
 */
export function seamsForSelection({ selected, stripMines = [], entities, world = null, isMineComing = false, isSeen = () => true, isExplored = () => true }) {
    const choosing = isMineComing || [...selected].some((entity) => (
        isMobileMineEntity(entity)
        && !isOilRigEntity(entity)
        && !entity.getComponent(MobileMineComponent)?.unpacked
    ));
    if (!choosing) return [];
    return knownPatches({ stripMines, entities: entities ?? world?.entities ?? [], isSeen, isExplored }).filter(({ isFree }) => isFree);
}

export class SeepOverlay {
    /**
     * @param {() => object[]} getSeeps - the oil seeps to light up right now
     * @param {() => object[]} [getSeams] - the solid ore seams to light up right now
     */
    constructor(application, { getSeeps, getSeams = () => [], tileSize, reducedMotion = false }) {
        Object.assign(this, { getSeeps, getSeams, tileSize, reducedMotion });
        this.container = new PIXI.Container();
        this.container.label = "resource-deposit-highlights";
        this.graphics = new PIXI.Graphics();
        this.graphics.label = "oil-seeps";
        this.container.addChild(this.graphics);
        application.addToLayer(this.container, "ui"); // above the fog, as on the radar map
        this._wasEmpty = false;
    }

    render(simTimeMs) {
        const seeps = this.getSeeps();
        const seams = this.getSeams ? this.getSeams() : [];
        if (seeps.length === 0 && seams.length === 0) {
            if (this._wasEmpty) return;
            this.graphics.clear();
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

        for (const { resourceType, x, y, tiles } of seams) {
            const color = ORE_COLORS[resourceType] ?? seepColor;
            const size = this.tileSize;
            for (const tile of tiles) g.rect(tile.x * size, tile.y * size, size, size).fill({ color, alpha: 0.1 + 0.1 * swing });
            const lines = outlineOf(tiles).map((line) => line.map((v) => v * size));
            for (const [width, lineColor, alpha] of [[6, 0x000000, 0.55], [3, color, 0.95]]) {
                for (const [x1, y1, x2, y2] of lines) g.moveTo(x1, y1).lineTo(x2, y2);
                g.stroke({ width, color: lineColor, alpha, cap: "round" });
            }
            drawOreIcon(g, resourceType, (x + 0.5) * size, (y + 0.5) * size, size * 0.6);
        }
    }

    destroy() {
        this.container.destroy({ children: true });
    }
}
