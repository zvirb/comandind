/**
 * Moves materials between bases along pipelines and railways. Which way and
 * how much is decided in lineOrders.js.
 *
 * A pipe moves its diesel bit by bit. One that starts at an oil rig takes from
 * the rig's own store, so that rig needs no tanker. A railway has one train, which can be
 * shot: its cargo is lost then, and a new train comes after a while. Goods on
 * a train belong to no base and count in no stock.
 *
 * A train also has a tank wagon of fuel. It fills up at stations and refuels
 * vehicles beside its track (SupplySystem), stops for an empty one, and goes
 * out for it when there is nothing to carry.
 */

import { FACTION_IDS } from "../../data/gameData.js";
import { BASE_REACH_TILES, atBase, baseAt, baseOfDepot } from "../../game/baseStocks.js";
import { lineKey, lineOrder, planFlowWithTargets } from "../../game/lineOrders.js";
import { addFactionResource } from "../../game/matchState.js";
import { factionOfSide, sidesOfMatch } from "../../game/players.js";
import { upgradeEffects } from "../../game/upgrades.js";
import {
    AIComponent, BuildingComponent, CommandComponent, Component, HealthComponent, MovementComponent, SelectableComponent,
    TransformComponent, UnitComponent, VelocityComponent
} from "../Component.js";
import { System } from "../System.js";
import { sideOf } from "../combat/targeting.js";
import { FuelComponent, SupplySourceComponent } from "../supply/fuel.js";
import { takeBaseFuel } from "../supply/SupplySystem.js";
import { MobileMineComponent } from "./MobileMineSystem.js";
import { distanceToPath, isPumpingRig, linesOf } from "./NetworkLines.js";
import { buildRailwayCenterline, pointsFromSamples } from "./lineGeometry.js";
import { getStationExpansionSummary } from "../building/BuildingParts.js";

/** World steps between two looks at the lines and between two strokes of a pump. */
const CHECK_STEPS = 5;
/** Smaller differences between two bases are left alone, so that nothing swings to and fro. */
const EVEN_ENOUGH = 0.5;

export class TrainComponent extends Component {
    constructor(kind = "railway", from = 0, to = 0) {
        super();
        this.kind = kind;
        this.from = from;
        this.to = to;
        this.distance = 0; // tiles along the track from the older station
        this.heading = 1; // 1 to the younger station, -1 back
        this.moving = false;
        this.wait = 0; // seconds until it is loaded
        this.cargo = {};
    }
}

/** An empty vehicle that waits for fuel. An unpacked mine needs none. */
const isStranded = (entity) => entity.active && entity.getComponent(FuelComponent).stranded
    && !entity.getComponent(MobileMineComponent)?.unpacked;

/** A point on a path of points, `distance` along it, and the direction there. */
export function pointAlong(points, distance) {
    let left = distance;
    for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        if (left <= length || i === points.length - 1) {
            const t = length > 0 ? Math.min(1, left / length) : 0;
            return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) };
        }
        left -= length;
    }
    return { ...points[0], angle: 0 };
}

export const pathLength = (points) => points.slice(1).reduce((sum, { x, y }, i) => sum + Math.hypot(x - points[i].x, y - points[i].y), 0);

export class TransportSystem extends System {
    /** @param {BaseBuildingSystem} options.base - knows what each base still has to pay */
    constructor(world, { match, rules, base, entityFactory, tileSize = 48 }) {
        super(world);
        this.requiredComponents = [TrainComponent, TransformComponent];
        this.priority = 2.7;
        Object.assign(this, { match, rules, base, entityFactory, tileSize });
        this.lines = new Map(); // faction -> its lines, see readLines
        this.piped = new Set(); // ids of the rigs that a pipe took oil from in this stroke
        this.flows = new Map(); // key of a pipe -> what it moved last, for the picture
        if (!match.trainDue) match.trainDue = {}; // key of a railway -> match seconds when its next train comes
    }

    shiftPosition() {
        this.lines.clear();
    }

