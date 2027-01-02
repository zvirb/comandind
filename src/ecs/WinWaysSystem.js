/**
 * Steps the ways to win by the towns and by the cure (GM47) with what stands and happens in the world. The rules are in
 * game/winTheTowns.js and game/winByTheCure.js. Without `match.winWays` it does nothing.
 *
 * For the cure, engineers take samples beside a crystal field and from a sick soldier, and a laboratory works by itself
 * while it has power. A trial needs a doctor and a guard in a town that agrees: the UN's doctor, or an engineer on the
 * two sides that have no doctors. Saboteurs who get to a rival's laboratory copy its notes.
 */
import { hasBuildingCapability } from "../data/capabilities.js";
import { NEUTRAL_FACTION } from "../data/gameData.js";
import { groupsOf, noteAlliances } from "../game/setEnd.js";
import {
    CURE_WAY, attackTrial, cureProgress, isNewField, runTrial, stealNotes, workInLab
} from "../game/winByTheCure.js";
import { isEngineerEntity, isSideOut } from "../game/winConditions.js";
import { TOWNS_WAY, stepTownWin } from "../game/winTheTowns.js";
import { DEFAULT_WIN_WAYS_RULES, townsNeeded } from "../game/winWays.js";
import { BuildingComponent, CombatComponent, HealthComponent, TransformComponent, UnitComponent } from "./Component.js";
import { System } from "./System.js";
import { isSaboteurEntity } from "./combat/specialistsAndHeroes.js";
import { areSidesEnemies, distanceToEdge, halfSize, sideOf } from "./combat/targeting.js";
import { isUnDoctorEntity } from "./economy/CrystalSicknessSystem.js";
import { crystalHazardAt, indexLiveCrystalTiles, isInfantryUnit } from "./economy/CrystalHazardSystem.js";

/** World steps between two looks: one second. */
const LOOK_STEPS = 15;
const LOOK_MS = 1000;

const isThere = (entity) => entity.active && !entity.destroyed && !entity.getComponent(HealthComponent)?.isDead;
const at = (entity) => entity.getComponent(TransformComponent);
const isNear = (a, b, distance) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= distance ** 2;

export class WinWaysSystem extends System {
    constructor(world, { match, tileSize = 48, buildingDefs = null, unitDefs = null, rules = null, onNews = null }) {
        super(world);
        this.requiredComponents = [HealthComponent, TransformComponent];
        this.priority = 1001; // after all that shoots, and after SetEndSystem
        Object.assign(this, { match, tileSize, buildingDefs, unitDefs, onNews, rules: { ...DEFAULT_WIN_WAYS_RULES, ...rules } });
        world.winWaysSystem = this;
    }

    hasActiveState() {
        return Boolean(this.match?.winWays);
    }

    /** For the state hash: everything that decides who wins. */
    hash() {
        const { groups, towns, cure, winners } = this.match.winWays;
        return JSON.stringify([groups, towns, cure, winners]);
    }

    update() {
        const ways = this.match?.winWays;
        if (!ways || ways.winners || !this.match.neutralTowns?.length || this.world.tick % LOOK_STEPS !== 0) return;
        const now = this.world.simTimeMs;
        const sides = ways.sides.filter((side) => !isSideOut(this.match, side));
        noteAlliances(this.match, sides, now, ways);
        ways.groups = groupsOf(this.match, sides, now, undefined, ways);
        const news = ways.told.length === 0 ? [{ kind: "start", needed: townsNeeded(this.match) }] : [];
        ways.told = ["start"];
        if (ways.towns) {
            news.push(...stepTownWin(this.match, ways.groups, townsNeeded(this.match), now, LOOK_MS, this.rules.towns));
            if (ways.towns.wonBy) this.end(TOWNS_WAY, ways.towns.wonBy);
        }
        if (ways.cure && !ways.winners) news.push(...this.stepCure(now));
        for (const item of news) this.onNews?.(item);
    }

    end(reason, winners) {
        Object.assign(this.match.winWays, { reason, winners: [...winners] });
    }

