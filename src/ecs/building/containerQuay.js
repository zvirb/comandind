/**
 * Container quay berth, dual cranes, container stacks, base-reach sync,
 * road/rail pickup helpers, engineer capture with cargo, and hit hazards (NV17).
 *
 * Pure deterministic ECS module: zero DOM, PIXI, Math.random, or wall-clock calls.
 */

import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { coveredIdOf } from "../../data/gameData.js";
import { BASE_REACH_TILES, atBase, baseAt } from "../../game/baseStocks.js";
import { addFactionResource } from "../../game/matchState.js";
import { onHitBehaviorFor, seaBoxKindForMaterial } from "../../game/materialTransport.js";
import {
    BuildingComponent,
    Component,
    HealthComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { System } from "../System.js";
import { startOilFire } from "../combat/OilFireSystem.js";
import { halfSize, sideOf } from "../combat/targeting.js";

export const CONTAINER_QUAY_ID = "container-quay";
export const QUAY_CRANE_COUNT = 2;
export const QUAY_CRANE_BOX_SECONDS = 3;
export const QUAY_UNPOWERED_SPEED_MULTIPLIER = 1 / 3;
export const QUAY_BOX_UNITS = 2;
export const QUAY_MAX_BOXES = 60;
export const QUAY_MAX_UNITS = QUAY_MAX_BOXES * QUAY_BOX_UNITS; // 120 units (1 shipload)
export const QUAY_DAMAGE_PER_BOX = 60;

function lookupDef(defs, id) {
    if (!defs || !id) return null;
    if (defs instanceof Map) return defs.get(id) || null;
    return defs[id] || null;
}

/** Map coastal facing (`0=N, 1=E, 2=S, 3=W` toward water) to AtlasSprite heading radians. */
export function coastalFacingToSpriteHeading(coastalFacing) {
    const f = ((Math.trunc(Number(coastalFacing) || 0) % 4) + 4) % 4;
    // container-quay sprites author facing rows [0=S, 1=E, 2=N, 3=W] in clockwise AtlasSprite order:
    // AtlasSprite facingForRotation: 0 = -PI/2 (up), 1 = 0 (right), 2 = PI/2 (down), 3 = PI (left)
    if (f === 2) return -Math.PI / 2; // row 0: water south
    if (f === 1) return 0;            // row 1: water east
    if (f === 0) return Math.PI / 2;  // row 2: water north
    return Math.PI;                   // row 3: water west
}

/** Era-aware crane style (NV17: turning rail cranes in 1950s, tall gantries in 2050). */
export function getQuayCraneStyle(era = "1950s") {
    const label = String(era ?? "1950s").toLowerCase();
    return label.includes("2050") ? "tall-gantry" : "turning-rail-crane";
}

/** True when `entity` is an active, completed container quay. */
export function isContainerQuay(entity, buildingDefs = null) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const b = entity.getComponent?.(BuildingComponent);
    if (!b || b.constructing) return false;
    if (b.buildingType === CONTAINER_QUAY_ID) return true;
    const def = lookupDef(buildingDefs, b.buildingType);
    if (!def) return false;
    return Boolean(def.effects?.containerBerth || coveredIdOf(def, b.faction) === CONTAINER_QUAY_ID);
}

/** Return the berth point on the water side of a container quay. */
export function getQuayBerthSpot(quayEntity, tileSize = DEFAULT_TILE_SIZE) {
    const pos = quayEntity?.getComponent?.(TransformComponent);
    const b = quayEntity?.getComponent?.(BuildingComponent);
    if (!pos) return null;
    const { halfW, halfH } = halfSize(quayEntity);
    const facing = Number.isInteger(b?.coastalFacing) ? b.coastalFacing : 2;
    const pad = tileSize * 1.1;
    if (facing === 0) return { x: pos.x, y: pos.y - halfH - pad, facing: 0 };
    if (facing === 1) return { x: pos.x + halfW + pad, y: pos.y, facing: 1 };
    if (facing === 3) return { x: pos.x - halfW - pad, y: pos.y, facing: 3 };
    return { x: pos.x, y: pos.y + halfH + pad, facing: 2 };
}