    /** The faction's lines that carry materials, with their path in pixels and the bases at both ends. */
    readLines(faction) {
        const effects = upgradeEffects(this.match, faction, this.rules);
        return linesOf(this.world, faction).map((line) => {
            const rule = this.rules.lines[line.kind];
            for (const post of line.posts.values()) {
                post.getComponent(BuildingComponent).buried = effects.buried.includes(line.kind);
            }
            const ends = [line.from, line.to].map((id) => this.world.getEntityById(id));
            const points = [];
            if (rule.carries && ends.every((end) => end?.active)) {
                const rawPosts = line.tiles.map(([x, y]) => ({ x: (x + 0.5) * this.tileSize, y: (y + 0.5) * this.tileSize }));
                if (line.kind === "railway") {
                    points.push(...pointsFromSamples(buildRailwayCenterline(ends[0], rawPosts, ends[1], this.tileSize, this.base?.buildingDefs)));
                } else {
                    const at = (end) => {
                        const { x, y } = end.getComponent(TransformComponent);
                        return { x, y };
                    };
                    points.push(at(ends[0]), ...rawPosts, at(ends[1]));
                }
            }
            return { ...line, rule, effects, points };
        }).filter(({ rule }) => rule.carries);
    }

    /** The base at an end of a line, or null when no base is near. */
    baseOf(faction, id) {
        const own = baseOfDepot(this.match, faction, id);
        if (own) return own;
        const at = this.world.getEntityById(id)?.getComponent(TransformComponent);
        return at ? baseAt(this.match, faction, at.x, at.y, BASE_REACH_TILES * this.tileSize) : null;
    }

    /** Sum cargo currently carried by active trains belonging to `faction` on `line`. */
    inTransitForLine(faction, line) {
        const a = {};
        const b = {};
        const key = lineKey(line);
        for (const entity of this.entities) {
            if (!entity.active || sideOf(entity) !== faction) continue;
            const train = entity.getComponent(TrainComponent);
            if (!train || lineKey(train) !== key || !train.cargo) continue;
            const bucket = train.heading > 0 ? b : a;
            for (const [type, amount] of Object.entries(train.cargo)) {
                if (amount > 0) bucket[type] = (bucket[type] || 0) + amount;
            }
        }
        return { a, b };
    }

    /** What a line should move now, for each material it carries. Above zero runs from its first end to its second. */
    flowsOf(faction, line) {
        const [a, b] = [this.baseOf(faction, line.from), this.baseOf(faction, line.to)];
        if (!a || !b || a === b) return { a, b, flows: [] };
        const { mode, stopped, targets } = lineOrder(this.match, faction, line);
        const needs = [a, b].map((base) => this.base.needOf(faction, base));
        const inTransit = this.inTransitForLine(faction, line);
        const flows = line.rule.carries.filter((type) => !stopped.includes(type)).map((type) => ({
            type,
            ...planFlowWithTargets({
                stock: { a: a.goods[type], b: b.goods[type] },
                need: { a: needs[0][type] ?? 0, b: needs[1][type] ?? 0 },
                inTransit: { a: inTransit.a[type] || 0, b: inTransit.b[type] || 0 },
                mode,
                target: targets?.[type] ?? null
            })
        }));
        return { a, b, flows };
    }

    /** The rig that a pipe starts at, with the base it runs to, or null for a pipe between two bases. */
    rigOf(faction, line) {
        const ends = [line.from, line.to].map((id) => this.world.getEntityById(id));
        const index = ends.findIndex((end) => isPumpingRig(end, line.rule));
        return index < 0 ? null : { rig: ends[index], base: this.baseOf(faction, ends[1 - index].id), direction: index === 0 ? 1 : -1 };
    }

    /** From a rig's store to the base. Only stopping the line holds it back. */
    pumpFromRig(faction, line, { rig, base, direction }, seconds) {
        const mine = rig.getComponent(MobileMineComponent);
        const { mode, stopped } = lineOrder(this.match, faction, line);
        if (!base || mode === "off" || stopped.includes(mine.resourceType)) {
            this.flows.delete(lineKey(line));
            return;
        }
        this.piped.add(rig.id);
        const size = Math.min(line.rule.rigPerSecond * line.effects.speed * seconds, mine.storedAmount);
        mine.storedAmount -= size;
        atBase(this.match, faction, base, (stock) => addFactionResource(stock, faction, mine.resourceType, size));
        this.flows.set(lineKey(line), direction * size);
    }

