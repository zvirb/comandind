/**
 * Watches the traffic of a running match (QA27). All movement tests passed while
 * tanks jammed for good in real matches, so this counts in the match itself.
 *
 * Call `look()` once for each second of the match, and `report()` at the end:
 *
 *  - stuck: wants to go somewhere and has moved less than half a tile in
 *    STUCK_AFTER seconds or more. Units that fire, load, unload, wait at a dock,
 *    have no fuel, or lead a group and let the last ones catch up are not stuck.
 *  - inBuilding: stands on the ground of a building it has no business in.
 *  - noWay: says that it is moving, but has no route.
 *  - gaveUp: stands still far from where it was told to drive, as a unit that is walled in does.
 */
import {
    BuildingComponent, CombatComponent, CommandComponent, FuelComponent, MovementComponent, TransformComponent, UnitComponent
} from "../ecs/index.js";
import { HarvesterComponent } from "../ecs/ResourceComponents.js";
import { FoodHarvesterComponent } from "../ecs/economy/FoodHarvesterSystem.js";
import { MetalTruckComponent } from "../ecs/economy/MetalTruckSystem.js";

const STUCK_AFTER = 10;
const LONG = 30;
/** Tiles from the place in its order from which on a standing unit has not got there, but given up. */
const FAR = 8;
/** A unit counts as standing beside another within this many tiles. */
const BESIDE = 2;
/** What work vehicles do on their way. In every other state they are busy, or wait their turn at a dock. */
const DRIVING = /^(idle|seeking|returning|moving_to_.*)$/;

export class TrafficCheck {
    constructor({ world, tileMap, pathfindingSystem }) {
        this.world = world;
        this.plans = pathfindingSystem.plans;
        this.tileMap = tileMap;
        this.seconds = 0;
        this.moving = 0; // unit-seconds in which units wanted to go somewhere
        this.watches = { stuck: new Map(), inBuilding: new Map(), noWay: new Map(), gaveUp: new Map() };
        this.found = { stuck: [], inBuilding: [], noWay: [], gaveUp: [] };
    }

    look() {
        this.seconds++;
        const units = [];
        const buildings = [];
        for (const entity of this.world.entities) {
            if (!entity.active || entity.destroyed) continue;
            if (entity.getComponent(BuildingComponent)) buildings.push(entity);
            else if (entity.getComponent(UnitComponent) && entity.getComponent(MovementComponent)) units.push(entity);
        }
        const seen = new Set(units.map((entity) => entity.id));
        for (const name of Object.keys(this.watches)) {
            for (const id of [...this.watches[name].keys()]) if (!seen.has(id)) this.close(name, id, "died");
        }
        for (const entity of units) {
            const movement = entity.getComponent(MovementComponent);
            if (movement.movementClass === "air" || entity.deployed) {
                for (const name of Object.keys(this.watches)) this.close(name, entity.id);
                continue;
            }
            const goes = movement.isMoving && !this.isBusy(entity);
            const hasWay = movement.path.length > 0;
            if (goes) this.moving++;
            const waitsForGroup = this.plans.get(entity.id)?.speedCap === 0;
            this.watch("stuck", entity, goes && hasWay && !waitsForGroup, units);
            this.watch("noWay", entity, goes && !hasWay, units);
            this.watch("gaveUp", entity, !movement.isMoving && !this.isBusy(entity) && this.isFarFromOrder(entity), units);
            this.watch("inBuilding", entity, !this.isBusy(entity) && this.isInside(entity, buildings), units);
        }
    }

    isBusy(entity) {
        const work = entity.getComponent(HarvesterComponent) ?? entity.getComponent(FoodHarvesterComponent)
            ?? entity.getComponent(MetalTruckComponent);
        return Boolean(entity.getComponent(CombatComponent)?.target)
            || Boolean(entity.getComponent(FuelComponent)?.stranded)
            || Boolean(work && !DRIVING.test(work.state));
    }

    isFarFromOrder(entity) {
        const order = entity.getComponent(CommandComponent);
        if (order?.currentCommand !== "move" || !Number.isFinite(order.commandTarget?.x)) return false;
        const { x, y } = entity.getComponent(TransformComponent);
        return Math.hypot(order.commandTarget.x - x, order.commandTarget.y - y) > FAR * this.tileMap.tileSize;
    }

    /** Is the middle of the unit on the ground of a building? */
    isInside(entity, buildings) {
        const { x, y } = entity.getComponent(TransformComponent);
        return buildings.some((other) => {
            const { footprintWidth, footprintHeight } = other.getComponent(BuildingComponent);
            const at = other.getComponent(TransformComponent);
            return Math.abs(x - at.x) < footprintWidth / 2 && Math.abs(y - at.y) < footprintHeight / 2;
        });
    }