/** Total resource units stored across physical stacks on a quay component. */
export function quayTotalUnits(quayComp) {
    if (!quayComp || !Array.isArray(quayComp.stacks)) return 0;
    let total = 0;
    for (const s of quayComp.stacks) {
        if (s && s.amount > 0) total += s.amount;
    }
    return total;
}

/** Totals map `{ [material]: amount }` currently stacked on a quay component. */
export function quayTotalsByMaterial(quayComp) {
    const totals = {};
    if (!quayComp || !Array.isArray(quayComp.stacks)) return totals;
    for (const s of quayComp.stacks) {
        if (!s?.material || !(s.amount > 0)) continue;
        totals[s.material] = (totals[s.material] || 0) + s.amount;
    }
    return totals;
}

/** Extract mutable cargo map from a moored ship entity (supports TransportComponent, ContainerShipComponent, or plain `.cargo`). */
function getShipCargo(shipEntity) {
    if (!shipEntity || !shipEntity.active || shipEntity.destroyed) return null;
    const containerShip = shipEntity.getComponent?.("ContainerShipComponent");
    if (containerShip?.cargo && typeof containerShip.cargo === "object") return containerShip.cargo;
    const transport = shipEntity.getComponent?.("TransportComponent");
    if (transport?.cargo && typeof transport.cargo === "object") return transport.cargo;
    if (shipEntity.cargo && typeof shipEntity.cargo === "object") return shipEntity.cargo;
    return null;
}

/** Pick the first unloadable material key from a cargo map. */
function nextCargoMaterial(cargo) {
    if (!cargo) return null;
    const keys = Object.keys(cargo).sort();
    for (const k of keys) {
        if ((Number(cargo[k]) || 0) > 0) return k;
    }
    return null;
}

/**
 * Plain JSON-serializable container quay state (saved verbatim by SaveLoad.js).
 */
export class ContainerQuayComponent extends Component {
    constructor({
        berthShipId = null,
        queue = [],
        lastOwnerSide = null,
        craneCount = QUAY_CRANE_COUNT,
        craneBoxSeconds = QUAY_CRANE_BOX_SECONDS,
        unpoweredSpeedMultiplier = QUAY_UNPOWERED_SPEED_MULTIPLIER,
        craneStyle = "turning-rail-crane",
        cranes = null,
        maxBoxes = QUAY_MAX_BOXES,
        boxUnits = QUAY_BOX_UNITS,
        maxUnits = QUAY_MAX_UNITS,
        stacks = [],
        inBaseReach = false,
        syncedBaseId = null,
        hitDamageCarry = 0
    } = {}) {
        super();
        this.berthShipId = Number.isInteger(berthShipId) ? berthShipId : null;
        this.queue = Array.isArray(queue) ? [...queue] : [];
        this.lastOwnerSide = typeof lastOwnerSide === "string" ? lastOwnerSide : null;
        this.craneCount = Math.max(1, Math.trunc(Number(craneCount) || QUAY_CRANE_COUNT));
        this.craneBoxSeconds = Math.max(0.1, Number(craneBoxSeconds) || QUAY_CRANE_BOX_SECONDS);
        this.unpoweredSpeedMultiplier = Math.max(0.01, Math.min(1, Number(unpoweredSpeedMultiplier) || QUAY_UNPOWERED_SPEED_MULTIPLIER));
        this.craneStyle = typeof craneStyle === "string" ? craneStyle : "turning-rail-crane";
        this.cranes = Array.isArray(cranes) && cranes.length === this.craneCount
            ? cranes.map((c) => ({
                progressSec: Math.max(0, Number(c?.progressSec) || 0),
                busy: Boolean(c?.busy),
                angle: Number(c?.angle) || 0,
                material: typeof c?.material === "string" ? c.material : null
            }))
            : Array.from({ length: this.craneCount }, () => ({
                progressSec: 0,
                busy: false,
                angle: 0,
                material: null
            }));
        this.maxBoxes = Math.max(1, Math.trunc(Number(maxBoxes) || QUAY_MAX_BOXES));
        this.boxUnits = Math.max(1, Math.trunc(Number(boxUnits) || QUAY_BOX_UNITS));
        this.maxUnits = Math.max(this.boxUnits, Math.trunc(Number(maxUnits) || QUAY_MAX_UNITS));
        this.stacks = Array.isArray(stacks)
            ? stacks
                .filter((s) => s && typeof s.material === "string" && s.amount > 0)
                .map((s) => ({
                    material: s.material,
                    amount: Number(s.amount),
                    boxKind: typeof s.boxKind === "string" ? s.boxKind : seaBoxKindForMaterial(s.material),
                    creditedBaseId: Number.isInteger(s.creditedBaseId) ? s.creditedBaseId : null
                }))
            : [];
        this.inBaseReach = Boolean(inBaseReach);
        this.syncedBaseId = Number.isInteger(syncedBaseId) ? syncedBaseId : null;
        this.hitDamageCarry = Math.max(0, Number(hitDamageCarry) || 0);
    }

