/**
 * Keeps the bases of every faction in a running match in step with the
 * headquarters and refineries that stand. The rules are in baseStocks.js.
 */

import { FACTION_IDS, hasBuildingCapability } from "../../data/gameData.js";
import { BASE_REACH_TILES, updateBases } from "../../game/baseStocks.js";
import { sidesOfMatch } from "../../game/players.js";
import { BuildingComponent, HealthComponent, TransformComponent } from "../Component.js";
import { System } from "../System.js";

/** World steps between two looks. */
const CHECK_STEPS = 5;

export class BaseStockSystem extends System {
    constructor(world, { match, tileSize = 48, buildingDefs = null }) {
        super(world);
        this.requiredComponents = [BuildingComponent, TransformComponent];
        this.priority = 2.4; // before anything that spends
        Object.assign(this, { match, tileSize, buildingDefs });
        this.shotDown = new Set(); // depots that were shot down since the last look
        this.dirty = true;
    }

    matchesEntity(entity) {
        if (!super.matchesEntity(entity)) return false;
        const building = entity.getComponent(BuildingComponent);
        if (building.isDropoff !== undefined) return Boolean(building.isDropoff);
        return hasBuildingCapability(building.buildingType, "dropoff", this.buildingDefs);
    }

    onEntityAdded() {
        this.dirty = true;
    }

    onEntityRemoved(entity) {
        this.dirty = true;
        if (entity.getComponent(HealthComponent)?.isDead) this.shotDown.add(entity.id);
    }

    shiftPosition() {
        this.dirty = true;
    }

    refresh() {
        this.dirty = false;
        for (const faction of sidesOfMatch(this.match, FACTION_IDS)) {
            const depots = [];
            for (const entity of this.entities) {
                const building = entity.getComponent(BuildingComponent);
                if (!entity.active || (building.playerId ?? building.faction) !== faction || building.constructing) continue;
                const { x, y } = entity.getComponent(TransformComponent);
                depots.push({ id: entity.id, x, y, buildingType: building.buildingType });
            }
            updateBases(this.match, faction, depots, BASE_REACH_TILES * this.tileSize, this.shotDown);
        }
        this.shotDown.clear();
    }

    update() {
        if (this.dirty || this.world.tick % CHECK_STEPS === 0) this.refresh();
    }
}
