/** Shows what is being repaired in a running match (C08): a sign above it and welding sparks on it. */

import * as PIXI from "pixi.js";
import { System } from "../ecs/System.js";
import { BuildingComponent, TransformComponent } from "../ecs/Component.js";
import { REPAIR_STATES } from "../ecs/combat/RepairSystem.js";
import { drawRepairBadge } from "../ui/kit/worldOverlays.js";
import { spotsOn } from "./effectLooks.js";

const SPARK_MS = 90;
const SPARK = 0xfff1b8;
/** A vehicle is drawn about this big, in px. */
const VEHICLE_SIZE = 44;

export class RepairLookSystem extends System {
    constructor(world, { application, repairs, reducedMotion = false, isShown = () => true }) {
        super(world);
        this.priority = 11.5;
        Object.assign(this, { repairs, reducedMotion, isShown });
        this.graphics = new PIXI.Graphics();
        this.graphics.eventMode = "none";
        application.addToLayer(this.graphics, "effects");
    }

    matchesEntity() {
        return false;
    }

    render(interpolation = 1) {
        if (this.destroyed) return;
        const g = this.graphics.clear();
        for (const [entity, state] of this.repairs.states) {
            if (!entity.active || !this.isShown(entity)) continue; // the fog hides the rest (FW06)
            const { x, y } = entity.getComponent(TransformComponent).getInterpolated(interpolation);
            const building = entity.getComponent(BuildingComponent);
            const width = building?.footprintWidth ?? VEHICLE_SIZE;
            const height = building?.footprintHeight ?? VEHICLE_SIZE;
            drawRepairBadge(g, x, y - height / 2 - 14, state === REPAIR_STATES.WAITING);
            if (state === REPAIR_STATES.WORKING && !this.reducedMotion) this.drawSparks(g, entity.id, x, y, width, height);
        }
    }

    /** The welder moves to another spot twice a second, and the flame flickers. */
    drawSparks(g, id, x, y, width, height) {
        const now = this.world.simTimeMs;
        const beat = Math.floor(now / SPARK_MS);
        if (beat % 4 === 3) return;
        for (const spot of spotsOn(id + Math.floor(now / 540), width > 100 ? 2 : 1, width, height)) {
            const at = { x: x + spot.x, y: y + spot.y };
            g.circle(at.x, at.y, 9).fill({ color: 0x9fd8ff, alpha: 0.35 });
            g.circle(at.x, at.y, 3).fill(0xffffff);
            for (let i = 0; i < 5; i++) {
                const angle = beat * 1.7 + i * 1.257;
                const far = 7 + ((beat + i * 3) % 4) * 3;
                g.moveTo(at.x + Math.cos(angle) * 4, at.y + Math.sin(angle) * 4)
                    .lineTo(at.x + Math.cos(angle) * far, at.y + Math.sin(angle) * far);
            }
            g.stroke({ width: 1.5, color: SPARK });
        }
    }

    destroy() {
        super.destroy();
        this.graphics.destroy();
    }
}