    toJSON() {
        return {
            berthShipId: this.berthShipId,
            queue: [...this.queue],
            lastOwnerSide: this.lastOwnerSide,
            craneCount: this.craneCount,
            craneBoxSeconds: this.craneBoxSeconds,
            unpoweredSpeedMultiplier: this.unpoweredSpeedMultiplier,
            craneStyle: this.craneStyle,
            cranes: this.cranes.map((c) => ({ ...c })),
            maxBoxes: this.maxBoxes,
            boxUnits: this.boxUnits,
            maxUnits: this.maxUnits,
            stacks: this.stacks.map((s) => ({ ...s })),
            inBaseReach: this.inBaseReach,
            syncedBaseId: this.syncedBaseId,
            hitDamageCarry: this.hitDamageCarry
        };
    }

    static fromJSON(data = {}) {
        return new ContainerQuayComponent(data);
    }
}

function getOrCreateQuayComp(entity, world = null, def = null) {
    let comp = entity.getComponent?.(ContainerQuayComponent);
    if (!comp && typeof entity.addComponent === "function") {
        const fx = def?.effects ?? {};
        comp = new ContainerQuayComponent({
            lastOwnerSide: sideOf(entity),
            craneCount: fx.containerCranes ?? QUAY_CRANE_COUNT,
            craneBoxSeconds: fx.craneBoxSeconds ?? QUAY_CRANE_BOX_SECONDS,
            unpoweredSpeedMultiplier: fx.unpoweredSpeedMultiplier ?? QUAY_UNPOWERED_SPEED_MULTIPLIER,
            maxUnits: fx.stackCapacity ?? QUAY_MAX_UNITS,
            boxUnits: fx.boxUnits ?? QUAY_BOX_UNITS
        });
        entity.addComponent(comp);
        world?.refreshEntity?.(entity);
    }
    return comp;
}

/**
 * Pure deterministic ECS system managing container quays:
 *  - 1 ship berth + FIFO queue
 *  - 2 independent harbour cranes (1 box / 3s powered, 1/3 speed unpowered)
 *  - Up to 1 shipload of stacks (counts in base stock at once if in reach; else hauled out by road/rail)
 *  - Engineer capture retaining all stacks on the quay
 *  - Weapon hits knocking down stacks and triggering EC56 material hazards
 */
export class ContainerQuaySystem extends System {
    constructor(world, {
        match = null,
        buildingDefs = null,
        rules = null,
        tileSize = DEFAULT_TILE_SIZE,
        era = "1950s"
    } = {}) {
        super(world);
        this.requiredComponents = [BuildingComponent, TransformComponent];
        // Run before PierSystem (3.5) and BuildingDamageSystem (3.7).
        this.priority = 3.45;
        this.match = match;
        this.buildingDefs = buildingDefs;
        this.rules = rules;
        this.tileSize = tileSize;
        this.era = era;
        if (world) {
            world.containerQuaySystem = this;
        }
    }

