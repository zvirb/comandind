/**
 * Keeps every faction's power networks up to date in a running match, and
 * tells each building whether it has power (`BuildingComponent.powered`).
 */

import { FACTION_IDS } from "../../data/gameData.js";
import { BuildingComponent, TransformComponent } from "../Component.js";
import { System } from "../System.js";
import { standingLinks } from "./NetworkLines.js";
import { buildingPowerStatus, computePowerNetworks } from "./PowerNetwork.js";

/** World steps between two looks at the networks. A lost plant is noticed within this time. */
export const POWER_CHECK_STEPS = 5;

export class PowerSystem extends System {
    constructor(world, { buildingDefs, tileSize = 48, factions = FACTION_IDS } = {}) {
        super(world);
        this.requiredComponents = [BuildingComponent, TransformComponent];
        this.priority = 2.5; // before combat, so a gun knows whether it has power
        this.buildingDefs = buildingDefs;
        this.tileSize = tileSize;
        this.factions = factions;
        this.byFaction = new Map();
        this.dirty = true;
    }

    onEntityAdded() {
        this.dirty = true;
    }

    onEntityRemoved() {
        this.dirty = true;
    }

    shiftPosition() {
        this.dirty = true;
    }

    /** The faction's networks, see computePowerNetworks. */
    powerOf(faction) {
        if (this.dirty) this.refresh();
        return this.byFaction.get(faction) ?? null;
    }

    statusOf(entity) {
        const power = this.powerOf(entity.getComponent(BuildingComponent)?.faction);
        return power ? buildingPowerStatus(entity, power, this.buildingDefs) : { online: true, reason: "ok", message: "", speed: 1 };
    }

    refresh() {
        this.dirty = false;
        for (const faction of this.factions) {
            this.byFaction.set(faction, computePowerNetworks({
                world: this.entities,
                faction,
                buildingDefs: this.buildingDefs,
                tileSize: this.tileSize,
                links: standingLinks(this.world, faction, "power-line")
            }));
        }
        for (const entity of this.entities) {
            if (entity.active) entity.getComponent(BuildingComponent).powered = this.statusOf(entity).online;
        }
    }

    update() {
        if (this.dirty || this.world.tick % POWER_CHECK_STEPS === 0) this.refresh();
    }
}