    /** `isSo`: is it in that state now? It counts once it lasts, for as long as the unit stays on the same spot. */
    watch(name, entity, isSo, units) {
        const { x, y } = entity.getComponent(TransformComponent);
        const { tileSize } = this.tileMap;
        const old = this.watches[name].get(entity.id);
        if (old && isSo && Math.hypot(x - old.x, y - old.y) < tileSize / 2) {
            if (this.seconds - old.since === STUCK_AFTER) old.beside = this.beside(entity, units);
            return;
        }
        if (old) this.close(name, entity.id);
        if (!isSo) return;
        const unit = entity.getComponent(UnitComponent);
        this.watches[name].set(entity.id, {
            id: entity.id, type: unit.unitType, side: unit.playerId ?? unit.faction ?? null, x, y, since: this.seconds,
            order: entity.getComponent(CommandComponent)?.currentCommand ?? null, beside: []
        });
    }

    close(name, id, end = "went on") {
        const { x, y, since, ...rest } = this.watches[name].get(id) ?? {};
        this.watches[name].delete(id);
        const lasted = this.seconds - since;
        if (!(lasted >= STUCK_AFTER)) return;
        const { tileSize } = this.tileMap;
        this.found[name].push({
            ...rest, tx: Math.floor(x / tileSize), ty: Math.floor(y / tileSize), from: since, seconds: lasted, end
        });
    }

    beside(entity, units) {
        const { x, y } = entity.getComponent(TransformComponent);
        const near = units.filter((other) => {
            const at = other.getComponent(TransformComponent);
            return other !== entity && Math.hypot(at.x - x, at.y - y) < BESIDE * this.tileMap.tileSize;
        });
        return near.map((other) => other.getComponent(UnitComponent).unitType);
    }

    /** What was found so far. Units that are still stuck count too, with `end` "still there". */
    report() {
        for (const [name, watch] of Object.entries(this.watches)) {
            for (const id of [...watch.keys()]) this.close(name, id, "still there");
            this.found[name].sort((a, b) => b.seconds - a.seconds || a.id - b.id);
        }
        const { stuck, inBuilding, noWay, gaveUp } = this.found;
        return {
            seconds: this.seconds,
            movingSeconds: this.moving,
            times: stuck.length,
            long: stuck.filter((one) => one.seconds >= LONG).length,
            lost: stuck.reduce((sum, one) => sum + one.seconds, 0),
            stuck, inBuilding, noWay, gaveUp
        };
    }
}

/** One line for each finding, for a failing test. */
export function describeFindings(findings) {
    return findings.map((one) => (
        `${one.type} ${one.id} of ${one.side} at tile ${one.tx},${one.ty} for ${one.seconds} s from second ${one.from}`
        + ` (${one.end})${one.beside.length > 0 ? `, beside ${one.beside.join(", ")}` : ""}`
    ));
}

/** The map as an SVG picture: rock, water and buildings dark, and a circle for each place where a unit was stuck. */
export function drawTraffic({ tileMap, world }, report) {
    const { width, height } = tileMap;
    const parts = [];
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (tileMap.isPassable(x, y, "tracked", { ignoreOccupancy: true })) continue;
            const from = x;
            while (x + 1 < width && !tileMap.isPassable(x + 1, y, "tracked", { ignoreOccupancy: true })) x++;
            parts.push(`<path d="M${from} ${y}h${x - from + 1}v1h${from - x - 1}z"/>`);
        }
    }
    const buildings = [...world.entities].filter((entity) => entity.active && entity.getComponent(BuildingComponent)).map((entity) => {
        const { footprintWidth, footprintHeight } = entity.getComponent(BuildingComponent);
        const at = entity.getComponent(TransformComponent);
        const [w, h] = [footprintWidth / tileMap.tileSize, footprintHeight / tileMap.tileSize];
        return `<rect x="${at.x / tileMap.tileSize - w / 2}" y="${at.y / tileMap.tileSize - h / 2}" width="${w}" height="${h}"/>`;
    });
    const circles = (findings, colour) => findings.map(({ tx, ty, seconds, type }) => (
        `<circle cx="${tx + 0.5}" cy="${ty + 0.5}" r="${Math.min(8, 1.5 + seconds / 30)}" fill="${colour}"><title>${type}, ${seconds} s</title></circle>`
    )).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width * 4}" height="${height * 4}">`
        + `<rect width="100%" height="100%" fill="#e8e4d8"/><g fill="#8d8f86">${parts.join("")}</g>`
        + `<g fill="#2f5d8a">${buildings.join("")}</g>`
        + `<g fill-opacity="0.55">${circles(report.stuck, "#d1301f")}${circles(report.inBuilding, "#7a2fb0")}</g></svg>\n`;
}