    _baseForQuay(quayEntity, side = sideOf(quayEntity)) {
        if (!this.match || !side) return null;
        const pos = quayEntity.getComponent?.(TransformComponent);
        if (!pos) return null;
        return baseAt(this.match, side, pos.x, pos.y, BASE_REACH_TILES * this.tileSize);
    }

    /** Deduct `amount` of `material` from a specific base id if it still exists. */
    _adjustBaseStock(side, baseId, material, delta) {
        if (!this.match || !side || !material || !delta) return 0;
        const bases = this.match.bases?.[side];
        const base = Array.isArray(bases) ? bases.find((b) => b.id === baseId) : null;
        if (!base) return 0;
        if (delta < 0) {
            const avail = Math.max(0, base.goods?.[material] || 0);
            const take = Math.min(avail, -delta);
            if (take > 0) atBase(this.match, side, base, (stock) => addFactionResource(stock, side, material, -take));
            return -take;
        }
        atBase(this.match, side, base, (stock) => addFactionResource(stock, side, material, delta));
        return delta;
    }

    /**
     * Reconcile quay stacks with base reach and handle engineer capture:
     *  - On owner change: preserve ALL stacks! Deduct any previously credited stacks
     *    from the old owner's base, clear enemy berthed ship/queue, then credit new
     *    owner's base if inside their base reach.
     *  - When an isolated quay comes within base reach: credit its stacks to that base immediately.
     *  - When a base spends down credited goods: trim credited stacks to avoid double-counting on capture.
     */
    _syncOwnershipAndBase(quayEntity, quay) {
        const currentSide = sideOf(quayEntity);
        const ownerChanged = quay.lastOwnerSide !== null && currentSide !== quay.lastOwnerSide;

        if (ownerChanged) {
            const oldSide = quay.lastOwnerSide;
            // Remove any stacks credited to the old owner's base so capture transfers (not duplicates) them
            for (const s of quay.stacks) {
                if (s.creditedBaseId !== null && s.amount > 0) {
                    this._adjustBaseStock(oldSide, s.creditedBaseId, s.material, -s.amount);
                    s.creditedBaseId = null;
                }
            }
            // Eject enemy ship & waiting queue
            quay.berthShipId = null;
            quay.queue = [];
            for (const c of quay.cranes) {
                c.busy = false;
                c.progressSec = 0;
                c.material = null;
            }
            quay.inBaseReach = false;
            quay.syncedBaseId = null;
            quay.lastOwnerSide = currentSide;
        } else if (quay.lastOwnerSide === null) {
            quay.lastOwnerSide = currentSide;
        }

        const base = this._baseForQuay(quayEntity, currentSide);
        if (!base) {
            quay.inBaseReach = false;
            quay.syncedBaseId = null;
            return null;
        }

        quay.inBaseReach = true;
        quay.syncedBaseId = base.id;

        // Credit any uncredited physical stacks immediately upon entering base reach
        for (const s of quay.stacks) {
            if (s.creditedBaseId === null && s.amount > 0) {
                atBase(this.match, currentSide, base, (stock) => addFactionResource(stock, currentSide, s.material, s.amount));
                s.creditedBaseId = base.id;
            } else if (s.creditedBaseId !== null && s.creditedBaseId !== base.id) {
                s.creditedBaseId = base.id;
            }
        }

        // Trim credited stacks if the base has spent them below what the quay tracks
        const totals = quayTotalsByMaterial(quay);
        for (const [mat, qty] of Object.entries(totals)) {
            const avail = Math.max(0, base.goods?.[mat] || 0);
            let excess = qty - avail;
            if (excess <= 0) continue;
            for (let i = quay.stacks.length - 1; i >= 0 && excess > 0; i--) {
                const s = quay.stacks[i];
                if (s.material !== mat || s.creditedBaseId !== base.id) continue;
                const drop = Math.min(s.amount, excess);
                s.amount -= drop;
                excess -= drop;
                if (s.amount <= 0) quay.stacks.splice(i, 1);
            }
        }

        return base;
    }