    stepCure(now) {
        const { groups, cure } = this.match.winWays;
        const rules = this.rules.cure;
        const news = [];
        const progressOf = (group) => cureProgress(cure, group, this.match.neutralTowns.length, rules);
        const cast = this.cast();
        const before = new Map(groups.map((group) => [group, progressOf(group)]));
        cure.running = [];
        const taking = {};
        for (const group of groups) {
            const { step } = before.get(group);
            if (step === 0) news.push(...this.takeSamples(group, before.get(group), cast, taking));
            if (step === 1) for (const side of group) this.runLab(side, cast);
            if (step === 2) news.push(...this.runTrials(group, before.get(group), cast, now));
        }
        for (const thief of cast.thieves) news.push(...this.copyNotes(thief, before, cast, taking));
        cure.taking = taking;
        for (const group of groups) {
            const { step } = progressOf(group);
            const told = Math.max(0, ...group.map((side) => cure.steps[side] ?? 0));
            for (const side of group) cure.steps[side] = step;
            if (step > told) news.push({ kind: "cure-step", side: group[0], step });
            if (step >= 4 && !this.match.winWays.winners) this.end(CURE_WAY, group);
        }
        for (const town of this.match.neutralTowns) delete town.lastHitBy;
        return news;
    }

    /** Everybody who can do something for the cure, by what they do. */
    cast() {
        const cast = { engineers: [], doctors: [], guards: [], sick: [], labs: [], thieves: [] };
        for (const entity of [...this.entities].filter(isThere).sort((a, b) => a.id - b.id)) {
            const unit = entity.getComponent(UnitComponent);
            const building = entity.getComponent(BuildingComponent);
            if (building) {
                const def = this.buildingDefs?.get?.(building.buildingType) ?? this.buildingDefs?.[building.buildingType];
                if (sideOf(entity) && !building.constructing && !building.selling && def && hasBuildingCapability(def, "tech", this.buildingDefs)) cast.labs.push(entity);
                continue;
            }
            if (!unit || (unit.embarkedInId ?? null) !== null) continue;
            if (entity.getComponent(HealthComponent).crystalSickHp > 0 && isInfantryUnit(entity, this.unitDefs)) cast.sick.push(entity);
            if (!sideOf(entity)) continue;
            const isEngineer = isEngineerEntity(entity, this.unitDefs);
            if (isEngineer) cast.engineers.push(entity);
            if (isUnDoctorEntity(entity, this.unitDefs) || (isEngineer && unit.faction !== "factionA")) cast.doctors.push(entity);
            if (entity.getComponent(CombatComponent)?.damage > 0) cast.guards.push(entity);
            if (isSaboteurEntity(entity)) cast.thieves.push(entity);
        }
        return cast;
    }

    /** One more second of a job that takes `sampleSeconds`. Who walks away has to begin again. */
    isTaken(entity, what, taking) {
        const last = this.match.winWays.cure.taking[entity.id];
        const ms = (last?.what === what ? last.ms : 0) + LOOK_MS;
        if (ms >= this.rules.cure.sampleSeconds * 1000) return true;
        taking[entity.id] = { what, ms };
        return false;
    }

    takeSamples(group, progress, { engineers, doctors, sick }, taking) {
        const { cure } = this.match.winWays;
        const { reachTiles } = this.rules.cure;
        const news = [];
        this.crystals = null;
        for (const entity of new Set([...engineers, ...doctors])) {
            const side = sideOf(entity);
            if (!group.includes(side)) continue;
            const place = { x: at(entity).x / this.tileSize, y: at(entity).y / this.tileSize };
            if (!progress.isSickSeen && sick.some((other) => other !== entity && isNear(at(other), at(entity), reachTiles * this.tileSize)
                && (sideOf(other) === null || !areSidesEnemies(side, sideOf(other), this.match)))) {
                if (!this.isTaken(entity, "sick", taking)) continue;
                cure.work[side].isSickSeen = progress.isSickSeen = true;
                news.push({ kind: "sample", side, what: "sick" });
            } else if (engineers.includes(entity) && isNewField(progress, place, this.rules.cure) && this.isBesideCrystal(place, reachTiles)) {
                if (!this.isTaken(entity, "field", taking)) continue;
                cure.work[side].samples.push({ x: Math.round(place.x), y: Math.round(place.y) });
                progress.samples.push(place);
                news.push({ kind: "sample", side, what: "field", count: progress.samples.length });
            }
        }
        return news;
    }

