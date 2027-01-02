import { getStationExpansionSummary } from "../building/BuildingParts.js";
/**
 * Moves materials between bases along pipelines and railways. Which way and
 * how much is decided in lineOrders.js.
 *
 * A pipe moves its diesel bit by bit. One that starts at an oil rig takes from
 * the rig's own store, so that rig needs no tanker. A railway has one train
 * consist (locomotive + 1..N coupled carriages following two-bogie chords on
 * `buildRailwayCenterline`, EC77), which can be shot: its cargo is lost then,
 * and a new train comes after a while. Goods on a train belong to no base and
 * count in no stock.
 *
 * A train also has a tank wagon of fuel. It fills up at stations and refuels
 * vehicles beside its track (SupplySystem), stops for an empty one, and goes
 * out for it when there is nothing to carry.
 */

import { FACTION_IDS } from "../../data/gameData.js";
import { BASE_REACH_TILES, atBase, baseAt, baseOfDepot } from "../../game/baseStocks.js";
import { recordGoodsIn } from "../../game/setEnd.js";
import { workLightSpeedMultiplier } from "../../game/baseLights.js";
import { lineKey, lineOrder, planFlowWithTargets } from "../../game/lineOrders.js";
import { canWagonCarryMaterial, onHitBehaviorFor, wagonKindForMaterial } from "../../game/materialTransport.js";
import { addFactionResource } from "../../game/matchState.js";
import { factionOfSide, sidesOfMatch } from "../../game/players.js";
import { allocateMixedCargo } from "../../game/supplyReasons.js";
import { upgradeEffects } from "../../game/upgrades.js";
import {
    AIComponent, BuildingComponent, CommandComponent, Component, HealthComponent, MovementComponent, SelectableComponent,
    TransformComponent, UnitComponent, VelocityComponent
} from "../Component.js";
import { System } from "../System.js";
import { startOilFire } from "../combat/OilFireSystem.js";
import { sideOf } from "../combat/targeting.js";
import { FuelComponent, SupplySourceComponent } from "../supply/fuel.js";
import { takeBaseFuel } from "../supply/SupplySystem.js";
import { MobileMineComponent } from "./MobileMineSystem.js";
import { ContainerQuayComponent, isContainerQuay, quayTotalsByMaterial } from "../building/containerQuay.js";
import { distanceToPath, isPumpingRig, linesOf } from "./NetworkLines.js";
import { buildRailwayCenterline, pointsFromSamples } from "./lineGeometry.js";
import { isTrainUnderStationRoof } from "./stationTrack.js";
import {
    buildArcLengthTable,
    computeConsistPoses,
    consistTravelBounds,
    createConsistSpecs,
    extractWagonKinds,
    sampleCenterlineAt,
    stepConsistDistance
} from "./trainConsist.js";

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
        this.distance = 0; // tiles along the track from the older station (consist center)
        this.heading = 1; // 1 to the younger station, -1 back
        this.moving = false;
        this.wait = 0; // seconds until it is loaded
        this.escortShare = 1; // of its speed, while it waits for its guards (U47)
        this.ownPace = 0; // tiles a second without them
        this.justUnloadedCargo = false; // EC69: true only right after unloading cargo at a station
        this.cargo = {};
        // EC77 articulated consist metadata (car 0 = locomotive)
        this.carIndex = 0;
        this.carRole = "engine";
        this.wagonKind = "engine";
        this.consist = null; // serializable wagon-kind list (e.g. ["freight"])
        this.carriageIds = []; // entity IDs of linked TrainCarComponent entities
        this.travelAngle = 0;
        this.isLeading = true;
        this.isTrailing = false;
        this.frontCoupler = null;
        this.rearCoupler = null;
        this.underRoof = false;
        this.roofStationFootY = null;
        this.stoppedForTornTrack = false;
        this.syncedHealth = null;
        // EC56 typed per-wagon loads & legacy save migration flag
        this.wagonLoads = []; // [{ carIndex, wagonKind, resourceType, amount }]
        this.legacyUntypedCargo = false;
    }
}

/** Trailing carriage linked to a `TrainComponent` locomotive (EC77). */
export class TrainCarComponent extends Component {
    constructor(trainEntityId = 0, carIndex = 1, wagonKind = "freight", kind = "railway", from = 0, to = 0) {
        super();
        this.trainEntityId = trainEntityId;
        this.carIndex = carIndex;
        this.carRole = "carriage";
        this.wagonKind = wagonKind;
        this.kind = kind;
        this.from = from;
        this.to = to;
        this.moving = false;
        this.heading = 1;
        this.travelAngle = 0;
        this.isLeading = false;
        this.isTrailing = false;
        this.frontCoupler = null;
        this.rearCoupler = null;
        this.lengthTiles = 1.4;
        this.underRoof = false;
        this.roofStationFootY = null;
        this.syncedHealth = null;
        this.cargoType = null;
        this.cargoAmount = 0;
        this.cargoCapacity = 12;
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

/** Compute station roof overlap and roof sort depth (`footY`) for a single rail car pose. */
function evaluateCarRoof(carPose, stationEntities, tileSize) {
    let underRoof = false;
    let roofStationFootY = null;
    for (const station of stationEntities) {
        if (!station?.active) continue;
        const tr = station.getComponent(TransformComponent);
        const b = station.getComponent(BuildingComponent);
        if (!tr || !b) continue;
        const fw = b.footprintWidth || 3 * tileSize;
        const fh = b.footprintHeight || 2 * tileSize;
        const axis = fh > fw ? "vertical" : "horizontal";
        const longTiles = Math.max(fw, fh) / tileSize;
        const shortTiles = Math.min(fw, fh) / tileSize;
        if (isTrainUnderStationRoof(carPose, { x: tr.x, y: tr.y, axis, longTiles, shortTiles }, tileSize)) {
            underRoof = true;
            const footY = tr.y + fh / 2;
            if (roofStationFootY === null || footY > roofStationFootY) {
                roofStationFootY = footY;
            }
        }
    }
    return { underRoof, roofStationFootY };
}

/** Find the nearest torn-track break arc distance (in tiles) ahead of the leading car, if any. */
function findBrokenTrackDistanceTiles(line, currentCenterTiles, heading, halfConsistTiles, tileSize) {
    if (!line || line.stands || !Array.isArray(line.tiles) || !line.points?.length) return null;
    const totalPosts = line.tiles.length;
    if (totalPosts === 0) return null;
    const missing = [];
    for (let i = 0; i < totalPosts; i++) {
        const post = line.posts?.get?.(i);
        if (!post || !post.active) {
            const [tx, ty] = line.tiles[i];
            missing.push({ x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize });
        }
    }
    if (missing.length === 0) return null;

    // Project each missing post onto the centerline by closest point
    let bestAhead = null;
    const table = buildArcLengthTable(line.points);
    const totalTiles = table.totalLength / tileSize;
    const steps = Math.max(2, Math.ceil(totalTiles * 2));
    const leadNose = heading >= 0 ? currentCenterTiles + halfConsistTiles : currentCenterTiles - halfConsistTiles;

    for (const m of missing) {
        let bestD2 = Infinity;
        let bestArcTiles = null;
        for (let s = 0; s <= steps; s++) {
            const arcTiles = (s / steps) * totalTiles;
            const p = sampleCenterlineAt(table, arcTiles * tileSize);
            const dx = p.x - m.x;
            const dy = p.y - m.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
                bestD2 = d2;
                bestArcTiles = arcTiles;
            }
        }
        if (bestArcTiles === null) continue;
        if (heading >= 0 && bestArcTiles >= leadNose - 0.5) {
            if (bestAhead === null || bestArcTiles < bestAhead) bestAhead = bestArcTiles;
        } else if (heading < 0 && bestArcTiles <= leadNose + 0.5) {
            if (bestAhead === null || bestArcTiles > bestAhead) bestAhead = bestArcTiles;
        }
    }
    return bestAhead;
}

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