    /** Tell every rig whether a pipe takes its oil: tankers only come to the others. */
    markPiped() {
        for (const entity of this.world.getEntitiesWith(MobileMineComponent)) {
            entity.getComponent(MobileMineComponent).piped = this.piped.has(entity.id);
        }
    }

    pump(faction, line, seconds) {
        const fromRig = this.rigOf(faction, line);
        if (fromRig) {
            this.pumpFromRig(faction, line, fromRig, seconds);
            return;
        }
        const { a, b, flows } = this.flowsOf(faction, line);
        let moved = 0;
        const most = line.rule.perSecond * line.effects.speed * seconds;
        for (const { type, amount, urgent } of flows) {
            if (!urgent && Math.abs(amount) < EVEN_ENOUGH) continue;
            const size = Math.min(most, Math.abs(amount));
            const [giver, taker] = amount > 0 ? [a, b] : [b, a];
            giver.goods[type] = Math.max(0, giver.goods[type] - size);
            taker.goods[type] += size;
            moved = Math.sign(amount) * size;
        }
        this.flows.set(lineKey(line), moved);
    }

    // ---- trains ------------------------------------------------------------

    addTrain(faction, line, { startAtEnd = false } = {}) {
        const start = startAtEnd ? line.points[line.points.length - 1] : line.points[0];
        const entity = this.entityFactory.createUnit(line.rule.train.unit, start.x, start.y, faction);
        // It runs on its track and takes no orders
        for (const part of [VelocityComponent, MovementComponent, SelectableComponent, CommandComponent, AIComponent]) {
            if (entity.hasComponent(part)) entity.removeComponent(part);
        }
        const tc = new TrainComponent(line.kind, line.from, line.to);
        if (startAtEnd) {
            tc.distance = pathLength(line.points) / this.tileSize;
            tc.heading = -1;
        }
        entity.addComponent(tc);
        entity.getComponent(SupplySourceComponent).stock = 0; // the station fills it, so a new train is no free fuel
        this.world.refreshEntity(entity);
        return entity;
    }

    /** Station expansion summary for both endpoints of a railway line (B20/EC42). */
    stationMetricsFor(line) {
        const defs = this.base?.buildingDefs ?? null;
        const fromE = this.world.getEntityById(line.from);
        const toE = this.world.getEntityById(line.to);
        const from = getStationExpansionSummary(this.world, fromE, defs, this.tileSize);
        const to = getStationExpansionSummary(this.world, toE, defs, this.tileSize);
        const wagonSlots = Math.max(1, Math.min(from.wagonSlots, to.wagonSlots));
        const maxTrains = 1 + Math.min(2, (from.extraTrains || 0) + (to.extraTrains || 0));
        return { from, to, wagonSlots, maxTrains };
    }

    /** Up to `maxTrains` on a standing railway (1 base + passing sidings). */
    keepTrains(faction, lines) {
        const running = new Map(); // lineKey -> entity[]
        for (const entity of this.entities) {
            if (entity.active && sideOf(entity) === faction) {
                const key = lineKey(entity.getComponent(TrainComponent));
                const list = running.get(key) ?? [];
                list.push(entity);
                running.set(key, list);
            }
        }
        const tracks = new Map(lines.filter(({ rule }) => rule.train).map((line) => [lineKey(line), line]));
        for (const [key, list] of running) {
            const line = tracks.get(key);
            for (const entity of list) {
                if (entity.getComponent(HealthComponent).isDead) {
                    entity.active = false;
                    continue;
                }
                if (!line || line.points.length === 0) {
                    entity.active = false; // the World removes it at the end of this step
                    continue;
                }
                // Armour bought later goes on trains that run already
                const health = entity.getComponent(HealthComponent);
                const full = Math.round(this.base.unitHealth(line.rule.train.unit) * line.effects.trainHealth);
                if (full !== health.maxHealth) {
                    health.currentHealth = health.currentHealth * full / health.maxHealth;
                    health.maxHealth = full;
                }
            }
            running.set(key, list.filter((e) => e.active));
        }
        const { trainDue } = this.match;
        const now = this.world.simTimeMs / 1000;
        for (const [key, line] of tracks) {
            const dueKey = `${faction}:${key}`;
            const live = running.get(key) ?? [];
            const { maxTrains } = this.stationMetricsFor(line);
            if (live.length >= 1) {
                trainDue[dueKey] = null;
                // Spawn extra trains unlocked by passing sidings (staggered at opposite end).
                if (line.stands && live.length < maxTrains && line.points.length > 0) {
                    for (let i = live.length; i < maxTrains; i++) {
                        this.addTrain(faction, line, { startAtEnd: i % 2 === 1 });
                    }
                }
            } else if (line.stands) {
                // Null: there was a train and it is gone. Missing: a new track, which comes with its train
                if (trainDue[dueKey] === null) trainDue[dueKey] = now + line.rule.train.replaceSeconds;
                if ((trainDue[dueKey] ?? 0) <= now) {
                    const first = this.addTrain(faction, line);
                    for (let i = 1; i < maxTrains; i++) {
                        this.addTrain(faction, line, { startAtEnd: i % 2 === 1 });
                    }
                    void first;
                }
            }
        }
        for (const dueKey of Object.keys(trainDue)) {
            if (dueKey.startsWith(`${faction}:`) && !tracks.has(dueKey.slice(faction.length + 1))) delete trainDue[dueKey];
        }
    }

