/**
 * What the player sees of fuel: bars on selected vehicles, a warning over own
 * vehicles that are low or empty, the reach of selected supplies, and dropped
 * crates with the plane that brings them.
 */

import * as PIXI from "pixi.js";
import { SelectableComponent, TransformComponent } from "../ecs/Component.js";
import { AIR_STATES, AircraftComponent } from "../ecs/air/AirUnits.js";
import { shadowOffset } from "../ecs/air/flightHeight.js";
import { sideOf } from "../ecs/combat/targeting.js";
import { MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import { barLiftOf, getSelectionShapeSpec } from "../ecs/selectionMath.js";
import { FuelComponent, LOW_FUEL, SupplySourceComponent, isLowOnFuel } from "../ecs/supply/fuel.js";
import { PIXI_COLORS } from "../theme/pixi.js";
import { barBox } from "../ecs/healthBars.js";
import { drawBar, drawRangeCircle } from "./kit/worldOverlays.js";

const token = (name) => PIXI_COLORS[name].color;
/** Things this far outside the view, in pixels, are still drawn: their bars reach in. */
const MARGIN = 200;
/** How long an empty vehicle's warning is bright and then dim. */
const BLINK_MS = 500;

/** Colour of a fuel bar: amber, and red once the vehicle is low. */
export const fuelToken = (level) => (level < LOW_FUEL ? "status-power-low" : "status-power-warn");

/** A drop for diesel or a bolt for energy, on a dark plate. A line through it means empty. */
function drawFuelWarning(g, x, y, { electric, empty, alpha = 1 }) {
    const color = token(empty ? "status-power-low" : "status-power-warn");
    g.circle(x, y, 11).fill({ color: token("status-hp-track"), alpha: 0.88 * alpha }).stroke({ width: 1.5, color, alpha });
    if (electric) g.poly([x + 2, y - 7, x - 5, y + 1, x - 0.5, y + 1, x - 2, y + 7, x + 5, y - 1, x + 0.5, y - 1]);
    else g.moveTo(x, y - 7).bezierCurveTo(x + 2, y - 3, x + 5, y - 1, x + 5, y + 2.5).arc(x, y + 2.5, 5, 0, Math.PI).bezierCurveTo(x - 5, y - 1, x - 2, y - 3, x, y - 7);
    g.fill({ color, alpha });
    if (empty) {
        for (const [width, c] of [[4, token("status-hp-track")], [2, color]]) {
            g.moveTo(x - 7, y + 7).lineTo(x + 7, y - 7).stroke({ width, color: c, alpha });
        }
    }
}

/** Stands in for the crate until its art exists. */
function drawCrate(g, x, y, share) {
    g.ellipse(x, y + 12, 19, 7).fill({ color: 0x000000, alpha: 0.3 });
    g.rect(x - 15, y - 12, 30, 24).fill(0x6b5a35).stroke({ width: 2, color: 0x2b2415 });
    for (const dx of [-5, 5]) g.moveTo(x + dx, y - 12).lineTo(x + dx, y + 12);
    g.stroke({ width: 1.5, color: 0x2b2415 });
    drawBar(g, x, y - 22, 30, 4, share, "signal-move");
}

/** Stands in for the cargo plane until its art exists; it flies left or right. */
function drawPlane(g, x, y, altitude, right) {
    const s = right ? 1 : -1;
    const outline = (cx, cy) => [
        [58, 0], [46, -7], [14, -8], [-6, -62], [-20, -62], [-12, -8], [-44, -6], [-56, -24], [-64, -24], [-58, 0],
        [-64, 24], [-56, 24], [-44, 6], [-12, 8], [-20, 62], [-6, 62], [14, 8], [46, 7]
    ].flatMap(([px, py]) => [cx + s * px, cy + py * 0.7]);
    const shadow = shadowOffset(altitude);
    g.poly(outline(x + shadow.x, y + shadow.y)).fill({ color: 0x000000, alpha: 0.25 });
    g.poly(outline(x, y - altitude)).fill(0x5f6b5c).stroke({ width: 2, color: 0x1d231c });
}

export class SupplyOverlay {
    constructor(application, { supply, selection, playerFaction, playerId = playerFaction }) {
        this.supply = supply;
        this.selection = selection;
        this.playerFaction = playerFaction;
        this.playerId = playerId ?? playerFaction;
        this.electric = supply.resourceFor(this.playerId) !== "diesel";
        this.graphics = new PIXI.Graphics();
        this.graphics.label = "supply";
        application.addToLayer(this.graphics, "effects");
    }

    render(interpolation) {
        const g = this.graphics;
        g.clear();
        const { world } = this.supply;
        const view = this.selection.getViewportWorldBounds();
        const electric = this.electric || (this.supply.hasCleanFuelFallback?.(this.playerId) ?? false);
        const bright = world.simTimeMs % (2 * BLINK_MS) < BLINK_MS;
        const planes = [];
        for (const entity of this.supply.entities) {
            if (!entity.active) continue;
            const { x, y } = entity.getComponent(TransformComponent).getInterpolated(interpolation);
            if (view && (x < view.x - MARGIN || y < view.y - MARGIN || x > view.x + view.width + MARGIN || y > view.y + view.height + MARGIN)) continue;
            const plane = entity.getComponent(AircraftComponent);
            if (plane) {
                if (plane.state === AIR_STATES.OFF_MAP_PASS) planes.push([x, y, plane]);
                continue;
            }
            const source = entity.getComponent(SupplySourceComponent);
            if (source?.expiresAt > 0) drawCrate(g, x, y, source.stock / source.capacity);
            if ((sideOf(entity) ?? source?.faction) !== this.playerId) continue;

            const selected = entity.getComponent(SelectableComponent)?.isSelected;
            if (source && !source.fromStockpile && (selected || source.expiresAt !== null)) {
                drawRangeCircle(g, x, y, source.radius, "build");
            }
            const fuel = entity.getComponent(FuelComponent);
            if (!fuel || entity.getComponent(MobileMineComponent)?.unpacked) continue;
            const { hp } = getSelectionShapeSpec(entity);
            const barY = y - barLiftOf(entity) + hp.offsetY;
            const isLow = isLowOnFuel(fuel);
            if (selected) {
                // As wide as the health bar above them, and 2 px high on the screen at every zoom (UI90)
                const { width, edge } = barBox(hp, this.selection.shownZoom);
                const top = y + (entity.getComponent(SelectableComponent).healthBar?.shownBelow ?? -barLiftOf(entity)) + hp.offsetY + hp.height;
                drawBar(g, x, top + edge, width, 2 * edge, fuel.level(), isLow ? "status-power-low" : fuelToken(fuel.level()), edge);
                if (source) drawBar(g, x, top + 4 * edge, width, 2 * edge, source.stock / source.capacity, "signal-move", edge);
            }
            const empty = fuel.stranded || fuel.drifting;
            if (empty || isLow) {
                drawFuelWarning(g, x, barY - 16, {
                    electric, empty, alpha: empty && !bright ? 0.6 : 1
                });
            }
        }
        for (const [x, y, plane] of planes) drawPlane(g, x, y, plane.altitude, plane.exitX > x);
    }

    destroy() {
        this.graphics.destroy();
    }
}
