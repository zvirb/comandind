/**
 * Keeps every faction's power networks up to date in a running match, and
 * tells each building whether it has power (`BuildingComponent.powered`).
 */

import { FACTION_IDS } from "../../data/gameData.js";
import { addFactionResource, addPollution } from "../../game/matchState.js";
import { resolveSideId, sidesOfMatch } from "../../game/players.js";
import { getSmogTier } from "../../game/resources.js";
import { upgradeEffects } from "../../game/upgrades.js";
import { BuildingComponent, HealthComponent, TransformComponent } from "../Component.js";
import { System } from "../System.js";
import { standingLinks } from "./NetworkLines.js";
import { isDirtyPowerGenerator, lookupBuildingDef } from "./PowerGrid.js";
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

    onEntityAdded(entity) {
        this.dirty = true;
        const building = entity?.getComponent?.(BuildingComponent);
        if (building && building.dirtyTrickleSimMs === null) {
            building.dirtyTrickleSimMs = Math.trunc(this.world?.simTimeMs ?? 0);
        }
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
        const side = resolveSideId(this.match, faction);
        return this.byFaction.get(side) ?? null;
    }

    statusOf(entity) {
        const b = entity.getComponent(BuildingComponent);
        const power = this.powerOf(b?.playerId ?? b?.faction);
        return power ? buildingPowerStatus(entity, power, this.buildingDefs) : { online: true, reason: "ok", message: "", speed: 1 };
    }

    /** With power through the air, substations near enough join without a line. Only the links that are needed, shortest first. */
    airLinksOf(faction) {
        const reach = this.rules ? upgradeEffects(this.match, faction, this.rules).airPowerTiles * this.tileSize : 0;
        if (reach <= 0) return [];
        const ends = this.rules.lines["power-line"].ends;
        const stations = [...this.entities].filter((entity) => {
            const building = entity.getComponent(BuildingComponent);
            return entity.active && (building.playerId ?? building.faction) === faction && !building.constructing && ends.includes(building.buildingType);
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
        for (const faction of sidesOfMatch(this.match, this.factions)) {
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

    /**
     * Advance slow dirty-energy trickle on running dirty power plants (EC39) so
     * a base with no diesel or trade can never get permanently deadlocked.
     * Uses persisted fields on `BuildingComponent` so save/load is exact.
     */
    _tickDirtyEnergyTrickle(deltaTime = 0) {
        const trickle = this.rules?.dirtyPowerTrickle;
        if (!this.match || !trickle) return;
        const intervalMs = Math.round(Number(trickle.secondsPerDirtyEnergy) * 1000);
        const amount = Math.max(1, Math.floor(Number(trickle.amount) || 1));
        const pollutionPerUnit = Math.max(0, Number(trickle.pollutionPerUnit) || 0);
        if (!Number.isFinite(intervalMs) || intervalMs <= 0) return;

        const nowMs = Math.trunc(this.world?.simTimeMs ?? 0);
        const fallbackDtMs = Math.max(0, Math.round((Number(deltaTime) || 0) * 1000));
        const sorted = [...this.entities].filter((e) => e && !e.destroyed).sort((a, b) => a.id - b.id);

        for (const entity of sorted) {
            const building = entity.getComponent(BuildingComponent);
            if (!building) continue;
            const def = lookupBuildingDef(this.buildingDefs, building.buildingType);
            if (!isDirtyPowerGenerator(def, building)) continue;

            const isRunning = entity.active
                && !building.constructing
                && !building.selling
                && building.active !== false
                && !entity.getComponent(HealthComponent)?.isDead;

            const prevMs = Number.isFinite(building.dirtyTrickleSimMs) ? Math.trunc(building.dirtyTrickleSimMs) : null;
            let dtMs = 0;
            if (prevMs === null || nowMs < prevMs) {
                dtMs = prevMs === null ? 0 : fallbackDtMs;
            } else if (nowMs > prevMs) {
                dtMs = nowMs - prevMs;
            } else {
                dtMs = fallbackDtMs;
            }
            building.dirtyTrickleSimMs = nowMs;

            if (!isRunning || dtMs <= 0) continue;
            building.dirtyEnergyCarryMs = (Number(building.dirtyEnergyCarryMs) || 0) + dtMs;
            while (building.dirtyEnergyCarryMs >= intervalMs) {
                building.dirtyEnergyCarryMs -= intervalMs;
                const ownerSide = building.playerId ?? building.faction;
                addFactionResource(this.match, ownerSide, "dirty-energy", amount);
                if (pollutionPerUnit > 0) {
                    addPollution(this.match, ownerSide, pollutionPerUnit * amount);
                }
            }
        }
    }

    update(deltaTime = 0) {
        this._tickDirtyEnergyTrickle(deltaTime);
        const tierChanged = getSmogTier(this.match?.pollution ?? 0).id !== this.lastSmogTierId;
        if (this.dirty || tierChanged || this.world.tick % POWER_CHECK_STEPS === 0) this.refresh();
    }
}
