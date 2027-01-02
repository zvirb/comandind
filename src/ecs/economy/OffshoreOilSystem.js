/**
 * Offshore Amphibious Rig, Amphibious Tanker Barge, and burning slicks (EC16, Q68).
 *
 * Pure deterministic ECS module: no DOM or PixiJS imports.
 */

import { deliverAt } from "../../game/baseStocks.js";
import { recordGoodsIn } from "../../game/setEnd.js";
import { TERRAIN } from "../../map/TileMap.js";
import {
    BuildingComponent,
    Component,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { System } from "../System.js";
import { OilFireComponent, startOilFire } from "../combat/OilFireSystem.js";

export const OFFSHORE_RIG_UNIT_ID = "offshore-oil-rig";
export const TANKER_BARGE_UNIT_ID = "tanker-barge";
export const OFFSHORE_HAUL_RESOURCES = Object.freeze(["diesel", "helium"]);

/** Component for an amphibious rig that permanently unpacks on a marine oil seep. */
export class OffshoreRigComponent extends Component {
    constructor({
        seepId = null,
        unpacked = false,
        resourceType = "diesel",
        storedAmount = 0,
        capacity = 40,
        extractRatePerSec = 1.5,
        piped = false,
        slickSpawned = false
    } = {}) {
        super();
        this.seepId = seepId;
        this.unpacked = Boolean(unpacked);
        this.resourceType = resourceType;
        this.storedAmount = Math.max(0, Number(storedAmount) || 0);
        this.capacity = Math.max(1, Number(capacity) || 40);
        this.extractRatePerSec = Math.max(0, Number(extractRatePerSec) || 1.5);
        this.piped = Boolean(piped);
        this.slickSpawned = Boolean(slickSpawned);
    }

    toJSON() {
        return {
            seepId: this.seepId,
            unpacked: this.unpacked,
            resourceType: this.resourceType,
            storedAmount: this.storedAmount,
            capacity: this.capacity,
            extractRatePerSec: this.extractRatePerSec,
            piped: this.piped,
            slickSpawned: this.slickSpawned
        };
    }

    static fromJSON(data = {}) {
        return new OffshoreRigComponent(data);
    }
}

/** Component for an amphibious tanker barge hauling diesel/helium from sea rigs to refineries. */
export class TankerBargeComponent extends Component {
    constructor({
        capacity = 24,
        cargoType = null,
        cargoAmount = 0,
        targetRigId = null,
        state = "idle",
        slickSpawned = false
    } = {}) {
        super();
        this.capacity = Math.max(1, Number(capacity) || 24);
        this.cargoType = cargoType;
        this.cargoAmount = Math.max(0, Number(cargoAmount) || 0);
        this.targetRigId = targetRigId;
        this.state = state;
        this.slickSpawned = Boolean(slickSpawned);
    }

    toJSON() {
        return {
            capacity: this.capacity,
            cargoType: this.cargoType,
            cargoAmount: this.cargoAmount,
            targetRigId: this.targetRigId,
            state: this.state,
            slickSpawned: this.slickSpawned
        };
    }

    static fromJSON(data = {}) {
        return new TankerBargeComponent(data);
    }
}

function seepPositionPx(seep, tileSize) {
    if (Number.isFinite(seep.tx) && Number.isFinite(seep.ty)) {
        return { x: (seep.tx + 0.5) * tileSize, y: (seep.ty + 0.5) * tileSize };
    }
    return { x: Number(seep.x) || 0, y: Number(seep.y) || 0 };
}

/**
 * Validate whether an `offshore-oil-rig` may unpack at world position `(x, y)`.
 */
export function canUnpackOffshoreRig({
    tileMap,
    marineOilSeeps = [],
    world = null,
    x,
    y,
    maxSeepDistTiles = 2
} = {}) {
    const tileSize = tileMap?.tileSize ?? 48;
    const tx = Math.floor(x / tileSize);
    const ty = Math.floor(y / tileSize);
    if (!tileMap || !tileMap.inBounds(tx, ty) || tileMap.getTerrain(tx, ty) !== TERRAIN.WATER) {
        return { ok: false, seep: null, reason: "not_water" };
    }

    const maxDistPx = maxSeepDistTiles * tileSize;
    let nearest = null;
    let nearestDist = maxDistPx;
    for (const seep of marineOilSeeps || []) {
        const sp = seepPositionPx(seep, tileSize);
        const dist = Math.hypot(sp.x - x, sp.y - y);
        if (dist <= nearestDist) {
            nearestDist = dist;
            nearest = seep;
        }
    }
    if (!nearest) return { ok: false, seep: null, reason: "no_seep" };

    const sp = seepPositionPx(nearest, tileSize);
    const seepId = nearest.id ?? `${Math.floor(sp.x / tileSize)},${Math.floor(sp.y / tileSize)}`;

    if (world?.entities) {
        for (const entity of world.entities) {
            if (!entity.active) continue;
            const rig = entity.getComponent?.(OffshoreRigComponent);
            if (rig?.unpacked && rig.seepId === seepId) {
                return { ok: false, seep: nearest, reason: "seep_occupied" };
            }
            const fire = entity.getComponent?.(OilFireComponent);
            const fPos = entity.getComponent?.(TransformComponent);
            if (fire && fPos && Math.hypot(fPos.x - sp.x, fPos.y - sp.y) <= maxDistPx) {
                return { ok: false, seep: nearest, reason: "seep_on_fire" };
            }
        }
    }

    return { ok: true, seep: { ...nearest, id: seepId }, reason: "ok" };
}

/** Permanently unpack an offshore oil rig over a marine oil seep. */
export function unpackOffshoreRig({ entity, tileMap, marineOilSeeps = [], world = null } = {}) {
    const rig = entity?.getComponent?.(OffshoreRigComponent);
    const pos = entity?.getComponent?.(TransformComponent);
    const unit = entity?.getComponent?.(UnitComponent);
    if (!rig || !pos || rig.unpacked) {
        return { ok: false, seep: null, reason: rig?.unpacked ? "already_unpacked" : "missing_component" };
    }

    const check = canUnpackOffshoreRig({ tileMap, marineOilSeeps, world, x: pos.x, y: pos.y });
    if (!check.ok) return check;

    rig.unpacked = true;
    rig.seepId = check.seep.id;
    rig.resourceType = OFFSHORE_HAUL_RESOURCES.includes(check.seep.resource)
        ? check.seep.resource
        : "diesel";
    if (unit) unit.canMove = false;
    entity.getComponent?.(MovementComponent)?.stop();
    return { ok: true, seep: check.seep, reason: "ok" };
}

/**
 * Spawn a burning oil slick around a destroyed unpacked offshore rig or loaded
 * tanker barge. The underlying marine oil seep remains intact to re-tap once
 * the fire expires.
 */
export function triggerOffshoreOilSlick({ world, entity, rules = null } = {}) {
    if (!world || !entity) return null;
    const pos = entity.getComponent?.(TransformComponent);
    if (!pos) return null;

    const rig = entity.getComponent?.(OffshoreRigComponent);
    const barge = entity.getComponent?.(TankerBargeComponent);
    const shouldBurn = Boolean(
        (rig && rig.unpacked && !rig.slickSpawned)
        || (barge && barge.cargoAmount > 0 && !barge.slickSpawned)
    );
    if (!shouldBurn) return null;

    if (rig) rig.slickSpawned = true;
    if (barge) barge.slickSpawned = true;
    return startOilFire(world, { x: pos.x, y: pos.y }, rules?.mining?.rigFire || rules?.oilFire || {});
}

/**
 * ECS system ticking offshore rig extraction, amphibious tanker-barge hauling
 * to friendly refineries, and burning oil-slick spawning on destruction.
 */
export class OffshoreOilSystem extends System {
    constructor(world, { match = null, tileSize = 48, rules = null, pickupRadiusTiles = 2.5, dropoffRadiusTiles = 4 } = {}) {
        super(world);
        this.priority = 2.8;
        this.match = match;
        this.tileSize = tileSize;
        this.rules = rules;
        this.pickupRadiusPx = pickupRadiusTiles * tileSize;
        this.dropoffRadiusPx = dropoffRadiusTiles * tileSize;
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent) && (
            entity.hasComponent(OffshoreRigComponent)
            || entity.hasComponent(TankerBargeComponent)
        );
    }

    update(deltaTime) {
        if (deltaTime <= 0) return;
        const rigs = [];
        const barges = [];
        const refineries = [];

        for (const entity of this.world.entities) {
            if (!entity.active) continue;
            const health = entity.getComponent?.(HealthComponent);
            const rig = entity.getComponent?.(OffshoreRigComponent);
            const barge = entity.getComponent?.(TankerBargeComponent);

            if (health?.isDead && (rig || barge)) {
                triggerOffshoreOilSlick({ world: this.world, entity, rules: this.rules });
                entity.active = false;
                continue;
            }
            if (rig?.unpacked) rigs.push(entity);
            if (barge) barges.push(entity);

            const bldg = entity.getComponent?.(BuildingComponent);
            if (bldg && !bldg.constructing && (
                bldg.buildingType === "refinery"
                || bldg.buildingType === "pier"
                || bldg.buildingType === "container-quay"
                || bldg.isDropoff
            )) {
                refineries.push(entity);
            }
        }

        // Extract resources on unpacked rigs not served by an undersea pipe.
        for (const rigEntity of rigs) {
            const rig = rigEntity.getComponent(OffshoreRigComponent);
            if (!rig.piped && rig.storedAmount < rig.capacity) {
                rig.storedAmount = Math.min(rig.capacity, rig.storedAmount + rig.extractRatePerSec * deltaTime);
            }
        }

        // Run amphibious tanker-barge pickup/delivery loop.
        for (const bargeEntity of barges) {
            const barge = bargeEntity.getComponent(TankerBargeComponent);
            const bPos = bargeEntity.getComponent(TransformComponent);
            const unit = bargeEntity.getComponent(UnitComponent);
            const side = unit?.playerId ?? unit?.faction;
            if (!side || !bPos) continue;

            if (barge.cargoAmount <= 0) {
                const rigEntity = rigs.find((r) => {
                    const ru = r.getComponent(UnitComponent);
                    const rc = r.getComponent(OffshoreRigComponent);
                    return (ru?.playerId ?? ru?.faction) === side && rc.storedAmount >= 1;
                });
                if (!rigEntity) {
                    barge.state = "idle";
                    continue;
                }
                const rPos = rigEntity.getComponent(TransformComponent);
                const rc = rigEntity.getComponent(OffshoreRigComponent);
                barge.targetRigId = rigEntity.id;
                if (Math.hypot(rPos.x - bPos.x, rPos.y - bPos.y) <= this.pickupRadiusPx) {
                    const take = Math.min(barge.capacity, Math.floor(rc.storedAmount));
                    if (take > 0) {
                        rc.storedAmount -= take;
                        barge.cargoType = rc.resourceType;
                        barge.cargoAmount = take;
                        barge.state = "to_refinery";
                    }
                } else {
                    barge.state = "to_rig";
                    bargeEntity.getComponent(MovementComponent)?.setTarget(rPos.x, rPos.y);
                }
            } else {
                // NV06: pick the nearest friendly refinery or completed pier.
                let ref = null;
                let bestDist = Infinity;
                for (const e of refineries) {
                    const b = e.getComponent(BuildingComponent);
                    if ((b.playerId ?? b.faction) !== side) continue;
                    const ep = e.getComponent(TransformComponent);
                    if (!ep) continue;
                    const d = Math.hypot(ep.x - bPos.x, ep.y - bPos.y);
                    if (d < bestDist) {
                        bestDist = d;
                        ref = e;
                    }
                }
                if (!ref) continue;
                const refPos = ref.getComponent(TransformComponent);
                if (Math.hypot(refPos.x - bPos.x, refPos.y - bPos.y) <= this.dropoffRadiusPx) {
                    const refBldg = ref.getComponent(BuildingComponent);
                    if (refBldg?.buildingType === "container-quay" && this.world?.containerQuaySystem) {
                        this.world.containerQuaySystem.depositToStacks(ref, barge.cargoType || "diesel", barge.cargoAmount);
                        recordGoodsIn(this.match, side, barge.cargoAmount);
                    } else if (this.match) {
                        deliverAt(this.match, side, refPos.x, refPos.y, barge.cargoType || "diesel", barge.cargoAmount);
                    }
                    barge.cargoAmount = 0;
                    barge.cargoType = null;
                    barge.state = "idle";
                } else {
                    barge.state = "to_refinery";
                    bargeEntity.getComponent(MovementComponent)?.setTarget(refPos.x, refPos.y);
                }
            }
        }
    }
}
