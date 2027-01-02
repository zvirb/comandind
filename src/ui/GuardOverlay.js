/**
 * What the player sees of tired guards (U85): how far a selected own guard
 * sees, a circle that shrinks as it gets tired, and a "z" over own units that are very tired.
 */

import * as PIXI from "pixi.js";
import { SelectableComponent, TransformComponent } from "../ecs/Component.js";
import { GuardFatigueComponent } from "../ecs/GuardFatigueSystem.js";
import { sideOf } from "../ecs/combat/targeting.js";
import { isVeryTired } from "../ecs/guardFatigue.js";
import { getSelectionShapeSpec } from "../ecs/selectionMath.js";
import { sightOf } from "../fog/RadarContacts.js";
import { PIXI_COLORS } from "../theme/pixi.js";
import { drawRangeCircle } from "./kit/worldOverlays.js";

const token = (name) => PIXI_COLORS[name].color;

/** Two letters z that rise, on a dark plate. */
function drawTired(g, x, y) {
    g.circle(x, y, 10).fill({ color: token("status-hp-track"), alpha: 0.88 }).stroke({ width: 1.5, color: token("signal-waypoint") });
    for (const [cx, cy, r] of [[x - 3, y + 3, 3.2], [x + 4, y - 4, 2]]) {
        g.moveTo(cx - r, cy - r).lineTo(cx + r, cy - r).lineTo(cx - r, cy + r).lineTo(cx + r, cy + r);
    }
    g.stroke({ width: 1.5, color: token("signal-waypoint") });
}

export class GuardOverlay {
    constructor(application, { guards, playerId, tileSize }) {
        this.guards = guards;
        this.playerId = playerId;
        this.tileSize = tileSize;
        this.graphics = new PIXI.Graphics();
        this.graphics.label = "guards";
        application.addToLayer(this.graphics, "effects");
    }

    render(interpolation) {
        const g = this.graphics;
        g.clear();
        for (const entity of this.guards.entities) {
            const state = entity.active && entity.getComponent(GuardFatigueComponent);
            if (!state || state.sightPermille >= 1000 || sideOf(entity) !== this.playerId) continue;
            const { x, y } = entity.getComponent(TransformComponent).getInterpolated(interpolation);
            if (entity.getComponent(SelectableComponent)?.isSelected) drawRangeCircle(g, x, y, sightOf(entity, this.tileSize), "sight");
            if (isVeryTired(state)) drawTired(g, x + 16, y + getSelectionShapeSpec(entity).hp.offsetY - 12);
        }
    }

    destroy() {
        this.graphics.destroy();
    }
}
