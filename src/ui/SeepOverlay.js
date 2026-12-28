/**
 * Lights up the oil seeps a selected oil rig can go to (EC51): rings on the
 * ground here, and the same list as marks on the radar (Minimap).
 */

import * as PIXI from "pixi.js";
import { isOilRigEntity, MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import { PIXI_COLORS } from "../theme/pixi.js";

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
        if (!entity.active || !isOilRigEntity(entity) || !isSeen(entity)) continue;
        const { unpacked, stripMineId } = entity.getComponent(MobileMineComponent);
        if (unpacked) taken.add(stripMineId);
    }
    return seeps.filter((seep) => !taken.has(seep.id) && !(seep.finite && seep.amount <= 0));
}

export class SeepOverlay {
    /** @param {() => object[]} getSeeps - the seeps to light up right now */
    constructor(application, { getSeeps, tileSize, reducedMotion = false }) {
        Object.assign(this, { getSeeps, tileSize, reducedMotion });
        this.graphics = new PIXI.Graphics();
        this.graphics.label = "oil-seeps";
        application.addToLayer(this.graphics, "effects");
    }

    render(simTimeMs) {
        const g = this.graphics;
        g.clear();
        const swing = this.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin((simTimeMs / PULSE_MS) * Math.PI * 2);
        const { color } = PIXI_COLORS["signal-move"];
        for (const seep of this.getSeeps()) {
            const { x: tx, y: ty } = seep.seepTile ?? seep;
            const x = (tx + 0.5) * this.tileSize;
            const y = (ty + 0.5) * this.tileSize;
            const radius = this.tileSize * (0.8 + 0.25 * swing);
            g.circle(x, y, radius).fill({ color, alpha: 0.12 }).stroke({ width: 5, color: 0x000000, alpha: 0.4 });
            g.circle(x, y, radius).stroke({ width: 3, color, alpha: 0.95 });
        }
    }

    destroy() {
        this.graphics.destroy();
    }
}