    _pruneAndPromote(quayEntity, quay) {
        const quaySide = sideOf(quayEntity);
        const keep = (id) => {
            if (id === null || id === undefined) return false;
            const ship = this.world?.getEntityById?.(id);
            if (!ship || !ship.active || ship.destroyed) return false;
            const h = ship.getComponent?.(HealthComponent);
            if (h?.isDead) return false;
            return sideOf(ship) === quaySide;
        };
        if (!keep(quay.berthShipId)) {
            quay.berthShipId = null;
        }
        quay.queue = quay.queue.filter((id) => id !== quay.berthShipId && keep(id));
        if (quay.berthShipId === null && quay.queue.length > 0) {
            quay.berthShipId = quay.queue.shift();
        }
    }

    requestBerth(quayEntity, shipEntity) {
        if (!isContainerQuay(quayEntity, this.buildingDefs) || !shipEntity || !shipEntity.active || shipEntity.destroyed) {
            return { status: "rejected", berthed: false };
        }
        if (sideOf(quayEntity) !== sideOf(shipEntity)) {
            return { status: "rejected", berthed: false };
        }
        const quay = getOrCreateQuayComp(quayEntity, this.world, lookupDef(this.buildingDefs, quayEntity.getComponent(BuildingComponent)?.buildingType));
        this._syncOwnershipAndBase(quayEntity, quay);
        this._pruneAndPromote(quayEntity, quay);

        if (quay.berthShipId === shipEntity.id) {
            return { status: "berthed", berthed: true };
        }
        if (quay.berthShipId === null) {
            quay.queue = quay.queue.filter((id) => id !== shipEntity.id);
            quay.berthShipId = shipEntity.id;
            return { status: "berthed", berthed: true };
        }
        if (!quay.queue.includes(shipEntity.id)) {
            quay.queue.push(shipEntity.id);
        }
        return { status: "queued", berthed: false, queuePosition: quay.queue.indexOf(shipEntity.id) };
    }

    releaseBerth(quayEntity, shipEntity) {
        const quay = quayEntity?.getComponent?.(ContainerQuayComponent);
        if (!quay || !shipEntity) return false;
        const wasBerthed = quay.berthShipId === shipEntity.id;
        const wasQueued = quay.queue.includes(shipEntity.id);
        if (wasBerthed) quay.berthShipId = null;
        quay.queue = quay.queue.filter((id) => id !== shipEntity.id);
        this._pruneAndPromote(quayEntity, quay);
        return wasBerthed || wasQueued;
    }

    getCraneRateMultiplier(quayEntity) {
        const b = quayEntity?.getComponent?.(BuildingComponent);
        const quay = quayEntity?.getComponent?.(ContainerQuayComponent);
        if (!b || b.constructing) return 0;
        const unpowered = quay?.unpoweredSpeedMultiplier ?? QUAY_UNPOWERED_SPEED_MULTIPLIER;
        return b.powered === false ? unpowered : 1;
    }

    canUnloadShip(quayEntity) {
        if (!isContainerQuay(quayEntity, this.buildingDefs)) return false;
        const quay = quayEntity.getComponent?.(ContainerQuayComponent);
        if (!quay) return true;
        return quayTotalUnits(quay) < quay.maxUnits;
    }

    /** Add `amount` units of `material` onto quay stacks, respecting `maxUnits` capacity. Returns amount stored. */
    depositToStacks(quayEntity, material, amount) {
        if (!isContainerQuay(quayEntity, this.buildingDefs) || !material || !(amount > 0)) return 0;
        const def = lookupDef(this.buildingDefs, quayEntity.getComponent(BuildingComponent)?.buildingType);
        const quay = getOrCreateQuayComp(quayEntity, this.world, def);
        const base = this._syncOwnershipAndBase(quayEntity, quay);
        const room = Math.max(0, quay.maxUnits - quayTotalUnits(quay));
        const store = Math.min(amount, room);
        if (store <= 0) return 0;

        const boxKind = seaBoxKindForMaterial(material, this.rules);
        let left = store;
        while (left > 0) {
            const chunk = Math.min(left, quay.boxUnits);
            quay.stacks.push({
                material,
                amount: chunk,
                boxKind,
                creditedBaseId: base ? base.id : null
            });
            left -= chunk;
        }
        if (base) {
            atBase(this.match, sideOf(quayEntity), base, (stock) => addFactionResource(stock, sideOf(quayEntity), material, store));
        }
        return store;
    }

