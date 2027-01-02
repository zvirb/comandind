/**
 * Buildings going up and coming down (B03, EC06).
 *
 * A building that was put down rises for a moment before it works, and one
 * that is sold sinks back before the refund arrives. While either lasts
 * `constructing` is true, so every system that skips unfinished buildings
 * (power, tech tree, stocks, production) skips it. It can be hit all along.
 *
 * Pure deterministic ECS logic: no PIXI, DOM, wall-clock timers, or Math.random.
 */

import { BuildingComponent, HealthComponent, TransformComponent } from "../Component.js";
import { System } from "../System.js";
import { atBase, baseAt } from "../../game/baseStocks.js";
import { addFactionResource } from "../../game/matchState.js";
import { workLightSpeedMultiplier } from "../../game/baseLights.js";
import { buildingMotion } from "../../theme/motion.js";
import { isLiftableMat } from "./BuildingParts.js";

export const REFUND_SHARE = 0.5;

/** Landing mats that are whole are only picked up again (U37). */
export const refundShareOf = (entity, buildingDefs) => (isLiftableMat(entity, buildingDefs) ? 1 : REFUND_SHARE);

/** What selling gives back: half of the recipe, rounded down. */
export function refundOf(costs, share = REFUND_SHARE) {
    return Object.fromEntries(Object.entries(costs || {})
        .map(([type, amount]) => [type, Math.floor(amount * share)])
        .filter(([, amount]) => amount > 0));
}

export class BuildingProgressSystem extends System {
    constructor(world, { match, tileSize = 48, buildingDefs = null }) {
        super(world);
        this.requiredComponents = [BuildingComponent, TransformComponent];
        this.priority = 2.3; // before stocks and power, which then see a finished building in the same step
        Object.assign(this, { match, tileSize, buildingDefs });
    }

    motionOf(building) {
        return buildingMotion((building.footprintWidth || 0) / this.tileSize, (building.footprintHeight || 0) / this.tileSize);
    }

    start(entity) {
        const building = entity.getComponent(BuildingComponent);
        building.constructing = true;
        building.constructionProgress = 0;
    }

    /** Pieces of a line are not sold one by one. */
    canSell(entity) {
        const building = entity?.active && entity.getComponent(BuildingComponent);
        return Boolean(building) && building.sellable && !building.selling
            && !entity.getComponent(HealthComponent)?.isDead
            && this.buildingDefs?.get(building.buildingType)?.buildMenu !== false;
    }

    /** @returns {boolean} whether the sale began */
    sell(entity) {
        if (!this.canSell(entity)) return false;
        const building = entity.getComponent(BuildingComponent);
        // Sold while still rising: it goes back down from where it was
        if (!building.constructing) building.constructionProgress = 1;
        building.constructing = true;
        building.selling = true;
        return true;
    }

    update(deltaTime) {
        for (const entity of this.entities) {
            const building = entity.getComponent(BuildingComponent);
            if (!entity.active || !building.constructing || entity.getComponent(HealthComponent)?.isDead) continue;
            const { raise, sell } = this.motionOf(building);
            if (building.selling) {
                building.constructionProgress = Math.max(0, building.constructionProgress - deltaTime * 1000 / sell);
                if (building.constructionProgress === 0) this.finishSale(entity, building);
            } else {
                const lightMult = workLightSpeedMultiplier(this.world, this.match, entity, { tileSize: this.tileSize });
                building.constructionProgress = Math.min(1, building.constructionProgress + (deltaTime * 1000 * lightMult) / raise);
                if (building.constructionProgress === 1) building.constructing = false;
            }
        }
    }

    finishSale(entity, building) {
        const faction = building.playerId ?? building.faction;
        const { costs } = building;
        const { x, y } = entity.getComponent(TransformComponent);
        const share = refundShareOf(entity, this.buildingDefs);
        atBase(this.match, faction, baseAt(this.match, faction, x, y), (stock) => {
            for (const [type, amount] of Object.entries(refundOf(costs, share))) addFactionResource(stock, faction, type, amount);
        });
        entity.active = false;
    }
}