    unload(faction, train, base) {
        if (!base) return;
        atBase(this.match, faction, base, (stock) => {
            for (const [type, amount] of Object.entries(train.cargo)) addFactionResource(stock, faction, type, amount);
        });
        train.cargo = {};
    }

    /** Fill the train with whole units, scaled by `min(fromWagons, toWagons)`. Returns whether it should leave. */
    load(faction, train, line) {
        const { a, b, flows } = this.flowsOf(faction, line);
        const atFirst = train.heading > 0;
        const base = atFirst ? a : b;
        const { wagonSlots } = this.stationMetricsFor(line);
        const capacity = line.rule.train.capacity * wagonSlots;
        const ahead = flows.map(({ amount, ...flow }) => ({ ...flow, amount: Math.floor(atFirst ? amount : -amount) }));
        let room = capacity;
        const wanted = ahead.filter(({ amount }) => amount >= 1).sort((p, q) => q.urgent - p.urgent || q.amount - p.amount);
        for (const { type, amount } of wanted) {
            const size = Math.min(room, amount, Math.floor(base.goods[type]));
            if (size < 1) continue;
            atBase(this.match, faction, base, (stock) => addFactionResource(stock, faction, type, -size));
            train.cargo[type] = (train.cargo[type] || 0) + size;
            room -= size;
        }
        // Nothing to take, but the other side has something for us: fetch it
        return room < capacity || ahead.some(({ amount }) => amount <= -1);
    }

    /** Fill the tank wagon at a station, unit by unit, from the base there (scaled by `rail-ramp`). */
    fillTank(faction, entity, line, seconds) {
        const train = entity.getComponent(TrainComponent);
        const tank = entity.getComponent(SupplySourceComponent);
        const station = this.world.getEntityById(train.heading > 0 ? line.from : line.to);
        if (!station || !this.baseOf(faction, station.id)) return;
        const metrics = this.stationMetricsFor(line);
        const refuelMult = (train.heading > 0 ? metrics.from.refuelRateMultiplier : metrics.to.refuelRateMultiplier) || 1;
        const { fuel } = this.rules.supply;
        const fuelResource = fuel[factionOfSide(this.match, faction)] ?? "diesel";
        tank.buffer = Math.min(tank.buffer + (tank.capacity * refuelMult * seconds) / line.rule.train.loadSeconds, tank.capacity - tank.stock);
        while (tank.buffer >= 1 && takeBaseFuel(this.match, faction, fuelResource, 1, station)) {
            tank.stock += 1;
            tank.buffer -= 1;
        }
        tank.buffer = Math.min(tank.buffer, 1); // what a dry base could not give is not owed later
    }