    /** Remove up to `maxAmount` units of `material` from quay stacks (used by road trucks / trains). */
    takeFromStacks(quayEntity, material, maxAmount) {
        const quay = quayEntity?.getComponent?.(ContainerQuayComponent);
        if (!quay || !material || !(maxAmount > 0)) return 0;
        this._syncOwnershipAndBase(quayEntity, quay);
        let left = maxAmount;
        let taken = 0;
        const side = sideOf(quayEntity);

        for (let i = quay.stacks.length - 1; i >= 0 && left > 0; i--) {
            const s = quay.stacks[i];
            if (s.material !== material || !(s.amount > 0)) continue;
            const take = Math.min(s.amount, left);
            if (s.creditedBaseId !== null) {
                this._adjustBaseStock(side, s.creditedBaseId, material, -take);
            }
            s.amount -= take;
            left -= take;
            taken += take;
            if (s.amount <= 0) quay.stacks.splice(i, 1);
        }
        return taken;
    }

    stepCranes(quayEntity, quay, deltaTime) {
        const building = quayEntity.getComponent(BuildingComponent);
        if (!building || building.constructing) return;

        const ship = quay.berthShipId !== null ? this.world?.getEntityById?.(quay.berthShipId) : null;
        const cargo = getShipCargo(ship);
        const rate = this.getCraneRateMultiplier(quayEntity);
        const room = Math.max(0, quay.maxUnits - quayTotalUnits(quay));

        if (!ship || !cargo || rate <= 0 || room <= 0 || !nextCargoMaterial(cargo)) {
            for (const c of quay.cranes) {
                c.busy = false;
                c.material = null;
            }
            building.working = false;
            return;
        }

        let anyBusy = false;
        for (let i = 0; i < quay.cranes.length; i++) {
            const crane = quay.cranes[i];
            const mat = nextCargoMaterial(cargo);
            const curRoom = Math.max(0, quay.maxUnits - quayTotalUnits(quay));
            if (!mat || curRoom <= 0) {
                crane.busy = false;
                crane.material = null;
                crane.progressSec = 0;
                continue;
            }
            crane.busy = true;
            crane.material = mat;
            anyBusy = true;
            crane.progressSec += deltaTime * rate;
            crane.angle = Math.sin((crane.progressSec / quay.craneBoxSeconds) * Math.PI * 2 + i * 1.4) * 0.65;

            while (crane.progressSec >= quay.craneBoxSeconds) {
                const pick = nextCargoMaterial(cargo);
                const availRoom = Math.max(0, quay.maxUnits - quayTotalUnits(quay));
                if (!pick || availRoom <= 0) {
                    crane.progressSec = 0;
                    crane.busy = false;
                    crane.material = null;
                    break;
                }
                const lift = Math.min(quay.boxUnits, Number(cargo[pick]) || 0, availRoom);
                if (lift <= 0) break;
                const stored = this.depositToStacks(quayEntity, pick, lift);
                if (stored <= 0) break;
                cargo[pick] = Math.max(0, (Number(cargo[pick]) || 0) - stored);
                if (cargo[pick] <= 0) delete cargo[pick];
                crane.progressSec -= quay.craneBoxSeconds;
                crane.material = nextCargoMaterial(cargo);
            }
        }
        building.working = anyBusy;
    }