    isBesideCrystal({ x, y }, reach) {
        this.crystals ??= indexLiveCrystalTiles(this.world, this.tileSize); // once a look at most
        for (let ty = Math.floor(y - reach); ty <= Math.ceil(y + reach); ty++) {
            for (let tx = Math.floor(x - reach); tx <= Math.ceil(x + reach); tx++) {
                if (crystalHazardAt(tx, ty, this.crystals, 1) && isNear({ x: tx + 0.5, y: ty + 0.5 }, { x, y }, reach)) return true;
            }
        }
        return false;
    }

    runLab(side, { labs }) {
        const work = this.match.winWays.cure.work[side];
        const lab = labs.find((entity) => sideOf(entity) === side);
        work.labWaits = lab ? null : "building";
        if (!lab) return;
        if (!labs.some((entity) => sideOf(entity) === side && entity.getComponent(BuildingComponent).powered !== false)) work.labWaits = "power";
        else if (!workInLab(this.match, side, LOOK_MS, this.rules.cure)) work.labWaits = "goods";
    }

    runTrials(group, progress, { doctors, guards }, now) {
        const { cure } = this.match.winWays;
        const rules = this.rules.cure;
        const trialMs = rules.trialMinutes * 60_000;
        const news = [];
        for (const town of this.match.neutralTowns) {
            if (town.lost || (progress.trials[town.id] ?? 0) >= trialMs) continue;
            const side = group.filter((member) => (Number(town.trust?.[member]) || 0) >= rules.agreeTrust)[0];
            if (!side) continue;
            const middle = { x: (town.x + 0.5) * this.tileSize, y: (town.y + 0.5) * this.tileSize };
            const isInTown = (entity) => group.includes(sideOf(entity)) && isNear(at(entity), middle, (town.radius ?? 6) * this.tileSize);
            const doctor = doctors.find(isInTown);
            const watch = guards.filter((entity) => entity !== doctor && isInTown(entity));
            if (!doctor || watch.length === 0) continue;
            cure.running.push({ townId: town.id, side });
            const attacker = this.attackerOf([doctor, ...watch], side, now) ?? (areSidesEnemies(side, town.lastHitBy, this.match) ? town.lastHitBy : null);
            if (attacker) {
                if (attackTrial(this.match, group, town.id, attacker, now, rules)) news.push({ kind: "trial-attacked", side, by: attacker, townId: town.id });
                continue;
            }
            if (!progress.trials[town.id]) news.push({ kind: "trial-start", side, townId: town.id });
            if (runTrial(cure, side, town.id, LOOK_MS, rules)) news.push({ kind: "trial-done", side, townId: town.id });
        }
        return news;
    }

    /** The side that shot at one of them since the last look. */
    attackerOf(entities, side, now) {
        for (const entity of entities) {
            const combat = entity.getComponent(CombatComponent);
            if (!Number.isInteger(combat?.lastAttackerId) || now - combat.lastAttackedAtMs > LOOK_MS) continue;
            const other = sideOf(this.world.getEntityById(combat.lastAttackerId));
            if (other && other !== NEUTRAL_FACTION && areSidesEnemies(side, other, this.match)) return other;
        }
        return null;
    }

    copyNotes(thief, before, { labs }, taking) {
        const { cure } = this.match.winWays;
        const side = sideOf(thief);
        const own = [...before].find(([group]) => group.includes(side))?.[1];
        const { x, y } = at(thief);
        const reach = this.rules.cure.reachTiles * this.tileSize;
        for (const lab of labs) {
            const victim = sideOf(lab);
            const theirs = [...before].find(([group]) => group.includes(victim))?.[1];
            if (!own || !theirs || theirs.step <= own.step || cure.work[side].hasStolen || !areSidesEnemies(side, victim, this.match)) continue;
            if (distanceToEdge(x, y, { x: at(lab).x, y: at(lab).y, ...halfSize(lab) }) > reach) continue;
            if (this.isTaken(thief, "notes", taking) && stealNotes(cure, side, own.step, theirs.step)) return [{ kind: "notes-stolen", side, from: victim }];
            return [];
        }
        return [];
    }
}