    /** The side's empty vehicles that a train on this line reaches from its track. */
    readStranded(faction, line) {
        if (!line.rule.train || line.points.length === 0 || lineOrder(this.match, faction, line).mode === "off") return [];
        const { radius } = this.entityFactory.gameData.getUnitInfo(line.rule.train.unit).supply;
        return this.world.getEntitiesWith(FuelComponent, TransformComponent).filter((entity) => sideOf(entity) === faction
            && isStranded(entity)
            && distanceToPath(entity.getComponent(TransformComponent), line.points) <= (radius - 0.5) * this.tileSize);
    }

    /** Whether an empty vehicle beside the train is being filled up. */
    isServing(entity, line) {
        const { stock, radius } = entity.getComponent(SupplySourceComponent);
        if (stock <= 0) return false;
        const { x, y } = entity.getComponent(TransformComponent);
        return line.stranded.some((other) => {
            const at = other.getComponent(TransformComponent);
            return isStranded(other) && Math.hypot(at.x - x, at.y - y) <= radius * this.tileSize;
        });
    }

    runTrain(entity, line, seconds) {
        const train = entity.getComponent(TrainComponent);
        const transform = entity.getComponent(TransformComponent);
        const faction = sideOf(entity) ?? entity.getComponent(UnitComponent).faction;
        transform.storePrevious();
        if (!line?.stands) return; // a torn track stops it until it is mended
        const { tilesPerSecond, loadSeconds } = line.rule.train;
        const length = pathLength(line.points) / this.tileSize;
        if (!train.moving) {
            const metrics = this.stationMetricsFor(line);
            const activeStation = train.heading > 0 ? metrics.from : metrics.to;
            // Extra trains hold safely at the station if a passing siding was destroyed.
            const key = lineKey(train);
            const mySiblings = [...this.entities].filter((e) => e.active && sideOf(e) === faction && lineKey(e.getComponent(TrainComponent)) === key).sort((a, b) => a.id - b.id);
            const slotIndex = mySiblings.indexOf(entity);
            if (slotIndex >= metrics.maxTrains) {
                train.wait = 1;
                return;
            }
            this.fillTank(faction, entity, line, seconds);
            train.wait -= seconds * (activeStation.loadSpeedMultiplier || 1);
            if (train.wait > 0) return;
            const isNeeded = line.stranded.length > 0 && entity.getComponent(SupplySourceComponent).stock > 0;
            if (!this.load(faction, train, line) && !isNeeded) {
                train.wait = 1;
                return;
            }
            train.moving = true;
        }
        if (this.isServing(entity, line)) return;
        train.distance = Math.min(length, Math.max(0, train.distance + train.heading * tilesPerSecond * line.effects.speed * seconds));
        const { x, y, angle } = pointAlong(line.points, train.distance * this.tileSize);
        Object.assign(transform, { x, y, rotation: train.heading > 0 ? angle : angle + Math.PI });
        if (train.distance !== (train.heading > 0 ? length : 0)) return;
        this.unload(faction, train, this.baseOf(faction, train.heading > 0 ? train.to : train.from));
        train.heading = -train.heading;
        train.moving = false;
        train.wait = loadSeconds;
    }

    update(deltaTime) {
        const stroke = this.world.tick % CHECK_STEPS === 0;
        if (stroke || this.lines.size === 0) {
            // A loaded match only looks here and pumps with the next stroke, like the match that was saved
            const pumped = stroke ? CHECK_STEPS * deltaTime : 0;
            this.piped.clear();
            for (const faction of sidesOfMatch(this.match, FACTION_IDS)) {
                const lines = this.readLines(faction);
                for (const line of lines) line.stranded = this.readStranded(faction, line);
                this.lines.set(faction, lines);
                for (const line of lines) {
                    if (line.stands && line.rule.perSecond) this.pump(faction, line, pumped);
                    else this.flows.delete(lineKey(line));
                }
                this.keepTrains(faction, lines);
            }
            this.markPiped();
        }
        for (const entity of [...this.entities].sort((a, b) => a.id - b.id)) {
            if (!entity.active) continue;
            const key = lineKey(entity.getComponent(TrainComponent));
            const ownerSide = sideOf(entity) ?? entity.getComponent(UnitComponent).faction;
            const line = this.lines.get(ownerSide)?.find((candidate) => lineKey(candidate) === key);
            this.runTrain(entity, line, deltaTime);
        }
    }
}
