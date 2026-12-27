/**
 * Keeps every faction's power networks up to date in a running match, and
 * tells each building whether it has power (`BuildingComponent.powered`).
 */

import { FACTION_IDS } from "../../data/gameData.js";
import { getSmogTier } from "../../game/resources.js";
import { upgradeEffects } from "../../game/upgrades.js";
import { BuildingComponent, TransformComponent } from "../Component.js";
import { System } from "../System.js";
import { standingLinks } from "./NetworkLines.js";
import { buildingPowerStatus, computePowerNetworks } from "./PowerNetwork.js";

/** World steps between two looks at the networks. A lost plant is noticed within this time. */
export const POWER_CHECK_STEPS = 5;

export class PowerSystem extends System {
    constructor(world, { buildingDefs, tileSize = 48, factions = FACTION_IDS, match = null, rules = null } = {}) {
        super(world);
        this.requiredComponents = [BuildingComponent, TransformComponent];
        this.priority = 2.5; // before combat, so a gun knows whether it has power
        this.buildingDefs = buildingDefs;
        this.tileSize = tileSize;
        this.factions = factions;
        Object.assign(this, { match, rules }); // for upgrades; without them there are none
        this.byFaction = new Map();
        this.lastSmogTierId = null;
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

    /** With power through the air, substations near enough join without a line. Only the links that are needed, shortest first. */
    airLinksOf(faction) {
        const reach = this.rules ? upgradeEffects(this.match, faction, this.rules).airPowerTiles * this.tileSize : 0;
        if (reach <= 0) return [];
        const ends = this.rules.lines["power-line"].ends;
        const stations = [...this.entities].filter((entity) => {
            const building = entity.getComponent(BuildingComponent);
            return entity.active && building.faction === faction && !building.constructing && ends.includes(building.buildingType);
        }).map((entity) => {
            const { x, y } = entity.getComponent(TransformComponent);
            return { id: entity.id, x, y };
        }).sort((a, b) => a.id - b.id);
        const pairs = stations.flatMap((a, i) => stations.slice(i + 1).map((b) => ({ a: a.id, b: b.id, d: Math.hypot(a.x - b.x, a.y - b.y) })))
            .filter(({ d }) => d <= reach)
            .sort((p, q) => p.d - q.d || p.a - q.a || p.b - q.b);
        const group = new Map(stations.map(({ id }) => [id, id]));
        const links = [];
        for (const { a, b } of pairs) {
            const [ga, gb] = [group.get(a), group.get(b)];
            if (ga === gb) continue;
            for (const [id, g] of group) if (g === gb) group.set(id, ga);
            links.push([a, b]);
        }
        return links;
    }

    refresh() {
        this.dirty = false;
        const pollution = this.match?.pollution ?? 0;
        this.lastSmogTierId = getSmogTier(pollution).id;
        for (const faction of this.factions) {
            const airLinks = this.airLinksOf(faction);
            const power = computePowerNetworks({
                world: this.entities,
                faction,
                buildingDefs: this.buildingDefs,
                tileSize: this.tileSize,
                pollution,
                links: [
                    ...["power-line", "sea-cable"].flatMap((kind) => standingLinks(this.world, faction, kind)),
                    ...airLinks
                ]
            });
            this.byFaction.set(faction, { ...power, airLinks });
        }
        for (const entity of this.entities) {
            if (entity.active) entity.getComponent(BuildingComponent).powered = this.statusOf(entity).online;
        }
    }

    update() {
        const tierChanged = getSmogTier(this.match?.pollution ?? 0).id !== this.lastSmogTierId;
        if (this.dirty || tierChanged || this.world.tick % POWER_CHECK_STEPS === 0) this.refresh();
    }
}