    /** Trigger EC56 falling/burning box hazards when a quay with stacks takes weapon damage. */
    handleQuayHit(world, quayEntity, damage, { rules = this.rules, tileSize = this.tileSize, dropAll = false } = {}) {
        const w = world ?? this.world;
        if (!w || !quayEntity) return [];
        const quay = quayEntity.getComponent?.(ContainerQuayComponent);
        if (!quay || quay.stacks.length === 0) return [];

        let boxesToDrop = 0;
        if (dropAll) {
            boxesToDrop = quay.stacks.length;
        } else {
            quay.hitDamageCarry = (quay.hitDamageCarry || 0) + Math.max(0, Number(damage) || 0);
            boxesToDrop = Math.floor(quay.hitDamageCarry / QUAY_DAMAGE_PER_BOX);
            if (boxesToDrop <= 0) return [];
            quay.hitDamageCarry -= boxesToDrop * QUAY_DAMAGE_PER_BOX;
            boxesToDrop = Math.min(boxesToDrop, quay.stacks.length);
        }

        const pos = quayEntity.getComponent?.(TransformComponent) ?? { x: 0, y: 0 };
        const side = sideOf(quayEntity);
        const match = this.match ?? w.match ?? null;
        if (match) {
            match.cargoHazards ??= [];
            match.droppedCrates ??= [];
        }
        const nowMs = Math.trunc(w.simTimeMs ?? 0);
        const events = [];

        for (let i = 0; i < boxesToDrop && quay.stacks.length > 0; i++) {
            const box = quay.stacks.pop();
            if (box.creditedBaseId !== null) {
                this._adjustBaseStock(side, box.creditedBaseId, box.material, -box.amount);
            }
            const onHit = onHitBehaviorFor(box.material, rules);
            const record = {
                kind: onHit,
                material: box.material,
                boxKind: box.boxKind,
                amount: box.amount,
                x: pos.x,
                y: pos.y,
                faction: side,
                source: "container-quay",
                timeMs: nowMs
            };
            if (onHit === "fire") {
                const fireRule = rules?.mining?.rigFire ?? { seconds: 10, radius: 2.2, damagePerSecond: 18, edgeDamage: 0.4 };
                startOilFire(w, { x: pos.x, y: pos.y }, fireRule);
            } else if (onHit === "crystal-leak") {
                const leakRadiusPx = 3 * tileSize;
                record.radiusTiles = 3;
                record.damagedUnits = 0;
                for (const other of w.getEntitiesWith(UnitComponent, HealthComponent, TransformComponent)) {
                    if (!other.active) continue;
                    const ot = other.getComponent(TransformComponent);
                    const oh = other.getComponent(HealthComponent);
                    if (!oh || oh.isDead) continue;
                    if (Math.hypot(ot.x - pos.x, ot.y - pos.y) <= leakRadiusPx) {
                        oh.takeDamage(15);
                        record.damagedUnits += 1;
                    }
                }
            } else if (onHit === "animals-scatter") {
                record.count = Math.min(6, Math.max(1, Math.round(box.amount)));
            } else if (onHit === "crates" && match) {
                match.droppedCrates.push({
                    id: `quay-crate-${nowMs}-${match.droppedCrates.length + 1}`,
                    x: pos.x,
                    y: pos.y,
                    cargo: { [box.material]: box.amount },
                    ttlSeconds: 120
                });
            }
            if (match) match.cargoHazards.push(record);
            events.push(record);
        }
        return events;
    }

    handleQuayDestroyed(world, quayEntity) {
        const quay = quayEntity?.getComponent?.(ContainerQuayComponent);
        if (quay) {
            quay.berthShipId = null;
            quay.queue = [];
        }
        return this.handleQuayHit(world, quayEntity, Infinity, { dropAll: true });
    }

    update(deltaTime) {
        if (this.destroyed || !this.world || deltaTime <= 0) return;
        for (const entity of this.entities) {
            if (!isContainerQuay(entity, this.buildingDefs)) continue;
            const b = entity.getComponent(BuildingComponent);
            const def = lookupDef(this.buildingDefs, b?.buildingType);
            const quay = getOrCreateQuayComp(entity, this.world, def);
            if (!quay) continue;
            quay.craneStyle = getQuayCraneStyle(this.era);
            this._syncOwnershipAndBase(entity, quay);
            this._pruneAndPromote(entity, quay);
            this.stepCranes(entity, quay, deltaTime);
        }
    }

    destroy() {
        if (this.world?.containerQuaySystem === this) {
            delete this.world.containerQuaySystem;
        }
        super.destroy();
    }
}
