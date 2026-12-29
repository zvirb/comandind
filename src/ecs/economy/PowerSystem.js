/**
 * Keeps every faction's power networks up to date in a running match, and
 * tells each building whether it has power (`BuildingComponent.powered`).
 */

import { FACTION_IDS, canEndLine } from "../../data/gameData.js";
import { addFactionResource, addPollution } from "../../game/matchState.js";
import { resolveSideId, sidesOfMatch } from "../../game/players.js";
import { getSmogTier } from "../../game/resources.js";
import { upgradeEffects } from "../../game/upgrades.js";
import { BuildingComponent, TransformComponent } from "../Component.js";
import { System } from "../System.js";
import { standingLinks } from "./NetworkLines.js";
import { cleanEnergySpeed, isCleanPowerGenerator, isDirtyPowerGenerator, isPlantRunning, lookupBuildingDef, runningPowerOf } from "./PowerGrid.js";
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
            return entity.active && (building.playerId ?? building.faction) === faction && !building.constructing && canEndLine(building, ends, this.buildingDefs, faction);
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
                darkPowerShare: this.rules?.dayNight?.darkPowerShare ?? 0.85,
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
     * Running power plants store energy. Dirty ones slowly, so that a base with no
     * diesel or trade never gets stuck (EC39), and faster while they burn dirty coal.
     * Clean ones slowly too, and slower the more dirty power their side still makes.
     * Progress is kept on `BuildingComponent`, so save and load are exact.
     */
    _tickStoredEnergy(deltaTime = 0) {
        const dirtyRule = this.rules?.dirtyPowerTrickle;
        const cleanRule = this.rules?.cleanPowerTrickle;
        if (!this.match || (!dirtyRule && !cleanRule)) return;
        const nowMs = Math.trunc(this.world?.simTimeMs ?? 0);
        const fallbackDtMs = Math.max(0, Math.round((Number(deltaTime) || 0) * 1000));
        const sorted = [...this.entities].filter((e) => e && !e.destroyed).sort((a, b) => a.id - b.id);
        const cleanSpeeds = new Map();

        for (const entity of sorted) {
            const building = entity.getComponent(BuildingComponent);
            if (!building) continue;
            const def = lookupBuildingDef(this.buildingDefs, building.buildingType);
            const dirty = isDirtyPowerGenerator(def, building);
            if (!dirty && !isCleanPowerGenerator(def, building)) continue;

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
            if (dtMs <= 0 || !isPlantRunning(entity)) continue;

            const side = building.playerId ?? building.faction;
            if (dirty) {
                const times = building.burnsDirtyCoal ? def?.dirtyCoal?.energyTimes ?? 1 : 1;
                this._storeEnergy(building, side, "dirty-energy", "dirtyEnergyCarryMs", dtMs * times, dirtyRule?.secondsPerDirtyEnergy, dirtyRule);
            } else {
                if (!cleanSpeeds.has(side)) cleanSpeeds.set(side, cleanEnergySpeed(runningPowerOf(sorted, side, this.buildingDefs), cleanRule));
                this._storeEnergy(building, side, "clean-energy", "cleanEnergyCarryMs", dtMs * cleanSpeeds.get(side), cleanRule?.secondsPerCleanEnergy);
            }
        }
    }

    /** Move a plant on by `ms` towards its next unit of energy, and store each one that gets full. */
    _storeEnergy(building, side, type, carry, ms, seconds, { amount = 1, pollutionPerUnit = 0 } = {}) {
        const intervalMs = Math.round(Number(seconds) * 1000);
        if (!Number.isFinite(intervalMs) || intervalMs <= 0) return;
        building[carry] = (Number(building[carry]) || 0) + ms;
        while (building[carry] >= intervalMs) {
            building[carry] -= intervalMs;
            addFactionResource(this.match, side, type, amount);
            if (pollutionPerUnit > 0) addPollution(this.match, side, pollutionPerUnit * amount);
        }
    }

    update(deltaTime = 0) {
        this._tickStoredEnergy(deltaTime);
        const tierChanged = getSmogTier(this.match?.pollution ?? 0).id !== this.lastSmogTierId;
        if (this.dirty || tierChanged || this.world.tick % POWER_CHECK_STEPS === 0) this.refresh();
    }
}
