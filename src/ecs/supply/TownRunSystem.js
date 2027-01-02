/**
 * Goods trucks that keep a town fed (GM47): load food at the nearest own base, drive to the town, unload, and again,
 * until they get another order. Once their side has found the cure, they bring the town its medicine first.
 *
 * The job is `UnitComponent.townRun`, plain data that is saved with the unit. It stays while the truck goes to refuel or
 * flees, and the truck goes on with it afterwards. Towns take what they have room for, so a truck waits at a full one.
 */
import { NEUTRAL_FACTION } from "../../data/gameData.js";
import { atBase, baseAt } from "../../game/baseStocks.js";
import { addFactionResource } from "../../game/matchState.js";
import { deliverTownFood } from "../../game/neutralTowns.js";
import { deliverMedicine, needsMedicine } from "../../game/winByTheCure.js";
import { CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { sideOf } from "../combat/targeting.js";
import { driveTo } from "../economy/haulage.js";

export const TOWN_RUN_UNIT = "cargo-truck";
export const DEFAULT_TOWN_RUN_RULES = Object.freeze({ food: 60, reachTiles: 7, medicineSeconds: 5 });

const LOOK_STEPS = 5;
/** What is unloaded in a second. */
const FOOD_PER_SECOND = 12;
/** With less than this in the base a truck waits for more. */
const LEAST_LOAD = 10;

export const canRunForTown = (entity) => entity?.getComponent?.(UnitComponent)?.unitType === TOWN_RUN_UNIT;

/** The town that stands at a place, in tiles. */
export function townAt(match, x, y) {
    return (match?.neutralTowns ?? []).find((town) => !town.lost && (town.x - x) ** 2 + (town.y - y) ** 2 <= (town.radius ?? 6) ** 2) ?? null;
}

/** @returns {{ok: boolean, affectedIds: number[], reason?: string}} */
export function orderTownRun(entities, match, townId) {
    if (!match?.neutralTowns?.some(({ id, lost }) => id === townId && !lost)) return { ok: false, affectedIds: [], reason: "no_town" };
    const trucks = entities.filter(canRunForTown);
    for (const truck of trucks) {
        const unit = truck.getComponent(UnitComponent);
        unit.townRun = { townId, load: unit.townRun?.load ?? null, driveOrder: null, sinceMs: null };
        truck.getComponent(CommandComponent)?.clearCommands();
    }
    return trucks.length > 0 ? { ok: true, affectedIds: trucks.map(({ id }) => id) } : { ok: false, affectedIds: [], reason: "no_trucks" };
}

export class TownRunSystem extends System {
    constructor(world, { match, tileSize = 48, rules = null }) {
        super(world);
        this.requiredComponents = [UnitComponent, MovementComponent, TransformComponent, CommandComponent];
        this.priority = 2.8; // before PathfindingSystem plans the way
        Object.assign(this, { match, tileSize, rules: { ...DEFAULT_TOWN_RUN_RULES, ...rules } });
        world.townRunSystem = this;
    }

    matchesEntity(entity) {
        return super.matchesEntity(entity) && canRunForTown(entity);
    }

    trucks() {
        return [...this.entities].filter((entity) => entity.active && entity.getComponent(UnitComponent).townRun && !entity.getComponent(HealthComponent)?.isDead)
            .sort((a, b) => a.id - b.id);
    }

    hasActiveState() {
        return this.trucks().length > 0;
    }

    hash() {
        return JSON.stringify(this.trucks().map(({ id, components }) => [id, components.get("UnitComponent")?.townRun ?? null]));
    }

    update() {
        if (this.world.tick % LOOK_STEPS !== 0) return;
        for (const truck of this.trucks()) {
            const side = sideOf(truck);
            const isBusy = truck.getComponent(CommandComponent).currentCommand || (truck.getComponent("FlightComponent")?.untilMs ?? null) !== null;
            if (!side || side === NEUTRAL_FACTION || isBusy) continue;
            const unit = truck.getComponent(UnitComponent);
            const town = this.match.neutralTowns?.find(({ id }) => id === unit.townRun.townId);
            if (!town || town.lost) {
                unit.townRun = null;
                truck.getComponent(MovementComponent).stop();
            } else if (unit.townRun.load) this.bring(truck, unit.townRun, town, side);
            else this.fetch(truck, unit.townRun, town, side);
        }
    }

    /** Drive on, or stop once it is near enough. */
    isThere(truck, run, goal) {
        const at = truck.getComponent(TransformComponent);
        const movement = truck.getComponent(MovementComponent);
        if (Math.hypot(goal.x - at.x, goal.y - at.y) > this.rules.reachTiles * this.tileSize) {
            driveTo(run, movement, goal.x, goal.y, this.world.simTimeMs);
            return false;
        }
        if (movement.isMoving) movement.stop();
        run.driveOrder = null;
        return true;
    }

    fetch(truck, run, town, side) {
        const at = truck.getComponent(TransformComponent);
        const base = baseAt(this.match, side, at.x, at.y);
        if (!base) return;
        const depot = [...base.depots].sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y) || a.id - b.id)[0];
        if (!this.isThere(truck, run, depot)) return;
        if (needsMedicine(this.match, side, town.id)) {
            run.load = { what: "medicine", amount: 1 };
            return;
        }
        const amount = Math.min(this.rules.food, Math.floor(base.goods.food ?? 0));
        if (amount < LEAST_LOAD) return;
        atBase(this.match, side, base, (stock) => addFactionResource(stock, side, "food", -amount));
        run.load = { what: "food", amount };
    }

    bring(truck, run, town, side) {
        if (!this.isThere(truck, run, { x: (town.stationPad.x + town.stationPad.w / 2) * this.tileSize, y: (town.stationPad.y + town.stationPad.h / 2) * this.tileSize })) return;
        if (run.load.what === "medicine") {
            run.sinceMs ??= this.world.simTimeMs;
            if (this.world.simTimeMs - run.sinceMs < this.rules.medicineSeconds * 1000) return;
            deliverMedicine(this.match, side, town.id);
            Object.assign(run, { load: null, sinceMs: null });
            return;
        }
        const { delivered } = deliverTownFood(this.match, town.id, side, Math.min(run.load.amount, FOOD_PER_SECOND * LOOK_STEPS / 15));
        run.load.amount = Math.round((run.load.amount - delivered) * 100) / 100;
        if (run.load.amount <= 0) run.load = null;
    }
}