    /** Endpoint stock for a railway/line end: a real base, or an out-of-base container quay's physical stacks (NV17). */
    endpointStockOf(faction, id) {
        const base = this.baseOf(faction, id);
        if (base) return base;
        const ent = this.world.getEntityById(id);
        if (!isContainerQuay(ent, this.base?.buildingDefs)) return null;
        const quay = ent.getComponent?.(ContainerQuayComponent);
        if (!quay) return null;
        return {
            isQuay: true,
            entity: ent,
            id: ent.id,
            goods: quayTotalsByMaterial(quay)
        };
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

    /** Sum cargo currently carried by active trains belonging to `faction` heading to `targetBase` across all lines (EC69). */
    inTransitToBase(faction, targetBase) {
        const totals = {};
        if (!targetBase || targetBase.isQuay) return totals;
        for (const entity of this.entities) {
            if (!entity.active || sideOf(entity) !== faction) continue;
            const train = entity.getComponent(TrainComponent);
            if (!train?.cargo) continue;
            const destId = train.heading > 0 ? train.to : train.from;
            if (this.baseOf(faction, destId) !== targetBase) continue;
            for (const [type, amount] of Object.entries(train.cargo)) {
                if (amount > 0) totals[type] = (totals[type] || 0) + amount;
            }
        }
        return totals;
    }

    /** True when a standing pipeline or sea-pipe carrying diesel joins bases `baseA` and `baseB`. */
    hasStandingDieselPipeBetween(faction, baseA, baseB) {
        if (!baseA || !baseB || baseA === baseB) return false;
        const lines = this.lines.get(faction);
        if (!Array.isArray(lines)) return false;
        for (const line of lines) {
            if (!line?.stands || (line.kind !== "pipeline" && line.kind !== "sea-pipe")) continue;
            const order = lineOrder(this.match, faction, line);
            if (order.mode === "off" || order.stopped.includes("diesel")) continue;
            const la = this.baseOf(faction, line.from);
            const lb = this.baseOf(faction, line.to);
            if ((la === baseA && lb === baseB) || (la === baseB && lb === baseA)) {
                return true;
            }
        }
        return false;
    }

    /** What a line should move now, for each material it carries. Above zero runs from its first end to its second. */
    flowsOf(faction, line) {
        const [a, b] = [this.endpointStockOf(faction, line.from), this.endpointStockOf(faction, line.to)];
        if (!a || !b || a === b) return { a, b, flows: [] };
        const { mode, stopped, targets } = lineOrder(this.match, faction, line);
        const lineTransit = this.inTransitForLine(faction, line);

        // NV17: if one end is an out-of-base container quay, drain its stacks to the connected base.
        if (a.isQuay !== b.isQuay && line.kind === "railway") {
            const sign = a.isQuay ? 1 : -1;
            const quayEnd = a.isQuay ? a : b;
            const flows = line.rule.carries.filter((type) => !stopped.includes(type)).map((type) => {
                if (mode === "off") return { type, amount: 0, urgent: false, blockedReason: null };
                if (mode === "forward" && sign < 0) return { type, amount: 0, urgent: false, blockedReason: null };
                if (mode === "back" && sign > 0) return { type, amount: 0, urgent: false, blockedReason: null };
                const sent = a.isQuay ? (lineTransit.b[type] || 0) : (lineTransit.a[type] || 0);
                const avail = Math.max(0, (quayEnd.goods[type] || 0) - sent);
                return { type, amount: sign * avail, urgent: avail > 0, blockedReason: null };
            });
            return { a, b, flows };
        }
        if (a.isQuay && b.isQuay) return { a, b, flows: [] };

        const inTransit = {
            a: this.inTransitToBase(faction, a),
            b: this.inTransitToBase(faction, b)
        };
        const needs = [a, b].map((base) => this.base.needOf(faction, base));
        const pipeCarriesDiesel = line.kind === "railway" && this.hasStandingDieselPipeBetween(faction, a, b);
        const flows = line.rule.carries.filter((type) => !stopped.includes(type)).map((type) => {
            const raw = planFlowWithTargets({
                stock: { a: a.goods[type], b: b.goods[type] },
                need: { a: needs[0][type] ?? 0, b: needs[1][type] ?? 0 },
                inTransit: { a: inTransit.a[type] || 0, b: inTransit.b[type] || 0 },
                mode,
                target: targets?.[type] ?? null
            });
            // EC56: where both a standing pipeline and railway join two bases, pipeline goes first for diesel
            if (pipeCarriesDiesel && type === "diesel" && !raw.urgent) {
                const pipeRule = this.rules.lines?.pipeline;
                const tripSeconds = line.points?.length >= 2 && line.rule?.train?.tilesPerSecond
                    ? (pathLength(line.points) / this.tileSize) / line.rule.train.tilesPerSecond
                    : 24;
                const pipeCap = Math.max(12, (pipeRule?.perSecond ?? 0.5) * (line.effects?.speed ?? 1) * Math.max(24, tripSeconds));
                const reduced = Math.max(0, Math.abs(raw.amount) - pipeCap);
                return { type, ...raw, amount: Math.sign(raw.amount) * reduced };
            }
            return { type, ...raw };
        });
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
        recordGoodsIn(this.match, faction, size);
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

    /** Resolve the ordered car specs for a locomotive and line rule. */
    consistSpecsFor(train, line) {
        const ruleConsist = line?.rule?.train?.consist ?? null;
        if (Array.isArray(train?.consist) && train.consist.length > 0) {
            return createConsistSpecs(train.consist, ruleConsist || {});
        }
        return createConsistSpecs(ruleConsist);
    }

    /** Return active linked carriage entities for a locomotive, sorted by `carIndex`. */
    carriagesOf(entity) {
        const train = entity?.getComponent?.(TrainComponent);
        if (!train || !Array.isArray(train.carriageIds) || train.carriageIds.length === 0) return [];
        const cars = [];
        for (const id of train.carriageIds) {
            const car = this.world.getEntityById(id);
            if (car?.active && car.hasComponent(TrainCarComponent)) {
                cars.push(car);
            }
        }
        cars.sort((a, b) => (a.getComponent(TrainCarComponent)?.carIndex ?? 0) - (b.getComponent(TrainCarComponent)?.carIndex ?? 0));
        return cars;
    }

    /** Spawn a single linked carriage entity attached to `engineEntity`. */
    createCarEntity(faction, line, engineEntity, carSpec, pose) {
        const x = pose?.x ?? engineEntity.getComponent(TransformComponent).x;
        const y = pose?.y ?? engineEntity.getComponent(TransformComponent).y;
        const car = typeof this.entityFactory.createTrainCar === "function"
            ? this.entityFactory.createTrainCar(line.rule.train.unit, x, y, faction, {
                carRole: carSpec.role || "carriage",
                wagonKind: carSpec.wagonKind || "freight"
            })
            : this.entityFactory.createUnit(line.rule.train.unit, x, y, faction);

        for (const part of [VelocityComponent, MovementComponent, SelectableComponent, CommandComponent, AIComponent, SupplySourceComponent]) {
            if (car.hasComponent(part)) car.removeComponent(part);
        }
        const carComp = new TrainCarComponent(
            engineEntity.id,
            carSpec.index,
            carSpec.wagonKind || "freight",
            line.kind,
            line.from,
            line.to
        );
        carComp.lengthTiles = carSpec.lengthTiles;
        if (pose) {
            carComp.travelAngle = pose.travelAngle;
            carComp.isLeading = pose.isLeading;
            carComp.isTrailing = pose.isTrailing;
            carComp.frontCoupler = { ...pose.frontCoupler };
            carComp.rearCoupler = { ...pose.rearCoupler };
        }
        car.addComponent(carComp);

        // Mirror locomotive health (and upgrade scaling) onto each carriage
        const engHealth = engineEntity.getComponent(HealthComponent);
        const carHealth = car.getComponent(HealthComponent);
        if (engHealth && carHealth) {
            carHealth.maxHealth = engHealth.maxHealth;
            carHealth.currentHealth = engHealth.currentHealth;
            carComp.syncedHealth = engHealth.currentHealth;
        }

        const carTr = car.getComponent(TransformComponent);
        if (carTr && pose) {
            Object.assign(carTr, { x: pose.x, y: pose.y, rotation: pose.chordAngle });
            carTr.storePrevious();
        }

        this.world.refreshEntity(car);
        return car;
    }

    /** Ensure a locomotive has all linked carriage entities matching its consist spec (handles spawn & legacy save migration). */
    ensureConsistCars(faction, entity, line) {
        const train = entity.getComponent(TrainComponent);
        if (!train || !line?.rule?.train) return [];

        const specs = this.consistSpecsFor(train, line);
        const carriageSpecs = specs.slice(1);
        if (!Array.isArray(train.consist) || train.consist.length === 0) {
            train.consist = extractWagonKinds(specs);
        }
        // EC56 older-save migration: preserve untyped cargo already aboard until unloaded
        const hasUntypedCargo = train.cargo && Object.values(train.cargo).some((v) => v > 0);
        if (hasUntypedCargo && (!Array.isArray(train.wagonLoads) || train.wagonLoads.length === 0)) {
            train.legacyUntypedCargo = true;
        }

        // Map existing active carriage entities by carIndex
        const existingByIndex = new Map();
        const currentIds = Array.isArray(train.carriageIds) ? train.carriageIds : [];
        for (const id of currentIds) {
            const car = this.world.getEntityById(id);
            const comp = car?.active ? car.getComponent(TrainCarComponent) : null;
            if (comp && comp.trainEntityId === entity.id && !existingByIndex.has(comp.carIndex)) {
                existingByIndex.set(comp.carIndex, car);
            } else if (car?.active && car.hasComponent(TrainCarComponent)) {
                car.active = false;
            }
        }
        // Recover any orphaned TrainCarComponent pointing at this locomotive (e.g. partial save restore)
        for (const candidate of this.world.getEntitiesWith(TrainCarComponent)) {
            if (!candidate.active) continue;
            const comp = candidate.getComponent(TrainCarComponent);
            if (comp.trainEntityId === entity.id && !existingByIndex.has(comp.carIndex)) {
                existingByIndex.set(comp.carIndex, candidate);
            }
        }

        let poses = null;
        if (line.points?.length >= 2) {
            const length = pathLength(line.points) / this.tileSize;
            const bounds = consistTravelBounds(length, specs);
            train.distance = Math.min(bounds.maxCenter, Math.max(bounds.minCenter, train.distance));
            poses = computeConsistPoses(line.points, train.distance, specs, {
                tileSize: this.tileSize,
                heading: train.heading
            });
        }

        const nextIds = [];
        const activeCars = [];
        let spawnedAny = false;
        for (let i = 0; i < carriageSpecs.length; i++) {
            const spec = carriageSpecs[i];
            let car = existingByIndex.get(spec.index);
            if (!car) {
                car = this.createCarEntity(faction, line, entity, spec, poses?.cars?.[i + 1] ?? null);
                spawnedAny = true;
            } else {
                const cc = car.getComponent(TrainCarComponent);
                if (cc && cc.wagonKind !== spec.wagonKind) {
                    cc.wagonKind = spec.wagonKind;
                }
            }
            nextIds.push(car.id);
            activeCars.push(car);
        }
        // Deactivate any surplus cars beyond the spec
        for (const [idx, car] of existingByIndex) {
            if (idx > carriageSpecs.length) {
                car.active = false;
            }
        }
        train.carriageIds = nextIds;

        if (spawnedAny && poses) {
            this.applyConsistPoses(entity, activeCars, poses, line, { snapPrevious: true });
        }
        return activeCars;
    }

    /** Deactivate all linked carriage entities belonging to `entity`. */
    deactivateCars(entity) {
        const train = entity?.getComponent?.(TrainComponent);
        if (train && Array.isArray(train.carriageIds)) {
            for (const id of train.carriageIds) {
                const car = this.world.getEntityById(id);
                if (car?.active && car.hasComponent(TrainCarComponent)) car.active = false;
            }
            train.carriageIds = [];
        }
        for (const candidate of this.world.getEntitiesWith(TrainCarComponent)) {
            if (candidate.active && candidate.getComponent(TrainCarComponent).trainEntityId === entity.id) {
                candidate.active = false;
            }
        }
    }

    /** Apply computed two-bogie poses, roof status, couplers, and lead/trail flags to engine and carriages. */
    applyConsistPoses(entity, carEntities, poses, line, { snapPrevious = false } = {}) {
        const train = entity.getComponent(TrainComponent);
        const engTr = entity.getComponent(TransformComponent);
        const stationEntities = line
            ? [this.world.getEntityById(line.from), this.world.getEntityById(line.to)].filter(Boolean)
            : [];

        const engPose = poses.cars[0];
        if (engPose && engTr) {
            Object.assign(engTr, { x: engPose.x, y: engPose.y, rotation: engPose.chordAngle });
            if (snapPrevious) engTr.storePrevious();
            train.travelAngle = engPose.travelAngle;
            train.isLeading = engPose.isLeading;
            train.isTrailing = engPose.isTrailing;
            train.frontCoupler = { ...engPose.frontCoupler };
            train.rearCoupler = { ...engPose.rearCoupler };
            const roof = evaluateCarRoof(engPose, stationEntities, this.tileSize);
            train.underRoof = roof.underRoof;
            train.roofStationFootY = roof.roofStationFootY;
        }

        for (let i = 0; i < carEntities.length; i++) {
            const car = carEntities[i];
            const pose = poses.cars[i + 1];
            if (!car?.active || !pose) continue;
            const carTr = car.getComponent(TransformComponent);
            const carComp = car.getComponent(TrainCarComponent);
            if (carTr) {
                Object.assign(carTr, { x: pose.x, y: pose.y, rotation: pose.chordAngle });
                if (snapPrevious) carTr.storePrevious();
            }
            if (carComp) {
                carComp.moving = train.moving;
                carComp.heading = train.heading;
                carComp.travelAngle = pose.travelAngle;
                carComp.isLeading = pose.isLeading;
                carComp.isTrailing = pose.isTrailing;
                carComp.frontCoupler = { ...pose.frontCoupler };
                carComp.rearCoupler = { ...pose.rearCoupler };
                carComp.lengthTiles = pose.lengthTiles;
                const roof = evaluateCarRoof(pose, stationEntities, this.tileSize);
                carComp.underRoof = roof.underRoof;
                carComp.roofStationFootY = roof.roofStationFootY;
            }
        }
    }

    /** Sync health damage and max-health upgrades across locomotive and all linked carriages. */
    syncConsistHealth(entity, line) {
        const train = entity.getComponent(TrainComponent);
        const engHealth = entity.getComponent(HealthComponent);
        const cars = this.carriagesOf(entity);
        if (!engHealth) return;

        // Collect any damage applied to linked carriages since last sync
        let carDamage = 0;
        for (const car of cars) {
            const ch = car.getComponent(HealthComponent);
            const cc = car.getComponent(TrainCarComponent);
            if (!ch || !cc) continue;
            if (ch.isDead) {
                engHealth.currentHealth = 0;
                engHealth.isDead = true;
                break;
            }
            if (Number.isFinite(cc.syncedHealth) && ch.currentHealth < cc.syncedHealth) {
                carDamage += cc.syncedHealth - ch.currentHealth;
            }
        }
        if (carDamage > 0 && !engHealth.isDead) {
            engHealth.takeDamage(carDamage);
        }

        // Apply armour upgrades (e.g. armoured-trains 3x health) uniformly
        const full = Math.round(this.base.unitHealth(line.rule.train.unit) * line.effects.trainHealth);
        if (full !== engHealth.maxHealth && engHealth.maxHealth > 0) {
            engHealth.currentHealth = engHealth.currentHealth * full / engHealth.maxHealth;
            engHealth.maxHealth = full;
        }
        train.syncedHealth = engHealth.currentHealth;

        if (engHealth.isDead) {
            this.triggerCargoHitEffects(entity, cars, sideOf(entity));
            entity.active = false;
            this.deactivateCars(entity);
            return;
        }

        for (const car of cars) {
            const ch = car.getComponent(HealthComponent);
            const cc = car.getComponent(TrainCarComponent);
            if (!ch || !cc) continue;
            ch.maxHealth = engHealth.maxHealth;
            ch.currentHealth = engHealth.currentHealth;
            ch.isDead = false;
            cc.syncedHealth = engHealth.currentHealth;
        }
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

    addTrain(faction, line, startAtEnd = false) {
        const [start] = line.points;
        const consistRule = line.rule.train.consist ?? null;
        const specs = createConsistSpecs(consistRule);
        const length = pathLength(line.points) / this.tileSize;
        const bounds = consistTravelBounds(length, specs);
        const distance = startAtEnd ? bounds.maxCenter : bounds.minCenter;
        const poses = computeConsistPoses(line.points, distance, specs, {
            tileSize: this.tileSize,
            heading: startAtEnd ? -1 : 1
        });
        const engPose = poses.cars[0];
        const spawnX = engPose?.x ?? start.x;
        const spawnY = engPose?.y ?? start.y;

        const entity = typeof this.entityFactory.createTrainCar === "function"
            ? this.entityFactory.createTrainCar(line.rule.train.unit, spawnX, spawnY, faction, {
                carRole: "engine",
                wagonKind: "engine"
            })
            : this.entityFactory.createUnit(line.rule.train.unit, spawnX, spawnY, faction);

        // It runs on its track and takes no orders
        for (const part of [VelocityComponent, MovementComponent, SelectableComponent, CommandComponent, AIComponent]) {
            if (entity.hasComponent(part)) entity.removeComponent(part);
        }
        const train = new TrainComponent(line.kind, line.from, line.to);
        train.distance = distance;
        train.heading = startAtEnd ? -1 : 1;
        train.consist = extractWagonKinds(specs);
        train.syncedHealth = entity.getComponent(HealthComponent)?.currentHealth ?? null;
        entity.addComponent(train);
        entity.getComponent(SupplySourceComponent).stock = 0; // the station fills it, so a new train is no free fuel
        this.world.refreshEntity(entity);

        const carEntities = [];
        for (let i = 1; i < specs.length; i++) {
            const car = this.createCarEntity(faction, line, entity, specs[i], poses.cars[i]);
            carEntities.push(car);
        }
        train.carriageIds = carEntities.map((c) => c.id);
        this.applyConsistPoses(entity, carEntities, poses, line, { snapPrevious: true });
        return entity;
    }

    /** Trigger EC56 cargo-specific hazard effects when a loaded train or wagon is destroyed. */
    triggerCargoHitEffects(entity, carEntities = [], faction = null) {
        const train = entity?.getComponent?.(TrainComponent);
        if (!train) return [];
        const events = [];
        const engPos = entity.getComponent(TransformComponent) ?? { x: 0, y: 0 };

        const entries = [];
        const carByIndex = new Map();
        for (const car of carEntities) {
            const cc = car?.getComponent?.(TrainCarComponent);
            if (cc) carByIndex.set(cc.carIndex, car);
        }
        if (Array.isArray(train.wagonLoads) && train.wagonLoads.length > 0) {
            for (const load of train.wagonLoads) {
                if (!load?.resourceType || !(load.amount > 0)) continue;
                if (!((train.cargo?.[load.resourceType] || 0) > 0)) continue;
                const car = carByIndex.get(load.carIndex) ?? null;
                const tr = car?.getComponent?.(TransformComponent) ?? engPos;
                entries.push({ car, carIndex: load.carIndex, material: load.resourceType, amount: load.amount, x: tr.x, y: tr.y });
            }
        }
        if (entries.length === 0) {
            for (const car of carEntities) {
                const cc = car?.getComponent?.(TrainCarComponent);
                const tr = car?.getComponent?.(TransformComponent) ?? engPos;
                if (cc && cc.cargoType && cc.cargoAmount > 0) {
                    entries.push({ car, carIndex: cc.carIndex, material: cc.cargoType, amount: cc.cargoAmount, x: tr.x, y: tr.y });
                }
            }
        }
        // Legacy untyped cargo fallback (pre-EC56 loaded train destroyed before unloading)
        if (entries.length === 0 && train.cargo) {
            for (const [material, amount] of Object.entries(train.cargo)) {
                if (amount > 0) entries.push({ car: null, carIndex: 1, material, amount, x: engPos.x, y: engPos.y });
            }
        }
        if (entries.length === 0) return [];

        this.match.cargoHazards ??= [];
        this.match.droppedCrates ??= [];
        const nowMs = Math.trunc(this.world?.simTimeMs ?? 0);

        for (const entry of entries) {
            const onHit = onHitBehaviorFor(entry.material, this.rules);
            const record = {
                kind: onHit,
                material: entry.material,
                amount: entry.amount,
                x: entry.x,
                y: entry.y,
                faction: faction ?? sideOf(entity),
                timeMs: nowMs
            };
            if (onHit === "fire") {
                const fireRule = this.rules.mining?.rigFire ?? { seconds: 10, radius: 2.2, damagePerSecond: 18, edgeDamage: 0.4 };
                startOilFire(this.world, { x: entry.x, y: entry.y }, fireRule);
                record.ignitedAdjacent = carEntities.some((c) => c?.active && c !== entry.car);
            } else if (onHit === "crystal-leak") {
                const leakRadiusPx = 3 * this.tileSize;
                record.radiusTiles = 3;
                record.damagedUnits = 0;
                for (const other of this.world.getEntitiesWith(UnitComponent, HealthComponent, TransformComponent)) {
                    if (!other.active || other.hasComponent(TrainComponent) || other.hasComponent(TrainCarComponent)) continue;
                    const ot = other.getComponent(TransformComponent);
                    const oh = other.getComponent(HealthComponent);
                    if (!oh || oh.isDead) continue;
                    if (Math.hypot(ot.x - entry.x, ot.y - entry.y) <= leakRadiusPx) {
                        oh.takeDamage(15);
                        record.damagedUnits += 1;
                    }
                }
            } else if (onHit === "animals-scatter") {
                record.count = Math.min(6, Math.max(1, Math.round(entry.amount / 2)));
            } else if (onHit === "crates") {
                this.match.droppedCrates.push({
                    id: `train-crate-${nowMs}-${this.match.droppedCrates.length + 1}`,
                    x: entry.x,
                    y: entry.y,
                    cargo: { [entry.material]: entry.amount },
                    ttlSeconds: 120
                });
            }
            this.match.cargoHazards.push(record);
            events.push(record);
        }
        return events;
    }

    /** One train on every standing railway. A lost one is replaced after `replaceSeconds`. */
    keepTrains(faction, lines) {
        const running = new Map();
        for (const entity of this.entities) {
            if (entity.active && sideOf(entity) === faction) {
                const key = lineKey(entity.getComponent(TrainComponent));
                if (!running.has(key)) running.set(key, []);
                running.get(key).push(entity);
            }
        }
        const tracks = new Map(lines.filter(({ rule }) => rule.train).map((line) => [lineKey(line), line]));
        for (const [key, engines] of running) {
            for (const entity of engines) {
                const line = tracks.get(key);
                if (entity.getComponent(HealthComponent).isDead) {
                    this.triggerCargoHitEffects(entity, this.carriagesOf(entity), faction);
                    entity.active = false;
                    this.deactivateCars(entity);
                    continue;
                }
                if (!line || line.points.length === 0) {
                    entity.active = false; // the World removes it at the end of this step
                    this.deactivateCars(entity);
                    continue;
                }
                this.ensureConsistCars(faction, entity, line);
                this.syncConsistHealth(entity, line);
            }
            running.set(key, engines.filter((e) => e.active));
        }
        // Clean up any orphaned carriages whose locomotive no longer exists
        const liveEngineIds = new Set(Array.from(running.values()).flat().map((e) => e.id));
        for (const car of this.world.getEntitiesWith(TrainCarComponent)) {
            if (!car.active || sideOf(car) !== faction) continue;
            const comp = car.getComponent(TrainCarComponent);
            if (!liveEngineIds.has(comp.trainEntityId)) {
                const eng = this.world.getEntityById(comp.trainEntityId);
                if (!eng || !eng.active || !eng.hasComponent(TrainComponent)) {
                    car.active = false;
                }
            }
        }
        const { trainDue } = this.match;
        const now = this.world.simTimeMs / 1000;
        for (const [key, line] of tracks) {
            const dueKey = `${faction}:${key}`;
            const count = running.get(key)?.length ?? 0;
            if (count) {
                trainDue[dueKey] = null;
            } else if (line.stands) {
                // Null: there was a train and it is gone. Missing: a new track, which comes with its train
                if (trainDue[dueKey] === null) trainDue[dueKey] = now + line.rule.train.replaceSeconds;
            }
            if (line.stands && (trainDue[dueKey] ?? 0) <= now) {
                const { maxTrains } = this.stationMetricsFor(line);
                for (let i = count; i < maxTrains; i++) this.addTrain(faction, line, i % 2 === 1);
            }
        }
        for (const dueKey of Object.keys(trainDue)) {
            if (dueKey.startsWith(`${faction}:`) && !tracks.has(dueKey.slice(faction.length + 1))) delete trainDue[dueKey];
        }
    }

    unload(faction, train, base, entity = null) {
        if (!base) return;
        if (base.isQuay && this.world?.containerQuaySystem) {
            for (const [type, amount] of Object.entries(train.cargo)) {
                this.world.containerQuaySystem.depositToStacks(base.entity, type, amount);
            }
        } else {
            atBase(this.match, faction, base, (stock) => {
                for (const [type, amount] of Object.entries(train.cargo)) addFactionResource(stock, faction, type, amount);
            });
        }
        train.cargo = {};
        train.wagonLoads = [];
        train.legacyUntypedCargo = false;
        if (entity) {
            for (const car of this.carriagesOf(entity)) {
                const cc = car.getComponent(TrainCarComponent);
                if (cc) {
                    cc.cargoType = null;
                    cc.cargoAmount = 0;
                }
            }
        }
    }

    /**
     * Reconfigure empty wagons at a station (EC56):
     * - Player-fixed wagons (`lineOrder.fixedWagons`) lock the consist layout.
     * - Otherwise empty wagons swap automatically to the needed material wagon kinds.
     */
    reconfigureConsistAtStation(faction, entity, line, wantedFlows) {
        const train = entity?.getComponent?.(TrainComponent);
        if (!train || train.legacyUntypedCargo) return this.carriagesOf(entity);
        const order = lineOrder(this.match, faction, line);
        if (Array.isArray(order.fixedWagons) && order.fixedWagons.length > 0) {
            const fixed = [...order.fixedWagons];
            const changed = !Array.isArray(train.consist)
                || train.consist.length !== fixed.length
                || train.consist.some((k, idx) => k !== fixed[idx]);
            if (changed) {
                train.consist = fixed;
                return this.ensureConsistCars(faction, entity, line);
            }
            return this.carriagesOf(entity);
        }

        const cars = this.ensureConsistCars(faction, entity, line);
        if (cars.length === 0 || wantedFlows.length === 0) return cars;
        const nextKinds = Array.isArray(train.consist) ? [...train.consist] : cars.map((c) => c.getComponent(TrainCarComponent)?.wagonKind ?? "freight");
        for (let i = 0; i < cars.length; i++) {
            const cc = cars[i].getComponent(TrainCarComponent);
            if (!cc || cc.cargoAmount > 0) continue;
            const pick = wantedFlows[i % wantedFlows.length];
            const targetKind = pick ? wagonKindForMaterial(pick.type, this.rules) : null;
            if (targetKind) {
                cc.wagonKind = targetKind;
                nextKinds[i] = targetKind;
            }
        }
        train.consist = nextKinds;
        return cars;
    }

    /** True when the train holds no cargo (and is not carrying a pre-EC56 untyped load). */
    isTrainEmpty(train) {
        if (!train || train.legacyUntypedCargo) return false;
        return !Object.values(train.cargo || {}).some((amount) => amount > 0);
    }

    /**
     * EC69: an empty train standing at a station leaves immediately (wait = 0)
     * when a build on the line is urgently short — either at the far end (fetch
     * trip) or ready to pick up here without having just unloaded cargo.
     */
    shouldLeaveAtOnce(faction, entity, train, line) {
        if (!this.isTrainEmpty(train) || !line?.stands) return false;
        if (lineOrder(this.match, faction, line).mode === "off") return false;
        const { a, b, flows } = this.flowsOf(faction, line);
        if (!a || !b || flows.length === 0) return false;
        const atFirst = train.heading > 0;
        const hereBase = atFirst ? a : b;
        // Do not skip waiting while filling the tank wagon for a stranded vehicle beside the track
        const tank = entity?.getComponent?.(SupplySourceComponent);
        if (line.stranded?.length > 0 && tank && tank.stock < tank.capacity) {
            const fuelRes = this.rules?.supply?.fuel?.[factionOfSide(this.match, faction)] ?? "diesel";
            if (Math.floor(hereBase?.goods?.[fuelRes] ?? 0) >= 1) return false;
        }
        const hasUrgentPickup = flows.some((f) => (
            f.urgent
            && (atFirst ? f.amount >= 1 : f.amount <= -1)
            && Math.floor(hereBase?.goods?.[f.type] ?? 0) >= 1
        ));
        const hasUrgentFarEnd = flows.some((f) => (
            f.urgent
            && (atFirst ? f.amount <= -1 : f.amount >= 1)
        ));
        if (hasUrgentFarEnd && !hasUrgentPickup) return true;
        if (hasUrgentPickup && !train.justUnloadedCargo) return true;
        return false;
    }

    /** Fill typed wagons with mixed round-robin loads (EC69) honoring fixed wagon layouts (EC56). Returns whether it should leave. */
    load(faction, train, line, entity = null) {
        const { a, b, flows } = this.flowsOf(faction, line);
        const atFirst = train.heading > 0;
        const base = atFirst ? a : b;
        const ahead = flows.map(({ amount, ...flow }) => ({ ...flow, amount: Math.floor(atFirst ? amount : -amount) }));
        const wanted = ahead
            .filter(({ amount, type }) => amount >= 1 && Math.floor(base?.goods?.[type] ?? 0) >= 1)
            .map((w) => ({ ...w, amount: Math.min(w.amount, Math.floor(base.goods[w.type])) }))
            .sort((p, q) => Number(q.urgent) - Number(p.urgent) || q.amount - p.amount || p.type.localeCompare(q.type));

        // If carrying legacy pre-EC56 cargo, keep sailing without mutating wagon types until unloaded
        if (train.legacyUntypedCargo) {
            return true;
        }

        const takeFromEndpoint = (type, amount) => {
            if (base.isQuay && this.world?.containerQuaySystem) {
                return this.world.containerQuaySystem.takeFromStacks(base.entity, type, amount);
            }
            atBase(this.match, faction, base, (stock) => addFactionResource(stock, faction, type, -amount));
            return amount;
        };

        const cars = entity ? this.reconfigureConsistAtStation(faction, entity, line, wanted) : [];
        if (this.isTrainEmpty(train)) {
            for (const car of cars) {
                const cc = car.getComponent(TrainCarComponent);
                if (cc) {
                    cc.cargoType = null;
                    cc.cargoAmount = 0;
                }
            }
        }
        if (cars.length === 0) {
            // Standalone unit-test fallback (no locomotive entity passed)
            const allocated = allocateMixedCargo(wanted, line.rule.train.capacity * this.stationMetricsFor(line).wagonSlots);
            let loadedAny = false;
            for (const { type, amount } of allocated) {
                const size = Math.min(amount, Math.floor(base.goods[type]));
                if (size < 1) continue;
                const taken = takeFromEndpoint(type, size);
                if (taken < 1) continue;
                train.cargo[type] = (train.cargo[type] || 0) + taken;
                loadedAny = true;
            }
            return loadedAny || ahead.some(({ amount }) => amount <= -1);
        }

        const perWagonCap = line.rule.train.capacity * this.stationMetricsFor(line).wagonSlots;
        const order = lineOrder(this.match, faction, line);
        const hasFixedWagons = Array.isArray(order.fixedWagons) && order.fixedWagons.length > 0;
        const wagonLoads = [];
        let loadedAny = false;

        if (hasFixedWagons) {
            const remaining = new Map(wanted.map((w) => [w.type, w.amount]));
            for (const car of cars) {
                const cc = car.getComponent(TrainCarComponent);
                if (!cc) continue;
                cc.cargoCapacity = perWagonCap;
                const room = Math.max(0, perWagonCap - (cc.cargoAmount || 0));
                if (room > 0) {
                    const compatible = wanted
                        .filter((w) => canWagonCarryMaterial(cc.wagonKind, w.type, this.rules) && (remaining.get(w.type) ?? 0) >= 1)
                        .map((w) => ({ type: w.type, amount: remaining.get(w.type), urgent: w.urgent }));
                    const allocated = allocateMixedCargo(compatible, room);
                    for (const { type, amount } of allocated) {
                        const taken = takeFromEndpoint(type, amount);
                        if (taken < 1) continue;
                        if (!cc.cargoType) cc.cargoType = type;
                        cc.cargoAmount = (cc.cargoAmount || 0) + taken;
                        train.cargo[type] = (train.cargo[type] || 0) + taken;
                        remaining.set(type, (remaining.get(type) ?? 0) - taken);
                        wagonLoads.push({
                            carIndex: cc.carIndex,
                            wagonKind: cc.wagonKind,
                            resourceType: type,
                            amount: taken
                        });
                        loadedAny = true;
                    }
                } else if (cc.cargoType && cc.cargoAmount > 0) {
                    wagonLoads.push({
                        carIndex: cc.carIndex,
                        wagonKind: cc.wagonKind,
                        resourceType: cc.cargoType,
                        amount: cc.cargoAmount
                    });
                }
            }
            train.wagonLoads = wagonLoads;
            return loadedAny || ahead.some(({ amount }) => amount <= -1);
        }

        // Automatic consist: round-robin mix across total empty wagon capacity (EC69)
        const perCar = cars.map((car) => {
            const cc = car.getComponent(TrainCarComponent);
            if (cc) cc.cargoCapacity = perWagonCap;
            return { car, cc, room: cc ? Math.max(0, perWagonCap - (cc.cargoAmount || 0)) : 0, items: [] };
        });
        const totalRoom = perCar.reduce((sum, slot) => sum + slot.room, 0);
        const allocated = allocateMixedCargo(wanted, totalRoom);
        const takeIntoSlot = (slot, entry, left) => {
            const take = Math.min(slot.room, left);
            if (take < 1) return left;
            const taken = takeFromEndpoint(entry.type, take);
            if (taken < 1) return left;
            const kind = wagonKindForMaterial(entry.type, this.rules);
            slot.items.push({ type: entry.type, amount: taken, urgent: entry.urgent, kind });
            slot.room -= taken;
            train.cargo[entry.type] = (train.cargo[entry.type] || 0) + taken;
            loadedAny = true;
            return left - taken;
        };

        for (const entry of allocated) {
            let left = Math.min(entry.amount, Math.floor(base.goods[entry.type] ?? 0));
            const kind = wagonKindForMaterial(entry.type, this.rules);
            for (const slot of perCar) {
                if (left < 1) break;
                if (slot.cc && slot.room > 0 && slot.items.length > 0 && wagonKindForMaterial(slot.items[0].type, this.rules) === kind) {
                    left = takeIntoSlot(slot, entry, left);
                }
            }
            for (const slot of perCar) {
                if (left < 1) break;
                if (slot.cc && slot.room > 0 && slot.items.length === 0 && !(slot.cc.cargoAmount > 0)) {
                    left = takeIntoSlot(slot, entry, left);
                }
            }
            for (const slot of perCar) {
                if (left < 1) break;
                if (slot.cc && slot.room > 0) {
                    left = takeIntoSlot(slot, entry, left);
                }
            }
        }

        const nextConsist = Array.isArray(train.consist) ? [...train.consist] : cars.map((c) => c.getComponent(TrainCarComponent)?.wagonKind ?? "freight");
        for (let i = 0; i < perCar.length; i++) {
            const slot = perCar[i];
            if (!slot.cc) continue;
            if (slot.items.length > 0) {
                const primary = [...slot.items].sort((p, q) => Number(q.urgent) - Number(p.urgent) || q.amount - p.amount)[0];
                const primaryKind = primary.kind || slot.cc.wagonKind;
                slot.cc.cargoType = primary.type;
                slot.cc.cargoAmount = (slot.cc.cargoAmount || 0) + slot.items.reduce((sum, it) => sum + it.amount, 0);
                slot.cc.wagonKind = primaryKind;
                nextConsist[i] = primaryKind;
                for (const it of slot.items) {
                    wagonLoads.push({
                        carIndex: slot.cc.carIndex,
                        wagonKind: it.kind || primaryKind,
                        resourceType: it.type,
                        amount: it.amount
                    });
                }
            } else if (slot.cc.cargoType && slot.cc.cargoAmount > 0) {
                wagonLoads.push({
                    carIndex: slot.cc.carIndex,
                    wagonKind: slot.cc.wagonKind,
                    resourceType: slot.cc.cargoType,
                    amount: slot.cc.cargoAmount
                });
            }
        }
        train.consist = nextConsist;
        train.wagonLoads = wagonLoads;
        // Nothing to take, but the other side has something for us: fetch it
        return loadedAny || ahead.some(({ amount }) => amount <= -1);
    }

    /** Fill the tank wagon at a station, unit by unit, from the base there. */
    fillTank(faction, entity, line, seconds) {
        const train = entity.getComponent(TrainComponent);
        const tank = entity.getComponent(SupplySourceComponent);
        const station = this.world.getEntityById(train.heading > 0 ? line.from : line.to);
        if (!station || !this.baseOf(faction, station.id)) return;
        const { fuel } = this.rules.supply;
        const fuelResource = fuel[factionOfSide(this.match, faction)] ?? "diesel";
        tank.buffer = Math.min(tank.buffer + tank.capacity * seconds / line.rule.train.loadSeconds, tank.capacity - tank.stock);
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

    /** Whether an empty vehicle beside the locomotive or any linked carriage is being filled up. */
    isServing(entity, line) {
        const { stock, radius } = entity.getComponent(SupplySourceComponent);
        if (stock <= 0) return false;
        const reach = radius * this.tileSize;
        const sources = [entity.getComponent(TransformComponent)];
        for (const car of this.carriagesOf(entity)) {
            const tr = car.getComponent(TransformComponent);
            if (tr) sources.push(tr);
        }
        return line.stranded.some((other) => {
            const at = other.getComponent(TransformComponent);
            return isStranded(other) && sources.some((src) => Math.hypot(at.x - src.x, at.y - src.y) <= reach);
        });
    }

    runTrain(entity, line, seconds) {
        const train = entity.getComponent(TrainComponent);
        const transform = entity.getComponent(TransformComponent);
        const faction = sideOf(entity) ?? entity.getComponent(UnitComponent).faction;
        const cars = this.carriagesOf(entity);
        transform.storePrevious();
        for (const car of cars) {
            car.getComponent(TransformComponent)?.storePrevious();
        }
        if (!line?.points?.length || line.points.length < 2) return;

        const specs = this.consistSpecsFor(train, line);
        const length = pathLength(line.points) / this.tileSize;
        const bounds = consistTravelBounds(length, specs);
        train.distance = Math.min(bounds.maxCenter, Math.max(bounds.minCenter, train.distance));

        if (!line?.stands) {
            // Torn track: hold cleanly before the leading car reaches the gap
            const brokenAt = findBrokenTrackDistanceTiles(line, train.distance, train.heading, bounds.halfLengthTiles, this.tileSize);
            if (brokenAt !== null) {
                const check = stepConsistDistance(train.distance, train.heading, 0, bounds, brokenAt, 0.25);
                train.distance = check.distance;
            }
            train.stoppedForTornTrack = true;
            const poses = computeConsistPoses(line.points, train.distance, specs, {
                tileSize: this.tileSize,
                heading: train.heading
            });
            this.applyConsistPoses(entity, cars, poses, line);
            return;
        }
        train.stoppedForTornTrack = false;

        const { tilesPerSecond, loadSeconds } = line.rule.train;
        if (!train.moving) {
            const station = this.world.getEntityById(train.heading > 0 ? line.from : line.to);
            const metrics = this.stationMetricsFor(line);
            const terminal = train.heading > 0 ? metrics.from : metrics.to;
            const loadMult = terminal.loadSpeedMultiplier * workLightSpeedMultiplier(this.world, this.match, station, {
                rules: this.rules?.dayNight,
                tileSize: this.tileSize
            });
            this.fillTank(faction, entity, line, seconds * loadMult);
            if (train.wait > 0 && this.shouldLeaveAtOnce(faction, entity, train, line)) {
                train.wait = 0;
            }
            train.wait -= seconds * loadMult;
            if (train.wait > 0) {
                const poses = computeConsistPoses(line.points, train.distance, specs, {
                    tileSize: this.tileSize,
                    heading: train.heading
                });
                this.applyConsistPoses(entity, cars, poses, line);
                return;
            }
            train.justUnloadedCargo = false;
            const isNeeded = line.stranded.length > 0 && entity.getComponent(SupplySourceComponent).stock > 0;
            if (!this.load(faction, train, line, entity) && !isNeeded) {
                train.wait = 1;
                const poses = computeConsistPoses(line.points, train.distance, specs, {
                    tileSize: this.tileSize,
                    heading: train.heading
                });
                this.applyConsistPoses(entity, cars, poses, line);
                return;
            }
            train.moving = true;
        }
        if (this.isServing(entity, line)) {
            const poses = computeConsistPoses(line.points, train.distance, specs, {
                tileSize: this.tileSize,
                heading: train.heading
            });
            this.applyConsistPoses(entity, cars, poses, line);
            return;
        }

        train.ownPace = tilesPerSecond * line.effects.speed;
        const step = stepConsistDistance(
            train.distance,
            train.heading,
            tilesPerSecond * line.effects.speed * (train.escortShare ?? 1) * seconds,
            bounds,
            null
        );
        train.distance = step.distance;
        const poses = computeConsistPoses(line.points, train.distance, specs, {
            tileSize: this.tileSize,
            heading: train.heading
        });
        this.applyConsistPoses(entity, cars, poses, line);

        if (!step.reachedEnd) return;
        const unloadedAny = Object.values(train.cargo || {}).some((amount) => amount > 0);
        this.unload(faction, train, this.endpointStockOf(faction, train.heading > 0 ? train.to : train.from), entity);
        train.heading = -train.heading;
        train.moving = false;
        train.justUnloadedCargo = unloadedAny;
        train.wait = this.shouldLeaveAtOnce(faction, entity, train, line) ? 0 : loadSeconds;
        // Refresh leading/trailing flags immediately on reversal so night lamps swap without moving
        const reversedPoses = computeConsistPoses(line.points, train.distance, specs, {
            tileSize: this.tileSize,
            heading: train.heading
        });
        this.applyConsistPoses(entity, cars, reversedPoses, line);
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
